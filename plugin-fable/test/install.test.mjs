// bin/fable-install against a throw-away home, and atelier/triage.mjs --json on a throw-away repo (skipped when this
// plugin folder sits outside the Fable repo). Node only, no browser, no voice:  node test/install.test.mjs
import { lstatSync, mkdirSync, mkdtempSync, readlinkSync, readdirSync, realpathSync, rmSync, writeFileSync, existsSync, symlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const PLUGIN = realpathSync(join(dirname(fileURLToPath(import.meta.url)), '..'));
const BIN = join(PLUGIN, 'bin', 'fable-install');
const TRIAGE = join(PLUGIN, '..', 'atelier', 'triage.mjs');
const base = process.env.FABLE_TMP || tmpdir();
mkdirSync(base, { recursive: true });
const tmp = mkdtempSync(join(base, 'fable-install-test-'));
const LINKS = ['.claude/skills/fable-video', '.claude/agents/fable-author.md', '.claude/agents/fable-critic.md',
  '.codex/skills/fable-video', '.gemini/config/skills/fable-video', '.grok/skills/fable-video'];

let ok = 0, bad = 0;
const t = (name, cond, extra = '') => { if (cond) ok++; else { bad++; console.log(`FAIL ${name}${extra ? `\n${extra}` : ''}`); } };
const run = (args, home) => spawnSync(process.execPath, [BIN, ...args, ...(home ? ['--home', home] : [])], { encoding: 'utf8' });
const isLink = (p) => { try { return lstatSync(p).isSymbolicLink(); } catch { return false; } };
const exists = (p) => { try { lstatSync(p); return true; } catch { return false; } };

try {
  /* dry run: plans every link, writes nothing */
  const home = join(tmp, 'home'); mkdirSync(home);
  let r = run(['--dry-run'], home);
  t('dry-run exit 0', r.status === 0, r.stdout + r.stderr);
  t('dry-run lists 6 links', (r.stdout.match(/would create/g) || []).length === 6, r.stdout);
  t('dry-run writes nothing', readdirSync(home).length === 0);

  /* install, then every link points to this plugin */
  r = run([], home);
  t('install exit 0', r.status === 0, r.stdout + r.stderr);
  for (const l of LINKS) t(`link ${l}`, isLink(join(home, l)) && realpathSync(join(home, l)).startsWith(PLUGIN));
  t('skill link reaches SKILL.md', existsSync(join(home, '.codex/skills/fable-video/SKILL.md')));

  /* idempotent: a second run changes nothing */
  const before = LINKS.map((l) => readlinkSync(join(home, l)));
  r = run([], home);
  t('re-run exit 0', r.status === 0);
  t('re-run says unchanged x6', (r.stdout.match(/^unchanged/gm) || []).length === 6, r.stdout);
  t('re-run keeps links', LINKS.every((l, i) => readlinkSync(join(home, l)) === before[i]));

  /* --check: all 4 harnesses healthy (json, no doctor so the test needs no Chrome or voice) */
  r = run(['--check', '--no-doctor', '--json'], home);
  const c = JSON.parse(r.stdout);
  t('check exit 0', r.status === 0, r.stdout);
  t('check 4 harnesses ok', Object.keys(c.harnesses).length === 4 && Object.values(c.harnesses).every(Boolean), JSON.stringify(c.harnesses));
  r = run(['--check', '--no-doctor'], home);
  t('check text summary', /harnesses: 4\/4 installed and healthy/.test(r.stdout), r.stdout);

  /* a stale link (to elsewhere) is relinked; a broken one too */
  const other = join(tmp, 'other'); mkdirSync(other);
  rmSync(join(home, '.grok/skills/fable-video')); symlinkSync(other, join(home, '.grok/skills/fable-video'));
  rmSync(join(home, '.codex/skills/fable-video')); symlinkSync(join(tmp, 'gone'), join(home, '.codex/skills/fable-video'));
  r = run(['--check', '--no-doctor', '--harnesses', 'grok,codex'], home);
  t('check sees stale + broken', r.status === 1 && /^stale .*Grok/m.test(r.stdout) && /^broken .*Codex/m.test(r.stdout), r.stdout);
  r = run([], home);
  t('relink stale + broken', r.status === 0 && (r.stdout.match(/^relink/gm) || []).length === 2 && realpathSync(join(home, '.grok/skills/fable-video')) === PLUGIN, r.stdout);

  /* non-symlink safety: a real folder is never replaced without --force */
  const home2 = join(tmp, 'home2'); mkdirSync(join(home2, '.gemini/config/skills/fable-video'), { recursive: true });
  writeFileSync(join(home2, '.gemini/config/skills/fable-video/keep.txt'), 'mine');
  r = run([], home2);
  t('real folder blocks (exit 1)', r.status === 1 && /^blocked .*Gemini/m.test(r.stdout), r.stdout);
  t('real folder untouched', !isLink(join(home2, '.gemini/config/skills/fable-video')) && existsSync(join(home2, '.gemini/config/skills/fable-video/keep.txt')));
  t('others still linked', isLink(join(home2, '.grok/skills/fable-video')));
  r = run(['--check', '--no-doctor'], home2);
  t('check reports blocked', r.status === 1 && /^blocked .*Gemini/m.test(r.stdout), r.stdout);
  r = run(['--force'], home2);
  const bak = join(home2, '.fable', 'install-backup');
  const stamps = exists(bak) ? readdirSync(bak) : [];
  t('--force backs up then links', r.status === 0 && isLink(join(home2, '.gemini/config/skills/fable-video')) && stamps.length === 1
    && existsSync(join(bak, stamps[0], '.gemini/config/skills/fable-video/keep.txt')), r.stdout);
  t('backup is outside the skill folder', readdirSync(join(home2, '.gemini/config/skills')).join() === 'fable-video');

  /* --harnesses limits the work; a bad name is a usage error */
  const home3 = join(tmp, 'home3'); mkdirSync(home3);
  r = run(['--harnesses', 'codex'], home3);
  t('--harnesses codex only', r.status === 0 && isLink(join(home3, '.codex/skills/fable-video')) && !exists(join(home3, '.claude')), r.stdout);
  t('bad harness exit 2', run(['--harnesses', 'vim'], home3).status === 2);
  t('bad source exit 2', run(['--source', tmp], home3).status === 2);

  /* --uninstall removes only links to this plugin; a foreign link and a real folder stay */
  rmSync(join(home, '.grok/skills/fable-video')); symlinkSync(other, join(home, '.grok/skills/fable-video'));
  r = run(['--uninstall', '--dry-run'], home);
  t('uninstall dry-run keeps links', r.status === 0 && isLink(join(home, '.claude/skills/fable-video')), r.stdout);
  r = run(['--uninstall'], home);
  t('uninstall exit 0', r.status === 0, r.stdout + r.stderr);
  t('uninstall removed own links', LINKS.filter((l) => !l.startsWith('.grok')).every((l) => !exists(join(home, l))));
  t('uninstall kept foreign link', isLink(join(home, '.grok/skills/fable-video')) && realpathSync(join(home, '.grok/skills/fable-video')) === realpathSync(other));
  t('uninstall left the target alone', existsSync(join(PLUGIN, 'SKILL.md')) && existsSync(other));

  /* triage.mjs --json on a fake repo */
  if (!existsSync(TRIAGE)) console.log('triage: skipped (no atelier/triage.mjs next to this plugin)');
  else {
    const repo = join(tmp, 'repo'), w = (p, s) => { mkdirSync(dirname(join(repo, p)), { recursive: true }); writeFileSync(join(repo, p), s); };
    const head = '# Field notes\n\n## Open\n';
    w('atelier/cold-x/A/atelier/FIELD-NOTES.md', head + '- [x2] doc | L.axes | alpha:s.1 | label past box\n- [x1] lint | cutText | alpha:s.2 | zoom cuts the L.axes label\n\n## Done\n- [x9] kit | L.old | alpha:z.1 | fixed\n');
    w('atelier/cold-x/B/atelier/FIELD-NOTES.md', head + '- [x1] doc | L.axes | beta:t.3 | label reach unknown\n');
    w('atelier/cold-x/A/out/FIELD-NOTES.md', head + '- [x5] doc | L.out | alpha:q.1 | inside out/, must be skipped\n');
    const q = '| key | status | films | source | lines | contract | check |\n|---|---|---|---|---|---|---|\n';
    w('atelier/cold-x/A/atelier/harvest/queue.md', q + '| alpha:swapPair | proposed | 1 | films/alpha.js | 1-5 | two points trade places | generic |\n| alpha:cellGrid | flagged | 1 | films/alpha.js | 6-9 | cells | domain words: cells |\n');
    w('atelier/cold-x/B/atelier/harvest/queue.md', q + '| beta:swapPair | proposed | 1 | films/beta.js | 3-8 | two points trade places | generic |\n');
    w('.studio/backlog.md', '# Backlog\n\n## 1. First thing\n- What is wrong: it breaks.\n- Proof to show: a frame.\n\n## 2. Second\n- What is wrong: slow.\n\n## Done\n## 3. Old\n- What is wrong: gone.\n');
    const tr = (...a) => spawnSync(process.execPath, [TRIAGE, '--root', repo, ...a], { encoding: 'utf8' });
    let j = JSON.parse(tr('--json').stdout);
    const axes = j.notes.find((n) => n.ref === 'L.axes');
    t('triage merges L.axes x3 over 2 films', axes && axes.count === 3 && axes.films.length === 2 && axes.sources.length === 2, JSON.stringify(axes));
    t('triage sorts by count', j.notes[0].ref === 'L.axes');
    t('triage skips ## Done and out/', !j.notes.some((n) => n.ref === 'L.old' || n.ref === 'L.out'));
    t('triage clusters cutText with L.axes', j.clusters.length === 1 && j.clusters[0].count === 4, JSON.stringify(j.clusters));
    const sp = j.helpers.find((h) => h.name === 'swapPair'), cg = j.helpers.find((h) => h.name === 'cellGrid');
    t('triage groups swapPair over 2 domains', sp && sp.domains.length === 2 && sp.variability === 'generic' && /ready/.test(sp.readiness), JSON.stringify(sp));
    t('triage keeps flagged helper in film', cg && cg.variability === 'flagged' && /keep in film/.test(cg.readiness));
    t('triage backlog open items only', j.backlog.map((b) => b.n).join() === '1,2' && j.backlog[0].wrong === 'it breaks.', JSON.stringify(j.backlog));
    w('atelier/TRIAGE-LOG.md', '## Decisions\n- note | doc | L.axes | doc | x3 | fable/axes | 2026-12-01\n- helper | swapPair | defer | 1 | one film | 2026-12-01\n');
    j = JSON.parse(tr('--json').stdout);
    t('triage log settles L.axes', j.notes.find((n) => n.ref === 'L.axes').triage.state === 'settled');
    t('triage log: helper seen in more films comes back', j.helpers.find((h) => h.name === 'swapPair').triage.state === 'back');
    const md = tr().stdout;
    t('triage board has 3 buckets', /Bucket A/.test(md) && /Bucket B/.test(md) && /Bucket C/.test(md) && !/\| `L\.axes`/.test(md), md);
    t('triage --all shows settled', /\| `L\.axes` ✓ doc/.test(tr('--all').stdout));
    t('triage bad root exit 2', spawnSync(process.execPath, [TRIAGE, '--root', join(tmp, 'nope')], { encoding: 'utf8' }).status === 2);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
console.log(`install: ${ok}/${ok + bad} ok`);
process.exit(bad ? 1 : 0);
