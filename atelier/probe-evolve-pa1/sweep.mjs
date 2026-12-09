#!/usr/bin/env node
// Backward-compatibility fingerprint sweep for Fable evolve sprint.
// Loads every archived film silently (no run.jsonl, no writes into any film folder),
// recording per-beat { mark, cam, issues, warnings } at beat end.
// Usage:
//   node atelier/probe-evolve-pa1/sweep.mjs --out atelier/probe-evolve-pa1/base.json [--extra <projectDir>]
//   node atelier/probe-evolve-pa1/sweep.mjs --diff atelier/probe-evolve-pa1/base.json atelier/probe-evolve-pa1/head.json
import { existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launch, killAll } from '../../plugin-fable/kit/tools/chrome.mjs';
import { loadFilm } from '../../plugin-fable/kit/tools/film.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

function collectFilms(extraDirs) {
  const list = [];
  // 1. plugin-fable/examples/*.js
  const exDir = join(ROOT, 'plugin-fable', 'examples');
  if (existsSync(exDir)) {
    for (const f of readdirSync(exDir).filter((x) => x.endsWith('.js')).sort()) {
      const id = basename(f, '.js');
      list.push({
        key: `examples/${id}`,
        fp: { dir: exDir, id, file: join(exDir, f), out: join('/tmp', 'fable-sweep-unused', id) }
      });
    }
  }
  // 2. Project dirs with films/*.js
  const projRoots = [
    join(ROOT, 'atelier', 'cold-v3'),
    join(ROOT, 'atelier', 'cold-overhaul')
  ];
  const projects = [];
  for (const r of projRoots) {
    if (!existsSync(r)) continue;
    for (const sub of readdirSync(r).sort()) {
      const p = join(r, sub);
      if (existsSync(join(p, 'films'))) projects.push({ label: relative(ROOT, p), dir: p });
    }
  }
  const neonOrch = join(ROOT, 'atelier', 'cold', 'mod33-neon-orch');
  if (existsSync(join(neonOrch, 'films'))) {
    projects.push({ label: 'atelier/cold/mod33-neon-orch', dir: neonOrch });
  }
  for (const ex of extraDirs) {
    const abs = resolve(ex);
    if (existsSync(join(abs, 'films'))) {
      projects.push({ label: `extra:${basename(abs)}`, dir: abs });
    }
  }
  for (const { label, dir } of projects) {
    const fdir = join(dir, 'films');
    for (const f of readdirSync(fdir).filter((x) => x.endsWith('.js')).sort()) {
      const id = basename(f, '.js');
      list.push({
        key: `${label}/${id}`,
        fp: { dir, id, file: join(fdir, f), out: join('/tmp', 'fable-sweep-unused', id) }
      });
    }
  }
  return list;
}

