'use strict';
// Servidor & Ponte do App Mobile Furana (Android APK + WebView):
// - Código de verificação de 6 dígitos (XXX-XXX, uso único, 10 min) + QR Code em Conexões → App Mobile
// - Rede local ultrarrápida (LAN HTTP :8778) + Túnel remoto Cloudflare automático (trycloudflare.com, grátis sem conta)
// - Chat multi-agente sincronizado com OpenMausBot (Furana + Dev, Cybersegurança, Pesquisador, Operador PC, Criativo)
// - Mensagens de voz via Groq Whisper API (whisper-large-v3-turbo) no PC
// - Envio de arquivos do celular pro PC + download de arquivos do PC pro celular
// - Controle remoto "Meu PC": captura de tela ao vivo, clique/duplo-clique/clique-direito/arrastar/trackpad/scroll/teclado/atalhos,
//   volume, mídia, lista de apps abertos (inclui .AppImage), bloquear PC e print HD.

const { spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const QR = require('qrcode');

const PORT = 8778;
const CODE_TTL_MS = 10 * 60 * 1000; // 10 minutos
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB
const IS_WIN = process.platform === 'win32';
const HOME = os.homedir();
const FURANA_SHARE = IS_WIN
  ? path.join(process.env.LOCALAPPDATA || path.join(HOME, 'AppData', 'Local'), 'Furana')
  : path.join(HOME, '.local', 'share', 'furana');

let C = null;
let server = null;
let tunnelProc = null;
let tunnelUrl = '';
let tunnelState = 'off'; // off | starting | ready | error
let tunnelError = '';
let activeCode = null; // { code: '482917', display: '482-917', expiresAt }
const pairAttempts = new Map(); // ip -> { count, resetAt }

const VIRTUAL_IF = /vEthernet|VirtualBox|VMware|WSL|Hyper-V|Loopback|Bluetooth|Radmin|Hamachi|ZeroTier|Tailscale|\bTAP\b|\bTUN\b|OpenVPN|WireGuard|NordLynx|ProtonVPN|Npcap|Docker|br-|virbr/i;
let routeIP = '';
function refreshRouteIP() {
  try {
    const s = require('dgram').createSocket('udp4');
    s.on('error', () => { try { s.close(); } catch { /* */ } });
    s.connect(53, '1.1.1.1', () => {
      try {
        const a = s.address().address;
        if (a && !/^(0\.|127\.)/.test(a)) routeIP = a;
      } catch { /* */ }
      try { s.close(); } catch { /* */ }
    });
  } catch { /* */ }
}
refreshRouteIP();
setInterval(refreshRouteIP, 60e3).unref();

function lanIP() {
  const nets = os.networkInterfaces();
  const cands = [];
  for (const [name, list] of Object.entries(nets)) {
    for (const n of list || []) {
      if (n.family !== 'IPv4' || n.internal) continue;
      if (VIRTUAL_IF.test(name)) continue;
      if (/^169\.254\./.test(n.address)) continue;
      cands.push({
        name,
        ip: n.address,
        pri: /wi-?fi|wlan|wireless|ethernet|enp|eth/i.test(name) ? 0 : 1,
        lan: /^192\.168\./.test(n.address) ? 0 : /^10\./.test(n.address) ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(n.address) ? 2 : 3,
      });
    }
  }
  if (routeIP && cands.some((c) => c.ip === routeIP)) return routeIP;
  cands.sort((a, b) => a.pri - b.pri || a.lan - b.lan);
  return cands[0] ? cands[0].ip : '127.0.0.1';
}

function cfg() {
  const st = (C && C.getState && C.getState().settings) || {};
  return {
    enabled: false,
    remoteTunnel: true,
    port: PORT,
    devices: [],
    ...(st.mobileApp || {}),
  };
}

function saveCfg(patch) {
  if (!C || !C.apply) return;
  const cur = cfg();
  C.apply('settings', { mobileApp: { ...cur, ...patch } });
}

function generateCode() {
  const digits = String(crypto.randomInt(100000, 999999));
  const display = digits.slice(0, 3) + '-' + digits.slice(3);
  activeCode = {
    code: digits,
    display,
    createdAt: Date.now(),
    expiresAt: Date.now() + CODE_TTL_MS,
  };
  return activeCode;
}

function getActiveCode() {
  if (!activeCode || Date.now() > activeCode.expiresAt) return null;
  return activeCode;
}

function findCloudflared() {
  const exe = IS_WIN ? 'cloudflared.exe' : 'cloudflared';
  const cands = [
    path.join(FURANA_SHARE, 'bin', exe),
    path.join(HOME, 'bin', exe),
    path.join(HOME, '.local', 'bin', exe),
    '/usr/local/bin/cloudflared',
    '/usr/bin/cloudflared',
  ];
  for (const dir of String(process.env.PATH || '').split(path.delimiter)) {
    if (dir) cands.push(path.join(dir, exe));
  }
  return cands.find((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } }) || '';
}

