/* Modo Furana — apresentação no meio da tela: cada slide entra grande, anima (números contando, gráfico se desenhando,
   barras crescendo) e no fim voa para o lado virando card. Bom dia completo, clima, notícias em slides (acompanhando a fala),
   PC, música e a verificação do PC ao vivo. Também: tarefas organizadas à esquerda, cards que se arrastam e o aviso de memória.
   Carrega depois do immersive.js (usa V, S, card, som, esc, wx, cardEl, cardClimaDe, cardNoticias, pintaMusica…). */

const brl = (v, d = 2) => Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const hhmm = (d) => new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
// números que sobem contando até o valor (data-n = valor, data-d = casas decimais)
function contar(root) {
  root.querySelectorAll('[data-n]').forEach((x) => {
    const to = Number(x.dataset.n) || 0, dec = Number(x.dataset.d || 0), ini = performance.now(), dur = 1300;
    const f = (t) => { const k = Math.min(1, (t - ini) / dur), e = 1 - Math.pow(1 - k, 3); x.textContent = (to * e).toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec }); if (k < 1) requestAnimationFrame(f); };
    requestAnimationFrame(f);
  });
}

/* ---------- motor da apresentação ---------- */
const SH = { q: [], i: -1, el: null, t: null, fimT: null, on: false, o: {}, ini: 0 };
function showStart(slides, o = {}) {
  slides = (slides || []).filter(Boolean); if (!slides.length) return;
  if (SH.on) { if (o.add) { SH.q.push(...slides); shBarra(); return; } showPula(); }
  clearTimeout(SH.fimT); clearTimeout(SH.t);
  SH.q = slides; SH.i = -1; SH.on = true; SH.o = o; SH.el = null;
  $('shStage').innerHTML = ''; $('shTit').textContent = o.titulo || 'Furana';
  document.body.classList.add('showing'); $('show').classList.add('on');
  showNext();
}
function shBarra() { $('shBar').innerHTML = SH.q.map((s, k) => `<i class="${k < SH.i ? 'done' : k === SH.i ? 'now' : ''}"><b style="${k === SH.i && s.dur ? `animation-duration:${s.dur}ms` : ''}"></b></i>`).join(''); }
function showNext() {
  clearTimeout(SH.t); if (!SH.on) return;
  const prev = SH.q[SH.i], prevEl = SH.el; SH.el = null;
  if (prev && prevEl) showSai(prev, prevEl);
  SH.i++;
  if (SH.i >= SH.q.length) { SH.fimT = setTimeout(showStop, prev && prev.card ? 750 : 250); return; }
  const s = SH.q[SH.i]; const el = document.createElement('div'); el.className = 'slide ' + (s.cls || ''); el.innerHTML = s.html;
  $('shStage').appendChild(el); SH.el = el; SH.ini = Date.now(); shBarra();
  if (s.tit) $('shTit').textContent = s.tit;
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in')));
  try { if (s.enter) s.enter(el); } catch (e) { console.log(e); }
  contar(el); el.querySelectorAll('img').forEach((im) => im.addEventListener('error', () => im.remove()));
  if (s.som !== false) som('card');
  // notícias acompanhando a fala: com a voz tocando, quem passa o slide é o andamento dela (o tempo fica só de reserva)
  const dur = s.dur && s.syncAt != null && V.speaking && typeof V.prog === 'number' ? Math.max(s.dur, 15000) : s.dur;
  if (dur) SH.t = setTimeout(showNext, dur);
}
setInterval(() => { const s = SH.on && SH.q[SH.i]; if (s && s.syncAt != null && V.speaking && typeof V.prog === 'number' && V.prog >= s.syncAt && Date.now() - SH.ini > 1800) showNext(); }, 200);
// sai: se o slide vira card, ele encolhe e voa até o lugar do card (que nasce invisível e acende quando ele chega)
function showSai(s, el) {
  try { if (s.leave) s.leave(el); } catch { /* */ }
  let alvo = null;
  if (s.card) { CARD_QUIET = true; try { alvo = s.card(); } catch (e) { console.log(e); } CARD_QUIET = false; }
  if (alvo && alvo.isConnected && !still()) {
    const a = el.getBoundingClientRect(); alvo.style.opacity = '0';
    document.body.appendChild(el); el.classList.add('voando');
    Object.assign(el.style, { position: 'fixed', inset: 'auto', left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px', margin: '0' });
    requestAnimationFrame(() => {
      const b = alvo.getBoundingClientRect(); const k = b.width / a.width;
      const an = el.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${b.left - a.left}px,${b.top - a.top}px) scale(${k})`, opacity: 0.1 }], { duration: 820, easing: 'cubic-bezier(.65,0,.25,1)', fill: 'forwards' });
      an.onfinish = () => { el.remove(); alvo.style.transition = 'opacity .35s'; alvo.style.opacity = '1'; alvo.animate([{ transform: 'scale(.95)' }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.16,1,.3,1)' }); som(''); };
    });
  } else { el.classList.remove('in'); el.classList.add('out'); setTimeout(() => el.remove(), 650); if (alvo) alvo.style.opacity = '1'; }
}
// pular (Esc / botão): o que ainda ia virar card vira card na hora, sem voo
function showPula() {
  if (!SH.on) return; clearTimeout(SH.t);
  for (let k = Math.max(0, SH.i); k < SH.q.length; k++) { const s = SH.q[k]; if (!s.card) continue; CARD_QUIET = true; try { const c = s.card(); if (c) c.style.opacity = '1'; } catch { /* */ } CARD_QUIET = false; }
  SH.i = SH.q.length; showStop();
}
function showStop() {
  clearTimeout(SH.t); clearTimeout(SH.fimT); const o = SH.o; SH.on = false; SH.q = []; SH.i = -1; SH.el = null;
  $('show').classList.remove('on'); document.body.classList.remove('showing');
  setTimeout(() => { if (!SH.on) $('shStage').innerHTML = ''; }, 650);
  try { if (o.onEnd) o.onEnd(); } catch { /* */ }
}
$('shPula').addEventListener('click', () => showPula());
$('shStage').addEventListener('click', (e) => { if (e.target.closest('button, a, input, [data-ask], [data-imm]')) return; const s = SH.q[SH.i]; if (s && s.dur) showNext(); });

/* ---------- bom dia: saudação → clima → agenda → mercado → manchetes → fechamento ---------- */
function slideCarregando() {
  return { cls: 'sLoad', dur: 0, som: false, html: `<div class="ldW"><div class="ldO"><i></i><i></i><i></i><b></b></div><h2>Preparando o seu dia…</h2><ul><li>🌤️ Previsão do tempo</li><li>📅 Agenda e tarefas</li><li>💹 Mercado</li><li>📰 Manchetes</li></ul></div>` };
}
let BRIEF_AT = 0;
async function briefing() {
  if (Date.now() - BRIEF_AT < 15000) return; BRIEF_AT = Date.now();
  showStart([slideCarregando()], { kind: 'dia', titulo: 'Seu dia' });
  const ini = Date.now();
  const [W, B] = await Promise.all([climaDados(), api.immBrief ? api.immBrief().catch(() => null) : Promise.resolve(null)]);
  try { MUS = await api.getMusic(); } catch { /* */ }
  await new Promise((ok) => setTimeout(ok, Math.max(0, 2400 - (Date.now() - ini)))); // dá tempo de ver o "preparando"
  if (!SH.on || SH.o.kind !== 'dia') return;
  const ag = agendaHoje(); const q = (B && B.quotes) || []; const nw = ((B && B.news) || []).filter((n) => n && n.t).slice(0, 4);
  if (nw.length) NW_SIG = nw.map((n) => n.t).join('|');
  SH.q.push(...[slideOla(W, q, nw, ag), W && slideClima(W), slideAgenda(ag), q.length && slideMercado(q), ...slidesNoticias(nw, false, 'Manchetes do dia'), slideFim()].filter(Boolean));
  showNext();
}
function agendaHoje() {
  const a = new Date(); a.setHours(0, 0, 0, 0); const A = a.getTime(), B = A + 864e5; const tm = (x) => new Date(x).getTime();
  const out = [];
  for (const e of (S && S.events) || []) { const t = tm(e.start); if (t >= A && t < B) out.push({ at: e.allDay ? null : t, title: e.title, kind: 'ev', sub: e.location || '' }); }
  for (const r of (S && S.reminders) || []) { const t = tm(r.when); if (!r.notified && t >= A && t < B) out.push({ at: t, title: r.text, kind: 'rem' }); }
  for (const t of (S && S.tasks) || []) { if (t.done || !t.due) continue; const d = tm(t.due); if (d < B) out.push({ at: d >= A && t.dueTime ? d : null, title: t.text || t.title, kind: 'task', late: d < A }); }
  return out.sort((x, y) => (x.at || 0) - (y.at || 0)).slice(0, 6);
}
const KIND = { ev: ['📅', 'Evento'], rem: ['⏰', 'Lembrete'], task: ['✅', 'Tarefa'] };
// período do dia (de madrugada ainda é "boa noite")
const periodo = () => { const h = new Date().getHours(); return h >= 5 && h < 12 ? 'manha' : h >= 12 && h < 18 ? 'tarde' : 'noite'; };
function slideOla(W, q, nw, ag) {
  const pe = periodo(); const sd = pe === 'manha' ? 'Bom dia' : pe === 'tarde' ? 'Boa tarde' : 'Boa noite';
  const nome = String((S && S.settings.userName) || '').trim().split(' ')[0];
  const data = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  const chips = [];
  if (W) chips.push(`<span>${wx(W.d.current.weather_code, W.d.current.is_day)[0]} <b>${Math.round(W.d.current.temperature_2m)}°</b> agora</span>`);
  chips.push(`<span>📅 <b>${ag.length}</b> ${ag.length === 1 ? 'item' : 'itens'} na agenda</span>`);
  const usd = q.find((x) => x.code === 'USD'); if (usd) chips.push(`<span>💵 Dólar <b>R$ ${brl(usd.bid)}</b></span>`);
  if (nw.length) chips.push(`<span>📰 <b>${nw.length}</b> manchetes</span>`);
  const frase = pe === 'manha' ? 'Aqui está o resumo da sua manhã.' : pe === 'tarde' ? 'Aqui está como anda o seu dia.' : 'Aqui está o resumo do seu dia.';
  return { cls: 'sOla ' + pe, dur: 5600, tit: sd,
    html: `<div class="sky"><div class="sol"></div></div><div class="hora">${hhmm(Date.now())}</div><div class="olaTx"><small>${esc(data)}</small><h1>${sd}${nome ? `, <b>${esc(nome)}</b>` : ''}</h1><p>${frase}</p><div class="chips">${chips.join('')}</div></div>` };
}
// linha suave passando pelos pontos (Catmull-Rom → Bézier)
function curva(p) { let d = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`; for (let i = 0; i < p.length - 1; i++) { const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c; d += ` C${(b[0] + (c[0] - a[0]) / 6).toFixed(1)},${(b[1] + (c[1] - a[1]) / 6).toFixed(1)} ${(c[0] - (e[0] - b[0]) / 6).toFixed(1)},${(c[1] - (e[1] - b[1]) / 6).toFixed(1)} ${c[0].toFixed(1)},${c[1].toFixed(1)}`; } return d; }
function slideClima(W) {
  const { c, d } = W; const cu = d.current; const [ic, txt] = wx(cu.weather_code, cu.is_day);
  const h0 = Math.max(0, d.hourly.time.findIndex((t) => t >= cu.time.slice(0, 13)));
  const HR = []; for (let i = h0; HR.length < 13 && i < d.hourly.time.length; i++) HR.push({ h: d.hourly.time[i].slice(11, 13), t: d.hourly.temperature_2m[i], r: d.hourly.precipitation_probability[i] || 0 });
  if (HR.length < 2) return null;
  const lo = Math.min(...HR.map((x) => x.t)) - 1, hi = Math.max(...HR.map((x) => x.t)) + 1, sp = Math.max(1, hi - lo);
  const pts = HR.map((x, i) => [24 + i * (552 / (HR.length - 1)), 150 - ((x.t - lo) / sp) * 108]);
  const line = curva(pts), area = line + ` L${pts[pts.length - 1][0].toFixed(1)},178 L${pts[0][0].toFixed(1)},178 Z`;
  const dots = pts.map((p, i) => (i % 2 ? '' : `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="4.5" style="animation-delay:${(0.6 + i * 0.1).toFixed(2)}s"/><text x="${p[0].toFixed(1)}" y="${(p[1] - 13).toFixed(1)}" style="animation-delay:${(0.7 + i * 0.1).toFixed(2)}s">${Math.round(HR[i].t)}°</text><text class="hx" x="${p[0].toFixed(1)}" y="200">${HR[i].h}h</text>`)).join('');
  const chuva = HR.map((x, i) => `<i style="height:${Math.max(4, x.r)}%;animation-delay:${(0.9 + i * 0.05).toFixed(2)}s" title="${x.r}%"></i>`).join('');
  const dlo = Math.min(...d.daily.temperature_2m_min), dhi = Math.max(...d.daily.temperature_2m_max), dsp = Math.max(1, dhi - dlo);
  const dias = d.daily.time.map((t, i) => { const nm = i === 0 ? 'Hoje' : new Date(t + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''); const a = d.daily.temperature_2m_min[i], b = d.daily.temperature_2m_max[i];
    return `<div style="animation-delay:${(1.1 + i * 0.1).toFixed(2)}s"><span>${nm}</span><em>${wx(d.daily.weather_code[i])[0]}</em><span class="bar"><i style="left:${((a - dlo) / dsp) * 100}%;right:${100 - ((b - dlo) / dsp) * 100}%"></i></span><small>${Math.round(a)}° · <b>${Math.round(b)}°</b></small></div>`; }).join('');
  const dados = `<div class="beam"></div><div class="wxL"><div class="wxCity">📍 ${esc(String(c.name || '').split(',')[0])}</div><div class="wxBig"><span class="wxIc">${ic}</span><b data-n="${Math.round(cu.temperature_2m)}">0</b><sup>°</sup></div><div class="wxDs">${esc(txt)}</div>
      <div class="wxGrid"><span>Sensação<b>${Math.round(cu.apparent_temperature)}°</b></span><span>Máx / mín<b>${Math.round(d.daily.temperature_2m_max[0])}° / ${Math.round(d.daily.temperature_2m_min[0])}°</b></span><span>Chuva<b>${d.daily.precipitation_probability_max[0] ?? 0}%</b></span><span>Umidade<b>${cu.relative_humidity_2m}%</b></span><span>Vento<b>${Math.round(cu.wind_speed_10m)} km/h</b></span><span>Agora<b>${cu.is_day ? 'Dia' : 'Noite'}</b></span></div></div>
      <div class="wxR"><h5>Próximas 12 horas</h5><svg viewBox="0 0 600 208" class="wxCh"><defs><linearGradient id="wxA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3ad6ff" stop-opacity=".38"/><stop offset="1" stop-color="#3ad6ff" stop-opacity="0"/></linearGradient><linearGradient id="wxLn" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6fd0ff"/><stop offset="1" stop-color="#ffc46e"/></linearGradient></defs><path class="ar" d="${area}" fill="url(#wxA)"/><path class="ln" d="${line}" pathLength="1"/>${dots}</svg>
      <div class="wxRain"><span>☔ chance de chuva por hora</span><div>${chuva}</div></div><div class="wxDays5">${dias}</div></div>`;
  // sem animações (ou sem a posição da cidade): direto nos números, como antes
  if (still() || !Number.isFinite(Number(c.lat)) || !Number.isFinite(Number(c.lon))) return { cls: 'sWx dados', dur: 9000, tit: 'Previsão do tempo', card: () => cardClimaDe(W), html: dados };
  // primeiro o mapa da cidade sendo varrido (~2,9 s), depois os números entram por cima do mapa apagado
  return { cls: 'sWx', dur: 11900, tit: 'Previsão do tempo', card: () => cardClimaDe(W), html: wxMapa(c, cu, d),
    enter: (el) => {
      wxRadar(el);
      setTimeout(() => { if (SH.el !== el) return; el.insertAdjacentHTML('beforeend', dados); el.classList.add('dados'); contar(el); som('card'); }, 2900);
    } };
}
/* mapa escuro da cidade (5×5 pedaços de 256 px no zoom 8) centrado nela, com grade, faixa de varredura, radar girando e o pino */
function wxMapa(c, cu, d) {
  const z = 8, n = 2 ** z, R = 2, lr = (Number(c.lat) * Math.PI) / 180;
  const fx = ((Number(c.lon) + 180) / 360) * n, fy = ((1 - Math.log(Math.tan(lr) + 1 / Math.cos(lr)) / Math.PI) / 2) * n;
  const tx = Math.floor(fx), ty = Math.floor(fy); const cx = (R + fx - tx) * 256, cy = (R + fy - ty) * 256;
  let t = '';
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const x = ((tx + dx) % n + n) % n, y = ty + dy; if (y < 0 || y >= n) continue;
    t += `<img src="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/${z}/${y}/${x}" style="left:${(dx + R) * 256}px;top:${(dy + R) * 256}px" alt="">`;
  }
  const lat = Number(c.lat), lon = Number(c.lon); const chuva = d.daily.precipitation_probability_max[0] ?? 0;
  const coord = `${Math.abs(lat).toFixed(2)}° ${lat < 0 ? 'S' : 'N'} · ${Math.abs(lon).toFixed(2)}° ${lon < 0 ? 'O' : 'L'}`;
  return `<div class="wxMap"><div class="wxMg" data-z="${z}" data-tx="${tx}" data-ty="${ty}" style="--cx:${cx.toFixed(1)}px;--cy:${cy.toFixed(1)}px">${t}</div><i class="wxMgrid"></i><i class="wxMscan"></i><i class="wxMring"></i><i class="wxMsweep"></i><i class="wxMpin"></i>
    <div class="wxMco"><i></i>RADAR · ${coord}</div><div class="wxMlbl"><small>Varredura meteorológica</small><b>${esc(String(c.name || '').split(',')[0])}</b><span>${Math.round(cu.temperature_2m)}° · 💧 ${chuva}%</span></div></div>`;
}
// chuva de verdade por cima do mapa (radar do RainViewer, o mesmo do mapinha do entalho). Guarda o endereço por 10 minutos.
let RADAR = { url: '', at: 0 };
async function wxRadar(el) {
  try {
    if (!RADAR.url || Date.now() - RADAR.at > 6e5) {
      const rj = await (await fetch('https://api.rainviewer.com/public/weather-maps.json', { signal: AbortSignal.timeout(3000) })).json();
      const last = rj && rj.radar && (rj.radar.past || []).slice(-1)[0]; if (!last || !rj.host) return;
      RADAR = { url: `${rj.host}${last.path}/256/{z}/{x}/{y}/2/1_1.png`, at: Date.now() };
    }
    const g = el.querySelector('.wxMg'); if (!g || !g.isConnected) return;
    // o radar vem no zoom 7 (cada pedaço cobre 2×2 pedaços do mapa no zoom 8)
    const R = 2, tx = Number(g.dataset.tx), ty = Number(g.dataset.ty), x0 = tx - R, y0 = ty - R, n7 = 2 ** 7; let h = '';
    for (let Y = Math.floor(y0 / 2); Y <= Math.floor((ty + R) / 2); Y++) for (let X = Math.floor(x0 / 2); X <= Math.floor((tx + R) / 2); X++) {
      if (Y < 0 || Y >= n7) continue; const x = ((X % n7) + n7) % n7;
      h += `<img class="rd" src="${esc(RADAR.url.replace('{z}', 7).replace('{x}', x).replace('{y}', Y))}" style="left:${(X * 2 - x0) * 256}px;top:${(Y * 2 - y0) * 256}px" alt="">`;
    }
    g.insertAdjacentHTML('beforeend', h); g.querySelectorAll('img.rd').forEach((im) => im.addEventListener('error', () => im.remove()));
  } catch { /* sem radar agora: fica só o mapa */ }
}
// agenda: relógio do dia à esquerda (o anel enche até agora, o ponteiro gira até a hora atual e cada compromisso acende no
// anel) e a lista à direita entrando em cascata, com a linha "agora" separando o que passou e o próximo compromisso destacado
const emQuanto = (ms) => (ms < 36e5 ? `em ${Math.max(1, Math.round(ms / 6e4))} min` : `em ${Math.floor(ms / 36e5)}h${String(Math.round((ms % 36e5) / 6e4) % 60).padStart(2, '0')}`);
function slideAgenda(ag) {
  const agora = Date.now();
  if (!ag.length) return { cls: 'sAg vazio', dur: 4200, tit: 'Agenda', html: '<div class="agVz"><div class="ic">🌿</div><h2>Agenda livre hoje</h2><p>Nenhum compromisso, lembrete ou tarefa com prazo para hoje.</p></div>' };
  const d0 = new Date(); d0.setHours(0, 0, 0, 0); const A = d0.getTime(); const fr = (t) => Math.min(1, Math.max(0, (t - A) / 864e5));
  const R = 112, C = 2 * Math.PI * R, fNow = fr(agora), pos = (f, r) => { const a = f * 2 * Math.PI - Math.PI / 2; return [(150 + r * Math.cos(a)).toFixed(1), (150 + r * Math.sin(a)).toFixed(1)]; };
  const prox = ag.find((x) => x.at && x.at >= agora);
  const pontos = ag.filter((x) => x.at).map((x, k) => { const [cx, cy] = pos(fr(x.at), R); return `<circle class="agDot ${x.kind}${x === prox ? ' prox' : ''}${x.at < agora ? ' past' : ''}" cx="${cx}" cy="${cy}" r="${x === prox ? 8 : 5.5}" style="animation-delay:${(1.2 + k * 0.14).toFixed(2)}s"/>`; }).join('');
  const marcas = [0, 6, 12, 18].map((h) => { const [x, y] = pos(h / 24, R - 28); return `<text x="${x}" y="${(Number(y) + 4).toFixed(1)}">${h}h</text>`; }).join('');
  const tiques = Array.from({ length: 24 }, (_, h) => { const [x1, y1] = pos(h / 24, R + 12), [x2, y2] = pos(h / 24, R + (h % 6 ? 16 : 20)); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`; }).join('');
  let jaAgora = false;
  const itens = ag.map((x, k) => {
    let pre = '';
    if (!jaAgora && x.at && x.at >= agora) { jaAgora = true; pre = `<div class="agNow" style="animation-delay:${(0.5 + k * 0.13).toFixed(2)}s"><span>agora · ${hhmm(agora)}</span></div>`; }
    return pre + `<div class="agI ${x.kind}${x.late ? ' late' : ''}${x.at && x.at < agora ? ' past' : ''}${x === prox ? ' prox' : ''}" style="animation-delay:${(0.55 + k * 0.13).toFixed(2)}s"><time>${x.at ? hhmm(x.at) : x.late ? 'atrasada' : x.kind === 'task' ? 'hoje' : 'dia todo'}</time><i></i><div><b>${esc(x.title)}</b><span>${KIND[x.kind][0]} ${KIND[x.kind][1]}${x.sub ? ' · ' + esc(x.sub) : ''}${x === prox ? ` · <em>${emQuanto(x.at - agora)}</em>` : ''}</span></div></div>`;
  }).join('');
  const html = `<div class="agRel"><svg viewBox="0 0 300 300"><g class="agTq">${tiques}</g><circle class="agTrilho" cx="150" cy="150" r="${R}"/><circle class="agDia" cx="150" cy="150" r="${R}" pathLength="1" style="--v:${(1 - fNow).toFixed(4)}" transform="rotate(-90 150 150)"/>${marcas}${pontos}<g class="agPont" style="--a:${(fNow * 360).toFixed(1)}deg"><circle class="agCa" cx="150" cy="${150 - R}" r="13"/><circle cx="150" cy="${150 - R}" r="6.5"/></g></svg>
    <div class="agRelTx"><b>${hhmm(agora)}</b><span>${prox ? 'próximo ' + emQuanto(prox.at - agora) : 'nada mais hoje'}</span></div></div>
    <div class="agLado"><div class="agH"><h2>Sua agenda de hoje</h2><span>${ag.length} ${ag.length === 1 ? 'item' : 'itens'}</span></div><div class="agTL">${itens}</div></div>`;
  return { cls: 'sAg sAg2', dur: 8500, tit: 'Agenda', html, card: () => cardAgenda(ag) };
}
function cardAgenda(ag) { return card('agenda', 'Agenda de hoje', `<div class="agC">${ag.slice(0, 5).map((x) => `<div class="${x.late ? 'late' : ''}"><time>${x.at ? hhmm(x.at) : x.late ? '!' : '—'}</time><span>${KIND[x.kind][0]} ${esc(x.title)}</span></div>`).join('')}</div>`); }
function spark(h) { if (!h || h.length < 2) return ''; const lo = Math.min(...h), hi = Math.max(...h), sp = hi - lo || 1; return h.map((v, i) => `${i ? 'L' : 'M'}${(i * (200 / (h.length - 1))).toFixed(1)},${(50 - ((v - lo) / sp) * 42).toFixed(1)}`).join(' '); }
function slideMercado(q) {
  return { cls: 'sMk', dur: 6500, tit: 'Mercado',
    card: () => card('mercado', 'Mercado', `<div class="mkCard">${q.map((x) => `<div class="${x.pct >= 0 ? 'up' : 'dn'}"><span>${esc(x.name)}</span><b>R$ ${brl(x.bid, x.code === 'BTC' ? 0 : 2)}</b><em>${x.pct >= 0 ? '▲' : '▼'} ${brl(Math.abs(x.pct))}%</em></div>`).join('')}</div>`),
    html: `<div class="mkH"><h2>Mercado agora</h2><span>cotações em reais · ${hhmm(Date.now())}</span></div><div class="mkG">${q.map((x, k) => `<div class="mkC ${x.pct >= 0 ? 'up' : 'dn'}" style="animation-delay:${(0.2 + k * 0.15).toFixed(2)}s"><div class="mkT"><span class="mkF">${{ USD: '💵', EUR: '💶', BTC: '🪙' }[x.code] || '💱'}</span>${esc(x.name)}</div><b>R$ <span data-n="${x.bid}" data-d="${x.code === 'BTC' ? 0 : 2}">0</span></b><em>${x.pct >= 0 ? '▲' : '▼'} ${brl(Math.abs(x.pct))}% hoje</em><svg viewBox="0 0 200 56"><path d="${spark(x.hist)}" pathLength="1"/></svg></div>`).join('')}</div>` };
}
// notícias: um slide por manchete (foto grande com zoom lento), miniaturas embaixo mostrando em qual está
function slidesNoticias(items, sync, tit) {
  const L = (items || []).filter((n) => n && n.t).slice(0, 5); if (!L.length) return [];
  const tot = L.reduce((a, n) => a + n.t.length + 14, 0); let acc = 0;
  // miniatura do Bing: pede grande e recortada (o padrão vinha com bordas cinza/brancas)
  const foto = (u) => (/^https:\/\//.test(u || '') ? esc(String(u).replace(/&w=\d+&h=\d+&c=\d+/, '') + '&w=1280&h=720&c=7&rs=1&p=0') : '');
  return L.map((n, k) => { acc += n.t.length + 14; const img = foto(n.img);
    return { cls: 'sNw', dur: 5800, syncAt: sync ? Math.min(0.97, acc / tot) : null, tit: tit || 'Notícias',
      html: `<div class="nwBg${img ? '' : ' sem'}"${img ? ` style="background-image:url('${img}')"` : ''}></div><div class="nwSh"></div><div class="nwTx"><span class="nwSrc">${esc(n.src || 'Notícia')}</span><h2>${esc(n.t)}</h2>${n.d ? `<p>${esc(n.d)}</p>` : ''}</div><div class="nwN"><b>${String(k + 1).padStart(2, '0')}</b><span>/ ${String(L.length).padStart(2, '0')}</span></div><div class="nwTh">${L.map((m, j) => `<i class="${j === k ? 'on' : j < k ? 'vi' : ''}"${foto(m.img) ? ` style="background-image:url('${foto(m.img)}')"` : ''}></i>`).join('')}</div>
        <div class="nwAct"><button class="sk" data-nw="skip" title="Pula todas as notícias">Pular notícias</button>${k < L.length - 1 ? '<button data-nw="next" title="Próxima manchete (→)">Próxima<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg></button>' : ''}</div>`,
      card: k === L.length - 1 ? () => { newsSig = ''; return cardNoticias({ items: L }); } : null };
  });
}
// botões das notícias: "Próxima" passa para a manchete seguinte (e a voz dele pula junto); "Pular notícias" pula todas
const ehNoticia = (s) => !!s && /\bsNw\b/.test(s.cls || '');
function proximaNoticia() {
  const s = SH.on && SH.q[SH.i]; if (!ehNoticia(s) || !ehNoticia(SH.q[SH.i + 1])) return;
  try { api.immAct && api.immAct('nw:next:' + (s.syncAt != null ? s.syncAt : 0)); } catch { /* */ }
  showNext();
}
function pulaNoticias() {
  const i = SH.i; if (!SH.on || !ehNoticia(SH.q[i])) return; let k = i; while (ehNoticia(SH.q[k + 1])) k++;
  // o último slide de notícia é quem vira o card das manchetes: o atual leva esse card e os outros saem da fila
  if (k > i) { SH.q[i] = Object.assign({}, SH.q[i], { card: SH.q[k].card }); SH.q.splice(i + 1, k - i); }
  try { api.immAct && api.immAct('nw:skip'); } catch { /* */ }
  showNext();
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-nw]'); if (!b) return; e.stopPropagation(); if (b.dataset.nw === 'next') proximaNoticia(); else pulaNoticias(); });
addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' && SH.on && ehNoticia(SH.q[SH.i]) && !/input|textarea/i.test((e.target && e.target.tagName) || '')) proximaNoticia(); });
let NW_SIG = '';
function showNoticias(c) {
  const L = ((c && c.items) || []).filter((n) => n && n.t); const sig = L.map((n) => n.t).join('|'); if (!L.length || sig === NW_SIG) return; NW_SIG = sig;
  if (SH.on && SH.o.kind === 'dia') { newsSig = sig; return; } // o bom dia já está mostrando as manchetes
  showStart(slidesNoticias(L, true, 'Notícias'), { kind: 'news', titulo: 'Notícias' });
}
function slideFim() {
  // música tocando: nada de slide grande "Tocando agora" — o indicador à esquerda mostra a música
  const pe = periodo(); const tocando = !!(MUS && MUS.ok && MUS.status === 4);
  return { cls: 'sFim', dur: 6500, tit: 'Pronto', enter: tocando && typeof hudMusica === 'function' ? () => setTimeout(() => hudMusica(6000), 700) : null,
    html: `<div class="fimW"><div class="fimIc">${pe === 'noite' ? '🌙' : '🚀'}</div><h2>${pe === 'manha' ? 'Tenha um ótimo dia!' : pe === 'tarde' ? 'Boa tarde de trabalho!' : 'Tenha uma ótima noite!'}</h2><p>${tocando ? 'Sua música continua tocando 🎵' : 'Quer começar com uma música?'}</p><div class="fimB">${tocando ? '' : '<button data-ask="toca minha playlist">▶ Minha playlist</button><button data-ask="toca uma música para focar">🎧 Música pra focar</button>'}<button data-ask="quais são minhas tarefas?">✅ Minhas tarefas</button></div></div>` };
}
function slideMusica() {
  const m = MUS; if (!m || !m.ok) return null; const art = /^(https:|file:|data:)/.test(m.art || '') ? esc(m.art) : '';
  return { cls: 'sMus', dur: 6500, tit: 'Tocando agora', card: () => { musSig = ''; pintaMusica(true); return cardEl('mus'); },
    html: `<div class="muBg"${art ? ` style="background-image:url('${art}')"` : ''}></div><div class="muW"><div class="muDisc"><div class="vinil"></div>${art ? `<img src="${art}" alt="">` : '<div class="muArt">🎵</div>'}</div><div class="muTx"><small>${m.status === 4 ? 'TOCANDO AGORA' : 'PAUSADO'}</small><h2>${esc(m.title || '')}</h2><p>${esc(m.artist || '')}</p><div class="muEq">${'<i></i>'.repeat(28)}</div></div></div>` };
}
async function showMusica() { try { MUS = await api.getMusic(); } catch { /* */ } if (!MUS || !MUS.ok) return; await lerVolume(); showStart([slideMusica()], { kind: 'mus', add: true }); }
async function showClima() { const W = await climaDados(); if (W) showStart([slideClima(W)], { kind: 'clima', add: true, titulo: 'Previsão do tempo' }); }
function slidePC(s) {
  const g = (p, cor, nome, sub) => { const r = 74, L = 2 * Math.PI * r; return `<div class="pcG"><svg viewBox="0 0 180 180"><circle cx="90" cy="90" r="${r}" class="bg"/><circle cx="90" cy="90" r="${r}" class="fg" stroke="${cor}" stroke-dasharray="${L.toFixed(1)}" style="--L:${L.toFixed(1)};--v:${(L * (1 - p / 100)).toFixed(1)}" transform="rotate(-90 90 90)"/></svg><div class="pcV"><b data-n="${p}">0</b><small>%</small></div><span>${nome}</span><em>${sub}</em></div>`; };
  return { cls: 'sPC', dur: 7000, tit: 'Seu PC agora', card: () => cardPCDe(s),
    html: `<div class="pcH"><h2>Seu PC agora</h2><span>ligado há ${esc(s.uptime)}</span></div><div class="pcGs">${g(s.cpu, '#3AD6FF', 'Processador', 'uso agora')}${g(s.mem, '#8b7bff', 'Memória', `${s.memUsed} de ${s.memTotal} GB`)}<div class="pcTile"><i>💽</i><b><span data-n="${Number(s.diskFree) || 0}">0</span> GB</b><span>livres no disco</span></div></div>` };
}
async function showPC() { let s = null; try { s = await api.sysinfo(); } catch { /* */ } if (s) showStart([slidePC(s)], { kind: 'pc', add: true, titulo: 'Seu PC' }); }

/* ---------- verificação do PC ao vivo (a mesma do entalho): radar, passos, arquivos passando, nota e o que achei ---------- */
let SCN = null;
const SCAN_PASSOS = [['🧠', 'Olhando a memória'], ['🔥', 'Vendo quem usa o processador'], ['🚀', 'Programas que abrem com o PC'], ['🗑️', 'Procurando arquivos temporários'], ['💽', 'Medindo o disco'], ['♻️', 'Conferindo a lixeira']];
const fmtB2 = (b) => (b >= 1e9 ? (b / 1e9).toFixed(1).replace('.', ',') + ' GB' : b >= 1e6 ? Math.round(b / 1e6) + ' MB' : Math.max(1, Math.round((b || 0) / 1e3)) + ' KB');
function scanSlide() { showStart([{ cls: 'sScan', dur: 0, tit: 'Verificação do PC', html: '<div class="scW"></div>', enter: (el) => { SCN.el = el; SCN.phase = ''; }, card: () => cardScan() }], { kind: 'scan', titulo: 'Verificação do PC' }); }
function scanTick(sc) {
  if (!sc) return;
  if (!SCN || SCN.at !== sc.at) {
    if (Date.now() - sc.at > 60000 && sc.phase !== 'scan') return; // verificação antiga (de antes de abrir a tela)
    SCN = { at: sc.at, phase: '', el: null, fi: 0, files: [], fimT: null, last: sc }; scanSlide();
  }
  SCN.last = sc; if (sc.files && sc.files.length) SCN.files = sc.files;
  // faxina pedida pelo card do lado (com a apresentação já fechada): abre de novo para mostrar
  if (sc.phase !== SCN.phase && (!SCN.el || !SCN.el.isConnected)) { if (sc.phase !== 'clean') { SCN.phase = sc.phase; return; } scanSlide(); }
  const el = SCN.el; if (!el || !el.isConnected) return;
  if (sc.phase !== SCN.phase) { SCN.phase = sc.phase; scanPinta(sc); }
  if (sc.phase === 'scan') {
    const p = el.querySelector('.scPct'); if (p) p.textContent = sc.pct + '%'; const b = el.querySelector('.scBar i'); if (b) b.style.width = sc.pct + '%';
    el.querySelectorAll('.scSt li').forEach((li, i) => { li.className = i < sc.step ? 'ok' : i === sc.step ? 'now' : ''; });
  }
}
setInterval(() => { if (!SCN || !SCN.el || !SCN.el.isConnected || !/^(scan|clean)$/.test(SCN.phase) || !SCN.files.length) return; const t = SCN.el.querySelector('.scTk'); if (t) t.textContent = (SCN.phase === 'clean' ? '🧹 ' : '📄 ') + SCN.files[SCN.fi++ % SCN.files.length]; }, 90);
function scanPinta(sc) {
  const w = SCN.el.querySelector('.scW'); if (!w) return; clearTimeout(SCN.fimT);
  if (sc.phase === 'scan' || sc.phase === 'clean') {
    const cl = sc.phase === 'clean';
    w.innerHTML = `<div class="radar${cl ? ' limpa' : ''}"><i class="anel a1"></i><i class="anel a2"></i><i class="anel a3"></i><i class="varre"></i>${'<i class="blip"></i>'.repeat(7)}<div class="scC">${cl ? '<span class="vass">🧹</span>' : '<b class="scPct">0%</b><small>verificando</small>'}</div></div>
      <div class="scR"><h2>${cl ? 'Fazendo a faxina…' : 'Verificando seu PC…'}</h2>${cl ? '<p>Apagando os arquivos temporários com mais de 1 dia. Os que estão em uso eu deixo.</p>' : `<ul class="scSt">${SCAN_PASSOS.map(([i, l]) => `<li><span>${i}</span>${l}<em></em></li>`).join('')}</ul>`}<div class="scTk">📄 …</div>${cl ? '' : '<div class="scBar"><i></i></div>'}</div>`;
    return;
  }
  const r = sc.res || {}; const s = r.score || 0; const cor = s >= 80 ? '#5dffa8' : s >= 55 ? '#FFD25A' : '#FF6A5F'; const Lr = 2 * Math.PI * 78;
  const verd = r.error ? 'Não consegui verificar tudo' : s >= 80 ? 'Seu PC está ótimo!' : s >= 55 ? 'Dá para deixar mais rápido' : 'Seu PC está sofrendo';
  const bt = (i) => (i.kind === 'clean' && sc.phase !== 'cleaned' ? `<button class="pri" data-imm="pcclean">🧹 Limpar ${fmtB2(r.temp)}</button>` : i.kind === 'recycle' && sc.phase !== 'cleaned' ? '<button data-imm="pcrecycle">♻️ Esvaziar</button>' : '');
  w.innerHTML = `<div class="scRes"><div class="scSc"><svg viewBox="0 0 180 180"><circle cx="90" cy="90" r="78" class="bg"/><circle cx="90" cy="90" r="78" class="fg" stroke="${cor}" stroke-dasharray="${Lr.toFixed(1)}" style="--L:${Lr.toFixed(1)};--v:${(Lr * (1 - s / 100)).toFixed(1)}" transform="rotate(-90 90 90)"/></svg><div><b data-n="${s}" style="color:${cor}">0</b><small>de 100</small></div></div>
    <div class="scInfo">${sc.phase === 'cleaned' ? `<div class="scFreed">🎉 Liberei <b>${fmtB2(sc.freed)}</b> — seu PC ficou mais leve.</div>` : ''}<h2>${esc(verd)}</h2><div class="scChips"><span>🧠 Memória ${r.memPct ?? '—'}%</span>${r.cpu != null ? `<span>🔥 CPU ${r.cpu}%</span>` : ''}${r.diskFree ? `<span>💽 ${fmtB2(r.diskFree)} livres</span>` : ''}<span>🗑️ ${fmtB2(r.temp)} de lixo</span></div>
      <div class="scIss">${(r.issues || []).length ? r.issues.map((i, k) => `<div class="${esc(i.sev || '')}" style="animation-delay:${(0.3 + k * 0.1).toFixed(2)}s"><span>${esc(i.icon || '•')}</span><div><b>${esc(i.title)}</b><small>${esc(i.text)}</small></div>${bt(i)}</div>`).join('') : '<div class="good"><span>✅</span><div><b>Nada de errado por aqui</b><small>Memória, processador e disco estão tranquilos.</small></div></div>'}</div>
      ${(r.heavy || []).length ? `<div class="scHv"><span>Quem mais pesa agora:</span>${r.heavy.slice(0, 4).map((h) => `<em>${esc(h.label)} · ${fmtB2(h.mem)}</em>`).join('')}</div>` : ''}</div>
    <div class="scBt"><button data-imm="pcscan">↻ Verificar de novo</button><button class="ok" data-scok>Ok</button></div></div>`;
  contar(w); som('pronto');
  SCN.fimT = setTimeout(() => { if (SH.on && SH.o.kind === 'scan') showNext(); }, sc.phase === 'cleaned' ? 9000 : 18000);
}
function cardScan() {
  const sc = SCN && SCN.last; const r = sc && sc.res; if (!r) return null; const s = r.score || 0; const cor = s >= 80 ? '#5dffa8' : s >= 55 ? '#FFD25A' : '#FF6A5F';
  const limpar = (r.issues || []).some((i) => i.kind === 'clean') && sc.phase !== 'cleaned';
  return card('pcscan', 'Verificação do PC', `<div class="scCard"><b style="color:${cor}">${s}</b><div><span>${s >= 80 ? 'Seu PC está ótimo' : s >= 55 ? 'Dá para melhorar' : 'Precisa de atenção'}</span><small>${(r.issues || []).length} ${(r.issues || []).length === 1 ? 'ponto encontrado' : 'pontos encontrados'}${sc.freed ? ' · liberei ' + fmtB2(sc.freed) : ''}</small></div></div>${limpar ? `<button class="scLimpa" data-imm="pcclean">🧹 Limpar ${fmtB2(r.temp)}</button>` : ''}`);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-imm]'); if (b) { api.immAct && api.immAct(b.dataset.imm); som(''); return; }
  if (e.target.closest('[data-scok]') && SH.on && SH.o.kind === 'scan') { clearTimeout(SCN && SCN.fimT); showNext(); }
});

/* ---------- tarefas: painel organizado à esquerda (atrasadas, hoje, próximas, sem data), com check para concluir ---------- */
const TAR = { on: false, t: null };
function painelTarefas(abrir) {
  if (abrir) { TAR.on = true; $('tarefas').classList.add('on'); som('card'); }
  if (!TAR.on) return; pintaTarefas();
  clearTimeout(TAR.t); TAR.t = setTimeout(fechaTarefas, 240e3);
}
function fechaTarefas() { TAR.on = false; $('tarefas').classList.remove('on'); }
function pintaTarefas() {
  const todas = (S && S.tasks) || []; const T = todas.filter((t) => !t.done);
  const a = new Date(); a.setHours(0, 0, 0, 0); const A = a.getTime(), B = A + 864e5; const due = (t) => (t.due ? new Date(t.due).getTime() : null);
  const ordem = (x, y) => (y.starred ? 1 : 0) - (x.starred ? 1 : 0) || (y.priority || 0) - (x.priority || 0) || (due(x) || 9e15) - (due(y) || 9e15);
  const grupos = [['late', '⚠️ Atrasadas', T.filter((t) => due(t) != null && due(t) < A)], ['hoje', '📌 Hoje', T.filter((t) => due(t) != null && due(t) >= A && due(t) < B)], ['prox', '🗓️ Próximas', T.filter((t) => due(t) != null && due(t) >= B)], ['sem', '📝 Sem data', T.filter((t) => due(t) == null)]].filter((g) => g[2].length);
  const feitas = todas.filter((t) => t.done && t.completedAt && t.completedAt >= A).length; const tot = T.length + feitas; const pct = tot ? Math.round((feitas / tot) * 100) : 0; const C = 2 * Math.PI * 18;
  const quando = (t) => { const d = due(t); if (d == null) return ''; const dd = new Date(d); return d < A ? 'venceu ' + dd.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : d < B ? (t.dueTime ? 'hoje ' + hhmm(d) : 'hoje') : dd.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', ''); };
  const pr = (t) => (t.priority >= 3 ? 'p3' : t.priority === 2 ? 'p2' : t.priority === 1 ? 'p1' : '');
  const sub = (t) => { const st = t.subtasks || []; return st.length ? ` · ${st.filter((x) => x.done).length}/${st.length} etapas` : ''; };
  $('tarefas').innerHTML = `<div class="tfH"><div class="tfRing"><svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="18" class="bg"/><circle cx="22" cy="22" r="18" class="fg" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - pct / 100)).toFixed(1)}" transform="rotate(-90 22 22)"/></svg><b>${pct}%</b></div><div><h3>Suas tarefas</h3><span>${T.length} ${T.length === 1 ? 'pendente' : 'pendentes'}${feitas ? ` · ${feitas} feita${feitas > 1 ? 's' : ''} hoje` : ''}</span></div><button class="tfX" title="Fechar">✕</button></div>
    <div class="tfL">${grupos.length ? grupos.map(([k, nome, L]) => `<div class="tfG ${k}"><h4>${nome}<em>${L.length}</em></h4>${L.sort(ordem).slice(0, 8).map((t, i) => `<div class="tfI ${pr(t)}" style="animation-delay:${(i * 0.05).toFixed(2)}s"><button class="tfC" data-task="${esc(t.id)}" title="Concluir"></button><div><b>${esc(t.text || t.title || '')}</b>${quando(t) || sub(t) ? `<span>${quando(t) ? '🕒 ' + quando(t) : ''}${sub(t)}</span>` : ''}</div>${t.starred ? '<i class="tfS">★</i>' : ''}</div>`).join('')}${L.length > 8 ? `<div class="tfMais">+ ${L.length - 8} mais</div>` : ''}</div>`).join('') : '<div class="tfVz">🎉 Nenhuma tarefa pendente.</div>'}</div>`;
  $('tarefas').querySelector('.tfX').onclick = fechaTarefas;
}
document.addEventListener('click', (e) => { const c = e.target.closest('[data-task]'); if (!c) return; c.classList.add('ok'); som('pronto'); setTimeout(() => api.action('task.toggle', { id: c.dataset.task }), 420); });
api.onState && api.onState(() => { if (TAR.on) pintaTarefas(); });

/* ---------- aviso ao ativar: o modo usa mais memória (com o uso de agora) ---------- */
function avisoMemoria() {
  let ok = false; try { ok = localStorage.getItem('jarvisAvisoOk') === '1'; } catch { /* */ } if (ok) return;
  $('aviso').classList.add('on');
  api.sysinfo().then((s) => { if (!s) return; const cor = s.mem > 85 ? '#ff6a5f' : s.mem > 70 ? '#ffc46e' : '#5dffa8'; $('avMem').innerHTML = `<div class="avBar"><i style="width:${s.mem}%;background:${cor}"></i></div><span>Memória do PC agora: <b>${String(s.memUsed).replace('.', ',')} de ${s.memTotal} GB</b> em uso (${s.mem}%)</span>${s.mem > 80 ? '<em>Seu PC já está bem carregado. Feche o que não estiver usando para ficar liso.</em>' : ''}`; }).catch(() => {});
}
$('avOk').addEventListener('click', () => { try { if ($('avNao').checked) localStorage.setItem('jarvisAvisoOk', '1'); } catch { /* */ } $('aviso').classList.remove('on'); });
$('avSair').addEventListener('click', () => api.immClose());

/* ---------- arrastar: segura qualquer card (ou o painel de tarefas) e solta onde quiser; dois cliques devolve o card para a pilha ---------- */
let DRG = null;
document.addEventListener('pointerdown', (e) => {
  const c = e.target.closest('.card, .tarefas'); if (!c || e.button !== 0 || e.target.closest('button, input, a, iframe, select, textarea, [data-url], [data-task], .tfL')) return;
  const r = c.getBoundingClientRect(); DRG = { c, x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width, moved: false };
});
addEventListener('pointermove', (e) => {
  const d = DRG; if (!d) return;
  if (!d.moved) {
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return; d.moved = true; const r = d.c.getBoundingClientRect();
    d.c.getAnimations().forEach((a) => a.cancel()); d.c.style.animation = 'none'; d.c.style.transition = 'none';
    if (d.c.classList.contains('card')) { d.c.classList.remove('mini', 'out'); document.body.appendChild(d.c); d.c.classList.add('solto'); d.c.style.width = r.width + 'px'; }
    d.c.classList.add('arrasta'); d.c.style.left = r.left + 'px'; d.c.style.top = r.top + 'px';
  }
  d.c.style.left = Math.max(80 - d.w, Math.min(innerWidth - 80, e.clientX - d.dx)) + 'px'; d.c.style.top = Math.max(0, Math.min(innerHeight - 60, e.clientY - d.dy)) + 'px';
});
addEventListener('pointerup', () => { const d = DRG; DRG = null; if (d && d.moved) { d.c.classList.remove('arrasta'); d.c.style.transition = ''; } });
document.addEventListener('dblclick', (e) => { const c = e.target.closest('.card.solto'); if (!c || e.target.closest('button, input')) return; c.classList.remove('solto'); c.style.left = c.style.top = c.style.width = ''; colunaLivre().prepend(c); });
