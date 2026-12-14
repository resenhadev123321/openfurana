const ID = new URLSearchParams(location.search).get('id');
const wrap = document.getElementById('wrap');
const card = document.getElementById('card');
let S = null, INFO = null, lastKey = '', lastDay = new Date().toDateString(), wxKey = '';
const ctx = { weather: null, weatherError: false, sys: null, battery: null, icons: {} };
const iconPending = new Set();

const W = () => S && S.widgets.find((w) => w.id === ID);
function WR_pos() { const m = ctx.music; if (!m) return 0; let p = m.pos || 0; if (m.status === 4 && m.upd) p += (Date.now() - m.upd) / 1000; return p; }

function key() {
  const w = W(); if (!w) return 'gone';
  const o = { w, s: S.settings };
  if (w.type === 'tasks') o.t = S.tasks;
  if (w.type === 'reminders' || w.type === 'calendar') o.r = S.reminders;
  return JSON.stringify(o);
}

let FIT = null;
function layout(w) {
  const f = WR.fit(w, INFO.sizes); FIT = f;
  const pad = INFO.pad; const k = (S.settings.scale || 1) * f.k;
  wrap.style.width = f.cardW + pad * 2 + 'px'; wrap.style.height = f.cardH + pad * 2 + 'px';
  wrap.style.padding = pad + 'px'; wrap.style.boxSizing = 'border-box';
  wrap.style.transform = Math.abs(k - 1) < 0.001 ? '' : `scale(${k})`;
  wrap.style.setProperty('--pad', pad + 'px');
  wrap.style.setProperty('--rr', (S.settings.radius ?? 24) + 'px');
  return f;
}

/* ---------- redimensionar livre (canto ou tecla + arrastar) ---------- */
const rz = document.getElementById('rz');
let rzStart = null, rzT = 0;
function startResize(e, el) {
  const w = W(); if (!w || !FIT) return;
  e.preventDefault(); el.setPointerCapture(e.pointerId); rz.classList.add('on');
  rzStart = { x: e.screenX, y: e.screenY, cw: FIT.cardW * FIT.k, ch: FIT.cardH * FIT.k, moved: false, el };
}
function moveResize(e) {
  if (!rzStart) return;
  const gs = S.settings.scale || 1;
  const dx = (e.screenX - rzStart.x) / gs, dy = (e.screenY - rzStart.y) / gs;
  if (Math.abs(dx) + Math.abs(dy) > 4) rzStart.moved = true;
  if (!rzStart.moved) return;
  const cw = Math.round(Math.max(120, Math.min(1400, rzStart.cw + dx)));
  const ch = Math.round(Math.max(110, Math.min(1000, rzStart.ch + dy)));
  if (Date.now() - rzT > 35) { rzT = Date.now(); api.action('widget.update', { id: ID, patch: { cw, ch } }); }
}
function endResize() { const s = rzStart; rzStart = null; rz.classList.remove('on'); return s; }
rz.addEventListener('pointerdown', (e) => { if (!S.settings.locked) startResize(e, rz); });
rz.addEventListener('pointermove', moveResize);
rz.addEventListener('pointerup', endResize);
rz.addEventListener('pointercancel', endResize);

// tecla modificadora (padrão Alt): clique = flutuar, arrastar = redimensionar, rodinha = zoom
let modDown = false;
api.onMods((m) => { modDown = !!m.down; document.body.classList.toggle('mod', modDown); });
card.addEventListener('pointerdown', (e) => {
  if (!modDown || e.button !== 0) return;
  e.stopPropagation(); startResize(e, card);
}, true);
card.addEventListener('pointermove', (e) => { if (rzStart && rzStart.el === card) moveResize(e); });
card.addEventListener('pointerup', (e) => {
  if (!rzStart || rzStart.el !== card) return;
  const s = endResize();
  if (!s.moved) { const w = W(); api.action('widget.update', { id: ID, patch: { floating: !w.floating } }); }
  e.stopPropagation();
}, true);
card.addEventListener('click', (e) => { if (modDown) { e.stopPropagation(); e.preventDefault(); } }, true);
card.addEventListener('wheel', (e) => {
  const w = W(); if (!w) return;
  /* Ctrl + rodinha: letras maiores/menores, o widget continua do mesmo tamanho */
  if (e.ctrlKey && !modDown) {
    e.preventDefault();
    const tz = Math.max(0.5, Math.min(2, (Number(w.tz) || 1) * (e.deltaY < 0 ? 1.08 : 1 / 1.08)));
    api.action('widget.update', { id: ID, patch: { tz: Math.round(tz * 100) / 100 } });
    return;
  }
  if (modDown && FIT) {
    e.preventDefault();
    const f = e.deltaY < 0 ? 1.08 : 1 / 1.08;
    const cw = Math.round(Math.max(120, Math.min(1400, FIT.cardW * FIT.k * f)));
    const ch = Math.round(Math.max(110, Math.min(1000, FIT.cardH * FIT.k * f)));
    api.action('widget.update', { id: ID, patch: { cw, ch } });
    return;
  }
  if (w.type === 'music') { e.preventDefault(); api.musicCmd(e.deltaY < 0 ? 'volup' : 'voldown'); }
}, { passive: false });

