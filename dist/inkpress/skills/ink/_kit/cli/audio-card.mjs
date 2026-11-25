import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './kit.mjs';
import { LOCKED_LOOK_FONTS } from './bundle.mjs';

const MIME_BY_EXT = {
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
};

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inlineLockedFontsCss() {
  const cssPath = path.join(ROOT, 'engine', 'vendor', 'fonts.css');
  const dir = path.dirname(cssPath);
  let css = fs.readFileSync(cssPath, 'utf8');
  css = css.replace(/@font-face\s*\{[^}]*\}/g, (block) => {
    const fm = block.match(/font-family:\s*['"]([^'"]+)['"]/i);
    if (fm && !LOCKED_LOOK_FONTS.has(fm[1])) return '';
    return block;
  });
  css = css.replace(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/g, (full, _q, rawUrl) => {
    const clean = rawUrl.trim();
    if (/^(data:|https?:|blob:)/i.test(clean)) return full;
    const abs = path.resolve(dir, clean.split(/[?#]/)[0]);
    if (!fs.existsSync(abs)) return full;
    const mime = MIME_BY_EXT[path.extname(abs).toLowerCase()] || 'application/octet-stream';
    const b64 = fs.readFileSync(abs).toString('base64');
    return `url("data:${mime};base64,${b64}")`;
  });
  return css.replace(/\n{3,}/g, '\n\n').replace(/<\/(style)/gi, '<\\/$1').trim();
}

/** Build a self-contained V4 Riso HTML Audio Card with embedded MP3 base64 and synced transcript. */
export function buildAudioCardHtml({
  title = 'Inkpress Audio Summary',
  mp3Buffer,
  segments = [],
  look = 'plate',
  pal = 'rose',
  tokens = null,
  meta = {},
}) {
  const fontsCss = inlineLockedFontsCss();
  const palTok = tokens?.palettes?.[pal] || tokens?.palettes?.rose || {};
  const paper = palTok.paper || '#F4ECDD';
  const paper2 = palTok.paper2 || '#EADFCB';
  const ink = palTok.ink || '#2B1A4F';
  const mute = palTok.mute || '#7A6A93';
  const c1 = palTok.c1 || '#EE4C8B';
  const c2 = palTok.c2 || '#6A4BA8';
  const c3 = palTok.c3 || '#D4276F';
  const bodyFont = look === 'poster' ? "'Space Grotesk', sans-serif" : "'Space Mono', monospace";

  const mp3Uri = `data:audio/mpeg;base64,${mp3Buffer.toString('base64')}`;
  const totalSec = Number(meta.durationSec || segments[segments.length - 1]?.endSec || 0);
  const slug = String(title || 'inkpress-audio').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'audio';

  const segRows = segments.map((s, idx) => {
    const spk = s.speaker ? `<span class="spk">${escapeHtml(s.speaker)}</span>` : '';
    const ts = `${Math.floor((s.startSec || 0) / 60)}:${String(Math.floor((s.startSec || 0) % 60)).padStart(2, '0')}`;
    return `<button type="button" class="seg" data-idx="${idx}" data-start="${(s.startSec || 0).toFixed(3)}" data-end="${(s.endSec || 0).toFixed(3)}">
      <span class="ts">${ts}</span>
      <span class="txt">${spk}${escapeHtml(s.text)}</span>
    </button>`;
  }).join('\n        ');

  const ticks = totalSec > 0 ? segments.slice(1).map((s) => {
    const pct = Math.max(0, Math.min(100, ((s.startSec || 0) / totalSec) * 100));
    return `<span class="tick" style="left:${pct.toFixed(2)}%"></span>`;
  }).join('') : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)} — Inkpress Audio</title>
  <style>
${fontsCss}
  </style>
  <style>
    :root {
      --paper: ${paper};
      --paper2: ${paper2};
      --ink: ${ink};
      --mute: ${mute};
      --c1: ${c1};
      --c2: ${c2};
      --c3: ${c3};
      --c1s: ${c1}55;
      --c1t: ${c1}24;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: var(--paper2);
      color: var(--ink);
      font-family: ${bodyFont};
      min-height: 100%;
    }
    .wrap {
      max-width: 780px;
      margin: 36px auto;
      padding: 0 20px 48px;
    }
    .card {
      background: var(--paper);
      border: 2.5px solid var(--ink);
      border-radius: 18px 11px 19px 10px / 11px 19px 10px 18px;
      box-shadow: 7px 7px 0 var(--c1s);
      padding: 26px 28px;
    }
    .kick {
      font-family: 'Space Mono', monospace;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: var(--c3);
      margin-bottom: 6px;
    }
    h1 {
      margin: 0 0 18px;
      font-family: 'Space Grotesk', sans-serif;
      font-size: 28px;
      line-height: 1.2;
      color: var(--ink);
    }
    .player {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 16px 18px;
      background: var(--paper2);
      border: 2px solid var(--ink);
      border-radius: 13px 8px 14px 7px;
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
    }
    .btn {
      appearance: none;
      font-family: 'Space Mono', monospace;
      font-weight: 700;
      font-size: 13px;
      color: var(--ink);
      background: var(--paper);
      border: 2px solid var(--ink);
      border-radius: 11px 7px 12px 6px;
      padding: 6px 12px;
      box-shadow: 3px 3px 0 var(--c1s);
      cursor: pointer;
      text-decoration: none;
    }
    .btn:hover { background: var(--c1t); }
    .btn:active { transform: translate(1.5px, 1.5px); box-shadow: 1.5px 1.5px 0 var(--c1s); }
    .btn.primary {
      background: var(--c1);
      color: #fff;
      min-width: 86px;
    }
    .scrub-wrap {
      position: relative;
      flex: 1 1 240px;
      display: flex;
      align-items: center;
    }
    .ticks {
      position: absolute;
      left: 6px;
      right: 6px;
      top: 50%;
      height: 10px;
      transform: translateY(-50%);
      pointer-events: none;
    }
    .tick {
      position: absolute;
      top: 0;
      width: 2px;
      height: 10px;
      background: var(--ink);
      opacity: 0.45;
    }
    input[type=range] {
      -webkit-appearance: none;
      appearance: none;
      width: 100%;
      background: transparent;
      height: 26px;
      margin: 0;
      position: relative;
      z-index: 1;
      --p: 0%;
    }
    input[type=range]::-webkit-slider-runnable-track {
      height: 10px;
      border: 2px solid var(--ink);
      border-radius: 7px 5px 8px 4px;
      background: linear-gradient(90deg, var(--c1) 0 var(--p), var(--paper) var(--p) 100%);
    }
    input[type=range]::-webkit-slider-thumb {
      -webkit-appearance: none;
      width: 18px;
      height: 18px;
      margin-top: -6px;
      border-radius: 50%;
      background: var(--c2);
      border: 2px solid var(--ink);
    }
    .time {
      font-family: 'Space Mono', monospace;
      font-size: 13px;
      color: var(--ink);
      min-width: 92px;
      text-align: right;
    }
    .transcript {
      margin-top: 20px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .seg {
      display: grid;
      grid-template-columns: 52px 1fr;
      gap: 12px;
      align-items: baseline;
      text-align: left;
      width: 100%;
      padding: 10px 12px;
      background: transparent;
      border: 1.5px solid transparent;
      border-left: 4px solid transparent;
      border-radius: 8px;
      color: var(--ink);
      font-family: 'Space Grotesk', sans-serif;
      font-size: 16px;
      line-height: 1.48;
      cursor: pointer;
    }
    .seg:hover {
      background: var(--paper2);
    }
    .seg.active {
      background: var(--c1t);
      border-color: var(--c1);
      border-left-width: 5px;
    }
    .ts {
      font-family: 'Space Mono', monospace;
      font-size: 12px;
      color: var(--mute);
    }
    .spk {
      display: inline-block;
      margin-right: 8px;
      padding: 1px 7px;
      border-radius: 6px;
      background: var(--paper2);
      border: 1.5px solid var(--ink);
      font-family: 'Space Mono', monospace;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      color: var(--c3);
    }
    .meta {
      margin-top: 18px;
      padding-top: 12px;
      border-top: 1.5px dashed var(--mute);
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
      font-family: 'Space Mono', monospace;
      font-size: 12px;
      color: var(--mute);
    }
  </style>
</head>
<body>
  <main class="wrap">
    <article class="card">
      <div class="kick">Inkpress Audio Card</div>
      <h1>${escapeHtml(title)}</h1>
      <div class="player">
        <audio id="aud" preload="metadata" src="${mp3Uri}"></audio>
        <div class="row">
          <button type="button" class="btn primary" id="pp">&#9654; Play</button>
          <button type="button" class="btn" id="back5">-5s</button>
          <button type="button" class="btn" id="fwd5">+5s</button>
          <div class="scrub-wrap">
            <div class="ticks">${ticks}</div>
            <input type="range" id="scrub" min="0" max="1000" value="0" aria-label="Seek">
          </div>
          <span class="time" id="tm">0:00 / 0:00</span>
        </div>
        <div class="row">
          <button type="button" class="btn" id="spd">1.0x</button>
          <a class="btn" href="${mp3Uri}" download="${escapeHtml(slug)}.mp3">Download MP3</a>
        </div>
      </div>
      <div class="transcript" id="tr">
        ${segRows}
      </div>
      <div class="meta">
        <span>engine: ${escapeHtml(meta.engine || 'auto')} · voice: ${escapeHtml(meta.voice || 'tutor')}</span>
        <span>${segments.length} segment${segments.length === 1 ? '' : 's'} · ${totalSec.toFixed(1)}s</span>
      </div>
    </article>
  </main>
  <script>
  (function () {
    var aud = document.getElementById('aud');
    var pp = document.getElementById('pp');
    var back5 = document.getElementById('back5');
    var fwd5 = document.getElementById('fwd5');
    var scrub = document.getElementById('scrub');
    var tm = document.getElementById('tm');
    var spd = document.getElementById('spd');
    var segs = Array.from(document.querySelectorAll('.seg'));
    var speeds = [0.85, 1.0, 1.25, 1.5];
    var speedIdx = 1;
    var durGuess = ${JSON.stringify(totalSec)};

    function fmt(sec) {
      var s = Math.max(0, Math.floor(sec || 0));
      return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    }

    function sync() {
      var dur = (aud.duration && isFinite(aud.duration)) ? aud.duration : durGuess;
      var cur = aud.currentTime || 0;
      var pct = dur > 0 ? Math.max(0, Math.min(100, (cur / dur) * 100)) : 0;
      scrub.value = String(Math.round(pct * 10));
      scrub.style.setProperty('--p', pct.toFixed(2) + '%');
      tm.textContent = fmt(cur) + ' / ' + fmt(dur);
      pp.innerHTML = aud.paused ? '&#9654; Play' : '&#10074;&#10074; Pause';
      segs.forEach(function (el) {
        var a = Number(el.dataset.start || 0);
        var b = Number(el.dataset.end || 0);
        el.classList.toggle('active', cur >= a - 0.03 && cur < b);
      });
    }

    pp.onclick = function () {
      if (aud.paused) aud.play();
      else aud.pause();
    };
    back5.onclick = function () { aud.currentTime = Math.max(0, (aud.currentTime || 0) - 5); sync(); };
    fwd5.onclick = function () {
      var dur = (aud.duration && isFinite(aud.duration)) ? aud.duration : durGuess;
      aud.currentTime = Math.min(dur, (aud.currentTime || 0) + 5);
      sync();
    };
    scrub.oninput = function () {
      var dur = (aud.duration && isFinite(aud.duration)) ? aud.duration : durGuess;
      aud.currentTime = (Number(scrub.value) / 1000) * dur;
      sync();
    };
    spd.onclick = function () {
      speedIdx = (speedIdx + 1) % speeds.length;
      aud.playbackRate = speeds[speedIdx];
      spd.textContent = speeds[speedIdx].toFixed(speeds[speedIdx] === 1 || speeds[speedIdx] === 1.5 ? 1 : 2) + 'x';
    };
    segs.forEach(function (el) {
      el.onclick = function () {
        aud.currentTime = Number(el.dataset.start || 0);
        aud.play();
      };
    });
    aud.addEventListener('timeupdate', sync);
    aud.addEventListener('play', sync);
    aud.addEventListener('pause', sync);
    aud.addEventListener('ended', sync);
    aud.addEventListener('loadedmetadata', sync);
    sync();
  })();
  </script>
</body>
</html>
`;
}
