import fs from 'node:fs';

/** Maximum normalized peak for subtle teaching earcons (~ -17.1 dBFS, safely below -16 dBFS). */
export const SUBTLE_EARCON_MAX_PEAK = 0.14;

/** Concatenate an array of Int16Array chunks into a single Int16Array. */
export function concatInt16(arrays) {
  let total = 0;
  for (const a of arrays) {
    if (a && a.length) total += a.length;
  }
  const out = new Int16Array(total);
  let off = 0;
  for (const a of arrays) {
    if (!a || !a.length) continue;
    out.set(a, off);
    off += a.length;
  }
  return out;
}

/** Create an exact zero-sample PCM Int16Array silence buffer for `sec` seconds at `sampleRate`. */
export function createSilenceSamples(sec, sampleRate = 48000) {
  const n = Math.max(0, Math.round(Number(sec || 0) * Number(sampleRate || 48000)));
  return new Int16Array(n);
}

/** Measure normalized peak amplitude in [0, 1] across PCM samples. */
export function measurePeak(samples) {
  if (!samples || !samples.length) return 0;
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]) / 32768;
    if (a > peak) peak = a;
  }
  return peak;
}

/** Parse a PCM 16-bit mono/stereo WAV buffer or file path into Int16Array samples. */
export function readWav(fileOrBuf) {
  const buf = Buffer.isBuffer(fileOrBuf) ? fileOrBuf : fs.readFileSync(fileOrBuf);
  if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('Invalid WAV header');
  }
  let offset = 12;
  let audioFormat = 1;
  let numChannels = 1;
  let sampleRate = 48000;
  let bitsPerSample = 16;
  let dataStart = -1;
  let dataSize = 0;

  while (offset + 8 <= buf.length) {
    const id = buf.toString('ascii', offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    const body = offset + 8;
    if (id === 'fmt ' && body + 16 <= buf.length) {
      audioFormat = buf.readUInt16LE(body);
      numChannels = buf.readUInt16LE(body + 2);
      sampleRate = buf.readUInt32LE(body + 4);
      bitsPerSample = buf.readUInt16LE(body + 14);
    } else if (id === 'data') {
      dataStart = body;
      dataSize = Math.min(size, buf.length - body);
      break;
    }
    offset = body + size + (size % 2);
  }

  if (dataStart < 0) throw new Error('WAV missing data chunk');
  if (audioFormat !== 1 || bitsPerSample !== 16) {
    throw new Error(`Unsupported WAV format (format=${audioFormat}, bits=${bitsPerSample}); expected PCM s16le`);
  }

  const totalFrames = Math.floor(dataSize / (2 * numChannels));
  const samples = new Int16Array(totalFrames);
  if (numChannels === 1) {
    for (let i = 0; i < totalFrames; i++) {
      samples[i] = buf.readInt16LE(dataStart + i * 2);
    }
  } else {
    for (let i = 0; i < totalFrames; i++) {
      let sum = 0;
      for (let ch = 0; ch < numChannels; ch++) {
        sum += buf.readInt16LE(dataStart + (i * numChannels + ch) * 2);
      }
      samples[i] = Math.round(sum / numChannels);
    }
  }
  return { sampleRate, numChannels: 1, samples };
}

/** Encode mono PCM s16le Int16Array into a canonical WAV Buffer. */
export function encodeWav(samples, sampleRate = 48000) {
  const arr = samples instanceof Int16Array ? samples : Int16Array.from(samples);
  const dataBytes = arr.length * 2;
  const buf = Buffer.allocUnsafe(44 + dataBytes);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(dataBytes, 40);
  for (let i = 0; i < arr.length; i++) {
    buf.writeInt16LE(arr[i], 44 + i * 2);
  }
  return buf;
}

/** Trim leading and trailing silence below thresholdDb while preserving padSamples on each end. */
export function trimSilence(samples, padSamples = 2400, thresholdDb = -50) {
  const arr = samples instanceof Int16Array ? samples : Int16Array.from(samples);
  if (arr.length === 0) return arr;
  const thresh = Math.round(32767 * Math.pow(10, thresholdDb / 20));
  let first = -1;
  let last = -1;
  for (let i = 0; i < arr.length; i++) {
    if (Math.abs(arr[i]) > thresh) {
      first = i;
      break;
    }
  }
  if (first === -1) return new Int16Array(0);
  for (let i = arr.length - 1; i >= first; i--) {
    if (Math.abs(arr[i]) > thresh) {
      last = i;
      break;
    }
  }
  const start = Math.max(0, first - padSamples);
  const end = Math.min(arr.length, last + 1 + padSamples);
  return arr.slice(start, end);
}

