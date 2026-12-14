'use strict';
/*
  Motor de transcrição local moderno (NVIDIA Parakeet TDT 0.6B v3 int8 + Silero VAD via sherpa-onnx).
  Roda em um processo Python persistente em segundo plano: o modelo fica carregado na RAM
  e transcreve falas em português em ~150–300 ms na CPU, sem internet, sem limite de uso
  e sem alucinações em silêncio.
*/
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const MODEL_NAME = 'sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8';
const PREFIX = '__KOBI_STT__';

const WORKER_PY = `
import sys, os, io, json, time, wave, base64
import numpy as np
import sherpa_onnx

PREFIX = "${PREFIX}"
def emit(obj):
    sys.stdout.write(PREFIX + json.dumps(obj, ensure_ascii=False) + "\\n")
    sys.stdout.flush()

def main():
    model_dir = sys.argv[1]
    vad_path = sys.argv[2] if len(sys.argv) > 2 else ""
    threads = min(6, max(2, (os.cpu_count() or 4) // 2))

    rec = sherpa_onnx.OfflineRecognizer.from_transducer(
        encoder=os.path.join(model_dir, "encoder.int8.onnx"),
        decoder=os.path.join(model_dir, "decoder.int8.onnx"),
        joiner=os.path.join(model_dir, "joiner.int8.onnx"),
        tokens=os.path.join(model_dir, "tokens.txt"),
        num_threads=threads,
        provider="cpu",
        model_type="nemo_transducer",
        decoding_method="greedy_search",
    )

    vad = None
    if vad_path and os.path.isfile(vad_path):
        try:
            vcfg = sherpa_onnx.VadModelConfig()
            vcfg.silero_vad.model = vad_path
            vcfg.silero_vad.threshold = 0.30
            vcfg.silero_vad.min_silence_duration = 0.20
            vcfg.silero_vad.min_speech_duration = 0.08
            vcfg.silero_vad.window_size = 512
            vcfg.sample_rate = 16000
            vad = sherpa_onnx.VoiceActivityDetector(vcfg, buffer_size_in_seconds=30)
        except Exception:
            vad = None

    emit({"ready": True, "model": "${MODEL_NAME}", "vad": vad is not None, "threads": threads})

    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        req_id = 0
        try:
            req = json.loads(line)
            req_id = req.get("id", 0)
            mode = req.get("mode", "talk")
            raw = base64.b64decode(req.get("wav_b64", ""))
            t0 = time.time()
            with wave.open(io.BytesIO(raw), "rb") as wf:
                sr = wf.getframerate()
                ch = wf.getnchannels()
                sw = wf.getsampwidth()
                frames = wf.readframes(wf.getnframes())
            if sw != 2 or not frames:
                emit({"id": req_id, "ok": True, "text": "", "ms": 0})
                continue
            pcm = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
            if ch > 1:
                pcm = pcm.reshape(-1, ch).mean(axis=1)
            if len(pcm) < int(sr * 0.12):
                emit({"id": req_id, "ok": True, "text": "", "ms": 0})
                continue

            # No modo wake, usa Silero VAD para descartar batidas de teclado/ruído rápido em ~2 ms
            if mode == "wake" and vad is not None and sr == 16000:
                vad.reset()
                win = 512
                has_speech = False
                for i in range(0, len(pcm) - win + 1, win):
                    vad.accept_waveform(pcm[i:i + win])
                    if not vad.empty():
                        has_speech = True
                        break
                if not has_speech:
                    vad.flush()
                    has_speech = not vad.empty()
                vad.reset()
                if not has_speech and float(np.max(np.abs(pcm))) < 0.06:
                    emit({"id": req_id, "ok": True, "text": "", "ms": int((time.time() - t0) * 1000), "vad": False})
                    continue

            s = rec.create_stream()
            s.accept_waveform(sr, pcm)
            rec.decode_stream(s)
            txt = (s.result.text or "").strip()
            emit({"id": req_id, "ok": True, "text": txt, "ms": int((time.time() - t0) * 1000)})
        except Exception as e:
            emit({"id": req_id, "ok": False, "error": str(e)})

if __name__ == "__main__":
    main()
`;

let baseDir = '';
let proc = null;
let ready = false;
let readyWaiters = [];
let starting = false;
let seq = 0;
let buf = '';
const pending = new Map();
let failTimes = [];
let cachedAvail = null;
let cachedAvailAt = 0;

function init(userDataDir) {
  baseDir = userDataDir || path.join(os.homedir(), '.config', 'Furana');
  cachedAvail = null;
}

function findModels() {
  const roots = [
    baseDir ? path.join(baseDir, 'stt-models') : '',
    path.join(os.homedir(), '.config', 'Furana', 'stt-models'),
  ].filter(Boolean);
  for (const r of roots) {
    const mdir = path.join(r, MODEL_NAME);
    if (
      fs.existsSync(path.join(mdir, 'encoder.int8.onnx')) &&
      fs.existsSync(path.join(mdir, 'decoder.int8.onnx')) &&
      fs.existsSync(path.join(mdir, 'joiner.int8.onnx')) &&
      fs.existsSync(path.join(mdir, 'tokens.txt'))
    ) {
      const vad = path.join(r, 'silero_vad.onnx');
      return { root: r, modelDir: mdir, vadPath: fs.existsSync(vad) ? vad : '' };
    }
  }
  return null;
}

