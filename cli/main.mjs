import fs from 'node:fs';
import path from 'node:path';
import { runBuild } from './build.mjs';
import { runAudio } from './audio.mjs';
import { runCatalog } from './catalog.mjs';
import { getStateDir } from './kit.mjs';
import { runCard, runCards } from './cards.mjs';
import { runInit } from './init.mjs';
import { runLessonLint } from './lesson-lint.mjs';
import { runCheck, runKeep, runParts, runProfile, runTokens } from './meta.mjs';
import { runPick } from './pick.mjs';
import { runLearnerCmd } from './profile.mjs';
import { runSeries } from './series.mjs';
import { runLesson } from './lesson.mjs';
import { runVideo } from './video.mjs';

const BOOL_FLAGS = new Set([
  'write', 'why', 'help', 'force', 'tour', 'slot', 'close', 'compact', 'json',
  'strict-v8', 'all', 'audio', 'offline', 'dialogue', 'captions', 'caption', 'manifest',
  'draft', 'adaptive-wpm', 'check-gate6', 'skip-audit', 'no-python', 'visual',
  'cloud', 'dry-run', 'no-dedup', 'mid', 'no-mid', 'force-visual', 'video-only', 'no-direct-mux', 'strip',
]);
const MULTI_FLAGS = new Set([
  'set', 'block', 'confirm-knows', 'add-confusion', 'prereqs', 'new-idea', 'analogy', 'template',
]);

export function parseArgs(argv) {
  const pos = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') {
      flags.help = true;
      continue;
    }
    if (a === '--') {
      pos.push(...argv.slice(i + 1));
      break;
    }
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 2) {
        const k = a.slice(2, eq);
        const v = a.slice(eq + 1);
        if (MULTI_FLAGS.has(k)) {
          if (!Array.isArray(flags[k])) flags[k] = [];
          flags[k].push(v);
        } else {
          flags[k] = v;
        }
        continue;
      }
      const k = a.slice(2);
      if (BOOL_FLAGS.has(k)) {
        flags[k] = true;
        continue;
      }
      if (i + 1 >= argv.length) {
        throw new Error(`flag --${k} requires a value`);
      }
      const v = argv[++i];
      if (MULTI_FLAGS.has(k)) {
        if (!Array.isArray(flags[k])) flags[k] = [];
        flags[k].push(v);
      } else {
        flags[k] = v;
      }
      continue;
    }
    pos.push(a);
  }
  if (flags.caption && flags.captions == null) flags.captions = true;
  return { pos, flags };
}

const USAGE = 'usage: ink <pick|catalog|init|build|check|card|cards|parts|tokens|keep|profile|learner|series|lesson|audio|video> [args]';

// What to do about an error nobody caught: one plain fix, never a stack trace (that goes to crash.log).
function fixFor(err) {
  const msg = String((err && err.message) || err || '');
  const code = err && err.code;
  const where = err && err.path ? ` ${err.path}` : '';
  if (/ffmpeg/i.test(msg) || (err && err.path === 'ffmpeg')) return 'install ffmpeg and put it on PATH, or use --format html';
  if (/chrome/i.test(msg)) return 'install Google Chrome, or set INKPRESS_CHROME to the Chrome program';
  if (code === 'EACCES' || code === 'EPERM' || code === 'EROFS') return `make${where} writable, or pass --out to a folder you own`;
  if (code === 'EISDIR') return `${where.trim() || 'that path'} is a folder: give a file name`;
  if (code === 'ENOENT') return `check that${where} exists`;
  if (code === 'ENOSPC') return 'free some disk space and run again';
  return 'run once more; if it fails again, give this line to the user';
}

function reportCrash(err) {
  let logPath = '';
  try {
    const stateDir = getStateDir();
    fs.mkdirSync(stateDir, { recursive: true });
    logPath = path.join(stateDir, 'crash.log');
    fs.appendFileSync(logPath, `[${new Date().toISOString()}] ${(err && err.stack) || String(err)}\n`, 'utf8');
  } catch {
    logPath = '';
  }
  const what = String((err && err.message) || err || 'unexpected error').replace(/\s+/g, ' ').trim();
  console.log(`ERR ${what} | fix: ${fixFor(err)}${logPath ? ` (log: ${logPath})` : ''}`);
}

let crashHooked = false;
function hookCrashes() {
  if (crashHooked) return;
  crashHooked = true;
  const onCrash = (err) => { reportCrash(err); process.exit(1); };
  process.on('uncaughtException', onCrash);
  process.on('unhandledRejection', onCrash);
}

export async function runCli(argv) {
  hookCrashes();
  try {
    return await dispatch(argv);
  } catch (err) {
    reportCrash(err);
    return 1;
  }
}

async function dispatch(argv) {
  const [cmd, ...rest] = argv;
  if (!cmd || cmd === '-h' || cmd === '--help') {
    console.log(USAGE);
    return cmd ? 0 : 1;
  }

  if (cmd === 'catalog') {
    return runCatalog(rest);
  }

  let parsed;
  try {
    parsed = parseArgs(rest);
  } catch (err) {
    console.log(`${err.message} | fix: give the flag a value, e.g. --out figs/x.json`);
    return 1;
  }
  const { pos, flags } = parsed;

  switch (cmd) {
    case 'check':
      return runCheck(pos, flags);
    case 'pick':
      return runPick(flags);
    case 'init':
      return runInit(flags);
    case 'build':
      return await runBuild(pos, flags);
    case 'card':
      return runCard(pos, flags);
    case 'cards':
      return runCards(flags);
    case 'parts':
      return runParts(flags);
    case 'tokens':
      return runTokens(flags);
    case 'keep':
      return runKeep(pos, flags);
    case 'profile':
      return runProfile(flags);
    case 'learner':
      return runLearnerCmd(pos, flags);
    case 'series':
      return runSeries(pos, flags);
    case 'lesson':
      if (pos[0] === 'lint' && !flags.help) {
        return runLessonLint(pos[1], flags);
      }
      return await runLesson(pos, flags);
    case 'audio':
      return await runAudio(pos, flags);
    case 'video':
      return await runVideo(pos, flags);
    default:
      console.log(`unknown command ${JSON.stringify(cmd)} | fix: ${USAGE}`);
      return 1;
  }
}
