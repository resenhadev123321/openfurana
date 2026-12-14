// Otimizar PC: tela. Tudo que muda o PC pede confirmação antes.
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (b) => !b ? '0 MB' : b >= 1e9 ? (b / 1e9).toFixed(1).replace('.', ',') + ' GB' : b >= 1e6 ? Math.round(b / 1e6) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB';
let R = null, BASE = null; const DONE = { freed: 0, closed: [], startupOff: 0, power: false, trim: 0, notes: [] };
const WIN = /win/i.test(navigator.platform || navigator.userAgent); // a otimização WinUtil é só do Windows
const sel = new Set(); const busy = new Set();

function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 3800); }
function ask(title, text, yes = 'Confirmar') {
  return new Promise((res) => {
    $('#mt').textContent = title; $('#mp').textContent = text; $('#myes').textContent = yes; $('#modal').classList.add('on');
    const done = (v) => { $('#modal').classList.remove('on'); $('#myes').onclick = $('#mno').onclick = null; res(v); };
    $('#myes').onclick = () => done(true); $('#mno').onclick = () => done(false);
  });
}

// ── animação: um cartão com radar, barra, "o que estou olhando agora" e a lista de passos ──
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mmss = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function opView(title, sub, steps, icon = '🔍') {
  $('#app').innerHTML = `<div class="op"><div class="radar" id="rd"><div class="sweep"></div><div class="ico" id="rdi">${icon}</div></div><h1 id="opt">${esc(title)}</h1><div class="sub" id="ops">${esc(sub)}</div>
    <div class="timer" id="tmr">⏱ 0:00</div>
    <div class="pbar"><i id="opb"></i></div><div class="ticker" id="tk"></div>
    <div class="live" id="live"><div class="lt"><b id="lvn"></b><span id="lvt"></span></div><div class="pbar sm"><i id="lvb"></i></div><div class="ld" id="lvd"></div></div><ul class="steps">${steps.map((s, i) => `<li id="st${i}"><span class="s"></span><span>${esc(s)}</span><span class="x" id="sx${i}"></span></li>`).join('')}</ul></div>`;
  let n = steps.length, tkT = null; const T0 = Date.now();
  const tmrT = setInterval(() => { const el = $('#tmr'); if (!el) return clearInterval(tmrT); el.textContent = '⏱ ' + mmss(Date.now() - T0); }, 1000);
  return {
    // detalhe ao vivo de uma etapa longa: nome, fase, barra própria e texto (MB, %)
    live(on, name, right, pct, text) { const el = $('#live'); if (!el) return; el.classList.toggle('on', !!on); if (!on) return; $('#lvn').textContent = name || ''; $('#lvt').textContent = right || ''; const b = $('#lvb'); b.classList.toggle('ind', pct == null); b.style.width = pct == null ? '' : pct + '%'; $('#lvd').textContent = text || ''; },
    step(i, state, extra) { const li = $('#st' + i); if (!li) return; li.className = state; const s = li.querySelector('.s'); s.textContent = state === 'ok' ? '✓' : state === 'skip' ? '–' : ''; if (extra != null) $('#sx' + i).textContent = extra; $('#opb').style.width = Math.round(((i + (state === 'run' ? 0.4 : 1)) / n) * 100) + '%'; },
    icon(e) { const el = $('#rdi'); if (el) { el.textContent = e; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; } },
    ticker(lines) { clearInterval(tkT); let k = 0; const el = $('#tk'); if (!el || !lines || !lines.length) { if (el) el.textContent = ''; return; } el.textContent = lines[0]; tkT = setInterval(() => { k = (k + 1) % lines.length; el.textContent = lines[k]; }, 420); },
    done(title, sub) { clearInterval(tkT); clearInterval(tmrT); this.live(false); const tm = $('#tmr'); if (tm) tm.textContent = '⏱ Levou ' + mmss(Date.now() - T0); $('#tk').textContent = ''; $('#opb').style.width = '100%'; $('#rd').classList.add('done'); this.icon('✅'); $('#opt').textContent = title; $('#ops').textContent = sub || ''; },
    stop() { clearInterval(tkT); clearInterval(tmrT); },
  };
}
const TK = {
  mem: ['Lendo a memória RAM…', 'Contando o que cada programa usa…', 'Somando memória livre e em uso…'],
  cpu: ['Medindo o uso do processador…', 'Vendo a temperatura…', 'Conferindo há quanto tempo o PC está ligado…'],
  procs: ['Listando programas abertos…', 'Abrindo a lista de processos…', 'Separando o que é do sistema…', 'Procurando o que está pesando…'],
  startup: ['HKCU\\…\\CurrentVersion\\Run', 'HKLM\\…\\CurrentVersion\\Run', 'Pasta Inicializar do menu Iniciar', 'Conferindo o que abre com o Windows…'],
  junk: ['%TEMP%', 'C:\\Windows\\Temp', 'Cache do Chrome / Edge', 'C:\\Windows\\SoftwareDistribution\\Download', 'Lixeira', 'Relatórios de erro do Windows', 'Miniaturas (thumbcache)', 'Medindo o tamanho de cada pasta…'],
  power: ['Lendo o plano de energia (powercfg)…', 'Conferindo atualizações pendentes…', 'Calculando a nota de saúde…'],
};

