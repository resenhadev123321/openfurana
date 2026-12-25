'use strict';
/*
  Motor de transcrição local (Whisper large-v3-turbo):
    1) Prioridade máxima: whisper.cpp (whisper-server) com aceleração GPU Vulkan (AMD/NVIDIA/Intel)
       rodando persistente em 127.0.0.1:8788 com o modelo ggml-large-v3-turbo-q5_0.bin na VRAM (~0,2-0,5 s).
    2) Fallback automático: faster-whisper (Python otimizado: beam_size=1, without_timestamps=True, int8).
  Atende tanto o Furana quanto o DeskDive (endpoint OpenAI /v1/audio/transcriptions em 127.0.0.1:8788).
*/
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const MODEL_NAME = 'whisper-large-v3-turbo';
const PREFIX = '__KOBI_STT__';
const HTTP_PORT = 8788;

const WORKER_PY = `
import sys, os, io, json, time, wave, base64, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from email.parser import BytesParser
from email.policy import default as email_default
import numpy as np
from faster_whisper import WhisperModel

PREFIX = "${PREFIX}"
LOCK = threading.Lock()
MODEL = None

def emit(obj):
    sys.stdout.write(PREFIX + json.dumps(obj, ensure_ascii=False) + "\\n")
    sys.stdout.flush()

def transcribe_bytes(raw_bytes, mode="talk", prompt="", language="pt"):
    t0 = time.time()
    buf = io.BytesIO(raw_bytes)
    try:
        with wave.open(buf, "rb") as wf:
            sr = wf.getframerate()
            ch = wf.getnchannels()
            sw = wf.getsampwidth()
            frames = wf.readframes(wf.getnframes())
        if sw != 2 or not frames:
            return "", 0
        pcm = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
        if ch > 1:
            pcm = pcm.reshape(-1, ch).mean(axis=1)
        if len(pcm) < int(sr * 0.12):
            return "", 0
        if sr != 16000:
            n_out = int(len(pcm) * 16000 / sr)
            if n_out < 1600:
                return "", 0
            pcm = np.interp(np.linspace(0, len(pcm) - 1, n_out), np.arange(len(pcm)), pcm).astype(np.float32)
        audio_input = pcm
    except Exception:
        audio_input = io.BytesIO(raw_bytes)

    kw = dict(
        language=language or "pt",
        beam_size=1,
        best_of=1,
        vad_filter=True,
        vad_parameters=dict(min_silence_duration_ms=180, threshold=0.35),
        condition_on_previous_text=False,
        without_timestamps=True,
    )
    if prompt:
        kw["initial_prompt"] = prompt[:450]

    with LOCK:
        segments, _info = MODEL.transcribe(audio_input, **kw)
        txt = " ".join((seg.text or "").strip() for seg in segments).strip()

    return txt, int((time.time() - t0) * 1000)

class WhisperHttpHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        return

    def do_GET(self):
        if self.path.split("?")[0] in ("/", "/health", "/v1/models"):
            body = json.dumps({"ok": True, "model": "${MODEL_NAME}", "data": [{"id": "whisper-1"}, {"id": "${MODEL_NAME}"}]}).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        else:
            self.send_response(404)
            self.end_headers()

    def do_POST(self):
        if self.path.split("?")[0] != "/v1/audio/transcriptions":
            self.send_response(404)
            self.end_headers()
            return
        try:
            ctype = self.headers.get("Content-Type", "")
            clen = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(clen)
            audio_bytes = b""
            prompt = ""
            lang = "pt"

            if "multipart/form-data" in ctype:
                msg = BytesParser(policy=email_default).parsebytes(
                    f"Content-Type: {ctype}\\r\\nMIME-Version: 1.0\\r\\n\\r\\n".encode("utf-8") + raw
                )
                for part in msg.iter_parts():
                    name = part.get_param("name", header="Content-Disposition")
                    payload = part.get_payload(decode=True) or b""
                    if name == "file":
                        audio_bytes = payload
                    elif name == "prompt":
                        prompt = payload.decode("utf-8", errors="ignore")
                    elif name == "language":
                        lang = payload.decode("utf-8", errors="ignore") or "pt"
            else:
                audio_bytes = raw

            if not audio_bytes:
                err = json.dumps({"error": "missing file"}).encode("utf-8")
                self.send_response(400)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(err)))
                self.end_headers()
                self.wfile.write(err)
                return

            txt, ms = transcribe_bytes(audio_bytes, mode="talk", prompt=prompt, language=lang)
            out = json.dumps({"text": txt, "ms": ms, "model": "${MODEL_NAME}"}, ensure_ascii=False).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(out)))
            self.end_headers()
            self.wfile.write(out)
        except Exception as e:
            err = json.dumps({"error": str(e)}).encode("utf-8")
            self.send_response(500)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(err)))
            self.end_headers()
            self.wfile.write(err)

def start_http(port):
    try:
        srv = ThreadingHTTPServer(("127.0.0.1", port), WhisperHttpHandler)
        t = threading.Thread(target=srv.serve_forever, daemon=True)
        t.start()
        return True
    except Exception:
        return False

def main():
    global MODEL
    port = int(sys.argv[1]) if len(sys.argv) > 1 else ${HTTP_PORT}
    threads = min(10, max(4, (os.cpu_count() or 4) - 2))
    MODEL = WhisperModel("large-v3-turbo", device="cpu", compute_type="int8", cpu_threads=threads)
    http_ok = start_http(port)
    emit({"ready": True, "model": "${MODEL_NAME}", "http": http_ok, "port": port, "threads": threads})

    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        req_id = 0
        try:
            req = json.loads(line)
            req_id = req.get("id", 0)
            mode = req.get("mode", "talk")
            prompt = req.get("prompt", "") or ""
            raw = base64.b64decode(req.get("wav_b64", ""))
            txt, ms = transcribe_bytes(raw, mode=mode, prompt=prompt, language="pt")
            emit({"id": req_id, "ok": True, "text": txt, "ms": ms})
        except Exception as e:
            emit({"id": req_id, "ok": False, "error": str(e)})

if __name__ == "__main__":
    main()
`;

