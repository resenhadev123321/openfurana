// E-mail: lê a caixa de entrada por IMAP (Gmail, Yahoo, iCloud, Outlook…) com "senha de app".
// A senha fica criptografada pelo Windows/macOS (safeStorage) — nunca em texto puro no data.json.
// Só lê (não apaga, não envia, não marca como lido).
const { safeStorage } = require('electron');

const PROVIDERS = {
  gmail: { host: 'imap.gmail.com', port: 993, label: 'Gmail', help: 'https://myaccount.google.com/apppasswords' },
  yahoo: { host: 'imap.mail.yahoo.com', port: 993, label: 'Yahoo', help: 'https://login.yahoo.com/account/security' },
  icloud: { host: 'imap.mail.me.com', port: 993, label: 'iCloud', help: 'https://account.apple.com/account/manage' },
  outlook: { host: 'outlook.office365.com', port: 993, label: 'Outlook / Hotmail', help: 'https://account.live.com/proofs/AppPassword' },
};
let C = null; let last = []; // última lista mostrada (para "lê o e-mail 2")

const cfg = () => (C.getState().settings.mail || {});
function guessProvider(user) {
  const d = String(user || '').split('@')[1] || '';
  if (/gmail|googlemail/.test(d)) return 'gmail'; if (/yahoo/.test(d)) return 'yahoo'; if (/icloud|me\.com|mac\.com/.test(d)) return 'icloud';
  if (/outlook|hotmail|live|msn/.test(d)) return 'outlook'; return 'gmail';
}
function getPass() {
  const enc = cfg().passEnc; if (!enc) return '';
  try { return safeStorage.decryptString(Buffer.from(enc, 'base64')); } catch { return ''; }
}

async function withClient(fn, override) {
  const { ImapFlow } = require('imapflow');
  const c = override || cfg(); const P = PROVIDERS[c.provider] || PROVIDERS.gmail;
  const pass = override ? override.pass : getPass();
  if (!c.user || !pass) throw new Error('E-mail não conectado');
  const client = new ImapFlow({ host: c.host || P.host, port: c.port || P.port, secure: true, auth: { user: c.user, pass }, logger: false, emitLogs: false, socketTimeout: 30000 });
  client.on('error', () => {});
  await client.connect();
  try { return await fn(client); } finally { try { await client.logout(); } catch { /* */ } }
}

// testa e salva (senha criptografada)
async function connect({ user, pass, provider }) {
  user = String(user || '').trim(); pass = String(pass || '').replace(/\s+/g, ''); provider = provider || guessProvider(user);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(user)) return { ok: false, error: 'Digite o seu e-mail completo.' };
  if (!pass) return { ok: false, error: 'Cole a senha de app.' };
  if (!safeStorage.isEncryptionAvailable()) return { ok: false, error: 'Este computador não permite guardar a senha com segurança.' };
  try {
    const n = await withClient(async (cl) => { const s = await cl.status('INBOX', { messages: true, unseen: true }); return s; }, { user, pass, provider });
    C.apply('settings', { mail: { user, provider, passEnc: safeStorage.encryptString(pass).toString('base64'), at: Date.now() } });
    return { ok: true, total: n.messages, unseen: n.unseen };
  } catch (e) {
    const m = String(e.responseText || e.message || e);
    if (/auth|invalid|credentials|login|password|AUTHENTICATIONFAILED/i.test(m)) return { ok: false, error: provider === 'gmail' ? 'O Gmail recusou. Use uma SENHA DE APP (não a senha normal) e confira se o IMAP está ligado.' : 'O servidor recusou o login. Use uma senha de app do seu provedor.' };
    return { ok: false, error: 'Não consegui conectar: ' + m.slice(0, 120) };
  }
}
function disconnect() { C.apply('settings', { mail: { user: '', passEnc: '', provider: '' } }); last = []; }

const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
async function parse(src) { const { simpleParser } = require('mailparser'); const m = await simpleParser(src); return clean(m.text || (m.html ? String(m.html).replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ') : '')); }
const who = (env) => { const f = (env.from || [])[0] || {}; return f.name ? `${f.name} <${f.address}>` : (f.address || '?'); };

// lista os últimos e-mails da caixa de entrada
async function list({ quantos, nao_lidos, de, busca } = {}) {
  const n = Math.max(1, Math.min(15, Number(quantos) || 8));
  return withClient(async (cl) => {
    const lock = await cl.getMailboxLock('INBOX');
    try {
      const q = {}; if (nao_lidos) q.seen = false; if (de) q.from = String(de); if (busca) q.body = String(busca);
      let uids = Object.keys(q).length ? await cl.search(q, { uid: true }) : null;
      if (!uids) { const st = cl.mailbox.exists; if (!st) return []; const from = Math.max(1, st - n + 1); uids = []; for await (const m of cl.fetch(`${from}:*`, { uid: true })) uids.push(m.uid); }
      uids = (uids || []).slice(-n).reverse(); if (!uids.length) return [];
      const out = [];
      for (const uid of uids) {
        const m = await cl.fetchOne(String(uid), { uid: true, envelope: true, flags: true, source: { start: 0, maxLength: 60000 } }, { uid: true });
        if (!m) continue; let txt = ''; try { txt = await parse(m.source); } catch { /* */ }
        out.push({ uid, from: who(m.envelope), subject: clean(m.envelope.subject) || '(sem assunto)', date: m.envelope.date, seen: m.flags && m.flags.has('\\Seen'), snippet: txt.slice(0, 220) });
      }
      last = out; return out;
    } finally { lock.release(); }
  });
}
async function read(numero) {
  const it = last[Math.max(0, (Number(numero) || 1) - 1)]; if (!it) return null;
  return withClient(async (cl) => {
    const lock = await cl.getMailboxLock('INBOX');
    try { const m = await cl.fetchOne(String(it.uid), { uid: true, envelope: true, source: { start: 0, maxLength: 400000 } }, { uid: true }); return { ...it, text: (await parse(m.source)).slice(0, 5000) }; } finally { lock.release(); }
  });
}

// envia um e-mail pela mesma conta (SMTP com a senha de app). Só é chamado depois que a pessoa toca em "Enviar".
const SMTP = { gmail: 'smtp.gmail.com', yahoo: 'smtp.mail.yahoo.com', icloud: 'smtp.mail.me.com', outlook: 'smtp-mail.outlook.com' };
async function send({ to, subject, text, attachments }) {
  const c = cfg(); const pass = getPass(); if (!c.user || !pass) return { ok: false, notConnected: true };
  const nodemailer = require('nodemailer'); const host = SMTP[c.provider] || SMTP.gmail; const ssl = host === 'smtp.gmail.com' || host === 'smtp.mail.yahoo.com';
  const tr = nodemailer.createTransport({ host, port: ssl ? 465 : 587, secure: ssl, auth: { user: c.user, pass } });
  try { await tr.sendMail({ from: c.user, to: to || c.user, subject: String(subject || '(sem assunto)'), text: String(text || ''), attachments: (attachments || []).map((p) => ({ path: p })) }); return { ok: true }; }
  catch (e) { return { ok: false, error: 'Não consegui enviar: ' + String(e.response || e.message || e).slice(0, 140) }; }
}
module.exports = { init: (ctx) => { C = ctx; }, PROVIDERS, connect, disconnect, list, read, send, status: () => ({ user: cfg().user || '', provider: cfg().provider || '', connected: !!(cfg().user && cfg().passEnc) }) };