async function scan() {
  const steps = ['Memória RAM', 'Processador e temperatura', 'Programas abertos', 'Programas que abrem com o Windows', 'Arquivos temporários e lixo', 'Energia e atualizações'];
  const keys = ['mem', 'cpu', 'procs', 'startup', 'junk', 'power'], icons = ['🧠', '⚙️', '🔥', '🚀', '🗑️', '🔋'];
  const v = opView('Verificando o seu PC…', 'Pode levar até 1 minuto. Eu só olho, não mudo nada.', steps);
  let fin = false; const p = api.pcopt('scan').finally(() => { fin = true; });
  // os passos andam enquanto a verificação de verdade roda; o último só fecha quando ela termina
  for (let i = 0; i < steps.length; i++) {
    v.step(i, 'run'); v.icon(icons[i]); v.ticker(TK[keys[i]]);
    const t0 = Date.now(); while (!fin && Date.now() - t0 < (i === steps.length - 1 ? 1e9 : 1600 + i * 700)) await sleep(120);
    if (fin) await sleep(260);
    v.step(i, 'ok');
  }
  const r = await p; v.stop();
  if (!r || r.error) { $('#app').innerHTML = '<div class="loading">Não consegui verificar agora. <button class="btn" data-a="scan">Tentar de novo</button></div>'; return; }
  v.done('Verificação pronta!', `Nota de saúde: ${r.score}`); await sleep(700);
  aplicar(r, true);
}
function aplicar(r, escolher) {
  R = r; if (!BASE) BASE = { mem: r.memPct, disk: r.disk ? r.disk.free : 0, startup: r.startup.filter((s) => s.on).length };
  sel.clear(); for (const c of r.cats) if (c.on && (c.bytes > 0 || c.denied)) sel.add(c.id);
  if (escolher) escolha(); else render();
}
// depois de verificar: resumo do que achei + escolha entre automático e manual
function escolha() {
  const r = R, lixo = r.cats.filter((c) => sel.has(c.id)).reduce((a, c) => a + (c.bytes || 0), 0);
  const col = r.score >= 80 ? '#A855F7' : r.score >= 55 ? '#FFB03A' : '#ff6b5b';
  const pesados = (r.heavy || []).length, ini = (r.startup || []).filter((s) => s.on).length;
  const it = [
    ['🗑️', 'Lixo para limpar', lixo ? fmt(lixo) : 'nada'],
    ['🧠', 'Memória em uso', r.memPct + '%'],
    ['🔥', 'Programas pesados abertos', String(pesados)],
    ['🚀', 'Abrem com o Windows', String(ini)],
    ['🔋', 'Energia', r.power ? r.power.name : '?'],
  ];
  const opc = [
    ['all', '⚡', 'Básica', 'Limpa o lixo e libera a memória', 'c1', '1 min'],
    ['full', '🚀', 'Completa', 'Básica + atualiza drivers e o Windows', 'c2', '3–5 min'],
    ['max', '🔥', 'Pro Max', 'Completa + Windows no modo máximo para jogos', 'c3', '5 min'],
    ...(WIN ? [['winutil', '🛡️', 'Profunda', 'Tira propagandas e rastreamento e faz faxina pesada no disco', 'c4', '5–10 min']] : []),
  ];
  $('#app').innerHTML = `<div class="op pick"><div class="pickhead"><div class="ring sm">${ring(r.score).replace(/^<div class="ring">|<\/div>$/g, '')}</div>
    <div><h1>${r.score >= 80 ? 'Seu PC está bem 💚' : r.score >= 55 ? 'Dá para deixar mais rápido ⚡' : 'Seu PC precisa de uma geral 🧹'}</h1>
    <div class="sub">${r.issues.length ? r.issues.length + ' coisa(s) para melhorar' : 'Nada sério encontrado.'}</div></div></div>
    <div class="chipsf">${it.map(([i, l, v]) => `<div><span>${i}</span><b>${esc(v)}</b><small>${esc(l)}</small></div>`).join('')}</div>
    <div class="pickt">Escolha a otimização</div>
    <div class="opts">${opc.map(([a, ic, t, d, c, tm]) => `<button class="opt ${c}" data-a="${a}"><span class="oi">${ic}</span><span class="ot"><b>${t}</b><small>${d}</small></span><span class="om">${tm}</span></button>`).join('')}</div>
    <button class="manual" data-a="manual">🛠️ Prefiro escolher item por item ›</button></div>`;
  void col;
}

// ── relatório no fim da limpeza: verifica de novo de verdade e mostra o antes → depois ──
const antes = () => ({ score: R.score, disk: R.disk ? R.disk.free : 0, mem: R.memPct });
let NEXT = null;
async function conferir(v, i) {
  v.step(i, 'run'); v.icon('🔍'); v.ticker(['Medindo o espaço livre…', 'Lendo a memória…', 'Calculando a nova nota…', 'Conferindo o que sobrou…']);
  const r = await api.pcopt('scan').catch(() => null); v.step(i, 'ok'); return r && !r.error ? r : null;
}
function relatorio(v, title, a, d, rows, notes) {
  NEXT = d; v.done(title, '');
  const kpi = (lab, x, y, fmtF, melhorSeMaior) => `<div class="kpi"><small>${lab}</small><b>${fmtF(x)}</b>${y != null ? ` → <b class="${(melhorSeMaior ? y > x : y < x) ? 'up' : ''}">${fmtF(y)}</b>` : ''}</div>`;
  const pct = (n) => n + '%';
  const html = `<div class="rep"><h3>📋 Relatório</h3><div class="kpis">
    ${kpi('Nota de saúde', a.score, d ? d.score : null, String, true)}
    ${a.disk ? kpi('Espaço livre no C:', a.disk, d && d.disk ? d.disk.free : null, fmt, true) : ''}
    ${kpi('Memória em uso', a.mem, d ? d.memPct : null, pct, false)}</div>
    <ul>${rows.map(([l, val]) => `<li><span>${esc(l)}</span><span${/^não/.test(val) ? ' style="color:var(--mut)"' : ''}>${esc(val)}</span></li>`).join('') || '<li><span>Nada para limpar</span><span>—</span></li>'}</ul>
    ${notes && notes.length ? `<div class="notes">${[...new Set(notes)].map(esc).join('<br>')}</div>` : ''}
    <div class="act"><button class="btn pri big" data-a="verpc">Ver meu PC</button></div></div>`;
  const op = document.querySelector('.op'); if (op) op.insertAdjacentHTML('beforeend', html);
  const ul = document.querySelector('.op .steps'); if (ul) ul.style.display = 'none';
}

