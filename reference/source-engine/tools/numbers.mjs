/**
 * Format a numeric value like the engine's S.num (true minus U+2212, no negative zero).
 * @param {number} value
 * @param {number} [dec=2]
 * @param {string} [unit='']
 * @returns {string}
 */
export function formatNum(value, dec = 2, unit = '') {
  const d = dec != null ? Number(dec) : 2;
  const numVal = Number(value);
  if (!Number.isFinite(numVal)) return String(value);
  const eps = 0.5 * Math.pow(10, -d);
  const fixed = Math.abs(numVal) < eps ? (0).toFixed(d) : Math.abs(numVal).toFixed(d);
  const signChar = numVal <= -eps ? '\u2212' : '';
  const core = signChar + fixed;
  const u = unit ? String(unit).trim() : '';
  if (!u) return core;
  return /[A-Za-z]/.test(u) ? `${core} ${u}` : `${core}${u}`;
}

function extractNumMap(numsOrProbes) {
  if (!numsOrProbes) return {};
  if (Array.isArray(numsOrProbes)) {
    if (numsOrProbes.length === 0) return {};
    return extractNumMap(numsOrProbes[numsOrProbes.length - 1]);
  }
  if (typeof numsOrProbes === 'object') {
    if (numsOrProbes.probe && typeof numsOrProbes.probe === 'object') {
      return extractNumMap(numsOrProbes.probe);
    }
    if (
      numsOrProbes.nums &&
      typeof numsOrProbes.nums === 'object' &&
      ('items' in numsOrProbes || 'inkBox' in numsOrProbes || 'hash' in numsOrProbes || 'heroBox' in numsOrProbes)
    ) {
      return numsOrProbes.nums;
    }
    return numsOrProbes;
  }
  return {};
}

function normalizeRendered(raw, unit) {
  let s = String(raw).trim().replace(/\u2212/g, '-');
  const u = unit ? String(unit).trim() : '';
  if (u && s.endsWith(u)) {
    s = s.slice(0, s.length - u.length).trim();
  } else {
    s = s.replace(/(\d)\s*(?:[%°‰′″]|[A-Za-zµΩ°][A-Za-z°/%²³^-]*)$/, '$1').trim();
  }
  return s;
}

/**
 * Verify rendered probe numbers against expected assertions.
 * @param {Record<string, string>|object|Array} nums
 * @param {Array<{id: string, value: number, dec?: number, unit?: string}>} assertions
 * @returns {{pass: boolean, total: number, ok: number, fails: string[]}}
 */
export function checkNumbers(nums, assertions = []) {
  const map = extractNumMap(nums);
  const list = Array.isArray(assertions) ? assertions : [];
  const fails = [];

  for (const a of list) {
    const id = a?.id;
    const dec = a?.dec != null ? a.dec : 2;
    const unit = a?.unit || '';
    const expectedDisplay = formatNum(a?.value, dec, unit);
    const expectedCore = formatNum(a?.value, dec, '').replace(/\u2212/g, '-');

    const raw = map && Object.prototype.hasOwnProperty.call(map, id) ? map[id] : undefined;
    if (raw == null || String(raw).trim() === '') {
      fails.push(`number ${id}: missing (expected "${expectedDisplay}")`);
      continue;
    }

    const got = normalizeRendered(raw, unit);
    if (got !== expectedCore) {
      fails.push(`number ${id}: got ${JSON.stringify(String(raw))}, expected "${expectedDisplay}"`);
    }
  }

  return {
    pass: fails.length === 0,
    total: list.length,
    ok: list.length - fails.length,
    fails,
  };
}