async function ensureCloudflared() {
  const existing = findCloudflared();
  if (existing) return existing;
  try {
    const url = IS_WIN
      ? 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe'
      : (process.arch === 'arm64'
        ? 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-arm64'
        : 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64');
    const dst = path.join(FURANA_SHARE, 'bin', IS_WIN ? 'cloudflared.exe' : 'cloudflared');
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(60000) });
    if (!r.ok) return '';
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 500000) return '';
    fs.writeFileSync(dst, buf);
    if (!IS_WIN) fs.chmodSync(dst, 0o755);
    return dst;
  } catch {
    return '';
  }
}

async function startTunnel() {
  if (tunnelProc) return tunnelUrl;
  const c = cfg();
  if (!c.remoteTunnel) return '';
  tunnelState = 'starting';
  tunnelError = '';
  const bin = await ensureCloudflared();
  if (!bin) {
    tunnelState = 'error';
    tunnelError = 'cloudflared não encontrado e não foi possível baixar agora.';
    return '';
  }
  const port = Number(c.port) || PORT;
  try {
    tunnelProc = spawn(bin, ['tunnel', '--url', `http://127.0.0.1:${port}`, '--no-autoupdate'], {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    const onOut = (chunk) => {
      const s = String(chunk || '');
      const m = s.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
      if (m && m[0]) {
        tunnelUrl = m[0];
        tunnelState = 'ready';
        tunnelError = '';
        if (C && C.onMobileStatus) C.onMobileStatus();
      }
    };
    tunnelProc.stdout.on('data', onOut);
    tunnelProc.stderr.on('data', onOut);
    tunnelProc.on('exit', () => {
      tunnelProc = null;
      tunnelUrl = '';
      if (tunnelState !== 'off') tunnelState = 'off';
      if (C && C.onMobileStatus) C.onMobileStatus();
    });
    tunnelProc.on('error', (err) => {
      tunnelProc = null;
      tunnelUrl = '';
      tunnelState = 'error';
      tunnelError = String((err && err.message) || err);
    });
    // Espera até 10s pela URL do túnel
    for (let i = 0; i < 40; i++) {
      if (tunnelUrl || !tunnelProc) break;
      await new Promise((r) => setTimeout(r, 250));
    }
    return tunnelUrl;
  } catch (e) {
    tunnelState = 'error';
    tunnelError = String((e && e.message) || e);
    return '';
  }
}

function stopTunnel() {
  tunnelState = 'off';
  tunnelUrl = '';
  tunnelError = '';
  if (tunnelProc) {
    const p = tunnelProc;
    tunnelProc = null;
    try { p.kill('SIGTERM'); } catch { /* */ }
    setTimeout(() => { try { p.kill('SIGKILL'); } catch { /* */ } }, 1500).unref();
  }
}

function verifyDeviceToken(req, u) {
  const tok = String(req.headers['x-furana-mobile-token'] || u.searchParams.get('token') || '').trim();
  if (!tok) return null;
  const list = Array.isArray(cfg().devices) ? cfg().devices : [];
  const dev = list.find((d) => d && d.token === tok);
  if (dev) {
    dev.lastSeen = Date.now();
  }
  return dev || null;
}

function readBody(req, limit = MAX_UPLOAD_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('Arquivo excede o limite de 50 MB'));
        try { req.destroy(); } catch { /* */ }
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function sendJson(res, status, obj) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, X-Furana-Mobile-Token, X-Filename',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  });
  res.end(JSON.stringify(obj));
}

function wwwDir() {
  const cands = [
    path.join(__dirname, 'mobile-app', 'www'),
    process.resourcesPath ? path.join(process.resourcesPath, 'mobile-app', 'www') : '',
  ].filter(Boolean);
  return cands.find((d) => fs.existsSync(path.join(d, 'index.html'))) || cands[0];
}

function mobileUploadDir() {
  let dl = path.join(HOME, 'Downloads');
  try { dl = require('./files').userDir('downloads'); } catch { /* */ }
  const dir = path.join(dl, 'Furana-Mobile');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

async function transcribeWithGroq(audioBuf, mimeType, assistantName) {
  const groqKey = C && C.getKey ? String(C.getKey('groq') || '').trim() : '';
  const veniceKey = C && C.getKey ? String(C.getKey('venice') || '').trim() : '';
  const openaiKey = C && C.getKey ? String(C.getKey('openai') || '').trim() : '';
  const mime = String(mimeType || 'audio/webm').split(';')[0].trim().toLowerCase();
  const ext = mime.includes('wav') ? 'wav' : mime.includes('ogg') ? 'ogg' : mime.includes('mp4') || mime.includes('m4a') ? 'm4a' : mime.includes('mpeg') || mime.includes('mp3') ? 'mp3' : 'webm';
  const prompt = `Conversa em português do Brasil com o assistente ${assistantName || 'Furana'}.`;

  const tryApi = async (url, key, model) => {
    const t0 = Date.now();
    const fd = new FormData();
    fd.append('file', new Blob([audioBuf], { type: mime }), `voz.${ext}`);
    fd.append('model', model);
    fd.append('language', 'pt');
    fd.append('temperature', '0');
    fd.append('prompt', prompt);
    const r = await fetch(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key },
      body: fd,
      signal: AbortSignal.timeout(25000),
    });
    if (!r.ok) {
      const txt = await r.text().catch(() => '');
      throw new Error(`HTTP ${r.status}: ${txt.slice(0, 140)}`);
    }
    const j = await r.json();
    return { text: String(j.text || '').trim(), ms: Date.now() - t0 };
  };

  if (groqKey) {
    try {
      const r = await tryApi('https://api.groq.com/openai/v1/audio/transcriptions', groqKey, 'whisper-large-v3-turbo');
      return { ok: true, engine: 'groq', ...r };
    } catch {
      try {
        const r = await tryApi('https://api.groq.com/openai/v1/audio/transcriptions', groqKey, 'whisper-large-v3');
        return { ok: true, engine: 'groq', ...r };
      } catch { /* tenta próximo */ }
    }
  }
  if (veniceKey) {
    try {
      const r = await tryApi('https://api.venice.ai/api/v1/audio/transcriptions', veniceKey, 'openai/whisper-large-v3');
      return { ok: true, engine: 'venice', ...r };
    } catch { /* tenta próximo */ }
  }
  if (openaiKey) {
    try {
      const r = await tryApi('https://api.openai.com/v1/audio/transcriptions', openaiKey, 'gpt-4o-mini-transcribe');
      return { ok: true, engine: 'openai', ...r };
    } catch { /* sem nuvem */ }
  }
  if (C && C.sttCloud) {
    const r = await C.sttCloud(audioBuf, assistantName || 'Furana', 'talk');
    if (r && r.text) return { ok: true, engine: r.engine || 'local', text: r.text, ms: r.ms || 0 };
  }
  return { ok: false, error: 'Conecte sua chave gratuita da Groq em Cérebro para transcrever áudio pelo celular.' };
}

