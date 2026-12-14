// Celular: página do Furana na rede local (QR Code) + calendário para o iPhone + leitura do Google Agenda (iCal).
const http = require('http');
const os = require('os');
const crypto = require('crypto');
const QR = require('qrcode');

const PORT = 8766;
const fs = require('fs'); const path = require('path');
// quando o iPhone/celular busca a agenda ou abre a página (para mostrar "Conectado" no PC)
const seen = { ics: 0, icsDevice: '', page: 0, pageDevice: '' };
const deviceOf = (ua) => /iPhone/i.test(ua) ? 'iPhone' : /iPad/i.test(ua) ? 'iPad' : /Android/i.test(ua) ? 'Android' : /Macintosh/i.test(ua) ? 'Mac' : /Windows/i.test(ua) ? 'Windows' : 'celular';
let C = null, server = null;

// IP da placa que sai para a internet (Wi-Fi/cabo de verdade). "Conectar" um socket UDP não manda nada pela rede,
// só pergunta ao sistema qual placa ele usaria. Evita o QR apontar para VPN/Radmin/Hamachi/adaptador virtual.
let routeIP = '';
function refreshRouteIP() {
  try {
    const s = require('dgram').createSocket('udp4');
    s.on('error', () => { try { s.close(); } catch { /* */ } });
    s.connect(53, '1.1.1.1', () => { try { const a = s.address().address; if (a && !/^(0\.|127\.)/.test(a)) routeIP = a; } catch { /* */ } try { s.close(); } catch { /* */ } });
  } catch { /* */ }
}
refreshRouteIP(); setInterval(refreshRouteIP, 60e3).unref();
const VIRTUAL = /vEthernet|VirtualBox|VMware|WSL|Hyper-V|Loopback|Bluetooth|Radmin|Hamachi|ZeroTier|Tailscale|\bTAP\b|\bTUN\b|OpenVPN|WireGuard|NordLynx|ProtonVPN|Npcap|Docker/i;
function lanIP() {
  const nets = os.networkInterfaces(); const cands = [];
  for (const [name, list] of Object.entries(nets)) for (const n of list || []) {
    if (n.family !== 'IPv4' || n.internal) continue;
    if (VIRTUAL.test(name)) continue;
    if (/^169\.254\./.test(n.address)) continue; // sem rede (APIPA)
    cands.push({ name, ip: n.address, pri: /wi-?fi|wlan|wireless|ethernet/i.test(name) ? 0 : 1, lan: /^192\.168\./.test(n.address) ? 0 : /^10\./.test(n.address) ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(n.address) ? 2 : 3 });
  }
  if (routeIP && cands.some((c) => c.ip === routeIP)) return routeIP; // a placa da internet, se for uma placa de verdade
  cands.sort((a, b) => a.pri - b.pri || a.lan - b.lan); return cands[0] ? cands[0].ip : '127.0.0.1';
}
function token() { const s = C.getState().settings; if (!s.phone.token) C.apply('settings', { phone: { token: crypto.randomBytes(9).toString('base64url') } }); return C.getState().settings.phone.token; }
function urls() { const t = token(); const base = `http://${lanIP()}:${PORT}`; return { page: `${base}/?k=${t}`, mic: `https://${lanIP()}:${PORT + 1}/?k=${t}&tab=mic`, ics: `webcal://${lanIP()}:${PORT}/kobi.ics?k=${t}`, icsHttp: `${base}/kobi.ics?k=${t}` }; }
// certificado próprio (o navegador só libera o microfone em página https)
function certFor() {
  const file = path.join(require('electron').app.getPath('userData'), 'phone-cert.json');
  try { const c = JSON.parse(fs.readFileSync(file, 'utf8')); if (c.key && c.cert && c.until > Date.now() + 864e5 * 30) return c; } catch { /* */ }
  const pems = require('selfsigned').generate([{ name: 'commonName', value: 'Furana no seu PC' }], { days: 3650, keySize: 2048, algorithm: 'sha256' });
  const c = { key: pems.private, cert: pems.cert, until: Date.now() + 864e5 * 3650 };
  try { fs.writeFileSync(file, JSON.stringify(c)); } catch { /* */ }
  return c;
}
async function qr(text) { return QR.toDataURL(text, { margin: 1, width: 360, color: { dark: '#0b0b10', light: '#ffffff' } }); }