function diffSweeps(basePath, headPath) {
  const base = JSON.parse(readFileSync(basePath, 'utf8'));
  const head = JSON.parse(readFileSync(headPath, 'utf8'));
  const allKeys = [...new Set([...Object.keys(base.films), ...Object.keys(head.films)])].sort();
  let changedFilms = 0, changedBeats = 0;
  for (const k of allKeys) {
    const a = base.films[k], b = head.films[k];
    if (!a || !b) {
      console.log(`FILM ${!a ? 'ADDED' : 'REMOVED'}: ${k}`);
      changedFilms++;
      continue;
    }
    if (a.error || b.error) {
      if (a.error !== b.error) {
        console.log(`FILM ERROR DIFF: ${k} | base=${a.error} head=${b.error}`);
        changedFilms++;
      }
      continue;
    }
    const diffs = [];
    const n = Math.max(a.beats.length, b.beats.length);
    for (let i = 0; i < n; i++) {
      const ba = a.beats[i], bb = b.beats[i];
      if (JSON.stringify(ba) !== JSON.stringify(bb)) {
        const why = [];
        if (!ba || !bb) why.push('count');
        else {
          if (ba.mark !== bb.mark) why.push('mark');
          if (JSON.stringify(ba.cam) !== JSON.stringify(bb.cam)) why.push(`cam ${JSON.stringify(ba.cam)}->${JSON.stringify(bb.cam)}`);
          if (JSON.stringify(ba.issues) !== JSON.stringify(bb.issues)) why.push(`issues ${JSON.stringify(ba.issues)}->${JSON.stringify(bb.issues)}`);
          if (JSON.stringify(ba.warnings) !== JSON.stringify(bb.warnings)) why.push(`warnings ${JSON.stringify(ba.warnings)}->${JSON.stringify(bb.warnings)}`);
        }
        diffs.push(`  ${(ba || bb).at}: ${why.join('; ')}`);
      }
    }
    if (diffs.length) {
      changedFilms++;
      changedBeats += diffs.length;
      console.log(`DIFF ${k} (${diffs.length}/${n} beats):`);
      for (const d of diffs.slice(0, 20)) console.log(d);
      if (diffs.length > 20) console.log(`  ... +${diffs.length - 20} more`);
    }
  }
  console.log(`\nSweep diff (${base.headSha.slice(0, 7)} -> ${head.headSha.slice(0, 7)}): ${allKeys.length} films, ${changedFilms} changed films, ${changedBeats} changed beats`);
  return changedBeats;
}

async function runSweep(outPath, extraDirs) {
  const headSha = execSync('git rev-parse HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
  const films = collectFilms(extraDirs);
  const b = await launch();
  const result = { schema: 'fable.sweep/1', headSha, ts: new Date().toISOString(), films: {} };
  const t0 = Date.now();
  try {
    for (const { key, fp } of films) {
      let pg;
      try {
        const loaded = await loadFilm(b, fp, { silent: true });
        pg = loaded.pg;
        const info = loaded.info;
        const beats = await pg.eval(`(() => {
          const info = __film.info();
          const out = [];
          for (const s of info.shots) {
            for (let m = 0; m < s.beats.length; m++) {
              const bt = s.beats[m];
              const endT = m === s.beats.length - 1 ? s.dur : bt.start + bt.dur;
              const mark = __film.mark(s.i, endT);
              const res = __film.lintBeat(s.i, m);
              out.push({
                at: String(s.i + 1).padStart(2, '0') + '.' + (m + 1) + ' ' + s.id,
                mark,
                cam: res.cam,
                issues: (res.issues || []).map((x) => x.rule + (x.text ? ':' + x.text : '')),
                warnings: (res.warnings || []).map((x) => x.rule)
              });
            }
          }
          return out;
        })()`);
        result.films[key] = { beats };
        console.log(`  ok  ${key.padEnd(46)} (${beats.length} beats)`);
      } catch (err) {
        result.films[key] = { error: String(err && err.message || err) };
        console.log(`  ERR ${key}: ${result.films[key].error}`);
      }
    }
  } finally {
    killAll();
  }
  mkdirSync(dirname(resolve(outPath)), { recursive: true });
  writeFileSync(resolve(outPath), JSON.stringify(result, null, 2) + '\n');
  const totalBeats = Object.values(result.films).reduce((a, f) => a + (f.beats ? f.beats.length : 0), 0);
  console.log(`\nSaved ${outPath} (${films.length} films, ${totalBeats} beats, ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
}

const args = process.argv.slice(2);
if (args[0] === '--diff') {
  if (!args[1] || !args[2]) { console.error('usage: sweep.mjs --diff <base.json> <head.json>'); process.exit(2); }
  diffSweeps(args[1], args[2]);
} else {
  let outPath = null;
  const extraDirs = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--out') outPath = args[++i];
    else if (args[i] === '--extra') extraDirs.push(args[++i]);
  }
  if (!outPath) { console.error('usage: sweep.mjs --out <path> [--extra <dir>]'); process.exit(2); }
  runSweep(outPath, extraDirs).catch((e) => { console.error(e); killAll(); process.exit(1); });
}
