/* Entalho do Furana: mascote, atividades ao vivo, conversa por texto/voz e painel rápido */
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const linkifyNotch = (s) => esc(s).replace(/https?:\/\/[^\s<>"')\]]+/gi, (m) => {
  const clean = m.replace(/[.,;:!?]+$/, '');
  const tail = m.slice(clean.length);
  return `<a href="#" data-url="${clean}" style="color:#7dd3fc;text-decoration:underline;word-break:break-all">${clean}</a>${tail}`;
});
const p2 = (n) => String(n).padStart(2, '0');
const shape = document.getElementById('shape');
const pill = document.getElementById('pill');
const bub = document.getElementById('bub');
const side = document.getElementById('side');
const main = document.getElementById('main');
let S = null, M = null, view = 'home', open = false, sys = null, chat = [];
let mood = 'idle', moodT = null, busy = false, partial = '', bubble = null, bubbleT = null;
let eye = { x: 0, y: 0 }, flyTarget = null;
// sem a Groq: a voz usa o reconhecimento offline simples (mostra uma dica na tela inicial)
let noCloudVoice = false;
const checkCloudVoice = async () => { try { noCloudVoice = !(await api.sttWhich()); } catch { noCloudVoice = false; } };
checkCloudVoice(); setInterval(checkCloudVoice, 5 * 60e3);

const IC = {
  ia: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9zM19 14l.9 2.6 2.6.9-2.6.9L19 21l-.9-2.6-2.6-.9 2.6-.9z"/></svg>',
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M4 4l16 16"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.2 3.6c-.6.5-1.3.1-1.3-.6V16A2.5 2.5 0 0 1 4 13.5z"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3.2l8.5 7.3V20a1 1 0 0 1-1 1h-5v-6h-5v6h-5a1 1 0 0 1-1-1v-9.5z"/></svg>',
  tasks: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="7" r="1.8"/><circle cx="5" cy="12" r="1.8"/><circle cx="5" cy="17" r="1.8"/><rect x="9" y="6" width="11" height="2.2" rx="1.1"/><rect x="9" y="11" width="11" height="2.2" rx="1.1"/><rect x="9" y="16" width="11" height="2.2" rx="1.1"/></svg>',
  habits: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5c3.5 4.6 6 7.9 6 11.2a6 6 0 0 1-12 0c0-3.3 2.5-6.6 6-11.2z"/></svg>',
  timers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/></svg>',
  music: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M9 17.5V6.2a1 1 0 0 1 .8-1l9-2a1 1 0 0 1 1.2 1v11.3"/><circle cx="6.5" cy="17.5" r="2.8"/><circle cx="17.5" cy="15.5" r="2.8"/></svg>',
  pc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>',
  imm: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7.5" stroke-dasharray="4 3"/><path d="M3 8V4h4M21 8V4h-4M3 16v4h4M21 16v4h-4"/></svg>',
  routines: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L4 14h6l-1 8 9-12h-6z"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm8.4 5.1l1.6 1.3-2 3.4-2-.7a8 8 0 0 1-2 1.2l-.4 2.2h-3.9l-.4-2.2a8 8 0 0 1-2-1.2l-2 .7-2-3.4 1.6-1.3a8 8 0 0 1 0-2.3L2 10l2-3.4 2 .7a8 8 0 0 1 2-1.2L8.3 4h3.9l.4 2.2a8 8 0 0 1 2 1.2l2-.7 2 3.4-1.6 1.3a8 8 0 0 1 0 2.3z"/></svg>',
  mic: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  ear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 9a6 6 0 1 1 12 0c0 3-2 4-3 5.5S14 18 12 19.5 8 20 8 18"/><path d="M9.5 9.5a2.5 2.5 0 0 1 5 0c0 1.5-1.5 2-1.5 3.5"/></svg>',
  send: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3.4 20.4l17.4-7.5a1 1 0 0 0 0-1.8L3.4 3.6a.7.7 0 0 0-1 .8L4.5 11l9.5 1-9.5 1-2.1 6.6a.7.7 0 0 0 1 .8z"/></svg>',
  ring: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="12" cy="12" r="8.5"/><path d="M12 3.5V12" stroke-linecap="round"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3a6 6 0 0 0-6 6v3.6L4.4 15.3A1 1 0 0 0 5.3 17h13.4a1 1 0 0 0 .9-1.7L18 12.6V9a6 6 0 0 0-6-6zm-2.4 15.5a2.5 2.5 0 0 0 4.8 0z"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h2.2v14H6zM20 5.8v12.4a.8.8 0 0 1-1.2.7L9.6 12.7a.8.8 0 0 1 0-1.4l9.2-6.2a.8.8 0 0 1 1.2.7z"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M15.8 5H18v14h-2.2zM4 5.8v12.4a.8.8 0 0 0 1.2.7l9.2-6.2a.8.8 0 0 0 0-1.4L5.2 5.1A.8.8 0 0 0 4 5.8z"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.8v14.4a1 1 0 0 0 1.5.9l11.3-7.2a1 1 0 0 0 0-1.8L8.5 3.9A1 1 0 0 0 7 4.8z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="5.5" y="4" width="4.6" height="16" rx="1.4"/><rect x="13.9" y="4" width="4.6" height="16" rx="1.4"/></svg>',
  vdown: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 9h3.5L12 5v14l-4.5-4H4z"/><path d="M15.5 12h5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  vup: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 9h3.5L12 5v14l-4.5-4H4z"/><path d="M15.5 12h5M18 9.5v5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
};
// Substitui todos os ícones do Entalho por Coolicons oficiais (line/round)
function ciIcon(k, fallback) {
  if (window.COOLICONS && COOLICONS.RAIL_TO_ICON && COOLICONS.RAIL_TO_ICON[k]) {
    const s = COOLICONS.svg(COOLICONS.RAIL_TO_ICON[k], 'ci');
    if (s) return s;
  }
  return fallback || '';
}
(function hydrateNotchCoolicons() {
  if (!window.COOLICONS) return;
  for (const k of Object.keys(IC)) {
    const mapped = k === 'eye' ? 'eyeoff' : k;
    const s = ciIcon(mapped);
    if (s) IC[k] = s;
  }
})();
const cfg = () => S.settings.notchCfg;
const kname = () => S.settings.notchName || 'Furana';

/* ---------- mascote ---------- */
// falando com uma IA do PC por voz: o rostinho vira o símbolo dela (girando enquanto trabalha, pulsando ao falar)
let IA_FACE = null;
function iaFace(id, size, m) {
  const anim = m === 'think' ? 'animation:iaspin 2.4s linear infinite' : m === 'talk' ? 'animation:iapulse .7s ease-in-out infinite alternate' : '';
  let g;
  if (id === 'claude') g = Array.from({ length: 12 }, (_, i) => `<rect x="46" y="${i % 2 ? 14 : 8}" width="8" height="${i % 2 ? 34 : 40}" rx="4" fill="#D97757" transform="rotate(${i * 30} 50 50)"/>`).join('');
  else if (id === 'gemini') g = '<defs><linearGradient id="iag" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4E8CF7"/><stop offset="1" stop-color="#B36CF0"/></linearGradient></defs><path d="M50 6C53 32 68 47 94 50C68 53 53 68 50 94C47 68 32 53 6 50C32 47 47 32 50 6Z" fill="url(#iag)"/>';
  else g = '<circle cx="50" cy="50" r="44" fill="#fff"/><path d="M30 36l16 14-16 14" stroke="#111" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M52 66h20" stroke="#111" stroke-width="8" stroke-linecap="round"/>';
  return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" style="display:block;transform-origin:50% 50%;${anim}">${g}</svg>`;
}
function bot(size, m) {
  // "Sem Furana" (item da loja) vestido: o lugar do Furana não ocupa espaço no entalho fechado, e a hora fica centralizada
  { let vz = false; try { vz = !IA_FACE && typeof INV !== 'undefined' && INV && INV.ok && window.LOJA && !!(LOJA.byId[(INV.equip || {}).pele] || {}).vazio; } catch { /* */ } document.documentElement.classList.toggle('kvazio', vz); }
  if (IA_FACE) return iaFace(IA_FACE, Math.round(size * 0.8), m || mood);
  // vestindo itens da Loja do Furana (inventário)
  if (typeof INV !== 'undefined' && INV && INV.ok && window.LOJA && Object.keys(INV.equip || {}).length) { try { const pe = LOJA.byId[INV.equip.pele]; return LOJA.wear(INV.equip, { base: INV.equip.chapeu || (pe && pe.ghost) ? { ...S.settings.kobi, accessory: 'none' } : S.settings.kobi, size, mood: m || mood, uid: 'n' + size, blink: S.settings.kobi.blink && S.settings.kobi.anim }); } catch { /* item que o app ainda não conhece */ } }
  return KOBI.svg({ ...S.settings.kobi, size, mood: m || mood, uid: 'n' + size, blink: S.settings.kobi.blink && S.settings.kobi.anim });
}
function setMood(m, ms) { if (typeof rageUntil !== 'undefined' && Date.now() < rageUntil && !['talk', 'listen'].includes(m)) { m = 'angry'; ms = 0; } mood = m; clearTimeout(moodT); if (ms) moodT = setTimeout(() => { mood = KVoice.wakeOn ? 'idle' : 'idle'; renderKobis(); }, ms); renderKobis(); }
function renderKobis() { document.querySelectorAll('[data-kobi]').forEach((el) => { el.innerHTML = bot(Number(el.dataset.kobi)); }); look(); }
function look() {
  const t = flyTarget || eye; const f = S ? S.settings.kobi.follow : 1;
  KOBI.lookAt(document, t.x, t.y, f);
}

/* ---------- utilidades ---------- */
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const fmt = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); const h = Math.floor(s / 3600); return h ? `${h}:${p2(Math.floor(s % 3600 / 60))}:${p2(s % 60)}` : `${p2(Math.floor(s / 60))}:${p2(s % 60)}`; };
function timerLeft(t) { if (t.type === 'stopwatch') return t.elapsed + (t.paused ? 0 : Date.now() - t.startAt); return t.paused ? t.remaining : t.endAt - Date.now(); }
const hm = (d) => `${p2(d.getHours())}:${p2(d.getMinutes())}`;
function nextAlert() {
  const now = Date.now(); const items = [];
  for (const r of S.reminders || []) { const t = new Date(r.when).getTime(); if (t > now) items.push({ t, name: r.text }); }
  for (const k of S.tasks || []) if (!k.done && k.due && k.dueTime) { const t = new Date(k.due).getTime(); if (t > now) items.push({ t, name: k.text }); }
  for (const e of S.events || []) if (!e.allDay) { const t = new Date(e.start).getTime(); if (t > now) items.push({ t, name: e.title, cal: true }); }
  items.sort((a, b) => a.t - b.t); return items[0] || null;
}
const water = () => { const h = (S.habits || []).find((x) => x.id === 'agua') || (S.habits || [])[0]; return h ? { h, n: (h.log || {})[todayKey()] || 0 } : null; };
const pending = () => (S.tasks || []).filter((t) => !t.done);
const playing = () => M && M.ok && M.title && M.status === 4;
const mpos = () => { if (!M || !M.dur) return 0; let p = M.pos || 0; if (M.status === 4 && M.upd) p += (Date.now() - M.upd) / 1000; return Math.min(M.dur, p); };

/* ---------- barra fechada ---------- */
function stateDot() { return busy ? 'work' : KVoice.mode === 'talk' ? 'listen' : KVoice.wakeOn ? 'ear' : ''; }
let immT = null;
let WORKING = null, musicFlash = 0, pillCard = null, pillCardT = null;
/* notificação no entalho: o Furana chega para o lado e a notificação aparece */
let NOTIF = null, notifQ = [], notifT = null;
const APP_COLORS = { whatsapp: '#25D366', telegram: '#2AABEE', gmail: '#EA4335', outlook: '#0F6CBD', instagram: '#E1306C', discord: '#5865F2', teams: '#6264A7', slack: '#4A154B', mercado: '#FFE600', spotify: '#1ED760' };
function appColor(a) { const k = Object.keys(APP_COLORS).find((x) => (a || '').toLowerCase().includes(x)); return k ? APP_COLORS[k] : '#8B5CF6'; }
// a animação de entrada roda UMA vez por notificação (antes ela recomeçava a cada redesenho do entalho e ficava piscando)
const notifSeenAt = new Map();
// largura da notificação acompanha o texto (mensagem curta = entalho curto)
const _nfCv = document.createElement('canvas').getContext('2d');
function notifWidth(n) { try { _nfCv.font = '700 12.5px Segoe UI'; const a = _nfCv.measureText(String(n.title || n.app || '')).width; _nfCv.font = '600 11px Segoe UI'; const b = _nfCv.measureText(String(n.body || '')).width; return Math.round(Math.max(250, Math.min(470, 118 + Math.max(a, b)))); } catch { return 470; } }
function showNotif(n) {
  const now = Date.now(), key = [n.app, n.title, n.body].map((x) => String(x || '')).join('|');
  for (const [k, t] of notifSeenAt) if (now - t > 30000) notifSeenAt.delete(k);
  if (notifSeenAt.has(key)) return; // a mesma notificação chegou de novo (o Windows/WhatsApp repete): ignora
  notifSeenAt.set(key, now);
  try { nhPush(n); } catch { /* */ } // guarda no histórico (sino)
  // nova mensagem da mesma pessoa enquanto a dela está na tela (ou na fila): atualiza no lugar, sem animar de novo
  const same = (x) => x && x.app === n.app && x.title === n.title;
  if (same(NOTIF)) { if (WAREPLY) return; NOTIF.body = n.body; NOTIF.icon = n.icon || NOTIF.icon; NOTIF.pic = n.pic || ''; NOTIF.id = n.id || NOTIF.id; clearTimeout(notifT); notifT = setTimeout(nextNotif, 6500); renderPill(); return; }
  const q = notifQ.find(same); if (q) { q.body = n.body; q.icon = n.icon || q.icon; return; }
  if (NOTIF) { notifQ.push(n); return; }
  NOTIF = n; n._fresh = true; clearTimeout(notifT); shape.classList.add('notif', 'nfnew'); renderPill(); setMood('surprised', 1500);
  setTimeout(() => { n._fresh = false; shape.classList.remove('nfnew'); }, 900);
  notifT = setTimeout(nextNotif, 6500);
}
// foto de quem mandou; sem foto, as iniciais do nome na cor do app
function notifAvatar(n) {
  const c = appColor(n.app);
  if (n.icon) return `<img class="nfi" src="${esc(n.icon)}" alt="" data-c="${c}" data-ini="${esc(notifIni(n))}" style="object-fit:cover;border-radius:50%" onerror="nfImgErr(this)">`;
  return `<span class="nfi" style="background:${c};border-radius:50%;font-size:${notifIni(n).length > 1 ? 12 : 14}px">${esc(notifIni(n))}</span>`;
}
/* ---------- histórico de notificações (sino ao lado do olho) + transcrever áudio do WhatsApp ---------- */
let NHIST = [], NHSEEN = 0, NHREPLY = null; const TRANS = { busy: false };
try { const j = JSON.parse(localStorage.getItem('kobiNotifHist') || '{}'); NHIST = j.list || []; NHSEEN = j.seen || 0; } catch { /* */ }
function nhSave() { try { localStorage.setItem('kobiNotifHist', JSON.stringify({ list: NHIST.slice(0, 40).map((x, i) => ({ ...x, icon: x.icon && x.icon.length < 60000 ? x.icon : '', pic: i < 8 && x.pic && x.pic.length < 350000 ? x.pic : '' })), seen: NHSEEN })); } catch { /* */ } }
function nhPush(n) {
  const i = NHIST.findIndex((x) => x.app === n.app && x.title === n.title && Date.now() - x.at < 10 * 60e3); // mesma pessoa há pouco: junta
  const it = { id: n.id || String(Date.now()), app: n.app, title: n.title, body: n.body, icon: n.icon || '', pic: n.pic || '', at: Date.now(), aumid: n.aumid, src: n.src };
  if (i >= 0) { const old = NHIST.splice(i, 1)[0]; it.icon = it.icon || old.icon; it.prev = [old.body, ...(old.prev || [])].filter(Boolean).slice(0, 4); }
  NHIST.unshift(it); NHIST = NHIST.slice(0, 40); nhSave(); paintBell(); if (open && view === 'notifs') renderMain();
}
const isVoice = (n) => /mensagem de voz|[aá]udio|voice message|🎤/i.test(String((n && n.body) || ''));
async function transcribeNotif(n) {
  if (TRANS.busy || !api.waTranscribe) return; TRANS.busy = true; renderPill(); if (open && view === 'notifs') renderMain();
  showBubble('reply', `Transcrevendo o áudio de ${n.title}…`, 30000);
  const r = await api.waTranscribe(n.title).catch(() => null); TRANS.busy = false;
  const txt = (r && r.text) || 'Não consegui transcrever agora.';
  const it = NHIST.find((x) => x.app === n.app && x.title === n.title); if (it && r && r.ok) { it.trans = txt; nhSave(); }
  showBubble('reply', r && r.ok ? `🎤 ${n.title}: “${txt}”` : txt, Math.min(30000, 6000 + txt.length * 60));
  renderPill(); if (open && view === 'notifs') renderMain();
}
async function nhSend() {
  const it = NHIST.find((x) => x.id === NHREPLY); const i = document.getElementById('nhIn'); const t = i && i.value.trim(); if (!it || !t) return;
  // mostra a resposta dentro do cartão da mensagem: primeiro "enviando…", depois ✓ enviado ou ✗ não foi
  const sent = { t, at: Date.now(), st: 'sending' }; it.sent = [...(it.sent || []), sent].slice(-5); NHREPLY = null; nhSave(); renderMain();
  const r = await api.waReply(it.title, t).catch(() => null);
  sent.st = r && (r.ok || /✅|Respondi/.test(r.text || '')) ? 'ok' : 'erro'; sent.err = sent.st === 'erro' ? ((r && r.text) || 'Não consegui mandar agora.') : '';
  nhSave(); if (open && view === 'notifs') renderMain();
  if (sent.st === 'erro') { showBubble('reply', sent.err, 6000); return; }
  // respondida: mostra "✓ Enviado" um instante e o cartão desliza para o lado e sai da lista
  setTimeout(() => nhDismiss(it.id), 1600);
}
function nhDismiss(id) {
  const el = document.querySelector(`.nhi[data-nid="${CSS.escape(id)}"]`);
  const drop = () => { NHIST = NHIST.filter((x) => x.id !== id); nhSave(); paintBell(); if (open && view === 'notifs') renderMain(); };
  if (!el) { drop(); return; }
  el.style.height = el.offsetHeight + 'px'; el.classList.add('gone'); setTimeout(() => { el.classList.add('shrink'); }, 260); setTimeout(drop, 560);
}
// resposta mandada pela notificação do entalho também aparece no histórico
function nhSentFrom(name, t, r) { const it = NHIST.find((x) => x.title === name); if (!it) return; const ok = r && (r.ok || /✅|Respondi/.test(r.text || '')); it.sent = [...(it.sent || []), { t, at: Date.now(), st: ok ? 'ok' : 'erro', err: ok ? '' : ((r && r.text) || '') }].slice(-5); nhSave(); if (ok) setTimeout(() => nhDismiss(it.id), 1600); }
function paintBell() {
  const host = document.getElementById('ghostbtn'); if (!host || !host.parentElement) return;
  let bb = document.getElementById('bellbtn'); if (!bb) { bb = document.createElement('button'); bb.id = 'bellbtn'; bb.dataset.act = 'nhview'; host.parentElement.appendChild(bb); }
  const unread = NHIST.filter((x) => x.at > NHSEEN).length;
  bb.className = 'ghostbtn bellbtn' + (view === 'notifs' ? ' on' : ''); bb.title = 'Notificações';
  bb.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>' + (unread ? `<i class="bn">${unread > 9 ? '9+' : unread}</i>` : '');
}
function nhWhen(t) { const s = Math.round((Date.now() - t) / 1000); return s < 60 ? 'agora' : s < 3600 ? Math.floor(s / 60) + ' min' : s < 86400 ? Math.floor(s / 3600) + ' h' : new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }); }
function vNotifs() {
  NHSEEN = Date.now(); nhSave(); setTimeout(paintBell, 0);
  const L = NHIST;
  const items = L.map((n) => `<div class="nhi" data-nid="${esc(n.id)}"><div class="nhav">${notifAvatar(n)}</div><div class="nhb"><div class="nht"><b>${esc(n.title || n.app)}</b><span>${esc(n.app || '')} · ${nhWhen(n.at)}</span><button class="nhx" data-act="nhdel" data-id="${esc(n.id)}" title="Apagar esta">✕</button></div>
      ${(n.prev || []).slice().reverse().map((p) => `<p class="old">${esc(p)}</p>`).join('')}<p>${esc((n.body || '').slice(0, 300))}</p>
      ${n.pic ? `<img class="nhpic" src="${esc(n.pic)}" alt="" onerror="this.remove()">` : ''}
      ${n.trans ? `<div class="nhtr">🎤 “${esc(n.trans)}”</div>` : ''}
      ${(n.sent || []).map((s) => `<div class="nhsent ${s.st}"><span>${esc(s.t)}</span><small>${s.st === 'ok' ? '✓ Enviado' : s.st === 'erro' ? '✗ Não foi: ' + esc((s.err || '').slice(0, 60)) : 'Enviando…'} · ${nhWhen(s.at)}</small></div>`).join('')}
      ${NHREPLY === n.id ? `<div class="nhrep"><input id="nhIn" maxlength="1000" placeholder="Responder ${esc(n.title)}… (Enter envia)"><button data-act="nhsend">Enviar</button></div>` : ''}
      <div class="nhacts">${isWa(n) ? `<button data-act="nhreply" data-id="${esc(n.id)}">↩ Responder</button>${isVoice(n) ? `<button data-act="nhtrans" data-id="${esc(n.id)}"${TRANS.busy ? ' disabled' : ''}>${TRANS.busy ? '⏳ Transcrevendo…' : '🎤 Transcrever'}</button>` : ''}` : ''}<button data-act="nhopen" data-id="${esc(n.id)}">Abrir</button></div></div></div>`).join('');
  const head = `<div class="vhead"><span style="font-size:20px">🔔</span><div><h2>Notificações</h2><small>${NHCFG ? 'Escolha de quais apps elas chegam' : 'As últimas que chegaram no ' + esc(kname())}</small></div><span class="nhtools">${L.length && !NHCFG ? '<button class="btn" data-act="nhclear">Limpar tudo</button>' : ''}<button class="btn nhgear${NHCFG ? ' on' : ''}" data-act="nhcfg" title="Escolher os apps">${NHCFG ? 'Pronto' : '⚙ Apps'}</button></span></div>`;
  if (NHCFG) return head + nhCfgHTML();
  return head + `<div class="nhlist">${items || `<div class="hint">Nenhuma notificação ainda. Quando chegar mensagem do WhatsApp (ou dos apps que você escolher no ⚙ Apps), ela aparece aqui.</div>`}</div>`;
}
// ⚙ Apps: escolher dali mesmo de quais apps as notificações chegam (o mesmo de Ajustes → Entalho → Notificações)
let NHCFG = false, NHAPPS = null;
const nfCfg = () => (S && S.settings.notchCfg && S.settings.notchCfg.notifs) || {};
function nhCfgHTML() {
  if (NHAPPS === null) { NHAPPS = []; api.notifApps().then((L) => { NHAPPS = L || []; if (open && view === 'notifs' && NHCFG) renderMain(); }).catch(() => {}); }
  const n = nfCfg(); const sel = n.apps || [];
  const all = [...new Set(['WhatsApp', 'Gmail', 'Outlook', 'Telegram', 'Instagram', 'Discord', 'Teams'].concat(NHAPPS || []))];
  return `<div class="nhcfg">
    <div class="nhrow"><span><b>Mostrar notificações no entalho</b><small>Desligado, nenhuma chega</small></span><button class="nhsw${n.on ? ' on' : ''}" data-act="nhon"><i></i></button></div>
    ${n.on ? `<div class="nhrow"><span><b>Quais apps</b><small>${sel.length ? 'Só chegam as dos marcados' : 'Nenhum marcado = chegam de todos os apps'}</small></span></div>
    <div class="nhchips">${all.map((a) => `<button class="${sel.includes(a) ? 'on' : ''}" data-act="nhapp" data-app="${esc(a)}">${sel.includes(a) ? '✓ ' : ''}${esc(a)}</button>`).join('')}</div>` : ''}
  </div>`;
}
async function nhCfgSet(patch) { const cur = nfCfg(); const next = { ...cur, ...patch }; if (S) { S.settings.notchCfg = S.settings.notchCfg || {}; S.settings.notchCfg.notifs = next; } renderMain(); await api.action('settings', { notchCfg: { notifs: next } }); }
document.addEventListener('keydown', (e) => { if (e.target && e.target.id === 'nhIn') { if (e.key === 'Enter') { e.preventDefault(); nhSend(); } else if (e.key === 'Escape') { NHREPLY = null; renderMain(); } } });
(function nhCss() { const s = document.createElement('style'); s.textContent = `
.bellbtn{right:54px!important}.bellbtn .bn{position:absolute;top:-3px;right:-3px;min-width:16px;height:16px;padding:0 4px;border-radius:99px;background:#ff3b30;color:#fff;font:700 9.5px/16px system-ui,sans-serif;font-style:normal;text-align:center}
.vhead{display:flex;align-items:center;gap:10px;margin:0 0 12px}.vhead h2{font-size:17px;margin:0}.vhead small{color:var(--dim);font-size:11.5px}
.nhlist{display:flex;flex-direction:column;gap:8px;overflow-y:auto;max-height:calc(100% - 56px);padding-right:2px}
.nhi{flex:none;display:flex;gap:11px;padding:11px 12px;border-radius:14px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.07);transition:transform .3s cubic-bezier(.5,0,.75,0),opacity .3s,height .28s ease,padding .28s ease,margin .28s ease;overflow:hidden}
.nhi.gone{transform:translateX(-110%);opacity:0}.nhi.shrink{height:0!important;padding-top:0;padding-bottom:0;margin-top:-8px;border-width:0}
.nhav .nfi{width:36px;height:36px;font-size:13px}.nhb{flex:1;min-width:0}
.nht{display:flex;align-items:baseline;gap:8px}.nht b{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.nht span{margin-left:auto;font-size:10.5px;color:var(--dim);white-space:nowrap}
.nhb p{font-size:12.5px;color:rgba(255,255,255,.82);margin:3px 0 0;line-height:1.4;word-break:break-word}.nhb p.old{color:rgba(255,255,255,.45)}
.nhtr{margin-top:6px;padding:7px 9px;border-radius:10px;background:color-mix(in srgb,var(--acc) 10%,transparent);border:1px solid color-mix(in srgb,var(--acc) 25%,transparent);font-size:12.5px;line-height:1.45;user-select:text}
.nhtools{margin-left:auto;margin-right:76px;display:flex;gap:6px}.nhtools .btn{font-size:11.5px;padding:5px 11px;margin:0!important}.nhgear.on{background:var(--acc);color:#06121f}
.nht .nhx{margin-left:6px;flex:none;width:20px;height:20px;border:0;border-radius:50%;background:rgba(255,255,255,.08);color:rgba(255,255,255,.6);font-size:10px;line-height:20px;padding:0;cursor:pointer;opacity:.55;transition:opacity .15s,background .15s}.nhi:hover .nhx{opacity:1}.nht .nhx:hover{background:rgba(255,69,58,.35);color:#fff}
.nhcfg{display:flex;flex-direction:column;gap:10px}.nhrow{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.05)}.nhrow span{flex:1;display:flex;flex-direction:column;gap:2px}.nhrow b{font-size:13px}.nhrow small{font-size:11px;color:var(--dim)}
.nhsw{flex:none;width:40px;height:23px;border-radius:99px;border:0;background:rgba(255,255,255,.18);position:relative;cursor:pointer;padding:0}.nhsw i{position:absolute;top:3px;left:3px;width:17px;height:17px;border-radius:50%;background:#fff;transition:left .15s}.nhsw.on{background:var(--acc)}.nhsw.on i{left:20px}
.nhchips{display:flex;flex-wrap:wrap;gap:6px}.nhchips button{border:1px solid rgba(255,255,255,.12);border-radius:99px;padding:5px 11px;background:rgba(255,255,255,.05);color:#fff;font:600 12px inherit;cursor:pointer}.nhchips button.on{background:color-mix(in srgb,var(--acc) 22%,transparent);border-color:var(--acc);color:var(--acc)}
.nhacts{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap}.nhacts button,.nfacts button{border:0;border-radius:8px;padding:4px 10px;background:rgba(255,255,255,.09);color:#fff;font-family:inherit;font-size:11.5px;font-weight:600;line-height:1.4;cursor:pointer}.nhacts button:hover,.nfacts button:hover{background:rgba(255,255,255,.17)}
.nhacts button[data-act="nhtrans"],.nfacts button[data-act="notiftrans"]{background:color-mix(in srgb,var(--acc) 22%,transparent);color:var(--acc)}
.nfacts{display:none;gap:6px;margin-top:5px;font-style:normal}#shape.notif.hov .nft em.nfacts{display:flex}
.nhpic{display:block;margin-top:7px;max-width:220px;max-height:160px;border-radius:10px;object-fit:cover;border:1px solid rgba(255,255,255,.1)}
.nfpicw{flex:none;height:40px;width:40px;border-radius:9px;overflow:hidden;margin-left:4px}.nfpicw img{width:100%;height:100%;object-fit:cover;display:block}#shape.notif.hov .nfpicw{height:70px;width:70px}
.nhsent{margin:6px 0 0 auto;max-width:85%;width:fit-content;padding:7px 10px;border-radius:12px 12px 4px 12px;background:#1f5c3a;font-size:12.5px;line-height:1.4;display:flex;flex-direction:column;gap:2px;user-select:text}.nhsent small{font-size:10.5px;color:rgba(255,255,255,.6);align-self:flex-end}.nhsent.ok small{color:#A855F7}.nhsent.erro{background:rgba(255,69,58,.18)}.nhsent.erro small{color:#FF8A80}.nhsent.sending{opacity:.7}
.nhrep{display:flex;gap:6px;margin-top:8px}.nhrep input{flex:1;background:#ffffff14;border:1px solid #25D36688;border-radius:8px;color:#fff;padding:6px 9px;font:500 12px inherit;outline:none}.nhrep button{border:0;border-radius:8px;padding:6px 12px;background:#25D366;color:#06130c;font-weight:800;font-size:12px;cursor:pointer}`; document.head.appendChild(s); })();
window.nfImgErr = (img) => { const s = document.createElement('span'); s.className = 'nfi'; s.style.cssText = `background:${img.dataset.c};border-radius:50%`; s.textContent = img.dataset.ini || '?'; img.replaceWith(s); if (NOTIF) NOTIF.icon = ''; };
function notifIni(n) { const w = String(n.title || n.app || '?').replace(/[^\p{L}\p{N} ]/gu, '').trim().split(/\s+/).filter(Boolean); return ((w[0] || '?')[0] + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase(); }
function nextNotif() { NOTIF = null; WAREPLY = null; shape.classList.remove('notif'); renderPill(); if (notifQ.length) setTimeout(() => showNotif(notifQ.shift()), 400); }
// responder o WhatsApp pelo entalho: clicou na notificação → caixa para digitar; o Furana abre a conversa e envia
let WAREPLY = null; // { name } enquanto a caixa de resposta está aberta
const isWa = (n) => !!n && /whatsapp/i.test(n.app || '') && !api.isMac;
// o entalho se redesenha sozinho (música, volume, hora): guarda o que a pessoa já digitou para não sumir no meio
document.addEventListener('input', (e) => { if (!WAREPLY || !e.target) return; if (e.target.id === 'waIn') WAREPLY.draft = e.target.value; else if (e.target.id === 'waPh') WAREPLY.phone = e.target.value; });
document.addEventListener('keydown', (e) => { if (e.target && (e.target.id === 'waIn' || e.target.id === 'waPh')) { if (e.key === 'Enter') { e.preventDefault(); waSend(); } else if (e.key === 'Escape') { WAREPLY = null; nextNotif(); } } });
function waReplyHTML() {
  const n = NOTIF; const c = appColor(n.app);
  void c;
  return `<span class="live nf" style="cursor:default;gap:8px;align-items:center">${notifAvatar(n)}
    <span style="display:flex;flex-direction:column;gap:4px;flex:1;min-width:0"><b style="color:#fff;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${WAREPLY.needPhone ? esc(WAREPLY.msg || 'Qual o WhatsApp de ' + (n.title || '') + '?') : 'Responder ' + esc(n.title || '')}</b>
    ${WAREPLY.needPhone ? `<input id="waPh" maxlength="20" value="${esc(WAREPLY.phone || '')}" placeholder="DDD + número, ex.: 11 91234-5678" style="width:100%;background:#ffffff14;border:1px solid #25D36688;border-radius:8px;color:#fff;padding:5px 8px;font:500 12px inherit;outline:none">` : ''}
    <input id="waIn" maxlength="1000" value="${esc(WAREPLY.draft || '')}" placeholder="Escreva e aperte Enter…" style="width:100%;background:#ffffff14;border:1px solid #ffffff2a;border-radius:8px;color:#fff;padding:5px 8px;font:500 12px inherit;outline:none${WAREPLY.needPhone ? ';display:none' : ''}"></span>
    <button data-act="wasend"${WAREPLY.busy ? ' disabled' : ''} style="background:#25D366;color:#06130c;border:0;border-radius:8px;padding:6px 10px;font-weight:800;cursor:pointer;white-space:nowrap">${WAREPLY.busy ? 'Enviando…' : 'Enviar'}</button>
    <button data-act="wacancel" title="Fechar" style="background:transparent;color:#fff9;border:0;cursor:pointer;font-size:14px">✕</button></span>`;
}
async function waSend() {
  if (!WAREPLY || WAREPLY.busy) return;
  const i = document.getElementById('waIn'), ph = document.getElementById('waPh');
  const t = ((i && i.value) || WAREPLY.draft || '').trim(); if (!t) { if (i) i.focus(); return; }
  const phone = ((ph && ph.value) || WAREPLY.phone || '').trim(); if (WAREPLY.needPhone && !phone) { if (ph) ph.focus(); return; }
  const who = WAREPLY.name;
  // mostra "Enviando…" (abrir o WhatsApp pode levar uns segundos) e não deixa a bolha sumir enquanto isso
  WAREPLY.draft = t; WAREPLY.busy = true; clearTimeout(notifT);
  { const btn = document.querySelector('[data-act="wasend"]'); if (btn) { btn.textContent = 'Enviando…'; btn.disabled = true; } if (i) i.disabled = true; }
  const r = await api.waReply(who, t, phone || undefined).catch(() => null);
  if (WAREPLY) WAREPLY.busy = false;
  if (r && r.needPhone) { // pede o número uma vez (e guarda o texto já escrito)
    WAREPLY = { name: who, draft: t, needPhone: true, msg: r.text }; const el = document.getElementById('waIn'); if (el) el.remove(); renderPill();
    setTimeout(() => { const p = document.getElementById('waPh'); if (p) { api.notchCmd('focus'); p.focus(); } }, 80); return;
  }
  WAREPLY = null; nextNotif(); try { nhSentFrom(who, t, r); } catch { /* */ }
  showBubble('reply', (r && r.text) || 'Não consegui mandar agora. Abra o WhatsApp e confira.', 6000);
}
function notifHTML() { if (WAREPLY && NOTIF) return waReplyHTML(); const n = NOTIF; return `<span class="live nf${n._fresh ? ' nfa' : ''}${isWa(n) ? ' wa' : ''}" data-act="notifopen">${notifAvatar(n)}<span class="nft"><b>${esc(n.title || n.app)}</b><span>${esc((n.body || n.app || '').replace(/\s+/g, ' ').slice(0, 240))}</span>${isWa(n) ? `<em class="nfacts"><button data-act="notifopen">↩ Responder</button>${isVoice(n) ? `<button data-act="notiftrans"${TRANS.busy ? ' disabled' : ''}>${TRANS.busy ? '⏳ Transcrevendo…' : '🎤 Transcrever'}</button>` : ''}<button data-act="notifapp">Abrir</button></em>` : '<em>Clique para abrir</em>'}</span>${n.pic ? `<span class="nfpicw"><img src="${esc(n.pic)}" alt="" onerror="this.parentElement.remove()"></span>` : ''}<button data-act="notifclose" title="Fechar" style="margin-left:auto;flex:none;background:#ffffff14;border:0;color:#fffa;width:24px;height:24px;border-radius:50%;cursor:pointer;font-size:12px;line-height:24px">✕</button></span>`; }
/* troca de música na ilha (onda de cor / disco, um de cada vez): compara a música mostrada agora com a última que apareceu.
   Funciona venha a troca de onde vier (voz, Spotify, botão), mesmo se no meio a ilha mostrou o "ouvindo". */
let trkLast = null, trkSwapUntil = 0, trkPrevKey = '';
function trackSwapCheck() {
  if (open || bubble || NOTIF || !window.KANIM || !KANIM.trackSwap) return;
  const n = pill.querySelector('[data-trk]'); if (!n) return;
  const key = n.dataset.trk; if (!key) return;
  // a capa do Spotify chega depois do nome: se o cartão está aberto sem capa, coloca agora
  { const c = shape.querySelector('.kxcard .kxc'); if (c && n.dataset.art && !c.querySelector('img')) { const im = new Image(); im.alt = ''; im.src = n.dataset.art; im.style.opacity = '0'; im.onload = () => im.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, fill: 'forwards' }); c.textContent = ''; c.appendChild(im); } }
  if (Date.now() < trkSwapUntil && trkLast && trkLast.key === key) { trkLast.at = Date.now(); return; } // animando: não copia a música escondida
  const copy = n.cloneNode(true);
  // o Spotify às vezes "pisca" a música anterior logo depois de pular: voltar para ela em menos de 6 s não anima
  const bounce = trkPrevKey === key && Date.now() - trkSwapUntil < 5000;
  if (trkLast && trkLast.key !== key && Date.now() - trkLast.at < 180000 && !bounce) {
    const r = n.getBoundingClientRect(); trkSwapUntil = Date.now() + 2000; trkPrevKey = trkLast.key;
    KANIM.trackSwap(shape, { el: trkLast.el.cloneNode(true), r: { left: r.left, top: r.top, height: r.height } }, n, n.dataset.art || '', getComputedStyle(shape).getPropertyValue('--acc'));
  }
  trkLast = { key, el: copy, at: Date.now() };
}
// a mesma música pode vir escrita diferente (Spotify x Windows: "(Ao Vivo)", " - Remaster"): compara só o começo do nome
const trkKey = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\(.*?\)|\[.*?\]|\s-\s.*$/g, '').replace(/[^a-z0-9]/g, '').slice(0, 24);
const trkAttr = (name, art) => (trkKey(name) ? ` data-trk="${trkKey(name)}" data-art="${esc(art || '')}"` : '');
function pillCardHTML() {
  const s = pillCard, tr = s.track || {};
  const lbl = s.state === 'search' ? `🔎 Procurando “${esc(s.q)}”…` : s.state === 'found' || s.state === 'opening' ? `<span class="spin"></span><span class="nm">${esc(tr.name || s.q)}</span>` : s.state === 'playing' ? `<span class="eqm"><b></b><b></b><b></b></span><span class="nm">${esc(tr.name || '')}</span><span class="ar">${esc(tr.artist || '')}</span>` : '⚠️ ' + esc((s.text || 'Não deu certo').slice(0, 60));
  return `<span class="live mflash ${s.state}"${s.state === 'playing' || s.state === 'found' || s.state === 'opening' ? trkAttr(tr.name, tr.art) : ''}>${tr.art ? `<img src="${esc(tr.art)}">` : ''}${lbl}</span>`;
}
/* atualização disponível: aparece no entalho até atualizar (o ✕ esconde até reabrir o Furana) */
let UPD = null, updHidden = false;
const updShow = () => !!(UPD && UPD.available && UPD.latest && (UPD.downloading || !updHidden));
// o aviso pulsa só nos primeiros 15 s (pulsando sem parar custava 11–15% do processador gráfico)
let updSince = 0;
const updStill = () => { if (!updSince) { updSince = Date.now(); setTimeout(() => { try { renderPill(); } catch { /* */ } }, 15500); } return Date.now() - updSince > 15000 ? ' still' : ''; };
// entalho aberto: no canto de cima (ao lado do olho) aparece "Atualizar agora" quando tem versão nova;
// tocando, baixa ali mesmo mostrando a porcentagem (fechado, a pílula mostra o download)
function paintUpdBtn(side) {
  const host = (side || document.getElementById('side') || {}).parentElement; if (!host) return;
  let b = document.getElementById('updbtn');
  if (!(UPD && UPD.available && UPD.latest)) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('button'); b.id = 'updbtn'; host.appendChild(b); }
  b.dataset.act = UPD.downloading ? '' : 'updgo';
  b.className = 'updbtn' + (UPD.downloading ? ' dl' : '') + (UPD.error ? ' err' : '');
  b.innerHTML = UPD.downloading ? `<span>⬇️ Baixando ${UPD.pct || 0}%</span><i style="width:${UPD.pct || 0}%"></i>` : UPD.error ? '⚠️ Tentar atualizar de novo' : `⬆ Atualizar para ${esc(UPD.latest.version)}`;
  b.title = UPD.downloading ? 'Baixando a versão nova. O Furana reabre sozinho quando terminar.' : 'Baixa e instala a versão nova (o Furana reabre sozinho)';
}
function updHTML() {
  const st = updStill();
  if (st) return updHTMLraw().replace('class="live upd"', 'class="live upd still"');
  return updHTMLraw();
}
function updHTMLraw() {
  if (UPD.downloading) return `<span class="live upd"><span>⬇️</span><span class="nm">Atualizando</span><span class="dlbar"><i style="width:${UPD.pct || 0}%"></i></span><span class="wt">${UPD.pct || 0}%</span></span>`;
  if (UPD.error) return `<span class="live upd" data-act="updgo"><span>⚠️</span><span class="nm">Atualização falhou — tentar de novo</span><button class="x" data-act="updhide" title="Depois">✕</button></span>`;
  return `<span class="live upd" data-act="updgo" title="Clique para atualizar"><span>🎉</span><span class="nm">Atualização ${esc(UPD.latest.version)} · clique aqui</span><button class="x" data-act="updhide" title="Depois">✕</button></span>`;
}
function workLive() { const s = Math.floor((Date.now() - WORKING.at) / 1000); const left = WORKING.eta - s; return `<span class="live work"><span class="wk">${WORKING.icon}</span><span class="nm">${esc(WORKING.label)}…</span><span class="wt">${left > 0 ? '~' + left + 's' : s + 's'}</span></span>`; }
// relógio ↔ próximo alarme: 7 s a hora, 4 s o alarme (pelo relógio, para não reiniciar quando o entalho redesenha)
const SWAP_CYCLE = 11000, SWAP_CLOCK = 7000;
const swapFace = () => (Date.now() % SWAP_CYCLE < SWAP_CLOCK ? 'a' : 'b');
function swapTo(el, which) {
  const inc = el.querySelector('.face.' + which), out = el.querySelector('.face.' + (which === 'a' ? 'b' : 'a')); if (!inc || !out) return;
  inc.style.transition = 'none'; inc.style.clipPath = 'inset(0 100% 0 0)'; inc.style.opacity = '1'; inc.style.zIndex = '2'; out.style.zIndex = '1';
  void inc.offsetWidth; inc.style.transition = 'clip-path .6s cubic-bezier(.6,0,.3,1)'; inc.style.clipPath = 'inset(0 0 0 0)';
  el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
  setTimeout(() => { if (inc.style.zIndex === '2') out.style.opacity = '0'; }, 640);
  el.dataset.face = which;
}
/* ---- estilo Furana: o entalho mostra o nome e, quando ele fala, ondas de voz no lugar do mascote ---- */
// só para quem comprou a voz do Furana (ou o dono): sem ela, fica o entalho normal
const jarvisStyle = () => !!(S && cfg().style === 'jarvis' && (S.settings.voice.jarvisOwned || /^hiagorzandonadi@gmail\.com$/i.test(String((S.settings.license || {}).email || '').trim())));
const JV_WAVE = `<span class="jvwave">${'<i></i>'.repeat(17)}</span>`;
let jvRAF = 0;
function jvLoop() {
  if (jvRAF || !jarvisStyle()) return;
  const step = (ts) => {
    if (!jarvisStyle()) { jvRAF = 0; return; }
    const bars = document.querySelectorAll('.jvwave i'); const talking = document.body.classList.contains('speaking');
    const n = bars.length; const t = ts / 1000;
    bars.forEach((b, i) => {
      const x = i / Math.max(1, n - 1); const env = Math.sin(Math.PI * x); // mais alto no meio, como uma onda de voz
      const v = talking ? (0.25 + 0.75 * Math.abs(Math.sin(t * 7.3 + i * 0.9) * Math.sin(t * 3.1 + i * 0.37) + 0.35 * Math.sin(t * 11 + i * 1.7))) : 0.12 + 0.06 * Math.sin(t * 2 + i * 0.6);
      b.style.transform = `scaleY(${Math.min(1, 0.12 + env * v).toFixed(3)})`;
    });
    jvRAF = requestAnimationFrame(step);
  };
  jvRAF = requestAnimationFrame(step);
}
let RING_ALARM = null, alarmCtx = null, alarmBeepT = null, alarmStopAt = 0;
function stopAlarmSound() {
  clearInterval(alarmBeepT); alarmBeepT = null;
  if (alarmCtx) { try { alarmCtx.close(); } catch { /* */ } alarmCtx = null; }
}
function beepAlarmOnce() {
  if (!alarmCtx) return;
  const t0 = alarmCtx.currentTime;
  [0, 0.18, 0.36, 0.72, 0.9, 1.08].forEach((dt, i) => {
    const o = alarmCtx.createOscillator(), g = alarmCtx.createGain();
    o.type = 'sine'; o.frequency.value = i % 3 === 2 ? 1320 : 990;
    g.gain.setValueAtTime(0, t0 + dt); g.gain.linearRampToValueAtTime(0.32, t0 + dt + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t0 + dt + 0.16);
    o.connect(g).connect(alarmCtx.destination); o.start(t0 + dt); o.stop(t0 + dt + 0.18);
  });
}
function startAlarmSound() {
  stopAlarmSound();
  alarmStopAt = Date.now() + 5 * 60e3;
  try { alarmCtx = new AudioContext(); } catch { return; }
  beepAlarmOnce();
  alarmBeepT = setInterval(() => { if (Date.now() > alarmStopAt) return stopAlarmSound(); beepAlarmOnce(); }, 2000);
}
function showAlarm(info) {
  RING_ALARM = { kind: info.kind || 'reminder', id: info.id || '', title: info.title || 'Alarme', when: info.when || new Date().toISOString() };
  shape.classList.remove('flash'); void shape.offsetWidth; shape.classList.add('flash');
  setMood('surprised', 4000);
  startAlarmSound();
  renderPill();
}
function clearAlarm() {
  RING_ALARM = null;
  stopAlarmSound();
  renderPill();
}
function alarmPillHTML(a) {
  const hh = a.when ? hm(new Date(a.when)) : hm(new Date());
  const okLbl = a.kind === 'timer' ? 'OK' : '✓';
  return `<span class="live alrm" data-alarm="${esc(a.id)}">${IC.bell}<span class="tt">${esc(hh)}</span><span class="nm" title="${esc(a.title)}">${esc(a.title || 'Alarme')}</span><button class="snz" data-act="alarmsnooze" title="Adiar 5 minutos">+5 min</button><button class="okb" data-act="alarmdone" title="Concluir">${okLbl}</button><button class="stp" data-act="alarmstop" title="Parar alarme">Parar</button></span>`;
}
function renderPill() {
  if (!S) return; // um aviso (música, atualização) pode chegar antes dos dados carregarem
  // caixa de resposta do WhatsApp aberta: não redesenha a pílula (perderia o que a pessoa está digitando)
  if (WAREPLY && NOTIF && document.getElementById('waIn')) return;
  const L = cfg().live; let live = '';
  const timer = L.timer && (S.timers || []).find((t) => !t.done);
  if (RING_ALARM) live = alarmPillHTML(RING_ALARM);
  else if (NOTIF) live = notifHTML();
  else if (recPillOn()) live = recLive(); // gravando a tela: ● e o tempo (toque para parar)
  else if (invPillOn()) live = invLive(); // chegou presente da Loja do Furana
  else if (VOLFX) live = volHTML();
  else if (MEMFX && !open) live = memfxHTML();
  else if (pillCard) live = pillCardHTML();
  else if (WORKING) live = workLive();
  else if (DOWNLOAD) live = dlHTML();
  else if (Date.now() < musicFlash && M && M.ok && M.title) live = `<span class="live mflash"${trkAttr(M.title, M.art)}>${M.art ? `<img src="${esc(M.art)}">` : '🎵'}<span class="eqm"><b></b><b></b><b></b></span><span class="nm">${esc(M.title)}</span><span class="ar">${esc(M.artist || '')}</span></span>`;
  else if (busy) live = `<span class="live think"><span class="nm">Pensando</span><span class="dots"><i></i><i></i><i></i></span><button class="cancelb" data-act="cancelreq" title="Cancelar">✕</button></span>`;
  else if (updShow()) live = updHTML();
  else if (timer) live = `<span class="live">${IC.ring}<span class="nm">${esc(timer.name)}</span><span data-tid="${timer.id}">${fmt(timerLeft(timer))}</span></span>`;
  else if (L.music && playing()) live = `<span class="live"${trkAttr(M.title, M.art)}><span class="eqm"><b></b><b></b><b></b></span><span class="nm">${esc(M.title)}</span></span>`;
  else if (L.reminder) {
    const n = nextAlert();
    // com relógio: mostra a hora e, de tempos em tempos, uma linha passa e revela o próximo alarme
    if (n && L.clock && n.t - Date.now() < 12 * 3600e3) { const f = swapFace(); live = `<span class="live swap" style="color:#fff"><span class="face a" style="${f === 'a' ? '' : 'opacity:0'}">${hm(new Date())}</span><span class="face b" style="${f === 'b' ? 'z-index:2' : 'opacity:0'}">${n.cal ? IC.cal : IC.bell}<span>${hm(new Date(n.t))}</span></span><i class="sweep"></i></span>`; }
    else if (n && n.t - Date.now() < 3600e3) live = `<span class="live">${n.cal ? IC.cal : IC.bell}<span>${hm(new Date(n.t))}</span></span>`;
  }
  if (!live && L.clock) live = `<span class="live" style="color:#fff">${hm(new Date())}</span>`;
  const sz = { s: 22, m: 26, l: 30 }[S.settings.kobi.size] || 26;
  // relógio sempre visível (opção): fica no canto direito mesmo com música/timer
  const clk = L.clockAlways && !RING_ALARM && !NOTIF && !live.includes('class="live" style="color:#fff"') && !live.includes('live swap') ? `<span class="live clk">${hm(new Date())}</span>` : '';
  const pm = PHONEMIC && !RING_ALARM && !NOTIF && !MEMFX ? '<span class="live pmic" title="Microfone do celular conectado"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18h2"/></svg><i></i></span>' : '';
  const ph = `${jarvisStyle() ? '<span class="jvname">Furana</span>' : `<span data-kobi="${sz}">${bot(sz)}</span>`}<span class="dot ${stateDot()}"></span>${live}${pm}${clk}`;
  // notificação: não redesenha à toa (redesenhar reinicia a animação e "pisca" embaixo do mouse)
  // durante a animação de troca de música não redesenha igual (cortaria a animação no meio)
  if (!(NOTIF && pill._h === ph) && !(Date.now() < trkSwapUntil && pill._h === ph)) pill.innerHTML = ph; pill._h = ph;
  trackSwapCheck();
  if (NOTIF && !open && !bubble) shape.style.setProperty('--w', '470px'); // notificação: entalho estica para caber a mensagem
  // no modo invisível ele aparece quando tem algo acontecendo (alarme, música nova, timer, pensando…)
  shape.classList.toggle('alive', !!(RING_ALARM || NOTIF || recPillOn() || invPillOn() || VOLFX || pillCard || WORKING || DOWNLOAD || busy || Date.now() < musicFlash || timer || updShow()));
  const lw = [...pill.querySelectorAll('.live')].reduce((a, e) => a + (e.scrollWidth || 0) + 10, 0);
  if (MEMFX && !open && !bubble) { shape.style.setProperty('--w', '520px'); shape.style.setProperty('--h', '104px'); mountMemfx(); }
  else if (!open && !bubble) {
    let w = RING_ALARM ? Math.min(560, Math.max(410, 120 + lw + sz)) : NOTIF ? notifWidth(NOTIF) : Math.min(pillCard || Date.now() < musicFlash ? 520 : 440, (live ? 120 + lw : 110) + sz + (jarvisStyle() ? 74 : 0)), h = RING_ALARM ? 44 : NOTIF ? 52 : 36;
    // MacBook com entalho de câmera: soma a largura da câmera (~200 px) para o conteúdo ficar nas laterais, e a altura acompanha a barra de menus
    if (document.documentElement.classList.contains('hwnotch')) { const hw = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--hwh')) || 37; if (NOTIF) { w = 440; h = hw + 50; } else { w = Math.max(380, w + 210); h = hw; } }
    shape.style.setProperty('--w', w + 'px'); shape.style.setProperty('--h', h + 'px');
  }
  shape.classList.toggle('glow', !!cfg().glow);
  look();
}

/* ---------- bolha (ouvindo / pensando / resposta) ---------- */
let REPLY_EXTRA = { sources: [] };
function moreHTML(text) {
  const src = (REPLY_EXTRA.sources || []).map((s) => `<button class="src" data-url="${esc(s.url)}" title="${esc(s.title)}"><b>${esc(s.host)}</b><span>${esc(s.title)}</span></button>`).join('');
  const lst = (REPLY_EXTRA.list || []).length ? `<ul class="rlist">${REPLY_EXTRA.list.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
  // responder ali mesmo, embaixo da mensagem (vai para quem está ativo: o Furana ou a IA do PC)
  const to = IA.voice ? (((IA.list || []).find((x) => x.id === IA.voice) || {}).name || 'IA') : kname();
  const qr = `<div class="qrep" style="display:flex;gap:6px;margin-top:10px"><input id="qrepIn" maxlength="2000" placeholder="Responder ao ${esc(to)}…" autocomplete="off" style="flex:1;min-width:0;background:#ffffff14;border:1px solid #ffffff2a;border-radius:10px;color:#fff;padding:7px 10px;font:500 12.5px inherit;outline:none"><button data-act="qrepsend" title="Enviar" style="border:0;border-radius:10px;background:#A855F7;color:#0b0c10;font-weight:800;padding:0 12px;cursor:pointer">➤</button></div>`;
  // foto do assunto (pergunta): grande no topo quando o balão abre (passou o mouse); clicar abre a fonte
  const img = REPLY_EXTRA.img ? `<div class="rbig"><img src="${esc(REPLY_EXTRA.img)}" alt="" referrerpolicy="no-referrer" onerror="this.parentNode.remove()">${REPLY_EXTRA.imgFrom ? `<span>📷 ${esc(REPLY_EXTRA.imgFrom)}</span>` : ''}</div>` : '';
  return `<div class="more">${img}<div class="full">${linkifyNotch(text)}</div>${lst}${src ? `<div class="srcs"><i>📚 Referências</i>${src}</div>` : ''}${qr}</div>`;
}
function qrepSend() { const i = document.getElementById('qrepIn'); const t = i ? i.value.trim() : ''; if (!t) return; i.value = ''; i.blur(); moreClose(); hideBubble(); send(t, 'notch'); }
document.addEventListener('keydown', (e) => { if (e.target && e.target.id === 'qrepIn') { if (e.key === 'Enter') { e.preventDefault(); qrepSend(); } else if (e.key === 'Escape') { e.target.value = ''; e.target.blur(); moreClose(); } } });
// digitando: o balão não some nem encolhe
document.addEventListener('focusin', (e) => { if (e.target && e.target.id === 'qrepIn') { clearTimeout(bubbleT); api.notchCmd('focus'); } });
document.addEventListener('input', (e) => { if (e.target && e.target.id === 'qrepIn') clearTimeout(bubbleT); });
/* ---------- cartões visuais da resposta (reply.card vindo do main): clima, timer, hora, dias até uma data e status do PC ----------
   O cartão aparece no lugar do texto da bolha (o texto continua sendo falado) e some junto com ela.
   Só o timer e o relógio mudam sozinhos: 1 vez por segundo, e só enquanto o cartão está na tela. */
let KCARD = null; // { text, card } da última resposta com cartão
const KC_SIZE = { weather: [470, 178], timer: [400, 104], time: [400, 104], days: [400, 104], pc: [430, 132], news: [560, 150], tasks: [470, 132], musicup: [440, 112], wxmap: [470, 178] }; // mapa do mesmo tamanho do tempo: a troca não muda o tamanho do entalho
// notícias: uma matéria por vez (foto + título + jornal), trocando no ritmo da fala; as bolinhas mostram em qual está
let NEWS_I = 0, NEWS_T = null;
function newsSlide(i) {
  const c = KCARD && KCARD.card; if (!c || c.type !== 'news') return; const L = c.items || []; if (!L.length) return;
  NEWS_I = Math.max(0, Math.min(L.length - 1, i)); const n = L[NEWS_I];
  const el = document.getElementById('kcNews'); if (!el) return;
  const pic = (x) => (x.img ? `<img src="${esc(x.img)}" alt="" onerror="this.remove()">` : '<span class="kc-em">📰</span>');
  if (c.fixed) {
    // apresentação do Furana: a notícia da vez em destaque e, embaixo, TODAS lado a lado (foto, título e resumo);
    // a da vez fica acesa, as que já passaram com ✓; clicar numa pula para ela
    const main = c.pile
      ? `<div class="kcn-main kcn-done"><span class="kc-em">🗞️</span><div class="kc-m"><small>Resumo de hoje</small><b>${L.length} ${L.length === 1 ? 'notícia' : 'notícias'} para o senhor</b></div></div>`
      : `<div class="kcn-main" data-i="${NEWS_I}">${pic(n)}<div class="kc-m"><small>${esc(n.src || 'Notícia')} · ${NEWS_I + 1} de ${L.length}</small><b>${esc(n.t)}</b>${n.d ? `<p class="kcn-d">${esc(n.d)}</p>` : ''}<div class="kcn-btns"><button data-seq="next">Próxima notícia ▶</button><button data-seq="skip">Pular notícias ⏭</button></div></div></div>`;
    const strip = `<div class="kcn-strip">${L.map((x, k) => `<div class="kns${!c.pile && k === NEWS_I ? ' on' : ''}${c.pile || k < NEWS_I ? ' done' : ''}" data-seqgo="${k}" style="animation-delay:${k * 0.06}s">${x.img ? `<img src="${esc(x.img)}" alt="" onerror="this.remove()">` : ''}<div><b>${esc(x.t)}</b><span>${esc(x.d || x.src || '')}</span></div></div>`).join('')}</div>`;
    el.innerHTML = main + strip; el.classList.add('kcn-fx');
    clearTimeout(NEWS_T); return;
  }
  el.classList.remove('kcn-fx');
  el.innerHTML = `${pic(n)}<div class="kc-m"><small>${esc(n.src || 'Notícia')} · ${NEWS_I + 1} de ${L.length}</small><b>${esc(n.t)}</b><div class="kcn-dots">${L.map((_, k) => `<i class="${k === NEWS_I ? 'on' : ''}"></i>`).join('')}</div></div>`;
  clearTimeout(NEWS_T);
  if (NEWS_I < L.length - 1 && !c.fixed) NEWS_T = setTimeout(() => { if (bubble && KCARD && KCARD.card === c) newsSlide(NEWS_I + 1); }, Math.max(3200, 1400 + n.t.length * 75));
}
const wxEm = (c, day) => (c === 0 ? (day ? '☀️' : '🌙') : c <= 2 ? (day ? '🌤️' : '☁️') : c === 3 ? '☁️' : c <= 48 ? '🌫️' : c <= 57 ? '🌦️' : c <= 67 ? '🌧️' : c <= 77 ? '❄️' : c <= 82 ? '🌧️' : c <= 86 ? '❄️' : '⛈️');
const wxKind = (c, day) => (c >= 51 && !(c >= 71 && c <= 77) && !(c >= 85 && c <= 86) ? 'rain' : c >= 71 ? 'snow' : !day ? 'night' : c <= 2 ? 'sun' : 'cloud');
const kcClock = (ms) => { const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), p = (n) => String(n).padStart(2, '0'); return (h ? h + ':' + p(m) : p(m)) + ':' + p(s % 60); };
const kcN = (v) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : 0);
// mapa escuro (3×3 pedaços de 256 px) centrado na cidade + radar de chuva. zoom=true: entra com o zoom rápido (cartão do mapa);
// false: já parado no lugar (fundo do cartão do tempo logo depois — parece o mesmo mapa continuando)
function mapLayer(c, zoom) {
  const z = c.z || 7, n = 2 ** z, lr = (Number(c.lat) * Math.PI) / 180;
  const fx = ((Number(c.lon) + 180) / 360) * n, fy = ((1 - Math.log(Math.tan(lr) + 1 / Math.cos(lr)) / Math.PI) / 2) * n;
  const tx = Math.floor(fx), ty = Math.floor(fy); const cx = 256 + (fx - tx) * 256, cy = 256 + (fy - ty) * 256;
  let t = '';
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = ((tx + dx) % n + n) % n, y = ty + dy, st = `left:${(dx + 1) * 256}px;top:${(dy + 1) * 256}px`;
    t += `<img src="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/${z}/${y}/${x}" style="${st}" alt="" onerror="this.style.visibility='hidden'">`;
    if (c.radar) t += `<img class="rd" src="${esc(String(c.radar).replace('{z}', z).replace('{x}', x).replace('{y}', y))}" style="${st}" alt="" onerror="this.remove()">`;
  }
  return `<div class="kmap-g${zoom ? '' : ' still'}" style="--cx:${cx.toFixed(1)}px;--cy:${cy.toFixed(1)}px">${t}</div>`;
}
function kcardHTML(c) {
  if (!c || !KC_SIZE[c.type]) return '';
  if (c.type === 'weather' && c.map) {
    // tempo em cima do mapa (continuação da varredura): mapa parado e escurecido, informações entrando por cima
    // as horas entram uma por uma; cada uma tem a barrinha de chuva (enche quando ele fala da chuva — ver wxTour)
    const hrs = (c.hours || []).slice(0, 5).map((h, i) => `<div style="animation-delay:${0.5 + i * 0.22}s"><small>${kcN(h.h)}h</small><i>${wxEm(h.code, h.day !== false)}</i><b>${kcN(h.temp)}°</b>${h.rain == null ? '' : `<em>${kcN(h.rain)}%</em><u style="--r:${Math.max(4, Math.min(100, Number(h.rain) || 0))}%"></u>`}</div>`).join('');
    const kind = wxKind(c.code, c.day !== false), wet = kind === 'rain' || Number(c.rain) >= 50;
    // fundo animado conforme o tempo: chuva caindo, nuvens passando ou o brilho do sol
    const fx = `<i class="kwm-fx fx-${kind}${wet ? ' fx-wet' : ''}"><b></b><b></b><b></b></i>`;
    return `<div class="kc kcw kcwm" data-k="${kind}"><div class="kwm-bg">${mapLayer(c.map, false)}${fx}<i class="kmap-pin"></i></div>
      <div class="kc-top"><span class="kc-em">${wxEm(c.code, c.day !== false)}</span><div class="kc-now"><b data-wxn="${kcN(c.temp)}">${kcN(c.temp)}°</b><span>${esc(c.desc || '')}</span></div>
      <div class="kc-side"><b>${esc(c.city || '')}</b><span class="kwm-mm">Máx ${kcN(c.max)}° · Mín ${kcN(c.min)}°</span><span class="kwm-rn">💧 Chuva ${c.rain == null ? '–' : kcN(c.rain) + '%'}${c.feels == null ? '' : ' · Sensação ' + kcN(c.feels) + '°'}</span>${c.rain == null ? '' : `<span class="kwm-rb"><i style="--r:${Math.max(3, Math.min(100, Number(c.rain) || 0))}%"></i></span>`}</div></div>${hrs ? `<div class="kc-hrs">${hrs}</div>` : ''}</div>`;
  }
  if (c.type === 'weather') {
    const hrs = (c.hours || []).slice(0, 5).map((h) => `<div><small>${kcN(h.h)}h</small><i>${wxEm(h.code, h.day !== false)}</i><b>${kcN(h.temp)}°</b>${h.rain == null ? '' : `<em>${kcN(h.rain)}%</em>`}</div>`).join('');
    return `<div class="kc kcw" data-k="${wxKind(c.code, c.day !== false)}"><div class="kc-top"><span class="kc-em">${wxEm(c.code, c.day !== false)}</span><div class="kc-now"><b>${kcN(c.temp)}°</b><span>${esc(c.desc || '')}</span></div>
      <div class="kc-side"><b>${esc(c.city || '')}</b><span>Máx ${kcN(c.max)}° · Mín ${kcN(c.min)}°</span><span>💧 Chuva ${c.rain == null ? '–' : kcN(c.rain) + '%'}${c.feels == null ? '' : ' · Sensação ' + kcN(c.feels) + '°'}</span></div></div>${hrs ? `<div class="kc-hrs">${hrs}</div>` : ''}</div>`;
  }
  if (c.type === 'timer') {
    const left = c.stopwatch ? Date.now() - (c.startAt || Date.now()) : (c.endAt || 0) - Date.now(); const pct = c.stopwatch || !c.total ? 0 : Math.max(0, Math.min(100, (1 - left / c.total) * 100));
    return `<div class="kc kct"><span class="kc-em">${c.stopwatch ? '⏱️' : '⏳'}</span><div class="kc-m"><small>${c.stopwatch ? 'Cronômetro' : 'Timer'}${c.name ? ' · ' + esc(c.name) : ''}</small><b id="kcTime">${kcClock(left)}</b>${c.stopwatch ? '' : `<div class="kc-bar"><i id="kcBar" style="width:${pct.toFixed(1)}%"></i></div>`}</div></div>`;
  }
  if (c.type === 'time') {
    const d = new Date(); return `<div class="kc kct"><span class="kc-em">🕐</span><div class="kc-m"><small>${esc(d.toLocaleDateString('pt-BR', { weekday: 'long' }))}</small><b id="kcTime">${hm(d)}</b><span>${esc(d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' }))}</span></div></div>`;
  }
  if (c.type === 'news') { setTimeout(() => newsSlide(c.start || 0), 0); return '<div class="kc kcn" id="kcNews"></div>'; }
  if (c.type === 'wxmap') return `<div class="kc kcmap"><div class="kmap-v">${mapLayer(c, true)}<i class="kmap-grid"></i><i class="kmap-scan"></i><i class="kmap-pin"></i>
      <div class="kmap-l"><small>Varredura meteorológica</small><b>${esc(c.city || '')}</b><span>${kcN(c.temp)}° · 💧 ${c.rain == null ? '–' : kcN(c.rain) + '%'}</span></div></div></div>`;
  if (c.type === 'musicup') return `<div class="kc kcmu">${c.art ? `<img src="${esc(c.art)}" alt="" onerror="this.remove()">` : '<span class="kc-em">🎵</span>'}<div class="kc-m"><small>🔊 Ouvindo a sua preferida</small><b>${esc(c.title || '')}</b><span>${esc(c.artist || '')}</span><div class="kc-bar"><i class="kmu-bar"></i></div></div></div>`;
  if (c.type === 'tasks') { const L = (c.items || []).slice(0, 4); return `<div class="kc kctk"><span class="kc-em">🗂️</span><div class="kc-m"><small>${esc(c.title || 'Seu dia')}</small>${L.length ? L.map((x) => `<div class="kctk-i"><i></i><span>${esc(x.t)}</span>${x.h ? `<em>${esc(x.h)}</em>` : ''}</div>`).join('') : '<b>Agenda livre ✨</b>'}</div></div>`; }
  if (c.type === 'days') return `<div class="kc kct"><span class="kc-em">📅</span><div class="kc-m"><small>Faltam</small><b>${kcN(c.days)} ${kcN(c.days) === 1 ? 'dia' : 'dias'}</b><span>para ${esc(c.label || '')}${c.date ? ' · ' + esc(c.date) : ''}</span></div></div>`;
  const bar = (l, p, sub) => `<div class="kc-row"><small>${l}</small><div class="kc-bar${p > 85 ? ' hot' : ''}"><i style="width:${Math.max(0, Math.min(100, p))}%"></i></div><b>${sub}</b></div>`;
  return `<div class="kc kcp"><span class="kc-em">💻</span><div class="kc-m">${bar('CPU', kcN(c.cpu), kcN(c.cpu) + '%')}${bar('Memória', kcN(c.mem), kcN(c.mem) + '%')}<span>${c.memUsed ? esc(String(c.memUsed).replace('.', ',')) + ' de ' + esc(c.memTotal) + ' GB · ' : ''}Disco C: ${esc(c.diskFree)} GB livres${c.battery ? ' · Bateria ' + esc(c.battery) : ''}${c.uptime ? ' · Ligado há ' + esc(c.uptime) : ''}</span></div></div>`;
}
setInterval(() => {
  const el = document.getElementById('kcTime'); if (!el || !KCARD || !bubble) return; const c = KCARD.card;
  if (c.type === 'time') { el.textContent = hm(new Date()); return; }
  if (c.type !== 'timer') return;
  const left = c.stopwatch ? Date.now() - (c.startAt || Date.now()) : (c.endAt || 0) - Date.now(); el.textContent = kcClock(left);
  const b = document.getElementById('kcBar'); if (b && c.total) b.style.width = Math.max(0, Math.min(100, (1 - left / c.total) * 100)).toFixed(1) + '%';
}, 1000);
function showBubble(kind, text, ms) {
  bubble = { kind, text }; clearTimeout(bubbleT); shape.classList.remove('more');
  const kc = kind === 'reply' && !open && KCARD && KCARD.text === text ? kcardHTML(KCARD.card) : '';
  shape.classList.toggle('card', !!kc);
  // o balão não pega o mouse da tela inteira: a janela do entalho é grande e transparente, e aceitar o mouse nela
  // bloqueava os cliques no topo da tela enquanto o Furana ouvia/falava. Só pega quando o mouse está em cima do balão.
  const entering = !open && !shape.classList.contains('talk');
  // a ilha já estava à vista (pílula com música, relógio...)? então ela só estica para o lado, sem descer de novo
  let pre = null; if (entering && kind === 'listen') { try { const cs = getComputedStyle(shape); const r = shape.getBoundingClientRect(); if (+cs.opacity > 0.5 && r.height > 6 && r.width > 20) pre = { w: r.width, h: r.height }; } catch { /* */ } }
  shape.classList.toggle('listening', kind === 'listen' && !open);
  try { if (window.KANIM) KANIM.setListen(shape, curListen(), kind === 'listen' && !open, curColor()); } catch { /* */ }
  if (!open) { shape.classList.add('talk'); shape.style.removeProperty('--w'); shape.style.removeProperty('--h'); setAccept(true); }
  if (kc) { const z = KCARD.card.type === 'news' && KCARD.card.fixed ? [680, KCARD.card.pile ? 156 : 262] : KC_SIZE[KCARD.card.type]; shape.style.setProperty('--w', z[0] + 'px'); shape.style.setProperty('--h', (z[1] - (KCARD.card.type === 'weather' && !(KCARD.card.hours || []).length ? 62 : 0)) + 'px'); }
  // compacto: ouvindo = bolinha vermelha + o que você fala; ouvido = sua frase + pontinhos (sem "Pensando")
  const who = kind === 'listen' ? '<span class="micdot"></span>' : kind === 'heard' || kind === 'user' ? '' : kind === 'think' ? '' : `<div class="who">${jarvisStyle() ? 'Furana' : esc(kname())}</div>`;
  // resposta de pergunta: miniatura da foto + quantas referências (passando o mouse abre grande, com as fontes)
  const nSrc = kind === 'reply' && !kc ? (REPLY_EXTRA.sources || []).length : 0;
  const extra = kind === 'reply' && !kc ? `${REPLY_EXTRA.img ? `<img class="rthumb" src="${esc(REPLY_EXTRA.img)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}${nSrc ? `<span class="rsrcn" title="Passe o mouse para ver as referências">📚 ${nSrc}</span>` : ''}` : '';
  const body = kind === 'think' ? '<div class="say dots"><i></i><i></i><i></i></div>' : kind === 'heard' ? `<div class="say heardtx">${esc(text)}</div><span class="dots sm"><i></i><i></i><i></i></span>` : `<div class="say${kind === 'listen' && !text ? ' partial' : ''}">${kind === 'reply' ? linkifyNotch(text || '') : esc(text || (kind === 'listen' ? (LISTEN_HINT || 'Fale…') : ''))}</div>${extra}`;
  bub.innerHTML = `${jarvisStyle() ? JV_WAVE : `<span data-kobi="54">${bot(54)}</span>`}<div class="tx">${who}${body}</div>${kc}${kind === 'listen' ? '<div class="lvl" id="lvl"><i></i><i></i><i></i><i></i><i></i></div>' : ''}${kind === 'reply' ? moreHTML(text) : ''}${kind === 'think' || kind === 'heard' || kind === 'listen' ? '<button class="cancelb" data-act="cancelreq" title="Cancelar">✕</button>' : ''}<button class="stopbtn" data-act="stoptalk" title="Parar de falar (Esc)">⏹</button><button class="bexp" data-act="expand" title="Abrir o ${esc(kname())}"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg></button><button class="bexp bclose" data-act="bubclose" title="Fechar"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
  look(); fitTicker();
  if (entering && kind === 'listen') { if (pre && !ANIM_OV) { try { KANIM.grow(shape, pre); } catch { /* */ } } else enterAnim(); }
  if (ms) bubbleT = setTimeout(hideBubble, ms);
}
// animação de quando a ilha desce para ouvir (Configurações > Entalho). As animações ficam em kobi-anim.js
const ENTER_OLD = { cortina: 'tv', dobra: 'virada', robo: 'chuva', digitar: 'hacker', desdobra: 'ziper', mola: 'tv', bolha: 'iris', espia: 'chuva' }; // nomes das versões anteriores
const LISTEN_OLD = { onda: 'aurora', ondas: 'aurora', equalizador: 'linha', particulas: 'ecos', sonar: 'ecos', arco: 'borda', anel: 'borda', atento: 'respira', pulso: 'ecos' };
function curColor() { try { return (ANIM_OV && ANIM_OV.color) || (S.settings.voice || {}).listenColor || 'azul'; } catch { return 'azul'; } }
function curEnter() { let st = 'padrao'; try { st = (ANIM_OV && ANIM_OV.enter) || (S.settings.voice || {}).enterAnim || 'padrao'; } catch { /* */ } st = ENTER_OLD[st] || st; return window.KANIM && KANIM.ENTER.includes(st) ? st : 'padrao'; }
function curListen() { let st = 'padrao'; try { st = (ANIM_OV && ANIM_OV.listen) || (S.settings.voice || {}).listenAnim || 'padrao'; } catch { /* */ } st = LISTEN_OLD[st] || st; return window.KANIM && KANIM.LISTEN.includes(st) ? st : 'padrao'; }
function enterAnim() { try { if (window.KANIM) KANIM.enter(shape, curEnter()); } catch { /* */ } }function moreOpen() {
  // (sempre abre ao passar o mouse numa resposta: embaixo tem a caixa para responder ali mesmo)
  if (open || !bubble || bubble.kind !== 'reply' || shape.classList.contains('card')) return;
  const m = bub.querySelector('.more'); if (!m) return;
  // altura certinha do conteúdo (sem sobrar espaço embaixo)
  // mede já na largura final (medindo estreito, o texto quebrava em mais linhas e sobrava espaço embaixo)
  shape.classList.add('more'); shape.style.setProperty('--w', '560px'); m.style.width = '470px';
  const top = m.getBoundingClientRect().top - shape.getBoundingClientRect().top; const h = Math.min(420, Math.round(Math.max(10, top) + m.scrollHeight + 12)); m.style.width = '';
  shape.style.setProperty('--h', h + 'px');
  // depois que a largura terminou de abrir, acerta a altura pelo conteúdo de verdade
  clearTimeout(moreOpen.fit); moreOpen.fit = setTimeout(() => {
    if (!shape.classList.contains('more')) return; const tr = shape.style.transition; shape.style.transition = 'none'; const old = shape.style.getPropertyValue('--h');
    shape.style.setProperty('--h', 'auto'); const hh = Math.min(420, bub.scrollHeight + 14); shape.style.setProperty('--h', old); void shape.offsetHeight; shape.style.transition = tr;
    shape.style.setProperty('--h', hh + 'px');
  }, 320);
}
function moreClose() { if (!shape.classList.contains('more')) return; const qi = document.getElementById('qrepIn'); if (qi && (document.activeElement === qi || qi.value.trim())) return; /* escrevendo a resposta: fica aberto */ shape.classList.remove('more'); shape.style.removeProperty('--w'); shape.style.removeProperty('--h'); }
shape.addEventListener('mouseenter', () => { clearTimeout(moreClose.t); moreClose.t = setTimeout(moreOpen, 180); });
shape.addEventListener('mouseleave', () => { clearTimeout(moreClose.t); moreClose.t = setTimeout(moreClose, 350); });
document.addEventListener('click', (e) => { const s = e.target.closest && e.target.closest('.more .src, a[data-url]'); if (s && s.dataset.url) { e.preventDefault(); api.openExternal(s.dataset.url); } });
// foto da resposta: o CSP bloqueia onerror="" no HTML, então trata aqui. Não carregou → some (sem ícone quebrado);
// carregou com o balão aberto → acerta a altura (a foto chega depois do texto)
document.addEventListener('error', (e) => { const t = e.target; if (t && t.matches && t.matches('.rthumb, .rbig img')) { const b = t.closest('.rbig'); (b || t).remove(); if (REPLY_EXTRA) REPLY_EXTRA.img = ''; } }, true);
document.addEventListener('load', (e) => { const t = e.target; if (t && t.matches && t.matches('.rbig img') && shape.classList.contains('more')) moreOpen(); }, true);
// clicar na foto grande abre a primeira fonte
document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('.more .rbig'); const L = REPLY_EXTRA.sources || []; const s = L.find((x) => x.host === REPLY_EXTRA.imgFrom) || L[0]; if (b && s && s.url) api.openExternal(s.url); });
/* cartão de música: desce do entalho mostrando o Furana colocando a música no Spotify */
let MCARD = null, mcardT = null, pauseT = null;
function mcardHTML() {
  const s = MCARD; if (!s) return '';
  const tr = s.track || {}; const art = tr.art ? `<img src="${esc(tr.art)}">` : '<span>🎵</span>';
  const label = s.state === 'search' ? `Procurando “${esc(s.q)}” no Spotify…` : s.state === 'found' ? 'Achei! Colocando para tocar…' : s.state === 'opening' ? 'Abrindo o Spotify escondidinho…' : s.state === 'playing' ? '▶ Tocando agora' : esc(s.text || 'Não deu certo');
  return `<div class="mcard ${s.state}"><div class="vinyl">${art}</div><div class="mtx"><div class="who">${esc(kname())} · Spotify</div><div class="ml">${label}</div>${tr.name ? `<div class="mt"><b>${esc(tr.name)}</b> · ${esc(tr.artist || '')}</div>` : ''}</div>${s.state === 'playing' ? '<span class="eqm"><b></b><b></b><b></b></span>' : s.state === 'fail' ? '' : '<span class="spin"></span>'}</div>`;
}
function showMusicCard(s) {
  // "pronto" sem faixa conhecida (deu play mas o Spotify não disse o nome): só tira o "sua música" girando
  if (s && s.state === 'done') { clearTimeout(mcardT); clearTimeout(pillCardT); MCARD = null; if (pillCard) { pillCard = null; renderPill(); } if (bubble && bubble.kind === 'music') hideBubble(); else if (open) renderMain(); setMood('happy', 1500); return; }
  MCARD = s; mcardAt = Date.now(); clearTimeout(mcardT);
  if (open) { if (view === 'home' || view === 'chat') { const el = main.querySelector('.mcard'); if (el) el.outerHTML = mcardHTML(); else renderMain(); } }
  else { // entalho pequeno: só estica para o lado com a música (sem balão)
    if (bubble && (bubble.kind === 'heard' || bubble.kind === 'music')) hideBubble();
    pillCard = s; clearTimeout(pillCardT); renderPill();
    if (s.state === 'playing' || s.state === 'fail') pillCardT = setTimeout(() => { pillCard = null; if (s.state === 'playing' && !ghostOn()) musicFlash = Date.now() + 2500; renderPill(); }, s.state === 'playing' ? (ghostOn() ? 1800 : 5000) : 6000); // modo oculto: some rapidinho
    else pillCardT = setTimeout(() => { if (pillCard === s) { pillCard = null; renderPill(); } }, 25000); // trava de segurança: "procurando/abrindo" nunca fica preso no entalho
  }
  setMood(s.state === 'playing' ? 'happy' : s.state === 'fail' ? 'cry' : 'think', s.state === 'playing' || s.state === 'fail' ? 3000 : 0);
  if (s.state === 'playing' || s.state === 'fail') mcardT = setTimeout(() => { MCARD = null; if (bubble && bubble.kind === 'music') hideBubble(); else if (open) renderMain(); }, s.state === 'playing' ? 5000 : 7000);
  else mcardT = setTimeout(() => { if (MCARD === s) { MCARD = null; setMood('idle', 0); if (bubble && bubble.kind === 'music') hideBubble(); else if (open) renderMain(); } }, 25000);
}
let mcardAt = 0;
function hideBubble() { moreClose(); bubble = null; clearTimeout(bubbleT); shape.classList.remove('talk', 'card', 'listening'); try { KANIM.setListen(shape, '', false); } catch { /* */ } if (!open && !overShape) setAccept(false); renderPill(); }
setInterval(() => { const l = document.getElementById('lvl'); if (!l) return; const v = KVoice.level;
  try { if (window.KANIM) KANIM.level(shape, Math.min(1, v * 12)); } catch { /* */ } l.querySelectorAll('i').forEach((i, k) => { i.style.height = Math.max(4, Math.min(24, v * 300 * (0.6 + Math.random() * 0.8) * (k % 2 ? 0.8 : 1.1))) + 'px'; }); }, 90);

/* ---------- conversa ---------- */
let reqSeq = 0, expectRid = 0, lastAsk = null, speakStartAt = 0;
/* "Ei Furana, usa o Claude Code": o que você falar depois vai para essa IA (e a resposta é falada), até dizer "sair" */
const IA_ON_RE = /^(?:(?:ei|hey|oi),?\s+\S+,?\s+)?(?:quero\s+)?(?:usa|usar|use|ativa|ativar|liga|ligar|chama|chamar|fala com|falar com|conecta|conectar|entra no|entrar no|abre|abrir|abra|pede pro|pede para o|pe[cç]a (?:pro|para o))(?:\s+(?:o|a|no|na|com o|com a))?\s+(claude(?:\s*code)?|cl[aá]udio(?:\s*code)?|cl[ao]ude?(?:\s*code)?|cloud\s*code|codex|c[oó]dex|gemini|jemini|gemine)\b/i;
// Modo Furana: pedido de construir algo (site, landing page, app…) ou "pede pro Claude…" abre direto o painel do Claude na tela cheia
const BUILD_RE = /\b(?:faz|fa[cç]a|fazer|cria|crie|criar|monta|monte|montar|constr[oó]i|construa|construir|gera|gere|gerar|desenvolve|desenvolva|desenvolver|programa|programe|codifica|escreve|escreva)\b[^.?!]{0,60}?\b(?:landing\s*page|landpage|land\s*page|lending\s*page|site|website|p[aá]gina\s+(?:web|de\s+vendas|de\s+captura|na\s+internet|html)|app\b|aplicativo|sistema|joguinho|jogo|game|script|c[oó]digo|html|portf[oó]lio|loja\s+virtual|dashboard|calculadora|formul[aá]rio|extens[aã]o)\b/i;
let IMM_CLAUDE = null, IMM_CLAUDE_OPEN = false;
function immClaudeAsk(t) {
  const t0 = String(t || '').replace(/[.!?]+$/, ''); const m = t0.match(IA_ON_RE);
  if (m && /cl|cloud/i.test(m[1])) return t0.slice(m[0].length).replace(/^\s*(?:code\b)?[\s,.;:-]*(?:e\s+(?:a[ií]\s+)?|pra\s+|para\s+|a[ií]\s+|que\s+)?/i, '').trim();
  return BUILD_RE.test(t0) ? t0 : null;
}
// chamado ouvido na escuta contínua: aceita as variações que o reconhecimento costuma escrever ("Javis", "Djarvis", "Jarbas"…)
// (06/12: + "Jacques/Jack/Já vis…" e o NOME que a pessoa deu a ele, ex.: "Max" — antes só "Furana" e "Furana" valiam aqui)
// (06/12, pedido do dono "coloca variações pra ele me identificar mais fácil" — do registro dele: "Jarrs?", "Beijarras!", "Javis",
//  "E Furana?", "Bom dia, Furana", e o chamado no meio do que ele já vinha falando: "…tô resolvendo. Furana, toca minha música")
const WAKE_BASE = 'jarvis|j[aá]rvis|djarvis|dejarvis|jarves|jarvez|jarviz|jarvas|jarvi|javis|javiz|javas|jarbas|jarbis|j[aá]bis|jervis|jarvs|jarvys|jarviss|jarrs|jars|jarr|jarras|iarvis|yarvis|darvis|charvis|chavis|xarvis|garvis|harvis|jacques|jaques|jarques|jack|j[aá] vis|jar vis|b?eijarras|b?eijarvis|heijarvis|j\\.?\\s?a\\.?\\s?r\\.?\\s?v\\.?\\s?i\\.?\\s?s\\.?|kobi';
const WAKE_PRE = '(?:ei|hey|hei|oi|ok|ol[aá]|e a[ií]|ea[ií]|fala|e|[eé]|[oô]|oh|a[ií]|ae|opa|salve|al[oô])';
let wakeReKey = null, wakeReC = null, wakeReS = null, wakeReV = null;
function wakeRe() {
  const n = String((typeof kname === 'function' && kname()) || '').trim().toLowerCase();
  if (n !== wakeReKey || !wakeReC) {
    wakeReKey = n; const nm = n.length >= 3 ? '|' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : ''; const W = '(?:' + WAKE_BASE + nm + ')';
    wakeReC = new RegExp('^[\\s,.!]*(?:' + WAKE_PRE + '[\\s,.!]+)?' + W + '\\b[\\s,.!?:;-]*', 'i');
    wakeReS = new RegExp('^[\\s,.!]*(bom dia|boa tarde|boa noite)[\\s,.!]+' + W + '\\b[\\s,.!?:;-]*', 'i'); // "Bom dia, Furana" = a rotina
    wakeReV = new RegExp('^[\\s,.!]*(?:(?:ent[aã]o|t[aá]|beleza|blz|certo|olha|escuta|por favor|pois [eé]|bom|cara|mano|velho|v[eé]i|meu|ok|okay|vai|anda)[\\s,.!]+){1,2}' + W + '\\b[\\s,.!?:;-]*', 'i'); // "Então, Furana, toca…", "Olha, Furana…"
  }
  return wakeReC;
}
function immWake(t) {
  const x = String(t || '').trim(); const m = x.match(wakeRe()); if (m) return x.slice(m[0].length).trim();
  const g = x.match(wakeReS); if (g) return (g[1] + ' ' + x.slice(g[0].length)).trim();
  const v = x.match(wakeReV); if (v) return x.slice(v[0].length).trim();
  // o chamado no começo de uma frase mais para a frente (a escuta contínua juntou o que ele falava antes): vale dali em diante
  const fr = x.split(/(?<=[.!?…])\s+/); for (let i = 1; i < fr.length; i++) { const r = fr.slice(i).join(' '); const m2 = r.match(wakeReC); if (m2) return r.slice(m2[0].length).trim(); const g2 = r.match(wakeReS); if (g2) return (g2[1] + ' ' + r.slice(g2[0].length)).trim(); }
  return null;
}
// comandos de voz → atalho de teclado (Configurações › Voz, desligado por padrão): "Ei Furana" aperta Alt+N+1, "Furana, some" aperta outro…
const kcNorm = (t) => ' ' + String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ') + ' ';
const kcClean = (t) => kcNorm(t).replace(/ (ei|hey|hei|oi|ok|ola|e ai|eai|fala|e|ah|a|o) /g, ' ').replace(/ (ei|hey|hei|oi|ok|ola|e|a|o) /g, ' ').replace(/\s+/g, ' ').trim();
function keyCmds() { const k = S && S.settings.voice.keyCmds; return k && k.on ? (k.list || []).filter((x) => x && String(x.say || '').trim() && String(x.keys || '').trim()) : []; }
// a frase pode ter alternativas: "você tá aí / tá aí meu amigo"
const kcSays = (x) => String(x.say || '').split(/\s*[\/|]\s*/).map((p) => p.trim()).filter(Boolean);
// comando com "responder também": não corta a conversa; o atalho é apertado quando a voz dele COMEÇA (ex.: a câmera fazer "sim")
let kcOnSpeak = null;
// nomes que chamam o Furana (o dele + "Furana"): a frase "Furana, some" vale também falada depois do chamado
function kcNames() { return [kname(), 'jarvis', 'kobi'].map(kcClean).filter(Boolean); }
function kcStripName(t) { let x = kcClean(t); for (const n of kcNames()) if (x === n || x.startsWith(n + ' ')) { x = x.slice(n.length).trim(); break; } return x; }
let LISTEN_HINT = '';
function keyCmdFire(c, quiet) {
  api.keysPress(c.keys, c.gap).then((ok) => { if (!ok) showBubble('reply', `Não consegui apertar ${c.keys}. Confira o atalho em Configurações › Voz.`, 6000); });
  if (!quiet) { setMood('happy', 1500); showBubble('reply', 'Oi, senhor', 2200); }
}
// só o chamado ("Ei Furana"): é um comando se alguma frase cadastrada for só esse nome
function keyCmdOnWake(withCmd) {
  const L = keyCmds(); const w = KVoice.lastWake; if (!L.length || !w || Date.now() - w.at > 3000) return false;
  const nm = kcClean(w.name); const onlyName = w.text ? kcClean(w.text) === nm || kcStripName(w.text) === '' || kcClean(w.text).split(' ').filter(Boolean).length <= 1 : !withCmd; // o Whisper já confirmou o nome: sobrou 1 palavra ("E Jarrvis?") = só o chamado
  if (!onlyName) return false;
  const c = L.find((x) => !x.reply && kcSays(x).some((p) => kcClean(p) === nm)); if (!c) return false;
  // aperta o atalho e CONTINUA ouvindo (o dono quer falar com ele logo depois)
  keyCmdFire(c, true); return true;
}
// frase depois do chamado ("Furana, some" → ouviu "some")
function keyCmdOnText(t) {
  const L = keyCmds(); if (!L.length) return false; const said = kcStripName(t); if (!said) return false;
  const c = L.find((x) => kcSays(x).some((p) => { const s = kcClean(p); return s === kcClean(t) || s === said || (kcStripName(p) && kcStripName(p) === said); })); if (!c) return false;
  if (c.reply) { kcOnSpeak = { c, at: Date.now() }; return false; } // responde normal; aperta quando começar a falar
  keyCmdFire(c); return true;
}
const IA_OFF_RE = /^(?:sair|sai|chega|tchau|desliga|desativa|desativar|volta|voltar)(?:\s+(?:do|da|o|a|pro|para o|pra)?\s*(?:claude(?:\s*code)?|codex|gemini|kobi|\S+))?[.!]*$/i;
const iaIdOf = (w) => /^c[oó]dex/i.test(w) ? 'codex' : /^(gemini|jemini|gemine)/i.test(w) ? 'gemini' : 'claude';
function iaSay(text, from, mood) {
  const rid = ++reqSeq; expectRid = rid; busy = true; onReply({ text, mood: mood || 'happy', from: from || 'notch', rid });
  // garante que o balão mostra SEMPRE a resposta mais nova (com música/cartão no entalho o onReply podia não trocar e ficava a pergunta antiga)
  if (!open && (!bubble || bubble.kind !== 'reply' || bubble.text !== text)) showBubble('reply', text, 12000 + Math.min(10000, text.length * 40));
}
async function iaVoiceStart(word, from, rest) {
  const id = iaIdOf(word); const L = await api.agentsDetect(true); IA.list = L || []; const a = IA.list.find((x) => x.id === id);
  if (!a || !a.found) { iaSay(`O ${a ? a.name : 'Claude Code'} não está instalado neste PC. Instale e faça login nele uma vez, e depois é só me pedir de novo.`, from, 'cry'); return; }
  IA.sel = id; IA.voice = id; IA_FACE = id; renderKobis(); view = 'chat'; if (open) { renderSideOnly(); renderMain(); }
  // "abre o Claude e faz um site…": já liga e manda o pedido direto para ele
  if (rest && rest.length > 3) { if (!IA.busy) iaVoiceAsk(rest, from); return; }
  iaSay(`Pronto! Agora você está falando com o ${a.name}. Pode pedir. Quando quiser voltar, diga "sair".`, from);
}
function iaSpoken(t) { return String(t).replace(/\*\*|`|#+\s/g, '').replace(/(^|\s)#[\wÀ-ÿ]+/g, '').replace(/\p{Extended_Pictographic}|️|‍/gu, '').replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n').trim(); }
async function iaVoiceAsk(text, from) {
  const id = IA.voice; (IA.msgs[id] = IA.msgs[id] || []).push({ role: 'user', text }); IA.busy = true; iaLiveStart();
  busy = true; busySince = Date.now(); setMood('think'); renderPill(); if (open && iaView()) renderMain();
  const r = await api.agentChat(id, text); IA.busy = false; iaLiveEnd();
  IA.msgs[id].push(r.ok ? { role: 'ai', text: r.text, files: r.files || [], actions: r.actions || [] } : { role: 'ai', text: '⚠️ ' + r.error, err: true });
  if (open && iaView()) { renderMain(); iaScroll(); }
  if (!r.ok) return iaSay(r.error, from, 'cry');
  const acts = r.actions || []; IA.pending = acts.length ? acts : null;
  const what = acts.map((a) => ({ email: 'envie o e-mail', lembrete: 'crie o lembrete', tarefa: 'crie a tarefa', abrir: 'abra o site' }[a.tipo] || 'faça isso')).join(' e ');
  const extra = acts.length ? ` Quer que eu ${what}? Diga sim ou não.` : (r.files || []).length ? ' Criei os arquivos, é só abrir na aba Inteligência Artificial.' : '';
  iaSay(iaSpoken(r.text.replace(/[^.!?\n]*(?:tocar|toque|botão)[^.!?\n]*[.!?]?/gi, '')) + extra, from);
}
// "sim" depois de a IA pedir uma ação: o Furana faz (é a própria pessoa confirmando por voz)
async function iaConfirm(yes, from) {
  const acts = IA.pending || []; IA.pending = null; if (!yes) return iaSay('Tá bom, não fiz nada.', from);
  const msgs = []; for (const a of acts) { const r = await api.agentAct(a); a.done = r.ok ? r.msg : (r.error || 'Não deu certo'); a.ok = !!r.ok; msgs.push(a.done.replace(/\p{Extended_Pictographic}|️/gu, '').trim()); }
  if (open && iaView()) renderMain(); iaSay(msgs.join('. '), from);
}
function iaOff(from) {
  const n = ((IA.list || []).find((x) => x.id === IA.voice) || {}).name || 'IA'; IA.voice = null; IA.pending = null; IA_FACE = null; renderKobis();
  if (open) renderMain(); iaSay(`Saí do ${n}. Voltei a ser o ${kname()}!`, from);
}
// faixa no topo enquanto uma IA está ativa: mostra qual é e tem o botão para desativar
function iaBar() {
  if (!IA.voice) return ''; const n = ((IA.list || []).find((x) => x.id === IA.voice) || {}).name || 'IA';
  return `<div style="display:flex;align-items:center;gap:8px;margin:0 0 8px;padding:6px 8px 6px 10px;border-radius:12px;background:rgba(217,119,87,.14);border:1px solid rgba(217,119,87,.45)">${iaFace(IA.voice, 18)}<div style="flex:1;min-width:0;font-size:12.5px;line-height:1.3"><b>${esc(n)} ativo</b><span style="opacity:.7"> · o que você escrever vai para ele. Para falar comigo, comece com "${esc(kname())},"</span></div><button class="btn sm" data-act="iaoff" style="background:#fff;color:#111;font-weight:700">Desativar</button></div>`;
}
async function send(text, from) {
  text = String(text || '').trim(); if (!text) return;
  // "ativa o modo Furana" / "sai do modo Furana" (o antigo "modo imersivo" também vale). Só abre de verdade com a voz do Furana:
  // sem saldo, a própria tela mostra o bloqueio com o botão de comprar.
  { const t1 = text.toLowerCase().replace(/[.!?,]+/g, '').replace(/j\s*\.?\s*a\s*\.?\s*r\s*\.?\s*v\s*\.?\s*i\s*\.?\s*s/g, 'jarvis').trim();
    const MODO = '(?:modo\\s+(?:imers\\w*|jarvis|djarvis|jarvi)|jarvis\\s+(?:em\\s+)?tela\\s+cheia)';
    if (new RegExp('^(?:(?:ei|oi)\\s+\\S+\\s+)?(?:ativa|ativar|abre|abrir|liga|ligar|entra(?:r)?\\s+no|coloca|bota)\\s+(?:o\\s+)?' + MODO).test(t1)) { api.immOpen(); iaSay('Modo Furana ativado. Para sair, aperte Esc ou diga "sai do modo Furana".', from); return; }
    if (new RegExp('^(?:(?:ei|oi)\\s+\\S+\\s+)?(?:sai|sair|fecha|fechar|desliga|desativa)\\s+(?:do\\s+|o\\s+)?' + MODO).test(t1)) { api.immClose(); iaSay('Saí do modo Furana.', from); return; } }
  if (immT) {
    const now = Date.now();
    if (IMM_CLAUDE_OPEN && IA_OFF_RE.test(text.trim())) { IMM_CLAUDE = { cmd: 'min', at: now }; chat.push({ role: 'user', text, at: now }); chat.push({ role: 'kobi', text: 'Voltei pro Furana', at: now + 1 }); return; }
    const ic = IMM_CLAUDE_OPEN ? text : immClaudeAsk(text);
    if (ic != null) { IMM_CLAUDE = { text: ic, at: now }; chat.push({ role: 'user', text, at: now }); chat.push({ role: 'kobi', text: ic ? 'Mandei pro Claude Code construir.' : 'Claude Code pronto. Diga o que ele deve construir.', at: now + 1 }); return; }
  }
  { const t0 = text.replace(/[.!?]+$/, ''); const m = t0.match(IA_ON_RE); if (m) { const rest = t0.slice(m[0].length).replace(/^\s*(?:code\b)?[\s,.;:-]*(?:e\s+(?:a[ií]\s+)?|pra\s+|para\s+|a[ií]\s+|que\s+)?/i, '').trim(); iaVoiceStart(m[1], from, rest); return; } }
  // com a IA ativa, "Furana, ..." fala com o próprio Furana (o resto vai direto para a IA)
  let toKobi = false;
  if (IA.voice) { const k = text.match(new RegExp('^(?:ei,?\\s+)?(?:kobi|' + kname().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')\\s*[,:!.-]?\\s+(.+)$', 'i')); if (k) { text = k[1]; toKobi = true; } }
  if (IA.voice && !toKobi) {
    if (IA_OFF_RE.test(text.trim())) { iaOff(from); return; }
    if (IA.pending) { const t = text.toLowerCase().replace(/[.!?,]+/g, '').trim(); if (/^(sim|pode|pode sim|isso|confirma|confirmo|manda|cria|faz|ok|beleza|claro)\b/.test(t)) { iaConfirm(true, from); return; } if (/^(n[aã]o|cancela|deixa|esquece)\b/.test(t)) { iaConfirm(false, from); return; } IA.pending = null; }
    if (!IA.busy) { iaVoiceAsk(text, from); return; }
    // a IA ainda está trabalhando: não manda para o Furana por engano, avisa para esperar
    iaSay(`O ${((IA.list || []).find((x) => x.id === IA.voice) || {}).name || 'Claude Code'} ainda está terminando o pedido anterior. Assim que ele responder, me mande de novo.`, from); return;
  }
  // você continuou falando (ele ainda pensava ou tinha acabado de começar a responder): junta tudo numa pergunta só
  if ((from || 'notch') === 'voice' && lastAsk && Date.now() - lastAsk.at < 9000 && (busy || (speakStartAt && Date.now() - speakStartAt < 3500))) {
    if (KVoice.speaking) stopTalking();
    const prevTxt = lastAsk.text.replace(/[.?!…]+$/, '');
    if (chat.length && chat[chat.length - 1].role === 'user' && chat[chat.length - 1].text === lastAsk.text) chat.pop();
    text = prevTxt + ' ' + text;
  }
  const rid = ++reqSeq; expectRid = rid; if ((from || 'notch') === 'voice') lastAsk = { text, at: Date.now() };
  busy = true; busySince = Date.now(); lastFrom = from || 'notch'; updateDuck(); setMood('think'); if (!open && bubble && bubble.kind !== 'music' && bubble.kind !== 'heard') hideBubble(); renderPill();
  chat.push({ role: 'user', text, at: Date.now() }); if (open) renderMain();
  lastFrom = from || 'notch';
  try { await api.aiChat(text, lastFrom, rid); } catch { if (rid === expectRid) { busy = false; setMood('cry', 4000); } }
}
let lastFrom = 'notch', busySince = 0;
// ✕ no balão: para de ouvir/pensar, ignora a resposta que vier e não executa mais nada desse pedido
function cancelRequest() {
  if (KVoice.mode === 'talk') KVoice.cancel();
  if (busy) { expectRid = -1; busy = false; api.aiCancel && api.aiCancel(); }
  stopTalking(); lastAsk = null; liveText = ''; partial = ''; setAskHint('off'); setMood('idle'); hideBubble(); updateDuck(); renderPill(); if (open) renderMain();
}
setInterval(() => { if (busy && Date.now() - busySince > 75000) { busy = false; renderPill(); if (open) renderSideOnly(); } }, 5000); // nunca fica preso em "pensando"
const QUIET_TOOLS = new Set(['musica', 'volume', 'controle_pc', 'habito', 'concluir_tarefa', 'abrir', 'mostrar']);
/* apresentação em partes (rotina "Bom dia, Furana"): cada parte mostra um cartão (deslizando da direita) e fala o texto;
   a próxima só entra quando a fala acaba. Esc / clicar para parar encerra tudo. A música segue tocando (o Furana baixa só o Spotify). */
let SEQ = null;
// "whoosh" curtinho e baixo (ruído filtrado subindo de tom), feito na hora — sem arquivo de som
function seqWhoosh(vol) {
  try {
    const c = new AudioContext(); const t0 = c.currentTime + 0.01; const n = Math.floor(c.sampleRate * 0.5);
    const b = c.createBuffer(1, n, c.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = b;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.9; bp.frequency.setValueAtTime(380, t0); bp.frequency.exponentialRampToValueAtTime(2400, t0 + 0.32);
    const pan = c.createStereoPanner(); pan.pan.setValueAtTime(0.6, t0); pan.pan.linearRampToValueAtTime(-0.6, t0 + 0.4); // passa da direita para a esquerda
    const g = c.createGain(); const peak = 0.07 * Math.max(0.2, Math.min(1, vol == null ? 1 : vol));
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(peak, t0 + 0.13); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.45);
    src.connect(bp).connect(pan).connect(g).connect(c.destination); src.start(t0); src.stop(t0 + 0.5); setTimeout(() => c.close().catch(() => {}), 900);
  } catch { /* sem som, tudo bem */ }
}
// botões do cartão de notícias: próxima (corta a fala e passa) / pular todas as notícias
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-seq],[data-seqgo]'); if (!b || !SEQ) return; e.stopPropagation(); e.preventDefault();
  if (b.dataset.seqgo != null) SEQ.goto = Number(b.dataset.seqgo); // clicou numa notícia da fileira: vai para ela
  else if (b.dataset.seq === 'skip') SEQ.skipNews = true;
  SEQ.jump = true;
  try { KVoice.stop(); } catch { /* */ } if (SEQ.wake) SEQ.wake();
}, true);
// cartão do clima da apresentação: vai destacando o que ele está falando (temperatura → máx/mín passando pelas horas →
// chuva com as barras enchendo → dica). Segue o áudio premium de verdade; sem ele, estima pelo tamanho do texto.
function wxTour(p, speed) {
  const tx = String(p.text || ''), L = Math.max(1, tx.length), at = (re, d) => { const m = tx.search(re); return m < 0 ? d : m / L; };
  const fa = at(/Hoje/, 0.35), fb = Math.max(fa + 0.05, at(/com \d+ por cento|chance de chuva/, 0.7)), fc = Math.max(fb + 0.05, at(/Se me permite|Vai fazer/, 1.01));
  const hrs = (p.card.hours || []).slice(0, 5); let wet = 0; hrs.forEach((h, i) => { if ((Number(h.rain) || 0) > (Number(hrs[wet] && hrs[wet].rain) || 0)) wet = i; });
  const est = L * 66 / Math.max(0.5, speed || 1), t0 = Date.now(); let counted = false;
  const set = (k, v) => { if (shape.dataset[k] !== v) shape.dataset[k] = v; };
  const tick = () => {
    if (!counted) { const b = shape.querySelector('.kcwm [data-wxn]'); if (b) { counted = true; const to = Number(b.dataset.wxn) || 0, s = Date.now(); const st = () => { const k = Math.min(1, (Date.now() - s) / 900); b.textContent = Math.round(to * (1 - (1 - k) ** 3)) + '°'; if (k < 1 && b.isConnected) requestAnimationFrame(st); }; st(); } }
    let f = null; try { f = KVoice.progress ? KVoice.progress() : null; } catch { /* */ }
    if (f == null) f = Math.min(1, (Date.now() - t0) / est);
    if (f < fa) { set('wx', 'now'); delete shape.dataset.wxh; }
    else if (f < fb) { set('wx', 'range'); set('wxh', String(Math.min(4, Math.floor(((f - fa) / (fb - fa)) * 5)))); }
    else if (f < fc) { set('wx', 'rain'); set('wxh', String(wet)); }
    else { set('wx', 'tip'); delete shape.dataset.wxh; }
  };
  tick(); const iv = setInterval(tick, 120);
  return () => { clearInterval(iv); delete shape.dataset.wx; delete shape.dataset.wxh; };
}
// interrompeu a rotina (apertou para falar, chamou, Esc, Parar): CANCELA — a música não sobe e os apps da rotina não abrem
function seqFinish() { try { if (api.seqCancel) api.seqCancel(); } catch { /* */ } }
async function playSeq(r) {
  const my = SEQ = { stop: false }; busy = false; renderPill();
  chat.push({ role: 'kobi', text: r.text, at: Date.now() }); chat = chat.slice(-30);
  const vs = S.settings.voice; const talk = vs.tts !== false; // a apresentação sempre fala (é o objetivo dela), a não ser que a voz esteja desligada
  if (PRESAY) { const w = PRESAY; PRESAY = null; await Promise.race([w, new Promise((ok) => setTimeout(ok, 12000))]); }
  shape.classList.add('seqon');
  for (let i = 0; i < r.seq.length; i++) {
    if (SEQ !== my || my.stop) break;
    const p = r.seq[i];
    // "Pular notícias": passa direto pelas notícias que faltam (vai para a despedida, com a pilha)
    if (my.skipNews && p.card && p.card.type === 'news' && !p.card.pile) continue;
    // troca de cartão: o atual sai arrastando para a esquerda (com um "whoosh" baixinho) e o próximo entra pela direita
    const curKc = shape.querySelector('.bub .kc');
    const prev = i > 0 ? r.seq[i - 1] : null;
    const cont = prev && prev.card && prev.card.type === 'wxmap' && p.card && p.card.type === 'weather' && p.card.map; // mapa → tempo: sem corte
    const newsNext = prev && prev.card && prev.card.type === 'news' && p.card && p.card.type === 'news'; // notícia → notícia: só troca o destaque
    if (cont || newsNext) { seqWhoosh((vs.volume == null ? 1 : vs.volume) * 0.6); shape.classList.add(cont ? 'seqcont' : 'seqnews'); }
    else { shape.classList.remove('seqcont', 'seqnews'); if (i > 0 && curKc && !open) { curKc.classList.add('kout'); seqWhoosh(vs.volume); await new Promise((ok) => setTimeout(ok, 270)); } else if (i === 0 && p.card) seqWhoosh(vs.volume); }
    // final: os apps já começam a abrir; a música continua baixa até ele terminar a frase (sobe logo depois da fala)
    if (p.final) { try { if (api.seqApps) api.seqApps(); else if (api.seqDone) api.seqDone(); } catch { /* */ } }
    if (SEQ !== my || my.stop) break;
    const t0 = Date.now();
    KCARD = p.card && KC_SIZE[p.card.type] ? { text: p.text, card: p.card } : null;
    setMood(p.final ? 'happy' : 'talk', 8000); if (!open) showBubble('reply', p.text, 90000); renderPill();
    const wxStop = p.card && p.card.type === 'weather' && p.card.map ? wxTour(p, talk ? (vs.premium ? vs.premiumSpeed || 1 : vs.rate || 1) : 1.4) : null;
    try { if (api.seqPos) api.seqPos(i); } catch { /* */ } // o app gera as próximas 2 falas a partir daqui
    // voz premium: espera a fala ficar pronta (até 12 s) em vez de cair na voz normal no meio da rotina.
    // (muita gente ao mesmo tempo: a Fish enfileira; a pessoa vê o cartão um pouco mais e a voz não troca)
    const pClip = vs.premium && p.clip ? fileUrl(p.clip) : '';
    if (talk && vs.premium && api.premiumReady && !pClip && !p.said) {
      for (let w = 0; w < 40 && !my.stop && SEQ === my && !my.jump; w++) { let ok = false; try { ok = await api.premiumReady(String(p.text || '').slice(0, 520)); } catch { ok = true; } if (ok) break; await new Promise((r) => setTimeout(r, 300)); }
    }
    if (talk && !p.said) {
      stoppedTalking = false; document.body.classList.add('speaking'); sayingText = p.text;
      await KVoice.speak(p.text, { voiceName: vs.voiceName, rate: vs.rate, pitch: vs.pitch, neural: vs.neural, style: vs.style, volume: vs.volume, premium: !!vs.premium, premiumProvider: vs.premiumProvider || '', premiumVoice: vs.premiumVoice || '', premiumSpeed: vs.premiumSpeed || 1, clip: pClip }).catch(() => {});
      document.body.classList.remove('speaking'); sayingText = '';
      if (stoppedTalking) my.stop = true;
    }
    if (p.final) { try { api.seqDone && api.seqDone(); } catch { /* */ } } // terminou a frase final: agora a música sobe
    let min = (p.said ? 1200 : talk ? 250 : 2500 + p.text.length * 45) + (p.card && p.card.type === 'weather' ? 500 : 0);
    if (p.card && p.card.type === 'wxmap') min = Math.max(min, 3400 - (Date.now() - t0)); // o mapa fica até o zoom terminar
    const left = my.jump ? 0 : min - (Date.now() - t0); if (left > 0 && !my.stop) await new Promise((ok) => { my.wake = ok; setTimeout(ok, left); });
    my.jump = false; my.wake = null; // um toque = pula só esta
    if (wxStop) wxStop();
    if (my.goto != null) { const j = r.seq.findIndex((s) => s.card && s.card.type === 'news' && !s.card.pile && s.card.start === my.goto); my.goto = null; my.skipNews = false; if (j >= 0) i = j - 1; }
  }
  shape.classList.remove('seqon');
  if (SEQ === my) { SEQ = null; setMood('happy', 3000); if (!open && bubble && bubble.kind === 'reply') bubbleT = setTimeout(hideBubble, my.stop ? 0 : 2500); }
  if (my.stop) seqFinish(); else { try { api.seqDone && api.seqDone(); } catch { /* */ } }
}
function onReply(r) {
  if (r.seq && r.seq.length) { if (r.rid && r.rid !== expectRid) return; playSeq(r); return; }
  if (!r.from || r.from !== 'system') { REPLY_EXTRA = { sources: r.sources || [], list: r.list || [], img: r.from === 'phone' ? '' : r.img || '', imgFrom: r.imgFrom || '' }; KCARD = r.card && r.from !== 'phone' && KC_SIZE[r.card.type] ? { text: r.text, card: r.card } : null; }
  // aviso automático (memória, água, nível…): balão rápido, sem falar e sem ficar ouvindo; espera você terminar
  if (r.from === 'system') {
    if (busy || KVoice.mode === 'talk' || KVoice.speaking) { setTimeout(() => onReply(r), 5000); return; }
    chat.push({ role: 'kobi', text: r.text, at: Date.now() }); chat = chat.slice(-30);
    if (!open) showBubble('reply', r.text, 6000); else renderMain(); setMood(r.mood || 'happy', 3000); renderPill(); return;
  }
  // resposta de um pedido antigo (você já tinha continuado falando): não fala as duas
  if (r.rid && r.rid !== expectRid) return;
  if (MEMFX && Date.now() < MEMFX.minUntil) { const w = MEMFX.minUntil - Date.now(); setTimeout(() => onReply(r), w); return; }
  const memUsed = MEMFX && !MEMFX.saved && MEMFX.texts.length ? MEMFX.texts.slice(0, 2) : null;
  if (MEMFX) { if (MEMFX.inChat) MEMFX = null; else setTimeout(endMemfx, 900); }
  busy = false; setTimeout(updateDuck, 50); chat.push({ role: 'kobi', text: r.text, at: Date.now(), mem: memUsed }); chat = chat.slice(-30);
  // ação simples (dá play, próxima, volume…): só faz, sem falar nem abrir balão
  // modo só executar: nunca fala; quando ele fez alguma coisa (e deu certo), nem mostra texto — só pisca
  const silent = !!S.settings.voice.silent && r.from !== 'phone';
  const failed = /n[aã]o (encontrei|achei|consegui|deu)|erro|conect|premium|\?\s*$/i.test(r.text);
  // voz premium ligada: comandos simples (música, volume, abrir/fechar programa…) nunca falam (não gastam crédito), só bipam
  const vPrem = !!S.settings.voice.premium;
  const quiet = KCARD ? false : (silent && (r.actions || []).length && !failed) || ((S.settings.voice.quiet !== false || vPrem) && r.from !== 'phone' && (r.actions || []).length && r.actions.every((a) => QUIET_TOOLS.has(a) || (vPrem && a === 'fechar_app')) && !failed);
  if (quiet) {
    if (vPrem && lastFrom === 'voice' && KVoice.beep) KVoice.beep();
    // comando de música pela voz ("próxima", "pausa"...): a ilha que já está aberta vira direto a pílula da música,
    // sem sumir e voltar (no modo oculto ela fechava, e a música nova fazia abrir de novo)
    if ((r.actions || []).includes('musica') && M && M.ok && M.title) musicFlash = Math.max(musicFlash, Date.now() + (ghostOn() ? 3000 : 5000));
    setMood('success', 1800); if (open) renderMain(); renderPill();
    if (!open && bubble && bubble.kind !== 'music') hideBubble();
    shape.classList.remove('flash'); void shape.offsetWidth; shape.classList.add('flash');
    return;
  }
  setMood(r.mood || 'happy', 5000);
  const vs = S.settings.voice;
  const cardUp = !open && (pillCard || (MCARD && Date.now() - mcardAt < 9000 && bubble && bubble.kind === 'music'));
  lastSaid = r.text;
  // timer/cronômetro: o cartão grande só aparece rapidinho ao criar; depois o entalho volta ao tamanho pequeno (a contagem segue na pílula)
  if (KCARD && KCARD.card.type === 'timer' && ((!open && !cardUp) || r.from === 'phone')) showBubble('reply', r.text, 3500);
  else if ((!open && !cardUp) || r.from === 'phone') showBubble('reply', (r.from === 'phone' ? '📱 ' : '') + r.text, (ghostOn() ? 2500 + Math.min(3500, r.text.length * 30) : (cfg().bubbleSecs || 7) * 1000 + Math.min(8000, r.text.length * 40)) + ((r.list || []).length ? 9000 : 0) + (KCARD ? (KCARD.card.type === 'news' ? (KCARD.card.items || []).reduce((a, n) => a + Math.max(3200, 1400 + String(n.t || '').length * 75), 0) : 4000) : 0)); // modo oculto: o balão some logo
  if ((r.list || []).length && !open) setTimeout(moreOpen, 60);
  if (open) renderMain();
  renderPill();
  const follow = !silent && wantsFollowUp(r);
  if (!silent && vs.tts && r.from !== 'phone' && (lastFrom === 'voice' || vs.ttsAlways)) {
    setMood('talk'); document.body.classList.add('speaking'); const myTurn = ++replyTurn; sayingText = r.text; if (open && view === 'home') renderMain();
    // frase pronta do Furana (já gravada): fala ela na hora, sem gastar crédito; o texto completo continua no balão
    // frase personalizada (Funções › Frases personalizadas): toca o áudio guardado (gravação da pessoa ou voz já gerada)
    const sayClip = (vs.premium || (r.say && r.say.custom)) && r.say && r.say.file ? fileUrl(r.say.file) : '';
    waitFiller().then(() => KVoice.speak(sayClip ? r.say.t : r.text, { voiceName: vs.voiceName, rate: vs.rate, pitch: vs.pitch, neural: vs.neural, style: vs.style, volume: vs.volume, premium: !!vs.premium, premiumProvider: vs.premiumProvider || '', premiumVoice: vs.premiumVoice || '', premiumSpeed: vs.premiumSpeed || 1, clip: sayClip })).then(() => {
      document.body.classList.remove('speaking'); if (mood === 'talk') setMood(r.mood || 'happy', 3000);
      if (myTurn === replyTurn && sayingText) { sayingText = ''; if (open && view === 'home') renderMain(); }
      if (follow && myTurn === replyTurn && !stoppedTalking) setTimeout(followUp, 350);
      stoppedTalking = false;
    });
  } else if (follow) setTimeout(followUp, 600);
}
// conversa: depois de responder por voz, o Furana já fica ouvindo a sua resposta (sem precisar chamar de novo)
// abaixa a música enquanto ele te escuta ou fala (o microfone ouve melhor) e volta depois
let speakingNow = false, duckSent = false, duckSentAt = 0;
// precisa abaixar? ouvindo, falando de verdade, ou pensando no seu pedido de voz (no máximo 25 s)
// "Abaixar" mexe no volume do PC inteiro: abaixar enquanto ele FALA abaixava a própria voz dele (sobe e desce). Nesse modo só abaixa enquanto ouve/pensa.
function duckNeeded() { return !!(S && S.settings.voice.duck !== false && !SEQ && (KVoice.mode === 'talk' || (KVoice.speaking && S.settings.voice.musicWhileListening !== 'duck') || (busy && lastFrom === 'voice' && Date.now() - busySince < 25000))); }
function updateDuck() {
  const need = duckNeeded() && (duckSent || playing()); const now = Date.now();
  if (need) { if (!duckSent || now - duckSentAt > 1000) { api.duck && api.duck(true); duckSent = true; duckSentAt = now; } }
  else if (duckSent) { api.duck && api.duck(false); duckSent = false; }
}
setInterval(updateDuck, 400);
function onVolChanged() { /* o processo principal já cuida do volume */ }
// "aumenta/abaixa o volume": o entalho mostra a barrinha andando até o novo volume
let VOLFX = null, volFxT = null;
function showVol(v) {
  VOLFX = { from: Math.max(0, Math.min(100, v.from)), to: Math.max(0, Math.min(100, v.to)), icon: v.icon || '', label: v.label || '' }; clearTimeout(volFxT); renderPill();
  requestAnimationFrame(() => requestAnimationFrame(() => { if (!VOLFX) return; VOLFX.go = true; const b = pill.querySelector('.volfx i'); if (b) b.style.width = VOLFX.to + '%'; const n = pill.querySelector('.volfx b'); if (n) countTo(n, VOLFX.from, VOLFX.to); }));
  volFxT = setTimeout(() => { VOLFX = null; renderPill(); }, 2600);
}
function countTo(el, a, b) { const t0 = performance.now(); const step = (t) => { const k = Math.min(1, (t - t0) / 450); el.textContent = Math.round(a + (b - a) * k); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }
function volHTML() { const v = VOLFX; const ic = v.to === 0 ? '🔇' : v.to < 35 ? '🔈' : v.to < 70 ? '🔉' : '🔊'; return `<span class="live volfx"${v.label ? ` title="${esc(v.label)}"` : ''}><span class="vi">${v.icon ? `<img src="${esc(v.icon)}" alt="" style="width:16px;height:16px;object-fit:contain;vertical-align:middle;border-radius:3px">` : ic}</span><span class="vbar"><i style="width:${v.go ? v.to : v.from}%"></i></span><b>${v.go ? v.to : v.from}</b></span>`; }
const DISMISS = /^(ta|tá|t[aá] bom|ok|okay|beleza|blz|valeu|vlw|obrigad[oa]|brigad[oa]|obg|tchau|falou|show|perfeito|entendi|certo|chega|para|pare|parou|cala a boca|silencio|silêncio|deixa|deixa quieto|deixa pra la|deixa pra lá|esquece|nada|nada nao|nada não|so isso|só isso|era so isso|era só isso|tudo certo|de boa|tranquilo|fechou|ok obrigado|beleza obrigado|ta bom obrigado|tá bom obrigado|valeu obrigado)$/;
function isDismiss(t) {
  const n = String(t || '').toLowerCase().normalize('NFC').replace(/[.,!?;:…]+/g, ' ').replace(/\b(kobi|jarvis)\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (!n || n.split(' ').length > 5) return false;
  return DISMISS.test(n) || n.split(' ').every((w) => /^(ta|tá|bom|ok|beleza|valeu|obrigad[oa]|brigad[oa]|tchau|show|certo|entendi|fechou|tranquilo|e|é|então|entao|pode|ir|parar|deixa|isso|só|so|tudo|chega|de|boa)$/.test(w));
}
let replyTurn = 0, stoppedTalking = false, sayingText = '', lastSaid = '', liveText = '';
function sayingHTML() {
  // a música já começou e a tela tem o player (com volume): o cartão "tocando agora" sai para não espremer o player
  if (MCARD && !sayingText) return MCARD.state === 'playing' && view === 'home' && homeCfg().player !== false ? '' : mcardHTML(); return sayingText ? `<div class="saying"><span class="sk">${bot(34)}</span><div class="st"><b>${esc(kname())}</b><p>${esc(sayingText)}</p></div><button class="stopb2" data-act="stoptalk">⏹ Parar</button></div>` : ''; }
function wantsFollowUp(r) {
  const f = S.settings.voice.followUp || 'always';
  // segurar para falar: ele só ouve enquanto você segura a tecla (nada de ficar ouvindo depois de responder).
  // Só vale quando o pedido veio da tecla: chamou por "Ei, Furana" ou clicou no microfone = a conversa continua.
  // (antes bloqueava sempre que o atalho estava em "segurar", e o onboarding deixa assim pra todo mundo: a conversa contínua nunca funcionava)
  if (holdMode() && lastHold) return false;
  if (f === 'off' || lastFrom !== 'voice' || r.from === 'phone' || busy) return false;
  const asks = /\?\s*[^\w\s]*\s*$/.test(String(r.text || '').trim());
  if (f === 'question') return asks;
  return asks || !playing(); // com música tocando, só continua se ele perguntou algo (para não ouvir a música)
}
// Modo Furana com "Ouvindo sempre": fica escutando direto (sem "Furana"), reabrindo o microfone sempre que ele está livre
// IMM_ON: tela aberta e liberada. Com "ouvindo sempre" (IMM_LIVE) tudo o que você fala vai para ele; sem ele a escuta também fica
// aberta, mas só age quando a frase começa com "Furana" (igual Alexa: "Furana, que horas são?") — pega muito melhor que o detector de chamado
let IMM_LIVE = false, IMM_ON = false, immLiveAt = 0, immLoopTalk = false;
// immNamed: nesta escuta você já chamou ("Furana…", "Max…") — o motor de voz tira o nome do texto, então ele avisa aqui
// immDraft: rascunho ao vivo do reconhecedor do PC enquanto você fala (o texto certo do Whisper chega nas pausas)
let immNamed = false, immDraft = '', immDraftAt = 0, immHeardAt = 0;
setInterval(() => {
  if (!IMM_ON || !immT) return;
  if (busy || SEQ || KVoice.mode === 'talk' || KVoice.mode === 'loading' || KVoice.speaking || speakingNow || sayingText) { immLiveAt = Date.now(); return; }
  if (Date.now() - immLiveAt < 600) return; immLiveAt = Date.now();
  lastFrom = 'voice'; liveText = ''; immNamed = false; immDraft = ''; immLoopTalk = true; KVoice.talk({ followUp: true, quiet: true });
}, 250);
const immEsperaNome = () => immLoopTalk && !IMM_LIVE && !immNamed; // escuta aberta sem "ouvindo sempre": só vale depois do nome
function immHeard() {
  const h = liveText || (bubble && (bubble.kind === 'listen' || bubble.kind === 'heard') ? bubble.text || '' : '');
  if (!immEsperaNome()) { const w = immWake(h); return w != null ? w : h; }
  const w = immWake(h); return w || '';
}
function immDraftTxt() {
  if (!immDraft || KVoice.mode !== 'talk' || Date.now() - immDraftAt > 4000) return '';
  const w = immWake(immDraft); if (immEsperaNome() && w == null) return ''; return w != null ? w : immDraft;
}
// "armado" = ele está te ouvindo de verdade (a bolinha acende): conversa normal, "ouvindo sempre", ou depois do nome
function immArmed() { return KVoice.mode === 'talk' && (!immLoopTalk || IMM_LIVE || immNamed || (!!immDraft && Date.now() - immDraftAt < 4000 && immWake(immDraft) != null)); }
function immScan() {
  if (PCS.phase === 'idle') return null; const r = PCS.res;
  return { phase: PCS.phase, step: PCS.step, pct: Math.round(PCS.pct), at: PCS.startedAt, files: PCS.files.slice(0, 30), freed: PCS.freed,
    res: r && PCS.phase !== 'scan' ? { score: r.score || 0, error: !!r.error, memPct: r.memPct, cpu: r.cpu, diskFree: r.disk ? r.disk.free : null, temp: r.temp ? r.temp.bytes : 0, recycle: r.recycle || 0,
      issues: (r.issues || []).slice(0, 6).map((i) => ({ icon: i.icon, title: i.title, text: i.text, sev: i.sev, kind: i.action ? i.action.kind : '' })),
      heavy: (r.heavy || []).slice(0, 5).map((h) => ({ label: h.label, mem: h.mem, cpu: h.cpu, count: h.count })) } : null };
}
async function followUp() {
  immLoopTalk = false;
  if (busy || KVoice.mode === 'talk' || KVoice.speaking) return;
  liveText = ''; setMood('listen');
  if (!open) showBubble('listen', ''); else { const i = document.getElementById('ask'); if (i) i.placeholder = '🎙️ Pode responder…'; }
  if (open) renderSideOnly();
  await KVoice.talk({ followUp: true });
}

/* ---------- voz ---------- */
KVoice.init({
  getSettings: () => { const v = S.settings.voice; return { name: kname(), alt: v.premium && (v.jarvisOwned || /^hiagorzandonadi@gmail\.com$/i.test(String((S.settings.license || {}).email || '').trim())) && v.jarvisWake !== false ? ['Furana'] : [], altHeard: v.jarvisHeard || [], voiceprints: v.voiceprints || null, variants: v.wakeVariants || [], dictation: !!v.dictation, learnOn: v.learn !== false, chime: v.chime, chimeStyle: v.chimeStyle, micId: v.micId || '', sens: immT ? 'flex' : v.sens || 'normal', patient: !!immT, noise: v.noise, echo: v.echo, agc: v.agc, stt: v.stt || 'auto', perf: !!S.settings.perf, bargeIn: v.bargeIn !== false && !holdMode(), bargeFull: !!v.bargeFull, music: !!playing() }; },
  onSpeaking: (on) => { speakingNow = on; if (on) speakStartAt = Date.now(); if (on && kcOnSpeak) { const p = kcOnSpeak; kcOnSpeak = null; if (Date.now() - p.at < 25000) api.keysPress(p.c.keys, p.c.gap); } document.body.classList.toggle('speaking', on); updateDuck(); if (on && !open && bubble && bubble.kind !== 'reply' && bubble.kind !== 'music' && lastSaid) showBubble('reply', lastSaid); },
  onBarge: () => { if (SEQ) { SEQ.stop = true; if (SEQ.wake) SEQ.wake(); seqFinish(); } stoppedTalking = true; sayingText = ''; if (open && view === 'home') renderMain(); document.body.classList.remove('speaking'); setMood('listen'); if (!open) showBubble('listen', ''); },
  onRefining: (on) => { const i = document.getElementById('ask'); if (i && on) i.placeholder = '✨ Entendendo…'; },
  onState: (m) => { setAskHint(m); updateDuck(); if (m === 'talk' && !open && !KVoice.speaking && (!bubble || bubble.kind !== 'listen')) { setMood('listen'); showBubble('listen', ''); } renderPill(); if (open) renderSideOnly(); const mb = document.querySelector('[data-act="mic"]'); if (mb) mb.classList.toggle('on', m === 'talk' || m === 'loading'); },
  onWakeEarly: () => { setMood('listen'); if (!open && (!bubble || bubble.kind !== 'listen')) { liveText = ''; showBubble('listen', ''); } shape.classList.remove('flash'); void shape.offsetWidth; shape.classList.add('flash');
    // acendeu por engano (não era "Furana"): apaga sozinho. Enquanto a pessoa ainda está falando a frase, espera.
    const off = () => { if (KVoice.hearing) { window.__wakeT = setTimeout(off, 1200); return; } if (KVoice.mode === 'wake' && !busy && bubble && bubble.kind === 'listen' && !liveText) { hideBubble(); setMood('idle'); } };
    clearTimeout(window.__wakeT); window.__wakeT = setTimeout(off, 4000); },
  // o Whisper conferiu e não era o chamado: apaga na hora
  onWakeMiss: () => { clearTimeout(window.__wakeT); if (KVoice.mode === 'wake' && !busy && bubble && bubble.kind === 'listen' && !liveText) { hideBubble(); setMood('idle'); } },
  onWake: (withCmd) => { lastHold = false; LISTEN_HINT = keyCmdOnWake(withCmd) ? 'Oi, senhor' : ''; setMood('listen'); if (!withCmd) { showBubble('listen', ''); setAskHint('talk'); } },
  // tela do Furana: só o nome ("Furana", "Max") e uma pausa — continua ouvindo nesta mesma escuta, já "armado";
  // se esse nome for um comando com atalho (ex.: "Max" = a câmera olha para você), aperta o atalho também
  onNameOnly: (nome) => {
    if (!immLoopTalk) return; immNamed = true; immDraft = '';
    try { const L = keyCmds(); const c = nome && L.find((x) => !x.reply && kcSays(x).some((q) => kcClean(q) === kcClean(nome))); if (c) keyCmdFire(c, true); } catch { /* */ }
  },
  onDraft: (t) => { immDraft = String(t || ''); immDraftAt = Date.now(); },
  onPartial: (p, cloud, interim, meta) => {
    if (meta && meta.named && immLoopTalk) immNamed = true;
    if (interim && p) immHeardAt = Date.now();
    // com o Whisper: o texto vem dele ao vivo (interim); o rascunho do offline (que erra) não aparece
    if (interim) liveText = p; else if (!cloud) liveText = p;
    partial = liveText;
    const show = liveText || LISTEN_HINT || 'Fale…';
    if (bubble && bubble.kind === 'listen') { const s = bub.querySelector('.say'); if (s) { s.textContent = show; s.classList.toggle('partial', !liveText); } }
    const i = document.getElementById('ask'); if (i && open) { i.value = liveText; if (!liveText) i.placeholder = '🎙️ Ouvindo… pode falar'; renderActs(); }
  },
  onCommand: (t, meta) => {
    // tela do Furana com a escuta aberta (sem "ouvindo sempre"): só age se a frase começou com "Furana"; só "Furana" = abre para o pedido
    // (06/12: o motor de voz já tira o nome do texto e avisa em meta.named — antes o pedido chegava sem o "Furana" e era ignorado)
    if (immLoopTalk) {
      immLoopTalk = false; const named = immNamed || !!(meta && meta.named); immNamed = false; immDraft = '';
      if (!IMM_LIVE) {
        const w = immWake(t); partial = ''; liveText = '';
        if (w == null && !named) return;
        // só o nome ("Furana?"): toca o sininho (ele SABE que foi ouvido) e abre para o pedido
        if (w === '' || !String(t || '').trim()) { try { KVoice.chime(); } catch { /* */ } setTimeout(() => { if (!busy && KVoice.mode !== 'talk') KVoice.talk({}); }, 120); return; }
        if (w) t = w;
      }
    }
    // comando de voz → atalho de teclado: aperta e não manda para a IA
    if (keyCmdOnText(t)) { partial = ''; liveText = ''; setAskHint('off'); api.voiceHeard(t); return; }
    // "tá bom", "obrigado", "valeu", "beleza"… = encerrar: para de falar, some e não responde
    if (isDismiss(t)) { partial = ''; liveText = ''; setAskHint('off'); stopTalking(); KVoice.cancel(); hideBubble(); setMood('happy', 2000); const i = document.getElementById('ask'); if (i) i.value = ''; chat.push({ role: 'user', text: t }); if (open) renderMain(); return; }
    partial = ''; api.voiceHeard(t); setAskHint('off');
    const i = document.getElementById('ask');
    if (open && i) { i.value = t; setTimeout(() => { if (i.value === t) i.value = ''; renderActs(); send(t, 'voice'); }, 700); }
    else { showBubble('heard', t, 30000); send(t, 'voice'); }
    liveText = '';
  },
  onMicSwitch: (was, now, reason) => {
    const nm = (x) => String(x || '').replace(/^(Default|Padrão) - /i, '').replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, '').trim();
    const to = nm(now) || 'microfone padrão', from = nm(was) || 'anterior';
    const msg = reason === 'plug' ? `🎙️ Novo microfone detectado! Mudei automaticamente para "${to}".`
      : reason === 'default' ? `🎙️ Microfone padrão do sistema alterado! Agora ouvindo por "${to}".`
      : reason === 'back' ? `🎙️ Microfone "${to}" reconectado! Voltei para ele.`
      : `🎙️ O microfone "${from}" desconectou ou ficou mudo. Mudei automaticamente para "${to}".`;
    showBubble('reply', msg, 7000);
  },
  onTimeout: () => { setMood('idle'); setAskHint('off'); hideBubble(); },
  onHeard: (t, matched) => { if (matched) api.voiceHeard('[ativado] ' + t); },
  onError: (msg) => { showBubble('reply', msg, 7000); setMood('cry', 4000); },
});
function setAskHint(m) {
  askHint = m === 'loading' ? '⏳ Preparando o ouvido…' : m === 'talk' ? '🎙️ Ouvindo… pode falar' : '';
  const i = document.getElementById('ask'); if (i) i.placeholder = askHint || `Escreva ou fale com ${kname()}…`;
  if (bubble && bubble.kind === 'listen' && m === 'loading') { const s = bub.querySelector('.say'); if (s) s.textContent = 'Preparando o ouvido…'; }
}
let askHint = '';
// "segurar para falar" pelo botão 🎙️: aperta e segura, solta e ele responde
const holdMode = () => S.settings.talkMode === 'hold' && S.settings.voice.engine !== 'windows';
let micHoldAt = 0, pttTap = false, pttTapT = null, pttDownAt = 0, pttStart = null;
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest && e.target.closest('[data-act="mic"]'); if (!b || !holdMode() || e.button !== 0) return; if (KVoice.mode === 'talk' && !KVoice.holding) return;
  micHoldAt = Date.now(); try { b.setPointerCapture(e.pointerId); } catch { /* */ }
  startTalk(true); api.holdMouse && api.holdMouse(); // o PC confere quando você solta o botão (mesmo fora do entalho)
}, true);
document.addEventListener('pointerup', () => { if (micHoldAt && KVoice.holding) { setTimeout(() => KVoice.release(), 120); } }, true);
let lastHold = false; // o último pedido de voz veio de segurar a tecla?
async function startTalk(hold) {
  lastHold = !!hold; immLoopTalk = false;
  if (S.settings.voice.engine === 'windows') { winVoiceUntil = Date.now() + 30000; if (!open) doOpen(); setTimeout(async () => { const i = document.getElementById('ask'); if (i) i.focus(); await api.notchCmd('voice'); }, 150); return; }
  if (KVoice.speaking || document.body.classList.contains('speaking') || sayingText) stopTalking();
  liveText = ''; setMood('listen'); showBubble('listen', ''); if (open) renderSideOnly();
  const ok = await KVoice.talk(hold ? { hold: true } : {}); if (!ok) setMood('idle');
  if (ok && hold) { const s = bub && bub.querySelector('.say'); if (s && !s.textContent) s.textContent = 'Fale segurando… solte para eu responder'; }
}

/* ---------- painel ---------- */
const NAV = [['home', 'Início'], ['chat', 'Conversa'], ['memory', 'Memória'], ['tasks', 'Tarefas'], ['reminders', 'Lembretes'], ['habits', 'Hábitos'], ['timers', 'Timers'], ['music', 'Música'], ['clip', 'Copiados'], ['routines', 'Rotinas'], ['pc', 'Meu PC'], ['rec', 'Gravar tela'], ['imm', 'Modo Furana']]; // o Inventário fica em Configurações → Meu Furana (panel.js)
IC.reminders = ciIcon('reminders', '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5a6.5 6.5 0 0 0-6.5 6.5v3.6L3.8 15.3c-.5.7 0 1.7.9 1.7h14.6c.9 0 1.4-1 .9-1.7L18.5 12.6V9A6.5 6.5 0 0 0 12 2.5zM9.5 18.5a2.5 2.5 0 0 0 5 0z"/></svg>');
IC.memory = ciIcon('memory', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="2.6"/><circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><path d="M7 7l3 3.3M17 7l-3 3.3M7 17l3-3.3M17 17l-3-3.3"/></svg>');
IC.clip = ciIcon('clip', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="7" y="4" width="12" height="16" rx="2.5"/><path d="M5 8v11a2 2 0 0 0 2 2h9"/></svg>');
// funções que aparecem no menu do entalho (Configurações → Visual → Entalho → Funções no menu). Início sempre aparece.
// "Música" saiu do menu do entalho: o player já fica no Início e o resto está nas Configurações
function navOn() { const off = new Set(cfg().navOff || []); return NAV.filter(([k]) => k === 'home' || (k !== 'music' && !off.has(k) && (k !== 'rec' || (REC && REC.ok)) && (k !== 'inv' || (INV && INV.ok)))); }
function renderSideOnly() {
  const hab = (S.habits || []).filter((h) => ((h.log || {})[todayKey()] || 0) >= h.goal).length;
  const counts = { tasks: pending().length, habits: `${hab}/${(S.habits || []).length}`, timers: (S.timers || []).length || '' };
  const st = busy ? 'Pensando…' : KVoice.mode === 'talk' ? 'Ouvindo…' : KVoice.wakeOn ? `Diga "Ei, ${kname()}"` : 'Pronto';
  const xp = (S.pet && S.pet.xp) || 0; let lvl = 1, need = 50, acc = 0; while (xp >= acc + need) { acc += need; lvl++; need = Math.round(need * 1.35); }
  side.innerHTML = `<div class="me"><span data-kobi="54">${bot(54)}</span><div><b>${esc(kname())}</b><span><i class="dot ${stateDot()}"></i>${esc(st)}</span><div class="lv" title="${xp} XP"><em>Nv ${lvl}</em><i><b style="width:${Math.round(((xp - acc) / need) * 100)}%"></b></i></div></div></div>` +
    navOn().map(([k, l]) => `<button class="nav${view === k ? ' on' : ''}" data-view="${k}">${IC[k]}${l}${counts[k] ? `<span class="c">${counts[k]}</span>` : ''}</button>`).join('') +
    `<button class="nav gear" data-act="panel">${IC.gear}Configurações</button>`;
  paintUpdBtn(side);
  let gb = document.getElementById('ghostbtn'); if (!gb) { gb = document.createElement('button'); gb.id = 'ghostbtn'; gb.dataset.act = 'ghost'; side.parentElement.appendChild(gb); }
  gb.className = 'ghostbtn' + (cfg().ghost ? ' on' : ''); gb.innerHTML = IC.eye + `<span class="tip"><b>Entalho invisível ${cfg().ghost ? '(ligado)' : '(desligado)'}</b><br>Quando parado, o ${esc(kname())} some e não atrapalha as abas do navegador. Para chamar, encoste o mouse bem no topo da tela. Ele aparece normal quando fala, ouve ou tem timer.<br><br>Clique para ${cfg().ghost ? 'desligar' : 'ligar'}.</span>`;
  paintBell();
  look();
}
function convoHTML() {
  const L = chat.slice(-8);
  if (!L.length) return `<div class="hint">Oi! Eu sou o ${esc(kname())} 👋<br>Fale "Ei, ${esc(kname())}" ou toque no microfone.<br><span style="opacity:.7">Ex.: "toca uma música", "timer de 10 min", "como está meu PC?"</span>${noCloudVoice ? `<br><br><span style="color:var(--acc);font-weight:700">💡 Quer que eu entenda melhor sua voz e responda mais rápido?</span><br><span style="opacity:.8">Conecte a Groq grátis em Configurações → Cérebro (1 minuto).</span>` : ''}</div>`;
  return L.map((m) => `<div class="m ${m.role === 'user' ? 'u' : 'k'}">${esc(m.text)}</div>`).join('') + (busy ? '<div class="m k dots"><i></i><i></i><i></i></div>' : '');
}
let VOL = -1, volDrag = false, volT = null, VOLSRC = '';
function volIcon(v) {
  if (window.COOLICONS) return COOLICONS.svg(v <= 0 ? 'volume-off' : v < 35 ? 'volume' : v < 70 ? 'volume-low' : 'volume-high', 'ci');
  return v <= 0 ? '🔇' : v < 35 ? '🔈' : v < 70 ? '🔉' : '🔊';
}
function volRow() { if (VOL < 0) { refreshVol(); return `<div class="vrow"><span class="vi">${volIcon(50)}</span><input type="range" class="vol" min="0" max="100" value="50" style="--p:50%"><span class="vp">…</span></div>`; } return `<div class="vrow"><span class="vi">${volIcon(VOL)}</span><input type="range" class="vol" min="0" max="100" value="${VOL}" style="--p:${VOL}%" title="Volume do PC"><span class="vp">${VOL}%</span></div>`; }
async function refreshVol() { const mv = await api.musicVol(); VOLSRC = mv.src; VOLNAME = mv.name || VOLNAME; const v = mv.v; if (v < 0 && VOLSRC === 'nenhum' && open && view === 'home') { const mp = document.querySelector('.mcolw .vrow:not(.off)'); if (mp) { const w = document.querySelector('.mcolw'); const h = miniPlayer(); if (w && h) w.outerHTML = h; } } if (v >= 0 && !volDrag) { VOL = v; document.querySelectorAll('.vrow').forEach((r) => { const i = r.querySelector('.vol'); i.value = v; i.style.setProperty('--p', v + '%'); r.querySelector('.vp').textContent = v + '%'; r.querySelector('.vi').innerHTML = volIcon(v); }); } }
document.addEventListener('input', (e) => {
  if (!e.target.classList.contains('vol')) return;
  const v = Number(e.target.value); VOL = v; volDrag = true; e.target.style.setProperty('--p', v + '%');
  const r = e.target.closest('.vrow'); r.querySelector('.vp').textContent = v + '%'; r.querySelector('.vi').innerHTML = volIcon(v);
  clearTimeout(volT); volT = setTimeout(() => api.musicVol(v), 160);
});
document.addEventListener('change', (e) => { if (e.target.classList.contains('vol')) { clearTimeout(volT); api.musicVol(Number(e.target.value)); setTimeout(() => { volDrag = false; }, 300); } });
document.addEventListener('pointerup', () => { if (volDrag) setTimeout(() => { volDrag = false; }, 300); });
document.addEventListener('wheel', (e) => { const r = e.target.closest && e.target.closest('.vrow'); if (!r || VOL < 0) return; e.preventDefault(); const v = Math.max(0, Math.min(100, VOL + (e.deltaY < 0 ? 4 : -4))); VOL = v; clearTimeout(volT); volT = setTimeout(() => api.musicVol(v).then(refreshVol), 160); }, { passive: false });
// card da música no Início: aparece SEMPRE (mesmo sem nada tocando), com o volume da música e, embaixo, o volume do PC
let VOLNAME = 'Spotify';
function miniPlayer() {
  const on = !!(M && M.ok && M.title);
  const art = on && M.art ? `<img class="art" src="${esc(M.art)}">` : '<div class="art">🎵</div>';
  const info = on ? `<div class="tt">${esc(M.title)}</div><div class="ar">${esc(M.artist)}</div>` : `<div class="tt">Nada tocando</div><div class="ar">Toque ▶ ou diga "toca uma música"</div>`;
  const musVol = VOLSRC === 'nenhum' || VOL < 0
    ? `<div class="vlabel">Volume do ${esc(VOLNAME)}</div><div class="vrow off" title="Toque uma música para ajustar"><span class="vi">🔈</span><input type="range" class="vol" min="0" max="100" value="0" disabled style="--p:0%"><span class="vp">—</span></div>${VOL < 0 && VOLSRC !== 'nenhum' ? (refreshVol(), '') : ''}`
    : `<div class="vlabel">Volume do ${esc(VOLNAME)}</div>${volRow()}`;
  return `<div class="mcolw"><div class="mini${on ? '' : ' idle'}"><div style="display:flex;gap:10px;align-items:center;min-width:0">${art}<div style="min-width:0">${info}</div></div>
    ${on && M.dur ? `<div class="mbar"><i data-mp style="width:${(mpos() / M.dur) * 100}%"></i></div>` : ''}
    <div class="mctl"><button data-mus="voldown" title="Volume −">${IC.vdown}</button><button data-mus="prev">${IC.prev}</button><button class="pp" data-mus="${on ? 'toggle' : 'open'}" title="${on ? '' : 'Abrir o player de música'}">${on && M.status === 4 ? IC.pause : IC.play}</button><button data-mus="next">${IC.next}</button><button data-mus="volup" title="Volume +">${IC.vup}</button></div>
    ${musVol}</div>${sysVolCard()}</div>`;
}
// cartão "Volume do computador" (embaixo do player): o volume geral do Windows/Mac, separado do volume da música
let SYSVOL = -1, sysDrag = false, sysT = null;
// confere o volume da música de tempos em tempos (a música começou/parou, trocou de app): o card acompanha
setInterval(async () => {
  if (!document.querySelector('.mcolw')) return; const was = VOLSRC + '|' + VOLNAME + '|' + (VOL >= 0);
  try { const mv = await api.musicVol(); VOLSRC = mv.src; VOLNAME = mv.name || 'Spotify'; if (!volDrag) VOL = mv.v >= 0 ? mv.v : -1; } catch { return; }
  if (was !== VOLSRC + '|' + VOLNAME + '|' + (VOL >= 0) && open && view === 'home') { const mp = document.querySelector('.mcolw'); const h = miniPlayer(); if (mp && h) mp.outerHTML = h; }
  else if (VOL >= 0 && !volDrag) document.querySelectorAll('.mcolw .vrow:not(.off)').forEach((r) => { const i = r.querySelector('.vol'); i.value = VOL; i.style.setProperty('--p', VOL + '%'); r.querySelector('.vp').textContent = VOL + '%'; r.querySelector('.vi').innerHTML = volIcon(VOL); });
}, 4000);
function sysVolCard() {
  if (SYSVOL < 0) refreshSysVol();
  const v = SYSVOL < 0 ? 50 : SYSVOL;
  return `<div class="svcard"><span class="svic" data-sysvol="${v > 0 ? -100 : 30}" title="${v > 0 ? 'Mutar' : 'Voltar o som'}">${volIcon(v)}</span>
    <div class="svmid"><div class="svtop"><b title="Volume do computador (tudo o que toca no PC)">Volume do PC</b><span class="svp">${SYSVOL < 0 ? '…' : v + '%'}</span></div><input type="range" class="sysvol" min="0" max="100" value="${v}" style="--p:${v}%" title="Volume do computador"></div></div>`;
}
function paintSysVol(v) { document.querySelectorAll('.svcard').forEach((c) => { const i = c.querySelector('.sysvol'); if (!sysDrag) i.value = v; i.style.setProperty('--p', v + '%'); c.querySelector('.svp').textContent = v + '%'; c.querySelector('.svic').innerHTML = volIcon(v); }); }
async function refreshSysVol() { const v = await api.volGet().catch(() => -1); if (v >= 0 && !sysDrag) { SYSVOL = Math.round(v); paintSysVol(SYSVOL); } }
document.addEventListener('input', (e) => { if (!e.target.classList.contains('sysvol')) return; const v = Number(e.target.value); SYSVOL = v; sysDrag = true; paintSysVol(v); clearTimeout(sysT); sysT = setTimeout(() => api.volSet(v), 120); });
document.addEventListener('change', (e) => { if (!e.target.classList.contains('sysvol')) return; clearTimeout(sysT); api.volSet(Number(e.target.value)); setTimeout(() => { sysDrag = false; }, 300); });
document.addEventListener('click', (e) => { const b = e.target.closest('[data-sysvol]'); if (!b) return; const v = Math.max(0, Math.min(100, (SYSVOL < 0 ? 50 : SYSVOL) + Number(b.dataset.sysvol))); SYSVOL = v; paintSysVol(v); api.volSet(v); });
document.addEventListener('wheel', (e) => { const c = e.target.closest && e.target.closest('.svcard'); if (!c || SYSVOL < 0) return; e.preventDefault(); const v = Math.max(0, Math.min(100, SYSVOL + (e.deltaY < 0 ? 4 : -4))); SYSVOL = v; paintSysVol(v); clearTimeout(sysT); sysT = setTimeout(() => api.volSet(v), 120); }, { passive: false });
setInterval(() => { if (document.querySelector('.svcard')) refreshSysVol(); }, 4000); // mudou o volume pelo teclado: o cartão acompanha
(function sysVolCss() { const s = document.createElement('style'); s.textContent = `
.mcolw{display:flex;flex-direction:column;gap:8px;min-width:0;min-height:0}.mcolw>.mini{flex:1 1 auto;min-height:0}.mid.solo .mcolw{max-width:360px}
.vrow.off{opacity:.45}.vrow.off .vol{cursor:not-allowed}.mini.idle .tt{color:rgba(255,255,255,.8)}.mini.idle .art{opacity:.75}
.vlabel{font-size:10px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:rgba(255,255,255,.42);margin:4px 0 -6px 2px}
.svcard{flex:none;display:flex;align-items:center;gap:11px;padding:10px 13px;border-radius:16px;background:linear-gradient(160deg,rgba(255,255,255,.075),rgba(255,255,255,.025));border:1px solid rgba(255,255,255,.09);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.svcard .svic{width:32px;height:32px;flex:none;border-radius:10px;display:grid;place-items:center;font-size:15px;cursor:pointer;background:color-mix(in srgb,var(--acc) 15%,transparent);border:1px solid color-mix(in srgb,var(--acc) 30%,transparent);transition:transform .12s}.svcard .svic:hover{transform:scale(1.08)}
.svmid{flex:1;min-width:0;display:flex;flex-direction:column;gap:7px}
.svtop{display:flex;align-items:baseline;gap:8px}.svtop b{font-size:12px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.svtop .svp{margin-left:auto;font-size:12.5px;font-weight:800;color:var(--acc);font-variant-numeric:tabular-nums}
.sysvol{-webkit-appearance:none;appearance:none;flex:none;width:100%;height:6px;border-radius:99px;outline:none;cursor:pointer;margin:0;background:linear-gradient(90deg,var(--acc) var(--p,50%),rgba(255,255,255,.12) var(--p,50%))}
.sysvol::-webkit-slider-thumb{-webkit-appearance:none;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 5px rgba(0,0,0,.5);transition:transform .12s}.sysvol:hover::-webkit-slider-thumb{transform:scale(1.2)}`; document.head.appendChild(s); })();
// tela inicial personalizável (Configurações → Entalho → Tela inicial)
function homeCfg() {
  const h = Object.assign({ greet: true, convo: true, player: true, cards: ['reminders', 'tasks', 'alert', 'timers'] }, cfg().home || {});
  // quem já tinha montado a tela inicial: os lembretes entram no lugar do nível (ou do último cartão), uma vez só
  if (cfg().home && !cfg().home.remAdded && Array.isArray(h.cards) && !h.cards.includes('reminders')) {
    const cards = h.cards.slice(); const i = cards.indexOf('xp'); if (i >= 0) cards[i] = 'reminders'; else if (cards.length >= 4) cards[cards.length - 1] = 'reminders'; else cards.push('reminders');
    h.cards = cards; api.action('settings', { notchCfg: { home: { ...cfg().home, cards, remAdded: true } } });
  }
  return h;
}
let sysHome = null, sysHomeAt = 0;
function cardHTML(id) {
  const wa = water(), n = nextAlert(), tm = (S.timers || []).filter((t) => !t.done).length;
  const hab = (S.habits || []); const habDone = hab.filter((h) => ((h.log || {})[todayKey()] || 0) >= h.goal).length;
  const xp = (S.pet && S.pet.xp) || 0; let lvl = 1, need = 50, acc = 0; while (xp >= acc + need) { acc += need; lvl++; need = Math.round(need * 1.35); }
  if (id === 'cpu' && Date.now() - sysHomeAt > 8000) { sysHomeAt = Date.now(); api.notchCmd('sys').then((x) => { sysHome = x; if (open && view === 'home') { const el = main.querySelector('[data-card="cpu"] b'); if (el && x) el.textContent = Math.round(x.cpu * 100) + '%'; } }); }
  const rem = (S.reminders || []).filter((r) => !r.done && new Date(r.when) > new Date()).sort((a, b) => new Date(a.when) - new Date(b.when));
  const C = {
    reminders: ['data-view="reminders"', '#FF5A6E', rem.length ? hm(new Date(rem[0].when)) : '0', rem.length ? esc(rem[0].text) + (rem.length > 1 ? ` · +${rem.length - 1}` : '') : 'lembretes'],
    water: ['data-act="water"', '#4DA3FF', wa ? `${wa.n}/${wa.h.goal}` : '—', wa ? 'água · toque +1' : 'hábitos'],
    tasks: ['data-view="tasks"', '#8B5CF6', pending().length, 'tarefas'],
    alert: ['data-view="timers"', 'var(--acc)', n ? hm(new Date(n.t)) : '—', n ? 'próximo aviso' : 'sem avisos'],
    timers: ['data-view="timers"', '#FF9F0A', tm, 'timers'],
    clock: ['', '#5AD8FF', hm(new Date()), new Date().toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' })],
    habits: ['data-view="habits"', '#FF6B3D', `${habDone}/${hab.length}`, 'hábitos feitos'],
    cpu: ['data-view="pc"', '#30D158', sysHome ? Math.round(sysHome.cpu * 100) + '%' : '…', sysHome ? `CPU · RAM ${Math.round(sysHome.mem * 100)}%` : 'uso do PC'],
    xp: ['', '#FFD25A', 'Nv ' + lvl, `${xp - acc}/${need} XP`],
    music: ['data-view="music"', '#1ED760', M && M.ok && M.title ? (M.status === 4 ? '▶' : '❚❚') : '—', M && M.ok && M.title ? esc(M.title) : 'nada tocando'],
    memory: ['', '#B78CFF', (S.memories || []).length, 'memórias'],
    chat: ['data-view="chat"', '#FF7AC8', chat.length, 'mensagens'],
  }[id];
  if (!C) return '';
  const cardIcons = { reminders: 'bell', water: 'droplet', tasks: 'list-check', alert: 'alarm', timers: 'timer', clock: 'clock', habits: 'flame', cpu: 'cpu', xp: 'star', music: 'music-note', memory: 'brain', chat: 'chat-circle-dots' };
  const icSvg = window.COOLICONS && cardIcons[id] ? COOLICONS.svg(cardIcons[id], 'ci') : '';
  return `<button class="cd" data-card="${id}" ${C[0]}><i>${icSvg}</i><b>${C[2]}</b><span>${C[3]}</span></button>`;
}
/* ---------- layouts do Início (escolha em Configurações → Entalho) ---------- */
const layout = () => (cfg().layout || 'classic');
function askBar(ph) {
  if (IA.voice) ph = `Mensagem para o ${((IA.list || []).find((x) => x.id === IA.voice) || {}).name || 'IA'}…`;
  return `<div class="ask"><input id="ask" data-key="ask" placeholder="${esc(IA.voice ? ph : askHint || ph || `Escreva ou fale com ${kname()}…`)}" autocomplete="off">
      <button class="rbtn" data-act="send" title="Enviar">${IC.send}</button>
      <button class="rbtn ear${KVoice.wakeOn ? ' on' : ''}" data-act="ear" title="Sempre ouvindo (Ei, ${esc(kname())})">${IC.ear}</button>
      <button class="rbtn mic${KVoice.mode === 'talk' ? ' on' : ''}" data-act="mic" title="Falar">${IC.mic}</button></div>`;
}
function lastKobi() { const m = [...chat].reverse().find((x) => x.role === 'kobi'); return m ? m.text : `Oi! Eu sou o ${kname()} 👋 Toque no microfone ou diga "Ei, ${kname()}".`; }
function tileInfo() {
  const n = nextAlert(), tm = (S.timers || []).find((t) => !t.done), p = pending();
  return {
    alert: `<button class="t2" data-view="reminders"><small>Próximo aviso</small><b>${n ? hm(new Date(n.t)) : '—'}</b><span>${n ? esc(n.text || n.title || '') : 'nenhum'}</span></button>`,
    timer: `<button class="t2" data-view="timers"><small>Timer</small><b class="g">${tm ? `<span data-tid="${tm.id}">${fmt(timerLeft(tm))}</span>` : '—'}</b><span>${tm ? esc(tm.name) : 'nenhum'}</span></button>`,
    tasks: `<button class="t2" data-view="tasks"><small>Tarefas</small><b>${p.length}</b><span>pendentes</span></button>`,
    water: (() => { const wa = water(); return `<button class="t2" data-act="water"><small>Água</small><b>${wa ? wa.n + '/' + wa.h.goal : '—'}</b><span>toque +1</span></button>`; })(),
  };
}
function bigMusic() {
  if (!M || !M.ok || !M.title) return `<button class="t2 bm empty" data-mus="open"><small>Música</small><b>♪</b><span>Nada tocando</span></button>`;
  const art = M.art ? `<img class="bart" src="${esc(M.art)}">` : '<div class="bart">🎵</div>';
  return `<div class="t2 bm">${art}<div class="bmt"><b>${esc(M.title)}</b><span>${esc(M.artist)}</span></div>
    ${M.dur ? `<div class="mbar"><i data-mp style="width:${(mpos() / M.dur) * 100}%"></i></div>` : ''}
    <div class="mctl"><button data-mus="prev">${IC.prev}</button><button class="pp" data-mus="toggle">${M.status === 4 ? IC.pause : IC.play}</button><button data-mus="next">${IC.next}</button></div>${volRow()}</div>`;
}
function vHomeBento() {
  const T = tileInfo();
  return `<div class="bhead"><span data-kobi="30">${bot(30)}</span><b>Olá${S.settings.userName ? ', ' + esc(S.settings.userName) : ''}!</b>${askBar('Escreva ou fale…')}</div>
    ${sayingHTML()}<div class="acts" id="acts" style="display:none"></div>
    <div class="bento">${bigMusic()}${T.alert}${T.timer}${T.tasks}<button class="t2 said" data-view="chat"><small>${esc(kname())} disse</small><span>${esc(lastKobi())}</span></button></div>`;
}
function vHomeFocus() {
  const T = tileInfo();
  return `<div class="focus"><div class="fmain"><span data-kobi="64" class="fk">${bot(64)}</span>
      <div class="fsay" data-view="chat">${esc(lastKobi())}</div>
      <div class="acts" id="acts"></div>${sayingHTML()}
      ${askBar()}</div>
    <div class="fside">${bigMusic()}${T.alert}${T.timer}</div></div>`;
}
function vHomeStrip() {
  const T = tileInfo();
  return `${sayingHTML()}<div class="strip">${bigMusic()}${T.timer}${T.alert}${T.tasks}</div>
    <div class="acts" id="acts" style="display:none"></div>${askBar()}`;
}
function vHomeMinimal() {
  return `<div class="mini2"><span data-kobi="44">${bot(44)}</span><div class="fsay" data-view="chat">${esc(lastKobi())}</div></div>
    ${askBar()}${sayingHTML()}<div class="acts" id="acts"></div>
    <div style="margin-top:10px">${M && M.ok && M.title ? bigMusic() : ''}</div>`;
}
/* layouts novos (4.9.17): Painel, Atalhos, Música em destaque, Relógio */
const hello = () => `Olá${S.settings.userName ? ', ' + esc(S.settings.userName) : ''}!`;
function vHomeDash() {
  const h = homeCfg(); const cards = (h.cards || []).slice(0, 6);
  return `${h.greet !== false && !IA.voice ? `<div class="dhead"><h1>${hello()}</h1><span class="dclock" data-clock>${hm(new Date())}</span></div>` : ''}
    <div class="dash" style="--n:${cards.length > 4 ? 3 : Math.max(1, Math.min(cards.length, 2))}">${cards.map(cardHTML).join('') || '<div class="empty">Escolha os cartões em Configurações → Visual → Entalho.</div>'}</div>
    ${sayingHTML()}<div class="acts" id="acts"${sayingText || MCARD ? ' style="display:none"' : ''}></div>${askBar()}`;
}
const APP_TILE = { chat: '#FF7AC8', memory: '#B78CFF', tasks: '#8B5CF6', reminders: '#FF5A6E', habits: '#FF6B3D', timers: '#FF9F0A', music: '#1ED760', clip: '#5AD8FF', routines: '#FFD25A', pc: '#30D158', rec: '#FF3B30', inv: '#FFB020', imm: '#3AD6FF' };
function vHomeApps() {
  const L = navOn().filter(([k]) => k !== 'home');
  return `${homeCfg().greet !== false && !IA.voice ? `<div class="dhead"><h1>${hello()}</h1><span class="dclock" data-clock>${hm(new Date())}</span></div>` : ''}
    <div class="apps">${L.map(([k, l]) => `<button class="app" data-view="${k}" style="--c:${APP_TILE[k] || 'var(--acc)'}"><i>${IC[k] || ''}</i><span>${l}</span></button>`).join('')}</div>
    ${sayingHTML()}<div class="acts" id="acts" style="display:none"></div>${askBar()}`;
}
function vHomeMusicx() {
  const h = homeCfg(); const cards = (h.cards || []).slice(0, 3);
  const has = M && M.ok && M.title;
  const art = has && M.art ? `<img class="xart" src="${esc(M.art)}">` : '<div class="xart">🎵</div>';
  const player = has ? `<div class="xmus">${art}<div class="xinfo"><small>TOCANDO AGORA</small><b>${esc(M.title)}</b><span>${esc(M.artist)}</span>
      ${M.dur ? `<div class="mbar"><i data-mp style="width:${(mpos() / M.dur) * 100}%"></i></div>` : ''}
      <div class="mctl"><button data-mus="prev">${IC.prev}</button><button class="pp" data-mus="toggle">${M.status === 4 ? IC.pause : IC.play}</button><button data-mus="next">${IC.next}</button></div>${volRow()}</div></div>`
    : `<button class="xmus off" data-mus="open">${art}<div class="xinfo"><small>MÚSICA</small><b>Nada tocando</b><span>Diga "Ei, ${esc(kname())}, toca uma música"</span></div></button>`;
  return `${player}${sayingHTML()}<div class="acts" id="acts" style="display:none"></div>${askBar()}
    ${cards.length ? `<div class="cards" style="--n:${cards.length}">${cards.map(cardHTML).join('')}</div>` : ''}`;
}
function vHomeClock() {
  const T = tileInfo(); const d = new Date();
  return `<div class="bigclock"><b data-clock>${hm(d)}</b><span data-clockd>${d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}</span><em>${hello()}</em></div>
    <div class="ctiles">${T.alert}${T.timer}${T.tasks}</div>
    ${sayingHTML()}<div class="acts" id="acts" style="display:none"></div>${askBar()}`;
}
setInterval(() => { if (!open || view !== 'home') return; const d = new Date(); document.querySelectorAll('[data-clock]').forEach((el) => { const t = hm(d); if (el.textContent !== t) el.textContent = t; }); }, 5000);
function vHome() {
  const L = layout();
  if (L === 'dash') return iaBar() + vHomeDash(); if (L === 'apps') return iaBar() + vHomeApps(); if (L === 'musicx') return iaBar() + vHomeMusicx(); if (L === 'clock') return iaBar() + vHomeClock();
  if (L === 'bento') return iaBar() + vHomeBento(); if (L === 'focus') return iaBar() + vHomeFocus(); if (L === 'strip') return iaBar() + vHomeStrip(); if (L === 'minimal') return iaBar() + vHomeMinimal();
  const h = homeCfg(); const mp = h.player ? miniPlayer() : ''; const cards = (h.cards || []).slice(0, 4);
  const mid = h.convo || mp ? `<div class="mid${mp && h.convo ? '' : mp ? ' solo' : ' nomus'}">${h.convo ? `<div class="convo" id="convo" data-view="chat" title="Abrir a conversa">${convoHTML()}<button class="cexp" data-view="chat" title="Abrir conversa">⤢</button></div>` : ''}${mp}</div>` : '<div style="flex:1"></div>';
  // a caixa de escrever fica embaixo da conversa
  return `${iaBar()}${h.greet && !IA.voice ? `<h1>Olá${S.settings.userName ? ', ' + esc(S.settings.userName) : ''}!</h1><div class="sub">Escreva, fale ou diga "Ei, ${esc(kname())}"</div>` : ''}
    ${mid}
    ${sayingHTML()}<div class="acts" id="acts"${sayingText || MCARD ? ' style="display:none"' : ''}></div>
    ${askBar()}
    ${cards.length ? `<div class="cards" style="--n:${cards.length}">${cards.map(cardHTML).join('')}</div>` : ''}`;
}function vTasks() {
  const L = pending().sort((a, b) => (a.due ? new Date(a.due) : Infinity) - (b.due ? new Date(b.due) : Infinity)).slice(0, 12);
  const ev = (S.events || []).filter((e) => new Date(e.start) >= new Date(new Date().setHours(0, 0, 0, 0))).slice(0, 4);
  return `<h1>Tarefas</h1><div class="sub">${L.length ? 'Toque no círculo para concluir' : 'Tudo em dia!'}</div>
    <div class="minif"><input id="tnew" data-key="tnew" placeholder="Nova tarefa e Enter"><button class="btn" data-act="tasksapp">Abrir app ↗</button></div>
    <div class="scroll">${L.map((t) => `<div class="row"><button class="ck" data-done="${t.id}"></button><div class="t">${t.priority ? '<span style="color:#FF453A">' + '!'.repeat(t.priority) + '</span> ' : ''}${esc(t.text)}${t.due ? `<small>${new Date(t.due).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit' })}${t.dueTime ? ' · ' + hm(new Date(t.due)) : ''}</small>` : ''}</div></div>`).join('') || '<div class="empty">Nenhuma tarefa pendente 🎉</div>'}
    ${ev.length ? '<div class="sub" style="margin-top:8px">Google Agenda</div>' + ev.map((e) => `<div class="row"><span>📅</span><div class="t">${esc(e.title)}<small>${new Date(e.start).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', ...(e.allDay ? {} : { hour: '2-digit', minute: '2-digit' }) })}</small></div></div>`).join('') : ''}</div>`;
}
function vHabits() {
  const k = todayKey();
  return `<h1>Hábitos</h1><div class="sub">Pequenas vitórias de hoje</div>
    <div class="scroll">${(S.habits || []).map((h) => { const n = (h.log || {})[k] || 0; return `<div class="row"><span style="font-size:22px">${esc(h.icon)}</span><div class="t">${esc(h.name)} <small>${n}/${h.goal} ${esc(h.unit || '')}${n >= h.goal ? ' · ✅' : ''}</small><div class="bar"><i style="width:${Math.min(100, (n / h.goal) * 100)}%"></i></div></div><button class="rb" data-hab="${h.id}" data-d="-1">−</button><button class="rb" data-hab="${h.id}" data-d="1" style="background:color-mix(in srgb, var(--acc) 22%, transparent);color:var(--acc)">+</button></div>`; }).join('')}
    <button class="btn" data-act="habadd" style="margin-top:4px">+ Novo hábito</button></div>`;
}
// barrinha do timer: arrasta para o lado, mostra o tempo, soltou = começa (mais precisão nos tempos curtos)
function slideMin(p) { p = Math.max(0, Math.min(1, p)); const m = 1 + 179 * Math.pow(p, 1.8); return m < 20 ? Math.round(m) : m < 60 ? Math.round(m / 5) * 5 : Math.round(m / 15) * 15; }
const fmtMin = (m) => m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '');
let tsd = null;
document.addEventListener('pointerdown', (e) => {
  const el = e.target.closest && e.target.closest('#tslide'); if (!el || e.button !== 0) return;
  e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch { /* */ }
  tsd = { el, r: el.getBoundingClientRect(), m: 0 }; el.classList.add('on'); tsMove(e);
});
function tsMove(e) {
  if (!tsd) return; const p = (e.clientX - tsd.r.left) / tsd.r.width; tsd.m = slideMin(p);
  tsd.el.querySelector('.tsf').style.width = Math.max(0, Math.min(1, p)) * 100 + '%';
  tsd.el.querySelector('.tsl').textContent = '⏱ ' + fmtMin(tsd.m) + ' · solte para começar';
}
document.addEventListener('pointermove', tsMove);
document.addEventListener('pointerup', () => {
  if (!tsd) return; const { el, m } = tsd; tsd = null; el.classList.remove('on');
  if (m >= 1) { const n = (document.getElementById('tname') || {}).value || ''; api.action('timer.add', { name: n || fmtMin(m), minutes: m }); setMood('success', 2000); }
});
function vTimers() {
  const T = S.timers || [];
  return `<h1>Timers</h1><div class="sub">O timer ativo aparece ao lado do ${esc(kname())}</div>
    <div class="minif"><input id="tname" data-key="tname" placeholder="Nome (ex.: Pizza no forno)"><input id="tmin" data-key="tmin" type="number" min="1" placeholder="min" style="max-width:80px"><button class="btn pri" data-act="tadd">Iniciar</button></div>
    <div class="chips">${[1, 5, 10, 15, 25, 45, 60].map((m) => `<button class="chip" data-tquick="${m}">${m} min</button>`).join('')}<button class="chip" data-act="sw">⏱ Cronômetro</button></div>
    <div class="tslide" id="tslide" title="Arraste para escolher o tempo; solte para começar"><i class="tsf"></i><span class="tsl">⟷ Arraste para escolher o tempo</span><span class="tst">1 min</span><span class="tst r">3 h</span></div>
    <div class="scroll">${T.map((t) => `<div class="row"><div class="t">${esc(t.name)}<small>${t.type === 'stopwatch' ? 'Cronômetro' : t.done ? 'Terminou!' : t.paused ? 'Pausado' : 'Termina às ' + hm(new Date(t.endAt))}</small></div><span class="tm" data-tid="${t.id}">${fmt(timerLeft(t))}</span>${t.done ? '' : `<button class="rb" data-tt="${t.id}">${t.paused ? '▶' : '❚❚'}</button>`}<button class="rb" data-tx="${t.id}">✕</button></div>`).join('') || '<div class="empty">Nenhum timer. Escolha um tempo acima.</div>'}</div>`;
}
function vMusic() {
  if (!M || !M.ok || !M.title) return `<h1>Música</h1><div class="sub">Nada tocando agora</div><button class="btn pri" data-mus="open">Abrir Spotify</button>`;
  const art = M.art ? `<img class="art" src="${esc(M.art)}">` : '<div class="art">🎵</div>';
  return `<h1>Música</h1><div class="sub">${/spotify/i.test(M.app || '') ? 'Spotify' : 'Tocando agora'}</div>
    <div class="bigmus">${art}<div style="min-width:0;flex:1"><div style="font-size:19px;font-weight:800">${esc(M.title)}</div><div style="color:var(--dim);margin-bottom:12px">${esc(M.artist)}</div>
    ${M.dur ? `<div class="mbar" style="margin-bottom:12px"><i data-mp style="width:${(mpos() / M.dur) * 100}%"></i></div>` : ''}
    <div class="mctl" style="justify-content:flex-start;gap:10px"><button data-mus="voldown">${IC.vdown}</button><button data-mus="prev">${IC.prev}</button><button class="pp" data-mus="toggle">${M.status === 4 ? IC.pause : IC.play}</button><button data-mus="next">${IC.next}</button><button data-mus="volup">${IC.vup}</button><button data-mus="queue" title="Fila">☰</button></div>${volRow()}</div></div>
    <div class="mx">
      <div><div class="mxh">🔊 Tocar em</div>${musicDevs ? (musicDevs.ok ? (musicDevs.devices.length ? musicDevs.devices.map((d) => `<button class="dev${d.active ? ' on' : ''}" data-dev="${esc(d.id)}">${d.icon} ${esc(d.name)}${d.active ? ' ✓' : ''}</button>`).join('') : '<div class="empty">Abra o Spotify em algum aparelho</div>') : `<div class="empty">${esc(musicDevs.error)}</div>`) : '<div class="empty">Carregando…</div>'}</div>
      <div><div class="mxh">⏭ Próximas</div>${musicQ ? (musicQ.connected ? (musicQ.items.slice(0, 5).map((t, i) => `<button class="qi" data-q="${i}">${t.art ? `<img src="${esc(t.art)}">` : '<span class="qph">🎵</span>'}<span><b>${esc(t.name)}</b><small>${esc(t.artist)}</small></span></button>`).join('') || '<div class="empty">Fila vazia</div>') : '<div class="empty">Conecte o Spotify nas configurações</div>') : '<div class="empty">Carregando…</div>'}</div>
    </div>`;
}
let musicDevs = null, musicQ = null, clipList = [];
async function loadMusicExtras() { [musicDevs, musicQ] = await Promise.all([api.musicDevices(), api.queueData()]); if (open && view === 'music') renderMain(); }
/* ---------- gaveta: arrastar arquivos/imagens para o entalho, guardar e arrastar para fora ---------- */
const SHELF = { items: [], sel: new Set(), loaded: false, busy: 0, msg: '' };
let DROP = false, dropLeaveT = null;
async function loadShelf() { SHELF.items = await api.shelfList().catch(() => []); SHELF.loaded = true; const names = new Set(SHELF.items.map((x) => x.name)); SHELF.sel = new Set([...SHELF.sel].filter((n) => names.has(n))); if (open && view === 'clip') renderMain(); }
function kb(n) { return n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
// links de vídeo que a gaveta sabe baixar: YouTube (id de 11 letras) e Instagram (Reels/post/IGTV)
const ytOf = (s) => (/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/.exec(s || '') || [])[1];
const igOf = (s) => (/instagram\.com\/(?:[\w.]+\/)?(?:reels?|p|tv)\/([\w-]{5,40})/.exec(s || '') || [])[1];
const mediaOf = (s) => { const y = ytOf(s); if (y) return { id: y }; const g = igOf(s); return g ? { ig: g, id: 'ig:' + g } : null; };
const IGTH = '<div class="igth"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="#fff"/></svg></div>';
const medThumb = (m) => (m.ig ? IGTH : `<img src="https://i.ytimg.com/vi/${m.id}/mqdefault.jpg" alt="">`);
function shelfHTML() {
  const it = SHELF.items, sel = SHELF.sel;
  const tiles = it.map((x) => `<div class="shi${sel.has(x.name) ? ' sel' : ''}" draggable="true" data-shname="${esc(x.name)}" title="${esc(x.name)}\nArraste para onde quiser">
      <button class="shck" data-shi="${esc(x.name)}" title="Selecionar">${sel.has(x.name) ? '✓' : ''}</button>
      <button class="shx" data-shx="${esc(x.name)}" title="Tirar da gaveta">×</button>
      <div class="shim${x.img ? ' ph' : ''}">${x.thumb ? `<img src="${x.thumb}" alt="" draggable="false">` : `<span>${x.folder ? '📁' : '📄'}</span>`}</div>
      <small>${esc(x.name)}</small><em>${x.folder ? 'pasta' : kb(x.size)}</em></div>`).join('');
  const head = `<div class="shh"><b>🗂️ Gaveta</b><span>${it.length ? (sel.size ? `${sel.size} selecionado${sel.size > 1 ? 's' : ''} · arraste para levar todos` : `${it.length} guardado${it.length > 1 ? 's' : ''} · arraste para onde quiser`) : ''}</span><span style="flex:1"></span>${it.length ? `<button class="chip" data-shelf="all">${sel.size === it.length ? 'Desmarcar' : 'Selecionar tudo'}</button><button class="chip" data-shelf="del">${sel.size ? 'Apagar selecionados' : 'Limpar'}</button>` : ''}<button class="chip" data-shelf="folder" title="Abrir a pasta da gaveta">📂</button></div>`;
  const TRAY = '<svg viewBox="0 0 48 48" fill="none"><path class="tr-arrow" d="M24 6v20m0 0-7-7m7 7 7-7" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 28v8a5 5 0 0 0 5 5h22a5 5 0 0 0 5-5v-8h-9a7 7 0 0 1-14 0z" fill="currentColor" opacity=".9"/></svg>';
  const body = it.length ? `<div class="shg">${tiles}</div>` : `<div class="shempty2"><div class="se-ic">${TRAY}</div><b>Solte aqui o que quiser guardar</b><small>Arraste do PC, de qualquer site, do YouTube ou do Instagram (ou só copie o link do vídeo). Depois é só arrastar daqui para o WhatsApp, e-mail ou uma pasta.</small>
      <div class="se-pills"><span><i>📁</i>Arquivos e pastas</span><span><i>🖼️</i>Imagens de sites</span><span class="yt"><i>▶</i>YouTube: vídeo ou música</span><span class="yt"><i>📸</i>Reels do Instagram</span></div></div>`;
  const y = SHELF.yt;
  const OPT = [['video', '🎬', 'Vídeo', 'MP4 com som'], ['audio', '🎧', 'Música', 'Só o áudio'], ['capa', '🖼️', 'Capa', 'Imagem JPG'], ['link', '🔗', 'Link', 'Guardar o link']].filter(([k]) => !(y && y.ig && k === 'capa'));
  const src = y && y.ig ? 'Instagram' : 'YouTube';
  const ytBox = y ? `<div class="ytc${y.ig ? ' ig' : ''}"><div class="ytc-top"><div class="ytc-th">${medThumb(y)}<span class="ytc-play">▶</span></div>
      <div class="ytc-info"><small>${y.clip ? '🔗 LINK COPIADO · ' + src.toUpperCase() : 'VÍDEO DO ' + src.toUpperCase()}</small><b>${esc(y.title || 'Vídeo do ' + src)}</b><span>${y.clip ? 'Deseja baixar o vídeo?' : 'O que você quer guardar na gaveta?'}</span></div><button class="ytc-x" data-yt="x" title="Cancelar">×</button></div>
      <div class="ytc-opts"${y.ig ? ' style="grid-template-columns:repeat(3,1fr)"' : ''}>${OPT.map(([k, ic, t, s]) => `<button class="ytc-o ${k}" data-yt="${k}"><i>${ic}</i><b>${t}</b><small>${s}</small></button>`).join('')}</div></div>` : '';
  const D = SHELF.dl;
  const dlBox = D ? `<div class="ytd ${D.kind}"><div class="ytc-th">${medThumb(D)}<span class="ytd-k">${D.kind === 'audio' ? '🎧' : '🎬'}</span></div>
      <div class="ytc-info"><small>${D.kind === 'audio' ? 'BAIXANDO A MÚSICA' : 'BAIXANDO O VÍDEO'}</small><b>${esc(D.title || '')}</b>
      <div class="shpb${D.pct ? '' : ' ind'}"><i style="width:${D.pct || 0}%"></i></div><div class="ytd-st"><span>${D.step === 'iglogin' ? '📸 Entre no seu Instagram na janela que abriu · só na primeira vez' : D.step === 'prep' ? 'Preparando o baixador · só na primeira vez' : D.step === 'ffmpeg' ? 'Preparando o juntador de vídeo · só na primeira vez (~1 min)' : D.pct ? 'Baixando…' : 'Começando…'}</span><em data-pct>${D.pct ? Math.round(D.pct) + '%' : ''}</em></div></div>
      <button class="ytc-x" data-yt="cancel" title="Cancelar">×</button></div>` : '';
  return `<div class="shelf${DROP ? ' drop' : ''}">${head}${ytBox}${dlBox}${(y || D) && !it.length ? '' : body}${SHELF.busy ? `<div class="shbusy">Guardando ${SHELF.busy > 1 ? SHELF.busy + ' itens' : ''}…</div>` : ''}${DROP ? '<div class="shdrop"><span>📥</span><b>Solte aqui para guardar</b></div>' : ''}</div>`;
}
const isFileDrag = (e) => { const t = [...((e.dataTransfer && e.dataTransfer.types) || [])]; return !SHELF.dragOut && (t.includes('Files') || t.includes('text/uri-list') || t.includes('text/html')); };
document.addEventListener('dragenter', (e) => {
  if (!isFileDrag(e)) return; e.preventDefault(); clearTimeout(dropLeaveT); clearTimeout(closeT); clearTimeout(openT);
  if (DROP) return; DROP = true; overShape = true; setAccept(true); setMood('surprised');
  if (!SHELF.loaded) loadShelf();
  if (!open) { view = 'clip'; doOpen(); } else if (view !== 'clip') { view = 'clip'; renderSideOnly(); renderMain(); } else renderMain();
});
document.addEventListener('dragover', (e) => { if (!isFileDrag(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; clearTimeout(dropLeaveT); });
document.addEventListener('dragleave', (e) => {
  if (!DROP) return; clearTimeout(dropLeaveT);
  // saiu da janela (relatedTarget vazio): desiste depois de um instante
  dropLeaveT = setTimeout(() => { DROP = false; overShape = false; if (open && view === 'clip') renderMain(); closeT = setTimeout(() => { doClose(); if (!open && !bubble) setAccept(false); }, 900); }, 350);
});
document.addEventListener('drop', async (e) => {
  if (!isFileDrag(e)) { e.preventDefault(); return; }
  e.preventDefault(); clearTimeout(dropLeaveT); DROP = false;
  const dt = e.dataTransfer; const files = [...(dt.files || [])];
  const paths = [], blobs = [];
  for (const f of files) { const p = api.pathForFile(f); if (p) paths.push(p); else blobs.push(f); }
  const uri = (dt.getData('text/uri-list') || '').split('\n').map((s) => s.trim()).find((s) => s && !s.startsWith('#')) || '';
  const html = dt.getData('text/html') || ''; const img = (/<img[^>]+src="([^"]+)"/i.exec(html) || [])[1] || '';
  const text = dt.getData('text/plain') || '';
  // vídeo do YouTube: pergunta o que guardar (capa ou link)
  const href = (/<a[^>]+href="([^"]+)"/i.exec(html) || [])[1];
  const yt = ytOf(uri) || ytOf(text) || ytOf(href) || ytOf(img.replace(/.*\/vi(?:_webp)?\/([\w-]{11})\/.*/, 'youtu.be/$1'));
  const title = (html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() || '').slice(0, 80);
  if (yt && !paths.length) { SHELF.yt = { id: yt, title }; renderMain(); setMood('happy', 1500); return; }
  const ig = igOf(uri) || igOf(text) || igOf(href);
  if (ig && !paths.length) { SHELF.yt = { ig, id: 'ig:' + ig, title: /instagram/i.test(title) || title.length < 4 ? '' : title }; renderMain(); setMood('happy', 1500); return; }
  SHELF.busy = paths.length + blobs.length || 1; renderMain();
  let n = 0;
  try {
    if (paths.length) n += await api.shelfAdd(paths);
    for (const f of blobs) { if (f.size > 200 * 1024 * 1024) continue; n += await api.shelfAddBytes(f.name || 'imagem.png', new Uint8Array(await f.arrayBuffer())); }
    if (!n && (img || uri)) n += await api.shelfAddUrl(img.replace(/&amp;/g, '&') || uri);
    if (!n && uri) n += await api.shelfAddUrl(uri);
    if (!n && text.trim() && !/^https?:\/\/\S+$/.test(text.trim())) n += await api.shelfAddText(text);
  } catch { /* */ }
  SHELF.busy = 0; await loadShelf();
  if (n) { setMood('love', 2000); toastNotch(n > 1 ? `Guardei ${n} itens na gaveta!` : 'Guardei na gaveta!'); }
  else { setMood('surprised', 2000); toastNotch('Não consegui guardar esse item'); }
});
// arrastar para fora: o Windows/Mac leva os arquivos de verdade
document.addEventListener('dragstart', (e) => {
  const t = e.target.closest && e.target.closest('[data-shname]'); if (!t) return;
  e.preventDefault(); const name = t.dataset.shname;
  const names = SHELF.sel.has(name) ? [...SHELF.sel] : [name];
  SHELF.dragOut = true; setTimeout(() => { SHELF.dragOut = false; }, 1500);
  api.shelfDrag(names);
});
// selecionar arrastando: clica num espaço vazio da gaveta e puxa um retângulo; Ctrl/Shift soma à seleção
let shBox = null;
document.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || !e.target.closest) return;
  const area = e.target.closest('.shelf'); if (!area || e.target.closest('.shi, button')) return;
  e.preventDefault();
  const el = document.createElement('div'); el.className = 'shbox'; document.body.appendChild(el);
  shBox = { x: e.clientX, y: e.clientY, el, base: e.ctrlKey || e.shiftKey ? new Set(SHELF.sel) : new Set(), moved: false };
});
document.addEventListener('pointermove', (e) => {
  if (!shBox) return;
  const x1 = Math.min(shBox.x, e.clientX), y1 = Math.min(shBox.y, e.clientY), x2 = Math.max(shBox.x, e.clientX), y2 = Math.max(shBox.y, e.clientY);
  if (!shBox.moved && x2 - x1 + y2 - y1 < 6) return; shBox.moved = true;
  Object.assign(shBox.el.style, { left: x1 + 'px', top: y1 + 'px', width: x2 - x1 + 'px', height: y2 - y1 + 'px' });
  const sel = new Set(shBox.base);
  document.querySelectorAll('.shi[data-shname]').forEach((t) => { const r = t.getBoundingClientRect(); const hit = r.left < x2 && r.right > x1 && r.top < y2 && r.bottom > y1; if (hit) sel.add(t.dataset.shname); t.classList.toggle('sel', sel.has(t.dataset.shname)); });
  SHELF.sel = sel;
});
document.addEventListener('pointerup', () => {
  if (!shBox) return; const b = shBox; shBox = null; b.el.remove();
  if (!b.moved && !b.base.size) SHELF.sel = new Set(); // clique no vazio: desmarca tudo
  renderMain();
});
// clicar no próprio item (fora dos botões) também marca/desmarca
document.addEventListener('click', (e) => {
  const t = e.target.closest && e.target.closest('.shi[data-shname]'); if (!t || e.target.closest('button')) return;
  const n = t.dataset.shname; if (SHELF.sel.has(n)) SHELF.sel.delete(n); else SHELF.sel.add(n); renderMain();
});
function vClip() {
  if (!SHELF.loaded) loadShelf();
  return `<h1>Copiados</h1><div class="sub">Sua gaveta de arquivos e tudo que você copiou.</div>
    <div class="scroll">${shelfHTML()}<div class="shh" style="margin-top:12px"><b>📋 Textos copiados</b><span>toque para copiar de novo</span></div>${clipList.length ? clipList.map((c, i) => { const m = c.length < 600 && mediaOf(c); return m ? `<div class="row clipr"><span style="font-size:18px">${m.ig ? '📸' : '▶️'}</span><div class="t">${esc(c.replace(/\s+/g, ' ').slice(0, 120))}<small>Link do ${m.ig ? 'Instagram' : 'YouTube'}</small></div><button class="btn pri" data-cdl="${i}">⬇️ Baixar</button><button class="btn" data-clip="${i}">Copiar</button></div>` : `<button class="row clipr" data-clip="${i}" style="width:100%;text-align:left"><div class="t">${esc(c.replace(/\s+/g, ' ').slice(0, 120))}<small>${c.length} caracteres</small></div><span class="btn">Copiar</span></button>`; }).join('') : '<div class="empty">Copie algum texto (Ctrl+C) e ele aparece aqui.</div>'}</div>`;
}
function vRoutines() {
  return `<h1>Rotinas</h1><div class="sub">Um toque (ou "Ei, ${esc(kname())}, modo estudo") e várias coisas acontecem</div>
    <div class="scroll">${(S.routines || []).map((r) => `<div class="row"><span style="font-size:20px">⚡</span><div class="t">${esc(r.name)}<small>diga: "${esc(r.phrase)}" · ${(r.steps || []).length} ações</small></div><button class="btn pri" data-rt="${esc(r.name)}">Rodar</button></div>`).join('')}
    <button class="btn" data-act="panel-routines">Criar ou editar rotinas ↗</button></div>`;
}
/* ---------- Memória em mapa (estilo Obsidian) ---------- */
let memCanvas = null, memG = null, memSel = null, memQ = '';
function vMemory() {
  const L = S.memories || [];
  return `<div class="memv"><div class="memh"><h1>🧠 Memória</h1><input id="memq" data-key="memq" placeholder="🔎 Procurar…" value="${esc(memQ)}"><span class="sub">${L.length} lembrança${L.length === 1 ? '' : 's'}</span></div>
    <div class="memwrap"><canvas id="memcv"></canvas>${L.length ? '' : '<div class="memempty">Ainda não sei nada sobre você 🙂<br>Diga "lembra que…" ou escreva abaixo.</div>'}${memSel ? memCardHTML() : ''}</div>
    <div class="memadd"><input id="memnew" data-key="memnew" placeholder="Guardar algo importante (ex.: minha namorada se chama Ana)"><button class="rbtn" data-act="memsave" title="Guardar">＋</button></div></div>`;
}
function memCardHTML() {
  const m = (S.memories || []).find((x) => x.id === memSel); if (!m) { memSel = null; return ''; }
  const c = MemGraph.catOf(m.text), w = MemGraph.words(m.text);
  const rel = (S.memories || []).filter((x) => x.id !== m.id && MemGraph.words(x.text).some((y) => w.includes(y))).slice(0, 3);
  return `<div class="memcard"><div class="mc1"><span class="tagc" style="background:${c[3]}">${c[1]} ${c[2]}</span><b>${esc(m.text)}</b></div>
    ${rel.length ? `<div class="rel">🔗 Ligada a: ${rel.map((x) => esc(x.text.length > 40 ? x.text.slice(0, 39) + '…' : x.text)).join(' · ')}</div>` : ''}
    <div class="mb"><span class="rel" style="flex:1">Guardada em ${new Date(m.at).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}</span><button data-memstar="${m.id}">${m.star ? '★ Importante' : '☆ Marcar importante'}</button><button data-memdel="${m.id}">🗑 Esquecer</button><button data-memclose="1">✕</button></div></div>`;
}
function mountMem() {
  const ph = main.querySelector('#memcv'); if (!ph || !window.MemGraph) return;
  if (!memCanvas) { memCanvas = document.createElement('canvas'); memCanvas.id = 'memcv'; memG = MemGraph.create(memCanvas, { onPick: (n) => { if (n.kind === 'mem') { memSel = n.id; renderMain(); } } }); }
  ph.replaceWith(memCanvas); requestAnimationFrame(() => { memG.resize(); memG.set(S.memories || [], S.settings.userName || 'Você'); memG.search(memQ); memG.select(memSel); });
}
document.addEventListener('input', (e) => { if (e.target.id === 'memq') { memQ = e.target.value; if (memG) memG.search(memQ); } });
document.addEventListener('keydown', (e) => { if (e.target.id === 'memnew' && e.key === 'Enter') { const b = document.querySelector('[data-act="memsave"]'); if (b) b.click(); } });
/* cérebro trabalhando: mini mapa no entalho quando o Furana procura algo na memória */
let MEMFX = null, mfxCanvas = null, mfxG = null;
function memfxTxt() {
  const f = MEMFX.found, hit = f && MEMFX.texts[0], n = (S.memories || []).length;
  const title = MEMFX.saved ? (f ? '🧠 Guardei na memória' : '🧠 Guardando…') : f ? (hit ? '💡 Lembrei!' : '🔎 Conferindo o que eu sei…') : `🧠 Procurando em ${n} memória${n === 1 ? '' : 's'}…`;
  const sub = f ? (hit || 'Ligando as ideias') : '“' + MEMFX.q + '”';
  return { f, title, sub };
}
function memfxHTML() { const { f, title, sub } = memfxTxt(); return `<span class="live memfx${f ? ' found' : ''}"><span class="mfc"><i id="mfxph"></i><span class="scan"></span></span><span class="mft"><small>MEMÓRIA INTELIGENTE</small><b>${title}</b><span>${esc(sub)}</span></span></span>`; }
// o mesmo cérebro dentro da Conversa (entalho aberto)
function memfxCardHTML() { const { f, title, sub } = memfxTxt(); return `<div class="m k memcard${f ? ' found' : ''}"><div class="mfc"><i id="mfxph"></i><span class="scan"></span></div><div class="mft"><small>MEMÓRIA INTELIGENTE</small><b>${title}</b><span>${esc(sub)}</span>${f && MEMFX.texts.length > 1 ? `<span class="more">+ ${MEMFX.texts.length - 1} lembrança${MEMFX.texts.length > 2 ? 's' : ''} ligada${MEMFX.texts.length > 2 ? 's' : ''}</span>` : ''}</div></div>`; }
function mountMemfx() {
  const ph = document.getElementById('mfxph'); if (!ph || !window.MemGraph) return;
  if (!mfxCanvas) { mfxCanvas = document.createElement('canvas'); mfxG = MemGraph.create(mfxCanvas, { interactive: false, labels: false, mini: true }); }
  ph.replaceWith(mfxCanvas); requestAnimationFrame(() => { mfxG.resize(); mfxG.set(S.memories || [], ''); mfxG.scan(!MEMFX || !MEMFX.found); mfxG.glow(MEMFX && MEMFX.found ? MEMFX.hits : []); });
}
function startMemfx(o) {
  if (!(S.memories || []).length) return;
  if (open && view !== 'chat') return; // aberto em outra tela: não atrapalha
  MEMFX = { saved: !!o.saved, q: String(o.q || '').slice(0, 60), hits: o.hits || [], texts: (o.hits || []).map((id) => ((S.memories || []).find((m) => m.id === id) || {}).text).filter(Boolean), found: false, at: Date.now(), minUntil: Date.now() + 1800, inChat: open };
  if (!open) shape.classList.add('memfx'); setMood('think'); memfxPaint();
  setTimeout(() => { if (!MEMFX) return; MEMFX.found = true; setMood(MEMFX.texts.length ? 'surprised' : 'think', 1200); memfxPaint(); }, 1100);
  clearTimeout(startMemfx.t); startMemfx.t = setTimeout(endMemfx, 3600);
}
function memfxPaint() { if (open) { if (view === 'chat') { renderMain(); mountMemfx(); } } else renderPill(); }
function endMemfx() { if (!MEMFX) return; MEMFX = null; shape.classList.remove('memfx'); if (open) { if (view === 'chat') renderMain(); } else renderPill(); }
/* ---------- Verificar o PC: o Furana examina tudo com animação e mostra o que deixa lento ---------- */
// fecha um programa: pede com jeito; se ele não fechar em alguns segundos, mostra "Forçar"
function pcKillBtn(name, txt, label) {
  const st = PCS.closed[name];
  if (st === 'wait') return '<span class="ok">Fechando…</span>';
  if (st === 'done') return '<span class="ok">Fechado ✓</span>';
  if (st === 'stuck') return `<button class="sb" data-pckillf="${esc(name)}" title="Ele não quis fechar. Forçar fecha na hora (o que não foi salvo nele se perde).">⚡ Forçar</button>`;
  return `<button class="sb" data-pckill="${esc(name)}"${label ? ` title="Fechar ${esc(label)}"` : ''}>${txt}</button>`;
}
async function pcKill(name, force) {
  PCS.closed[name] = 'wait'; renderMain();
  let r = null; try { r = await api.notchCmd('pckill', { name, force }); } catch { /* */ }
  PCS.closed[name] = r && r.ok ? 'done' : 'stuck';
  if (r && r.ok && PCS.res && PCS.res.issues) PCS.res.issues = PCS.res.issues.filter((i) => !(i.action && i.action.kind === 'kill' && i.action.name === name));
  renderMain();
}const PCS = { phase: 'idle', step: 0, pct: 0, res: null, files: [], fi: 0, freed: 0, closed: {}, t: null, ft: null, startedAt: 0 };
const SCAN_STEPS = [['🧠', 'Olhando a memória'], ['🔥', 'Vendo quem usa o processador'], ['🚀', 'Programas que abrem com o PC'], ['🗑️', 'Procurando arquivos temporários'], ['💽', 'Medindo o disco'], ['♻️', 'Conferindo a lixeira']];
const fmtB = (b) => b >= 1e9 ? (b / 1e9).toFixed(1).replace('.', ',') + ' GB' : b >= 1e6 ? Math.round(b / 1e6) + ' MB' : Math.max(1, Math.round((b || 0) / 1e3)) + ' KB';
async function startScan() {
  if (PCS.phase === 'scan' || PCS.phase === 'clean') return;
  Object.assign(PCS, { phase: 'scan', step: 0, pct: 0, res: null, fi: 0, closed: {}, startedAt: Date.now() });
  view = 'pcscan'; if (!open) doOpen(); renderSideOnly(); renderMain(); setMood('think');
  api.notchCmd('pcsample').then((f) => { PCS.files = (f && f.length ? f : ['cache_01.tmp', 'log.old', 'thumbcache.db']); });
  clearInterval(PCS.ft); PCS.ft = setInterval(() => { const el = document.querySelector('.scan .ticker'); if (el && PCS.files.length) { el.textContent = '📄 ' + PCS.files[PCS.fi++ % PCS.files.length]; } }, 110);
  clearInterval(PCS.t); PCS.t = setInterval(() => {
    const elapsed = Date.now() - PCS.startedAt; PCS.step = Math.min(SCAN_STEPS.length, Math.floor(elapsed / 1500));
    const target = PCS.res ? 100 : Math.min(94, (elapsed / 10500) * 100); PCS.pct += (target - PCS.pct) * 0.25;
    scanPaint();
    if (PCS.res && PCS.step >= SCAN_STEPS.length && PCS.pct > 99) finishScan();
  }, 120);
  const r = await api.notchCmd('pcscan'); PCS.res = r || { score: 0, issues: [], heavy: [], temp: { bytes: 0 }, error: true };
}
function scanPaint() {
  const s = document.querySelector('.scan'); if (!s) return;
  const p = s.querySelector('.pct'); if (p) p.textContent = Math.round(PCS.pct) + '%';
  const bar = s.querySelector('.sbar i'); if (bar) bar.style.width = PCS.pct + '%';
  s.querySelectorAll('.steps li').forEach((li, i) => { li.className = i < PCS.step ? 'done' : i === PCS.step ? 'now' : ''; });
}
function finishScan() {
  clearInterval(PCS.t); clearInterval(PCS.ft); PCS.phase = 'done'; const sc = PCS.res.score || 0;
  setMood(sc >= 80 ? 'happy' : sc >= 55 ? 'think' : 'surprised', 3000); if (view === 'pcscan') renderMain();
}
async function doClean(recycle) {
  if (PCS.phase === 'clean') return; PCS.phase = 'clean'; PCS.fi = 0; renderMain(); setMood('success');
  clearInterval(PCS.ft); PCS.ft = setInterval(() => { const el = document.querySelector('.scan .ticker'); if (el && PCS.files.length) el.textContent = '🧹 ' + PCS.files[PCS.fi++ % PCS.files.length]; }, 90);
  const t0 = Date.now(); const r = await api.notchCmd('pcclean', { recycle }) || { bytes: 0 };
  await new Promise((ok) => setTimeout(ok, Math.max(0, 2600 - (Date.now() - t0)))); // dá tempo de ver a faxina
  clearInterval(PCS.ft); PCS.freed = (r.bytes || 0) + (recycle && PCS.res ? PCS.res.recycle || 0 : 0); PCS.phase = 'cleaned';
  if (PCS.res) { PCS.res.issues = PCS.res.issues.filter((i) => !(i.action && (i.action.kind === 'clean' || (recycle && i.action.kind === 'recycle')))); PCS.res.score = Math.min(100, PCS.res.score + 10); PCS.res.temp.bytes = 0; }
  setMood('love', 3000); renderMain();
}
function scanRing(score) {
  const c = score >= 80 ? 'var(--acc)' : score >= 55 ? '#FFD25A' : '#FF5A4F', r = 34, L = 2 * Math.PI * r;
  return `<svg viewBox="0 0 80 80" class="ring"><circle cx="40" cy="40" r="${r}" stroke="rgba(255,255,255,.1)"/><circle cx="40" cy="40" r="${r}" stroke="${c}" stroke-dasharray="${L}" stroke-dashoffset="${L * (1 - score / 100)}" transform="rotate(-90 40 40)"/></svg><b style="color:${c}">${score}</b>`;
}
function vPcScan() {
  if (PCS.phase === 'idle') return `<div class="scan idle"><div class="scanl"><div class="radar">${bot(96, 'happy')}</div></div><div class="scanr"><h1>Verificar meu PC</h1><div class="sub">Eu olho a memória, o processador, os programas que abrem junto com o PC e os arquivos temporários, e te digo o que está deixando ele lento.</div><button class="scanbtn" data-act="pcscan">🔍 Começar a verificação</button></div></div>`;
  if (PCS.phase === 'scan' || PCS.phase === 'clean') {
    const cl = PCS.phase === 'clean';
    return `<div class="scan ${cl ? 'cleaning' : 'running'}"><div class="scanl"><div class="radar"><i class="sweep"></i>${bot(96, cl ? 'success' : 'think')}<span class="lens">${cl ? '🧹' : '🔍'}</span></div><b class="pct">${cl ? '' : Math.round(PCS.pct) + '%'}</b></div>
      <div class="scanr"><h1>${cl ? 'Fazendo a faxina…' : 'Verificando seu PC…'}</h1>
      ${cl ? '<div class="sub">Apagando os arquivos temporários com mais de 1 dia. Os que estão em uso eu deixo.</div>' : `<ul class="steps">${SCAN_STEPS.map(([i, l], k) => `<li class="${k < PCS.step ? 'done' : k === PCS.step ? 'now' : ''}"><span class="si">${i}</span>${l}</li>`).join('')}</ul>`}
      <div class="ticker">📄 …</div>${cl ? '' : '<div class="sbar"><i style="width:' + PCS.pct + '%"></i></div>'}</div></div>`;
  }
  const r = PCS.res || {}; const sc = r.score || 0;
  const verdict = sc >= 80 ? 'Seu PC está ótimo! 💚' : sc >= 55 ? 'Dá para deixar mais rápido' : 'Seu PC está sofrendo 😵';
  const act = (a) => !a ? '' : a.kind === 'clean' ? `<button class="sb pri" data-act="pcclean">🧹 Limpar ${fmtB(r.temp ? r.temp.bytes : 0)}</button>` : a.kind === 'recycle' ? `<button class="sb" data-act="pcrecycle">♻️ Esvaziar</button>` : a.kind === 'kill' ? pcKillBtn(a.name, '✕ Fechar') : a.kind === 'startup' ? `<button class="sb" data-pcopen="startup">Escolher</button>` : a.kind === 'storage' ? `<button class="sb" data-pcopen="storage">Abrir</button>` : '';
  return `<div class="scanres">
    ${PCS.phase === 'cleaned' ? `<div class="freed">${bot(40, 'love')}<div><b>Prontinho! Liberei ${fmtB(PCS.freed)} 🎉</b><span>Seu PC ficou mais leve.</span></div></div>` : ''}
    <div class="shead"><div class="score">${scanRing(sc)}</div><div class="sv"><h1>${r.error ? 'Não consegui verificar tudo' : verdict}</h1><div class="chips"><span>🧠 Memória ${r.memPct ?? '—'}%</span>${r.cpu != null ? `<span>🔥 CPU ${r.cpu}%</span>` : ''}${r.disk ? `<span>💽 ${fmtB(r.disk.free)} livres</span>` : ''}<span>🗑️ ${fmtB(r.temp ? r.temp.bytes : 0)} de lixo</span></div></div>
      <button class="sb" data-act="pcscan" title="Verificar de novo">↻</button></div>
    ${api.pcopt ? '<button class="scanbig" data-act="pcopt"><span class="st"><b>⚡ Otimizar tudo</b><small>Limpeza completa, inicialização, programas pesados, energia e memória</small></span><span class="go">›</span></button>' : ''}
    ${(r.issues || []).length ? `<div class="sect">O que eu achei</div>${r.issues.map((i) => `<div class="iss ${i.sev}"><span class="ii">${i.icon}</span><div class="it"><b>${esc(i.title)}</b><small>${esc(i.text)}</small></div>${act(i.action)}</div>`).join('')}` : '<div class="iss good"><span class="ii">✅</span><div class="it"><b>Nada de errado por aqui</b><small>Memória, processador e disco estão tranquilos.</small></div></div>'}
    ${(r.heavy || []).length ? `<div class="sect">Quem mais pesa agora</div>${r.heavy.slice(0, 5).map((h) => `<div class="hv"><span class="hn">${esc(h.label)}${h.count > 1 ? ` <small>×${h.count}</small>` : ''}</span><span class="hm">${fmtB(h.mem)}${h.cpu ? ' · ' + h.cpu + '% CPU' : ''}</span>${pcKillBtn(h.name, '✕', h.label)}</div>`).join('')}` : ''}
  </div>`;
}
function vPc() {
  const c = sys ? sys.cpu : 0, m = sys ? sys.mem : 0;
  return `<h1>Meu PC</h1><div class="sub">${sys ? `Disco C: ${sys.diskFree} GB livres · ligado há ${sys.uptime}` : 'Atalhos rápidos'}</div>
    <button class="scanbig" data-act="${api.pcopt ? 'pcopt' : 'pcscan'}"><span class="sk">${bot(34, 'cool')}</span><span class="st"><b>🔍 Verificar meu PC</b><small>Vejo o que está deixando lento e te mostro as otimizações</small></span><span class="go">›</span></button>
    <div class="row"><div class="t">CPU <small>${c}%</small><div class="bar"><i style="width:${c}%"></i></div></div><div class="t">Memória <small>${m}%</small><div class="bar"><i style="width:${m}%;background:#4DA3FF"></i></div></div></div>
    <div class="grid" style="margin-top:6px">
      <button class="qa" data-pc="desktop"><span>🖥️</span>Área de trabalho</button><button class="qa" data-pc="snip"><span>✂️</span>Captura</button>
      <button class="qa" data-pc="explorer"><span>📁</span>Arquivos</button><button class="qa" data-pc="calc"><span>🧮</span>Calculadora</button>
      <button class="qa" data-ask="organiza minha área de trabalho"><span>🧹</span>Organizar</button><button class="qa" data-pc="tasks"><span>✅</span>Tarefas</button>
      <button class="qa" data-act="claude-open"><span>✨</span>Claude Code</button><button class="qa" data-pc="lock"><span>🔒</span>Bloquear</button>
    </div>`;
}
/* ---------- Gravar tela (tipo o do Mac): tela toda ou uma área. Por enquanto só aparece para o dono (recorder.js) ---------- */
var REC = { ok: false, on: false, at: 0, saved: '', savedAt: 0, err: '', list: [], busy: false, opt: { mic: false, sys: true, hide: false, fps: 30, res: 'orig', cam: false, camShape: 'circle', camPos: 'br', camSize: 'm', fmt: 'mp4' } };
try { Object.assign(REC.opt, JSON.parse(localStorage.getItem('kobiRecOpt') || '{}')); } catch { /* */ }
IC.rec = ciIcon('rec', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="12" cy="12" r="3.2" fill="currentColor" stroke="none"/></svg>');
(function recCss() { const s = document.createElement('style'); s.textContent = `@keyframes recblink{50%{opacity:.25}}.live.rec{gap:7px;align-items:center;color:#fff;cursor:pointer}.live.rec .rd{width:9px;height:9px;border-radius:50%;background:#ff3b30;animation:recblink 1.2s infinite;flex:none}.live.rec .stp{width:22px;height:22px;border-radius:7px;border:0;background:#ffffff1f;color:#fff;cursor:pointer;display:grid;place-items:center;flex:none}.live.rec .stp i{width:8px;height:8px;border-radius:2px;background:#fff;display:block}.live.rec .wt{font-variant-numeric:tabular-nums}.recopt{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0 4px}.recopt .chip.on{background:var(--acc);color:#0b0c10}.recg{display:grid;grid-template-columns:1fr 1fr;gap:8px 12px;margin:8px 0 2px}.recrow small{display:block;font-size:10.5px;color:var(--dim);margin:0 0 4px 2px;letter-spacing:.02em}.recseg{display:flex;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.08);border-radius:11px;padding:3px;gap:2px}.recseg button{flex:1;padding:6px 4px;border-radius:8px;font-size:11.5px;font-weight:700;color:var(--dim);white-space:nowrap}.recseg button.on{background:var(--acc);color:#0b0c10}.recseg button:not(.on):hover{color:#fff;background:rgba(255,255,255,.06)}`; document.head.appendChild(s); })();
const recClock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
// tempo gravado de verdade (sem contar as pausas)
const recElapsed = () => Date.now() - REC.at - (REC.pausedMs || 0) - (REC.paused && REC.pauseAt ? Date.now() - REC.pauseAt : 0);
// Gravando com o entalho fechado: só a bolinha vermelha. Passou o mouse: aparece o tempo e os botões
// (pausar, mutar o microfone, cancelar, parar). Segurar o entalho por um tempinho abre a tela inteira.
function recLive() {
  if (REC.on) {
    const hov = shape.classList.contains('hov') && !open;
    const dot = `<span class="rd${REC.paused ? ' pz' : ''}"></span>`;
    if (!hov) return `<span class="live rec" title="Gravando · passe o mouse para ver os controles">${dot}${REC.paused ? '<span class="nm">Pausado</span>' : ''}</span>`;
    const mic = REC.mic ? `<button class="rb${REC.muted ? ' off' : ''}" data-act="recmute" title="${REC.muted ? 'Ligar o microfone' : 'Mutar o microfone'}">${REC.muted ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M9 9v2a3 3 0 0 0 5 2.2M15 10V5a3 3 0 0 0-6 0M5 11a7 7 0 0 0 11.5 5.3M19 11a7 7 0 0 1-.6 2.8M12 18v3M3 3l18 18"/></svg>' : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>'}</button>` : '';
    return `<span class="live rec on">${dot}<span class="wt" id="recT">${recClock(recElapsed())}</span>
      <button class="rb" data-act="recpause" title="${REC.paused ? 'Continuar' : 'Pausar'}">${REC.paused ? '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>' : '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6.5" y="5" width="4" height="14" rx="1.2"/><rect x="13.5" y="5" width="4" height="14" rx="1.2"/></svg>'}</button>${mic}
      <button class="rb" data-act="reccancel" title="Cancelar (apaga o vídeo)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M7 7l10 10M17 7L7 17"/></svg></button>
      <button class="stp" data-act="recstop" title="Parar e salvar"><i></i></button></span>`;
  }
  if (REC.canceled) return `<span class="live rec"><span>🗑️</span><span class="nm">Gravação descartada</span></span>`;
  if (REC.err) return `<span class="live rec" data-act="recview"><span>⚠️</span><span class="nm">${esc(REC.err.slice(0, 60))}</span></span>`;
  return `<span class="live rec" data-act="recplay" title="Abrir o vídeo"><span>✅</span><span class="nm">Gravação salva</span><span class="wt">abrir</span></span>`;
}
function recPillOn() { return !!REC && (REC.on || ((REC.saved || REC.err || REC.canceled) && Date.now() - REC.savedAt < (REC.canceled ? 3000 : 7000))); }
(function recCss3() { const s = document.createElement('style'); s.textContent = `.live.rec .rd.pz{background:#FFB020;animation:none}.live.rec.on{gap:6px}.live.rec .rb{width:24px;height:24px;border-radius:8px;border:0;background:#ffffff14;color:#fff;cursor:pointer;display:grid;place-items:center;flex:none;padding:0;transition:.12s}.live.rec .rb:hover{background:#ffffff2e}.live.rec .rb svg{width:13px;height:13px}.live.rec .rb.off{background:#ff3b3033;color:#ff6b61}.live.rec .stp{background:#ff3b30}.live.rec .stp:hover{filter:brightness(1.1)}#shape.recheld{transform:scale(.97);transition:transform .45s}`; document.head.appendChild(s); })();function vRec() {
  if (!REC.list.length && !REC.listAt) recLoad();
  const o = REC.opt, tg = (k, l) => `<button class="chip${o[k] ? ' on' : ''}" data-recopt="${k}">${o[k] ? '✓ ' : ''}${l}</button>`;
  const seg = (k, label, L) => `<div class="recrow"><small>${label}</small><div class="recseg">${L.map(([v, l]) => `<button class="${String(o[k]) === String(v) ? 'on' : ''}" data-recset="${k}" data-v="${v}">${l}</button>`).join('')}</div></div>`;
  const L = REC.list.map((f) => `<div class="row"><span style="font-size:20px">🎬</span><div class="t">${esc(f.name.replace(/\.(mp4|webm)$/i, ''))}<small>${fmtSize(f.size)}</small></div><button class="btn" data-recfile="${esc(f.name)}">Abrir</button><button class="btn" data-recdir="${esc(f.name)}" title="Mostrar na pasta">📁</button></div>`).join('');
  if (REC.on) return `<div class="rx-on${REC.paused ? ' pz' : ''}"><div class="rx-ring"><i></i></div><b id="recT2">${recClock(recElapsed())}</b><span>${REC.paused ? 'Pausado' : 'Gravando ' + (REC.mode === 'area' ? 'uma área' : 'a tela toda')}${REC.mic && REC.muted ? ' · microfone mudo' : ''}</span>
    <div class="rx-ctl"><button class="rx-cb" data-act="recpause">${REC.paused ? '▶ Continuar' : '⏸ Pausar'}</button>${REC.mic ? `<button class="rx-cb${REC.muted ? ' off' : ''}" data-act="recmute">${REC.muted ? '🔇 Ligar microfone' : '🎙️ Mutar'}</button>` : ''}<button class="rx-cb" data-act="reccancel">✕ Cancelar</button></div>
    <button class="rx-stop" data-act="recstop"><i></i>Parar e salvar</button></div>`;
  // layout tipo a barra do Mac: escolhe o modo, liga o que quer e aperta o botão vermelho
  const mode = o.mode === 'area' ? 'area' : 'full';
  const sw = (k, ic, l) => `<button class="rx-sw${o[k] ? ' on' : ''}" data-recopt="${k}"><span>${ic}</span>${l}</button>`;
  const recent = REC.list.slice(0, 4).map((f) => { const n = f.name.replace(/\.(mp4|webm)$/i, '').replace(/^Gravação de Tela /, ''); const [dt, hr] = n.split(' às '); return `<button class="rx-vid" data-recfile="${esc(f.name)}" title="${esc(f.name)}"><span class="pl">▶</span><b>${esc((hr || '').replace(/\.\d+$/, '').replace('.', ':'))}</b><small>${esc((dt || n).split('-').reverse().slice(0, 2).join('/'))} · ${fmtSize(f.size)}</small></button>`; }).join('');
  return `<div class="rx">
    <div class="rx-modes">
      <button class="rx-mode${mode === 'full' ? ' on' : ''}" data-recset="mode" data-v="full"><div class="ill"><i class="scr"></i></div><b>Tela toda</b><small>tudo que aparece no monitor</small></button>
      <button class="rx-mode${mode === 'area' ? ' on' : ''}" data-recset="mode" data-v="area"><div class="ill"><i class="scr"><i class="sel"></i></i></div><b>Uma área</b><small>você arrasta e escolhe</small></button>
    </div>
    <div class="rx-sws">${sw('mic', '🎙️', 'Microfone')}${api.isMac ? '' : sw('sys', '🔊', 'Som do PC')}${sw('cam', '📷', 'Webcam')}${sw('hide', '🙈', `Esconder ${esc(kname())}`)}</div>
    <button class="rx-go" data-recgo="${mode}"${REC.busy ? ' disabled' : ''}><i></i>${REC.busy ? 'Começando…' : mode === 'area' ? 'Escolher área e gravar' : 'Gravar a tela toda'}</button>
    <button class="rx-more" data-recopt="adv">${o.adv ? '▾' : '▸'} Qualidade e formato <small>${o.fps} FPS · ${o.res === 'orig' ? 'Original' : o.res + 'p'} · ${String(o.fmt).toUpperCase()}${o.cam ? ' · webcam' : ''}</small></button>
    ${o.adv ? `<div class="recg">
      ${seg('fps', 'Quadros por segundo', [[24, '24'], [30, '30'], [60, '60 FPS']])}
      ${seg('res', 'Resolução', [['orig', 'Original'], ['1080', '1080p'], ['720', '720p'], ['480', '480p']])}
      ${seg('fmt', 'Formato do arquivo', [['mp4', 'MP4'], ['webm', 'WebM']])}
      ${o.cam ? recPrevHTML(o) + seg('camShape', 'Formato da webcam', [['circle', '⬤ Círculo'], ['round', '▢ Arredondada'], ['square', '■ Quadrada']]) + seg('camPos', 'Posição da webcam', [['tl', '↖'], ['tr', '↗'], ['bl', '↙'], ['br', '↘']]) + seg('camSize', 'Tamanho da webcam', [['s', 'Pequena'], ['m', 'Média'], ['l', 'Grande']]) : ''}
    </div>` : ''}${(setTimeout(recPrevSync, 0), '')}
    <div class="rx-recent"><small>Últimas gravações</small><button data-recdir="">Abrir pasta ↗</button></div>
    ${recent ? `<div class="rx-vids">${recent}</div>` : '<div class="rx-empty">Nenhuma gravação ainda. O vídeo vai para Vídeos\\Furana.</div>'}
  </div>`;
}
// Prévia da webcam: uma telinha mostrando onde e como a câmera vai aparecer no vídeo (mesmas medidas do recorder.html)
function recPrevHTML(o) {
  const sz = { s: 18, m: 25, l: 34 }[o.camSize] || 25, sq = o.camShape !== 'round';
  const w = sq ? sz * 9 / 16 : sz, h = sz, m = 3.5; // % da largura / altura da tela (16:9)
  const rad = o.camShape === 'circle' ? '50%' : o.camShape === 'round' ? '16%' : '4%';
  const pos = `${/^t/.test(o.camPos) ? 'top' : 'bottom'}:${m}%;${/l$/.test(o.camPos) ? 'left' : 'right'}:${m * 9 / 16}%`;
  return `<div class="recprev"><small>Como a webcam vai aparecer no vídeo</small><div class="rp-scr"><i class="rp-bar"></i><div class="rp-cam" style="width:${w}%;height:${h}%;border-radius:${rad};${pos}"><video id="recPrevV" autoplay muted playsinline></video><span id="recPrevMsg">📷</span></div></div></div>`;
}
// redesenha a tela de gravar sem pular de volta pro topo (guarda a rolagem de todos os blocos roláveis)
function recRender() {
  const rx = document.querySelector('.rx'), up = [];
  for (let el = rx && rx.parentElement; el; el = el.parentElement) up.push([el, el.scrollTop]);
  const top = rx ? rx.scrollTop : 0;
  renderMain();
  up.forEach(([el, t]) => { if (el.isConnected) el.scrollTop = t; });
  const rx2 = document.querySelector('.rx'); if (rx2) rx2.scrollTop = top;
}
let recPrevStream = null, recPrevBusy = false;
function recPrevStop() { if (recPrevStream) { recPrevStream.getTracks().forEach((t) => t.stop()); recPrevStream = null; } }
async function recPrevSync() {
  const v = document.getElementById('recPrevV');
  if (!v || REC.on || REC.busy) return recPrevStop();
  if (!recPrevStream && !recPrevBusy) {
    recPrevBusy = true;
    try { recPrevStream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 360 }, audio: false }); } catch (e) { const m = document.getElementById('recPrevMsg'); if (m) m.textContent = 'Webcam não encontrada'; }
    recPrevBusy = false;
  }
  const v2 = document.getElementById('recPrevV');
  if (!v2) return recPrevStop();
  if (recPrevStream && v2.srcObject !== recPrevStream) { v2.srcObject = recPrevStream; const m = document.getElementById('recPrevMsg'); if (m) m.style.display = 'none'; }
}
setInterval(() => { if (recPrevStream && !document.getElementById('recPrevV')) recPrevStop(); }, 1500);
(function recPrevCss() { const s = document.createElement('style'); s.textContent = `.recprev{grid-column:1/-1}.recprev small{display:block;font-size:10.5px;color:var(--dim);margin:0 0 4px 2px}.rp-scr{position:relative;width:100%;max-width:340px;aspect-ratio:16/9;border-radius:12px;overflow:hidden;background:linear-gradient(135deg,#3b2a7a,#7a3fb0 55%,#c0508a);border:1px solid rgba(255,255,255,.12)}.rp-bar{position:absolute;left:0;right:0;top:0;height:7%;background:rgba(0,0,0,.35)}.rp-cam{position:absolute;overflow:hidden;background:#111;border:2px solid rgba(255,255,255,.85);box-shadow:0 4px 14px rgba(0,0,0,.45);display:grid;place-items:center;transition:all .2s}.rp-cam video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:scaleX(-1)}.rp-cam span{position:relative;font-size:10px;color:#ccc;text-align:center;padding:2px}`; document.head.appendChild(s); })();
(function recCss2() { const s = document.createElement('style'); s.textContent = `
.rx{display:flex;flex-direction:column;gap:10px;overflow-y:auto;max-height:100%;padding-right:2px}
.rx-modes{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.rx-mode{display:flex;flex-direction:column;align-items:center;gap:3px;padding:12px 8px 10px;border-radius:16px;background:rgba(255,255,255,.05);border:1.5px solid rgba(255,255,255,.08);color:#fff;cursor:pointer;transition:.15s}
.rx-mode:hover{background:rgba(255,255,255,.08)}
.rx-mode.on{border-color:var(--acc);background:color-mix(in srgb,var(--acc) 12%,transparent)}
.rx-mode b{font-size:13.5px}.rx-mode small{font-size:10.5px;color:var(--dim)}
.rx-mode .ill{width:86px;height:52px;display:grid;place-items:center;margin-bottom:4px}
.rx-mode .scr{position:relative;display:block;width:78px;height:46px;border-radius:7px;background:linear-gradient(135deg,#2b3a67,#6a3fb5 60%,#b0407a);box-shadow:0 0 0 2px #ffffff30}
.rx-mode.on .scr{box-shadow:0 0 0 2px var(--acc)}
.rx-mode .sel{position:absolute;left:18px;top:10px;width:40px;height:24px;border:1.5px dashed #fff;border-radius:3px;background:#ffffff26;box-shadow:0 0 0 999px #0006}
.rx-mode .scr:has(.sel){overflow:hidden}
.rx-sws{display:grid;grid-template-columns:repeat(auto-fit,minmax(0,1fr));gap:6px}
.rx-sw{display:flex;flex-direction:column;align-items:center;gap:3px;padding:8px 4px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07);color:var(--dim);font-size:10.5px;font-weight:600;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rx-sw span{font-size:17px;filter:grayscale(1);opacity:.55}
.rx-sw.on{color:#fff;border-color:color-mix(in srgb,var(--acc) 60%,transparent);background:color-mix(in srgb,var(--acc) 10%,transparent)}
.rx-sw.on span{filter:none;opacity:1}
.rx-go{display:flex;align-items:center;justify-content:center;gap:10px;padding:13px;border-radius:999px;border:0;background:#ff3b30;color:#fff;font-size:14.5px;font-weight:800;cursor:pointer;box-shadow:0 6px 20px #ff3b3055;transition:.15s}
.rx-go:hover{filter:brightness(1.08);transform:translateY(-1px)}.rx-go:disabled{opacity:.6}
.rx-go i{width:14px;height:14px;border-radius:50%;background:#fff;box-shadow:0 0 0 3px #ffffff55}
.rx-more{display:flex;align-items:baseline;gap:8px;background:none;border:0;color:#fff;font-size:12px;font-weight:700;cursor:pointer;padding:2px}
.rx-more small{color:var(--dim);font-weight:500;font-size:11px}
.rx-recent{display:flex;justify-content:space-between;align-items:center;margin-top:2px}
.rx-recent small{font-size:10.5px;color:var(--dim);letter-spacing:.04em;text-transform:uppercase}
.rx-recent button{background:none;border:0;color:var(--acc);font-size:11.5px;font-weight:700;cursor:pointer}
.rx-vids{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
.rx-vid{position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:1px;padding:34px 8px 7px;border-radius:11px;border:1px solid rgba(255,255,255,.08);background:linear-gradient(160deg,#1e2433,#141821);color:#fff;cursor:pointer;text-align:left;overflow:hidden}
.rx-vid:hover{border-color:var(--acc)}
.rx-vid .pl{position:absolute;top:7px;left:8px;width:22px;height:22px;border-radius:50%;background:#ffffff1c;display:grid;place-items:center;font-size:9px}
.rx-vid b{font-size:12.5px}.rx-vid small{font-size:9.5px;color:var(--dim);white-space:nowrap}
.rx-empty{font-size:11.5px;color:var(--dim);padding:6px 2px}
.rx-on{display:flex;flex-direction:column;align-items:center;gap:8px;padding:18px 0}
.rx-ring{width:74px;height:74px;border-radius:50%;display:grid;place-items:center;background:#ff3b3022;animation:recblink 1.6s infinite}
.rx-ring i{width:30px;height:30px;border-radius:50%;background:#ff3b30;display:block;box-shadow:0 0 24px #ff3b30}
.rx-on b{font-size:34px;font-variant-numeric:tabular-nums;letter-spacing:.02em}.rx-on span{color:var(--dim);font-size:12.5px}
.rx-stop{display:flex;align-items:center;gap:9px;margin-top:6px;padding:11px 22px;border-radius:999px;border:0;background:#fff;color:#111;font-weight:800;font-size:13.5px;cursor:pointer}
.rx-stop i{width:11px;height:11px;border-radius:2px;background:#ff3b30;display:block}
.rx-on.pz .rx-ring{animation:none;background:#FFB02022}.rx-on.pz .rx-ring i{background:#FFB020;box-shadow:0 0 24px #FFB020}
.rx-ctl{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}
.rx-cb{padding:8px 14px;border-radius:999px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.06);color:#fff;font-weight:700;font-size:12.5px;cursor:pointer}
.rx-cb:hover{background:rgba(255,255,255,.12)}.rx-cb.off{color:#ff6b61;border-color:#ff3b3055}`; document.head.appendChild(s); })();
async function recLoad() { REC.listAt = Date.now(); REC.list = await api.recList().catch(() => []); if (open && view === 'rec') renderMain(); }
async function recGo(mode) {
  if (REC.busy || REC.on) return; REC.busy = true; REC.err = '';
  doClose(true); setAccept(false); // fecha o entalho antes (para não aparecer aberto no começo do vídeo)
  await new Promise((r) => setTimeout(r, 350));
  const o = REC.opt;
  recPrevStop(); // solta a câmera da prévia para o gravador usar
  const r = await api.recStart({ mode, mic: o.mic, sys: o.sys, hideKobi: o.hide, fps: Number(o.fps) || 30, res: o.res, fmt: o.fmt, cam: o.cam ? { shape: o.camShape, pos: o.camPos, size: o.camSize } : null }).catch((e) => ({ ok: false, error: String(e) }));
  REC.busy = false;
  if (r && r.ok) { REC.on = true; REC.at = r.at || Date.now(); REC.mode = mode; setMood('happy', 1500); }
  else if (r && !r.cancel) { REC.err = (r && r.error) || 'Não consegui gravar.'; REC.savedAt = Date.now(); setTimeout(renderPill, 7100); }
  renderPill();
}
function recUpdate(x) {
  if (x.on) { REC.on = true; REC.canceled = false; REC.at = x.at || REC.at || Date.now(); if (x.mode) REC.mode = x.mode; for (const k of ['paused', 'pausedMs', 'pauseAt', 'mic', 'muted']) if (k in x) REC[k] = x[k]; }
  else if (x.canceled) { REC.on = false; REC.paused = false; REC.saved = ''; REC.err = ''; REC.canceled = true; REC.savedAt = Date.now(); setTimeout(renderPill, 3100); }
  else { REC.on = false; REC.paused = false; REC.canceled = false; REC.saved = x.saved || ''; REC.err = x.saved ? '' : (x.error || ''); REC.savedAt = Date.now(); REC.listAt = 0; if (REC.saved) setMood('success', 2000); setTimeout(renderPill, 7100); if (open && view === 'rec') recLoad(); }
  renderPill(); if (open && view === 'rec') renderMain();
}
setInterval(() => { if (!REC.on) return; const t = recClock(recElapsed()); for (const id of ['recT', 'recT2']) { const el = document.getElementById(id); if (el) el.textContent = t; } }, 500);
api.recCan && api.recCan().then((ok) => { REC.ok = !!ok; if (ok) { api.recState().then((s) => { if (s && s.on) recUpdate(s); }); if (S) render(); } }).catch(() => {});
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act^="rec"], [data-recgo], [data-recopt], [data-recset], [data-recfile], [data-recdir]'); if (!b) return; const d = b.dataset;
  if (d.recset) { const v = d.v; REC.opt[d.recset] = /^\d+$/.test(v) && d.recset === 'fps' ? Number(v) : v; try { localStorage.setItem('kobiRecOpt', JSON.stringify(REC.opt)); } catch { /* */ } recRender(); return; }
  if (d.act === 'recstop') { e.stopPropagation(); api.recStop(); return; }
  if (d.act === 'recpause') { e.stopPropagation(); api.recPause && api.recPause(!REC.paused).then((s) => s && recUpdate(s)); return; }
  if (d.act === 'recmute') { e.stopPropagation(); api.recMute && api.recMute(!REC.muted).then((s) => s && recUpdate(s)); return; }
  if (d.act === 'reccancel') { e.stopPropagation(); api.recCancel && api.recCancel(); return; }
  if (d.act === 'recplay') { e.stopPropagation(); if (REC.saved) api.recOpen(REC.saved.split(/[\\/]/).pop()); REC.savedAt = 0; renderPill(); return; }
  if (d.act === 'recview') { e.stopPropagation(); REC.savedAt = 0; view = 'rec'; doOpen(); return; }
  if (d.recgo) { recGo(d.recgo); return; }
  if (d.recopt) { REC.opt[d.recopt] = !REC.opt[d.recopt]; try { localStorage.setItem('kobiRecOpt', JSON.stringify(REC.opt)); } catch { /* */ } recRender(); return; }
  if (d.recfile) { api.recOpen(d.recfile); return; }
  if (d.recdir != null) { api.recOpen(d.recdir, true); return; }
}, true);
/* ---------- Inventário da Loja do Furana: presentes que chegam ("Você ganhou!") e o que o Furana veste. Só o dono por enquanto (inventory.js) ---------- */
var INV = { ok: false, owned: [], equip: {}, gifts: [], arrivedAt: 0, reveal: null, opening: '', slot: 'tudo' };
IC.inv = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3.5" y="9" width="17" height="11.5" rx="2"/><path d="M2.5 9h19M12 9v11.5M12 9c-2-4-6.5-4-6.5-1.5S9.5 9 12 9zm0 0c2-4 6.5-4 6.5-1.5S14.5 9 12 9z"/></svg>';
(function invCss() { const s = document.createElement('style'); s.textContent = `
.lj-twinkle{animation:ljTw 1.8s infinite;transform-box:fill-box;transform-origin:center}@keyframes ljTw{50%{opacity:.2;transform:scale(.6)}}
.lj-float{animation:ljFl 3s infinite ease-in;transform-box:fill-box}@keyframes ljFl{0%{opacity:0;transform:translateY(4px)}30%{opacity:1}100%{opacity:0;transform:translateY(-10px)}}
.lj-fall{animation:ljFa 3.2s infinite linear;transform-box:fill-box;transform-origin:center}@keyframes ljFa{0%{opacity:0}15%{opacity:1}100%{opacity:0;transform:translateY(34px) rotate(160deg)}}
.lj-pulse{animation:ljPu 1.6s infinite}@keyframes ljPu{50%{opacity:.45}}
.lj-prop{animation:ljPr .35s infinite linear;transform-box:fill-box;transform-origin:center}@keyframes ljPr{50%{transform:scaleX(-1)}}
.lj-flick{animation:ljFk .5s infinite alternate;transform-box:fill-box;transform-origin:50% 100%}@keyframes ljFk{to{transform:scaleY(1.15) skewX(-4deg)}}
.lj-scan{animation:ljSc 1.6s infinite ease-in-out}@keyframes ljSc{50%{transform:translateY(7px)}}
.lj-orbit{animation:ljOr 6s infinite linear;transform-origin:20px 19px}@keyframes ljOr{to{transform:rotate(360deg)}}
.lj-breath{animation:ljBr 2.6s infinite ease-in-out;transform-box:fill-box;transform-origin:center}@keyframes ljBr{50%{transform:scale(1.05);opacity:.6}}
.lj-zap{animation:ljZp 1.4s infinite steps(1)}@keyframes ljZp{0%,40%{opacity:1}20%,60%,100%{opacity:0}}
.lj-holo{animation:ljHo 3s infinite ease-in-out}@keyframes ljHo{0%{transform:translateX(0)}60%,100%{transform:translateX(60px)}}
.lj-burst{animation:ljBu 1.8s infinite ease-out;transform-box:fill-box;transform-origin:center}@keyframes ljBu{0%{transform:scale(.2);opacity:0}20%{opacity:1}70%{transform:scale(1.2);opacity:0}100%{opacity:0}}
.lj-flap{animation:ljFp 1.2s infinite ease-in-out;transform-box:fill-box;transform-origin:100% 70%}@keyframes ljFp{50%{transform:rotate(-12deg) scaleX(.9)}}
.lj-bob{animation:ljBo 1.6s infinite ease-in-out}@keyframes ljBo{50%{transform:translateY(-1.4px)}}
.lj-bounce{animation:ljBn .7s infinite ease-in-out}@keyframes ljBn{50%{transform:translateY(-2px)}}
.lj-rgb{animation:ljRgb 3s infinite linear}@keyframes ljRgb{to{filter:hue-rotate(360deg)}}
.live.inv{gap:7px;color:#fff;cursor:pointer}.live.inv .gi{font-size:15px;animation:ivb 1s infinite}@keyframes ivb{50%{transform:scale(1.2) rotate(-8deg)}}.live.inv .wt{color:var(--acc);font-weight:800}
.iv{display:flex;flex-direction:column;gap:10px;overflow-y:auto;max-height:100%;padding-right:2px}
.iv-gifts{display:flex;gap:10px;align-items:center;padding:12px 14px;border-radius:16px;background:linear-gradient(110deg,#3A1F5A,#1B1430);border:1px solid #6B4BB0}
.iv-gifts b{font-size:14px}.iv-gifts small{display:block;color:#C9B8F0;font-size:11px}.iv-gifts .sp{flex:1}
.iv-box{width:46px;height:46px;position:relative;flex:none;animation:ivw 2.4s infinite ease-in-out}
@keyframes ivw{0%,70%,100%{transform:rotate(0)}76%{transform:rotate(-8deg)}82%{transform:rotate(7deg)}88%{transform:rotate(-4deg)}}
.iv-box .bx{position:absolute;left:5px;right:5px;bottom:0;height:28px;border-radius:4px;background:linear-gradient(90deg,#FF4F7A,#C2335A)}
.iv-box .ld{position:absolute;left:1px;right:1px;top:10px;height:9px;border-radius:3px;background:linear-gradient(90deg,#C2335A,#FF4F7A);transition:transform .5s cubic-bezier(.3,1.6,.6,1),opacity .5s}
.iv-box .rb{position:absolute;left:50%;top:10px;bottom:0;width:6px;margin-left:-3px;background:#FFD25A}
.iv-box .bw{position:absolute;left:50%;top:1px;width:20px;height:11px;margin-left:-10px;border:3px solid #FFD25A;border-radius:50% 50% 30% 30%;transition:transform .5s,opacity .5s}
.iv-box.op{animation:ivs .6s}.iv-box.op .ld,.iv-box.op .bw{transform:translateY(-40px) rotate(-25deg);opacity:0}
@keyframes ivs{30%{transform:rotate(-10deg) scale(1.1)}60%{transform:rotate(10deg) scale(1.15)}}
.iv-top{display:flex;gap:14px;align-items:center}
.iv-stage{flex:none;width:150px;height:132px;padding-bottom:18px;border-radius:16px;display:grid;place-items:center;background:radial-gradient(circle at 50% 45%,#262C4A,#151826 75%);border:1px solid rgba(255,255,255,.08)}
.iv-slots{display:flex;flex-wrap:wrap;gap:6px;flex:1}
.iv-slot{font-size:11px;font-weight:700;padding:5px 9px;border-radius:999px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.08);color:var(--dim);cursor:pointer}
.iv-slot.on{background:var(--acc);color:#0b0c10;border-color:var(--acc)}
.iv-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px}
.iv-it{position:relative;border-radius:14px;padding:6px 6px 8px;background:rgba(255,255,255,.04);border:1.5px solid rgba(255,255,255,.07);display:flex;flex-direction:column;align-items:center;gap:2px;cursor:pointer;color:#fff;text-align:center}
.iv-it:hover{border-color:var(--rc)}.iv-it.eq{border-color:var(--acc);background:color-mix(in srgb,var(--acc) 10%,transparent)}
.iv-it .th{height:58px;margin-bottom:12px;display:grid;place-items:center}.iv-it b{font-size:10.5px;line-height:1.2}.iv-it small{font-size:9px;color:var(--rc);font-weight:800;text-transform:uppercase;letter-spacing:.04em}
.iv-it .ck{position:absolute;top:5px;right:6px;font-size:10px;background:var(--acc);color:#0b0c10;border-radius:999px;padding:0 5px;font-weight:800}
.iv-syncrow{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px}.iv-syncrow span{font-size:11px;color:var(--dim)}.iv-syncrow span.ok{color:var(--acc);font-weight:700}
.iv-sync{display:inline-flex;align-items:center;gap:6px;padding:7px 13px;border-radius:999px;border:1px solid color-mix(in srgb,var(--acc) 50%,transparent);background:color-mix(in srgb,var(--acc) 12%,transparent);color:#fff;font-weight:700;font-size:12px;cursor:pointer}
.iv-sync.loja{background:linear-gradient(90deg,var(--acc),#5AD8FF);color:#0b0c10;border-color:transparent}.iv-sync.loja:hover{filter:brightness(1.08)}
.iv-sync:hover{background:color-mix(in srgb,var(--acc) 22%,transparent)}.iv-sync:disabled{opacity:.7;cursor:default}
.iv-spin{width:11px;height:11px;border-radius:50%;border:2px solid #fff4;border-top-color:#fff;display:inline-block;animation:ivspin .7s linear infinite}
.iv-empty{color:var(--dim);font-size:12px;padding:14px 4px;text-align:center}
.iv-rev{position:relative;display:flex;flex-direction:column;align-items:center;gap:6px;padding:4px 0;overflow:hidden;min-height:100%}
.iv-rev .rays{position:absolute;left:50%;top:80px;width:320px;height:320px;margin:-160px 0 0 -160px;background:repeating-conic-gradient(#FFD25A22 0 10deg,transparent 10deg 20deg);border-radius:50%;animation:ivspin 12s linear infinite;-webkit-mask:radial-gradient(circle,#000 30%,transparent 70%)}
@keyframes ivspin{to{transform:rotate(360deg)}}
.iv-rev .rk{position:relative;margin:14px 0 22px;animation:ivpop .5s cubic-bezier(.3,1.6,.6,1)}@keyframes ivpop{from{transform:scale(.5);opacity:0}}
.iv-rev h1{position:relative;margin:0;font-size:24px}.iv-rev .its{position:relative;display:flex;gap:5px;flex-wrap:wrap;justify-content:center}
.iv-rev .its span{font-size:11px;font-weight:800;padding:3px 9px;border-radius:999px;border:1px solid var(--rc);background:rgba(0,0,0,.35)}
.iv-rev .bt{position:relative;display:flex;gap:8px;margin-top:6px}
.iv-cf{position:absolute;inset:0;pointer-events:none}.iv-cf i{position:absolute;top:-10px;width:6px;height:10px;border-radius:2px;animation:ivcf 1.6s ease-in forwards}@keyframes ivcf{to{transform:translateY(330px) rotate(540deg);opacity:0}}`; document.head.appendChild(s); })();
const invItem = (id) => (window.LOJA && LOJA.byId[id]) || null;
// kits e caixas viram as peças de dentro
const invPieces = (ids) => ids.flatMap((id) => { const i = invItem(id); return i && i.itens ? i.itens : [id]; }).filter((id, n, a) => invItem(id) && a.indexOf(id) === n);
const invThumb = (i, n) => (i.slot === 'emoji' ? `<span style="font-size:${Math.round(n / 2.6)}px">${i.emojis[0]}</span>` : LOJA.wear({ [i.slot]: i.id }, { base: { ...S.settings.kobi, accessory: 'none' }, size: n, mood: 'happy', uid: 'iv' + i.id + n }));
function invPillOn() { return !!(INV && INV.ok && INV.gifts.length && Date.now() - INV.arrivedAt < 12000); }
function invLive() { return `<span class="live inv" data-act="invgo" title="Abrir o presente"><span class="gi">🎁</span><span class="nm">Você ganhou!</span><span class="wt">abrir</span></span>`; }
function vInv() {
  if (!window.LOJA) return '<h1>Inventário</h1><div class="sub">Atualize o Furana para ver seus itens.</div>';
  const R = INV.reveal;
  if (R) {
    const its = R.map(invItem).filter(Boolean), eq = {}; invPieces(R).forEach((id) => { const i = invItem(id); if (i.slot !== 'emoji') eq[i.slot] = id; });
    const C = ['#A855F7', '#5AD8FF', '#FF4F7A', '#FFD25A', '#B77CFF'];
    return `<div class="iv-rev"><div class="rays"></div><div class="iv-cf">${Array.from({ length: 34 }, (_, n) => `<i style="left:${(n * 37) % 100}%;background:${C[n % 5]};animation-delay:${(n % 7) * 0.07}s;animation-duration:${1.1 + (n % 5) * 0.2}s"></i>`).join('')}</div>
      <div class="rk">${LOJA.wear(eq, { base: { ...S.settings.kobi, accessory: 'none' }, size: 130, mood: 'love', uid: 'ivrev' })}</div>
      <h1>Você ganhou!</h1><div class="its">${its.map((i) => `<span style="--rc:${LOJA.RAR[i.r].c}">${esc(i.nome)}</span>`).join('')}</div>
      <div class="sub" style="position:relative;margin:2px 0 0">Já está no seu inventário.</div>
      <div class="bt"><button class="btn" data-act="invlater">Depois</button><button class="btn pri" data-act="invwearall">Vestir agora</button></div></div>`;
  }
  const owned = invPieces(INV.owned).map(invItem).filter(Boolean);
  const slots = ['tudo', ...Object.keys(LOJA.SLOTS).filter((s) => owned.some((i) => i.slot === s))];
  const sel = slots.includes(INV.slot) ? INV.slot : 'tudo';
  const L = owned.filter((i) => sel === 'tudo' || i.slot === sel).sort((a, b) => Object.keys(LOJA.RAR).indexOf(b.r) - Object.keys(LOJA.RAR).indexOf(a.r));
  const g = INV.gifts;
  return `<div class="iv">
    ${g.length ? `<div class="iv-gifts"><div class="iv-box${INV.opening ? ' op' : ''}"><div class="bx"></div><div class="rb"></div><div class="ld"></div><div class="bw"></div></div><div class="sp"><b>${g.length > 1 ? g.length + ' presentes' : 'Um presente'} esperando você</b><small>Chegou da Loja do Furana</small></div><button class="btn pri" data-act="invopen">Abrir 🎁</button></div>` : ''}
    <div class="iv-top"><div class="iv-stage">${bot(104, 'happy')}</div><div style="flex:1;min-width:0"><h1 style="margin:0 0 2px">Inventário</h1><div class="sub" style="margin:0 0 8px">${owned.length} ${owned.length === 1 ? 'item' : 'itens'} · toque para vestir ou tirar</div>
      <div class="iv-slots">${slots.map((s) => `<button class="iv-slot${s === sel ? ' on' : ''}" data-invslot="${s}">${s === 'tudo' ? 'Tudo' : LOJA.SLOTS[s]}</button>`).join('')}${Object.keys(INV.equip).length ? '<button class="iv-slot" data-act="invoffall">Tirar tudo</button>' : ''}</div>
      <div class="iv-syncrow"><button class="iv-sync loja" data-act="invloja" title="Abre a Loja do Furana no navegador">🛍️ Abrir a Loja</button><button class="iv-sync" data-act="invsync"${INV.syncing ? ' disabled' : ''}>${INV.syncing ? '<i class="iv-spin"></i>Buscando…' : '🔄 Buscar minhas compras'}</button>${INV.syncMsg ? `<span class="${INV.syncOk ? 'ok' : ''}">${esc(INV.syncMsg)}</span>` : ''}</div></div></div>
    ${L.length ? `<div class="iv-grid">${L.map((i) => { const on = INV.equip[i.slot] === i.id; return `<button class="iv-it${on ? ' eq' : ''}" style="--rc:${LOJA.RAR[i.r].c}" data-invwear="${i.id}">${on ? '<span class="ck">✓</span>' : ''}<div class="th">${invThumb(i, 64)}</div><small>${LOJA.RAR[i.r].n}</small><b>${esc(i.nome)}</b></button>`; }).join('')}</div>`
      : `<div class="iv-empty">Você ainda não tem itens. Compre na Loja do Furana com o e-mail da sua licença e toque em "Buscar minhas compras" 🎁</div>`}
  </div>`;
}
function invUpdate(x) {
  const wasOk = INV.ok;
  for (const k of ['ok', 'owned', 'equip', 'gifts']) if (k in x) INV[k] = x[k];
  if (x.arrived) { INV.arrivedAt = Date.now(); setMood('love', 2500); setTimeout(renderPill, 12100); }
  renderKobis(); renderPill();
  if (wasOk !== INV.ok && S) render(); else if (open && view === 'inv') renderMain();
}
function invOpen() {
  const g = INV.gifts[0]; if (!g || INV.opening) return;
  INV.opening = g.id; if (open && view === 'inv') renderMain();
  setTimeout(() => {
    api.invOpen(g.id, invPieces(g.itens)).then((r) => { INV.opening = ''; if (r && r.ok) { INV.reveal = g.itens; setMood('love', 3000); } if (open && view === 'inv') renderMain(); });
  }, 650);
}
api.invGet && api.invGet().then((x) => x && invUpdate(x)).catch(() => {});
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act^="inv"], [data-invwear], [data-invslot]'); if (!b) return; const d = b.dataset;
  if (d.act === 'invgo') { e.stopPropagation(); INV.arrivedAt = 0; renderPill(); api.openPanel('kobi'); return; } // abre Configurações → Meu Furana (Inventário)
  if (d.act === 'invopen') { invOpen(); return; }
  if (d.act === 'invloja') { api.invLoja && api.invLoja(); INV.syncMsg = 'Abri a loja no navegador. Depois de comprar, toque em Buscar minhas compras.'; INV.syncOk = false; renderMain(); return; }
  if (d.act === 'invsync') { // só busca quando a pessoa pede
    if (INV.syncing) return; INV.syncing = true; INV.syncMsg = ''; renderMain();
    const fim = (r) => { INV.syncing = false; INV.syncOk = !!(r && r.novos); INV.syncMsg = !r ? 'Não consegui buscar agora.' : r.erro ? r.erro : r.novos ? (r.novos > 1 ? `Chegaram ${r.novos} presentes! 🎁` : 'Chegou um presente! 🎁') : r.cedo ? 'Acabei de buscar. Espere uns segundos.' : 'Nenhuma compra nova.'; if (r) invUpdate(r); else renderMain(); };
    api.invSync().then(fim, () => fim(null)); return;
  }
  if (d.act === 'invlater') { INV.reveal = null; renderMain(); return; }
  if (d.act === 'invwearall') { const m = {}; invPieces(INV.reveal || []).forEach((id) => { const i = invItem(id); if (i && i.slot !== 'emoji') m[i.slot] = id; }); INV.reveal = null; api.invEquipMany(m).then((x) => { invUpdate(x); setMood('happy', 2000); }); return; }
  if (d.act === 'invoffall') { Promise.all(Object.keys(INV.equip).map((s) => api.invEquip(s, null))).then(() => api.invGet()).then(invUpdate); return; }
  if (d.invslot) { INV.slot = d.invslot; renderMain(); return; }
  if (d.invwear) { const i = invItem(d.invwear); if (!i) return; api.invEquip(i.slot, INV.equip[i.slot] === i.id ? null : i.id).then(invUpdate); }
}, true);
// Conversa como num app de mensagens: cabeçalho em cima, mensagens no meio, barra de escrever embaixo
function vChat() {
  if (IA.voice) { IA.sel = IA.voice; return vIa(true); } // uma IA do PC está ativa: a Conversa vira o chat dela
  const L = chat.slice(-40);
  const hm2 = (d) => d ? new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
  return `<div class="chathead"><span data-kobi="30">${bot(30)}</span><div class="ct"><b>${esc(kname())}</b><small>${busy ? 'digitando…' : KVoice.mode === 'talk' ? 'ouvindo…' : 'online'}</small></div>${chatChips()}<button class="btn sm" data-act="clearchat">Limpar</button><button class="btn sm" data-act="openchat" title="Abrir grande">↗</button></div>
    <div class="convo chatbox" id="convo">${L.length ? L.map((m) => `<div class="m ${m.role === 'user' ? 'u' : 'k'}">${m.mem ? `<span class="memtag" title="${esc(m.mem.join(' • '))}">🧠 Da memória inteligente · ${esc(m.mem[0].length > 46 ? m.mem[0].slice(0, 45) + '…' : m.mem[0])}</span>` : ''}${esc(m.text)}${m.at ? `<em>${hm2(m.at)}</em>` : ''}</div>`).join('') + (MEMFX && MEMFX.inChat ? memfxCardHTML() : busy ? '<div class="m k dots"><i></i><i></i><i></i></div>' : '') : `<div class="hint">Ainda não conversamos hoje. Diga oi! 👋</div>`}</div>
    ${sayingHTML()}<div class="acts" id="acts" style="display:none"></div>
    <div class="ask chatask"><input id="ask" data-key="ask" placeholder="${esc(askHint || 'Mensagem')}" autocomplete="off">
      <button class="rbtn mic${KVoice.mode === 'talk' ? ' on' : ''}" data-act="mic" title="Falar">${IC.mic}</button>
      <button class="rbtn send" data-act="send" title="Enviar">${IC.send}</button></div>`;
}
function vReminders() {
  const now = Date.now(); const L = (S.reminders || []).slice().sort((a, b) => new Date(a.when) - new Date(b.when));
  const fut = L.filter((r) => new Date(r.when) > now), past = L.filter((r) => new Date(r.when) <= now).slice(-3);
  const fmtW = (d) => { d = new Date(d); const t = new Date(); const tm = new Date(t); tm.setDate(t.getDate() + 1); const day = d.toDateString() === t.toDateString() ? 'Hoje' : d.toDateString() === tm.toDateString() ? 'Amanhã' : d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }); return day + ' · ' + hm(d); };
  return `<h1>Lembretes</h1><div class="sub">${fut.length ? 'Eu te aviso na hora certa ⏰' : 'Nenhum lembrete. Diga "me lembra de… às…"'}</div>
    <div class="minif"><input id="rtext" data-key="rtext" placeholder="Lembrar de…"><input id="rtime" data-key="rtime" type="time" style="max-width:110px"><button class="btn pri" data-act="radd">Criar</button></div>
    <div class="chips">${[[10, '10 min'], [30, '30 min'], [60, '1 hora'], [180, '3 horas']].map(([m, l]) => `<button class="chip" data-rquick="${m}">${l}</button>`).join('')}</div>
    <div class="scroll">${fut.map((r) => `<div class="row"><span style="font-size:18px">${r.alarm ? '⏰' : '🔔'}</span><div class="t">${esc(r.text)}<small>${fmtW(r.when)}</small></div><button class="rb" data-rsnooze="${r.id}" title="Adiar 10 min">+10</button><button class="rb" data-rdel="${r.id}" title="Apagar">✕</button></div>`).join('') || '<div class="empty">Tudo tranquilo por aqui 🙂</div>'}
    ${past.length ? '<div class="sub" style="margin-top:8px">Já passaram</div>' + past.map((r) => `<div class="row" style="opacity:.55"><span>✓</span><div class="t">${esc(r.text)}<small>${fmtW(r.when)}</small></div><button class="rb" data-rdel="${r.id}">✕</button></div>`).join('') : ''}</div>`;
}
/* ---------- Inteligência Artificial: conversar com Claude Code, Codex, Gemini instalados no PC ---------- */
const IA = { list: null, sel: '', msgs: {}, busy: false };
// a resposta vem em markdown: mostra negrito, `código` e títulos sem os símbolos
const iaMd = (t) => esc(t).replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/`([^`\n]+)`/g, '<code style="background:#ffffff14;padding:0 4px;border-radius:4px">$1</code>').replace(/^#{1,4} (.+)$/gm, '<b>$1</b>');
function iaLoad(force) {
  // não achou nenhuma (a busca pode falhar com o PC ocupado): tenta de novo sozinho a cada 30 s
  if (IA.list && !force && !(IA.list.length && !IA.list.some((a) => a.found) && Date.now() - (IA.at || 0) > 30e3)) return;
  if (IA.loading) return; IA.loading = true; IA.list = IA.list || [];
  api.agentsDetect(true).catch(() => []).then((L) => { IA.loading = false; IA.at = Date.now(); IA.list = L || []; IA.checked = true; { const nf = IA.list.filter((a) => a.found).length; toastNotch(nf ? 'Achei ' + nf + ' IA' + (nf > 1 ? 's' : '') + ' no seu PC' : 'Não achei Claude Code, Codex nem Gemini no seu PC');
    // a pessoa clicou em Buscar e não achou nada: o aviso pequeno passava despercebido. Abre a tela das IAs, que explica como instalar
    if (force && !nf && open && view === 'chat') { IA.voice = null; view = 'ia'; } } const f = IA.list.find((a) => a.found); if (!IA.sel || !IA.list.some((a) => a.id === IA.sel && a.found)) IA.sel = f ? f.id : ''; if (open && (iaView() || view === 'chat')) renderMain(); }); }
// no topo da Conversa: Furana + as IAs achadas no PC (verdinhas). Tocar troca o chat para aquela IA
function chatChips() {
  iaLoad(); const L = (IA.list || []).filter((a) => a.found); const cur = IA.voice || 'kobi';
  const c = (id, name, color, ic) => `<button class="chip" data-chatai="${id}" style="display:inline-flex;align-items:center;gap:6px;white-space:nowrap;margin:0;padding:5px 11px;${cur === id ? `background:${color}2e;box-shadow:inset 0 0 0 1px ${color};font-weight:800` : ''}">${ic}${esc(name)}</button>`;
  // fica no cabeçalho, à direita do nome
  // sempre aparece: o Furana, as IAs achadas no PC e o botão para procurar de novo
  const busca = `<button class="chip" data-act="iareload" title="Procurar Claude Code, Codex e Gemini instalados no PC" style="display:inline-flex;align-items:center;gap:5px;white-space:nowrap;margin:0;padding:5px 10px">${IA.list === null || IA.loading ? '⏳ Procurando…' : L.length ? '🔍' : '🔍 Buscar IAs no PC'}</button>`;
  return `<div style="display:flex;gap:6px;align-items:center;margin:0 6px 0 4px;flex:0 1 auto;min-width:0;overflow-x:auto;padding:2px">${c('kobi', kname(), '#A855F7', '<span style="width:8px;height:8px;border-radius:50%;background:#A855F7"></span>')}${L.map((a) => c(a.id, a.name, '#A855F7', iaFace(a.id, 14))).join('')}${busca}</div>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-chatai]'); if (!b) return; const id = b.dataset.chatai;
  // trocar é livre mesmo com a IA trabalhando: o trabalho continua por trás e dá para voltar e ver/cancelar
  if (id === 'kobi') { if (IA.voice) { IA.voice = null; IA.pending = null; IA_FACE = null; renderKobis(); renderMain(); } return; }
  if (IA.busy && IA.sel !== id) { IA.voice = IA.sel; IA_FACE = IA.sel; renderKobis(); renderMain(); iaScroll(); return; } // ainda trabalhando: volta para a que está trabalhando
  IA.sel = id; IA.voice = id; IA_FACE = id; S.settings.iaIntroSeen = true; api.action('settings', { iaIntroSeen: true }); renderKobis(); renderMain(); iaScroll();
});
const iaView = () => view === 'ia' || (view === 'chat' && !!IA.voice);
function vIa(inChat) {
  iaLoad();
  const L = IA.list || []; const cur = L.find((a) => a.id === IA.sel); const msgs = IA.msgs[IA.sel] || [];
  const chips = L.map((a) => `<button class="chip${a.id === IA.sel ? ' on' : ''}" data-ia="${a.id}" style="${a.found ? '' : 'opacity:.4'};${a.id === IA.sel ? `background:${a.color}33;outline:1px solid ${a.color}` : ''}" title="${a.found ? (a.logged ? 'Instalado' : 'Instalado (talvez precise fazer login)') : 'Não instalado neste PC'}"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${a.found ? a.color : '#666'};margin-right:6px"></span>${esc(a.name)}</button>`).join('');
  const none = IA.list && IA.list.length && !L.some((a) => a.found);
  // primeira vez: explica o que é essa aba
  if (!S.settings.iaIntroSeen && !inChat) return `<div class="chathead"><span style="font-size:22px">✨</span><div class="ct"><b>Inteligência Artificial</b><small>Novidade da atualização</small></div></div>
    <div class="convo" style="gap:10px;line-height:1.5;font-size:13px">
      <div style="font-size:15px;font-weight:800">Use as IAs que você já tem, direto no ${esc(kname())} ✨</div>
      <div>Se você já tem assinatura do <b>Claude Code</b>, do <b>Codex</b> (ChatGPT) ou do <b>Gemini</b> e eles estão instalados no seu PC, o ${esc(kname())} <b>se conecta sozinho</b> com eles. Você conversa por aqui, usando a sua própria conta, sem pagar nada a mais.</div>
      <div>🌐 Peça um site, uma página ou um documento: ele cria na pasta <b>Documentos › Furana › Projetos</b> e aparece o botão <b>Abrir</b>.</div>
      <div>✉️ Ele também pode preparar e-mails, lembretes e tarefas. <b>Nada é feito sem você confirmar</b> (tocando no botão ou dizendo “sim”).</div>
      <div>🎙️ Por voz: diga <b>“Ei, ${esc(kname())}, usa o Claude Code”</b> e fale normalmente com ele. Para voltar, diga <b>“sair”</b>.</div>
      <div style="opacity:.7">${L.some((a) => a.found) ? 'Encontrei no seu PC: <b>' + L.filter((a) => a.found).map((a) => esc(a.name)).join(', ') + '</b>.' : IA.list && IA.list.length ? 'Ainda não achei nenhuma dessas IAs no seu PC. Instale uma e faça login nela uma vez.' : IA.checked && !IA.loading ? 'Não achei Claude Code, Codex nem Gemini CLI no seu PC. Instale um deles, faça login uma vez e toque em 🔍 de novo.' : 'Procurando IAs no seu PC…'}</div>
      <button class="btn pri" data-act="iaintro" style="align-self:flex-start;margin-top:4px">Entendi, vamos lá →</button>
    </div>`;
  const body = !IA.list || !IA.list.length ? (IA.checked && !IA.loading ? '<div class="hint">Não achei Claude Code, Codex nem Gemini CLI no seu PC. Instale um deles, faça login uma vez e toque em 🔍 Buscar IAs no PC.</div>' : '<div class="hint">Procurando IAs no seu PC…</div>')
    : none ? `<div class="hint" style="line-height:1.5">Não achei nenhuma IA de programação neste PC.<br>${L.some((a) => a.desk) ? 'Você tem o <b>app do Claude</b>, mas eu converso com o <b>Claude Code</b> (a versão de terminal, com a mesma conta). Instale ele em claude.com/claude-code, faça login uma vez e toque em 🔄.<br>' : ''}Instale o <b>Claude Code</b>, o <b>Codex</b> ou o <b>Gemini CLI</b> e faça login neles uma vez. Usar o Gemini ou o ChatGPT pelo navegador não conta. Depois toque em 🔄.</div>`
    : !cur || !cur.found ? `<div class="hint">O ${esc(cur ? cur.name : '')} não está instalado neste PC. Escolha outra IA acima.</div>`
    : msgs.length ? msgs.map((m, mi) => `<div class="m ${m.role === 'user' ? 'u' : 'k'}"${m.err ? ' style="color:#FF8A80"' : ''}>${m.role === 'user' ? esc(m.text) : iaMd(m.text)}</div>${iaExtras(m, mi)}`).join('') + (IA.busy ? `<div id="ialive">${iaLiveHTML()}</div>` : '')
    : `<div class="hint">Converse com o <b>${esc(cur.name)}</b> usando a sua própria conta${cur.logged ? '' : ' (se pedir login, abra o terminal e digite <b>' + esc(cur.id) + '</b> uma vez)'}. 💬</div>`;
  const head = inChat
    ? `<div class="chathead">${iaFace(IA.sel, 26)}<div class="ct"><b>${esc((cur || {}).name || 'IA')}</b><small>${IA.busy ? 'trabalhando…' : 'pela sua conta'}</small></div>${chatChips()}<button class="btn sm" data-act="iaclear">Limpar</button><button class="btn sm" data-act="iaoff" title="Voltar para o ${esc(kname())}">Desativar</button></div>`
    : `${iaBar()}<div class="chathead"><span style="font-size:22px">✨</span><div class="ct"><b>Inteligência Artificial</b><small>${IA.busy ? esc((cur || {}).name || '') + ' pensando…' : 'As IAs instaladas no seu PC'}</small></div><button class="btn sm" data-act="iareload" title="Procurar de novo">🔄</button><button class="btn sm" data-act="iaclear">Limpar</button></div>
    <div class="chips" style="margin:2px 0 6px">${chips}</div>`;
  return `${head}
    <div class="convo chatbox" id="iaconvo">${body}</div>
    <div class="ask chatask"><input id="iaask" data-key="iaask" placeholder="${cur && cur.found ? 'Mensagem para o ' + esc(cur.name) : 'Escolha uma IA'}" autocomplete="off"${cur && cur.found ? '' : ' disabled'}>
      ${IA.busy ? `<button class="rbtn" data-act="iastop" title="Cancelar o que ele está fazendo" style="background:#FF6B6B;color:#fff;width:auto;padding:0 12px;font-weight:800;font-size:12px">■ Cancelar</button>` : `<button class="rbtn send" data-act="iasend" title="Enviar">${IC.send}</button>`}</div>`;
}
// embaixo da resposta: arquivos que a IA criou (abrir) e ações que ela pediu (a pessoa confirma)
const IA_ACT = { email: ['✉️', 'Enviar e-mail'], lembrete: ['⏰', 'Criar lembrete'], tarefa: ['✅', 'Criar tarefa'], abrir: ['🌐', 'Abrir site'] };
function iaExtras(m, mi) {
  if (m.role === 'user' || m.err) return '';
  const bs = 'display:inline-flex;align-items:center;gap:6px;padding:6px 11px;border-radius:12px;font-size:12px;font-weight:700;background:rgba(255,255,255,.09)';
  const files = (m.files || []); const web = files.filter((f) => f.web);
  let h = '';
  if (files.length) h += `<div style="display:flex;flex-wrap:wrap;gap:6px;margin:2px 0 4px">${(web.length ? web : files).slice(0, 3).map((f) => `<button style="${bs};background:#A855F7;color:#0b0c10" data-iaopen="${esc(f.path)}">${f.web ? '🌐 Abrir' : '📄 Abrir'} ${esc(f.name.length > 28 ? '…' + f.name.slice(-26) : f.name)}</button>`).join('')}<button style="${bs}" data-iafolder="${esc(files[0].path)}">📁 Abrir pasta</button></div>`;
  (m.actions || []).forEach((a, ai) => {
    const [ic, lbl] = IA_ACT[a.tipo] || ['⚙️', 'Fazer']; const det = a.tipo === 'email' ? `Para ${a.para || '?'} · ${a.assunto || ''}` : a.tipo === 'lembrete' ? `${a.texto || ''} · em ${a.minutos || 30} min` : a.tipo === 'abrir' ? (a.url || '') : (a.texto || '');
    const done = a.done ? `<span style="font-size:12px;color:${a.ok ? '#A855F7' : '#FF8A80'}">${esc(a.done)}</span>` : `<button style="${bs};background:#A855F7;color:#0b0c10" data-iaact="${mi}|${ai}">${ic} ${lbl}</button>`;
    h += `<div style="display:flex;align-items:center;gap:8px;margin:2px 0 4px;padding:8px 10px;border-radius:12px;border:1px solid rgba(155,243,90,.3);background:rgba(155,243,90,.06)"><div style="flex:1;min-width:0;font-size:12px;line-height:1.35"><b>${ic} ${lbl}</b><br><span style="opacity:.7">${esc(det).slice(0, 120)}</span></div>${done}</div>`;
  });
  return h;
}
document.addEventListener('click', async (e) => {
  const o = e.target.closest('[data-iaopen],[data-iafolder],[data-iaact]'); if (!o) return;
  if (o.dataset.iaopen) return api.agentOpen(o.dataset.iaopen);
  if (o.dataset.iafolder) return api.agentOpen(o.dataset.iafolder, true);
  const [mi, ai] = o.dataset.iaact.split('|').map(Number); const a = ((IA.msgs[IA.sel] || [])[mi] || {}).actions[ai]; if (!a || a.done) return;
  a.done = '…'; renderMain(); const r = await api.agentAct(a); a.ok = !!r.ok; a.done = r.ok ? r.msg : (r.error || 'Não deu certo'); renderMain();
});
// ao vivo: enquanto a IA trabalha, mostra cada passo, o que ela vai dizendo e os arquivos que já dá para abrir
function iaLiveStart() { IA.live = { steps: [], say: '', files: [], at: Date.now(), lastTalk: 0 }; }
function iaLiveEnd() { IA.live = null; if (WORKING && WORKING.ia) { WORKING = null; renderPill(); } }
function iaLiveHTML() {
  const L = IA.live; if (!L) return '<div class="m k dots"><i></i><i></i><i></i></div>';
  const st = L.steps.slice(-5); const bs = 'display:inline-flex;align-items:center;gap:6px;padding:6px 11px;border-radius:12px;font-size:12px;font-weight:700;background:#A855F7;color:#0b0c10';
  const web = L.files.filter((f) => f.web);
  return `<div class="m k" style="width:100%;box-sizing:border-box"><div style="font-size:11px;opacity:.6;margin-bottom:4px">Fazendo agora · ${Math.floor((Date.now() - L.at) / 1000)}s</div>
    ${st.map((s, i) => `<div style="display:flex;gap:7px;align-items:center;font-size:12.5px;line-height:1.6;${i < st.length - 1 ? 'opacity:.55' : 'font-weight:700'}"><span>${i < st.length - 1 ? '✓' : s[0]}</span><span>${esc(s[1])}${i === st.length - 1 ? '<span class="dots" style="display:inline-flex;margin-left:4px"><i></i><i></i><i></i></span>' : ''}</span></div>`).join('')}
    ${L.say ? `<div style="margin-top:6px;font-size:12.5px;opacity:.9">${iaMd(L.say.length > 260 ? L.say.slice(0, 250) + '…' : L.say)}</div>` : ''}
    ${web.length ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:7px">${web.slice(0, 2).map((f) => `<button style="${bs}" data-iaopen="${esc(f.path)}">🌐 Ver prévia ${esc(f.name.length > 24 ? '…' + f.name.slice(-22) : f.name)}</button>`).join('')}</div>` : ''}</div>`;
}
function iaLivePaint() { const box = document.getElementById('ialive'); if (box) { box.innerHTML = iaLiveHTML(); const c = document.getElementById('iaconvo'); if (c) c.scrollTop = c.scrollHeight; } else if (open && iaView()) { renderMain(); iaScroll(); } }
if (api.onAgentProg) api.onAgentProg((p) => {
  const L = IA.live; if (!L || !IA.busy) return;
  if (p.step) { const last = L.steps[L.steps.length - 1]; const head = (s) => s.split('…')[0].trim(); if (last && head(last[1]) === head(p.step[1])) L.steps[L.steps.length - 1] = p.step; else L.steps.push(p.step); WORKING = { icon: p.step[0], label: p.step[1], at: L.at, eta: 0, ia: true }; renderPill(); }
  if (p.say) L.say = p.say;
  if (p.file && !L.files.some((f) => f.path === p.file.path)) L.files.push(p.file);
  if (open && iaView()) iaLivePaint();
  // no modo voz ele vai contando o que está fazendo (sem falar demais: no máximo a cada 12s, e nunca por cima dele mesmo)
  if (IA.voice && (p.say || (p.step && p.step[0] !== '💭')) && S.settings.voice.tts !== false && !KVoice.speaking && Date.now() - L.lastTalk > 12000) {
    const t = p.say ? iaSpoken(p.say).split(/(?<=[.!?])\s/)[0].slice(0, 160) : p.step[1].replace(/^Criando /, 'Estou criando o ').replace(/^Editando /, 'Estou mexendo no ');
    if (t && t.length > 3) { L.lastTalk = Date.now(); const vs = S.settings.voice; KVoice.speak(t, { voiceName: vs.voiceName, rate: vs.rate, pitch: vs.pitch, neural: vs.neural, style: vs.style, volume: vs.volume, premium: !!vs.premium, premiumVoice: vs.premiumVoice || '', premiumSpeed: vs.premiumSpeed || 1 }).catch(() => {}); } // com a voz do Furana ligada, o "estou fazendo…" também sai nela (antes saía na voz padrão)
  }
});
setInterval(() => { if (IA.live && open && iaView()) { const b = document.querySelector('#ialive .m div'); if (b) b.textContent = 'Fazendo agora · ' + Math.floor((Date.now() - IA.live.at) / 1000) + 's'; } }, 1000);
async function iaSend() {
  const el = document.getElementById('iaask'); const text = el ? el.value.trim() : ''; if (!text || IA.busy || !IA.sel) return;
  const id = IA.sel; el.value = ''; (IA.msgs[id] = IA.msgs[id] || []).push({ role: 'user', text }); IA.busy = true; iaLiveStart(); renderMain(); iaScroll();
  const r = await api.agentChat(id, text); IA.busy = false; iaLiveEnd();
  IA.msgs[id].push(r.ok ? { role: 'ai', text: r.text, files: r.files || [], actions: r.actions || [] } : { role: 'ai', text: '⚠️ ' + r.error, err: true }); renderMain(); iaScroll();
  // você fechou o entalho enquanto ela pensava: a resposta aparece no entalho
  if (!open) { const n = ((IA.list || []).find((x) => x.id === id) || {}).name || 'IA'; const t = iaSpoken(r.ok ? r.text : r.error).replace(/… O resto está na aba.*$/, '…'); showBubble('reply', `${n}: ${t.length > 220 ? t.slice(0, 210) + '…' : t}`, 12000); setMood(r.ok ? 'happy' : 'cry', 4000); shape.classList.remove('flash'); void shape.offsetWidth; shape.classList.add('flash'); }
}
function iaScroll() { setTimeout(() => { const c = document.getElementById('iaconvo'); if (c) c.scrollTop = c.scrollHeight; const i = document.getElementById('iaask'); if (i && !i.disabled) i.focus(); }, 30); }
document.addEventListener('keydown', (e) => { if (e.target && e.target.id === 'iaask' && e.key === 'Enter') { e.preventDefault(); iaSend(); } });
document.addEventListener('click', (e) => { const b = e.target.closest('[data-ia]'); if (b && !IA.busy) { IA.sel = b.dataset.ia; renderMain(); iaScroll(); } });
const VIEWS = { ia: vIa, home: vHome, chat: vChat,reminders: vReminders, tasks: vTasks, habits: vHabits, timers: vTimers, music: vMusic, clip: vClip, routines: vRoutines, pc: vPc, pcscan: vPcScan, memory: vMemory, rec: vRec, inv: vInv, notifs: vNotifs };
let lastMainHTML = '';
function renderMain() {
  if (volDrag) return;
  const ae = document.activeElement; const keep = ae && ae.dataset && ae.dataset.key ? { k: ae.dataset.key, a: ae.selectionStart } : null;
  const vals = {}; main.querySelectorAll('[data-key]').forEach((el) => { vals[el.dataset.key] = el.value; });
  // listas que rolam (notificações, gravar tela): guarda a rolagem para não pular de volta pro topo ao redesenhar
  const keepScroll = {}; for (const sel of ['.nhlist', '.rx']) { const el = main.querySelector(sel); if (el && el.scrollTop) keepScroll[sel] = el.scrollTop; }
  const html = (layout() === 'strip' ? stripNav() : '') + VIEWS[view](); if (html === lastMainHTML && main.childElementCount) { renderActs(); look(); return; } lastMainHTML = html; main.innerHTML = html;
  for (const sel in keepScroll) { const el = main.querySelector(sel); if (el) el.scrollTop = keepScroll[sel]; }
  main.querySelectorAll('[data-key]').forEach((el) => { if (vals[el.dataset.key] != null) el.value = vals[el.dataset.key]; });
  if (keep) { const el = main.querySelector(`[data-key="${keep.k}"]`); if (el) { el.focus(); try { el.setSelectionRange(keep.a, keep.a); } catch { /* */ } } }
  const cv = document.getElementById('convo'); if (cv) { cv.scrollTop = cv.scrollHeight; setTimeout(() => { cv.scrollTop = cv.scrollHeight; }, 380); }
  if (view === 'memory') mountMem();
  if (MEMFX && MEMFX.inChat) mountMemfx();
  renderActs(); look();
}
function renderActs() {
  const a = document.getElementById('acts'); const i = document.getElementById('ask'); if (!a || !i) return;
  a.innerHTML = i.value.trim() ? `<button class="chip pri" data-act="send">💬 Perguntar ao ${esc(kname())}</button><button class="chip" data-act="claude">✨ Fazer no PC (Claude Code)</button><button class="chip" data-act="totask">＋ Tarefa</button><button class="chip" data-act="toremind">⏰ Lembrete</button>` : '';
}
function render() { if (!S) return; applyCfg(); renderPill(); if (open) { renderSideOnly(); renderMain(); } }
function stripNav() { return `<div class="snav"><span data-kobi="26">${bot(26)}</span>${navOn().filter(([k]) => k !== 'imm').slice(0, 7).map(([k, l]) => `<button class="chip${view === k ? ' on' : ''}" data-view="${k}">${l}</button>`).join('')}<span style="flex:1"></span><button class="chip" data-act="panel" title="Configurações">⚙</button></div>`; }
let autoGhost = false, PHONEMIC = false, DOWNLOAD = null;
const fmtSize = (b) => b >= 1e9 ? (b / 1e9).toFixed(1).replace('.', ',') + ' GB' : b >= 1e6 ? Math.round(b / 1e6) + ' MB' : Math.max(1, Math.round((b || 0) / 1e3)) + ' KB';
function dlHTML() {
  const d = DOWNLOAD; const nm = d.label.length > 26 ? d.label.slice(0, 25) + '…' : d.label;
  if (d.done) return `<span class="live dl done"><span class="dli">✅</span><span class="nm">${esc(nm)}</span><span class="wt">baixado</span></span>`;
  const right = d.pct != null ? Math.round(d.pct) + '%' : fmtSize(d.bytes) + (d.speed > 1000 ? ' · ' + fmtSize(d.speed) + '/s' : '');
  return `<span class="live dl"><span class="dli">⬇️</span><span class="nm">${esc(nm)}</span>${d.pct != null ? `<span class="dlbar"><i style="width:${d.pct}%"></i></span>` : '<span class="dlbar ind"><i></i></span>'}<span class="wt">${right}</span></span>`;
} // uma janela (ex.: abas do Chrome) está embaixo do entalho: some sozinho
// no canto (esquerdo/direito) ele fica escondido quando parado e aparece ao encostar o mouse na beirada
const cornerOn = () => cfg().corner === 'left' || cfg().corner === 'right';
const ghostOn = () => !!(cfg().ghost || autoGhost || cornerOn());
function applyCfg() {
  const isLight = S && S.settings && (S.settings.panelTheme === 'light' || cfg().tone === 'light');
  document.documentElement.dataset.theme = isLight ? 'light' : 'dark';
  document.documentElement.classList.toggle('skin-aurora', cfg().skin === 'aurora');
  document.documentElement.classList.toggle('tone-light', isLight);
  document.body.classList.toggle('ghost', ghostOn());
  document.body.classList.toggle('island', cfg().style === 'island');
  document.body.classList.toggle('corner-l', cfg().corner === 'left');
  document.body.classList.toggle('corner-r', cfg().corner === 'right');
  document.body.classList.toggle('chint', cornerOn() && cfg().cornerHint !== 'none');
  document.body.style.removeProperty('--nox');
  if (cfg().cornerColor) document.body.style.setProperty('--chc', cfg().cornerColor); else document.body.style.removeProperty('--chc');
  document.body.classList.toggle('jarvis', jarvisStyle()); jvLoop();
  document.body.dataset.layout = layout();
  document.documentElement.style.setProperty('--acc', cfg().accent || '#A855F7');
  document.body.classList.toggle('noanim', !S.settings.kobi.anim);
  if (typeof reportHitRect === 'function') reportHitRect(true);
}

/* ---------- abrir / fechar ---------- */
let overShape = false, closeT = null, openT = null, accepting = false, lastHitSig = '';
function reportHitRect(force) {
  if (!S) return;
  const cor = cornerOn();
  const vis = !!(open || bubble || NOTIF || shape.classList.contains('hov') || (!cor && (!ghostOn() || shape.classList.contains('alive'))));
  let rect = null;
  if (vis) {
    const r = shape.getBoundingClientRect();
    if (r.width > 1 && r.height > 1) rect = { x: Math.floor(r.left), y: Math.floor(r.top), w: Math.ceil(r.width), h: Math.ceil(r.height) };
  }
  const sig = vis ? `${open ? 1 : 0}|${bubble || NOTIF ? 1 : 0}|${rect ? `${rect.x},${rect.y},${rect.w},${rect.h}` : ''}` : '0';
  if (!force && sig === lastHitSig) return;
  lastHitSig = sig;
  try { api.notchCmd('hitrect', { visible: !!(vis && rect), open: !!open, bubble: !!(bubble || NOTIF), rect }); } catch { /* */ }
}
try {
  new ResizeObserver(() => reportHitRect(false)).observe(shape);
  new MutationObserver(() => reportHitRect(false)).observe(shape, { attributes: true, attributeFilter: ['class', 'style'] });
} catch { /* */ }
function keepAccept() { const a = document.activeElement; return !!(a && a.id === 'qrepIn'); } // escrevendo a resposta rápida: segura o mouse
function setAccept(v) { if (v !== accepting) { accepting = v; api.notchCmd('mouse', v); } reportHitRect(false); }
function doOpen() {
  if (open) return; if (bubble || KVoice.speaking || busy) view = 'home';
  // a IA do PC está trabalhando: abrir o entalho leva direto para ela (passos ao vivo e o botão ■ para cancelar)
  if (IA.busy && IA.sel) { IA.voice = IA.sel; IA_FACE = IA.sel; renderKobis(); view = 'chat'; }
  // durante a animação de abrir, sem sombra/brilho (redesenhar a sombra grande a cada quadro é o que dava o "lagzinho")
  shape.classList.add('opening'); clearTimeout(doOpen._t); doOpen._t = setTimeout(() => { shape.classList.remove('opening'); reportHitRect(true); }, 520);
  open = true; hideBubbleSilently(); shape.classList.add('open'); shape.style.removeProperty('--w'); shape.style.removeProperty('--h'); setAccept(true); reportHitRect(true);
  if (view === 'pc') api.sysinfo().then((x) => { sys = x; if (open && view === 'pc') renderMain(); });
  render();
}
// texto comprido no entalho pequeno: vai deslizando para mostrar tudo
function fitTicker() {
  requestAnimationFrame(() => { const s = bub.querySelector('.say'); if (!s) return; s.classList.remove('run'); const over = s.scrollWidth - s.clientWidth;
    if (over > 8) { s.innerHTML = '<span>' + s.innerHTML + '</span>'; s.style.setProperty('--dist', -over - 10 + 'px'); s.style.setProperty('--dur', Math.max(4, over / 38) + 's'); s.classList.add('run'); } });
}
function hideBubbleSilently() { bubble = null; clearTimeout(bubbleT); shape.classList.remove('talk', 'card', 'listening'); try { KANIM.setListen(shape, '', false); } catch { /* */ } }
let lastKey = 0; document.addEventListener('keydown', () => { lastKey = Date.now(); }, true);
// arrastando um controle deslizante (volume do PC/Spotify): não fecha no meio do arraste
let SLIDING = false;
document.addEventListener('pointerdown', (e) => { if (e.target && e.target.matches && e.target.matches('input[type=range]')) SLIDING = true; }, true);
window.addEventListener('pointerup', () => { if (SLIDING) { SLIDING = false; if (!overShape && open) { clearTimeout(closeT); closeT = setTimeout(() => { if (!overShape) { doClose(); if (!open && (!bubble || !keepAccept())) setAccept(false); } }, cfg().closeDelay || 450); } } }, true);
// o processo principal avisa: o mouse está fora da janela do entalho há 0,6 s → fecha (se não estiver digitando/arrastando)
// só vale se o mouse já esteve dentro do painel aberto (aberto por atalho/voz com o mouse longe: não fecha sozinho)
let mouseInOpen = false;
document.addEventListener('mousemove', () => { if (open && overShape) mouseInOpen = true; }, true);
api.onNotch((n) => { if (!n || !n.away) return; if (!open || SLIDING || DROP || !mouseInOpen) return; overShape = false; shape.classList.remove('hov'); clearTimeout(openT); doClose(); if (!open && (!bubble || !keepAccept())) setAccept(false); });
function doClose(force) {
  if (!open || (DROP && !force) || SHELF.busy) return;
  if (!force && SLIDING) return;
  const ae = document.activeElement;
  // só segura aberto se você está digitando algo agora (e o mouse saiu há pouco)
  if (!force && ae && ae.tagName === 'INPUT' && ae.value && Date.now() - lastKey < 4000) { clearTimeout(closeT); closeT = setTimeout(() => { if (!overShape) doClose(); }, 4000); return; }
  open = false; mouseInOpen = false; overShape = false; shape.classList.remove('open', 'hov'); if (ae && ae.blur) ae.blur(); api.notchCmd('blur'); renderPill(); reportHitRect(true); setTimeout(() => reportHitRect(true), 480);
  // fechou no meio da conversa: mostra o que está acontecendo no balão
  if (KVoice.speaking && lastSaid) showBubble('reply', lastSaid); else if (KVoice.mode === 'talk') showBubble('listen', '');
}
document.addEventListener('mousemove', (e) => {
  const r = shape.getBoundingClientRect();
  let inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  // invisível e parado: não atrapalha as abas do navegador; só acorda encostando o mouse bem no topo da tela
  // (quando tem algo na tela — notificação, timer, download… — o mouse funciona normal)
  // no canto: acorda encostando no topo ou na lateral daquele canto (onde fica o risquinho)
  // (BUG antigo: estas linhas estavam grudadas num comentário com "\n" escrito como texto: atEdge não existia, o
  // mousemove dava erro e o entalho não percebia que o mouse saiu — ficava aberto até clicar fora)
  const atEdge = cornerOn() ? false : e.clientY <= 3; // no canto quem acorda é o Furana (o 'L' no cantinho, com pequena espera)
  if (inside && ghostOn() && !open && !bubble && !overShape && !NOTIF && !shape.classList.contains('alive') && !atEdge) inside = false;
  /* no canto a pílula fica escondida em cima do app de baixo (menu/logo): passar o mouse ali NÃO acorda, nem com algo ativo
     (ponto verde: escuta, música, timer). Só acorda encostando no cantinho (cornerWake) */
  if (inside && cornerOn() && !open && !bubble && !overShape && !NOTIF) inside = false;
  // acordou pela lateral: continua aberto enquanto o mouse vai da lateral até o entalho
  if (!inside && cornerOn() && overShape && !open && e.clientY <= r.bottom + 40 && (cfg().corner === 'left' ? e.clientX <= r.right + 20 : e.clientX >= r.left - 20)) inside = true;
  // no canto a ilha fica afastada da borda: encostar na beirada perto dela também acorda
  if (kPlay) return;
  const wasHov = shape.classList.contains('hov');
  shape.classList.toggle('hov', inside);
  // gravando a tela: passar o mouse mostra o tempo e os botões (não abre o app; segurar abre)
  if (REC && REC.on && !open && !NOTIF) {
    if (wasHov !== inside) renderPill();
    if (inside && !overShape) { overShape = true; setAccept(true); clearTimeout(closeT); }
    else if (!inside && overShape) { overShape = false; closeT = setTimeout(() => { if (!open && (!bubble || !keepAccept())) setAccept(false); }, cfg().closeDelay || 450); }
    return;
  }
  // notificação na tela: passar o mouse só segura a mensagem (não abre o app); clicar abre a conversa no app dela
  if (NOTIF && !open) {
    if (inside && !overShape) { overShape = true; setAccept(true); clearTimeout(closeT); clearTimeout(notifT); }
    else if (!inside && overShape) { overShape = false; clearTimeout(notifT); notifT = setTimeout(nextNotif, 2500); closeT = setTimeout(() => { if (!open && !bubble && !NOTIF) setAccept(false); }, 450); }
    return;
  }
  if (inside && !overShape) { overShape = true; setAccept(true); clearTimeout(closeT); if (cfg().open === 'hover') openT = setTimeout(() => { if (!bubble) doOpen(); }, cfg().hoverDelay || 120); }
  else if (!inside && overShape) { overShape = false; clearTimeout(openT); closeT = setTimeout(() => { doClose(); if (!open && (!bubble || !keepAccept())) setAccept(false); }, cfg().closeDelay || 450); }
});
document.addEventListener('mouseleave', () => { overShape = false; if (cornerOn()) shape.classList.remove('hov'); clearTimeout(openT); closeT = setTimeout(() => { doClose(); if (!open && (!bubble || !keepAccept())) setAccept(false); }, cfg().closeDelay || 450); });
shape.addEventListener('click', (e) => {
  if (KVoice.speaking && !open && e.target.closest('[data-kobi]')) { stopTalking(); return; }
  if (NOTIF && !open) return; // clique na notificação abre a mensagem (tratado em notifopen), não o app do Furana
  // com o balão aberto ele não abre o app inteiro: só pelo botãozinho ⌄ embaixo (passar o mouse ou clicar)
  if (bubble && !open) return;
  if (REC && REC.on && !open) return; // gravando: clique rápido não abre (segurar abre)
  if (!open && cfg().open === 'click' && !e.target.closest('button')) doOpen();
});
// gravando: segurar o entalho ~0,5 s abre a tela inteira na aba Gravar tela
let recHold = null;
document.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || !REC || !REC.on || open || !e.target.closest || !e.target.closest('#shape') || e.target.closest('button, [data-kobi]')) return;
  shape.classList.add('recheld'); clearTimeout(recHold);
  recHold = setTimeout(() => { recHold = null; shape.classList.remove('recheld'); if (nDrag && nDrag.on) return; nDrag = null; view = 'rec'; doOpen(); }, 550);
}, true);
const recHoldEnd = () => { if (recHold) { clearTimeout(recHold); recHold = null; } shape.classList.remove('recheld'); };
document.addEventListener('pointerup', recHoldEnd, true);
document.addEventListener('pointercancel', recHoldEnd, true);
document.addEventListener('pointermove', () => { if (recHold && nDrag && nDrag.on) recHoldEnd(); }, true);
// passar o mouse no ⌄ do balão abre o app inteiro
let bexpT = null;
document.addEventListener('mouseover', (e) => { if (e.target.closest && e.target.closest('.bexp') && !open) { clearTimeout(bexpT); bexpT = setTimeout(() => { if (!open) { view = 'home'; doOpen(); } }, 280); } });
document.addEventListener('mouseout', (e) => { if (e.target.closest && e.target.closest('.bexp')) clearTimeout(bexpT); });
/* ---------- segurar e arrastar o entalho (ex.: para o monitor 2) ----------
   Fechado: segura em qualquer lugar do entalho (menos no Furana, que é a brincadeira). Aberto: segura na faixa de cima.
   Ao soltar, ele gruda no topo do monitor onde você soltou e lembra dali para frente. */
let nDrag = null, nDragged = 0;
document.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || kPlay || !e.target.closest) return;
  if (!e.target.closest('#shape') || e.target.closest('[data-kobi], button, input, select, textarea, a, .vol, canvas, [data-act], [data-view], .convo, .more')) return;
  const r = shape.getBoundingClientRect(); if (open && e.clientY - r.top > 40) return;
  nDrag = { x: e.clientX, y: e.clientY, on: false };
}, true);
document.addEventListener('pointermove', (e) => {
  if (!nDrag || nDrag.on) return;
  if (cfg().lockPos) { nDrag = null; return; } // "Travar o entalho no lugar" (Configurações → Entalho)
  if (Math.hypot(e.clientX - nDrag.x, e.clientY - nDrag.y) < 24) return; // precisa arrastar de verdade (antes 10 px tirava do centro sem querer)
  nDrag.on = true; nDragged = Date.now(); clearTimeout(openT); document.body.classList.add('ndrag'); api.notchCmd('drag');
});
document.addEventListener('pointerup', () => { if (nDrag && nDrag.on) nDragged = Date.now(); nDrag = null; }, true);
// depois de arrastar, o clique de soltar não abre nada
document.addEventListener('click', (e) => { if (Date.now() - nDragged < 400) { e.stopPropagation(); e.preventDefault(); } }, true);
/* ---------- brincar com o Furana: arrastar pela tela toda (ele volta de escada, balão ou pulando) e dar tapinhas ---------- */
let kd = null, kPlay = false;
document.addEventListener('pointerdown', (e) => {
  const k = e.target.closest && e.target.closest('.me [data-kobi], #pill [data-kobi]'); if (!k || e.button !== 0 || kPlay) return;
  e.preventDefault(); kd = { el: k, x0: e.clientX, y0: e.clientY, clone: null, id: e.pointerId, x: e.clientX, y: e.clientY };
  try { document.documentElement.setPointerCapture(e.pointerId); } catch { /* */ }
});
document.addEventListener('pointermove', async (e) => {
  if (!kd) return; kd.vx = (e.clientX - kd.x) / Math.max(1, e.timeStamp - (kd.t || e.timeStamp - 16)); kd.vy = (e.clientY - kd.y) / Math.max(1, e.timeStamp - (kd.t || e.timeStamp - 16)); kd.t = e.timeStamp; kd.x = e.clientX; kd.y = e.clientY;
  if (!kd.clone && Math.hypot(e.clientX - kd.x0, e.clientY - kd.y0) > 6) {
    kPlay = true; document.body.classList.add('kplay'); kd.clone = document.createElement('div'); kd.clone.className = 'kdrag'; kd.clone.innerHTML = bot(54, 'surprised');
    document.body.appendChild(kd.clone); kd.el.style.visibility = 'hidden'; setMood('surprised');
    if (open) { doClose(true); accepting = true; api.notchCmd('mouse', true); } // painel fecha, fica só o entalho
    // a janela cobre a tela toda enquanto brinca
    const before = kd.el.getBoundingClientRect();
    const r = await api.notchCmd('play', true); document.body.classList.add('playing');
    if (r && typeof r.ox === 'number') document.documentElement.style.setProperty('--ox', r.ox + 'px');
    if (kd) { const after = kd.el.getBoundingClientRect(); kd.shiftX = after.left - before.left; }
  }
  if (kd && kd.clone) { kd.clone.style.left = kd.x - 27 + (kd.shiftX || 0) * 0 + 'px'; kd.clone.style.top = kd.y - 27 + 'px'; kd.clone.style.transform = `rotate(${Math.max(-25, Math.min(25, (kd.x - kd.x0) / 8))}deg)`; }
  // soltou o botão e o "soltar" se perdeu (a janela muda de tamanho no meio do arraste): solta agora
  if (kd && e.buttons === 0 && e.pointerType === 'mouse') kdEnd();
});
function kdEnd() {
  if (!kd) return; const d = kd; kd = null; clearInterval(kdWatch); kdWatch = null;
  try { document.documentElement.releasePointerCapture(d.id); } catch { /* */ }
  if (!d.clone) { slap(d.el); return; }
  goHome(d);
}
document.addEventListener('pointerup', () => kdEnd());
document.addEventListener('pointercancel', () => kdEnd());
document.documentElement.addEventListener('lostpointercapture', () => setTimeout(() => { if (kd && kd.clone) api.notchCmd('btn').then((down) => { if (down === false) kdEnd(); }); }, 50));
// garantia extra: enquanto arrasta, confere o botão do mouse direto no sistema; se já soltou, o Furana volta para casa
let kdWatch = null;
document.addEventListener('pointerdown', () => { if (!kd) return; clearInterval(kdWatch); kdWatch = setInterval(async () => { if (!kd) { clearInterval(kdWatch); kdWatch = null; return; } if (!kd.clone) return; const down = await api.notchCmd('btn'); if (down === false) kdEnd(); }, 150); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function anim(dur, step) { return new Promise((res) => { const t0 = performance.now(); const f = (t) => { const p = Math.min(1, (t - t0) / dur); step(p); if (p < 1) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); }); }
async function goHome(d) {
  const cl = d.clone; const tgt = document.querySelector('#pill [data-kobi]') || d.el; const home = tgt.getBoundingClientRect(); const tsz = home.width || 26; const hx = home.left + tsz / 2 - 27, hy = home.top + tsz / 2 - 27;
  let x = parseFloat(cl.style.left) || d.x - 27, y = parseFloat(cl.style.top) || d.y - 27;
  const dist = Math.hypot(x - hx, y - hy);
  const set = (nx, ny, rot) => { cl.style.left = nx + 'px'; cl.style.top = ny + 'px'; cl.style.transform = `rotate(${rot || 0}deg)`; };
  // jogou forte para baixo: cai no chão da tela, fica tontinho e depois volta
  if ((d.vy || 0) > 1.1 && y < innerHeight - 140) {
    const floor = Math.min(innerHeight, screen.availHeight) - 60; cl.innerHTML = bot(54, 'surprised');
    const y0 = y, x0 = x, vx = Math.max(-1.5, Math.min(1.5, d.vx || 0));
    await anim(Math.min(900, 300 + (floor - y0) * 0.9), (p) => set(x0 + vx * 300 * p, y0 + (floor - y0) * p * p, p * 90));
    x = x0 + vx * 300; y = floor;
    await anim(260, (p) => set(x, floor - Math.sin(p * Math.PI) * 26, 90)); // quiquinho
    cl.innerHTML = bot(54, 'cry') + '<span class="prop" style="top:-14px;font-size:18px">💫</span>'; set(x, floor, 90);
    toastNotch('😵 Caiu no chão!'); await sleep(1800);
    cl.innerHTML = bot(54, 'happy'); await anim(300, (p) => set(x, floor, 90 * (1 - p)));
  }
  if (Math.hypot(x - hx, y - hy) < 160) { cl.innerHTML = bot(54, 'happy'); await anim(450, (p) => { const q = 1 - Math.pow(1 - p, 3); set(x + (hx - x) * q, y + (hy - y) * q, 0); }); }
  else {
    const kind = ['ladder', 'ship', 'balloon', 'hop'][(homeN++) % 4]; // cada volta é de um jeito
    toastNotch({ ladder: '🪜 subindo a escada…', balloon: '🎈 voltando de balão…', hop: '🏃 voltando pulando…', ship: '🛸 chamando a nave…' }[kind]);
    cl.innerHTML = bot(54, 'cool');
    if (kind === 'ladder') {
      // anda até embaixo do entalho, a escada desce e ele sobe degrau por degrau
      const lx = hx + 10; await anim(Math.min(900, Math.abs(x - lx) * 2 + 200), (p) => set(x + (lx - x) * p, y + Math.sin(p * Math.PI * 6) * -3, Math.sin(p * Math.PI * 6) * 6)); x = lx;
      const top = hy + 54; const lad = document.createElement('div'); lad.className = 'ladder'; lad.style.left = x + 10 + 'px'; lad.style.top = top + 'px'; lad.style.height = Math.max(0, y - top + 54) + 'px'; document.body.appendChild(lad);
      await sleep(380); const steps = Math.max(3, Math.round((y - hy) / 16));
      for (let i = 0; i < steps; i++) { const y0 = y - (y - hy) * (i / steps), y1 = y - (y - hy) * ((i + 1) / steps); await anim(110, (p) => set(x + (i % 2 ? 2 : -2), y0 + (y1 - y0) * p - Math.sin(p * Math.PI) * 3, i % 2 ? 6 : -6)); }
      lad.classList.add('out'); setTimeout(() => lad.remove(), 400);
    } else if (kind === 'ship') {
      // a nave desce, faz o raio, puxa o Furana e leva de volta pro entalho
      const ship = document.createElement('div'); ship.className = 'ship'; ship.innerHTML = '<span>🛸</span><i class="beam"></i>'; document.body.appendChild(ship);
      const sx0 = x + 27, sy0 = -60, sy1 = Math.max(40, y - 110);
      const place = (sx, sy) => { ship.style.left = sx - 30 + 'px'; ship.style.top = sy + 'px'; };
      await anim(700, (p) => place(sx0 + Math.sin(p * 6) * 10, sy0 + (sy1 - sy0) * p)); ship.classList.add('on');
      await anim(650, (p) => set(x, y - (y - (sy1 + 46)) * p, Math.sin(p * 20) * 8)); y = sy1 + 46;
      ship.classList.remove('on');
      await anim(Math.min(1400, 500 + dist), (p) => { const q = p * p * (3 - 2 * p); const nx = x + (hx - x) * q, ny = y + (hy - y) * q; place(nx + 27, ny - 46); set(nx, ny, 0); });
      ship.classList.add('bye'); setTimeout(() => ship.remove(), 500);
    } else if (kind === 'balloon') {
      const b = document.createElement('span'); b.className = 'prop'; b.textContent = '🎈'; cl.appendChild(b);
      const dur = Math.min(3200, 900 + dist * 2.2); await anim(dur, (p) => { const q = p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; set(x + (hx - x) * q + Math.sin(p * Math.PI * 4) * 18 * (1 - p), y + (hy - y) * q, Math.sin(p * Math.PI * 4) * 8 * (1 - p)); });
    } else {
      const hops = Math.max(2, Math.round(dist / 130)); let sx = x, sy = y;
      for (let i = 1; i <= hops; i++) { const tx = x + (hx - x) * (i / hops), ty = y + (hy - y) * (i / hops), fx = sx, fy = sy; await anim(330, (p) => set(fx + (tx - fx) * p, fy + (ty - fy) * p - Math.sin(p * Math.PI) * 50, (p - .5) * 30)); sx = tx; sy = ty; }
    }
    api.xp && 0;
  }
  await anim(220, (p) => { cl.style.transform = `scale(${1 - (1 - tsz / 54) * p})`; }); // encolhe para o tamanho do entalho
  cl.remove(); document.body.classList.remove('kplay'); const me = document.querySelector('.me [data-kobi]'); if (me) me.style.visibility = ''; d.el.style.visibility = ''; setMood('happy', 2500);
  await api.notchCmd('play', false); document.body.classList.remove('playing'); document.documentElement.style.removeProperty('--ox'); kPlay = false;
}
// tapinhas: se bater muitas vezes ele fica vermelho de raiva por 1 minuto
let rageCount = 0, slapN = 0, slaps = [], rageUntil = 0, rageT = null, homeN = Math.floor(Math.random() * 4), mouseAt = { x: 0, y: 0 };
document.addEventListener('mousemove', (e) => { mouseAt = { x: e.clientX, y: e.clientY, sx: e.screenX, sy: e.screenY }; }, true);
// estressou demais: vira um monstrão, puxa o seu mouse para o meio da tela e come ele (some por 10 s)
const ARROW = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2l15 10-7 1.2 4 7.5-2.6 1.3-4-7.6L4 19z" fill="#fff" stroke="#000" stroke-width="1.4" stroke-linejoin="round"/></svg>';
async function eatMouse() {
  if (kPlay) return; kPlay = true; document.body.classList.add('kplay');
  const homeEl = document.querySelector('.me [data-kobi]') || document.querySelector('#pill [data-kobi]');
  const r = await api.notchCmd('play', true); document.body.classList.add('playing'); if (r && typeof r.ox === 'number') document.documentElement.style.setProperty('--ox', r.ox + 'px');
  await sleep(80); api.notchCmd('mouse', true);
  const W = innerWidth, H = innerHeight, cx = W / 2, cy = H / 2;
  const sx = mouseAt.sx != null ? mouseAt.sx - window.screenX : cx, sy = mouseAt.sy != null ? mouseAt.sy - window.screenY : cy;
  const home = (homeEl || document.body).getBoundingClientRect();
  document.body.classList.add('nomouse'); api.notchCmd('cursor', { lock: true, ms: 30000 });
  const fc = document.createElement('div'); fc.className = 'fakecur'; fc.innerHTML = ARROW; document.body.appendChild(fc);
  const SZ = 150; const m = document.createElement('div'); m.className = 'monster2'; m.innerHTML = bot(SZ, 'angry'); document.body.appendChild(m);
  const setM = (x, y, sc, rx, ry, rot) => { m.style.left = x - SZ / 2 + 'px'; m.style.top = y - SZ / 2 + 'px'; m.style.transform = `scale(${sc * (rx || 1)}, ${sc * (ry || 1)}) rotate(${rot || 0}deg)`; };
  const setC = (x, y, s, o) => { fc.style.left = x + 'px'; fc.style.top = y + 'px'; fc.style.transform = `scale(${s})`; fc.style.opacity = o; };
  toastNotch('👹 Agora eu vou comer o seu mouse!');
  const s0 = 54 / SZ, hx = home.left + 27, hy = home.top + 27;
  // 1) caça: você foge com o ponteiro (bem devagar) e ele corre atrás crescendo até alcançar
  let px = sx, py = sy, kx = hx, ky = hy, ks = s0; const t0 = performance.now();
  const isMac = /Mac/.test(navigator.platform);
  const onMove = (ev) => { const dx = isMac ? ev.movementX * 2 : ev.clientX - cx, dy = isMac ? ev.movementY * 2 : ev.clientY - cy; if (Math.abs(dx) > 400 || Math.abs(dy) > 400) return; px = Math.max(10, Math.min(W - 30, px + dx * 0.32)); py = Math.max(10, Math.min(H - 30, py + dy * 0.32)); };
  document.addEventListener('mousemove', onMove, true);
  toastNotch('🏃 Fuja com o mouse! Ele está devagar…');
  await new Promise((res) => {
    let last = performance.now();
    const f = (t) => {
      const dt = Math.min(50, t - last) / 1000; last = t; const el = (t - t0) / 1000;
      ks = Math.min(1.6, s0 + el * 1.1); const sp = 230 + el * 25; // ele vai acelerando aos pouquinhos
      const tx = px + 10, ty = py - 10; const dx = tx - kx, dy = ty - ky, dd = Math.hypot(dx, dy) || 1;
      kx += dx / dd * Math.min(dd, sp * dt); ky += dy / dd * Math.min(dd, sp * dt);
      setM(kx, ky, ks, 1 + Math.sin(t / 60) * 0.05, 1 - Math.sin(t / 60) * 0.05, Math.sin(t / 90) * 8);
      setC(px, py, 1, 1);
      if ((dd < 40 * ks && el > 0.8) || el > 12) { res(); return; }
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  document.removeEventListener('mousemove', onMove, true);
  // 2) pegou! abre a boca e engole o ponteiro
  const mx = kx, my = ky;
  m.innerHTML = bot(SZ, 'surprised') + '<span class="roar">PEGUEI!</span>';
  await anim(500, (p) => { setM(mx, my, ks + p * 0.3, 1 + Math.sin(p * 40) * 0.04, 1, 0); setC(px + (mx - 13 - px) * p, py + (my - py) * p, 1 - p * 0.8, 1 - p * 0.7); });  fc.style.opacity = 0;
  // 3) mastiga com gosto
  const crumbs = setInterval(() => { for (let i = 0; i < 3; i++) { const k = document.createElement('span'); k.className = 'crumb'; k.textContent = ['✦', '·', '•', '▪'][i % 4]; k.style.left = mx + (Math.random() - .5) * 90 + 'px'; k.style.top = my + 30 + 'px'; k.style.setProperty('--dx', (Math.random() - .5) * 160 + 'px'); document.body.appendChild(k); setTimeout(() => k.remove(), 900); } }, 160);
  const chew = document.createElement('div'); chew.className = 'chewtxt'; chew.textContent = 'NHAM NHAM NHAM'; chew.style.left = mx - 90 + 'px'; chew.style.top = my - 150 + 'px'; document.body.appendChild(chew);
  for (let i = 0; i < 12; i++) { m.innerHTML = bot(SZ, i % 2 ? 'laugh' : 'surprised'); await anim(170, (p) => { const sq = Math.sin(p * Math.PI) * 0.12; setM(mx, my + Math.sin(p * Math.PI) * 6, 1.85, 1 + sq, 1 - sq, i % 2 ? 3 : -3); }); }
  clearInterval(crumbs); chew.textContent = 'GULP! 😋'; m.innerHTML = bot(SZ, 'love');
  await anim(500, (p) => setM(mx, my, 1.85 + Math.sin(p * Math.PI) * 0.25, 1, 1, 0));
  chew.textContent = '*arroto* … delícia!'; await sleep(900); chew.remove();
  // 4) volta pequeninho pro entalho; o mouse continua sumido até completar 10 s
  m.innerHTML = bot(SZ, 'cool');
  await anim(900, (p) => { const q = p * p; setM(mx + (hx - mx) * q, my + (hy - my) * q, 1.85 + (s0 - 1.85) * q, 1, 1, 0); });
  m.remove(); document.body.classList.remove('kplay'); setMood('laugh', 3000);
  const left = setInterval(() => toastNotch('🖱️ Mouse na minha barriga… já devolvo'), 1500);
  await sleep(Math.max(0, 10000 - 500 - 2040 - 500 - 900 - 900));
  clearInterval(left);
  // 5) cospe o mouse de volta no meio da tela
  fc.style.opacity = 1; const nb = document.querySelector('#pill [data-kobi], .me [data-kobi]'); const pr = nb ? nb.getBoundingClientRect() : { left: cx, top: 0 };
  await anim(700, (p) => setC(pr.left + (cx - 13 - pr.left) * p, pr.top + 20 + (cy - pr.top - 20) * p - Math.sin(p * Math.PI) * 80, 0.4 + 0.6 * p, 1));
  api.notchCmd('cursor', { lock: false }); document.body.classList.remove('nomouse'); fc.remove(); toastNotch('😋 Pronto, devolvi seu mouse!');
  await api.notchCmd('play', false); document.body.classList.remove('playing'); document.documentElement.style.removeProperty('--ox'); kPlay = false; accepting = !!(open || bubble); api.notchCmd('mouse', accepting);
}function slap(el) {
  el.classList.remove('slap'); void el.offsetWidth; el.classList.add('slap');
  const now = Date.now(); slaps = slaps.filter((t) => now - t < 6000); slaps.push(now);
  if (slaps.length >= 5 && now > rageUntil) {
    rageUntil = now + 60000; slaps = []; document.body.classList.add('rage'); setMood('angry'); toastNotch('😤 Agora fiquei bravo! Me deixa 1 minuto!');
    rageCount++; if (rageCount >= 1) setTimeout(eatMouse, 900);
    clearTimeout(rageT); rageT = setTimeout(() => { document.body.classList.remove('rage'); rageUntil = 0; setMood('happy', 3000); toastNotch('😌 Tá bom, passou a raiva.'); }, 60000);
    return;
  }
  if (now < rageUntil) { setMood('angry'); return; }
  const moods = ['surprised', 'cry', 'angry', 'laugh']; setMood(moods[(slapN++) % moods.length], 1600);
  toastNotch(['Ai! 😵', 'Ei! Isso dói! 😤', 'Hihi, cócegas! 😆', 'Para com isso! 🙈'][slapN % 4]);
}
setInterval(() => { // fumacinha de raiva
  if (Date.now() > rageUntil) return; const k = document.querySelector('#pill [data-kobi], .me [data-kobi]'); if (!k) return;
  const r = k.getBoundingClientRect(); const s = document.createElement('span'); s.className = 'rage-steam'; s.textContent = '💢'; s.style.left = r.right - 8 + 'px'; s.style.top = r.top - 4 + 'px'; s.style.position = 'fixed'; document.body.appendChild(s); setTimeout(() => s.remove(), 1300);
}, 1500);
function toastNotch(t) { const s = document.querySelector('.me span:not([data-kobi])'); if (!s) return; s.textContent = t; clearTimeout(toastNotch.t); toastNotch.t = setTimeout(() => { if (open) renderSideOnly(); }, 2200); }window.addEventListener('blur', () => { if (!overShape) { doClose(); if (!open && !bubble) setAccept(false); } });
function stopTalking() { stoppedTalking = true; if (FILLER) { try { FILLER.pause(); } catch { /* */ } } if (SEQ) { SEQ.stop = true; if (SEQ.wake) SEQ.wake(); seqFinish(); } if (!open && bubble && bubble.kind !== 'listen') hideBubble(); lastSaid = ''; if (sayingText) { sayingText = ''; if (open && view === 'home') setTimeout(renderMain, 0); } KVoice.stop(); document.body.classList.remove('speaking'); if (mood === 'talk') setMood('happy', 2000); }
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && KVoice.speaking) { stopTalking(); return; } if (e.key === 'Escape') { const i = document.getElementById('ask'); if (i) i.value = ''; KVoice.cancel(); hideBubble(); doClose(true); setAccept(false); } });

/* ---------- ações ---------- */
async function promptRemind(text) {
  const d = new Date(Date.now() + 3600e3); d.setMinutes(0, 0, 0);
  const v = await api.prompt({ title: 'Novo lembrete', icon: 'bell', fields: [{ key: 'text', label: 'O que lembrar?', value: text }, { key: 'when', label: 'Quando', type: 'datetime-local', value: `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}` }, { key: 'alarm', label: 'Como avisar', type: 'select', value: 'notif', options: [['notif', 'Notificação'], ['alarm', 'Notificação + alarme com som']] }], submit: 'Criar' });
  if (v && v.text) { await api.action('reminder.add', { text: v.text, when: new Date(v.when).toISOString(), alarm: v.alarm === 'alarm' }); return true; }
  return false;
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button') || e.target.closest('[data-act="notifopen"]') || e.target.closest('[data-act="updgo"]') || e.target.closest('.convo[data-view]'); if (!b) return; const d = b.dataset;
  if (d.view === 'imm') { api.immOpen(); doClose(true); return; } // modo imersivo: abre a tela cheia (o entalho fecha e fica por cima)
  if (d.view) { view = d.view; if (view === 'music') loadMusicExtras(); if (view === 'clip') { clipList = await api.getClips(); loadShelf(); } if (view === 'pc') api.sysinfo().then((x) => { sys = x; if (view === 'pc') renderMain(); }); renderSideOnly(); renderMain(); return; }
  if (d.rdel) { api.action('reminder.remove', { id: d.rdel }); return; }
  if (d.rsnooze) { api.action('reminder.snooze', { id: d.rsnooze, minutes: 10 }); return; }
  if (d.rquick) { const i = document.getElementById('rtext'); const t = (i && i.value.trim()) || 'Lembrete'; api.action('reminder.add', { text: t, when: new Date(Date.now() + Number(d.rquick) * 60000).toISOString() }); if (i) i.value = ''; setMood('success', 2000); return; }
  if (d.done) { api.action('task.toggle', { id: d.done }); setMood('success', 2500); return; }
  if (d.hab) { api.action('habit.inc', { id: d.hab, delta: Number(d.d) }); if (Number(d.d) > 0) setMood('happy', 2000); return; }
  if (d.tquick) { const n = (document.getElementById('tname') || {}).value || ''; api.action('timer.add', { name: n || `${d.tquick} min`, minutes: Number(d.tquick) }); return; }
  if (d.tt) { api.action('timer.toggle', { id: d.tt }); return; }
  if (d.tx) { api.action('timer.remove', { id: d.tx }); return; }
  // botões − / + do player: só o volume do Spotify
  if (d.mus === 'volup' || d.mus === 'voldown') { const base = VOL >= 0 ? VOL : (await api.musicVol()).v; api.musicVol(Math.max(0, Math.min(100, base + (d.mus === 'volup' ? 8 : -8)))).then(refreshVol); return; }
  if (d.mus) { if (d.mus === 'queue') api.musicQueue(); else { api.musicCmd(d.mus); if (/^vol/.test(d.mus)) setTimeout(refreshVol, 250); } return; }
  if (d.pc) { api.notchCmd('pc', d.pc); return; }
  if (d.memstar) { await api.action('memory.star', { id: d.memstar }); return; }
  if (d.memdel) { memSel = null; await api.action('memory.remove', { id: d.memdel }); return; }
  if (d.memclose) { memSel = null; if (memG) memG.select(null); renderMain(); return; }
  if (d.pckill || d.pckillf) { pcKill(d.pckill || d.pckillf, !!d.pckillf); return; }
  if (d.pcopen) { api.notchCmd('pcopen', d.pcopen); return; }
  if (d.rt) { setMood('success', 3000); api.runRoutine(d.rt); return; }
  if (d.ask) { send(d.ask); view = 'home'; renderSideOnly(); renderMain(); return; }
  const ask = document.getElementById('ask'); const text = ask ? ask.value.trim() : '';
  if (d.dev) { b.textContent = '…'; const r = await api.musicTransfer(d.dev); if (!r.ok) chat.push({ role: 'kobi', text: r.error }); loadMusicExtras(); return; }
  if (d.q !== undefined && d.q !== '') { api.skipTo(Number(d.q)); setTimeout(loadMusicExtras, 2500); return; }
  if (d.clip !== undefined) { await api.copyClip(clipList[Number(d.clip)]); b.textContent = '✓ Copiado'; return; }
  if (d.cdl !== undefined) { const m = mediaOf(clipList[Number(d.cdl)] || ''); if (m) { SHELF.yt = { ...m, clip: true }; const sc = document.querySelector('.scroll'); if (sc) sc.scrollTop = 0; renderMain(); } return; }
  if (d.shx) { await api.shelfRemove([d.shx]); SHELF.sel.delete(d.shx); loadShelf(); return; }
  if (d.shelf === 'all') { SHELF.sel = SHELF.sel.size === SHELF.items.length ? new Set() : new Set(SHELF.items.map((x) => x.name)); renderMain(); return; }
  if (d.shelf === 'del') { const names = SHELF.sel.size ? [...SHELF.sel] : SHELF.items.map((x) => x.name); await api.shelfRemove(names); SHELF.sel = new Set(); loadShelf(); return; }
  if (d.shelf === 'folder') { api.shelfOpen(''); return; }
  if (d.yt === 'cancel') { api.shelfYtCancel(); return; }
  if (d.yt) {
    const y = SHELF.yt; SHELF.yt = null; if (!y || d.yt === 'x') { renderMain(); return; }
    SHELF.busy = 1; renderMain(); let n = 0;
    const nome = (y.title || 'video ' + y.id).replace(/[\\/:*?"<>|]/g, '').slice(0, 60);
    if (d.yt === 'link' && y.ig) n = await api.shelfAddText(`Instagram\nhttps://www.instagram.com/p/${y.ig}/`);
    else if (d.yt === 'capa') { n = await api.shelfAddUrl(`https://i.ytimg.com/vi/${y.id}/maxresdefault.jpg`).catch(() => 0); if (!n) n = await api.shelfAddUrl(`https://i.ytimg.com/vi/${y.id}/hqdefault.jpg`).catch(() => 0); }
    if (d.yt === 'link' && !y.ig) n = await api.shelfAddText(`${nome}\nhttps://www.youtube.com/watch?v=${y.id}`);
    if (d.yt === 'video' || d.yt === 'audio') {
      SHELF.busy = 0; SHELF.dl = { kind: d.yt, pct: 0, step: 'start', title: y.title, id: y.id }; renderMain();
      let r = await api.shelfYt(y.id, d.yt).catch((e) => ({ ok: false, error: String(e) }));
      if (r.error === 'iglogin') { // Instagram só deixa baixar logado: entra na conta uma vez e o Furana tenta de novo sozinho
        SHELF.dl.step = 'iglogin'; renderMain();
        if (await api.shelfIgLogin().catch(() => false)) { SHELF.dl.step = 'start'; renderMain(); r = await api.shelfYt(y.id, d.yt).catch((e) => ({ ok: false, error: String(e) })); }
        if (r.error === 'iglogin') r.error = 'Entre no seu Instagram para baixar';
      }
      SHELF.dl = null; await loadShelf();
      if (r.ok) { toastNotch(d.yt === 'audio' ? '🎵 Música guardada na gaveta!' : '🎬 Vídeo guardado na gaveta!'); setMood('love', 2500); }
      else { toastNotch(r.error === 'busy' ? 'Já estou baixando outro, espera um pouco' : /^Entre no seu Instagram/.test(r.error) ? '📸 Entre no seu Instagram para baixar' : 'Não consegui baixar esse vídeo'); setMood('surprised', 2000); }
      return;
    }
    SHELF.busy = 0; await loadShelf(); toastNotch(n ? 'Guardei na gaveta!' : 'Não consegui guardar'); setMood(n ? 'love' : 'surprised', 2000); return;
  }
  if (d.shi) { if (SHELF.sel.has(d.shi)) SHELF.sel.delete(d.shi); else SHELF.sel.add(d.shi); renderMain(); return; }
  switch (d.act) {
    case 'stoptalk': stopTalking(); break;
    case 'qrepsend': qrepSend(); break;
    case 'cancelreq': cancelRequest(); break;
    case 'expand': view = 'home'; doOpen(); break;
    case 'pcscan': PCS.phase = PCS.phase === 'scan' ? 'scan' : 'idle'; startScan(); break;
    case 'pcclean': doClean(false); break;
    case 'pcopt': api.pcopt('open'); doClose(); break;
    case 'memsave': { const i = document.getElementById('memnew'); const t = i && i.value.trim(); if (!t) break; i.value = ''; await api.action('memory.add', { text: t }); setMood('love', 1500); break; }
    case 'pcrecycle': doClean(true); break;
    case 'notifopen': if (NOTIF) {
      if (isWa(NOTIF) && api.waReply && NOTIF.title) { WAREPLY = { name: NOTIF.title }; clearTimeout(notifT); renderPill(); setTimeout(() => { const i = document.getElementById('waIn'); if (i) { api.notchCmd('focus'); i.focus(); } }, 120); break; }
      api.notifOpen(NOTIF); nextNotif();
    } break;
    case 'notifclose': clearTimeout(notifT); nextNotif(); break;
    case 'alarmsnooze': if (RING_ALARM) { const a = RING_ALARM; clearAlarm(); api.action(a.kind === 'alarm' ? 'alarm.snooze' : a.kind === 'task' ? 'task.snooze' : a.kind === 'timer' ? 'timer.snooze' : 'reminder.snooze', { id: a.id, minutes: 5 }); } break;
    case 'alarmdone': if (RING_ALARM) { const a = RING_ALARM; clearAlarm(); api.action(a.kind === 'alarm' ? 'alarm.dismiss' : a.kind === 'task' ? 'task.toggle' : a.kind === 'timer' ? 'timer.remove' : 'reminder.complete', { id: a.id }); } break;
    case 'alarmstop': { const a = RING_ALARM; clearAlarm(); if (a && a.kind === 'alarm') api.action('alarm.dismiss', { id: a.id }); break; }
    case 'bubclose': if (bubble && (bubble.kind === 'listen' || bubble.kind === 'think' || bubble.kind === 'heard')) { cancelRequest(); } else { try { api.stopSpeak && api.stopSpeak(); } catch { /* */ } hideBubble(); } break;
    case 'notifapp': if (NOTIF) { api.notifOpen(NOTIF); nextNotif(); } break;
    case 'notiftrans': if (NOTIF) { clearTimeout(notifT); transcribeNotif(NOTIF); } break;
    case 'nhtrans': { const it = NHIST.find((x) => x.id === b.dataset.id); if (it) transcribeNotif(it); break; }
    case 'nhreply': { const it = NHIST.find((x) => x.id === b.dataset.id); if (it) { NHREPLY = it.id; renderMain(); setTimeout(() => { const i = document.getElementById('nhIn'); if (i) { api.notchCmd('focus'); i.focus(); } }, 80); } break; }
    case 'nhsend': nhSend(); break;
    case 'nhopen': { const it = NHIST.find((x) => x.id === b.dataset.id); if (it) api.notifOpen(it); break; }
    case 'nhclear': NHIST = []; nhSave(); paintBell(); renderMain(); break;
    case 'nhdel': nhDismiss(d.id); break;
    case 'nhcfg': NHCFG = !NHCFG; if (NHCFG) NHAPPS = null; renderMain(); break;
    case 'nhon': nhCfgSet({ on: !nfCfg().on }); break;
    case 'nhapp': { const sel = nfCfg().apps || []; nhCfgSet({ apps: sel.includes(d.app) ? sel.filter((x) => x !== d.app) : sel.concat(d.app) }); break; }
    case 'nhview': view = 'notifs'; NHSEEN = Date.now(); nhSave(); if (!open) doOpen(); else { renderSideOnly(); renderMain(); } paintBell(); break;
    case 'wasend': waSend(); break;
    case 'wacancel': WAREPLY = null; nextNotif(); break;
    case 'updgo': if (UPD && UPD.available && !UPD.downloading) { UPD = { ...UPD, downloading: true, pct: 0, error: '' }; renderPill(); if (open) paintUpdBtn(); api.updInstall(); } break;
    case 'updhide': updHidden = true; renderPill(); break;
    case 'radd': { const i = document.getElementById('rtext'), tm = document.getElementById('rtime'); const t = i && i.value.trim(); if (!t) { if (i) i.focus(); return; }
      let w; if (tm && tm.value) { const [h, m] = tm.value.split(':').map(Number); w = new Date(); w.setHours(h, m, 0, 0); if (w <= new Date()) w.setDate(w.getDate() + 1); } else w = new Date(Date.now() + 30 * 60000);
      api.action('reminder.add', { text: t, when: w.toISOString() }); i.value = ''; if (tm) tm.value = ''; setMood('success', 2000); break; }
    case 'ghost': { const on = !cfg().ghost; await api.action('settings', { notchCfg: { ghost: on } }); break; }
    case 'clearchat': chat = []; api.action && renderMain(); break;
    case 'iasend': iaSend(); break;
    case 'iaintro': S.settings.iaIntroSeen = true; api.action('settings', { iaIntroSeen: true }); renderMain(); iaScroll(); break;
    case 'iastop': api.agentStop(); if (IA.live) { IA.live.steps.push(['⏹️', 'Cancelando…']); iaLivePaint(); } break;
    case 'iaoff': if (IA.voice) iaOff('notch'); break;
    case 'iaclear': if (IA.sel) { IA.msgs[IA.sel] = []; api.agentReset(IA.sel); } renderMain(); break;
    case 'iareload': IA.list = null; iaLoad(true); renderMain(); break;
    case 'openchat': api.openPanel('chat'); break;
    case 'send': if (text) { ask.value = ''; renderActs(); send(text); } break;
    case 'mic': if (holdMode() && micHoldAt) { micHoldAt = 0; break; } if (KVoice.mode === 'talk') { KVoice.cancel(); setMood('idle'); hideBubble(); renderMain(); } else startTalk(); break;
    case 'ear': { const on = await KVoice.setWake(!KVoice.wakeOn); api.action('settings', { voice: { wake: on } }); renderMain(); renderPill(); if (on) showBubble('reply', `Estou ouvindo! Diga "Ei, ${kname()}" quando precisar.`, 4000); break; }
    case 'claude': { if (!text) return; busy = true; setMood('think'); const r = await api.notchCmd('claude', text); busy = false; ask.value = ''; renderActs(); chat.push({ role: 'kobi', text: r && r.ok ? (r.hidden ? '✨ Mandei para o Claude Code. Ele está fazendo em segundo plano, te aviso quando terminar.' : '✨ Mandei para o Claude Code — ele abriu no terminal.') : r && r.missing ? 'O Claude Code não está instalado neste PC. Instale em claude.com/claude-code para usar essa função.' : 'Não consegui abrir o Claude Code.' }); setMood('success', 3000); renderMain(); break; }
    case 'claude-open': api.notchCmd('claude', 'Olá! O que podemos fazer hoje no meu PC?'); break;
    case 'totask': if (text) { await api.action('task.add', { text }); ask.value = ''; renderActs(); chat.push({ role: 'kobi', text: '✅ Tarefa adicionada!' }); setMood('success', 2500); renderMain(); } break;
    case 'toremind': if (text && await promptRemind(text)) { ask.value = ''; renderActs(); chat.push({ role: 'kobi', text: '⏰ Lembrete criado!' }); renderMain(); } break;
    case 'water': { const w = water(); if (w) { api.action('habit.inc', { id: w.h.id, delta: 1 }); setMood('happy', 2000); } break; }
    case 'tasksapp': api.openTasks(); break;
    case 'panel': api.openPanel(); doClose(true); break;
    case 'panel-routines': api.openPanel('routines'); doClose(true); break;
    case 'tadd': { const n = document.getElementById('tname').value, m = Number(document.getElementById('tmin').value) || 5; api.action('timer.add', { name: n, minutes: m }); document.getElementById('tname').value = ''; document.getElementById('tmin').value = ''; break; }
    case 'sw': api.action('timer.add', { name: (document.getElementById('tname') || {}).value || 'Cronômetro', stopwatch: true }); break;
    case 'habadd': {
      const v = await api.prompt({ title: 'Novo hábito', icon: 'star', fields: [{ key: 'name', label: 'Hábito', placeholder: 'Ex.: Meditar' }, { key: 'goal', label: 'Meta por dia', type: 'number', value: '1' }], submit: 'Criar' });
      if (v && v.name) api.action('habit.add', { name: v.name, goal: v.goal }); break;
    }
  }
});
document.addEventListener('input', (e) => { if (e.target.id === 'ask') renderActs(); });
let voiceTypingT = null, winVoiceUntil = 0;
document.addEventListener('keydown', (e) => {
  if (e.target.id === 'ask' && e.key === 'Enter' && e.target.value.trim()) { const v = e.target.value; e.target.value = ''; renderActs(); if (e.ctrlKey) { e.target.value = v; document.querySelector('[data-act="claude"]').click(); } else send(v); }
  if (e.target.id === 'tnew' && e.key === 'Enter' && e.target.value.trim()) { const v = e.target.value; e.target.value = ''; api.action('task.add', { text: v }); }
});
// digitação por voz do Windows: envia sozinho quando para de chegar texto
document.addEventListener('input', (e) => {
  if (e.target.id !== 'ask' || S.settings.voice.engine !== 'windows' || !S.settings.voice.autoSend) return;
  clearTimeout(voiceTypingT); voiceTypingT = setTimeout(() => { const i = document.getElementById('ask'); if (i && i.value.trim() && document.activeElement === i && Date.now() < winVoiceUntil) { winVoiceUntil = 0; const v = i.value; i.value = ''; send(v, 'voice'); } }, 1800);
});
document.addEventListener('focusin', (e) => { if (e.target.tagName === 'INPUT') api.notchCmd('focus'); });

/* ---------- brincadeiras quando parado ---------- */
function idlePlay() {
  if (!S || !S.settings.kobi.idlePlay || !S.settings.kobi.anim || open || bubble || busy || KVoice.mode === 'talk') return;
  const r = shape.getBoundingClientRect(); const ball = Math.random() < 0.4;
  const el = document.createElement('div'); el.className = ball ? 'ball' : 'fly'; shape.appendChild(el);
  const W = r.width, t0 = performance.now(), dur = ball ? 2600 : 4200; const cx = W / 2;
  const step = (t) => {
    const k = (t - t0) / dur; if (k >= 1) { el.remove(); flyTarget = null; look(); return; }
    let x, y; if (ball) { x = 10 + (W - 20) * k; y = 30 - Math.abs(Math.sin(k * Math.PI * 4)) * 20; } else { x = cx + Math.sin(k * 9) * (W / 2 - 14); y = 18 + Math.sin(k * 23) * 10; }
    el.style.left = x + 'px'; el.style.top = y + 'px';
    flyTarget = { x: (x - cx) * 8, y: (y - 18) * 8 }; look();
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
setInterval(() => { if (Math.random() < 0.5) idlePlay(); }, 45000);

/* ---------- dados ---------- */
let micKey = null;
// "bater palma 2 vezes inicia a rotina" (Voz → Furana → ⚙): o microfone fica ligado ouvindo as palmas
function onClap() {
  if (SEQ || busy || KVoice.speaking || KVoice.mode === 'talk') return; // já falando / tocando a rotina: ignora
  const L = S.routines || []; const r = L.find((x) => x.id === 'jarvis-bomdia') || L.find((x) => (x.steps || []).some((st) => st.t === 'briefing'));
  if (!r) return; setMood('surprised', 1500); api.runRoutine(r.name);
}
function syncClap() { try { KVoice.setClap(!!S.settings.voice.clap, onClap); } catch { /* */ } }
// liga/desliga a escuta do "Ei, Furana" conforme a configuração. Antes só era lida ao abrir o app: ligar no painel
// (ou na primeira configuração) não fazia nada até reiniciar o Furana.
let wakeBooted = false, wakeBusy = false, wakeTry = 0, wakeRetryT = null;
async function wakeSync(force) {
  if (!S || !wakeBooted || wakeBusy) return; const want = !!S.settings.voice.wake;
  if (!force && want === KVoice.wakeOn) return;
  wakeBusy = true; clearTimeout(wakeRetryT);
  let ok = false; try { ok = await KVoice.setWake(want); } catch { ok = false; }
  wakeBusy = false; renderPill();
  if (want && !ok) { wakeTry++; if (wakeTry <= 6) wakeRetryT = setTimeout(() => wakeSync(true), Math.min(60000, 10000 * wakeTry)); }
  else wakeTry = 0;
  if (!!S.settings.voice.wake !== KVoice.wakeOn && !(want && !ok)) wakeSync(false); // mudou de novo enquanto ligava
}
// registro da escuta para o suporte: userData/voz-log.txt (estado + últimos eventos; nada de áudio nem texto enviado a ninguém)
setInterval(() => { try { if (api.voiceLog) api.voiceLog(JSON.stringify({ em: new Date().toISOString(), config: S ? { wake: !!S.settings.voice.wake, nome: kname(), micId: S.settings.voice.micId ? 'escolhido' : 'padrao', stt: S.settings.voice.stt, talkMode: S.settings.talkMode, gravacoes: (S.settings.voice.voiceprints && S.settings.voice.voiceprints.models || []).length, reguaSalva: S.settings.voice.voiceprints && S.settings.voice.voiceprints.thr } : null, estado: KVoice.state(), eventos: KVoice.log.slice(-200) }, null, 1)); } catch { /* */ } }, 30000);
api.onState((s) => { const hadDone = S && (S.timers || []).filter((t) => t.done).length; S = s; try { KVoice.setWarm(holdMode() && s.settings.voice.micId !== 'phone'); } catch { /* */ } syncClap(); wakeSync(false);
  { const v = S.settings.voice; const k = [v.micId, v.noise, v.echo, v.agc].join('|'); if (micKey !== null && k !== micKey) KVoice.restart(); micKey = k; } const nowDone = (S.timers || []).filter((t) => t.done).length; if (nowDone > (hadDone || 0)) { shape.classList.remove('flash'); void shape.offsetWidth; shape.classList.add('flash'); setMood('surprised', 3000); } render(); });
api.onMusic((m) => {
  const sig = (x) => (x && x.ok ? `${x.key}|${x.status}|${x.art || ''}` : 'none');
  const newTrack = m && m.ok && m.title && m.status === 4 && (!M || M.title !== m.title);
  const changed = sig(M) !== sig(m); M = m; if (newTrack) musicFlash = Date.now() + (ghostOn() ? 2000 : 7000); renderPill();
  if (newTrack) setTimeout(renderPill, 7100);
  if (!open || !changed) return;
  if (view === 'music') renderMain();
  else if (view === 'home') { const mp = main.querySelector('.mcolw'); const html = miniPlayer(); if (mp && html) mp.outerHTML = html; else renderMain(); }
});
// "Um instante, senhor": frase pronta que toca enquanto a IA pensa (só no pedido por voz, com a voz do Furana)
const fileUrl = (p) => 'file:///' + String(p).replace(/\\/g, '/').split('/').map((s, i) => (i === 0 ? s : encodeURIComponent(s))).join('/');
let FILLER = null;
// só fala se a IA demorar (> 1,5 s) e no máximo 1 vez a cada 30 s: resposta rápida vem direto, sem "um instante" toda hora
let fillerT = null, fillerAt = 0;
function playFiller(f) {
  const vs = S && S.settings.voice; if (!vs || !vs.premium || vs.tts === false || lastFrom !== 'voice' || !busy || !f || !f.file) return;
  if (Date.now() - fillerAt < 30000) return;
  clearTimeout(fillerT); const asked = busySince;
  fillerT = setTimeout(() => {
    if (!busy || busySince !== asked || KVoice.speaking) return; // a resposta já chegou
    fillerAt = Date.now();
    try { if (FILLER) FILLER.pause(); FILLER = new Audio(fileUrl(f.file)); FILLER.volume = vs.volume == null ? 1 : Math.max(0, Math.min(1, vs.volume)); FILLER.play().catch(() => { FILLER = null; }); } catch { FILLER = null; }
  }, 1500);
}
// rotina do Furana: a saudação (com a piadinha) e o "Iniciando sistemas Stark" tocam na hora, um depois do outro,
// enquanto o clima e as notícias carregam. A apresentação espera a cadeia terminar.
let PRESAY = null;
function playPreSay(list) {
  const vs = S && S.settings.voice; if (!vs || !vs.premium || vs.tts === false || !Array.isArray(list) || !list.length) return;
  const vol = vs.volume == null ? 1 : Math.max(0, Math.min(1, vs.volume));
  PRESAY = (async () => {
    for (const f of list) {
      if (!f || !f.file) continue;
      if (f === list[0]) { setMood('talk', 4000); if (!open) showBubble('reply', f.t, 6000); }
      await new Promise((ok) => { try { const a = new Audio(fileUrl(f.file)); a.volume = vol; FILLER = a; a.onended = a.onerror = () => ok(); a.play().catch(() => ok()); setTimeout(ok, 9000); } catch { ok(); } });
      await new Promise((ok) => setTimeout(ok, 180));
    }
  })();
}// a resposta chegou enquanto o "um instante" ainda toca: espera ele terminar (no máx. 2,5 s) para não cortar no meio
function waitFiller() { const a = FILLER; if (!a || a.ended || a.paused) return Promise.resolve(); return new Promise((ok) => { const t = setTimeout(ok, 2500); a.addEventListener('ended', () => { clearTimeout(t); ok(); }, { once: true }); }); }
api.onNotch(window.__onNotch = (n) => {
  if (n.ask) { send(n.ask, 'voice'); return; }
  if (n.immLive !== undefined) { IMM_LIVE = !!n.immLive; IMM_ON = true; immLiveAt = 0; return; }
  if (n.immAct) {
    const a = n.immAct; const noticiaAgora = () => !!(KCARD && KCARD.card && KCARD.card.type === 'news');
    const pulaParte = () => { SEQ.jump = true; try { KVoice.stop(); } catch { /* */ } if (SEQ.wake) SEQ.wake(); };
    if (a === 'pcscan') startScan(); else if (a === 'pcclean') doClean(false); else if (a === 'pcrecycle') doClean(true); else if (a === 'claude:on') IMM_CLAUDE_OPEN = true; else if (a === 'claude:off') IMM_CLAUDE_OPEN = false;
    // botões das notícias na tela do Furana: "Próxima" corta a manchete que ele está lendo; "Pular notícias" pula todas
    else if (a.startsWith('nw:next')) { if (SEQ) { if (noticiaAgora()) pulaParte(); } else { const f = Number(a.split(':')[2]); if (f > 0 && KVoice.seek) KVoice.seek(f); } }
    else if (a === 'nw:skip') { if (SEQ) { SEQ.skipNews = true; if (noticiaAgora()) pulaParte(); } else if (KVoice.speaking || sayingText) stopTalking(); }
    else if (a === 'stop') { if (KVoice.speaking || sayingText) stopTalking(); }
    return;
  } // pedido digitado no Modo Furana (responde falando, como pela voz)
  if (n.filler) playFiller(n.filler);
  if (n.preSay) playPreSay(n.preSay);
  if (n.eye) { eye = { x: n.eye.dx, y: n.eye.dy }; if (!flyTarget) look(); }
  if (n.open) { view = n.view || 'home'; if (open) { renderSideOnly(); renderMain(); } doOpen(); setTimeout(() => { const i = document.getElementById('ask'); if (i) { api.notchCmd('focus'); i.focus(); } }, 200); }
  if (n.talk) {
    // segurar para falar: se ele está falando, o toque já cala na hora. Toque rápido = só para de falar;
    // continuou segurando = para e já fica te ouvindo enquanto segura
    // apertar e falar (toggle): aperta uma vez para abrir e conversar; aperta de novo para parar e fechar
    if (n.hold) { if (KVoice.speaking || speakingNow || sayingText) stopTalking(); pttDownAt = Date.now(); pttStart = startTalk(true); }
    else if (KVoice.mode === 'talk' || busy || KVoice.speaking || speakingNow || sayingText || (bubble && (bubble.kind === 'listen' || bubble.kind === 'think' || bubble.kind === 'heard'))) { cancelRequest(); }
    else startTalk(false);
  }
  if (n.volChanged) onVolChanged(n.volChanged);
  if (n.alarm) showAlarm(n.alarm);
  if (n.alarmClear && RING_ALARM && (!n.alarmClear.id || RING_ALARM.id === n.alarmClear.id)) clearAlarm();
  if (n.volShow) showVol(n.volShow);
  if (n.rec) recUpdate(n.rec);
  if (n.inv) invUpdate(n.inv);
  if (n.micCheck) { try { KVoice.micCheck(true); } catch { /* */ } }
  if (n.shelfProg && SHELF.dl) { Object.assign(SHELF.dl, n.shelfProg); const pb = document.querySelector('.shpb i'); if (pb && n.shelfProg.step === 'down' && !pb.parentElement.classList.contains('ind')) { pb.style.width = n.shelfProg.pct + '%'; const sm = document.querySelector('[data-pct]'); if (sm) sm.textContent = Math.round(n.shelfProg.pct) + '%'; } else if (open && view === 'clip') renderMain(); }
  if (n.shelfHot === true) accepting = true; // o processo principal já liberou o mouse (arquivo chegando)
  if (n.shelfHot === false) setTimeout(() => { if (!DROP && !open && !bubble && !overShape && !NOTIF) { accepting = true; setAccept(false); } }, 250);
  if (n.dragEnd) { document.body.classList.remove('ndrag'); nDragged = Date.now(); nDrag = null; setMood('happy', 1500); }
  if (n.pcscanStart) setTimeout(startScan, 250);
  if (n.memfx) startMemfx(n.memfx);
  if ('download' in n) { DOWNLOAD = n.download; renderPill(); }
  if ('phoneMic' in n) { PHONEMIC = !!n.phoneMic; renderPill(); }
  if ('autoGhost' in n) { autoGhost = !!n.autoGhost; applyCfg(); }
  if (n.phoneWake) { if (KVoice.speaking) stopTalking(); liveText = ''; setMood('listen'); showBubble('listen', '📱 Ouvindo pelo celular…'); }
  if (n.phoneHeard) { if (KVoice.speaking) stopTalking(); KVoice.inject(n.phoneHeard); }
  // toque rápido (sem segurar): cancela tudo o que ele estiver fazendo (falando, ouvindo, pensando) e não fica ouvindo
  if (n.talkRelease && pttDownAt && Date.now() - pttDownAt < 380) { pttDownAt = 0; Promise.resolve(pttStart).then(() => cancelRequest()); }
  else if (n.talkRelease) { pttDownAt = 0; setTimeout(() => KVoice.release(), 150); } // soltou o atalho: um tiquinho depois, para não cortar a última palavra
  if (n.thinking && !busy) { busy = true; busySince = Date.now(); setMood('think'); if (!open && bubble && bubble.kind === 'think') hideBubble(); renderPill(); }
  if (n.reply) onReply(n.reply);
  if (n.mood) setMood(n.mood, 4000);
  if (n.musicCard) showMusicCard(n.musicCard);
  if (n.notif) showNotif(n.notif);
  // MacBook com entalho de câmera: o entalho fechado contorna a câmera (Furana à esquerda, hora à direita)
  if (n.hwNotch !== undefined) { document.documentElement.classList.toggle('hwnotch', !!n.hwNotch); if (n.hwNotch) document.documentElement.style.setProperty('--hwh', Math.round(n.hwNotch.h) + 'px'); try { renderPill(); } catch { /* */ } }
  if (n.voicePause !== undefined) { KVoice.setPaused(n.voicePause); clearTimeout(pauseT); if (n.voicePause) pauseT = setTimeout(() => KVoice.setPaused(false), 90000); }
  if (n.clips) {
    const novo = n.clips[0] !== clipList[0] ? n.clips[0] : ''; clipList = n.clips;
    // copiou um link do YouTube/Instagram: em Copiados aparece "Link copiado · Deseja baixar o vídeo?"
    const m = novo && novo.length < 600 && mediaOf(novo);
    if (m && !SHELF.dl) { SHELF.yt = { ...m, clip: true }; setMood('happy', 1500); if (open && view === 'clip') toastNotch('🔗 Link copiado! Quer baixar o vídeo?'); }
    if (open && view === 'clip') renderMain();
  }
  // modo imersivo aberto: manda o nível da voz e o que está acontecendo para a tela cheia (~12x por segundo)
  if (n.imm !== undefined) {
    clearInterval(immT); immT = null; if (!n.imm) { IMM_LIVE = false; IMM_ON = false; IMM_CLAUDE = null; IMM_CLAUDE_OPEN = false; if (immLoopTalk && KVoice.mode === 'talk') KVoice.cancel(); immLoopTalk = false; }
    if (n.imm) immT = setInterval(() => {
      const lastK = [...chat].reverse().find((m) => m.role === 'kobi');
      // Modo Furana: além da voz, manda a conversa recente (vira o histórico e as "janelas") e a tarefa em andamento
      const log = chat.slice(-14).map((m) => ({ role: m.role, text: String(m.text || '').slice(0, 1500), at: m.at || 0 }));
      api.immState({ level: KVoice.level || 0, mode: KVoice.mode, speaking: !!KVoice.speaking, busy: !!busy, say: lastK && Date.now() - (lastK.at || 0) < 120e3 ? lastK.text : '', heard: immHeard(), heardAt: immHeardAt, draft: immDraftTxt(), draftAt: immDraftAt, armed: immArmed(), log, work: WORKING || null, live: IMM_LIVE, wl: IMM_ON && !IMM_LIVE, claude: IMM_CLAUDE, scan: immScan(), prog: KVoice.progress ? KVoice.progress() : null, src: (REPLY_EXTRA && REPLY_EXTRA.sources || []).slice(0, 4).map((s) => ({ host: s.host, title: s.title, url: s.url })), img: REPLY_EXTRA && REPLY_EXTRA.img || '', card: KCARD && KCARD.card ? (KCARD.card.type === 'news' ? { type: 'news', text: KCARD.text, items: (KCARD.card.items || []).slice(0, 6) } : { ...KCARD.card, text: KCARD.text }) : null });
    }, 80);
  }
  if (n.work !== undefined) { WORKING = n.work || null; if (WORKING) setMood('think'); renderPill(); }
});
setInterval(() => {
  if (!S) return;
  document.querySelectorAll('[data-tid]').forEach((el) => { const t = (S.timers || []).find((x) => x.id === el.dataset.tid); if (t) el.textContent = fmt(timerLeft(t)); });
  document.querySelectorAll('[data-mp]').forEach((el) => { if (M && M.dur) el.style.width = (mpos() / M.dur) * 100 + '%'; });
  if (WORKING) { const w = pill.querySelector('.live.work .wt'); if (w) { const s = Math.floor((Date.now() - WORKING.at) / 1000), left = WORKING.eta - s; w.textContent = left > 0 ? '~' + left + 's' : s + 's'; } }
  { const k = pill.querySelector('.live.clk'); if (k) k.textContent = hm(new Date()); }
  { const sw = pill.querySelector('.live.swap'); if (sw) { const a = sw.querySelector('.face.a'); if (a) a.textContent = hm(new Date()); const f = swapFace(); if ((sw.dataset.face || (sw.querySelector('.face.b').style.zIndex === '2' ? 'b' : 'a')) !== f) swapTo(sw, f); } }
  if (cfg().live.clock && !open && !bubble) { const c = pill.querySelector('.live'); if (c && /^\d\d:\d\d$/.test(c.textContent)) c.textContent = hm(new Date()); }
}, 1000);
// sono: depois de muito tempo sem mexer o mouse, o Furana cochila
let lastMove = Date.now(); document.addEventListener('mousemove', () => { lastMove = Date.now(); if (mood === 'sleep') setMood('idle'); });
api.onUpd((u) => { UPD = u; renderPill(); if (open) paintUpdBtn(); });
api.updStatus().then((u) => { UPD = u; if (S) renderPill(); }).catch(() => { /* */ });
// entalho no canto: o Furana avisou que o mouse encostou na lateral — aparece e abre (igual passar o mouse)
// canto: o Furana acorda o entalho; se o mouse não chegar a entrar na janela (saiu rápido do cantinho), volta a esconder sozinho
let cwT = null, cwMoved = false;
document.addEventListener('mousemove', () => { cwMoved = true; }, true);
function cornerSleep() { if (cwMoved) return; if (bubble || NOTIF) { cwT = setTimeout(cornerSleep, 1500); return; } overShape = false; clearTimeout(openT); shape.classList.remove('hov'); doClose(); setAccept(false); reportHitRect(true); }
api.onNotch((n) => {
  if (!n) return;
  if (n.ghostWake && !open && !overShape) {
    overShape = true; shape.classList.add('hov'); setAccept(true); reportHitRect(true);
    clearTimeout(closeT);
    if (cfg().open === 'hover') openT = setTimeout(() => { if (!bubble) doOpen(); }, cfg().hoverDelay || 120);
    return;
  }
  if (n.hoverEnter && !open && !overShape && !kPlay) {
    if (cornerOn() && !bubble && !NOTIF && !shape.classList.contains('hov')) return;
    overShape = true; shape.classList.add('hov'); setAccept(true); clearTimeout(closeT); reportHitRect(false);
    if (cfg().open === 'hover' && !bubble && !NOTIF && !(REC && REC.on)) openT = setTimeout(() => { if (!bubble) doOpen(); }, cfg().hoverDelay || 120);
    return;
  }
  if (n.hoverLeave && !kPlay) {
    overShape = false; clearTimeout(openT);
    if (cornerOn() && !open) shape.classList.remove('hov');
    closeT = setTimeout(() => {
      if (!overShape) {
        doClose();
        if (!open && (!bubble || !keepAccept())) setAccept(false);
        reportHitRect(true);
      }
    }, cfg().closeDelay || 450);
    return;
  }
  if (!n.cornerWake || open || overShape) return;
  overShape = true; shape.classList.add('hov'); setAccept(true); reportHitRect(true);
  clearTimeout(closeT); cwMoved = false; clearTimeout(cwT); cwT = setTimeout(cornerSleep, 1400);
  if (cfg().open === 'hover') openT = setTimeout(() => { if (!bubble) doOpen(); }, cfg().hoverDelay || 120);
});
api.onNotch((n) => { if (n.eye) { if (mood === 'sleep') setMood('idle'); lastEyeAt = Date.now(); } });
let lastEyeAt = Date.now();
setInterval(() => { if (S && S.settings.kobi.anim && mood === 'idle' && !busy && !bubble && Date.now() - lastEyeAt > 5 * 60e3) setMood('sleep'); }, 20000);

function prewarm() { if (open || !S) return; try { renderSideOnly(); renderMain(); main.getBoundingClientRect(); } catch { /* */ } }
// ao passar o mouse (antes de abrir), já deixa o conteúdo pronto
shape.addEventListener('pointerenter', () => { if (!open) requestAnimationFrame(prewarm); });
(async function () {
  [S, M] = await Promise.all([api.getState(), api.getMusic()]);
  chat = (await api.getChat()).slice(-12).map((m) => ({ role: m.role, text: m.text }));
  render();
  prewarm(); setTimeout(prewarm, 2500);
  if (holdMode() && S.settings.voice.micId !== 'phone') KVoice.setWarm(true);
  // "Ei, Furana": se o microfone/modelo não abrir agora (PC acabando de ligar, fone Bluetooth conectando), tenta de novo.
  // Antes, uma falha aqui gravava "escuta desligada" para sempre, sem avisar — o chamado nunca mais acordava.
  wakeBooted = true; if (S.settings.voice.wake) wakeSync(true);
  syncClap();
  setTimeout(() => KVoice.loadModel().catch(() => {}), 4000); // pré-carrega o modelo de voz
})();
// prévia das animações (Configurações > Entalho): desce, mostra a animação escolhida por uns segundos e sobe
var ANIM_OV = null, animPrevT = 0; // var: o showBubble pode rodar antes desta linha
api.onNotch((n) => {
  if (!n || !n.animPreview || open) return;
  if (KVoice.mode === 'talk' || KVoice.speaking || busy) return; // você está falando com ele: não atrapalha
  ANIM_OV = { enter: n.animPreview.enter, listen: n.animPreview.listen, color: n.animPreview.color };
  clearTimeout(animPrevT);
  if (bubble) hideBubbleSilently();
  shape.classList.remove('talk', 'listening');
  requestAnimationFrame(() => {
    showBubble('listen', 'Prévia da animação');
    animPrevT = setTimeout(() => { ANIM_OV = null; if (bubble && bubble.kind === 'listen' && KVoice.mode !== 'talk') hideBubble(); }, 3200);
  });
});