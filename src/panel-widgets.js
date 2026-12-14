// Widgets dentro das Configurações do Furana (antes era uma janela separada, a antiga "DeskWidgets").
// Abas: Galeria, Meus widgets, Aparência, Clima e Geral. Também o "Conectar o Spotify" (usado na tela de Música).
// Usa o mesmo desenho dos widgets (render.js / widgets.css) para as prévias. Botões usam data-pw-* para não misturar com o painel.
(function () {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const SUBS = [['gallery', '🧩', 'Galeria'], ['mine', '🗂️', 'Meus widgets'], ['look', '🎨', 'Aparência'], ['weather', '🌤️', 'Clima'], ['general', '⚙️', 'Geral']];
  const gsz = { clock: 'medium', calendar: 'medium', weather: 'medium', tasks: 'medium', reminders: 'medium', shortcuts: 'medium', notes: 'small', system: 'medium', countdown: 'small', photo: 'small', notifs: 'medium', music: 'medium' };
  const SZ = { small: 'Pequeno', medium: 'Médio', large: 'Grande' };
  const SWATCH = {
    auto: 'linear-gradient(90deg,#fff 50%,#1c1c1e 50%)', light: '#ffffff', dark: '#1c1c1e', glass: 'linear-gradient(160deg,rgba(255,255,255,.7),rgba(200,200,220,.4))',
    blue: 'linear-gradient(160deg,#4BA3FF,#0A60E0)', indigo: 'linear-gradient(160deg,#7D7AFF,#4A47D6)', purple: 'linear-gradient(160deg,#C77DFF,#8A3FD9)',
    pink: 'linear-gradient(160deg,#FF7AA2,#E8336B)', red: 'linear-gradient(160deg,#FF6B5E,#E0302A)', orange: 'linear-gradient(160deg,#FFB347,#FF7A1A)',
    yellow: 'linear-gradient(160deg,#FFD95A,#F5A800)', green: 'linear-gradient(160deg,#4CD97B,#18A34D)', teal: 'linear-gradient(160deg,#4DE0D2,#0A9E9A)', graphite: 'linear-gradient(160deg,#56565C,#2A2A2E)',
  };
  const ACCENTS = ['#0A84FF', '#5E5CE6', '#BF5AF2', '#FF375F', '#FF3B30', '#FF9F0A', '#FFCC00', '#34C759', '#00C7BE', '#8E8E93'];
  const FMT = { opacity: (v) => Math.round(v * 100) + '%', radius: (v) => v + ' px', scale: (v) => Math.round(v * 100) + '%' };
  let INFO = null, search = { q: '', results: null, loading: false, error: '' }, SP = null, spBusy = false, spMsg = '', capturing = false;
  const st = () => (typeof S !== 'undefined' && S) || { settings: {}, widgets: [] };
  const rerender = () => { try { if (typeof render === 'function') render(true); } catch { /* */ } };
  const say = (m) => { try { if (typeof toast === 'function') toast(m); } catch { /* */ } };
  const setS = (patch) => { Object.assign(st().settings, patch); return api.action('settings', patch); };
  if (api.info) api.info().then((x) => { INFO = x; rerender(); });

  /* ---------- dados de exemplo para as prévias ---------- */
  function demoWeather() {
    try { const s = st().settings, c = s.city; const cached = JSON.parse(localStorage.getItem(`wx:${c.lat},${c.lon},${s.unit}`) || 'null'); if (cached) return cached.d; } catch { /* */ }
    const now = new Date(); const p = (n) => String(n).padStart(2, '0'); const day = now.toISOString().slice(0, 10);
    const time = [], temperature_2m = [], weather_code = [], is_day = [];
    for (let d = 0; d < 2; d++) for (let h = 0; h < 24; h++) { const dt = new Date(now); dt.setDate(now.getDate() + d); time.push(`${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}T${p(h)}:00`); temperature_2m.push(22 + 6 * Math.sin((h - 9) / 24 * Math.PI * 2)); weather_code.push([0, 1, 2, 1, 3, 61][(h + d) % 6]); is_day.push(h >= 6 && h < 19 ? 1 : 0); }
    const dts = [], max = [], min = [], codes = [];
    for (let i = 0; i < 7; i++) { const dt = new Date(now); dt.setDate(now.getDate() + i); dts.push(`${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`); max.push(26 + (i % 3) * 2); min.push(16 + (i % 2) * 2); codes.push([1, 2, 61, 0, 3, 80, 1][i]); }
    return { current: { time: `${day}T${p(now.getHours())}:00`, temperature_2m: 24, weather_code: 1, is_day: now.getHours() >= 6 && now.getHours() < 19 ? 1 : 0 }, hourly: { time, temperature_2m, weather_code, is_day }, daily: { time: dts, temperature_2m_max: max, temperature_2m_min: min, weather_code: codes } };
  }
  function demoState() {
    const d = new Date(); const at = (dd, h, m) => { const x = new Date(d); x.setDate(d.getDate() + dd); x.setHours(h, m, 0, 0); return x.toISOString(); };
    return { ...st(), tasks: [{ id: 'a', text: 'Enviar relatório', done: false }, { id: 'b', text: 'Comprar café', done: false }, { id: 'c', text: 'Academia às 19h', done: false }, { id: 'd', text: 'Responder e-mails', done: true }],
      reminders: [{ id: 'r1', text: 'Reunião de equipe', when: at(0, Math.min(23, d.getHours() + 2), 0), repeat: 'none' }, { id: 'r2', text: 'Dentista', when: at(1, 9, 30), repeat: 'none' }] };
  }
  const demoCtx = () => ({ preview: true, notifs: { access: 'Allowed', items: [{ id: 'n1', app: 'WhatsApp', title: 'Mãe', body: 'Vem jantar aqui hoje?', time: Date.now() - 2 * 60e3 }, { id: 'n2', app: 'Gmail', title: 'Sua fatura chegou', body: 'Vencimento em 20/11', time: Date.now() - 3 * 3600e3 }] },
    music: { ok: true, app: 'Spotify.exe', title: 'Noites de Verão', artist: 'Banda Exemplo', status: 4, pos: 72, dur: 214, upd: Date.now(), art: null }, weather: demoWeather(),
    sys: { cpu: 0.23, memTotal: 16 * 2 ** 30, memFree: 7.2 * 2 ** 30, uptime: 3 * 3600 + 720, host: 'Meu PC', cores: 8, model: 'Processador' }, battery: { level: 0.82, charging: false }, icons: {} });
  const DEMO_DATA = { shortcuts: { items: ['Chrome', 'Spotify', 'VS Code', 'Arquivos', 'WhatsApp', 'Fotos', 'Discord', 'Notion'].map((n, i) => ({ id: 'd' + i, name: n, kind: 'demo' })) },
    countdown: { title: 'Férias', date: (() => { const x = new Date(); x.setDate(x.getDate() + 23); return x.toISOString().slice(0, 10); })() }, notes: { text: '' } };
  function preview(w, scale, s, cx) {
    if (!INFO || !window.WR) return '<div class="pv" style="width:120px;height:80px"></div>';
    const [cw, ch] = INFO.sizes[w.size]; const ss = s.settings;
    return `<div class="pv" style="width:${cw * scale}px;height:${ch * scale}px"><div class="pv-in" style="width:${cw}px;height:${ch}px;transform:scale(${scale})"><div class="${WR.cardClass(w, ss, cx)}" style="--accent:${ss.accent};--radius:${ss.radius}px;--op:${ss.opacity}">${WR.cardHTML(w, s, cx)}</div></div></div>`;
  }
  const sw = (key, on, invert) => `<label class="pwsw"><input type="checkbox" data-pw-switch="${key}" ${invert ? 'data-invert="1"' : ''} ${on ? 'checked' : ''}><i></i></label>`;
  const slider = (key, min, max, step, val) => `<span class="pwval" id="pwv-${key}">${FMT[key](val)}</span><input type="range" class="pwrange" min="${min}" max="${max}" step="${step}" value="${val}" data-pw-range="${key}" style="--p:${((val - min) / (max - min)) * 100}%">`;

  /* ---------- abas ---------- */
  const PV = { small: 0.95, medium: 0.62, large: 0.52 };
  function vGallery() {
    const s = demoState(), cx = demoCtx();
    return `<div class="lead" style="margin-top:-6px">Escolha um widget e o tamanho e clique em Adicionar. Ele aparece na sua área de trabalho: é só arrastar para onde quiser (ele gruda alinhado nos outros).</div>
    <div class="pwgal">${Object.entries((window.WR && WR.TYPES) || {}).map(([t, m]) => { const size = gsz[t] || 'medium'; const w = { id: 'g-' + t, type: t, size, style: 'auto', data: DEMO_DATA[t] || {} };
      return `<div class="pwgi"><div class="pwstage">${preview(w, PV[size], s, cx)}</div><div class="pwgi-b"><div><b>${esc(m.name)}</b><span>${esc(m.desc)}</span></div>
        <div class="pwgi-a"><div class="seg">${Object.keys(SZ).map((z) => `<button class="${z === size ? 'on' : ''}" data-pw-gsz="${t}" data-v="${z}">${SZ[z]}</button>`).join('')}</div><button class="btn pri sm" data-pw-add="${t}">Adicionar</button></div></div></div>`; }).join('')}</div>`;
  }
  function vMine() {
    const s = st(); const list = s.widgets || []; const cx = { ...demoCtx(), icons: {} }; const MS = { small: 0.36, medium: 0.24, large: 0.17 };
    const rows = list.map((w) => {
      const m = ((window.WR && WR.TYPES) || {})[w.type] || { name: w.type }; let extra = '';
      if (w.type === 'clock') { const mode = w.data.mode || (w.size === 'small' ? 'analog' : 'digital'); extra = `<div class="seg">${[['digital', 'Digital'], ['analog', 'Analógico']].map(([v, l]) => `<button class="${mode === v ? 'on' : ''}" data-pw-wdata="${w.id}" data-k="mode" data-v="${v}">${l}</button>`).join('')}</div>`; }
      if (w.type === 'countdown') extra = `<input class="inp" data-pw-wchange="${w.id}" data-k="title" value="${esc(w.data.title || '')}" placeholder="Evento" style="width:150px"><input class="inp" type="date" data-pw-wchange="${w.id}" data-k="date" value="${esc(w.data.date || '')}">`;
      if (w.type === 'tasks') extra = `<input class="inp" data-pw-wchange="${w.id}" data-k="title" value="${esc(w.data.title || '')}" placeholder="Título: Tarefas" style="width:170px">`;
      if (w.type === 'notifs') { const f = w.data.filter || 'all'; extra = `<div class="seg">${[['all', 'Todos'], ['wa+mail', 'WhatsApp + e-mail'], ['wa', 'WhatsApp'], ['mail', 'E-mail']].map(([v, l]) => `<button class="${f === v ? 'on' : ''}" data-pw-wdata="${w.id}" data-k="filter" data-v="${v}">${l}</button>`).join('')}</div>`; }
      if (w.type === 'weather') extra = `<span class="muted" style="font-size:12px">${esc(s.settings.city ? s.settings.city.name : '')}</span> <button class="btn sm" data-pw-sub="weather">Mudar cidade</button>`;
      return `<div class="pwmw"><div class="pwmw-pv">${preview(w, MS[w.size], s, cx)}</div><div class="pwmw-info"><b>${esc(m.name)}</b>
        <div class="pwmw-ctl"><div class="seg">${Object.keys(SZ).map((z) => `<button class="${z === w.size ? 'on' : ''}" data-pw-wpatch="${w.id}" data-k="size" data-v="${z}">${SZ[z]}</button>`).join('')}</div>
        <div class="pwsws">${((INFO && INFO.styles) || []).map(([sid, l]) => `<button class="pwswc${(w.style || 'auto') === sid ? ' on' : ''}" title="${esc(l)}" style="background:${SWATCH[sid] || '#888'}" data-pw-wpatch="${w.id}" data-k="style" data-v="${sid}"></button>`).join('')}</div></div>
        ${extra ? `<div class="pwmw-ctl">${extra}</div>` : ''}</div><button class="btn sm red" data-pw-remove="${w.id}">Remover</button></div>`;
    }).join('');
    return `<div style="display:flex;gap:8px;margin:-4px 0 14px;flex-wrap:wrap"><button class="btn sm" data-pw-act="front">Trazer para frente</button><button class="btn sm" data-pw-act="arrange">✨ Organizar automaticamente</button><button class="btn sm" data-pw-sub="gallery">+ Adicionar widget</button><span style="flex:1"></span><button class="btn sm" data-pw-act="reset">Restaurar layout padrão</button></div>
      <div class="group">${rows || '<div class="row"><div class="lbl"><b>Nenhum widget na tela</b><span>Vá até a Galeria para adicionar.</span></div><button class="btn sm pri" data-pw-sub="gallery">Abrir a Galeria</button></div>'}</div>`;
  }
  function lookStage() { const s = demoState(), cx = demoCtx(); return [{ id: 'l1', type: 'clock', size: 'medium', style: 'auto', data: {} }, { id: 'l2', type: 'calendar', size: 'small', style: 'auto', data: {} }, { id: 'l3', type: 'tasks', size: 'small', style: 'auto', data: {} }].map((w) => preview(w, 0.8, s, cx)).join(''); }
  function vLook() {
    const s = st().settings;
    return `<div class="pwstage pwlook" id="pwlook">${lookStage()}</div>
    <h2>Tema dos widgets</h2><div class="group"><div class="row"><div class="seg">${[['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']].map(([v, l]) => `<button class="${s.theme === v ? 'on' : ''}" data-pw-set="theme" data-v="${v}">${l}</button>`).join('')}</div></div></div>
    <h2>Cor de destaque</h2><div class="group"><div class="row"><div class="pwacc">${ACCENTS.map((c) => `<button class="pwac${String(s.accent || '').toLowerCase() === c.toLowerCase() ? ' on' : ''}" style="background:${c}" data-pw-set="accent" data-v="${c}"></button>`).join('')}<input type="color" class="pwac-custom" data-pw-color="accent" value="${esc(s.accent || '#0A84FF')}" title="Cor personalizada"></div></div></div>
    <h2>Estilo</h2><div class="group">
      <div class="row"><div class="lbl"><b>Opacidade do fundo</b><span>Mais baixo = mais transparente</span></div>${slider('opacity', 0.35, 1, 0.01, s.opacity ?? 0.95)}</div>
      <div class="row"><div class="lbl"><b>Cantos arredondados</b></div>${slider('radius', 8, 36, 1, s.radius ?? 24)}</div>
      <div class="row"><div class="lbl"><b>Tamanho dos widgets</b><span>Aumenta ou diminui todos de uma vez</span></div>${slider('scale', 0.75, 1.5, 0.05, s.scale ?? 1)}</div></div>
    <h2>Relógio</h2><div class="group">
      <div class="row"><div class="lbl"><b>Formato 24 horas</b><span>Desligado mostra AM/PM</span></div>${sw('hour12', !s.hour12, true)}</div>
      <div class="row"><div class="lbl"><b>Mostrar segundos</b><span>No relógio digital</span></div>${sw('showSeconds', s.showSeconds)}</div></div>`;
  }
  function vWeather() {
    const s = st().settings, c = s.city; let res = '';
    if (search.loading) res = '<div class="row"><span class="muted">Buscando…</span></div>';
    else if (search.error) res = `<div class="row"><span class="muted">${esc(search.error)}</span></div>`;
    else if (search.results) res = search.results.length ? search.results.map((r, i) => `<div class="row"><div class="lbl"><b>${esc(r.name)}</b><span>${esc([r.admin1, r.country].filter(Boolean).join(', '))}</span></div><button class="btn sm pri" data-pw-city="${i}">Usar</button></div>`).join('') : '<div class="row"><span class="muted">Nenhuma cidade encontrada.</span></div>';
    return `<div class="lead" style="margin-top:-6px">A cidade usada no widget de clima, na tela de boas-vindas e no Modo Furana.</div>
    <div class="group"><div class="row"><div class="lbl"><b>Cidade atual</b><span>${esc(c ? c.name + (c.admin ? ' · ' + c.admin : '') : 'Nenhuma')}</span></div></div></div>
    <h2>Buscar cidade</h2><div class="group"><div class="row"><input class="inp" id="pwq" placeholder="Digite o nome da cidade…" value="${esc(search.q)}" autocomplete="off" style="flex:1"><button class="btn pri sm" data-pw-act="citysearch">Buscar</button></div>${res}</div>
    <h2>Unidade</h2><div class="group"><div class="row"><div class="lbl"><b>Temperatura</b></div><div class="seg">${[['C', 'Celsius (°C)'], ['F', 'Fahrenheit (°F)']].map(([v, l]) => `<button class="${s.unit === v ? 'on' : ''}" data-pw-set="unit" data-v="${v}">${l}</button>`).join('')}</div></div></div>`;
  }
  function vGeneral() {
    const s = st().settings;
    return `<div class="group">
      <div class="row"><div class="lbl"><b>Mostrar os widgets na área de trabalho</b><span>Desligado, eles somem (continuam salvos)</span></div>${sw('showWidgets', s.showWidgets !== false)}</div>
      <div class="row"><div class="lbl"><b>Fixar na área de trabalho</b><span>Os widgets ficam no fundo e nunca passam na frente dos apps</span></div>${sw('pinDesktop', s.pinDesktop !== false)}</div>
      <div class="row"><div class="lbl"><b>Sempre no topo</b><span>Os widgets ficam por cima das outras janelas</span></div>${sw('alwaysOnTop', s.alwaysOnTop)}</div>
      <div class="row"><div class="lbl"><b>Travar posição</b><span>Evita mover os widgets sem querer</span></div>${sw('locked', s.locked)}</div>
      <div class="row"><div class="lbl"><b>Grudar alinhado</b><span>Ao soltar, o widget encosta nas bordas dos outros e da tela, sem ficar torto nem um em cima do outro</span></div>${sw('snapWidgets', s.snapWidgets !== false)}</div></div>
    <h2>Atalhos</h2><div class="group">
      <div class="row"><div class="lbl"><b>Trazer os widgets para frente</b><span>Clique e aperte a combinação (ou uma tecla só, ex.: F8)</span></div><button class="btn sm${capturing ? ' pri' : ''}" data-pw-act="hotkey">${capturing ? 'Pressione as teclas…' : esc((s.frontKey || 'Desativado').replace(/\+/g, ' + '))}</button>${s.frontKey ? '<button class="btn sm" data-pw-act="hotkey-off" title="Desativar">✕</button>' : ''}</div>
      <div class="row"><div class="lbl"><b>Tecla de flutuar e redimensionar</b><span>Segure e: clique no widget = flutua na frente · arraste = muda o tamanho · rodinha = aumenta/diminui</span></div><div class="seg">${['Alt', 'Ctrl', 'Shift'].map((k) => `<button class="${(s.modKey || 'Alt') === k ? 'on' : ''}" data-pw-set="modKey" data-v="${k}">${k}</button>`).join('')}</div></div></div>`;
  }
  const VIEWS = { gallery: vGallery, mine: vMine, look: vLook, weather: vWeather, general: vGeneral };

  /* ---------- Spotify (vai na tela de Música das Configurações) ---------- */
  function spotifyHTML() {
    if (!SP) { if (api.spotifyStatus) api.spotifyStatus().then((x) => { SP = x; rerender(); }); return '<div class="group"><div class="row"><span class="muted">Carregando…</span></div></div>'; }
    return `<div class="group" id="pwRoot">
      <div class="row"><div class="lbl"><b>${SP.connected ? 'Conta do Spotify conectada ✅' : 'Conta do Spotify'}</b><span>${SP.connected ? (SP.user ? 'Conta: ' + esc(SP.user) + ' · ' : '') + 'Capa do álbum, fila e volume do Spotify ativados' : 'Conectando, o Furana mostra a capa do álbum e a fila e controla o volume só do Spotify.'}</span></div>
        ${SP.connected ? '<button class="btn sm red" data-pw-act="sp-off">Desconectar</button>' : ''}</div>
      ${SP.connected ? '' : `<div class="row" style="display:block">
        <div class="lbl" style="margin-bottom:8px"><b>Como conectar (uma vez só, uns 2 minutos)</b></div>
        <ol class="pwsteps"><li>Abra o <button class="btn sm" data-pw-act="sp-dev">painel de desenvolvedor do Spotify ↗</button> e entre com sua conta.</li>
          <li>Clique em <b>Create app</b>. Nome: <i>Furana</i>. Marque <b>Web API</b>.</li>
          <li>Em <b>Redirect URI</b>, cole exatamente: <code class="inp" style="padding:2px 8px;user-select:text">${esc(SP.redirect)}</code> <button class="btn sm" data-pw-act="sp-copy">Copiar</button></li>
          <li>Salve, copie o <b>Client ID</b> e cole aqui embaixo.</li></ol>
        <div style="display:flex;gap:8px"><input class="inp" id="pwspid" placeholder="Client ID (32 caracteres)" style="flex:1" value="${esc(SP.clientId || '')}"><button class="btn pri sm" data-pw-act="sp-on"${spBusy ? ' disabled' : ''}>${spBusy ? 'Aguardando o navegador…' : 'Conectar'}</button></div>
        ${spMsg ? `<div style="margin-top:8px;font-size:12.5px;color:#FF6B6B">${esc(spMsg)}</div>` : ''}</div>`}</div>`;
  }

  function html() {
    const sub = PW.sub in VIEWS ? PW.sub : 'gallery';
    return `<h1>Widgets</h1><div class="lead">Relógio, clima, calendário, tarefas, música e mais na sua área de trabalho.</div>
      <div class="seg pwtabs">${SUBS.map(([k, ic, l]) => `<button class="${sub === k ? 'on' : ''}" data-pw-sub="${k}">${ic} ${l}</button>`).join('')}</div>
      <div id="pwRoot" class="pwroot">${VIEWS[sub]()}</div>`;
  }

  /* ---------- eventos (só o que está dentro de #pwRoot / abas) ---------- */
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-pw-sub],[data-pw-gsz],[data-pw-add],[data-pw-wpatch],[data-pw-wdata],[data-pw-remove],[data-pw-set],[data-pw-city],[data-pw-act]'); if (!b) return;
    e.stopPropagation(); e.preventDefault(); const d = b.dataset;
    if (d.pwSub) { PW.sub = d.pwSub; return rerender(); }
    if (d.pwGsz) { gsz[d.pwGsz] = d.v; return rerender(); }
    if (d.pwAdd) { await api.action('widget.add', { type: d.pwAdd, size: gsz[d.pwAdd] }); return say(`${(WR.TYPES[d.pwAdd] || {}).name || 'Widget'} adicionado à área de trabalho`); }
    if (d.pwWpatch) return api.action('widget.update', { id: d.pwWpatch, patch: { [d.k]: d.v } });
    if (d.pwWdata) return api.action('widget.update', { id: d.pwWdata, data: { [d.k]: d.v } });
    if (d.pwRemove) return api.action('widget.remove', { id: d.pwRemove });
    if (d.pwSet) { setS({ [d.pwSet]: d.v }); return rerender(); }
    if (d.pwCity !== undefined && search.results) { const r = search.results[Number(d.pwCity)]; setS({ city: { name: r.name, admin: [r.admin1, r.country].filter(Boolean).join(', '), lat: r.latitude, lon: r.longitude } }); search = { q: '', results: null, loading: false, error: '' }; rerender(); return say(`Cidade alterada para ${r.name}`); }
    const a = d.pwAct;
    if (a === 'front') return api.action('widgets.front');
    if (a === 'arrange') { await api.action('widgets.arrange'); return say('Widgets organizados ✨'); }
    if (a === 'reset') { if (confirm('Restaurar o layout padrão dos widgets? Suas tarefas e lembretes continuam.')) await api.action('layout.reset'); return; }
    if (a === 'citysearch') return citySearch();
    if (a === 'hotkey') { capturing = true; return rerender(); }
    if (a === 'hotkey-off') { await api.setHotkey(''); return say('Atalho desativado'); }
    if (a === 'sp-dev') return api.openExternal('https://developer.spotify.com/dashboard');
    if (a === 'sp-copy') { navigator.clipboard.writeText(SP.redirect); return say('Copiado!'); }
    if (a === 'sp-off') { await api.spotifyDisconnect(); SP = await api.spotifyStatus(); rerender(); return say('Spotify desconectado'); }
    if (a === 'sp-on') { const id = (document.getElementById('pwspid') || {}).value || ''; spBusy = true; spMsg = ''; rerender(); const r = await api.spotifyConnect(id); spBusy = false; spMsg = r.ok ? '' : r.error; SP = await api.spotifyStatus(); rerender(); if (r.ok) say('Spotify conectado! 🎧'); }
  }, true);
  async function citySearch() {
    const q = ((document.getElementById('pwq') || {}).value || '').trim(); search.q = q; if (!q) return;
    search.loading = true; search.error = ''; rerender();
    try { const j = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=pt&format=json`)).json(); search.results = j.results || []; }
    catch { search.error = 'Não deu para buscar agora. Confira a internet.'; search.results = null; }
    search.loading = false; rerender();
  }
  document.addEventListener('keydown', (e) => { if (e.target && e.target.id === 'pwq' && e.key === 'Enter') { e.preventDefault(); citySearch(); } });
  document.addEventListener('change', (e) => {
    const t = e.target; if (!t.closest || !t.closest('#pwRoot')) return; e.stopPropagation();
    if (t.dataset.pwSwitch) { const v = t.dataset.invert ? !t.checked : t.checked; setS({ [t.dataset.pwSwitch]: v }); return; }
    if (t.dataset.pwWchange) { api.action('widget.update', { id: t.dataset.pwWchange, data: { [t.dataset.k]: t.value } }); return; }
    if (t.dataset.pwRange === 'scale') setS({ scale: Number(t.value) });
    if (t.dataset.pwColor) { setS({ accent: t.value }); rerender(); }
  }, true);
  let rangeT;
  document.addEventListener('input', (e) => {
    const t = e.target; if (!t.closest || !t.closest('#pwRoot')) return; e.stopPropagation();
    if (t.dataset.pwRange) { const k = t.dataset.pwRange, v = Number(t.value); st().settings[k] = v; t.style.setProperty('--p', ((v - t.min) / (t.max - t.min)) * 100 + '%'); const el = document.getElementById('pwv-' + k); if (el) el.textContent = FMT[k](v);
      const stage = document.getElementById('pwlook'); if (stage) { stage.innerHTML = lookStage(); if (window.WR) WR.tick(stage, st().settings); } if (k !== 'scale') { clearTimeout(rangeT); rangeT = setTimeout(() => api.action('settings', { [k]: v }), 60); } }
  }, true);
  document.addEventListener('keydown', async (e) => {
    if (!capturing) return; e.preventDefault(); e.stopPropagation();
    if (e.key === 'Escape') { capturing = false; return rerender(); }
    if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return;
    const mods = []; if (e.ctrlKey) mods.push('Ctrl'); if (e.altKey) mods.push('Alt'); if (e.shiftKey) mods.push('Shift'); if (e.metaKey) mods.push('Super');
    let k = e.code; if (/^Key[A-Z]$/.test(k)) k = k.slice(3); else if (/^Digit\d$/.test(k)) k = k.slice(5); else if (/^F\d{1,2}$/.test(k)) { /* */ } else k = ({ Space: 'Space', Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', Pause: 'Pause' })[k] || null;
    if (!k) return say('Essa tecla não pode ser usada');
    if (!mods.length && /^[A-Z0-9]$/.test(k)) return say('Uma letra sozinha atrapalharia a digitação. Use com Ctrl/Alt ou uma tecla F.');
    const acc = [...mods, k].join('+'); capturing = false; const r = await api.setHotkey(acc); say(r.ok ? `Atalho: ${acc.replace(/\+/g, ' + ')}` : 'Essa combinação já é usada por outro programa'); rerender();
  }, true);
  setInterval(() => { const r = document.getElementById('pwRoot'); if (r && window.WR && typeof S !== 'undefined' && S) WR.tick(r, S.settings); }, 1000);

  (function css() { const s = document.createElement('style'); s.textContent = `
  .pwtabs{margin:2px 0 18px;flex-wrap:wrap}.pwtabs button{padding:8px 14px;font-size:13px}
  .pwgal{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px}
  .pwgi{background:var(--card);border:1px solid var(--line);border-radius:18px;overflow:hidden;display:flex;flex-direction:column;transition:transform .18s,border-color .18s}.pwgi:hover{transform:translateY(-2px);border-color:rgba(255,255,255,.18)}
  .pwstage{height:200px;background:linear-gradient(135deg,#1d2a4d 0%,#2b1f47 50%,#3d1e33 100%);display:grid;place-items:center;position:relative;overflow:hidden}
  .pwlook{height:auto;min-height:220px;border-radius:18px;display:flex;gap:16px;justify-content:center;align-items:flex-start;flex-wrap:wrap;padding:24px}
  .pv{position:relative}.pv-in{position:absolute;top:0;left:0;transform-origin:0 0;pointer-events:none}.pv-in .card{animation:none}
  .pwgi-b{padding:12px 14px 14px;display:flex;flex-direction:column;gap:10px}.pwgi-b b{display:block;font-size:14.5px}.pwgi-b span{font-size:12px;color:var(--fg2)}.pwgi-a{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
  .pwmw{display:flex;align-items:center;gap:16px;padding:14px 16px;border-bottom:1px solid var(--line)}.pwmw:last-child{border-bottom:0}
  .pwmw-pv{width:92px;height:66px;border-radius:12px;background:linear-gradient(135deg,#1d2a4d,#3d1e33);display:grid;place-items:center;flex:none;overflow:hidden}
  .pwmw-info{flex:1;min-width:0;display:grid;gap:8px}.pwmw-info b{font-size:14px}.pwmw-ctl{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
  .pwsws,.pwacc{display:flex;gap:7px;flex-wrap:wrap;align-items:center}.pwswc{width:20px;height:20px;border-radius:50%;border:0;box-shadow:inset 0 0 0 1px rgba(255,255,255,.2);position:relative;cursor:pointer;transition:transform .12s}.pwswc:hover{transform:scale(1.15)}
  .pwswc.on::after,.pwac.on::after{content:"";position:absolute;inset:-4px;border-radius:50%;border:2px solid var(--acc)}
  .pwac{width:24px;height:24px;border-radius:50%;border:0;position:relative;cursor:pointer}.pwac-custom{width:26px;height:26px;border:0;padding:0;border-radius:50%;overflow:hidden;cursor:pointer;background:conic-gradient(red,yellow,lime,cyan,blue,magenta,red)}.pwac-custom::-webkit-color-swatch{border:0;opacity:0}
  .pwrange{-webkit-appearance:none;appearance:none;width:220px;height:5px;border-radius:5px;background:linear-gradient(90deg,var(--acc) var(--p,50%),rgba(255,255,255,.14) var(--p,50%));outline:0}.pwrange::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.4);cursor:grab}
  .pwval{color:var(--fg2);font-variant-numeric:tabular-nums;min-width:48px;text-align:right;font-size:12.5px}
  .pwsw{position:relative;width:44px;height:26px;flex:none}.pwsw input{opacity:0;position:absolute;inset:0;margin:0;cursor:pointer;z-index:1}.pwsw i{position:absolute;inset:0;border-radius:20px;background:rgba(255,255,255,.14);transition:background .2s}.pwsw i::after{content:"";position:absolute;top:2px;left:2px;width:22px;height:22px;border-radius:50%;background:#fff;transition:transform .22s cubic-bezier(.3,.9,.4,1.2)}.pwsw input:checked+i{background:var(--acc)}.pwsw input:checked+i::after{transform:translateX(18px)}
  .pwsteps{margin:0 0 12px 18px;padding:0;line-height:1.9;color:var(--fg2);font-size:13px}`; document.head.appendChild(s); })();

  window.PW = { sub: 'gallery', html, spotifyHTML };
})();
