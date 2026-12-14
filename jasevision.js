'use strict';
// Sistema de visão pela webcam baseado no Jase Vision AI (https://github.com/Jazblue/jase-vision-ai):
// - Captura frames da webcam (via Chromium getUserMedia, respeitando a câmera selecionada)
// - Análise local com Ollama (MiniCPM-V) ou fallback automático para a IA com visão configurada no Furana
// - Servidor HTTP local compatível com Jase Vision AI (/, /analyse, /upload)
const { BrowserWindow, ipcMain } = require('electron');
const http = require('http');
const path = require('path');

const DEFAULT_PORT = 5055;
const DEFAULT_OLLAMA_MODEL = 'hf.co/openbmb/MiniCPM-V-4.7-1B-gguf:Q4_K_M';
const MAX_IMAGE_SIZE = 8 * 1024 * 1024;
const OLLAMA_GENERATE_URL = 'http://127.0.0.1:11434/api/generate';

let C = null;
let server = null;
let serverPort = DEFAULT_PORT;
let lastFrame = null; // { dataUrl, width, height, at, description }
let ipcBound = false;

function cfg() {
  try {
    const s = (C && C.getState && C.getState().settings) || {};
    const jv = s.jaseVision || {};
    const fl = s.faceLock || {};
    return {
      enabled: true,
      serverOn: true,
      port: DEFAULT_PORT,
      ollamaUrl: OLLAMA_GENERATE_URL,
      ollamaModel: DEFAULT_OLLAMA_MODEL,
      camId: jv.camId !== undefined ? jv.camId : (fl.camId || ''),
      ...jv,
    };
  } catch {
    return { enabled: true, serverOn: true, port: DEFAULT_PORT, ollamaUrl: OLLAMA_GENERATE_URL, ollamaModel: DEFAULT_OLLAMA_MODEL, camId: '' };
  }
}

function validImage(buf) {
  if (!buf || buf.length < 12 || buf.length > MAX_IMAGE_SIZE) return false;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true; // JPEG
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return true; // PNG
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return true; // WEBP
  return false;
}

async function analyseImageBytes(buf, prompt = 'Descreva brevemente o que aparece na imagem da webcam em português do Brasil, de forma precisa e objetiva.') {
  if (!buf || !buf.length || buf.length > MAX_IMAGE_SIZE) {
    return { ok: false, status: 400, error: 'A imagem deve ter entre 1 byte e 8 MB.' };
  }
  if (!validImage(buf)) {
    return { ok: false, status: 400, error: 'Envie uma imagem JPG, PNG ou WEBP válida.' };
  }
  const c = cfg();
  const b64 = buf.toString('base64');

  // 1. Tenta primeiro Ollama local (arquitetura original do Jase Vision AI com MiniCPM-V)
  try {
    const tagsR = await fetch('http://127.0.0.1:11434/api/tags', { signal: AbortSignal.timeout(1200) });
    if (tagsR.ok) {
      const models = ((await tagsR.json()).models || []).map((m) => m.name);
      const chosen = models.includes(c.ollamaModel)
        ? c.ollamaModel
        : models.find((m) => /minicpm-v|qwen.*vl|llava|llama.*vision|moondream/i.test(m));
      if (chosen) {
        const r = await fetch(c.ollamaUrl || OLLAMA_GENERATE_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: chosen, prompt, images: [b64], stream: false }),
          signal: AbortSignal.timeout(120000),
        });
        if (r.ok) {
          const j = await r.json();
          if (j && j.response) return { ok: true, description: String(j.response).trim(), model: chosen };
        }
      }
    }
  } catch { /* fallback para a IA multimodal do Furana */ }

  // 2. Fallback automático para a IA com visão configurada no Furana (Gemini / OpenAI / Claude / Groq / Antigravity)
  try {
    const oc = require('./opencomputer');
    const r = await oc.analyzeImageWithPrompt(b64, prompt);
    if (r && r.ok) return { ok: true, description: r.text, model: r.model };
    return { ok: false, status: 502, error: (r && r.error) || 'Nenhuma IA com visão disponível.' };
  } catch (e) {
    return { ok: false, status: 502, error: String((e && e.message) || e) };
  }
}