async function ombApi(route, opts) {
  const omb = C && C.openmausbot;
  if (!omb) return { ok: false, error: 'OpenMausBot indisponível' };
  const st = omb.status();
  if (!st.running) await omb.start().catch(() => {});
  const base = typeof omb.baseUrl === 'function' ? omb.baseUrl() : `http://127.0.0.1:${st.port || 8799}`;
  const hdrs = { ...(omb.authHeaders ? omb.authHeaders() : {}), ...((opts && opts.headers) || {}) };
  if (opts && opts.body && !hdrs['Content-Type']) hdrs['Content-Type'] = 'application/json';
  const r = await fetch(base + route, { ...(opts || {}), headers: hdrs, signal: AbortSignal.timeout(15000) });
  const text = await r.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* */ }
  return { ok: r.ok, status: r.status, json, text };
}

function getCpuMemStats() {
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const memPct = Math.round(((totalMem - freeMem) / Math.max(1, totalMem)) * 100);
  const load = os.loadavg()[0] || 0;
  const cores = Math.max(1, (os.cpus() || []).length);
  const cpuPct = Math.min(100, Math.round((load / cores) * 100));
  return {
    cpuPct,
    ramPct: memPct,
    memPct,
    memUsedGb: +((totalMem - freeMem) / 1073741824).toFixed(1),
    memTotalGb: +(totalMem / 1073741824).toFixed(1),
    hostname: os.hostname(),
    platform: process.platform,
    uptimeMin: Math.round(os.uptime() / 60),
  };
}