/* ---------- calendário .ics (tarefas com data + lembretes) ---------- */
const icsDate = (d) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsEsc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
function buildICS() {
  const S = C.getState(); const name = S.settings.notchName || 'Furana'; const now = icsDate(Date.now());
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Furana//PT-BR', `X-WR-CALNAME:${icsEsc(name)}`, 'X-PUBLISHED-TTL:PT15M', 'REFRESH-INTERVAL;VALUE=DURATION:PT15M', 'CALSCALE:GREGORIAN'];
  const ev = (uid, title, start, dur, desc, alarmMin) => {
    L.push('BEGIN:VEVENT', `UID:${uid}@kobi`, `DTSTAMP:${now}`, `DTSTART:${icsDate(start)}`, `DTEND:${icsDate(new Date(start).getTime() + dur)}`, `SUMMARY:${icsEsc(title)}`);
    if (desc) L.push(`DESCRIPTION:${icsEsc(desc)}`);
    if (alarmMin != null) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(title)}`, `TRIGGER:-PT${Math.max(0, alarmMin)}M`, 'END:VALARM');
    L.push('END:VEVENT');
  };
  for (const t of S.tasks) if (!t.done && t.due) ev('t-' + t.id, '✅ ' + t.text, t.due, t.dueTime ? 30 * 60000 : 15 * 60000, t.notes, t.remindBefore != null ? t.remindBefore : t.dueTime ? 0 : null);
  for (const r of S.reminders) ev('r-' + r.id, '⏰ ' + r.text, r.when, 15 * 60000, '', 0);
  L.push('END:VCALENDAR'); return L.join('\r\n');
}

/* ---------- Google Agenda (endereço secreto iCal) ---------- */
function parseICS(txt) {
  const lines = txt.replace(/\r\n[ \t]/g, '').split(/\r?\n/); const out = []; let cur = null;
  const toDate = (v, params) => {
    if (/^\d{8}$/.test(v)) return { d: new Date(+v.slice(0, 4), +v.slice(4, 6) - 1, +v.slice(6, 8)), allDay: true };
    const m = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/); if (!m) return null;
    const args = [+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]];
    return { d: m[7] ? new Date(Date.UTC(...args)) : new Date(...args), allDay: false }; // sem Z: hora local (aproximação para TZID)
  };
  const unesc = (v) => v.replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\n/gi, ' ').replace(/\\\\/g, '\\');
  for (const l of lines) {
    if (l === 'BEGIN:VEVENT') cur = { exdates: [] }; else if (l === 'END:VEVENT') { if (cur && cur.start) out.push(cur); cur = null; }
    else if (cur) {
      const i = l.indexOf(':'); if (i < 0) continue; const key = l.slice(0, i); const val = l.slice(i + 1);
      const [k] = key.split(';');
      if (k === 'SUMMARY') cur.title = unesc(val);
      if (k === 'LOCATION') cur.location = unesc(val);
      if (k === 'DTSTART') { const r = toDate(val); if (r) { cur.start = r.d.toISOString(); cur.allDay = r.allDay; } }
      if (k === 'DTEND') { const r = toDate(val); if (r) cur.end = r.d.toISOString(); }
      if (k === 'RRULE') cur.rrule = val;
      if (k === 'EXDATE') val.split(',').forEach((x) => { const r = toDate(x); if (r) cur.exdates.push(r.d.getTime()); });
      if (k === 'RECURRENCE-ID') { const r = toDate(val); if (r) cur.recurId = r.d.getTime(); }
      if (k === 'STATUS') cur.status = val;
      if (k === 'UID') cur.uid = val;
    }
  }
  return out;
}
// repete os eventos recorrentes (RRULE) dentro da janela [from, to]
function expandEvents(evs, from, to) {
  const moved = new Set(evs.filter((e) => e.recurId).map((e) => (e.uid || '') + '|' + e.recurId));
  const out = [];
  const DAY = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
  for (const e of evs) {
    if (e.status === 'CANCELLED') continue;
    const s0 = new Date(e.start); const dur = e.end ? new Date(e.end) - s0 : 0;
    const push = (d) => { const t = d.getTime(); if (t + dur < from || t > to) return; if (e.exdates.includes(t) || (!e.recurId && moved.has((e.uid || '') + '|' + t))) return; out.push({ ...e, start: d.toISOString(), end: dur ? new Date(t + dur).toISOString() : undefined }); };
    if (!e.rrule) { push(s0); continue; }
    const R = Object.fromEntries(e.rrule.split(';').map((p) => p.split('=')));
    const freq = R.FREQ; const iv = Math.max(1, +R.INTERVAL || 1); const count = +R.COUNT || 0;
    let until = Infinity; if (R.UNTIL) { const m = R.UNTIL.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})Z?)?/); if (m) until = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 23), +(m[5] || 59), +(m[6] || 59)); }
    const days = R.BYDAY ? R.BYDAY.split(',').map((d) => DAY[d.slice(-2)]).filter((x) => x != null) : null;
    let n = 0;
    const emit = (d) => { if (d.getTime() > until || (count && n >= count)) return false; if (d >= s0) { n++; push(d); } return d.getTime() <= to; };
    if (freq === 'WEEKLY') {
      const wk = new Date(s0); wk.setDate(wk.getDate() - wk.getDay()); // domingo da 1ª semana
      for (let w = 0; w < 600; w++) {
        let go = true;
        for (const dd of (days || [s0.getDay()]).slice().sort()) { const d = new Date(wk); d.setDate(wk.getDate() + dd); d.setHours(s0.getHours(), s0.getMinutes(), s0.getSeconds()); if (!emit(d)) { go = false; break; } }
        if (!go) break; wk.setDate(wk.getDate() + 7 * iv);
      }
    } else if (freq === 'DAILY' || freq === 'MONTHLY' || freq === 'YEARLY') {
      for (let k = 0; k < 2000; k++) {
        const d = new Date(s0);
        if (freq === 'DAILY') d.setDate(s0.getDate() + k * iv); else if (freq === 'MONTHLY') d.setMonth(s0.getMonth() + k * iv); else d.setFullYear(s0.getFullYear() + k * iv);
        if (freq !== 'DAILY' && d.getDate() !== s0.getDate()) continue; // dia 31 em mês curto
        if (!emit(d)) break;
      }
    } else push(s0);
  }
  return out;
}
// várias agendas: um link iCal por linha (ou separados por espaço/vírgula). Junta os eventos de todas.
async function syncGoogle() {
  const S = C.getState(); const raw = String(S.settings.gcal.ics || '').trim(); if (!raw) return { ok: false, error: 'Cole o endereço secreto iCal da sua agenda.' };
  const bad = (u) => !/^https:\/\/[^\s/]+\/\S+/i.test(u) || /^https:\/\/(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(u);
  const urls = [...new Set(raw.split(/[\s,;]+/).map((u) => u.trim().replace(/^webcal:\/\//i, 'https://')).filter(Boolean))].slice(0, 40); // links do iCloud/Outlook às vezes vêm como webcal://
  if (!urls.length || urls.every(bad)) return { ok: false, error: 'Cole o link iCal (.ics) da agenda: Google, Outlook ou iCloud.' };
  const from = Date.now() - 864e5, to = Date.now() + 30 * 864e5;
  const res = await Promise.all(urls.filter((u) => !bad(u)).map(async (url) => {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error('HTTP ' + r.status);
      const txt = await r.text(); if (!/BEGIN:VCALENDAR/.test(txt)) throw new Error('esse link não é de uma agenda (.ics)');
      return { evs: expandEvents(parseICS(txt), from, to) };
    } catch (e) { return { err: String(e.message || e) }; }
  }));
  const okN = res.filter((x) => x.evs).length;
  if (!okN) return { ok: false, error: 'Não consegui ler a agenda: ' + (res[0] && res[0].err) };
  const seen = new Set();
  const list = res.flatMap((x) => x.evs || []).sort((a, b) => new Date(a.start) - new Date(b.start))
    .map((e) => ({ id: 'g-' + (e.uid || e.title) + '-' + e.start, title: e.title || '(sem título)', start: e.start, end: e.end, allDay: e.allDay, location: e.location || undefined }))
    .filter((e) => !seen.has(e.id) && seen.add(e.id)).slice(0, 300); // o mesmo evento em duas agendas aparece uma vez só
  C.setEvents(list); C.apply('settings', { gcal: { lastSync: Date.now() } });
  return { ok: true, count: list.length, calendars: okN, failed: res.length - okN };
}
function googleAddUrl(t) {
  const start = new Date(t.due || Date.now()); const end = new Date(start.getTime() + 30 * 60000);
  const f = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: t.text, dates: `${f(start)}/${f(end)}`, details: (t.notes || '') + '\n— criado pelo Furana' });
}

/* ---------- página do celular (src/phone.html) ---------- */
function phonePage(S) {
  const name = String(S.settings.notchName || 'Furana').replace(/[<>&"]/g, '');
  return fs.readFileSync(path.join(__dirname, 'src', 'phone.html'), 'utf8').split('__NAME__').join(name).split('__TOKEN__').join(S.settings.phone.token);
}
function saveSeen() { const now = Date.now(); if (now - (saveSeen.t || 0) < 60000) return; saveSeen.t = now; try { C.apply('settings', { phone: { seenIcs: seen.ics || undefined, seenIcsDevice: seen.icsDevice || undefined, seenPage: seen.page || undefined, seenPageDevice: seen.pageDevice || undefined } }); } catch { /* */ } }
function status() { const p = C.getState().settings.phone || {}; return { ics: seen.ics || p.seenIcs || 0, icsDevice: seen.icsDevice || p.seenIcsDevice || '', page: seen.page || p.seenPage || 0, pageDevice: seen.pageDevice || p.seenPageDevice || '', mic: seen.mic || 0, https: !!server2 }; }
/* ---------- página antiga (não usada) ---------- */
function page(name) {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#000"><title>${name}</title>
<style>*{box-sizing:border-box;margin:0}body{background:#000;color:#fff;font-family:-apple-system,system-ui,sans-serif;padding:max(18px,env(safe-area-inset-top)) 16px 30px}
h1{font-size:28px;font-weight:800;display:flex;align-items:center;gap:10px}.sub{color:#8a8a92;margin:4px 0 18px}
.card{background:#141416;border:1px solid #222;border-radius:18px;padding:14px;margin-bottom:14px}.row{display:flex;gap:8px}
input,select{flex:1;min-width:0;background:#1d1d21;border:1px solid #2a2a2f;color:#fff;border-radius:12px;padding:12px;font-size:16px}
button{background:#A855F7;color:#000;border:0;border-radius:12px;padding:12px 14px;font-weight:800;font-size:15px}
.b2{background:#26262b;color:#fff}.it{display:flex;align-items:center;gap:12px;padding:11px 2px;border-bottom:1px solid #1f1f23}.it:last-child{border:0}
.ck{width:24px;height:24px;border-radius:50%;border:2px solid #555;flex:none;background:none;padding:0}.t{flex:1}.t small{display:block;color:#8a8a92;font-size:12px}
.lbl{font-size:12px;font-weight:700;color:#8a8a92;letter-spacing:.06em;text-transform:uppercase;margin:6px 2px 8px}.msg{color:#A855F7;font-size:14px;margin-top:8px;min-height:18px}
.bubble{background:#1d1d21;border-radius:14px;padding:10px 12px;margin-top:8px;font-size:15px;line-height:1.4}.tabs{display:flex;gap:6px;margin-bottom:12px}.tabs button{flex:1;padding:9px}</style></head>
<body><h1>🤖 ${name}</h1><div class="sub">Conectado ao seu PC</div>
<div class="card"><div class="lbl">Falar com ${name}</div><div class="row"><input id="say" placeholder="Ex.: toca uma música, timer de 10 min"><button onclick="talk()">➤</button></div><div id="reply"></div></div>
<div class="card"><div class="tabs"><button id="tb1" onclick="mode='task';tabs()">Tarefa</button><button id="tb2" class="b2" onclick="mode='rem';tabs()">Lembrete</button></div>
<div class="row"><input id="txt" placeholder="O que fazer?"></div><div class="row" style="margin-top:8px"><input id="when" type="datetime-local"><button onclick="add()">Adicionar</button></div><div class="msg" id="msg"></div></div>
<div class="card"><div class="lbl">Tarefas</div><div id="tasks"></div></div><div class="card"><div class="lbl">Próximos lembretes</div><div id="rems"></div></div>
<div class="card"><div class="lbl">iPhone</div><button class="b2" style="width:100%" onclick="location.href=ICS">📅 Assinar calendário do ${name} no iPhone</button><div class="sub" style="margin-top:8px;font-size:13px">Suas tarefas com data e lembretes aparecem no app Calendário com alerta. Atualiza quando o iPhone está no mesmo Wi-Fi do PC.</div></div>
<script>const K=new URLSearchParams(location.search).get('k');const ICS='webcal://'+location.host+'/kobi.ics?k='+K;let mode='task';
function tabs(){tb1.className=mode==='task'?'':'b2';tb2.className=mode==='rem'?'':'b2';txt.placeholder=mode==='task'?'O que fazer?':'Do que lembrar?'}
const api=(p,b)=>fetch(p+(p.includes('?')?'&':'?')+'k='+K,b?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}:{}).then(r=>r.json());
const esc=s=>String(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
async function load(){const s=await api('/api/state');tasks.innerHTML=s.tasks.map(t=>'<div class="it"><button class="ck" onclick="done(\\''+t.id+'\\')"></button><div class="t">'+esc(t.text)+(t.due?'<small>'+new Date(t.due).toLocaleString('pt-BR',{weekday:'short',day:'2-digit',hour:'2-digit',minute:'2-digit'})+'</small>':'')+'</div></div>').join('')||'<div class="sub">Tudo feito 🎉</div>';
rems.innerHTML=s.reminders.map(r=>'<div class="it"><div class="t">'+esc(r.text)+'<small>'+new Date(r.when).toLocaleString('pt-BR',{weekday:'short',day:'2-digit',hour:'2-digit',minute:'2-digit'})+'</small></div></div>').join('')||'<div class="sub">Nenhum</div>'}
async function add(){if(!txt.value.trim())return;const w=when.value?new Date(when.value).toISOString():null;if(mode==='rem'&&!w){msg.textContent='Escolha data e hora';return}
await api(mode==='task'?'/api/task':'/api/reminder',{text:txt.value,when:w});txt.value='';msg.textContent='✅ Adicionado no PC';setTimeout(()=>msg.textContent='',2500);load()}
async function done(id){await api('/api/done',{id});load()}
async function talk(){if(!say.value.trim())return;const q=say.value;say.value='';reply.innerHTML='<div class="bubble" style="opacity:.6">'+esc(q)+'</div><div class="bubble">…</div>';const r=await api('/api/say',{text:q});reply.innerHTML='<div class="bubble" style="opacity:.6">'+esc(q)+'</div><div class="bubble">🤖 '+esc(r.text)+'</div>';load()}
say.addEventListener('keydown',e=>{if(e.key==='Enter')talk()});load();setInterval(load,15000);</script></body></html>`;
}