function ring(sc) {
  const c = 2 * Math.PI * 50, col = sc >= 80 ? '#A855F7' : sc >= 55 ? '#FFB03A' : '#ff6b5b';
  return `<div class="ring"><svg width="118" height="118" viewBox="0 0 118 118"><circle cx="59" cy="59" r="50" stroke="rgba(255,255,255,.08)" stroke-width="10" fill="none"/><circle cx="59" cy="59" r="50" stroke="${col}" stroke-width="10" fill="none" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - sc / 100)}"/></svg><b>${sc}</b><small>saúde</small></div>`;
}
function resultBox() {
  const L = [];
  if (DONE.freed) L.push(`liberou <b>${fmt(DONE.freed)}</b> de espaço`);
  if (R && BASE && R.memPct < BASE.mem) L.push(`memória de <b>${BASE.mem}%</b> para <b>${R.memPct}%</b>`);
  if (DONE.startupOff) L.push(`inicialização com <b>${DONE.startupOff}</b> programa(s) a menos`);
  if (DONE.closed.length) L.push(`fechou ${DONE.closed.map(esc).join(', ')}`);
  if (DONE.power) L.push('plano de energia em <b>Alto desempenho</b>');
  if (!L.length && !DONE.notes.length) return '<div class="result"></div>';
  return `<div class="result on">✅ Antes → depois: ${L.join(' · ') || 'nada mudou ainda'}${DONE.notes.length ? `<ul>${[...new Set(DONE.notes)].map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}</div>`;
}

function render() {
  const r = R; const up = r.up >= 48 ? Math.round(r.up / 24) + ' dias' : r.up + ' h';
  const selBytes = r.cats.filter((c) => sel.has(c.id)).reduce((a, c) => a + (c.bytes || 0), 0);
  const memCls = (m) => m > 1e9 ? 'b' : m > 4e8 ? 'w' : '';
  const startupOn = r.startup.filter((s) => s.on).length;
  const pw = r.power ? r.power.name : '?'; const isHigh = /alto|high|máximo|ultimate/i.test(pw);
  $('#app').innerHTML = `
  <div class="hero">${ring(r.score)}<div style="flex:1"><h1>${r.score >= 80 ? 'Seu PC está bem 💚' : r.score >= 55 ? 'Dá para deixar mais rápido ⚡' : 'Seu PC precisa de uma geral 🧹'}</h1>
    <div class="sub">${r.issues.length ? r.issues.length + ' coisa(s) para melhorar' : 'Nada sério encontrado.'}</div>
    <div class="stats"><span class="stat">🧠 Memória <b>${r.memPct}%</b> (${fmt(r.memUsed)} de ${fmt(r.memTotal)})</span>${r.cpu != null ? `<span class="stat">⚙️ Processador <b>${r.cpu}%</b></span>` : ''}${r.disk ? `<span class="stat">💽 Disco C: <b>${fmt(r.disk.free)}</b> livres de ${fmt(r.disk.total)}</span>` : ''}<span class="stat">⏱️ Ligado há <b>${up}</b></span>${r.temp ? `<span class="stat">🌡️ <b>${r.temp} °C</b></span>` : ''}<span class="stat">🔋 Energia: <b>${esc(pw)}</b></span></div></div>
    <div style="display:flex;flex-direction:column;gap:8px;align-items:stretch"><button class="btn pri big" data-a="all" title="Limpa o lixo, libera a memória e deixa a energia no máximo, mostrando cada passo">⚡ Otimizar tudo</button><button class="btn" data-a="scan" title="Verificar de novo">↻ Verificar de novo</button></div></div>
  ${resultBox()}
  ${r.issues.length ? `<h2>⚠️ O que encontrei</h2><div class="card issues">${r.issues.map((i) => `<div class="row sev-${i.sev}"><div class="ic">${i.icon}</div><div class="t"><b>${esc(i.title)}</b><span>${esc(i.text)}</span></div>${i.go ? `<button class="btn sm" data-go="${i.go}">Resolver</button>` : ''}</div>`).join('')}</div>` : ''}

  <h2 id="s-clean">🧹 Limpeza<span class="r"><button class="btn pri" data-a="clean" ${!sel.size || busy.has('clean') ? 'disabled' : ''}>${busy.has('clean') ? 'Limpando…' : `Limpar selecionados${selBytes ? ' (' + fmt(selBytes) + ')' : ''}`}</button></span></h2>
  <div class="card">${r.cats.map((c) => `<label class="row"><input type="checkbox" data-cat="${c.id}" ${sel.has(c.id) ? 'checked' : ''}><div class="ic">${c.icon}</div><div class="t"><b>${esc(c.name)}${c.admin ? '<span class="tag adm">pede permissão</span>' : ''}</b><span>${esc(c.desc)}</span></div><div class="v">${c.denied && !c.bytes ? '<span class="muted" title="Só dá para medir com permissão de administrador">?</span>' : fmt(c.bytes)}</div></label>`).join('')}</div>
  <div class="muted" style="font-size:12px;margin-top:6px">Nunca apago seus documentos, fotos, senhas ou histórico. Arquivos em uso ficam. Itens com "pede permissão" mostram a janela do Windows pedindo autorização.</div>

  <h2 id="s-procs">🔥 O que está pesando agora<span class="r"><button class="btn sm" data-a="trim" ${busy.has('trim') ? 'disabled' : ''}>${busy.has('trim') ? 'Liberando…' : '🧠 Liberar memória'}</button></span></h2>
  <div class="card">${r.heavy.map((h) => `<div class="row"><div class="ic">${h.icon ? `<img src="${h.icon}">` : '🪟'}</div><div class="t"><b>${esc(h.label)}${h.count > 1 ? `<span class="tag">${h.count} processos</span>` : ''}${!h.win ? '<span class="tag">em segundo plano</span>' : ''}</b><span>Processador ${h.cpu}%</span></div><div class="v ${memCls(h.mem)}">${fmt(h.mem)}</div>${DONE.closed.includes(h.label) ? '<span class="muted">fechado ✓</span>' : `<button class="btn sm red" data-kill="${esc(h.name)}" data-label="${esc(h.label)}" ${busy.has('k' + h.name) ? 'disabled' : ''}>${busy.has('k' + h.name) ? '…' : 'Fechar'}</button>`}</div>`).join('') || '<div class="row muted">Nada pesado aberto.</div>'}</div>
  <div class="muted" style="font-size:12px;margin-top:6px">Programas do sistema não aparecem aqui (não dá para fechar). "Fechar" pede para o programa fechar normalmente — se tiver algo sem salvar, ele mesmo pergunta.</div>

  <h2 id="s-startup">🚀 Programas que abrem com o Windows <span class="muted" style="font-weight:500;font-size:13px">${startupOn} ligado(s)</span><span class="r"><button class="btn sm" data-set="startup">Abrir no Windows</button></span></h2>
  <div class="card">${r.startup.map((s, i) => `<div class="row"><div class="ic">${s.icon ? `<img src="${s.icon}">` : '🚀'}</div><div class="t"><b>${esc(s.label)}${s.hive === 'HKLM' ? '<span class="tag adm">pede permissão</span>' : ''}${s.kobi ? '<span class="tag">Furana</span>' : ''}</b><span title="${esc(s.cmd)}">${s.mem ? 'Usando ' + fmt(s.mem) + ' agora' : 'Não está aberto agora'}</span></div><button class="sw ${s.on ? 'on' : ''}" data-st="${i}" ${busy.has('s' + i) ? 'disabled' : ''} title="${s.on ? 'Abre com o Windows' : 'Desativado'}"></button></div>`).join('') || '<div class="row muted">Nenhum.</div>'}</div>

  <h2 id="s-perf">⚡ Desempenho</h2>
  <div class="grid2">
    <div class="tile"><h3>🔋 Plano de energia: ${esc(pw)}</h3><p>${isHigh ? 'Já está no máximo. Gasta mais energia (no notebook a bateria dura menos).' : '"Alto desempenho" deixa o processador sempre pronto. Mais rápido, gasta um pouco mais de energia.'}</p>
      ${isHigh ? (r.mem0 && r.mem0.powerPrev ? `<button class="btn" data-a="powerundo">Voltar para "${esc(r.mem0.powerPrev.name)}"</button>` : '<span class="muted">✓ Ativo</span>') : `<button class="btn pri" data-a="power" ${busy.has('power') ? 'disabled' : ''}>Ativar Alto desempenho</button>`}</div>
    <div class="tile"><h3>🔄 Reiniciar ${r.reboot ? '<span class="tag adm">o Windows está pedindo</span>' : ''}</h3><p>${r.reboot ? 'Tem atualização do Windows que só termina reiniciando.' : r.up >= 72 ? `Ligado há ${up}. Reiniciar limpa a memória e deixa tudo mais rápido.` : `Ligado há ${up}. Reiniciar só ajuda se o PC estiver estranho.`}</p>
      <button class="btn${r.reboot || r.up >= 72 ? ' pri' : ''}" data-a="restart">Reiniciar agora</button> <button class="btn" data-set="update">Windows Update</button></div>
    <div class="tile"><h3>🔥 Pro Max ${r.mem0 && r.mem0.proMax ? '<span class="tag">ativo</span>' : ''}</h3><p>${r.mem0 && r.mem0.proMax ? 'Os ajustes Pro Max estão ligados. Se algo ficar estranho, dá para voltar tudo como era.' : 'Deixa o Windows no máximo: desempenho máximo, sem animações, modo de jogo e prioridade para jogos e rede.'}</p>
      ${r.mem0 && r.mem0.proMax ? '<button class="btn" data-a="maxundo">Desfazer Pro Max</button>' : '<button class="btn pri" data-a="max">Ativar Pro Max</button>'}</div>
    ${WIN ? `<div class="tile"><h3>🛡️ Otimização Profunda ${r.mem0 && r.mem0.winutil ? `<span class="tag">feita em ${new Date(r.mem0.winutil.at).toLocaleDateString('pt-BR')}</span>` : ''}</h3><p>Apaga arquivos inúteis, tira propagandas e rastreamento e deixa o Windows mais leve. Cria um ponto de restauração antes.</p>
      <button class="btn pri" data-a="winutil">${r.mem0 && r.mem0.winutil ? 'Fazer de novo' : 'Fazer a Otimização Profunda'}</button></div>` : ''}
  </div>
  <div class="muted" style="font-size:12px;margin:18px 0 0">Verificação feita em ${(r.ms / 1000).toFixed(0)} s.</div>`;
}

// ── "Otimizar tudo": pede confirmação uma vez, depois faz cada passo mostrando na tela o que está fazendo ──
const RUNTIME = /^Microsoft\.(VCRedist|DotNet|DirectX|WindowsAppRuntime|UI\.Xaml|VCLibs|EdgeWebView2Runtime)/i;
const PROMAX_LISTA = ['Plano de energia "Desempenho máximo" (processador sempre no máximo, USB e PCI sem economia de energia)', 'Desliga a economia de energia automática', 'Janelas sem animação (abrir, minimizar, menus, transparência)', 'Modo de jogo ligado e gravação em segundo plano do Xbox desligada', 'Menus abrem na hora e os programas do início abrem sem espera', 'Desliga dicas e sugestões do Windows', 'Prioridade para jogos e rede sem limite', 'Agendamento de GPU por hardware (vale depois de reiniciar)'];
async function otimizarTudo(modo) {
  if (!R) return;
  const completa = modo === true || modo === 'full' || modo === 'max', max = modo === 'max';
  const cats = R.cats.filter((c) => sel.has(c.id)); const user = cats.filter((c) => !c.admin), adm = cats.filter((c) => c.admin);
  const pw = R.power ? R.power.name : ''; const needPower = !/alto|high|máximo|ultimate/i.test(pw);
  const tot = cats.reduce((x, c) => x + (c.bytes || 0), 0);
  const plano = [...cats.map((c) => '• Limpar ' + c.name), '• Liberar memória', ...(needPower && !max ? ['• Plano de energia em Alto desempenho'] : []), ...(completa ? ['• Atualizar os drivers (pelo Windows Update)', '• Atualizar componentes do Windows (Visual C++, .NET, DirectX)','• Limpar o cache de internet (DNS)'] : []), ...(max ? PROMAX_LISTA.map((x) => '• ' + x) : [])];
  if (!(await ask(max ? '🔥 Otimização Pro Max?' : completa ? 'Otimização completa?' : 'Otimização básica?', `Vou fazer isto, um passo de cada vez:\n${plano.join('\n')}${tot ? `\n\nEspaço a liberar: cerca de ${fmt(tot)}.` : ''}${adm.length || max ? '\n\nO Windows vai pedir permissão para as pastas e ajustes do sistema.' : ''}${sel.has('recycle') ? '\nA lixeira será esvaziada de vez.' : ''}${completa ? '\n\nAtualizar drivers pode levar alguns minutos e a tela pode piscar. Seus programas não são mexidos.' : ''}${max ? '\n\nNo notebook a bateria dura menos com o Pro Max. Dá para desfazer tudo depois em Desempenho → Desfazer Pro Max.' : ''}\n\nNão mexo nos seus arquivos nem na inicialização.`, 'Otimizar'))) return;
  const steps = [...user.map((c) => 'Limpando ' + c.name), ...(adm.length ? ['Limpando pastas do sistema (' + adm.map((c) => c.name).join(', ') + ')'] : []), 'Liberando memória', ...(needPower && !max ? ['Ativando Alto desempenho'] : []), ...(completa ? ['Procurando drivers e componentes novos', 'Atualizando drivers e componentes do Windows', 'Limpando o cache de internet (DNS)'] : []), ...(max ? ['Ajustes Pro Max no Windows'] : []), 'Conferindo o resultado'];
  const v = opView(max ? '🔥 Otimização Pro Max…' : completa ? 'Otimização completa…' : 'Otimizando o seu PC…', 'Pode continuar usando o PC. Eu aviso quando acabar.', steps, '🧹');
  const mem0 = R.memPct, A = antes(), rows = [], notes = []; let freed = 0, i = 0;
  const limpar = async (list, label) => {
    v.step(i, 'run'); v.icon('🗑️'); v.ticker([...list.map((c) => 'Abrindo ' + c.name + '…'), ...list.map((c) => c.desc), 'Apagando arquivos que ninguém está usando…', 'Pulando arquivos em uso…'].filter(Boolean));
    const t0 = Date.now(); const r = await api.pcopt('clean', list.map((c) => c.id)); await sleep(Math.max(0, 900 - (Date.now() - t0)));
    const b = (r && r.bytes) || 0; freed += b; if (r && r.notes) { DONE.notes.push(...r.notes); notes.push(...r.notes); }
    rows.push([list.map((c) => c.name).join(', '), b ? fmt(b) : 'limpo']);
    v.step(i, 'ok', b ? fmt(b) : label || 'limpo'); i++;
  };
  for (const c of user) await limpar([c]);
  if (adm.length) await limpar(adm);
  v.step(i, 'run'); v.icon('🧠'); v.ticker(['Pedindo para cada programa devolver memória que não usa…', 'Arrumando a memória em espera…', 'Medindo de novo…']);
  { const t0 = Date.now(); const r = await api.pcopt('trim'); await sleep(Math.max(0, 1200 - (Date.now() - t0))); if (r) R.memPct = r.after; v.step(i, 'ok', r ? `${r.before}% → ${r.after}%` : ''); if (r) rows.push(['Memória liberada', `${r.before}% → ${r.after}%`]); i++; }
  if (needPower && !max) {
    v.step(i, 'run'); v.icon('⚡'); v.ticker(['powercfg /list', 'Escolhendo "Alto desempenho"…', 'Aplicando…']);
    const t0 = Date.now(); const r = await api.pcopt('power', 'high'); await sleep(Math.max(0, 900 - (Date.now() - t0)));
    if (r && r.ok) { DONE.power = true; R.power = r.now; R.mem0 = { ...(R.mem0 || {}), powerPrev: (R.mem0 && R.mem0.powerPrev) || r.prev }; v.step(i, 'ok', 'ativado'); rows.push(['Energia', 'Alto desempenho']); } else v.step(i, 'skip', 'não deu');
    i++;
  }
  if (completa) {
    // só o que deixa o PC melhor: componentes do Windows (Visual C++, .NET, DirectX, WebView2) e drivers. Os seus programas ficam como estão
    v.step(i, 'run'); v.icon('📦'); v.ticker(['Procurando drivers novos no Windows Update…', 'Conferindo Visual C++, .NET, DirectX…', 'Comparando versões…']);
    const [L0, DL] = await Promise.all([api.pcopt('upgrades').catch(() => null), api.pcopt('drivers').catch(() => null)]);
    const L = (L0 || []).filter((p) => RUNTIME.test(p.id));
    const nD = DL ? DL.length : 0;
    v.step(i, 'ok', L.length + nD ? `${L.length + nD} atualização(ões)` : 'tudo em dia'); i++;
    v.step(i, 'run'); v.icon('🧩');
    if (L.length || nD) {
      // uma permissão do Windows só, para componentes e drivers juntos
      v.ticker([...L.map((p) => `${p.name}: ${p.cur} → ${p.avail}`), ...(DL || []), 'O Windows vai pedir permissão uma vez…', 'Baixando e instalando…']);
      v.ticker(null); v.live(true, 'Esperando a permissão do Windows…', '', null, 'Clique em "Sim" na janela do Windows para continuar');
      const pT = setInterval(async () => {
        const g = await api.pcopt('progress').catch(() => null); if (!g) return;
        if (g.ph === 'procurando') { v.live(true, 'Procurando drivers no Windows Update…', '', null, 'Isso pode levar 1 ou 2 minutos'); return; }
        if (g.ph === 'fim' || !g.n) return;
        $('#sx' + i).textContent = `${g.k}/${g.n}`;
        const el = mmss(Date.now() - g.t), name = g.name || '';
        if (g.ph === 'baixando') {
          if (g.pct != null) v.live(true, name, `${g.k} de ${g.n}`, g.pct, `⬇️ Baixando ${fmt(g.got)} de ${fmt(g.size)} (${g.pct}%) · ${el}`);
          else v.live(true, name, `${g.k} de ${g.n}`, null, `⬇️ Baixando${g.got ? ' ' + fmt(g.got) : ''}${g.size ? ' de ' + fmt(g.size) : ''} · ${el}`);
        } else v.live(true, name, `${g.k} de ${g.n}`, null, `⚙️ Instalando… · ${el}`);
      }, 700);
      const r = await api.pcopt('driversInstall', L.map((p) => ({ id: p.id, name: p.name }))).catch(() => null);
      clearInterval(pT); v.live(false);
      if (r && r.ok) {
        const comps = (r.comps || []).map((c) => ({ ...c, p: L.find((x) => x.id === c.id) }));
        for (const c of comps) rows.push([c.p ? `${c.p.name} ${c.p.cur} → ${c.p.avail}` : c.id, c.ok ? 'atualizado ✓' : 'não deu']);
        for (const x of r.items) rows.push([x.name, x.ok ? 'atualizado ✓' : 'não deu']);
        const tot = comps.length + r.items.length, ok = comps.filter((c) => c.ok).length + r.items.filter((x) => x.ok).length;
        v.step(i, 'ok', `${ok} de ${tot}`); if (r.reboot) notes.push('Reinicie o PC para terminar de instalar os drivers.');
      } else { v.step(i, 'skip', r && r.denied ? 'sem permissão' : 'não deu'); rows.push(['Drivers e componentes', r && r.denied ? 'não deu (sem permissão)' : 'não deu']); }
    } else { v.step(i, 'skip', 'tudo em dia'); rows.push(['Drivers e componentes do Windows', 'todos em dia ✓']); }
    i++;
    v.step(i, 'run'); v.icon('🌐'); v.ticker(['ipconfig /flushdns', 'Limpando endereços de sites guardados…']);
    { const t0 = Date.now(); const r = await api.pcopt('dns').catch(() => null); await sleep(Math.max(0, 800 - (Date.now() - t0))); v.step(i, r && r.ok ? 'ok' : 'skip', r && r.ok ? 'limpo' : 'não deu'); if (r && r.ok) rows.push(['Cache de internet (DNS)', 'limpo']); }
    i++;
  }
  if (max) {
    v.step(i, 'run'); v.icon('🔥'); v.ticker(['powercfg -duplicatescheme (Desempenho máximo)…', 'Processador mínimo 100%…', 'Desligando economia do USB e do PCI Express…', 'Tirando as animações das janelas…', 'Ligando o Modo de jogo…', 'Desligando a gravação do Xbox em segundo plano…', 'MenuShowDelay = 0…', 'Prioridade de jogos: alta…', 'Rede sem limite (NetworkThrottlingIndex)…', 'Agendamento de GPU por hardware…']);
    const t0 = Date.now(); const r = await api.pcopt('promax').catch(() => null); await sleep(Math.max(0, 2500 - (Date.now() - t0)));
    if (r && r.ok) {
      DONE.power = true; if (r.power && r.power.ok) R.power = r.power.now;
      v.step(i, 'ok', r.adminDenied ? 'parte' : 'feito');
      rows.push(['Energia', r.power && r.power.ok ? (r.power.now && r.power.now.name) || 'Desempenho máximo' : 'não deu']);
      rows.push(['Animações das janelas', 'desligadas']); rows.push(['Modo de jogo', 'ligado']); rows.push(['Gravação do Xbox em segundo plano', 'desligada']); rows.push(['Menus e início do Windows', 'sem espera']);
      rows.push(['Prioridade para jogos, rede e GPU', r.adminDenied ? 'não deu (sem permissão)' : 'ligado']);
      notes.push('Reinicie o PC para todos os ajustes Pro Max valerem.');
    } else { v.step(i, 'skip', 'não deu'); rows.push(['Ajustes Pro Max', 'não deu']); }
    i++;
  }
  const D = await conferir(v, i);
  if (D && R.mem0) D.mem0 = R.mem0;
  DONE.freed += freed;
  relatorio(v, max ? 'Pro Max ativado! 🔥' : 'Pronto! Seu PC está mais leve 🚀', A, D, [['Total liberado', fmt(freed)], ...rows], notes);
}

document.addEventListener('change', (e) => { const c = e.target.closest('[data-cat]'); if (!c) return; if (c.checked) sel.add(c.dataset.cat); else sel.delete(c.dataset.cat); render(); });
document.addEventListener('click', async (e) => {
  const go = e.target.closest('[data-go]'); if (go) { const el = document.getElementById('s-' + go.dataset.go); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  const st = e.target.closest('[data-set]'); if (st) { api.pcopt('settings', st.dataset.set); return; }
  const k = e.target.closest('[data-kill]');
  if (k) {
    const name = k.dataset.kill, label = k.dataset.label;
    if (!(await ask(`Fechar ${label}?`, `Vou pedir para o ${label} fechar. Se tiver algo sem salvar, ele mesmo pergunta.`, 'Fechar'))) return;
    busy.add('k' + name); render();
    let r = await api.pcopt('kill', { name });
    if (!(r && r.ok) && await ask(`${label} não quis fechar`, `Forçar fecha na hora. O que não foi salvo nele se perde.`, 'Forçar')) r = await api.pcopt('kill', { name, force: true });
    busy.delete('k' + name); if (r && r.ok) { DONE.closed.push(label); toast(`${label} fechado ✓`); const m = await api.pcopt('mem'); if (m) R.memPct = m.memPct; } render(); return;
  }
  const sw = e.target.closest('[data-st]');
  if (sw) {
    const i = Number(sw.dataset.st), it = R.startup[i]; const on = !it.on;
    if (!on && !(await ask(`Não abrir ${it.label} com o Windows?`, `Ele continua instalado e você abre quando quiser. Dá para ligar de novo aqui.${it.kobi ? '\n\nAtenção: este é o Furana — sem isso ele não abre sozinho quando você liga o PC.' : ''}`, 'Desativar'))) return;
    busy.add('s' + i); render();
    const r = await api.pcopt('startup', { item: { name: it.name, hive: it.hive, sub: it.sub }, on });
    busy.delete('s' + i);
    if (r && r.ok) { it.on = on; DONE.startupOff += on ? -1 : 1; if (DONE.startupOff < 0) DONE.startupOff = 0; toast(on ? `${it.label} volta a abrir com o Windows` : `${it.label} não abre mais com o Windows ✓`); }
    else toast(r && r.denied ? 'Sem a permissão do Windows, não mudei' : 'Não consegui mudar esse item');
    render(); return;
  }
  const a = e.target.closest('[data-a]'); if (!a) return;
  const act = a.dataset.a;
  if (act === 'scan') { scan(); return; }
  if (act === 'all') { otimizarTudo('basic'); return; }
  if (act === 'full') { otimizarTudo('full'); return; }
  if (act === 'max') { otimizarTudo('max'); return; }
  if (act === 'winutil') { wuAviso(a.closest('.tile') ? 'manual' : 'escolha'); return; }
  if (act === 'wuvoltar') { if (!R) scan(); else if (wuDe === 'manual') render(); else escolha(); return; }
  if (act === 'wugo') { wuRodar(false); return; }
  if (act === 'maxundo') {
    if (!(await ask('Desfazer o Pro Max?', 'Volto todos os ajustes do Windows para como estavam antes (energia, animações, modo de jogo, prioridades). O Windows pode pedir permissão.', 'Desfazer'))) return;
    const r = await api.pcopt('promaxundo'); if (r && r.ok) { if (R.mem0) R.mem0.proMax = null; toast(r.adminDenied ? 'Desfiz quase tudo (faltou a parte que pede permissão)' : 'Pro Max desfeito ✓ Reinicie para voltar 100%'); } else toast('Não consegui desfazer agora');
    scan(); return;
  }
  if (act === 'clean') {
    const C = R.cats.filter((c) => sel.has(c.id)); const adm = C.some((c) => c.admin);
    const tot = C.reduce((x, c) => x + (c.bytes || 0), 0);
    if (!(await ask(`Limpar ${tot ? fmt(tot) : 'o lixo selecionado'}?`, `${C.map((c) => '• ' + c.name).join('\n')}${adm ? '\n\nO Windows vai pedir permissão para as pastas do sistema.' : ''}${sel.has('recycle') ? '\n\nA lixeira será esvaziada de vez.' : ''}`, 'Limpar'))) return;
    // mesma animação do "Otimizar tudo": uma pasta por vez, mostrando o que está abrindo e quanto saiu
    const user = C.filter((c) => !c.admin), admL = C.filter((c) => c.admin);
    const steps = [...user.map((c) => 'Limpando ' + c.name), ...(admL.length ? ['Limpando pastas do sistema (' + admL.map((c) => c.name).join(', ') + ')'] : []), 'Conferindo o resultado'];
    const v = opView('Limpando o seu PC…', 'Pode continuar usando o PC. Eu aviso quando acabar.', steps, '🧹');
    const A = antes(), rows = [], notes = []; let freed = 0, i = 0;
    for (const list of [...user.map((c) => [c]), ...(admL.length ? [admL] : [])]) {
      v.step(i, 'run'); v.icon('🗑️'); v.ticker([...list.map((c) => 'Abrindo ' + c.name + '…'), ...list.map((c) => c.desc), 'Apagando arquivos que ninguém está usando…', 'Pulando arquivos em uso…'].filter(Boolean));
      const t0 = Date.now(); const r = await api.pcopt('clean', list.map((c) => c.id)); await sleep(Math.max(0, 900 - (Date.now() - t0)));
      const b = (r && r.bytes) || 0; freed += b; if (r && r.notes) { DONE.notes.push(...r.notes); notes.push(...r.notes); }
      rows.push([list.map((c) => c.name).join(', '), b ? fmt(b) : 'limpo']);
      v.step(i, 'ok', b ? fmt(b) : 'limpo'); i++;
    }
    const D = await conferir(v, i);
    if (D && R.mem0) D.mem0 = R.mem0;
    DONE.freed += freed;
    relatorio(v, freed ? 'Limpeza pronta! 🎉' : 'Já estava limpo', A, D, [['Total liberado', fmt(freed)], ...rows], notes);
    return;
  }
  if (act === 'manual') { render(); return; }
  if (act === 'verpc') { if (NEXT) { const n = NEXT; NEXT = null; aplicar(n); } else scan(); return; }
  if (act === 'trim') {
    const v = opView('Liberando memória…', 'Pedindo para os programas devolverem o que não estão usando.', ['Liberando memória', 'Medindo de novo'], '🧠');
    v.step(0, 'run'); v.ticker(['Pedindo para cada programa devolver memória que não usa…', 'Arrumando a memória em espera…']);
    const t0 = Date.now(); const r = await api.pcopt('trim'); await sleep(Math.max(0, 1400 - (Date.now() - t0)));
    v.step(0, 'ok', r ? `${r.before}% → ${r.after}%` : ''); v.step(1, 'run'); v.ticker(['Lendo a memória…']); await sleep(600); v.step(1, 'ok');
    if (r) R.memPct = r.after;
    v.done(r && r.after < r.before ? 'Memória liberada! 🧠' : 'A memória já estava enxuta', r ? `${r.before}% → ${r.after}%` : '');
    await sleep(1800); render(); return;
  }
  if (act === 'power') {
    if (!(await ask('Ativar "Alto desempenho"?', 'O processador fica sempre pronto (mais rápido). Gasta um pouco mais de energia. Dá para voltar aqui mesmo.', 'Ativar'))) return;
    busy.add('power'); render(); const r = await api.pcopt('power', 'high'); busy.delete('power');
    if (r && r.ok) { DONE.power = true; R.power = r.now; R.mem0 = { ...(R.mem0 || {}), powerPrev: R.mem0 && R.mem0.powerPrev || r.prev }; toast('Alto desempenho ativado ⚡'); } else toast((r && r.msg) || 'Não consegui mudar o plano de energia');
    render(); return;
  }
  if (act === 'powerundo') { const r = await api.pcopt('power', 'undo'); if (r && r.ok) { R.power = r.now; DONE.power = false; R.mem0.powerPrev = null; toast('Plano de energia voltou ao anterior'); } render(); return; }
  if (act === 'restart') {
    if (!(await ask('Reiniciar o PC agora?', 'Salve o que estiver aberto. O PC reinicia em 10 segundos.', 'Reiniciar'))) return;
    await api.pcopt('restart'); toast('Reiniciando em 10 s…');
  }
});

// ── Otimização WinUtil (Chris Titus): aviso antes (vai abrir o PowerShell e o Windows pergunta) e andamento ao vivo ──
const WU_NOMES = { WPFTweaksRestorePoint: 'Criando o ponto de restauração', WPFTweaksActivity: 'Desligando o histórico de atividades', WPFTweaksConsumerFeatures: 'Parando os apps sugeridos e propagandas', WPFTweaksDisableExplorerAutoDiscovery: 'Deixando as pastas mais rápidas', WPFTweaksWPBT: 'Bloqueando instalações do fabricante (WPBT)', WPFTweaksLocation: 'Desligando a localização do Windows', WPFTweaksServices: 'Ajustando os serviços do Windows', WPFTweaksTelemetry: 'Desligando a coleta de dados', WPFTweaksDeliveryOptimization: 'Desligando a Otimização de Entrega', WPFTweaksDiskCleanup: 'Limpeza de Disco (é a parte mais demorada)', WPFTweaksEndTaskOnTaskbar: '"Finalizar tarefa" na barra de tarefas' };
let wuDe = 'escolha';
function wuAviso(de) {
  wuDe = de || wuDe;
  $('#app').innerHTML = `<div class="op wu">
    <div class="wuhead"><div class="wuico">🛡️</div><div><h1>Otimização Profunda</h1><div class="sub">Deixa o Windows mais leve e limpo, sem propagandas nem rastreamento</div></div></div>
    <div class="wuh3">O que ela faz</div>
    <div class="wufaz">
      <div><span>🧹</span><b>Apaga arquivos inúteis</b><small>Temporários e restos de atualizações antigas</small></div>
      <div><span>🕵️</span><b>Sem rastreamento</b><small>Desliga a coleta de dados e as propagandas</small></div>
      <div><span>⚙️</span><b>Windows mais leve</b><small>Serviços que você não usa ficam em espera</small></div>
      <div><span>💾</span><b>Seguro</b><small>Cria um ponto de restauração antes</small></div>
    </div>
    <div class="wuh3">Como funciona</div>
    <div class="wucomo">
      <div class="c"><span class="n">1</span><b>O Windows pede permissão</b><small>Clique em <span class="sim">Sim</span></small>
        <div class="uac mini" aria-hidden="true"><div class="uac-q">Permitir que o Windows PowerShell faça alterações?</div><div class="uac-b"><span class="uac-sim">Sim<i class="dedo">👆</i></span><span class="uac-nao">Não</span></div></div></div>
      <div class="c"><span class="n">2</span><b>Abre uma janela azul</b><small>É o PowerShell trabalhando. Não feche</small><div class="ps" aria-hidden="true">&gt;_ <i></i></div></div>
      <div class="c"><span class="n">3</span><b>Leva 5 a 10 minutos</b><small>Eu aviso quando acabar. Depois, reinicie o PC</small><div class="tm" aria-hidden="true">⏱️</div></div>
    </div>
    <div class="wunote">Seus arquivos, fotos e programas não são mexidos. Usa o WinUtil, grátis e de código aberto (Chris Titus), versão conferida pelo Furana.</div>
    <div class="wufoot"><button class="btn big" data-a="wuvoltar">Voltar</button><button class="btn pri big" data-a="wugo">Começar a otimização<small>Quando o Windows pedir, clique em Sim</small></button></div></div>`;
}
async function wuRodar(resume) {
  const steps = ['Baixando a ferramenta', 'Conferindo o arquivo (segurança)', 'Esperando você clicar em "Sim"', 'Aplicando os ajustes', 'Apagando arquivos inúteis', 'Conferindo o resultado'];
  const v = opView('Otimização Profunda', 'Acompanhe aqui. A janela azul mostra os detalhes, não feche ela.', steps, '🛡️');
  const A = R ? antes() : null;
  let fim = null, ultima = -1;
  if (!resume) api.pcopt('winutil').then((r) => { fim = r || { ok: false, erro: 'falha' }; }, () => { fim = { ok: false, erro: 'falha' }; });
  while (!fim) {
    const s = (await api.pcopt('winutilStatus').catch(() => null)) || {};
    if (resume && s.fase === 'fim') { fim = s; break; }
    const idx = { baixando: 0, permissao: 2, rodando: 3, limpando: 4 }[s.fase];
    if (idx != null && idx !== ultima) {
      for (let i = 0; i < idx; i++) v.step(i, 'ok');
      v.step(idx, 'run'); ultima = idx; v.icon(['⬇️', '🔐', '🛡️', '⚙️', '🗑️'][idx]);
      v.ticker(idx === 0 ? ['github.com/ChrisTitusTech/winutil', 'Versão 26.11.13 (sempre a mesma)'] : idx === 4 ? ['Apagando só temporários com mais de 1 dia…', 'Pastas de projeto ficam…'] : []);
      if (idx === 2) v.live(true, '👆 Clique em "Sim" na janela do Windows', 'esperando você', null, 'Se ela não apareceu, procure o ícone de escudo piscando na barra de tarefas.');
      else if (idx !== 3) v.live(false);
    }
    if (s.fase === 'rodando') {
      const n = (s.feitos || []).length, tot = s.total || 11;
      v.live(true, s.atual ? (WU_NOMES[s.atual] || s.atual) : n ? 'Aplicando os ajustes…' : 'Começando…', n + ' de ' + tot, Math.round((n / tot) * 100), s.linha || '');
    }
    await sleep(1000);
  }
  v.live(false); v.ticker([]);
  if (!fim.ok && fim.erro) {
    const m = { negado: ['Você não deu a permissão', 'Sem o "Sim" do Windows eu não mudo nada.'], hash: ['O arquivo veio diferente', 'A ferramenta baixada não é a esperada. Por segurança, não rodei nada.'], download: ['Não consegui baixar a ferramenta', 'Confira a internet e tente de novo.'], rodando: ['Já está rodando', 'Espere a otimização que já começou terminar.'], windows: ['Só no Windows', 'A Otimização Profunda é só para Windows.'] }[fim.erro] || ['Não deu certo', 'Algo deu errado na otimização. Tente de novo.'];
    v.done(m[0], m[1]); const rd = $('#rd'); if (rd) rd.classList.remove('done'); v.icon('⚠️');
    const ul = document.querySelector('.op .steps'); if (ul) ul.style.display = 'none';
    document.querySelector('.op').insertAdjacentHTML('beforeend', `<div class="rep"><div class="act" style="gap:8px"><button class="btn big" data-a="wuvoltar">Voltar</button>${['negado', 'download', 'falha'].includes(fim.erro) ? '<button class="btn pri big" data-a="wugo">Tentar de novo</button>' : ''}</div></div>`);
    return;
  }
  for (let i = 0; i < 5; i++) v.step(i, 'ok');
  if (R) { R.mem0 = { ...(R.mem0 || {}), winutil: { at: Date.now() } }; }
  const feitos = (fim.feitos || []).length;
  const rows = [['Ajustes aplicados',feitos ? feitos + ' de ' + (fim.total || 11) + ' aplicados' : 'aplicados'], ['Temporários (limpeza segura do Furana)', fim.limpo ? fmt(fim.limpo) : 'já estava limpo'], ['Tempo', mmss(fim.ms || 0)]];
  const notes = ['Reinicie o PC para terminar de aplicar os ajustes.', 'Se algo ficar estranho: no menu Iniciar, procure "Criar um ponto de restauração" › Restauração do Sistema e escolha o ponto mais recente.'];
  if (!fim.ok) notes.unshift('Um dos ajustes avisou de algum problema em um dos ajustes. Os detalhes ficam em %LOCALAPPDATA%\\winutil\\logs.');
  const titulo = fim.ok ? 'Otimização Profunda pronta! 🎉' : 'Pronto, com alguns avisos';
  if (A) { const D = await conferir(v, 5); if (D && R && R.mem0) D.mem0 = R.mem0; relatorio(v, titulo, A, D, rows, notes); }
  else { v.step(5, 'ok'); v.done(titulo, 'Reinicie o PC para terminar.'); document.querySelector('.op').insertAdjacentHTML('beforeend', `<div class="rep"><ul>${rows.map(([l, x]) => `<li><span>${esc(l)}</span><span>${esc(x)}</span></li>`).join('')}</ul><div class="notes">${notes.map(esc).join('<br>')}</div><div class="act"><button class="btn pri big" data-a="scan">Ver meu PC</button></div></div>`); const ul = document.querySelector('.op .steps'); if (ul) ul.style.display = 'none'; }
  const act = document.querySelector('.rep .act'); if (act) { act.style.gap = '8px'; act.insertAdjacentHTML('afterbegin', '<button class="btn big" data-a="restart">🔄 Reiniciar agora</button>'); }
}
// abriu a janela com a otimização WinUtil ainda rodando (fechou e abriu de novo): volta para o andamento
(async () => { const s = WIN ? await api.pcopt('winutilStatus').catch(() => null) : null; if (s && ['baixando', 'permissao', 'rodando', 'limpando'].includes(s.fase)) wuRodar(true); else scan(); })();