function available() {
  const now = Date.now();
  if (cachedAvail !== null && now - cachedAvailAt < 10000) return cachedAvail;
  cachedAvailAt = now;
  cachedAvail = process.platform === 'linux' && !!findModels();
  return cachedAvail;
}

function failAll(reason) {
  for (const [id, p] of [...pending]) {
    clearTimeout(p.t);
    pending.delete(id);
    p.resolve({ ok: false, error: reason });
  }
  const ws = readyWaiters;
  readyWaiters = [];
  for (const w of ws) w(false);
}

function handleLine(line) {
  if (!line.startsWith(PREFIX)) return;
  let msg;
  try { msg = JSON.parse(line.slice(PREFIX.length)); } catch { return; }
  if (msg.ready) {
    ready = true;
    starting = false;
    const ws = readyWaiters;
    readyWaiters = [];
    for (const w of ws) w(true);
    return;
  }
  const p = pending.get(msg.id);
  if (!p) return;
  clearTimeout(p.t);
  pending.delete(msg.id);
  p.resolve(msg);
}

function start() {
  if (ready && proc) return Promise.resolve(true);
  if (starting && proc) return new Promise((resolve) => readyWaiters.push(resolve));
  const m = findModels();
  if (!m) return Promise.resolve(false);
  const now = Date.now();
  failTimes = failTimes.filter((t) => now - t < 60000);
  if (failTimes.length >= 5) return Promise.resolve(false);

  starting = true;
  ready = false;
  buf = '';

  const scriptPath = path.join(m.root, 'localstt_worker.py');
  try {
    const cur = fs.existsSync(scriptPath) ? fs.readFileSync(scriptPath, 'utf8') : '';
    if (cur !== WORKER_PY) fs.writeFileSync(scriptPath, WORKER_PY, 'utf8');
  } catch {
    starting = false;
    return Promise.resolve(false);
  }

  return new Promise((resolve) => {
    readyWaiters.push(resolve);
    let child;
    try {
      const args = ['-u', scriptPath, m.modelDir];
      if (m.vadPath) args.push(m.vadPath);
      child = spawn('python3', args, { stdio: ['pipe', 'pipe', 'pipe'] });
    } catch {
      starting = false;
      failTimes.push(Date.now());
      failAll('spawn-failed');
      return;
    }
    proc = child;

    const bootTimer = setTimeout(() => {
      if (proc === child && !ready) {
        try { child.kill(); } catch { /* */ }
      }
    }, 30000);
    if (bootTimer.unref) bootTimer.unref();

    child.stdout.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      let idx;
      while ((idx = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, idx).trim();
        buf = buf.slice(idx + 1);
        if (line) handleLine(line);
      }
    });
    child.stderr.on('data', () => { /* ignora logs informativos do onnx/sherpa */ });
    child.on('error', () => {
      clearTimeout(bootTimer);
      if (proc === child) { proc = null; ready = false; starting = false; }
      failTimes.push(Date.now());
      failAll('worker-error');
    });
    child.on('exit', () => {
      clearTimeout(bootTimer);
      if (proc === child) { proc = null; ready = false; starting = false; }
      failTimes.push(Date.now());
      failAll('worker-exit');
    });
  });
}

async function transcribe(bytes, opts = {}) {
  if (!bytes || !bytes.length) return { ok: true, text: '', ms: 0 };
  if (!ready) {
    const ok = await start();
    if (!ok) return { ok: false, error: 'local-stt-unavailable' };
  }
  if (!proc || !proc.stdin || proc.stdin.destroyed) return { ok: false, error: 'worker-closed' };
  const id = ++seq;
  const timeoutMs = Math.max(2000, Math.min(30000, opts.timeoutMs || 12000));
  const payload = JSON.stringify({
    id,
    mode: opts.mode || 'talk',
    wav_b64: Buffer.from(bytes).toString('base64'),
  }) + '\n';

  return new Promise((resolve) => {
    const t = setTimeout(() => {
      if (pending.delete(id)) resolve({ ok: false, error: 'timeout' });
    }, timeoutMs);
    if (t.unref) t.unref();
    pending.set(id, { resolve, t });
    try {
      proc.stdin.write(payload);
    } catch {
      clearTimeout(t);
      pending.delete(id);
      resolve({ ok: false, error: 'write-failed' });
    }
  });
}

function stop() {
  failAll('stopped');
  if (proc) {
    try { proc.stdin.end(); } catch { /* */ }
    try { proc.kill(); } catch { /* */ }
    proc = null;
  }
  ready = false;
  starting = false;
}

module.exports = { init, available, start, transcribe, stop, isReady: () => ready, MODEL_NAME };