async function handleRequest(req, res) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, X-Furana-Mobile-Token, X-Filename',
      'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    });
    res.end();
    return;
  }

  const u = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
  const p = u.pathname;
  const ip = String(req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  const S = (C && C.getState && C.getState()) || { settings: {} };
  const assistantName = (S.settings && S.settings.notchName) || 'Furana';

  // 1. Endpoints públicos (descoberta + pareamento por código)
  if (p === '/api/mobile/ping' && req.method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      app: 'furana-mobile-bridge',
      name: assistantName,
      hostname: os.hostname(),
      platform: process.platform,
      version: (C && C.version) || '5.2.0',
      lanUrl: `http://${lanIP()}:${Number(cfg().port) || PORT}`,
      remoteUrl: tunnelUrl || '',
    });
  }

  if (p === '/api/mobile/pair' && req.method === 'POST') {
    const now = Date.now();
    const rec = pairAttempts.get(ip) || { count: 0, resetAt: now + 60000 };
    if (now > rec.resetAt) { rec.count = 0; rec.resetAt = now + 60000; }
    rec.count++;
    pairAttempts.set(ip, rec);
    if (rec.count > 10) {
      return sendJson(res, 429, { ok: false, error: 'Muitas tentativas. Aguarde 1 minuto.' });
    }
    try {
      const raw = await readBody(req, 32768);
      const body = JSON.parse(raw.toString('utf8') || '{}');
      const submitted = String(body.code || '').replace(/[^0-9]/g, '');
      const cur = getActiveCode();
      if (!cur) {
        return sendJson(res, 401, { ok: false, error: 'Nenhum código ativo no PC. Gere um código em Conexões → App Mobile.' });
      }
      if (!submitted || submitted !== cur.code) {
        return sendJson(res, 401, { ok: false, error: 'Código de verificação inválido ou expirado.' });
      }
      // Código válido! Gera token persistente e invalida o código de uso único
      activeCode = null;
      const devToken = crypto.randomBytes(32).toString('hex');
      const deviceId = 'mob-' + crypto.randomBytes(6).toString('hex');
      const deviceName = String(body.deviceName || 'Android').trim().slice(0, 48) || 'Android';
      const curList = Array.isArray(cfg().devices) ? cfg().devices.slice() : [];
      curList.push({
        id: deviceId,
        name: deviceName,
        platform: String(body.platform || 'android').slice(0, 20),
        ip,
        token: devToken,
        pairedAt: now,
        lastSeen: now,
      });
      saveCfg({ devices: curList.slice(-12) });
      if (C && C.onMobileStatus) C.onMobileStatus();
      if (C && C.notify) C.notify(`📱 ${deviceName} conectado ao App Mobile!`);
      return sendJson(res, 200, {
        ok: true,
        token: devToken,
        deviceId,
        pcName: os.hostname(),
        assistantName,
        lanUrl: `http://${lanIP()}:${Number(cfg().port) || PORT}`,
        remoteUrl: tunnelUrl || '',
      });
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: String((e && e.message) || e) });
    }
  }

  // 2. Servir interface web do App Mobile em / (útil para preview, testes e fallback iOS/web)
  if (!p.startsWith('/api/')) {
    const dir = wwwDir();
    const rel = p === '/' ? 'index.html' : p.replace(/^\/+/, '');
    const full = path.resolve(dir, rel);
    if (!full.startsWith(path.resolve(dir)) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      const idx = path.join(dir, 'index.html');
      if (fs.existsSync(idx)) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(fs.readFileSync(idx));
      }
      res.writeHead(404); return res.end('Not found');
    }
    const ext = path.extname(full).toLowerCase();
    const ct = ext === '.html' ? 'text/html; charset=utf-8'
      : ext === '.css' ? 'text/css; charset=utf-8'
        : ext === '.js' ? 'application/javascript; charset=utf-8'
          : ext === '.svg' ? 'image/svg+xml'
            : ext === '.png' ? 'image/png'
              : ext === '.json' ? 'application/json'
                : 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': ct, 'Cache-Control': 'no-cache' });
    return res.end(fs.readFileSync(full));
  }

  // 3. Autenticação obrigatória para todos os demais /api/mobile/*
  const dev = verifyDeviceToken(req, u);
  if (!dev) {
    return sendJson(res, 401, { ok: false, error: 'Sessão inválida ou revogada. Digite um novo código de verificação.' });
  }

  // 4. Verificação de sessão / heartbeat
  if (p === '/api/mobile/session' && req.method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      deviceId: dev.id,
      deviceName: dev.name,
      pcName: os.hostname(),
      assistantName,
      lanUrl: `http://${lanIP()}:${Number(cfg().port) || PORT}`,
      remoteUrl: tunnelUrl || '',
      platform: process.platform,
    });
  }

  // 5. Equipe Multi-Agente OpenMausBot
  if (p === '/api/mobile/agents' && req.method === 'GET') {
    try {
      const r = await ombApi('/api/bots');
      const bots = ((r.json && r.json.bots) || []).map((b) => ({
        id: b.id,
        name: b.name,
        title: b.title || '',
        description: b.description || '',
        color: b.color || 'purple',
        chief: b.name === 'Furana' || !!b.chiefOfStaff,
        busy: !!b.busy || !!b.waitingForTeammates,
        waitingForTeammates: !!b.waitingForTeammates,
        activity: b.activity || 'idle',
        model: (b.modelSelection && b.modelSelection.model) || '',
        threadId: b.mainThreadId || b.threadId || '',
      }));
      // Coloca a Furana sempre primeiro
      bots.sort((a, b) => (b.chief ? 1 : 0) - (a.chief ? 1 : 0));
      return sendJson(res, 200, { ok: true, agents: bots, running: r.ok });
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: String((e && e.message) || e) });
    }
  }

  if (p === '/api/mobile/messages' && req.method === 'GET') {
    try {
      const limit = Math.min(120, Math.max(10, Number(u.searchParams.get('limit')) || 50));
      const wantBotId = String(u.searchParams.get('botId') || '').trim();
      const br = await ombApi('/api/bots');
      const bots = (br.json && br.json.bots) || [];
      const bot = (wantBotId && bots.find((b) => b.id === wantBotId))
        || bots.find((b) => b.name === 'Furana')
        || bots.find((b) => b.chiefOfStaff)
        || bots[0];
      if (!bot) return sendJson(res, 200, { ok: true, messages: [], busy: false, bot: null });
      const threadId = bot.mainThreadId || bot.threadId;
      const mr = await ombApi(`/api/threads/${threadId}/messages`);
      const rawList = (mr.json && (mr.json.messages || (Array.isArray(mr.json) ? mr.json : []))) || [];
      const messages = rawList
        .filter((m) => m && (m.kind === 'text' || m.role === 'user' || m.role === 'human' || m.kind === 'digest'))
        .slice(-limit)
        .map((m) => ({
          id: m.id,
          role: (m.role === 'user' || m.role === 'human') ? 'user' : (m.kind === 'digest' ? 'digest' : 'bot'),
          kind: m.kind || 'text',
          text: String(m.text || ''),
          at: Number(m.at) || Date.now(),
          tools: (m.digest && Array.isArray(m.digest.tools)) ? m.digest.tools.map((t) => t.name) : [],
        }))
        .filter((m) => m.text.trim() && m.role !== 'digest');
      const lastDigest = [...rawList].reverse().find((m) => m && m.kind === 'digest');
      return sendJson(res, 200, {
        ok: true,
        bot: {
          id: bot.id,
          name: bot.name,
          title: bot.title || '',
          busy: !!bot.busy || !!bot.waitingForTeammates,
          waitingForTeammates: !!bot.waitingForTeammates,
          activity: bot.activity || 'idle',
          model: (bot.modelSelection && bot.modelSelection.model) || '',
        },
        threadId,
        busy: !!bot.busy || !!bot.waitingForTeammates,
        lastActivity: lastDigest ? String(lastDigest.text || '').slice(0, 140) : '',
        messages,
      });
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: String((e && e.message) || e) });
    }
  }

  if (p === '/api/mobile/chat' && req.method === 'POST') {
    try {
      const raw = await readBody(req, 512 * 1024);
      const body = JSON.parse(raw.toString('utf8') || '{}');
      let text = String(body.text || '').trim();
      const attachments = Array.isArray(body.attachments) ? body.attachments : [];
      if (attachments.length) {
        const attLines = attachments.map((a) => `[Arquivo enviado pelo App Mobile salvo no PC em: ${a.path} (${a.name}, ${a.size || 0} bytes)]`);
        text = (text ? text + '\n\n' : 'Analise/processe o(s) arquivo(s) enviado(s) do meu celular:\n\n') + attLines.join('\n') + '\n(Use as ferramentas de arquivo ou visão para ler/processar se necessário.)';
      }
      if (!text) return sendJson(res, 400, { ok: false, error: 'Mensagem vazia.' });

      // Envia para a equipe multi-agente do OpenMausBot (padrão: Furana orquestradora)
      const wantBotId = String(body.botId || '').trim();
      const br = await ombApi('/api/bots');
      const bots = (br.json && br.json.bots) || [];
      const bot = (wantBotId && bots.find((b) => b.id === wantBotId))
        || bots.find((b) => b.name === 'Furana')
        || bots.find((b) => b.chiefOfStaff)
        || bots[0];

      if (bot) {
        const threadId = bot.mainThreadId || bot.threadId;
        const post = await ombApi(`/api/bots/${bot.id}/messages`, {
          method: 'POST',
          body: JSON.stringify({ text, threadId }),
        });
        if (post.ok) {
          return sendJson(res, 200, {
            ok: true,
            queued: true,
            engine: 'openmausbot',
            botId: bot.id,
            botName: bot.name,
            threadId,
            sentAt: Date.now(),
          });
        }
      }

      // Fallback direto se OpenMausBot não estiver disponível no momento
      if (C && C.chat) {
        const reply = await C.chat(text, 'mobile');
        return sendJson(res, 200, {
          ok: true,
          queued: false,
          engine: 'furana-direct',
          reply: String((reply && reply.text) || reply || ''),
        });
      }
      return sendJson(res, 503, { ok: false, error: 'OpenMausBot não está pronto ainda.' });
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: String((e && e.message) || e) });
    }
  }

  // 6. Mensagem de Voz (Microfone do celular → Groq Whisper API → OpenMausBot)
  if (p === '/api/mobile/voice' && req.method === 'POST') {
    try {
      const ct = String(req.headers['content-type'] || '').toLowerCase();
      let audioBuf = null;
      let mimeType = 'audio/webm';
      let botId = String(u.searchParams.get('botId') || '');
      let autoSend = u.searchParams.get('autoSend') !== '0';

      if (ct.includes('application/json')) {
        const raw = await readBody(req, 20 * 1024 * 1024);
        const body = JSON.parse(raw.toString('utf8') || '{}');
        audioBuf = Buffer.from(String(body.audioBase64 || ''), 'base64');
        mimeType = body.mimeType || 'audio/webm';
        if (body.botId) botId = String(body.botId);
        if (typeof body.autoSend === 'boolean') autoSend = body.autoSend;
      } else {
        audioBuf = await readBody(req, 20 * 1024 * 1024);
        mimeType = ct || 'audio/webm';
      }

      if (!audioBuf || audioBuf.length < 100) {
        return sendJson(res, 400, { ok: false, error: 'Áudio muito curto ou vazio.' });
      }
      const stt = await transcribeWithGroq(audioBuf, mimeType, assistantName);
      if (!stt.ok || !stt.text) {
        return sendJson(res, 400, { ok: false, error: stt.error || 'Não entendi nenhuma fala no áudio.' });
      }

      let queued = false;
      let targetBotId = botId;
      if (autoSend) {
        const br = await ombApi('/api/bots');
        const bots = (br.json && br.json.bots) || [];
        const bot = (botId && bots.find((b) => b.id === botId))
          || bots.find((b) => b.name === 'Furana')
          || bots.find((b) => b.chiefOfStaff)
          || bots[0];
        if (bot) {
          targetBotId = bot.id;
          const post = await ombApi(`/api/bots/${bot.id}/messages`, {
            method: 'POST',
            body: JSON.stringify({ text: stt.text, threadId: bot.mainThreadId || bot.threadId }),
          });
          queued = post.ok;
        }
      }
      return sendJson(res, 200, {
        ok: true,
        text: stt.text,
        engine: stt.engine,
        ms: stt.ms,
        queued,
        botId: targetBotId,
      });
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: String((e && e.message) || e) });
    }
  }

  // 7. Upload & Download de Arquivos (Celular ↔ PC)
  if (p === '/api/mobile/upload' && req.method === 'POST') {
    try {
      const ct = String(req.headers['content-type'] || '').toLowerCase();
      let fileName = 'arquivo.bin';
      let buf = null;
      if (ct.includes('application/json')) {
        const raw = await readBody(req, MAX_UPLOAD_BYTES);
        const body = JSON.parse(raw.toString('utf8') || '{}');
        fileName = String(body.name || 'arquivo.bin');
        buf = Buffer.from(String(body.dataBase64 || '').replace(/^data:[^;]+;base64,/, ''), 'base64');
      } else {
        fileName = decodeURIComponent(String(req.headers['x-filename'] || u.searchParams.get('name') || 'arquivo.bin'));
        buf = await readBody(req, MAX_UPLOAD_BYTES);
      }
      const safeName = path.basename(fileName).replace(/[^\w.\- ()\u00C0-\u024F]/g, '_').slice(0, 140) || 'arquivo.bin';
      const dir = mobileUploadDir();
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const savedPath = path.join(dir, `${stamp}_${safeName}`);
      fs.writeFileSync(savedPath, buf);
      return sendJson(res, 200, {
        ok: true,
        name: safeName,
        path: savedPath,
        size: buf.length,
        downloadUrl: `/api/mobile/download?path=${encodeURIComponent(savedPath)}`,
      });
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: String((e && e.message) || e) });
    }
  }

  if (p === '/api/mobile/files' && req.method === 'GET') {
    try {
      const kind = String(u.searchParams.get('dir') || 'mobile').trim();
      const filesMod = require('./files');
      let targetDir = mobileUploadDir();
      if (kind === 'downloads') targetDir = filesMod.userDir('downloads');
      else if (kind === 'desktop') targetDir = filesMod.userDir('desktop');
      else if (kind === 'documents') targetDir = filesMod.userDir('documents');
      else if (kind === 'pictures') targetDir = filesMod.userDir('pictures');
      else if (kind !== 'mobile' && fs.existsSync(kind)) targetDir = path.resolve(kind);

      const entries = fs.readdirSync(targetDir, { withFileTypes: true })
        .filter((d) => !d.name.startsWith('.'))
        .map((d) => {
          const full = path.join(targetDir, d.name);
          let st = null;
          try { st = fs.statSync(full); } catch { /* */ }
          return {
            name: d.name,
            path: full,
            isDir: d.isDirectory(),
            size: st ? st.size : 0,
            mtime: st ? st.mtimeMs : 0,
          };
        })
        .sort((a, b) => (b.isDir ? 1 : 0) - (a.isDir ? 1 : 0) || b.mtime - a.mtime)
        .slice(0, 80);
      return sendJson(res, 200, { ok: true, dir: targetDir, entries });
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: String((e && e.message) || e) });
    }
  }

  if (p === '/api/mobile/download' && req.method === 'GET') {
    try {
      const fp = String(u.searchParams.get('path') || '').trim();
      if (!fp || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
        return sendJson(res, 404, { ok: false, error: 'Arquivo não encontrado.' });
      }
      const st = fs.statSync(fp);
      const name = path.basename(fp);
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': st.size,
        'Content-Disposition': `attachment; filename="${name.replace(/"/g, '')}"`,
        'Access-Control-Allow-Origin': '*',
      });
      fs.createReadStream(fp).pipe(res);
      return;
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: String((e && e.message) || e) });
    }
  }

  // 8. "Meu PC" — Captura de Tela ao Vivo & Controle Remoto Total
  if (p === '/api/mobile/screen' && req.method === 'GET') {
    try {
      const t0 = Date.now();
      const oc = C && C.opencomputer;
      if (!oc || typeof oc.captureScreenBuffer !== 'function') {
        return sendJson(res, 503, { ok: false, error: 'Captura de tela indisponível.' });
      }
      const cap = await oc.captureScreenBuffer();
      let buf = cap.buf;
      let width = cap.width || 1280;
      let height = cap.height || 720;
      const quality = Math.min(92, Math.max(30, Number(u.searchParams.get('q')) || 65));
      const maxW = Math.min(1920, Math.max(640, Number(u.searchParams.get('w')) || 1280));
      try {
        const { nativeImage } = require('electron');
        if (nativeImage) {
          let img = nativeImage.createFromBuffer(buf);
          const sz = img.getSize();
          if (sz.width > 0 && sz.height > 0) {
            width = sz.width;
            height = sz.height;
            if (sz.width > maxW) {
              img = img.resize({ width: maxW, quality: 'good' });
              const nsz = img.getSize();
              width = nsz.width;
              height = nsz.height;
            }
            buf = img.toJPEG(quality);
          }
        }
      } catch { /* devolve buffer original */ }
      res.writeHead(200, {
        'Content-Type': 'image/jpeg',
        'Content-Length': buf.length,
        'Cache-Control': 'no-store, no-cache, must-revalidate',
        'Access-Control-Allow-Origin': '*',
        'X-Screen-Width': String(width),
        'X-Screen-Height': String(height),
        'X-Capture-Ms': String(Date.now() - t0),
      });
      res.end(buf);
      return;
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: String((e && e.message) || e) });
    }
  }

  if (p === '/api/mobile/pc/input' && req.method === 'POST') {
    try {
      const raw = await readBody(req, 65536);
      const body = JSON.parse(raw.toString('utf8') || '{}');
      const oc = C && C.opencomputer;
      if (!oc || typeof oc.remoteInput !== 'function') {
        return sendJson(res, 503, { ok: false, error: 'Driver de controle remoto indisponível.' });
      }
      const r = await oc.remoteInput(body);
      return sendJson(res, r && r.ok ? 200 : 400, r || { ok: false });
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: String((e && e.message) || e) });
    }
  }

  if (p === '/api/mobile/pc/status' && req.method === 'GET') {
    try {
      const stats = getCpuMemStats();
      let vol = null;
      try { if (C && C.volGet) vol = await C.volGet(); } catch { /* */ }
      let music = null;
      try { if (C && C.musicGet) music = await C.musicGet(); } catch { /* */ }
      return sendJson(res, 200, { ok: true, ...stats, volume: vol, music });
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: String((e && e.message) || e) });
    }
  }

  if (p === '/api/mobile/pc/apps' && req.method === 'GET') {
    try {
      const openapps = require('./openapps');
      const apps = await openapps.list();
      return sendJson(res, 200, { ok: true, apps: Array.isArray(apps) ? apps : [] });
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: String((e && e.message) || e) });
    }
  }

  if (p === '/api/mobile/pc/action' && req.method === 'POST') {
    try {
      const raw = await readBody(req, 32768);
      const body = JSON.parse(raw.toString('utf8') || '{}');
      const act = String(body.action || '').toLowerCase();
      if (act === 'focus_app') {
        const openapps = require('./openapps');
        const r = await openapps.focus(String(body.app || ''));
        return sendJson(res, 200, { ok: !!(r && r.ok), message: (r && (r.via ? `Focado via ${r.via}` : r.error)) || 'App focado' });
      }
      if (act === 'volume') {
        if (C && C.volSet && body.value != null) {
          const v = Math.max(0, Math.min(100, Math.round(Number(body.value))));
          await C.volSet(v);
          return sendJson(res, 200, { ok: true, volume: v });
        }
        if (C && C.volAdjust) {
          if (body.mute) {
            if (C.musicCmd) C.musicCmd('mute');
            return sendJson(res, 200, { ok: true, muted: true });
          }
          const delta = Number(body.delta || 0);
          const v = await C.volAdjust({ rel: delta >= 0 ? 1 : -1, step: Math.abs(delta) || 10 });
          return sendJson(res, 200, { ok: true, volume: v });
        }
      }
      if (act === 'media') {
        if (C && C.musicCmd) C.musicCmd(String(body.cmd || 'toggle'));
        return sendJson(res, 200, { ok: true });
      }
      if (act === 'lock') {
        if (C && C.lockPc) C.lockPc();
        else if (C && C.ai && C.ai.runTool) await C.ai.runTool('controle_pc', { acao: 'bloquear' });
        return sendJson(res, 200, { ok: true, message: 'PC bloqueado' });
      }
      if (act === 'screenshot_hd') {
        const oc = C && C.opencomputer;
        const cap = await oc.captureScreenBuffer();
        const dir = mobileUploadDir();
        const file = path.join(dir, `print-pc-${Date.now()}.png`);
        fs.writeFileSync(file, cap.buf);
        return sendJson(res, 200, {
          ok: true,
          path: file,
          name: path.basename(file),
          downloadUrl: `/api/mobile/download?path=${encodeURIComponent(file)}`,
        });
      }
      if (act === 'command') {
        const cmd = String(body.command || '').trim();
        if (C && C.ai && C.ai.runTool) {
          const out = await C.ai.runTool('rodar_comando', { comando: cmd });
          return sendJson(res, 200, { ok: true, output: String(out || '') });
        }
      }
      return sendJson(res, 400, { ok: false, error: 'Ação desconhecida: ' + act });
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: String((e && e.message) || e) });
    }
  }

  return sendJson(res, 404, { ok: false, error: 'Endpoint não encontrado' });
}

