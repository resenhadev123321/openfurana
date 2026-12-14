// Discord: o Furana entra como um bot e conversa pelo app do Discord (DM ou menção no servidor).
// Sem SDK: fala direto com o Gateway (WebSocket) e a API REST do Discord.
'use strict';
const WebSocket = require('ws');

const API_DEFAULT = 'https://discord.com/api/v10';
const GATEWAY_DEFAULT = 'wss://gateway.discord.gg/?v=10&encoding=json';
let API = API_DEFAULT;
let GATEWAY = GATEWAY_DEFAULT;
// GUILDS + GUILD_MESSAGES + DIRECT_MESSAGES + MESSAGE_CONTENT
const INTENTS = 1 | 512 | 4096 | 32768;
// sem o intent privilegiado de conteúdo: só DM (o conteúdo em servidores vem vazio)
const INTENTS_DM = 1 | 512 | 4096;
const DEFAULTS = { enabled: true, mentionOnly: true, respondDM: true, channels: '', users: '', prefix: '' };

let C = null;
let sock = null, hbTimer = null, hbMs = 41250, seq = 0, lastAck = true;
let stopped = true, connecting = false, reconnectT = null, backoff = 1000;
let token = '', intents = INTENTS, intentFallback = false, connectWait = null;
let me = { id: '', tag: '' }, guilds = new Set();
let lastChan = "";
let st = { connected: false, ready: false, error: '', warning: '', since: 0, lastAt: 0, lastErr: '', reconnects: 0 };
const chanQ = new Map();

function init(ctx) { C = ctx; }

