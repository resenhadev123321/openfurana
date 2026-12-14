/* App completo de Tarefas */
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const p2 = (n) => String(n).padStart(2, '0');
const DS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const DAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const PRIO_C = ['', '#64D2FF', '#FF9F0A', '#FF453A'];
const PRIO_L = ['Nenhuma', 'Baixa', 'Média', 'Alta'];
const LIST_COLORS = ['#0A84FF', '#FF9F0A', '#30D158', '#BF5AF2', '#FF375F', '#5E5CE6', '#00C7BE', '#FFD60A', '#AC8E68', '#8E8E93'];

const IC = {
  today: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="5" width="16" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><rect x="4" y="5" width="16" height="4" rx="2"/><text x="12" y="18" font-size="8" font-weight="700" text-anchor="middle" fill="currentColor">D</text></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>',
  tray: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 13l2.5-7h11L20 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M4 13h5l1 2h4l1-2h5"/></svg>',
  flag: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M5 3h2v18H5zM8 4h10l-2.5 4L18 12H8z"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="7" r="1.8"/><circle cx="5" cy="12" r="1.8"/><circle cx="5" cy="17" r="1.8"/><rect x="9" y="6" width="11" height="2.2" rx="1.1"/><rect x="9" y="11" width="11" height="2.2" rx="1.1"/><rect x="9" y="16" width="11" height="2.2" rx="1.1"/></svg>',
  focus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6" stroke-linecap="round"/></svg>',
  stats: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="12" width="4" height="8" rx="1.2"/><rect x="10" y="7" width="4" height="13" rx="1.2"/><rect x="16" y="3" width="4" height="17" rx="1.2"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3a6 6 0 0 0-6 6v3.6L4.4 15.3A1 1 0 0 0 5.3 17h13.4a1 1 0 0 0 .9-1.7L18 12.6V9a6 6 0 0 0-6-6zm-2.4 15.5a2.5 2.5 0 0 0 4.8 0z"/></svg>',
  alarm: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="13" r="7"/><path d="M12 10v3l2 2M4 5l3-2M20 5l-3-2"/></svg>',
  repeat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/></svg>',
  note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M5 6h14M5 12h14M5 18h9"/></svg>',
  sub: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 4v10a3 3 0 0 0 3 3h9M15 14l3 3-3 3"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  prio: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="10.5" y="4" width="3" height="11" rx="1.5"/><circle cx="12" cy="19" r="1.8"/></svg>',
};
const SMART = {
  today: { name: 'Hoje', c: '#0A84FF', ic: IC.cal },
  scheduled: { name: 'Agendadas', c: '#FF3B30', ic: IC.cal },
  all: { name: 'Todas', c: '#5E5CE6', ic: IC.tray },
  flagged: { name: 'Importantes', c: '#FF9F0A', ic: IC.flag },
  done: { name: 'Concluídas', c: '#8E8E93', ic: IC.check },
};

let S = null, view = new URLSearchParams(location.search).get('view') || 'today';
let sel = null, sort = 'smart', showDone = false, q = '';

