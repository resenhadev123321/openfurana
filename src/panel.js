/* Painel principal do Furana */
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const linkify = (s) => esc(s).replace(/https?:\/\/[^\s<>"')\]]+/gi, (m) => {
  const clean = m.replace(/[.,;:!?]+$/, '');
  const tail = m.slice(clean.length);
  return `<a class="clink" href="#" data-ext="${clean}">${clean}</a>${tail}`;
});
const view = document.getElementById('view');
let S = null, tab = new URLSearchParams(location.search).get('tab') || 'home';
let AI = null, CHAT = [], PH = null, SYS = null, previewMood = 'happy', interacting = false, pending = false, capturing = null, chatBusy = false;
let IDXING = false; // a busca está lendo as telas para montar o índice: nessa hora elas não carregam nada (microfones, firewall…)
const TAB_COLOR = { suporte: '#5AD8FF', home: '#A855F7', chat: '#5AD8FF', look: '#FF7AC8', brain: '#B78CFF', vision: '#3DDC97', feats: '#FF8A5A', voice: '#FF5A6E', routines: '#FFD25A', notch: '#7A8CFF', phone: '#3DDC97', integr: '#FFB340', upd: '#A855F7', secure: '#5AD8FF', keys: '#9AA0B4', more: '#C9CED9', alarms: '#FFB340' };
const TAB_SUB = { suporte: 'Fale com a equipe do Furana', integr: 'Conecte o Furana a outros apps', upd: 'Versão nova e novidades', home: 'Resumo do seu Furana', chat: 'OpenMausBot · Equipe multi-agente', look: 'Cores, acessórios e jeito do Furana', brain: 'Qual IA o Furana usa para pensar', vision: 'Pesquisa com GPT-Researcher, controle de tela DeskDive e webcam Jase Vision AI', feats: 'O que o Furana sabe fazer', voice: 'Microfone, chamado e voz', routines: 'Várias ações com uma frase', notch: 'Layout, notificações e visual do entalho', phone: 'Celular, iPhone e Google Agenda', secure: 'Destravar o PC com o seu rosto', keys: 'Teclas de atalho', more: 'Entalho, atalhos, proteção, atualizações e opções gerais', alarms: 'Despertador com aviso no entalho' };
// palavras para a busca → aba
const SEARCH = [['mcp', 'mcp conexoes conexao conector conectores app mobile celular apk codigo verificacao qr controle remoto discord bot telegram bot notion github zapier home assistant arquivos context7 deepwiki servidor'], ['vision', 'visao tela controle tempo real deskdive webcam camera jase vision gpt researcher busca rapida pesquisa internet'], ['suporte', 'suporte ajuda problema bug erro falar equipe atendimento duvida'], ['integr', 'integracao integracoes conector conectores webhook zapier make ifttt n8n todoist home assistant casa inteligente luz telegram'], ['brain', 'ia cerebro chave api groq claude chatgpt gemini venice openrouter cloudflare workers ai ollama antigravity agy modelo memoria personalidade'], ['voice', 'voz microfone chamado ei kobi whisper elevenlabs falar ouvir volume interromper conversa continua'], ['notch', 'entalho layout notificacao whatsapp invisivel cor brilho posicao tela inicial cartoes'], ['look', 'visual aparencia cor olhos acessorio corpo personalizar roupa'], ['feats', 'funcoes clima cotacao agua pausa alertas textos notas widgets spotify musica tarefas ensinar frase frases personalizadas palavra gatilho resposta gravar'], ['alarms', 'alarme alarmes despertador acordar hora soneca'], ['routines', 'rotina modo estudo bom dia'], ['phone', 'celular qr iphone google agenda calendario email'], ['secure', 'rosto face id webcam camera senha bloqueio protecao seguranca'], ['keys', 'atalho tecla teclado garantido'], ['more', 'ajustes configuracoes geral nome iniciar windows boas vindas pasta dados claude code sobre sair'], ['upd', 'atualizacao atualizar versao nova novidades'], ['chat', 'conversar chat mensagem'], ['conta', 'conta perfil foto compra licenca plano email']];
// todas as telas: [ícone, nome]. A barra fina da esquerda mostra as de NAVS, e Ajustes fica no rodapé (NAV_FOOT).
// As outras ficam dentro de Funções ou de Ajustes (PARENT diz qual aba da barra fica acesa) e também aparecem na busca.
const TABS = { home: ['home', 'Início'], suporte: ['help', 'Suporte'], brain: ['brain', 'Cérebro'], vision: ['eye', 'Visão & PC'], mem: ['star', 'Memória'], voice: ['mic', 'Voz'], feats: ['grid', 'Funções'], look: ['palette', 'Visual'], phone: ['phone', 'Celular'], music: ['music', 'Música'], mcp: ['plug', 'Conexões'], more: ['gear', 'Ajustes'],
  chat: ['message', 'Conversar'], routines: ['bolt', 'Rotinas'], integr: ['plug', 'Integrações'], notch: ['monitor', 'Entalho'], keys: ['keyboard', 'Atalhos'], secure: ['lock', 'Proteção com rosto'], upd: ['up', 'Atualizações'], conta: ['user', 'Minha conta'], alarms: ['bell', 'Alarmes'] };
TABS.widgets = ['widgets', 'Widgets']; TAB_COLOR.widgets = '#5AD8FF'; // widgets agora ficam dentro das Configurações (Funções → Widgets)
TABS.kobi = ['palette', 'Meu Furana']; TAB_COLOR.kobi = '#FF7AC8'; // o visual do Furana (antes "Visual")
const NAVS = ['home', 'kobi', 'notch', 'brain', 'vision', 'mem', 'mcp', 'voice', 'feats', 'music'];
const NAV_FOOT = ['more'];
const PARENT = { chat: 'home', integr: 'feats', routines: 'feats', widgets: 'feats', alarms: 'feats', look: 'kobi', phone: 'more', keys: 'more', secure: 'more', upd: 'more', conta: 'more' };
// ícones de linha (24×24, traço na cor do texto)
const ICON = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 8-3 8h18s-3-1-3-8"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  help: '<path d="M21 12a8 8 0 0 1-12 7l-5 1 1-4a8 8 0 1 1 16-4z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  brain: '<path d="M9 3a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V4a3 3 0 0 0-3-1z"/><path d="M15 3a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
  palette: '<path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.65-.75 1.65-1.69 0-.44-.18-.83-.44-1.12-.29-.29-.44-.65-.44-1.13a1.64 1.64 0 0 1 1.67-1.67h2c3.05 0 5.56-2.5 5.56-5.55C21.97 6.01 17.46 2 12 2z"/><circle cx="13.5" cy="6.5" r=".6"/><circle cx="17.5" cy="10.5" r=".6"/><circle cx="8.5" cy="7.5" r=".6"/><circle cx="6.5" cy="12.5" r=".6"/>',
  phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  message: '<path d="M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-9l-5 4v-4H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  plug: '<path d="M9 2v6M15 2v6M6 8h12v3a6 6 0 0 1-12 0zM12 17v5"/>',
  monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  up: '<circle cx="12" cy="12" r="9"/><path d="M12 16V8M8.5 11.5L12 8l3.5 3.5"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  widgets: '<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="5" rx="2"/><rect x="13" y="12" width="8" height="9" rx="2"/><rect x="3" y="15" width="8" height="6" rx="2"/>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  play: '<path d="M8 5l11 7-11 7z"/>', pause: '<path d="M8 5v14M16 5v14"/>',
  prev: '<path d="M19 6l-9 6 9 6zM6 6v12"/>', next: '<path d="M5 6l9 6-9 6zM18 6v12"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/>',
  cloud: '<path d="M7 18a4 4 0 0 1-.5-7.97A6 6 0 0 1 18 9.5a4.25 4.25 0 0 1-.5 8.5z"/>',
  cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
};
const ic = (n) => {
  if (window.COOLICONS && COOLICONS.RAIL_TO_ICON && COOLICONS.RAIL_TO_ICON[n]) {
    const s = COOLICONS.svg(COOLICONS.RAIL_TO_ICON[n], 'i ci-rail');
    if (s) return s;
  }
  return `<svg class="i" viewBox="0 0 24 24">${ICON[n] || ''}</svg>`;
};
const tabName = (t) => (TABS[t] || ['', t])[1];
const MODELS = [
  ['qwen2.5:3b', 'Equilibrado', '~2 GB · recomendado'], ['qwen2.5:1.5b', 'Leve', '~1 GB · mais rápido'], ['qwen2.5:7b', 'Inteligente', '~5 GB · precisa de PC forte'],
  ['llama3.2:3b', 'Llama 3.2', '~2 GB · alternativa'],
];
const PERSONAS = [['jarvis', '🤖 Furana']];
const PERMS = [['music', '🎵 Música', 'Tocar, pausar, pular, volume e buscar músicas'], ['tasks', '✅ Tarefas, lembretes e timers', 'Criar, listar e concluir'], ['apps', '🚀 Abrir apps e sites', 'Procura no menu Iniciar'],
  ['pc', '🖥️ Controle do PC', 'Status, volume, brilho, bloquear, captura de tela'], ['organize', '🧹 Organizar área de trabalho', 'Sempre pede confirmação e pode desfazer'], ['web', '🌐 Pesquisar na internet', 'Busca e resume os resultados'],
  ['claude', '✨ Claude Code', 'Delegar tarefas complexas de computador'], ['routines', '⚡ Rotinas', 'Rodar suas rotinas por voz'],
  ['messages', '💬 WhatsApp', 'Ler e mandar mensagens para seus contatos (sempre confirma antes de enviar)'], ['files', '📂 Arquivos do PC', 'Ver, ler (PDF, Word, Excel…), criar, editar, mover e apagar (lixeira) arquivos; mandar e receber arquivos pelo Discord'], ['email', '📧 Ler e-mails', 'Ler e resumir sua caixa de entrada (só leitura)']];
const ACCENTS = ['#A855F7', '#5AD8FF', '#FF7AC8', '#FFD25A', '#B78CFF', '#FF8A5A', '#FFFFFF'];
const STEP_TYPES = [['open', '🚀 Abrir app/site'], ['window', '🪟 Organizar janela'], ['minall', '➖ Minimizar tudo'], ['vpn', '🔒 Conectar VPN'], ['wait', '⏳ Esperar'], ['say', '💬 Falar'], ['music', '🎵 Música'], ['timer', '⏱ Timer'], ['habit', '💧 Hábito'], ['summary', '📋 Resumo do dia'], ['briefing', '🎩 Apresentação Furana'], ['volume', '🔊 Volume']];

const K = () => S.settings.kobi;
const name = () => S.settings.notchName || 'Furana';
const kobi = (size, mood, extra) => {
  // vestindo itens da Loja do Furana (inventário em "Meu Furana")
  if (typeof PINV !== 'undefined' && PINV.ok && window.LOJA && Object.keys(PINV.equip || {}).length) { try { const pe = LOJA.byId[PINV.equip.pele]; return LOJA.wear(PINV.equip, { base: PINV.equip.chapeu || (pe && pe.ghost) ? { ...K(), accessory: 'none' } : K(), size, mood: mood || 'idle', uid: 'p' + size + (extra || ''), blink: K().blink }); } catch (e) { /* item desconhecido */ } }
  return KOBI.svg({ ...K(), size, mood: mood || 'idle', uid: 'p' + size + (extra || ''), blink: K().blink });
};
// animações e sons do chamado (o entalho lê voice.enterAnim / voice.listenAnim; a voz lê voice.chimeStyle)
function tocarSomChamado(st) {
  try { if (window.KSONS && KSONS.play(st)) return; } catch { /* */ }
  const L = { sino: [[784, 0, 0.7, 0.16], [1175, 0.085, 0.7, 0.13]], bolha: [[300, 0, 0.18, 0.25, 'sine', 1100]], jarvis: [[220, 0, 0.35, 0.08, 'sawtooth', 440], [880, 0.12, 0.3, 0.1], [1320, 0.2, 0.4, 0.08]],
    moeda: [[988, 0, 0.08, 0.12, 'square'], [1319, 0.08, 0.35, 0.1, 'square']], suave: [[523, 0, 0.9, 0.1], [659, 0.12, 0.9, 0.08], [784, 0.24, 1, 0.07]], robo: [[600, 0, 0.09, 0.12, 'square'], [400, 0.12, 0.09, 0.12, 'square'], [900, 0.24, 0.12, 0.12, 'square']] }[st];
  if (!L) return;
  try {
    const c = new AudioContext(); const t0 = c.currentTime + 0.01;
    for (const [f, dl, dur, v, type, f2] of L) { const g = c.createGain(); const o = c.createOscillator(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0 + dl); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dl + dur); g.gain.setValueAtTime(0.0001, t0 + dl); g.gain.exponentialRampToValueAtTime(v, t0 + dl + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dl + dur); o.connect(g).connect(c.destination); o.start(t0 + dl); o.stop(t0 + dl + dur + 0.05); }
    setTimeout(() => c.close(), 1800);
  } catch { /* */ }
}
function sw(path, on) { return `<label class="sw"><input type="checkbox" data-sw="${path}" ${on ? 'checked' : ''}><i></i></label>`; }
function rng(path, min, max, step, val, fmt) { const p = ((val - min) / (max - min)) * 100; return `<span class="val" data-v="${path}">${fmt(val)}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${val}" data-rng="${path}" data-fmt="${fmt.name || ''}" style="--p:${p}%">`; }
// Apresentação Furana: volumes da música (Spotify) e do PC enquanto ele fala e no final. 0 = não mexer
const BF_VOL = [['pcStart', '🔊 PC no início', 0], ['mTalk', '🎵 Música enquanto ele fala', 50], ['pcTalk', '🔊 PC enquanto ele fala', 0], ['mEnd', '🎵 Música no final', 100], ['pcEnd', '🔊 PC no final', 0]];
const bfPct = (v) => (v > 0 ? v + '%' : 'não mexer');
function bfVolHTML(st, ri, si) {
  return `<div class="bfvol">${BF_VOL.map(([k, l, d]) => { const v = st[k] ?? d; return `<label><span>${l}</span><b data-bfv="${ri}|${si}|${k}">${bfPct(v)}</b><input type="range" min="0" max="100" step="5" value="${v}" data-stf="${ri}|${si}|${k}" style="--p:${v}%"></label>`; }).join('')}</div>`;
}
function get(path) { return path.split('.').reduce((o, k) => (o == null ? o : o[k]), S.settings); }
function patchOf(path, v) { const ks = path.split('.'); const o = {}; let c = o; ks.forEach((k, i) => { if (i === ks.length - 1) c[k] = v; else { c[k] = {}; c = c[k]; } }); return o; }
function localSet(path, v) { const ks = path.split('.'); let c = S.settings; ks.slice(0, -1).forEach((k) => { c[k] = c[k] || {}; c = c[k]; }); c[ks[ks.length - 1]] = v; }
function setS(path, v) { localSet(path, v); return api.action('settings', patchOf(path, v)); }
function toast(msg) { const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), 2000); }
// seção que abre ao clicar ("mais opções"): a tela mostra só o principal e o resto fica guardado aqui.
// Lembra quais estão abertas, mesmo quando a tela redesenha (ao mexer num botão lá dentro).
const OPEN = new Set();
function sec(id, icon, title, sub, body) {
  return `<details class="sec" data-sec="${id}"${OPEN.has(tab + ':' + id) ? ' open' : ''}><summary><span class="si">${icon}</span><div class="st"><b>${title}</b>${sub ? `<span>${sub}</span>` : ''}</div><i class="chev">›</i></summary><div class="secb">${body}</div></details>`;
}
document.addEventListener('toggle', (e) => { const d = e.target; if (!d || !d.dataset || !d.dataset.sec) return; const k = tab + ':' + d.dataset.sec; if (d.open) OPEN.add(k); else OPEN.delete(k); }, true);
const FMT = { pct: (v) => Math.round(v * 100) + '%', ms: (v) => v + ' ms', s: (v) => v + ' s', x: (v) => Number(v).toFixed(2) + 'x', px: (v) => v + ' px', num: (v) => String(v) };

/* ---------- Início ---------- */
function greet() { const h = new Date().getHours(); return h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; }
const pl = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);
const LAYOUT_NAME = { classic: 'Clássico', bento: 'Bento', focus: 'Conversa no centro', strip: 'Faixa compacta', minimal: 'Minimalista', dash: 'Painel', apps: 'Atalhos', musicx: 'Música em destaque', clock: 'Relógio' };
function quando(t) {
  const d = new Date(t), hm = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const dia = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(); const dias = Math.round((dia(new Date()) - dia(d)) / 864e5);
  return (dias === 0 ? 'Hoje' : dias === 1 ? 'Ontem' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })) + ', ' + hm;
}
// Tudo o que o Início acompanha. O que falta vira uma linha com a ação ali mesmo (liga/desliga ou botão);
// o que está pronto vira um cartão pequeno. O anel mostra quantos estão prontos. Textos sem escape: quem desenha escapa.
function homeItems() {
  const a = S.settings.ai, v = S.settings.voice, nc = S.settings.notchCfg, nf = nc.notifs || {}, n = name();
  const m = brainMode(), prov = a.provider || 'ollama';
  const brainOk = (m === 'local' && AI === null) || brainStatus().ok; // IA do PC: só reclama depois de conferir
  const pend = S.tasks.filter((t) => !t.done).length, rem = S.reminders.filter((r) => new Date(r.when) > new Date()).length;
  const L = [];
  if (UPD && UPD.available && UPD.latest) L.push({ tab: 'upd', icon: 'up', c: '#A855F7', ok: false, t0: 'Versão nova disponível', s0: `A ${UPD.latest.version} já saiu, com novidades e correções`, btn: 'Atualizar' });
  L.push({ tab: 'brain', icon: 'brain', c: '#B78CFF', ok: brainOk, t: 'Cérebro', s: m === 'auto' ? 'Automático grátis' : m === 'local' ? 'IA local pronta' : PNAME[prov] + ' · conectado',
    t0: m === 'local' ? 'A IA do PC ainda não está pronta' : 'Cérebro sem chave', s0: m === 'auto' ? 'Groq · cole a chave grátis, leva 1 minuto' : m === 'local' ? 'Instale e baixe o cérebro com 1 clique' : PNAME[prov] + ' · cole a chave para ele conversar', btn: 'Resolver' });
  L.push({ tab: 'voice', icon: 'mic', c: '#FF7A8A', ok: !!v.wake, t: 'Voz', s: 'Sempre ouvindo · ' + (v.stt === 'offline' ? 'offline' : 'voz na nuvem'), t0: 'Voz: só botão de falar', s0: `Ative o "Ei, ${n}" pra chamar sem tocar`, sw: 'voice.wake' });
  // as notificações dos apps só existem no Windows
  if (!api.isMac) L.push({ tab: 'notch', icon: 'bell', c: '#FFB340', ok: !!nf.on, t: 'Notificações', s: (nf.apps || []).length ? nf.apps.slice(0, 3).join(', ') : 'Todos os apps', t0: 'Notificações desligadas', s0: 'Mostrar WhatsApp e outros apps no entalho', sw: 'notchCfg.notifs.on' });
  L.push({ tab: 'phone', icon: 'phone', c: '#3DDC97', ok: !!S.settings.phone.enabled, t: 'Celular', s: 'Conectado', t0: 'Celular não conectado', s0: 'Escaneie o QR Code em 10 segundos', btn: 'Conectar' });
  L.push({ tab: 'notch', icon: 'monitor', c: '#7A8CFF', ok: !!S.settings.notch, t: 'Entalho', s: 'Layout ' + (LAYOUT_NAME[nc.layout || 'classic'] || 'Clássico') + (nc.ghost ? ' · invisível' : ''), t0: 'Entalho desligado', s0: `O ${n} não aparece no topo da tela`, sw: 'notch' });
  L.push({ act: 'tasksapp', icon: 'check', c: '#A855F7', ok: true, t: 'Tarefas', s: pl(pend, 'pendente', 'pendentes') + (rem ? ' · ' + pl(rem, 'lembrete', 'lembretes') : '') });
  L.push({ tab: 'routines', icon: 'bolt', c: '#FFD25A', ok: true, t: 'Rotinas', s: pl((S.routines || []).length, 'rotina', 'rotinas') });
  return L;
}
const KOBI_SITE = 'https://kobi-licencas.hiagorzandonadi.workers.dev'; // mapa de atualizações (/mapa) e site de suporte (/suporte)
// coluna da direita do Início: Suporte (conversa com a equipe) e exemplos do que dizer
// grupo do WhatsApp: confere no servidor se a compra inclui o grupo
let GRUPO = { busy: false, msg: '', link: '' };
async function checarGrupo() {
  const lic = S.settings.license || {};
  if (!lic.id || lic.legacy) { GRUPO = { busy: false, msg: 'Para conferir o seu acesso, ative o ' + name() + ' com o e-mail da compra (botão "Ativar com e-mail", lá em cima).', link: '' }; return render(true); }
  GRUPO = { busy: true, msg: '', link: '' }; render(true);
  const r = await api.grupoCheck().catch(() => ({ error: 'offline' }));
  if (r && r.comprou) GRUPO = { busy: false, ok: true, msg: '✅ Você fez o pagamento da parte do grupo! Em breve ele será liberado para você (dia 18/11, às 15:00).', link: '' };
  else if (r && r.comprou === false) GRUPO = { busy: false, msg: 'Você não tem o grupo. Caso queira comprar, clique no link abaixo.', link: r.link || '' };
  else GRUPO = { busy: false, msg: r && r.error === 'licenca' ? 'Para conferir o seu acesso, ative o ' + name() + ' com o e-mail da compra (botão "Ativar com e-mail", lá em cima).' : 'Não consegui conferir agora (sem internet?). Tente de novo.', link: '' };
  render(true);
}
function homeSideHTML() {
  const lic = S.settings.license || {}, canSup = !!lic.id && !lic.legacy, M = ((SUP && SUP.msgs) || []).slice(-3), visto = S.settings.supVisto || 0;
  // cartão dividido ao meio: Mapa de atualizações (site, com votos) | Suporte (conversa no app ou site de suporte)
  const lastK = M.filter((m) => m.de === 'kobi').pop();
  const supTxt = !canSup ? 'Fale com a equipe pelo site de suporte ou chame no Instagram @kobi.ia.'
    : SUP === null ? 'Carregando…' : lastK && lastK.at > visto ? `<b>Resposta nova:</b> ${esc(lastK.text.slice(0, 90))}${lastK.text.length > 90 ? '…' : ''}` : 'Conte o problema ou faça um pedido. A equipe responde por aqui.';
  const sup = `<div class="hsplit">
      <div class="hhalf"><h3>Mapa de atualizações</h3><div class="hnote">Sugira novidades e vote no que o ${esc(name())} vai aprender.</div><button class="btn sm" data-avlink="${KOBI_SITE}/mapa">Abrir o mapa →</button></div>
      <div class="hhalf"><h3>Suporte${supNovo() ? ' <span class="nbadge">nova</span>' : ''}</h3><div class="hnote">${supTxt}</div>${canSup ? '<button class="btn pri sm" data-tab="suporte">Abrir conversa</button>' : `<button class="btn pri sm" data-avlink="${KOBI_SITE}/suporte">Abrir suporte →</button>`}${SUPERR && canSup ? `<span class="tag warn">${esc(SUPERR)}</span>` : ''}</div>
    </div>`;
  return `<aside class="hside">
      <div class="hbox hwx"><h3>${ic('cloud')}Clima</h3><div id="wWx">${wWxHTML()}</div></div>
      <div class="hbox"><h3>Experimente dizer</h3><div class="hsay">${['Toca Henrique e Juliano', 'Timer de 10 minutos', 'Como está meu PC?', 'Abre o YouTube', 'Me lembra de ligar pro cliente às 15h', 'Mostra meus lembretes'].map((s) => `<button data-ask="${esc(s)}">"${esc(s)}"</button>`).join('')}</div></div>
    </aside>`;
}
function vHome() {
  const v = S.settings.voice, n = esc(name());
  const items = homeItems(), todo = items.filter((x) => !x.ok), done = items.filter((x) => x.ok), pct = Math.round((done.length / items.length) * 100);
  const key = (S.settings.talkKey || '').replace(/\+/g, ' + ');
  const ways = [v.wake ? `fale <b>"Ei, ${n}"</b>` : '', key ? `${(S.settings.talkMode || 'press') === 'hold' ? 'segure' : 'aperte'} <b>${esc(key)}</b>` : 'toque no microfone', 'escreva no entalho'].filter(Boolean);
  const how = ways.slice(0, -1).join(', ') + ' ou ' + ways[ways.length - 1] + '.';
  const row = (x) => `<div class="trow"><span class="tic" style="--c:${x.c}">${ic(x.icon)}</span><div class="tt"><b>${esc(x.t0)}</b><span>${esc(x.s0)}</span></div>${x.sw ? sw(x.sw, false) : `<button class="tbtn" data-tab="${x.tab}">${esc(x.btn)}</button>`}</div>`;
  const tile = (x) => `<button class="rtile" ${x.act ? `data-act="${x.act}"` : `data-tab="${x.tab}"`}><span class="tic" style="--c:${x.c}">${ic(x.icon)}</span><div class="tt"><b>${esc(x.t)}</b><span>${esc(x.s)}</span></div></button>`;
  return `<div class="home"><div class="hcol">
      <div class="hhero"><div class="hk">${kobi(92, 'happy', 'h')}</div>
        <div class="hht"><h1>${greet()}${S.settings.userName ? ', ' + esc(S.settings.userName) : ''}!</h1><p>${how.charAt(0).toUpperCase() + how.slice(1)}</p>
          <div class="qrow"><button class="btn pri" data-act="talk"><i class="rec"></i>Falar com ${n}</button><button class="btn" data-tab="chat">Conversar</button></div></div>
        <div class="hhealth" title="${done.length} de ${items.length} prontos"><div class="hring" style="--p:${pct}"><div>${pct}%</div></div><small>${n} configurado</small></div></div>
      ${'groq' in KEYS && !KEYS.groq && !KEYS.openai ? `<div class="alldone" style="border-color:#F5C451;background:rgba(245,196,81,.08);align-items:center;gap:12px"><span style="font-size:20px">⭐</span><span style="flex:1"><b>Passo recomendado:</b> conecte a sua chave grátis da Groq para o ${n} entender sua voz 100% (igual ao ChatGPT) e responder mais rápido. Leva 1 minuto e é de graça.</span><button class="btn pri sm" data-tab="brain">Conectar agora</button></div>` : ''}
      ${todo.length ? `<div class="hsec">Falta pouco pra deixar 100%</div><div class="todo">${todo.map(row).join('')}</div>` : `<div class="alldone">${ic('check')}<span><b>Tudo configurado!</b> O ${n} está 100% pronto.</span></div>`}
      <div class="hsec">Tudo pronto</div><div class="rtiles">${done.map(tile).join('')}</div>
      <div class="hsec">Seu espaço</div><div id="hspace">${homeSpaceHTML()}</div>
    </div>${homeSideHTML()}${homeWideHTML()}</div>`;
}
/* ---------- Seu espaço: o canto livre do Início que a pessoa personaliza (nota, imagem ou atalhos de sites) ---------- */
let HSEDIT = null; // rascunho enquanto edita
const HS_BOX = 'background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px';
function homeSpaceHTML() {
  const h = S.settings.homeSpace || {};
  if (HSEDIT) {
    const e = HSEDIT; const t = (k, l) => `<button class="btn sm${e.type === k ? ' pri' : ''}" data-act="hstype" data-t="${k}">${l}</button>`;
    let f = '';
    if (e.type === 'nota') f = `<input class="inp" id="hstitle" placeholder="Título (opcional)" value="${esc(e.title || '')}" style="width:100%;margin-bottom:8px"><textarea class="inp" id="hstext" rows="5" placeholder="Escreva o que quiser: metas, frase do dia, lista de compras…" style="width:100%;resize:vertical">${esc(e.text || '')}</textarea>`;
    else if (e.type === 'imagem') f = `${e.img ? `<img src="${esc(e.img)}" alt="" style="width:100%;max-height:220px;object-fit:cover;border-radius:12px;margin-bottom:8px;display:block">` : ''}<button class="btn sm" data-act="hsimg">🖼️ ${e.img ? 'Trocar imagem' : 'Escolher imagem do PC'}</button><input type="file" id="hsImgInp" accept="image/png,image/jpeg,image/webp,image/gif" style="display:none">`;
    else if (e.type === 'links') f = `<div class="hnote" style="margin:0 0 6px">Um site por linha, assim: <b>Nome | endereço</b></div><textarea class="inp" id="hslinks" rows="5" placeholder="YouTube | youtube.com&#10;Meu banco | https://…" style="width:100%;resize:vertical">${esc((e.links || []).map((x) => x.name + ' | ' + x.url).join('\n'))}</textarea>`;
    return `<div style="${HS_BOX}"><div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">${t('nota', '📝 Nota')}${t('imagem', '🖼️ Imagem')}${t('links', '🔗 Atalhos de sites')}</div>${f}
      <div style="display:flex;gap:8px;margin-top:12px"><button class="btn pri sm" data-act="hssave">Salvar</button><button class="btn sm" data-act="hscancel">Cancelar</button>${h.type ? '<button class="btn sm" data-act="hsclear" style="margin-left:auto">Limpar espaço</button>' : ''}</div></div>`;
  }
  const edit = '<button class="btn sm" data-act="hsedit" style="position:absolute;top:10px;right:10px">✏️ Editar</button>';
  if (h.type === 'nota') return `<div style="${HS_BOX};position:relative">${edit}${h.title ? `<b style="display:block;font-size:15px;margin:0 90px 6px 0">${esc(h.title)}</b>` : ''}<div style="white-space:pre-wrap;line-height:1.5;opacity:.9;${h.title ? '' : 'margin-right:90px'}">${esc(h.text || '')}</div></div>`;
  if (h.type === 'imagem' && h.img) return `<div style="position:relative">${edit}<img src="${esc(h.img)}" alt="" style="width:100%;max-height:300px;object-fit:cover;border-radius:16px;display:block"></div>`;
  if (h.type === 'links' && (h.links || []).length) return `<div style="${HS_BOX};position:relative">${edit}<div style="display:flex;flex-wrap:wrap;gap:8px;margin-right:90px">${h.links.map((x) => `<button class="btn" data-hslink="${esc(x.url)}">🔗 ${esc(x.name)}</button>`).join('')}</div></div>`;
  return `<button data-act="hsedit" style="${HS_BOX};width:100%;border-style:dashed;cursor:pointer;color:inherit;font:inherit;text-align:left;display:flex;align-items:center;gap:14px"><span style="font-size:26px">✨</span><span><b style="display:block;font-size:14.5px">Deixe este espaço do seu jeito</b><span style="opacity:.65;font-size:13px">Coloque uma nota, uma imagem ou atalhos para os seus sites</span></span></button>`;
}
function hsPaint() { const el = document.getElementById('hspace'); if (el) el.innerHTML = homeSpaceHTML(); }
function hsKeep() { if (!HSEDIT) return; const v = (id) => { const el = document.getElementById(id); return el ? el.value : undefined; }; if (v('hstitle') !== undefined) HSEDIT.title = v('hstitle'); if (v('hstext') !== undefined) HSEDIT.text = v('hstext'); if (v('hslinks') !== undefined) HSEDIT.linksTxt = v('hslinks'); }
async function hsClick(d) {
  if (d.act === 'hsedit') { HSEDIT = { type: 'nota', ...(S.settings.homeSpace || {}) }; if (!HSEDIT.type) HSEDIT.type = 'nota'; return hsPaint(); }
  if (d.act === 'hscancel') { HSEDIT = null; return hsPaint(); }
  if (d.act === 'hsclear') { HSEDIT = null; await setS('homeSpace', { type: '' }); return hsPaint(); }
  if (d.act === 'hstype') { hsKeep(); HSEDIT.type = d.t; return hsPaint(); }
  if (d.act === 'hsimg') {
    hsKeep(); const inp = document.getElementById('hsImgInp'); if (!inp) return;
    inp.onchange = () => { const f = inp.files && inp.files[0]; if (!f) return; if (f.size > 25e6) return toast('Essa imagem é grande demais');
      const rd = new FileReader(); rd.onload = () => { const img = new Image(); img.onload = () => { const k = Math.min(1, 1100 / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); HSEDIT.img = c.toDataURL('image/jpeg', 0.82); hsPaint(); }; img.onerror = () => toast('Não consegui abrir essa imagem'); img.src = rd.result; }; rd.readAsDataURL(f); };
    return inp.click();
  }
  if (d.act === 'hssave') {
    hsKeep(); const e = HSEDIT; let out = { type: e.type };
    if (e.type === 'nota') { if (!(e.text || '').trim() && !(e.title || '').trim()) return toast('Escreva alguma coisa na nota'); out.title = (e.title || '').trim().slice(0, 80); out.text = (e.text || '').slice(0, 2000); }
    if (e.type === 'imagem') { if (!e.img) return toast('Escolha uma imagem'); out.img = e.img; }
    if (e.type === 'links') { const src = e.linksTxt !== undefined ? e.linksTxt : (e.links || []).map((x) => x.name + ' | ' + x.url).join('\n'); out.links = src.split('\n').map((l) => { const [a, b] = l.includes('|') ? l.split('|') : [l, l]; let u = (b || '').trim(); if (!u) return null; if (!/^https?:\/\//i.test(u)) u = 'https://' + u; return { name: (a || '').trim().slice(0, 30) || u.replace(/^https?:\/\/(www\.)?/, '').split('/')[0], url: u }; }).filter(Boolean).slice(0, 12); if (!out.links.length) return toast('Coloque pelo menos um site'); }
    HSEDIT = null; await setS('homeSpace', out); toast('Seu espaço foi salvo ✨'); return hsPaint();
  }
}
/* ---------- Início em tela larga: terceira coluna com widgets ----------
   Só aparece com a janela larga (1440 px ou mais; o CSS esconde abaixo disso) e só atualiza com o painel visível e no Início:
   música e uso do PC a cada 5 s, clima a cada 30 min. Nada de animação contínua. */
const WIDE = window.matchMedia('(min-width: 1440px)');
let WM = null, WSYS = null, WX = null, WXKEY = '', WXAT = 0;
const wideOn = () => tab === 'home' && WIDE.matches && document.visibilityState === 'visible';
const wxInfo = (c, day) => (c === 0 ? [day ? '☀️' : '🌙', 'Céu limpo'] : c <= 2 ? [day ? '🌤️' : '☁️', 'Poucas nuvens'] : c === 3 ? ['☁️', 'Nublado'] : c <= 48 ? ['🌫️', 'Neblina'] : c <= 57 ? ['🌦️', 'Garoa'] : c <= 67 ? ['🌧️', 'Chuva'] : c <= 77 ? ['❄️', 'Neve'] : c <= 82 ? ['🌧️', 'Pancadas de chuva'] : c <= 86 ? ['❄️', 'Neve'] : ['⛈️', 'Trovoadas']);
const wMusKey = (m) => (m && m.ok && m.title ? [m.title, m.artist, m.status, (m.art || '').length].join('|') : '');
const wMusPct = (m) => { if (!m || !m.dur) return 0; let p = m.pos || 0; if (m.status === 4 && m.upd) p += (Date.now() - m.upd) / 1000; return Math.max(0, Math.min(100, (p / m.dur) * 100)); };
function wMusicHTML() {
  const m = WM;
  if (!m || !m.ok || !m.title) return `<div class="hnote">Nada tocando agora. Peça uma música ou abra o seu player.</div><div class="wrow"><button class="btn sm" data-ask="Toca uma música animada">Pedir uma música</button><button class="btn sm" data-wm="open">Abrir Spotify</button></div>`;
  return `<div class="wmus">${m.art ? `<img src="${esc(m.art)}" alt="">` : `<span class="tic" style="--c:#1DB954">${ic('music')}</span>`}<div class="tt"><b>${esc(m.title)}</b><span>${esc(m.artist || m.app || '')}</span></div></div>
    ${m.dur ? `<div class="wbar"><i id="wMusBar" style="width:${wMusPct(m).toFixed(1)}%"></i></div>` : ''}
    <div class="wctl"><button data-wm="prev" title="Anterior">${ic('prev')}</button><button class="pp" data-wm="toggle" title="${m.status === 4 ? 'Pausar' : 'Tocar'}">${ic(m.status === 4 ? 'pause' : 'play')}</button><button data-wm="next" title="Próxima">${ic('next')}</button></div>`;
}
function wPcHTML() {
  const s = WSYS; if (!s || !s.memTotal) return '<div class="hnote">Medindo…</div>';
  const cpu = Math.round((s.cpu || 0) * 100), used = s.memTotal - s.memFree, ram = Math.round((used / s.memTotal) * 100), gb = (x) => (x / 1073741824).toFixed(1).replace('.', ',');
  const bar = (l, p, sub) => `<div class="wmeter"><div class="wml"><b>${l}</b><span>${sub}</span></div><div class="wbar${p > 85 ? ' hot' : ''}"><i style="width:${p}%"></i></div></div>`;
  return bar('Processador', cpu, cpu + '%') + bar('Memória', ram, `${gb(used)} de ${gb(s.memTotal)} GB`);
}
let WXEDIT = false, WXMSG = '';
function wWxHTML() {
  const c = S.settings.city;
  // clicou no clima: troca a cidade ali mesmo
  if (WXEDIT || !c) return `<div style="display:flex;flex-direction:column;gap:6px"><span class="hnote" style="margin:0">${esc(WXMSG || (c ? 'Digite a sua cidade:' : 'Digite a sua cidade para ver o clima:'))}</span><div style="display:flex;gap:6px"><input class="inp" id="wxcity" data-key="wxcity" placeholder="Ex.: Domingos Martins" value="" style="flex:1;min-width:0"><button class="btn sm pri" data-act="wxcityok">OK</button>${c ? '<button class="btn sm" data-act="wxcitynao">✕</button>' : ''}</div></div>`;
  if (!WX) return '<div class="hnote">Carregando…</div>';
  if (WX.err) return '<div class="hnote">Não deu para ver o clima agora (sem internet?).</div>';
  const [em, desc] = wxInfo(WX.code, WX.day);
  return `<button class="wwx" data-act="wxedit" title="Clique para trocar a cidade" style="cursor:pointer;background:none;border:0;color:inherit;font:inherit;text-align:left;padding:0;width:100%"><span class="em">${em}</span><span class="tp">${Math.round(WX.temp)}°</span><div class="tt"><b>${esc(desc)}</b><span>${esc(c.name || '')} · <u>trocar</u></span><span>Máx ${Math.round(WX.max)}° · Mín ${Math.round(WX.min)}°</span></div></button>`;
}
function wTasksHTML() {
  const hoje = new Date(), dia = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const qd = (t) => { const d = new Date(t), n = Math.round((dia(d) - dia(hoje)) / 864e5); return (n === 0 ? 'Hoje' : n === 1 ? 'Amanhã' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })) + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
  const rems = S.reminders.filter((r) => new Date(r.when) > hoje).sort((a, b) => new Date(a.when) - new Date(b.when)).slice(0, 3);
  const tasks = S.tasks.filter((t) => !t.done).sort((a, b) => (b.starred ? 1 : 0) - (a.starred ? 1 : 0) || (a.due ? new Date(a.due).getTime() : Infinity) - (b.due ? new Date(b.due).getTime() : Infinity)).slice(0, 5 - rems.length);
  if (!rems.length && !tasks.length) return `<div class="hnote">Nada pendente. Diga "me lembra de…" ou crie uma tarefa.</div>`;
  return `<div class="wlist">${rems.map((r) => `<div class="wli rem"><i></i><span class="tx">${esc(r.text)}</span><small>${qd(r.when)}</small></div>`).join('')}${tasks.map((t) => `<div class="wli"><i></i><span class="tx">${t.starred ? '⭐ ' : ''}${esc(t.text)}</span>${t.due ? `<small>${new Date(t.due).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}</small>` : ''}</div>`).join('')}</div>`;
}
function homeWideHTML() {
  const n = esc(name()), q = (attr, icon, c, label) => `<button ${attr}>${`<span style="--c:${c}">${ic(icon)}</span>`}${label}</button>`;
  const xp = XP && XP.next > XP.base ? Math.max(0, Math.min(100, Math.round(((XP.xp - XP.base) / (XP.next - XP.base)) * 100))) : 0;
  return `<aside class="hwide">
      <div class="hbox"><h3>Atalhos rápidos</h3><div class="wquick">${q('data-act="talk"', 'mic', '#FF7A8A', 'Falar')}${q('data-act="wtimer"', 'timer', '#5AD8FF', 'Timer 5 min')}${q('data-tab="routines"', 'bolt', '#FFD25A', 'Rotinas')}${q('data-act="tasksapp"', 'check', '#A855F7', 'Tarefas')}</div></div>
      <div class="hbox"><h3>${ic('music')}Tocando agora</h3><div id="wMus" data-k="${esc(wMusKey(WM))}">${wMusicHTML()}</div></div>
      <div class="hbox"><h3>${ic('check')}Próximas tarefas e lembretes<button class="lnk" data-act="tasksapp">Abrir</button></h3>${wTasksHTML()}</div>
      <div class="hbox"><h3>${ic('cpu')}Uso do PC</h3><div id="wPc">${wPcHTML()}</div></div>
      ${XP ? `<div class="hbox"><h3>${ic('star')}Nível ${XP.level}<span class="wxpn">${XP.xp} XP</span></h3><div class="wbar gold"><i style="width:${xp}%"></i></div><div class="hnote wxpt">${XP.next > XP.xp ? `Faltam ${XP.next - XP.xp} XP para o nível ${XP.level + 1}. ` : ''}Complete tarefas, hábitos e focos para o ${n} crescer.</div></div>` : ''}
    </aside>`;
}
// procura a cidade digitada (Open-Meteo, grátis) e passa a usar no clima do Furana (painel, widget e entalho)
async function wxSetCity() {
  const i = document.getElementById('wxcity'); const q = i && i.value.trim(); if (!q) { if (i) i.focus(); return; }
  const el = () => document.getElementById('wWx');
  try {
    const r = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&language=pt&name=' + encodeURIComponent(q)); const j = await r.json(); const x = j && j.results && j.results[0];
    if (!x) { WXMSG = `Não achei "${q}". Tente só o nome da cidade.`; if (el()) el().innerHTML = wWxHTML(); return; }
    await setS('city', { name: x.name + (x.admin1 ? ', ' + x.admin1 : ''), lat: x.latitude, lon: x.longitude });
    WXEDIT = false; WXMSG = ''; WX = null; WXKEY = ''; if (el()) el().innerHTML = wWxHTML(); loadWx(); toast('Cidade do clima: ' + x.name);
  } catch { WXMSG = 'Sem internet agora. Tente de novo.'; if (el()) el().innerHTML = wWxHTML(); }
}
document.addEventListener('keydown', (e) => { if (e.target && e.target.id === 'wxcity' && e.key === 'Enter') { e.preventDefault(); wxSetCity(); } });
async function loadWx() {
  const c = S.settings.city; if (!c) return; const k = `${c.lat},${c.lon},${S.settings.unit || 'C'}`;
  if (k === WXKEY && Date.now() - WXAT < 30 * 60e3) return;
  WXKEY = k; WXAT = Date.now();
  try {
    let d = null; try { const cached = JSON.parse(localStorage.getItem('pwx:' + k) || 'null'); if (cached && Date.now() - cached.t < 30 * 60e3) d = cached.d; } catch { /* */ }
    if (!d) {
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}&current=temperature_2m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1${S.settings.unit === 'F' ? '&temperature_unit=fahrenheit' : ''}`);
      const j = await r.json();
      d = { temp: j.current.temperature_2m, code: j.current.weather_code, day: !!j.current.is_day, max: j.daily.temperature_2m_max[0], min: j.daily.temperature_2m_min[0] };
      try { localStorage.setItem('pwx:' + k, JSON.stringify({ t: Date.now(), d })); } catch { /* */ }
    }
    WX = d;
  } catch { if (!WX || WX.err) WX = { err: true }; WXAT = Date.now() - 25 * 60e3; } // sem internet: tenta de novo em 5 min
  const el = document.getElementById('wWx'); if (el) el.innerHTML = wWxHTML();
}
let WBUSY = false;
async function wideTick() {
  if (!S || !wideOn() || WBUSY) return; WBUSY = true;
  try {
    const [m, s] = await Promise.all([api.getMusic().catch(() => WM), api.sys().catch(() => WSYS)]); WM = m; WSYS = s;
    // troca o cartão da música só quando muda a faixa ou o tocar/pausar; no resto do tempo só anda a barrinha
    const a = document.getElementById('wMus'), k = wMusKey(WM);
    if (a && a.dataset.k !== k) { a.dataset.k = k; a.innerHTML = wMusicHTML(); } else { const b = document.getElementById('wMusBar'); if (b) b.style.width = wMusPct(WM).toFixed(1) + '%'; }
    const p = document.getElementById('wPc'); if (p) p.innerHTML = wPcHTML();
    loadWx();
  } finally { WBUSY = false; }
}
setInterval(wideTick, 5000);
// o Clima fica na coluna que aparece em qualquer tamanho de janela: atualiza no Início mesmo sem a tela larga (cache de 30 min)
setInterval(() => { if (S && tab === 'home' && document.visibilityState === 'visible') loadWx(); }, 2000);
WIDE.addEventListener('change', wideTick);
document.addEventListener('visibilitychange', wideTick);
function vHomeOld() {
  const ai = AI || {}; const hasModel = ai.running && (ai.models || []).some((m) => m.name.startsWith(S.settings.ai.model.split(':')[0]));
  const pend = S.tasks.filter((t) => !t.done).length;
  return `<div class="hero"><div class="stage" id="heroKobi">${kobi(210, 'happy', 'h')}</div>
    <div><h1>${greet()}${S.settings.userName ? ', ' + esc(S.settings.userName) : ''}!</h1>
    <div class="say">Eu sou o <b>${esc(name())}</b>, seu assistente que mora no topo da tela. Fale <b>"Ei, ${esc(name())}"</b>, toque no microfone ou escreva — eu toco música, crio tarefas, lembretes e timers, cuido do seu PC e converso com você.</div>
    <div class="qrow"><button class="btn pri" data-act="talk">🎙️ Falar com ${esc(name())}</button><button class="btn" data-tab="chat">💬 Conversar</button><button class="btn" data-tab="look">🎨 Personalizar</button></div>
    ${XP ? `<div style="margin-top:16px;display:flex;align-items:center;gap:10px"><span class="tag" style="background:rgba(255,210,90,.16);color:#FFD25A">⭐ Nível ${XP.level}</span><div class="prog" style="flex:1;max-width:260px;margin:0"><i style="width:${Math.round(((XP.xp - XP.base) / (XP.next - XP.base)) * 100)}%;background:linear-gradient(90deg,#FFD25A,#FF9F0A)"></i></div><span class="muted" style="font-size:12px">${XP.xp} XP · complete tarefas, hábitos e focos para eu crescer</span></div>` : ''}</div></div>
    <div class="stats">
      <button class="stat" data-tab="brain"><div class="ic">🧠</div><b>${hasModel ? 'IA pronta' : ai.installed ? 'Falta o cérebro' : 'Modo simples'}</b><span>${hasModel ? S.settings.ai.model : 'Toque para instalar a IA local'}</span></button>
      <button class="stat" data-tab="voice"><div class="ic">🎙️</div><b>${S.settings.voice.wake ? 'Sempre ouvindo' : 'Botão de falar'}</b><span>${S.settings.voice.wake ? `Diga "Ei, ${esc(name())}"` : 'Ative o "Ei, ' + esc(name()) + '"'}</span></button>
      <button class="stat" data-tab="phone"><div class="ic">📱</div><b>${S.settings.phone.enabled ? 'Celular conectado' : 'Conectar celular'}</b><span>QR Code, iPhone e Google Agenda</span></button>
      <button class="stat" data-tab="more"><div class="ic">✅</div><b>${pend} tarefa(s)</b><span>${S.timers.length} timer(s) · ${S.reminders.filter((r) => new Date(r.when) > new Date()).length} lembrete(s)</span></button>
    </div>
    <h2>Experimente dizer</h2>
    <div class="sugs">${['Toca Henrique e Juliano', 'Timer de 10 minutos para a pizza', 'Me lembra de ligar pro cliente em 30 minutos', 'Como está meu PC?', 'Organiza minha área de trabalho', 'Modo estudo', 'Qual meu resumo do dia?', 'Abre o YouTube'].map((s) => `<button class="sug" data-ask="${esc(s)}">"${esc(s)}"</button>`).join('')}</div>`;
}

/* ---------- Conversar ---------- */
const ACT_NAMES = { musica: '🎵 música', volume: '🔊 volume', criar_tarefa: '✅ tarefa', criar_lembrete: '⏰ lembrete', criar_timer: '⏱ timer', listar: '📋 listar', concluir_tarefa: '✅ concluir', habito: '💧 hábito', abrir: '🚀 abrir', status_pc: '🖥️ PC', controle_pc: '🖥️ PC', ver_tela: '👁️ ver tela', controlar_pc: '🖱️ controlar PC', ver_webcam: '📷 webcam', organizar_area_de_trabalho: '🧹 organizar', pesquisar_web: '🔎 pesquisa', estudar_web: '🌐 pesquisa profunda', fazer_no_pc: '✨ Claude Code', rotina: '⚡ rotina', resumo_do_dia: '📋 resumo' };
function formatAI(s) {
  const blocks = [];
  let raw = String(s == null ? '' : s).replace(/```([a-z0-9_-]*)\n?([\s\S]*?)```/gi, (_m, lang, code) => {
    const idx = blocks.length;
    blocks.push({ lang: (lang || 'código').toUpperCase(), code: String(code || '').replace(/\n$/, '') });
    return `@@CODEBLOCK_${idx}@@`;
  });
  let html = linkify(raw)
    .replace(/`([^`\n]+)`/g, '<code class="ic">$1</code>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');
  html = html.replace(/@@CODEBLOCK_(\d+)@@/g, (_m, i) => {
    const b = blocks[Number(i)];
    if (!b) return '';
    return `<div class="k-code"><div class="k-code-top"><span>${esc(b.lang)}</span><button data-act="copycode" data-code="${esc(b.code)}">📋 Copiar</button></div><pre>${esc(b.code)}</pre></div>`;
  });
  return html;
}
let OMB_INIT = false, OMB_LOADED_URL = '', OMB_POLL = null, OMB_LAST = null;
function initMausbotDom() {
  const host = document.getElementById('mausbotHost');
  if (!host || OMB_INIT) return host;
  OMB_INIT = true;
  host.innerHTML = `
    <div class="mausbot-bar">
      <span class="mb-dot" id="mbDot"></span>
      <span class="mb-title">OpenMausBot</span>
      <span class="mb-sub" id="mbSub">Conectando à equipe de agentes da Furana…</span>
      <button type="button" id="mbSeed" title="Garante que a Furana (Orquestradora) e os agentes especialistas existam">🤖 Equipe</button>
      <button type="button" id="mbReload" title="Recarregar interface do OpenMausBot">↻ Recarregar</button>
      <button type="button" id="mbRestart" title="Reiniciar servidor local do OpenMausBot">⚡ Reiniciar</button>
      <button type="button" id="mbExt" title="Abrir em janela externa">↗ Externo</button>
    </div>
    <div class="mausbot-stage">
      <div class="mausbot-overlay" id="mbOverlay">
        <div class="mausbot-spin" id="mbSpin"></div>
        <h2 id="mbOvTitle">Iniciando OpenMausBot…</h2>
        <p id="mbOvDesc">Preparando a Furana Orquestradora e os agentes especialistas (Dev, Pesquisador, Operador PC e Criativo).</p>
        <div class="mausbot-errlog" id="mbOvErr" hidden></div>
        <div style="display:flex;gap:8px;margin-top:4px"><button type="button" class="btn pri" id="mbRetry" hidden>Tentar novamente</button></div>
      </div>
      <div id="mbWebviewSlot" style="flex:1;display:flex;width:100%;height:100%"></div>
    </div>`;
  document.getElementById('mbSeed').addEventListener('click', async () => {
    const b = document.getElementById('mbSeed'); b.disabled = true;
    try {
      const r = await api.ombSeedTeam(true);
      toast(r && r.ok ? 'Equipe Furana sincronizada no OpenMausBot!' : 'Não foi possível sincronizar: ' + ((r && (r.error || r.reason)) || 'erro'));
      const wv = document.getElementById('mausbotFrame');
      if (wv && typeof wv.reload === 'function') wv.reload();
    } finally { b.disabled = false; }
  });
  document.getElementById('mbReload').addEventListener('click', () => {
    const wv = document.getElementById('mausbotFrame');
    if (wv && typeof wv.reload === 'function') wv.reload();
    else refreshMausbotStatus(true);
  });
  document.getElementById('mbRestart').addEventListener('click', async () => {
    const b = document.getElementById('mbRestart'); b.disabled = true;
    OMB_LOADED_URL = '';
    const slot = document.getElementById('mbWebviewSlot'); if (slot) slot.innerHTML = '';
    try { await api.ombRestart(); } catch { /* */ }
    b.disabled = false;
    refreshMausbotStatus(true);
  });
  document.getElementById('mbExt').addEventListener('click', () => {
    const url = (OMB_LAST && OMB_LAST.url) || 'http://127.0.0.1:8799';
    api.openExternal(url);
  });
  document.getElementById('mbRetry').addEventListener('click', async () => {
    await api.ombStart().catch(() => {});
    refreshMausbotStatus(true);
  });
  return host;
}

function mountMausbotWebview(url) {
  const slot = document.getElementById('mbWebviewSlot');
  if (!slot) return;
  if (OMB_LOADED_URL === url && document.getElementById('mausbotFrame')) return;
  OMB_LOADED_URL = url;
  slot.innerHTML = '';
  const wv = document.createElement('webview');
  wv.id = 'mausbotFrame';
  wv.className = 'mausbot-view';
  wv.setAttribute('src', url);
  wv.setAttribute('allowpopups', '');
  wv.addEventListener('did-finish-load', () => {
    const ov = document.getElementById('mbOverlay');
    if (ov) ov.hidden = true;
    syncMausbotTheme();
  });
  wv.addEventListener('did-fail-load', (ev) => {
    if (ev && ev.errorCode === -3) return; // navegação cancelada
    const ov = document.getElementById('mbOverlay');
    if (ov) ov.hidden = false;
    const t = document.getElementById('mbOvTitle'); if (t) t.textContent = 'Falha ao carregar o OpenMausBot';
    const d = document.getElementById('mbOvDesc'); if (d) d.textContent = (ev && ev.errorDescription) || 'Verifique se o servidor local está ativo.';
    const sp = document.getElementById('mbSpin'); if (sp) sp.hidden = true;
    const rt = document.getElementById('mbRetry'); if (rt) rt.hidden = false;
  });
  slot.appendChild(wv);
}

async function refreshMausbotStatus(autoStart) {
  if (!api.ombStatus) return;
  initMausbotDom();
  let st = null;
  try { st = await api.ombStatus(); } catch { st = null; }
  if (st && !st.running && !st.starting && autoStart && st.installed) {
    api.ombStart().catch(() => {});
    try { st = await api.ombStatus(); } catch { /* */ }
  }
  OMB_LAST = st;
  const dot = document.getElementById('mbDot');
  const sub = document.getElementById('mbSub');
  const ov = document.getElementById('mbOverlay');
  const ovT = document.getElementById('mbOvTitle');
  const ovD = document.getElementById('mbOvDesc');
  const ovE = document.getElementById('mbOvErr');
  const spin = document.getElementById('mbSpin');
  const retry = document.getElementById('mbRetry');

  if (st && st.running) {
    if (dot) dot.className = 'mb-dot on';
    if (sub) sub.textContent = `Ativo em ${st.url} · Furana delega cada tarefa ao agente ideal`;
    if (ovE) ovE.hidden = true;
    if (retry) retry.hidden = true;
    mountMausbotWebview(st.url);
    if (OMB_POLL) { clearInterval(OMB_POLL); OMB_POLL = null; }
  } else if (st && st.starting) {
    if (dot) dot.className = 'mb-dot';
    if (sub) sub.textContent = 'Iniciando servidor local do OpenMausBot…';
    if (ov) ov.hidden = false;
    if (spin) spin.hidden = false;
    if (retry) retry.hidden = true;
    if (ovT) ovT.textContent = 'Iniciando OpenMausBot…';
    if (ovD) ovD.textContent = 'Subindo o servidor local e preparando a equipe de agentes da Furana.';
    if (!OMB_POLL) OMB_POLL = setInterval(() => refreshMausbotStatus(false), 1200);
  } else {
    if (dot) dot.className = 'mb-dot err';
    if (sub) sub.textContent = (st && st.error) || 'OpenMausBot parado';
    if (ov) ov.hidden = false;
    if (spin) spin.hidden = true;
    if (retry) retry.hidden = false;
    if (ovT) ovT.textContent = 'OpenMausBot não está rodando';
    if (ovD) ovD.textContent = (st && st.error) || 'Clique em "Tentar novamente" para iniciar o servidor embutido.';
    if (ovE && st && st.logs && st.logs.length) { ovE.textContent = st.logs.slice(-8).join('\n'); ovE.hidden = false; }
    if (OMB_POLL) { clearInterval(OMB_POLL); OMB_POLL = null; }
  }
}

function syncMausbotHost() {
  const main = document.querySelector('.main');
  const host = document.getElementById('mausbotHost');
  if (!main || !host) return;
  if (tab === 'chat') {
    main.classList.add('mausbot-mode');
    host.hidden = false;
    initMausbotDom();
    refreshMausbotStatus(true);
  } else {
    main.classList.remove('mausbot-mode');
    host.hidden = true;
    if (OMB_POLL) { clearInterval(OMB_POLL); OMB_POLL = null; }
  }
}

function vChat() {
  return '';
}

/* ---------- Personalizar ---------- */
/* ---------- Inventário da Loja do Furana (fica em "Meu Furana"). Só o dono por enquanto (inventory.js) ---------- */
var PINV = { ok: false, owned: [], equip: {}, gifts: [], slot: 'tudo', reveal: null, opening: '', syncing: false, msg: '', msgOk: false };
const pItem = (id) => (window.LOJA && LOJA.byId[id]) || null;
const pPieces = (ids) => ids.flatMap((id) => { const i = pItem(id); return i && i.itens ? i.itens : [id]; }).filter((id, n, a) => pItem(id) && a.indexOf(id) === n);
const pThumb = (i, n) => (i.slot === 'emoji' ? `<span style="font-size:${Math.round(n / 2.6)}px">${i.emojis[0]}</span>` : LOJA.wear({ [i.slot]: i.id }, { base: { ...K(), accessory: 'none' }, size: n, mood: 'happy', uid: 'pi' + i.id + n }));
function pinvSet(x) { if (!x) return; for (const k of ['ok', 'owned', 'equip', 'gifts']) if (k in x) PINV[k] = x[k]; }
(function pinvCss() { const s = document.createElement('style'); s.textContent = `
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
.pvcol{display:flex;flex-direction:column;gap:14px;min-width:0}.pvcol .pv{position:static}.pvcol .pinv{margin:0}
.pvcol .pinv-grid{grid-template-columns:repeat(auto-fill,minmax(88px,1fr))}.pvcol .pinv-h{flex-direction:column;align-items:stretch;gap:8px}.pvcol .pinv-h .sp{display:none}
.pvcol .pinv-h h2{text-transform:none;letter-spacing:0;color:var(--fg);font-size:17px;margin:0}.pvcol .pinv-b{width:100%;justify-content:center;border-radius:9999px;padding:9px 14px}
.pinv{border-radius:18px;padding:16px;margin:4px 0 18px;background:var(--card);border:1px solid var(--line)}
.pinv-h{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px}.pinv-h h2{margin:0;font-size:18px;color:var(--fg)}.pinv-h small{color:var(--fg2);font-size:12px}.pinv-h .sp{flex:1}
.pinv-b{display:inline-flex;align-items:center;gap:6px;padding:8px 14px;border-radius:999px;border:1px solid var(--line);background:var(--ctrl);color:var(--fg);font-weight:600;font-size:12.5px;cursor:pointer}
.pinv-b:hover{background:var(--ctrl-hover);border-color:var(--hairline)}.pinv-b.loja{background:var(--btn-pri-bg);color:var(--btn-pri-fg);border-color:transparent}.pinv-b:disabled{opacity:.6}
.pinv-msg{font-size:12px;color:var(--fg2);margin:-4px 0 10px}.pinv-msg.ok{color:var(--success);font-weight:700}
.pinv-gift{display:flex;align-items:center;gap:12px;padding:10px 14px;border-radius:14px;background:color-mix(in srgb,var(--red) 10%,var(--card2));border:1px solid color-mix(in srgb,var(--red) 35%,transparent);margin-bottom:12px}.pinv-gift b{flex:1}
.pinv-slots{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}.pinv-slots button{font-size:11.5px;font-weight:600;padding:5px 11px;border-radius:999px;background:var(--ctrl);border:1px solid var(--line);color:var(--fg2);cursor:pointer}.pinv-slots button.on{background:var(--btn-pri-bg);color:var(--btn-pri-fg);border-color:transparent}
.pinv-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px}
.pinv-it{position:relative;border-radius:14px;padding:8px 6px 9px;background:var(--inset);border:1.5px solid var(--line);display:flex;flex-direction:column;align-items:center;gap:2px;cursor:pointer;color:var(--fg);text-align:center}
.pinv-it:hover{border-color:var(--rc)}.pinv-it.eq{border-color:var(--fg);background:var(--card2)}
.pinv-it .th{height:60px;margin-bottom:12px;display:grid;place-items:center}.pinv-it b{font-size:11px;line-height:1.2;color:var(--fg)}.pinv-it small{font-size:9.5px;color:var(--rc);font-weight:800;text-transform:uppercase;letter-spacing:.04em}
.pinv-it .ck{position:absolute;top:6px;right:7px;font-size:10px;background:var(--btn-pri-bg);color:var(--btn-pri-fg);border-radius:999px;padding:0 5px;font-weight:800}
.pinv-empty{color:var(--fg2);font-size:12.5px;padding:10px 2px}
.pinv-rev{position:relative;text-align:center;padding:10px 0 4px;overflow:hidden}
.pinv-rev .rays{position:absolute;left:50%;top:90px;width:340px;height:340px;margin:-170px 0 0 -170px;background:repeating-conic-gradient(#FFD25A22 0 10deg,transparent 10deg 20deg);border-radius:50%;animation:pspin 12s linear infinite;-webkit-mask:radial-gradient(circle,#000 30%,transparent 70%)}@keyframes pspin{to{transform:rotate(360deg)}}
.pinv-rev .rk{position:relative;display:grid;place-items:center;margin:16px 0 26px}.pinv-rev h2{position:relative;margin:0 0 6px;font-size:24px}
.pinv-rev .its{position:relative;display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin-bottom:12px}.pinv-rev .its span{font-size:12px;font-weight:800;padding:3px 10px;border-radius:999px;border:1px solid var(--rc);background:var(--card2);color:var(--fg)}
.pinv-rev .bt{position:relative;display:flex;gap:8px;justify-content:center}`; document.head.appendChild(s); })();
function pinvHTML() {
  if (!PINV.ok || !window.LOJA) return '';
  const R = PINV.reveal;
  if (R) {
    const its = R.map(pItem).filter(Boolean), eq = {}; pPieces(R).forEach((id) => { const i = pItem(id); if (i.slot !== 'emoji') eq[i.slot] = id; });
    return `<div class="pinv"><div class="pinv-rev"><div class="rays"></div><div class="rk">${LOJA.wear(eq, { base: { ...K(), accessory: 'none' }, size: 150, mood: 'love', uid: 'prev' })}</div>
      <h2>Você ganhou!</h2><div class="its">${its.map((i) => `<span style="--rc:${LOJA.RAR[i.r].c}">${esc(i.nome)}</span>`).join('')}</div>
      <div class="bt"><button class="btn" data-pinv="later">Depois</button><button class="btn pri" data-pinv="wearall">Vestir agora</button></div></div></div>`;
  }
  const owned = pPieces(PINV.owned).map(pItem).filter(Boolean);
  const slots = ['tudo', ...Object.keys(LOJA.SLOTS).filter((s) => owned.some((i) => i.slot === s))];
  const sel = slots.includes(PINV.slot) ? PINV.slot : 'tudo';
  const L = owned.filter((i) => sel === 'tudo' || i.slot === sel).sort((a, b) => Object.keys(LOJA.RAR).indexOf(b.r) - Object.keys(LOJA.RAR).indexOf(a.r));
  const g = PINV.gifts;
  return `<div class="pinv"><div class="pinv-h"><h2>🎒 Inventário</h2><small>${owned.length} ${owned.length === 1 ? 'item' : 'itens'} · toque para vestir ou tirar</small><span class="sp"></span>
      <button class="pinv-b loja" data-pinv="loja">🛍️ Abrir a Loja</button><button class="pinv-b" data-pinv="sync"${PINV.syncing ? ' disabled' : ''}>${PINV.syncing ? 'Buscando…' : '🔄 Buscar minhas compras'}</button></div>
    ${PINV.msg ? `<div class="pinv-msg${PINV.msgOk ? ' ok' : ''}">${esc(PINV.msg)}</div>` : ''}
    ${g.length ? `<div class="pinv-gift"><span style="font-size:26px">🎁</span><b>${g.length > 1 ? g.length + ' presentes' : 'Um presente'} esperando você</b><button class="btn pri sm" data-pinv="open"${PINV.opening ? ' disabled' : ''}>${PINV.opening ? 'Abrindo…' : 'Abrir'}</button></div>` : ''}
    ${owned.length ? `<div class="pinv-slots">${slots.map((s) => `<button class="${s === sel ? 'on' : ''}" data-pinvslot="${s}">${s === 'tudo' ? 'Tudo' : LOJA.SLOTS[s]}</button>`).join('')}${Object.keys(PINV.equip).length ? '<button data-pinv="offall">Tirar tudo</button>' : ''}</div>
      <div class="pinv-grid">${L.map((i) => { const on = PINV.equip[i.slot] === i.id; return `<button class="pinv-it${on ? ' eq' : ''}" style="--rc:${LOJA.RAR[i.r].c}" data-pinvwear="${i.id}">${on ? '<span class="ck">✓</span>' : ''}<div class="th">${pThumb(i, 64)}</div><small>${LOJA.RAR[i.r].n}</small><b>${esc(i.nome)}</b></button>`; }).join('')}</div>`
      : '<div class="pinv-empty">Você ainda não tem itens. Toque em "Abrir a Loja": o que você comprar lá chega aqui sozinho como presente 🎁</div>'}
  </div>`;
}
const pinvRe = () => { if (S && (tab === 'look' || tab === 'kobi')) render(true); };
api.invGet && api.invGet().then((x) => { pinvSet(x); pinvRe(); }).catch(() => {});
// voltou da loja (navegador) para cá: o que foi comprado lá já está no inventário, então atualiza (só se mudou)
const pinvKey = () => JSON.stringify([PINV.owned, PINV.equip, PINV.gifts.map((g) => g.id)]);
window.addEventListener('focus', () => { if (!api.invGet || !PINV.ok) return; const a = pinvKey(); api.invGet().then((x) => { pinvSet(x); if (pinvKey() !== a) { if (PINV.gifts.length) { PINV.msg = PINV.gifts.length > 1 ? `Chegaram ${PINV.gifts.length} presentes da loja! 🎁` : 'Chegou um presente da loja! 🎁'; PINV.msgOk = true; } pinvRe(); } }).catch(() => {}); });
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-pinv], [data-pinvslot], [data-pinvwear]'); if (!b) return; e.stopPropagation(); const d = b.dataset;
  if (d.pinvslot) { PINV.slot = d.pinvslot; pinvRe(); return; }
  if (d.pinvwear) { const i = pItem(d.pinvwear); if (!i) return; api.invEquip(i.slot, PINV.equip[i.slot] === i.id ? null : i.id).then((x) => { pinvSet(x); pinvRe(); }); return; }
  const a = d.pinv;
  if (a === 'loja') { api.invLoja(); PINV.msg = 'Abri a loja no navegador. O que você comprar lá chega aqui sozinho como presente 🎁'; PINV.msgOk = false; pinvRe(); }
  else if (a === 'sync') {
    if (PINV.syncing) return; PINV.syncing = true; PINV.msg = ''; pinvRe();
    const fim = (r) => { PINV.syncing = false; PINV.msgOk = !!(r && r.novos); PINV.msg = !r ? 'Não consegui buscar agora.' : r.erro ? r.erro : r.novos ? (r.novos > 1 ? `Chegaram ${r.novos} presentes! 🎁` : 'Chegou um presente! 🎁') : r.cedo ? 'Acabei de buscar. Espere uns segundos.' : 'Nenhuma compra nova.'; pinvSet(r); pinvRe(); };
    api.invSync().then(fim, () => fim(null));
  } else if (a === 'open') {
    const g = PINV.gifts[0]; if (!g || PINV.opening) return; PINV.opening = g.id; pinvRe();
    api.invOpen(g.id, pPieces(g.itens)).then((r) => { PINV.opening = ''; if (r && r.ok) { PINV.reveal = g.itens; PINV.gifts = PINV.gifts.filter((x) => x.id !== g.id); } return api.invGet(); }).then((x) => { pinvSet(x); PINV.msg = ''; pinvRe(); });
  } else if (a === 'later') { PINV.reveal = null; pinvRe(); }
  else if (a === 'wearall') { const m = {}; pPieces(PINV.reveal || []).forEach((id) => { const i = pItem(id); if (i && i.slot !== 'emoji') m[i.slot] = id; }); PINV.reveal = null; api.invEquipMany(m).then((x) => { pinvSet(x); pinvRe(); }); }
  else if (a === 'offall') { Promise.all(Object.keys(PINV.equip).map((s) => api.invEquip(s, null))).then(() => api.invGet()).then((x) => { pinvSet(x); pinvRe(); }); }
}, true);
function vLook() {
  const k = K();
  return `<h1>Personalizar ${esc(name())}</h1><div class="lead">Deixe o ${esc(name())} do seu jeito — as mudanças aparecem na hora no topo da tela.</div>
  <div class="custom"><div class="pvcol"><div class="pv"><div class="stage" id="pvKobi">${kobi(200, previewMood, 'pv')}</div>
    <div class="moods">${Object.entries(KOBI.MOODS).map(([m, l]) => `<button class="${previewMood === m ? 'on' : ''}" data-mood="${m}">${l}</button>`).join('')}</div></div>
    ${pinvHTML()}</div>
  <div>
    <div class="group"><div class="row"><div class="lbl"><b>Nome</b><span>Você chama ele assim: "Ei, ${esc(name())}". Trocou? Grave o chamado novo em Voz → Gravar meu chamado.</span></div><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><input class="inp" id="nameInp" data-setchange="notchName" maxlength="20" value="${esc(name())}" style="width:150px"><button class="btn sm pri" data-act="namesave">Salvar</button><button class="btn sm" data-act="vpgo" title="Gravar o chamado com o nome novo">🎙️ Gravar chamado</button></div></div></div>
    <h2>Rosto</h2><div class="group"><div class="row" style="display:block"><div class="tiles">${[['classic', 'Clássico'], ['mini', 'Minimalista ✨']].map(([f, l]) => `<button class="tile${(k.face || 'classic') === f ? ' on' : ''}" data-kset="face|${f}">${KOBI.svg({ ...k, size: 54, face: f, accessory: 'none', uid: 'f' + f, blink: false })}${l}</button>`).join('')}</div></div></div>
    <h2>Corpo</h2><div class="group"><div class="row" style="display:block"><div class="swatches">${KOBI.BODIES.map(([n, a, b]) => `<button class="swb${k.body === a ? ' on' : ''}" title="${n}" style="background:linear-gradient(180deg,${a},${b})" data-body="${a}|${b}"></button>`).join('')}
      <input type="color" class="colorin" data-color="kobi.body" value="${k.body}" title="Cor de cima"><input type="color" class="colorin" data-color="kobi.body2" value="${k.body2}" title="Cor de baixo"></div></div>
      <div class="row"><div class="lbl"><b>Visor</b></div><div class="swatches">${['#1B1E2B', '#000000', '#2B1B3A', '#0F2A2A', '#3A1B1B', '#F4F7FF'].map((c) => `<button class="swb${k.visor === c ? ' on' : ''}" style="background:${c}" data-kset="visor|${c}"></button>`).join('')}<input type="color" class="colorin" data-color="kobi.visor" value="${k.visor}"></div></div></div>
    <h2>Olhos</h2><div class="group"><div class="row"><div class="lbl"><b>Cor</b></div><div class="swatches">${KOBI.EYE_COLORS.map((c) => `<button class="swb${k.eye === c ? ' on' : ''}" style="background:${c}" data-kset="eye|${c}"></button>`).join('')}<input type="color" class="colorin" data-color="kobi.eye" value="${k.eye}"></div></div>
      <div class="row" style="display:block"><div class="tiles">${Object.entries(KOBI.EYES).map(([e, l]) => `<button class="tile${k.eyeStyle === e ? ' on' : ''}" data-kset="eyeStyle|${e}">${KOBI.svg({ ...k, size: 54, eyeStyle: e, accessory: 'none', uid: 'e' + e, blink: false })}${l}</button>`).join('')}</div></div></div>
    <h2>Acessório</h2><div class="group"><div class="row" style="display:block"><div class="tiles">${Object.entries(KOBI.ACCESSORIES).map(([a, l]) => `<button class="tile${k.accessory === a ? ' on' : ''}" data-kset="accessory|${a}">${KOBI.svg({ ...k, size: 54, accessory: a, uid: 'a' + a, blink: false })}${l}</button>`).join('')}</div></div>
      <div class="row"><div class="lbl"><b>Antena</b></div>${sw('kobi.antenna', k.antenna)}</div></div>
    <h2>Jeito de ser</h2><div class="group">
      <div class="row"><div class="lbl"><b>Tamanho no entalho</b></div><div class="seg">${[['s', 'Pequeno'], ['m', 'Médio'], ['l', 'Grande']].map(([v, l]) => `<button class="${k.size === v ? 'on' : ''}" data-kset="size|${v}">${l}</button>`).join('')}</div></div>
      <div class="row"><div class="lbl"><b>Animações</b><span>Desligue para pausar todas as animações</span></div>${sw('kobi.anim', k.anim)}</div>
      <div class="row"><div class="lbl"><b>Piscar</b></div>${sw('kobi.blink', k.blink)}</div>
      <div class="row"><div class="lbl"><b>Brincadeiras quando parado</b><span>Às vezes persegue uma mosquinha ou brinca com uma bolinha, e cochila se você some por um tempo</span></div>${sw('kobi.idlePlay', k.idlePlay)}</div>
      <div class="row"><div class="lbl"><b>Olhos seguem o mouse</b></div>${rng('kobi.follow', 0, 2, 0.1, k.follow, FMT.x)}</div>
    </div>
    <div class="group" style="margin-top:14px"><div class="row"><div class="lbl"><b>🖥️ Visual do entalho</b><span>Layout, cor de destaque, brilho e o que aparece ao lado do ${esc(name())}: fica em "Entalho", no menu da esquerda.</span></div><button class="btn sm" data-tab="notch">Personalizar o entalho</button></div></div>
  </div></div>`;
}

/* ---------- Cérebro ---------- */
let KEYS = {}, CLOUD = {}, CMODELS = {}, TTS = null, UPD = null, XP = null;
const PROVIDERS = [
  ['ollama', '🧠 IA local', 'Grátis, no seu PC'],
  ['venice', '🎭 Venice AI', 'Privada · multi-modelo'],
  ['openrouter', '🌐 OpenRouter', '+400 modelos · grátis e pagos'],
  ['cloudflare', '☁️ Cloudflare AI', 'Workers AI na borda · tem grátis'],
  ['gemini', '✨ Gemini', 'Google · tem grátis'],
  ['groq', '⚡ Groq', 'Rápido · tem grátis'],
  ['claude', '✳️ Claude', 'Anthropic'],
  ['openai', '🤖 ChatGPT', 'OpenAI'],
  ['perplexity', '🔎 Perplexity', 'Pesquisa com fontes · paga'],
];
const KEY_LINKS = {
  venice: 'https://venice.ai/settings/api',
  openrouter: 'https://openrouter.ai/keys',
  cloudflare: 'https://dash.cloudflare.com/?to=/:account/ai/workers-ai',
  claude: 'https://platform.claude.com/settings/keys',
  openai: 'https://platform.openai.com/api-keys',
  gemini: 'https://aistudio.google.com/apikey',
  groq: 'https://console.groq.com/keys',
  perplexity: 'https://www.perplexity.ai/account/api',
};
const PNAME = { venice: 'Venice AI', openrouter: 'OpenRouter', cloudflare: 'Cloudflare AI', groq: 'Groq', gemini: 'Gemini', claude: 'Claude', openai: 'ChatGPT', perplexity: 'Perplexity', ollama: 'IA do PC' };
const KEY_HOW = {
  venice: 'Entre na sua conta em <b>venice.ai</b> (Settings → API) e clique em <b>Generate New API Key</b>. Dá acesso a modelos privados, visão, ferramentas, imagens e todos os agentes.',
  openrouter: 'Entre em <b>openrouter.ai/keys</b> e clique em <b>Create Key</b>. Uma única chave dá acesso a +400 modelos (inclusive modelos <code>:free</code> grátis), agentes, visão e Conselho.',
  cloudflare: 'No painel da <b>Cloudflare</b> (Workers AI → Use REST API), crie um <b>API Token</b> com permissão <i>Workers AI: Read</i>. O <b>Account ID</b> pode ser preenchido abaixo (ou colado como <code>ACCOUNT_ID:API_TOKEN</code>).',
  groq: 'Entre (pode ser com o Google) e clique em <b>Create API Key</b>.',
  gemini: 'Entre com sua conta Google e clique em <b>Criar chave de API</b>.',
  claude: 'Entre na sua conta e clique em <b>Create Key</b>. É pago por uso.',
  openai: 'Entre na sua conta e clique em <b>Create new secret key</b>. É pago por uso.',
  perplexity: 'Entre na sua conta, adicione créditos e clique em <b>Generate API key</b>. É pago por uso (quem assina o Perplexity Pro ganha US$ 5 por mês).',
};
function keyCard(p, desc) {
  const key = KEYS[p]; const free = p === 'groq' || p === 'gemini' || p === 'cloudflare' || p === 'openrouter';
  if (key && changingKey !== p) return `<div class="kcard ok${justConnected === p ? ' pop' : ''}"><i>✓</i><div class="kt"><b>${PNAME[p]} conectada</b><span>${desc}${p === 'cloudflare' && S.settings.ai && S.settings.ai.cloudflareAccountId ? ' · Account ID: ' + esc(String(S.settings.ai.cloudflareAccountId).slice(0, 8)) + '…' : ''}</span></div><button class="btn sm" data-act="changekey" data-p="${p}">Trocar</button><button class="btn sm red" data-act="delkey" data-p="${p}">Remover</button></div>`;
  const cfAccRow = p === 'cloudflare' ? `<div class="krow" style="margin-bottom:6px"><input class="inp" id="cf-acc-id" data-setchange="ai.cloudflareAccountId" value="${esc((S.settings.ai && S.settings.ai.cloudflareAccountId) || '')}" placeholder="Account ID da Cloudflare (32 caracteres — opcional se usar ACCOUNT_ID:TOKEN)"></div>` : '';
  return `<div class="kcard"><div class="kh"><b>${PNAME[p]}</b><span class="tag ${free ? 'ok' : ''}">${free ? 'Tem grátis' : 'Pago'}</span><span class="muted">${desc}</span></div>
    ${p === 'groq' ? groqTip() : ''}
    <div class="kstep"><span class="kn">1</span><div>${KEY_HOW[p]}</div><button class="btn sm" data-ext="${KEY_LINKS[p]}">Pegar a chave${free ? ' grátis' : ''} ↗</button></div>
    <div class="kstep"><span class="kn">2</span><div>Copie a chave e cole aqui (conecta sozinho):</div></div>
    ${cfAccRow}
    <div class="krow"><input class="inp" id="apikey-${p}" type="password" placeholder="${p === 'cloudflare' ? 'API Token da Cloudflare (ou ACCOUNT_ID:TOKEN)' : 'Cole a chave aqui'}"><button class="btn pri sm" data-act="savekey" data-p="${p}">${savingKey === p ? 'Conectando…' : 'Conectar'}</button>${key ? '<button class="btn sm" data-act="cancelkey">Cancelar</button>' : ''}</div>
    ${keyErr && keyErrP === p ? `<div class="tag warn" style="margin-top:8px">${esc(keyErr)}</div>` : ''}</div>`;
}
// aviso no cartão da Groq (quando ela ainda não está conectada): é com ela que o Furana entende melhor a voz
const groqTip = () => `<div class="ktip">🎙️ <span><b>É com a Groq que o ${esc(name())} entende melhor o que você fala.</b> Mesmo com outra IA conectada, vale conectar a Groq também: é grátis e leva 1 minuto.</span></div>`;
function brainMode() { const a = S.settings.ai; return a.autoFree ? 'auto' : (a.provider || 'ollama') === 'ollama' ? 'local' : 'pick'; }
function brainStatus() {
  const a = S.settings.ai, m = brainMode(), prov = a.provider || 'ollama';
  if (m === 'auto') { const n = ['groq', 'gemini'].filter((p) => KEYS[p]); return n.length ? { ok: true, t: 'Funcionando no automático grátis', s: n.map((p) => PNAME[p]).join(' + ') + (n.length < 2 ? (n[0] === 'groq' ? ' · conecte também o Gemini para nunca ficar sem' : ' · conecte também a Groq: é com ela que o Furana entende melhor a sua voz') :' · se uma bater no limite, ele troca sozinho') } : { ok: false, t: 'Falta conectar uma IA grátis', s: 'Conecte a Groq abaixo — leva 1 minuto e é grátis.' }; }
  if (m === 'local') return AI && AI.running && (AI.models || []).length ? { ok: true, t: 'Funcionando no seu PC', s: 'Modelo: ' + a.model } : { ok: false, t: 'A IA do PC ainda não está pronta', s: 'Siga os passos abaixo (instalar e baixar o cérebro).' };
  return KEYS[prov] ? { ok: true, t: 'Funcionando com ' + PNAME[prov], s: a.cloudModel ? 'Modelo: ' + a.cloudModel : 'Escolha o modelo abaixo' } : { ok: false, t: 'Falta conectar o ' + PNAME[prov], s: 'Cole a chave abaixo.' };
}
/* ---------- Google Antigravity (tarefas pesadas) ---------- */
let AG = null, AGLOAD = false, AGUSAGE = null, AGTEST = null, AGBUSY = '', AGQ = 'Responda apenas: conectado!';
async function loadAG(force) {
  if (AGLOAD && !force) return;
  AGLOAD = true;
  try {
    const st = await api.agStatus(!!force);
    if (st && st.found && !(st.models || []).length) { const m = await api.agModels(!!force); if (m) st.models = m.models || []; }
    AG = st || { found: false };
  } catch { AG = { found: false, error: 'Não consegui falar com o Antigravity agora.' }; }
  AGLOAD = false;
  if (tab === 'brain') render(true);
}
function agModelOptions(st) {
  const groups = {};
  for (const m of st.models || []) (groups[m.group || 'Outros'] = groups[m.group || 'Outros'] || []).push(m);
  return Object.entries(groups).map(([g, L]) => `<optgroup label="${esc(g)}">${L.map((m) => `<option value="${esc(m.id)}"${st.model === m.id ? ' selected' : ''}>${esc(m.label || m.id)}</option>`).join('')}</optgroup>`).join('');
}
function agSec() {
  const a = S.settings.antigravity || {};
  if (AG === null) { loadAG(false); return sec('ag', '🚀', 'Google Antigravity', 'verificando a conexão…', '<div class="muted">Procurando o Antigravity CLI neste PC…</div>'); }
  if (!AG.found) return sec('ag', '🚀', 'Google Antigravity — tarefas pesadas', 'não instalado', `
    <div class="ktip">🚀 <span><b>O Antigravity é o "funcionário" que faz tarefas pesadas:</b> cria projetos, mexe em vários arquivos, roda comandos e pesquisa. Ele usa a sua conta Google (sem chave de API).</span></div>
    <div class="row"><div class="lbl"><b>Instalar o Antigravity CLI</b><span>Baixa e instala sozinho no Linux/macOS. No Windows, instale pelo app do Antigravity.</span></div><button class="btn pri sm" data-act="aginstall">⬇ Instalar</button><button class="btn sm" data-act="agload">Já instalei</button></div>
    ${AG.error ? `<div class="tag warn" style="margin-top:8px">${esc(AG.error)}</div>` : ''}`);
  const dir = AG.dir || a.dir || '';
  const shortDir = dir ? String(dir).split(/[\\/]/).filter(Boolean).slice(-2).join('/') : 'Escolher pasta';
  const usageTxt = AGUSAGE ? (AGUSAGE.ok ? String(AGUSAGE.text || '').replace(/\s*\n+\s*/g, ' · ').slice(0, 500) : String(AGUSAGE.error || 'Não consegui ver a cota.')) : '';
  return sec('ag', '🚀', 'Google Antigravity — tarefas pesadas', AG.ok ? `${(AG.models || []).length} modelos · ${AG.model || ''}` : 'instalado · entre na conta', `
    <div class="kcard ${AG.ok ? 'ok' : ''}"><i>${AG.ok ? '✓' : '!'}</i><div class="kt"><b>${AG.ok ? 'Antigravity conectado' : 'Antigravity instalado'}</b><span>${AG.ok ? 'Usa a sua conta Google, sem chave de API. O modelo escolhido aqui é o que faz as tarefas pesadas.' : 'Falta entrar na conta uma vez. Abra o terminal, faça o login e volte.'}</span></div>
      <button class="btn sm" data-act="agload">Atualizar</button>${AG.ok ? '' : '<button class="btn pri sm" data-act="aglogin">Entrar na conta</button>'}</div>
    ${AG.ok ? `<div class="row"><div class="lbl"><b>Modelo do Antigravity</b><span>Modelos com "high/xhigh" pensam mais e são melhores em tarefas difíceis; "low" é mais rápido.</span></div>
      <select class="inp" data-selchange="antigravity.model" style="max-width:340px">${agModelOptions(AG)}</select></div>` : ''}
    <div class="row"><div class="lbl"><b>Pasta de trabalho</b><span>Onde ele cria e mexe nos arquivos. Sem escolher, usa a pasta Furana → Antigravity dentro da sua pasta pessoal.</span></div><button class="btn sm" data-act="agpick">📁 ${esc(shortDir)}</button></div>
    <div class="row"><div class="lbl"><b>Deixar fazer sozinho</b><span>Cria arquivos e roda comandos sem pedir confirmação a cada passo. Desligue para ele perguntar.</span></div>${sw('antigravity.autoApprove', a.autoApprove !== false)}</div>
    <div class="row"><div class="lbl"><b>Responder quando a outra IA não der conta</b><span>Se o cérebro principal falhar ou não estiver conectado, o Antigravity responde no lugar dele.</span></div>${sw('antigravity.chatFallback', a.chatFallback !== false)}</div>
    <div class="row"><div class="lbl"><b>Antigravity ligado</b><span>Desligado, o ${esc(name())} usa só o cérebro normal e o Claude Code.</span></div>${sw('antigravity.enabled', a.enabled !== false)}</div>
    <div class="row" style="display:block"><div class="lbl" style="margin-bottom:8px"><b>Testar de verdade</b><span>Peça algo simples, como criar uma pasta com um arquivo. A resposta aparece aqui e o resultado fica na pasta de trabalho.</span></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><input class="inp" id="agtestq" data-key="agtestq" value="${esc(AGQ)}" style="flex:1;min-width:220px" placeholder="Ex.: crie uma pasta teste-agy com um arquivo oi.txt"><button class="btn pri sm" data-act="agtest">${AGBUSY === 'test' ? '⏳ Rodando…' : '▶ Testar'}</button><button class="btn sm" data-act="agusage">${AGBUSY === 'usage' ? '⏳…' : 'Ver cota'}</button>${AG.busy ? '<button class="btn sm red" data-act="agstop">■ Parar</button>' : ''}</div></div>
    ${usageTxt ? `<div class="tag ${AGUSAGE.ok ? 'ok' : 'warn'}" style="margin-top:8px;white-space:pre-wrap">${esc(usageTxt)}</div>` : ''}
    ${AGTEST ? `<div class="testres ${AGTEST.ok ? 'ok' : 'bad'}"><div class="th"><b>${AGTEST.ok ? '✓ Funcionou' : '✗ Deu erro'}</b><span>${esc(AGTEST.model || '')}${AGTEST.ms ? ' · ' + (AGTEST.ms / 1000).toFixed(1) + ' s' : ''}</span></div><p>${esc(String(AGTEST.text || AGTEST.error || '').slice(0, 1500))}</p></div>` : ''}`);
}
let OMB_BRAIN = null, OMB_BRAIN_BUSY = false, REPOS_ST = null;
async function loadOmbBrain() {
  if (!api.ombBrainStatus) return;
  try {
    OMB_BRAIN = (await api.ombBrainStatus()) || {};
    if (tab === 'brain') render(true);
  } catch { OMB_BRAIN = {}; }
}
async function loadReposStatus() {
  if (!api.reposStatus) return;
  try {
    REPOS_ST = (await api.reposStatus()) || {};
    if (tab === 'brain') render(true);
  } catch { REPOS_ST = {}; }
}
async function syncOmbBrain(opts) {
  if (!api.ombSyncBrain || OMB_BRAIN_BUSY) return null;
  OMB_BRAIN_BUSY = true;
  if (tab === 'brain') render(true);
  try {
    const res = await api.ombSyncBrain(opts || {});
    if (res) OMB_BRAIN = res;
    return res;
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    OMB_BRAIN_BUSY = false;
    if (tab === 'brain') render(true);
  }
}
async function testGeminiFromPanel() {
  if (!api.ombTestGemini || OMB_BRAIN_BUSY) return null;
  OMB_BRAIN_BUSY = true;
  if (tab === 'brain') render(true);
  try {
    const res = await api.ombTestGemini();
    if (res && res.brainSync) OMB_BRAIN = { ...res.brainSync, geminiReport: res };
    else if (res) OMB_BRAIN = { ...(OMB_BRAIN || {}), geminiReport: res };
    return res;
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    OMB_BRAIN_BUSY = false;
    if (tab === 'brain') render(true);
  }
}
function mausbotBrainHTML(m) {
  const isFast = m !== 'local' || !!S.settings.perf;
  const bs = OMB_BRAIN || {};
  const rep = bs.geminiReport || null;
  const total = bs.totalBots || 6;
  const active = bs.activeEngine || (isFast ? (KEYS.gemini ? 'gemini' : 'local') : 'local');
  const bots = Array.isArray(bs.bots) ? bs.bots : [];

  let badge = '<span class="tag ok">🧠 Modo Local (Ollama)</span>';
  let sub = 'Agentes locais no seu PC (Furana/Operador/Criativo: Qwen 3.5 4B · Dev/Pesquisador: Qwen 3.5 9B · Cybersegurança: WhiteRabbitNeo).';
  let btn = `<button class="btn pri sm" data-act="ombfast"${OMB_BRAIN_BUSY ? ' disabled' : ''}>${OMB_BRAIN_BUSY ? '⏳ Testando Gemini…' : '⚡ IA rápida (Testar Gemini)'}</button>`;

  if (isFast) {
    if (OMB_BRAIN_BUSY) {
      badge = '<span class="tag warn">⏳ Testando API do Gemini…</span>';
      sub = 'Verificando conexão, listando todas as IAs disponíveis e escolhendo o melhor modelo por tarefa (low/medium).';
      btn = '<button class="btn sm" disabled>⏳ Testando…</button>';
    } else if (active === 'gemini') {
      const msTxt = rep && rep.ok && rep.ms ? ` · API OK (${rep.ms} ms)` : '';
      badge = `<span class="tag ok">⚡ ${bs.geminiCount || total}/${total} agentes no Gemini${msTxt}</span>`;
      sub = 'Roteamento inteligente ativo: melhor modelo Gemini para cada tarefa (com fallback automático para Groq se o Gemini ficar indisponível).';
      btn = `<button class="btn sm" data-act="ombtestgem">🧪 Testar API & IAs</button><button class="btn sm" data-act="ombsync">🔄 Reotimizar</button><button class="btn sm" data-act="omblocal">🧠 Voltar pro PC</button>`;
    } else if (active === 'venice') {
      const msTxt = rep && rep.ok && rep.ms ? ` · API OK (${rep.ms} ms)` : '';
      badge = `<span class="tag ok">🎭 ${bs.veniceCount || total}/${total} agentes na Venice AI${msTxt}</span>`;
      sub = 'Todos os agentes do MausBot, visão, imagens, Conselho e memória rodando na API privada da Venice AI com o melhor modelo por tarefa.';
      btn = `<button class="btn sm" data-act="ombtestgem">🧪 Testar Venice AI</button><button class="btn sm" data-act="ombsync">🔄 Reotimizar</button><button class="btn sm" data-act="omblocal">🧠 Voltar pro PC</button>`;
    } else if (active === 'openrouter') {
      const msTxt = rep && rep.ok && rep.ms ? ` · API OK (${rep.ms} ms)` : '';
      badge = `<span class="tag ok">🌐 ${bs.openrouterCount || total}/${total} agentes na OpenRouter${msTxt}</span>`;
      sub = 'Todos os agentes do MausBot, visão, Conselho e pesquisa rodando na OpenRouter com roteamento inteligente por tarefa.';
      btn = `<button class="btn sm" data-act="ombtestgem">🧪 Testar OpenRouter</button><button class="btn sm" data-act="ombsync">🔄 Reotimizar</button><button class="btn sm" data-act="omblocal">🧠 Voltar pro PC</button>`;
    } else if (active === 'cloudflare') {
      const msTxt = rep && rep.ok && rep.ms ? ` · API OK (${rep.ms} ms)` : '';
      badge = `<span class="tag ok">☁️ ${bs.cloudflareCount || total}/${total} agentes na Cloudflare AI${msTxt}</span>`;
      sub = 'Todos os agentes do MausBot, visão, Conselho e pesquisa rodando no Cloudflare Workers AI.';
      btn = `<button class="btn sm" data-act="ombtestgem">🧪 Testar Cloudflare AI</button><button class="btn sm" data-act="ombsync">🔄 Reotimizar</button><button class="btn sm" data-act="omblocal">🧠 Voltar pro PC</button>`;
    } else if (active === 'groq') {
      const msTxt = rep && rep.ok && rep.ms ? ` · API OK (${rep.ms} ms)` : '';
      badge = `<span class="tag ok">⚡ ${bs.groqCount || total}/${total} agentes no Groq (Fallback)${msTxt}</span>`;
      sub = 'Gemini indisponível — fallback automático ativado no Groq com o melhor modelo disponível para cada agente.';
      btn = `<button class="btn sm" data-act="ombtestgem">🧪 Testar Gemini/Groq</button><button class="btn sm" data-act="ombsync">🔄 Reotimizar</button><button class="btn sm" data-act="omblocal">🧠 Voltar pro PC</button>`;
    } else if (!KEYS.gemini && !bs.hasGeminiKey && !KEYS.groq && !bs.hasGroqKey && !KEYS.venice && !bs.hasVeniceKey && !KEYS.openrouter && !bs.hasOpenRouterKey && !KEYS.cloudflare && !bs.hasCloudflareKey) {
      badge = '<span class="tag warn">! Falta conectar a chave do Gemini</span>';
      sub = 'Conecte sua chave gratuita do Gemini para testar a API, listar os modelos disponíveis e mudar todos os agentes.';
      btn = '<button class="btn pri sm" data-act="ombconnectgem">🔑 Conectar Gemini agora</button>';
    } else {
      badge = `<span class="tag warn">${rep && !rep.ok ? '✗ Erro na API Gemini' : '⏳ Pronto para testar Gemini'}</span>`;
      sub = bs.lastError || (rep && rep.error) || `Clique para testar a API do Gemini e distribuir os ${total} agentes (low/medium).`;
      btn = `<button class="btn pri sm" data-act="ombsync">⚡ Testar & Aplicar Gemini</button>`;
    }
  }

  // Tabela por agente/tarefa mostrando modelo + esforço (sempre low ou medium no Gemini)
  const agentRows = bots.length ? `<div class="row" style="display:block;padding-top:8px">
    <div class="lbl" style="margin-bottom:6px"><b>🎯 Modelo escolhido por tarefa (sempre em low ou medium)</b></div>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:6px">
      ${bots.map((x) => `<div style="padding:7px 10px;border-radius:10px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);font-size:12px">
        <div style="display:flex;justify-content:space-between;gap:6px;align-items:center"><b>${esc(x.name)}</b><span class="tag ${x.engine === 'gemini' ? 'ok' : ''}" style="font-size:10px;padding:1px 6px">${esc(x.effort ? x.effort.toUpperCase() : (x.engine === 'local' ? 'LOCAL' : 'AUTO'))}</span></div>
        <div style="opacity:.88;margin-top:2px;font-family:monospace;font-size:11px">${esc(x.model || '—')}</div>
        ${x.task ? `<div style="opacity:.65;font-size:10.5px;margin-top:2px">${esc(x.task)}</div>` : ''}
      </div>`).join('')}
    </div>
  </div>` : '';

  // Relatório do teste da API Gemini + TODAS as IAs e modelos disponíveis
  let reportHTML = '';
  if (rep) {
    const ais = Array.isArray(rep.availableAis) ? rep.availableAis : [];
    const gModels = Array.isArray(rep.models) ? rep.models : [];
    reportHTML = `<div class="row" style="display:block;border-top:1px solid rgba(255,255,255,.08);padding-top:10px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">
        <b>${rep.ok ? `✓ Teste da API Gemini aprovado (${rep.ms || 0} ms)` : `✗ Falha no teste da API Gemini`}</b>
        <span style="opacity:.7;font-size:11px">${gModels.length} modelo(s) Gemini · ${ais.filter((a) => a.connected).length}/${ais.length} IAs conectadas</span>
      </div>
      ${rep.error ? `<div style="color:#ff8b8b;font-size:12px;margin-bottom:8px">${esc(rep.error)}</div>` : ''}
      ${ais.length ? `<div style="margin-bottom:8px"><div style="font-size:11.5px;opacity:.75;margin-bottom:4px">Todas as IAs disponíveis neste PC:</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px">${ais.map((a) => `<span class="tag ${a.connected ? 'ok' : ''}" style="font-size:11px;opacity:${a.connected ? 1 : 0.55}">${a.connected ? '✓ ' : ''}${esc(a.name)}${a.models && a.models.length ? ` (${a.models.length})` : ''}</span>`).join('')}</div>
      </div>` : ''}
      ${gModels.length ? `<div><div style="font-size:11.5px;opacity:.75;margin-bottom:4px">Todos os modelos Gemini disponíveis na sua chave:</div>
        <div style="display:flex;flex-wrap:wrap;gap:5px">${gModels.map((gm) => {
          const stIcon = gm.tested ? (gm.working ? `✓ ${gm.ms}ms` : '✗ limite') : gm.recommendedEffort;
          const tierTag = gm.tier === 'ultra' ? 'TOP · ULTRA' : gm.tier === 'pro' ? 'TOP · PRO' : gm.tier === 'lite' ? 'LITE' : gm.tier === 'flash' ? 'FLASH' : 'GEMINI';
          return `<span class="tag ${gm.working === true ? 'ok' : gm.working === false ? 'warn' : ''}" title="${esc(gm.roleHint + (gm.probeError ? ' · ' + gm.probeError : ''))}" style="font-size:11px"><b>${tierTag}</b> ${esc(gm.id)} · ${esc(stIcon)}</span>`;
        }).join('')}</div>
      </div>` : ''}
    </div>`;
  }

  return `<h2>Conexão Cérebro ↔ OpenMausBot</h2>
    <div class="group">
      <div class="row">
        <div class="lbl"><b>🤖 Agentes do MausBot</b><span>${sub}</span></div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:flex-end">${badge}${btn}</div>
      </div>
      ${agentRows}
      ${reportHTML}
    </div>`;
}
function reposHubHTML() {
  const r = REPOS_ST || {};
  const items = [
    ['🎬 yt-dlp', r.ytdlp && r.ytdlp.ok ? `✓ v${r.ytdlp.version || 'ativo'}` : 'não encontrado', 'Baixar vídeos MP4, extrair MP3, playlists, legendas e resumir vídeos ("baixa esse reels", "resume esse vídeo do YouTube").'],
    ['📐 diagram-design', r.diagramDesign && r.diagramDesign.ok ? `✓ ${r.diagramDesign.types || 50}+ tipos · MCP` : 'não encontrado', 'Diagramas editoriais HTML/SVG com validador self_check.py ("explica visualmente", "faz um fluxograma", "redesenha esse mermaid").'],
    ['✍️ humanizer', r.humanizer && r.humanizer.ok ? `✓ v${r.humanizer.version || '5.0'}` : 'não encontrado', 'Remove sinais de IA e reescreve natural em PT-BR/EN ("humaniza esse texto", "tira a cara de ChatGPT disso").'],
    ['⚡ superpowers', r.superpowers && r.superpowers.ok ? `✓ ${r.superpowers.count || 15} skills` : 'não encontrado', 'Brainstorming, specs, planos, TDD, debug sistemático e code review ("planeja esse sistema", "investiga esse bug passo a passo").'],
    ['📱 mobile-mcp', r.mobileMcp && r.mobileMcp.ok ? `✓ MCP + ADB (${(r.mobileMcp.devices || []).length} disp.)` : 'não encontrado', 'Controla Android/iOS e emuladores ("meu celular tá conectado?", "tira print do celular", "abre esse link no telefone").'],
  ];
  return sec('repos', '🧩', 'Repositórios GitHub integrados', 'yt-dlp · diagram-design · humanizer · superpowers · mobile-mcp', items.map(([nm, st, desc]) =>
    `<div class="row"><div class="lbl"><b>${nm}</b><span>${desc}</span></div><span class="tag ${st.startsWith('✓') ? 'ok' : 'warn'}">${esc(st)}</span></div>`
  ).join('') + `<div class="row"><div class="lbl"><span>Todos funcionam por comandos diretos ou indiretos tanto na Furana quanto nos agentes do OpenMausBot.</span></div><button class="btn sm" data-act="reposrefresh">🔄 Atualizar status</button></div>`);
}
function vBrain() {
  const a = S.settings.ai; const prov = a.provider || 'ollama'; const m = brainMode(); const st = brainStatus();
  if (STTW === undefined && !IDXING) loadStt();
  if (OMB_BRAIN === null && api.ombBrainStatus) setTimeout(loadOmbBrain, 0);
  if (REPOS_ST === null && api.reposStatus) setTimeout(loadReposStatus, 0);
  const modes = [['auto', '⚡', 'Automático grátis', 'Usa a Groq e o Gemini de graça e troca sozinho quando uma chega no limite.', true], ['pick', '🎯', 'Eu escolho a IA', 'Venice AI, OpenRouter, Cloudflare AI, Gemini, Groq, Claude, ChatGPT ou Perplexity.'], ['local', '🧠', 'No meu PC', 'Funciona sem internet. Precisa de um PC mais forte.']];
  let body = '';
  if (m === 'auto') body = `<h2>Conectar as IAs grátis</h2><div class="kcards">${keyCard('groq', 'A principal: muito rápida. Também deixa o Furana entender sua voz igual ao ChatGPT.')}${keyCard('gemini', 'A reserva: entra quando a Groq chega no limite do dia.')}</div>`;
  else if (m === 'pick') {
    const cm = CMODELS[prov]; const key = KEYS[prov];
    body = `<h2>Qual IA</h2><div class="group"><div class="row" style="display:block"><div class="tiles" style="grid-template-columns:repeat(3,1fr)">${PROVIDERS.filter(([k]) => k !== 'ollama').map(([k, l, d]) => `<button class="tile${prov === k ? ' on' : ''}" data-set="ai.provider" data-v="${k}">${KEYS[k] ? '<span class="badge" title="Conectada">✓</span>' : ''}<span style="font-size:22px">${l.split(' ')[0]}</span><b style="color:var(--fg)">${l.split(' ').slice(1).join(' ')}</b><span>${d}</span></button>`).join('')}</div></div></div>
      ${!KEYS.groq && prov !== 'groq' ? `<div class="kcards">${keyCard('groq', 'Grátis. Motor padrão de transcrição de voz (Groq Whisper API).')}</div>` : ''}
      <div class="kcards">${keyCard(prov, prov === 'venice' ? 'Privada, sem censura e multi-modelo (chat, agentes, visão, imagens e Conselho).' : prov === 'openrouter' ? '+400 modelos (Claude, GPT, Gemini, DeepSeek, Llama e modelos :free) numa única API.' : prov === 'cloudflare' ? 'Cloudflare Workers AI na borda com uso gratuito diário (Llama 3.3, Qwen Coder, GPT-OSS, Llama 4 Scout).' : prov === 'claude' ? 'A mais inteligente.' : prov === 'openai' ? 'O ChatGPT que você já conhece.' : prov === 'gemini' ? 'Do Google, tem uso grátis.' : prov === 'perplexity' ? 'Pesquisa na internet e responde com fontes. Paga à parte, com a sua chave.' : 'Muito rápida, tem uso grátis e transcrição Whisper API.')}</div>
      ${key ? `<div class="group"><div class="row"><div class="lbl"><b>Modelo</b><span>${prov === 'claude' ? 'Opus = mais inteligente · Haiku = mais barato e rápido' : 'Os marcados como "rápido e barato" são ótimos no dia a dia'}</span></div>
        ${cm && cm.ok ? `<select class="inp" data-selchange="ai.cloudModel"><option value="">Escolha…</option>${cm.models.map((x) => `<option value="${esc(x.id)}"${a.cloudModel === x.id ? ' selected' : ''}>${esc(x.label)}</option>`).join('')}</select>` : `<span class="muted">${cm && cm.error ? esc(cm.error) : ''}</span>`}<button class="btn sm" data-act="loadmodels">${cm ? 'Atualizar' : 'Ver modelos'}</button></div>
        ${prov === 'claude' ? `<div class="row"><div class="lbl"><b>Capricho</b><span>Mais capricho = respostas mais pensadas, porém mais lentas e caras</span></div><div class="seg">${[['low', 'Rápido'], ['medium', 'Equilibrado'], ['high', 'Caprichado']].map(([v, l]) => `<button class="${(a.effort || 'low') === v ? 'on' : ''}" data-set="ai.effort" data-v="${v}">${l}</button>`).join('')}</div></div>` : ''}</div>` : ''}`;
  } else body = brainLocal();
  return `<h1>Cérebro</h1><div class="lead">É a inteligência artificial que o ${esc(name())} usa para conversar e entender pedidos difíceis. Os comandos simples (música, volume, timers, abrir apps) funcionam mesmo sem ela.</div>
    <div class="bstatus ${st.ok ? 'ok' : 'warn'}"><span class="bi">${st.ok ? '✓' : '!'}</span><div><b>${st.t}</b><span>${st.s}</span></div></div>
    <h2>Como o ${esc(name())} pensa</h2>
    <div class="bmodes">${modes.map(([k, i, t, d, rec]) => `<button class="bmode${m === k ? ' on' : ''}" data-act="brainmode" data-v="${k}"><span class="bmi">${i}</span><b>${t}${rec ? '<em>Recomendado</em>' : ''}</b><span>${d}</span></button>`).join('')}</div>
    ${body}
    ${mausbotBrainHTML(m)}
    ${reposHubHTML()}
    ${agSec()}
    <h2>Mais opções</h2>
    ${st.ok && m !== 'local' ? sec('test', '▶️', 'Testar esta IA', 'mande uma mensagem e veja a resposta e o tempo', testBoxHTML()) : ''}
    ${sec('perf', '⚡', 'Velocidade', S.settings.perf ? 'modo desempenho ligado' : 'modo desempenho desligado', `<div class="row"><div class="lbl"><b>⚡ Modo desempenho</b><span>O ${esc(name())} responde mais rápido: a IA pensa menos antes de responder, ele percebe mais cedo que você terminou de falar, faz no máximo 1 pesquisa na internet, usa a IA da nuvem em vez da IA do PC e não mostra a animação do cérebro. Em perguntas difíceis ele pode ficar um pouco menos caprichado.</span></div>${sw('perf', !!S.settings.perf)}</div>`)}
    ${sec('persona', '🎭', 'Personalidade', esc((PERSONAS.find(([v]) => v === a.personality) || [, 'jeito de falar'])[1]) + (a.custom ? ' · com instruções extras' : ''), `<div class="row"><div class="seg">${PERSONAS.map(([v, l]) => `<button class="${a.personality === v ? 'on' : ''}" data-set="ai.personality" data-v="${v}">${l}</button>`).join('')}</div></div>
      <div class="row" style="display:block"><div class="lbl" style="margin-bottom:8px"><b>Instruções extras</b><span>Ex.: "Me chame de chefe", "Seja breve", "Fale como pirata"</span></div><textarea class="inp" data-setchange="ai.custom" placeholder="Opcional">${esc(a.custom)}</textarea></div>`)}
    ${sec('mem', '🧠', 'Memória', S.settings.memoryOn === false ? 'desligada' : `${(S.memories || []).length} coisa(s) guardada(s)`, memoryRows())}
    ${sec('perms', '🔐', `O que o ${esc(name())} pode fazer sozinho`, 'permissões', PERMS.map(([k, l, d]) => `<div class="row"><div class="lbl"><b>${l}</b><span>${d}</span></div>${sw('ai.perms.' + k, a.perms[k] !== false)}</div>`).join(''))}
    <div class="group" style="margin-top:8px"><div class="row"><div class="lbl"><b>🎙️ Voz</b><span>Microfone, chamado "Ei, ${esc(name())}", como ele entende sua fala e a voz dele ficam na aba Voz.</span></div><button class="btn sm" data-tab="voice">Abrir Voz</button></div></div>`;
}
function brainTag() {
  const p = S.settings.ai.provider || 'ollama';
  if (S.settings.ai.autoFree && (KEYS.groq || KEYS.gemini || KEYS.venice || KEYS.openrouter || KEYS.cloudflare)) {
    const names = [KEYS.groq && 'Groq', KEYS.gemini && 'Gemini', KEYS.cloudflare && 'Cloudflare AI', KEYS.venice && 'Venice AI', KEYS.openrouter && 'OpenRouter'].filter(Boolean).join(' + ');
    return `<span class="tag ok">🧠 Automático (${names})</span>`;
  }
  if (p !== 'ollama') return KEYS[p] ? `<span class="tag ok">🧠 Usando ${esc((CLOUD[p] || {}).name || p).split(' (')[0].split(' —')[0]}${S.settings.ai.cloudModel && p !== 'claude' ? ' · ' + esc(S.settings.ai.cloudModel) : ''}</span>` : '<span class="tag warn">Cole a chave da IA em Cérebro</span>';
  return AI && !AI.running ? '<span class="tag warn">Modo simples — instale o cérebro para conversar de verdade</span>' : '';
}
let justConnected = '', keyErr = '', keyErrP = '', savingKey = false, changingKey = false;
let TEST = { busy: false, res: null, q: 'Oi! Me conta uma curiosidade rápida.' };
function testBoxHTML() {
  const r = TEST.res;
  return `<div class="row" style="display:block"><div class="lbl" style="margin-bottom:8px"><b>Testar esta IA</b><span>Mande uma mensagem e veja a resposta e o tempo. Troque de IA ou de modelo e compare.</span></div>
    <div style="display:flex;gap:8px"><input class="inp" id="aitestq" data-key="aitestq" value="${esc(TEST.q)}" style="flex:1"><button class="btn pri sm" data-act="aitest">${TEST.busy ? '⏳ Pensando…' : '▶ Testar'}</button></div>
    ${r ? `<div class="testres ${r.ok ? 'ok' : 'bad'}"><div class="th"><b>${r.ok ? '✓ Funcionando' : '✗ Deu erro'}</b><span>${esc(r.model || '')}${r.ms ? ' · ' + (r.ms / 1000).toFixed(1) + ' s' : ''}</span></div><p>${esc(r.text || r.error || '')}</p></div>` : ''}</div>`;
}
async function aiTest() {
  if (TEST.busy) return; const q = document.getElementById('aitestq'); TEST.q = (q && q.value.trim()) || TEST.q;
  TEST.busy = true; TEST.res = null; render(true);
  const a = S.settings.ai; TEST.res = { ...(await api.aiTest(a.provider, a.cloudModel, TEST.q)), provider: a.provider }; TEST.busy = false; render(true);
}
async function saveKey(pp) {
  if (savingKey) return; const p = pp || S.settings.ai.provider; const inp = document.getElementById('apikey-' + p) || document.getElementById('apikey'); const k = inp ? inp.value.trim() : '';
  if (!k) return toast('Cole a chave primeiro');
  if (p === 'cloudflare') {
    const accEl = document.getElementById('cf-acc-id');
    if (accEl && accEl.value.trim()) await setS('ai.cloudflareAccountId', accEl.value.trim());
  }
  savingKey = p; keyErr = ''; keyErrP = p; toast('Conectando…'); render(true);
  const hadKey = !!KEYS[p];
  await api.aiSetKey(p, k); const res = await api.aiModels(p); savingKey = false;
  if (!res.ok) { // chave inválida: não deixa salva (se não tinha outra)
    if (!hadKey) await api.aiSetKey(p, '');
    KEYS = await api.aiKeys(); keyErr = res.error === 'Chave inválida.' ? 'Essa chave não funcionou. Confira se copiou ela inteira.' : res.error; keyErrP = p; render(true); return;
  }
  CMODELS[p] = res; KEYS = await api.aiKeys(); STTW = undefined; justConnected = p; changingKey = false; TEST.res = null;
  // modo automático sem IA principal conectada: esta vira a principal
  if (S.settings.ai.autoFree && !KEYS[S.settings.ai.provider]) await setS('ai.provider', p);
  const cur = S.settings.ai.cloudModel; if (p === S.settings.ai.provider && (!cur || !res.models.some((m) => m.id === cur))) await setS('ai.cloudModel', p === 'claude' ? 'claude-opus-5-5' : (p === 'venice' || p === 'openrouter' || p === 'cloudflare') ? (res.models[0] || { id: '' }).id : (res.models.find((m) => p === 'groq' && /gpt-oss-120b|llama-3\.3-70b/.test(m.id)) || res.models.find((m) => /mini|flash|instant|8b/i.test(m.id)) || res.models[0]).id);
  if (['gemini', 'groq', 'venice', 'openrouter', 'cloudflare'].includes(p)) await syncOmbBrain();
  render(true); celebrate(); api.kobiMood('success'); toast('Conectado! 🎉');
  setTimeout(() => { justConnected = ''; }, 1500);
}
function celebrate() {
  const b = document.querySelector('.keybar i') || document.querySelector('.connected'); if (!b) return; const r = b.getBoundingClientRect();
  const cols = ['#A855F7', '#5AD8FF', '#FF7AC8', '#FFD25A', '#B78CFF'];
  for (let i = 0; i < 28; i++) { const s = document.createElement('i'); s.className = 'sparkle'; s.style.left = r.left + r.width / 2 + 'px'; s.style.top = r.top + r.height / 2 + 'px'; s.style.background = cols[i % cols.length]; const a = Math.random() * Math.PI * 2, d = 40 + Math.random() * 90; s.style.setProperty('--dx', Math.cos(a) * d + 'px'); s.style.setProperty('--dy', Math.sin(a) * d + 'px'); document.body.appendChild(s); setTimeout(() => s.remove(), 1000); }
}
/* ---------- Memória (aba própria, embaixo de Cérebro) ---------- */
// mapa da memória (o mesmo do entalho, estilo Obsidian): você no centro, os assuntos e as memórias ligadas
let PMEM = null, PMEMCV = null, PMEMQ = '', PMEMSEL = '';
function vMem() {
  const L = S.memories || []; const n = L.length; const sel = PMEMSEL && L.find((m) => m.id === PMEMSEL);
  setTimeout(mountPMem, 0);
  return `<h1>Memória</h1><div class="lead">Tudo o que o ${esc(name())} aprendeu sobre você enquanto vocês conversam: gostos, músicas, pessoas, rotina e trabalho. Ele guarda sozinho o que for importante, sem você precisar pedir.</div>
  <div style="display:flex;gap:10px;align-items:center;margin:4px 0 10px"><input class="inp" id="pmemq" data-key="pmemq" placeholder="🔎 Procurar na memória…" value="${esc(PMEMQ)}" style="flex:1"><span class="muted" style="font-size:13px">${n} lembrança${n === 1 ? '' : 's'}</span></div>
  <div id="pmemwrap" style="position:relative;height:440px;border-radius:18px;background:radial-gradient(circle at 50% 40%,#151821,#0a0b0f);border:1px solid #ffffff14;overflow:hidden;background-image:radial-gradient(#ffffff10 1px,transparent 1px);background-size:22px 22px"><canvas id="pmemph" style="width:100%;height:100%;display:block"></canvas>${n ? '' : `<div style="position:absolute;inset:0;display:grid;place-items:center;text-align:center;color:#fff9;font-size:14px">Ainda não sei nada sobre você 🙂<br>Converse com o ${esc(name())} ou escreva abaixo.</div>`}</div>
  ${sel ? `<div class="group" style="margin-top:10px"><div class="row"><div class="lbl"><b>${esc(sel.text)}</b><span>${MemGraph.catOf(sel.text)[1]} ${MemGraph.catOf(sel.text)[2]} · guardada em ${new Date(sel.at).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}</span></div><button class="btn sm" data-memstar="${sel.id}">${sel.star ? '★ Importante' : '☆ Importante'}</button><button class="btn sm" data-memdel="${sel.id}">🗑 Esquecer</button><button class="btn sm" data-act="pmemclose">✕</button></div></div>` : ''}
  <h2>Todas as memórias</h2><div class="group">${memoryRows()}</div>`;
}
function mountPMem() {
  const ph = document.getElementById('pmemph'); if (!ph || !window.MemGraph) return;
  if (!PMEMCV) { PMEMCV = document.createElement('canvas'); PMEMCV.style.cssText = 'width:100%;height:100%;display:block'; PMEM = MemGraph.create(PMEMCV, { onPick: (nd) => { if (nd.kind === 'mem') { PMEMSEL = nd.id; render(true); } } }); }
  ph.replaceWith(PMEMCV); requestAnimationFrame(() => { PMEM.resize(); PMEM.set(S.memories || [], S.settings.userName || 'Você'); PMEM.search(PMEMQ); PMEM.select(PMEMSEL); });
}
document.addEventListener('input', (e) => { if (e.target && e.target.id === 'pmemq') { PMEMQ = e.target.value; if (PMEM) PMEM.search(PMEMQ); } });
function memoryRows() {
  const on = S.settings.memoryOn !== false; const L = (S.memories || []).slice().reverse();
  return `<div class="row"><div class="lbl"><b>Memória do ${esc(name())}</b><span>Ele guarda o que você conta (gostos, pessoas, rotina) e usa para te ajudar melhor. Fica só no seu PC. Diga "lembra que…" ou "esquece que…".</span></div>${sw('memoryOn', on)}</div>
    ${on ? `<div class="row"><input class="inp" id="memnew" data-key="memnew" placeholder="Ex.: Minha namorada se chama Ana" style="flex:1"><button class="btn pri sm" data-act="memadd">Guardar</button></div>
    ${L.length ? L.map((m) => `<div class="row memrow"><span class="mi">💭</span><div class="lbl"><b style="font-weight:600">${esc(m.text)}</b><span>${new Date(m.at).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}</span></div><button class="btn sm" data-memdel="${m.id}" title="Esquecer">✕</button></div>`).join('') + `<div class="row"><span class="muted" style="flex:1;font-size:12.5px">${L.length} memória(s)</span><button class="btn sm red" data-act="memclear">Apagar tudo</button></div>` : '<div class="row muted">Nada guardado ainda. Converse com ele ou adicione acima.</div>'}` : ''}`;
}
function brainLocal() {
  const ai = AI || { installed: false, running: false, models: [], pull: {}, install: {} }; const a = S.settings.ai;
  const has = (m) => (ai.models || []).some((x) => x.name === m || x.name === m + ':latest');
  const step1 = ai.installed ? `<span class="tag ok">✓ Ollama instalado${ai.running ? ' e rodando' : ''}</span>` : ai.install.busy ? `<div style="flex:1"><b>${esc(ai.install.status)}</b><div class="prog"><i style="width:${ai.install.pct}%"></i></div></div>` : `<button class="btn pri" data-act="install">Instalar Ollama (gratuito)</button>`;
  const ready = ai.running && (ai.models || []).some((x) => x.name === a.model || x.name.startsWith(a.model + ':'));
  const auto = `<div class="kcard${ready ? ' ok' : ''}" style="margin-bottom:10px">${ready ? `<i>✓</i><div class="kt"><b>IA do PC pronta</b><span>Cérebro: ${esc(a.model)}</span></div>` : `<div class="kh"><b>✨ Configurar tudo sozinho</b><span class="tag ok">1 clique</span><span class="muted">O ${esc(name())} instala o Ollama, escolhe o cérebro certo para o seu PC, baixa e liga. Pode levar alguns minutos (o download aparece no entalho).</span></div>
    ${AUTOSET && !/^(ok|erro):/.test(AUTOSET) ? `<div class="kstep"><span class="kn">⏳</span><div>${esc(AUTOSET)}</div></div>${ai.install.busy || ai.pull.busy ? `<div class="prog"><i style="width:${(ai.install.busy ? ai.install.pct : ai.pull.pct) || 0}%"></i></div>` : ''}` : `<button class="btn pri" data-act="autosetup">✨ Configurar tudo pra mim</button>${AUTOSET && AUTOSET.startsWith('erro:') ? `<div class="tag warn" style="margin-top:8px">${esc(AUTOSET.slice(5))}</div>` : ''}`}`}</div>`;
  const hyb = `<div class="group"><div class="row"><div class="lbl"><b>⚡ Híbrido: usar a internet quando precisar</b><span>A IA do PC responde o que ela sabe. Para pesquisar, notícias, preços, clima — ou quando ela não souber — o ${esc(name())} passa na hora para a IA grátis da nuvem${KEYS.groq || KEYS.gemini ? '' : ' (conecte a Groq ou o Gemini em "Automático grátis")'}.</span></div>${sw('ai.hybrid', a.hybrid !== false)}</div></div>`;
  return auto + hyb + `<details class="adv"${ready ? '' : ' open'}><summary>Fazer passo a passo (avançado)</summary><h2>IA local (grátis, sem internet)</h2>
  ${ai.install.error ? `<div class="tag warn" style="margin-bottom:10px">${esc(ai.install.error)}</div>` : ''}${ai.pull.error ? `<div class="tag warn" style="margin-bottom:10px">${esc(ai.pull.error)}</div>` : ''}
  <h2>1 · Programa</h2><div class="group"><div class="row"><div class="lbl"><b>Ollama</b><span>O motor que roda a IA no Windows (~1 GB). Instala sozinho.</span></div>${step1}</div></div>
  <h2>2 · Cérebro</h2><div class="group">${MODELS.concat((ai.models || []).filter((x) => !/embed/i.test(x.name) && !MODELS.some(([m]) => x.name === m || x.name === m + ':latest')).map((x) => [x.name, 'Já no seu PC', x.size ? '~' + (x.size / 1e9).toFixed(1) + ' GB · baixado por você' : 'baixado por você'])).map(([m, l, d]) => `<div class="row"><div class="lbl"><b>${l} <span class="muted" style="display:inline;font-weight:500">· ${m}</span></b><span>${d}</span></div>
    ${has(m) ? (a.model === m ? '<span class="tag ok">✓ Em uso</span>' : `<button class="btn sm" data-model="${m}">Usar este</button>`) : ai.pull.busy && pullingModel === m ? `<div style="width:220px"><b style="font-size:12px">${esc(ai.pull.status)} ${ai.pull.pct || 0}%</b><div class="prog"><i style="width:${ai.pull.pct || 0}%"></i></div></div>` : `<button class="btn sm${a.model === m ? ' pri' : ''}" data-pull="${m}" ${!ai.installed || ai.pull.busy ? 'disabled' : ''}>Baixar</button>`}</div>`).join('')}
    <div class="row"><div class="lbl"><b>Criatividade</b><span>Mais baixo = respostas mais previsíveis</span></div>${rng('ai.temperature', 0, 1.2, 0.05, a.temperature ?? 0.6, FMT.x)}</div></div></details>`;
}
let AUTOSET = null;
if (api.onAutoSetup) api.onAutoSetup((t) => { AUTOSET = t; if (t.startsWith('ok:')) { toast('IA do PC configurada! 🧠'); api.aiStatus && api.aiStatus().then((x) => { AI = x; render(true); }); } render(true); });
/* ---------- Funções ---------- */
const FEATS = [
  ['▶️', 'YouTube', '"abre um vídeo do Cariani no YouTube", "coloca o clipe de Natanzinho Lima" (já toca o vídeo)'], ['🔍', 'Verificar o PC', '"meu PC está lento", "o que está travando?", "limpa os arquivos temporários"'],
  ['🔊', 'Volume', '"aumenta o som", "mais alto", "abaixa a música", "volume em 40", "volume no máximo"'], ['🎨', 'Artes e imagens', '"cria uma arte de um gato astronauta", "faz uma logo para minha loja"'],
  ['🎵', 'Música', '"toca Henrique e Juliano", "próxima", "volume em 30", "toca na sala"'], ['⏱', 'Timers e foco', '"timer de 10 minutos para a pizza", "modo foco 25", "cronômetro"'],
  ['⏰', 'Lembretes e tarefas', '"me lembra de ligar pro cliente em 30 minutos", "cria uma tarefa comprar pão"'], ['🌤', 'Clima', '"vai chover hoje?", "como está o clima em Curitiba"'],
  ['💵', 'Cotações', '"quanto está o dólar?", "cotação do bitcoin"'], ['🧮', 'Calculadora', '"quanto é 15% de 230", "12 vezes 7 mais 3"'],
  ['🌍', 'Tradutor', '"traduz para inglês bom dia meu amigo"'], ['📰', 'Notícias', '"notícias de hoje", "notícias sobre tecnologia"'],
  ['📋', 'Copiados', '"o que eu copiei?", "resume o texto que eu copiei" (com IA)'], ['📝', 'Notas', '"anota que preciso comprar café", "minhas notas"'],
  ['📂', 'Arquivos', '"procura o arquivo relatório", "abre meu último download"'], ['🧹', 'Organizar', '"organiza minha área de trabalho" (pede confirmação e dá para desfazer)'],
  ['🖥', 'PC', '"como está meu PC?", "bloqueia o PC", "desliga o PC em 30 minutos", "cancela o desligamento"'], ['❌', 'Apps travados', '"fecha o chrome" (pede confirmação)'],
  ['🔐', 'Senhas', '"gera uma senha de 20" (copia sem falar em voz alta)'], ['📎', 'Textos rápidos', '"copia meu pix", "copia meu email"'],
  ['🎲', 'Sorteios e jogos', '"cara ou coroa", "joga um dado", "sorteia um número de 1 a 50", "pedra"'], ['😂', 'Diversão', '"conta uma piada", "me conta uma curiosidade"'],
  ['📅', 'Datas', '"que horas são?", "quantos dias faltam pro Natal?"'], ['🌐', 'Pesquisa', '"pesquisa receita de bolo de cenoura"'],
  ['🚀', 'Abrir coisas', '"abre o YouTube", "abre a calculadora"'], ['✨', 'Claude Code', '"organiza meus arquivos por ano no PC" → abre o Claude Code'],
  ['⚡', 'Rotinas', '"modo estudo", "bom dia", "hora da pausa"'], ['⭐', 'Bichinho virtual', 'Ganhe XP completando tarefas, hábitos e focos. "qual seu nível?"'],
];
// Ensinar o Furana: um nome que você escolhe → um site, programa, ícone ou pasta
function learnHTML() {
  const L = S.settings.learned || [];
  return `<h2>🎓 Ensinar o ${esc(name())} a abrir</h2><div class="group">
    <div class="row" style="display:block"><div class="lbl"><b>Dê um nome e mostre o que abrir</b><span>Ex.: <b>painel da TV</b> → o site da sua TV, ou um programa, ícone ou pasta do PC. Depois é só falar <b>"abre o painel da TV"</b>.</span></div>
      <div class="learnbox" id="learnDrop">
        <input class="inp" id="lname" data-key="lname" placeholder="Nome (ex.: painel da TV)">
        <input class="inp" id="ltarget" data-key="ltarget" placeholder="Site (ex.: 192.168.0.10) — ou arraste um ícone aqui">
        <div class="lbtns"><button class="btn sm" data-act="lpick">📂 Escolher programa ou ícone…</button><button class="btn sm" data-act="lfolder">📁 Pasta…</button><button class="btn pri sm" data-act="lsave">🎓 Ensinar</button></div>
      </div></div>
    ${L.length ? L.map((x) => { const H = x.heard || [], R = LREC.id === x.id ? LREC : null;
      return `<div class="row"><span style="font-size:18px">${/^(https?:|www\.)|^[\w-]+(\.[\w-]+)+/i.test(x.target) ? '🌐' : '🖥️'}</span><div class="lbl"><b>"${esc(x.name)}"</b><span class="mono" style="word-break:break-all">${esc(x.target)}</span>${H.length && !R ? `<span style="color:#A855F7">🎙️ Voz gravada (${H.length}×): ${H.map((h) => '"' + esc(h) + '"').join(', ')}</span>` : ''}</div>${R ? '' : `<button class="btn sm${H.length ? '' : ' pri'}" data-lrec="${esc(x.id)}" title="Grave você falando o pedido 3 vezes para ele reconhecer sua voz">${H.length ? '↻ Regravar voz' : '🎙️ Gravar voz'}</button>`}<button class="btn sm" data-ltest="${esc(x.id)}">▶ Testar</button><button class="btn sm" data-ldel="${esc(x.id)}" title="Esquecer">✕</button></div>
      ${R ? `<div class="row" style="display:block"><div class="lbl"><b>${R.heard.length >= 3 ? 'Pronto! Agora eu reconheço quando você pede 🎉' : `Gravação ${R.heard.length + 1} de 3: <b>"abre ${esc(x.name)}"</b>`}</b><span>${R.heard.length >= 3 ? '' : R.phase === 'rec' ? '🔴 Gravando… fale agora e aperte <b>⏹ Parar</b> quando terminar.' : R.phase === 'busy' ? '⏳ Entendendo o que você falou…' : 'Aperte <b>⏺ Gravar</b>, fale o pedido do jeito que você fala no dia a dia e aperte <b>⏹ Parar</b>.'}${R.msg ? '<br>' + esc(R.msg) : ''}</span></div>
        <div class="tdots">${[0, 1, 2].map((i) => `<i class="${i < R.heard.length ? 'ok' : R.phase === 'rec' && i === R.heard.length ? 'now' : ''}" title="${esc(R.heard[i] || '')}"></i>`).join('')}</div>
        <div style="display:flex;gap:8px;margin-top:10px">${R.heard.length >= 3 ? '<button class="btn sm" data-lrecx="1">Fechar</button>' : `<button class="btn sm ${R.phase === 'rec' ? 'red' : 'pri'}" data-lrecgo="1"${R.phase === 'busy' ? ' disabled' : ''}>${R.phase === 'rec' ? '⏹ Parar' : '⏺ Gravar'}</button><button class="btn sm" data-lrecx="1">Cancelar</button>`}</div></div>` : ''}`; }).join('') : '<div class="row muted">Nada ensinado ainda.</div>'}
  </div>`;
}
// "Gravar voz": a pessoa fala o pedido 3 vezes e guardamos como o reconhecimento escreveu (mesmo torto). Depois, se ela falar e sair parecido, abre.
// Cada gravação é na mão: ⏺ Gravar começa, ⏹ Parar termina e manda para o Whisper.
const LREC = { id: '', phase: 'idle', heard: [], msg: '' };
function learnRecOpen(id) {
  if (LREC.phase === 'rec' && KVoice.recStop) KVoice.recStop(true);
  Object.assign(LREC, { id, phase: 'idle', heard: [], msg: '' }); render(true);
}
async function learnRecClose() {
  if (LREC.phase === 'rec' && KVoice.recStop) { await KVoice.recStop(true); api.voicePause(false); }
  Object.assign(LREC, { id: '', phase: 'idle', heard: [], msg: '' }); render(true);
}
async function learnRecGo() {
  const x = (S.settings.learned || []).find((y) => y.id === LREC.id); if (!x || LREC.phase === 'busy') return;
  if (!KVoice.recStart) return toast('Atualize o Furana para gravar a voz.');
  if (LREC.phase === 'idle') {
    api.voicePause(true); KVoice.chime(); await tsleep(300);
    if (!(await KVoice.recStart(15000))) { api.voicePause(false); LREC.msg = 'Não consegui abrir o microfone. Veja Voz › Microfone.'; return render(true); }
    LREC.phase = 'rec'; LREC.msg = ''; return render(true);
  }
  LREC.phase = 'busy'; render(true);
  let t = ''; try { t = await KVoice.recStop(); } finally { api.voicePause(false); }
  const s = String(t || '').replace(/[.!?]+$/, '').trim();
  if (s.length < 3) { LREC.phase = 'idle'; LREC.msg = '✗ Não entendi. Grave de novo, falando um pouco mais perto do microfone.'; return render(true); }
  LREC.heard.push(s); LREC.phase = 'idle'; LREC.msg = '✓ Ouvi: “' + s + '”';
  if (LREC.heard.length >= 3) {
    const uniq = [...new Set(LREC.heard.map((h) => h.toLowerCase()))].map((h) => LREC.heard.find((y) => y.toLowerCase() === h));
    await setS('learned', (S.settings.learned || []).map((y) => (y.id === x.id ? { ...y, heard: uniq } : y)));
    toast(`Gravei! Fale "abre ${x.name}" quando quiser 🎙️`); api.kobiMood && api.kobiMood('success');
  }
  render(true);
}
// pedidos que ele aprendeu sozinho (você pediu várias vezes): agora faz na hora
function learnedCmdsHTML() {
  const L = Object.entries(S.settings.cmdCache || {}).filter(([, c]) => c && c.n >= 2).sort((a, b) => b[1].n - a[1].n).slice(0, 12);
  if (!L.length) return '';
  return `<h2>⚡ Pedidos que ele já aprendeu</h2><div class="group"><div class="row"><div class="lbl"><b>Faz na hora, sem pensar</b><span>Você pediu essas coisas várias vezes, então o ${esc(name())} já sabe o que fazer e responde mais rápido.</span></div></div>
    ${L.map(([k, c]) => `<div class="row"><span style="font-size:16px">⚡</span><div class="lbl"><b>"${esc(c.said || k)}"</b><span>${c.n}× · ${esc(c.tool)}</span></div><button class="btn sm" data-cmddel="${esc(k)}" title="Esquecer">✕</button></div>`).join('')}</div>`;
}
async function learnSave() {
  const n = document.getElementById('lname'), t = document.getElementById('ltarget');
  const nome = n && n.value.trim(), alvo = t && t.value.trim().replace(/^"|"$/g, '');
  if (!nome) return toast('Dê um nome (ex.: painel da TV)'); if (!alvo) return toast('Escolha o programa ou escreva o site');
  const L = (S.settings.learned || []).filter((x) => x.name.toLowerCase() !== nome.toLowerCase()).concat([{ id: Date.now().toString(36), name: nome, target: alvo }]);
  await setS('learned', L); n.value = ''; t.value = ''; toast(`Aprendi! Fale "abre ${nome}" 🎓 — toque em 🎙️ Gravar voz para eu acertar sempre`); api.kobiMood && api.kobiMood('success');
}
document.addEventListener('dragover', (e) => { if (e.target.closest && e.target.closest('#learnDrop')) { e.preventDefault(); e.target.closest('#learnDrop').classList.add('over'); } });
document.addEventListener('dragleave', (e) => { const d = e.target.closest && e.target.closest('#learnDrop'); if (d) d.classList.remove('over'); });
document.addEventListener('drop', (e) => {
  const d = e.target.closest && e.target.closest('#learnDrop'); if (!d) return; e.preventDefault(); d.classList.remove('over');
  const t = document.getElementById('ltarget'), n = document.getElementById('lname');
  const f = e.dataTransfer.files && e.dataTransfer.files[0];
  let v = f && api.pathForFile ? api.pathForFile(f) : '';
  if (!v) v = (e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain') || '').split('\n')[0].trim();
  if (v && t) { t.value = v; if (n && !n.value && f) n.value = f.name.replace(/\.(lnk|url|exe)$/i, ''); toast('Agora é só dar um nome e clicar em Ensinar'); }
});
// cartão que leva para uma tela que fica dentro de Funções ou de Ajustes (ou abre um app): attr é o data-… do botão
function hub(attr, icon, c, title, sub, tag) {
  return `<button class="hub" ${attr}><span class="tic" style="--c:${c}">${ic(icon)}</span><div class="ht"><b>${title}</b><span>${sub}</span></div>${tag ? `<em class="hnew">${tag}</em>` : ''}<i class="chev">›</i></button>`;
}
const hubTab = (t, sub, tag) => hub(`data-tab="${t}"`, TABS[t][0], TAB_COLOR[t], TABS[t][1], sub, tag);
/* ---------- 4.9.30: Frases personalizadas ----------
   A pessoa escolhe a palavra ("abacate") e a frase que o Furana fala. A frase pode ser digitada (gravada UMA vez com a voz do
   Furana, ou falada na hora com a voz atual) ou gravada no microfone. Depois, falou a palavra → ele responde na hora. */
let FRREC = null; // { id, rec, stream, chunks, t0 }
const FR_ST = {}; // id → 'gerando' | 'pronta' | 'erro:...'
function frList() { return (S.settings.frasesCustom || []).filter((x) => x && x.id); }
const frSave = (L) => setS('frasesCustom', L);
function frasesHTML() {
  const L = frList(); const v = S.settings.voice || {}; const n = esc(name());
  const vozTxt = v.premium ? 'Voz do Furana (gravada uma vez)' : 'Voz atual do ' + n;
  const st = (x) => { if (x.voz === 'gravada') return FRREC && FRREC.id === x.id ? '<span class="tag warn">● gravando…</span>' : x.rec ? '<span class="tag">🎙️ gravação pronta</span>' : '<span class="tag warn">falta gravar</span>'; const s = FR_ST[x.id] || ''; return s === 'gerando' ? '<span class="tag">⏳ gravando a voz…</span>' : s.startsWith('erro:') ? `<span class="tag warn" title="${esc(s.slice(5))}">não gravou</span>` : v.premium && s === 'pronta' ? '<span class="tag">✓ pronta</span>' : ''; };
  const rows = L.map((x) => `<div class="row" style="flex-wrap:wrap;gap:8px;align-items:center">
    <div style="display:flex;gap:8px;width:100%;align-items:center"><span class="muted" style="font-size:12px;white-space:nowrap">Quando eu falar</span><input class="inp" data-frg="${x.id}" value="${esc(x.gatilho || '')}" placeholder="Ex.: abacate" style="width:150px">
      <select class="inp" data-frm="${x.id}" style="width:auto;padding:4px 6px"><option value="exata"${x.modo !== 'contem' ? ' selected' : ''}>só essa palavra</option><option value="contem"${x.modo === 'contem' ? ' selected' : ''}>em qualquer frase</option></select>
      <span style="flex:1"></span>${sw('fr.on.' + x.id, x.on !== false)}<button class="btn sm" data-frdel="${x.id}" title="Apagar">✕</button></div>
    <div style="display:flex;gap:8px;width:100%;align-items:center"><span class="muted" style="font-size:12px;white-space:nowrap">ele responde</span><input class="inp" data-frt="${x.id}" value="${esc(x.texto || '')}" placeholder="${x.voz === 'gravada' ? 'O que aparece escrito (opcional)' : 'A frase que ele vai falar'}" style="flex:1;min-width:0">
      <select class="inp" data-frv="${x.id}" style="width:auto;padding:4px 6px"><option value="voz"${x.voz !== 'gravada' ? ' selected' : ''}>${esc(vozTxt)}</option><option value="gravada"${x.voz === 'gravada' ? ' selected' : ''}>Minha gravação</option></select>
      ${x.voz === 'gravada' ? `<button class="btn sm${FRREC && FRREC.id === x.id ? ' pri' : ''}" data-frrec="${x.id}">${FRREC && FRREC.id === x.id ? '⏹ Parar' : '⏺ Gravar'}</button>` : ''}
      <button class="btn sm" data-frplay="${x.id}" title="Ouvir">▶</button>${st(x)}</div></div>`).join('');
  return `<h2>Frases personalizadas <em class="hnew" style="font-style:normal">NOVO</em></h2><div class="group">
    ${rows || `<div class="row muted">Nenhuma ainda. Ex.: quando você falar "abacate", o ${n} responde "Abacate é a melhor fruta do mundo, senhor".</div>`}
    <div class="row"><div class="lbl"><span>Escolha uma palavra e a frase. A voz é gravada uma vez só e fica guardada no PC: quando você falar a palavra, ele responde na hora, sem esperar a IA. "Só essa palavra" = você fala só ela (ou "${n}, abacate"); "em qualquer frase" = vale se ela aparecer no meio do que você disser.</span></div><button class="btn sm pri" data-fradd="1">+ Adicionar</button></div></div>`;
}
async function frGerar(id) {
  const x = frList().find((y) => y.id === id); if (!x || x.voz === 'gravada' || !String(x.texto || '').trim() || !S.settings.voice.premium) return;
  FR_ST[id] = 'gerando'; render(true);
  const r = await api.frasesGerar(id).catch((e) => ({ ok: false, error: String(e) }));
  FR_ST[id] = r && r.ok ? 'pronta' : 'erro:' + ((r && r.error) || 'falhou'); render(true);
}
async function frPlay(id) {
  const x = frList().find((y) => y.id === id); if (!x) return; const o = { ...S.settings.voice };
  let f = await api.frasesArquivo(id).catch(() => '');
  if (!f && x.voz !== 'gravada' && o.premium && String(x.texto || '').trim()) { await frGerar(id); f = await api.frasesArquivo(id).catch(() => ''); }
  if (f) { const a = new Audio('file:///' + String(f).replace(/\\/g, '/').split('/').map((s, i) => (i ? encodeURIComponent(s) : s)).join('/') + '?t=' + Date.now()); a.volume = o.volume == null ? 1 : Math.max(0, Math.min(1, o.volume)); return a.play().catch(() => toast('Não consegui tocar o áudio')); }
  if (x.voz === 'gravada') return toast('Grave a frase primeiro (⏺ Gravar)');
  if (!String(x.texto || '').trim()) return toast('Escreva a frase primeiro');
  return KVoice.speak(String(x.texto).trim(), { ...o, premium: false });
}
async function frRec(id) {
  if (FRREC && FRREC.id === id) { try { FRREC.rec.stop(); } catch { /* */ } return; }
  if (FRREC) { try { FRREC.rec.stop(); } catch { /* */ } }
  try {
    const mic = S.settings.voice.micId; const stream = await navigator.mediaDevices.getUserMedia({ audio: mic ? { deviceId: { exact: mic } } : true });
    const rec = new MediaRecorder(stream, { mimeType: 'audio/webm' }); const chunks = [];
    FRREC = { id, rec, stream, t0: Date.now() };
    rec.ondataavailable = (ev) => { if (ev.data && ev.data.size) chunks.push(ev.data); };
    rec.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop()); const me = FRREC; FRREC = null;
      if (Date.now() - me.t0 < 500 || !chunks.length) { toast('Gravação muito curta'); return render(true); }
      const buf = await new Blob(chunks, { type: 'audio/webm' }).arrayBuffer();
      const ok = await api.frasesGravacao(id, buf).catch(() => false);
      if (ok) { await frSave(frList().map((y) => (y.id === id ? { ...y, rec: Date.now() } : y))); toast('Gravação salva ✓'); } else toast('Não consegui salvar a gravação');
      render(true);
    };
    rec.start(); setTimeout(() => { if (FRREC && FRREC.rec === rec) rec.stop(); }, 30000); // no máximo 30 s
    render(true);
  } catch { FRREC = null; toast('Não consegui usar o microfone'); render(true); }
}
// cliques e mudanças da seção (chamados pelos listeners gerais do painel)
async function frClick(d) {
  if (d.fradd) { const L = frList(); L.push({ id: 'f' + Date.now().toString(36), gatilho: '', modo: 'exata', texto: '', voz: 'voz', on: true }); await frSave(L); render(true); return true; }
  if (d.frdel) { await api.frasesApagar(d.frdel).catch(() => {}); await frSave(frList().filter((x) => x.id !== d.frdel)); render(true); return true; }
  if (d.frplay) { frPlay(d.frplay); return true; }
  if (d.frrec) { frRec(d.frrec); return true; }
  return false;
}
async function frChange(t) {
  const dd = t.dataset || {}; const id = dd.frg || dd.frt || dd.frm || dd.frv; if (!id) return false;
  const L = frList(); const i = L.findIndex((x) => x.id === id); if (i < 0) return true;
  if (dd.frg !== undefined) L[i].gatilho = t.value.trim().slice(0, 60);
  if (dd.frt !== undefined) L[i].texto = t.value.trim().slice(0, 400);
  if (dd.frm !== undefined) L[i].modo = t.value === 'contem' ? 'contem' : 'exata';
  if (dd.frv !== undefined) L[i].voz = t.value === 'gravada' ? 'gravada' : 'voz';
  await frSave(L);
  if ((dd.frt !== undefined || dd.frv !== undefined) && L[i].voz !== 'gravada') frGerar(id); // grava a voz agora (uma vez)
  else render(true);
  return true;
}
function vFeats() {
  const w = S.settings.wellness || {}; const sn = S.snippets || []; const notes = (S.notes || []).slice().reverse();
  return `<h1>Funções</h1><div class="lead">Tudo o que o ${esc(name())} sabe fazer. Fale ou escreva do seu jeito — estes são só exemplos.</div>
  <div class="hubs">
    ${hubTab('routines', 'Várias ações com uma frase · ' + pl((S.routines || []).length, 'rotina', 'rotinas'))}
    ${hubTab('integr', 'Webhooks, Todoist, casa inteligente, Telegram')}
    ${hubTab('chat', 'Converse por texto com o ' + esc(name()))}
    ${hub('data-act="tasksapp"', 'check', '#A855F7', 'App de Tarefas', 'Listas, prioridades, alarmes, subtarefas, foco e estatísticas')}
    ${hub('data-tab="alarms"', 'bell', '#FFB340', 'Alarmes', 'Despertador com som e aviso no entalho quando toca')}
    ${hub('data-tab="widgets"', 'widgets', '#5AD8FF', 'Widgets', 'Relógio, clima, calendário, música, notas e mais na área de trabalho')}
    ${hub('data-tab="integr"', 'music', '#1ED760', 'Música', 'Escolha onde tocar: Spotify, YouTube Music, Deezer ou navegador')}
  </div>
  ${frasesHTML()}
  ${learnHTML()}
  ${learnedCmdsHTML()}
  <h2>O que ele sabe fazer</h2>
  <div class="cards" style="grid-template-columns:repeat(2,1fr)">${FEATS.map(([i, t, ex]) => `<div class="mcard" style="padding:14px 16px"><div style="display:flex;gap:10px;align-items:center"><span style="font-size:22px">${i}</span><b style="margin:0">${t}</b></div><span>${esc(ex)}</span></div>`).join('')}</div>
  <h2>Bem-estar</h2><div class="group">
    <div class="row"><div class="lbl"><b>💧 Lembrar de beber água</b></div>${sw('wellness.water.on', w.water && w.water.on)}<select class="inp" data-selnum="wellness.water.every">${[30, 45, 60, 90, 120].map((m) => `<option value="${m}"${((w.water || {}).every || 60) === m ? ' selected' : ''}>a cada ${m} min</option>`).join('')}</select></div>
    <div class="row"><div class="lbl"><b>🧘 Pausa para alongar e descansar os olhos</b></div>${sw('wellness.stretch.on', w.stretch && w.stretch.on)}<select class="inp" data-selnum="wellness.stretch.every">${[25, 50, 60, 90].map((m) => `<option value="${m}"${((w.stretch || {}).every || 50) === m ? ' selected' : ''}>a cada ${m} min</option>`).join('')}</select></div>
    <div class="row"><div class="lbl"><b>🔥 Alertas do PC</b><span>Avisa quando o processador, a memória ou o disco ficam no limite</span></div>${sw('alerts.on', (S.settings.alerts || {}).on !== false)}</div>
  </div>
  <h2>Textos rápidos</h2><div class="group">
    ${sn.map((s) => `<div class="row"><div class="lbl"><b>${esc(s.name)}</b><span>${esc(s.text.slice(0, 80))}</span></div><button class="btn sm red" data-snrm="${s.id}">Excluir</button></div>`).join('')}
    <div class="row"><input class="inp" id="snn" data-key="snn" placeholder="Nome (ex.: meu pix)" style="width:180px"><input class="inp" id="snt" data-key="snt" placeholder="Texto que será copiado" style="flex:1"><button class="btn pri sm" data-act="snadd">Salvar</button></div>
  </div>
  <h2>Notas</h2><div class="group">${notes.length ? notes.slice(0, 20).map((n) => `<div class="row"><div class="lbl"><b style="font-weight:500">${esc(n.text)}</b><span>${new Date(n.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</span></div><button class="btn sm red" data-ntrm="${n.id}">Excluir</button></div>`).join('') : `<div class="row muted">Diga "anota que…" para o ${esc(name())}.</div>`}</div>`;
}
let pullingModel = '';

/* ---------- Alarmes ---------- */
function vAlarms() {
  const L = (S.alarms || []).slice().sort((a, b) => String(a.time).localeCompare(String(b.time)));
  const DN = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const daysTxt = (a) => a.date ? 'Uma vez em ' + new Date(a.date + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : !a.days || !a.days.length ? 'Todos os dias' : (a.days.join(',') === '1,2,3,4,5' ? 'Dias úteis (seg–sex)' : a.days.join(',') === '0,6' ? 'Fim de semana' : a.days.map((d) => DN[d]).join(', '));
  const snoozeTxt = (a) => a.snoozedUntil && a.snoozedUntil > Date.now() ? ' · soneca até ' + new Date(a.snoozedUntil).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
  return `<h1>Alarmes</h1><div class="lead">O ${esc(name())} toca no horário certo e mostra um aviso no entalho. Você também pode falar: "me acorda às 7" ou "cria um alarme para as 6 e meia".</div>
  <div class="group">
    ${L.length ? L.map((a) => `<div class="row">
      <div style="font-size:26px;font-weight:800;font-variant-numeric:tabular-nums;color:${a.enabled ? '#fff' : 'var(--dim)'};opacity:${a.enabled ? 1 : .55};min-width:74px">${esc(a.time)}</div>
      <div class="lbl"><b>${esc(a.label || 'Alarme')}</b><span>${esc(daysTxt(a))}${snoozeTxt(a)}${a.ringing ? ' · <b style="color:#FFB340">tocando agora</b>' : ''}</span></div>
      <button class="btn sm" data-alarmtest="${esc(a.id)}" title="Tocar agora para testar">▶ Testar</button>
      <button class="btn sm${a.enabled ? ' pri' : ''}" data-alarmon="${esc(a.id)}" title="Ligar/desligar">${a.enabled ? 'Ligado' : 'Desligado'}</button>
      <button class="btn sm red" data-alarmdel="${esc(a.id)}" title="Excluir alarme">Excluir</button>
    </div>`).join('') : '<div class="row muted">Nenhum alarme ainda. Crie o primeiro abaixo ou peça por voz.</div>'}
  </div>
  <h2>Novo alarme</h2>
  <div class="group">
    <div class="row"><div class="lbl"><b>Horário</b><span>Quando o alarme deve tocar</span></div><input class="inp" type="time" id="alTime" value="07:00" style="width:140px"></div>
    <div class="row"><div class="lbl"><b>Nome do alarme</b><span>Ex.: Acordar, remédio, reunião</span></div><input class="inp" id="alLabel" maxlength="60" placeholder="Alarme" style="width:260px"></div>
    <div class="row"><div class="lbl"><b>Dias</b><span>Nenhum marcado = todos os dias</span></div><div class="chipsel">${DN.map((d, i) => `<button class="chip" data-alday="${i}">${d}</button>`).join('')}</div></div>
    <div class="row"><div class="lbl"><span>O alarme só toca com o ${esc(name())} aberto. Se o PC estiver dormindo, ele toca quando voltar (até 10 minutos depois do horário).</span></div><button class="btn pri" data-act="alarmadd">Criar alarme</button></div>
  </div>`;
}

/* ---------- Voz ---------- */
let VOICES = [];
// comandos de voz → atalho de teclado ("Ei Furana" aperta Alt+N+1). Desligado por padrão; cada um liga em Voz › Avançado.
let KCEDIT = -1, KCREC = -1, KCKEYS = [], KCDOWN = new Set(), KCSEQ = [], KCSEQT = null; // KCSEQ: atalhos já soltos (sequência), salva 1,5 s depois do último
function kcList() { const k = S.settings.voice.keyCmds || {}; return (k.list || []).map((x) => ({ say: String(x.say || ''), keys: String(x.keys || ''), ...(x.reply ? { reply: true } : {}), ...(x.gap ? { gap: Number(x.gap) } : {}) })); }
const KC_GAPS = [[50, 'Muito rápido'], [80, 'Rápido'], [120, 'Médio'], [200, 'Devagar'], [350, 'Bem devagar']];
function kcSave(L, on) { const k = S.settings.voice.keyCmds || {}; return setS('voice.keyCmds', { on: on == null ? !!k.on : !!on, list: L }); }
function kcSecHTML(v) {
  const k = v.keyCmds || {}; const L = kcList(); const n = esc(name());
  const rows = L.map((x, i) => `<div class="row" style="gap:8px"><input class="inp" data-kcsay="${i}" value="${esc(x.say)}" placeholder="Ex.: Ei Furana" style="flex:1;min-width:0">
    ${KCEDIT === i ? `<input class="inp" data-kckeys="${i}" value="${esc(x.keys)}" placeholder="Ex.: Alt+5 ou Alt+6, Alt+7" title="Escreva o atalho e aperte Enter. Teclas juntas com +, sequência com vírgula" style="width:230px">` : `<button class="btn sm${KCREC === i ? ' pri' : ''}" data-kcrec="${i}" title="${esc(x.keys || '')}" style="min-width:130px;max-width:240px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${KCREC === i ? (KCKEYS.length || KCSEQ.length ? esc(KCSEQ.concat(KCKEYS.length ? [KCKEYS.join('+')] : []).join(', ')) : 'Aperte as teclas…') : x.keys ? '⌨️ ' + esc(x.keys.length > 28 ? x.keys.slice(0, 26) + '…' : x.keys.replace(/\+/g, ' + ')) : '⌨️ Escolher atalho'}</button>`}<button class="btn sm${KCEDIT === i ? ' pri' : ''}" data-kcedit="${i}" title="Escrever o atalho à mão (use se o atalho não grava, por exemplo quando outro programa já usa essas teclas)">✏️</button>
    ${x.keys.includes(',') ? `<select class="inp" data-kcgap="${i}" title="Velocidade da sequência" style="width:auto;padding:4px 6px">${KC_GAPS.map(([ms, t]) => `<option value="${ms}"${(x.gap || 50) === ms ? ' selected' : ''}>${t}</option>`).join('')}</select>` : ''}<button class="btn sm${x.reply ? ' pri' : ''}" data-kcreply="${i}" title="${x.reply ? 'Ele responde normal e aperta o atalho quando começar a falar' : 'Só aperta o atalho (não responde). Clique para ele responder também'}">💬</button><button class="btn sm" data-kctest="${i}" title="Apertar o atalho agora">▶</button><button class="btn sm" data-kcdel="${i}" title="Apagar">✕</button></div>`).join('');
  const wakeOff = k.on && !v.wake ? `<div class="row"><div class="lbl"><b style="color:#FFB547">Ligue "Ouvir quando eu disser 'Ei, ${n}'"</b><span>Sem a escuta ligada ele não ouve os comandos.</span></div><button class="btn sm pri" data-kcwake="1">Ligar</button></div>` : '';
  return `<div class="row"><div class="lbl"><b>Ligar comandos de voz com atalho</b><span>Você fala a frase e o ${n} aperta o atalho de teclado escolhido — serve para câmera, OBS, jogos, qualquer programa com atalho.</span></div>${sw('voice.keyCmds.on', !!k.on)}</div>
    ${wakeOff}${rows}
    <div class="row"><div class="lbl"><span>A frase pode ser só o chamado ("Ei Furana") ou o chamado + uma palavra ("${n}, câmera"). Para gravar o atalho, clique em ⌨️ e aperte as teclas juntas. Para uma sequência (ex.: a câmera fazer "sim"), aperte um atalho depois do outro — ele salva quando você para. Várias frases: separe com / (ex.: "você tá aí / tá aí meu amigo"). 💬 = ele responde e aperta o atalho quando começar a falar.</span></div><button class="btn sm pri" data-kcadd="1">+ Adicionar</button></div>`;
}
function vVoice() {
  const v = S.settings.voice; const n = esc(name());
  if (STTW === undefined && !IDXING) loadStt();
  const cur = v.stt || 'auto'; const hasW = STTW === 'groq' || STTW === 'venice' || STTW === 'openai'; const known = STTW !== undefined;
  const st = STTW === 'local' ? { ok: true, t: 'Entendendo sua voz com Whisper large-v3-turbo (local)', s: 'Reconhecimento de ponta direto no seu PC: alta precisão em português, privado e sem limite de uso.' }
    : cur === 'offline' ? { ok: false, t: 'Entendendo só no PC (sem internet)', s: 'Privado, mas erra bem mais. Para ele entender a frase inteira, abra "Motor de transcrição" abaixo e escolha Melhor qualidade.' }
    : STTW === 'kobi' ? { ok: true, t: 'Entendendo sua voz pela nuvem do ' + name(), s: 'Já vem incluso, sem chave: entende a frase inteira, com pontuação, sempre em português.' }
    : hasW ? { ok: true, t: 'Entendendo sua voz com o Whisper', s: `É o reconhecimento usado no ChatGPT${STTW === 'groq' ? ' (pela Groq, grátis)' : STTW === 'venice' ? ' (pela Venice AI)' : ''}: entende a frase inteira, com pontuação, sempre em português.` }
    : known ? { ok: false, t: 'Entendendo no modo simples', s: 'Sem a chave grátis da Groq ele usa o reconhecimento do próprio PC, que erra bastante. Conectar leva 1 minuto.', btn: true }
    : { ok: true, t: 'Conferindo…', s: '' };
  // Tela de Voz organizada em 4 blocos numerados (cada um diz para que serve). O "Ensinar meu chamado" saiu: não funcionava bem.
  const wakeMsg = wakeBusy ? `Diga agora: <b>"Ei, ${n}"</b>…` : WAKE_RES ? (WAKE_RES.ok ? '<b style="color:var(--acc)">✓ Acordei!</b> Está funcionando.' : WAKE_RES.text ? `<b style="color:#FF7A70">✗ Não acordei</b> (entendi "${esc(WAKE_RES.text)}"). Chegue mais perto do microfone ou escolha "Acorda mais fácil" logo abaixo.` : '<b style="color:#FF7A70">✗ Não ouvi nada.</b> Confira o microfone no bloco 2.') : `Toque em Testar e diga "Ei, ${n}".`;
  const ttsName = v.tts === false ? 'Ele não fala as respostas' : v.neural && TTS && TTS.voices && TTS.voices[v.neural] ? 'Voz: ' + esc(TTS.voices[v.neural].name) + ' · ' + esc(v.style || 'robo') : v.neural ? 'Voz neural' : 'Voz do Windows';
  const music = v.musicWhileListening || 'pause';
  const head = (num, ic, t, s) => `<div class="vhd"><span class="vn">${num}</span><div><b>${ic} ${t}</b><span>${s}</span></div></div>`;
  // tela de Voz simplificada (20/11/2026, pedido do dono): vozes em cartões no topo; o resto fica em "Avançado".
  // "Como ele entende a sua fala" saiu da tela: o automático já escolhe o melhor (Groq → nuvem do Furana → PC).
  const sttFix = cur === 'offline' ? '<button class="btn pri sm" data-set="voice.stt" data-v="auto">Usar a melhor qualidade</button>' : st.btn ? '<button class="btn pri sm" data-tab="brain">Conectar a Groq</button>' : '';
  void ttsName;
  return `<h1>Voz</h1><div class="lead">Escolha a voz do ${n}. Toque em ▶ Ouvir para escutar antes.</div>
  ${st.ok ? '' : `<div class="bstatus warn"><span class="bi">!</span><div style="flex:1"><b>${st.t}</b><span>${cur === 'offline' ? 'Privado, mas erra bem mais.' : st.s}</span></div>${sttFix}</div>`}
  ${voiceGridHTML()}
  <div class="group">
    <div class="row"><div class="lbl"><b>Responder falando</b><span>Quando você pergunta por voz. Para ele parar de falar: Esc, ou clique nele.</span></div>${sw('voice.tts', v.tts)}</div>
    <div class="row"><div class="lbl"><b>Volume da voz</b><span>Só a voz do ${n}, não muda o volume do PC</span></div>${rng('voice.volume', 0, 1, 0.05, v.volume == null ? 1 : v.volume, PCT)}</div>
  </div>

  ${head(1, '👋', `Chamar o ${n} pela voz`, `Diga "Ei, ${n}" de qualquer lugar, sem tocar no PC.`)}
  <div class="group">
    <div class="row"><div class="lbl"><b>Ouvir quando eu disser "Ei, ${n}"</b><span>Já pode emendar o pedido: "Ei, ${n}, toca uma música".</span></div>${sw('voice.wake', v.wake)}</div>
    ${v.premium && jvOwned() ? `<div class="row"><div class="lbl"><b>🗣️ Chamar também de "Furana"</b><span>Além do "Ei, ${esc(name())}", ele atende quando você diz "Furana" ou "Ei, Furana".</span></div>${sw('voice.jarvisWake', v.jarvisWake !== false)}</div>` : ''}
    <div class="row" style="display:block">${vpCardHTML(v)}</div>
    <div class="row"><div class="lbl"><b>Testar</b><span>${wakeMsg}</span></div><button class="btn ${wakeBusy ? '' : 'pri'} sm" data-act="waketest">${wakeBusy ? '⏳ Ouvindo…' : '▶ Testar'}</button></div>
  </div>

  ${head(2, '🎙️', 'Microfone', 'Qual microfone ele usa para te ouvir.')}
  <div class="group">
    ${micRowHTML()}
  </div>

  <h2 style="margin-top:26px">Avançado</h2>
  ${sec('wakeadv', '👋', 'Ajustes do chamado', 'facilidade para acordar e som ao acordar', `<div class="row"><div class="lbl"><b>Ele acorda…</b><span>Acordando sozinho sem você chamar? Escolha "menos fácil". Não acorda quando você chama? "Mais fácil".</span></div>
      <div class="seg">${[['strict', 'Menos fácil'], ['normal', 'Normal'], ['flex', 'Mais fácil']].map(([x, l]) => `<button class="${sens() === x ? 'on' : ''}" data-set="voice.sens" data-v="${x}">${l}</button>`).join('')}</div></div>
    <div class="row"><div class="lbl"><b>Tocar um som quando ele acordar</b><span>Para você saber que ele está te ouvindo.</span></div>${sw('voice.chime', v.chime)}</div>`)}
  ${sec('keycmds', '⌨️', 'Comandos de voz com atalho', v.keyCmds && v.keyCmds.on ? `ligado · ${kcList().length} comando${kcList().length === 1 ? '' : 's'}` : 'falar uma frase e ele aperta um atalho de teclado', kcSecHTML(v))}
  ${sec('stt', '🧠', 'Motor de transcrição (STT)', STTW === 'local' ? 'Parakeet TDT v3 (local)' : STTW === 'groq' ? 'Groq Whisper' : STTW === 'openai' ? 'ChatGPT' : STTW === 'kobi' ? 'Furana nuvem' : 'offline', sttSecHTML())}
  ${sec('mic', '🎙️', 'Ajustes do microfone', 'tirar barulho de fundo, eco e volume automático', micSecHTML())}
  ${sec('tts', '🗣️', 'Ajustes da voz', api.isMac ? 'voz do Mac e velocidade' : 'estilo, velocidade e tom (vozes do PC)', ttsSecHTML())}
  ${sec('conv', '💬', 'Conversa', 'continuar ouvindo, interromper, música, modo silencioso', `<div class="row"><div class="lbl"><b>Continuar ouvindo depois de responder</b><span>Assim você responde a ele sem precisar dizer "Ei, ${n}" de novo.</span></div>
      <div class="seg">${[['always', 'Sempre'], ['question', 'Só se ele perguntar'], ['off', 'Nunca']].map(([x, l]) => `<button class="${(v.followUp || 'always') === x ? 'on' : ''}" data-set="voice.followUp" data-v="${x}">${l}</button>`).join('')}</div></div>
    <div class="row"><div class="lbl"><b>Interromper falando por cima</b><span>Se você começar a falar enquanto ele fala, ele para e te escuta. Funciona melhor com fone.</span></div>${sw('voice.bargeIn', v.bargeIn !== false)}</div>
    <div class="row"><div class="lbl"><b>Música enquanto ele te ouve</b><span>${music === 'pause' ? 'A música pausa e volta sozinha depois (ele te entende melhor).' : 'A música fica baixinha enquanto ele te ouve.'}</span></div>
      <div class="seg">${[['pause', 'Pausar'], ['duck', 'Abaixar']].map(([k, l]) => `<button class="${music === k ? 'on' : ''}" data-set="voice.musicWhileListening" data-v="${k}">${l}</button>`).join('')}</div></div>
    ${talkSecHTML()}`)}
  ${v.premium && isOwner() ? sec('premium', '✨', 'Voz premium (teste do dono)', 'chave do Fish, voz, testar e registro', premiumSecHTML()) : ''}
  ${sec('eleven', '🎙️', 'ElevenLabs (voz premium)', 'API key da ElevenLabs e escolha da voz', elSecHTML())}`;
}
/* cartões das vozes (topo da tela de Voz): Furana (voz premium) + vozes do PC + voz do sistema */
const JARVIS_LINE = 'Às suas ordens, senhor. Furana online. Todos os sistemas operacionais.';
let VSEL_WAIT = '';
const VPIC = { cadu: '🧑', faber: '🎩', jeff: '😄', edresson: '⚡', tuga: '⛵', antonio: '🎙️' };
// vozes "online" (Antonio): não baixam nada e funcionam também no Mac
const vOnline = (id) => !!(TTS && TTS.voices && TTS.voices[id] && TTS.voices[id].online);
function curVoice() { const v = S.settings.voice; if (v.premium) return 'jarvis'; if (!v.neural || (api.isMac && !vOnline(v.neural))) return 'sys'; return TTS && TTS.voices && TTS.voices[v.neural] && !TTS.voices[v.neural].ready ? 'sys' : v.neural; } // voz escolhida mas não baixada: na prática fala com a do sistema
function voiceGridHTML() {
  const cur = curVoice(); const busy = TTS && TTS.job && TTS.job.busy;
  const L = [];
  if (TTS && TTS.voices) {
    const on = Object.entries(TTS.voices).filter(([, x]) => x.online), off = api.isMac ? [] : Object.entries(TTS.voices).filter(([, x]) => !x.online);
    for (const [id, x] of on) L.push({ id, name: x.name, desc: x.desc + ' · grátis', pic: VPIC[id] || '🗣️', tag: 'NOVA', ready: true });
    for (const [id, x] of off) L.push({ id, name: x.name, desc: x.desc + ' · grátis, funciona sem internet', pic: VPIC[id] || '🗣️', ready: x.ready });
  }
  L.push({ id: 'sys', name: api.isMac ? 'Voz do Mac' : 'Voz do Windows', desc: 'Já vem no computador, sem baixar nada', pic: '💻', ready: true });
  return `<div class="vgrid">${L.map((x) => {
    const on = cur === x.id; const wait = VSEL_WAIT === x.id && busy;
    const sel = on ? '<button class="btn sm" disabled>✓ Em uso</button>' : `<button class="btn sm pri" data-vsel="${x.id}"${busy ? ' disabled' : ''}>${wait ? '⏳ ' + (TTS.job.pct || 0) + '%' : x.ready ? 'Selecionar' : 'Baixar e usar'}</button>`;
    const cfgOn = VCFG === x.id;
    return `<div class="vcard${x.id === 'jarvis' ? ' jv' : ''}${on ? ' on' : ''}"><div class="vbtns"><button class="btn sm" data-vhear="${x.id}"${x.ready ? '' : ' disabled title="Baixe a voz primeiro (60 MB)"'}>▶ Ouvir</button>${sel}<button class="btn sm vgear${cfgOn ? ' pri' : ''}" data-vcfg="${x.id}" title="Ajustes desta voz">⚙</button></div>
      <div class="vpic">${x.pic}${x.tag ? `<i class="vtag">${x.tag}</i>` : ''}</div><b>${esc(x.name)}</b><span>${esc(x.desc)}</span>${x.id === 'jarvis' ? vozCardBtn() : ''}</div>`;
  }).join('')}${VCFG && L.find((x) => x.id === VCFG) ? voiceCfgHTML(L.find((x) => x.id === VCFG)) : ''}</div>${TTS && TTS.job && TTS.job.error ? `<div class="row"><span class="tag warn">${esc(TTS.job.error)}</span></div>` : ''}${VOZOPEN ? `<div class="vozmodal"><div class="vozmodal-c"><button class="btn sm vozx" data-act="vozfechar" title="Fechar">✕</button>${vozCreditosHTML()}</div></div>` : ''}`;
}
/* créditos da voz premium (servidor + Mercado Pago): saldo, pacotes e compra. O cliente nunca digita chave: a licença
   deste PC identifica a pessoa; depois de pagar, o Furana confere sozinho e liga o Furana */
let VOZ = null, VOZACEITE = true, /* pedido do dono: o aceite já vem marcado (a pessoa pode desmarcar) */ VOZBUY = '', VOZOPEN = false; // VOZOPEN = balão de créditos aberto por cima da tela de Voz
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && VOZOPEN) { VOZOPEN = false; render(true); } });
const OWNER_EMAILS = ['hiagorzandonadi@gmail.com']; // só o dono vê o teste com a chave do Fish local
const isOwner = () => OWNER_EMAILS.includes(String((S.settings.license || {}).email || '').trim().toLowerCase());
const jvOwned = () => !!(S.settings.voice.jarvisOwned || isOwner()); // entalho Furana: só para quem comprou a voz
const brl = (n) => 'R$ ' + Number(n).toFixed(2).replace('.', ',');
// botão no cartão do Furana: mostra o saldo e leva para "Créditos do Furana" (comprar e ver o uso)
function vozCardBtn() {
  if (VOZ === null) vozLoad(); // o saldo aparece no botão mesmo com o balão fechado
  const ok = VOZ && VOZ.ok; const f = ok ? Math.max(0, VOZ.falas || 0) : 0;
  const tem = ok && f > 0;
  return `${tem ? `<small class="vozsaldo">🎙️ ${f.toLocaleString('pt-BR')} falas restantes</small>` : ''}<button class="btn sm ${tem ? '' : 'pri'} vozcard" data-act="vozver">💳 ${tem ? 'Comprar / ver uso' : 'Comprar falas'}</button>`;
}
function vozLoad() { VOZ = { loading: true }; api.vozConta().then((c) => { VOZ = c || { ok: false }; if (tab === 'voice') render(true); }).catch(() => { VOZ = { ok: false }; }); }
function vozCreditosHTML() {
  if (VOZ === null || (VOZ.esperando && S.settings.voice.premium)) vozLoad(); // pagamento caiu (a voz ligou): busca o saldo novo
  const opc = '<p class="vozfix">A voz premium é opcional. O Furana continua funcionando normalmente sem ela.</p>';
  if (VOZ.loading) return `<div class="vozbox"><b>🤖 Créditos do Furana</b><span class="muted">Carregando seus créditos…</span></div>`;
  if (!VOZ.ok) return `<div class="vozbox"><b>🤖 Créditos do Furana</b><span class="muted">${VOZ.error === 'licenca' ? 'Ative o Furana com o e-mail da compra para usar a voz premium.' : 'Sem conexão com o servidor agora.'}</span><button class="btn sm" data-act="vozrefresh">Tentar de novo</button>${opc}</div>`;
  const tot = Math.max(VOZ.total || 0, VOZ.falas || 0); const falas = Math.max(0, VOZ.falas || 0);
  const pct = tot ? Math.max(0, Math.min(100, (falas / tot) * 100)) : 0; const low = tot > 0 && falas <= tot * 0.1;
  const fmtN = (n) => Number(n).toLocaleString('pt-BR');
  // quanto tempo dura: uso médio de 30 falas por dia (rotina do "bom dia" + umas conversas)
  const dura = (falas) => { const d = Math.round(falas / 30); const m = Math.floor(d / 30), r = d % 30; return 'Dura ~' + (m ? m + (m > 1 ? ' meses' : ' mês') + (r ? ' e ' : '') : '') + (r || !m ? r + (r === 1 ? ' dia' : ' dias') : '') + ' falando com ele todo dia'; };
  const usadas = Math.max(0, (VOZ.total || 0) - falas);
  // topo: "reator" do Furana + título + ouvir a amostra (grátis)
  const hero = `<div class="vz-hero"><div class="vz-orb"><i></i><b></b></div><div class="vz-ht"><small>VOZ PREMIUM</small><h2>Furana</h2><p>O Furana passa a falar com a voz realista do Furana Pague só pelo que usar — sem mensalidade.</p>
    <div class="vz-hb"><button class="btn sm vz-ouvir" data-vhear="jarvis">▶ Ouvir amostra grátis</button><button class="btn sm vz-ghost" data-act="vozrefresh" title="Atualizar saldo">🔄</button></div></div></div>`;
  // saldo (só quem já comprou)
  const compras = (VOZ.hist || []).slice(0, 3).map((h) => `<div class="vozh-i"><span>${esc(new Date(h.at).toLocaleDateString('pt-BR'))}</span><b>${esc(String(h.motivo || '').replace(/\s*\(MP [^)]*\)/, '').replace(/^compra /, 'Compra: '))}</b><em class="${h.falas < 0 ? 'neg' : ''}">${h.falas > 0 ? '+' : ''}${fmtN(h.falas)} falas</em></div>`).join('');
  const saldo = tot ? `<div class="vz-saldo"><div class="vz-sn"><b>${fmtN(falas)}</b><span>de ${fmtN(tot)} respostas restantes</span></div><div class="vozbar${low ? ' low' : ''}"><i style="width:${pct.toFixed(1)}%"></i></div>
      <div class="vozuso"><span>✅ Já usou <b>${fmtN(usadas)}</b></span><span>🛒 Comprou <b>${fmtN(VOZ.total || 0)}</b></span></div>
      ${low ? `<span class="tag warn">${falas ? '⚠️ Seus créditos estão acabando.' : 'Créditos esgotados — o Furana segue com a voz normal.'}</span>` : ''}${compras ? `<div class="vozhist"><small>Suas compras</small>${compras}</div>` : ''}</div>`
    : '<div class="vz-saldo vz-novo"><b>Escolha um pacote 👇</b><span>Pagou, liberou: a voz liga sozinha em segundos, sem chave para digitar.</span></div>';
  // planos: o do meio em destaque
  const L = VOZ.pacotes || []; const porFala = (p) => p.preco / p.falas;
  const melhor = L.length ? L.reduce((a, b) => (porFala(b) < porFala(a) ? b : a)) : null;
  const packs = L.map((p, i) => {
    const top = L.length >= 3 && i === 1; const badge = top ? '<i class="vz-badge">⭐ Mais escolhido</i>' : melhor && p.id === melhor.id && L.length > 1 ? '<i class="vz-badge vz-b2">💎 Melhor preço</i>' : '';
    const centavos = (porFala(p) * 100).toFixed(1).replace('.', ',');
    return `<div class="vz-plan${top ? ' top' : ''}">${badge}<span class="vz-pn">${esc(p.nome)}</span><b class="vz-pf">${fmtN(p.falas)}<small> respostas</small></b>
      <div class="vz-pp"><em>${brl(p.preco)}</em><small>${centavos} centavos por resposta</small></div>
      <ul><li>${dura(p.falas)}</li><li>Libera na hora, sem digitar chave</li><li>Não expira</li></ul>
      <button class="vz-cta${top ? ' top' : ''}" data-vozbuy="${esc(p.id)}"${VOZBUY ? ' disabled' : ''}>${VOZBUY === p.id ? '⏳ Abrindo o pagamento…' : 'Comprar ' + esc(p.nome)}</button></div>`;
  }).join('');
  const espera = VOZ.esperando ? '<div class="vz-espera">⏳ Esperando o pagamento… quando cair, a voz do Furana liga sozinha (o Pix às vezes leva 1 minuto).</div>' : '';
  // bônus de quem compra qualquer pacote + por que a voz não é de graça
  const bonus = `<div class="vz-bonus"><div class="vz-bh">🎁 Bônus em qualquer pacote</div>
    <div class="vz-bi"><span class="vz-bic">☀️</span><div><b>Protocolo Despertar</b><small>A rotina de bom dia dos vídeos do Instagram, já configurada: sua música começa, o Furana escaneia o clima no mapa, mostra suas tarefas, conta as notícias e te chama para trabalhar.</small></div></div>
    <div class="vz-bi"><span class="vz-bic">🧠</span><div><b>Novas habilidades do Furana</b><small>Vamos lançar habilidades novas com o tempo — quem tem a voz recebe todas de presente, sem pagar nada a mais.</small></div></div>
    <p class="vz-porque">Por que não é de graça? A voz realista é gerada num servidor de voz que cobra por cada fala. Por isso você paga só o que usar — sem mensalidade.</p></div>`;
  return `<div class="vozbox vz2">${hero}${saldo}<div class="vz-plans">${packs}</div>${espera}${bonus}
    <label class="vozok"><input type="checkbox" data-vozaceite${VOZACEITE ? ' checked' : ''}> Entendo que os créditos são consumidos conforme o uso.</label>
    <div class="vz-pay"><span>🔒 Pagamento seguro pelo Mercado Pago</span><span class="vz-mt">Pix</span><span class="vz-mt">Cartão</span><span class="vz-mt">Boleto</span></div>${opc}</div>`;
}
/* ⚙ de cada voz: ajustes rápidos (atalhos) + controles de 0 a 10 ("o quão sarcástico" etc.) */
let VCFG = '';
const JPRESETS = [['classico', '🎩 Clássico', [3, 3, 4]], ['sarcastico', '😏 Sarcástico', [8, 6, 4]], ['intenso', '🔥 Intenso', [2, 1, 9]], ['calmo', '🧘 Calmo', [1, 2, 1]], ['engracado', '😄 Engraçado', [5, 9, 5]]];
const VSTYLES = [['robo', '🤖 Robozinho'], ['fofo', '🥰 Fofinho'], ['natural', '🙂 Natural'], ['grave', '😎 Grave'], ['mordomo', '🎩 Mordomo'], ['locutor', '📻 Locutor'], ['robotico', '🦾 Robô clássico'], ['esquilo', '🐿️ Esquilo'], ['gigante', '🗿 Gigante'], ['radinho', '☎️ Radinho']];
function voiceCfgHTML(x) {
  const v = S.settings.voice; const n10 = (k, d) => (v[k] == null ? d : Number(v[k]));
  const head = `<div class="vcfg-h"><b>⚙ Ajustes: ${esc(x.name)}</b><button class="btn sm" data-vcfg="">Fechar</button></div>`;
  if (x.id === 'jarvis') {
    const cur = [n10('jSarc', 3), n10('jHumor', 3), n10('jInten', 4)].join(',');
    return `<div class="vcfg">${head}
      <div class="row" style="flex-wrap:wrap"><div class="lbl"><b>Atalhos</b><span>Um toque ajusta tudo abaixo. Vale para o jeito de responder do Furana</span></div><div class="seg" style="flex-wrap:wrap">${JPRESETS.map(([id, l, p]) => `<button class="${p.join(',') === cur ? 'on' : ''}" data-jpre="${id}">${l}</button>`).join('')}</div></div>
      <div class="row"><div class="lbl"><b>😏 O quão sarcástico</b><span>0 = nada de ironia · 10 = alfinetadas elegantes o tempo todo</span></div>${rng('voice.jSarc', 0, 10, 1, n10('jSarc', 3), FMT.num)}</div>
      <div class="row"><div class="lbl"><b>😄 O quão engraçado</b><span>0 = sério · 10 = piadinhas sempre que der</span></div>${rng('voice.jHumor', 0, 10, 1, n10('jHumor', 3), FMT.num)}</div>
      <div class="row"><div class="lbl"><b>🔥 O quão intenso</b><span>0 = sereno · 10 = energia de missão crítica</span></div>${rng('voice.jInten', 0, 10, 1, n10('jInten', 4), FMT.num)}</div>
      <div class="row"><div class="lbl"><b>⏩ Velocidade da fala</b></div>${rng('voice.premiumSpeed', 0.8, 1.3, 0.05, v.premiumSpeed || 1, FMT.x)}</div>
      <div class="row"><div class="lbl"><b>👏 Bater palma 2 vezes inicia a rotina</b><span>Duas palmas seguidas começam o "Bom dia, Furana". O microfone fica ligado ouvindo as palmas (funciona mesmo com o "Ei, Furana" desligado). Funciona melhor com a música baixa ou parada; depois de disparar, espera 30 s para poder disparar de novo.</span></div>${sw('voice.clap', !!v.clap)}</div>
      <div class="row"><div class="lbl"><b>🗣️ Chamar também de "Furana"</b><span>Além do "Ei, ${esc(name())}", ele responde quando você diz "Furana" ou "Ei, Furana".</span></div>${sw('voice.jarvisWake', v.jarvisWake !== false)}</div></div>`;
  }
  const style = x.id === 'sys' ? '' : `<div class="row" style="flex-wrap:wrap"><div class="lbl"><b>Estilo</b><span>Toque para ouvir na hora</span></div><div class="seg" style="flex-wrap:wrap">${VSTYLES.map(([s, l]) => `<button class="${(v.style || 'robo') === s ? 'on' : ''}" data-vstyle="${x.id}|${s}">${l}</button>`).join('')}</div></div>`;
  return `<div class="vcfg">${head}${style}
    <div class="row"><div class="lbl"><b>⏩ Velocidade</b></div>${rng('voice.rate', 0.6, 1.8, 0.05, v.rate, FMT.x)}</div>
    <div class="row"><div class="lbl"><b>🎵 Tom</b><span>Mais alto = voz mais fininha</span></div>${rng('voice.pitch', 0.5, 2, 0.05, v.pitch, FMT.x)}</div></div>`;
}
function voiceHear(id) {
  const o = { ...S.settings.voice };
  // amostra do Furana: arquivo que vem com o app (não gasta crédito nem precisa de internet)
  // são 4 amostras: cada toque em "Ouvir" toca a próxima
  if (id === 'jarvis') { try { const AM = ['jarvis-amostra.mp3', 'jarvis-amostra-2.mp3', 'jarvis-amostra-3.mp3', 'jarvis-amostra-4.mp3']; voiceHear.n = ((voiceHear.n == null ? -1 : voiceHear.n) + 1) % AM.length; const a = new Audio(AM[voiceHear.n]); a.volume = o.volume == null ? 1 : Math.max(0, Math.min(1, o.volume)); return a.play().catch(() => KVoice.speak(JARVIS_LINE, { ...o, premium: false })); } catch { return; } }
  // ouvir uma voz que não é a atual: estilo natural (o "mordomo" põe eco/sala e parecia outra voz tocando por trás)
  return KVoice.speak(`Oi! Eu sou o ${name()}. Esta é a minha voz.`, { ...o, premium: false, neural: id === 'sys' ? '' : id, style: id === o.neural ? o.style : 'natural' });
}
async function voiceSelect(id) {
  const v = S.settings.voice; const a = S.settings.ai;
  if (id === 'jarvis') {
    // sem créditos (e sem a chave de teste do dono): mostra os pacotes em vez de ligar uma voz que não vai falar
    if (!(await api.premiumHasKey().catch(() => '')) && (!VOZ || !VOZ.ok || !(VOZ.falas > 0))) {
      if (!VOZ || !VOZ.ok) vozLoad(); toast('Escolha um pacote de falas para ativar o Furana'); VOZOPEN = true; render(true); return;
    }
    await setS('voice.premiumProvider', ''); await setS('voice.premium', true); await setS('voice.tts', true); await setS('ai.personality', 'jarvis');
    render(true); toast('Furana ativado'); KVoice.speak(JARVIS_LINE, { ...S.settings.voice, premium: true }); return;
  }
  if (id !== 'sys' && TTS && TTS.voices && TTS.voices[id] && !TTS.voices[id].ready) { VSEL_WAIT = id; api.ttsInstall(id); TTS.job = { busy: true, status: 'Baixando a voz…', pct: 0 }; return render(true); }
  if (v.premium) await setS('voice.premium', false);
  if (id !== 'sys' && id !== v.neural) await setS('voice.style', 'natural'); // voz nova começa limpa; o estilo muda no ⚙
  await setS('voice.neural', id === 'sys' ? '' : id); await setS('voice.tts', true); render(true);
  KVoice.speak('Oi! Agora eu falo assim. Gostou da minha voz nova?', { ...S.settings.voice, premium: false });
}
// voz premium — etapa 1 (teste local): chave do Fish só neste PC, escolha da voz por ID e registro de cada resposta
let PKEY, PVL = null, PLOG = null;
function premiumSecHTML() {
  const v = S.settings.voice; const rr = () => { if (tab === 'voice') render(true); };
  if (PKEY === undefined) { PKEY = ''; api.premiumHasKey().then((k) => { PKEY = k || ''; rr(); }).catch(() => {}); }
  if (PLOG === null) { PLOG = []; api.premiumLog(8).then((L) => { PLOG = L || []; rr(); }).catch(() => {}); }
  const keyRow = PKEY ? `<div class="row"><div class="lbl"><b>Chave do Fish Audio</b><span>Salva só neste PC, criptografada (${esc(PKEY)})</span></div><button class="btn sm" data-act="pkeydel">Remover</button></div>`
    : `<div class="row" style="flex-wrap:wrap"><div class="lbl"><b>Chave do Fish Audio</b><span>Só para o teste. Fica criptografada neste PC.</span></div><input class="inp" id="pkey" type="password" placeholder="Cole a chave aqui" style="max-width:240px"><button class="btn pri sm" data-act="pkeysave">Salvar</button></div>`;
  const list = PVL ? (PVL.busy ? '<div class="row muted">Procurando vozes…</div>' : PVL.ok ? PVL.items.map((x) => `<div class="row"><div class="lbl"><b>${esc(x.title)}</b><span>${esc(x.desc || x.id)}</span></div>${v.premiumVoice === x.id ? '<span class="tag ok">✓ Em uso</span>' : `<button class="btn sm" data-pv="${esc(x.id)}">Usar</button>`}</div>`).join('') || '<div class="row muted">Nenhuma voz encontrada.</div>' : `<div class="row"><span class="tag warn">${esc(PVL.error || 'Não deu certo')}</span></div>`) : '';
  const logRows = (PLOG || []).map((r) => `<div class="row" style="font-size:12px"><div class="lbl"><b>${esc(new Date(r.at).toLocaleTimeString('pt-BR'))} · ${r.chars} caracteres · ${Math.round((r.bytes || 0) / 1024)} KB</b><span>Espera ${r.waitMs} ms${r.cache ? ' · do cache' : ''}${r.ok ? '' : ' · ✗ ' + esc(r.error || '')}</span></div></div>`).join('');
  return `${keyRow}
    <div class="row" style="flex-wrap:wrap"><div class="lbl"><b>Voz</b><span>${v.premiumVoice ? 'ID em uso: ' + esc(v.premiumVoice) : 'Usando a voz padrão (82d13948…). Para trocar, escolha abaixo ou cole o ID'}</span></div><input class="inp" id="pvoice" placeholder="ID da voz" value="${esc(v.premiumVoice || '')}" style="max-width:220px"><button class="btn sm" data-act="pvoicesave">Usar</button><button class="btn sm" data-act="pvlist">🔎 Vozes em português</button></div>
    ${list}
    <div class="row"><div class="lbl"><b>Testar</b><span>Fala a resposta completa por voz.</span></div><button class="btn pri sm" data-act="ptest">▶ Ouvir</button></div>
    <div class="row"><div class="lbl"><b>Registro das últimas respostas</b><span>caracteres, tamanho, tempo de espera e se veio do cache</span></div><button class="btn sm" data-act="plog">🔄</button><button class="btn sm" data-act="pcache">Limpar cache</button></div>
    ${logRows || '<div class="row muted">Nada ainda.</div>'}`;
}
// ElevenLabs — voz premium com a API key do próprio usuário. A chave fica criptografada no PC (secrets.bin).
let ELKEY, ELVL = null;
function elSecHTML() {
  const v = S.settings.voice; const rr = () => { if (tab === 'voice') render(true); };
  if (ELKEY === undefined) { ELKEY = ''; api.elHasKey().then((k) => { ELKEY = k || ''; rr(); }).catch(() => {}); }
  const chosen = v.premiumProvider === 'elevenlabs' ? (v.premiumVoice || '') : '';
  const keyRow = ELKEY
    ? `<div class="row"><div class="lbl"><b>API key da ElevenLabs</b><span>Salva só neste PC, criptografada (${esc(ELKEY)})</span></div><button class="btn sm" data-act="elkeydel">Remover</button></div>`
    : `<div class="row" style="flex-wrap:wrap"><div class="lbl"><b>API key da ElevenLabs</b><span>Pega em elevenlabs.io → seu perfil → API Keys. Fica criptografada neste PC.</span></div><input class="inp" id="elkey" type="password" placeholder="Cole a API key" style="max-width:260px"><button class="btn pri sm" data-act="elkeysave">Salvar</button></div>`;
  const list = ELVL ? (ELVL.busy ? '<div class="row muted">Carregando vozes…</div>' : ELVL.ok ? (ELVL.items.map((x) => `<div class="row"><div class="lbl"><b>${esc(x.title)}</b><span>${esc(x.desc || x.id)}</span></div>${chosen === x.id ? '<span class="tag ok">✓ Em uso</span>' : `<button class="btn sm" data-elv="${esc(x.id)}">Usar</button>`}</div>`).join('') || '<div class="row muted">Nenhuma voz encontrada.</div>') : `<div class="row"><span class="tag warn">${esc(ELVL.error || 'Não deu certo')}</span></div>`) : '';
  const atual = chosen ? `<div class="row"><div class="lbl"><b>Voz escolhida</b><span>ID: ${esc(chosen)}</span></div><button class="btn sm" data-act="eltest">▶ Ouvir</button><button class="btn sm" data-act="eloff">Desligar</button></div>` : '';
  return `${keyRow}${atual}
    <div class="row" style="flex-wrap:wrap"><div class="lbl"><b>Vozes da conta</b><span>Carregue as vozes da sua conta e escolha a que o ${esc(name())} vai usar.</span></div><button class="btn sm" data-act="ellist">🔎 Carregar vozes</button></div>
    ${list}
    <div class="row"><div class="lbl"><b>Testar</b><span>Fala uma amostra com a voz escolhida (consome um pouco de crédito da ElevenLabs).</span></div><button class="btn pri sm" data-act="eltest">▶ Ouvir</button></div>`;
}
// Mac: as vozes são as do próprio macOS (comando "say"); as neurais e a "voz do Windows" não existem lá
let MACV = null;
function macVoicesHTML() {
  const v = S.settings.voice;
  if (MACV === null) { MACV = []; api.macVoices().then((L) => { MACV = L || []; if (tab === 'voice') render(true); }).catch(() => {}); }
  const pt = MACV.filter((x) => /^pt/i.test(x.lang)), outras = MACV.filter((x) => !/^pt/i.test(x.lang));
  const opt = (x) => `<option value="${esc(x.name)}"${v.voiceName === x.name ? ' selected' : ''}>${esc(x.name)} (${esc(x.lang)})</option>`;
  return `<div class="row" style="flex-wrap:wrap"><div class="lbl"><b>Voz do Mac</b><span>${MACV.length ? `${pt.length} voz(es) em português no seu Mac` : 'Procurando as vozes do Mac…'}</span></div>
      <select class="inp" data-selchange="voice.voiceName"><option value="">Automática (Luciana, português)</option>${pt.map(opt).join('')}${outras.length ? `<optgroup label="Outros idiomas">${outras.map(opt).join('')}</optgroup>` : ''}</select><button class="btn sm" data-act="speaktest">▶ Ouvir</button></div>
    <div class="row"><div class="lbl"><b>Quer uma voz mais bonita?</b><span>No Mac, abra <b>Ajustes do Sistema → Acessibilidade → Conteúdo Falado → Voz do Sistema → Gerenciar Vozes</b>, procure <b>Português (Brasil)</b> e baixe a <b>Luciana (Aprimorada)</b> ou a <b>Felipe (Aprimorada)</b>. Depois toque em 🔄 e escolha aqui.</span></div><button class="btn sm" data-act="macvreload">🔄</button></div>
    <div class="row"><div class="lbl"><b>Velocidade</b></div>${rng('voice.rate', 0.6, 1.8, 0.05, v.rate, FMT.x)}</div>`;
}
function ttsSecHTML() {
  const v = S.settings.voice;
  if (api.isMac) return macVoicesHTML();
  // a lista de vozes virou os cartões do topo (voiceGridHTML); aqui ficam só os ajustes
  return `${TTS && TTS.job.busy ? `<div class="row" style="display:block"><b>${esc(TTS.job.status)}</b><div class="prog"><i style="width:${TTS.job.pct}%"></i></div></div>` : ''}
    <div class="row" style="flex-wrap:wrap"><div class="lbl"><b>Estilo</b><span>Para as vozes do PC (Cadu, Faber, Jeff…). Depois de escolher, toque em ▶ Ouvir</span></div><div class="seg" style="flex-wrap:wrap">${[['robo', '🤖 Robozinho fofo'], ['fofo', '🥰 Fofinho'], ['natural', '🙂 Natural'], ['grave', '😎 Grave'], ['mordomo', '🎩 Mordomo'], ['locutor', '📻 Locutor'], ['robotico', '🦾 Robô clássico'], ['esquilo', '🐿️ Esquilo'], ['gigante', '🗿 Gigante'], ['radinho', '☎️ Radinho']].map(([s, l]) => `<button class="${(v.style || 'robo') === s ? 'on' : ''}" data-set="voice.style" data-v="${s}">${l}</button>`).join('')}<button class="btn sm" data-act="speaktest">▶ Ouvir</button></div></div>
    ${v.neural || v.premium ? '' : `<div class="row"><div class="lbl"><b>Qual voz do Windows</b></div><select class="inp" data-selchange="voice.voiceName"><option value="">Automática (português)</option>${VOICES.map((x) => `<option value="${esc(x.name)}"${v.voiceName === x.name ? ' selected' : ''}>${esc(x.name)} (${x.lang})</option>`).join('')}</select><button class="btn sm" data-act="speaktest">▶ Ouvir</button></div>`}
    <div class="row"><div class="lbl"><b>Velocidade</b></div>${rng('voice.rate', 0.6, 1.8, 0.05, v.rate, FMT.x)}</div>
    <div class="row"><div class="lbl"><b>Tom</b><span>Mais alto = voz mais fofinha</span></div>${rng('voice.pitch', 0.5, 2, 0.05, v.pitch, FMT.x)}</div>`;
}
function talkSecHTML() {
  const v = S.settings.voice; const n = esc(name());
  return `<div class="row"><div class="lbl"><b>🤫 Modo só executar</b><span>Ele faz o que você pede e não fala nada (nem continua ouvindo depois). Quando faz algo, só pisca o entalho. Se for uma pergunta, a resposta aparece escrita, sem áudio.</span></div>${sw('voice.silent', !!v.silent)}</div>
    <div class="row"><div class="lbl"><b>Ações rápidas em silêncio</b><span>Quando você só manda fazer (dar play, próxima música, volume, marcar hábito), o ${n} faz sem responder falando</span></div>${sw('voice.quiet', v.quiet !== false)}</div>
    <div class="row"><div class="lbl"><b>Falar também quando eu escrevo</b></div>${sw('voice.ttsAlways', !!v.ttsAlways)}</div>`;
}
/* ---------- Rotinas ---------- */
let RT = null;
function stepEditor(st, ri, si) {
  const sel = `<select class="inp" data-stt="${ri}|${si}">${STEP_TYPES.map(([v, l]) => `<option value="${v}"${st.t === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
  let f = '';
  if (st.t === 'timer') f = `<input class="inp" data-stf="${ri}|${si}|name" value="${esc(st.name || '')}" placeholder="Nome" style="width:140px"><input class="inp" type="number" data-stf="${ri}|${si}|min" value="${st.min || 25}" style="width:80px"> min`;
  if (st.t === 'briefing') f = `<span class="muted" style="font-size:12.5px">Bom dia + tempo + tarefas + notícias, em cartões</span><input class="inp" type="number" min="1" max="5" data-stf="${ri}|${si}|n" value="${st.n || 4}" style="width:64px" title="Quantas notícias"><input class="inp" data-stf="${ri}|${si}|tema" value="${esc(st.tema || '')}" placeholder="Tema das notícias (opcional)" style="width:190px">`;
  if (st.t === 'music') f = `<select class="inp" data-stf="${ri}|${si}|a">${[['play', 'Tocar'], ['pause', 'Pausar'], ['next', 'Próxima'], ['search', 'Buscar e tocar']].map(([v, l]) => `<option value="${v}"${st.a === v ? ' selected' : ''}>${l}</option>`).join('')}</select>${st.a === 'search' ? `<input class="inp" data-stf="${ri}|${si}|q" value="${esc(st.q || '')}" placeholder="Música ou artista">` : ''}`;
  if (st.t === 'open') f = `<input class="inp" data-stf="${ri}|${si}|target" value="${esc(st.target || '')}" placeholder="Nome do app, https://site ou arquivo" style="width:260px"><button class="btn sm" data-stpick="${ri}|${si}|file" title="Escolher um programa, atalho ou arquivo do PC">📁 Escolher app ou arquivo</button><button class="btn sm" data-stpick="${ri}|${si}|folder" title="Escolher uma pasta">📂 Pasta</button>`;
  if (st.t === 'say') f = `<input class="inp" data-stf="${ri}|${si}|text" value="${esc(st.text || '')}" placeholder="O que o ${esc(name())} fala" style="width:300px">`;
  if (st.t === 'habit') f = `<select class="inp" data-stf="${ri}|${si}|id">${S.habits.map((h) => `<option value="${h.id}"${st.id === h.id ? ' selected' : ''}>${esc(h.icon + ' ' + h.name)}</option>`).join('')}</select>`;
  if (st.t === 'volume') f = `<input class="inp" type="number" min="0" max="100" data-stf="${ri}|${si}|v" value="${st.v ?? 30}" style="width:80px"> %`;
  if (st.t === 'window') f = `<input class="inp" data-stf="${ri}|${si}|app" value="${esc(st.app || '')}" placeholder="App (ex.: Chrome)" style="width:150px"><select class="inp" data-stf="${ri}|${si}|pos">${[['max', 'Tela cheia'], ['left', 'Metade esquerda'], ['right', 'Metade direita'], ['min', 'Minimizar'], ['front', 'Trazer pra frente']].map(([v, l]) => `<option value="${v}"${(st.pos || 'max') === v ? ' selected' : ''}>${l}</option>`).join('')}</select>${['max', 'left', 'right'].includes(st.pos || 'max') ? `<select class="inp" data-stf="${ri}|${si}|mon">${[1, 2, 3].map((n) => `<option value="${n}"${Number(st.mon || 1) === n ? ' selected' : ''}>Monitor ${n}</option>`).join('')}</select>` : ''}`;
  if (st.t === 'vpn') f = `<input class="inp" data-stf="${ri}|${si}|name" value="${esc(st.name || '')}" placeholder="Nome da VPN (Configurações → VPN)" style="width:260px">`;
  if (st.t === 'wait') f = `<input class="inp" type="number" min="1" max="60" data-stf="${ri}|${si}|s" value="${st.s || 2}" style="width:80px"> segundos`;
  if (st.t === 'minall') f = '<span class="muted" style="font-size:12.5px">Minimiza todas as janelas</span>';
  const bf = st.t === 'briefing' ? bfVolHTML(st, ri, si) : ''; // barras de volume da Apresentação: linha de baixo, largura toda
  return `<div class="step${bf ? ' stepbf' : ''}"><span class="n">${si + 1}</span>${sel}${f}<span style="flex:1"></span><button class="btn sm" data-strm="${ri}|${si}">✕</button>${bf}</div>`;
}
function vRoutines() {
  if (!RT) RT = JSON.parse(JSON.stringify(S.routines || []));
  return `<div style="display:flex;align-items:center;gap:10px"><h1 style="flex:1">Rotinas</h1><button class="btn" data-act="rtadd">+ Nova rotina</button><button class="btn pri" data-act="rtsave">Salvar</button></div>
  <div class="lead">Uma frase faz várias coisas de uma vez: abrir apps, arquivos e sites, organizar as janelas nos monitores, minimizar, conectar a VPN, tocar música e falar quando terminar. Escolha a <b>frase</b> que inicia a rotina e diga "Ei, ${esc(name())}, <i>frase</i>" (funciona sem internet), ou toque em Rodar.<br><span class="muted">Também dá para criar por voz: "cria uma rotina chamada iniciar meu trabalho: abre o Teams, coloca o Chrome no monitor 2 e diz tudo pronto".</span></div>
  ${RT.map((r, ri) => `<div class="rt"><div class="rt-h"><span style="font-size:22px">⚡</span><input class="inp" data-rtf="${ri}|name" value="${esc(r.name)}" style="width:200px"><span class="muted" title="Pode colocar várias, separadas por vírgula">frases:</span><input class="inp" data-rtf="${ri}|phrase" value="${esc(r.phrase)}" placeholder="Várias? Separe por vírgula: bom dia jarvis, acorda jarvis" title="Pode colocar várias frases, separadas por vírgula" style="flex:1"><button class="btn sm pri" data-rtrun="${esc(r.name)}">▶ Rodar</button><button class="btn sm red" data-rtdel="${ri}">Excluir</button></div>
    ${(r.steps || []).map((st, si) => stepEditor(st, ri, si)).join('')}<button class="btn sm" data-stadd="${ri}" style="margin-top:6px">+ Ação</button></div>`).join('')}
  ${resumoHTML()}`;
}
// resumo do dia personalizável ("Ei, Furana, resumo do dia" ou a ação "Resumo do dia" numa rotina)
function resumoHTML() {
  const R = { saudacao: true, tarefas: true, ontem: true, agenda: true, clima: true, emails: true, noticias: true, tratamento: 'senhor', temaNoticias: '', ...(S.settings.resumo || {}) };
  const row = (k, t, s) => `<div class="row"><div class="lbl"><b>${t}</b><span>${s}</span></div>${sw('resumo.' + k, R[k] !== false)}</div>`;
  return `<h2>📋 Resumo do dia</h2><div class="lead" style="margin-top:-4px">O que o ${esc(name())} fala quando você pede "resumo do dia" (ou numa rotina de bom dia).</div><div class="group">
    ${row('saudacao', 'Bom dia, boa tarde ou boa noite', 'Começa cumprimentando')}
    <div class="row"><div class="lbl"><b>Como ele te chama</b></div><div class="seg">${[['senhor', 'Senhor'], ['senhora', 'Senhora'], ['nome', 'Pelo nome'], ['nenhum', 'Nada']].map(([v, l]) => `<button class="${R.tratamento === v ? 'on' : ''}" data-set="resumo.tratamento" data-v="${v}">${l}</button>`).join('')}</div></div>
    ${row('tarefas', 'Tarefas e lembretes de hoje', 'O que está marcado para o dia')}
    ${row('ontem', 'O que ficou de antes', 'Tarefas atrasadas, que passaram para hoje')}
    ${row('agenda', 'Agenda', 'Compromissos de hoje do Google Agenda, Outlook ou iCloud (conecte em Celular)')}
    ${row('clima', 'Clima', 'Temperatura e chance de chuva ou temporal na sua cidade')}
    ${row('emails', 'E-mails', 'Os últimos e-mails importantes (conecte o e-mail em Celular)')}
    ${row('noticias', 'Notícias', 'As principais notícias do dia')}
    ${R.noticias !== false ? `<div class="row"><div class="lbl"><b>Notícias sobre</b><span>Deixe vazio para as principais do dia</span></div><input class="inp" data-setchange="resumo.temaNoticias" value="${esc(R.temaNoticias || '')}" placeholder="Ex.: tecnologia, futebol, economia" style="width:240px"></div>` : ''}
  </div>`;
}

/* ---------- Entalho ---------- */
// prévias animadas (em loop) de cada animação, para ver antes de escolher
/* ---------- Entalho: tela nova (palco ao vivo em cima + seções em abas) ---------- */
const ENTER_INFO = [
  ['padrao', 'Padrão', 'Desce simples e rápido', '⬇️'],
  ['gota', 'Gotinha', 'Uma gota cai, quica e vira a ilha', '💧'],
  ['cometa', 'Cometa', 'Entra voando do lado com rastro de luz', '☄️'],
  ['tv', 'TV antiga', 'Liga como TV: um risco de luz que abre', '📺'],
  ['iris', 'Câmera', 'Abre em círculo a partir do robô', '📷'],
  ['ziper', 'Zíper', 'Abre do meio para os lados', '↔️'],
  ['chuva', 'Chuva de letras', 'As letras caem uma a uma lá de cima', '🔤'],
  ['virada', 'Plaquinha 3D', 'Vira de cima para baixo em 3D', '🔄'],
  ['montagem', 'Montagem', 'As peças chegam voando e encaixam', '🧩'],
  ['hacker', 'Hacker', 'Falha de sinal e texto decifrando', '👾'],
];
const LISTEN_INFO = [
  ['padrao', 'Padrão', 'Barrinhas vermelhas do lado', '🎙️'],
  ['aurora', 'Aurora', 'Luzes coloridas passeiam dentro da ilha e acendem com a voz', '🌌'],
  ['linha', 'Linha de voz', 'Um traço de luz embaixo abre do meio conforme você fala', '〰️'],
  ['ecos', 'Ecos', 'Anéis saem do robô a cada palavra, como gota na água', '🔊'],
  ['borda', 'Luz na borda', 'Um feixe de luz gira em volta da ilha', '💫'],
  ['respira', 'Respira com a voz', 'A ilha cresce e brilha com o seu volume', '🫧'],
];
const LISTEN_CORES = [['azul', 'Azul', '#4FC3FF'], ['kobi', 'Verde Furana', '#A855F7'], ['roxo', 'Roxo', '#A98BFF'], ['rosa', 'Rosa', '#FF6FB5'], ['laranja', 'Laranja', '#FFA14F'], ['branco', 'Branco', '#FFFFFF'], ['arco', 'Arco-íris', 'conic-gradient(#4FC3FF,#A98BFF,#FF6FB5,#FFA14F,#A855F7,#4FC3FF)']];
const ENTER_ANIMS = ENTER_INFO.map(([a, b]) => [a, b]);
const LISTEN_ANIMS = LISTEN_INFO.map(([a, b]) => [a, b]);
const CHIME_SONS = (window.KSONS ? KSONS.LIST : [['sino', 'Sino']]).map(([a, b]) => [a, b]);
const ANIM_OLD = { cortina: 'tv', dobra: 'virada', robo: 'chuva', digitar: 'hacker', desdobra: 'ziper', mola: 'tv', bolha: 'iris', espia: 'chuva', onda: 'aurora', ondas: 'aurora', equalizador: 'linha', particulas: 'ecos', sonar: 'ecos', arco: 'borda', anel: 'borda', atento: 'respira', pulso: 'ecos' };
const curAnim = (k, list) => { const v = (S.settings.voice || {})[k]; const x = ANIM_OLD[v] || v || 'padrao'; return list.some(([id]) => id === x) ? x : 'padrao'; };
let NSEC = 'chamar', nsTry = null, nsLoopT = 0;
const NS_CSS = `<style>
.nsx{max-width:1060px}
.nshero{position:relative;height:232px;border-radius:20px;overflow:hidden;background:radial-gradient(120% 90% at 15% 110%,#ff6fb526 0,transparent 55%),radial-gradient(90% 80% at 90% 100%,#4fc3ff26 0,transparent 60%),linear-gradient(160deg,#1a1f2e,#0d1018 72%);border:1px solid var(--line);margin:4px 0 16px}
.nshero:before{content:'';position:absolute;inset:0;background:repeating-linear-gradient(90deg,#ffffff06 0 1px,transparent 1px 64px),repeating-linear-gradient(0deg,#ffffff05 0 1px,transparent 1px 64px)}
.nshero .nswin{position:absolute;left:7%;top:72px;width:46%;height:118px;border-radius:12px;background:#ffffff0d;border:1px solid #ffffff12}
.nshero .nswin:before{content:'';position:absolute;left:14px;top:14px;width:46%;height:8px;border-radius:4px;background:#ffffff26;box-shadow:0 18px 0 #ffffff14,0 36px 0 #ffffff10}
.nshero .nswin.b{left:58%;top:96px;width:30%;height:90px}
.kisl{position:absolute;top:0;left:50%;transform:translateX(-50%);width:420px;height:38px;background:#000;border-radius:0 0 18px 18px;box-shadow:0 6px 22px rgba(0,0,0,.45);overflow:hidden;z-index:2}
.kisl>.bub{position:absolute;inset:0;display:flex;align-items:center;gap:8px;padding:2px 12px 3px 12px;z-index:1}
.kisl [data-kobi]{display:block;flex:none;line-height:0}.kisl [data-kobi] svg{width:26px;height:26px}
.kisl .ktx{flex:1;min-width:0;display:flex;align-items:center;gap:8px}
.kisl .kdot{width:7px;height:7px;border-radius:50%;background:#FF453A;box-shadow:0 0 8px #FF453A;flex:none}
.kisl .apt{font-size:13.5px;font-weight:600;color:#fff;opacity:.78;font-style:italic;white-space:nowrap}
.kisl .lvl{display:flex;gap:3px;align-items:center;height:24px}.kisl .lvl i{width:4px;height:4px;border-radius:3px;background:#FF453A;transition:height .08s}
.nscap{position:absolute;left:18px;right:18px;bottom:14px;display:flex;align-items:center;gap:10px;z-index:3}
.nscap .nsnow{flex:1;min-width:0;font-size:12.5px;color:#c9cbe0}.nscap .nsnow b{color:#fff}
.nscap .nslive{display:inline-flex;align-items:center;gap:6px;font-size:11px;font-weight:800;letter-spacing:.08em;color:#ff6b6b;margin-right:10px}.nscap .nslive:before{content:'';width:7px;height:7px;border-radius:50%;background:#ff453a;animation:nsBlink 1.2s infinite}
@keyframes nsBlink{50%{opacity:.25}}
.nsbtn{all:unset;cursor:pointer;padding:8px 14px;border-radius:9999px;font-size:12.5px;font-weight:600;background:#ffffff18;color:#fff;border:1px solid #ffffff24;transition:background .15s}.nsbtn:hover{background:#ffffff28}
.nsbtn.pri{background:#f5f5f5;color:#121212;border-color:transparent}.nsbtn.pri:hover{opacity:.9}
.nstabs{display:flex;gap:5px;flex-wrap:wrap;padding:5px;border-radius:9999px;background:var(--card);border:1px solid var(--line);margin-bottom:16px;position:sticky;top:0;z-index:5}
.nstab{all:unset;cursor:pointer;display:flex;align-items:center;gap:6px;padding:7px 14px;border-radius:9999px;font-size:12.5px;font-weight:600;color:var(--fg2);transition:background .14s,color .14s}
.nstab:hover{background:var(--hover);color:var(--fg)}.nstab.on{background:var(--btn-pri-bg);color:var(--btn-pri-fg)}
.nsh{display:flex;align-items:baseline;gap:10px;margin:2px 0 12px}.nsh b{font-size:16px;color:var(--fg)}.nsh span{font-size:12.5px;color:var(--fg2)}
.nsgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(196px,1fr));gap:10px}
.nstile{all:unset;box-sizing:border-box;cursor:pointer;position:relative;display:flex;gap:12px;align-items:flex-start;padding:14px;border-radius:16px;background:var(--card);border:1.5px solid var(--line);transition:transform .14s,border-color .14s,background .14s}
.nstile:hover{transform:translateY(-1px);border-color:var(--hairline);background:var(--card2)}
.nstile.on{border-color:var(--fg);background:var(--card2)}
.nstile .ng{width:40px;height:40px;flex:none;border-radius:11px;display:grid;place-items:center;font-size:20px;background:var(--ctrl)}
.nstile.on .ng{background:var(--btn-pri-bg);color:var(--btn-pri-fg)}
.nstile .nt{display:flex;flex-direction:column;gap:3px;min-width:0}.nstile .nt b{font-size:13.5px;color:var(--fg)}.nstile .nt small{font-size:12px;color:var(--fg2);line-height:1.35}
.nstile .nok{position:absolute;top:10px;right:10px;width:20px;height:20px;border-radius:50%;background:var(--btn-pri-bg);color:var(--btn-pri-fg);display:grid;place-items:center;font-size:11.5px;font-weight:800}
.nscolors{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0 4px}
.nscol{all:unset;cursor:pointer;display:flex;align-items:center;gap:8px;padding:7px 12px 7px 8px;border-radius:999px;background:var(--card);border:1.5px solid var(--line);font-size:12.5px;font-weight:600;color:var(--fg2)}
.nscol i{width:18px;height:18px;border-radius:50%;display:block}.nscol.on{border-color:var(--fg);color:var(--fg);background:var(--card2)}
.nssec{margin-top:4px}
</style>`;
function nsTile(set, id, name, desc, glyph, on, extra) {
  return `<button class="nstile${on ? ' on' : ''}" data-set="${set}" data-v="${id}" ${extra || ''}><span class="ng">${glyph}</span><span class="nt"><b>${esc(name)}</b><small>${esc(desc)}</small></span>${on ? '<span class="nok">✓</span>' : ''}</button>`;
}
function nsStageHTML(ea, la) {
  const en = (ENTER_INFO.find((x) => x[0] === ea) || ENTER_INFO[0])[1], ln = (LISTEN_INFO.find((x) => x[0] === la) || LISTEN_INFO[0])[1];
  const kb = window.KOBI ? KOBI.svg({ ...(S.settings.kobi || {}), size: 26, mood: 'listen', uid: 'nst', blink: false }) : '';
  return `<div class="nshero"><div class="nswin"></div><div class="nswin b"></div>
    <div class="kisl" id="kisl"><div class="bub"><span data-kobi>${kb}</span><div class="ktx"><span class="kdot"></span><span class="apt">Fale…</span></div><div class="lvl"><i></i><i></i><i></i><i></i><i></i></div></div></div>
    <div class="nscap"><div class="nsnow"><span class="nslive">PRÉVIA AO VIVO</span>Descer: <b>${esc(en)}</b> · Ouvindo: <b>${esc(ln)}</b></div><button class="nsbtn" data-nsact="replay">↻ Ver de novo</button><button class="nsbtn pri" data-nsact="real">▶ Testar na tela</button></div></div>`;
}
function nsPlay(enterSt, listenSt) {
  const el = document.getElementById('kisl'); if (!el || !window.KANIM) return;
  const v = S.settings.voice || {};
  KANIM.stage(el, enterSt || curAnim('enterAnim', ENTER_INFO), listenSt || curAnim('listenAnim', LISTEN_INFO), v.listenColor || 'azul');
  if (!el.dataset.klst || el.dataset.klst === 'padrao') { const bars = el.querySelectorAll('.lvl i'); clearInterval(el._lv); el._lv = setInterval(() => { if (!el.isConnected) return clearInterval(el._lv); const t = Date.now() / 260; bars.forEach((b, i) => (b.style.height = Math.max(4, Math.abs(Math.sin(t + i * 0.9)) * 20 * (i % 2 ? 0.7 : 1)) + 'px')); }, 90); }
}
function nsArm() {
  clearInterval(nsLoopT);
  setTimeout(() => { nsPlay(nsTry && nsTry.enter, nsTry && nsTry.listen); nsTry = null; }, 80);
  nsLoopT = setInterval(() => { if (!document.getElementById('kisl')) { clearInterval(nsLoopT); return; } if (document.querySelector('.nstile:hover')) return; nsPlay(); }, 5200);
}
// passar o mouse num cartão mostra a animação no palco na hora
document.addEventListener('mouseover', (e) => {
  const t = e.target.closest && e.target.closest('.nstile[data-try]'); if (!t || t === nsArm.last) return; nsArm.last = t;
  const [k, id] = t.dataset.try.split('|'); nsPlay(k === 'e' ? id : null, k === 'l' ? id : null);
});
document.addEventListener('mouseout', (e) => { if (e.target.closest && e.target.closest('.nstile') && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('.nstile') === nsArm.last)) nsArm.last = null; });
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-nsec],[data-nsact],.nstile[data-try],.nscol');
  if (!b) return;
  if (b.dataset.nsec) { NSEC = b.dataset.nsec; render(true); return; }
  if (b.dataset.try) { const [k, id] = b.dataset.try.split('|'); nsTry = { enter: k === 'e' ? id : null, listen: k === 'l' ? id : null }; return; }
  if (b.classList.contains('nscol')) { const v = S.settings.voice || {}; try { api.notchCmd('animPreview', { enter: curAnim('enterAnim', ENTER_INFO), listen: curAnim('listenAnim', LISTEN_INFO), color: b.dataset.v }); } catch { /* */ } return; }
  if (b.dataset.nsact === 'replay') nsPlay();
  if (b.dataset.nsact === 'real') { const v = S.settings.voice || {}; nsPlay(); try { if (v.chime !== false) tocarSomChamado(v.chimeStyle || 'sino'); api.notchCmd('animPreview', { enter: curAnim('enterAnim', ENTER_INFO), listen: curAnim('listenAnim', LISTEN_INFO), color: v.listenColor || 'azul' }); } catch { /* */ } }
});
function animsGroupHTML() { return ''; } // (a parte de animações agora é a tela nova do Entalho)
function vNotch() {
  const c = S.settings.notchCfg; const v = S.settings.voice || {};
  const ea = curAnim('enterAnim', ENTER_INFO), la = curAnim('listenAnim', LISTEN_INFO), cor = v.listenColor || 'azul';
  const SECS = [['chamar', '🎬', 'Ao chamar'], ['ouvir', '🎧', 'Ouvindo'], ['som', '🔔', 'Som'], ['visual', '🎨', 'Aparência'], ['jeito', '⚙️', 'Comportamento'], ['lado', '➕', 'Ao lado'], ['inicio', '🏠', 'Início e avisos']];
  let body = '';
  if (NSEC === 'chamar') body = `<div class="nsh"><b>Como ele aparece quando você chama</b><span>Passe o mouse para ver no palco. Clique para escolher.</span></div><div class="nsgrid">${ENTER_INFO.map(([id, n, d, g]) => nsTile('voice.enterAnim', id, n, d, g, ea === id, `data-try="e|${id}"`)).join('')}</div>`;
  else if (NSEC === 'ouvir') body = `<div class="nsh"><b>O que a ilha faz enquanto você fala</b><span>Tudo reage à sua voz de verdade.</span></div><div class="nsgrid">${LISTEN_INFO.map(([id, n, d, g]) => nsTile('voice.listenAnim', id, n, d, g, la === id, `data-try="l|${id}"`)).join('')}</div>
    <div class="nsh" style="margin-top:20px"><b>Cor</b><span>Vale para todos os efeitos de ouvir.</span></div><div class="nscolors">${LISTEN_CORES.map(([id, n, bg]) => `<button class="nscol${cor === id ? ' on' : ''}" data-set="voice.listenColor" data-v="${id}"><i style="background:${bg}"></i>${n}</button>`).join('')}</div>`;
  else if (NSEC === 'som') body = `<div class="nsh"><b>Som quando você chama</b><span>Clique para ouvir e escolher.</span></div><div class="nsgrid">${(window.KSONS ? KSONS.LIST : [['sino', 'Sino', 'O clássico do Furana']]).map(([id, n, d]) => nsTile('voice.chimeStyle', id, n, d, '🔊', v.chime !== false && (v.chimeStyle || 'sino') === id)).join('')}${nsTile('voice.chime', 'false', 'Sem som', 'Ele aparece em silêncio', '🔇', v.chime === false)}</div>`;
  else if (NSEC === 'visual') body = `<div class="group">    <div class="row" style="display:block"><div class="lbl" style="margin-bottom:10px"><b>Estilo ✨ novo</b><span>Colado no topo da tela, ou solto como uma ilha flutuante</span></div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;max-width:1000px">${[['notch', 'Entalho', 'top:0;border-radius:0 0 9px 9px'], ['island', 'Ilha', 'top:9px;border-radius:9px']].map(([v, l, sh]) => { const on = (c.style || 'notch') === v && c.corner !== 'left' && c.corner !== 'right'; return `<button data-set="notchCfg.style" data-v="${v}" style="padding:10px 10px 8px;border-radius:14px;border:1.5px solid ${on ? 'var(--fg)' : 'var(--line)'};background:${on ? 'var(--card2)' : 'transparent'};color:inherit;cursor:pointer;display:flex;flex-direction:column;gap:8px;align-items:center"><div style="position:relative;width:100%;height:78px;border-radius:9px;background:linear-gradient(160deg,#3b6cff,#1d3fb8);overflow:hidden"><div style="position:absolute;left:50%;transform:translateX(-50%);width:42%;height:18px;background:#000;${sh}"></div><div style="position:absolute;left:14%;right:30%;top:44px;height:5px;border-radius:3px;background:#ffffff66"></div><div style="position:absolute;left:14%;right:45%;top:56px;height:5px;border-radius:3px;background:#ffffff40"></div></div><b style="font-size:13.5px">${l}${on ? ' ✓' : ''}</b></button>`; }).join('')}${[['left', 'Canto esquerdo'], ['right', 'Canto direito']].map(([v, l]) => { const on = c.corner === v; const side = v === 'left' ? 'left:0;border-radius:0 0 9px 0' : 'right:0;border-radius:0 0 0 9px'; const line = v === 'left' ? 'left:0;border-radius:0 2px 2px 0' : 'right:0;border-radius:2px 0 0 2px'; return `<button data-notchpos="${v}" style="padding:10px 10px 8px;border-radius:14px;border:1.5px solid ${on ? 'var(--fg)' : 'var(--line)'};background:${on ? 'var(--card2)' : 'transparent'};color:inherit;cursor:pointer;display:flex;flex-direction:column;gap:8px;align-items:center"><div style="position:relative;width:100%;height:78px;border-radius:9px;background:linear-gradient(160deg,#3b6cff,#1d3fb8);overflow:hidden"><div style="position:absolute;top:0;${side};width:34%;height:16px;background:#000;opacity:.9"></div><div style="position:absolute;top:24px;${line};width:3px;height:16px;background:var(--acc,#A855F7);box-shadow:0 0 5px var(--acc,#A855F7)"></div><div style="position:absolute;left:14%;right:30%;top:48px;height:5px;border-radius:3px;background:#ffffff66"></div><div style="position:absolute;left:14%;right:45%;top:60px;height:5px;border-radius:3px;background:#ffffff40"></div></div><b style="font-size:13.5px">${l}${on ? ' ✓' : ''}</b></button>`; }).join('')}</div></div>
    <div class="row"><div class="lbl"><b>Visual ✨ novo</b><span>Aurora: borda de luz animada, brilho colorido e painel de vidro</span></div><div class="seg">${[['classic', 'Clássico'], ['aurora', 'Aurora']].map(([v, l]) => `<button class="${(c.skin || 'classic') === v ? 'on' : ''}" data-set="notchCfg.skin" data-v="${v}">${l}</button>`).join('')}</div></div>
    <div class="row"><div class="lbl"><b>Cor do entalho ✨ novo</b><span>Preto, como a câmera do celular, ou branco</span></div><div class="seg">${[['dark', 'Preto', '#000'], ['light', 'Branco', '#fff']].map(([v, l, sw]) => `<button class="${(c.tone || 'dark') === v ? 'on' : ''}" data-set="notchCfg.tone" data-v="${v}"><i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${sw};border:1px solid var(--hairline);margin-right:6px;vertical-align:-1px"></i>${l}</button>`).join('')}</div></div>
</div><div class="group" style="margin-top:12px">    <div class="row"><div class="lbl"><b>Cor de destaque</b></div><div class="swatches">${ACCENTS.map((a) => `<button class="swb${c.accent === a ? ' on' : ''}" style="background:${a}" data-set="notchCfg.accent" data-v="${a}"></button>`).join('')}<input type="color" class="colorin" data-color="notchCfg.accent" value="${c.accent}"></div></div>
    <div class="row"><div class="lbl"><b>Brilho em volta</b></div>${sw('notchCfg.glow', c.glow)}</div>
    <div class="row"><div class="lbl"><b>Tempo das respostas na tela</b></div>${rng('notchCfg.bubbleSecs', 3, 20, 1, c.bubbleSecs, FMT.s)}</div>
</div>`;
  else if (NSEC === 'jeito') body = `<div class="group"><div class="row"><div class="lbl"><b>Mostrar o entalho</b></div>${sw('notch', S.settings.notch)}</div>    <div class="row"><div class="lbl"><b>Abrir o painel</b></div><div class="seg">${[['hover', 'Passando o mouse'], ['click', 'Clicando']].map(([v, l]) => `<button class="${c.open === v ? 'on' : ''}" data-set="notchCfg.open" data-v="${v}">${l}</button>`).join('')}</div></div>
    <div class="row"><div class="lbl"><b>Tempo para abrir</b></div>${rng('notchCfg.hoverDelay', 0, 1200, 20, c.hoverDelay, FMT.ms)}</div>
    <div class="row"><div class="lbl"><b>Tempo para fechar</b></div>${rng('notchCfg.closeDelay', 100, 2500, 50, c.closeDelay, FMT.ms)}</div>
    ${c.corner === 'left' || c.corner === 'right' ? `<div class="row"><div class="lbl"><b>No canto, quando parado</b><span>Risquinho: uma linha fina na beirada mostra onde ele está</span></div><div class="seg">${[['line', 'Risquinho'], ['none', 'Invisível']].map(([v, l]) => `<button class="${(c.cornerHint || 'line') === v ? 'on' : ''}" data-set="notchCfg.cornerHint" data-v="${v}">${l}</button>`).join('')}</div></div>${(c.cornerHint || 'line') !== 'none' ? `<div class="row"><div class="lbl"><b>Cor do cantinho</b><span>A cor do "L" que mostra onde o entalho está</span></div><div class="seg">${[['', 'Do tema', 'var(--acc,#A855F7)'], ['#ffffff', 'Branco', '#ffffff'], ['#4FD8FF', 'Azul', '#4FD8FF'], ['#8B5CF6', 'Roxo', '#8B5CF6'], ['#FF5CA8', 'Rosa', '#FF5CA8'], ['#FF9F43', 'Laranja', '#FF9F43']].map(([v, l, sw]) => `<button class="${(c.cornerColor || '') === v ? 'on' : ''}" data-set="notchCfg.cornerColor" data-v="${v}"><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${sw};margin-right:5px;vertical-align:-1px"></i>${l}</button>`).join('')}</div></div>` : ''}` : ''}
    ${c.corner === 'left' || c.corner === 'right' ? '' : `<div class="row"><div class="lbl"><b>Posição</b><span>Mover para os lados</span></div>${rng('notchCfg.offsetX', -600, 600, 10, c.offsetX || 0, FMT.px)}</div>`}
    <div class="row"><div class="lbl"><b>Entalho invisível</b><span>Quando parado ele some e não atrapalha as abas do navegador; encoste o mouse bem no topo para chamar</span></div>${sw('notchCfg.ghost', !!c.ghost)}</div>
    <div class="row"><div class="lbl"><b>Travar o entalho no lugar</b><span>Ligado, ele não sai do lugar se você arrastar sem querer. Desligado, dá para arrastar para os lados e para baixo (ex.: abaixo da barra de menus do Mac)</span></div>${sw('notchCfg.lockPos', !!c.lockPos)}<button class="btn sm" data-act="notchcenter">Voltar ao centro</button></div>
    <div class="row"><div class="lbl"><b>O entalho não aparece?</b><span>Ligue o modo de compatibilidade: o ${esc(name())} reinicia e passa a desenhar sem a placa de vídeo (resolve em alguns PCs).</span></div>${COMPAT === null ? (api.compatGet && api.compatGet().then((x) => { COMPAT = !!x; if (tab === 'notch') render(true); }), '') : ''}<button class="btn sm${COMPAT ? '' : ' pri'}" data-act="compat">${COMPAT ? 'Desligar compatibilidade' : 'Ligar compatibilidade'}</button></div>
    <div class="row"><div class="lbl"><b>Esconder sozinho em cima de janelas</b><span>Se uma janela (ex.: as abas do Chrome) estiver embaixo do entalho, ele some sozinho; encoste o mouse no topo para chamar. Minimizou ou saiu da janela, ele volta.</span></div>${sw('notchCfg.autoHide', c.autoHide !== false)}</div>
    <div class="row"><div class="lbl"><b>Esconder em tela cheia</b><span>Some durante jogos e vídeos em tela cheia</span></div>${sw('notchCfg.hideFullscreen', c.hideFullscreen)}</div>
</div>`;
  else if (NSEC === 'lado') body = `<div class="nsh"><b>O que aparece ao lado do ${esc(name())}</b><span>Quando o entalho está fechado.</span></div><div class="group">    <div class="row"><div class="lbl"><b>⏱ Timer ativo</b></div>${sw('notchCfg.live.timer', c.live.timer)}</div>
    <div class="row"><div class="lbl"><b>🎵 Música tocando</b></div>${sw('notchCfg.live.music', c.live.music)}</div>
    <div class="row"><div class="lbl"><b>🔔 Próximo aviso (até 1 hora antes)</b></div>${sw('notchCfg.live.reminder', c.live.reminder)}</div>
    <div class="row"><div class="lbl"><b>🕐 Relógio</b><span>Quando não tiver nada acontecendo</span></div>${sw('notchCfg.live.clock', c.live.clock)}</div>
    <div class="row"><div class="lbl"><b>🕐 Relógio sempre visível</b><span>O relógio fica sempre no entalho, mesmo com música ou timer do lado</span></div>${sw('notchCfg.live.clockAlways', !!c.live.clockAlways)}</div>
</div>`;
  else body = `${notifEditorHTML(c)}${homeEditorHTML(c)}`;
  nsArm();
  return `${NS_CSS}<div class="nsx"><h1>Entalho</h1><div class="lead">A casinha do ${esc(name())} no topo da tela. Tudo que você escolher aqui aparece no palco na hora.</div>
    ${nsStageHTML(ea, la)}
    <div class="nstabs">${SECS.map(([id, ic, l]) => `<button class="nstab${NSEC === id ? ' on' : ''}" data-nsec="${id}"><span>${ic}</span>${l}</button>`).join('')}</div>
    <div class="nssec">${body}</div></div>`;
}

/* ---------- tela inicial do entalho: escolha o que aparece ---------- */
const HOME_CARDS = [['reminders', '⏰', 'Lembretes'], ['water', '💧', 'Água'], ['tasks', '✅', 'Tarefas'], ['alert', '🔔', 'Próximo aviso'], ['timers', '⏱', 'Timers'], ['clock', '🕐', 'Hora e data'], ['habits', '🔥', 'Hábitos do dia'], ['cpu', '💻', 'Uso do PC'], ['xp', '⭐', 'Nível do Furana'], ['music', '🎵', 'Música'], ['memory', '💭', 'Memórias'], ['chat', '💬', 'Conversa']];
function homeCfg(c) { return Object.assign({ greet: true, convo: true, player: true, cards: ['water', 'tasks', 'alert', 'timers'] }, (c || S.settings.notchCfg).home || {}); }
const LAYOUTS = [['classic', 'Clássico', 'Conversa, player e cartões'], ['bento', 'Bento', 'Blocos de tamanhos diferentes'], ['focus', 'Conversa no centro', 'Estilo assistente'], ['strip', 'Faixa compacta', 'Sem menu lateral, mais baixo'], ['minimal', 'Minimalista', 'Só o essencial'],
  ['dash', 'Painel', 'Até 6 cartões grandes'], ['apps', 'Atalhos', 'Botões grandes das funções'], ['musicx', 'Música em destaque', 'Player grande com capa'], ['clock', 'Relógio', 'Hora grande e próximos avisos']];
const NAV_FNS = [['chat', '💬', 'Conversa'], ['memory', '🧠', 'Memória'], ['tasks', '✅', 'Tarefas'], ['reminders', '⏰', 'Lembretes'], ['habits', '🔥', 'Hábitos'], ['timers', '⏱', 'Timers'], ['clip', '📋', 'Copiados'], ['routines', '⚡', 'Rotinas'], ['pc', '💻', 'Meu PC'], ['imm', '🛡️', 'Modo Furana']];
const LAYOUT_PREV = {
  dash: '<i style="left:0;top:0;width:100%;height:14%"></i><i style="left:0;top:20%;width:31%;height:30%"></i><i style="left:34.5%;top:20%;width:31%;height:30%"></i><i style="left:69%;top:20%;width:31%;height:30%" class="gr"></i><i style="left:0;top:54%;width:31%;height:30%"></i><i style="left:34.5%;top:54%;width:31%;height:30%"></i><i style="left:69%;top:54%;width:31%;height:30%"></i><i style="left:0;top:88%;width:100%;height:12%"></i>',
  apps: '<i style="left:0;top:0;width:100%;height:14%"></i><i style="left:0;top:22%;width:22%;height:36%"></i><i style="left:26%;top:22%;width:22%;height:36%" class="gr"></i><i style="left:52%;top:22%;width:22%;height:36%"></i><i style="left:78%;top:22%;width:22%;height:36%"></i><i style="left:0;top:64%;width:22%;height:36%"></i><i style="left:26%;top:64%;width:22%;height:36%"></i><i style="left:52%;top:64%;width:22%;height:36%"></i><i style="left:78%;top:64%;width:22%;height:36%"></i>',
  musicx: '<i style="left:0;top:0;width:100%;height:56%" class="gr"></i><i style="left:0;top:62%;width:100%;height:14%"></i><i style="left:0;top:82%;width:31%;height:18%"></i><i style="left:34.5%;top:82%;width:31%;height:18%"></i><i style="left:69%;top:82%;width:31%;height:18%"></i>',
  clock: '<i style="left:20%;top:6%;width:60%;height:34%" class="gr"></i><i style="left:30%;top:44%;width:40%;height:8%"></i><i style="left:0;top:60%;width:31%;height:20%"></i><i style="left:34.5%;top:60%;width:31%;height:20%"></i><i style="left:69%;top:60%;width:31%;height:20%"></i><i style="left:0;top:86%;width:100%;height:14%"></i>',
  classic: '<i style="left:0;top:0;width:28%;height:100%"></i><i style="left:32%;top:0;width:68%;height:18%"></i><i style="left:32%;top:24%;width:40%;height:44%"></i><i style="left:76%;top:24%;width:24%;height:44%" class="gr"></i><i style="left:32%;top:74%;width:68%;height:26%"></i>',
  bento: '<i style="left:0;top:0;width:100%;height:18%"></i><i style="left:0;top:24%;width:38%;height:76%" class="gr"></i><i style="left:42%;top:24%;width:27%;height:36%"></i><i style="left:73%;top:24%;width:27%;height:36%"></i><i style="left:42%;top:64%;width:58%;height:36%"></i>',
  focus: '<i style="left:22%;top:4%;width:16%;height:22%;border-radius:40%"></i><i style="left:6%;top:32%;width:48%;height:20%"></i><i style="left:2%;top:80%;width:56%;height:18%"></i><i style="left:64%;top:0;width:36%;height:44%" class="gr"></i><i style="left:64%;top:50%;width:36%;height:22%"></i><i style="left:64%;top:78%;width:36%;height:22%"></i>',
  strip: '<i style="left:0;top:0;width:100%;height:14%"></i><i style="left:0;top:22%;width:31%;height:48%" class="gr"></i><i style="left:35%;top:22%;width:20%;height:48%"></i><i style="left:58%;top:22%;width:20%;height:48%"></i><i style="left:81%;top:22%;width:19%;height:48%"></i><i style="left:0;top:78%;width:100%;height:22%"></i>',
  minimal: '<i style="left:0;top:4%;width:14%;height:26%;border-radius:40%"></i><i style="left:18%;top:6%;width:82%;height:22%"></i><i style="left:0;top:40%;width:100%;height:20%"></i><i style="left:0;top:68%;width:100%;height:30%" class="gr"></i>',
};
let NAPPS = null, COMPAT = null;
function notifEditorHTML(c) {
  const n = c.notifs || {}; const sel = n.apps || [];
  if (NAPPS === null && !IDXING) { NAPPS = []; api.notifApps().then((L) => { NAPPS = L; if (tab === 'notch') render(true); }); }
  const base = ['WhatsApp', 'Gmail', 'Outlook', 'Telegram', 'Instagram', 'Discord', 'Teams'];
  const all = [...new Set(base.concat(NAPPS || []))];
  return `<h2>🔔 Notificações no entalho</h2><div class="group">
    <div class="row"><div class="lbl"><b>Mostrar notificações no entalho</b><span>Quando chega uma notificação dos apps escolhidos, o ${esc(name())} chega para o lado e ela aparece no topo. Clique para abrir o app.</span></div>${sw('notchCfg.notifs.on', !!n.on)}</div>
    ${n.on ? `<div class="row"><div class="lbl"><b>Mostrar o texto da mensagem</b><span>Desligado: aparece só o nome de quem mandou</span></div>${sw('notchCfg.notifs.preview', n.preview !== false)}</div>
    <div class="row" style="display:block"><div class="lbl" style="margin-bottom:8px"><b>Quais apps</b><span>${sel.length ? 'Só os marcados' : 'Nenhum marcado = todos os apps'}</span></div>
      <div class="chipsel">${all.map((a) => `<button class="chip${sel.includes(a) ? ' on' : ''}" data-napp="${esc(a)}">${sel.includes(a) ? '✓ ' : ''}${esc(a)}</button>`).join('')}</div></div>` : ''}
  </div>`;
}
function homeEditorHTML(c) {
  const h = homeCfg(c); const cur = c.layout || 'classic';
  return `<h2>Layout do Início</h2><div class="group"><div class="row" style="display:block">
      <div class="tiles" style="grid-template-columns:repeat(5,1fr)">${LAYOUTS.map(([id, l, d]) => `<button class="tile${cur === id ? ' on' : ''}" data-set="notchCfg.layout" data-v="${id}"><span class="lprev">${LAYOUT_PREV[id]}</span><b style="color:var(--fg)">${l}</b><span>${d}</span></button>`).join('')}</div></div></div>
  <h2>Funções no menu do entalho</h2><div class="group"><div class="row" style="display:block">
      <div class="lbl" style="margin-bottom:10px"><b>Escolha o que aparece</b><span>Toque para mostrar/esconder. Escondida, a função continua funcionando por voz. O Início sempre aparece.</span></div>
      <div class="tiles" style="grid-template-columns:repeat(6,1fr)">${NAV_FNS.map(([id, ic, l]) => { const on = !(c.navOff || []).includes(id); return `<button class="tile${on ? ' on' : ''}" data-navfn="${id}"><span style="font-size:22px">${ic}</span><span>${l}</span></button>`; }).join('')}</div></div></div>
  ${['classic', 'dash', 'musicx'].includes(cur) ? '' : '<p class="muted" style="margin:6px 4px 0;font-size:12px">Os cartões abaixo aparecem nos layouts Clássico, Painel e Música em destaque.</p>'}
  <h2>Tela inicial do entalho</h2><div class="group">
    <div class="row"><div class="lbl"><b>Saudação ("Olá, ${esc(S.settings.userName || 'você')}!")</b></div>${sw('notchCfg.home.greet', h.greet)}</div>
    <div class="row"><div class="lbl"><b>Conversa</b><span>As últimas mensagens</span></div>${sw('notchCfg.home.convo', h.convo)}</div>
    <div class="row"><div class="lbl"><b>Player de música</b><span>Aparece quando tem música tocando</span></div>${sw('notchCfg.home.player', h.player)}</div>
    <div class="row" style="display:block"><div class="lbl" style="margin-bottom:10px"><b>Cartões de baixo</b><span>Toque para ligar/desligar (até 6: o Clássico mostra 4, o Painel mostra 6, a Música mostra 3). A ordem é a ordem em que você escolhe.</span></div>
      <div class="tiles" style="grid-template-columns:repeat(6,1fr)">${HOME_CARDS.map(([id, ic, l]) => { const i = h.cards.indexOf(id); return `<button class="tile${i >= 0 ? ' on' : ''}" data-hcard="${id}">${i >= 0 ? `<span class="badge">${i + 1}</span>` : ''}<span style="font-size:22px">${ic}</span><span>${l}</span></button>`; }).join('')}</div>
      <div style="margin-top:10px;display:flex;gap:8px"><button class="btn sm" data-act="homereset">Voltar ao padrão</button></div></div>
  </div>`;
}

/* ---------- Celular e agendas ---------- */
function ago(t) { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'agora' : m < 60 ? 'há ' + m + ' min' : m < 1440 ? 'há ' + Math.round(m / 60) + ' h' : 'há ' + Math.round(m / 1440) + ' dia(s)'; }
function connStatusHTML() {
  const s = (PH && PH.seen) || {}; const g = S.settings.gcal;
  const pill = (ok, t, sub) => `<div class="conn ${ok ? 'ok' : ''}"><i>${ok ? '✓' : '•'}</i><div><b>${t}</b><span>${sub}</span></div></div>`;
  return `<div class="conns">
    ${pill(!!s.page, 'Furana no celular', s.page ? 'Conectado · ' + (s.pageDevice || 'celular') + ' · ' + ago(s.page) : 'Ainda não aberto — escaneie o QR Code')}
    ${pill(!!s.ics, 'Agenda do iPhone', s.ics ? 'Conectada · ' + (s.icsDevice || 'iPhone') + ' atualizou ' + ago(s.ics) : 'Ainda não assinada')}
    ${pill(!!(g.ics && g.lastSync), 'Google Agenda', g.ics && g.lastSync ? 'Conectada · ' + (S.events || []).length + ' evento(s) · ' + ago(g.lastSync) : 'Não conectada')}
  </div>`;
}
let FW = null; // regra do Firewall para o celular existe?
// WhatsApp no Furana: responder as mensagens pelo entalho (WhatsApp Web escondido; QR uma vez)
let WAW = null;
if (api.onWaWeb) api.onWaWeb((s) => { WAW = { ...(WAW || {}), ...s }; if (tab === 'phone' || tab === 'mcp') render(true); });
function waWebHTML() {
  if (!api.waWebStatus || api.isMac) return '';
  if (WAW === null) { WAW = { on: !!S.settings.waWeb, state: '…' }; api.waWebStatus().then((s) => { WAW = s; if (tab === 'phone' || tab === 'mcp') render(true); }); }
  const on = !!S.settings.waWeb; const st = WAW.state;
  const status = !on ? '' : st === 'ready' ? '<span class="connected"><i>✓</i>Conectado</span>' : st === 'qr' ? '<span class="tag warn">Escaneie o QR Code na janela do WhatsApp</span>' : st === 'off' ? '<span class="connected"><i>✓</i>Pronto (liga sozinho quando chega mensagem ou você responde)</span>' : '<span class="tag">Conectando…</span>';
  return `<h2>💬 WhatsApp no Furana</h2><div class="group">
    <div class="row"><div class="lbl"><b>Responder e transcrever o WhatsApp pelo entalho</b><span>Chegou mensagem? Passe o mouse na notificação: <b>Responder</b> manda a resposta na conversa de quem mandou, e <b>Transcrever</b> escreve o que a pessoa falou no áudio. Na primeira vez, escaneie o QR Code com o celular (WhatsApp → Aparelhos conectados), igual ao WhatsApp Web. Fica só no seu PC.</span></div><button class="btn sm${on ? '' : ' pri'}" data-act="wawebtoggle">${on ? 'Desligar' : 'Ligar'}</button></div>
    ${on ? `<div class="row"><div class="lbl"><b>Situação</b></div>${status}<button class="btn sm" data-act="wawebshow">Abrir janela</button></div>` : ''}
  </div>`;
}
function vPhone() {
  if (FW === null && api.phoneFwCheck && !IDXING) { FW = undefined; api.phoneFwCheck().then((x) => { FW = !!x; if (tab === 'phone') render(true); }); }
  const on = S.settings.phone.enabled; const g = S.settings.gcal;
  return `<h1>Celular e agendas</h1><div class="lead">Conecte seu celular pelo QR Code e traga o Google Agenda para o ${esc(name())}.</div>
  <div class="group"><div class="row"><div class="lbl"><b>Conexão com o celular</b><span>Seu celular precisa estar no mesmo Wi-Fi do PC. Na primeira vez o Windows pode pedir para permitir o acesso à rede — clique em <b>Permitir</b>.</span></div>${sw('phone', on)}</div></div>
  ${on && PH ? connStatusHTML() : ''}
  ${on && PH && FW === false ? `<div class="bstatus warn" style="margin-top:10px"><span class="bi">!</span><div style="flex:1"><b>O Firewall do Windows pode estar bloqueando o celular</b><span>Se o celular não conecta (ou o microfone do celular não chega), libere só as portas do ${esc(name())}. O Windows vai pedir sua confirmação.</span></div><button class="btn pri sm" data-act="fwallow">Liberar o celular</button></div>` : ''}
  ${on && PH ? `<div class="qrs" style="margin-top:14px">
    <div class="qr"><b>📱 Abrir o ${esc(name())} no celular</b><img src="${PH.qrPage}"><p>Aponte a câmera do celular. Lá você conversa com o ${esc(name())}, vê e adiciona tarefas e lembretes.</p><div class="mono" style="margin-top:8px">${esc(PH.page)}</div></div>
    ${PH.qrMic ? `<div class="qr"><b>🎙️ Celular como microfone</b><img src="${PH.qrMic}"><p>Use o celular como microfone do ${esc(name())}: escolha <b>Só quando falar “${esc(name())}”</b> ou <b>Sempre ouvindo</b>. Na primeira vez aparece um aviso de segurança: toque em <b>Avançado → Continuar</b> (é o seu próprio PC) e permita o microfone.</p>${PH.seen && PH.seen.mic && Date.now() - PH.seen.mic < 6e5 ? '<span class="connected" style="margin-top:8px"><i>✓</i>Celular ouvindo</span>' : ''}<div class="mono" style="margin-top:8px">${esc(PH.mic)}</div></div>` : ''}
    <div class="qr"><b>📅 Calendário no iPhone</b><img src="${PH.qrIcs}"><p>No iPhone, aponte a câmera e toque em <b>Assinar</b>. Suas tarefas com data e lembretes aparecem no app Calendário <b>com alerta</b>.</p><div class="mono" style="margin-top:8px">${esc(PH.icsHttp)}</div></div></div>` : ''}
  ${waWebHTML()}
  <h2>Google Agenda</h2><div class="group">
    <div class="row" style="display:block"><div class="lbl" style="margin-bottom:8px"><b>Trazer seus eventos do Google</b><span>No Google Agenda (computador): ⚙️ Configurações → clique na sua agenda → <b>Integrar agenda</b> → copie o <b>Endereço secreto no formato iCal</b> e cole aqui. Tem várias agendas? Cole <b>um link por linha</b>.</span></div>
      <div style="display:flex;gap:8px;align-items:flex-start"><textarea class="inp" id="gics" data-key="gics" rows="${Math.min(6, Math.max(1, String(g.ics || '').split(/\s+/).filter(Boolean).length))}" style="flex:1;resize:vertical;font-family:inherit;white-space:pre;overflow-x:auto" placeholder="https://calendar.google.com/calendar/ical/…/basic.ics&#10;Tem várias agendas? Cole um link por linha.">${esc(g.ics)}</textarea><button class="btn pri" data-act="gsync">${g.ics && g.lastSync ? 'Sincronizar agora' : 'Conectar e sincronizar'}</button>${g.ics && g.lastSync ? '<span class="connected"><i>✓</i>Conectada</span>' : ''}</div>
      <div class="muted" style="margin-top:8px;font-size:12px">${g.lastSync ? `Última sincronização: ${new Date(g.lastSync).toLocaleString('pt-BR')} · ${(S.events || []).length} evento(s) nos próximos 30 dias` : 'Sincroniza sozinho a cada 15 minutos.'}</div></div>
    <div class="row" style="display:block"><div class="lbl" style="margin-bottom:8px"><b>Mandar tarefas para o Google Agenda</b><span>Clique numa tarefa com data para abrir o Google Agenda já preenchido.</span></div>
      ${S.tasks.filter((t) => !t.done && t.due).slice(0, 8).map((t) => `<div style="display:flex;align-items:center;gap:10px;padding:5px 0"><span style="flex:1">${esc(t.text)} <span class="muted">· ${new Date(t.due).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</span></span><button class="btn sm" data-gadd="${t.id}">➕ Google Agenda</button></div>`).join('') || '<span class="muted">Nenhuma tarefa com data.</span>'}</div>
  </div>
  <h2>E-mail</h2>${mailFormHTML()}
  ${(S.events || []).length ? `<h2>Próximos eventos do Google</h2><div class="group">${S.events.slice(0, 10).map((e) => `<div class="row"><span>📅</span><div class="lbl"><b>${esc(e.title)}</b><span>${new Date(e.start).toLocaleString('pt-BR', { weekday: 'long', day: '2-digit', month: 'short', ...(e.allDay ? {} : { hour: '2-digit', minute: '2-digit' }) })}</span></div></div>`).join('')}</div>` : ''}`;
}

/* ---------- Proteção com rosto ---------- */
let confirmDel = false; let FST = null, ENR = { on: false, step: 0, descs: [], msg: '', stream: null, busy: false }, PINDRAFT = '';
async function loadFace() { FST = await api.faceStatus(); if (tab === 'secure') render(true); }
function vSecure() {
  if (!FST) { if (!IDXING) loadFace(); return '<h1>Proteção com rosto</h1><div class="lead">Carregando…</div>'; }
  const f = S.settings.faceLock || {}; const ready = FST.enrolled >= 3 && FST.pin;
  const step1 = FST.enrolled >= 3 ? `<span class="tag ok">✓ Rosto cadastrado</span><button class="btn sm" data-act="fenroll">Cadastrar de novo</button>` : `<button class="btn pri sm" data-act="fenroll">📷 Cadastrar meu rosto</button>`;
  return `<h1>Proteção com rosto</h1><div class="lead">Quando você ligar o PC, o ${esc(name())} aparece na tela, te reconhece pela webcam e libera. Se não der (câmera desligada, pouca luz), você usa a sua senha de números.</div>
    ${ENR.on ? enrollHTML() : ''}
    <h2>1 · Seu rosto</h2><div class="group"><div class="row"><div class="lbl"><b>Cadastrar o rosto</b><span>Olhe para a câmera por uns 5 segundos, mexendo um pouquinho a cabeça. Fica guardado só neste PC, criptografado.</span></div>${step1}</div>
      ${CAMS === null ? (loadCams(), '') : ''}${CAMS && CAMS.length > 2 ?`<div class="row"><div class="lbl"><b>Câmera</b></div><select class="inp" data-selchange="faceLock.camId" style="max-width:280px">${CAMS.map((m) => `<option value="${esc(m.id)}"${(f.camId || '') === m.id ? ' selected' : ''}>${esc(m.label)}</option>`).join('')}</select></div>` : ''}</div>
    <h2>2 · Senha de reserva</h2><div class="group"><div class="row"><div class="lbl"><b>${FST.pin ? '✓ Senha cadastrada' : 'Crie uma senha de 4 a 8 números'}</b><span>Para entrar se o reconhecimento falhar. Não esqueça!</span></div>
      <input class="inp" id="pin1" type="password" inputmode="numeric" maxlength="8" placeholder="${FST.pin ? 'Nova senha' : 'Senha'}" style="width:120px"><input class="inp" id="pin2" type="password" inputmode="numeric" maxlength="8" placeholder="Repita" style="width:120px"><button class="btn ${FST.pin ? '' : 'pri '}sm" data-act="pinsave">${FST.pin ? 'Trocar' : 'Salvar'}</button></div></div>
    <h2>3 · Ligar</h2><div class="group">
      <div class="row"><div class="lbl"><b>Proteção com rosto</b><span>${ready ? 'Pronto para ligar.' : 'Cadastre o rosto e a senha primeiro.'}</span></div>${ready ? sw('faceLock.on', !!f.on) : '<span class="tag">Falta cadastrar</span>'}</div>
      ${f.on ? `<div class="row"><div class="lbl"><b>Ao ligar o PC</b><span>Quando o ${esc(name())} abre junto com o Windows</span></div>${sw('faceLock.onBoot', f.onBoot !== false)}</div>
      <div class="row"><div class="lbl"><b>Ao desbloquear ou voltar da suspensão</b><span>Depois que você entra no Windows de novo</span></div>${sw('faceLock.onUnlock', !!f.onUnlock)}</div>` : ''}
      ${ready ? `<div class="row"><div class="lbl"><b>Testar agora</b><span>Mostra a tela de proteção para você ver como fica</span></div><button class="btn sm" data-act="locktest">🔐 Testar</button></div>` : ''}
      ${FST.enrolled || FST.pin ? `<div class="row"><div class="lbl"><b>Apagar rosto e senha</b><span>Desliga a proteção e apaga tudo do PC</span></div><button class="btn sm red" data-act="faceclear">Apagar</button></div>` : ''}</div>
    <p class="muted" style="margin:10px 4px 0;font-size:12px">⚠️ É uma camada a mais do ${esc(name())}, não substitui a senha do Windows: quem conhece o Windows consegue passar por ela (ex.: Ctrl+Alt+Del). Para segurança de verdade, mantenha também a senha ou o PIN do Windows.</p>`;
}
let CAMS = null;
// lista as câmeras só quando a tela do rosto precisa (perguntar ao Windows liga o serviço de câmera do Chromium, ~65 MB a mais)
let camsLoading = false; async function loadCams() { if (camsLoading) return; camsLoading = true; try { const l = await navigator.mediaDevices.enumerateDevices(); CAMS = [{ id: '', label: 'Câmera padrão do Windows' }].concat(l.filter((d) => d.kind === 'videoinput' && d.deviceId).map((d, i) => ({ id: d.deviceId, label: d.label || 'Câmera ' + (i + 1) }))); } catch { CAMS = []; } if (typeof render === 'function') render(true); }
function enrollHTML() {
  const pct = Math.round(ENR.descs.length / 8 * 100);
  return `<div class="enroll"><div class="ecam"><video id="ev" playsinline muted></video><i class="ering" style="--p:${pct}%"></i></div>
    <div class="etxt"><b id="emsg">${esc(ENR.msg || 'Ligando a câmera…')}</b><span>${ENR.descs.length}/8 fotos do seu rosto</span><div class="prog"><i style="width:${pct}%"></i></div><button class="btn sm" data-act="fcancel">Cancelar</button></div></div>`;
}
async function enrollStart() {
  if (ENR.on) return; ENR = { on: true, descs: [], msg: 'Ligando a câmera…', stream: null, busy: true }; render(true);
  try {
    if (!window.KFace) { await loadScript('face/face-api.js'); await loadScript('face/kface.js'); }
    ENR.stream = await KFace.camera(document.getElementById('ev'), (S.settings.faceLock || {}).camId || undefined);
    ENR.msg = 'Preparando…'; paintEnroll(); await KFace.load();
    const tips = ['Olhe para a câmera 🙂', 'Agora vire um pouquinho para a esquerda', 'Um pouquinho para a direita', 'Levante um pouco o queixo', 'Abaixe um pouco o queixo', 'Olhe para a câmera de novo', 'Sorria 😄', 'Só mais uma!'];
    let last = 0;
    while (ENR.on && ENR.descs.length < 8) {
      const v = document.getElementById('ev'); if (!v) break;
      ENR.msg = tips[ENR.descs.length]; paintEnroll();
      const r = await KFace.describe(v);
      if (r && r.score > 0.6 && Date.now() - last > 550) { ENR.descs.push(r.d); last = Date.now(); paintEnroll(); }
      else if (!r) { ENR.msg = 'Não estou vendo seu rosto — chegue mais perto e acenda a luz 💡'; paintEnroll(); }
      await new Promise((ok) => setTimeout(ok, 150));
    }
    if (ENR.on && ENR.descs.length >= 8) { const ok = await api.faceSave(ENR.descs); toast(ok ? 'Rosto cadastrado! 🎉' : 'Não deu para salvar'); api.kobiMood && api.kobiMood('love'); }
  } catch (e) { toast('Não consegui usar a câmera: ' + (e && e.name === 'NotAllowedError' ? 'permissão negada' : (e.message || e))); }
  KFace && KFace.stop(ENR.stream); ENR.on = false; FST = await api.faceStatus(); render(true);
}
function paintEnroll() { const m = document.getElementById('emsg'); if (m) { m.textContent = ENR.msg; const e = m.closest('.enroll'); const pct = Math.round(ENR.descs.length / 8 * 100); e.querySelector('span').textContent = ENR.descs.length + '/8 fotos do seu rosto'; e.querySelector('.prog i').style.width = pct + '%'; e.querySelector('.ering').style.setProperty('--p', pct + '%'); } }
function loadScript(src) { return new Promise((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = bad; document.head.appendChild(s); }); }
/* ---------- Atalhos ---------- */
let KSTAT = null, KSTAT_BUSY = false, EVBUSY = false;
function loadKStat() {
  if (!api.keysStatus || KSTAT_BUSY) return;
  KSTAT_BUSY = true;
  api.keysStatus().then((s) => {
    const mudou = JSON.stringify(s) !== JSON.stringify(KSTAT);
    KSTAT = s;
    if (mudou && tab === 'keys' && !capturing) render(true);
  }).catch(() => { }).then(() => { KSTAT_BUSY = false; });
}
function keyWarn(path) {
  const x = KSTAT && KSTAT[path];
  if (!x || x.ok || !x.acc) return '';
  return `<span class="tag warn" title="Outro programa pode já estar usando essa combinação">⚠️ não registrou${KSTAT.wayland ? ' no Wayland' : ''}</span>`;
}
function keyBtn(path, label) { const v = get(path); return `<button class="btn sm${capturing === path ? ' pri' : ''}" data-cap="${path}">${capturing === path ? 'Pressione as teclas ou um botão lateral do mouse…' : esc(({ Mouse4: '🖱️ Botão lateral (voltar)', Mouse5: '🖱️ Botão lateral (avançar)' })[v] || (v || 'Desativado').replace(/\+/g, ' + '))}</button>${v ? `<button class="btn sm" data-capoff="${path}" title="Desativar">✕</button>` : ''}${keyWarn(path)}`; }
function vKeys() {
  loadKStat();
  const G = !!(KSTAT && KSTAT.garantido);
  const wl = !G && KSTAT && KSTAT.wayland && ((KSTAT.openKey && !KSTAT.openKey.ok && KSTAT.openKey.acc) || (KSTAT.talkKey && !KSTAT.talkKey.ok && KSTAT.talkKey.acc));
  const card = KSTAT && KSTAT.linux && !G ? `<div class="group" style="border-color:#A855F755"><div class="row" style="display:block"><b>🛡️ Atalho garantido</b><div class="muted" style="font-size:13px;margin-top:6px">Deixe o ${esc(name())} ler o teclado direto do sistema. Assim o atalho funciona <b>mesmo que outro programa já esteja usando a mesma combinação</b>, no X11 e no Wayland. Pede a senha do computador uma vez.</div><div style="margin-top:10px"><button class="btn pri" data-act="evsetup"${EVBUSY ? ' disabled' : ''}>${EVBUSY ? 'Ativando…' : '🛡️ Ativar atalho garantido'}</button>${KSTAT.dispositivos === 0 && !EVBUSY ? ' <span class="muted" style="font-size:12px">(a permissão do teclado ainda não foi liberada)</span>' : ''}</div></div></div>` : '';
  return `<h1>Atalhos</h1><div class="lead">Clique no botão e aperte a combinação (ou uma tecla só, ex.: F8). ${G ? '✅ O modo garantido está ligado: o atalho funciona mesmo se outro app usar a mesma combinação.' : 'Se a combinação já estiver em uso por outro programa, ative o modo garantido abaixo.'}</div>
  ${card}
  ${wl ? `<div class="group" style="border-color:#ffb02066"><div class="row" style="display:block"><b>⚠️ O Linux (Wayland) não deixou registrar o atalho</b><div class="muted" style="font-size:13px;margin-top:6px">No Wayland o sistema bloqueia atalhos globais de alguns apps. Ative o <b>modo garantido</b> acima, ou use o ícone do ${esc(name())} na bandeja. Se puder, entre na sessão X11 que o atalho funciona em qualquer lugar.</div></div></div>` : ''}
  <h2>Chamar o ${esc(name())}</h2>
  <div class="group">
    <div class="row"><div class="lbl"><b>🎙️ Chamar e falar</b><span>Aperta e fala, sem tirar a mão do teclado</span></div>${keyBtn('talkKey')}</div>
    <div class="row"><div class="lbl"><b>✋ Jeito de falar</b><span>${(S.settings.talkMode || 'press') === 'hold' ? 'Segure o atalho (ou o 🎙️) enquanto fala. Quando soltar, ele responde.' : 'Aperte uma vez para conversar (fecha após 15 s de silêncio) e aperte de novo para encerrar.'}</span></div><div class="seg">${[['press', 'Apertar e falar'], ['hold', 'Segurar para falar']].map(([k, l]) => `<button class="${(S.settings.talkMode || 'press') === k ? 'on' : ''}" data-set="talkMode" data-v="${k}">${l}</button>`).join('')}</div></div>
    <div class="row"><div class="lbl"><b>💬 Chamar o ${esc(name())}</b><span>Abre o painel do entalho com o cursor na caixa de texto</span></div>${keyBtn('openKey')}</div>
  </div>
  <h2>Widgets</h2>
  <div class="group">
    <div class="row"><div class="lbl"><b>🪟 Trazer widgets para frente</b></div>${keyBtn('frontKey')}</div>
    <div class="row"><div class="lbl"><b>Tecla de flutuar/redimensionar widgets</b><span>Segure e clique (flutua), arraste (tamanho livre) ou use a rodinha</span></div><div class="seg">${['Alt', 'Ctrl', 'Shift'].map((k) => `<button class="${(S.settings.modKey || 'Alt') === k ? 'on' : ''}" data-set="modKey" data-v="${k}">${k}</button>`).join('')}</div></div>
  </div>`;
}

/* ---------- Ajustes (antes "Mais"): leva para Entalho, Atalhos, Proteção com rosto e Atualizações, e guarda as opções gerais.
   Widgets, App de Tarefas e Spotify foram para Funções. ---------- */
function vMore() {
  const s = S.settings; const nc = s.notchCfg; const f = s.faceLock || {};
  const keyTxt = s.talkKey ? 'Falar: ' + esc(s.talkKey.replace(/\+/g, ' + ')) : 'Teclas para falar e abrir o ' + esc(name());
  const updTxt = UPD && UPD.available && UPD.latest ? `Versão ${esc(UPD.latest.version)} disponível` : UPD ? `Versão ${esc(UPD.current)} · novidades de cada versão` : 'Versão nova e novidades';
  const pt = panelTheme();
  return `<h1>Ajustes</h1><div class="lead">Aparência, atalhos, celular, proteção, atualizações e as opções gerais do ${esc(name())}.</div>
  <div class="hubs" style="grid-template-columns:repeat(2,minmax(0,1fr))">
    ${hubTab('keys', keyTxt)}
    ${hubTab('phone', s.phone && s.phone.enabled ? 'Ligado · fale com o ' + esc(name()) + ' pelo celular' : 'Use o celular como controle e microfone')}
    ${hubTab('secure', f.on ? 'Ligada · destrava o PC com o seu rosto' : 'Destravar o PC com o seu rosto')}
    ${hubTab('upd', updTxt, UPD && UPD.available ? 'NOVA' : '')}
  </div>
  <h2>Aparência</h2><div class="group">
    <div class="row"><div class="lbl"><b>Tema do aplicativo</b><span>Alterna entre modo escuro e claro no painel e no chat OpenMausBot (as personalizações do ${esc(name())} e do Entalho continuam intactas).</span></div>
      <div class="seg">${[['dark', '🌙 Escuro'], ['light', '☀️ Claro']].map(([v, l]) => `<button class="${pt === v ? 'on' : ''}" data-set="panelTheme" data-v="${v}">${l}</button>`).join('')}</div>
    </div>
  </div>
  <h2>Geral</h2><div class="group">
    <div class="row"><div class="lbl"><b>Nome do assistente</b><span>Você chama ele assim ("Ei, ${esc(name())}"). Trocou o nome? Grave o chamado novo em Voz → Gravar meu chamado.</span></div><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><input class="inp" id="nameInp2" data-setchange="notchName" maxlength="20" value="${esc(name())}" style="width:150px"><button class="btn sm pri" data-act="namesave">Salvar</button><button class="btn sm" data-act="vpgo" title="Gravar o chamado com o nome novo">🎙️ Gravar chamado</button></div></div>
      <div class="row"><div class="lbl"><b>Seu nome</b><span>O ${esc(name())} chama você assim</span></div><input class="inp" data-setchange="userName" value="${esc(s.userName || '')}" style="width:170px"></div>
    <div class="row"><div class="lbl"><b>Iniciar com o Windows</b></div>${sw('launchAtStartup', s.launchAtStartup)}</div>
    <div class="row"><div class="lbl"><b>Boas-vindas ao ligar o PC</b><span>Bom dia, previsão do tempo, lembretes, tarefas, agenda e o calendário do mês</span></div>${sw('welcome', s.welcome)}<button class="btn sm" data-act="welcome">Ver</button></div>
    <div class="row"><div class="lbl"><b>Mostrar widgets na área de trabalho</b><span>Desligado: o Furana abre só com o entalho no topo. Adicionar um widget liga sozinho.</span></div>${sw('showWidgets', !!s.showWidgets)}</div>
    <div class="row"><div class="lbl"><b>Widgets presos à área de trabalho</b><span>Nunca passam na frente dos apps</span></div>${sw('pinDesktop', s.pinDesktop !== false)}</div>
    <div class="row"><div class="lbl"><b>Mostrar a janela do Claude Code</b><span>Desligado: ele trabalha escondido e o ${esc(name())} avisa quando terminar</span></div>${sw('claudeVisible', !!s.claudeVisible)}</div>
    <div class="row"><div class="lbl"><b>Pasta onde o Claude Code trabalha</b><span>${esc(s.claudeDir || 'Pasta do usuário (padrão)')}</span></div><button class="btn sm" data-act="claudedir">Escolher</button></div>
    <div class="row"><div class="lbl"><b>Pasta de dados</b></div><button class="btn sm" data-act="data">Abrir</button></div>
    <div class="row"><div class="lbl"><b>Sair do ${esc(name())}</b><span>Fecha tudo. Fechar esta janela não fecha o ${esc(name())}.</span></div><button class="btn sm red" data-act="quit">Sair</button></div>
  </div>
  <p class="muted" style="margin:18px 4px 0;font-size:12px">${esc(name())} · feito para você 💚</p>`;
}
/* ---------- Atualizações (aba própria, fora de "Mais") ---------- */
function vUpd() {
  const repo = (UPD && UPD.repo) || 'resenhadev123321/openfurana';
  const relPage = (UPD && UPD.latest && UPD.latest.page) || `https://github.com/${repo}/releases`;
  return `<h1>Atualizações</h1><div class="lead">${UPD && UPD.available ? `🎉 Tem versão nova do ${esc(name())} no GitHub! Toque em Atualizar agora.` : `Atualização automática conectada ao GitHub (<code>${esc(repo)}</code>).`}</div>
  <div class="group">
    <div class="row"><div class="lbl"><b>Versão ${esc(UPD ? UPD.current : '')}</b><span>${UPD && UPD.available ? `🎉 Versão ${esc(UPD.latest.version)} disponível no GitHub!` : UPD && UPD.lastCheck ? 'Você está na versão mais nova ✓' : 'O ' + esc(name()) + ' verifica automaticamente no GitHub Releases e avisa quando sair versão nova.'}</span></div>
      ${UPD && UPD.available ? (UPD.downloading ? `<div style="width:200px"><b style="font-size:12px">Baixando ${UPD.pct}%</b><div class="prog"><i style="width:${UPD.pct}%"></i></div></div>` : `<div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end"><button class="btn sm" data-act="updcheck" title="Procura de novo no GitHub agora">${UPD.checking ? 'Procurando…' : 'Verificar GitHub'}</button><button class="btn pri sm" data-act="updinstall">Atualizar para ${esc(UPD.latest && UPD.latest.version || '')}</button></div>`) : `<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm" data-ext="${esc(relPage)}">Ver no GitHub ↗</button><button class="btn pri sm" data-act="updcheck">${UPD && UPD.checking ? 'Procurando…' : 'Procurar atualização'}</button></div>`}</div>
    ${UPD && UPD.error ? `<div class="row"><span class="tag warn">${esc(UPD.error)}</span></div>` : ''}
    ${UPD && UPD.available && UPD.latest.notes && UPD.latest.notes.length ? `<div class="row" style="display:block"><b>Novidades da ${esc(UPD.latest.version)}</b><ul style="margin:8px 0 0 18px;color:var(--fg2);line-height:1.7">${UPD.latest.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>` : ''}
  </div>
  <h2>O que há de novo</h2><div class="group">${(UPD ? UPD.history : []).map((h) => `<div class="row" style="display:block"><b>Versão ${esc(h.version)}</b> <span class="muted" style="font-size:12px">· ${new Date(h.date + 'T12:00').toLocaleDateString('pt-BR')}</span><ul style="margin:8px 0 0 18px;color:var(--fg2);line-height:1.7">${h.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>`).join('')}</div>`;
}

/* ---------- Integrações ---------- */
let INTS = {}; // status dos testes: { todoist: {ok,msg}, ... }
function intStatus(k) { const x = INTS[k]; if (!x) return ''; if (x.busy) return '<span class="tag">⏳ Testando…</span>'; return x.ok ? `<span class="connected"><i>✓</i>${esc(x.msg)}</span>` : `<span class="tag warn">${esc(x.error)}</span>`; }
const MUSIC_APPS = [['spotify', '🎧 Spotify', 'Toca direto no app, pelo nome da música ou do artista'], ['youtubemusic', '🎵 YouTube Music', 'Abre a música no YouTube Music'], ['deezer', '🎶 Deezer', 'Abre no app do Deezer (ou no site, se não tiver o app)'], ['youtube', '▶️ YouTube', 'Procura o clipe no YouTube'], ['navegador', '🌐 Pesquisar no navegador', 'Pesquisa a música no Google']];
/* ---------- Música: onde tocar ---------- */
function vMusic() {
  const cur = S.settings.musicApp || 'spotify';
  const opt = ([v, l, s]) => `<button class="opt${cur === v ? ' on' : ''}" data-set="musicApp" data-v="${v}" style="text-align:left;padding:14px 16px;border-radius:16px;border:1.5px solid ${cur === v ? 'var(--fg)' : 'var(--line)'};background:${cur === v ? 'var(--card2)' : 'var(--card)'};color:inherit;cursor:pointer;display:flex;flex-direction:column;gap:4px"><b style="font-size:15px">${l}${cur === v ? ' <span class="tag ok">✓ Em uso</span>' : ''}</b><span style="color:var(--fg2);font-size:13px">${s}</span></button>`;
  return `<h1>Música</h1><div class="lead">Escolha onde o ${esc(name())} toca quando você pede <b>“toca …”</b> por voz, nas rotinas e nas funções.</div>
  <h2>Onde você ouve música</h2><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px">${MUSIC_APPS.map(opt).join('')}</div>
  ${cur === 'spotify' ? `<h2>Spotify</h2>${window.PW ? PW.spotifyHTML() : ''}` : ''}
  <h2>Dica</h2><div class="group"><div class="row"><div class="lbl"><b>Fale do seu jeito</b><span>“Toca AC/DC”, “toca a playlist de treino”, “pausa”, “próxima”. O ${esc(name())} corrige o nome que a voz entendeu errado e aprende os artistas que você ouve.</span></div></div></div>`;
}
function vIntegr() {
  const I = S.settings.integr || {}; const hooks = I.webhooks || []; const td = I.todoist || {}; const ha = I.ha || {}; const tg = I.telegram || {};
  const card = (ic, title, sub, body) => `<div class="group"><div class="row" style="display:block"><div class="lbl" style="margin-bottom:10px"><b>${ic} ${title}</b><span>${sub}</span></div>${body}</div></div>`;
  return `<h1>Integrações</h1><div class="lead">Conecte o ${esc(name())} a outros apps. Depois é só pedir por voz. As chaves ficam guardadas só neste PC.</div>
  <h2>Agendas e e-mail</h2>${card('📅', 'Google Agenda, Outlook, iCloud e e-mail', 'Traga os eventos da sua agenda e os seus e-mails para o entalho e o resumo do dia.', `<button class="btn" data-tab="phone">Abrir Celular e agendas →</button>${S.settings.gcal && S.settings.gcal.lastSync ? ' <span class="connected"><i>✓</i>Agenda conectada</span>' : ''}`)}
  <h2>Música</h2>${card('🎵', 'Onde você ouve música', 'Spotify, YouTube Music, Deezer, YouTube ou navegador.', '<button class="btn" data-tab="music">Abrir Música →</button>')}
  <h2>Automação</h2>${card('⚡', 'Webhooks (Zapier, Make, IFTTT, n8n, Home Assistant)', `Crie uma automação que começa com "Webhook" no Zapier/Make/IFTTT/n8n, cole o endereço aqui e dê um nome. Depois diga: <b>“${esc(name())}, dispara planilha de gastos: almoço 35 reais”</b>. O ${esc(name())} envia <code>evento</code>, <code>texto</code> e <code>quando</code>.`,
    `${hooks.map((h, i) => `<div style="display:flex;gap:8px;margin-bottom:8px;flex-wrap:wrap"><input class="inp" data-key="whn${i}" id="whn${i}" value="${esc(h.name)}" placeholder="Nome (ex.: planilha de gastos)" style="width:190px"><input class="inp" data-key="whu${i}" id="whu${i}" value="${esc(h.url)}" placeholder="https://hooks.zapier.com/…" style="flex:1;min-width:200px"><button class="btn sm" data-whtest="${i}">Testar</button><button class="btn sm red" data-whdel="${i}">Remover</button></div>${intStatus('wh' + i)}`).join('')}
    <button class="btn sm pri" data-act="whadd">+ Adicionar webhook</button>${hooks.length ? ' <button class="btn sm" data-act="whsave">Salvar</button>' : ''}`)}
  <h2>Tarefas</h2>${card('✅', 'Todoist', `Diga <b>“adiciona no Todoist: pagar a conta amanhã 10h”</b> ou <b>“o que tem no Todoist hoje?”</b>. Pegue o token em todoist.com → Configurações → Integrações → Desenvolvedor → <b>Token da API</b>.`,
    `<div style="display:flex;gap:8px;flex-wrap:wrap"><input class="inp" type="password" data-key="tdtok" id="tdtok" value="${esc(td.token)}" placeholder="Token da API do Todoist" style="flex:1;min-width:220px"><button class="btn pri sm" data-act="tdsave">Salvar e testar</button>${td.token ? '<button class="btn sm red" data-act="tdoff">Desconectar</button>' : ''}</div><div style="margin-top:8px">${intStatus('todoist')}</div>`)}
  <h2>Casa inteligente</h2>${card('💡', 'Smart Life (lâmpadas e tomadas Wi-Fi)', `Funciona com tudo que está no app <b>Smart Life</b> ou <b>Tuya Smart</b> (Positivo, Intelbras, Elgin, Ekaza e muitas outras). Depois diga <b>“acende a luz”</b>, <b>“apaga a luz do quarto”</b> ou <b>“apaga todas as luzes”</b>, sem precisar lembrar o nome.`, slHTML())}
  ${card('🏠', 'Home Assistant', `Diga <b>“liga a luz da sala”</b>, <b>“desliga o ventilador”</b> ou <b>“ativa a cena cinema”</b>. No Home Assistant: clique no seu perfil → Segurança → <b>Tokens de acesso de longa duração</b> → Criar token.`,
    `<div style="display:flex;gap:8px;flex-wrap:wrap"><input class="inp" data-key="haurl" id="haurl" value="${esc(ha.url)}" placeholder="http://homeassistant.local:8123" style="width:260px"><input class="inp" type="password" data-key="hatok" id="hatok" value="${esc(ha.token)}" placeholder="Token de longa duração" style="flex:1;min-width:200px"><button class="btn pri sm" data-act="hasave">Salvar e testar</button>${ha.token ? '<button class="btn sm red" data-act="haoff">Desconectar</button>' : ''}</div><div style="margin-top:8px">${intStatus('ha')}</div>`)}
  <h2>Mensagens</h2>${card('📨', 'Telegram (conversar e receber avisos)', `Converse com a ${esc(name())} direto pelo Telegram e também peça avisos (“me manda no Telegram a lista de compras”). No Telegram, fale com <b>@BotFather</b> → /newbot → copie o token e cole aqui. Depois abra o seu bot, toque em <b>Começar</b> e mande qualquer mensagem.`,
    `<div style="display:flex;gap:8px;flex-wrap:wrap"><input class="inp" type="password" data-key="tgtok" id="tgtok" value="${esc(tg.token)}" placeholder="Token do bot (123456:ABC…)" style="flex:1;min-width:220px"><button class="btn pri sm" data-act="tgsave">Salvar e conectar</button>${tg.token ? '<button class="btn sm red" data-act="tgoff">Desconectar</button>' : ''}</div>
    <div style="margin-top:8px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">${intStatus('telegram')}${tg.chatId && !INTS.telegram ? '<span class="connected"><i>✓</i>Chat vinculado</span>' : ''}${tg.token ? '<button class="btn sm" data-act="tgbotcheck">🔄 Status do bot</button>' : ''}</div>
    <div id="tgBotSt" class="muted" style="margin-top:6px;font-size:12px"></div>
    ${tg.token ? `<div class="row" style="margin-top:10px;padding:8px 0 0;border-top:1px solid var(--line, #ffffff14)"><div class="lbl"><b>Responder em grupos</b><span>Quando desligado, responde só no privado (ou quando @mencionado/respondido em grupo).</span></div>${sw('telegramBot.respondGroups', !!((S.settings.telegramBot || {}).respondGroups))}</div>` : ''}`)}
  <div class="muted" style="margin-top:14px;font-size:12px">Quer outra integração? Crie com um Webhook no Zapier/Make, que conecta com milhares de apps (Planilhas Google, Notion, Trello, Slack…).</div>`;
}
/* ---------- E-mail (usado em Celular e agendas e em Conexões) ---------- */
// atalhos para criar a "senha de app" de cada provedor (a senha normal não funciona para ler por IMAP)
const MAIL_APPPW = [['Gmail', 'https://myaccount.google.com/apppasswords'], ['Outlook / Hotmail', 'https://account.live.com/proofs/AppPassword'], ['Yahoo', 'https://login.yahoo.com/account/security/app-passwords'], ['iCloud', 'https://account.apple.com/account/manage/section/security']];
function mailFormHTML() {
  const m = S.settings.mail || {}; const on = !!(m.user && m.passEnc);
  if (on) return `<div class="group"><div class="row">${logoHTML('gmail', '📧', 22)}<div class="lbl"><b>${esc(m.user)}</b><span>Conectado. Peça "resume meus e-mails" ou "tenho e-mail novo?"</span></div><span class="connected"><i>✓</i>Conectado</span><button class="btn sm" data-act="mailoff">Desconectar</button></div></div>`;
  return `<div class="group"><div class="row" style="display:block"><div class="lbl" style="margin-bottom:10px"><b>Ler e resumir seus e-mails</b><span>Funciona com Gmail, Outlook, Yahoo e iCloud. Use uma <b>senha de app</b> (não a senha normal do e-mail). O ${esc(name())} só lê: não apaga, não envia e não marca como lido. A senha fica criptografada no seu PC.</span></div>
    <div class="mailsteps"><div><span class="kn">1</span><span>Crie a senha de app${''} (no Gmail, a verificação em 2 etapas precisa estar ligada):</span></div>
      <div class="mailpw">${MAIL_APPPW.map(([n, u], i) => `<button class="btn sm${i === 0 ? ' pri' : ''}" data-ext="${u}">${i === 0 ? logoHTML('gmail', '', 14) + ' ' : ''}Criar senha de app ${esc(i === 0 ? 'do Gmail' : 'no ' + n)} ↗</button>`).join('')}</div>
      <div><span class="kn">2</span><span>Cole o seu e-mail e a senha de app aqui:</span></div></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><input class="inp" id="muser" style="flex:1;min-width:200px" placeholder="voce@gmail.com" autocomplete="off"><input class="inp" id="mpass" type="password" style="flex:1;min-width:160px" placeholder="senha de app (16 letras)" autocomplete="off"><button class="btn pri" data-act="mailon">Conectar</button></div></div></div>`;
}
/* ---------- logos reais dos apps (Conexões) ----------
   Os .svg são ícones de uma cor só (Simple Icons): viram máscara pintada com a cor da marca. Context7 e DeepWiki usam o ícone do site. */
const LOGOS = { zapier: ['zapier.svg', '#FF4F00'], github: ['github.svg', 'var(--fg)'], notion: ['notion.svg', 'var(--fg)'], ha: ['ha.svg', '#18BCF2'], gmail: ['gmail.svg', '#EA4335'], discord: ['discord.svg', '#5865F2'], context7: ['context7.ico'], deepwiki: ['deepwiki.png'] };
const FOLDER_SVG = '<svg viewBox="0 0 24 24" width="100%" height="100%"><path fill="#F7B500" d="M2 6.5A2.5 2.5 0 0 1 4.5 4h4.2l2.1 2.2h8.7A2.5 2.5 0 0 1 22 8.7v.8H2z"/><path fill="#FFC83D" d="M2 9h20v8.5a2.5 2.5 0 0 1-2.5 2.5h-15A2.5 2.5 0 0 1 2 17.5z"/></svg>';
function logoHTML(cat, fallback, size) {
  const s = size || 18; const box = `display:inline-block;width:${s}px;height:${s}px;vertical-align:-${Math.round(s * 0.2)}px;flex:none`;
  if (cat === 'files') return `<span style="${box}">${FOLDER_SVG}</span>`;
  const L = LOGOS[cat]; if (!L) return fallback || '';
  if (!L[1]) return `<img src="logos/${L[0]}" alt="" style="${box};border-radius:4px;object-fit:contain">`;
  return `<span style="${box};background:${L[1]};-webkit-mask:url(logos/${L[0]}) center/contain no-repeat;mask:url(logos/${L[0]}) center/contain no-repeat"></span>`;
}
// quadradinho do E-mail em Conexões: abre o formulário logo abaixo da grade
let MAILF = false;
function mailTile() {
  const m = S.settings.mail || {}; const on = !!(m.user && m.passEnc); const sel = MAILF;
  return `<button class="opt" data-act="mailtile" style="text-align:left;padding:14px 16px;border-radius:16px;border:1.5px solid ${on || sel ? 'var(--fg)' : 'var(--line)'};background:${on || sel ? 'var(--card2)' : 'var(--card)'};color:inherit;cursor:pointer;display:flex;flex-direction:column;gap:4px">
    <b style="font-size:15px">${logoHTML('gmail', '📧', 17)} E-mail${on ? ' <span class="tag ok">✓ Conectado</span>' : ''}</b><span style="color:var(--fg2);font-size:13px">${on ? esc(m.user) + ' · ' : ''}Gmail, Outlook, Yahoo ou iCloud: "resume meus e-mails", "tenho e-mail novo?". Ele só lê.</span></button>`;
}
/* ---------- Conexões MCP ---------- */
let MCPST = null, MCPCAT = null, MCPF = null; // status dos conectores, catálogo, formulário aberto
const mcpList = () => ((S.settings.mcp || {}).servers || []);
function mcpLoad() { if (MCPCAT) return; MCPCAT = []; Promise.all([api.mcpCatalog(), api.mcpStatus()]).then(([c, s]) => { MCPCAT = c || []; MCPST = s || []; if (tab === 'mcp') render(true); }); }
// quadradinho do WhatsApp em Conexões (igual aos outros conectores): liga o "WhatsApp no Furana" (QR uma vez)
function waTile() {
  if (!api.waWebStatus || api.isMac) return '';
  if (WAW === null) { WAW = { on: !!S.settings.waWeb, state: '…' }; api.waWebStatus().then((s) => { WAW = s; if (tab === 'mcp' || tab === 'phone') render(true); }); }
  const on = !!S.settings.waWeb, st = WAW.state, ok = on && st === 'ready';
  const logo = '<svg viewBox="0 0 24 24" width="17" height="17" style="vertical-align:-3px"><path fill="#25D366" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2z"/><path fill="#fff" d="M17.3 14.6c-.3-.1-1.7-.8-1.9-.9-.3-.1-.5-.1-.7.1l-.9 1.1c-.2.2-.3.2-.6.1a7.6 7.6 0 0 1-3.7-3.3c-.3-.5.3-.4.8-1.4.1-.2 0-.3 0-.5l-.9-2c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.3.3-1 .9-1 2.3s1 2.7 1.2 2.9c.1.2 2 3.1 4.9 4.3 1.8.8 2.5.8 3.4.7.6-.1 1.7-.7 1.9-1.4.2-.7.2-1.3.2-1.4-.1-.1-.3-.2-.6-.3z"/></svg>';
  // 'off' com a conexão ligada = dormindo para economizar memória (liga sozinho ao Responder/Transcrever)
  const tag = ok ? ' <span class="tag ok">✓ Conectado</span>' : on && st === 'qr' ? ' <span class="tag warn">Escaneie o QR</span>' : on && st === 'off' ? ' <span class="tag ok">✓ Pronto</span>' : on ? ' <span class="tag">Conectando…</span>' : '';
  return `<button class="opt" data-act="${on ? 'wawebshow' : 'wawebtoggle'}" style="text-align:left;padding:14px 16px;border-radius:16px;border:1.5px solid ${ok ? 'var(--fg)' : 'var(--line)'};background:${ok ? 'var(--card2)' : 'var(--card)'};color:inherit;cursor:pointer;display:flex;flex-direction:column;gap:4px">
    <b style="font-size:15px">${logo} WhatsApp${tag}</b><span style="color:var(--fg2);font-size:13px">${on ? 'Clique para ver a janela do WhatsApp. ' : ''}Responda e transcreva áudios do WhatsApp direto pelo entalho. Conecte uma vez com o QR Code.</span>
    ${on ? '<span data-act="wawebtoggle" style="font-size:12px;color:var(--fg3);text-decoration:underline;margin-top:2px">Desconectar</span>' : ''}</button>`;
}
/* ---------- Discord (conversar pelo app) ---------- */
let DC = null, DCLOAD = false, DCMASK = '', DCEDIT = false, DCOPEN = false;
async function loadDC(force) {
  if (DCLOAD && !force) return;
  DCLOAD = true;
  try {
    const [st, mask] = await Promise.all([api.dcStatus(), api.dcHasToken()]);
    DC = st || { ok: false }; DCMASK = mask || '';
  } catch { DC = { ok: false, error: 'Não consegui falar com o Discord agora.' }; }
  DCLOAD = false;
  if (tab === 'integr' || tab === 'mcp') render(true);
}
function dcSec() {
  const d = S.settings.discord || {};
  if (DC === null) { loadDC(false); return `<h2 id="dcsec">Discord</h2><div class="group"><div class="row muted">Procurando o bot do Discord…</div></div>`; }
  const on = d.enabled !== false;
  const status = DC.ready ? `<span class="connected"><i>✓</i>Conectado como ${esc(DC.tag || 'bot')}${DC.guilds ? ` · ${DC.guilds} servidor${DC.guilds === 1 ? '' : 'es'}` : ''}</span>`
    : DC.hasToken ? '<span class="tag warn">Bot salvo, mas desconectado</span>' : '<span class="tag">Ainda não conectado</span>';
  const showInput = DCEDIT || !DCMASK;
  return `<h2 id="dcsec">Discord</h2>
  <div class="group"><div class="row" style="display:block">
    <div class="lbl" style="margin-bottom:8px"><b>💬 Conversar pelo Discord</b><span>O ${esc(name())} entra no Discord como um bot: você fala com ele por mensagem direta ou mencionando ele no servidor, e ele responde com o mesmo cérebro (e as mesmas tarefas) do app.</span></div>
    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">${status}
      <button class="btn sm" data-act="dcload">${DCLOAD ? '⏳…' : 'Atualizar'}</button>
      ${DC.ready ? '<button class="btn sm red" data-act="dcdisconnect">Desconectar</button>' : ''}
    </div>
    ${DC.error ? `<div class="tag warn" style="margin-top:8px">${esc(DC.error)}</div>` : ''}
    ${DC.warning ? `<div class="tag warn" style="margin-top:8px">${esc(DC.warning)}</div>` : ''}
    ${DC.ready && DC.lastErr ? `<div class="muted" style="font-size:12px;margin-top:6px">Último aviso: ${esc(DC.lastErr)}</div>` : ''}
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
      ${showInput ? `<input class="inp" type="password" id="dctok" data-key="dctok" placeholder="Cole o token do bot (Bot → Reset Token)" style="flex:1;min-width:220px" autocomplete="off"><button class="btn pri sm" data-act="dcsave">Salvar e conectar</button>`
        : `<span class="muted" style="font-size:13px">Token salvo: ${esc(DCMASK)}</span><button class="btn sm" data-act="dcedit">Trocar token</button>${DC.ready ? '' : '<button class="btn pri sm" data-act="dcconnect">Conectar</button>'}`}
      <button class="btn sm" data-act="dcinvite">➕ Adicionar ao meu servidor</button>
      ${showInput ? '<button class="btn sm" data-act="dctest">Testar token</button>' : ''}
    </div>
    <details style="margin-top:10px"${DC.hasToken ? '' : ' open'}><summary style="cursor:pointer;color:var(--fg2);font-size:13px"><b>Como criar o bot (1 minuto)</b></summary>
      <div class="mailsteps" style="margin-top:8px">
        <div><span class="kn">1</span><span>Abra o <b>Portal do Discord</b> e clique em <b>New Application</b>.</span></div>
        <div class="mailpw"><button class="btn sm pri" data-act="dcportal">Abrir Portal do Discord ↗</button></div>
        <div><span class="kn">2</span><span>No menu <b>Bot</b>, clique em <b>Reset Token</b> e copie o token (aparece só uma vez).</span></div>
        <div><span class="kn">3</span><span>Na mesma página, ligue <b>MESSAGE CONTENT INTENT</b> (sem isso ele não lê o texto das mensagens no servidor).</span></div>
        <div><span class="kn">4</span><span>Cole o token acima e clique em <b>Salvar e conectar</b>.</span></div>
        <div><span class="kn">5</span><span>Clique em <b>Adicionar ao meu servidor</b>, escolha o servidor e autorize.</span></div>
        <div><span class="kn">6</span><span>Pronto: mande uma <b>mensagem direta</b> para o bot ou <b>marque @bot</b> em um canal.</span></div>
      </div></details>
    <div class="row" style="margin-top:10px"><div class="lbl"><b>Bot ligado</b><span>Desligado, ele não conversa no Discord.</span></div>${sw('discord.enabled', on)}</div>
    <div class="row"><div class="lbl"><b>Responder só quando mencionado</b><span>Ligado (recomendado): no servidor ele só responde quando você marca @bot ou responde uma mensagem dele. Desligado, responde todas as mensagens dos canais permitidos.</span></div>${sw('discord.mentionOnly', d.mentionOnly !== false)}</div>
    <div class="row"><div class="lbl"><b>Responder mensagens diretas</b><span>Conversar com ele no privado do Discord.</span></div>${sw('discord.respondDM', d.respondDM !== false)}</div>
    <div class="row"><div class="lbl"><b>Canais permitidos</b><span>Opcional: IDs dos canais (separe por vírgula). Vazio = qualquer canal do servidor. Para copiar um ID, ative o Modo Desenvolvedor no Discord e clique com o botão direito no canal → Copiar ID.</span></div><input class="inp" data-setchange="discord.channels" value="${esc(d.channels || '')}" placeholder="Ex.: 123456789012345678" style="width:260px"></div>
    <div class="row"><div class="lbl"><b>Usuários permitidos</b><span>Opcional: só estas pessoas podem usar o bot. Vazio = qualquer pessoa que falar com ele.</span></div><input class="inp" data-setchange="discord.users" value="${esc(d.users || '')}" placeholder="Seu ID de usuário" style="width:240px"></div>
    <div class="row"><div class="lbl"><b>Palavra de ativação</b><span>Opcional: responda também quando a mensagem começar com esta palavra (ex.: <b>!kobi</b>), mesmo sem marcar @bot.</span></div><input class="inp" data-setchange="discord.prefix" value="${esc(d.prefix || '')}" placeholder="!kobi" style="width:150px"></div>
  </div></div>`;
}
function dcTile() {
  const ready = DC && DC.ready, saved = DC && DC.hasToken, sel = DCOPEN;
  const tag = ready ? ` <span class="tag ok">✓ ${esc(DC.tag || 'Conectado')}</span>` : saved ? ' <span class="tag warn">Desconectado</span>' : '';
  return `<button class="opt" data-act="dctile" style="text-align:left;padding:14px 16px;border-radius:16px;border:1.5px solid ${ready || sel ? 'var(--fg)' : 'var(--line)'};background:${ready || sel ? 'var(--card2)' : 'var(--card)'};color:inherit;cursor:pointer;display:flex;flex-direction:column;gap:4px">
    <b style="font-size:15px">${logoHTML('discord', '💬', 17)} Discord${tag}</b><span style="color:var(--fg2);font-size:13px">Converse com o ${esc(name())} pelo app do Discord: mensagem direta ou marcando @bot no servidor. Mesmo cérebro e mesmas tarefas do app.</span></button>`;
}
/* ---------- Telegram (conversar pelo app) ---------- */
let TGBOT = null, TGLOAD = false, TGOPEN = false;
async function loadTG(force) {
  if (TGLOAD && !force) return;
  TGLOAD = true;
  try {
    TGBOT = (api.tgStatus ? await api.tgStatus() : { ok: false }) || { ok: false };
  } catch { TGBOT = { ok: false }; }
  TGLOAD = false;
  if (tab === 'mcp') render(true);
}
function tgTile() {
  const tg = (S.settings.integr || {}).telegram || {};
  const ready = TGBOT && TGBOT.ok;
  const saved = !!(tg.token || (TGBOT && TGBOT.hasToken));
  const sel = TGOPEN;
  const tag = ready ? ` <span class="tag ok">✓ @${esc(TGBOT.username || 'Online')}</span>` : saved ? ' <span class="tag warn">Desconectado</span>' : '';
  return `<button class="opt" data-act="tgtile" style="text-align:left;padding:14px 16px;border-radius:16px;border:1.5px solid ${ready || sel ? 'var(--fg)' : 'var(--line)'};background:${ready || sel ? 'var(--card2)' : 'var(--card)'};color:inherit;cursor:pointer;display:flex;flex-direction:column;gap:4px">
    <b style="font-size:15px">📨 Telegram${tag}</b><span style="color:var(--fg2);font-size:13px">Converse com a ${esc(name())} e sua equipe direto pelo Telegram (e receba avisos por lá).</span></button>`;
}
function tgSec() {
  const tg = (S.settings.integr || {}).telegram || {};
  const tb = S.settings.telegramBot || {};
  if (TGBOT === null && !TGLOAD) loadTG(false);
  const ready = TGBOT && TGBOT.ok;
  const status = ready ? `<span class="connected"><i>✓</i>Conectado como @${esc(TGBOT.username || 'bot')}</span>`
    : tg.token ? '<span class="tag warn">Token salvo, bot desconectado</span>' : '<span class="tag">Ainda não conectado</span>';
  return `<h2 id="tgsec">Telegram</h2>
  <div class="group"><div class="row" style="display:block">
    <div class="lbl" style="margin-bottom:8px"><b>📨 Conversar pelo Telegram</b><span>Fale com a ${esc(name())} direto no Telegram: no Telegram, fale com <b>@BotFather</b> → /newbot → copie o token e cole abaixo. Depois abra seu bot, toque em <b>Começar</b> (/start) e mande qualquer mensagem.</span></div>
    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px">${status}
      <button class="btn sm" data-act="tgbotcheck">${TGLOAD ? '⏳…' : 'Atualizar'}</button>
      ${tg.token ? '<button class="btn sm red" data-act="tgoff">Desconectar</button>' : ''}
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><input class="inp" type="password" data-key="tgtok" id="tgtok" value="${esc(tg.token || '')}" placeholder="Token do bot (123456:ABC…)" style="flex:1;min-width:220px"><button class="btn pri sm" data-act="tgsave">Salvar e conectar</button></div>
    <div style="margin-top:8px">${intStatus('telegram')}</div>
    <div id="tgBotSt" class="muted" style="margin-top:6px;font-size:12px"></div>
    <div class="row" style="margin-top:10px;padding:8px 0 0;border-top:1px solid var(--line, #ffffff14)"><div class="lbl"><b>Bot ligado</b><span>Desligado, não responde mensagens no Telegram.</span></div>${sw('telegramBot.enabled', tb.enabled !== false)}</div>
    <div class="row"><div class="lbl"><b>Responder em grupos</b><span>Quando desligado, responde no privado ou quando @mencionado/respondido em grupo.</span></div>${sw('telegramBot.respondGroups', !!tb.respondGroups)}</div>
    <div class="row"><div class="lbl"><b>Usuários permitidos</b><span>Opcional: IDs ou @usernames separados por vírgula. Vazio = qualquer pessoa.</span></div><input class="inp" data-setchange="telegramBot.allowedUsers" value="${esc(tb.allowedUsers || '')}" placeholder="Ex.: 123456789, @usuario" style="width:240px"></div>
  </div></div>`;
}
/* ---------- App Mobile Furana (APK Android: Código 6 dígitos + QR + Túnel + Meu PC) ---------- */
let MOB = null, MOBLOAD = false, MOBOPEN = false;
async function loadMob(force) {
  if (MOBLOAD && !force) return;
  MOBLOAD = true;
  try {
    MOB = (api.mobStatus ? await api.mobStatus() : null) || { running: false, devices: [] };
  } catch { MOB = { running: false, devices: [] }; }
  MOBLOAD = false;
  if (tab === 'mcp') render(true);
}
function mobileTile() {
  const on = !!(MOB && MOB.running);
  const devs = (MOB && Array.isArray(MOB.devices)) ? MOB.devices.length : 0;
  const sel = MOBOPEN;
  const tag = on
    ? ` <span class="tag ok">✓ Online${devs ? ` · ${devs} celular${devs === 1 ? '' : 'es'}` : ''}</span>`
    : ' <span class="tag">Desligado</span>';
  return `<button class="opt" data-act="mobtile" style="text-align:left;padding:14px 16px;border-radius:16px;border:1.5px solid ${on || sel ? 'var(--fg)' : 'var(--line)'};background:${on || sel ? 'var(--card2)' : 'var(--card)'};color:inherit;cursor:pointer;display:flex;flex-direction:column;gap:4px">
    <b style="font-size:15px">📱 App Mobile${tag}</b><span style="color:var(--fg2);font-size:13px">Conecte o app Android da ${esc(name())} (APK) por código de verificação ou QR Code: chat multi-agente, voz, arquivos e controle remoto “Meu PC”.</span></button>`;
}
function mobileSec() {
  if (MOB === null && !MOBLOAD) {
    loadMob(false);
    return `<h2 id="mobsec">📱 App Mobile</h2><div class="group"><div class="row muted">Carregando servidor do App Mobile…</div></div>`;
  }
  const m = MOB || {};
  const on = !!m.running;
  const devs = Array.isArray(m.devices) ? m.devices : [];
  const minsLeft = m.codeExpiresAt ? Math.max(0, Math.ceil((m.codeExpiresAt - Date.now()) / 60000)) : 0;
  const tunnelBadge = !m.remoteTunnel
    ? '<span class="tag">Só Wi-Fi local</span>'
    : m.tunnelState === 'ready' && m.tunnelUrl
      ? '<span class="connected"><i>✓</i>Túnel remoto ativo</span>'
      : m.tunnelState === 'starting'
        ? '<span class="tag">⏳ Ligando túnel Cloudflare…</span>'
        : m.tunnelState === 'error'
          ? `<span class="tag warn">Túnel: ${esc(m.tunnelError || 'erro')}</span>`
          : '<span class="tag">Túnel pronto ao ligar</span>';
  const statusBadge = on
    ? `<span class="connected"><i>✓</i>Servidor ativo (porta ${esc(m.port || 8778)})</span>`
    : '<span class="tag">Desligado</span>';

  const devRows = devs.length
    ? devs.map((d) => {
        const ago = d.lastSeen ? new Date(d.lastSeen).toLocaleString('pt-BR', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : '—';
        return `<div class="row" style="padding:10px 0">
          <div class="lbl"><b>📱 ${esc(d.name || 'Celular')}</b><span>${esc(d.platform || 'android')}${d.ip ? ` · ${esc(d.ip)}` : ''} · último acesso: ${esc(ago)}</span></div>
          <button class="btn sm red" data-act="mobrevoke" data-id="${esc(d.id)}">Revogar</button>
        </div>`;
      }).join('')
    : '<div class="muted" style="font-size:13px;padding:6px 0">Nenhum celular pareado ainda. Ative o servidor e digite o código ou escaneie o QR Code no app Furana Mobile.</div>';

  return `<h2 id="mobsec">📱 App Mobile (${esc(name())} APK)</h2>
  <div class="group"><div class="row" style="display:block">
    <div class="lbl" style="margin-bottom:10px">
      <b>Conectar pelo celular (Android APK)</b>
      <span>Converse com toda a equipe OpenMausBot da ${esc(name())}, envie e baixe arquivos, mande áudio (Groq Whisper) e controle a tela do PC em tempo real (zoom, teclado, trackpad e tela cheia).</span>
    </div>
    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px">
      ${statusBadge}
      ${tunnelBadge}
      <button class="btn sm ${on ? 'red' : 'pri'}" data-act="${on ? 'mobstop' : 'mobstart'}">${on ? '⏹ Desligar servidor' : '▶ Ativar App Mobile'}</button>
      <button class="btn sm" data-act="mobgencode">🔑 Gerar novo código</button>
      <button class="btn sm" data-act="mobload">${MOBLOAD ? '⏳…' : 'Atualizar'}</button>
      ${m.apkExists ? '<button class="btn sm" data-act="mobopenapk">📦 Mostrar APK</button>' : ''}
    </div>

    ${on ? `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;align-items:center;padding:16px;border-radius:16px;background:var(--card2);border:1px solid var(--hairline);margin-bottom:14px">
      <div>
        <div style="font-size:11.5px;text-transform:uppercase;letter-spacing:.12em;color:var(--fg2);margin-bottom:6px">Código de verificação (uso único${minsLeft ? ` · ${minsLeft} min` : ''})</div>
        <div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:34px;font-weight:800;letter-spacing:.14em;color:var(--fg);margin-bottom:10px">${esc(m.code || '— — —')}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
          ${m.code ? `<button class="btn pri sm" data-act="mobcopy" data-text="${esc(m.codeRaw || m.code)}">📋 Copiar código</button>` : ''}
          <button class="btn sm" data-act="mobgencode">🔄 Novo código</button>
        </div>
        <div style="font-size:12.5px;display:flex;flex-direction:column;gap:6px">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <span style="color:var(--fg2)">Wi-Fi local:</span>
            <code style="font-size:12px;padding:2px 6px;border-radius:6px;background:var(--inset);border:1px solid var(--line);color:var(--fg)">${esc(m.lanUrl || '')}</code>
            <button class="btn sm" style="padding:3px 9px;font-size:11.5px" data-act="mobcopy" data-text="${esc(m.lanUrl || '')}">Copiar</button>
          </div>
          ${m.tunnelUrl ? `<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <span style="color:var(--fg2)">Fora de casa:</span>
            <code style="font-size:12px;padding:2px 6px;border-radius:6px;background:var(--inset);border:1px solid var(--line);color:var(--fg);word-break:break-all">${esc(m.tunnelUrl)}</code>
            <button class="btn sm" style="padding:3px 9px;font-size:11.5px" data-act="mobcopy" data-text="${esc(m.tunnelUrl)}">Copiar</button>
          </div>` : (m.remoteTunnel ? `<div style="color:var(--fg2);font-size:12px">⏳ Gerando link seguro para acesso fora de casa (Cloudflare Tunnel)…</div>` : '')}
        </div>
      </div>
      ${m.qr ? `<div style="text-align:center">
        <img src="${m.qr}" alt="QR Code App Mobile" style="width:176px;height:176px;border-radius:14px;background:#fff;padding:8px;border:1px solid var(--line)">
        <div style="font-size:11.5px;color:var(--fg2);margin-top:6px">Escaneie no app Furana Mobile</div>
      </div>` : ''}
    </div>` : `
    <div style="padding:14px;border-radius:14px;background:var(--inset);border:1px dashed var(--hairline);margin-bottom:12px;font-size:13px;color:var(--fg2)">
      Toque em <b style="color:var(--fg)">▶ Ativar App Mobile</b> acima para ligar o servidor e gerar o <b style="color:var(--fg)">código de 6 dígitos</b> + <b style="color:var(--fg)">QR Code</b> para conectar seu celular.
    </div>`}

    <div class="row" style="padding:10px 0;border-top:1px solid var(--line,#ffffff14)">
      <div class="lbl"><b>Acesso fora de casa (4G / 5G · Túnel Cloudflare)</b><span>Cria um endereço HTTPS temporário gratuito automaticamente para conectar no seu PC mesmo fora do Wi-Fi (sem abrir portas no roteador).</span></div>
      <button class="btn sm ${m.remoteTunnel ? 'pri' : ''}" data-act="${m.remoteTunnel ? 'mobtunneloff' : 'mobtunnelon'}">${m.remoteTunnel ? '✓ Ativado' : 'Ativar'}</button>
    </div>

    <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--line,#ffffff14)">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
        <b style="font-size:13.5px">Dispositivos conectados (${devs.length})</b>
        ${devs.length > 1 ? '<button class="btn sm red" data-act="mobrevoke" data-id="*">Revogar todos</button>' : ''}
      </div>
      ${devRows}
    </div>
  </div></div>`;
}
function vMcp() {
  mcpLoad();
  if (MOB === null && !MOBLOAD) loadMob(false);
  if (DC === null && !DCLOAD) loadDC(false);
  if (TGBOT === null && !TGLOAD) loadTG(false);
  const st = (id) => (MCPST || []).find((x) => x.id === id) || {};
  const tag = (s) => s.status === 'ok' ? `<span class="connected"><i>✓</i>Ligado · ${s.tools.length} ${s.tools.length === 1 ? 'função' : 'funções'}</span>` : s.status === 'off' ? '<span class="tag">Desligado</span>' : s.status === 'error' ? `<span class="tag warn">${esc(s.error)}</span>` : '<span class="tag">⏳ Conectando…</span>';
  const mine = mcpList().map((x, i) => { const s = st(x.id); const c = (MCPCAT || []).find((k) => k.cat === x.cat) || {};
    return `<div class="group"><div class="row"><div class="lbl"><b>${logoHTML(x.cat, c.icon || '🔌')} ${esc(x.name)}</b><span>${tag(s)}</span>${s.status === 'ok' && s.tools.length ? `<details style="margin-top:6px"><summary style="cursor:pointer;opacity:.75;font-size:12.5px">Ver o que ele faz</summary><div style="font-size:12.5px;opacity:.75;margin-top:6px;line-height:1.5">${s.tools.slice(0, 40).map((t) => `• <b>${esc(t.name)}</b> ${esc(t.desc)}`).join('<br>')}</div></details>` : ''}</div>
      <div style="display:flex;gap:6px;flex-shrink:0"><button class="btn sm" data-mcp="toggle" data-i="${i}">${x.on === false ? 'Ligar' : 'Desligar'}</button><button class="btn sm red" data-mcp="del" data-i="${i}">Remover</button></div></div></div>`; }).join('');
  const cat = (MCPCAT || []).map((c) => `<button class="opt" data-mcp="pick" data-cat="${c.cat}" style="text-align:left;padding:14px 16px;border-radius:16px;border:1.5px solid ${MCPF && MCPF.cat === c.cat ? 'var(--fg)' : 'var(--line)'};background:${MCPF && MCPF.cat === c.cat ? 'var(--card2)' : 'var(--card)'};color:inherit;cursor:pointer;display:flex;flex-direction:column;gap:4px"><b style="font-size:15px">${logoHTML(c.cat, c.icon)} ${esc(c.name)}${mcpList().some((x) => x.cat === c.cat) ? ' <span class="tag ok">✓ Adicionado</span>' : ''}</b><span style="color:var(--fg2);font-size:13px">${esc(c.desc)}</span></button>`).join('');
  return `<h1>Conexões</h1><div class="lead">Ligue o ${esc(name())} ao <b>App Mobile</b> (Android APK) e a outros apps pelo padrão <b>MCP</b>. Cada conexão dá funções novas para o ${esc(name())}, e você usa falando: <b>“anota no Notion…”</b>, <b>“quais issues abertas no GitHub?”</b>, <b>“liga a luz da sala”</b>.</div>
  ${mine ? `<h2>Suas conexões</h2>${mine}` : ''}
  <h2>Adicionar conexão</h2><div class="muted" style="font-size:12.5px;margin:-4px 0 10px">Lista aprovada pela equipe do ${esc(name())}: só conectores oficiais e conhecidos.</div>
  <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px">${mobileTile()}${dcTile()}${tgTile()}${waTile()}${mailTile()}${MCPCAT && MCPCAT.length ? cat : '<div class="muted">Carregando…</div>'}</div>
  ${MOBOPEN ? mobileSec() : ''}
  ${DCOPEN ? dcSec() : ''}
  ${TGOPEN ? tgSec() : ''}
  ${MAILF ? `<h2 id="mailsec">${logoHTML('gmail', '📧', 18)} E-mail</h2>${mailFormHTML()}` : ''}
  ${mcpForm()}
  <h2>Avançado</h2><div class="group"><div class="row"><div class="lbl"><b>🧩 Conector personalizado</b><span>Para quem já conhece MCP: cole o endereço de um servidor MCP (https) ou um comando (ex.: <code>npx -y pacote</code>). <b>Só adicione conectores de quem você confia</b>: eles podem ler e mexer no que você permitir.</span></div><button class="btn sm" data-mcp="pick" data-cat="custom">Adicionar →</button></div></div>
  <div class="muted" style="margin-top:12px;font-size:12px">Segurança: o que vem de um conector é tratado como informação, nunca como ordem. Depois de ler algo de um conector, o ${esc(name())} não executa ações perigosas no PC no mesmo pedido.</div>`;
}
function mcpForm() {
  if (!MCPF) return '';
  const c = MCPF.cat === 'custom' ? { cat: 'custom', name: 'Personalizado', icon: '🧩', custom: true } : (MCPCAT || []).find((k) => k.cat === MCPF.cat); if (!c) return '';
  const f = MCPF; const inp = (id, ph, v, pw) => `<input class="inp" id="${id}" ${pw ? 'type="password"' : ''} value="${esc(v || '')}" placeholder="${esc(ph)}" style="flex:1;min-width:220px">`;
  let fields = '';
  if (c.custom) fields = `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">${inp('mcpname', 'Nome (ex.: Meu servidor)', f.name)}</div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">${inp('mcpurl', 'https://… ou comando: npx -y pacote', f.url)}</div><div style="display:flex;gap:8px;flex-wrap:wrap">${inp('mcptok', 'Token (opcional)', f.token, true)}</div>`;
  else {
    if (c.needUrl) fields += `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">${inp('mcpurl', c.urlHint || 'https://…', f.url)}</div>`;
    if (c.needToken) fields += `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">${inp('mcptok', 'Token / chave', f.token, true)}</div>`;
    if (c.needFolder) fields += `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px"><button class="btn sm" data-mcp="folder">📁 Escolher pasta</button><span class="muted" style="font-size:13px">${esc(f.folder || 'Nenhuma pasta escolhida')}</span></div>`;
  }
  return `<div class="group" style="margin-top:12px;border:1px solid var(--hairline)"><div class="row" style="display:block"><div class="lbl" style="margin-bottom:10px"><b>${c.icon} Conectar ${esc(c.name)}</b>${c.how ? `<span>${esc(c.how)}</span>` : ''}${c.needNode ? '<span style="color:var(--fg2)">Precisa do Node.js instalado no PC (nodejs.org).</span>' : ''}</div>${c.site ? `<div style="margin:0 0 10px"><button class="btn sm" data-mcp="site" data-url="${esc(c.site)}" style="background:#FF4F00;color:#fff;font-weight:700">↗ Abrir ${esc(c.site.replace(/^https:\/\/(www\.)?/, '').split('/')[0])}</button></div>` : ''}${fields}
    <div style="display:flex;gap:8px;margin-top:6px;align-items:center;flex-wrap:wrap"><button class="btn pri sm" data-mcp="add"${f.busy ? ' disabled' : ''}>${f.busy ? '⏳ Conectando…' : 'Conectar e testar'}</button><button class="btn sm" data-mcp="cancel">Cancelar</button>${f.msg ? `<span class="${f.ok ? 'connected' : 'tag warn'}">${f.ok ? '<i>✓</i>' : ''}${esc(f.msg)}</span>` : ''}</div></div></div>`;
}
async function mcpClick(d) {
  const L = mcpList().map((x) => ({ ...x }));
  const val = (id) => ((document.getElementById(id) || {}).value || '').trim();
  const keep = () => { if (!MCPF) return; if (document.getElementById('mcpurl')) MCPF.url = val('mcpurl'); if (document.getElementById('mcptok')) MCPF.token = val('mcptok'); if (document.getElementById('mcpname')) MCPF.name = val('mcpname'); };
  if (d.mcp === 'pick') { MCPF = { cat: d.cat }; MAILF = false; return render(true); }
  if (d.mcp === 'cancel') { MCPF = null; return render(true); }
  if (d.mcp === 'site') { if (/^https:\/\//.test(d.url || '')) api.agentAct({ tipo: 'abrir', url: d.url }); return; }
  if (d.mcp === 'folder') { keep(); const p = await api.mcpFolder(); if (p) MCPF.folder = p; return render(true); }
  if (d.mcp === 'toggle' || d.mcp === 'del') { const i = Number(d.i); if (d.mcp === 'del') L.splice(i, 1); else L[i].on = L[i].on === false; await setS('mcp', { servers: L }); MCPST = await api.mcpSync(); return render(true); }
  if (d.mcp === 'add') {
    keep(); const f = MCPF; let cfg;
    if (f.cat === 'custom') {
      if (!f.url) { f.msg = 'Cole o endereço ou o comando.'; f.ok = false; return render(true); }
      const isHttp = /^https?:\/\//i.test(f.url); const parts = f.url.match(/"[^"]*"|\S+/g).map((s) => s.replace(/^"|"$/g, ''));
      cfg = isHttp ? { type: 'http', url: f.url, token: f.token } : { type: 'stdio', command: parts[0], args: parts.slice(1), token: f.token, tokenEnv: f.token ? 'API_KEY' : '' };
      cfg.name = f.name || (isHttp ? new URL(f.url).hostname : parts[0]); cfg.cat = 'custom';
    } else {
      const c = MCPCAT.find((k) => k.cat === f.cat);
      if (c.needUrl && !/^https?:\/\//i.test(f.url || '')) { f.msg = 'Cole o endereço (começa com http).'; f.ok = false; return render(true); }
      if (c.needToken && !f.token) { f.msg = 'Cole o token.'; f.ok = false; return render(true); }
      if (c.needFolder && !f.folder) { f.msg = 'Escolha a pasta.'; f.ok = false; return render(true); }
      cfg = { cat: c.cat, name: c.name, type: c.type, url: c.needUrl ? f.url : c.url, token: f.token || '', command: c.command, args: c.args, tokenEnv: c.tokenEnv, folder: f.folder };
    }
    f.busy = true; f.msg = ''; render(true);
    const r = await api.mcpTest(cfg); f.busy = false;
    if (!r.ok) { f.ok = false; f.msg = r.error; return render(true); }
    cfg.id = 'm' + Date.now().toString(36); cfg.on = true;
    const ix = L.findIndex((x) => x.cat === cfg.cat && cfg.cat !== 'custom'); if (ix >= 0) L[ix] = cfg; else L.push(cfg);
    await setS('mcp', { servers: L }); MCPF = null; toast(`✅ ${cfg.name} conectado · ${r.n} funções`); MCPST = await api.mcpSync(); return render(true);
  }
}
api.onMcp((s) => { MCPST = s; if (tab === 'mcp') render(true); });
/* ---------- Smart Life: código do usuário → QR → escaneia no app → lista as lâmpadas ---------- */
let SLQR = '', slPollT = null;
const SL_ICON = (d) => (d.light ? '💡' : d.cat === 'cz' || d.cat === 'pc' ? '🔌' : d.cat === 'fs' ? '🌀' : '🔘');
function slHTML() {
  const s = (S.settings.integr || {}).smartlife || {};
  if (s.refreshToken) {
    const L = (s.devices || []).filter((d) => d.sw); const lights = L.filter((d) => d.light);
    const rows = L.map((d) => `<div style="display:flex;align-items:center;gap:10px;padding:7px 0;border-top:1px solid var(--line, #ffffff14)"><span style="font-size:18px">${SL_ICON(d)}</span><b style="flex:1;min-width:0">${esc(d.name)}</b>${d.light && lights.length > 1 ? `<button class="btn sm${s.main === d.id ? ' pri' : ''}" data-act="slmain" data-id="${esc(d.id)}">${s.main === d.id ? '⭐ Principal' : 'Tornar principal'}</button>` : ''}<button class="btn sm" data-act="sltog" data-id="${esc(d.id)}">Acender / apagar</button></div>`).join('');
    return `<span class="connected"><i>✓</i>Conectado${s.user ? ' · ' + esc(s.user) : ''}</span>
      <div style="margin-top:10px">${rows || '<div class="muted">Nenhuma lâmpada ou tomada na conta ainda. Adicione no app Smart Life e toque em Atualizar.</div>'}</div>
      ${lights.length > 1 ? `<div class="muted" style="font-size:12px;margin-top:6px">A <b>principal</b> é a que ele usa quando você fala só “acende a luz”.</div>` : ''}
      <div style="display:flex;gap:8px;margin-top:10px"><button class="btn sm" data-act="slsync">Atualizar lista</button><button class="btn sm red" data-act="sloff">Desconectar</button></div><div style="margin-top:8px">${intStatus('sl')}</div>`;
  }
  if (SLQR) return `<div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap"><img src="${SLQR}" alt="QR Smart Life" style="width:190px;height:190px;border-radius:12px;background:#fff;padding:6px">
      <div style="flex:1;min-width:220px;line-height:1.6"><b>Agora escaneie com o app Smart Life:</b><br>1. Abra o app <b>Smart Life</b> no celular.<br>2. Vá na aba <b>Eu</b> e toque no ícone de <b>escanear</b> (canto de cima, à direita).<br>3. Aponte para este QR e toque em <b>Confirmar login</b>.<div class="muted" style="margin-top:8px">⏳ Esperando você escanear…</div>
      <button class="btn sm" style="margin-top:8px" data-act="slcancel">Cancelar</button></div></div><div style="margin-top:8px">${intStatus('sl')}</div>`;
  return `<div class="mailsteps"><div><span class="kn">1</span><span>No app <b>Smart Life</b>: aba <b>Eu</b> → ⚙️ <b>Configurações</b> → <b>Conta e segurança</b> → <b>Código do usuário</b>. Copie o código.</span></div>
      <div><span class="kn">2</span><span>Cole aqui e toque em <b>Gerar QR</b>:</span></div></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><input class="inp" id="slcode" placeholder="Código do usuário (ex.: ABC12de)" autocomplete="off" style="flex:1;min-width:200px"><button class="btn pri sm" data-act="slqr">Gerar QR</button></div><div style="margin-top:8px">${intStatus('sl')}</div>`;
}
function slStopPoll() { clearInterval(slPollT); slPollT = null; }
function slStartPoll() {
  slStopPoll(); const until = Date.now() + 5 * 60000;
  slPollT = setInterval(async () => {
    if (Date.now() > until) { slStopPoll(); SLQR = ''; INTS.sl = { ok: false, error: 'O QR expirou. Gere de novo.' }; render(true); return; }
    const r = await api.integrTest('slpoll').catch(() => null);
    if (r && r.ok) { slStopPoll(); SLQR = ''; INTS.sl = r; toast('💡 Smart Life conectada'); render(true); }
    else if (r && r.error && !r.wait) { slStopPoll(); SLQR = ''; INTS.sl = r; render(true); }
  }, 2000);
}
async function intTest(key, kind, arg) { INTS[key] = { busy: true }; render(true); INTS[key] = await api.integrTest(kind, arg); render(true); }
function readHooks() { return ((S.settings.integr || {}).webhooks || []).map((h, i) => ({ name: ((document.getElementById('whn' + i) || {}).value || h.name || '').trim(), url: ((document.getElementById('whu' + i) || {}).value || h.url || '').trim() })); }

/* ---------- Avisos e Suporte (servidor do Furana) ---------- */
let SUP = null, SUPBUSY = false, SUPERR = '';
const dtBR = (t) => { const d = new Date(t); return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
const supNovo = () => !!(SUP && SUP.msgs && SUP.msgs.some((m) => m.de === 'kobi' && m.at > (S.settings.supVisto || 0)));
function vSuporte() {
  const lic = S.settings.license || {};
  const links = `<div style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0 18px;position:relative;z-index:1"><button class="btn sm" data-avlink="${KOBI_SITE}/mapa">🗺️ Mapa de atualizações →</button>${!lic.id || lic.legacy ? `<button class="btn pri sm" data-avlink="${KOBI_SITE}/suporte">Abrir site de suporte →</button>` : ''}</div>`;
  if (!lic.id || lic.legacy) return `<h1>Suporte</h1><div class="lead">Fale com a equipe pelo site de suporte. Ativando o ${esc(name())} com o e-mail da compra, dá para falar por aqui também. Ou chame no Instagram @kobi.ia.</div>${links}`;
  const M = (SUP && SUP.msgs) || [];
  return `<h1>Suporte</h1><div class="lead">Conte o problema ou faça um pedido. A equipe responde por aqui (normalmente no mesmo dia).</div>${links}
  <div class="group"><div class="row" style="display:block">
    ${SUP === null ? '<span class="muted">Carregando…</span>' : !M.length ? '<span class="muted">Nenhuma conversa ainda. Escreva abaixo 👇</span>' : M.map((m) => { const k = m.de === 'kobi'; return `<div style="margin:10px 0;${k ? '' : 'text-align:right'}"><div style="display:inline-block;max-width:85%;padding:10px 13px;border-radius:14px;white-space:pre-wrap;text-align:left;line-height:1.55;user-select:text;border:1px solid ${k ? 'color-mix(in srgb, var(--acc) 26%, transparent)' : 'transparent'};background:${k ? 'color-mix(in srgb, var(--acc) 10%, transparent)' : 'var(--card2)'}">${esc(m.text)}</div><div class="muted" style="font-size:11.5px;margin-top:3px">${k ? 'Equipe Furana' : 'Você'} · ${dtBR(m.at)}</div></div>`; }).join('')}
  </div></div>
  <div class="group"><div class="row" style="display:block">
    <textarea class="inp" data-key="supmsg" id="supmsg" rows="4" maxlength="2000" placeholder="Ex.: o microfone não está funcionando no meu Mac…" style="width:100%;box-sizing:border-box;resize:vertical;font:inherit"></textarea>
    <div style="display:flex;gap:8px;align-items:center;margin-top:10px"><button class="btn pri" data-act="supsend"${SUPBUSY ? ' disabled' : ''}>${SUPBUSY ? 'Enviando…' : 'Enviar'}</button><button class="btn sm" data-act="suprefresh">Ver respostas</button>${SUPERR ? `<span class="tag warn">${esc(SUPERR)}</span>` : ''}</div>
  </div></div>`;
}
const SUPWHY = { licenca: 'Ative o Furana com o e-mail da compra para usar o suporte.', wait: 'Muitas mensagens seguidas. Espere alguns minutos.', offline: 'Sem internet agora.', texto: 'Escreva a mensagem.' };
async function loadSup() { const r = await api.supRead().catch(() => ({ error: 'offline' })); if (r && r.msgs) { SUP = r; SUPERR = ''; } else { if (SUP === null) SUP = { msgs: [] }; SUPERR = SUPWHY[r && r.error] || ''; } if (tab === 'suporte') { render(true); markSup(); } else if (tab === 'home') softRender(); else renderNav(); }
function markSup() { const last = ((SUP && SUP.msgs) || []).filter((m) => m.de === 'kobi').pop(); if (last && last.at > (S.settings.supVisto || 0)) setS('supVisto', last.at); }

/* ---------- Minha conta: foto, e-mail, plano, data da compra ---------- */
let CONTA = null; // { email, compraEm, grupo } vindo do servidor
let CANC = null; // cancelar assinatura: null | 'confirmar' | 'enviando'
let SAIR = null; // remover um PC da licença: null | { k: começo do código do PC, este: bool, enviando: bool }
// "Computadores conectados": cada PC da licença, com o nome, quando foi usado e um botão para remover (libera a vaga)
function pcsListHTML() {
  const L = (CONTA.pcsList || []).slice().sort((a, b) => (b.este ? 1 : 0) - (a.este ? 1 : 0) || (b.visto || 0) - (a.visto || 0));
  const ic = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>';
  const quando = (p) => p.este ? 'Este computador' : p.visto ? 'Usado em ' + dataBR(p.visto) : `O nome aparece quando abrir o ${name()} nele`;
  const item = (p) => {
    const conf = SAIR && SAIR.k === p.k;
    return `<div class="pcrow${p.este ? ' me' : ''}${conf ? ' conf' : ''}"><span class="pcic">${ic}</span><div class="pclbl"><b>${esc(p.nome || 'Computador')}</b><span>${conf ? (p.este ? `Neste PC o ${esc(name())} fecha e pede para ativar de novo. Suas tarefas e memórias continuam aqui.` : 'Esse PC sai da sua licença e a vaga fica livre.') : esc(quando(p))}</span></div>
      ${conf ? `<div style="display:flex;gap:8px"><button class="btn sm" data-act="sairnao"${SAIR.enviando ? ' disabled' : ''}>Voltar</button><button class="btn sm" style="background:#ff6b6b;color:#fff" data-act="sairsim"${SAIR.enviando ? ' disabled' : ''}>${SAIR.enviando ? 'Removendo…' : 'Sim, remover'}</button></div>`
        : `<button class="btn sm" data-sairpc="${esc(p.k)}" data-este="${p.este ? 1 : ''}">Remover</button>`}</div>`;
  };
  return `<div class="row" style="display:block"><div class="lbl" style="margin-bottom:10px"><b>Computadores conectados</b><span>Trocou de PC? Remova o antigo para liberar a vaga e ative no novo com o mesmo e-mail.</span></div>
    ${L.length ? L.map(item).join('') : `<div class="muted" style="font-size:12.5px">Abra o ${esc(name())} nos outros computadores para eles aparecerem aqui com o nome.</div>`}</div>`;
}
let EXQ = 1; // quantos acessos extras a pessoa quer comprar (Minha conta)
const avatarHTML = (ini, size) => S.settings.avatar ? `<img src="${esc(S.settings.avatar)}" alt="" style="width:${size}px;height:${size}px;border-radius:50%;object-fit:cover;display:block">` : esc(ini);
const dataBR = (t) => (t ? new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' }) : '');
async function loadConta() { const r = await api.contaGet().catch(() => null); CONTA = r && !r.error ? r : { erro: (r && r.error) || 'offline' }; if (tab === 'conta') render(true); }
function vConta() {
  const lic = S.settings.license || {}; const nome = S.settings.userName || name(); const ini = (nome.trim()[0] || 'K').toUpperCase();
  const mensal = (CONTA && CONTA.plano === 'mensal') || lic.plano === 'mensal'; const ate = (CONTA && CONTA.ate) || lic.ate || 0;
  const ativo = !!api.openBuild || (!lic.revoked && !!(lic.legacy || lic.key)); const plano = api.openBuild ? 'Código aberto' : !ativo ? 'Não ativo' : mensal ? 'Assinatura mensal' : 'Vitalício';
  const comprado = CONTA && CONTA.compraEm ? dataBR(CONTA.compraEm) : CONTA === null && lic.id && !lic.legacy ? 'Carregando…' : '—';
  const row = (k, v) => `<div class="row"><div class="lbl"><b>${k}</b></div><span style="font-weight:600">${v}</span></div>`;
  return `<h1>Minha conta</h1><div class="lead">Sua foto, sua licença e a data da compra.</div>
  <div class="group"><div class="row" style="gap:18px">
    <div style="width:84px;height:84px;border-radius:50%;background:var(--btn-pri-bg);color:var(--btn-pri-fg);display:grid;place-items:center;font:800 34px/1 'Segoe UI',sans-serif;flex:none;overflow:hidden">${avatarHTML(ini, 84)}</div>
    <div class="lbl" style="flex:1"><b style="font-size:18px">${esc(nome)}</b><span>${esc(api.openBuild ? 'Sem validação de conta' : lic.email || (lic.legacy ? 'Licença liberada (antes das vendas)' : lic.key ? 'Ativado com chave' : 'Não ativado'))}</span></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm pri" data-act="fotoperfil">${S.settings.avatar ? 'Trocar foto' : 'Colocar foto'}</button>${S.settings.avatar ? '<button class="btn sm" data-act="fototira">Tirar foto</button>' : ''}</div>
  </div></div>
  <h2>Licença</h2><div class="group">
    ${api.openBuild ? '<div class="row"><div class="lbl"><b>Validação de conta desativada</b><span>Build de código aberto: todos os recursos locais ficam liberados. Os que dependem do servidor do Furana (voz na nuvem, suporte pelo app, loja) continuam precisando de um back-end configurado.</span></div></div>' : ''}
    ${row('Plano', esc(plano))}
    ${mensal && ate ? row((CONTA && CONTA.cancelou) ? 'Acesso até' : 'Renova em', esc(dataBR(ate))) : ''}
    ${row(mensal ? 'Assinante desde' : 'Comprado em', esc(comprado))}
    ${mensal && ativo && CONTA && !CONTA.erro ? (CONTA.cancelou
      ? `<div class="row"><div class="lbl"><b>Assinatura cancelada</b><span>Sem novas cobranças. O Furana continua funcionando até ${esc(dataBR(ate) || 'o fim do mês pago')}. Mudou de ideia? É só assinar de novo com o mesmo e-mail.</span></div></div>`
      : CANC ? `<div class="row" style="border:1px solid #ff6b6b55;border-radius:12px"><div class="lbl"><b>Cancelar a assinatura?</b><span>Não haverá novas cobranças. Você continua usando o Furana até ${esc(dataBR(ate) || 'o fim do mês pago')}.</span></div><div style="display:flex;gap:8px"><button class="btn sm" data-act="cancnao"${CANC === 'enviando' ? ' disabled' : ''}>Voltar</button><button class="btn sm" style="background:#ff6b6b;color:#fff" data-act="cancsim"${CANC === 'enviando' ? ' disabled' : ''}>${CANC === 'enviando' ? 'Cancelando…' : 'Sim, cancelar'}</button></div></div>`
      : `<div class="row"><div class="lbl"><b>Cancelar assinatura</b><span>Pare as próximas cobranças quando quiser, sem multa.</span></div><button class="btn sm" data-act="cancpede">Cancelar assinatura</button></div>`) : ''}
    ${row('Ativado neste computador em', esc(lic.at ? dataBR(lic.at) : '—'))}
    ${CONTA && CONTA.grupo !== undefined ? row('Grupo do WhatsApp', CONTA.grupo ? '✅ Incluso' : 'Não incluso') : ''}
    ${CONTA && CONTA.limite ? row('Computadores', `${CONTA.pcs || 0} de ${CONTA.limite} em uso`) : ''}
    ${CONTA && CONTA.limite && !CONTA.erro ? pcsListHTML() : ''}
    ${CONTA && (CONTA.extras || []).length ? (() => { const L = CONTA.extras; const q = L.find((x) => x.n === EXQ) || L[0]; const preco = CONTA.precoExtra || 25;
      return `<div class="row" style="flex-wrap:wrap;gap:10px"><div class="lbl" style="flex:1;min-width:240px"><b>Comprar mais acessos</b><span>Sua compra vale em ${CONTA.limite} computadores. Cada acesso a mais libera +1 computador neste mesmo e-mail, para sempre, por R$ ${preco},00. Pague com o e-mail <b>${esc(CONTA.email || lic.email || '')}</b>: em até 1 minuto o acesso entra sozinho.</span></div>
        <div style="display:flex;gap:8px;align-items:center"><div class="seg">${L.map((x) => `<button class="${x.n === q.n ? 'on' : ''}" data-exq="${x.n}">+${x.n}</button>`).join('')}</div><button class="btn sm pri" data-act="extrabuy">Comprar +${q.n} · R$ ${q.n * preco},00</button></div></div>`; })() : ''}
    ${!lic.email && api.licenseOpen ? `<div class="row"><div class="lbl"><b>Ligar ao e-mail da compra</b><span>Assim você vê a data da compra, usa o suporte pelo app e a voz na nuvem.</span></div><button class="btn sm pri" data-act="ativaremail2">Ativar com e-mail</button></div>` : ''}
  </div>
  <div class="group" id="revenda" style="margin-top:14px">
    <div class="row" style="padding-top:10px;padding-bottom:10px"><div class="lbl"><b>💸 Revenda o ${esc(name())}</b><span>Ganhe 8% de cada venda feita pelo seu link</span></div>
    <button class="btn sm" data-avlink="https://hiagorzandonadi.github.io/kobi/revenda.html">Saber mais →</button></div>
  </div>
  <input type="file" id="fotoInp" accept="image/png,image/jpeg,image/webp" style="display:none">`;
}
// foto de perfil: reduz para 160 px e guarda neste computador
function escolherFoto() {
  const inp = document.getElementById('fotoInp'); if (!inp) return;
  inp.onchange = () => {
    const f = inp.files && inp.files[0]; if (!f) return; if (f.size > 15e6) return toast('Essa imagem é grande demais');
    // lê como data: (a política de segurança do painel bloqueia imagens blob:)
    const img = new Image(); const rd = new FileReader();
    img.onload = () => { const s = 160, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d'); const m = Math.min(img.width, img.height); g.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, s, s); setS('avatar', c.toDataURL('image/jpeg', 0.85)); render(true); toast('Foto atualizada 📸'); };
    img.onerror = () => toast('Não consegui abrir essa imagem');
    rd.onload = () => { img.src = rd.result; }; rd.onerror = () => toast('Não consegui abrir essa imagem');
    rd.readAsDataURL(f); inp.value = '';
  };
  inp.click();
}

/* ---------- Visual: escolhe o que personalizar (o Furana ou o entalho) e altera ali mesmo ---------- */
let LOOKSUB = 'kobi';
function vVisual() {
  const sub = tab === 'notch' ? 'entalho' : LOOKSUB;
  const html = sub === 'entalho' ? vNotch() : vLook();
  const pick = `<div class="seg" style="margin:4px 0 18px;display:inline-flex">${[['kobi', '🤖 ' + esc(name())], ['entalho', '🖥️ Entalho']].map(([v, l]) => `<button class="${sub === v ? 'on' : ''}" data-looksub="${v}" style="padding:9px 18px;font-size:14px">${l}</button>`).join('')}</div>`;
  const i = html.indexOf('class="lead"'); const j = i >= 0 ? html.indexOf('</div>', i) : -1;
  return j >= 0 ? html.slice(0, j + 6) + pick + html.slice(j + 6) : pick + html;
}

/* ---------- Visão & Controle: SearXNG, OpenComputer e Jase Vision AI ---------- */
let SX = null, SXQ = 'Hollow Knight demo download', SXRES = null, SXBUSY = false;
let OC = null, OCLIVE = false, OCFRAME = '', OCQ = 'O que está aberto na minha tela agora?', OCRES = '', OCBUSY = false, OCAPPROVAL = null, OCLOG = [];
let DD = null, DDFRAME = '', DDMETA = '', DDBUSY = false;
let JV = null, JVCAM = null, JVQ = 'O que você está vendo na minha webcam?', JVRES = '', JVBUSY = false;

async function loadVision() {
  try {
    const [sx, oc, jv, dd] = await Promise.all([api.searxStatus(), api.ocStatus(), api.jvStatus(), api.ddStatus ? api.ddStatus() : Promise.resolve(null)]);
    SX = sx; OC = oc; JV = jv; DD = dd;
    if (!CAMS) loadCams();
    if (tab === 'vision') render(true);
  } catch { /* */ }
}

function stopVisionStreams() {
  if (OCLIVE) { OCLIVE = false; try { api.ocLiveStop(); } catch { /* */ } }
  if (JVCAM) { try { JVCAM.getTracks().forEach((t) => t.stop()); } catch { /* */ } JVCAM = null; }
}

async function startJvCam() {
  stopJvCam();
  try {
    const camId = ((S.settings.jaseVision || {}).camId) || ((S.settings.faceLock || {}).camId) || '';
    const vCfg = { width: { ideal: 960 }, height: { ideal: 540 } };
    if (camId) vCfg.deviceId = { exact: camId };
    JVCAM = await navigator.mediaDevices.getUserMedia({ video: vCfg, audio: false });
    render(true);
    setTimeout(() => { const el = document.getElementById('jvVideo'); if (el && JVCAM) { el.srcObject = JVCAM; el.play().catch(() => {}); } }, 30);
  } catch (e) {
    toast('Não consegui ligar a webcam: ' + (e && e.message ? e.message : e));
  }
}

function stopJvCam() {
  if (JVCAM) { try { JVCAM.getTracks().forEach((t) => t.stop()); } catch { /* */ } JVCAM = null; }
}

function vVision() {
  if (!IDXING && SX === null && OC === null && JV === null) loadVision();
  const sxCfg = S.settings.searxng || {};
  const ocCfg = S.settings.opencomputer || {};
  const jvCfg = S.settings.jaseVision || {};

  const sxStatus = !SX ? 'verificando…' : SX.running ? 'ativo · DuckDuckGo + Ollama local' : SX.installed ? 'instalado · desativado' : 'não instalado';
  const sxCard = sec('vis-sx', '🔎', 'GPT-Researcher — Pesquisa na Internet', sxStatus, `
    <div class="row"><div class="lbl"><b>Ativar GPT-Researcher</b><span>Motor de pesquisa local (github.com/assafelovic/gpt-researcher) com DuckDuckGo + Ollama</span></div>${sw('searxng.enabled', sxCfg.enabled !== false)}</div>
    <div class="row" style="display:block">
      <div class="lbl" style="margin-bottom:8px"><b>Testar pesquisa com GPT-Researcher</b><span>Veja os resultados com links diretos clicáveis</span></div>
      <div style="display:flex;gap:8px"><input class="inp" id="sxq" data-key="sxq" value="${esc(SXQ)}" style="flex:1"><button class="btn pri sm" data-act="searxtest">${SXBUSY ? '⏳…' : '🔎 Buscar'}</button></div>
      ${SXRES ? `<div class="vis-res"><b>${SXRES.ms} ms · ${SXRES.items.length} resultado(s)</b><div style="margin-top:6px">${SXRES.items.map((r) => `• ${esc(r.title)} — <a class="clink" href="#" data-ext="${esc(r.url)}">${esc(r.url)}</a>`).join('<br>')}</div></div>` : ''}
    </div>`, true);

  const ddStatus = !DD ? 'verificando…' : !DD.installed ? 'não instalado' : DD.running ? `sessão ativa (PID ${DD.pid})` : 'pronto · MCP + <6ms';
  const ddCard = sec('vis-dd', '⚡', 'DeskDive — Captura <6ms e Controle Nativo Rust', ddStatus, `
    <div class="row"><div class="lbl"><b>Ativar DeskDive</b><span>Alternativa nativa em Rust (github.com/lymvista/DeskDive) conectada via MCP no OpenMausBot</span></div>${sw('deskdive.enabled', ((S.settings.deskdive || {}).enabled !== false))}</div>
    <div class="row"><div class="lbl"><b>Binário & Config</b><span>${DD && DD.installed ? `${esc(DD.bin)} · ${DD.configExists ? 'config Ollama + Whisper pronta' : 'sem config'}` : 'Instale em ~/.local/bin/deskdive'}</span></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn sm" data-act="dddoctor"${DDBUSY ? ' disabled' : ''}>🩺 Doctor</button>
        <button class="btn sm" data-act="ddcap"${DDBUSY ? ' disabled' : ''}>📸 Capturar &lt;6ms</button>
        ${DD && DD.running ? '<button class="btn sm red" data-act="ddstop">■ Parar Sessão</button>' : '<button class="btn pri sm" data-act="ddstart">▶ Iniciar Sessão</button>'}
      </div>
    </div>
    ${DDFRAME ? `<img class="vis-preview" src="${DDFRAME}" alt="Captura DeskDive">` : ''}
    ${DDMETA ? `<div class="vis-res">${esc(DDMETA)}</div>` : ''}
    ${DD && DD.logs && DD.logs.length ? `<div class="vis-res" style="opacity:.82;font-size:12px">${DD.logs.slice(-5).map((x) => esc(x)).join('\n')}</div>` : ''}`, true);

  const jvStatus = !JV ? 'verificando…' : JV.serverRunning ? `servidor ativo (${JV.serverUrl})` : 'pronto';
  const cams = (CAMS && CAMS.length) ? CAMS : [{ id: '', label: 'Câmera padrão' }];
  const jvCard = sec('vis-jv', '📷', 'Jase Vision AI — Ver pela Webcam', jvStatus, `
    <div class="row"><div class="lbl"><b>Câmera</b><span>Escolha qual webcam o Furana deve usar</span></div>
      <select class="inp" data-selchange="jaseVision.camId" style="max-width:260px">${cams.map((c) => `<option value="${esc(c.id)}"${(jvCfg.camId || '') === c.id ? ' selected' : ''}>${esc(c.label)}</option>`).join('')}</select>
    </div>
    <div class="row"><div class="lbl"><b>Modelo Ollama (Jase Vision AI)</b><span>Padrão do repositório: MiniCPM-V (se não estiver no Ollama, usa a IA com visão do Cérebro)</span></div>
      <input class="inp" data-setchange="jaseVision.ollamaModel" value="${esc(jvCfg.ollamaModel || 'hf.co/openbmb/MiniCPM-V-4.7-1B-gguf:Q4_K_M')}" style="width:280px">
    </div>
    <div class="row"><div class="lbl"><b>Servidor Web Jase Vision AI</b><span>${JV && JV.serverRunning ? `Disponível em ${esc(JV.serverUrl)}` : 'Desligado'}</span></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${JV && JV.serverRunning ? `<button class="btn sm" data-ext="${esc(JV.serverUrl)}">Abrir Web UI ↗</button><button class="btn sm" data-act="jvservoff">■ Parar Servidor</button>` : '<button class="btn sm" data-act="jvservon">▶ Ligar Servidor</button>'}
        <button class="btn sm${JVCAM ? ' pri' : ''}" data-act="jvcam">${JVCAM ? '⏹ Desligar Câmera' : '📷 Ligar Preview'}</button>
      </div>
    </div>
    ${JVCAM ? '<video id="jvVideo" class="vis-preview" autoplay playsinline muted></video>' : ''}
    <div class="row" style="display:block;margin-top:8px">
      <div class="lbl" style="margin-bottom:8px"><b>Perguntar sobre o que a webcam vê</b><span>Funciona também por voz/chat: "Ei Furana, olha na minha webcam"</span></div>
      <div style="display:flex;gap:8px"><input class="inp" id="jvq" data-key="jvq" value="${esc(JVQ)}" style="flex:1"><button class="btn pri sm" data-act="jvanalyze"${JVBUSY ? ' disabled' : ''}>${JVBUSY ? '⏳ Analisando…' : '📷 Analisar Webcam'}</button></div>
      ${JVRES ? `<div class="vis-res">${linkify(JVRES)}</div>` : ''}
    </div>`, true);

  return `<h1>Visão & Controle</h1><div class="lead">Pesquisa inteligente com GPT-Researcher, controle nativo ultrarrápido com DeskDive e visão da webcam com Jase Vision AI.</div>
    ${sxCard}${ddCard}${jvCard}`;
}

const VIEWS = { widgets: () => (window.PW ? PW.html() : ''), alarms: vAlarms, conta: vConta, suporte: vSuporte, secure: vSecure, home: vHome, chat: vChat, look: vLook, kobi: vLook, brain: vBrain, vision: vVision, feats: vFeats, voice: vVoice, routines: vRoutines, notch: vNotch, phone: vPhone, music: vMusic, mem: vMem, mcp: vMcp, integr: vIntegr, keys: vKeys, more: vMore, upd: vUpd };

/* ---------- render ---------- */
// conta, no canto da barra de cima: nome, e-mail da ativa\u00e7\u00e3o e plano.
// Hoje toda licen\u00e7a v\u00e1lida \u00e9 vital\u00edcia; "Mensal" s\u00f3 aparece se um dia o servidor mandar license.plan = 'mensal'.
function acctHTML(ini) {
  const lic = S.settings.license || {}; const ativo = !!api.openBuild || (!lic.revoked && !!(lic.legacy || lic.key));
  const plano = api.openBuild ? 'C\u00f3digo aberto' : !ativo ? 'N\u00e3o ativo' : ((CONTA && CONTA.plano === 'mensal') || lic.plano === 'mensal') ? 'Mensal' : 'Vital\u00edcio';
  const sub = api.openBuild ? 'Sem valida\u00e7\u00e3o de conta' : lic.email ? lic.email : lic.key ? 'Ativado com chave' : lic.legacy ? 'Licen\u00e7a liberada' : 'N\u00e3o ativado';
  const nome = S.settings.userName || name();
  // sem o e-mail da compra (licen\u00e7a antiga, chave da p\u00e1gina ou chave pessoal): bot\u00e3o para ativar com o e-mail
  const semEmail = !lic.email && api.licenseOpen ? `<button class="chip" data-act="ativaremail" title="Ative com o e-mail usado na compra" style="background:#A855F7;color:#0b0b10;font-weight:700;border:0;cursor:pointer;border-radius:99px;padding:7px 14px;font-size:12.5px">Ativar com e-mail</button>` : '';
  return semEmail + `<button class="acct" data-tab="conta" title="Minha conta \u00b7 ${esc(nome)} \u00b7 ${esc(sub)} \u00b7 Plano: ${plano}"><span class="avatar" style="overflow:hidden">${avatarHTML(ini, 32)}</span><span class="at"><b><span>${esc(nome)}</span><em class="plan${ativo ? '' : ' off'}">${plano}</em></b><span>${esc(sub)}</span></span></button>`;
}
// barra fina da esquerda (com a bolinha de novidade) e os bot\u00f5es da barra de cima: vers\u00e3o, n\u00edvel e conta
function panelTheme() {
  return S && S.settings && S.settings.panelTheme === 'light' ? 'light' : 'dark';
}
function syncMausbotTheme(mode) {
  const m = mode || panelTheme();
  const skin = m === 'light' ? 'daylight' : 'midnight';
  const wv = document.getElementById('mausbotFrame');
  if (wv && typeof wv.executeJavaScript === 'function') {
    wv.executeJavaScript(`(function(){try{localStorage.setItem('omb-skin',${JSON.stringify(skin)});}catch{}try{document.documentElement.dataset.skin=${JSON.stringify(skin)};}catch{}})()`).catch(() => {});
  }
}
function applyPanelTheme(mode) {
  const m = mode || panelTheme();
  const light = m === 'light';
  document.documentElement.dataset.theme = m;
  try { api.titlebar({ color: light ? '#ffffff' : '#141414', symbol: light ? '#0b0b0c' : '#f5f5f5' }); } catch { /* */ }
  syncMausbotTheme(m);
}
function renderNav() {
  const cur = PARENT[tab] || tab; const upd = !!(UPD && UPD.available && UPD.latest);
  const dot = (k) => (k === 'suporte' && supNovo() ? '<i class="dot"></i>' : k === 'more' && upd ? '<i class="dot upd"></i>' : '');
  const tip = (k) => (k === 'suporte' && supNovo() ? 'A equipe respondeu' : k === 'more' && upd ? 'Tem vers\u00e3o nova' : TAB_SUB[k] || '');
  const item = (k) => `<button class="rb${cur === k ? ' on' : ''}" data-tab="${k}" title="${esc(tip(k))}">${dot(k)}${ic(TABS[k][0])}<span>${TABS[k][1]}</span></button>`;
  document.getElementById('nav').innerHTML = NAVS.map(item).join('');
  document.getElementById('navFoot').innerHTML = NAV_FOOT.map(item).join('');
  const wake = !!S.settings.voice.wake; const logo = document.getElementById('brandKobi');
  logo.innerHTML = kobi(40, 'idle', 'brand') + `<i class="st${wake ? ' on' : ''}"></i>`;
  logo.title = name() + ' \u00b7 ' + (wake ? `ouvindo "Ei, ${name()}"` : 'pronto');
  const ini = (S.settings.userName || name()).trim().charAt(0).toUpperCase() || 'K';
  const pt = panelTheme();
  const themeBtn = `<button class="tchip theme-pill" data-act="togglepaneltheme" title="Alternar entre modo escuro e claro">${pt === 'light' ? '🌙 Escuro' : '☀️ Claro'}</button>`;
  document.getElementById('chips').innerHTML = themeBtn
    + (!UPD ? '' : upd ? `<button class="tchip new" data-tab="upd" title="Tem vers\u00e3o nova do ${esc(name())}">Atualizar para ${esc(UPD.latest.version)}</button>` : `<button class="tchip" data-tab="upd" title="Atualiza\u00e7\u00f5es e novidades">Vers\u00e3o <b>${esc(UPD.current)}</b></button>`)
    + (XP ? `<span class="tchip" title="Complete tarefas, h\u00e1bitos e focos para o ${esc(name())} subir de n\u00edvel${XP.next > XP.xp ? ' \u00b7 faltam ' + (XP.next - XP.xp) + ' XP' : ''}">N\u00edvel ${XP.level} \u00b7 <b>${XP.xp} XP</b></span>` : '')
    + acctHTML(ini);
  document.documentElement.style.setProperty('--acc', S.settings.notchCfg.accent || '#A855F7');
  applyPanelTheme(pt);
  if (window.COOLICONS && COOLICONS.upgrade) COOLICONS.upgrade(document.getElementById('chips'));
}

/* ---------- busca (Ctrl+K): acha uma tela ou uma configura\u00e7\u00e3o pelo nome ----------
   O \u00edndice \u00e9 montado lendo as pr\u00f3prias telas (cada linha de configura\u00e7\u00e3o, se\u00e7\u00e3o e cart\u00e3o), ent\u00e3o o que entrar
   numa tela j\u00e1 aparece na busca. Ao abrir um resultado, a se\u00e7\u00e3o dele abre e o item pisca. */
const nrm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const IDX_SEL = 'h2, details.sec > summary, .row, .mcard, .hub, .kcard, .bmode, .qr';
function idxInfo(el) { // nome e explica\u00e7\u00e3o de um peda\u00e7o da tela
  const t = (x) => (x ? x.textContent.replace(/\s+/g, ' ').trim() : '');
  if (el.tagName === 'H2') return { label: t(el) };
  if (el.tagName === 'SUMMARY') return { label: t(el.querySelector('.st b')), desc: t(el.querySelector('.st span')) };
  if (el.classList.contains('row')) { const b = el.querySelector('.lbl > b'); return b ? { label: t(b), desc: t(el.querySelector('.lbl > span')) } : null; }
  if (el.classList.contains('bmode')) { const b = el.querySelector('b'); return { label: t(b && b.firstChild), desc: t(el.lastElementChild) }; }
  if (el.classList.contains('qr')) return { label: t(el.querySelector('b')), desc: t(el.querySelector('p')) };
  const b = el.querySelector('b'); return b ? { label: t(b), desc: t(el.querySelector(':scope > span, .ht > span, .kt > span, .kh > .muted')) } : null;
}
function idxGroup(el) { // t\u00edtulo da se\u00e7\u00e3o ou do grupo onde o item est\u00e1
  const d = el.closest('details.sec'); if (d) return el.tagName === 'SUMMARY' ? '' : idxInfo(d.querySelector('summary')).label;
  if (el.tagName === 'H2') return '';
  for (let n = el; n && n.id !== 'view' && n.id !== 'idxroot'; n = n.parentElement) for (let p = n.previousElementSibling; p; p = p.previousElementSibling) if (p.tagName === 'H2') return p.textContent.replace(/\s+/g, ' ').trim();
  return '';
}
let IDX = null, QHITS = [], QSEL = 0, FLASH = null;
function buildIndex() {
  const out = []; const keepTab = tab, keepRT = RT; IDXING = true;
  try {
    for (const t of Object.keys(VIEWS)) {
      const where = (PARENT[t] ? tabName(PARENT[t]) + ' \u203a ' : '') + tabName(t);
      out.push({ tab: t, top: true, label: tabName(t), path: (PARENT[t] ? 'Em ' + tabName(PARENT[t]) + ' \u00b7 ' : '') + (TAB_SUB[t] || ''), hay: nrm(tabName(t)), kw: nrm((SEARCH.find(([k]) => k === t) || [, ''])[1] + ' ' + (TAB_SUB[t] || '')) });
      if (['home', 'chat', 'suporte'].includes(t)) continue; // telas sem configura\u00e7\u00f5es
      let root; tab = t; // sec() olha a aba atual
      try { root = new DOMParser().parseFromString('<div id="idxroot">' + VIEWS[t]() + '</div>', 'text/html').getElementById('idxroot'); } catch { continue; }
      const seen = new Set();
      root.querySelectorAll(IDX_SEL).forEach((el) => {
        if (el.matches('.hub[data-tab]')) return; // cartão que só leva para outra tela: a tela já está no índice
        const i = idxInfo(el); const key = i && nrm(i.label); if (!key || seen.has(key)) return;
        // linhas que s\u00e3o dados da pessoa (mem\u00f3rias, notas, textos, eventos) n\u00e3o s\u00e3o configura\u00e7\u00f5es
        if (el.classList.contains('row') && (el.querySelector('[data-memdel], [data-snrm], [data-ntrm], [data-ldel], [data-cmddel]') || !el.querySelector('.sw, .seg, input, select, textarea, button, .tag, .connected'))) return;
        seen.add(key); const d = el.closest('details.sec'); const g = idxGroup(el);
        out.push({ tab: t, key, sec: d ? d.dataset.sec : '', label: i.label, path: where + (g ? ' \u203a ' + g : ''), hay: key, kw: nrm((i.desc || '') + ' ' + g) });
      });
    }
  } finally { tab = keepTab; RT = keepRT; IDXING = false; }
  return out;
}
function searchHits(q) {
  const ts = nrm(q).split(' ').filter(Boolean); if (!ts.length) return [];
  if (!IDX) IDX = buildIndex();
  const out = [];
  for (const e of IDX) {
    let score = 0;
    for (const w of ts) {
      const s = e.hay.startsWith(w) ? 12 : e.hay.split(' ').some((x) => x.startsWith(w)) ? 9 : e.hay.includes(w) ? 6 : e.kw.split(' ').some((x) => x.startsWith(w)) ? 3 : e.kw.includes(w) ? 1 : 0;
      if (!s) { score = 0; break; } score += s;
    }
    if (!score) continue;
    if (e.hay === ts.join(' ')) score += 10; if (e.top) score += 4;
    out.push({ e, score });
  }
  return out.sort((a, b) => b.score - a.score || a.e.label.length - b.e.label.length).slice(0, 8).map((x) => x.e);
}
const qEl = document.getElementById('q'), qRes = document.getElementById('qres');
function renderSearch() {
  const v = qEl.value.trim(); QHITS = v ? searchHits(v) : []; if (QSEL >= QHITS.length) QSEL = 0;
  qRes.hidden = !v;
  qRes.innerHTML = !v ? '' : QHITS.length ? QHITS.map((h, i) => `<button class="${i === QSEL ? 'sel' : ''}" data-hit="${i}"><span class="tic" style="--c:${TAB_COLOR[h.tab] || '#888'}">${ic(TABS[h.tab][0])}</span><div class="qt"><b>${esc(h.label)}</b><span>${esc(h.path)}</span></div></button>`).join('') : '<div class="qnone">Nada encontrado. Tente outra palavra, como "microfone" ou "atalho".</div>';
}
function closeSearch(clear) { if (clear) qEl.value = ''; QSEL = 0; QHITS = []; qRes.hidden = true; qRes.innerHTML = ''; }
function openHit(h) {
  if (!h) return; closeSearch(true); qEl.blur();
  if (h.sec) OPEN.add(h.tab + ':' + h.sec);
  FLASH = h.top ? null : { tab: h.tab, key: h.key, at: Date.now() };
  go(h.tab); showFlash(true);
}
// destaca (e mostra) o item que a busca abriu; se a tela redesenhar nesse meio tempo, o destaque continua de onde estava
function showFlash(scroll) {
  if (!FLASH) return; const age = Date.now() - FLASH.at;
  if (FLASH.tab !== tab || age > 2000) { FLASH = null; return; }
  const el = [...view.querySelectorAll(IDX_SEL)].find((x) => { const i = idxInfo(x); return i && nrm(i.label) === FLASH.key; }); if (!el) return;
  for (let d = el.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) d.open = true;
  const tgt = el.tagName === 'SUMMARY' ? el.parentElement : el;
  tgt.classList.add('flash'); tgt.style.animationDelay = -age + 'ms';
  if (scroll) tgt.scrollIntoView({ block: 'center' });
}

function decorateHeader() {
  if (tab === 'home') return; const h = view.querySelector('h1'); if (!h || h.dataset.dec) return; h.dataset.dec = 1;
  const wrap = document.createElement('div'); wrap.className = 'phead';
  wrap.innerHTML = `<span class="pic" style="--c:${TAB_COLOR[tab] || '#888'}">${ic(TABS[tab][0])}</span><div class="pht"></div>`;
  h.replaceWith(wrap); wrap.querySelector('.pht').appendChild(h);
  const lead = view.querySelector('.lead'); if (lead && lead.previousElementSibling === wrap) wrap.querySelector('.pht').appendChild(lead);
  else { const s = document.createElement('div'); s.className = 'lead'; s.textContent = TAB_SUB[tab] || ''; wrap.querySelector('.pht').appendChild(s); }
  // telas que ficam dentro de Fun\u00e7\u00f5es ou de Ajustes ganham um "voltar"
  if (PARENT[tab]) { const b = document.createElement('button'); b.className = 'back'; b.dataset.tab = PARENT[tab]; b.innerHTML = ic('back') + esc(tabName(PARENT[tab])); view.prepend(b); }
}
function render(keepScroll) {
  if (!S) return;
  renderNav();
  const main = document.querySelector('.main'); const sc = main.scrollTop;
  const ae = document.activeElement; const keep = ae && ae.dataset && (ae.dataset.key || ae.dataset.setchange) ? { k: ae.dataset.key, s: ae.dataset.setchange, v: ae.value, a: ae.selectionStart } : null; // campo sendo digitado continua com o texto e o cursor
  view.className = 'v-' + tab;
  if (tab !== 'chat') {
    view.innerHTML = VIEWS[tab]();
    decorateHeader();
  }
  syncMausbotHost();
  if (keepScroll) { main.scrollTop = sc; view.style.animation = 'none'; } else { main.scrollTop = 0; view.style.animation = ''; }
  if (keep) { const el = view.querySelector(keep.k ? `[data-key="${keep.k}"]` : `[data-setchange="${keep.s}"]`); if (el) { el.value = keep.v; el.focus(); try { el.setSelectionRange(keep.a, keep.a); } catch { /* */ } } }
  const m = document.getElementById('msgs'); if (m) m.scrollTop = m.scrollHeight;
  const jvEl = document.getElementById('jvVideo'); if (jvEl && JVCAM && jvEl.srcObject !== JVCAM) { jvEl.srcObject = JVCAM; jvEl.play().catch(() => {}); }
  if (window.COOLICONS && COOLICONS.upgrade) COOLICONS.upgrade(document.body);
  showFlash(false);
}
// redesenha sem perder a rolagem; se a pessoa est\u00e1 arrastando um controle, espera ela soltar
function softRender() { if (interacting) pending = true; else render(true); }
async function refreshBrain() { [KEYS, CLOUD] = await Promise.all([api.aiKeys(), api.aiCloud()]); const p = S.settings.ai.provider; if (p && p !== 'ollama' && KEYS[p] && !CMODELS[p]) CMODELS[p] = await api.aiModels(p); if (tab === 'brain') render(true); }
function go(t) { if (t === 'look') t = 'kobi'; if (t === 'upd' || t === 'conta' || t === 'suporte') t = 'home'; if (typeof t === 'string' && t.startsWith('widgets')) { const sub = t.split(':')[1]; if (sub && window.PW) PW.sub = sub; t = 'widgets'; } if (!VIEWS[t]) t = 'home'; if (tab === 'vision' && t !== 'vision') { stopVisionStreams(); } tab = t; if (t !== 'routines') RT = null; render(false); if (t === 'brain') refreshBrain(); if (t === 'vision') loadVision(); if (t === 'voice') api.ttsStatus().then((x) => { TTS = x; if (tab === 'voice') render(true); }); if (t === 'home') { api.xp().then((x) => { XP = x; if (tab === 'home' && WIDE.matches) softRender(); else renderNav(); }); wideTick(); } if (t === 'brain' || t === 'home' || t === 'chat') refreshAI(); if (t === 'phone' && S.settings.phone.enabled) refreshPhone(); if (t === 'voice') loadVoices(); }
async function refreshAI() { AI = await api.aiStatus(); if (['brain', 'home', 'chat'].includes(tab)) render(true); }
async function refreshPhone() { PH = await api.phoneInfo(); if (tab === 'phone') render(true); }
function loadVoices() { VOICES = KVoice.voices().map((v) => ({ name: v.name, lang: v.lang })); if (!VOICES.length) speechSynthesis.onvoiceschanged = () => { VOICES = KVoice.voices().map((v) => ({ name: v.name, lang: v.lang })); if (tab === 'voice') render(true); }; }

/* ---------- conversa ---------- */
async function sendChat(text) {
  text = String(text || '').trim(); if (!text) return;
  if (tab !== 'chat') go('chat');
  if (api.ombSend) {
    const r = await api.ombSend(text);
    if (r && r.ok) { toast('Enviado para a Furana no OpenMausBot'); return; }
  }
  CHAT.push({ role: 'user', text }); chatBusy = true; render(true);
  const r = await api.aiChat(text, 'panel'); chatBusy = false;
  CHAT = await api.getChat(); render(true);
  if (S.settings.voice.tts && S.settings.voice.ttsAlways) KVoice.speak(r.text, S.settings.voice);
}

/* ---------- eventos ---------- */
// barra fina e botões da barra de cima (versão, avatar): trocam de tela
for (const el of [document.querySelector('.rail'), document.getElementById('chips')]) el.addEventListener('click', async (e) => {
  if (e.target.closest('[data-act="togglepaneltheme"]')) {
    const next = panelTheme() === 'light' ? 'dark' : 'light';
    await setS('panelTheme', next);
    applyPanelTheme(next);
    render(true);
    return;
  }
  if (e.target.closest('[data-act="ativaremail"]')) { api.licenseOpen(); return; }
  const b = e.target.closest('[data-tab]'); if (b) go(b.dataset.tab);
});
view.addEventListener('click', async (e) => {
  if (VOZOPEN && e.target.classList && e.target.classList.contains('vozmodal')) { VOZOPEN = false; return render(true); } // clicou fora do balão: fecha
  const lnk = e.target.closest('a[data-ext]'); if (lnk) { e.preventDefault(); api.openExternal(lnk.dataset.ext); return; }
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.tab) return go(d.tab);
  if (await frClick(d)) return;
  if (d.napp) { const cur = (S.settings.notchCfg.notifs || {}).apps || []; const L = cur.includes(d.napp) ? cur.filter((x) => x !== d.napp) : cur.concat(d.napp); await setS('notchCfg.notifs', { ...(S.settings.notchCfg.notifs || {}), apps: L }); return render(true); }
  if (d.memstar) { await api.action('memory.star', { id: d.memstar }); return; }
  if (d.memdel) { if (PMEMSEL === d.memdel) PMEMSEL = ''; await api.action('memory.remove', { id: d.memdel }); return; }
  if (d.cmddel) { const all = { ...(S.settings.cmdCache || {}) }; delete all[d.cmddel]; await api.action('settings', { cmdCache: null }); await api.action('settings', { cmdCache: all }); toast('Esqueci esse pedido'); return; }
  if (d.ldel) { await setS('learned', (S.settings.learned || []).filter((x) => x.id !== d.ldel)); toast('Esqueci esse atalho'); return; }
  if (d.lrec) { learnRecOpen(d.lrec); return; }
  if (d.lrecgo) { learnRecGo(); return; }
  if (d.lrecx) { learnRecClose(); return; }
  if (d.ltest) { const x = (S.settings.learned || []).find((y) => y.id === d.ltest); if (x) { const ok = await api.learnOpen(x.target); toast(ok ? 'Abrindo ' + x.name : 'Não consegui abrir: confira o caminho ou o site'); } return; }
  if (d.navfn) { let L = (S.settings.notchCfg.navOff || []).slice(); L = L.includes(d.navfn) ? L.filter((x) => x !== d.navfn) : L.concat(d.navfn); await setS('notchCfg.navOff', L); return render(true); }
  if (d.hcard) { const h = homeCfg(); let L = h.cards.slice(); if (L.includes(d.hcard)) L = L.filter((x) => x !== d.hcard); else { if (L.length >= 6) return toast('No máximo 6 cartões — desligue um antes'); L.push(d.hcard); } await setS('notchCfg.home.cards', L); return render(true); }
  if (d.ask) return sendChat(d.ask);
  if (d.fill) { const i = document.getElementById('cin'); if (i) { i.value = d.fill; i.focus(); i.style.height = 'auto'; i.style.height = Math.min(130, i.scrollHeight) + 'px'; } return; }
  if (d.act === 'grupo') { checarGrupo(); return; }
  if (d.act === 'evsetup') {
    if (EVBUSY) return;
    EVBUSY = true; render(true);
    let r = null; try { r = await api.evSetup(); } catch { r = null; }
    EVBUSY = false; KSTAT = null;
    if (r && r.ok) toast('Atalho garantido ativado! Agora funciona mesmo se outro app usar a mesma combinação.');
    else if (r && r.error === 'auth') toast('Autorização cancelada. Para ativar, aceite a senha do computador.');
    else toast('Não consegui ativar o modo garantido. Libere a permissão do teclado e tente de novo.');
    if (tab === 'keys') loadKStat();
    return render(true);
  }
  if (d.act === 'notchcenter') { await setS('notchCfg.offsetX', 0); await setS('notchCfg.offsetY', 0); toast('Entalho no centro, colado no topo'); return; }
  if (d.act === 'compat') { toast('Reiniciando o ' + name() + '…'); setTimeout(() => api.compatSet(!COMPAT), 600); return; }
  if (d.wm) { api.musicCmd(d.wm); setTimeout(wideTick, 700); return; } // controles do "Tocando agora" (tela larga)
  if (d.act === 'wtimer') { await api.action('timer.add', { minutes: 5, name: 'Timer' }); toast('Timer de 5 minutos começou ⏱'); return; }
  if (d.act && d.act.startsWith('hs')) return hsClick(d);
  if (d.hslink) { if (/^https?:\/\//i.test(d.hslink)) api.agentAct({ tipo: 'abrir', url: d.hslink }); return; }
  if (d.act === 'macvreload') { MACV = null; render(true); return; }
  if (d.exq) { EXQ = Number(d.exq) || 1; render(true); return; }
  if (d.act === 'extrabuy') { const x = ((CONTA && CONTA.extras) || []).find((y) => y.n === EXQ) || ((CONTA && CONTA.extras) || [])[0]; if (x) { api.licenseExtra(x.url); toast('Abrindo o pagamento. Use o mesmo e-mail da compra 💚'); setTimeout(loadConta, 90000); } return; }
  if (d.act === 'fotoperfil') { escolherFoto(); return; }
  if (d.act === 'fototira') { await setS('avatar', ''); render(true); return; }
  if (d.act === 'ativaremail2') { api.licenseOpen(); return; }
  if (d.act === 'wxedit') { WXEDIT = true; WXMSG = ''; const el = document.getElementById('wWx'); if (el) el.innerHTML = wWxHTML(); setTimeout(() => { const i = document.getElementById('wxcity'); if (i) i.focus(); }, 30); return; }
  if (d.act === 'wxcitynao') { WXEDIT = false; const el = document.getElementById('wWx'); if (el) el.innerHTML = wWxHTML(); return; }
  if (d.act === 'wxcityok') { await wxSetCity(); return; }
  if (d.act === 'pmemclose') { PMEMSEL = ''; render(true); return; }
  if (d.act === 'wawebtoggle') { const on = !S.settings.waWeb; S.settings.waWeb = on; WAW = await api.waWebOn(on); toast(on ? 'Escaneie o QR Code na janela do WhatsApp' : 'WhatsApp no Furana desligado'); render(true); return; }
  if (d.act === 'wawebshow') { api.waWebShow(); return; }
  if (d.sairpc) { SAIR = { k: d.sairpc, este: !!d.este }; render(true); return; }
  if (d.act === 'sairnao') { SAIR = null; render(true); return; }
  if (d.act === 'sairsim' && SAIR) {
    SAIR.enviando = true; render(true); const s = SAIR;
    const r = await api.contaSair(s.este ? undefined : s.k).catch(() => null);
    if (r && r.ok && s.este) { toast('PC removido. Agora é só ativar no outro computador com o mesmo e-mail.'); return; } // o app reinicia na tela de ativação
    SAIR = null;
    if (r && r.ok) { toast('Computador removido. A vaga está livre.'); CONTA = { ...CONTA, pcs: Math.max(0, (CONTA.pcs || 1) - 1), pcsList: (CONTA.pcsList || []).filter((p) => p.k !== s.k) }; render(true); return; }
    render(true); toast(r && r.error === 'offline' ? 'Sem internet agora. Tente de novo.' : r && r.error === 'wait' ? 'Muitas tentativas. Espere uns minutos.' : 'Não deu para remover agora. Fale com o suporte.'); return;
  }
  if (d.act === 'cancpede') { CANC = 'confirmar'; render(true); return; }
  if (d.act === 'cancnao') { CANC = null; render(true); return; }
  if (d.act === 'cancsim') {
    CANC = 'enviando'; render(true);
    const r = await api.contaCancelar().catch(() => null);
    if (r && r.ok) { CANC = null; CONTA = { ...(CONTA || {}), cancelou: true, ate: r.ate || (CONTA && CONTA.ate) }; toast(r.auto === false ? 'Pedido de cancelamento enviado. Nenhuma nova cobrança será feita.' : 'Assinatura cancelada. Nenhuma nova cobrança será feita.'); }
    else { CANC = 'confirmar'; toast('Não consegui cancelar agora. Tente de novo ou fale com o suporte.'); }
    render(true); return;
  }
  if (d.looksub) { LOOKSUB = d.looksub; return go(d.looksub === 'entalho' ? 'notch' : 'kobi'); }
  if (d.avlink) {
    // aviso que leva para uma parte do app (ex.: kobi:conta → Minha conta, na parte de revenda)
    if (d.avlink === 'kobi:conta') { go('conta'); setTimeout(() => { const el = document.getElementById('revenda'); if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('pulse'); } }, 250); return; }
    if (/^https:\/\//.test(d.avlink)) api.newsOpen(d.avlink); return;
  }
  if (d.act === 'suprefresh') { await loadSup(); return toast('Atualizado'); }
  if (d.act === 'supsend') {
    const ta = document.getElementById('supmsg'); const t = (ta && ta.value || '').trim(); if (!t) { SUPERR = SUPWHY.texto; return render(true); }
    SUPBUSY = true; SUPERR = ''; render(true);
    const r = await api.supSend(t).catch(() => ({ error: 'offline' })); SUPBUSY = false;
    if (r && r.msgs) { SUP = r; const el = document.getElementById('supmsg'); if (el) el.value = ''; render(true); const e2 = document.getElementById('supmsg'); if (e2) e2.value = ''; toast('Mensagem enviada! A equipe responde por aqui.'); }
    else { SUPERR = SUPWHY[r && r.error] || 'Não deu para enviar. Tente de novo.'; render(true); }
    return;
  }
  if (d.mood) { previewMood = d.mood; document.getElementById('pvKobi').innerHTML = kobi(200, previewMood, 'pv' + Math.random().toString(36).slice(2, 5)); view.querySelectorAll('[data-mood]').forEach((x) => x.classList.toggle('on', x === b)); api.kobiMood(d.mood); return; }
  if (d.kset) { const [k, v] = d.kset.split('|'); await setS('kobi.' + k, v); return render(true); }
  if (d.body) { const [a, c] = d.body.split('|'); localSet('kobi.body', a); localSet('kobi.body2', c); api.action('settings', { kobi: { body: a, body2: c } }); return render(true); }
  if (d.set === 'voice.chime' && d.v === 'false') { await setS('voice.chime', false); return render(true); }
  if (d.set === 'voice.enterAnim' || d.set === 'voice.listenAnim') { const v = S.settings.voice || {}; try { api.notchCmd('animPreview', { enter: d.set === 'voice.enterAnim' ? d.v : v.enterAnim || 'padrao', listen: d.set === 'voice.listenAnim' ? d.v : v.listenAnim || 'padrao', color: v.listenColor || 'azul' }); } catch { /* */ } }
  if (d.set === 'voice.chimeStyle') { tocarSomChamado(d.v); if (S.settings.voice && S.settings.voice.chime === false) await setS('voice.chime', true); }
  if (d.set) { await setS(d.set, d.v); if (d.set === 'panelTheme') applyPanelTheme(d.v); if (d.set === 'voice.stt') STTW = undefined; if (d.set === 'ai.provider') await syncOmbBrain(); return render(true); } // (trocou o serviço de voz ou provedor: confere de novo)
  if (d.model) { await setS('ai.model', d.model); toast('Cérebro trocado'); return render(true); }
  if (d.pull) { pullingModel = d.pull; await setS('ai.model', d.pull); api.aiPull(d.pull); AI.pull = { busy: true, status: 'Começando…', pct: 0 }; return render(true); }
  if (d.cap) { capturing = d.cap; return render(true); }
  if (d.capoff) { if (d.capoff === 'frontKey') await api.setHotkey(''); else await setS(d.capoff, ''); toast('Atalho desativado'); return render(true); }
  if (d.widgets) return api.openWidgets(d.widgets);
  if (d.gadd) return api.gcalAdd(d.gadd);
  if (d.whtest !== undefined) { await setS('integr.webhooks', readHooks()); return intTest('wh' + d.whtest, 'webhook', Number(d.whtest)); }
  if (d.whdel !== undefined) { const L = readHooks(); L.splice(Number(d.whdel), 1); INTS = {}; await setS('integr.webhooks', L); return render(true); }
  if (d.kcadd) { const L = kcList(); L.push({ say: '', keys: '' }); await kcSave(L); return render(true); }
  if (d.kcreply !== undefined) { const L = kcList(); const x = L[Number(d.kcreply)]; if (x) { if (x.reply) delete x.reply; else x.reply = true; await kcSave(L); toast(x.reply ? 'Ele vai responder e apertar o atalho quando começar a falar' : 'Agora só aperta o atalho'); } return render(true); }
  if (d.kcedit !== undefined) { const i = Number(d.kcedit); KCREC = -1; KCEDIT = KCEDIT === i ? -1 : i; render(true); if (KCEDIT === i) { const el = view.querySelector(`[data-kckeys="${i}"]`); if (el) { el.focus(); el.select(); } } return; }
  if (d.kcdel !== undefined) { const L = kcList(); L.splice(Number(d.kcdel), 1); KCREC = -1; await kcSave(L); return render(true); }
  if (d.kcrec !== undefined) { const i = Number(d.kcrec); clearTimeout(KCSEQT); KCREC = KCREC === i ? -1 : i; KCKEYS = []; KCSEQ = []; KCDOWN = new Set(); return render(true); }
  if (d.kctest !== undefined) { const x = kcList()[Number(d.kctest)]; if (!x || !x.keys) return toast('Escolha o atalho primeiro'); const ok = await api.keysPress(x.keys, x.gap); toast(ok ? 'Apertei ' + x.keys.replace(/\+/g, ' + ') : 'Não consegui apertar esse atalho'); return; }
  if (d.kcwake) { await setS('voice.wake', true); toast(`Agora é só dizer "Ei, ${name()}"!`); return render(true); }
  if (d.ext) return api.openExternal(d.ext);
  if (d.pv) { await setS('voice.premiumVoice', d.pv); toast('Voz premium escolhida'); return render(true); }
  if (d.elv) { await setS('voice.premiumVoice', d.elv); await setS('voice.premiumProvider', 'elevenlabs'); await setS('voice.premium', true); await setS('voice.tts', true); toast('Voz da ElevenLabs escolhida'); render(true); KVoice.speak(`Oi! Agora eu falo assim. Gostou da minha voz nova?`, { ...S.settings.voice, premium: true }); return; }
  if (d.vhear) { voiceHear(d.vhear); return; }
  if (d.vcfg !== undefined) { VCFG = VCFG === d.vcfg ? '' : d.vcfg; return render(true); }
  if (d.vozbuy) {
    if (!VOZACEITE) return toast('Marque que entende que os créditos são consumidos conforme o uso.');
    VOZBUY = d.vozbuy; render(true);
    const r = await api.vozComprar(d.vozbuy).catch(() => null); VOZBUY = '';
    if (r && r.ok) { if (VOZ) VOZ.esperando = true; toast('Abrimos o pagamento no navegador. Quando cair, a voz liga sozinha.'); }
    else toast(r && r.error === 'licenca' ? 'Ative o Furana com o e-mail da compra primeiro.' : 'Não deu para abrir o pagamento agora. Tente de novo.');
    return render(true);
  }
  if (d.jpre) { const p = (JPRESETS.find((x) => x[0] === d.jpre) || [])[2]; if (p) { await setS('voice.jSarc', p[0]); await setS('voice.jHumor', p[1]); await setS('voice.jInten', p[2]); toast('Jeito do Furana ajustado'); } return render(true); }
  if (d.vstyle) { const [id, s] = d.vstyle.split('|'); await setS('voice.style', s); render(true); KVoice.speak(`Oi! Eu sou o ${name()}. Esta é a minha voz.`, { ...S.settings.voice, premium: false, neural: id }); return; }
  if (d.vsel) { await voiceSelect(d.vsel); return; }
  if (d.neural !== undefined) { await setS('voice.neural', d.neural); if (d.neural) { await setS('voice.tts', true); KVoice.speak(`Oi! Agora eu falo assim. Gostou da minha voz nova?`, { ...S.settings.voice }); } return render(true); }
  if (d.ttsget) { api.ttsInstall(d.ttsget); TTS.job = { busy: true, status: 'Começando…', pct: 0 }; return render(true); }
  if (d.alday !== undefined) { b.classList.toggle('on'); return; }
  if (d.alarmdel) { await api.action('alarm.remove', { id: d.alarmdel }); return; }
  if (d.alarmon) { await api.action('alarm.toggle', { id: d.alarmon }); return; }
  if (d.alarmtest) { await api.action('alarm.test', { id: d.alarmtest }); toast('Alarme tocando — veja no entalho 🔔'); return; }
  if (d.snrm) { await api.action('snippet.remove', { id: d.snrm }); return; }
  if (d.ntrm) { await api.action('note.remove', { id: d.ntrm }); return; }
  if (d.rtrun) { const t = await api.runRoutine(d.rtrun); return toast(t.slice(0, 80)); }
  if (d.rtdel) { RT.splice(Number(d.rtdel), 1); return render(true); }
  if (d.stadd) { RT[Number(d.stadd)].steps.push({ t: 'open', target: '' }); return render(true); }
  if (d.stpick) { const [ri, si, kind] = d.stpick.split('|'); const p = await api.learnPick(kind === 'folder'); if (p) { RT[Number(ri)].steps[Number(si)].target = p; render(true); toast('Escolhido: ' + p.split(/[\\/]/).pop() + ' (lembre de Salvar)'); } return; }
  if (d.strm) { const [ri, si] = d.strm.split('|').map(Number); RT[ri].steps.splice(si, 1); return render(true); }
  if (d.mcp) return mcpClick(d);
  switch (d.act) {
    case 'agload': toast('Atualizando o Antigravity…'); await loadAG(true); toast(AG && AG.ok ? 'Antigravity conectado ✓' : 'Atualizei. Confira o estado acima.'); break;
    case 'aglogin': { const ok = await api.agLogin(); toast(ok ? 'Abri o terminal: entre na sua conta Google por lá e volte.' : 'Não achei um terminal. Abra o terminal e rode: agy'); break; }
    case 'aginstall': { const r = await api.agInstall(); toast(r && r.ok ? 'Instalando o Antigravity… isso pode levar um minuto.' : ((r && r.error) || 'Não deu para instalar agora.')); setTimeout(() => loadAG(true), 30000); break; }
    case 'agpick': { const p = await api.agPick(); if (p) { AG = null; await loadAG(true); toast('Pasta de trabalho: ' + p); } break; }
    case 'agusage': { if (AGBUSY) break; AGBUSY = 'usage'; AGUSAGE = null; render(true); AGUSAGE = await api.agUsage().catch(() => ({ ok: false, error: 'Não consegui ver a cota agora.' })); AGBUSY = ''; render(true); break; }
    case 'agstop': api.agStop(); toast('Parando o Antigravity…'); break;
    case 'agtest': {
      if (AGBUSY) break; const el = document.getElementById('agtestq'); AGQ = (el && el.value.trim()) || AGQ;
      AGBUSY = 'test'; AGTEST = null; render(true);
      const r = await api.agTest(AGQ, AG && AG.model).catch((e) => ({ ok: false, error: String((e && e.message) || e) }));
      AGTEST = r || { ok: false, error: 'Sem resposta do Antigravity.' }; AGBUSY = ''; render(true);
      toast(AGTEST.ok ? 'Antigravity respondeu ✓' : 'O Antigravity não conseguiu — veja o detalhe no cartão.');
      break;
    }
    case 'talk': api.kobiTalk(); toast(`Pode falar! O ${name()} está ouvindo no topo da tela.`); break;
    case 'dcload': await loadDC(true); toast(DC && DC.ready ? `Discord conectado como ${DC.tag} ✓` : 'Atualizei o estado do Discord. Veja o cartão.'); break;
    case 'dcsave': {
      const el = document.getElementById('dctok'); const k = el ? el.value.trim() : '';
      if (!k) { toast('Cole o token do bot primeiro'); break; }
      toast('Conectando ao Discord…');
      await api.dcSetToken(k); DCEDIT = false;
      const r = await api.dcConnect().catch((e) => ({ ok: false, error: String((e && e.message) || e) }));
      DC = await api.dcStatus().catch(() => null); if (DC) DCMASK = await api.dcHasToken().catch(() => DCMASK);
      render(true);
      toast(r && r.ok ? `Discord conectado como ${(r.tag || (DC && DC.tag) || 'bot')} ✓` : ((r && r.error) || (DC && DC.error) || 'Não consegui conectar no Discord.'));
      break;
    }
    case 'dcconnect': {
      toast('Conectando ao Discord…');
      const r = await api.dcConnect().catch((e) => ({ ok: false, error: String((e && e.message) || e) }));
      DC = await api.dcStatus().catch(() => DC); render(true);
      toast(r && r.ok ? 'Discord conectado ✓' : ((r && r.error) || 'Não consegui conectar.'));
      break;
    }
    case 'dcdisconnect': { await api.dcDisconnect(); DC = await api.dcStatus().catch(() => DC); render(true); toast('Discord desconectado'); break; }
    case 'dctest': {
      const el = document.getElementById('dctok'); const k = el ? el.value.trim() : '';
      const r = await api.dcTest(k).catch((e) => ({ ok: false, error: String((e && e.message) || e) }));
      toast(r && r.ok ? `Token válido: ${r.tag} ✓` : ((r && r.error) || 'Token inválido.'));
      break;
    }
    case 'dcinvite': {
      const u = await api.dcInvite().catch(() => '');
      if (!u) { toast('Salve o token do bot primeiro para eu gerar o link de convite.'); break; }
      const ok = await api.dcOpen(u).catch(() => false);
      toast(ok ? 'Abrindo o Discord para você adicionar o bot…' : 'Não consegui abrir o navegador agora.');
      break;
    }
    case 'dcportal': { const ok = await api.dcOpen('https://discord.com/developers/applications').catch(() => false); toast(ok ? 'Abrindo o Portal do Discord…' : 'Não consegui abrir o navegador agora.'); break; }
    case 'dcedit': DCEDIT = true; render(true); break;
    case 'dctile': { DCOPEN = !DCOPEN; MOBOPEN = false; TGOPEN = false; MAILF = false; MCPF = null; render(true); if (DCOPEN) setTimeout(() => { const h = document.getElementById('dcsec'); if (h) h.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60); break; }
    case 'tgtile': { TGOPEN = !TGOPEN; MOBOPEN = false; DCOPEN = false; MAILF = false; MCPF = null; render(true); if (TGOPEN) setTimeout(() => { const h = document.getElementById('tgsec'); if (h) h.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60); break; }
    case 'mobtile': { MOBOPEN = !MOBOPEN; DCOPEN = false; TGOPEN = false; MAILF = false; MCPF = null; if (MOBOPEN) loadMob(true); render(true); if (MOBOPEN) setTimeout(() => { const h = document.getElementById('mobsec'); if (h) h.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60); break; }
    case 'mobload': { await loadMob(true); break; }
    case 'mobstart': { toast('Ativando servidor App Mobile…'); MOB = await api.mobStart().catch(() => MOB); render(true); toast(MOB && MOB.running ? `App Mobile ativo · código ${MOB.code || ''} ✅` : 'Não consegui ligar o servidor App Mobile'); break; }
    case 'mobstop': { MOB = await api.mobStop().catch(() => MOB); render(true); toast('Servidor App Mobile desligado'); break; }
    case 'mobgencode': { MOB = await api.mobGenCode().catch(() => MOB); render(true); toast(MOB && MOB.code ? `Novo código gerado: ${MOB.code} 🔑` : 'Não consegui gerar código'); break; }
    case 'mobtunnelon': { MOB = await api.mobTunnel(true).catch(() => MOB); render(true); toast('Túnel Cloudflare ativado (acesso fora de casa) 🌐'); break; }
    case 'mobtunneloff': { MOB = await api.mobTunnel(false).catch(() => MOB); render(true); toast('Túnel Cloudflare desligado (só Wi-Fi local)'); break; }
    case 'mobrevoke': { MOB = await api.mobRevoke(d.id || '').catch(() => MOB); render(true); toast(d.id === '*' ? 'Todos os dispositivos revogados' : 'Dispositivo revogado ✓'); break; }
    case 'mobcopy': { if (d.text) { api.copyClip(d.text); toast('Copiado ✓'); } break; }
    case 'mobopenapk': { const r = await api.mobOpenApk().catch(() => ({ ok: false })); toast(r && r.ok ? 'Pasta do APK aberta 📦' : 'APK não encontrado ainda.'); break; }
    case 'elkeysave': { const i = document.getElementById('elkey'); const k = i ? i.value.trim() : ''; if (!k) { toast('Cole a API key primeiro'); break; } const prevProv = S.settings.voice.premiumProvider; await api.elSetKey(k); ELKEY = undefined; await setS('voice.premiumProvider', 'elevenlabs'); await setS('voice.premium', true); await setS('voice.tts', true); if (!S.settings.voice.premiumVoice || prevProv !== 'elevenlabs') await setS('voice.premiumVoice', '21m00Tcm4TlvDq8ikWAM'); toast('API key salva ✅ Voz ElevenLabs ligada'); render(true); break; }
    case 'elkeydel': await api.elSetKey(''); ELKEY = undefined; ELVL = null; if (S.settings.voice.premiumProvider === 'elevenlabs') { await setS('voice.premium', false); await setS('voice.premiumProvider', ''); } toast('API key removida'); render(true); break;
    case 'ellist': ELVL = { busy: true }; render(true); ELVL = await api.elVoices(); render(true); break;
    case 'eltest': await KVoice.speak(`Oi! Eu sou o ${name()}, agora com a voz da ElevenLabs. Gostou de como eu falo?`, { ...S.settings.voice, premium: true, premiumProvider: 'elevenlabs', premiumVoice: S.settings.voice.premiumProvider === 'elevenlabs' && S.settings.voice.premiumVoice ? S.settings.voice.premiumVoice : '21m00Tcm4TlvDq8ikWAM' }); render(true); break;
    case 'eloff': await setS('voice.premium', false); await setS('voice.premiumProvider', ''); toast('Voz ElevenLabs desligada'); render(true); break;
    case 'csend': { const i = document.getElementById('cin'); const t = i.value; i.value = ''; i.style.height = 'auto'; sendChat(t); break; }
    case 'copymsg': { const m = CHAT.slice(-60)[Number(d.idx)]; if (m && m.text) { api.copyClip(m.text); toast('Copiado para a área de transferência ✓'); } break; }
    case 'copycode': { if (d.code) { api.copyClip(d.code); toast('Código copiado ✓'); } break; }
    case 'speakmsg': { const m = CHAT.slice(-60)[Number(d.idx)]; if (m && m.text) KVoice.speak(m.text, S.settings.voice); break; }
    case 'reset': api.aiReset(); CHAT = []; render(true); break;
    case 'autosetup': AUTOSET = 'Começando…'; api.aiAutoSetup(); render(true); break;
    case 'install': api.aiInstall(); AI.install = { busy: true, status: 'Começando…', pct: 0 }; render(true); break;
    case 'teach': teach(); break;
    case 'teachjv': teach('Furana'); break;
    case 'vprec': vpRecord(); break;
    case 'vpopen': VPREC.open = true; vpRecord(); break;
    case 'vpmore': VPREC.open = true; vpRecord(true); break;
    case 'namesave': { const i = document.getElementById('nameInp') || document.getElementById('nameInp2'); const v = String((i && i.value) || '').trim().slice(0, 20); if (!v) { toast('Digite um nome.'); break; } await setS('notchName', v); render(true); toast(`Pronto! Agora chame: "Ei, ${v}". Grave o chamado pra ele te reconhecer melhor.`); break; }
    case 'vpgo': { const i = document.getElementById('nameInp') || document.getElementById('nameInp2'); const v = String((i && i.value) || '').trim().slice(0, 20); if (v && v !== name()) await setS('notchName', v); go('voice'); VPREC.open = true; setTimeout(() => { const el = document.querySelector('[data-act=vprec]'); if (el) el.scrollIntoView({ block: 'center' }); vpRecord(); }, 300); break; }
    case 'vpclose': VPREC.open = false; VPREC.phase = 'idle'; render(true); break;
    case 'vpclear': await setS('voice.voiceprints', null); VPREC.phase = 'idle'; render(true); toast('Gravações apagadas.'); break;
    case 'jvteachopen': JVTEACH = !JVTEACH; render(true); break;
    case 'unteachjv': await setS('voice.jarvisHeard', []); Object.assign(TEACH, { phase: 'idle', samples: [], msg: '' }); render(true); break;
    case 'unvarjv': { const l = [...(S.settings.voice.jarvisHeard || [])]; l.splice(Number(d.i), 1); await setS('voice.jarvisHeard', l); render(true); break; }
    case 'mordomo': if (TTS && TTS.voices && TTS.voices.faber && TTS.voices.faber.ready) applyMordomo(); else { MORDOMO_WAIT = true; api.ttsInstall('faber'); TTS = TTS || { voices: {}, job: {} }; TTS.job = { busy: true, status: 'Baixando a voz…', pct: 0 }; render(true); } break;
    case 'unteach': await setS('voice.wakeVariants', []); Object.assign(TEACH, { phase: 'idle', samples: [], msg: '' }); render(true); break;
    case 'unvar': { const l = [...(S.settings.voice.wakeVariants || [])]; l.splice(Number(d.i), 1); await setS('voice.wakeVariants', l); render(true); break; }
    case 'mictest': micTest(); break;
    case 'waketest': wakeTest(); break;
    case 'vocabclear': { await api.sttVocab('clear'); localSet('voice.vocab', {}); toast('Vocabulário apagado'); render(true); break; }
    case 'speaktest': KVoice.speak(`Oi! Eu sou o ${name()}. Como posso te ajudar hoje?`, S.settings.voice); break;
    case 'pkeysave': { const i = document.getElementById('pkey'); const k = i ? i.value.trim() : ''; if (!k) { toast('Cole a chave primeiro'); break; } await api.premiumSetKey(k); PKEY = undefined; toast('Chave salva ✅'); render(true); break; }
    case 'pkeydel': await api.premiumSetKey(''); PKEY = undefined; toast('Chave removida'); render(true); break;
    case 'pvoicesave': { const i = document.getElementById('pvoice'); await setS('voice.premiumVoice', i ? i.value.trim() : ''); toast('Voz salva'); render(true); break; }
    case 'pvlist': PVL = { busy: true }; render(true); PVL = await api.premiumVoices(); render(true); break;
    case 'ptest': await KVoice.speak(`Oi! Eu sou o ${name()}, agora com a voz premium. Gostou de como eu falo?`, { ...S.settings.voice, premium: true }); PLOG = null; render(true); break;
    case 'plog': PLOG = null; render(true); break;
    case 'pcache': await api.premiumClearCache(); toast('Cache da voz premium apagado'); break;
    case 'rtadd': RT.push({ id: 'r' + Date.now().toString(36), name: 'Nova rotina', phrase: 'nova rotina', steps: [{ t: 'say', text: 'Rotina iniciada!' }] }); render(true); break;
    case 'rtsave': await api.saveRoutines(RT); toast('Rotinas salvas ✅'); break;
    case 'vozrefresh': vozLoad(); render(true); break;
    case 'jvlock': tab = 'voice'; VOZOPEN = true; if (!VOZ || !VOZ.ok) vozLoad(); render(true); toast('O entalho Furana vem junto com a voz do Furana'); break;
    case 'vozver': VOZOPEN = true; if (!VOZ || !VOZ.ok) vozLoad(); render(true); break; // abre o balão de créditos por cima
    case 'vozfechar': VOZOPEN = false; render(true); break;
    case 'mailon': { const u = document.getElementById('muser').value.trim(), p = document.getElementById('mpass').value; toast('Conectando no e-mail…'); const r = await api.mailConnect({ user: u, pass: p }); toast(r.ok ? `✅ E-mail conectado · ${r.unseen || 0} não lido(s)` : r.error); render(true); break; }
    case 'mailoff': { await api.mailDisconnect(); toast('E-mail desconectado'); render(true); break; }
    case 'mailtile': { MAILF = !MAILF; MCPF = null; render(true); if (MAILF) setTimeout(() => { const h = document.getElementById('mailsec'); if (h) h.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60); break; }
    case 'whadd': { const L = readHooks(); L.push({ name: '', url: '' }); await setS('integr.webhooks', L); render(true); break; }
    case 'whsave': { const L = readHooks().filter((h) => h.name || h.url); await setS('integr.webhooks', L); toast('Webhooks salvos ✅'); render(true); break; }
    case 'tdsave': { await setS('integr.todoist', { token: document.getElementById('tdtok').value.trim() }); intTest('todoist', 'todoist'); break; }
    case 'tdoff': { await setS('integr.todoist', { token: '' }); delete INTS.todoist; render(true); break; }
    case 'hasave': { let u = document.getElementById('haurl').value.trim(); if (u && !/^https?:\/\//i.test(u)) u = 'http://' + u; await setS('integr.ha', { url: u, token: document.getElementById('hatok').value.trim() }); intTest('ha', 'ha'); break; }
    case 'slqr': { const c = (document.getElementById('slcode') || {}).value || ''; INTS.sl = { busy: true }; render(true); const r = await api.integrTest('slqr', c.trim()); if (r && r.ok) { SLQR = r.qr; delete INTS.sl; slStartPoll(); } else INTS.sl = r; render(true); break; }
    case 'slcancel': { slStopPoll(); SLQR = ''; delete INTS.sl; render(true); break; }
    case 'slsync': { intTest('sl', 'sltest'); break; }
    case 'sltog': { INTS.sl = { busy: true }; render(true); INTS.sl = await api.integrTest('sltoggle', d.id); render(true); break; }
    case 'slmain': { const s = (S.settings.integr || {}).smartlife || {}; await setS('integr.smartlife', { ...s, main: d.id }); toast('Luz principal escolhida 💡'); render(true); break; }
    case 'sloff': { slStopPoll(); SLQR = ''; await setS('integr.smartlife', {}); delete INTS.sl; render(true); break; }
    case 'haoff': { await setS('integr.ha', { url: '', token: '' }); delete INTS.ha; render(true); break; }
    case 'tgsave': { const t = document.getElementById('tgtok').value.trim(); const old = (S.settings.integr || {}).telegram || {}; await setS('integr.telegram', { token: t, chatId: t === old.token ? old.chatId || '' : '' }); intTest('telegram', 'telegram'); if (api.tgStart) { TGBOT = await api.tgStart().catch(() => null); const el = document.getElementById('tgBotSt'); if (el && TGBOT) el.textContent = TGBOT.ok ? `🟢 Bot @${TGBOT.username} ouvindo mensagens no Telegram` : (TGBOT.error ? `⚠️ ${TGBOT.error}` : ''); } render(true); break; }
    case 'tgoff': { await setS('integr.telegram', { token: '', chatId: '' }); if (api.tgStop) TGBOT = await api.tgStop().catch(() => null); delete INTS.telegram; render(true); break; }
    case 'tgbotcheck': { if (api.tgStatus) { let bs = await api.tgStatus().catch(() => null); if (bs && bs.hasToken && !bs.ok && api.tgStart) bs = await api.tgStart().catch(() => bs); TGBOT = bs; const el = document.getElementById('tgBotSt'); if (el && bs) el.textContent = bs.ok ? `🟢 Bot @${bs.username} ouvindo mensagens no Telegram` : (bs.error ? `⚠️ ${bs.error}` : 'Bot parado'); } render(true); break; }
    case 'gsync': { const u = document.getElementById('gics').value.trim(); await setS('gcal.ics', u); toast('Sincronizando…'); const r = await api.gcalSync(); toast(r.ok ? `✅ ${r.count} evento(s)${r.calendars > 1 ? ` de ${r.calendars} agendas` : ''}${r.failed ? ` · ${r.failed} link(s) não abriram` : ''}` : r.error); render(true); break; }
    case 'tasksapp': api.openTasks(); break;
    case 'searxinstall': { toast('Instalando SearXNG do GitHub…'); const r = await api.searxInstall(); toast(r && r.ok ? 'SearXNG instalado ✅' : ((r && r.error) || 'Falha ao instalar SearXNG')); await loadVision(); break; }
    case 'searxstart': { toast('Ligando SearXNG…'); const ok = await api.searxStart(); toast(ok ? 'SearXNG ativo ✅' : 'Não consegui ligar o SearXNG'); await loadVision(); break; }
    case 'searxstop': { await api.searxStop(); toast('SearXNG parado'); await loadVision(); break; }
    case 'searxtest': {
      const i = document.getElementById('sxq'); SXQ = (i && i.value.trim()) || SXQ;
      SXBUSY = true; render(true);
      const t0 = performance.now();
      const items = await api.searxSearch(SXQ, { max: 6 }).catch(() => []);
      SXRES = { ms: Math.round(performance.now() - t0), items: items || [] };
      SXBUSY = false; render(true); break;
    }
    case 'ocinit': {
      toast('Abrindo autorização do sistema…');
      try { await api.ocInitPortal(); toast('Tela e controle autorizados ✅'); } catch (err) { toast('Falha: ' + ((err && err.message) || err)); }
      await loadVision(); break;
    }
    case 'occap': {
      try { const cap = await api.ocCapture(); if (cap && cap.dataUrl) { OCFRAME = cap.dataUrl; render(true); } } catch (err) { toast('Erro ao capturar: ' + ((err && err.message) || err)); }
      break;
    }
    case 'oclive': {
      OCLIVE = !OCLIVE;
      if (OCLIVE) await api.ocLiveStart(1200); else await api.ocLiveStop();
      render(true); break;
    }
    case 'ocask': {
      const i = document.getElementById('ocq'); OCQ = (i && i.value.trim()) || OCQ;
      OCBUSY = true; OCRES = 'Analisando a tela…'; render(true);
      const r = await api.ocAnalyze(OCQ).catch((e) => ({ ok: false, error: e.message }));
      if (r && r.dataUrl) OCFRAME = r.dataUrl;
      OCRES = r && r.ok ? r.text : (r && r.error) || 'Não consegui analisar.';
      OCBUSY = false; render(true); break;
    }
    case 'ocrun': {
      const i = document.getElementById('ocq'); OCQ = (i && i.value.trim()) || OCQ;
      OCBUSY = true; OCRES = 'Executando controle em tempo real…'; OCLOG = []; render(true);
      const r = await api.ocRun(OCQ).catch((e) => ({ ok: false, text: e.message }));
      OCRES = (r && r.text) || 'Finalizado.';
      OCBUSY = false; OCAPPROVAL = null; await loadVision(); break;
    }
    case 'ocabort': { api.ocAbort(); OCBUSY = false; OCAPPROVAL = null; render(true); break; }
    case 'ocapprove': { await api.ocApprove(d.id, true); OCAPPROVAL = null; render(true); break; }
    case 'ocdeny': { await api.ocApprove(d.id, false); OCAPPROVAL = null; render(true); break; }
    case 'dddoctor': {
      if (!api.ddDoctor) break;
      DDBUSY = true; DDMETA = 'Rodando deskdive doctor --json…'; render(true);
      const r = await api.ddDoctor().catch((e) => ({ ok: false, error: e.message }));
      if (r && r.ok && r.doctor) {
        const okC = (r.doctor.checks || []).filter((c) => c.ok).length;
        const tot = (r.doctor.checks || []).length;
        DDMETA = `Doctor: ${okC}/${tot} checks OK · status=${r.doctor.status}`;
      } else DDMETA = (r && r.error) || 'Erro no doctor';
      DDBUSY = false; await loadVision(); break;
    }
    case 'ddcap': {
      if (!api.ddCapture) break;
      DDBUSY = true; DDMETA = 'Capturando tela com DeskDive (<6ms)…'; render(true);
      const cap = await api.ddCapture().catch((e) => ({ ok: false, error: e.message }));
      if (cap && cap.ok && cap.dataUrl) {
        DDFRAME = cap.dataUrl;
        DDMETA = `Captura DeskDive concluída em ${cap.ms} ms (incluindo spawn MCP)`;
      } else DDMETA = (cap && cap.error) || 'Falha na captura';
      DDBUSY = false; render(true); break;
    }
    case 'ddstart': { if (api.ddStart) { await api.ddStart(); toast('Sessão DeskDive iniciada ⚡'); await loadVision(); } break; }
    case 'ddstop': { if (api.ddStop) { await api.ddStop(); toast('Sessão DeskDive parada'); await loadVision(); } break; }
    case 'jvcam': { if (JVCAM) { stopJvCam(); render(true); } else { await startJvCam(); } break; }
    case 'jvservon': { JV = await api.jvStartServer(); render(true); break; }
    case 'jvservoff': { JV = await api.jvStopServer(); render(true); break; }
    case 'jvanalyze': {
      const i = document.getElementById('jvq'); JVQ = (i && i.value.trim()) || JVQ;
      JVBUSY = true; JVRES = 'Analisando imagem da webcam…'; render(true);
      let r;
      const vid = document.getElementById('jvVideo');
      if (JVCAM && vid && vid.videoWidth) {
        const cv = document.createElement('canvas'); cv.width = vid.videoWidth; cv.height = vid.videoHeight;
        cv.getContext('2d').drawImage(vid, 0, 0, cv.width, cv.height);
        r = await api.jvAnalyzeDataUrl(cv.toDataURL('image/jpeg', 0.84), JVQ).catch((e) => ({ ok: false, error: e.message }));
        if (r && r.ok) r.text = r.description;
      } else {
        r = await api.jvAnalyze(JVQ).catch((e) => ({ ok: false, error: e.message }));
      }
      JVRES = r && r.ok ? (r.text || r.description) : (r && r.error) || 'Não consegui analisar a webcam.';
      JVBUSY = false; render(true); break;
    }
    case 'savekey': saveKey(d.p); break;
    case 'changekey': changingKey = d.p || S.settings.ai.provider; render(true); setTimeout(() => { const i = document.getElementById('apikey-' + changingKey); if (i) i.focus(); }, 30); break;
    case 'brainmode': {
      const v = d.v, a = S.settings.ai;
      if (v !== 'local' && AUTOSET && !/^(ok|erro):/.test(AUTOSET)) AUTOSET = null; // saiu do "No meu PC" no meio da instalação: a tela não fica presa nela
      b.classList.add('on'); [...document.querySelectorAll('.bmode')].forEach((x) => { if (x !== b) x.classList.remove('on'); }); // marca na hora, mesmo se salvar demorar
      if (v === 'auto') {
        const best = ['gemini', 'groq'].find((x) => KEYS[x]) || 'groq';
        const patch = { autoFree: true };
        if (!['groq', 'gemini'].includes(a.provider) || !KEYS[a.provider]) {
          patch.provider = best;
          if (KEYS[best]) {
            CMODELS[best] = CMODELS[best] || await api.aiModels(best);
            const L = CMODELS[best];
            if (L && L.ok && L.models && L.models.length) {
              patch.cloudModel = (best === 'gemini'
                ? (L.models.find((x) => /neon|hydrogen|pro/i.test(x.id) && !/image|lite/i.test(x.id)) || L.models[0])
                : (L.models.find((x) => /gpt-oss-120b|llama-3\.3-70b/i.test(x.id)) || L.models[0])).id;
            }
          }
        }
        Object.assign(S.settings.ai, patch);
        await api.action('settings', { ai: patch });
      }
      else if (v === 'pick') {
        const patch = { autoFree: false };
        if ((a.provider || 'ollama') === 'ollama') patch.provider = ['venice', 'claude', 'openai', 'gemini', 'groq'].find((x) => KEYS[x]) || 'venice';
        Object.assign(S.settings.ai, patch);
        await api.action('settings', { ai: patch });
      }
      else {
        const patch = { perf: false, ai: { autoFree: false, provider: 'ollama' } };
        S.settings.perf = false;
        S.settings.ai.autoFree = false;
        S.settings.ai.provider = 'ollama';
        await api.action('settings', patch);
        const ai0 = AI || {}; const ok0 = ai0.running && (ai0.models || []).length; if (!ok0 && !AUTOSET) { AUTOSET = 'Começando…'; api.aiAutoSetup(); }
      }
      TEST.res = null;
      const sr = await syncOmbBrain();
      if (sr && sr.ok) {
        const ms = sr.apiTest && sr.apiTest.ms ? ` (${sr.apiTest.ms} ms, ${(sr.apiTest.models || []).length} modelos)` : '';
        toast(sr.engine === 'venice' ? `🎭 API Venice AI validada${ms}! Todos os agentes configurados.` : sr.engine === 'gemini' ? `⚡ API Gemini validada${ms}! Agentes otimizados por tarefa (low/medium).` : sr.engine === 'groq' ? `⚡ Fallback Groq ativo${ms}! Agentes otimizados no Groq.` : '🧠 Agentes do MausBot voltaram para os modelos locais.');
      } else if (sr && sr.needKey) {
        toast('IA rápida ativa! Conecte sua chave da API para testar e otimizar os agentes.');
      } else if (sr && sr.error) {
        toast('Erro ao testar API: ' + sr.error);
      }
      render(true); break;
    }
    case 'ombtestgem': {
      toast('🧪 Testando API conectada e listando modelos disponíveis…');
      const rep = await testGeminiFromPanel();
      if (rep && rep.ok) toast(`✓ API ${rep.provider === 'venice' ? 'Venice AI' : rep.provider === 'groq' ? 'Groq' : 'Gemini'} OK (${rep.ms} ms) · ${(rep.models || []).length} modelos encontrados!`);
      else toast((rep && rep.error) || 'Não consegui testar a API agora.');
      render(true); break;
    }
    case 'reposrefresh': {
      await loadReposStatus();
      toast('Status dos 5 repositórios atualizado ✅');
      break;
    }
    case 'ombsync': {
      toast('🧪 Testando API e otimizando modelos por agente…');
      const sr = await syncOmbBrain();
      toast(sr && sr.ok ? (sr.engine === 'venice' ? `🎭 API OK! ${sr.totalBots} agentes distribuídos na Venice AI.` : sr.engine === 'gemini' ? `⚡ API OK! ${sr.totalBots} agentes distribuídos no Gemini (low/medium).` : sr.engine === 'groq' ? `⚡ API OK! ${sr.totalBots} agentes distribuídos no Groq.` : '🧠 Agentes no Ollama local!') : (sr && sr.error) || 'Não consegui sincronizar agora.');
      break;
    }
    case 'ombfast': {
      const patch = { autoFree: true };
      if (KEYS.gemini) patch.provider = 'gemini';
      Object.assign(S.settings.ai, patch);
      await api.action('settings', { ai: patch });
      toast('🧪 Testando API do Gemini e listando todas as IAs…');
      const sr = await syncOmbBrain({ fastApi: true });
      if (sr && sr.ok) toast(`⚡ API Gemini OK (${(sr.apiTest && sr.apiTest.ms) || 0} ms)! ${(sr.apiTest && sr.apiTest.models && sr.apiTest.models.length) || 0} modelos listados e agentes em low/medium.`);
      else if (sr && sr.needKey) toast('⚡ IA rápida ligada! Cole sua chave do Gemini para testar e conectar os agentes.');
      else toast('Falha no teste Gemini: ' + ((sr && sr.error) || 'verifique sua chave'));
      render(true); break;
    }
    case 'omblocal': {
      S.settings.perf = false;
      S.settings.ai.autoFree = false;
      S.settings.ai.provider = 'ollama';
      await api.action('settings', { perf: false, ai: { autoFree: false, provider: 'ollama' } });
      await syncOmbBrain({ fastApi: false });
      toast('🧠 Cérebro no PC: todos os agentes voltaram para os modelos locais.');
      render(true); break;
    }
    case 'ombconnectgem': {
      if (brainMode() === 'pick' && S.settings.ai.provider !== 'gemini') await setS('ai.provider', 'gemini');
      changingKey = 'gemini';
      render(true);
      setTimeout(() => { const el = document.getElementById('apikey-gemini'); if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.focus(); } }, 60);
      break;
    }
    case 'cancelkey': changingKey = false; keyErr = ''; render(true); break;
    case 'aitest': aiTest(); break;
    case 'homereset': await setS('notchCfg.home', { greet: true, convo: true, player: true, cards: ['water', 'tasks', 'alert', 'timers'] }); render(true); break;
    case 'fwallow': { toast('Confirme no aviso do Windows…'); await api.phoneFirewall(); FW = await api.phoneFwCheck(); toast(FW ? 'Pronto! O celular pode conectar 📱' : 'Não foi liberado (o aviso do Windows foi cancelado?)'); render(true); break; }
    case 'lsave': await learnSave(); break;
    case 'fenroll': enrollStart(); break;
    case 'fcancel': ENR.on = false; break;
    case 'pinsave': { const a = document.getElementById('pin1').value.trim(), b = document.getElementById('pin2').value.trim(); if (!/^\d{4,8}$/.test(a)) return toast('A senha precisa ter de 4 a 8 números'); if (a !== b) return toast('As duas senhas estão diferentes'); const ok = await api.pinSet(a); toast(ok ? 'Senha salva 🔒' : 'Não deu para salvar'); FST = await api.faceStatus(); render(true); break; }
    case 'locktest': { const ok = await api.lockShow('teste'); if (!ok) toast('Cadastre o rosto e a senha primeiro'); break; }
    case 'faceclear': { if (!confirmDel) { confirmDel = true; toast('Clique de novo em Apagar para confirmar'); setTimeout(() => { confirmDel = false; }, 4000); return; } confirmDel = false; await api.faceClear(); FST = await api.faceStatus(); toast('Rosto e senha apagados'); render(true); break; }
    case 'lpick': case 'lfolder': { const p = await api.learnPick(d.act === 'lfolder'); if (p) { const t = document.getElementById('ltarget'), n = document.getElementById('lname'); if (t) t.value = p; if (n && !n.value) n.value = p.split(/[\\/]/).pop().replace(/\.(lnk|url|exe)$/i, ''); } break; }
    case 'memadd': { const i = document.getElementById('memnew'); const t = i && i.value.trim(); if (!t) return toast('Escreva o que guardar'); i.value = ''; await api.action('memory.add', { text: t }); toast('Guardado na memória 💭'); break; }
    case 'memclear': if (confirm('Apagar todas as memórias do Furana?')) await api.action('memory.clear', {}); break;
    case 'delkey': { const p = d.p || S.settings.ai.provider; await api.aiSetKey(p, ''); KEYS = await api.aiKeys(); STTW = undefined; delete CMODELS[p]; if (p === 'gemini') await syncOmbBrain(); toast('Chave removida'); render(true); break; }
    case 'loadmodels': { const p = S.settings.ai.provider; CMODELS[p] = await api.aiModels(p); render(true); break; }
    case 'snadd': { const n = document.getElementById('snn').value.trim(), t = document.getElementById('snt').value; if (!n || !t) return toast('Preencha nome e texto'); await api.action('snippet.save', { name: n, text: t }); toast(`Salvo! Diga "copia ${n}"`); break; }
    case 'alarmadd': {
      const ti = document.getElementById('alTime'), la = document.getElementById('alLabel');
      const time = ti ? ti.value : ''; if (!/^\d{2}:\d{2}$/.test(time)) return toast('Escolha o horário do alarme');
      const days = [...view.querySelectorAll('[data-alday].on')].map((x) => Number(x.dataset.alday));
      await api.action('alarm.add', { label: (la && la.value) || '', time, days });
      toast(`Alarme ${time} criado ⏰`); return render(true);
    }
    case 'updcheck': UPD = await api.updCheck(); render(true); break;
    case 'updinstall': api.updInstall(); break;
    case 'welcome': api.showWelcome(); break;
    case 'claudedir': { const p = await api.pickFolder(); if (p) { await setS('claudeDir', p); render(true); } break; }
    case 'data': api.openData(); break;
    case 'quit': api.quit(); break;
  }
});
// campos de texto (nome do assistente, seu nome…): salva enquanto digita (a tela se redesenhava e apagava o que a pessoa escrevia antes de salvar)
let setTypeT = null;
// frase de um comando de voz → atalho: salva enquanto digita, sem redesenhar a tela
// atalho escrito à mão (✏️): "Alt+5" ou "Alt+6, Alt+7" — confere cada tecla antes de salvar
function kcParse(s) {
  const NM = { ctrl: 'Ctrl', control: 'Ctrl', alt: 'Alt', shift: 'Shift', win: 'Win', windows: 'Win', super: 'Win', space: 'Space', espaco: 'Space', 'espaço': 'Space', enter: 'Enter', tab: 'Tab', insert: 'Insert', delete: 'Delete', del: 'Delete', home: 'Home', end: 'End', pageup: 'PageUp', pagedown: 'PageDown', up: 'Up', down: 'Down', left: 'Left', right: 'Right', cima: 'Up', baixo: 'Down', esquerda: 'Left', direita: 'Right', '`': '`' };
  const seq = String(s || '').split(',').map((c) => c.trim()).filter(Boolean);
  if (!seq.length || seq.length > 40) return null;
  const out = [];
  for (const c of seq) {
    const ks = c.split('+').map((k) => k.trim()).filter(Boolean); if (!ks.length || ks.length > 5) return null;
    const m = ks.map((k) => (/^[a-z0-9]$/i.test(k) ? k.toUpperCase() : /^f([1-9]|1[0-9]|2[0-4])$/i.test(k) ? k.toUpperCase() : NM[k.toLowerCase()] || null));
    if (m.some((k) => !k) || m.every((k) => KC_MOD.includes(k))) return null;
    m.sort((a, b) => (KC_MOD.indexOf(a) < 0 ? 9 : KC_MOD.indexOf(a)) - (KC_MOD.indexOf(b) < 0 ? 9 : KC_MOD.indexOf(b)));
    out.push(m.join('+'));
  }
  return out.join(', ');
}
view.addEventListener('keydown', (e) => { const t = e.target; if (t && t.dataset && t.dataset.kckeys !== undefined && e.key === 'Enter') { e.preventDefault(); t.blur(); } });
view.addEventListener('change', async (e) => { const t = e.target; if (!t || !t.dataset || t.dataset.kckeys === undefined) return; const acc = kcParse(t.value); if (!acc) return toast('Não entendi esse atalho. Ex.: Alt+5 ou Alt+6, Alt+7'); const L = kcList(); const i = Number(t.dataset.kckeys); if (!L[i]) return; L[i].keys = acc; KCEDIT = -1; await kcSave(L); toast('Atalho gravado: ' + acc); render(true); });
view.addEventListener('change', async (e) => { const t = e.target; if (!t || !t.dataset || t.dataset.kcgap === undefined) return; const L = kcList(); const x = L[Number(t.dataset.kcgap)]; if (!x) return; x.gap = Number(t.value) || 50; await kcSave(L); toast('Velocidade: ' + ((KC_GAPS.find((g) => g[0] === x.gap) || [])[1] || x.gap + ' ms')); });
view.addEventListener('input', (e) => { const t = e.target; if (!t || !t.dataset || t.dataset.kcsay === undefined) return; clearTimeout(t._t); t._t = setTimeout(() => { const L = kcList(); const i = Number(t.dataset.kcsay); if (L[i]) { L[i].say = t.value.trim().slice(0, 60); kcSave(L); } }, 400); });
// gravando o atalho de um comando de voz: junta as teclas apertadas juntas (Alt+N+1) e salva quando solta todas
const KC_CODE = (c) => (/^Key[A-Z]$/.test(c) ? c.slice(3) : /^Digit\d$/.test(c) ? c.slice(5) : /^Numpad\d$/.test(c) ? c.slice(6) : /^F\d{1,2}$/.test(c) ? c : ({ ControlLeft: 'Ctrl', ControlRight: 'Ctrl', AltLeft: 'Alt', AltRight: 'Alt', ShiftLeft: 'Shift', ShiftRight: 'Shift', MetaLeft: 'Win', MetaRight: 'Win', Space: 'Space', Enter: 'Enter', Tab: 'Tab', Insert: 'Insert', Delete: 'Delete', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Backquote: '`' })[c] || null);
const KC_MOD = ['Ctrl', 'Alt', 'Shift', 'Win'];
document.addEventListener('keydown', (e) => {
  if (KCREC < 0) return; e.preventDefault(); e.stopPropagation();
  if (e.code === 'Escape') { KCREC = -1; return render(true); }
  const k = KC_CODE(e.code); if (!k) return toast('Essa tecla não pode ser usada');
  KCDOWN.add(e.code); if (!KCKEYS.includes(k)) { KCKEYS.push(k); KCKEYS.sort((a, b) => (KC_MOD.indexOf(a) < 0 ? 9 : KC_MOD.indexOf(a)) - (KC_MOD.indexOf(b) < 0 ? 9 : KC_MOD.indexOf(b))); }
  clearTimeout(KCSEQT); const btn = view.querySelector(`[data-kcrec="${KCREC}"]`); if (btn) btn.textContent = KCSEQ.concat([KCKEYS.join('+')]).join(', ');
}, true);
document.addEventListener('keyup', async (e) => {
  if (KCREC < 0) return; e.preventDefault(); e.stopPropagation(); KCDOWN.delete(e.code); if (KCDOWN.size || !KCKEYS.length) return;
  // só modificador (ex.: "Alt" sozinho): a outra tecla não chegou — geralmente outro programa (EMEET Studio…) já usa esse atalho e o Windows entrega só para ele
  if (KCKEYS.every((k) => KC_MOD.includes(k))) { const m = KCKEYS.join('+'); KCKEYS = []; const b = view.querySelector(`[data-kcrec="${KCREC}"]`); if (b) b.textContent = KCSEQ.length ? KCSEQ.join(', ') + ' …' : 'Aperte as teclas…'; return toast('Só chegou o ' + m + '. Se outro programa já usa esse atalho, escreva ele no ✏️'); }
  // soltou um atalho: entra na sequência; se não apertar outro em 1,5 s, salva (um atalho só ou a sequência toda)
  KCSEQ.push(KCKEYS.join('+')); KCKEYS = []; const i = KCREC;
  const btn = view.querySelector(`[data-kcrec="${i}"]`); if (btn) btn.textContent = KCSEQ.join(', ') + ' …';
  clearTimeout(KCSEQT); KCSEQT = setTimeout(async () => { if (KCREC !== i || !KCSEQ.length) return; const acc = KCSEQ.join(', '); KCREC = -1; KCSEQ = [];
    const L = kcList(); if (L[i]) { L[i].keys = acc; await kcSave(L); toast('Atalho gravado: ' + acc); } render(true); }, 1500);
}, true);
view.addEventListener('input', (e) => { const t = e.target; const k = t && t.dataset && t.dataset.setchange; if (!k || t.tagName === 'TEXTAREA') return; clearTimeout(setTypeT); setTypeT = setTimeout(() => { const v = t.value.trim(); if (v || k !== 'notchName') setS(k, v); }, 500); });
view.addEventListener('change', async (e) => {
  const t = e.target; const d = t.dataset;
  if (d.vozaceite != null) { VOZACEITE = t.checked; return render(true); }
  if (d.sw && d.sw.startsWith('fr.on.')) { const id = d.sw.slice(6); await frSave(frList().map((x) => (x.id === id ? { ...x, on: t.checked } : x))); return render(true); }
  if (await frChange(t)) return;
  if (d.sw) {
    if (d.sw === 'phone') { await api.phoneToggle(t.checked); localSet('phone.enabled', t.checked); if (t.checked) refreshPhone(); return render(true); }
    await setS(d.sw, t.checked);
    if (d.sw === 'voice.wake') toast(t.checked ? `Agora é só dizer "Ei, ${name()}"!` : 'Escuta contínua desligada');
    if (d.sw === 'perf') {
      const sr = await syncOmbBrain();
      if (sr && sr.ok) toast(sr.engine === 'gemini' ? '⚡ Modo desempenho ligado: agentes do MausBot mudaram para o Gemini!' : '🧠 Agentes do MausBot voltaram para o Ollama local.');
      else if (sr && sr.needKey && t.checked) toast('⚡ Modo desempenho ligado! Cole a chave do Gemini para mudar os agentes do MausBot.');
    }
    return render(true);
  }
  if (d.setchange) { await setS(d.setchange, t.value.trim()); return render(true); }
  if (d.selchange) { await setS(d.selchange, t.value); if (d.selchange === 'voice.micId') { KVoice.restart(); toast('Microfone trocado — toque em Testar'); } if (d.selchange === 'ai.cloudModel') await syncOmbBrain(); return; }
  if (d.selnum) { await setS(d.selnum, Number(t.value)); return; }
  if (d.color) { await setS(d.color, t.value); return render(true); }
  if (d.rng) { await setS(d.rng, Number(t.value)); return; }
  if (d.rtf) { const [ri, k] = d.rtf.split('|'); RT[Number(ri)][k] = t.value; return; }
  if (d.stt) { const [ri, si] = d.stt.split('|').map(Number); RT[ri].steps[si] = { t: t.value }; return render(true); }
  if (d.stf) { const [ri, si, k] = d.stf.split('|'); RT[Number(ri)].steps[Number(si)][k] = t.type === 'number' || t.type === 'range' || k === 'mon' ? Number(t.value) : t.value; if (k === 'a' || k === 'pos') render(true); }
});
view.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset.stf && t.type === 'range') { const v = Number(t.value); t.style.setProperty('--p', v + '%'); const lab = view.querySelector(`[data-bfv="${t.dataset.stf}"]`); if (lab) lab.textContent = bfPct(v); const [ri, si, k] = t.dataset.stf.split('|'); RT[Number(ri)].steps[Number(si)][k] = v; return; }
  if (t.dataset.rng) { const v = Number(t.value); t.style.setProperty('--p', ((v - t.min) / (t.max - t.min)) * 100 + '%'); const lab = view.querySelector(`[data-v="${t.dataset.rng}"]`); const f = { 'kobi.follow': FMT.x, 'ai.temperature': FMT.x, 'voice.rate': FMT.x, 'voice.pitch': FMT.x, 'voice.volume': PCT, 'notchCfg.hoverDelay': FMT.ms, 'notchCfg.closeDelay': FMT.ms, 'notchCfg.offsetX': FMT.px, 'notchCfg.bubbleSecs': FMT.s }[t.dataset.rng] || FMT.num; if (lab) lab.textContent = f(v); localSet(t.dataset.rng, v); if (t.dataset.rng === 'notchCfg.offsetX' || t.dataset.rng === 'kobi.follow') { clearTimeout(t._t); t._t = setTimeout(() => api.action('settings', patchOf(t.dataset.rng, v)), 120); } }
});
view.addEventListener('paste', (e) => { if (/^apikey/.test(e.target.id)) setTimeout(() => { if (e.target.value.trim().length > 15) saveKey(e.target.id.split('-')[1]); }, 60); });
// busca: monta o índice ao entrar na caixa, setas escolhem, Enter abre, Esc limpa; Ctrl+K (⌘K no Mac) leva até ela
qEl.addEventListener('focus', () => { IDX = buildIndex(); renderSearch(); });
qEl.addEventListener('input', () => { QSEL = 0; renderSearch(); });
qEl.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== qEl) closeSearch(false); }, 150));
qEl.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!QHITS.length) return; QSEL = (QSEL + (e.key === 'ArrowDown' ? 1 : QHITS.length - 1)) % QHITS.length; renderSearch(); const s = qRes.querySelector('.sel'); if (s) s.scrollIntoView({ block: 'nearest' }); }
  else if (e.key === 'Enter') { e.preventDefault(); openHit(QHITS[QSEL]); }
  else if (e.key === 'Escape') { closeSearch(true); qEl.blur(); }
});
qRes.addEventListener('mousedown', (e) => { e.preventDefault(); const b = e.target.closest('[data-hit]'); if (b) openHit(QHITS[Number(b.dataset.hit)]); });
qRes.addEventListener('mousemove', (e) => { const b = e.target.closest('[data-hit]'); if (b && Number(b.dataset.hit) !== QSEL) { QSEL = Number(b.dataset.hit); qRes.querySelectorAll('[data-hit]').forEach((x, i) => x.classList.toggle('sel', i === QSEL)); } });
document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k' && !capturing) { e.preventDefault(); qEl.focus(); qEl.select(); } });
view.addEventListener('keydown', (e) => { if (e.target.id === 'supmsg' && e.target.tagName === 'INPUT' && e.key === 'Enter') { const b = view.querySelector('[data-act="supsend"]'); if (b) b.click(); } if (e.target.id === 'memnew' && e.key === 'Enter') { const b = view.querySelector('[data-act="memadd"]'); if (b) b.click(); } if (e.target.id === 'aitestq' && e.key === 'Enter') aiTest(); if (/^apikey/.test(e.target.id) && e.key === 'Enter') saveKey(e.target.id.split('-')[1]); if (e.target.id === 'cin' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); const v = e.target.value; e.target.value = ''; e.target.style.height = 'auto'; sendChat(v); } });
view.addEventListener('input', (e) => { if (e.target && e.target.id === 'cin') { e.target.style.height = 'auto'; e.target.style.height = Math.min(130, e.target.scrollHeight) + 'px'; } });
view.addEventListener('pointerdown', (e) => { if (e.target.matches('input[type=range]')) interacting = true; });
window.addEventListener('pointerup', () => { if (interacting) { interacting = false; if (pending) { pending = false; render(true); } } });

/* captura de atalhos */
// botões laterais do mouse (voltar/avançar) como atalho de falar/abrir — só no Windows
document.addEventListener('mousedown', async (e) => {
  if (!capturing || (e.button !== 3 && e.button !== 4)) return; e.preventDefault(); e.stopPropagation();
  if (capturing === 'frontKey' || !/^win/i.test(navigator.platform)) { toast('Botão do mouse só funciona nos atalhos do Furana, no Windows'); return; }
  const acc = e.button === 3 ? 'Mouse4' : 'Mouse5'; const path = capturing; capturing = null;
  await setS(path, acc); toast('Atalho definido: botão lateral do mouse (' + (e.button === 3 ? 'voltar' : 'avançar') + ')'); render(true);
}, true);
document.addEventListener('mouseup', (e) => { if (e.button === 3 || e.button === 4) e.preventDefault(); }, true);
document.addEventListener('keydown', async (e) => {
  if (!capturing) return; e.preventDefault(); e.stopPropagation();
  if (e.key === 'Escape') { capturing = null; return render(true); }
  if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return;
  const mods = []; if (e.ctrlKey) mods.push('Ctrl'); if (e.altKey) mods.push('Alt'); if (e.shiftKey) mods.push('Shift'); if (e.metaKey) mods.push('Super');
  let k = e.code;
  if (/^Key[A-Z]$/.test(k)) k = k.slice(3); else if (/^Digit\d$/.test(k)) k = k.slice(5); else if (/^F\d{1,2}$/.test(k)) { /* */ } else if (/^Numpad\d$/.test(k)) k = 'num' + k.slice(6);
  else k = ({ Space: 'Space', Backquote: '`', Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', Pause: 'Pause', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Delete: 'Delete' })[k] || null;
  if (!k) return toast('Essa tecla não pode ser usada');
  if (!mods.length && /^[A-Z0-9]$/.test(k)) return toast('Use com Ctrl/Alt, ou uma tecla F');
  const acc = [...mods, k].join('+'); const path = capturing; capturing = null;
  if (path === 'frontKey') { const r = await api.setHotkey(acc); toast(r.ok ? 'Atalho definido' : 'Essa combinação já é usada por outro programa'); }
  else { await setS(path, acc); toast('Atalho definido: ' + acc.replace(/\+/g, ' + ')); }
  render(true);
}, true);

/* ---------- voz no painel: ensinar chamado e testar microfone ---------- */
KVoice.init({ onError: (m) => { try { toast(m); } catch { /* */ } }, getSettings: () => { const v = S.settings.voice; return { name: name(), alt: v.premium && (v.jarvisOwned || isOwner()) && v.jarvisWake !== false ? ['Furana'] : [], altHeard: v.jarvisHeard || [], voiceprints: v.voiceprints || null, variants: v.wakeVariants || [], sens: v.sens || 'normal', learnOn: false, dictation: false, music: false, chime: true, micId: v.micId || '', noise: v.noise, echo: v.echo, agc: v.agc, stt: v.stt || 'auto' }; } });
function PCT(x) { return Math.round(x * 100) + '%'; }
let MICS = null, micBusy = false, wakeBusy = false;
// ensinar o chamado: phase idle → rec (gravando cada vez) → test (chamada de teste) → done
const TEACH = { running: false, phase: 'idle', step: 0, N: 4, samples: [], msg: '', testOk: null, testHeard: '', target: '' };
const tName = () => TEACH.target || name();
let JVTEACH = false; // cartão "Ensinar o Furana" aberto // ensinando o "Furana" ou o nome normal
let WAKE_RES = null; // { ok, text }
async function loadMics() { MICS = await KVoice.devices(); if (tab === 'voice') render(true); }
navigator.mediaDevices && navigator.mediaDevices.addEventListener && navigator.mediaDevices.addEventListener('devicechange', loadMics);
const sens = () => S.settings.voice.sens || 'normal';

let STTW = undefined;
async function loadStt() { [KEYS, STTW] = await Promise.all([api.aiKeys(), api.sttWhich()]); if (tab === 'voice' || tab === 'brain') render(true); }
function sttSecHTML() {
  const v = S.settings.voice; const cur = v.stt || 'groq'; const learnedN = Object.keys(v.vocab || {}).length;
  const via = STTW === 'groq' ? '✅ Usando Groq Whisper API (whisper-large-v3-turbo · padrão)' : STTW === 'venice' ? '✅ Usando Venice AI Whisper API' : STTW === 'openai' ? '✅ Usando OpenAI Whisper API' : STTW === 'local' ? '✅ Usando Whisper local no PC' : STTW === 'kobi' ? '✅ Usando a voz na nuvem do ' + esc(name()) : cur === 'offline' ? 'Usando só o PC' : 'Conecte sua chave gratuita da Groq em Cérebro para ativar o Groq Whisper API';
  return `<div class="row"><div class="lbl"><b>Como ele entende o que você fala</b><span>O motor padrão é a <b>API da Groq (Whisper large-v3-turbo)</b>: ultrarrápido, alta precisão em português e gratuito.<br><b style="color:var(--fg)">${via}</b></span></div>
      <div class="seg">${[['groq', 'Groq API (Padrão)'], ['offline', 'Só no PC']].map(([x, l]) => `<button class="${(cur === 'offline' ? 'offline' : 'groq') === x ? 'on' : ''}" data-set="voice.stt" data-v="${x}">${l}</button>`).join('')}</div></div>
    <div class="row"><div class="lbl"><b>🎯 Modo ditado preciso</b><span>Para ditar textos longos: espera mais tempo você terminar de falar. As respostas demoram um pouco mais.</span></div>${sw('voice.dictation', !!v.dictation)}</div>
    <div class="row"><div class="lbl"><b>🧠 Aprender com o uso</b><span>Guarda os nomes que você usa (contatos, apps, músicas) para acertar da próxima vez. Sempre em português.${learnedN ? ` Já aprendeu ${learnedN}.` : ''}</span></div>${sw('voice.learn', v.learn !== false)}${learnedN ? '<button class="btn sm" data-act="vocabclear">Apagar</button>' : ''}</div>
    <div class="row"><div class="lbl"><b>Forçar um serviço</b><span>Padrão recomendado: Groq API (Whisper large-v3-turbo).</span></div><div class="seg">${[['groq', 'Groq API'], ['auto', 'Automático'], ['venice', 'Venice AI'], ['openai', 'ChatGPT'], ['local', 'Local'], ['kobi', 'Furana nuvem']].map(([x, l]) => `<button class="${cur === x ? 'on' : ''}" data-set="voice.stt" data-v="${x}">${l}</button>`).join('')}</div></div>
    <div class="row"><div class="lbl"><b>Botão 🎙️ falar</b><span>Do ${esc(name())} (recomendado) ou a digitação por voz do sistema.</span></div><div class="seg">${[['offline', 'Do ' + esc(name())], ['windows', 'Do sistema']].map(([x, l]) => `<button class="${v.engine === x ? 'on' : ''}" data-set="voice.engine" data-v="${x}">${l}</button>`).join('')}</div></div>`;
}
let MIC_RES = null; // resultado do último teste do microfone: { text, html, peak }
function micRowHTML() {
  const v = S.settings.voice;
  if (!MICS && !IDXING) loadMics();
  const opts = (MICS || []).map((m) => `<option value="${esc(m.id)}"${(v.micId || '') === m.id ? ' selected' : ''}>${esc(m.label)}</option>`).join('');
  return `<div class="row"><div class="lbl"><b>🎙️ Microfone</b><span>No modo <b>Automático</b>, ele detecta quando você conecta/desconecta um fone ou muda o microfone do sistema e troca sozinho.</span></div>
      <select class="inp" data-selchange="voice.micId" style="max-width:250px">${opts || '<option value="">✨ Automático (detecta e muda sozinho)</option>'}</select><button class="btn ${micBusy ? 'red' : ''} sm" data-act="mictest">${micBusy ? '■ Parar' : '▶ Testar'}</button></div>
    ${micBusy || MIC_RES ? `<div class="row" style="display:block">
      <div class="lbl" style="margin-bottom:10px"><span id="micHint">${micBusy ? 'Fale qualquer coisa… estou ouvindo' : 'Resultado do teste:'}</span></div>
      <div class="meterbig"><i id="bigMeter"></i><b id="peakMeter"${MIC_RES && !micBusy ? ` style="left:${Math.min(99, MIC_RES.peak * 500)}%"` : ''}></b></div>
      <div class="live-txt${micBusy || (MIC_RES && !MIC_RES.text) ? ' empty' : ''}" id="liveTxt">${micBusy ? '…' : MIC_RES.text ? '“' + esc(MIC_RES.text) + '”' : 'Não entendi nenhuma palavra'}</div>
      <div id="micVerdict" style="margin-top:10px">${!micBusy && MIC_RES ? MIC_RES.html : ''}</div></div>` : ''}`;
}
function micSecHTML() {
  const v = S.settings.voice;
  return `<div class="row"><div class="lbl"><b>Reduzir barulho</b><span>Tira ventilador, teclado e ruído de fundo</span></div>${sw('voice.noise', v.noise !== false)}</div>
    <div class="row"><div class="lbl"><b>Cancelar eco</b><span>Evita que ele ouça a própria voz pelas caixas de som</span></div>${sw('voice.echo', v.echo !== false)}</div>
    <div class="row"><div class="lbl"><b>Volume automático</b><span>Aumenta sozinho quando você fala baixo. Desligue se o som ficar distorcido.</span></div>${sw('voice.agc', v.agc !== false)}</div>`;
}
function wakeSecHTML() {
  const v = S.settings.voice; const n = esc(name());
  return `<div class="row" style="display:block">${teachCardHTML(n, v.wakeVariants || [])}</div>
    <div class="row"><div class="lbl"><b>Sensibilidade do chamado</b><span>Vale quando ele decide sozinho, sem o Whisper. Rigoroso = só acorda com o nome bem claro. Flexível = acorda mais fácil (pode acordar sem querer).</span></div>
      <div class="seg">${[['strict', 'Rigoroso'], ['normal', 'Normal'], ['flex', 'Flexível']].map(([x, l]) => `<button class="${sens() === x ? 'on' : ''}" data-set="voice.sens" data-v="${x}">${l}</button>`).join('')}</div></div>
    <div class="row"><div class="lbl"><b>Som ao acordar</b></div>${sw('voice.chime', v.chime)}</div>
    <div class="row"><div class="lbl"><b>Música enquanto ele te ouve</b><span>${(v.musicWhileListening || 'pause') === 'pause' ? 'A música pausa enquanto ele escuta e fala, e volta sozinha. Assim ele ouve só você, nunca a letra da música (recomendado).' : 'A música fica baixinha enquanto ele escuta e fala. Com música alta ele pode confundir a letra com a sua voz.'}</span></div>
      <div class="seg">${[['pause', 'Pausar'], ['duck', 'Abaixar']].map(([k, l]) => `<button class="${(v.musicWhileListening || 'pause') === k ? 'on' : ''}" data-set="voice.musicWhileListening" data-v="${k}">${l}</button>`).join('')}</div>${sw('voice.duck', v.duck !== false)}</div>
    <div class="row"><div class="lbl"><b>Interromper falando</b><span>Se você começar a falar enquanto o ${n} fala, ele para e te escuta (melhor com fone)</span></div>${sw('voice.bargeIn', v.bargeIn !== false)}</div>`;
}

async function micTest() {
  if (micBusy) { micBusy = false; KVoice.cancel(); render(true); return; }
  micBusy = true; MIC_RES = null; render(true); api.voicePause(true);
  let peak = 0;
  const iv = setInterval(() => {
    const l = KVoice.level; peak = Math.max(peak, l);
    const m = document.getElementById('bigMeter'); if (m) m.style.width = Math.min(100, l * 500) + '%';
    const p = document.getElementById('peakMeter'); if (p) p.style.left = Math.min(99, peak * 500) + '%';
  }, 60);
  const t = await KVoice.listenOnce(9000, (part) => { const el = document.getElementById('liveTxt'); if (el) { el.textContent = part; el.classList.remove('empty'); } });
  clearInterval(iv); const was = micBusy; micBusy = false; api.voicePause(false);
  if (!was) return;
  const mic = KVoice.micLabel ? ` (${esc(KVoice.micLabel)})` : ''; let html;
  if (t === null) html = '<span class="vflag wait">✗ Não consegui abrir o microfone. Veja Configurações do Windows → Privacidade → Microfone.</span>';
  else if (peak < 0.015) html = `<span class="vflag wait">✗ Silêncio total${mic}. Esse microfone não está captando — escolha outro na lista acima.</span>`;
  else if (peak < 0.05 && !t) html = `<span class="vflag wait">⚠ Som muito baixo${mic}. Chegue mais perto ou ligue "Volume automático" em Microfone.</span>`;
  else if (peak > 0.9) html = `<span class="vflag wait">⚠ Som estourado${mic}. Afaste um pouco o microfone.</span>`;
  else if (!t) html = `<span class="vflag wait">⚠ Ouvi som${mic}, mas nenhuma palavra. Fale mais devagar e claro.</span>`;
  else html = `<span class="vflag ok">✓ Perfeito! Seu microfone está funcionando${mic}.</span> <span class="muted" style="font-size:12px">Entendido por: ${KVoice.engine === 'offline' ? 'reconhecimento do PC' : KVoice.engine === 'groq' ? 'Whisper (Groq)' : 'Whisper (ChatGPT)'}</span>`;
  MIC_RES = { text: t || '', html, peak };
  render(true);
}

/* ---------- ensinar o chamado ----------
   O chamado é ouvido o tempo todo pelo reconhecimento offline (grátis), que escreve torto ("ei cobre", "é que o bi").
   Aqui gravamos 4 vezes, confirmamos com o Whisper que foi mesmo "Ei, <nome>", guardamos só o pedacinho do chamado
   (sem lixo que faria ele acordar sozinho) e no fim fazemos um teste de verdade. */
const tnorm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
function tlev(a, b) { const m = a.length, n = b.length; if (!m) return n; if (!n) return m; let p = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[n]; }
const TFILL = new Set(['ei', 'hei', 'hey', 'oi', 'e', 'a', 'o', 'ai', 'eh', 'ow', 'ou', 'he']);
// do texto do ouvido offline, tira só o chamado (até 3 palavras); null se for lixo ou nada parecido com o nome
function cleanVariant(raw) {
  const toks = tnorm(raw).split(' ').filter(Boolean).slice(0, 3); if (!toks.length) return null;
  const key = KVoice.phon(tName());
  // menor pedaço que já parece o nome (ex.: "ei cobi toca" → "ei cobi")
  for (let len = 1; len <= toks.length; len++) {
    const part = toks.slice(0, len); const core = part.filter((w, i) => !(i < part.length - 1 && TFILL.has(w)) || part.length === 1);
    if (core.every((w) => TFILL.has(w))) continue;
    const ph = KVoice.phon(core.join('')); if (ph.length < 3) continue;
    const v = part.join(' '); if (TCOMMON.has(v)) continue; // frases do dia a dia nunca viram chamado (acordaria sozinho)
    if (tlev(ph, key) <= (key.length <= 4 ? 1 : 2)) return v;
  }
  return null;
}
const TCOMMON = new Set(['e que', 'e que o', 'e que a', 'o que', 'o que e', 'que', 'que e', 'e o', 'e a', 'e um', 'e uma', 'eu', 'e eu', 'entao', 'e ai', 'e isso', 'isso', 'ok', 'sim', 'nao', 'ate', 'aqui', 'agora', 'olha', 'cade', 'como', 'quem']);
// o Whisper (quando ligado) confirma que você falou o nome mesmo
function niceSaysName(nice) {
  if (!nice) return true; KVoice.wakeMatch.sens = 'flex';
  const t = tnorm(nice); const key = KVoice.phon(tName());
  return !!KVoice.wakeMatch(t, tName(), []) || t.split(' ').some((w) => w.length > 2 && tlev(KVoice.phon(w), key) <= 2);
}
let teachMeter = null;
function teachMeterOn(on) {
  clearInterval(teachMeter); teachMeter = null; if (!on) return;
  teachMeter = setInterval(() => { const el = document.getElementById('teachRing'); if (el) el.style.setProperty('--lv', Math.min(1, KVoice.level * 6).toFixed(2)); }, 60);
}
function teachCardHTML(n, learned, kind = '') {
  const T = TEACH.target === (kind ? 'Furana' : '') ? TEACH : { running: false, phase: 'idle', step: 0, N: kind ? 8 : 4, samples: [], msg: '' }; const rec = T.running && T.phase === 'rec', test = T.running && T.phase === 'test';
  const mood = T.running ? 'listen' : T.phase === 'done' ? (T.testOk ? 'love' : 'idle') : 'idle';
  const head = rec ? `Diga <b>"${kind ? '' : 'Ei, '}${n}"</b>` : test ? `Agora me chame normal: <b>"Ei, ${n}"</b>` : T.phase === 'done' ? (T.testOk ? 'Pronto! Te reconheço 🎉' : 'Quase lá…') : kind ? 'Ensinar o "Furana"' : 'Ensinar meu chamado';
  const sub = rec ? `Vez ${Math.min(T.step + 1, T.N)} de ${T.N} — fale do jeito que você fala no dia a dia, de onde você costuma ficar.`
    : test ? 'Teste final: vou ver se acordo com o que aprendi.'
    : T.phase === 'done' ? (T.testOk ? `No teste eu acordei certinho. Pode chamar "Ei, ${n}" quando quiser.` : `No teste não acordei${T.testHeard ? ` (ouvi "${esc(T.testHeard)}")` : ''}. Já guardei esse jeito também — toque em <b>Testar</b> de novo.`)
    : kind ? 'Você grava "Furana" 8 vezes, variando: perto e longe do microfone, rápido e devagar, "Furana" e "Ei, Furana". Eu guardo como o microfone escuta a sua voz. No fim eu faço um teste.' : `Leva uns 20 segundos: você fala "Ei, ${n}" ${T.N} vezes e eu aprendo exatamente como o microfone escuta a sua voz. No fim eu faço um teste.`;
  const dots = Array.from({ length: T.N }, (_, i) => { const s = T.samples[i]; const cls = s ? 'ok' : rec && T.step === i ? 'now' : ''; return `<i class="${cls}" title="${s ? esc(s.nice || s.raw) : ''}"></i>`; }).join('');
  const chips = learned.map((x, i) => `<span class="wchip">"${esc(x)}"<button data-act="unvar${kind}" data-i="${i}" title="Esquecer este">×</button></span>`).join('');
  return `<div class="vcard tcard${T.running ? ' on' : ''}">
    <div class="tring" id="teachRing">${kobi(92, mood, 'teach')}</div>
    <div class="tmain">
      <div class="lbl"><b style="font-size:16px">${head}</b><span>${sub}</span></div>
      ${T.running || T.samples.length ? `<div class="tdots">${dots}${T.phase === 'test' || T.phase === 'done' ? `<i class="${T.phase === 'done' ? (T.testOk ? 'ok' : 'bad') : 'now'} t" title="teste">✓</i>` : ''}</div>` : ''}
      <div class="tlive" id="teachLive">${T.running ? (T.msg ? esc(T.msg) : '🎙️ ouvindo…') : T.msg ? esc(T.msg) : ''}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px">
        <button class="btn ${T.running ? 'red' : 'pri'} sm" data-act="teach${kind}">${T.running ? '■ Cancelar' : T.phase === 'done' || learned.length ? '↻ Ensinar de novo' : '▶ Começar'}</button>
        ${T.running ? '' : `<button class="btn sm" data-act="waketest">${wakeBusy ? '⏳ Diga "Ei, ' + n + '"…' : '🔔 Testar'}</button>`}
        ${!T.running && WAKE_RES ? `<span class="vflag ${WAKE_RES.ok ? 'ok' : 'wait'}">${WAKE_RES.ok ? '✓ Te ouvi chamando!' : WAKE_RES.text ? '✗ Ouvi "' + esc(WAKE_RES.text) + '"' : '✗ Não ouvi nada'}</span>` : ''}
      </div>
      ${learned.length && !T.running ? `<div class="wchips"><span class="muted">Jeitos que eu reconheço:</span>${chips}<button class="btn sm" data-act="unteach${kind}" style="padding:2px 8px">limpar tudo</button></div>` : ''}
    </div></div>`;
}
const tsleep = (ms) => new Promise((r) => setTimeout(r, ms));
/* ---- Gravar meu chamado: grava o SOM da pessoa chamando (6 vezes) e o Furana passa a atender quando ouvir esse som (src/voicematch.js) ---- */
const VPREC = { running: false, N: 6, models: [], msg: '', phase: 'idle', test: null, open: false };
function vpCardHTML(v) {
  const P = VPREC, saved = v.voiceprints && v.voiceprints.models && v.voiceprints.models.length;
  if (!P.open && !P.running) return `<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap"><div class="lbl" style="flex:1;min-width:220px"><b>🎙️ Gravar meu chamado</b><span>${saved ? `✓ Gravado (${saved} gravações). Ele atende quando ouve esse som na sua voz.` : `Grave do jeito que você chama (ex.: "Ei, ${esc(name())}"${v.premium ? ' ou "Furana"' : ''}) e ele passa a atender quando ouvir esse som na sua voz.`}</span></div>${saved && saved < 20 ? '<button class="btn sm pri" data-act="vpmore">+ Gravar mais 3</button>' : ''}<button class="btn sm ${saved ? '' : 'pri'}" data-act="vpopen">${saved ? '↻ Gravar tudo de novo' : '▶ Gravar'}</button>${saved ? '<button class="btn sm" data-act="vpclear">Apagar</button>' : ''}</div>`;
  const rec = P.running && P.phase === 'rec', test = P.running && P.phase === 'test';
  const head = rec ? `Gravação ${Math.min(P.models.length + 1, P.N)} de ${P.N}: fale agora` : test ? 'Teste: chame de novo, do mesmo jeito' : P.phase === 'done' ? (P.test ? 'Pronto! Reconheci você 🎉' : 'Gravado. No teste não bateu ainda.') : 'Gravar meu chamado';
  const sub = rec ? 'Fale do jeito que você chama no dia a dia ("Furana", "Ei, Furana"…). Varie: perto e longe, rápido e devagar.' : test ? 'Eu comparo o som com as suas gravações.' : P.phase === 'done' ? (P.test ? 'A partir de agora ele atende quando ouvir esse som na sua voz.' : 'Já está valendo. Grave mais algumas vezes (quanto mais gravações, melhor ele te reconhece).') + (P.info ? ' ' + esc(P.info) : '') : `Você grava ${P.N} vezes e eu guardo o som da sua voz chamando.`;
  const dots = Array.from({ length: P.N }, (_, i) => `<i class="${i < P.models.length ? 'ok' : rec && i === P.models.length ? 'now' : ''}"></i>`).join('');
  return `<div class="vcard tcard${P.running ? ' on' : ''}" style="padding:16px"><div class="tmain" style="width:100%"><div class="lbl"><b style="font-size:15px">${head}</b><span>${sub}</span></div>
    <div class="tdots">${dots}${P.phase === 'test' || P.phase === 'done' ? `<i class="${P.phase === 'done' ? (P.test ? 'ok' : 'bad') : 'now'} t">✓</i>` : ''}</div>
    <div class="tlive">${P.running && !P.msg ? '🎙️ ouvindo…' : esc(P.msg || '')}</div>
    <div style="display:flex;gap:8px;margin-top:10px">${P.running ? '<button class="btn red sm" data-act="vprec">■ Cancelar</button>' : `<button class="btn pri sm" data-act="vprec">${P.phase === 'done' ? '↻ Gravar tudo de novo' : '▶ Começar'}</button>${P.phase === 'done' && P.models.length < 20 ? '<button class="btn sm" data-act="vpmore">+ Gravar mais 3</button>' : ''}<button class="btn sm" data-act="vpclose">Fechar</button>`}</div></div></div>`;
}
async function vpRecord(more) {
  const P = VPREC; if (P.running) { P.running = false; P.msg = 'Cancelado.'; P.phase = 'idle'; render(true); return; }
  if (typeof KMatch === 'undefined') { toast('Atualize o Furana para gravar o chamado.'); return; }
  const old = more && S.settings.voice.voiceprints && S.settings.voice.voiceprints.models ? S.settings.voice.voiceprints.models.map(KMatch.unpack) : [];
  Object.assign(P, { running: true, phase: 'rec', models: old, N: Math.min(20, old.length + (more ? 3 : 6)), msg: '', test: null, open: true, info: '' }); api.voicePause(true); render(true);
  try {
    let miss = 0;
    while (P.running && P.models.length < P.N) {
      KVoice.chime(); await tsleep(380); P.msg = ''; render(true);
      const r = await KVoice.recordClip(4000); if (!P.running) return;
      const t = r && r.voiced > 150 ? KMatch.makeTemplate(r.x, r.sr) : null;
      if (!t) { miss++; P.msg = 'Não ouvi direito. Fale de novo, um pouco mais perto do microfone.'; if (miss >= 4) { P.running = false; P.phase = 'idle'; P.msg = 'Não consegui te ouvir bem. Confira o microfone acima e tente de novo.'; return; } }
      else { P.models.push(t); miss = 0; P.msg = '✓ Gravei.'; }
      render(true); await tsleep(450);
    }
    if (!P.running) return;
    const thr = KMatch.threshold(P.models);
    await setS('voice.voiceprints', { thr, models: P.models.map(KMatch.pack), at: Date.now() });
    P.phase = 'test'; P.msg = ''; render(true); KVoice.chime(); await tsleep(380);
    const pr = await KVoice.vmProbe(P.models, thr, 7000);
    P.test = !!(pr && pr.ok);
    // não bateu, mas chegou perto (é você chamando): afina a régua com a fala do teste, sem chegar perto das outras palavras
    if (!P.test && pr && isFinite(pr.best) && pr.best <= Math.max(thr * 1.6, 5.5) && pr.best <= 7) { const nthr = Math.min(7.5, pr.best * 1.1); await setS('voice.voiceprints', { thr: nthr, models: P.models.map(KMatch.pack), at: Date.now() }); P.test = true; P.info = 'Afinei a régua com o seu teste.'; }
    else P.info = pr && isFinite(pr.best) ? `Distância no teste: ${pr.best.toFixed(1)} (precisa ficar abaixo de ${thr.toFixed(1)}).` : 'No teste eu não ouvi fala.';
    P.phase = 'done'; P.msg = ''; if (P.test) toast('Gravei seu chamado! 🎉');
  } finally { P.running = false; api.voicePause(false); render(true); }
}
async function teachListen() {
  KVoice.chime(); await tsleep(380);
  const raw = await KVoice.listenOnce(6500, (p) => { const el = document.getElementById('teachLive'); if (el && p) el.textContent = '“' + p + '”'; }, true);
  if (!TEACH.running) return null;
  const nice = raw ? await KVoice.transcribeLast() : '';
  return { raw: tnorm(raw), nice: (nice || '').trim() };
}
async function teach(target) {
  if (!TEACH.running) TEACH.target = target || '';
  if (TEACH.running) { TEACH.running = false; TEACH.phase = TEACH.samples.length ? 'done' : 'idle'; TEACH.msg = 'Cancelado.'; KVoice.cancel(); teachMeterOn(false); render(true); return; }
  Object.assign(TEACH, { running: true, phase: 'rec', step: 0, N: TEACH.target ? 8 : 4, samples: [], msg: '', testOk: null, testHeard: '' }); WAKE_RES = null; // Furana: 8 gravações (com variações: perto, longe, rápido, "Ei Furana")
  api.voicePause(true); teachMeterOn(true); // o entalho não atende enquanto ensina
  try { await teachLoop(); } finally { teachMeterOn(false); api.voicePause(false); }
}
async function teachLoop() {
  const T = TEACH; let miss = 0;
  while (T.running && T.samples.length < T.N) {
    T.step = T.samples.length; render(true);
    const r = await teachListen(); if (!r || !T.running) return;
    const fail = (m) => { T.msg = m; miss++; render(true); };
    if (!r.raw) { fail('Não ouvi nada. Chegue um pouco mais perto do microfone e fale de novo.'); }
    else if (!niceSaysName(r.nice)) fail(`Entendi "${r.nice}" — não parece "Ei, ${tName()}". Vamos de novo.`);
    else {
      const v = cleanVariant(r.raw);
      T.samples.push({ raw: r.raw, nice: r.nice, v }); miss = 0;
      T.msg = `✓ ${r.nice ? '“' + r.nice + '”' : 'Ouvi'}${v ? '' : ' (esse eu já reconheço sozinho)'}`;
      render(true);
    }
    if (miss >= 4) { T.running = false; T.phase = T.samples.length ? 'done' : 'idle'; T.msg = 'Não consegui te ouvir bem. Teste o microfone acima e tente de novo.'; return render(true); }
    await tsleep(650);
  }
  if (!T.running) return;
  // guarda os jeitos novos (sem repetir e sem os que o nome normal já pega)
  KVoice.wakeMatch.sens = sens();
  // guarda o jeito que o detector offline ouviu E o jeito que a nuvem escreveu (ex.: "e coube"), para os dois modos
  const fresh = T.samples.flatMap((s) => [s.v, cleanVariant(tnorm(s.nice || ''))]).filter((v) => v && !KVoice.wakeMatch(v, tName(), []));
  const vkey = TEACH.target ? 'jarvisHeard' : 'wakeVariants'; // "Furana" tem a lista dele
  const all = [...new Set([...(S.settings.voice[vkey] || []), ...fresh])].slice(-20);
  await setS('voice.' + vkey, all);
  // teste final de verdade
  T.phase = 'test'; T.msg = ''; render(true);
  KVoice.chime(); await tsleep(380);
  let pr = null; try { pr = await KVoice.wakeProbe(7000, (x) => { const el = document.getElementById('teachLive'); if (el && x) el.textContent = '“' + x + '”'; }); } catch { pr = null; }
  if (!T.running) return;
  const ok = !!(pr && pr.ok);
  T.testOk = ok; T.testHeard = (pr && pr.heard) || '';
  T.running = false; T.phase = 'done'; T.msg = '';
  render(true); if (ok) { api.kobiMood && api.kobiMood('love'); toast('Aprendi seu chamado! 🎉'); }
}

// teste de verdade do chamado: liga o mesmo detector do dia a dia e vê se ele acorda
async function wakeTest() {
  if (wakeBusy || TEACH.running) return; wakeBusy = true; WAKE_RES = null; render(true); KVoice.chime(); api.voicePause(true); teachMeterOn(true);
  let r = null;
  try { r = await KVoice.wakeProbe(8000, (p) => { const el = document.getElementById('teachLive'); if (el && p) el.textContent = '“' + p + '”'; }); } catch { r = null; }
  teachMeterOn(false); wakeBusy = false; api.voicePause(false); WAKE_RES = { ok: !!(r && r.ok), text: (r && r.heard) || '' }; render(true);
  if (r && r.ok) { api.kobiMood && api.kobiMood('happy'); }
}

/* ---------- dados ---------- */
api.onState((s) => { const routinesEditing = tab === 'routines'; S = s; if (XP && s.pet && s.pet.xp !== XP.xp) api.xp().then((x) => { XP = x; renderNav(); }); if (interacting) { pending = true; return; } if (routinesEditing) { renderNav(); return; } const ae = document.activeElement; if (ae && (ae.tagName === 'TEXTAREA' || (ae.tagName === 'INPUT' && ae.type !== 'range' && ae.type !== 'checkbox' && !ae.dataset.key))) { renderNav(); return; } render(true); });
api.onTab((t) => go(t));
api.onAI((s) => { AI = s; if (tab === 'brain' || tab === 'home') render(true); if (s.pull && s.pull.status && s.pull.status.startsWith('Pronto')) toast('Cérebro pronto! 🧠'); });
// créditos da voz: pagamento caiu (liberada) / saldo novo (conta) / cada fala gasta (gasto, só atualiza o número)
if (api.onVoz) api.onVoz((m) => {
  if (m.conta) VOZ = m.conta;
  if (m.gasto && VOZ && VOZ.ok) { VOZ.chars = (VOZ.chars || 0) - m.gasto; VOZ.falas = Math.floor(Math.max(0, VOZ.chars) / (VOZ.fala || 150)); }
  if (m.liberada) toast(`✅ Voz do Furana liberada! +${Number(m.liberada).toLocaleString('pt-BR')} falas`);
  if (tab === 'voice' && (m.conta || m.liberada)) render(true);
});
api.onTts((x) => { const prev = TTS && TTS.job; // só a porcentagem mudou: atualiza o número no lugar (redesenhar a tela toda fazia piscar)
  if (tab === 'voice' && prev && prev.busy && x.job && x.job.busy && prev.status === x.job.status && !x.job.error) { TTS = x; const pc = (x.job.pct || 0) + '%'; document.querySelectorAll('[data-vsel]').forEach((b) => { if (/^⏳/.test(b.textContent)) b.textContent = '⏳ ' + pc; }); document.querySelectorAll('.prog > i').forEach((i) => { if (i.closest('#vpanel, .voicegrid, .row')) i.style.width = pc; }); return; }
  TTS = x; if (VSEL_WAIT && x.voices && x.voices[VSEL_WAIT] && x.voices[VSEL_WAIT].ready && !(x.job && x.job.busy)) { const id = VSEL_WAIT; VSEL_WAIT = ''; voiceSelect(id); return; } if (VSEL_WAIT && x.job && x.job.error) VSEL_WAIT = ''; if (MORDOMO_WAIT && x.voices && x.voices.faber && x.voices.faber.ready) { MORDOMO_WAIT = false; applyMordomo(); return; } if (tab === 'voice') render(true); if (x.job && x.job.status && x.job.status.startsWith('Voz pronta')) toast('Voz pronta! Toque em Usar 🎙️'); });
/* voz de assistente estilo mordomo: voz Faber (grave e calma) + efeito de "voz de sistema" + personalidade educada */
let MORDOMO_WAIT = false;
async function applyMordomo() {
  await setS('voice.neural', 'faber'); await setS('voice.style', 'mordomo'); await setS('voice.tts', true); await setS('ai.personality', 'jarvis');
  render(true); toast('Modo assistente ativado 🎩');
  KVoice.speak(`Às suas ordens, senhor. Sistemas prontos. Em que posso ajudar?`, { ...S.settings.voice, neural: 'faber', style: 'mordomo' });
}
function mordomoCard() {
  const on = S.settings.voice.style === 'mordomo' && S.settings.voice.neural === 'faber';
  const busy = MORDOMO_WAIT && TTS && TTS.job && TTS.job.busy;
  return `<div class="row"><div class="lbl"><b>🎩 Voz de assistente de IA (estilo mordomo)</b><span>Voz masculina grave e calma, com um leve efeito de "voz de sistema" e jeito educado de falar ("Às suas ordens, senhor"). Um clique liga tudo.${busy ? ' Baixando a voz…' : ''}</span></div>
    ${on ? '<span class="tag ok">✓ Em uso</span>' : `<button class="btn sm pri" data-act="mordomo"${busy ? ' disabled' : ''}>${busy ? '⏳ Baixando…' : 'Ativar'}</button>`}</div>`;
}
api.onUpd((x) => { UPD = x; if (tab === 'more' || tab === 'upd') render(true); else if (tab === 'home') softRender(); else renderNav(); });
api.updStatus().then((x) => { UPD = x; if (!S) return; if (tab === 'home') softRender(); else renderNav(); }).catch(() => { /* */ });
if (api.onMob) api.onMob((st) => { MOB = st; if (tab === 'mcp') render(true); });
api.onChat((c) => { CHAT = c; chatBusy = false; if (tab === 'chat') render(true); });
api.onOcEvent && api.onOcEvent((ev) => {
  if (!ev) return;
  if (ev.type === 'live-frame' || ev.type === 'frame') {
    OCFRAME = ev.dataUrl || OCFRAME;
    if (tab === 'vision') {
      const im = document.getElementById('ocFrameImg');
      if (im) im.src = OCFRAME;
      else if (!JVCAM) render(true);
    }
  } else if (ev.type === 'progress') {
    OCLOG.push('▶ ' + (ev.summary || ev.tool));
    if (tab === 'vision') render(true);
  } else if (ev.type === 'approval') {
    OCAPPROVAL = ev;
    if (tab === 'vision') render(true);
  } else if (ev.type === 'approval-resolved') {
    OCAPPROVAL = null;
    if (tab === 'vision') render(true);
  }
});
setInterval(() => { if (tab === 'brain' && AI && (AI.pull.busy || AI.install.busy)) refreshAI(); }, 2500);
(async function () {
  if (api.isMac) { document.body.classList.add('mac'); document.getElementById('qk').textContent = '⌘K'; }
  S = await api.getState(); CHAT = await api.getChat();
  try { KEYS = await api.aiKeys(); } catch { /* */ } // o Início já abre sabendo se a IA está conectada
  { const l0 = S.settings.license || {}; if (l0.id && !l0.legacy && api.contaGet) api.contaGet().then((r) => { if (r && !r.error) { CONTA = r; render(true); } }).catch(() => {}); } // plano certo no selo do topo (Mensal/Vitalício)
  applyPanelTheme();
  go(tab); refreshAI(); loadVoices();
  api.xp().then((x) => { XP = x; renderNav(); }).catch(() => { /* */ });
  api.faceStatus().then((x) => { FST = FST || x; }).catch(() => { /* */ }); // para a busca achar as opções da Proteção com rosto
  if ((S.settings.license || {}).id) loadSup();
  setInterval(() => { if ((S.settings.license || {}).id) loadSup(); }, 15 * 60 * 1000);
  if (S.settings.phone.enabled) refreshPhone();
})();

// entalho: cartões "Canto esquerdo/direito" e voltar ao centro ao escolher um estilo
view.addEventListener('click', (e) => {
  const p = e.target.closest('[data-notchpos]'); if (p) { setS('notchCfg.corner', p.dataset.notchpos); return; }
  const st = e.target.closest('[data-set="notchCfg.style"]'); if (st && (S.settings.notchCfg.corner === 'left' || S.settings.notchCfg.corner === 'right')) setS('notchCfg.corner', 'center');
}, true);