let server2 = null;
function start() {
  if (server) return;
  server = http.createServer(handle);
  server.on('error', () => { server = null; });
  server.listen(PORT, '0.0.0.0');
  // a mesma página em https (porta +1), para o microfone do celular
  setTimeout(() => {
    try { const c = certFor(); server2 = require('https').createServer({ key: c.key, cert: c.cert }, handle); server2.on('error', () => { server2 = null; }); server2.listen(PORT + 1, '0.0.0.0'); } catch { server2 = null; }
  }, 50);
}
async function handle(req, res) {
  {
    const u = new URL(req.url, 'http://x'); const S = C.getState();
    const ok = u.searchParams.get('k') && u.searchParams.get('k') === S.settings.phone.token;
    if (!ok) { res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Acesso negado. Escaneie o QR Code no Furana.'); return; }
    const json = (o) => { res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(o)); };
    const body = () => new Promise((r) => { let b = ''; req.on('data', (d) => { b += d; if (b.length > 1e5) req.destroy(); }); req.on('end', () => { try { r(JSON.parse(b || '{}')); } catch { r({}); } }); });
    try {
      if (u.pathname === '/') { seen.page = Date.now(); seen.pageDevice = deviceOf(req.headers['user-agent'] || ''); saveSeen(); res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(phonePage(S)); return; }
      if (u.pathname === '/kobi.js') { res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }); res.end(fs.readFileSync(path.join(__dirname, 'src', 'kobi.js'), 'utf8')); return; }
      if (u.pathname === '/api/music' && req.method === 'GET') return json(C.music.get());
      if (u.pathname === '/api/pc') return json(await C.sysInfo());
      if (u.pathname === '/kobi.ics') { seen.ics = Date.now(); seen.icsDevice = deviceOf(req.headers['user-agent'] || ''); saveSeen(); res.writeHead(200, { 'Content-Type': 'text/calendar; charset=utf-8' }); res.end(buildICS()); return; }
      if (u.pathname === '/api/state') { seen.page = Date.now(); return json({ tasks: S.tasks.filter((t) => !t.done).slice(0, 30), reminders: S.reminders.filter((r) => new Date(r.when) > new Date()).sort((a, b) => new Date(a.when) - new Date(b.when)).slice(0, 15), look: S.settings.kobi, chat: (C.getChat ? C.getChat() : []).slice(-20).map((m) => ({ role: m.role, text: m.text })) }); }
      if (req.method === 'POST' && u.pathname === '/api/audio') {
        // pedacinhos de som (16 kHz, 16 bits) do celular usado como microfone
        const chunks = []; let n = 0; for await (const c of req) { n += c.length; if (n > 2e5) break; chunks.push(c); }
        seen.mic = Date.now(); if (C.phoneAudio) C.phoneAudio(Buffer.concat(chunks)); return json({ ok: true });
      }
      if (req.method === 'POST') {
        const b = await body();
        if (u.pathname === '/api/task') { C.apply('task.add', { text: String(b.text || '').slice(0, 300), due: b.when || null, dueTime: !!b.when }); C.notifyPhone('📱 Tarefa do celular: ' + b.text); return json({ ok: true }); }
        if (u.pathname === '/api/reminder') { C.apply('reminder.add', { text: String(b.text || '').slice(0, 300), when: b.when }); C.notifyPhone('📱 Lembrete do celular: ' + b.text); return json({ ok: true }); }
        if (u.pathname === '/api/done') { C.apply('task.toggle', { id: b.id }); return json({ ok: true }); }
        if (u.pathname === '/api/micping') { seen.mic = Date.now(); return json({ ok: true }); }
        if (u.pathname === '/api/mic') { seen.mic = Date.now(); if (C.phoneMic) C.phoneMic(b.wake ? null : String(b.text || '').slice(0, 500), !!b.wake); return json({ ok: true }); }
        if (u.pathname === '/api/say') { const r = await C.chat(String(b.text || '').slice(0, 500), 'phone'); return json({ text: r.text, mood: r.mood }); }
        if (u.pathname === '/api/music') { const c = String(b.cmd || ''); if (/^(toggle|next|prev|volup|voldown)$/.test(c)) C.musicCmd(c); return json({ ok: true }); }
      }
      res.writeHead(404); res.end();
    } catch (e) { res.writeHead(500); res.end(String(e.message || e)); }
  }
}
function stop() { if (server) { server.close(); server = null; } if (server2) { server2.close(); server2 = null; } }

module.exports = { status, init: (ctx) => { C = ctx; }, start, stop, urls, qr, syncGoogle, googleAddUrl, buildICS, lanIP, parseICS, expandEvents };