/* ---------- datas ---------- */
const sod = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const eod = (d) => { const x = new Date(d); x.setHours(23, 59, 59, 999); return x; };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
function hm(d) { const h = d.getHours(); return S.settings.hour12 ? `${h % 12 || 12}:${p2(d.getMinutes())} ${h >= 12 ? 'PM' : 'AM'}` : `${p2(h)}:${p2(d.getMinutes())}`; }
function dueLabel(t) {
  const d = new Date(t.due); const today = sod(new Date());
  const diff = Math.round((sod(d) - today) / 864e5);
  let s = diff === 0 ? 'Hoje' : diff === 1 ? 'Amanhã' : diff === -1 ? 'Ontem' : diff > 1 && diff < 7 ? DS[d.getDay()] : `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  if (t.dueTime) s += ', ' + hm(d);
  return s;
}
const isLate = (t) => t.due && !t.done && (t.dueTime ? new Date(t.due) < new Date() : eod(t.due) < new Date());
const isToday = (t) => t.due && sod(t.due).getTime() === sod(new Date()).getTime();

/* ---------- consulta ---------- */
function base() {
  let L = S.tasks || [];
  if (q) { const k = q.toLowerCase(); L = L.filter((t) => (t.text + ' ' + (t.notes || '') + ' ' + (t.subtasks || []).map((s) => s.text).join(' ')).toLowerCase().includes(k)); }
  return L;
}
function tasksFor(v) {
  const L = base(); const end = eod(new Date());
  if (v === 'today') return L.filter((t) => !t.done && t.due && new Date(t.due) <= end);
  if (v === 'scheduled') return L.filter((t) => !t.done && t.due);
  if (v === 'all') return L.filter((t) => showDone || !t.done);
  if (v === 'flagged') return L.filter((t) => !t.done && (t.starred || t.priority === 3));
  if (v === 'done') return L.filter((t) => t.done).sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
  if (v.startsWith('list:')) { const id = v.slice(5); return L.filter((t) => (t.list || null) === (id === 'none' ? null : id) && (showDone || !t.done)); }
  return [];
}
function sorted(L) {
  const by = {
    smart: (a, b) => (a.done - b.done) || ((a.due ? new Date(a.due) : Infinity) - (b.due ? new Date(b.due) : Infinity)) || ((b.priority || 0) - (a.priority || 0)) || ((a.created || 0) - (b.created || 0)),
    prio: (a, b) => (a.done - b.done) || ((b.priority || 0) - (a.priority || 0)) || ((a.created || 0) - (b.created || 0)),
    due: (a, b) => (a.done - b.done) || ((a.due ? new Date(a.due) : Infinity) - (b.due ? new Date(b.due) : Infinity)),
    alpha: (a, b) => (a.done - b.done) || a.text.localeCompare(b.text, 'pt'),
    created: (a, b) => (a.done - b.done) || ((b.created || 0) - (a.created || 0)),
  }[sort];
  return [...L].sort((a, b) => { const r = by(a, b); return Number.isNaN(r) ? 0 : r; });
}
function groups(v, L) {
  if (v === 'done') return [{ name: '', items: L }];
  L = sorted(L);
  if (v === 'today') {
    const late = L.filter(isLate), rest = L.filter((t) => !isLate(t));
    return [late.length && { name: 'Atrasadas', late: true, items: late }, { name: late.length ? 'Hoje' : '', items: rest }].filter(Boolean);
  }
  if (v === 'scheduled') {
    const today = sod(new Date()); const buckets = [['Atrasadas', [], true], ['Hoje', []], ['Amanhã', []], ['Próximos 7 dias', []], ['Mais tarde', []]];
    for (const t of L) {
      if (isLate(t)) { buckets[0][1].push(t); continue; }
      const diff = Math.round((sod(t.due) - today) / 864e5);
      buckets[diff <= 0 ? 1 : diff === 1 ? 2 : diff < 7 ? 3 : 4][1].push(t);
    }
    return buckets.filter((b) => b[1].length).map(([name, items, late]) => ({ name, items, late }));
  }
  if (v === 'all' && sort === 'smart') {
    const out = [];
    for (const l of S.lists) { const it = L.filter((t) => t.list === l.id); if (it.length) out.push({ name: l.name, color: l.color, items: it }); }
    const none = L.filter((t) => !t.list || !S.lists.some((l) => l.id === t.list)); if (none.length) out.push({ name: 'Sem lista', items: none });
    return out;
  }
  return [{ name: '', items: L }];
}

/* ---------- adicionar rápido (linguagem natural) ---------- */
function parseQuick(str) {
  let text = ' ' + str + ' '; const out = { priority: 0, list: null, due: null, dueTime: false, starred: false };
  text = text.replace(/\s(!alta|!m[eé]dia|!baixa|!!!|!!|!)(?=\s)/i, (m, p) => {
    p = p.toLowerCase(); out.priority = p === '!!!' || p === '!alta' ? 3 : p === '!!' || p.startsWith('!m') ? 2 : 1; return ' ';
  });
  text = text.replace(/\s\*(?=\s)/, () => { out.starred = true; return ' '; });
  text = text.replace(/\s#([\p{L}\d_-]+)/u, (m, name) => {
    const l = S.lists.find((x) => x.name.toLowerCase().startsWith(name.toLowerCase()));
    if (l) { out.list = l.id; return ' '; } return m;
  });
  let day = null;
  const now = new Date();
  text = text.replace(/\s(depois de amanh[ãa]|amanh[ãa]|hoje)(?=\s)/i, (m, w) => { w = w.toLowerCase(); day = sod(addDays(now, w.startsWith('depois') ? 2 : w.startsWith('amanh') ? 1 : 0)); return ' '; });
  if (!day) text = text.replace(/\s(?:na |no |pr[óo]xim[ao] )?(domingo|segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado)(?:-feira)?(?=\s)/i, (m, w) => {
    const idx = DAYS.findIndex((d) => d.normalize('NFD').replace(/[̀-ͯ]/g, '') === w.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''));
    if (idx < 0) return m; let n = (idx - now.getDay() + 7) % 7; if (n === 0) n = 7; day = sod(addDays(now, n)); return ' ';
  });
  if (!day) text = text.replace(/\s(?:dia )?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?=\s)/, (m, d, mo, y) => {
    let yy = y ? Number(y.length === 2 ? '20' + y : y) : now.getFullYear(); const x = new Date(yy, Number(mo) - 1, Number(d));
    if (!y && x < sod(now)) x.setFullYear(yy + 1); day = x; return ' ';
  });
  let time = null;
  text = text.replace(/\s(?:[àa]s?\s)?(\d{1,2})(?:h(\d{2})?|:(\d{2}))(?=\s)/i, (m, h, m1, m2) => {
    const H = Number(h), M = Number(m1 || m2 || 0); if (H > 23 || M > 59) return m; time = [H, M]; return ' ';
  });
  if (day || time) {
    const d = day ? new Date(day) : sod(now);
    if (time) { d.setHours(time[0], time[1], 0, 0); if (!day && d < now) d.setDate(d.getDate() + 1); out.dueTime = true; } else d.setHours(9, 0, 0, 0);
    out.due = d.toISOString();
  }
  out.text = text.replace(/\s+/g, ' ').trim();
  return out;
}
function parsePreview(str) {
  if (!str.trim()) return 'Dica: escreva <code>amanhã 10h</code> <code>sexta</code> <code>25/12</code> <code>!alta</code> <code>#Trabalho</code> <code>*</code> (importante)';
  const p = parseQuick(str); const chips = [];
  if (p.due) chips.push(`<span class="pchip">${IC.cal.replace('<svg', '<svg width="11" height="11"')} ${dueLabel(p)}</span>`);
  if (p.priority) chips.push(`<span class="pchip" style="color:${PRIO_C[p.priority]};background:color-mix(in srgb, ${PRIO_C[p.priority]} 16%, transparent)">${'!'.repeat(p.priority)} ${PRIO_L[p.priority]}</span>`);
  if (p.list) { const l = S.lists.find((x) => x.id === p.list); chips.push(`<span class="pchip" style="color:${l.color};background:color-mix(in srgb, ${l.color} 16%, transparent)">● ${esc(l.name)}</span>`); }
  if (p.starred) chips.push('<span class="pchip" style="color:#FF9F0A">★ Importante</span>');
  return chips.length ? chips.join('') + ' <span>Enter para adicionar</span>' : 'Enter para adicionar';
}

/* ---------- sidebar ---------- */
function count(v) { return tasksFor(v).length; }
function renderSide() {
  document.getElementById('smart').innerHTML = Object.entries(SMART).map(([k, m]) =>
    `<button class="sc2${view === k ? ' on' : ''}" style="--c:${m.c}" data-view="${k}"><span class="ico">${m.ic}</span><span class="n">${k === 'done' ? '' : count(k)}</span><span class="l">${m.name}</span></button>`).join('');
  const lists = S.lists.map((l) => `<button class="li${view === 'list:' + l.id ? ' on' : ''}" data-view="list:${l.id}"><span class="dot" style="background:${l.color}">${IC.list}</span>${esc(l.name)}<span class="cnt">${S.tasks.filter((t) => t.list === l.id && !t.done).length}</span></button>`).join('');
  document.getElementById('lists').innerHTML = lists;
  document.getElementById('tools').innerHTML = `
    <button class="li${view === 'focus' ? ' on' : ''}" data-view="focus"><span class="dot" style="background:#FF375F">${IC.focus}</span>Modo Foco<span class="cnt">${focus.running ? fmtSec(focus.left()) : ''}</span></button>
    <button class="li${view === 'stats' ? ' on' : ''}" data-view="stats"><span class="dot" style="background:#30D158">${IC.stats}</span>Estatísticas</button>`;
}

/* ---------- lista principal ---------- */
function row(t, ctxList) {
  const pc = PRIO_C[t.priority || 0];
  const l = S.lists.find((x) => x.id === t.list);
  const subs = t.subtasks || []; const sd = subs.filter((s) => s.done).length;
  const meta = [];
  if (t.due) meta.push(`<span class="${isLate(t) ? 'late' : isToday(t) ? 'today' : ''}">${IC.cal} ${dueLabel(t)}</span>`);
  if (l && !ctxList) meta.push(`<span><i class="ldot" style="background:${l.color}"></i>${esc(l.name)}</span>`);
  if (subs.length) meta.push(`<span>${IC.sub} ${sd}/${subs.length}</span>`);
  if (t.remindBefore != null) meta.push(`<span title="Aviso">${IC.bell}</span>`);
  if (t.alarm) meta.push(`<span title="Alarme">${IC.alarm}</span>`);
  if (t.repeat && t.repeat !== 'none') meta.push(`<span title="Repete">${IC.repeat}</span>`);
  if (t.notes) meta.push(`<span title="Tem notas">${IC.note}</span>`);
  return `<div class="tr${t.done ? ' done' : ''}${sel === t.id ? ' sel' : ''}" data-open="${t.id}" style="${pc ? '--pc:' + pc : ''}">
    <button class="ck" data-toggle="${t.id}">${IC.check}</button>
    <div class="tb"><div class="tt2">${t.priority ? `<span class="prio">${'!'.repeat(t.priority)}</span>` : ''}${esc(t.text)}</div>${meta.length ? `<div class="meta">${meta.join('')}</div>` : ''}</div>
    <button class="star${t.starred ? ' on' : ''}" data-star="${t.id}" title="Importante">${IC.star}</button></div>`;
}
function renderList() {
  const isList = view.startsWith('list:');
  const l = isList ? S.lists.find((x) => 'list:' + x.id === view) : null;
  const meta = SMART[view] || (l ? { name: l.name, c: l.color } : { name: 'Sem lista', c: '#8E8E93' });
  const L = tasksFor(view); const G = groups(view, L);
  const d = new Date();
  const sub = view === 'today' ? `${['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'][d.getDay()]}, ${d.getDate()} de ${['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][d.getMonth()]}`
    : view === 'done' ? `${L.length} concluída(s)` : `${L.filter((t) => !t.done).length} pendente(s)`;
  const sortBtns = [['smart', 'Inteligente'], ['prio', 'Prioridade'], ['due', 'Data'], ['alpha', 'A–Z'], ['created', 'Recentes']]
    .map(([k, lb]) => `<button class="chipbtn${sort === k ? ' on' : ''}" data-sort="${k}">${lb}</button>`).join('');
  const listTools = l ? `<input type="color" class="acc-custom" data-listcolor="${l.id}" value="${l.color}" title="Cor da lista"><button class="btn sm" data-listrename="${l.id}">Renomear</button><button class="btn sm red" data-listdel="${l.id}">Excluir lista</button>` : '';
  const canShowDone = view === 'all' || isList;
  const body = L.length ? G.map((g) => `<div class="grp">${g.name ? `<div class="grp-h${g.late ? ' late' : ''}">${g.color ? `<i class="ldot" style="width:9px;height:9px;border-radius:50%;background:${g.color}"></i>` : ''}${esc(g.name)} · ${g.items.length}</div>` : ''}<div class="tl">${g.items.map((t) => row(t, isList)).join('')}</div></div>`).join('')
    : `<div class="empty2"><div class="e-ic">${view === 'done' ? '📋' : '🎉'}</div><b>${q ? 'Nada encontrado' : view === 'done' ? 'Nada concluído ainda' : 'Tudo em dia!'}</b>${q ? 'Tente outra busca.' : 'Adicione uma tarefa acima.'}</div>`;
  return `<div class="drag top"></div><div class="mwrap" style="--c:${meta.c}">
    <div class="mh"><h1>${esc(meta.name)}</h1><div class="big">${view === 'done' ? '' : L.filter((t) => !t.done).length}</div></div>
    <div class="msub">${sub}</div>
    ${view !== 'done' ? `<div class="qa"><span class="plus">+</span><input id="qa" data-key="qa" placeholder="Nova tarefa… (ex.: Ligar pro João amanhã 15h !alta #Trabalho)" autocomplete="off"></div><div class="qhint" id="qhint">${parsePreview(document.getElementById('qa') ? document.getElementById('qa').value : '')}</div>` : ''}
    <div class="toolbar">${view !== 'done' ? sortBtns : ''}<span class="sp"></span>${canShowDone ? `<button class="chipbtn${showDone ? ' on' : ''}" data-showdone="1">Mostrar concluídas</button>` : ''}${view === 'done' && L.length ? '<button class="btn sm red" data-cleardone="1">Apagar concluídas</button>' : ''}${listTools}</div>
    ${body}</div>`;
}

/* ---------- detalhe ---------- */
function toLocalDate(iso) { const d = new Date(iso); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; }
function toLocalTime(iso) { const d = new Date(iso); return `${p2(d.getHours())}:${p2(d.getMinutes())}`; }
function renderDetail() {
  const t = S.tasks.find((x) => x.id === sel);
  document.querySelector('.tapp').classList.toggle('open', !!t);
  if (!t) return '';
  const subs = t.subtasks || []; const sd = subs.filter((s) => s.done).length;
  const pc = PRIO_C[t.priority || 0] || 'var(--accent)';
  const remind = [['', 'Não avisar'], ['0', 'Na hora'], ['5', '5 min antes'], ['10', '10 min antes'], ['15', '15 min antes'], ['30', '30 min antes'], ['60', '1 hora antes'], ['120', '2 horas antes'], ['1440', '1 dia antes']];
  const rb = t.remindBefore == null ? '' : String(t.remindBefore);
  const created = t.created ? new Date(t.created) : null;
  return `<div class="dwrap">
    <div style="display:flex;gap:10px;align-items:flex-start"><div class="tr${t.done ? ' done' : ''}" style="padding:4px 0;background:none;--pc:${pc}"><button class="ck" data-toggle="${t.id}">${IC.check}</button></div>
      <textarea class="d-title" data-key="d-title" rows="2">${esc(t.text)}</textarea></div>
    <textarea class="d-notes" data-key="d-notes" placeholder="Notas…">${esc(t.notes || '')}</textarea>

    <div class="dlbl">QUANDO</div>
    <div class="dg">
      <div class="dr"><span class="di" style="background:#FF3B30">${IC.cal}</span><span class="dl">Data</span><input type="date" data-dfield="date" value="${t.due ? toLocalDate(t.due) : ''}">${t.due ? '<button class="btn sm" data-clrdue="1" title="Remover data">✕</button>' : ''}</div>
      <div class="dr"><span class="di" style="background:#0A84FF">${IC.clock}</span><span class="dl">Hora</span><input type="time" data-dfield="time" value="${t.due && t.dueTime ? toLocalTime(t.due) : ''}" ${t.due ? '' : 'disabled'}></div>
      <div class="dr"><span class="di" style="background:#FF9F0A">${IC.bell}</span><span class="dl">Avisar</span><select data-dfield="remind" ${t.due ? '' : 'disabled'}>${remind.map(([v, l]) => `<option value="${v}"${v === rb ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="dr"><span class="di" style="background:#FF375F">${IC.alarm}</span><span class="dl">Tocar alarme<br><small style="color:var(--fg2);font-weight:400">Janela com som até você parar</small></span><label class="sw"><input type="checkbox" data-dfield="alarm" ${t.alarm ? 'checked' : ''} ${t.due ? '' : 'disabled'}><i></i></label></div>
      <div class="dr"><span class="di" style="background:#5E5CE6">${IC.repeat}</span><span class="dl">Repetir</span><select data-dfield="repeat" ${t.due ? '' : 'disabled'}>${[['none', 'Nunca'], ['daily', 'Todo dia'], ['weekly', 'Toda semana'], ['monthly', 'Todo mês']].map(([v, l]) => `<option value="${v}"${(t.repeat || 'none') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
    </div>
    ${t.due ? '' : '<div style="font-size:11.5px;color:var(--fg2);margin:-6px 4px 0">Defina uma data para usar avisos, alarme e repetição.</div>'}

    <div class="dlbl">ORGANIZAR</div>
    <div class="dg">
      <div class="dr"><span class="di" style="background:#30D158">${IC.list}</span><span class="dl">Lista</span><select data-dfield="list"><option value="">Sem lista</option>${S.lists.map((l) => `<option value="${l.id}"${t.list === l.id ? ' selected' : ''}>${esc(l.name)}</option>`).join('')}</select></div>
      <div class="dr"><span class="di" style="background:#FF453A">${IC.prio}</span><span class="dl">Prioridade</span><div class="pseg">${[0, 1, 2, 3].map((p) => `<button class="${(t.priority || 0) === p ? 'on' : ''}" style="--pc:${PRIO_C[p] || '#8E8E93'}" data-prio="${p}" title="${PRIO_L[p]}">${p ? '!'.repeat(p) : '—'}</button>`).join('')}</div></div>
      <div class="dr"><span class="di" style="background:#FF9F0A">${IC.flag}</span><span class="dl">Importante</span><label class="sw"><input type="checkbox" data-dfield="starred" ${t.starred ? 'checked' : ''}><i></i></label></div>
    </div>

    <div class="dlbl">SUBTAREFAS ${subs.length ? `· ${sd}/${subs.length}` : ''}</div>
    <div class="dg">
      ${subs.length ? `<div style="padding-top:10px"><div class="sprog"><i style="width:${(sd / subs.length) * 100}%"></i></div></div>` : ''}
      ${subs.map((s) => `<div class="sub${s.done ? ' done' : ''}"><button class="ck" data-subtoggle="${s.id}">${IC.check}</button><span class="st">${esc(s.text)}</span><button class="rm" data-subrm="${s.id}">×</button></div>`).join('')}
      <input class="sub-add" data-key="sub-add" placeholder="+ Adicionar subtarefa">
    </div>

    <div class="dfoot"><span>${created ? 'Criada em ' + created.toLocaleDateString('pt-BR') : ''}${t.completedAt ? ' · Concluída ' + new Date(t.completedAt).toLocaleDateString('pt-BR') : ''}</span>
      <span style="display:flex;gap:6px"><button class="btn sm" data-focusthis="${t.id}">Focar nesta</button><button class="btn sm red" data-del="${t.id}">Excluir</button></span></div>
  </div>`;
}

/* ---------- modo foco (pomodoro) ---------- */
const FOCUS_LEN = { focus: 25, short: 5, long: 15 };
const FOCUS_NAME = { focus: 'Foco', short: 'Pausa curta', long: 'Pausa longa' };
const FOCUS_C = { focus: '#FF375F', short: '#30D158', long: '#0A84FF' };
const focus = {
  mode: 'focus', running: false, endAt: 0, remaining: 25 * 60, task: '', done: 0,
  left() { return this.running ? Math.max(0, Math.round((this.endAt - Date.now()) / 1000)) : this.remaining; },
};
const fmtSec = (s) => `${p2(Math.floor(s / 60))}:${p2(s % 60)}`;
function chime() {
  try {
    const c = new AudioContext(); const t0 = c.currentTime;
    [784, 988, 1175, 1568].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0, t0 + i * 0.16); g.gain.linearRampToValueAtTime(0.3, t0 + i * 0.16 + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t0 + i * 0.16 + 0.5); o.connect(g).connect(c.destination); o.start(t0 + i * 0.16); o.stop(t0 + i * 0.16 + 0.55); });
    setTimeout(() => c.close(), 2000);
  } catch { /* */ }
}
function focusFinish() {
  focus.running = false; chime();
  if (focus.mode === 'focus') {
    focus.done++; api.action('focus.log', { minutes: FOCUS_LEN.focus, task: focus.task || null });
    try { new Notification('Foco concluído! 🎉', { body: 'Hora de uma pausa.' }); } catch { /* */ }
    setMode(focus.done % 4 === 0 ? 'long' : 'short');
  } else {
    try { new Notification('Pausa terminou', { body: 'Bora voltar ao foco!' }); } catch { /* */ }
    setMode('focus');
  }
  render();
}
function setMode(m) { focus.mode = m; focus.running = false; focus.remaining = FOCUS_LEN[m] * 60; }
function focusMinutes(fromTs) { return (S.focusLog || []).filter((f) => f.at >= fromTs).reduce((a, f) => a + f.minutes, 0); }
function renderFocus() {
  const total = FOCUS_LEN[focus.mode] * 60; const left = focus.left(); const C = 2 * Math.PI * 138;
  const pend = S.tasks.filter((t) => !t.done);
  const weekStart = sod(addDays(new Date(), -6)).getTime();
  return `<div class="drag top"></div><div class="mwrap" style="--c:#FF375F"><div class="mh"><h1>Modo Foco</h1></div><div class="msub">Técnica Pomodoro: 25 min de foco, depois uma pausa. A cada 4 focos, uma pausa longa.</div>
    <div class="focus" style="--fc:${FOCUS_C[focus.mode]}">
      <div class="seg">${Object.keys(FOCUS_LEN).map((m) => `<button class="${focus.mode === m ? 'on' : ''}" data-fmode="${m}">${FOCUS_NAME[m]}</button>`).join('')}</div>
      <div class="fring"><svg viewBox="0 0 300 300"><circle cx="150" cy="150" r="138" class="bgc"/><circle cx="150" cy="150" r="138" class="fgc" id="fgc" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - left / total)}"/></svg>
        <div class="ftime"><b id="ftime">${fmtSec(left)}</b><span>${FOCUS_NAME[focus.mode]}</span></div></div>
      <select class="inp fsel" data-ftask="1"><option value="">Em que você vai focar? (opcional)</option>${pend.map((t) => `<option value="${t.id}"${focus.task === t.id ? ' selected' : ''}>${esc(t.text)}</option>`).join('')}</select>
      <div class="fbtns"><button class="btn pri" data-fgo="1" style="background:${FOCUS_C[focus.mode]}">${focus.running ? 'Pausar' : left < total ? 'Continuar' : 'Começar'}</button><button class="btn" data-freset="1">Reiniciar</button>${focus.task ? '<button class="btn" data-fdone="1">Concluir tarefa</button>' : ''}</div>
      <div class="fstats"><div><b>${focus.done}</b>focos nesta sessão</div><div><b>${focusMinutes(sod(new Date()).getTime())} min</b>hoje</div><div><b>${focusMinutes(weekStart)} min</b>últimos 7 dias</div></div>
    </div></div>`;
}
setInterval(() => {
  if (!focus.running) return;
  const left = focus.left();
  const el = document.getElementById('ftime'); if (el) el.textContent = fmtSec(left);
  const ring = document.getElementById('fgc'); if (ring) { const C = 2 * Math.PI * 138; ring.setAttribute('stroke-dashoffset', C * (1 - left / (FOCUS_LEN[focus.mode] * 60))); }
  document.title = `${fmtSec(left)} · ${FOCUS_NAME[focus.mode]}`;
  if (left <= 0) { document.title = 'Tarefas'; focusFinish(); }
  else if (left % 10 === 0) renderSide();
}, 1000);

/* ---------- estatísticas ---------- */
function completionsSince(ts) {
  const a = S.tasks.filter((t) => t.done && t.completedAt && t.completedAt >= ts).map((t) => ({ at: t.completedAt, list: t.list }));
  const b = (S.completions || []).filter((c) => c.at >= ts);
  return a.concat(b);
}
function renderStats() {
  const today = sod(new Date()); const days = [];
  for (let i = 6; i >= 0; i--) { const d = addDays(today, -i); const n = completionsSince(d.getTime()).filter((c) => c.at < addDays(d, 1).getTime()).length; days.push({ d, n }); }
  const max = Math.max(1, ...days.map((x) => x.n));
  let streak = 0; for (let i = 0; i < 365; i++) { const d = addDays(today, -i); const n = completionsSince(d.getTime()).filter((c) => c.at < addDays(d, 1).getTime()).length; if (n) streak++; else if (i > 0) break; }
  const pend = S.tasks.filter((t) => !t.done); const late = pend.filter(isLate);
  const allDone = completionsSince(0).length; const rate = S.tasks.length ? Math.round((S.tasks.filter((t) => t.done).length / S.tasks.length) * 100) : 0;
  const byList = S.lists.map((l) => ({ l, n: S.tasks.filter((t) => t.list === l.id && !t.done).length }));
  const lmax = Math.max(1, ...byList.map((x) => x.n));
  return `<div class="drag top"></div><div class="mwrap" style="--c:#30D158"><div class="mh"><h1>Estatísticas</h1></div><div class="msub">Seu progresso.</div>
    <div class="stgrid">
      <div class="stc"><b>${days[6].n}</b><span>concluídas hoje</span></div>
      <div class="stc"><b>${streak} 🔥</b><span>dias seguidos</span></div>
      <div class="stc"><b>${pend.length}</b><span>pendentes${late.length ? ` · <span style="color:#FF453A">${late.length} atrasadas</span>` : ''}</span></div>
      <div class="stc"><b>${focusMinutes(sod(addDays(today, -6)).getTime())}<small style="font-size:14px"> min</small></b><span>de foco na semana</span></div>
    </div>
    <h2 style="margin-left:4px">Concluídas nos últimos 7 dias</h2>
    <div class="chart"><div class="bars">${days.map((x) => `<div class="bar"><em>${x.n || ''}</em><i style="height:${(x.n / max) * 130}px"></i><small>${DS[x.d.getDay()]}</small></div>`).join('')}</div></div>
    <h2 style="margin-left:4px">Pendentes por lista</h2>
    <div class="chart"><div class="lbars">${byList.map((x) => `<div class="lbar"><span>${esc(x.l.name)}</span><div class="tr2"><i style="width:${(x.n / lmax) * 100}%;background:${x.l.color}"></i></div><b>${x.n}</b></div>`).join('') || '<div class="muted">Nenhuma lista</div>'}</div></div>
    <p class="muted" style="margin:16px 4px 0;font-size:12.5px">Total já concluído: ${allDone} · Taxa de conclusão atual: ${rate}%</p>
  </div>`;
}

/* ---------- render ---------- */
function applyTheme() {
  const s = S.settings;
  const dark = s.theme === 'dark' || (s.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.style.setProperty('--accent', s.accent);
  api.titlebar({ color: dark ? '#2c2c2e' : '#ffffff', symbol: dark ? '#ffffff' : '#1d1d1f' });
}
function render() {
  if (!S) return;
  applyTheme();
  const ae = document.activeElement; const keep = ae && ae.dataset && ae.dataset.key ? { k: ae.dataset.key, v: ae.value, a: ae.selectionStart, b: ae.selectionEnd } : null;
  const main = document.getElementById('main'); const sc = main.scrollTop;
  const det = document.getElementById('detail'); const dsc = det.scrollTop;
  if (sel && !S.tasks.some((t) => t.id === sel)) sel = null;
  renderSide();
  main.innerHTML = view === 'focus' ? renderFocus() : view === 'stats' ? renderStats() : renderList();
  det.innerHTML = view === 'focus' || view === 'stats' ? '' : renderDetail();
  if (view === 'focus' || view === 'stats') document.querySelector('.tapp').classList.remove('open');
  main.scrollTop = sc; det.scrollTop = dsc;
  if (keep) {
    const el = document.querySelector(`[data-key="${keep.k}"]`);
    if (el) { el.value = keep.v; el.focus(); try { el.setSelectionRange(keep.a, keep.b); } catch { /* */ } }
    if (keep.k === 'qa') { const h = document.getElementById('qhint'); if (h) h.innerHTML = parsePreview(keep.v); }
  }
}
function go(v) { view = v; if (v === 'focus' || v === 'stats') sel = null; render(); document.getElementById('main').scrollTop = 0; }
function toast(msg) { const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), 1800); }
const act = (t, p) => api.action(t, p);
const upd = (patch) => act('task.update', { id: sel, patch });

/* ---------- eventos ---------- */
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-view],[data-toggle],[data-star],[data-sort],[data-showdone],[data-cleardone],[data-listrename],[data-listdel],[data-clrdue],[data-prio],[data-subtoggle],[data-subrm],[data-del],[data-focusthis],[data-fmode],[data-fgo],[data-freset],[data-fdone],[data-open]');
  if (!b) return; const d = b.dataset;
  if (d.view) return go(d.view);
  if (d.toggle) {
    e.stopPropagation(); const t = S.tasks.find((x) => x.id === d.toggle);
    const r = b.closest('.tr'); if (r) r.classList.add('popping');
    if (t && !t.done) { if (t.repeat && t.repeat !== 'none' && t.due) toast('Concluída! Próxima repetição agendada'); else toast('Concluída ✓'); }
    setTimeout(() => act('task.toggle', { id: d.toggle }), 160); return;
  }
  if (d.star) { e.stopPropagation(); const t = S.tasks.find((x) => x.id === d.star); return act('task.update', { id: d.star, patch: { starred: !t.starred } }); }
  if (d.sort) { sort = d.sort; return render(); }
  if (d.showdone) { showDone = !showDone; return render(); }
  if (d.cleardone) { if (confirm('Apagar todas as tarefas concluídas?')) act('task.clearDone'); return; }
  if (d.listrename) {
    const l = S.lists.find((x) => x.id === d.listrename);
    const v = await api.prompt({ title: 'Renomear lista', icon: 'list', fields: [{ key: 'name', label: 'Nome', value: l.name }], submit: 'Salvar' });
    if (v && v.name.trim()) act('list.update', { id: l.id, patch: { name: v.name.trim() } }); return;
  }
  if (d.listdel) { const l = S.lists.find((x) => x.id === d.listdel); if (confirm(`Excluir a lista "${l.name}"? As tarefas dela ficam em "Sem lista".`)) { act('list.remove', { id: l.id }); go('all'); } return; }
  if (d.clrdue) return upd({ due: null, dueTime: false, remindBefore: null, alarm: false, repeat: 'none' });
  if (d.prio !== undefined) return upd({ priority: Number(d.prio) });
  if (d.subtoggle) return act('subtask.toggle', { id: sel, sid: d.subtoggle });
  if (d.subrm) return act('subtask.remove', { id: sel, sid: d.subrm });
  if (d.del) { const id = d.del; sel = null; act('task.remove', { id }); return toast('Tarefa excluída'); }
  if (d.focusthis) { focus.task = d.focusthis; setMode('focus'); return go('focus'); }
  if (d.fmode) { setMode(d.fmode); return render(); }
  if (d.fgo) {
    if (focus.running) { focus.remaining = focus.left(); focus.running = false; }
    else { focus.endAt = Date.now() + focus.left() * 1000; focus.running = true; }
    return render();
  }
  if (d.freset) { setMode(focus.mode); document.title = 'Tarefas'; return render(); }
  if (d.fdone) { act('task.toggle', { id: focus.task }); focus.task = ''; toast('Tarefa concluída ✓'); return; }
  if (d.open) { if (e.target.closest('button')) return; sel = sel === d.open ? null : d.open; return render(); }
});
document.addEventListener('keydown', (e) => {
  const t = e.target;
  if (t.id === 'qa' && e.key === 'Enter' && t.value.trim()) {
    const p = parseQuick(t.value); if (!p.text) return;
    if (view.startsWith('list:') && !p.list) p.list = view.slice(5) === 'none' ? null : view.slice(5);
    if (view === 'today' && !p.due) { const d = new Date(); d.setHours(9, 0, 0, 0); p.due = d.toISOString(); }
    if (view === 'flagged') p.starred = true;
    t.value = ''; document.getElementById('qhint').innerHTML = parsePreview('');
    act('task.add', p); toast('Tarefa adicionada'); return;
  }
  if (t.dataset && t.dataset.key === 'sub-add' && e.key === 'Enter' && t.value.trim()) { const v = t.value; t.value = ''; act('subtask.add', { id: sel, text: v }); return; }
  if (t.dataset && t.dataset.key === 'd-title' && e.key === 'Enter') { e.preventDefault(); t.blur(); return; }
  if (e.key === 'Escape' && sel) { sel = null; render(); }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') { e.preventDefault(); const qa = document.getElementById('qa'); if (qa) qa.focus(); else go('all'); }
});
let notesT;
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'qa') document.getElementById('qhint').innerHTML = parsePreview(t.value);
  if (t.id === 'search') { q = t.value; render(); }
  if (t.dataset && t.dataset.key === 'd-notes') { clearTimeout(notesT); const v = t.value, id = sel; notesT = setTimeout(() => act('task.update', { id, patch: { notes: v } }), 500); }
});
document.addEventListener('focusout', (e) => {
  const t = e.target;
  if (t.dataset && t.dataset.key === 'd-title') { const v = t.value.replace(/\n/g, ' ').trim(); const task = S.tasks.find((x) => x.id === sel); if (task && v && v !== task.text) upd({ text: v }); }
});
document.addEventListener('change', (e) => {
  const t = e.target; const f = t.dataset && t.dataset.dfield;
  if (t.dataset && t.dataset.listcolor) { act('list.update', { id: t.dataset.listcolor, patch: { color: t.value } }); return; }
  if (t.dataset && t.dataset.ftask) { focus.task = t.value; render(); return; }
  if (!f) return;
  const task = S.tasks.find((x) => x.id === sel); if (!task) return;
  if (f === 'date') {
    if (!t.value) return upd({ due: null, dueTime: false });
    const tm = task.due && task.dueTime ? toLocalTime(task.due) : '09:00';
    upd({ due: new Date(`${t.value}T${tm}`).toISOString() });
  }
  if (f === 'time') {
    if (!task.due) return;
    const dt = toLocalDate(task.due);
    if (!t.value) return upd({ due: new Date(`${dt}T09:00`).toISOString(), dueTime: false });
    upd({ due: new Date(`${dt}T${t.value}`).toISOString(), dueTime: true, remindBefore: task.remindBefore == null ? 0 : task.remindBefore });
  }
  if (f === 'remind') upd({ remindBefore: t.value === '' ? null : Number(t.value) });
  if (f === 'alarm') upd({ alarm: t.checked });
  if (f === 'repeat') upd({ repeat: t.value });
  if (f === 'list') upd({ list: t.value || null });
  if (f === 'starred') upd({ starred: t.checked });
});
document.getElementById('addList').onclick = async () => {
  const v = await api.prompt({ title: 'Nova lista', icon: 'list', fields: [{ key: 'name', label: 'Nome da lista', placeholder: 'Ex.: Faculdade' }], submit: 'Criar' });
  if (v && v.name.trim()) { await act('list.add', { name: v.name.trim(), color: LIST_COLORS[S.lists.length % LIST_COLORS.length] }); toast('Lista criada'); }
};

api.onState((s) => { S = s; render(); });
api.onTab((v) => go(v));
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', render);
setInterval(() => { if (view !== 'focus' && !document.activeElement?.dataset?.key) render(); }, 60000);
(async function () { S = await api.getState(); render(); })();