let baseDir = '';
let proc = null;
let activeBackend = ''; // 'vulkan' | 'python'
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

function getShareDir() {
  return process.platform === 'win32'
    ? path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'Furana')
    : path.join(os.homedir(), '.local', 'share', 'furana');
}

function findVulkanRuntime() {
  const shareDir = getShareDir();
  const exe = process.platform === 'win32' ? 'whisper-server.exe' : 'whisper-server';
  const bin = path.join(shareDir, 'whisper-vulkan', exe);
  const modelDir = path.join(shareDir, 'whisper-vulkan', 'models');
  const candidates = [
    path.join(modelDir, 'ggml-large-v3-turbo-q5_0.bin'),
    path.join(modelDir, 'ggml-large-v3-turbo-q8_0.bin'),
    path.join(modelDir, 'ggml-large-v3-turbo.bin'),
  ];
  const model = candidates.find((p) => fs.existsSync(p));
  if (fs.existsSync(bin) && model) {
    return { kind: 'vulkan', bin, model };
  }
  return null;
}

function findPythonRuntime() {
  const shareDir = getShareDir();
  const py = process.platform === 'win32'
    ? path.join(shareDir, 'whisper-venv', 'Scripts', 'python.exe')
    : path.join(shareDir, 'whisper-venv', 'bin', 'python');
  if (!fs.existsSync(py)) return null;
  const root = baseDir || (process.platform === 'win32'
    ? path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Furana')
    : path.join(os.homedir(), '.config', 'Furana'));
  return { kind: 'python', py, root };
}

function findRuntime() {
  return findVulkanRuntime() || findPythonRuntime();
}