function captureWebcamFrame(camIdOverride) {
  const c = cfg();
  const camId = camIdOverride !== undefined ? camIdOverride : c.camId;
  return new Promise((resolve) => {
    const reqId = Math.random().toString(36).slice(2, 10);
    let win = null;
    let settled = false;
    const finish = (res) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      ipcMain.removeListener('camcap:result', onResult);
      try { if (win && !win.isDestroyed()) win.destroy(); } catch { /* */ }
      resolve(res);
    };
    const onResult = (_e, data) => {
      if (!data || data.reqId !== reqId) return;
      if (data.ok && data.dataUrl) {
        lastFrame = { dataUrl: data.dataUrl, width: data.width, height: data.height, at: Date.now(), description: '' };
      }
      finish(data);
    };
    const timer = setTimeout(() => finish({ ok: false, error: 'Tempo esgotado ao acessar a webcam.' }), 12000);
    ipcMain.on('camcap:result', onResult);

    win = new BrowserWindow({
      show: false,
      width: 640,
      height: 480,
      skipTaskbar: true,
      webPreferences: { nodeIntegration: true, contextIsolation: false, backgroundThrottling: false, partition: 'kobi-cam' },
    });
    win.webContents.session.setPermissionRequestHandler((_wc, perm, cb) => cb(perm === 'media'));
    win.webContents.session.setPermissionCheckHandler((_wc, perm) => perm === 'media');
    win.on('closed', () => finish({ ok: false, error: 'Captura da webcam cancelada.' }));
    win.loadFile(path.join(__dirname, 'src', 'camcap.html')).then(() => {
      if (!settled && win && !win.isDestroyed()) {
        win.webContents.send('camcap:grab', { reqId, camId: camId || '' });
      }
    }).catch((e) => finish({ ok: false, error: String((e && e.message) || e) }));
  });
}

async function analyzeDataUrl(dataUrl, prompt) {
  const raw = String(dataUrl || '').split(',').pop();
  let buf;
  try { buf = Buffer.from(raw, 'base64'); } catch { return { ok: false, error: 'Imagem inválida.' }; }
  const res = await analyseImageBytes(buf, prompt);
  if (res.ok) {
    lastFrame = { dataUrl, width: 0, height: 0, at: Date.now(), description: res.description };
  }
  return res;
}

async function captureAndAnalyze(question = 'Descreva o que está aparecendo na minha webcam agora.', camIdOverride) {
  const cap = await captureWebcamFrame(camIdOverride);
  if (!cap || !cap.ok) return { ok: false, error: (cap && cap.error) || 'Não consegui acessar a webcam.' };
  const rawB64 = String(cap.dataUrl || '').split(',').pop();
  const res = await analyseImageBytes(Buffer.from(rawB64, 'base64'), question);
  if (!res.ok) return { ok: false, error: res.error, dataUrl: cap.dataUrl };
  lastFrame = { dataUrl: cap.dataUrl, width: cap.width, height: cap.height, at: Date.now(), description: res.description };
  return { ok: true, text: res.description, model: res.model, dataUrl: cap.dataUrl, width: cap.width, height: cap.height };
}

