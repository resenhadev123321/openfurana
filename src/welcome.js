// Tela de boas-vindas (ao ligar o PC): bom dia + hora, previsão do tempo, lembretes, tarefas, agenda e o calendário do mês.
const DAYS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const p2 = (n) => String(n).padStart(2, '0');
const dash = document.getElementById('dash');
let S = null;

const hm = (d) => { const h = d.getHours(); return S && S.settings.hour12 ? `${h % 12 || 12}:${p2(d.getMinutes())} ${h >= 12 ? 'PM' : 'AM'}` : `${p2(h)}:${p2(d.getMinutes())}`; };
const greet = () => { const h = new Date().getHours(); return h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; };
const sameDay = (a, b) => a.toDateString() === b.toDateString();
function when(iso) {
  const d = new Date(iso), n = new Date(), am = new Date(); am.setDate(n.getDate() + 1);
  if (sameDay(d, n)) return 'Hoje às ' + hm(d);
  if (sameDay(d, am)) return 'Amanhã às ' + hm(d);
  return `${d.getDate()} de ${MONTHS[d.getMonth()].slice(0, 3)} às ${hm(d)}`;
}
const frase = () => { const h = new Date().getHours(); return h < 12 ? 'Que seu dia seja incrível. Aqui está tudo o que você tem pela frente.' : h < 18 ? 'Bem-vindo de volta! Aqui está o resto do seu dia.' : 'Bem-vindo de volta! Veja o que ainda falta hoje e o que vem amanhã.'; };

function list(items, empty, max, cls) {
  if (!items.length) return `<div class="empty">${empty}</div>`;
  return items.slice(0, max).map((x) => `<div class="it${x.late ? ' late' : ''}"><span class="b" style="background:${x.c}"></span><div><b>${esc(x.t)}</b>${x.s ? `<small>${esc(x.s)}</small>` : ''}</div></div>`).join('')
    + (items.length > max ? `<div class="more">+${items.length - max} ${cls}</div>` : '');
}
function calHTML(evDays) {
  const n = new Date(), y = n.getFullYear(), m = n.getMonth(); const first = new Date(y, m, 1).getDay(); const days = new Date(y, m + 1, 0).getDate(); const prev = new Date(y, m, 0).getDate();
  let h = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((w) => `<div class="wd">${w}</div>`).join('');
  for (let i = first - 1; i >= 0; i--) h += `<div class="dd o">${prev - i}</div>`;
  for (let d = 1; d <= days; d++) h += `<div class="dd${d === n.getDate() ? ' t' : ''}${evDays.has(d) ? ' ev' : ''}">${d}</div>`;
  const tail = (7 - ((first + days) % 7)) % 7; for (let d = 1; d <= tail; d++) h += `<div class="dd o">${d}</div>`;
  return `<div class="mh">🗓️ ${MONTHS[m].charAt(0).toUpperCase() + MONTHS[m].slice(1)} de ${y}</div><div class="grid">${h}</div>`;
}