function available() {
  const now = Date.now();
  if (cachedAvail !== null && now - cachedAvailAt < 10000) return cachedAvail;
  cachedAvailAt = now;
  cachedAvail = !!findRuntime();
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

function resolveReady(ok) {
  ready = !!ok;
  starting = false;
  const ws = readyWaiters;
  readyWaiters = [];
  for (const w of ws) w(!!ok);
}

function handleLine(line) {
  if (!line.startsWith(PREFIX)) return;
  let msg;
  try { msg = JSON.parse(line.slice(PREFIX.length)); } catch { return; }
  if (msg.ready) {
    resolveReady(true);
    return;
  }
  const p = pending.get(msg.id);
  if (!p) return;
  clearTimeout(p.t);
  pending.delete(msg.id);
  p.resolve(msg);
}

async function probeVulkanHealth() {
  try {
    const r = await fetch(`http://127.0.0.1:${HTTP_PORT}/health`, { signal: AbortSignal.timeout(1200) });
    if (r.ok) return true;
    // Algumas versões do whisper-server retornam 200 em / ou 404 com servidor já ativo
    const r2 = await fetch(`http://127.0.0.1:${HTTP_PORT}/`, { signal: AbortSignal.timeout(1200) });
    return r2.status > 0;
  } catch {
    return false;
  }
}

function startVulkan(rt) {
  starting = true;
  ready = false;
  activeBackend = 'vulkan';

  return new Promise((resolve) => {
    readyWaiters.push(resolve);
    const args = [
      '-m', rt.model,
      '--host', '127.0.0.1',
      '--port', String(HTTP_PORT),
      '--inference-path', '/v1/audio/transcriptions',
      '-l', 'pt',
      '-t', String(Math.min(6, Math.max(2, Math.floor(((os.cpus && os.cpus().length) || 4) / 2)))),
      '-bs', '1',
      '-bo', '1',
      '--no-timestamps',
      '--convert',
    ];
    let child;
    try {
      child = spawn(rt.bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    } catch {
      starting = false;
      activeBackend = '';
      failTimes.push(Date.now());
      failAll('spawn-failed');
      return;
    }
    proc = child;
    let pollTimer = null;

    const cleanupTimers = () => {
      if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
      clearTimeout(bootTimer);
    };

    const bootTimer = setTimeout(() => {
      if (proc === child && !ready) {
        cleanupTimers();
        try { child.kill(); } catch { /* */ }
        resolveReady(false);
      }
    }, 35000);
    if (bootTimer.unref) bootTimer.unref();

    pollTimer = setInterval(async () => {
      if (proc !== child || ready) { cleanupTimers(); return; }
      const ok = await probeVulkanHealth();
      if (ok && proc === child && !ready) {
        cleanupTimers();
        resolveReady(true);
      }
    }, 300);
    if (pollTimer.unref) pollTimer.unref();

    child.stdout.on('data', () => {});
    child.stderr.on('data', () => {});
    child.on('error', () => {
      cleanupTimers();
      if (proc === child) { proc = null; ready = false; starting = false; activeBackend = ''; }
      failTimes.push(Date.now());
      failAll('worker-error');
    });
    child.on('exit', () => {
      cleanupTimers();
      if (proc === child) { proc = null; ready = false; starting = false; activeBackend = ''; }
      failTimes.push(Date.now());
      failAll('worker-exit');
    });
  });
}

function startPython(rt) {
  starting = true;
  ready = false;
  activeBackend = 'python';
  buf = '';

  const workDir = path.join(rt.root, 'stt-models');
  try { fs.mkdirSync(workDir, { recursive: true }); } catch { /* */ }
  const scriptPath = path.join(workDir, 'whisper_turbo_worker.py');
  try {
    const cur = fs.existsSync(scriptPath) ? fs.readFileSync(scriptPath, 'utf8') : '';
    if (cur !== WORKER_PY) fs.writeFileSync(scriptPath, WORKER_PY, 'utf8');
  } catch {
    starting = false;
    activeBackend = '';
    return Promise.resolve(false);
  }

  return new Promise((resolve) => {
    readyWaiters.push(resolve);
    let child;
    try {
      child = spawn(rt.py, ['-u', scriptPath, String(HTTP_PORT)], { stdio: ['pipe', 'pipe', 'pipe'] });
    } catch {
      starting = false;
      activeBackend = '';
      failTimes.push(Date.now());
      failAll('spawn-failed');
      return;
    }
    proc = child;

    const bootTimer = setTimeout(() => {
      if (proc === child && !ready) {
        try { child.kill(); } catch { /* */ }
      }
    }, 60000);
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
    child.stderr.on('data', () => { /* ignora avisos informativos */ });
    child.on('error', () => {
      clearTimeout(bootTimer);
      if (proc === child) { proc = null; ready = false; starting = false; activeBackend = ''; }
      failTimes.push(Date.now());
      failAll('worker-error');
    });
    child.on('exit', () => {
      clearTimeout(bootTimer);
      if (proc === child) { proc = null; ready = false; starting = false; activeBackend = ''; }
      failTimes.push(Date.now());
      failAll('worker-exit');
    });
  });
}

function start() {
  if (ready && proc) return Promise.resolve(true);
  if (starting && proc) return new Promise((resolve) => readyWaiters.push(resolve));
  const rt = findRuntime();
  if (!rt) return Promise.resolve(false);
  const now = Date.now();
  failTimes = failTimes.filter((t) => now - t < 60000);
  if (failTimes.length >= 5) return Promise.resolve(false);

  if (rt.kind === 'vulkan') return startVulkan(rt);
  return startPython(rt);
}

async function transcribeVulkan(bytes, opts = {}) {
  const t0 = Date.now();
  const timeoutMs = Math.max(4000, Math.min(45000, opts.timeoutMs || 18000));
  try {
    const fd = new FormData();
    fd.append('file', new Blob([Buffer.from(bytes)], { type: 'audio/wav' }), 'audio.wav');
    fd.append('language', 'pt');
    fd.append('temperature', '0.0');
    fd.append('response_format', 'json');
    if (opts.prompt) fd.append('prompt', String(opts.prompt).slice(0, 450));

    const r = await fetch(`http://127.0.0.1:${HTTP_PORT}/v1/audio/transcriptions`, {
      method: 'POST',
      body: fd,
      signal: AbortSignal.timeout(timeoutMs),
    });
    const txtRaw = await r.text();
    if (!r.ok) return { ok: false, error: `HTTP ${r.status}: ${txtRaw.slice(0, 120)}` };
    let text = '';
    try {
      const j = JSON.parse(txtRaw);
      text = String(j.text || '').trim();
    } catch {
      text = txtRaw.trim();
    }
    // Remove marcadores ocasionais de silêncio do whisper.cpp (ex.: "[Música]", "[BLANK_AUDIO]")
    text = text.replace(/^\s*\[(BLANK_AUDIO|SILENCE|SILÊNCIO|MÚSICA|MUSIC)\]\s*$/i, '').trim();
    return { ok: true, text, ms: Date.now() - t0, engine: 'whisper-vulkan-gpu' };
  } catch (e) {
    return { ok: false, error: e && e.message ? e.message : 'vulkan-http-error' };
  }
}

async function transcribe(bytes, opts = {}) {
  if (!bytes || !bytes.length) return { ok: true, text: '', ms: 0 };
  if (!ready) {
    const ok = await start();
    if (!ok) return { ok: false, error: 'local-stt-unavailable' };
  }
  if (activeBackend === 'vulkan') {
    return transcribeVulkan(bytes, opts);
  }
  if (!proc || !proc.stdin || proc.stdin.destroyed) return { ok: false, error: 'worker-closed' };
  const id = ++seq;
  const timeoutMs = Math.max(4000, Math.min(45000, opts.timeoutMs || 18000));
  const payload = JSON.stringify({
    id,
    mode: opts.mode || 'talk',
    prompt: opts.prompt || '',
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
    try { if (proc.stdin) proc.stdin.end(); } catch { /* */ }
    try { proc.kill(); } catch { /* */ }
    proc = null;
  }
  ready = false;
  starting = false;
  activeBackend = '';
}

module.exports = {
  init,
  available,
  start,
  transcribe,
  stop,
  isReady: () => ready,
  backend: () => activeBackend || (findVulkanRuntime() ? 'vulkan' : 'python'),
  MODEL_NAME,
  HTTP_PORT,
};