function rawSettings() {
  try { return ((C && C.getState && C.getState().settings) || {}).discord || {}; } catch { return {}; }
}
function settings() { return { ...DEFAULTS, ...rawSettings() }; }
function getToken() { try { return cleanToken((C && C.getToken && C.getToken()) || ''); } catch { return ''; } }
function cleanToken(t) { return String(t || '').trim().replace(/^Bot\s+/i, '').replace(/^["'`]+|["'`]+$/g, '').trim(); }

function clientIdFromToken(t) {
  const p = String(t || '').trim().split('.')[0];
  if (!p) return '';
  try { const s = Buffer.from(p, 'base64').toString('utf8'); return /^\d{15,25}$/.test(s) ? s : ''; } catch { return ''; }
}
function inviteUrl(id) {
  const cid = id || clientIdFromToken(getToken());
  return cid ? `https://discord.com/oauth2/authorize?client_id=${cid}&permissions=117824&scope=bot%20applications.commands` : '';
}
function parseIds(s) { return String(s || '').split(/[\s,;]+/).map((x) => x.replace(/[^\d]/g, '')).filter((x) => x.length >= 15); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function rest(method, url, opts = {}) {
  const tk = opts.token || token || getToken();
  if (!tk) return { ok: false, status: 0, error: 'Cole o token do bot primeiro.' };
  for (let tries = 0; tries < 3; tries++) {
    let r;
    try {
      r = await fetch(API + url, {
        method,
        headers: { Authorization: 'Bot ' + tk, 'Content-Type': 'application/json', 'User-Agent': 'KobiBot (https://kobi.app, 4.9.29)' },
        body: opts.body ? JSON.stringify(opts.body) : undefined,
        signal: AbortSignal.timeout(opts.timeout || 15000),
      });
    } catch (e) {
      return { ok: false, status: 0, error: /timeout|abort/i.test(String(e && e.message)) ? 'O Discord demorou para responder.' : 'Sem conexão com o Discord.' };
    }
    if (r.status === 429) {
      const j = await r.json().catch(() => ({}));
      await sleep(Math.min(6000, Math.max(400, (Number(j.retry_after) || 1) * 1000)));
      continue;
    }
    if (r.status === 204) return { ok: true, status: 204, data: null };
    const data = await r.json().catch(() => null);
    if (!r.ok) return { ok: false, status: r.status, error: (data && (data.message || data.error)) || ('O Discord respondeu ' + r.status), data };
    return { ok: true, status: r.status, data };
  }
  return { ok: false, status: 429, error: 'O Discord está limitando as mensagens. Tente de novo em instantes.' };
}

async function test(tk) {
  const t = cleanToken(tk) || getToken();
  if (!t) return { ok: false, error: 'Cole o token do bot primeiro.' };
  const r = await rest('GET', '/users/@me', { token: t });
  if (!r.ok) {
    const e = r.status === 401 ? 'Token inválido. Copie o token de novo no portal do Discord (Bot → Reset Token).' : r.error;
    return { ok: false, error: e };
  }
  const u = r.data || {};
  return { ok: true, id: u.id, tag: u.global_name || u.username || 'bot', username: u.username, avatar: u.avatar || '', clientId: u.id };
}

function status() {
  const s = settings();
  const has = !!getToken();
  return {
    ok: !!(st.ready && !st.error), enabled: s.enabled !== false, hasToken: has,
    connected: !!st.connected, ready: !!st.ready, tag: me.tag || '', id: me.id || '',
    guilds: guilds.size, error: has ? (st.error || '') : '', warning: st.warning || '',
    since: st.since || 0, lastAt: st.lastAt || 0, lastErr: st.lastErr || '',
    reconnects: st.reconnects || 0, intentFallback,
    clientId: me.id || clientIdFromToken(getToken()), invite: inviteUrl(me.id),
  };
}

function sendRaw(o) { try { if (sock && sock.readyState === WebSocket.OPEN) sock.send(JSON.stringify(o)); } catch { /* */ } }
function sendHeartbeat() { lastAck = false; sendRaw({ op: 1, d: seq }); }

function identify() {
  sendRaw({
    op: 2,
    d: {
      token,
      intents,
      properties: { os: process.platform, browser: 'Furana', device: 'Furana' },
      presence: { status: 'online', since: null, afk: false, activities: [{ name: 'Furana · fale comigo', type: 0 }] },
    },
  });
}

function finishConnect(ok, error) {
  if (!connectWait) return;
  const w = connectWait; connectWait = null;
  w(ok ? { ok: true, ...status() } : { ok: false, error: error || st.error || 'Não consegui conectar no Discord.' });
}

function scheduleReconnect() {
  if (stopped) return;
  clearTimeout(reconnectT);
  const wait = backoff;
  backoff = Math.min(60000, Math.max(1000, Math.round(backoff * 1.7)));
  reconnectT = setTimeout(() => { st.reconnects++; openSocket(); }, wait);
}

function onClose(code, reason) {
  clearInterval(hbTimer); hbTimer = null;
  const wasReady = st.ready;
  st.connected = false; st.ready = false;
  if (stopped) return;
  const why = String(reason || '').trim();
  if (code === 4004) { st.error = 'Token inválido. Copie o token de novo no portal do Discord (Bot → Reset Token).'; stopped = true; finishConnect(false, st.error); return; }
  if (code === 4013) { st.error = 'O Discord recusou os intents do bot. Desligue o bot e conecte de novo.'; stopped = true; finishConnect(false, st.error); return; }
  if (code === 4014) {
    // sem o intent privilegiado de conteúdo: ainda dá para conversar por DM; no servidor o texto não chega
    if (!intentFallback) {
      intentFallback = true; intents = INTENTS_DM;
      st.warning = 'No servidor, o Discord não entrega o texto sem o "MESSAGE CONTENT INTENT". Ative essa opção no portal (Bot → Privileged Gateway Intents) ou fale com o Furana por DM.';
      stopped = false; scheduleReconnect(); return;
    }
    st.error = 'Ative o MESSAGE CONTENT INTENT no portal do Discord (Bot → Privileged Gateway Intents) para o Furana ler as mensagens.';
    stopped = true; finishConnect(false, st.error); return;
  }
  if (code === 4010 || code === 4011 || code === 4012) { st.error = 'O Discord recusou a conexão do bot (' + code + ').'; stopped = true; finishConnect(false, st.error); return; }
  st.lastErr = 'Conexão com o Discord caiu' + (code ? ' (' + code + ')' : '') + (why ? ': ' + why : '') + '. Reconectando…';
  if (!wasReady) finishConnect(false, st.lastErr);
  scheduleReconnect();
}

function openSocket() {
  if (stopped || !token) return;
  clearTimeout(reconnectT);
  try { if (sock) { sock.removeAllListeners(); sock.terminate(); } } catch { /* */ }
  hbTimer && clearInterval(hbTimer); hbTimer = null;
  connecting = true;
  let s;
  try { s = new WebSocket(GATEWAY); } catch (e) { connecting = false; st.error = 'Não consegui abrir a conexão com o Discord.'; finishConnect(false, st.error); return; }
  sock = s;
  s.on('open', () => { connecting = false; st.connected = true; st.error = ''; });
  s.on('message', (buf) => {
    let m; try { m = JSON.parse(String(buf)); } catch { return; }
    if (m.s !== undefined && m.s !== null) seq = m.s;
    switch (m.op) {
      case 10: {
        hbMs = Number(m.d && m.d.heartbeat_interval) || 41250;
        clearInterval(hbTimer); lastAck = true;
        hbTimer = setInterval(() => {
          if (!lastAck) { try { sock.terminate(); } catch { /* */ } return; }
          sendHeartbeat();
        }, hbMs);
        sendHeartbeat();
        identify();
        break;
      }
      case 11: lastAck = true; break;
      case 1: sendHeartbeat(); break;
      case 7: try { sock.close(4000); } catch { /* */ } break;
      case 9: try { sock.close(4000); } catch { /* */ } break;
      case 0: {
        if (m.t === 'READY') {
          const d = m.d || {}; const u = d.user || {};
          me = { id: u.id || '', tag: u.global_name || u.username || 'bot' };
          guilds = new Set((d.guilds || []).map((g) => g.id));
          st.ready = true; st.connected = true; st.since = Date.now(); st.error = ''; backoff = 1000;
          st.warning = intentFallback ? st.warning : '';
          finishConnect(true);
          try { if (C && C.notify) C.notify(`💬 Discord conectado como ${me.tag}. Já pode conversar comigo por lá!`); } catch { /* */ }
        } else if (m.t === 'GUILD_CREATE') {
          const g = m.d || {}; if (g.id) guilds.add(g.id);
        } else if (m.t === 'GUILD_DELETE') {
          const g = m.d || {}; if (g.id) guilds.delete(g.id);
        } else if (m.t === 'MESSAGE_CREATE') {
          handleMessage(m.d).catch((e) => { st.lastErr = String((e && e.message) || e).slice(0, 300); });
        }
        break;
      }
      default: break;
    }
  });
  s.on('error', (e) => { st.lastErr = String((e && e.message) || e).slice(0, 300); });
  s.on('close', (code, reason) => onClose(code, String(reason || '')));
}

async function connect(tk) {
  const t = cleanToken(tk) || getToken();
  if (!t) return { ok: false, error: 'Cole o token do bot primeiro.' };
  const s = settings();
  if (s.enabled === false) return { ok: false, error: 'O Discord está desligado nas configurações.' };
  if (st.ready && token === t) return { ok: true, ...status() };
  stop(true);
  token = t; intents = INTENTS; intentFallback = false;
  st = { ...st, error: '', warning: '', lastErr: '', connected: false, ready: false };
  stopped = false;
  const who = await test(t);
  if (!who.ok) { st.error = who.error; finishConnect(false, who.error); return { ok: false, error: who.error }; }
  me = { id: who.id, tag: who.tag };
  openSocket();
  return new Promise((resolve) => {
    connectWait = resolve;
    setTimeout(() => { if (connectWait === resolve) { connectWait = null; resolve(st.ready ? { ok: true, ...status() } : { ok: false, error: st.error || st.lastErr || 'O Discord não respondeu a tempo. Verifique o token e os intents.' }); } }, 15000);
  });
}

function stop(silent) {
  stopped = true; clearTimeout(reconnectT); clearInterval(hbTimer); hbTimer = null;
  try { if (sock) { sock.removeAllListeners(); sock.close(1000, 'Furana desligando'); } } catch { /* */ }
  sock = null; connecting = false; st.connected = false; st.ready = false; st.since = 0;
  if (!silent) { st.error = ''; st.warning = ''; st.lastErr = ''; me = { id: '', tag: '' }; guilds = new Set(); }
  finishConnect(false, 'Desconectado.');
}

function disconnect() { stop(false); return status(); }
function ensure() {
  const s = settings();
  if (s.enabled === false) return;
  if (!getToken()) return;
  if (st.ready || connecting) return;
  connect().catch(() => { /* */ });
}

function botMentioned(content, id) { return !!id && new RegExp('<@!?' + id + '>').test(String(content || '')); }
function stripPrefix(content, prefix) {
  if (!prefix) return content;
  const c = String(content || '').trim();
  return c.toLowerCase().startsWith(prefix.toLowerCase()) ? c.slice(prefix.length).trim() : c;
}
function cleanContent(content, id, prefix) {
  let s = String(content || '');
  if (id) s = s.replace(new RegExp('<@!?' + id + '>', 'g'), ' ');
  if (prefix) s = stripPrefix(s, prefix);
  return s.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

function shouldReply(msg, s, meId) {
  if (!msg || !msg.author || msg.author.bot || msg.webhook_id) return false;
  if (s.enabled === false) return false;
  const users = parseIds(s.users);
  if (users.length && !users.includes(msg.author.id)) return false;
  const channels = parseIds(s.channels);
  const dm = !msg.guild_id;
  if (dm) return s.respondDM !== false;
  if (channels.length && !channels.includes(String(msg.channel_id))) return false;
  if (s.prefix && String(msg.content || '').trim().toLowerCase().startsWith(String(s.prefix).toLowerCase())) return true;
  if (s.mentionOnly !== false) {
    if (botMentioned(msg.content, meId)) return true;
    const ref = msg.referenced_message;
    if (ref && ref.author && ref.author.id === meId) return true;
    return false;
  }
  return true;
}

function splitMessage(text, max = 1900) {
  let t = String(text || '').replace(/\r/g, '').trim();
  const out = [];
  while (t.length > max && out.length < 5) {
    let cut = t.lastIndexOf('\n', max);
    if (cut < max * 0.55) cut = t.lastIndexOf(' ', max);
    if (cut < max * 0.4) cut = max;
    out.push(t.slice(0, cut).trim());
    t = t.slice(cut).trim();
  }
  if (t.length > max) t = t.slice(0, max - 40).trimEnd() + '\n… (resposta cortada)';
  if (t) out.push(t);
  return out.filter(Boolean);
}

async function typeStart(channelId) {
  let alive = true;
  const tick = () => { rest('POST', `/channels/${channelId}/typing`).catch(() => { }); };
  tick();
  const tm = setInterval(() => { if (alive) tick(); }, 8000);
  return () => { alive = false; clearInterval(tm); };
}

async function sendChannel(channelId, text, replyTo) {
  const parts = splitMessage(text);
  for (let i = 0; i < parts.length; i++) {
    const body = { content: parts[i], allowed_mentions: { parse: [], replied_user: false } };
    if (i === 0 && replyTo) body.message_reference = { message_id: replyTo, fail_if_not_exists: false };
    const r = await rest('POST', `/channels/${channelId}/messages`, { body, timeout: 20000 });
    if (!r.ok) { st.lastErr = r.error || 'Não consegui mandar a resposta no Discord.'; return false; }
    if (i < parts.length - 1) await sleep(350);
  }
  st.lastAt = Date.now();
  return true;
}

// manda um arquivo do PC para um canal/DM do Discord (limite do Discord: ~25 MB por arquivo)
async function sendFile(channelId, file, text) {
  const fsx = require('fs'), pathx = require('path');
  channelId = String(channelId || lastChan || '');
  if (!channelId) return { ok: false, error: 'Ainda não sei para qual conversa do Discord mandar. Mande uma mensagem para o bot no Discord primeiro.' };
  const tk = token || getToken(); if (!tk) return { ok: false, error: 'O Discord não está conectado.' };
  let size = 0;
  try {
    const st = fsx.statSync(file);
    if (!st.isFile()) return { ok: false, error: 'Isso é uma pasta, não um arquivo: ' + file };
    size = st.size;
  } catch { return { ok: false, error: 'Não achei o arquivo ' + file }; }
  if (size > 25 * 1024 * 1024) return { ok: false, error: 'O arquivo tem mais de 25 MB, o Discord não deixa o bot mandar.' };
  try {
    const fd = new FormData();
    fd.append('payload_json', JSON.stringify({ content: String(text || '').slice(0, 1900), allowed_mentions: { parse: [] }, attachments: [{ id: 0, filename: pathx.basename(file) }] }));
    fd.append('files[0]', new Blob([fsx.readFileSync(file)]), pathx.basename(file));
    const r = await fetch(API + `/channels/${channelId}/messages`, { method: 'POST', headers: { Authorization: 'Bot ' + tk, 'User-Agent': 'KobiBot (https://kobi.app, 4.9.30)' }, body: fd, signal: AbortSignal.timeout(120000) });
    if (!r.ok) { const j = await r.json().catch(() => null); return { ok: false, error: (j && j.message) || ('O Discord respondeu ' + r.status) }; }
    st.lastAt = Date.now(); return { ok: true, channelId };
  } catch (e) { return { ok: false, error: 'Não consegui enviar: ' + String((e && e.message) || e).slice(0, 200) }; }
}
// baixa os anexos de uma mensagem para ~/Downloads/Furana-Discord e devolve os caminhos
async function downloadAttachments(msg) {
  const fsx = require('fs'), pathx = require('path'), osx = require('os');
  const out = [];
  const list = Array.isArray(msg.attachments) ? msg.attachments : [];
  if (!list.length) return out;
  const dir = pathx.join(osx.homedir(), 'Downloads', 'Furana-Discord');
  try { fsx.mkdirSync(dir, { recursive: true }); } catch { /* */ }
  for (const a of list.slice(0, 5)) {
    try {
      if (!a.url || (a.size && a.size > 100 * 1024 * 1024)) { out.push({ name: a.filename, error: 'grande demais' }); continue; }
      const r = await fetch(a.url, { signal: AbortSignal.timeout(120000) });
      if (!r.ok) { out.push({ name: a.filename, error: 'falha ' + r.status }); continue; }
      let name = String(a.filename || 'arquivo').replace(/[\\/:*?"<>|]/g, '_');
      let dest = pathx.join(dir, name);
      if (fsx.existsSync(dest)) { const e = pathx.extname(name); dest = pathx.join(dir, pathx.basename(name, e) + '-' + Date.now().toString(36) + e); }
      fsx.writeFileSync(dest, Buffer.from(await r.arrayBuffer()));
      out.push({ name: a.filename, path: dest });
    } catch (e) { out.push({ name: a.filename, error: 'falha ao baixar' }); }
  }
  return out;
}

async function handleMessage(msg) {
  const s = settings();
  if (!shouldReply(msg, s, me.id)) return;
  let text = cleanContent(msg.content, me.id, s.prefix);
  const channelId = String(msg.channel_id || '');
  if (!channelId) return;
  lastChan = channelId;
  if (Array.isArray(msg.attachments) && msg.attachments.length) {
    const got = await downloadAttachments(msg);
    const ok = got.filter((g) => g.path);
    text = (text + '\n\n' + (ok.length ? ok.map((g) => `[Arquivo recebido pelo Discord e salvo em: ${g.path}]`).join('\n') + '\n(Se precisar do conteúdo, use a ferramenta ler_arquivo com esse caminho.)' : '') + got.filter((g) => g.error).map((g) => `[Não consegui baixar ${g.name}: ${g.error}]`).join('\n')).trim();
  }
  if (!text) {
    await sendChannel(channelId, 'Pode falar! Me mande a sua pergunta que eu respondo aqui. 🙂', msg.id);
    return;
  }
  const prev = chanQ.get(channelId) || Promise.resolve();
  const job = prev.then(async () => {
    const stopTyping = await typeStart(channelId);
    let answer = '';
    try {
      const r = C && C.chat ? await C.chat(text, { message: msg, channelId, guildId: msg.guild_id || '', user: msg.author }) : null;
      answer = String((r && r.text) || r || '').trim();
    } catch (e) {
      st.lastErr = String((e && e.message) || e).slice(0, 300);
    } finally { stopTyping(); }
    if (!answer) answer = 'Desculpe, tive um probleminha para pensar agora. Pode repetir em instantes?';
    await sendChannel(channelId, answer, msg.id);
  });
  chanQ.set(channelId, job);
  job.finally(() => { if (chanQ.get(channelId) === job) chanQ.delete(channelId); });
}

function autoStart() {
  setTimeout(() => { try { ensure(); } catch { /* */ } }, 4500);
}

// usado só pelos testes: aponta para um servidor falso (não é exposto na interface)
function setEndpoints(api, gw) {
  if (api) API = String(api).replace(/\/$/, '');
  if (gw) GATEWAY = String(gw);
}

module.exports = {
  init, autoStart, connect, disconnect, stop, ensure, status, test, inviteUrl, sendChannel, sendFile, lastChannel: () => lastChan || '',
  clientIdFromToken, cleanContent, shouldReply, splitMessage, setEndpoints,
};
