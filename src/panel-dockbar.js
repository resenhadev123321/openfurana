/* Menu "Barra": a barra flutuante (dock de vidro no lugar da barra do Windows).
   É opcional: o Furana baixa e instala só quando a pessoa ativa (com aviso de memória).
   Usa o que o panel.js já tem: TABS, ICON, VIEWS, NAVS, render(), esc(), toast(). */
(function () {
  const isWin = /Windows/i.test(navigator.userAgent);
  TABS.dock = ['dock', 'Barra'];
  ICON.dock = '<rect x="3" y="14" width="18" height="6" rx="3"/><path d="M7.5 17h.01M12 17h.01M16.5 17h.01M8 5h8M10 9h4"/>';
  TAB_COLOR.dock = '#5AA9FF';
  TAB_SUB.dock = 'Barra flutuante no lugar da barra do Windows';
  SEARCH.push(['dock', 'barra dock barra de tarefas barra do windows flutuante iniciar menu iniciar icones apps fixados']);
  if (isWin) { const i = NAVS.indexOf('notch'); NAVS.splice(i >= 0 ? i + 1 : NAVS.length, 0, 'dock'); }

  let DB = null, loading = false, tmr = null;
  const DEF = { iconSize: 30, magnify: 1.55, opacity: 0.55, barPad: 10, position: 'bottom', autoHide: false, startWithWindows: true, hideWindowsTaskbar: true, style: 'glass', layoutName: 'Vidro', pills: { weather: true, tray: true, wifi: true, volume: true, battery: true, clock: true } };
  const cfg = () => { const c = Object.assign({}, DEF, (DB && DB.cfg) || {}); c.pills = Object.assign({}, DEF.pills, (DB && DB.cfg && DB.cfg.pills) || {}); return c; };
  const L = (name, v) => ({ name, v: Object.assign({ style: 'glass', indicator: 'dot', iconSize: 52, magnify: 1.55, opacity: 0.55, color: '#161822', accent: '#5aa9ff', radius: 24, margin: 12, gap: 8, barPad: 10, border: true, shadow: true, chips: false }, v) });
  const PRESETS = [
    L('Vidro', {}),
    L('Vidro claro', { style: 'light', color: '#eef1f7', opacity: 0.5, radius: 22, magnify: 1.8, margin: 10 }),
    L('Apple', { style: 'apple', color: '#eeeef2', opacity: 0.78, radius: 18, magnify: 1.7, gap: 6, barPad: 6, indicator: 'dot', accent: '#ffffff' }),
    L('Apple Escuro', { style: 'apple', color: '#2a2a2e', opacity: 0.72, radius: 18, magnify: 1.7, gap: 6, barPad: 6, indicator: 'dot', accent: '#ffffff' }),
    L('Vidro Líquido', { style: 'liquid', indicator: 'liquid', chips: true, color: '#1b2233', opacity: 0.32, accent: '#ffffff', radius: 26, magnify: 1.6, gap: 7 }),
    L('Neon Furana', { style: 'neon', color: '#0b0c10', opacity: 0.82, accent: '#A855F7', radius: 18, iconSize: 48, magnify: 1.4, indicator: 'glow' }),
    L('Só ícones', { style: 'minimal', iconSize: 50, magnify: 1.45, indicator: 'line', gap: 10, margin: 10 }),
    L('Barra inteira', { style: 'full', color: '#101218', opacity: 0.85, radius: 0, iconSize: 38, magnify: 1, indicator: 'line', gap: 6, margin: 0 }),
    L('Mini', { iconSize: 30, magnify: 1.5, gap: 3, radius: 12, opacity: 0.6, margin: 6, barPad: 3, shadow: false }),
    L('Ilha', { style: 'island', opacity: 0.7, radius: 40, iconSize: 56, magnify: 1.5, gap: 10, margin: 16 }),
    L('Grafite', { style: 'solid', color: '#23262f', opacity: 1, radius: 20, iconSize: 50, magnify: 1.35, indicator: 'line' }),
  ];
  const TILE = ['#3aa0ff', '#ffd45a', '#34d36b', '#ee2a7b', '#1ed760'];
  const rgba = (hex, a) => { const n = parseInt((hex || '#161822').slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
  function pv(v, big) {
    const s = Math.round((big ? 22 : 11) * v.iconSize / 52), full = v.style === 'full';
    const pd = Math.max(1, Math.round((v.barPad ?? 10) * (big ? 0.8 : 0.4)));
    const bar = `display:flex;gap:${big ? 6 : 3}px;padding:${pd}px ${pd + 2}px;border-radius:${full ? 0 : Math.round(v.radius / (big ? 1.6 : 2.6))}px;${full ? 'width:100%;justify-content:center;' : ''}` +
      `background:${v.style === 'minimal' ? 'none' : rgba(v.color, v.opacity)};border:1px solid ${v.style === 'neon' ? v.accent : v.style === 'minimal' ? 'transparent' : 'rgba(255,255,255,.18)'};${v.style === 'neon' ? `box-shadow:0 0 10px ${v.accent};` : ''}`;
    return `<div style="height:${big ? 150 : 58}px;border-radius:${big ? 14 : 9}px;background:linear-gradient(160deg,#f0803a,#7a3424 50%,#1b1416);display:flex;align-items:flex-end;justify-content:center;padding-bottom:${full ? 0 : big ? 12 : 6}px;position:relative;overflow:hidden">` +
      (big ? `<div style="position:absolute;left:10px;bottom:14px;font-size:11px;color:#fff;background:${rgba(v.color, 0.6)};border:1px solid rgba(255,255,255,.18);border-radius:10px;padding:5px 9px">🌤️ 25°</div><div style="position:absolute;right:10px;bottom:14px;font-size:11px;color:#fff;background:${rgba(v.color, 0.6)};border:1px solid rgba(255,255,255,.18);border-radius:10px;padding:5px 9px">09:32</div>` : '') +
      `<div style="${bar}"><i style="width:${s}px;height:${s}px;border-radius:28%;display:grid;place-items:center;background:none"><svg viewBox="0 0 88 88" width="${s * 0.7}" height="${s * 0.7}"><g fill="#1aa3f5"><rect width="42" height="42" rx="3"/><rect x="46" width="42" height="42" rx="3"/><rect y="46" width="42" height="42" rx="3"/><rect x="46" y="46" width="42" height="42" rx="3"/></g></svg></i>${TILE.map((c) => `<i style="width:${s}px;height:${s}px;border-radius:28%;background:${c};display:block"></i>`).join('')}</div></div>`;
  }
  const seg = (key, opts, cur) => `<div class="seg">${opts.map(([v, l]) => `<button class="${cur === v ? 'on' : ''}" data-dbseg="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
  const tg = (key, on) => `<label class="sw"><input type="checkbox" data-dbsw="${key}" ${on ? 'checked' : ''}><i></i></label>`;
  const fmtOf = { iconSize: (v) => v + 'px', barPad: (v) => v + 'px', gap: (v) => v + 'px', margin: (v) => (Number(v) === 0 ? 'colada' : v + 'px'), magnify: (v) => Number(v).toFixed(2).replace('.', ',') + '×', opacity: (v) => Math.round(v * 100) + '%' };
  const rr = (key, min, max, step, val) => { const p = ((val - min) / (max - min)) * 100; return `<span class="val" data-dbv="${key}">${fmtOf[key](val)}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${val}" data-dbr="${key}" style="--p:${p}%">`; };

  async function load() {
    if (loading) return; loading = true;
    try { DB = await api.dockbar('status'); } catch (e) { DB = { windows: isWin, error: true }; }
    loading = false;
    if (tab === 'dock') render(true);
  }
  if (api.onDockbar) api.onDockbar((d) => { if (!DB) return; if ('job' in d) DB.job = d.job; if (d.error) toast('Não deu certo: ' + d.error); if (d.done === 'instalado') toast('Barra ativada ✓'); if (d.done || d.error) load(); else if (tab === 'dock') render(true); });

  function vDock() {
    if (!DB) { load(); return `<h1>Barra</h1><div class="lead">Carregando…</div>`; }
    const head = `<h1>Barra</h1><div class="lead">Troque a barra larga do Windows por um dock de vidro com os seus apps. É opcional: só baixa se você ativar.</div>`;
    if (!DB.windows) return head + `<div class="group"><div class="row"><div class="lbl"><b>A barra flutuante é só para Windows</b><span>No Mac já existe o Dock do sistema.</span></div></div></div>`;
    const ram = `<span>Usa cerca de <b>250 MB</b> de RAM a mais · recomendado <b>${DB.ramRecGB || 8} GB</b> de RAM (seu PC tem ${DB.ramGB || '?'} GB${DB.ramGB && DB.ramGB < (DB.ramRecGB || 8) ? ' — pode ficar mais lento' : ' ✓'})</span>`;
    const job = DB.job;
    if (job) {
      const t = job.step === 'baixando' ? `Baixando a barra… ${job.pct || 0}%` : job.step === 'instalando' ? 'Instalando… ela aparece em instantes' : 'Removendo…';
      return head + `<div class="group"><div class="row" style="display:block"><div class="lbl"><b>${t}</b></div><div style="height:8px;border-radius:4px;background:#ffffff14;margin-top:12px;overflow:hidden"><i style="display:block;height:100%;width:${job.step === 'baixando' ? job.pct || 2 : 100}%;background:#A855F7;transition:width .3s"></i></div></div></div>`;
    }
    if (!DB.installed) {
      return head + `<div class="group"><div class="row" style="display:block">${pv(PRESETS[0].v, true)}
        <div style="display:flex;align-items:center;gap:16px;margin-top:16px;flex-wrap:wrap"><div class="lbl" style="flex:1;min-width:260px"><b>Ativar a barra flutuante</b>${ram}</div><button class="btn pri" data-dbact="install">Ativar a barra</button></div></div></div>
        <div class="group"><div class="row"><div class="lbl"><b>O que ela faz</b><span>Esconde a barra do Windows · dock no meio com seus apps fixados e abertos · ícones que crescem com o mouse · clima, Wi-Fi, volume e relógio nos cantos · vários layouts · abre junto com o PC, já pronta. Desativou, a barra do Windows volta.</span></div></div></div>`;
    }
    const c = cfg();
    const on = DB.running;
    const SUBS = [['visual', '🎨', 'Visual'], ['apps', '🚀', 'Apps'], ['hub', '🪟', 'Painel'], ['corners', '🕘', 'Cantos'], ['geral', '⚙️', 'Geral']];
    let h = head + `<style>
      .dbtop{display:grid;grid-template-columns:1fr 300px;gap:14px;margin-bottom:14px}
      @media (max-width:1050px){.dbtop{grid-template-columns:1fr}}
      .dbtabs{display:flex;gap:6px;margin:6px 0 16px;padding:5px;border-radius:14px;background:#ffffff08;border:1px solid #ffffff10;width:fit-content}
      .dbtabs button{border:0;background:none;color:inherit;opacity:.7;padding:8px 14px;border-radius:10px;font:inherit;font-size:13px;font-weight:600;cursor:pointer;display:flex;gap:6px;align-items:center}
      .dbtabs button:hover{opacity:1;background:#ffffff0c}
      .dbtabs button.on{opacity:1;background:#A855F71f;color:#cfeebb}
      .pinl{display:flex;flex-direction:column;gap:6px}
      .pin{display:flex;align-items:center;gap:12px;padding:8px 10px;border-radius:12px;background:#ffffff06;border:1px solid #ffffff0d}
      .pin img,.pin .ti{width:30px;height:30px;border-radius:8px;object-fit:contain;flex:none;display:grid;place-items:center;font-size:15px}
      .pin b{flex:1;font-size:13.5px;font-weight:600}
      .pin .k{font-size:11px;opacity:.5;margin-right:6px}
      .pin button{min-height:0;height:28px;padding:0 9px}
      .colr{display:flex;align-items:center;gap:10px}
      .colr input[type=color]{width:38px;height:28px;border:0;border-radius:8px;background:none;cursor:pointer;padding:0}
      .dbtxt{background:#ffffff0a;border:1px solid #ffffff1a;border-radius:10px;color:inherit;padding:8px 11px;font:inherit;font-size:13px;width:220px}
    </style>
    <div class="dbtop"><div>${pv(Object.assign({ style: 'glass', color: '#161822', opacity: 0.55, accent: '#5aa9ff', radius: 24, barPad: 10 }, c), true)}</div>
      <div class="group" style="margin:0"><div class="row"><div class="lbl"><b>Barra ligada</b>${on ? '<span>Desligue para voltar a barra do Windows</span>' : ram}</div>${tg('__on', on)}</div>
      <div class="row"><div class="lbl"><b>Abrir com o Windows</b><span>Já entra pronta quando o PC liga</span></div>${tg('startWithWindows', c.startWithWindows !== false)}</div></div></div>
    <div class="dbtabs">${SUBS.map(([k, i, t]) => `<button class="${sub === k ? 'on' : ''}" data-dbsub="${k}">${i} ${t}</button>`).join('')}</div>`;
    if (sub === 'visual') {
      h += `<div class="group"><div class="row" style="display:block"><div class="lbl" style="margin-bottom:10px"><b>Layout</b><span>Muda o visual; o tamanho dos ícones continua o seu</span></div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px">${PRESETS.map((p, i) => { const sel = c.layoutName === p.name; return `<button data-dbact="preset" data-i="${i}" style="padding:8px;border-radius:14px;border:1.5px solid ${sel ? 'var(--acc,#A855F7)' : '#ffffff1a'};background:${sel ? '#A855F712' : 'transparent'};color:inherit;cursor:pointer;text-align:left">${pv(p.v)}<b style="display:block;font-size:13px;margin-top:7px">${p.name}${sel ? ' ✓' : ''}</b></button>`; }).join('')}</div></div></div>`;
      h += `<h2>Tamanho e posição</h2><div class="group">
        <div class="row"><div class="lbl"><b>Posição</b></div>${seg('position', [['bottom', 'Embaixo'], ['top', 'Em cima'], ['left', 'Esquerda'], ['right', 'Direita']], c.position)}</div>
        <div class="row"><div class="lbl"><b>Tamanho dos ícones</b></div>${rr('iconSize', 24, 84, 1, c.iconSize)}</div>
        <div class="row"><div class="lbl"><b>Espessura da barra</b><span>Menos = barra mais fina</span></div>${rr('barPad', 2, 22, 1, c.barPad)}</div>
        <div class="row"><div class="lbl"><b>Distância da borda</b><span>Menos = barra mais baixa, colada na borda (sobra menos papel de parede embaixo)</span></div>${rr('margin', 0, 30, 1, c.margin ?? 12)}</div>
        <div class="row"><div class="lbl"><b>Espaço entre os ícones</b></div>${rr('gap', 0, 18, 1, c.gap ?? 8)}</div>
        <div class="row"><div class="lbl"><b>Crescer ao passar o mouse</b><span>1,00× desliga o efeito</span></div>${rr('magnify', 1, 2.2, 0.05, c.magnify)}</div>
      </div>
      <h2>Cores</h2><div class="group">
        <div class="row"><div class="lbl"><b>Cor da barra</b></div><div class="colr"><input type="color" data-dbcolor="color" value="${c.color || '#161822'}"></div></div>
        <div class="row"><div class="lbl"><b>Cor de destaque</b><span>Indicador do app aberto e brilhos</span></div><div class="colr"><input type="color" data-dbcolor="accent" value="${c.accent || '#5aa9ff'}"></div></div>
        <div class="row"><div class="lbl"><b>Transparência</b></div>${rr('opacity', 0.1, 1, 0.05, c.opacity)}</div>
        <div class="row"><div class="lbl"><b>Cantos arredondados</b></div>${rr('radius', 0, 40, 1, c.radius ?? 24)}</div>
        <div class="row"><div class="lbl"><b>Indicador de app aberto</b></div>${seg('indicator', [['dot', 'Ponto'], ['line', 'Linha'], ['glow', 'Brilho'], ['liquid', 'Desliza'], ['none', 'Nenhum']], c.indicator || 'dot')}</div>
        <div class="row"><div class="lbl"><b>Ícones em chips de vidro</b></div>${tg('chips', !!c.chips)}</div>
        <div class="row"><div class="lbl"><b>Borda</b></div>${tg('border', c.border !== false)}</div>
        <div class="row"><div class="lbl"><b>Sombra</b></div>${tg('shadow', c.shadow !== false)}</div>
      </div>`;
    } else if (sub === 'apps') {
      h += `<div class="group"><div class="row" style="display:block"><div class="lbl" style="margin-bottom:10px"><b>Apps fixados</b><span>Na ordem da barra · também dá para arrastar direto na barra</span></div>
        <div class="pinl">${PINS ? PINS.map((x, i) => `<div class="pin">${x.icon ? `<img src="${x.icon}">` : `<span class="ti" style="background:${esc(x.bg || '#ffffff14')}">${esc(x.emoji || (x.name || '?')[0])}</span>`}<b>${esc(x.name)}</b><span class="k">${x.type === 'url' ? 'site' : x.type === 'app' ? 'app da loja' : 'programa'}</span>${i > 0 ? `<button class="btn" data-dbpin="up" data-id="${esc(x.id)}" title="Subir">↑</button>` : ''}${i < PINS.length - 1 ? `<button class="btn" data-dbpin="down" data-id="${esc(x.id)}" title="Descer">↓</button>` : ''}<button class="btn" data-dbpin="del" data-id="${esc(x.id)}" title="Tirar da barra">✕</button></div>`).join('') || '<div class="lbl"><span>Nenhum app fixado</span></div>' : '<div class="lbl"><span>Carregando…</span></div>'}</div>
        <div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap;align-items:center"><button class="btn pri" data-dbpin="file">+ Programa</button><input class="dbtxt" id="dbUrl" placeholder="site (ex.: instagram.com)"><input class="dbtxt" id="dbUrlName" placeholder="nome (opcional)" style="width:160px"><button class="btn" data-dbpin="url">+ Site</button></div></div></div>
        <div class="group">
        <div class="row"><div class="lbl"><b>Mostrar apps abertos</b><span>Os que não estão fixados aparecem depois de um separador</span></div>${tg('showRunning', c.showRunning !== false)}</div>
        <div class="row"><div class="lbl"><b>Botão Iniciar</b></div>${tg('showStart', c.showStart !== false)}</div>
        <div class="row"><div class="lbl"><b>Lixeira</b></div>${tg('showTrash', c.showTrash !== false)}</div></div>`;
      if (!PINS) loadPins();
    } else if (sub === 'hub') {
      h += HUB(c);
    } else if (sub === 'corners') {
      h += `<div class="group">${[['weather', '🌤️ Clima / painel da esquerda'], ['tray', '⌃ Ícones da bandeja'], ['wifi', '📶 Wi-Fi'], ['volume', '🔊 Volume'], ['battery', '🔋 Bateria (notebook)'], ['clock', '🕘 Relógio e data'], ['desktop', '▕ Barrinha da área de trabalho']].map(([k, l]) => `<div class="row"><div class="lbl"><b>${l}</b></div>${tg('pills.' + k, c.pills[k] !== false)}</div>`).join('')}</div>
        <h2>Detalhes</h2><div class="group">
        <div class="row"><div class="lbl"><b>Cidade do clima</b><span>Em branco = descobre sozinho pela internet</span></div><input class="dbtxt" data-dbtext="city" value="${esc(c.city || '')}" placeholder="ex.: Vitória"></div>
        <div class="row"><div class="lbl"><b>Relógio com segundos</b></div>${tg('clockSeconds', !!c.clockSeconds)}</div>
        <div class="row"><div class="lbl"><b>Mostrar a data</b></div>${tg('showDate', c.showDate !== false)}</div>
        <div class="row"><div class="lbl"><b>Tamanho das pílulas</b></div>${rr('pillScale', 0.7, 2.2, 0.05, c.pillScale || 1)}</div></div>`;
    } else {
      h += `<div class="group">
        <div class="row"><div class="lbl"><b>Esconder sozinha</b><span>Some e volta quando o mouse encosta na borda</span></div>${tg('autoHide', !!c.autoHide)}</div>
        <div class="row"><div class="lbl"><b>Flutuar por cima das janelas</b><span>Apps maximizados usam a tela toda (na Barra inteira eles sempre ficam em cima dela)</span></div>${tg('__float', c.reserveSpace === false)}</div>
        <div class="row"><div class="lbl"><b>Fundo da cor do app aberto</b><span>O app termina acima da barra e a faixa atrás dela pega a cor do que está aberto (como no celular)</span></div>${tg('tintBehind', !!c.tintBehind)}</div>
        <div class="row"><div class="lbl"><b>Nome do app ao passar o mouse</b></div>${tg('showTooltips', c.showTooltips !== false)}</div>
        <div class="row"><div class="lbl"><b>Pular ao abrir um app</b></div>${tg('bounce', c.bounce !== false)}</div>
        <div class="row"><div class="lbl"><b>Separadores</b></div>${tg('showSeparators', c.showSeparators !== false)}</div>
        <div class="row"><div class="lbl"><b>Esconder a barra do Windows</b><span>Desligado, as duas barras aparecem juntas</span></div>${tg('hideWindowsTaskbar', c.hideWindowsTaskbar !== false)}</div></div>
        <div style="display:flex;gap:10px;margin:18px 0 30px"><button class="btn" data-dbact="uninstall" style="margin-left:auto">Remover a barra</button></div>`;
    }    return h;
  }
  VIEWS.dock = vDock;
  // painel da esquerda (aba "Painel"): formato, peças e o que fica no canto
  function HUB(c) {
    const hub = hubOf(c);
    const CARDS = { weather: ['🌤️', 'Clima'], reminders: ['⏰', 'Lembretes'], tasks: ['✅', 'Tarefas'], music: ['🎵', 'Música'], clock: ['🕘', 'Relógio'], calendar: ['📅', 'Calendário'], system: ['📊', 'CPU e RAM'], apps: ['🚀', 'Atalhos'] };
    const STY = [['cards', 'Cartões', '#1b1e28', '#ffffff14', 14], ['compact', 'Compacto', '#1b1e28', '#ffffff14', 10], ['tall', 'Alto', '#1b1e28', '#ffffff14', 14], ['wide', 'Largo', '#1b1e28', '#ffffff14', 14],
      ['glass', 'Vidro', '#3a4a6acc', '#ffffff22', 14], ['light', 'Claro', '#f3f4f8', '#0000000d', 14], ['minimal', 'Minimalista', '#1b1e28', 'transparent', 14], ['neon', 'Neon', '#12140f', '#A855F733', 14], ['island', 'Ilha', '#1b1e28', '#ffffff14', 24]];
    const thumb = ([k, , bg, card, r]) => { const tall = k === 'tall', wide = k === 'wide', small = k === 'compact' || k === 'island';
      const n = wide ? 4 : 3; const cells = Array.from({ length: n }, () => `<i style="display:block;height:${tall ? 16 : 11}px;border-radius:${r / 4}px;background:${card};${k === 'minimal' ? 'border-bottom:1px solid #ffffff22;' : ''}"></i>`).join('');
      return `<div style="height:64px;display:flex;align-items:flex-end;padding:6px;border-radius:10px;background:linear-gradient(135deg,#c06a3a,#3a2a4a)"><div style="width:${wide ? 82 : small ? 34 : 44}px;${tall ? 'height:56px;' : ''}padding:4px;border-radius:${r / 2}px;background:${bg};display:grid;grid-template-columns:${wide ? '1fr 1fr' : '1fr'};gap:3px;${k === 'neon' ? 'box-shadow:0 0 8px #A855F7;border:1px solid #A855F7;' : ''}">${cells}</div></div>`; };
    const chip = (k, on, i) => `<span style="display:inline-flex;align-items:center;gap:6px;padding:6px 8px 6px 10px;border-radius:999px;border:1px solid ${on ? '#A855F766' : '#ffffff1f'};background:${on ? '#A855F714' : 'transparent'};font-size:13px;margin:0 6px 8px 0;cursor:pointer" ${on ? '' : `data-dbact="hubadd" data-k="${k}"`}>${on ? `<b style="color:#A855F7;font-size:11px">${i + 1}</b>` : '<b style="opacity:.6">+</b>'}${CARDS[k][0]} ${CARDS[k][1]}${on ? `${i > 0 ? `<button class="btn" style="padding:0 6px;min-height:0;height:22px" data-dbact="hubmove" data-d="-1" data-k="${k}" title="Para cima">↑</button>` : ''}${i < hub.cards.length - 1 ? `<button class="btn" style="padding:0 6px;min-height:0;height:22px" data-dbact="hubmove" data-d="1" data-k="${k}" title="Para baixo">↓</button>` : ''}<button class="btn" style="padding:0 7px;min-height:0;height:22px" data-dbact="hubdel" data-k="${k}" title="Tirar do painel">✕</button>` : ''}</span>`;
    return `<div class="group">
      <div class="row"><div class="lbl"><b>Abrir ao passar o mouse</b><span>A pílula do canto esquerdo vira um painel com o que você montar abaixo</span></div>${tg('__hubon', !c.hubOff)}</div>
      <div class="row" style="display:block"><div class="lbl" style="margin-bottom:10px"><b>Formato</b></div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px">${STY.map((s) => { const sel = hub.style === s[0]; return `<button data-dbact="hubstyle" data-v="${s[0]}" style="padding:5px;border-radius:12px;border:1.5px solid ${sel ? '#A855F7' : '#ffffff1a'};background:${sel ? '#A855F712' : 'transparent'};color:inherit;cursor:pointer;text-align:left">${thumb(s)}<b style="display:block;font-size:12px;margin-top:5px">${s[1]}${sel ? ' ✓' : ''}</b></button>`; }).join('')}</div></div>
      <div class="row" style="display:block"><div class="lbl" style="margin-bottom:10px"><b>No painel</b><span>Na ordem de cima para baixo · ✕ tira</span></div><div>${hub.cards.map((k, i) => chip(k, true, i)).join('') || '<span style="opacity:.6;font-size:13px">Nada ainda: clique abaixo para adicionar</span>'}</div>
        <div class="lbl" style="margin:8px 0 8px"><span>Clique para adicionar</span></div><div>${Object.keys(CARDS).filter((k) => !hub.cards.includes(k)).map((k) => chip(k, false)).join('') || '<span style="opacity:.6;font-size:13px">Tudo já está no painel</span>'}</div></div>
      <div class="row"><div class="lbl"><b>Fundo do painel</b><span>Transparente deixa ver o que está atrás; Sólido fica fácil de ler</span></div>${seg('hub.bg', [['auto', 'Do formato'], ['clear', 'Transparente'], ['half', 'Meio'], ['solid', 'Sólido']], hub.bg || 'auto')}</div>
      <div class="row"><div class="lbl"><b>Fechada, mostra</b><span>O que fica no canto o tempo todo</span></div>${seg('hub.closed', [['weather', 'Clima'], ['reminder', 'Lembrete'], ['tasks', 'Tarefas'], ['music', 'Música'], ['clock', 'Relógio'], ['system', 'CPU/RAM'], ['claude', 'Uso do Claude']], hub.closed)}</div>
    </div>`;
  }
  let sub = 'visual', PINS = null;
  async function loadPins() { try { PINS = await api.dockbar('pins'); } catch (e) { PINS = []; } if (tab === 'dock' && sub === 'apps') render(true); }
  Object.assign(fmtOf, { gap: (v) => v + 'px', radius: (v) => v + 'px', pillScale: (v) => Number(v).toFixed(2).replace('.', ',') + '×' });
  document.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-dbsub]');
    if (t) { sub = t.dataset.dbsub; if (sub === 'apps') PINS = null; render(true); return; }
    const p = e.target.closest('[data-dbpin]'); if (!p) return;
    const k = p.dataset.dbpin;
    if (k === 'up' || k === 'down') PINS = await api.dockbar('pin-move', { id: p.dataset.id, d: k === 'up' ? -1 : 1 });
    else if (k === 'del') PINS = await api.dockbar('pin-del', p.dataset.id);
    else if (k === 'file') { const r = await api.dockbar('pin-file'); if (r) { PINS = r; toast('Adicionado à barra ✓'); } }
    else if (k === 'url') { const u = document.getElementById('dbUrl'), n = document.getElementById('dbUrlName'); const r = await api.dockbar('pin-url', { url: u && u.value, name: n && n.value }); if (r) { PINS = r; toast('Site adicionado ✓'); } else toast('Digite o endereço do site'); }
    render(true);
  });
  document.addEventListener('change', async (e) => {
    const col = e.target.closest('[data-dbcolor]'); if (col) { await setPatch({ [col.dataset.dbcolor]: col.value, layoutName: '' }); render(true); return; }
    const tx = e.target.closest('[data-dbtext]'); if (tx) { await setPatch({ [tx.dataset.dbtext]: tx.value.trim() }); toast('Salvo ✓'); }
  });
  function hubOf(c) {
    const h = (c && c.hub) || {};
    return { cards: Array.isArray(h.cards) ? h.cards.slice() : ['weather', 'reminders', 'music', 'tasks'], closed: h.closed || 'weather', style: h.style || 'cards', bg: h.bg || 'auto' };
  }

  async function setPatch(patch) {
    DB.cfg = Object.assign({}, DB.cfg || {}, patch);
    if (patch.pills) DB.cfg.pills = Object.assign({}, (DB.cfg && DB.cfg.pills) || {}, patch.pills);
    await api.dockbar('set', patch);
  }
  document.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-dbact]');
    if (a) {
      const act = a.dataset.dbact;
      if (act === 'install') { const r = await api.dockbar('install'); if (r && r.ok === false && !r.canceled && r.error) toast(r.error); load(); }
      else if (act === 'settings') { api.dockbar('settings'); toast('Abrindo as opções completas da barra…'); }
      else if (act === 'uninstall') { if (confirm('Remover a barra flutuante? A barra do Windows volta ao normal.')) { await api.dockbar('uninstall'); toast('Barra removida'); load(); } }
      else if (act.startsWith('hub')) {
        const hb = hubOf(cfg()), k = a.dataset.k, i = hb.cards.indexOf(k);
        if (act === 'hubstyle') hb.style = a.dataset.v;
        else if (act === 'hubadd' && i < 0) hb.cards.push(k);
        else if (act === 'hubdel' && i >= 0) hb.cards.splice(i, 1);
        else if (act === 'hubmove' && i >= 0) { const j = i + Number(a.dataset.d); if (j >= 0 && j < hb.cards.length) hb.cards.splice(j, 0, hb.cards.splice(i, 1)[0]); }
        await setPatch({ hub: hb }); render(true);
      }
      else if (act === 'preset') { const p = PRESETS[+a.dataset.i]; const v = Object.assign({}, p.v); delete v.iconSize; await setPatch(Object.assign(v, { layoutName: p.name })); render(true); }
      return;
    }
    const s = e.target.closest('[data-dbseg]');
    if (s && s.dataset.dbseg.startsWith('hub.')) { const hb = hubOf(cfg()); hb[s.dataset.dbseg.slice(4)] = s.dataset.v; await setPatch({ hub: hb }); render(true); }
    else if (s) { await setPatch({ [s.dataset.dbseg]: s.dataset.v }); render(true); }
  });
  document.addEventListener('change', async (e) => {
    const el = e.target.closest('[data-dbsw]'); if (!el) return;
    const k = el.dataset.dbsw;
    if (k === '__on') {
      if (el.checked) { const ok = await api.dockbar('start'); if (!ok) el.checked = false; else setTimeout(load, 2500); }
      else { await api.dockbar('stop'); load(); }
      return;
    }
    if (k === '__float') await setPatch({ reserveSpace: !el.checked });
    else if (k === '__hubon') await setPatch({ hubOff: !el.checked });
    else if (k.startsWith('hub.card.')) {
      const hb = hubOf(cfg()), id = k.slice(9);
      hb.cards = hb.cards.filter((x) => x !== id); if (el.checked) hb.cards.push(id);
      await setPatch({ hub: hb }); render(true);
    }
    else if (k.startsWith('pills.')) await setPatch({ pills: { [k.slice(6)]: el.checked } });
    else await setPatch({ [k]: el.checked });
  });
  document.addEventListener('input', (e) => {
    const el = e.target.closest('[data-dbr]'); if (!el) return;
    const k = el.dataset.dbr, v = Number(el.value);
    el.style.setProperty('--p', ((v - el.min) / (el.max - el.min)) * 100 + '%');
    const lab = document.querySelector(`[data-dbv="${k}"]`); if (lab) lab.textContent = fmtOf[k](v);
    clearTimeout(tmr); tmr = setTimeout(() => setPatch({ [k]: v, layoutName: '' }), 120);
  });
  window.__dockbarDebug = (o) => { if (DB) { Object.assign(DB, o); render(true); } }; // só para testes (DW_JS)
  // se o painel já desenhou a barra lateral antes deste arquivo carregar
  try { if (typeof S !== 'undefined' && S) renderNav(); } catch (e) { /* */ }
})();