function render() {
  const d = new Date(), now = d.getTime(); const name = (S.settings.userName || '').trim();
  const end = new Date(); end.setDate(end.getDate() + 1); end.setHours(23, 59, 59, 999);
  const rem = (S.reminders || []).filter((r) => new Date(r.when).getTime() <= end.getTime() && !r.done).sort((a, b) => new Date(a.when) - new Date(b.when))
    .map((r) => ({ t: r.text, s: (new Date(r.when) < now ? 'Atrasado · ' : '') + when(r.when), late: new Date(r.when) < now, c: '#FF9F0A' }));
  const tasks = (S.tasks || []).filter((t) => !t.done).sort((a, b) => (a.due ? new Date(a.due) : Infinity) - (b.due ? new Date(b.due) : Infinity))
    .map((t) => ({ t: t.text, s: t.due ? (new Date(t.due) < now ? 'Atrasada · ' : 'Para ') + new Date(t.due).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) : '', late: t.due && new Date(t.due) < now, c: 'var(--acc)' }));
  const evs = (S.events || []).filter((e) => new Date(e.end || e.start).getTime() >= now - 36e5).sort((a, b) => new Date(a.start) - new Date(b.start));
  const evMonth = new Set((S.events || []).map((e) => new Date(e.start)).filter((x) => x.getMonth() === d.getMonth() && x.getFullYear() === d.getFullYear()).map((x) => x.getDate()));
  const agenda = evs.map((e) => ({ t: e.title, s: e.allDay ? (sameDay(new Date(e.start), d) ? 'Hoje · dia todo' : new Date(e.start).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit' }) + ' · dia todo') : when(e.start), c: '#5AC8FA' }));
  const k = window.KOBI ? KOBI.svg({ ...(S.settings.kobi || {}), size: 150, mood: 'happy', uid: 'wk' }) : '';
  dash.innerHTML = `
    <div class="card hero" style="animation-delay:0ms"><div class="kobi">${k}</div>
      <div class="hello"><small>${DAYS[d.getDay()].charAt(0).toUpperCase() + DAYS[d.getDay()].slice(1)}, ${d.getDate()} de ${MONTHS[d.getMonth()]}</small><h1>${greet()}${name ? ', ' + esc(name.split(' ')[0]) : ''}!</h1><p>${frase()}</p></div>
      <div class="clock"><b id="tm">${hm(d)}</b><span>${esc((S.settings.city && S.settings.city.name) || '')}</span></div></div>
    <div class="card wx" id="wx" style="animation-delay:80ms">${wxHTML()}</div>
    <div class="row2">
      <div class="card" style="animation-delay:150ms"><h3><span class="ic" style="background:rgba(255,159,10,.16)">🔔</span>Lembretes<span class="n">${rem.length}</span></h3>${list(rem, 'Nenhum lembrete para hoje 🎉', 4, 'lembretes')}</div>
      <div class="card" style="animation-delay:210ms"><h3><span class="ic" style="background:color-mix(in srgb,var(--acc) 16%,transparent)">✅</span>Tarefas<span class="n">${tasks.length}</span></h3>${list(tasks, 'Nenhuma tarefa pendente. Dia livre!', 4, 'tarefas')}</div>
      <div class="card" style="animation-delay:270ms"><h3><span class="ic" style="background:rgba(90,200,250,.16)">📅</span>Agenda<span class="n">${agenda.length}</span></h3>${list(agenda, S.settings.gcal && S.settings.gcal.ics ? 'Nada na agenda pelos próximos dias.' : 'Conecte sua agenda do Google em Ajustes → Celular e agendas.', 4, 'eventos')}</div>
      <div class="card cal" style="animation-delay:330ms">${calHTML(evMonth)}</div>
    </div>
    <div class="foot"><button class="ok" id="ok">Vamos lá</button><span class="hint">ou aperte Enter</span></div>`;
  document.getElementById('ok').onclick = close;
  document.getElementById('ok').focus();
}

/* previsão do tempo (a mesma do Modo imersivo: open-meteo, pela cidade das configurações) */
let WX = null;
const WXI = (cd, day) => cd === 0 ? [day ? '☀️' : '🌙', 'Céu limpo'] : cd <= 2 ? [day ? '🌤️' : '☁️', 'Poucas nuvens'] : cd === 3 ? ['☁️', 'Nublado'] : cd <= 48 ? ['🌫️', 'Neblina'] : cd <= 67 ? ['🌧️', 'Chuva'] : cd <= 77 ? ['❄️', 'Neve'] : cd <= 82 ? ['🌦️', 'Pancadas de chuva'] : ['⛈️', 'Trovoadas'];
function wxHTML() {
  const city = S.settings.city;
  if (!city || city.lat == null) return `<h3><span class="ic" style="background:rgba(90,160,255,.18)">🌤️</span>Previsão do tempo</h3><div class="none">Escolha sua cidade em Ajustes para ver a previsão aqui.</div>`;
  if (!WX) return `<h3><span class="ic" style="background:rgba(90,160,255,.18)">🌤️</span>${esc(city.name || 'Previsão do tempo')}</h3><div class="none">Carregando a previsão…</div>`;
  if (WX.err) return `<h3><span class="ic" style="background:rgba(90,160,255,.18)">🌤️</span>${esc(city.name || 'Previsão do tempo')}</h3><div class="none">Sem internet agora para ver a previsão.</div>`;
  const [em, ds] = WXI(WX.code, WX.day);
  const days = WX.days.slice(1, 5).map((x) => `<div class="d"><small>${x.dia}</small><i>${WXI(x.code, 1)[0]}</i><b>${x.max}°</b><em>${x.min}°</em></div>`).join('');
  return `<div class="now"><span class="em">${em}</span><div class="tp"><b>${WX.temp}°</b><span>${ds} · ${esc(city.name || '')}<br>Máx ${WX.days[0].max}° · mín ${WX.days[0].min}°${WX.rain != null ? ` · ${WX.rain}% de chuva` : ''}</span></div></div><div class="days">${days}</div>`;
}
async function loadWx() {
  const city = S.settings.city; if (!city || city.lat == null) return;
  try {
    const j = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&current=temperature_2m,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=5`, { signal: AbortSignal.timeout(8000) })).json();
    const D = j.daily;
    WX = { temp: Math.round(j.current.temperature_2m), code: j.current.weather_code, day: j.current.is_day, rain: D.precipitation_probability_max ? D.precipitation_probability_max[0] : null,
      days: D.time.map((t, i) => ({ dia: new Date(t + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''), code: D.weather_code[i], max: Math.round(D.temperature_2m_max[i]), min: Math.round(D.temperature_2m_min[i]) })) };
  } catch { WX = { err: true }; }
  const el = document.getElementById('wx'); if (el) el.innerHTML = wxHTML();
}

let closing = false;
function close() {
  if (closing) return; closing = true;
  dash.classList.add('out'); document.body.style.transition = 'opacity .45s'; setTimeout(() => { document.body.style.opacity = '0'; }, 120);
  setTimeout(() => api.closeWelcome(), 520);
}
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') { e.preventDefault(); close(); } });
setInterval(() => { const t = document.getElementById('tm'); if (t && S) t.textContent = hm(new Date()); }, 1000);

(async function () {
  S = await api.getState();
  const acc = (S.settings.notchCfg && S.settings.notchCfg.accent) || '#A855F7';
  document.documentElement.style.setProperty('--acc', acc);
  render(); loadWx();
})();
