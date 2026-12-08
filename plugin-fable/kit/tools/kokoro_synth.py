#!/usr/bin/env python3
"""Batch Kokoro ONNX synthesizer for Inkpress audio.

Reads either stdin JSON:
  {"model": "...", "voices": "...", "jobs": [{"text": "...", "voice": "af_heart", "speed": 1.0, "lang": "en-us", "out": "..."}]}
  (a job may pass "segments": ["...", "..."] and "pause": 0.62 instead of "text": each sentence is trimmed to
  30 ms quiet outer edges with a 5 ms fade-in/out and joined by "pause" seconds of silence)
or CLI flags (--model --voices --text --voice --speed --lang --out).
Loads Kokoro once per process and writes 24 kHz mono WAV files.
"""
import argparse
import inspect
import json
import os
import sys
import wave
from pathlib import Path

_threads = str(min(4, os.cpu_count() or 4))
os.environ.setdefault("OMP_NUM_THREADS", _threads)
os.environ.setdefault("OPENBLAS_NUM_THREADS", _threads)
os.environ.setdefault("MKL_NUM_THREADS", _threads)
os.environ.setdefault("ORT_INTRA_OP_NUM_THREADS", _threads)

from kokoro_onnx import Kokoro  # noqa: E402

try:
    import soundfile as sf  # noqa: E402
except Exception:
    sf = None

import numpy as np  # noqa: E402


def write_wav(out_path: str, samples, sample_rate: int):
    Path(out_path).parent.mkdir(parents=True, exist_ok=True)
    tmp = f"{out_path}.tmp.{os.getpid()}"
    try:
        if sf is not None:
            sf.write(tmp, samples, sample_rate, format="WAV")
        else:
            arr = np.asarray(samples, dtype=np.float32)
            arr = np.clip(arr, -1.0, 1.0)
            pcm = (arr * 32767.0).astype("<i2")
            with wave.open(tmp, "wb") as wf:
                wf.setnchannels(1)
                wf.setsampwidth(2)
                wf.setframerate(int(sample_rate))
                wf.writeframes(pcm.tobytes())
        os.replace(tmp, out_path)
    except BaseException:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise


# Deterministic outer quiet-edge trim: Kokoro's built-in trim=True still leaves ~75 ms leading and ~245 ms trailing
# near-silence; trimming to exact 30 ms lead/trail with a 5 ms linear fade makes heard pauses match nominal timing.
EDGE_THRESHOLD = 0.002
EDGE_PAD_SEC = 0.03
EDGE_FADE_SEC = 0.005


def trim_edges(samples, sample_rate: int, threshold: float = EDGE_THRESHOLD,
               pad_sec: float = EDGE_PAD_SEC, fade_sec: float = EDGE_FADE_SEC):
    arr = np.asarray(samples, dtype=np.float32)
    nz = np.flatnonzero(np.abs(arr) > threshold)
    if len(nz) == 0:
        return arr
    pad = int(round(sample_rate * pad_sec))
    first = int(nz[0])
    last = int(nz[-1])
    start = first - pad
    end = last + 1 + pad
    front_pad = max(0, -start)
    back_pad = max(0, end - len(arr))
    sliced = arr[max(0, start):min(len(arr), end)].copy()
    if front_pad or back_pad:
        sliced = np.concatenate([
            np.zeros(front_pad, dtype=np.float32),
            sliced,
            np.zeros(back_pad, dtype=np.float32),
        ])
    fade = min(int(round(sample_rate * fade_sec)), len(sliced) // 2)
    if fade > 0:
        ramp = np.linspace(0.0, 1.0, fade, dtype=np.float32)
        sliced[:fade] *= ramp
        sliced[-fade:] *= ramp[::-1]
    return sliced


# the kokoro_onnx defaults the approved voice was made with (kokoro_onnx create(): trim=True, sentence_pause=0.25,
# clause_pause=0.1, continuous=False); passed explicitly so a kokoro_onnx upgrade cannot change the sound silently.
# Only the names the installed create() accepts are passed.
PINNED_CREATE = {"trim": True, "sentence_pause": 0.25, "clause_pause": 0.1, "continuous": False}


def pinned_kwargs(create) -> dict:
    try:
        params = inspect.signature(create).parameters
    except (TypeError, ValueError):
        return {}
    if any(p.kind == inspect.Parameter.VAR_KEYWORD for p in params.values()):
        return {}
    return {k: v for k, v in PINNED_CREATE.items() if k in params}


def run_jobs(model_path: str, voices_path: str, jobs: list):
    kokoro = Kokoro(model_path, voices_path)
    pinned = pinned_kwargs(kokoro.create)
    known = set(kokoro.get_voices()) if hasattr(kokoro, "get_voices") else None
    results = []
    for job in jobs:
        segments = [str(x).strip() for x in (job.get("segments") or []) if str(x).strip()]
        if not segments:
            text = str(job.get("text") or "").strip()
            if not text:
                raise ValueError("Empty text in kokoro_synth job")
            segments = [text]
        pause = max(0.0, float(job.get("pause") or 0.0))
        voice = str(job.get("voice") or "af_heart")
        if known is not None and voice not in known:
            sys.stderr.write(f"UNKNOWN_VOICE={voice}\n")
            raise SystemExit(2)
        speed = float(job.get("speed") or 1.0)
        lang = str(job.get("lang") or ("en-gb" if voice.startswith("b") else "en-us"))
        out = str(job["out"])
        parts, sample_rate = [], 24000
        for k, seg in enumerate(segments):
            samples, sample_rate = kokoro.create(seg, voice=voice, speed=speed, lang=lang, **pinned)
            samples = trim_edges(samples, int(sample_rate))
            if k > 0 and pause > 0:
                parts.append(np.zeros(int(round(sample_rate * pause)), dtype=np.float32))
            parts.append(samples)
        samples = parts[0] if len(parts) == 1 else np.concatenate(parts)
        write_wav(out, samples, sample_rate)
        results.append({
            "out": out,
            "sampleRate": int(sample_rate),
            "sampleCount": int(len(samples)),
        })
    return results


def main():
    parser = argparse.ArgumentParser(description="Batch Kokoro ONNX TTS helper")
    parser.add_argument("--model", help="Path to kokoro-v1.0.onnx")
    parser.add_argument("--voices", help="Path to voices-v1.0.bin")
    parser.add_argument("--text", help="Single text to synthesize")
    parser.add_argument("--voice", default="af_heart")
    parser.add_argument("--speed", type=float, default=1.0)
    parser.add_argument("--lang", default="")
    parser.add_argument("--out", help="Output WAV path")
    args = parser.parse_args()

    if args.text and args.out and args.model and args.voices:
        lang = args.lang or ("en-gb" if args.voice.startswith("b") else "en-us")
        res = run_jobs(args.model, args.voices, [{
            "text": args.text,
            "voice": args.voice,
            "speed": args.speed,
            "lang": lang,
            "out": args.out,
        }])
        print(json.dumps(res[0]))
        return

    raw = sys.stdin.read().strip()
    if not raw:
        raise SystemExit("kokoro_synth.py: expected JSON payload on stdin or --model/--voices/--text/--out")
    payload = json.loads(raw)
    res = run_jobs(payload["model"], payload["voices"], payload.get("jobs") or [])
    print(json.dumps(res))


if __name__ == "__main__":
    main()