/* ---------- Servidor HTTP local compatível com Jase Vision AI ---------- */
const JASE_HTML = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Jase Vision AI · Furana</title>
<style>body{font-family:system-ui,Arial,sans-serif;background:#0f111a;color:#eef;text-align:center;padding:28px;margin:0}
h1{color:#a855f7}video,#preview{width:100%;max-width:640px;border-radius:14px;background:#000}
button{padding:11px 20px;margin:8px;border:0;border-radius:10px;cursor:pointer;font-size:15px;font-weight:700}
button:disabled{opacity:.45;cursor:not-allowed}#start{background:#6366f1;color:#fff}#analyse,#uploadBtn{background:#16a34a;color:#fff}
#prompt{width:100%;max-width:640px;padding:10px 14px;border-radius:10px;border:1px solid #334;background:#191d2d;color:#fff;margin:10px auto;display:block}
#result{max-width:640px;margin:16px auto;padding:16px;background:#181c2b;border-radius:12px;text-align:left;white-space:pre-wrap;line-height:1.5}</style></head>
<body><h1>Jase Vision AI · Furana</h1><p>Visão de webcam local integrada ao Furana.</p>
<video id="cam" autoplay playsinline></video><canvas id="snap" hidden></canvas>
<input id="prompt" value="Descreva o que você vê na webcam em português." placeholder="Pergunte algo sobre a imagem...">
<div><button id="start">Ligar Webcam</button><button id="analyse" disabled>Analisar Webcam</button></div>
<div style="margin-top:18px"><input type="file" id="file" accept="image/jpeg,image/png,image/webp"><button id="uploadBtn" disabled>Analisar Imagem</button></div>
<p id="status">Câmera desligada.</p><div id="result">A análise aparecerá aqui.</div>
<script>
const v=document.getElementById('cam'),c=document.getElementById('snap'),st=document.getElementById('status'),res=document.getElementById('result');
const startB=document.getElementById('start'),anB=document.getElementById('analyse'),upB=document.getElementById('uploadBtn'),fi=document.getElementById('file'),pr=document.getElementById('prompt');
let stream=null,file=null;
startB.onclick=async()=>{try{stream=await navigator.mediaDevices.getUserMedia({video:true,audio:false});v.srcObject=stream;anB.disabled=false;st.textContent='Webcam ativa.';}catch(e){st.textContent='Erro: '+e.message;}};
fi.onchange=()=>{file=fi.files[0]||null;upB.disabled=!file;};
anB.onclick=async()=>{if(!stream)return;anB.disabled=true;st.textContent='Analisando...';c.width=v.videoWidth||640;c.height=v.videoHeight||480;c.getContext('2d').drawImage(v,0,0,c.width,c.height);
const r=await fetch('/analyse',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image:c.toDataURL('image/jpeg',0.82),prompt:pr.value})});
const j=await r.json();res.textContent=j.description||j.error||'Sem resposta';st.textContent=r.ok?'Concluído.':'Erro.';anB.disabled=false;};
upB.onclick=async()=>{if(!file)return;upB.disabled=true;st.textContent='Enviando...';const fd=new FormData();fd.append('image',file);
const r=await fetch('/upload',{method:'POST',body:fd});const j=await r.json();res.textContent=j.description||j.error||'Sem resposta';st.textContent=r.ok?'Concluído.':'Erro.';upB.disabled=false;};
</script></body></html>`;

function readBody(req, limit = 10 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (d) => {
      total += d.length;
      if (total > limit) { reject(Object.assign(new Error('Upload muito grande (máx 10 MB).'), { status: 413 })); req.destroy(); return; }
      chunks.push(d);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function extractMultipartFile(buf, contentType) {
  const m = String(contentType || '').match(/boundary=([^;\s]+)/i);
  if (!m) return null;
  const boundary = m[1].replace(/^"|"$/g, '');
  const sep = Buffer.from('--' + boundary);
  const start = buf.indexOf(sep);
  if (start < 0) return null;
  const hdrEnd = buf.indexOf(Buffer.from('\r\n\r\n'), start);
  if (hdrEnd < 0) return null;
  const next = buf.indexOf(Buffer.from('\r\n--' + boundary), hdrEnd + 4);
  if (next < 0) return null;
  return buf.subarray(hdrEnd + 4, next);
}

function sendJson(res, statusCode, obj) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

function startServer() {
  const c = cfg();
  if (!c.enabled || !c.serverOn || server) return;
  const port = Number(c.port) || DEFAULT_PORT;
  const srv = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, `http://127.0.0.1:${port}`);
      if (req.method === 'GET' && u.pathname === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(JASE_HTML);
        return;
      }
      if (req.method === 'POST' && u.pathname === '/analyse') {
        const body = await readBody(req);
        const j = JSON.parse(body.toString('utf8'));
        if (!j || typeof j.image !== 'string') return sendJson(res, 400, { error: 'Nenhuma imagem da webcam recebida.' });
        const raw = j.image.split(',').pop();
        const r = await analyseImageBytes(Buffer.from(raw, 'base64'), j.prompt || undefined);
        return r.ok ? sendJson(res, 200, { description: r.description, model: r.model }) : sendJson(res, r.status || 500, { error: r.error });
      }
      if (req.method === 'POST' && u.pathname === '/upload') {
        const body = await readBody(req);
        const fileBuf = extractMultipartFile(body, req.headers['content-type']);
        if (!fileBuf) return sendJson(res, 400, { error: 'Selecione uma imagem.' });
        const r = await analyseImageBytes(fileBuf);
        return r.ok ? sendJson(res, 200, { description: r.description, model: r.model }) : sendJson(res, r.status || 500, { error: r.error });
      }
      sendJson(res, 404, { error: 'Rota não encontrada.' });
    } catch (e) {
      sendJson(res, (e && e.status) || 500, { error: String((e && e.message) || e) });
    }
  });
  srv.on('error', () => { server = null; });
  srv.listen(port, '127.0.0.1', () => {
    server = srv;
    serverPort = port;
  });
}

function stopServer() {
  try { server && server.close(); } catch { /* */ }
  server = null;
}

function status() {
  const c = cfg();
  return {
    enabled: c.enabled !== false,
    serverRunning: !!server,
    serverUrl: server ? `http://127.0.0.1:${serverPort}` : '',
    ollamaModel: c.ollamaModel || DEFAULT_OLLAMA_MODEL,
    camId: c.camId || '',
    lastFrame,
  };
}

function init(ctx) {
  C = ctx;
  if (!ipcBound) {
    ipcBound = true;
  }
  startServer();
}

module.exports = {
  init,
  status,
  startServer,
  stopServer,
  captureWebcamFrame,
  captureAndAnalyze,
  analyzeDataUrl,
  analyseImageBytes,
};
