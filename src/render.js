/* Renderização compartilhada dos widgets (janela do widget + prévias nas configurações) */
(function () {
  const DAYS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  const DS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const TINTS = ['glass', 'blue', 'indigo', 'purple', 'pink', 'red', 'orange', 'yellow', 'green', 'teal', 'graphite'];
  const TYPES = {
    clock: { name: 'Relógio', desc: 'Hora e data, digital ou analógico' },
    calendar: { name: 'Calendário', desc: 'Dia de hoje e o mês inteiro' },
    weather: { name: 'Clima', desc: 'Temperatura e previsão da sua cidade' },
    tasks: { name: 'Tarefas', desc: 'Lista de afazeres com check' },
    reminders: { name: 'Lembretes', desc: 'Avisos com horário e notificação' },
    shortcuts: { name: 'Atalhos', desc: 'Abra apps, pastas e sites num clique' },
    notes: { name: 'Notas', desc: 'Bloco de notas rápido' },
    system: { name: 'Sistema', desc: 'CPU, memória e bateria' },
    countdown: { name: 'Contagem', desc: 'Dias até um evento importante' },
    photo: { name: 'Foto', desc: 'Sua foto favorita na área de trabalho' },
    notifs: { name: 'Notificações', desc: 'WhatsApp, e-mail e outros apps' },
    music: { name: 'Música', desc: 'Spotify: tocando agora, controles e fila' },
  };

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const p2 = (n) => String(n).padStart(2, '0');
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

  function hm(d, s) {
    let h = d.getHours();
    if (s.hour12) return { t: (h % 12 || 12) + ':' + p2(d.getMinutes()), ap: h >= 12 ? 'PM' : 'AM' };
    return { t: p2(h) + ':' + p2(d.getMinutes()), ap: '' };
  }
  function whenLabel(iso, s) {
    const d = new Date(iso), now = new Date();
    const tm = hm(d, s); const t = tm.t + (tm.ap ? ' ' + tm.ap : '');
    const tom = new Date(now); tom.setDate(now.getDate() + 1);
    if (sameDay(d, now)) return 'Hoje, ' + t;
    if (sameDay(d, tom)) return 'Amanhã, ' + t;
    const yest = new Date(now); yest.setDate(now.getDate() - 1);
    if (sameDay(d, yest)) return 'Ontem, ' + t;
    return `${DS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}, ${t}`;
  }

  /* ---------- ícones ---------- */
  const I = {
    check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="7" r="1.6"/><circle cx="5" cy="12" r="1.6"/><circle cx="5" cy="17" r="1.6"/><rect x="9" y="6" width="11" height="2" rx="1"/><rect x="9" y="11" width="11" height="2" rx="1"/><rect x="9" y="16" width="11" height="2" rx="1"/></svg>',
    bell: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3a6 6 0 0 0-6 6v3.6L4.4 15.3A1 1 0 0 0 5.3 17h13.4a1 1 0 0 0 .9-1.7L18 12.6V9a6 6 0 0 0-6-6zm-2.4 15.5a2.5 2.5 0 0 0 4.8 0z"/></svg>',
    expand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" fill="none"/></svg>',
    pen: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M15.7 4.3a2 2 0 0 1 2.8 0l1.2 1.2a2 2 0 0 1 0 2.8L9.4 18.6 4 20l1.4-5.4z"/></svg>',
    loc: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20.5 3.5L3.6 10.6c-.8.3-.7 1.4.1 1.6l6.6 1.5 1.5 6.6c.2.8 1.3.9 1.6.1z"/></svg>',
    chip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="6" y="6" width="12" height="12" rx="2.5"/><path d="M9 2.5v3M15 2.5v3M9 18.5v3M15 18.5v3M2.5 9h3M2.5 15h3M18.5 9h3M18.5 15h3"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z"/></svg>',
    photo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="M4 17l5-4.5 4 3.5 3-2.5 4 3.5"/></svg>',
  };

  /* ---------- clima ---------- */
  function wInfo(code) {
    if (code === 0) return { k: 'clear', l: 'Céu limpo' };
    if (code === 1) return { k: 'partly', l: 'Predom. limpo' };
    if (code === 2) return { k: 'partly', l: 'Parc. nublado' };
    if (code === 3) return { k: 'cloudy', l: 'Nublado' };
    if (code === 45 || code === 48) return { k: 'fog', l: 'Neblina' };
    if (code >= 51 && code <= 57) return { k: 'drizzle', l: 'Garoa' };
    if (code >= 61 && code <= 67) return { k: 'rain', l: 'Chuva' };
    if (code >= 71 && code <= 77) return { k: 'snow', l: 'Neve' };
    if (code >= 80 && code <= 82) return { k: 'rain', l: 'Pancadas de chuva' };
    if (code === 85 || code === 86) return { k: 'snow', l: 'Neve' };
    if (code >= 95) return { k: 'storm', l: 'Tempestade' };
    return { k: 'cloudy', l: '—' };
  }
  function wIcon(k, day, size) {
    const cloud = (dx = 0, dy = 0, c = '#fff', o = 1) => `<g transform="translate(${dx} ${dy})" fill="${c}" opacity="${o}"><circle cx="24" cy="36" r="10"/><circle cx="35" cy="29" r="13"/><circle cx="46" cy="37" r="9"/><rect x="14" y="36" width="41" height="10" rx="5"/></g>`;
    const sun = (cx, cy, r) => {
      let rays = ''; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; rays += `<line x1="${cx + Math.cos(a) * (r + 4)}" y1="${cy + Math.sin(a) * (r + 4)}" x2="${cx + Math.cos(a) * (r + 9)}" y2="${cy + Math.sin(a) * (r + 9)}"/>`; }
      return `<g stroke="#FFD60A" stroke-width="3.4" stroke-linecap="round">${rays}</g><circle cx="${cx}" cy="${cy}" r="${r}" fill="#FFD60A"/>`;
    };
    const moon = (cx, cy, r) => `<path d="M${cx + r * 0.3} ${cy - r} a${r} ${r} 0 1 0 ${r * 0.7} ${r * 1.55} a${r * 0.82} ${r * 0.82} 0 0 1 -${r * 0.7} -${r * 1.55}z" fill="#F2F2F7"/>`;
    let g = '';
    if (k === 'clear') g = day ? sun(32, 32, 13) : moon(30, 32, 15);
    else if (k === 'partly') g = (day ? sun(22, 22, 10) : moon(22, 22, 11)) + cloud(4, 8);
    else if (k === 'cloudy') g = cloud(-4, -6, '#fff', 0.6) + cloud(4, 4);
    else if (k === 'fog') g = cloud(0, -6) + '<g stroke="#fff" stroke-width="3.4" stroke-linecap="round" opacity=".85"><line x1="14" y1="50" x2="50" y2="50"/><line x1="20" y1="57" x2="44" y2="57"/></g>';
    else if (k === 'drizzle' || k === 'rain') g = cloud(0, -6) + `<g stroke="#64D2FF" stroke-width="3.4" stroke-linecap="round"><line x1="24" y1="48" x2="21" y2="56"/><line x1="34" y1="48" x2="31" y2="56"/>${k === 'rain' ? '<line x1="44" y1="48" x2="41" y2="56"/>' : ''}</g>`;
    else if (k === 'snow') g = cloud(0, -6) + '<g fill="#fff"><circle cx="23" cy="51" r="2.6"/><circle cx="33" cy="55" r="2.6"/><circle cx="43" cy="51" r="2.6"/></g>';
    else if (k === 'storm') g = cloud(0, -8) + '<path d="M34 40l-8 12h7l-3 10 10-14h-7l3-8z" fill="#FFD60A"/>';
    return `<svg class="wxi" viewBox="0 0 64 64" width="${size}" height="${size}">${g}</svg>`;
  }
  function skyClass(d) {
    if (!d) return 'sky-day';
    const c = d.current; const k = wInfo(c.weather_code).k;
    if (k === 'storm' || k === 'rain' || k === 'drizzle') return c.is_day ? 'sky-rain' : 'sky-night-rain';
    if (!c.is_day) return 'sky-night';
    if (k === 'cloudy' || k === 'fog' || k === 'snow') return 'sky-cloud';
    return 'sky-day';
  }

  /* ---------- relógio ---------- */
  function analog() {
    let t = '';
    for (let i = 0; i < 60; i++) if (i % 5) t += `<line x1="100" y1="7" x2="100" y2="12" transform="rotate(${i * 6} 100 100)" class="tk"/>`;
    let n = '';
    for (let i = 1; i <= 12; i++) { const a = (i * 30 - 90) * Math.PI / 180; n += `<text x="${(100 + 77 * Math.cos(a)).toFixed(1)}" y="${(100 + 77 * Math.sin(a)).toFixed(1)}" class="num">${i}</text>`; }
    return `<svg class="analog" viewBox="0 0 200 200"><circle cx="100" cy="100" r="98" class="face"/>${t}${n}
      <line class="hand hh" data-hand="h" x1="100" y1="100" x2="100" y2="56"/>
      <line class="hand mh" data-hand="m" x1="100" y1="100" x2="100" y2="24"/>
      <line class="hand sh" data-hand="s" x1="100" y1="118" x2="100" y2="16"/>
      <circle cx="100" cy="100" r="6" class="pin"/><circle cx="100" cy="100" r="2.4" class="pin2"/></svg>`;
  }
  const bar = (key, label) => `<div class="prog"><div class="prog-l"><span>${label}</span><span data-clock="${key}T"></span></div><div class="prog-b"><i data-clock="${key}"></i></div></div>`;
  function clock(w, s) {
    const mode = (w.data && w.data.mode) || (w.size === 'small' ? 'analog' : 'digital');
    const time = `<div class="clk-time"><span data-clock="hm"></span><span class="clk-sec" data-clock="sec"></span><span class="clk-ap" data-clock="ap"></span></div>`;
    if (mode === 'analog') {
      if (w.size === 'small') return `<div class="clk-a-s">${analog()}</div>`;
      if (w.size === 'medium') return `<div class="clk-a-m">${analog()}<div class="clk-side"><div class="clk-wd" data-clock="wd"></div>${time}<div class="clk-date" data-clock="date"></div></div></div>`;
      return `<div class="clk-a-l">${analog()}<div class="clk-foot" data-clock="long"></div></div>`;
    }
    if (w.size === 'small') return `<div class="clk-d-s"><div class="clk-wd" data-clock="wd"></div>${time}<div class="clk-date" data-clock="date"></div></div>`;
    if (w.size === 'medium') return `<div class="clk-d-m"><div class="clk-wd" data-clock="wd"></div>${time}<div class="clk-date" data-clock="long"></div>${bar('day', 'Dia')}</div>`;
    return `<div class="clk-d-l"><div class="clk-wd" data-clock="wd"></div>${time}<div class="clk-date" data-clock="long"></div><div class="progs">${bar('day', 'Dia')}${bar('week', 'Semana')}${bar('month', 'Mês')}${bar('year', 'Ano')}</div></div>`;
  }
  function tick(root, s) {
    const d = new Date(); const t = hm(d, s);
    const sod = d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();
    const dayP = sod / 86400;
    const weekP = (((d.getDay() + 6) % 7) + dayP) / 7;
    const dim = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    const monthP = (d.getDate() - 1 + dayP) / dim;
    const y0 = new Date(d.getFullYear(), 0, 1), y1 = new Date(d.getFullYear() + 1, 0, 1);
    const yearP = (d - y0) / (y1 - y0);
    const vals = {
      hm: t.t, ap: t.ap, sec: s.showSeconds ? ':' + p2(d.getSeconds()) : '',
      wd: DAYS[d.getDay()].split('-')[0].toUpperCase(),
      date: `${d.getDate()} de ${MONTHS[d.getMonth()]}`,
      long: cap(`${DAYS[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]}`),
      dayT: Math.floor(dayP * 100) + '%', weekT: Math.floor(weekP * 100) + '%', monthT: Math.floor(monthP * 100) + '%', yearT: Math.floor(yearP * 100) + '%',
    };
    const bars = { day: dayP, week: weekP, month: monthP, year: yearP };
    root.querySelectorAll('[data-clock]').forEach((el) => {
      const k = el.dataset.clock;
      if (k in bars) { const v = (bars[k] * 100).toFixed(2) + '%'; if (el.style.width !== v) el.style.width = v; return; }
      const v = vals[k]; if (v !== undefined && el.textContent !== v) el.textContent = v;
    });
    const ang = { h: ((d.getHours() % 12) + d.getMinutes() / 60) * 30, m: (d.getMinutes() + d.getSeconds() / 60) * 6, s: d.getSeconds() * 6 };
    root.querySelectorAll('[data-hand]').forEach((el) => el.setAttribute('transform', `rotate(${ang[el.dataset.hand]} 100 100)`));
  }

  /* ---------- calendário ---------- */
  function monthGrid(d, rem) {
    const y = d.getFullYear(), m = d.getMonth();
    const first = new Date(y, m, 1).getDay(); const n = new Date(y, m + 1, 0).getDate();
    const marks = new Set(rem.filter((r) => { const x = new Date(r.when); return x.getFullYear() === y && x.getMonth() === m; }).map((r) => new Date(r.when).getDate()));
    let h = `<div class="mg"><div class="mg-m">${cap(MONTHS[m])}</div><div class="mg-g">${['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((x) => `<b>${x}</b>`).join('')}`;
    for (let i = 0; i < first; i++) h += '<span></span>';
    for (let i = 1; i <= n; i++) h += `<span class="${i === d.getDate() ? 'today' : ''}${marks.has(i) ? ' mark' : ''}">${i}</span>`;
    return h + '</div></div>';
  }
  function upcoming(rem, n) { const now = Date.now() - 3600e3; return rem.filter((r) => new Date(r.when).getTime() >= now).sort((a, b) => new Date(a.when) - new Date(b.when)).slice(0, n); }
  function calendar(w, s, S) {
    const d = new Date(); const rem = S.reminders || [];
    const today = rem.filter((r) => sameDay(new Date(r.when), d)).sort((a, b) => new Date(a.when) - new Date(b.when));
    const ev = (r) => `<div class="ev"><i></i><div><div class="ev-t">${esc(r.text)}</div><div class="ev-w">${hm(new Date(r.when), s).t}</div></div></div>`;
    const day = `<div class="cal-wd">${DAYS[d.getDay()].split('-')[0].toUpperCase()}</div><div class="cal-n">${d.getDate()}</div>`;
    if (w.size === 'small') return `<div class="cal-s">${day}<div class="cal-evs">${today.length ? today.slice(0, 2).map(ev).join('') : '<div class="muted sm">Nenhum evento hoje</div>'}</div></div>`;
    if (w.size === 'medium') return `<div class="cal-m"><div class="cal-l">${day}<div class="cal-evs">${today.length ? today.slice(0, 2).map(ev).join('') : '<div class="muted sm">Nenhum evento hoje</div>'}</div></div>${monthGrid(d, rem)}</div>`;
    const up = upcoming(rem, 3);
    return `<div class="cal-l-wrap"><div class="cal-lhead"><div><div class="cal-wd">${cap(DAYS[d.getDay()])}</div><div class="cal-big">${d.getDate()} de ${MONTHS[d.getMonth()]}</div></div></div>${monthGrid(d, rem)}<div class="cal-up">${up.length ? up.map((r) => `<div class="ev"><i></i><div><div class="ev-t">${esc(r.text)}</div><div class="ev-w">${whenLabel(r.when, s)}</div></div></div>`).join('') : '<div class="muted sm">Sem lembretes próximos</div>'}</div></div>`;
  }

  /* ---------- clima ---------- */
  function weather(w, s, S, ctx) {
    const d = ctx.weather; const city = (s.city && s.city.name) || 'Escolha uma cidade';
    if (!d) return `<div class="wx-empty">${wIcon('partly', 1, 46)}<div class="wx-city">${esc(city)}</div><div class="sm o7">${ctx.weatherError ? 'Sem conexão — tentando de novo…' : 'Carregando clima…'}</div></div>`;
    const c = d.current; const inf = wInfo(c.weather_code);
    const hi = Math.round(d.daily.temperature_2m_max[0]), lo = Math.round(d.daily.temperature_2m_min[0]);
    const head = `<div class="wx-head"><div><div class="wx-city">${esc(city)} <span class="wx-loc">${I.loc}</span></div><div class="wx-temp">${Math.round(c.temperature_2m)}°</div></div>${w.size !== 'small' ? `<div class="wx-r">${wIcon(inf.k, c.is_day, 26)}<div class="wx-cond">${inf.l}</div><div class="wx-hl">Máx.: ${hi}° Mín.: ${lo}°</div></div>` : ''}</div>`;
    if (w.size === 'small') return `<div class="wx-s">${head}<div class="wx-foot">${wIcon(inf.k, c.is_day, 22)}<div class="wx-cond">${inf.l}</div><div class="wx-hl">Máx.: ${hi}° Mín.: ${lo}°</div></div></div>`;
    let idx = d.hourly.time.indexOf(String(c.time).slice(0, 13) + ':00'); if (idx < 0) idx = 0;
    let hours = '';
    for (let i = 0; i < 6; i++) {
      const j = idx + i; if (j >= d.hourly.time.length) break;
      const hh = Number(d.hourly.time[j].slice(11, 13));
      const lab = i === 0 ? 'Agora' : s.hour12 ? `${hh % 12 || 12}${hh >= 12 ? 'PM' : 'AM'}` : `${p2(hh)}h`;
      hours += `<div class="hr"><div class="hr-t">${lab}</div>${wIcon(wInfo(d.hourly.weather_code[j]).k, d.hourly.is_day ? d.hourly.is_day[j] : 1, 24)}<div class="hr-v">${Math.round(d.hourly.temperature_2m[j])}°</div></div>`;
    }
    const hourly = `<div class="wx-hours">${hours}</div>`;
    if (w.size === 'medium') return `<div class="wx-m">${head}${hourly}</div>`;
    const mins = d.daily.temperature_2m_min, maxs = d.daily.temperature_2m_max;
    const gmin = Math.min(...mins.slice(0, 6)), gmax = Math.max(...maxs.slice(0, 6)); const span = Math.max(1, gmax - gmin);
    let days = '';
    for (let i = 0; i < Math.min(6, d.daily.time.length); i++) {
      const dt = new Date(d.daily.time[i] + 'T12:00:00');
      const a = ((mins[i] - gmin) / span) * 100, b = ((maxs[i] - gmin) / span) * 100;
      days += `<div class="dy"><div class="dy-n">${i === 0 ? 'Hoje' : DS[dt.getDay()]}</div>${wIcon(wInfo(d.daily.weather_code[i]).k, 1, 22)}<div class="dy-lo">${Math.round(mins[i])}°</div><div class="dy-bar"><i style="left:${a}%;width:${Math.max(6, b - a)}%"></i></div><div class="dy-hi">${Math.round(maxs[i])}°</div></div>`;
    }
    return `<div class="wx-l">${head}${hourly}<div class="wx-days">${days}</div></div>`;
  }

  /* ---------- tarefas ---------- */
  /* tarefas (versão completa): grande = abas + atrasadas + subtarefas + ações; médio = hoje + atrasadas; pequeno = só hoje */
  const TK = {
    mic: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    skip: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M5 6l8 6-8 6zM13 6l8 6-8 6z"/></svg>',
    alarm: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="13" r="7"/><path d="M12 10v3l2 2M4 5l3-2M20 5l-3-2"/></svg>',
    rep: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/></svg>',
    chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
  };
  const TPC = ['', '#64D2FF', '#FF9F0A', '#FF453A'];
  let TKOPEN = null; // tarefa aberta (clique mostra o texto inteiro, notas e subtarefas)
  const sod = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
  const tLate = (t, now) => t.due && !t.done && (t.dueTime ? new Date(t.due) < now : sod(t.due).getTime() + 864e5 <= now.getTime());
  function tBuckets(S) {
    const now = new Date(), t0 = sod(now).getTime(), t1 = t0 + 864e5, all = S.tasks || [];
    const byDue = (a, b) => (new Date(a.due || 8.64e15) - new Date(b.due || 8.64e15)) || ((b.priority || 0) - (a.priority || 0));
    const late = all.filter((t) => tLate(t, now)).sort(byDue);
    const today = all.filter((t) => !t.done && t.due && !tLate(t, now) && new Date(t.due).getTime() < t1).sort(byDue);
    const next = all.filter((t) => !t.done && t.due && new Date(t.due).getTime() >= t1).sort(byDue);
    const nodue = all.filter((t) => !t.done && !t.due).sort((a, b) => (b.priority || 0) - (a.priority || 0) || (a.created || 0) - (b.created || 0));
    const doneToday = all.filter((t) => t.done && (t.completedAt || 0) >= t0).sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
    const doneAll = all.filter((t) => t.done).sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
    return { now, late, today, next, nodue, doneToday, doneAll };
  }
  function tTime(t, s, now) {
    if (!t.due) return '';
    const d = new Date(t.due), diff = Math.round((sod(d) - sod(now)) / 864e5);
    const day = diff === 0 ? '' : diff === -1 ? 'ontem' : diff === 1 ? 'amanhã' : diff > 1 && diff < 7 ? DS[d.getDay()].toLowerCase() : `${d.getDate()}/${p2(d.getMonth() + 1)}`;
    if (!t.dueTime) return day || 'hoje';
    const tm = hm(d, s); const hh = tm.t + (tm.ap ? ' ' + tm.ap : '');
    return day ? day + ' · ' + hh : hh;
  }
  function tRep(t) {
    if (!t.repeat || t.repeat === 'none') return '';
    if (t.repeat === 'daily') return 'todo dia';
    if (t.repeat === 'weekly') return t.due ? 'toda ' + DAYS[new Date(t.due).getDay()].replace('-feira', '') : 'toda semana';
    if (t.repeat === 'monthly') return 'todo mês';
    return 'repete';
  }
  function tRow(t, s, S, B, opt) {
    const late = tLate(t, B.now), lst = t.list && (S.lists || []).find((l) => l.id === t.list);
    const subs = t.subtasks || [], sd = subs.filter((x) => x.done).length;
    const tm = tTime(t, s, B.now), rep = tRep(t);
    let meta = '';
    if (!opt.compact) {
      if (tm) meta += `<span class="tk-chip${late ? ' red' : ' blue'}">${TK.alarm}${esc(tm)}</span>`;
      if (rep) meta += `<span class="tk-chip">${TK.rep}${esc(rep)}</span>`;
      if (lst) meta += `<span class="tk-chip" style="--lc:${esc(lst.color || '#8E8E93')}"><i class="tk-dot"></i>${esc(lst.name)}</span>`;
      if (subs.length) meta += `<span class="tk-sub"><i style="width:${Math.round(sd / subs.length * 100)}%"></i></span><span class="tk-subn">${sd}/${subs.length}</span>`;
    }
    const right = opt.compact && tm && !(opt.tiny && late) ? `<span class="tk-chip${late ? ' red' : ' blue'} tk-r">${esc(tm)}</span>` : '';
    const acts = opt.actions ? `<span class="tk-acts nd">${opt.edit ? `<button class="tk-ab nd" data-act="task.edit" data-id="${t.id}" title="Editar">${I.pen}</button><button class="tk-ab nd" data-act="task.later" data-id="${t.id}" title="Adiar para amanhã">${TK.skip}</button>` : ''}<button class="tk-ab x2 nd" data-act="task.remove" data-id="${t.id}" title="Apagar">×</button></span>` : '';
    const open = TKOPEN === t.id;
    const extra = open ? `${t.notes ? `<div class="tk-notes">${esc(t.notes)}</div>` : ''}${subs.length ? `<div class="tk-subs">${subs.map((x) => `<button class="tk-si nd${x.done ? ' on' : ''}" data-act="subtask.toggle" data-id="${t.id}" data-sid="${x.id}"><i>${x.done ? '✓' : ''}</i>${esc(x.text)}</button>`).join('')}</div>` : ''}` : '';
    return `<div class="tk-row${late ? ' late' : ''}${opt.compact ? ' cp' : ''}${open ? ' open' : ''}"${t.priority ? ` style="--pc:${TPC[t.priority]}"` : ''}>${opt.compact ? '' : '<i class="tk-bar"></i>'}<button class="tk-chk nd" data-act="task.toggle" data-id="${t.id}">${I.check}</button><div class="tk-main nd" data-act="task.open" data-id="${t.id}" title="${open ? '' : 'Clique para ver inteira'}"><div class="tk-txt">${esc(t.text)}</div>${meta ? `<div class="tk-meta">${meta}</div>` : ''}${extra}</div>${right}${acts}</div>`;
  }
  function tDoneRow(t, s, opt) {
    const at = t.completedAt ? hm(new Date(t.completedAt), s) : null;
    return `<div class="tk-row done${TKOPEN === t.id ? ' open' : ''}"><button class="tk-chk on nd" data-act="task.toggle" data-id="${t.id}">${I.check}</button><div class="tk-main nd" data-act="task.open" data-id="${t.id}"><div class="tk-txt">${esc(t.text)}</div></div>${at && !opt.noTime ? `<span class="tk-chip green tk-hide">feita ${at.t}</span>` : ''}<span class="tk-acts nd"><button class="tk-ab x2 nd" data-act="task.remove" data-id="${t.id}" title="Apagar">×</button></span></div>`;
  }
  function tRing(done, total, size) {
    const r = size / 2 - 4, c = 2 * Math.PI * r, f = total ? done / total : 0;
    return `<svg class="tk-ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--tile)" stroke-width="4"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#5EE08A" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(c * f).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/><text x="50%" y="54%" text-anchor="middle" dominant-baseline="middle">${Math.round(f * 100)}%</text></svg>`;
  }
  function tasks(w, s, S, ctx) {
    TKOPEN = ctx.tkOpen || null;
    const B = tBuckets(S), D = w.data || {};
    const dayTotal = B.late.length + B.today.length + B.doneToday.length, dayDone = B.doneToday.length;
    const addRow = (ph) => ctx.preview ? '' : `<div class="tk-add nd"><span class="tk-plus">+</span><input class="task-input nd" data-key="task-input" placeholder="${ph}" maxlength="200"><button class="tk-mic nd" data-act="task.voice" title="Falar com o Furana">${TK.mic}</button></div>`;
    if (w.size === 'small') {
      const list = [...B.late.slice(0, 1), ...B.today, ...B.nodue].slice(0, 3);
      return `<div class="tk tk-s"><div class="tk-sh"><div class="ls-ico sm">${I.list}</div><b>Hoje</b><span class="tk-cnt">${dayDone}/${dayTotal}</span></div>
        ${list.length ? list.map((t) => tRow(t, s, S, B, { compact: true, tiny: true })).join('') : '<div class="tk-empty">Tudo feito por hoje ✓</div>'}</div>`;
    }
    if (w.size === 'medium') {
      const list = [...B.late, ...B.today, ...B.nodue];
      return `<div class="tk tk-m"><div class="tk-sh"><div class="ls-ico sm">${I.list}</div><b>${esc(D.title || 'Hoje')}</b><span class="tk-cnt">${dayDone}/${dayTotal}</span><button class="hbtn nd" data-act="tasks.app" title="Abrir app de Tarefas">${I.expand}</button></div>
        <div class="tk-list">${list.length ? list.map((t) => tRow(t, s, S, B, { compact: true, actions: true })).join('') : '<div class="tk-empty">Nada para hoje ✓</div>'}</div>${addRow('Nova tarefa… (ex.: ligar pro João 15h)')}</div>`;
    }
    const tab = D.tab || 'hoje', now = B.now;
    const cnt = { hoje: B.late.length + B.today.length, prox: B.next.length, feitas: B.doneAll.length };
    const tabs = [['hoje', 'Hoje', cnt.hoje], ['prox', 'Próximos', cnt.prox], ['feitas', 'Feitas', cnt.feitas], ['todas', 'Todas', null]]
      .map(([k, l, n]) => `<button class="tk-tab nd${tab === k ? ' on' : ''}" data-act="task.tab" data-tab="${k}">${l}${n ? ` <em>${n}</em>` : ''}</button>`).join('');
    const R = (t) => tRow(t, s, S, B, { actions: true, edit: true });
    let body = '';
    const sec = (name, items, cls) => items.length ? `<div class="tk-sec${cls ? ' ' + cls : ''}">${name}</div>${items.map(R).join('')}` : '';
    if (tab === 'hoje') {
      body = sec('● Atrasada' + (B.late.length > 1 ? 's' : ''), B.late, 'red') + sec('Hoje', B.today) + sec('Sem data', B.nodue);
      if (!B.late.length && !B.today.length && !B.nodue.length) body = '<div class="tk-empty">Nada para hoje ✓</div>';
      if (B.doneToday.length) {
        const open = D.doneOpen !== false;
        body += `<button class="tk-dhead nd${open ? ' open' : ''}" data-act="task.doneToggle">✓ Feitas hoje (${B.doneToday.length})${TK.chev}</button>` + (open ? B.doneToday.map((t) => tDoneRow(t, s, {})).join('') : '');
      }
    } else if (tab === 'prox') {
      const groups = {}; for (const t of B.next) { const d = new Date(t.due); const k = Math.round((sod(d) - sod(now)) / 864e5) === 1 ? 'Amanhã' : cap(DAYS[d.getDay()].replace('-feira', '')) + ', ' + d.getDate() + '/' + p2(d.getMonth() + 1); (groups[k] = groups[k] || []).push(t); }
      body = Object.keys(groups).map((k) => sec(k, groups[k])).join('') || '<div class="tk-empty">Nada agendado para depois de hoje</div>';
    } else if (tab === 'feitas') {
      body = B.doneAll.slice(0, 40).map((t) => tDoneRow(t, s, {})).join('') || '<div class="tk-empty">Nenhuma tarefa feita ainda</div>';
    } else {
      body = sec('● Atrasadas', B.late, 'red') + sec('Hoje', B.today) + sec('Próximos', B.next) + sec('Sem data', B.nodue) + (B.doneAll.length ? `<div class="tk-sec">Feitas</div>${B.doneAll.slice(0, 20).map((t) => tDoneRow(t, s, {})).join('')}` : '');
      if (!body) body = '<div class="tk-empty">Nenhuma tarefa</div>';
    }
    const n = new Date();
    const sub = `${cap(DAYS[n.getDay()].replace('-feira', ''))}, ${n.getDate()} de ${MONTHS[n.getMonth()].slice(0, 3)} · ${dayDone} de ${dayTotal} feitas`;
    return `<div class="tk tk-l"><div class="tk-head"><div class="ls-ico">${I.list}</div><div class="tk-ht"><b>${esc(D.title || 'Tarefas')}</b><span>${sub}</span></div>${tRing(dayDone, dayTotal, 46)}</div>
      <div class="tk-tabs">${tabs}</div><div class="tk-list">${body}</div>${addRow('Nova tarefa… (ex.: ligar pro cliente amanhã 9h)')}</div>`;
  }
  function tasksOld(w, s, S, ctx) {
    const all = S.tasks || []; const pend = all.filter((t) => !t.done); const done = all.filter((t) => t.done);
    const list = [...pend, ...done];
    const title = esc((w.data && w.data.title) || 'Tarefas');
    const PC = ['', '#64D2FF', '#FF9F0A', '#FF453A'];
    const item = (t) => `<div class="ti${t.done ? ' done' : ''}"${t.priority ? ` style="--pc:${PC[t.priority]}"` : ''}><button class="chk nd" data-act="task.toggle" data-id="${t.id}">${I.check}</button><span class="tt">${t.priority ? `<b class="tprio">${'!'.repeat(t.priority)}</b>` : ''}${esc(t.text)}</span><button class="x nd" data-act="task.remove" data-id="${t.id}" title="Excluir">×</button></div>`;
    const plus = `<button class="hbtn nd" data-act="tasks.app" title="Abrir app de Tarefas">${I.expand}</button><button class="hbtn nd" data-act="task.new" title="Nova tarefa">${I.plus}</button>`;
    if (w.size === 'small') {
      return `<div class="ls"><div class="ls-top"><div class="ls-ico">${I.list}</div><div class="ls-num">${pend.length}</div></div><div class="ls-title">${title}${plus}</div><div class="ls-items">${pend.slice(0, 3).map((t) => `<div class="ls-i">${esc(t.text)}</div>`).join('') || '<div class="muted sm">Tudo feito!</div>'}</div></div>`;
    }
    const max = w.size === 'medium' ? (ctx.preview ? 3 : 2) : (ctx.preview ? 9 : 8);
    const rest = list.length - max;
    return `<div class="lm"><div class="lh"><div class="ls-ico sm">${I.list}</div><div class="lh-t">${title}</div><div class="lh-c">${pend.length}</div>${plus}</div>
      <div class="lbody">${list.length ? list.slice(0, max).map(item).join('') : '<div class="empty">Nenhuma tarefa por aqui ✓</div>'}${rest > 0 && w.size !== 'medium' ? `<div class="more">+${rest} mais</div>` : ''}</div>
      ${ctx.preview ? '' : `<div class="addrow nd"><span class="addplus">${I.plus}</span><input class="task-input nd" data-key="task-input" placeholder="Nova tarefa" maxlength="200"></div>`}</div>`;
  }

  /* ---------- lembretes ---------- */
  function reminders(w, s, S) {
    const now = Date.now();
    const list = [...(S.reminders || [])].sort((a, b) => new Date(a.when) - new Date(b.when));
    const plus = `<button class="hbtn nd" data-act="reminder.new" title="Novo lembrete">${I.plus}</button>`;
    const rep = (r) => (r.repeat === 'daily' ? ' · todo dia' : r.repeat === 'weekly' ? ' · toda semana' : '');
    if (w.size === 'small') {
      const n = list[0];
      return `<div class="ls rem"><div class="ls-top"><div class="ls-ico or">${I.bell}</div><div class="ls-num">${list.length}</div></div><div class="ls-title">Lembretes${plus}</div>${n ? `<div class="rs-next${new Date(n.when) < now ? ' late' : ''}"><div class="rs-t">${esc(n.text)}</div><div class="rs-w">${whenLabel(n.when, s)}</div></div>` : '<div class="muted sm">Nada agendado</div>'}</div>`;
    }
    const max = w.size === 'medium' ? 2 : 6;
    const item = (r) => `<div class="ri${new Date(r.when) < now ? ' late' : ''}"><button class="chk or nd" data-act="reminder.complete" data-id="${r.id}" title="Concluir">${I.check}</button><div class="rt"><div class="rt-t">${esc(r.text)}</div><div class="rt-w">${whenLabel(r.when, s)}${rep(r)}</div></div><button class="x nd" data-act="reminder.remove" data-id="${r.id}" title="Excluir">×</button></div>`;
    return `<div class="lm"><div class="lh"><div class="ls-ico sm or">${I.bell}</div><div class="lh-t">Lembretes</div><div class="lh-c">${list.length}</div>${plus}</div><div class="lbody">${list.length ? list.slice(0, max).map(item).join('') : '<div class="empty">Sem lembretes. Clique em + para criar.</div>'}${list.length > max ? `<div class="more">+${list.length - max} mais</div>` : ''}</div></div>`;
  }

  /* ---------- atalhos ---------- */
  const PAL = [['#5E5CE6', '#0A84FF'], ['#FF375F', '#FF9F0A'], ['#30D158', '#00C7BE'], ['#BF5AF2', '#5E5CE6'], ['#FF9F0A', '#FFD60A'], ['#64D2FF', '#0A84FF'], ['#FF453A', '#FF375F'], ['#8E8E93', '#48484A']];
  function letterTile(name) {
    let h = 0; for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const [a, b] = PAL[h % PAL.length];
    return `<span class="lt" style="background:linear-gradient(145deg,${a},${b})">${esc(String(name).trim().charAt(0).toUpperCase() || '?')}</span>`;
  }
  function shortcuts(w, s, S, ctx) {
    const items = (w.data && w.data.items) || [];
    const capN = { small: 4, medium: 8, large: 16 }[w.size] || 4;
    const shown = items.slice(0, items.length < capN ? items.length : capN);
    let h = shown.map((it) => {
      let ico;
      if (it.kind === 'url') { let host = ''; try { host = new URL(it.target).hostname; } catch { /* */ } ico = host ? `<img class="fav" data-host="${esc(host)}" data-name="${esc(it.name)}" src="https://${esc(host)}/apple-touch-icon.png" draggable="false">` : letterTile(it.name); }
      else if (ctx.icons && ctx.icons[it.id]) ico = `<img class="fi" src="${ctx.icons[it.id]}" draggable="false">`;
      else ico = letterTile(it.name);
      return `<button class="sc nd" data-act="sc.open" data-sid="${it.id}" title="${esc(it.name)}"><span class="sc-i">${ico}</span><span class="sc-n">${esc(it.name)}</span></button>`;
    }).join('');
    if (items.length < capN && !ctx.preview) h += `<button class="sc add nd" data-act="sc.add" title="Adicionar atalho"><span class="sc-i">${I.plus}</span><span class="sc-n">Adicionar</span></button>`;
    const hint = !items.length && w.size !== 'small' && !ctx.preview ? '<div class="sc-hint">Arraste apps, pastas ou arquivos para cá</div>' : '';
    return `<div class="scg nd">${h}</div>${hint}`;
  }

  /* ---------- notas ---------- */
  function notes(w, s, S, ctx) {
    const t = (w.data && w.data.text) || '';
    return `<div class="note"><div class="note-h">${I.pen}<span>Notas</span></div>${ctx.preview ? `<div class="note-ta">${esc(t || 'Ideias para o fim de semana:\n• Cinema\n• Trilha no parque')}</div>` : `<textarea class="note-ta nd" data-key="note" placeholder="Escreva algo…" spellcheck="false">${esc(t)}</textarea>`}</div>`;
  }

  /* ---------- sistema ---------- */
  function ring(v, color, label, txt, size) {
    const r = 15.5, c = 2 * Math.PI * r; const pct = Math.max(0, Math.min(1, v || 0));
    return `<div class="ring" style="--rs:${size}px"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="${r}" class="rbg"/><circle cx="20" cy="20" r="${r}" class="rfg" stroke="${color}" stroke-dasharray="${(pct * c).toFixed(2)} ${c.toFixed(2)}" transform="rotate(-90 20 20)"/></svg><div class="ring-v">${txt}</div><div class="ring-l">${label}</div></div>`;
  }
  function upt(sec) { const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60); return d ? `${d}d ${h}h` : `${h}h ${m}min`; }
  function system(w, s, S, ctx) {
    const y = ctx.sys; if (!y) return '<div class="muted sm center">Lendo sistema…</div>';
    const mem = 1 - y.memFree / y.memTotal; const b = ctx.battery;
    const gb = (n) => (n / 1073741824).toFixed(1).replace('.', ',');
    const head = `<div class="sys-h"><span class="ls-ico sm gr">${I.chip}</span><span>${esc(y.host)}</span></div>`;
    const cpu = ring(y.cpu, '#30D158', 'CPU', Math.round(y.cpu * 100) + '%', w.size === 'small' ? 54 : 64);
    const ram = ring(mem, '#0A84FF', 'Memória', Math.round(mem * 100) + '%', w.size === 'small' ? 54 : 64);
    const bat = b ? ring(b.level, b.level < 0.2 ? '#FF453A' : '#FFD60A', b.charging ? 'Carregando' : 'Bateria', Math.round(b.level * 100) + '%', 64) : ring(Math.min(1, y.uptime / 86400), '#BF5AF2', 'Ligado', upt(y.uptime), 64);
    if (w.size === 'small') return `<div class="sys">${head}<div class="rings">${cpu}${ram}</div><div class="sys-f">Ligado há ${upt(y.uptime)}</div></div>`;
    if (w.size === 'medium') return `<div class="sys">${head}<div class="rings">${cpu}${ram}${bat}</div></div>`;
    return `<div class="sys">${head}<div class="rings">${cpu}${ram}${bat}</div><div class="sys-list">
      <div><span>Processador</span><b>${esc(y.model.replace(/\s+/g, ' ').slice(0, 34))}</b></div>
      <div><span>Núcleos</span><b>${y.cores}</b></div>
      <div><span>Memória em uso</span><b>${gb(y.memTotal - y.memFree)} de ${gb(y.memTotal)} GB</b></div>
      <div><span>Ligado há</span><b>${upt(y.uptime)}</b></div></div></div>`;
  }

  /* ---------- contagem ---------- */
  function countdown(w) {
    const t = (w.data && w.data.title) || 'Evento'; const date = w.data && w.data.date;
    if (!date) return `<div class="cd-empty nd" data-act="cd.edit">${I.star}<div>Defina um evento</div></div>`;
    const target = new Date(date + 'T00:00:00'); const today = new Date(); today.setHours(0, 0, 0, 0);
    const days = Math.round((target - today) / 864e5);
    const unit = days === 0 ? 'É hoje!' : days > 0 ? (days === 1 ? 'dia restante' : 'dias restantes') : (days === -1 ? 'dia atrás' : 'dias atrás');
    const fmt = `${target.getDate()} de ${MONTHS[target.getMonth()]} de ${target.getFullYear()}`;
    return `<div class="cd cd-${w.size}" data-act="cd.edit"><div class="cd-t"><span class="cd-star">${I.star}</span>${esc(t)}</div><div class="cd-mid"><div class="cd-n">${days === 0 ? '🎉' : Math.abs(days)}</div><div class="cd-u">${unit}</div></div><div class="cd-d">${fmt}</div></div>`;
  }

  /* ---------- foto ---------- */
  function photo(w, s, S, ctx) {
    const p = w.data && w.data.path;
    if (p) { const u = 'file:///' + encodeURI(p.replace(/\\/g, '/')).replace(/#/g, '%23'); return `<img class="ph" src="${u}" draggable="false">`; }
    if (ctx.preview) return '<div class="ph-demo"></div>';
    return `<button class="ph-pick nd" data-act="photo.pick">${I.photo}<span>Escolher foto</span></button>`;
  }

  /* ---------- notificações ---------- */
  const MAIL_RX = /outlook|e-?mail|correio|gmail|thunderbird|mailbird|spark|yahoo mail|proton ?mail/i;
  function nKind(n) {
    const t = `${n.app} ${n.title} ${n.body}`;
    if (/whatsapp/i.test(n.app) || /whatsapp/i.test(t)) return 'wa';
    if (MAIL_RX.test(n.app) || /mail\.google|gmail|outlook\.(live|office)/i.test(t)) return 'mail';
    return 'other';
  }
  const WA_ICO = '<svg viewBox="0 0 24 24" fill="#fff"><path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3zm4.6 12.6c-.2.6-1.1 1.1-1.6 1.2-.4.1-1 .1-1.6-.1a13 13 0 0 1-1.4-.5 11 11 0 0 1-4.3-3.8c-.3-.4-1-1.4-1-2.6s.6-1.8.9-2.1c.2-.2.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.1.1.3 0 .5l-.3.5-.4.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1c.2-.3.4-.2.6-.1l1.9.9c.3.1.5.2.5.3.1.2.1.6-.1 1.2z"/></svg>';
  const MAIL_ICO = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"><rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M4 7l8 6 8-6"/></svg>';
  function nIcon(n) {
    const k = nKind(n);
    if (k === 'wa') return `<span class="ni-ic" style="background:linear-gradient(160deg,#5AE07A,#1FAF4B)">${WA_ICO}</span>`;
    if (k === 'mail') return `<span class="ni-ic" style="background:linear-gradient(160deg,#4BA3FF,#0A60E0)">${MAIL_ICO}</span>`;
    return `<span class="ni-ic">${letterTile(n.app || '?')}</span>`;
  }
  function ago(ms) {
    const m = Math.floor((Date.now() - ms) / 60000);
    if (m < 1) return 'agora'; if (m < 60) return `${m} min`;
    const h = Math.floor(m / 60); if (h < 24) return `${h} h`;
    return `${Math.floor(h / 24)} d`;
  }
  const FILTER_LABEL = { all: 'Todos os apps', 'wa+mail': 'WhatsApp e e-mail', wa: 'WhatsApp', mail: 'E-mail' };
  function filterNotifs(w, list) {
    const f = (w.data && w.data.filter) || 'all'; const cleared = (w.data && w.data.clearedAt) || 0;
    return (list || []).filter((n) => {
      if (n.time <= cleared) return false;
      const k = nKind(n);
      if (f === 'wa') return k === 'wa'; if (f === 'mail') return k === 'mail'; if (f === 'wa+mail') return k !== 'other';
      return true;
    }).sort((a, b) => b.time - a.time);
  }
  function notifs(w, s, S, ctx) {
    const data = ctx.notifs || { access: 'Pending', items: [] };
    const list = filterNotifs(w, data.items);
    const f = (w.data && w.data.filter) || 'all';
    const head = `<div class="lh"><div class="ls-ico sm bl">${I.bell}</div><div class="lh-t">Notificações</div><div class="lh-c">${list.length || ''}</div><span class="n-flt">${FILTER_LABEL[f]}</span></div>`;
    let body;
    if (data.access !== 'Allowed' && data.access !== 'Pending') {
      body = `<div class="n-empty"><div>O Windows bloqueou o acesso às notificações.</div><button class="btn-in nd" data-act="notif.perm">Permitir acesso</button></div>`;
    } else if (data.access === 'Pending') {
      body = '<div class="n-empty muted">Lendo notificações…</div>';
    } else if (!list.length) {
      body = `<div class="n-empty muted">${f === 'all' ? 'Nenhuma notificação nova' : 'Nada novo de ' + FILTER_LABEL[f]}</div>`;
    } else {
      const max = { small: 1, medium: 2, large: 6 }[w.size] || 2;
      body = list.slice(0, max).map((n) => `<button class="ni nd" data-act="notif.open" data-nid="${esc(n.id)}">${nIcon(n)}<span class="ni-b"><span class="ni-top"><b>${esc(n.title || n.app)}</b><i>${ago(n.time)}</i></span><span class="ni-app">${esc(n.app)}</span><span class="ni-tx">${esc(n.body || '')}</span></span></button>`).join('') +
        (list.length > max && w.size !== 'small' ? `<div class="more">+${list.length - max} mais</div>` : '');
    }
    if (w.size === 'small') {
      const n = list[0];
      return `<div class="ls"><div class="ls-top"><div class="ls-ico bl">${I.bell}</div><div class="ls-num">${list.length}</div></div><div class="ls-title" style="color:var(--fg)">Notificações</div>${n && data.access === 'Allowed' ? `<button class="n-s nd" data-act="notif.open" data-nid="${esc(n.id)}"><b>${esc(n.title || n.app)}</b><span>${esc(n.body || n.app)}</span></button>` : body}</div>`;
    }
    return `<div class="lm">${head}<div class="lbody nlist">${body}</div></div>`;
  }

  /* ---------- música ---------- */
  const MI = {
    prev: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h2.2v14H6zM20 5.8v12.4a.8.8 0 0 1-1.2.7L9.6 12.7a.8.8 0 0 1 0-1.4l9.2-6.2a.8.8 0 0 1 1.2.7z"/></svg>',
    next: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M15.8 5H18v14h-2.2zM4 5.8v12.4a.8.8 0 0 0 1.2.7l9.2-6.2a.8.8 0 0 0 0-1.4L5.2 5.1A.8.8 0 0 0 4 5.8z"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.8v14.4a1 1 0 0 0 1.5.9l11.3-7.2a1 1 0 0 0 0-1.8L8.5 3.9A1 1 0 0 0 7 4.8z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="5.5" y="4" width="4.6" height="16" rx="1.4"/><rect x="13.9" y="4" width="4.6" height="16" rx="1.4"/></svg>',
    vdown: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 9h3.5L12 5v14l-4.5-4H4z"/><path d="M15.5 12h5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    vup: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 9h3.5L12 5v14l-4.5-4H4z"/><path d="M15.5 12h5M18 9.5v5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    queue: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 6h12M4 11h12M4 16h7"/><path d="M16 14.5v5.5" /><circle cx="14" cy="20" r="2" fill="currentColor"/><path d="M16 14.5l4-1"/></svg>',
    note: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M9 17.5V6.2a1 1 0 0 1 .8-1l9-2a1 1 0 0 1 1.2 1v11.3"/><circle cx="6.5" cy="17.5" r="2.8"/><circle cx="17.5" cy="15.5" r="2.8"/><path d="M9 9l11-2.4" stroke="currentColor" stroke-width="1.6"/></svg>',
  };
  const fmtT = (s) => { s = Math.max(0, Math.round(s || 0)); return `${Math.floor(s / 60)}:${p2(s % 60)}`; };
  function musGrad(t) { let h = 0; for (const c of String(t || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0; const a = h % 360; return `linear-gradient(140deg, hsl(${a} 70% 52%), hsl(${(a + 50) % 360} 70% 30%))`; }
  function musicPos(m) { if (!m || !m.dur) return 0; let p = m.pos || 0; if (m.status === 4 && m.upd) p += (Date.now() - m.upd) / 1000; return Math.min(m.dur, p); }
  function music(w, s, S, ctx) {
    const m = ctx.music;
    if (!m || !m.ok || !m.title) {
      return `<div class="mus-empty"><div class="mus-ic">${MI.note}</div><b>Nada tocando</b><span class="muted sm">Abra o Spotify e dê play</span><button class="btn-in nd" data-act="mus.open">Abrir Spotify</button></div>`;
    }
    const playing = m.status === 4;
    const art = m.art ? `<img class="mus-art" src="${esc(m.art)}" draggable="false">` : `<div class="mus-art mus-noart" style="background:${musGrad(m.album || m.title)}">${MI.note}</div>`;
    const src = /spotify/i.test(m.app || '') ? 'Spotify' : 'Tocando agora';
    const prog = m.dur ? `<div class="mus-prog"><div class="mus-bar"><i data-mprog style="width:${(musicPos(m) / m.dur) * 100}%"></i></div><div class="mus-times"><span data-mpos>${fmtT(musicPos(m))}</span><span>-${fmtT(m.dur - musicPos(m))}</span></div></div>` : '';
    const ctr = (big) => `<div class="mus-ctl${big ? ' big' : ''}"><button class="nd" data-act="mus.prev" title="Anterior">${MI.prev}</button><button class="nd mus-pp" data-act="mus.toggle" title="${playing ? 'Pausar' : 'Tocar'}">${playing ? MI.pause : MI.play}</button><button class="nd" data-act="mus.next" title="Próxima">${MI.next}</button></div>`;
    const vol = `<div class="mus-vol"><button class="nd" data-act="mus.voldown" title="Diminuir volume">${MI.vdown}</button><button class="nd" data-act="mus.volup" title="Aumentar volume">${MI.vup}</button><button class="nd" data-act="mus.queue" title="Fila (ou deixe o mouse 2s em cima)">${MI.queue}</button></div>`;
    const info = `<div class="mus-src"><i></i>${src}${playing ? '<span class="eq"><b></b><b></b><b></b></span>' : ''}</div><div class="mus-t">${esc(m.title)}</div><div class="mus-a">${esc(m.artist)}</div>`;
    const bg = m.art ? `<div class="mus-bg" style="background-image:url('${esc(m.art)}')"></div>` : `<div class="mus-bg" style="background:${musGrad(m.album || m.title)}"></div>`;
    if (w.size === 'small') return `${bg}<div class="mus mus-s"><div class="mus-top">${art}<div class="mus-src"><i></i>${playing ? '<span class="eq"><b></b><b></b><b></b></span>' : ''}</div></div><div class="mus-t">${esc(m.title)}</div><div class="mus-a">${esc(m.artist)}</div>${ctr(false)}</div>`;
    if (w.size === 'medium') return `${bg}<div class="mus mus-m">${art}<div class="mus-r">${info}${prog}<div class="mus-row">${ctr(false)}${vol}</div></div></div>`;
    return `${bg}<div class="mus mus-l"><div class="mus-head">${art}<div class="mus-r">${info}</div></div>${prog}${ctr(true)}${vol}</div>`;
  }
  function musicTick(root, m) {
    if (!m || !m.dur) return; const p = musicPos(m);
    root.querySelectorAll('[data-mprog]').forEach((el) => { el.style.width = (p / m.dur) * 100 + '%'; });
    root.querySelectorAll('[data-mpos]').forEach((el) => { el.textContent = fmtT(p); });
  }

  const R = { music, notifs, clock, calendar, weather, tasks, reminders, shortcuts, notes, system, countdown, photo };

  function theme(style, s) {
    if (TINTS.includes(style)) return 'tinted';
    if (style === 'light' || style === 'dark') return style;
    if (s.theme === 'light' || s.theme === 'dark') return s.theme;
    return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  function cardClass(w, s, ctx) {
    const style = w.style || 'auto'; let th = theme(style, s); let extra = '';
    if (w.type === 'weather' && style === 'auto') { th = 'tinted'; extra = ' sky ' + skyClass(ctx.weather); }
    if (w.type === 'music' && style === 'auto') { th = 'tinted'; extra = ' musbg'; }
    return `card ${th} st-${style} sz-${w.size} t-${w.type}${extra}`;
  }
  function cardHTML(w, S, ctx) {
    const fn = R[w.type]; return fn ? fn(w, S.settings, S, ctx || {}) : '';
  }
  function applyVars(el, s) {
    el.style.setProperty('--accent', s.accent || '#0A84FF');
    el.style.setProperty('--radius', (s.radius ?? 24) + 'px');
    el.style.setProperty('--op', String(s.opacity ?? 0.86));
  }

  // tamanho livre: escolhe o layout (P/M/G) mais próximo e escala para preencher
  function fit(w, SIZES) {
    /* tamanho das letras do widget (Ctrl + rodinha): muda a escala de dentro sem mudar o tamanho do widget */
    const tz = Math.max(0.5, Math.min(2, Number(w.tz) || 1));
    if (!w.cw || !w.ch) { const [a, b] = SIZES[w.size] || SIZES.small; return { cls: w.size, k: tz, cardW: a / tz, cardH: b / tz }; }
    const r = w.cw / w.ch; const cls = r >= 1.5 ? 'medium' : Math.min(w.cw, w.ch) >= 300 ? 'large' : 'small';
    const [bw, bh] = SIZES[cls]; let k = Math.min(w.cw / bw, w.ch / bh);
    /* listas (tarefas, lembretes, notas): aumentar o widget mostra MAIS itens, não letras gigantes */
    if (/^(tasks|reminders|notes)$/.test(w.type)) k = Math.min(k, 1.15);
    k *= tz;
    return { cls, k, cardW: w.cw / k, cardH: w.ch / k };
  }
  window.WR = { fit, musicTick, filterNotifs, TYPES, cardClass, cardHTML, tick, applyVars, theme, letterTile, wIcon, esc };
})();