// música: deixar o mouse 2s em cima abre a fila
let hoverT = null;
card.addEventListener('mouseenter', () => { const w = W(); if (w && w.type === 'music') { clearTimeout(hoverT); hoverT = setTimeout(() => api.musicQueue(), 2000); } });
card.addEventListener('mouseleave', () => clearTimeout(hoverT));
card.addEventListener('mousedown', () => clearTimeout(hoverT));

function render() {
  const w0 = W(); if (!w0) return;
  lastKey = key();
  const ae = document.activeElement; let keep = null;
  if (ae && ae.dataset && ae.dataset.key) keep = { k: ae.dataset.key, v: ae.value, a: ae.selectionStart, b: ae.selectionEnd, st: ae.scrollTop };
  const f = layout(w0);
  const w = { ...w0, size: f.cls };
  WR.applyVars(card, S.settings);
  card.className = WR.cardClass(w, S.settings, ctx) + (w0.floating ? ' float-on' : '');
  card.innerHTML = WR.cardHTML(w, S, ctx);
  WR.tick(card, S.settings);
  if (w.type === 'music') WR.musicTick(card, ctx.music);
  if (keep) {
    const el = card.querySelector(`[data-key="${keep.k}"]`);
    if (el) { el.value = keep.v; el.focus(); try { el.setSelectionRange(keep.a, keep.b); } catch { /* */ } el.scrollTop = keep.st; }
  }
  document.body.classList.toggle('locked', !!S.settings.locked);
  if (w.type === 'shortcuts') loadIcons(w);
  if (w.type === 'weather') {
    const k = JSON.stringify([S.settings.city, S.settings.unit]);
    if (k !== wxKey) { wxKey = k; loadWeather(false); }
  }
}

/* ---------- dados externos ---------- */
async function loadWeather(force) {
  const s = S.settings; const c = s.city; if (!c) return;
  const k = `wx:${c.lat},${c.lon},${s.unit}`;
  if (!force) {
    try { const cached = JSON.parse(localStorage.getItem(k) || 'null'); if (cached && Date.now() - cached.t < 15 * 60e3) { ctx.weather = cached.d; ctx.weatherError = false; render(); return; } } catch { /* */ }
  }
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}&current=temperature_2m,weather_code,is_day&hourly=temperature_2m,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=7${s.unit === 'F' ? '&temperature_unit=fahrenheit' : ''}`;
    const r = await fetch(url); if (!r.ok) throw new Error(r.status);
    const d = await r.json(); ctx.weather = d; ctx.weatherError = false;
    try { localStorage.setItem(k, JSON.stringify({ t: Date.now(), d })); } catch { /* */ }
  } catch { ctx.weatherError = true; }
  render();
}
async function loadSys() {
  ctx.sys = await api.sys();
  try { if (navigator.getBattery) { const b = await navigator.getBattery(); const desktop = b.level === 1 && b.charging && b.chargingTime === 0 && b.dischargingTime === Infinity; ctx.battery = desktop ? null : { level: b.level, charging: b.charging }; } } catch { ctx.battery = null; }
  render();
}
function loadIcons(w) {
  for (const it of w.data.items || []) {
    if (it.kind === 'url' || ctx.icons[it.id] !== undefined || iconPending.has(it.id)) continue;
    iconPending.add(it.id);
    api.fileIcon(it.iconPath || it.target).then((u) => { ctx.icons[it.id] = u || null; iconPending.delete(it.id); if (u) render(); });
  }
}
// favicon: apple-touch-icon → favicon.ico → letra
document.addEventListener('error', (e) => {
  const img = e.target; if (!(img instanceof HTMLImageElement) || !img.dataset.host) return;
  if (!img.dataset.f) { img.dataset.f = '1'; img.src = `https://${img.dataset.host}/favicon.ico`; }
  else { const t = document.createElement('div'); t.innerHTML = WR.letterTile(img.dataset.name || img.dataset.host); img.replaceWith(t.firstChild); }
}, true);