async function start() {
  const c = cfg();
  const port = Number(c.port) || PORT;
  if (!server) {
    await new Promise((resolve) => {
      server = http.createServer((req, res) => {
        handleRequest(req, res).catch((e) => {
          try { sendJson(res, 500, { ok: false, error: String((e && e.message) || e) }); } catch { /* */ }
        });
      });
      server.on('error', () => { server = null; resolve(false); });
      server.listen(port, '0.0.0.0', () => resolve(true));
    });
  }
  if (!getActiveCode()) generateCode();
  if (c.remoteTunnel && !tunnelProc) {
    startTunnel().catch(() => {});
  }
  return status();
}

function stop() {
  stopTunnel();
  if (server) {
    try { server.close(); } catch { /* */ }
    server = null;
  }
  activeCode = null;
}

function revokeDevice(deviceId) {
  const list = Array.isArray(cfg().devices) ? cfg().devices : [];
  const next = deviceId === '*' ? [] : list.filter((d) => d && d.id !== deviceId);
  saveCfg({ devices: next });
  return status();
}

function findApkPath() {
  const cands = [
    path.join(HOME, 'Downloads', 'FuranaMobile.apk'),
    path.join(HOME, 'Área de trabalho', 'FuranaMobile.apk'),
    path.join(HOME, 'Desktop', 'FuranaMobile.apk'),
    path.join(__dirname, 'mobile-app', 'dist', 'FuranaMobile.apk'),
  ];
  return cands.find((p) => fs.existsSync(p)) || cands[0];
}