/** Synthesize subtle procedural Riso earcons (tick, chime, ponder, pop), peak strictly <= 0.14 (-17.1 dBFS). */
export function synthEarcon(kind, sampleRate = 48000, opts = {}) {
  const reqPeak = opts && Number.isFinite(Number(opts.maxPeak)) ? Number(opts.maxPeak) : SUBTLE_EARCON_MAX_PEAK;
  const peakCap = Math.max(0, Math.min(SUBTLE_EARCON_MAX_PEAK, reqPeak));
  const maxAmp = Math.floor(32767 * peakCap); // <= 4587 at 0.14 (~ -17.1 dBFS)
  let durSec = 0.04;
  if (kind === 'tick') durSec = 0.035;
  else if (kind === 'chime') durSec = 0.28;
  else if (kind === 'ponder') durSec = 0.24;
  else if (kind === 'pop') durSec = 0.055;
  else throw new Error(`Unknown earcon kind: ${kind}`);

  const len = Math.max(1, Math.round(durSec * sampleRate));
  const out = new Int16Array(len);

  let phase1 = 0;
  let phase2 = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const u = i / len;
    let val = 0;

    if (kind === 'tick') {
      const env = Math.sin(Math.min(1, u * 8) * Math.PI * 0.5) * Math.exp(-t * 95);
      val = (Math.sin(2 * Math.PI * 920 * t) * 0.6 + Math.sin(2 * Math.PI * 1650 * t) * 0.35) * env;
    } else if (kind === 'chime') {
      const attack = Math.min(1, t / 0.008);
      const env = attack * Math.exp(-t * 10.5);
      val = (Math.sin(2 * Math.PI * 523.25 * t) * 0.65 + Math.sin(2 * Math.PI * 783.99 * t) * 0.35) * env;
    } else if (kind === 'ponder') {
      const half = durSec * 0.48;
      if (t < half) {
        const lt = t;
        const env = Math.min(1, lt / 0.008) * Math.exp(-lt * 16);
        phase1 += (2 * Math.PI * 392.0) / sampleRate;
        val = Math.sin(phase1) * env * 0.85;
      } else {
        const lt = t - half;
        const env = Math.min(1, lt / 0.008) * Math.exp(-lt * 14);
        phase2 += (2 * Math.PI * 493.88) / sampleRate;
        val = Math.sin(phase2) * env * 0.9;
      }
    } else if (kind === 'pop') {
      const freq = 260 + 260 * u;
      phase1 += (2 * Math.PI * freq) / sampleRate;
      const env = Math.sin(Math.min(1, u * 6) * Math.PI * 0.5) * Math.exp(-t * 52);
      val = Math.sin(phase1) * env;
    }

    const fadeOut = i > len - 120 ? (len - i) / 120 : 1;
    out[i] = Math.round(Math.max(-1, Math.min(1, val * fadeOut)) * maxAmp);
  }
  return out;
}

/** Mix clips and earcon SFX onto a single mono 48 kHz Int16Array timeline with soft limiting. */
export function assembleTimeline({ sampleRate = 48000, totalSamples = 0, clips = [], sfx = [], maxSfxPeak = SUBTLE_EARCON_MAX_PEAK } = {}) {
  let needed = Math.max(1, Math.round(totalSamples));
  for (const c of clips) {
    if (!c?.samples) continue;
    needed = Math.max(needed, Math.round(c.startSample || 0) + c.samples.length);
  }
  for (const s of sfx) {
    if (!s?.kind) continue;
    const ear = synthEarcon(s.kind, sampleRate);
    needed = Math.max(needed, Math.round(s.startSample || 0) + ear.length);
  }

  const mix = new Float64Array(needed);

  for (const c of clips) {
    if (!c?.samples?.length) continue;
    const start = Math.max(0, Math.round(c.startSample || 0));
    const gain = c.gain != null ? Number(c.gain) : 1.0;
    for (let i = 0; i < c.samples.length && start + i < needed; i++) {
      mix[start + i] += (c.samples[i] / 32768) * gain;
    }
  }

  const earconCache = new Map();
  for (const s of sfx) {
    if (!s?.kind) continue;
    let ear = earconCache.get(s.kind);
    if (!ear) {
      ear = synthEarcon(s.kind, sampleRate);
      earconCache.set(s.kind, ear);
    }
    const earPeak = measurePeak(ear);
    const start = Math.max(0, Math.round(s.startSample || 0));
    const reqGain = s.gain != null ? Number(s.gain) : 0.9;
    const peakCap = s.maxPeak != null ? Number(s.maxPeak) : maxSfxPeak;
    const gain = (earPeak > 0 && Number.isFinite(peakCap) && peakCap > 0)
      ? Math.min(reqGain, peakCap / earPeak)
      : reqGain;
    for (let i = 0; i < ear.length && start + i < needed; i++) {
      mix[start + i] += (ear[i] / 32768) * gain;
    }
  }

  const out = new Int16Array(needed);
  for (let i = 0; i < needed; i++) {
    let v = mix[i];
    if (v > 0.92 || v < -0.92) {
      const sign = v < 0 ? -1 : 1;
      v = sign * (0.92 + 0.08 * Math.tanh((Math.abs(v) - 0.92) / 0.08));
    }
    out[i] = Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
  }
  return out;
}