/* ---------- formulários ---------- */
function localInput(d) { const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; }
async function newReminder() {
  const d = new Date(Date.now() + 3600e3); d.setMinutes(0, 0, 0);
  const v = await api.prompt({
    title: 'Novo lembrete', icon: 'bell',
    fields: [
      { key: 'text', label: 'O que lembrar?', placeholder: 'Ex.: Ligar para o cliente' },
      { key: 'when', label: 'Quando', type: 'datetime-local', value: localInput(d) },
      { key: 'repeat', label: 'Repetir', type: 'select', value: 'none', options: [['none', 'Nunca'], ['daily', 'Todo dia'], ['weekly', 'Toda semana']] },
      { key: 'alarm', label: 'Como avisar', type: 'select', value: 'notif', options: [['notif', 'Notificação'], ['alarm', 'Notificação + alarme com som']] },
    ], submit: 'Adicionar',
  });
  if (v && v.text && v.text.trim()) api.action('reminder.add', { text: v.text, when: new Date(v.when).toISOString(), repeat: v.repeat, alarm: v.alarm === 'alarm' });
}
async function newTask() {
  const v = await api.prompt({ title: 'Nova tarefa', icon: 'list', fields: [{ key: 'text', label: 'Tarefa', placeholder: 'Ex.: Comprar café' }], submit: 'Adicionar' });
  if (v && v.text) api.action('task.add', { text: v.text });
}
// frase solta → tarefa: "ligar pro cliente amanhã 9h !alta #Trabalho toda segunda"
function parseTask(str) {
  let x = ' ' + str + ' '; const out = { priority: 0, list: null, due: null, dueTime: false, repeat: 'none' };
  x = x.replace(/^\s*(me\s+)?(lembr[ae]r?\s+(de\s+|que\s+)?)/i, ' ');
  x = x.replace(/\s(!alta|!m[eé]dia|!baixa|!!!|!!|!)(?=\s)/i, (m, p) => { p = p.toLowerCase(); out.priority = p === '!!!' || p === '!alta' ? 3 : p === '!!' || p.startsWith('!m') ? 2 : 1; return ' '; });
  x = x.replace(/\s#([\p{L}\d_-]+)/u, (m, n) => { const l = (S.lists || []).find((y) => y.name.toLowerCase().startsWith(n.toLowerCase())); if (l) { out.list = l.id; return ' '; } return m; });
  x = x.replace(/\s(todo dia|todos os dias|diariamente)(?=\s)/i, () => { out.repeat = 'daily'; return ' '; });
  x = x.replace(/\s(todo m[eê]s|mensalmente)(?=\s)/i, () => { out.repeat = 'monthly'; return ' '; });
  const now = new Date(); let day = null;
  const WD = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  x = x.replace(/\s(?:toda|todo)\s(domingo|segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado)(?:-feira)?(?=\s)/i, (m, w) => { out.repeat = 'weekly'; const i = WD.findIndex((d) => d.normalize('NFD').replace(/\p{M}/gu, '') === w.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')); day = new Date(now); day.setHours(0, 0, 0, 0); day.setDate(day.getDate() + ((i - now.getDay() + 7) % 7)); return ' '; });
  if (!day) x = x.replace(/\s(depois de amanh[ãa]|amanh[ãa]|hoje)(?=\s)/i, (m, w) => { w = w.toLowerCase(); day = new Date(now); day.setHours(0, 0, 0, 0); day.setDate(day.getDate() + (w.startsWith('depois') ? 2 : w.startsWith('amanh') ? 1 : 0)); return ' '; });
  if (!day) x = x.replace(/\s(?:na |no |pr[óo]xim[ao] )?(domingo|segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado)(?:-feira)?(?=\s)/i, (m, w) => { const i = WD.findIndex((d) => d.normalize('NFD').replace(/\p{M}/gu, '') === w.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')); day = new Date(now); day.setHours(0, 0, 0, 0); day.setDate(day.getDate() + (((i - now.getDay() + 7) % 7) || 7)); return ' '; });
  if (!day) x = x.replace(/\s(?:dia\s)?(\d{1,2})\/(\d{1,2})(?=\s)/, (m, d, mo) => { day = new Date(now.getFullYear(), Number(mo) - 1, Number(d)); if (day < new Date(now.getFullYear(), now.getMonth(), now.getDate())) day.setFullYear(day.getFullYear() + 1); return ' '; });
  let h = null, mi = 0;
  x = x.replace(/\s(?:[àa]s?\s)?(\d{1,2})(?:h|:)(\d{2})?(?:min)?(?=\s)/i, (m, a, b) => { if (Number(a) > 23) return m; h = Number(a); mi = Number(b || 0); return ' '; });
  if (h == null) x = x.replace(/\s[àa]s\s(\d{1,2})(?=\s)/i, (m, a) => { if (Number(a) > 23) return m; h = Number(a); return ' '; });
  if (h != null && !day) { day = new Date(now); day.setHours(0, 0, 0, 0); if (h * 60 + mi <= now.getHours() * 60 + now.getMinutes()) day.setDate(day.getDate() + 1); }
  if (day) { if (h != null) { day.setHours(h, mi, 0, 0); out.dueTime = true; } else day.setHours(9, 0, 0, 0); out.due = day.toISOString(); }
  out.text = x.replace(/\s+/g, ' ').trim().replace(/^./, (c) => c.toUpperCase());
  return out;
}
async function editTask(id) {
  const t = (S.tasks || []).find((x) => x.id === id); if (!t) return;
  const d = t.due ? new Date(t.due) : null;
  const v = await api.prompt({
    title: 'Editar tarefa', icon: 'list',
    fields: [
      { key: 'text', label: 'Tarefa', value: t.text },
      { key: 'due', label: 'Quando (deixe vazio para sem data)', type: 'datetime-local', value: d ? localInput(d) : '' },
      { key: 'repeat', label: 'Repetir', type: 'select', value: t.repeat || 'none', options: [['none', 'Nunca'], ['daily', 'Todo dia'], ['weekly', 'Toda semana'], ['monthly', 'Todo mês']] },
      { key: 'priority', label: 'Prioridade', type: 'select', value: String(t.priority || 0), options: [['0', 'Nenhuma'], ['1', 'Baixa'], ['2', 'Média'], ['3', 'Alta']] },
    ], submit: 'Salvar',
  });
  if (!v || !String(v.text || '').trim()) return;
  api.action('task.update', { id, patch: { text: v.text.trim(), due: v.due ? new Date(v.due).toISOString() : null, dueTime: !!v.due, repeat: v.repeat, priority: Number(v.priority) || 0 } });
}
async function editCountdown() {
  const w = W(); if (!w) return;
  const v = await api.prompt({
    title: 'Contagem regressiva', icon: 'star',
    fields: [{ key: 'title', label: 'Evento', value: w.data.title || '', placeholder: 'Ex.: Férias' }, { key: 'date', label: 'Data', type: 'date', value: w.data.date || '' }],
    submit: 'Salvar',
  });
  if (v && v.date) api.action('widget.update', { id: ID, data: { title: v.title || 'Evento', date: v.date } });
}

/* ---------- eventos ---------- */
card.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act;
  switch (act) {
    case 'task.toggle': case 'task.remove': case 'reminder.complete': case 'reminder.remove':
      api.action(act, { id: el.dataset.id }); break;
    case 'task.open': ctx.tkOpen = ctx.tkOpen === el.dataset.id ? null : el.dataset.id; render(); break;
    case 'subtask.toggle': api.action('subtask.toggle', { id: el.dataset.id, sid: el.dataset.sid }); break;
    case 'task.tab':api.action('widget.update', { id: ID, data: { tab: el.dataset.tab } }); break;
    case 'task.doneToggle': { const w = W(); api.action('widget.update', { id: ID, data: { doneOpen: !(w.data && w.data.doneOpen === false) ? false : true } }); break; }
    case 'task.voice': api.kobiTalk(); break;
    case 'task.later': {
      const t = (S.tasks || []).find((x) => x.id === el.dataset.id); if (!t) break;
      const base = t.due ? new Date(t.due) : new Date(); const d = new Date(Math.max(base.getTime(), Date.now()));
      if (!t.dueTime) d.setHours(base.getHours(), base.getMinutes(), 0, 0);
      d.setDate(d.getDate() + 1); if (t.dueTime) d.setHours(base.getHours(), base.getMinutes(), 0, 0);
      api.action('task.update', { id: t.id, patch: { due: d.toISOString() } }); break;
    }
    case 'task.edit': editTask(el.dataset.id); break;
    case 'task.new': {
      const inp = card.querySelector('.task-input'); if (inp) inp.focus(); else newTask(); break;
    }
    case 'reminder.new': newReminder(); break;
    case 'tasks.app': api.openTasks(); break;
    case 'mus.prev': api.musicCmd('prev'); break;
    case 'mus.next': api.musicCmd('next'); break;
    case 'mus.toggle': if (ctx.music) { ctx.music.status = ctx.music.status === 4 ? 5 : 4; ctx.music.pos = WR_pos(); ctx.music.upd = Date.now(); render(); } api.musicCmd('toggle'); break;
    case 'mus.volup': api.musicCmd('volup'); break;
    case 'mus.voldown': api.musicCmd('voldown'); break;
    case 'mus.queue': api.musicQueue(); break;
    case 'mus.open': api.musicCmd('open'); break;
    case 'sc.open': api.open(ID, el.dataset.sid); break;
    case 'sc.add': api.addShortcutMenu(ID); break;
    case 'photo.pick': api.pickPhoto(ID); break;
    case 'cd.edit': editCountdown(); break;
    case 'notif.perm': api.notifSettings(); break;
    case 'notif.open': {
      const n = ctx.notifs && ctx.notifs.items.find((x) => String(x.id) === el.dataset.nid);
      if (n) api.openNotif(n); break;
    }
  }
});
card.addEventListener('keydown', (e) => {
  if (e.target.matches('.task-input')) {
    if (e.key === 'Enter') { const v = e.target.value.trim(); if (v) { e.target.value = ''; const p = parseTask(v); if (p.text) api.action('task.add', p); } }
    if (e.key === 'Escape') { e.target.value = ''; e.target.blur(); }
  }
});
let noteT;
card.addEventListener('input', (e) => {
  if (e.target.matches('textarea.note-ta')) { clearTimeout(noteT); const v = e.target.value; noteT = setTimeout(() => api.action('widget.update', { id: ID, data: { text: v } }), 400); }
});
card.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  const sc = e.target.closest('[data-sid]');
  api.menu(ID, sc ? { sid: sc.dataset.sid } : null);
});
// arrastar arquivos/sites para o widget de atalhos
card.addEventListener('dragover', (e) => { const w = W(); if (w && w.type === 'shortcuts') { e.preventDefault(); card.classList.add('drop'); } });
card.addEventListener('dragleave', () => card.classList.remove('drop'));
card.addEventListener('drop', (e) => {
  e.preventDefault(); card.classList.remove('drop');
  const w = W(); if (!w || w.type !== 'shortcuts') return;
  const files = [...(e.dataTransfer.files || [])].map((f) => api.pathForFile(f)).filter(Boolean);
  if (files.length) { api.addFiles(ID, files); return; }
  const url = (e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain') || '').split('\n')[0].trim();
  if (/^https?:\/\//i.test(url)) api.addUrl(ID, url);
});
document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('drop', (e) => e.preventDefault());

api.onCmd((c) => { if (c === 'wx.refresh') loadWeather(true); if (c === 'cd.edit') editCountdown(); });
api.onState((s) => { S = s; if (key() !== lastKey) render(); });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => render());

(async function init() {
  [S, INFO] = await Promise.all([api.getState(), api.info()]);
  render();
  const w = W(); if (!w) return;
  setInterval(() => {
    if (!S) return;
    const today = new Date().toDateString();
    if (today !== lastDay) { lastDay = today; render(); } else WR.tick(card, S.settings);
  }, 1000);
  if (w.type === 'weather') setInterval(() => loadWeather(true), 15 * 60e3);
  if (w.type === 'system') { loadSys(); setInterval(() => { if (W()) loadSys(); }, 2500); }
  if (w.type === 'reminders' || w.type === 'calendar' || w.type === 'notifs' || w.type === 'tasks') setInterval(() => { if (!document.activeElement || !document.activeElement.matches('input')) render(); }, 60e3);
  if (w.type === 'music') {
    api.onMusic((m) => { ctx.music = m; render(); });
    ctx.music = await api.getMusic(); render();
    setInterval(() => WR.musicTick(card, ctx.music), 1000);
  }
  if (w.type === 'notifs') {
    api.onNotifs((n) => { ctx.notifs = n; render(); });
    ctx.notifs = await api.getNotifs(); render();
  }
})();