async function status() {
  const c = cfg();
  const port = Number(c.port) || PORT;
  const lanUrl = `http://${lanIP()}:${port}`;
  const curCode = getActiveCode();
  const S = (C && C.getState && C.getState()) || { settings: {} };
  const payload = JSON.stringify({
    app: 'furana-mobile',
    lan: lanUrl,
    remote: tunnelUrl || '',
    code: curCode ? curCode.code : '',
    name: (S.settings && S.settings.notchName) || 'Furana',
    pc: os.hostname(),
  });
  let qrDataUrl = '';
  if (server && curCode) {
    try {
      qrDataUrl = await QR.toDataURL(payload, { margin: 1, width: 320, color: { dark: '#09090D', light: '#FFFFFF' } });
    } catch { /* */ }
  }
  const devices = (Array.isArray(c.devices) ? c.devices : []).map((d) => ({
    id: d.id,
    name: d.name,
    platform: d.platform || 'android',
    ip: d.ip || '',
    pairedAt: d.pairedAt || 0,
    lastSeen: d.lastSeen || 0,
  }));
  return {
    enabled: !!c.enabled,
    running: !!server,
    port,
    lanUrl,
    remoteTunnel: !!c.remoteTunnel,
    tunnelState,
    tunnelUrl,
    tunnelError,
    code: curCode ? curCode.display : '',
    codeRaw: curCode ? curCode.code : '',
    codeExpiresAt: curCode ? curCode.expiresAt : 0,
    qr: qrDataUrl,
    devices,
    apkPath: findApkPath(),
    apkExists: fs.existsSync(findApkPath()),
  };
}

function init(ctx) {
  C = ctx;
  if (cfg().enabled) {
    start().catch(() => {});
  }
}

module.exports = {
  init,
  start,
  stop,
  startTunnel,
  stopTunnel,
  generateCode,
  revokeDevice,
  status,
  PORT,
};
