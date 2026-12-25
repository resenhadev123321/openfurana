// Bot bidirecional do Telegram para conversar com a Furana (e sua equipe OpenMausBot) pelo Telegram.
// Usa o mesmo token configurado em Integrações → Telegram (settings.integr.telegram.token).
'use strict';

const TG_API = 'https://api.telegram.org';
const DEFAULTS = { enabled: true, respondGroups: false, allowedUsers: '' };

let C = null;
let running = false;
let stopping = false;
let pollAbort = null;
let offset = 0;
let me = { id: 0, username: '', first_name: '' };
let st = { connected: false, error: '', lastAt: 0, since: 0 };
const chatQueues = new Map();

function init(ctx) {
  C = ctx;
}

function getToken() {
  try {
    const t = (((C && C.getState && C.getState().settings) || {}).integr || {}).telegram;
    return String((t && t.token) || '').trim();
  } catch {
    return '';
  }
}

function settings() {
  try {
    const s = ((C && C.getState && C.getState().settings) || {}).telegramBot || {};
    return { ...DEFAULTS, ...s };
  } catch {
    return { ...DEFAULTS };
  }
}

async function tgCall(token, method, body, timeoutMs = 15000, externalSignal = null) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  if (externalSignal) {
    externalSignal.addEventListener('abort', () => ctrl.abort(), { once: true });
  }
  try {
    const r = await fetch(`${TG_API}/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {}),
      signal: ctrl.signal,
    });
    const j = await r.json().catch(() => null);
    if (!j || !j.ok) {
      return { ok: false, status: r.status, error: (j && j.description) || `HTTP ${r.status}` };
    }
    return { ok: true, result: j.result };
  } catch (e) {
    return { ok: false, status: 0, error: e && e.name === 'AbortError' ? 'aborted' : (e && e.message) || 'network error' };
  } finally {
    clearTimeout(timer);
  }
}

function splitChunks(text, limit = 4000) {
  const s = String(text || '').trim();
  if (!s) return ['(sem resposta)'];
  if (s.length <= limit) return [s];
  const out = [];
  let rest = s;
  while (rest.length > limit) {
    let cut = rest.lastIndexOf('\n', limit);
    if (cut < limit * 0.5) cut = rest.lastIndexOf(' ', limit);
    if (cut < limit * 0.5) cut = limit;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

function isAllowed(msg) {
  const s = settings();
  const raw = String(s.allowedUsers || '').trim();
  if (!raw) return true;
  const allow = raw.split(/[\s,;]+/).map((x) => x.replace(/^@/, '').toLowerCase()).filter(Boolean);
  if (!allow.length) return true;
  const uid = String((msg.from && msg.from.id) || '');
  const cid = String((msg.chat && msg.chat.id) || '');
  const uname = String((msg.from && msg.from.username) || '').toLowerCase();
  return allow.includes(uid) || allow.includes(cid) || (uname && allow.includes(uname));
}

async function handleMessage(token, msg) {
  if (!msg || !msg.chat || !msg.text) return;
  if (msg.from && msg.from.is_bot) return;

  const chatId = msg.chat.id;
  const isPrivate = msg.chat.type === 'private';
  let text = String(msg.text || '').trim();
  if (!text) return;

  if (!isPrivate) {
    const s = settings();
    if (!s.respondGroups) {
      const mentioned = me.username && text.toLowerCase().includes('@' + me.username.toLowerCase());
      const repliedToMe = msg.reply_to_message && msg.reply_to_message.from && msg.reply_to_message.from.id === me.id;
      if (!mentioned && !repliedToMe) return;
    }
    if (me.username) {
      text = text.replace(new RegExp('@' + me.username + '\\b', 'ig'), '').trim();
    }
  }

  if (!isAllowed(msg)) {
    await tgCall(token, 'sendMessage', { chat_id: chatId, text: '⛔ Acesso não autorizado para este usuário.' });
    return;
  }

  // Salva o chatId automaticamente em settings.integr.telegram para notificações de saída também funcionarem
  try {
    if (C && C.getState && C.saveChatId) {
      const curTg = ((C.getState().settings || {}).integr || {}).telegram || {};
      if (!curTg.chatId) C.saveChatId(String(chatId));
    }
  } catch { /* ignore */ }

  if (/^\/(start|ajuda|help)\b/i.test(text)) {
    await tgCall(token, 'sendMessage', {
      chat_id: chatId,
      text: `Olá! Eu sou a *Furana* 🤖\nPode mandar qualquer pedido por aqui — eu encaminho para a minha equipe (Dev, Pesquisador, Operador PC, Criativo e Cybersegurança) e te respondo aqui mesmo.`,
      parse_mode: 'Markdown',
    });
    return;
  }

  st.lastAt = Date.now();

  // Mantém indicador "digitando..." enquanto a Furana/agentes processam
  let typingActive = true;
  const typingLoop = (async () => {
    while (typingActive && !stopping) {
      await tgCall(token, 'sendChatAction', { chat_id: chatId, action: 'typing' }, 5000);
      await new Promise((r) => setTimeout(r, 4000));
    }
  })();

  let replyText = '';
  try {
    if (C && C.ask) {
      const res = await C.ask(text, { chatId: String(chatId), fromName: (msg.from && (msg.from.first_name || msg.from.username)) || '' });
      replyText = (res && res.text) ? String(res.text) : '';
      if (res && res.photo) {
        try {
          const fd = new FormData();
          fd.append('chat_id', String(chatId));
          fd.append('photo', new Blob([res.photo], { type: 'image/jpeg' }), 'tela.jpg');
          await fetch(`${TG_API}/bot${token}/sendPhoto`, { method: 'POST', body: fd, signal: AbortSignal.timeout(60000) });
        } catch { /* sem foto, segue com o texto */ }
      }
    }
  } catch (e) {
    replyText = `⚠️ Erro ao processar seu pedido: ${e && e.message ? e.message : String(e)}`;
  } finally {
    typingActive = false;
    typingLoop.catch(() => {});
  }

  if (!replyText) replyText = 'Não consegui gerar uma resposta agora. Tente novamente em instantes.';

  const chunks = splitChunks(replyText);
  for (const chunk of chunks) {
    await tgCall(token, 'sendMessage', {
      chat_id: chatId,
      text: chunk,
      reply_to_message_id: msg.message_id,
    });
  }
}

function enqueueMessage(token, msg) {
  const key = String((msg && msg.chat && msg.chat.id) || '0');
  const prev = chatQueues.get(key) || Promise.resolve();
  const next = prev.then(() => handleMessage(token, msg)).catch(() => {});
  chatQueues.set(key, next);
  next.finally(() => {
    if (chatQueues.get(key) === next) chatQueues.delete(key);
  });
}

async function pollLoop() {
  let backoff = 1500;
  while (running && !stopping) {
    const token = getToken();
    const s = settings();
    if (!token || !s.enabled) break;

    pollAbort = new AbortController();
    const r = await tgCall(token, 'getUpdates', {
      offset,
      timeout: 25,
      allowed_updates: ['message'],
    }, 32000, pollAbort.signal);

    if (!running || stopping) break;

    if (!r.ok) {
      if (r.error === 'aborted') continue;
      st.connected = false;
      st.error = r.error || 'Erro no polling do Telegram';
      if (r.status === 401 || r.status === 404) break; // token inválido
      await new Promise((res) => setTimeout(res, backoff));
      backoff = Math.min(15000, backoff * 1.5);
      continue;
    }

    backoff = 1500;
    st.connected = true;
    st.error = '';

    const updates = Array.isArray(r.result) ? r.result : [];
    for (const up of updates) {
      if (typeof up.update_id === 'number' && up.update_id >= offset) {
        offset = up.update_id + 1;
      }
      if (up.message) enqueueMessage(token, up.message);
    }
  }
  running = false;
  st.connected = false;
}

async function start() {
  const token = getToken();
  const s = settings();
  if (!token) {
    st = { connected: false, error: 'Token do Telegram não configurado.', lastAt: st.lastAt, since: 0 };
    return status();
  }
  if (!s.enabled) {
    stop();
    return status();
  }
  if (running) return status();

  const meRes = await tgCall(token, 'getMe', {}, 10000);
  if (!meRes.ok) {
    st = { connected: false, error: meRes.error || 'Token inválido', lastAt: st.lastAt, since: 0 };
    return status();
  }

  me = meRes.result || { id: 0, username: '', first_name: '' };
  // Limpa webhook antigo se houver, senão getUpdates não funciona
  await tgCall(token, 'deleteWebhook', { drop_pending_updates: false }, 8000);

  stopping = false;
  running = true;
  st = { connected: true, error: '', lastAt: st.lastAt, since: Date.now() };
  pollLoop().catch(() => { running = false; st.connected = false; });
  return status();
}

function stop() {
  stopping = true;
  running = false;
  st.connected = false;
  if (pollAbort) {
    try { pollAbort.abort(); } catch { /* ignore */ }
    pollAbort = null;
  }
}

function ensure() {
  const token = getToken();
  const s = settings();
  if (token && s.enabled) {
    return start();
  }
  stop();
  return Promise.resolve(status());
}

function status() {
  const s = settings();
  return {
    ok: !!(running && st.connected && !st.error),
    running,
    enabled: s.enabled !== false,
    respondGroups: !!s.respondGroups,
    hasToken: !!getToken(),
    username: me.username || '',
    firstName: me.first_name || '',
    error: st.error || '',
    lastAt: st.lastAt || 0,
    since: st.since || 0,
  };
}

module.exports = {
  init,
  start,
  stop,
  ensure,
  status,
};
