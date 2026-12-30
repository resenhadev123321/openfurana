'use strict';
const {
  app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, screen, shell,
  Notification, globalShortcut, dialog, session, clipboard,
} = require('electron');
/* jogo em tela cheia por cima: o Chromium achava que o entalho/widgets estavam "escondidos" e parava de desenhar (voltava sem animação) */
try { if (process.platform === 'win32') { app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion'); app.commandLine.appendSwitch('disable-backgrounding-occluded-windows'); app.commandLine.appendSwitch('disable-renderer-backgrounding'); } } catch { /* */ }
/* Linux (GNOME/Wayland): no protocolo Wayland puro (xdg-shell) não existe setAlwaysOnTop nem setPosition, então o entalho ia para trás dos apps.
   Forçando X11/XWayland quando DISPLAY existe, _NET_WM_STATE_ABOVE (alwaysOnTop), setPosition(x,y) nos cantos/topo e cliques transparentes funcionam 100%! */
try { if (process.platform === 'linux' && process.env.DISPLAY) { app.commandLine.appendSwitch('ozone-platform', 'x11'); } } catch { /* */ }
const path = require('path');
const fs = require('fs');
const os = require('os');

const APP_NAME = 'Furana';
try { process.title = 'Furana'; } catch { /* */ }
const SIZES = { small: [170, 170], medium: [360, 170], large: [360, 360] };
const PAD = 16; // margem transparente para a sombra
const GAP = 20;
const TYPES = {
  clock: 'Relógio', calendar: 'Calendário', weather: 'Clima', tasks: 'Tarefas',
  reminders: 'Lembretes', shortcuts: 'Atalhos', notes: 'Notas', system: 'Sistema',
  countdown: 'Contagem regressiva', photo: 'Foto', notifs: 'Notificações', music: 'Música',
};
const music = require('./music');
const volume = require('./volume');
const media = require('./media'); // play/pausa/próxima direto no Chrome (YouTube) pelo controle de mídia do Windows
const license = require('./license');
let blockSave = false; // instalação nova ainda sem chave: não grava nada (senão viraria "usuário antigo")
const pcscan = require('./pcscan');
const MAC = require('./mac');
const evkeys = require('./evkeys').create(process.env.KOBI_EVKEYS_PATHS ? { paths: process.env.KOBI_EVKEYS_PATHS.split(':') } : {});
const antigravity = require('./antigravity'); // tarefas pesadas no Google Antigravity (CLI agy)
const discordbot = require('./discordbot'); // conversar com o Furana pelo app do Discord
const telegrambot = require('./telegrambot'); // conversar com o Furana pelo bot do Telegram
const localstt = require('./localstt');
const searxng = require('./searxng'); // pesquisa rápida na web (SearXNG)
const opencomputer = require('./opencomputer'); // visão de tela + controle do PC em tempo real (OpenComputer)
const deskdive = require('./deskdive'); // captura <6ms e controle local nativo em Rust (DeskDive)
const jasevision = require('./jasevision'); // visão pela webcam (Jase Vision AI)
const openmausbot = require('./openmausbot'); // chat multi-agente OpenMausBot embutido
const mobileapp = require('./mobileapp'); // App Mobile Furana (Android APK: código 6 dígitos, chat, arquivos, controle remoto Meu PC)
const bootstrap = require('./bootstrap'); // auto-provisionamento multiplataforma (OpenMausBot + repos + GPT-Researcher + binários)
// Linux: alguma função ainda só do Windows não pode derrubar o Furana inteiro (registra e segue)
if (process.platform === 'linux') { process.on('uncaughtException', (e) => console.error('[kobi]', e && e.message)); process.on('unhandledRejection', (e) => console.error('[kobi]', e && e.message)); }
const NOTIF_FILTERS = [['all', 'Todos os apps'], ['wa+mail', 'WhatsApp e e-mail'], ['wa', 'Só WhatsApp'], ['mail', 'Só e-mail']];
const STYLES = [
  ['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro'], ['glass', 'Vidro'],
  ['blue', 'Azul'], ['indigo', 'Índigo'], ['purple', 'Roxo'], ['pink', 'Rosa'],
  ['red', 'Vermelho'], ['orange', 'Laranja'], ['yellow', 'Amarelo'], ['green', 'Verde'],
  ['teal', 'Menta'], ['graphite', 'Grafite'],
];
const SIZE_LABEL = { small: 'Pequeno', medium: 'Médio', large: 'Grande' };
const DEFAULT_SETTINGS = {
  theme: 'auto', panelTheme: 'dark', accent: '#0A84FF', opacity: 0.95, radius: 24, scale: 1,
  hour12: false, showSeconds: false, alwaysOnTop: false, locked: false,
  launchAtStartup: false, unit: 'C', welcome: false, userName: '', pinDesktop: true,
  frontKey: '', modKey: 'Alt', // Ctrl+Alt+W era o mesmo que AltGr+W ("?" no teclado ABNT): vem desligado notch: true, notchName: 'Furana', claudeDir: '',
  openKey: 'Ctrl+Alt+K', talkKey: 'Ctrl+Alt+Space',
  city: { name: 'São Paulo', admin: 'São Paulo, Brasil', lat: -23.5475, lon: -46.6361 },
  kobi: {
    body: '#F4F7FF', body2: '#BFCDF5', visor: '#1B1E2B', eye: '#A855F7', eyeStyle: 'round', accessory: 'none',
    antenna: true, size: 'm', anim: true, idlePlay: true, follow: 1, blink: true,
  },
  notchCfg: {
    open: 'hover', hoverDelay: 120, closeDelay: 450, live: { timer: true, music: true, reminder: true, clock: false },
    offsetX: 0, hideFullscreen: true, accent: '#A855F7', bubble: true, bubbleSecs: 7, glow: true, skin: 'classic', tone: 'dark',
  },
  memoryOn: true,
  antigravity: { enabled: true, model: '', autoApprove: true, chatFallback: true, dir: '', timeoutSec: 600 },
  discord: { enabled: true, mentionOnly: true, respondDM: true, channels: '', users: '', prefix: '' },
  faceLock: { on: false, onBoot: true, onUnlock: false, camId: '' },
  showWidgets: false,
  voice: { wake: false, engine: 'offline', tts: true, voiceName: '', rate: 1.05, pitch: 1.1, chime: true, wakeVariants: [], autoSend: true, neural: '', style: 'robo', micId: '', sens: 'normal', noise: true, echo: true, agc: true, volume: 1, followUp: 'always', stt: 'groq', bargeIn: true, quiet: true, duck: true, dictation: false, learn: true, vocab: {}, },
  wellness: { water: { on: false, every: 60 }, stretch: { on: false, every: 50 } },
  alerts: { on: true },
  ai: {
    provider: 'ollama', cloudModel: '', effort: 'low',
    model: 'qwen3.5:4b', personality: 'jarvis', custom: '', temperature: 0.6,
    perms: { music: true, tasks: true, apps: true, pc: true, organize: true, claude: true, web: true, routines: true, messages: true, files: true, integrations: true },
  },
  phone: { enabled: false, token: '' },
  gcal: { ics: '', lastSync: 0 },
  integr: { webhooks: [], todoist: { token: '' }, ha: { url: '', token: '' }, telegram: { token: '', chatId: '' } },
  mail: { user: '', provider: '', passEnc: '' },
  searxng: { enabled: true, autoStart: true, port: 8888, url: '' },
  opencomputer: { enabled: true, permissionMode: 'auto', maxToolSteps: 20, baseUrl: '', apiKey: '', model: '', restoreToken: '' },
  deskdive: { enabled: true, session: 'auto', textOnly: true },
  jaseVision: { enabled: true, serverOn: true, port: 5055, ollamaModel: 'hf.co/openbmb/MiniCPM-V-4.7-1B-gguf:Q4_K_M', camId: '' },
  openmausbot: { enabled: true, autoStart: true, port: 8799, dataDir: '' },
  telegramBot: { enabled: true, respondGroups: false, allowedUsers: '' },
  mobileApp: { enabled: false, remoteTunnel: true, port: 8778, devices: [] },
};
// mescla padrões em objetos aninhados (para quem já tinha configurações salvas)
function deepDefaults(def, cur) {
  const out = { ...def, ...(cur || {}) };
  for (const k of Object.keys(def)) if (def[k] && typeof def[k] === 'object' && !Array.isArray(def[k])) out[k] = deepDefaults(def[k], cur && cur[k]);
  return out;
}
const desk = require('./desktop');
const ICON = path.join(__dirname, 'assets', 'icon.png');
const PRELOAD = path.join(__dirname, 'preload.js');
const page = (f) => path.join(__dirname, 'src', f);

app.setAppUserModelId('com.furana.app');
app.setName(APP_NAME);
if (process.env.DW_DATA) app.setPath('userData', process.env.DW_DATA); // instância de teste isolada
// migra dados de versões anteriores (Kobi / kobi / DeskWidgets) na primeira vez após mudar o processo para Furana
try {
  const nu = app.getPath('userData');
  if (!process.env.DW_DATA && !fs.existsSync(path.join(nu, 'data.json'))) {
    for (const legacyName of ['Kobi', 'kobi', 'furana', 'DeskWidgets']) {
      const old = path.join(app.getPath('appData'), legacyName);
      if (old !== nu && fs.existsSync(path.join(old, 'data.json'))) {
        fs.mkdirSync(nu, { recursive: true });
        for (const f of ['data.json', 'data.json.bak', 'secrets.bin', 'spotify.json', 'device-id']) {
          if (fs.existsSync(path.join(old, f))) fs.copyFileSync(path.join(old, f), path.join(nu, f));
        }
        break;
      }
    }
  }
} catch { /* */ }

// modo de compatibilidade: em alguns PCs (placa de vídeo/driver) as janelas transparentes não aparecem, e o entalho
// some. Com este modo, o Furana desenha sem a placa de vídeo. Liga/desliga pela bandeja ou em Configurações → Entalho.
const GPU_OFF = () => path.join(app.getPath('userData'), 'modo-compativel');
try { if (fs.existsSync(GPU_OFF())) app.disableHardwareAcceleration(); } catch { /* */ }
function setCompat(on) { try { if (on) fs.writeFileSync(GPU_OFF(), '1'); else fs.rmSync(GPU_OFF(), { force: true }); } catch { /* */ } app.relaunch(); app.exit(0); }
const compatOn = () => { try { return fs.existsSync(GPU_OFF()); } catch { return false; } };

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // "--panel=dock": a barra flutuante pede para abrir o Furana direto no menu dela
  app.on('second-instance', (e, argv) => { if ((argv || []).includes('--otimizar')) { openPcOpt(); return; } const m = (argv || []).find((a) => /^--panel=[a-z]+$/.test(a)); openPanel(m ? m.slice(8) : undefined); });
  app.whenReady().then(boot);
}

/* ---------------- estado ---------------- */
let state, saveTimer, tray, settingsWin, hidden = false, quitting = false;
const wins = new Map();
const dataFile = () => path.join(app.getPath('userData'), 'data.json');
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const find = (id) => state.widgets.find((w) => w.id === id);

function load() {
  let s = null;
  try { s = JSON.parse(fs.readFileSync(dataFile(), 'utf8')); } catch { /* primeira execução ou arquivo estragado */ }
  // o data.json existe mas não abre (desligou/reiniciou no meio de salvar): NUNCA começar do zero por cima dele.
  // Tenta a cópia de segurança e o .tmp; o arquivo estragado fica guardado ao lado.
  if (!s && fs.existsSync(dataFile())) {
    try { fs.copyFileSync(dataFile(), dataFile() + '.corrompido-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')); } catch { /* */ }
    for (const alt of [dataFile() + '.bak', dataFile() + '.tmp']) {
      try { const x = JSON.parse(fs.readFileSync(alt, 'utf8')); if (x && typeof x === 'object' && x.settings) { s = x; console.log('data.json estragado: recuperei de', path.basename(alt)); break; } } catch { /* */ }
    }
  }
  const first = !s;
  s = s || {};
  s.settings = deepDefaults(DEFAULT_SETTINGS, s.settings);
  // Escolha gravada pelo instalador do Furana (modelos locais recomendados SIM vs NÃO -> só modos de API)
  try {
    const shareRoot = process.platform === 'win32'
      ? path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'Furana')
      : path.join(os.homedir(), '.local', 'share', 'furana');
    const choiceFile = path.join(shareRoot, 'installer-choice.json');
    if (fs.existsSync(choiceFile)) {
      const ch = JSON.parse(fs.readFileSync(choiceFile, 'utf8'));
      const stamp = String(ch.installedAt || ch.version || '');
      if (stamp && s.settings.installerAppliedAt !== stamp) {
        if (ch.installLocalModels === false) {
          s.settings.ai = { ...s.settings.ai, autoFree: true, provider: s.settings.ai.provider && s.settings.ai.provider !== 'ollama' ? s.settings.ai.provider : 'gemini' };
        } else if (ch.installLocalModels === true) {
          s.settings.ai = { ...s.settings.ai, autoFree: false, provider: 'ollama', model: 'qwen3.5:4b' };
        }
        s.settings.installerAppliedAt = stamp;
      }
    }
  } catch { /* ignore */ }
  if (!s.settings.kobiMigrated) { s.settings.notch = true; if (!s.settings.notchName || s.settings.notchName === 'Bolt') s.settings.notchName = 'Furana'; s.settings.kobiMigrated = true; }
  // escuta nova (3.5.5): o detector do chamado é outro, então os "jeitos de chamar" e a sensibilidade guardados para o antigo
  // só atrapalham; e o "ditado preciso" (que era o recomendado) agora deixaria as respostas mais lentas. Uma vez só.
  if (!s.settings.voice2) { s.settings.voice = { ...s.settings.voice, wakeVariants: [], sens: 'normal', dictation: false }; s.settings.voice2 = true; }
  // 4.9: o atalho Ctrl+Alt+W (= AltGr+W, que faz "?" no teclado ABNT) sumia com os widgets: desliga para quem estava no padrão
  if (!s.settings.fk49) { if (s.settings.frontKey === 'Ctrl+Alt+W') s.settings.frontKey = ''; s.settings.fk49 = true; }
  // 4.9.3: o jeito que entende melhor vira o padrão para todos (novos e quem já tem): melhor qualidade (nuvem), ditado preciso e
  // aprender com o uso. Voz e jeito "mordomo" para quem ainda está na voz padrão (quem escolheu outra voz continua com a dela).
  if (!s.settings.notchName) s.settings.notchName = 'Furana'; // nome liberado de novo (o chamado por voz gravada reconhece qualquer nome)
  if (s.settings.ai.personality !== 'jarvis') s.settings.ai.personality = 'jarvis'; // apenas a personalidade original
  if (!s.settings.def493) {
    const v = s.settings.voice;
    if (v.stt === 'offline') v.stt = 'groq';
    v.dictation = true; v.learn = true;
    if (!v.neural && (!v.style || v.style === 'robo')) { if (process.platform === 'win32') { v.neural = 'faber'; v.style = 'mordomo'; } if (s.settings.ai.personality === 'divertido') s.settings.ai.personality = 'mordomo'; }
    s.settings.def493 = true;
  }
  // 5.2.0: transcrição de voz padrão passa a ser Groq API (Whisper large-v3-turbo)
  if (!s.settings.sttGroq52) {
    const v = s.settings.voice || (s.settings.voice = {});
    if (!v.stt || v.stt === 'auto' || v.stt === 'local') v.stt = 'groq';
    s.settings.sttGroq52 = true;
  }
  s.chat = s.chat || [];
  // rotina pronta "Bom dia, Furana" (uma vez para todos; dá para trocar a música ou apagar em Rotinas)
  const JV_RT = { id: 'jarvis-bomdia', name: 'Bom dia, Furana', phrase: 'bom dia jarvis', steps: [{ t: 'music', a: 'search', q: 'Shoot to Thrill AC/DC' }, { t: 'briefing', n: 4 }] };
  if (!s.settings.jvRoutine) { s.settings.jvRoutine = true; if (s.routines && !s.routines.some((r) => r.id === JV_RT.id)) s.routines.unshift(JV_RT); }
  if (!s.settings.jvRoutine2) { s.settings.jvRoutine2 = true; const r0 = (s.routines || []).find((x) => x.id === JV_RT.id); const m0 = r0 && (r0.steps || []).find((x) => x.t === 'music' && /back in black/i.test(x.q || '')); if (m0) m0.q = 'Shoot to Thrill AC/DC'; } // o dono trocou a música
  s.routines = s.routines || [JV_RT,
    { id: 'estudo', name: 'Modo estudo', phrase: 'modo estudo', steps: [{ t: 'music', a: 'pause' }, { t: 'timer', name: 'Estudo', min: 25 }, { t: 'say', text: 'Bora focar! Te aviso em 25 minutos.' }] },
    { id: 'bomdia', name: 'Bom dia', phrase: 'bom dia', steps: [{ t: 'summary' }] },
    { id: 'pausa', name: 'Pausa', phrase: 'hora da pausa', steps: [{ t: 'timer', name: 'Pausa', min: 5 }, { t: 'habit', id: 'agua' }, { t: 'say', text: 'Pausa de 5 minutos. Bebe uma água!' }] },
  ];
  s.tasks = s.tasks || [
    { id: uid(), text: 'Bem-vindo! Clique no círculo para concluir', done: false },
    { id: uid(), text: 'Clique com o botão direito num widget para personalizar', done: false },
    { id: uid(), text: 'Arraste os widgets para onde quiser', done: false },
  ];
  s.reminders = s.reminders || [];
  // alarmes (despertador): horário HH:MM, dias da semana (vazio = todos os dias)
  s.alarms = (Array.isArray(s.alarms) ? s.alarms : []).filter((a) => a && a.id && /^([01]\d|2[0-3]):[0-5]\d$/.test(String(a.time || ''))).map((a) => ({
    id: String(a.id), label: String(a.label || 'Alarme').trim().slice(0, 60) || 'Alarme', time: String(a.time),
    days: [...new Set((Array.isArray(a.days) ? a.days : []).map(Number).filter((n) => n >= 0 && n <= 6))].sort(),
    enabled: a.enabled !== false, lastFiredAt: Number(a.lastFiredAt) || 0, snoozedUntil: Number(a.snoozedUntil) || 0,
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(a.date || '')) ? String(a.date) : '',
    ringing: false, ringingAt: 0, created: Number(a.created) || Date.now(),
  }));
  s.lists = s.lists || [
    { id: 'pessoal', name: 'Pessoal', color: '#0A84FF' },
    { id: 'trabalho', name: 'Trabalho', color: '#FF9F0A' },
    { id: 'compras', name: 'Compras', color: '#30D158' },
  ];
  s.focusLog = s.focusLog || [];
  s.timers = s.timers || [];
  s.habits = s.habits || [
    { id: 'agua', name: 'Água', icon: '💧', goal: 8, unit: 'copos', log: {} },
    { id: 'ler', name: 'Ler', icon: '📖', goal: 1, unit: 'vez', log: {} },
    { id: 'exercicio', name: 'Exercício', icon: '🏃', goal: 1, unit: 'vez', log: {} },
  ];
  s.widgets = s.widgets || null;
  return { s, first };
}
let lastBak = 0;
function writeNow() {
  if (blockSave) return;
  try {
    fs.mkdirSync(path.dirname(dataFile()), { recursive: true });
    // grava no .tmp e força ir para o disco ANTES de trocar: num desligamento/reinício no meio, o data.json não fica vazio
    const fd = fs.openSync(dataFile() + '.tmp', 'w');
    try { fs.writeSync(fd, JSON.stringify(state, null, 1)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    fs.renameSync(dataFile() + '.tmp', dataFile());
    // cópia de segurança do que ACABOU de ser gravado (sabidamente bom), no máximo 1 vez a cada 10 min
    if (Date.now() - lastBak > 10 * 60e3) { try { fs.copyFileSync(dataFile(), dataFile() + '.bak'); lastBak = Date.now(); } catch { /* */ } }
  } catch (e) { console.error(e); }
}
function save() { clearTimeout(saveTimer); saveTimer = setTimeout(writeNow, 300); }
function broadcast() {
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send('state', state);
}

/* ---------------- layout ---------------- */
function cardToWin(cx, cy) { const k = state.settings.scale; return { x: Math.round(cx - PAD * k), y: Math.round(cy - PAD * k) }; }
function fitOf(w) {
  /* igual ao WR.fit do widget (render.js): letras (tz) e listas sem zoom gigante */
  const tz = Math.max(0.5, Math.min(2, Number(w.tz) || 1));
  if (!w.cw || !w.ch) { const [a, b] = SIZES[w.size] || SIZES.small; return { k: tz, cardW: a / tz, cardH: b / tz }; }
  const r = w.cw / w.ch; const cls = r >= 1.5 ? 'medium' : Math.min(w.cw, w.ch) >= 300 ? 'large' : 'small';
  const [bw, bh] = SIZES[cls]; let k = Math.min(w.cw / bw, w.ch / bh);
  if (/^(tasks|reminders|notes)$/.test(w.type)) k = Math.min(k, 1.15);
  k *= tz;
  return { k, cardW: w.cw / k, cardH: w.ch / k };
}
function winSize(w) {
  const f = fitOf(w); const k = (state.settings.scale || 1) * f.k;
  return { width: Math.round((f.cardW + PAD * 2) * k), height: Math.round((f.cardH + PAD * 2) * k) };
}
function nextNewYear() { return `${new Date().getFullYear() + 1}-01-01`; }

function defaultWidgets() {
  const wa = screen.getPrimaryDisplay().workArea; const k = state.settings.scale;
  const W = 360 * k, S = 170 * k, G = GAP * k, M = 28 * k;
  const list = [];
  const add = (type, size, cx, cy, data = {}) => list.push({ id: uid(), type, size, style: 'auto', data, ...cardToWin(cx, cy) });
  const x1 = wa.x + wa.width - M - W; const x2 = x1 - G - W; const y0 = wa.y + M;
  add('clock', 'medium', x1, y0);
  add('weather', 'small', x1, y0 + S + G);
  add('calendar', 'small', x1 + S + G, y0 + S + G);
  add('reminders', 'medium', x1, y0 + 2 * (S + G));
  add('tasks', 'large', x2, y0);
  add('shortcuts', 'medium', x2, y0 + 2 * (S + G), { items: [] });
  if (wa.height > 4 * S + 3 * G + 2 * M) {
    add('countdown', 'small', x1, y0 + 3 * (S + G), { title: 'Ano Novo', date: nextNewYear() });
    add('system', 'small', x1 + S + G, y0 + 3 * (S + G));
    add('notifs', 'medium', x2, y0 + 3 * (S + G), { filter: 'all' });
  } else {
    add('notifs', 'medium', x2 - G - W, y0, { filter: 'all' });
  }
  return list;
}

function rectsOverlap(a, b) { return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height; }
function placeNew(w) {
  const wa = screen.getPrimaryDisplay().workArea; const sz = winSize(w);
  const others = state.widgets.map((o) => ({ x: o.x, y: o.y, ...winSize(o) }));
  for (let y = wa.y + 20; y + sz.height < wa.y + wa.height; y += 30) {
    for (let x = wa.x + 20; x + sz.width < wa.x + wa.width; x += 30) {
      const r = { x, y, ...sz };
      if (!others.some((o) => rectsOverlap(r, o))) { w.x = x; w.y = y; return; }
    }
  }
  w.x = Math.round(wa.x + wa.width / 2 - sz.width / 2); w.y = Math.round(wa.y + wa.height / 2 - sz.height / 2);
}
function ensureVisible(w) {
  const sz = winSize(w);
  const ok = screen.getAllDisplays().some((d) => rectsOverlap({ x: w.x, y: w.y, ...sz }, d.workArea));
  if (!ok || typeof w.x !== 'number') placeNew(w);
}

/* ---------------- widgets alinhados (ímã) e "organizar automaticamente" ----------------
   Tudo é medido pelo CARTÃO visível (a janela tem uma borda transparente de PAD em volta para a sombra). */
const WGAP = 12; // espaço entre os cartões
const padOf = (w) => Math.round(PAD * (state.settings.scale || 1) * fitOf(w).k);
// retângulo do cartão de um widget, com a janela em (x, y)
function cardRect(w, x, y) { const s = winSize(w), p = padOf(w); return { x: x + p, y: y + p, width: s.width - 2 * p, height: s.height - 2 * p }; }
const grow = (r, g) => ({ x: r.x - g, y: r.y - g, width: r.width + 2 * g, height: r.height + 2 * g });
// onde soltar o widget: encosta nas bordas dos outros cartões e da tela (com o mesmo espaço), nunca em cima de outro
function snapWidget(w, x, y, skip) {
  const p = padOf(w); const me = cardRect(w, x, y); const d = screen.getDisplayNearestPoint({ x: me.x + me.width / 2, y: me.y + me.height / 2 }); const wa = d.workArea; const T = 32;
  const others = state.widgets.filter((o) => o.id !== w.id && typeof o.x === 'number' && !(skip && skip.has(o.id))).map((o) => cardRect(o, o.x, o.y));
  const cx = [wa.x + WGAP, wa.x + wa.width - WGAP - me.width], cy = [wa.y + WGAP, wa.y + wa.height - WGAP - me.height];
  for (const o of others) { cx.push(o.x, o.x + o.width - me.width, o.x + o.width + WGAP, o.x - me.width - WGAP); cy.push(o.y, o.y + o.height - me.height, o.y + o.height + WGAP, o.y - me.height - WGAP); }
  const near = (v, L) => { let best = v, bd = T + 1; for (const c of L) { const dd = Math.abs(c - v); if (dd < bd) { bd = dd; best = c; } } return bd <= T ? best : v; };
  const hits = (px, py) => others.some((o) => rectsOverlap(grow({ x: px, y: py, width: me.width, height: me.height }, WGAP / 2 - 0.5), grow(o, WGAP / 2 - 0.5)));
  const inside = (px, py) => px >= wa.x && py >= wa.y && px + me.width <= wa.x + wa.width && py + me.height <= wa.y + wa.height;
  let nx = near(me.x, cx), ny = near(me.y, cy);
  nx = Math.max(wa.x + WGAP, Math.min(wa.x + wa.width - WGAP - me.width, nx)); ny = Math.max(wa.y + WGAP, Math.min(wa.y + wa.height - WGAP - me.height, ny));
  if (hits(nx, ny)) { // caiu em cima de outro: vai para o lugar livre mais perto, encostado num vizinho
    const cand = [];
    for (const o of others) { cand.push([o.x + o.width + WGAP, ny], [o.x - me.width - WGAP, ny], [nx, o.y + o.height + WGAP], [nx, o.y - me.height - WGAP], [o.x, o.y + o.height + WGAP], [o.x, o.y - me.height - WGAP], [o.x + o.width + WGAP, o.y], [o.x - me.width - WGAP, o.y], [o.x + o.width - me.width, o.y + o.height + WGAP]); }
    const ok = cand.filter(([px, py]) => inside(px, py) && !hits(px, py)).sort((a, b) => Math.hypot(a[0] - me.x, a[1] - me.y) - Math.hypot(b[0] - me.x, b[1] - me.y));
    if (ok.length) { [nx, ny] = ok[0]; const ax = near(nx, cx), ay = near(ny, cy); if (inside(ax, ny) && !hits(ax, ny)) nx = ax; if (inside(nx, ay) && !hits(nx, ay)) ny = ay; }
  }
  return { x: Math.round(nx - p), y: Math.round(ny - p) };
}
const pushTimers = new Map();
// Ímã no redimensionar: puxando o canto, a borda direita (e a de baixo) gruda na mesma linha da borda de outro widget
// quando chega a menos de 18 px dela, igual régua. O tamanho do cartão na tela = cw × escala.
function snapSize(w, patch) {
  const s = state.settings.scale || 1, T = 18; const me = cardRect(w, w.x, w.y);
  const W = patch.cw * s, H = patch.ch * s; const right = me.x + W, bottom = me.y + H;
  let bestR = null, dR = T + 1, bestB = null, dB = T + 1;
  for (const o of state.widgets) {
    if (o.id === w.id || typeof o.x !== 'number') continue; const b = cardRect(o, o.x, o.y);
    for (const c of [b.x + b.width, b.x - WGAP]) { const d = Math.abs(c - right); if (d < dR) { dR = d; bestR = c; } } // borda direita: mesma linha do outro, ou encostando nele
    for (const c of [b.y + b.height, b.y - WGAP]) { const d = Math.abs(c - bottom); if (d < dB) { dB = d; bestB = c; } }
  }
  if (bestR != null && dR <= T && bestR - me.x > 100) patch.cw = Math.round((bestR - me.x) / s);
  if (bestB != null && dB <= T && bestB - me.y > 80) patch.ch = Math.round((bestB - me.y) / s);
}
// Redimensionando: quem está GRUDADO embaixo (ou à direita) do widget anda junto, em tempo real, crescendo ou diminuindo.
// "Grudado" = encostado com o espaço padrão (±10 px) e alinhado com ele. Vale em cadeia (o de baixo do de baixo também).
const FOLLOW = new Map(); // id → { below: [ids em ordem], right: [ids em ordem] }
function followStart(w) {
  if (FOLLOW.has(w.id)) return;
  const near = (a, b) => Math.abs(a - b) <= 10, vOver = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width, hOver = (a, b) => a.y < b.y + b.height && b.y < a.y + a.height;
  const chain = (startId, dir) => { const out = []; let cur = find(startId); const seen = new Set([startId]);
    for (let i = 0; i < 12 && cur; i++) { const a = cardRect(cur, cur.x, cur.y);
      const nx = state.widgets.find((o) => !seen.has(o.id) && typeof o.x === 'number' && (() => { const b = cardRect(o, o.x, o.y); return dir === 'below' ? vOver(a, b) && near(b.y, a.y + a.height + WGAP) : hOver(a, b) && near(b.x, a.x + a.width + WGAP); })());
      if (!nx) break; seen.add(nx.id); out.push(nx.id); cur = nx; }
    return out; };
  FOLLOW.set(w.id, { below: chain(w.id, 'below'), right: chain(w.id, 'right') });
}
function followMove(w) {
  const f = FOLLOW.get(w.id); if (!f) return;
  let prev = cardRect(w, w.x, w.y);
  for (const id of f.below) { const o = find(id); if (!o) break; const p = padOf(o); const ny = prev.y + prev.height + WGAP; if (o.y !== ny - p) { o.y = Math.round(ny - p); moveWin(o); } prev = cardRect(o, o.x, o.y); }
  prev = cardRect(w, w.x, w.y);
  for (const id of f.right) { const o = find(id); if (!o) break; const p = padOf(o); const nx = prev.x + prev.width + WGAP; if (o.x !== nx - p) { o.x = Math.round(nx - p); moveWin(o); } prev = cardRect(o, o.x, o.y); }
}
function moveWin(w) { const win = wins.get(w.id); if (win && !win.isDestroyed()) { win.__snapping = true; win.setPosition(w.x, w.y, true); setTimeout(() => { win.__snapping = false; }, 400); } }
// depois de aumentar um widget: quem ficou embaixo dele é empurrado para o lugar livre mais perto
// Em cadeia: quem ficou embaixo do widget que cresceu anda o MÍNIMO para sair (de preferência para baixo, mantendo a coluna);
// se ao andar bater em outro, esse outro também anda, e assim por diante.
function pushAway(id) {
  const me = find(id); if (!me || state.settings.snapWidgets === false) return;
  const wa = screen.getDisplayNearestPoint({ x: cardRect(me, me.x, me.y).x, y: cardRect(me, me.x, me.y).y }).workArea;
  const done = new Set([id]); let moved = false;
  const overl = (a, b) => rectsOverlap(grow(a, WGAP / 2 - 0.5), grow(b, WGAP / 2 - 0.5));
  const inside = (r) => r.x >= wa.x && r.y >= wa.y && r.x + r.width <= wa.x + wa.width && r.y + r.height <= wa.y + wa.height;
  const push = (src, depth) => {
    if (depth > 12) return; const a = cardRect(src, src.x, src.y);
    for (const o of state.widgets) {
      if (done.has(o.id) || typeof o.x !== 'number') continue;
      const b = cardRect(o, o.x, o.y); if (!overl(a, b)) continue;
      const p = padOf(o);
      // jeitos de sair: para baixo, para cima, para a direita, para a esquerda (encostado no que cresceu, com o espaço certinho)
      const opts = [{ x: b.x, y: a.y + a.height + WGAP, w: 0 }, { x: b.x, y: a.y - b.height - WGAP, w: 1 }, { x: a.x + a.width + WGAP, y: b.y, w: 2 }, { x: a.x - b.width - WGAP, y: b.y, w: 2 }]
        .map((c) => ({ ...c, d: Math.hypot(c.x - b.x, c.y - b.y) + c.w * 40 })).filter((c) => inside({ x: c.x, y: c.y, width: b.width, height: b.height })).sort((m, n) => m.d - n.d);
      done.add(o.id);
      if (opts.length) { o.x = Math.round(opts[0].x - p); o.y = Math.round(opts[0].y - p); }
      else { const s = snapWidget(o, o.x, o.y); o.x = s.x; o.y = s.y; } // sem espaço na tela: lugar livre mais perto
      moveWin(o); moved = true; push(o, depth + 1);
    }
  };
  push(me, 0);
  if (moved) save();
}
// arruma todos em colunas certinhas no lado direito da tela (os grandes primeiro), com o mesmo espaço entre eles
function arrangeWidgets() {
  const wa = screen.getPrimaryDisplay().workArea;
  const list = state.widgets.slice().sort((a, b) => { const A = cardRect(a, 0, 0), B = cardRect(b, 0, 0); return B.width * B.height - A.width * A.height; });
  let right = wa.x + wa.width - WGAP, top = wa.y + WGAP, colW = 0;
  for (const w of list) {
    const c = cardRect(w, 0, 0), p = padOf(w);
    if (top + c.height > wa.y + wa.height - WGAP && top > wa.y + WGAP) { right -= colW + WGAP; top = wa.y + WGAP; colW = 0; } // coluna cheia: começa outra à esquerda
    colW = Math.max(colW, c.width); w.x = Math.round(right - c.width - p); w.y = Math.round(top - p); top += c.height + WGAP;
  }
  save(); for (const w of state.widgets) moveWin(w);
}/* ---------------- janelas de widget ---------------- */
function openWidget(w) {
  ensureVisible(w);
  const { width, height } = winSize(w);
  const win = new BrowserWindow({
    x: Math.round(w.x), y: Math.round(w.y), width, height,
    frame: false, transparent: true, resizable: false, maximizable: false, minimizable: false,
    fullscreenable: false, skipTaskbar: true, hasShadow: false, show: false,
    alwaysOnTop: !!state.settings.alwaysOnTop, backgroundColor: '#00000000',
    title: TYPES[w.type] || 'Widget', icon: ICON,
    webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
  });
  win.loadFile(page('widget.html'), { query: { id: w.id } });
  const pinned = () => { const ww = find(w.id); return pinMode() && !(ww && ww.floating); };
  win.once('ready-to-show', () => { if (!hidden) win.showInactive(); applyFloat(w.id); });
  win.on('focus', () => { if (pinned()) setTimeout(() => desk.sendToBack(win), 30); });
  win.on('blur', () => { if (pinned()) desk.sendToBack(win); });
  let mt;
  win.on('move', () => {
    if (win.__snapping) return;
    clearTimeout(mt);
    const settle = () => {
      if (win.isDestroyed()) return;
      // ainda segurando o mouse (só pausou no meio do arraste): espera soltar
      let down = false; try { down = desk.available() && desk.isDown(0x01); } catch { /* */ }
      if (down) { mt = setTimeout(settle, 120); return; }
      let [x, y] = win.getPosition(); const ww = find(w.id);
      // ao soltar: gruda alinhado nas bordas dos outros widgets e da tela, sem ficar em cima de outro
      if (ww && state.settings.snapWidgets !== false) { const p = snapWidget(ww, x, y); if (p.x !== x || p.y !== y) { win.__snapping = true; win.setPosition(p.x, p.y, true); x = p.x; y = p.y; setTimeout(() => { win.__snapping = false; }, 400); } }
      if (ww && (ww.x !== x || ww.y !== y)) { ww.x = x; ww.y = y; save(); }
    };
    mt = setTimeout(settle, 250);
  });
  win.on('system-context-menu', (e) => { e.preventDefault(); widgetMenu(w.id, win); });
  win.on('closed', () => { if (wins.get(w.id) === win) wins.delete(w.id); });
  wins.set(w.id, win);
}
function resizeWidget(w) {
  const win = wins.get(w.id); if (!win || win.isDestroyed()) return;
  const { width, height } = winSize(w);
  win.setResizable(true); win.setBounds({ x: w.x, y: w.y, width, height }); win.setResizable(false);
}
function pinMode() { return !!(state.settings.pinDesktop && !state.settings.alwaysOnTop && desk.available()); }
function applyFloat(id) {
  const w = find(id); const win = wins.get(id); if (!w || !win || win.isDestroyed()) return;
  if (w.floating) { desk.unpin(win); win.setAlwaysOnTop(true, 'floating'); win.moveTop(); }
  else { win.setAlwaysOnTop(!!state.settings.alwaysOnTop); if (pinMode()) desk.pin(win); else desk.unpin(win); }
}
function applyPinning() { for (const id of wins.keys()) applyFloat(id); }

/* tecla modificadora segurada → avisa os widgets (para clique/arrastar/rodinha) */
let modWas = false;
function pollMods() {
  if (!wins.size) return; // só os widgets usam: sem widget aberto, não consulta o teclado
  const down = desk.isDown(state.settings.modKey || 'Alt');
  if (down === modWas) return; modWas = down;
  for (const win of wins.values()) if (!win.isDestroyed()) win.webContents.send('mods', { down });
}
/* atalho para trazer widgets à frente (configurável) */
let frontKeyReg = null;
function registerFrontKey(acc) {
  if (frontKeyReg) { try { globalShortcut.unregister(frontKeyReg); } catch { /* */ } frontKeyReg = null; }
  if (!acc) return true;
  let ok = false; try { ok = globalShortcut.register(acc, bringFront); } catch { ok = false; }
  if (ok) frontKeyReg = acc;
  return ok;
}
function bringFront() {
  if (pinMode()) {
    // presos na área de trabalho: mostra a área de trabalho (os widgets continuam visíveis)
    hidden = false; for (const win of wins.values()) if (!win.isDestroyed()) win.showInactive();
    if (process.platform === 'win32') require('child_process').spawn('powershell.exe', ['-NoProfile', '-Command', '(New-Object -ComObject Shell.Application).ToggleDesktop()'], { windowsHide: true });
    updateTray(); return;
  }
  hidden = false;
  for (const win of wins.values()) {
    if (win.isDestroyed()) continue;
    win.setAlwaysOnTop(true); win.showInactive(); win.moveTop();
    setTimeout(() => { if (!win.isDestroyed()) win.setAlwaysOnTop(!!state.settings.alwaysOnTop); }, 120);
  }
  updateTray();
}
function setHidden(v) {
  hidden = v;
  for (const win of wins.values()) if (!win.isDestroyed()) (v ? win.hide() : win.showInactive());
  updateTray();
}

/* ---------------- ações ---------------- */
function advance(r) {
  const step = r.repeat === 'weekly' ? 7 : 1; const d = new Date(r.when);
  do { d.setDate(d.getDate() + step); } while (d <= new Date());
  r.when = d.toISOString(); r.notified = false;
}
function apply(type, p = {}) {
  const S = state;
  switch (type) {
    case 'settings': {
      if ('notchName' in p) p = { ...p, notchName: String(p.notchName || '').trim().slice(0, 20) || 'Furana' }; // nome livre (até 20 letras)
      // trocou o nome: os comandos de atalho cuja frase era o nome antigo ("max" → câmera olha) passam a usar o nome novo
      if ('notchName' in p) {
        const old = String(S.settings.notchName || 'Furana').trim(), nu = p.notchName, kc = S.settings.voice && S.settings.voice.keyCmds;
        const low = (s) => String(s || '').trim().toLowerCase();
        if (low(old) !== low(nu) && kc && Array.isArray(kc.list) && kc.list.some((x) => String(x.say || '').split(/\s*[\/|]\s*/).some((q) => low(q) === low(old)))) {
          const list = kc.list.map((x) => ({ ...x, say: String(x.say || '').split(/(\s*[\/|]\s*)/).map((q) => (low(q) === low(old) ? nu : q)).join('') }));
          p = { ...p, voice: { ...(p.voice || {}), keyCmds: { ...((p.voice && p.voice.keyCmds) || {}), list } } };
        }
      }
      for (const k of Object.keys(p)) {
        const v = p[k];
        if (v && typeof v === 'object' && !Array.isArray(v) && S.settings[k] && typeof S.settings[k] === 'object') {
          S.settings[k] = { ...S.settings[k], ...v };
          for (const k2 of Object.keys(v)) if (v[k2] && typeof v[k2] === 'object' && !Array.isArray(v[k2])) S.settings[k][k2] = { ...(S.settings[k][k2] || {}), ...v[k2] };
        } else S.settings[k] = v;
      }
      if ('openKey' in p || 'talkKey' in p || 'frontKey' in p) registerKobiKeys();
      if ('ai' in p || 'perf' in p) {
        try { openmausbot.syncBrainMode().then(() => broadcast()).catch(() => {}); } catch { /* */ }
      }
      if ('discord' in p) { try { if (S.settings.discord.enabled === false) discordbot.stop(false); else discordbot.ensure(); } catch { /* */ } }
      if ('integr' in p || 'telegramBot' in p) { try { telegrambot.ensure().catch(() => {}); } catch { /* */ } }
      if ('showWidgets' in p) setTimeout(() => { if (S.settings.showWidgets) S.widgets.forEach((w) => { if (!wins.has(w.id)) openWidget(w); }); else for (const win of [...wins.values()]) if (!win.isDestroyed()) win.close(); }, 0);
      if ('alwaysOnTop' in p) for (const w of wins.values()) w.setAlwaysOnTop(!!p.alwaysOnTop);
      if ('alwaysOnTop' in p || 'pinDesktop' in p) applyPinning();
      if ('scale' in p) S.widgets.forEach(resizeWidget);
      if (p.welcome) { S.settings.launchAtStartup = true; setStartup(true); }
      if ('launchAtStartup' in p) setStartup(!!p.launchAtStartup);
      break;
    }
    case 'widget.add': {
      if (!S.settings.showWidgets) { S.settings.showWidgets = true; setTimeout(() => S.widgets.forEach((x) => { if (!wins.has(x.id)) openWidget(x); }), 0); }
      const w = { id: uid(), type: p.type, size: p.size || 'small', style: 'auto', data: p.data || {} };
      if (w.type === 'shortcuts') w.data.items = w.data.items || [];
      if (w.type === 'countdown' && !w.data.date) Object.assign(w.data, { title: 'Ano Novo', date: nextNewYear() });
      placeNew(w); S.widgets.push(w); openWidget(w);
      break;
    }
    case 'widget.update': {
      const w = find(p.id); if (!w) return;
      if (p.patch && ('cw' in p.patch || 'size' in p.patch) && state.settings.snapWidgets !== false) followStart(w); // guarda quem está grudado nele antes de mudar o tamanho
      if (p.patch && 'cw' in p.patch && 'ch' in p.patch && state.settings.snapWidgets !== false) snapSize(w, p.patch); // ímã também no tamanho: bordas na mesma linha dos outros
      if (p.patch && 'size' in p.patch && !('cw' in p.patch)) { w.cw = null; w.ch = null; }
      if (p.patch) Object.assign(w, p.patch);
      if (p.patch && p.patch.size === 'large' && !('cw' in p.patch) && w.type === 'tasks') { w.cw = 360; w.ch = 540; } // tarefas grande: mais alto, cabe abas + lista
      if (p.data) w.data = { ...w.data, ...p.data };
      if (p.patch && ('size' in p.patch || 'cw' in p.patch)) { resizeWidget(w); followMove(w); const id = w.id; clearTimeout(pushTimers.get(id)); pushTimers.set(id, setTimeout(() => { pushTimers.delete(id); FOLLOW.delete(id); pushAway(id); }, 450)); } // os grudados acompanham na hora; no fim, empurra quem ainda ficou embaixo

      if (p.patch && 'floating' in p.patch) applyFloat(w.id);
      break;
    }
    case 'widget.remove': {
      const win = wins.get(p.id); if (win && !win.isDestroyed()) win.close();
      S.widgets = S.widgets.filter((w) => w.id !== p.id);
      break;
    }
    case 'widgets.front': bringFront(); return;
    case 'widgets.arrange': arrangeWidgets(); return;
    case 'layout.reset': {
      for (const win of wins.values()) if (!win.isDestroyed()) win.close();
      wins.clear(); S.widgets = defaultWidgets(); S.widgets.forEach(openWidget);
      break;
    }
    case 'task.add': {
      if (!String(p.text || '').trim()) return;
      const t = {
        id: uid(), text: String(p.text).trim(), done: false, priority: p.priority || 0, list: p.list || null,
        due: p.due || null, dueTime: !!p.dueTime, remindBefore: p.remindBefore ?? (p.due && p.dueTime ? 0 : null),
        alarm: !!p.alarm, repeat: p.repeat || 'none', notes: p.notes || '', subtasks: [], starred: !!p.starred,
        created: Date.now(), completedAt: null, notified: false,
      };
      S.tasks.push(t); break;
    }
    case 'task.toggle': {
      const t = S.tasks.find((x) => x.id === p.id); if (!t) return;
      if (!t.done && t.repeat && t.repeat !== 'none' && t.due) {
        // tarefa recorrente: registra conclusão e agenda a próxima
        S.completions = S.completions || []; S.completions.push({ at: Date.now(), list: t.list });
        const d = new Date(t.due); const now = new Date();
        do {
          if (t.repeat === 'daily') d.setDate(d.getDate() + 1);
          else if (t.repeat === 'weekly') d.setDate(d.getDate() + 7);
          else if (t.repeat === 'monthly') d.setMonth(d.getMonth() + 1);
          else d.setDate(d.getDate() + 1);
        } while (d < now);
        t.due = d.toISOString(); t.notified = false; t.snoozeUntil = null;
        (t.subtasks || []).forEach((s2) => { s2.done = false; });
      } else {
        t.done = !t.done; t.completedAt = t.done ? Date.now() : null;
      }
      if (t.done || (t.repeat && t.repeat !== 'none')) addXp(10, 'tarefa');
      break;
    }
    case 'note.add': if (!String(p.text || '').trim()) return; (S.notes = S.notes || []).push({ id: uid(), text: String(p.text).trim(), at: Date.now() }); addXp(2); break;
    case 'note.remove': S.notes = (S.notes || []).filter((x) => x.id !== p.id); break;
    case 'contact.set': { const n = String(p.name || '').trim().slice(0, 60); if (!n || !p.phone) return; S.contacts = (S.contacts || []).filter((c) => c.name.toLowerCase() !== n.toLowerCase()); S.contacts.push({ id: uid(), name: n, phone: String(p.phone).replace(/\D/g, '') }); S.contacts = S.contacts.slice(-300); break; }
    case 'contact.remove': { const n = String(p.name || '').trim().toLowerCase(); S.contacts = (S.contacts || []).filter((c) => c.name.toLowerCase() !== n); break; }
    case 'memory.add': { const t = String(p.text || '').trim().replace(/\s+/g, ' ').slice(0, 300); if (!t) return; S.memories = (S.memories || []).filter((x) => x.text.toLowerCase() !== t.toLowerCase()); S.memories.push({ id: uid(), text: t, at: Date.now() }); S.memories = S.memories.slice(-120); try { require('./obsidianmem').appendMemoryToVault(t, () => S); openmausbot.syncMemory(); } catch { /* */ } break; }
    case 'memory.remove': S.memories = (S.memories || []).filter((x) => x.id !== p.id); try { openmausbot.syncMemory(); } catch { /* */ } break;
    case 'memory.star': { const m = (S.memories || []).find((x) => x.id === p.id); if (m) m.star = !m.star; try { openmausbot.syncMemory(); } catch { /* */ } break; }
    case 'memory.clear': S.memories = []; try { openmausbot.syncMemory(); } catch { /* */ } break;
    case 'snippet.save': { if (!p.name || !p.text) return; S.snippets = (S.snippets || []).filter((x) => x.name.toLowerCase() !== String(p.name).toLowerCase()); S.snippets.push({ id: uid(), name: String(p.name).trim(), text: String(p.text) }); break; }
    case 'snippet.remove': S.snippets = (S.snippets || []).filter((x) => x.id !== p.id); break;
    case 'task.update': {
      const t = S.tasks.find((x) => x.id === p.id); if (!t) return;
      Object.assign(t, p.patch || {});
      if (p.patch && ('due' in p.patch || 'remindBefore' in p.patch || 'alarm' in p.patch)) { t.notified = false; t.snoozeUntil = null; }
      break;
    }
    case 'subtask.add': { const t = S.tasks.find((x) => x.id === p.id); if (!t || !String(p.text || '').trim()) return; (t.subtasks = t.subtasks || []).push({ id: uid(), text: String(p.text).trim(), done: false }); break; }
    case 'subtask.toggle': { const t = S.tasks.find((x) => x.id === p.id); const s2 = t && (t.subtasks || []).find((x) => x.id === p.sid); if (s2) s2.done = !s2.done; break; }
    case 'subtask.remove': { const t = S.tasks.find((x) => x.id === p.id); if (t) t.subtasks = (t.subtasks || []).filter((x) => x.id !== p.sid); break; }
    case 'list.add': if (!String(p.name || '').trim()) return; S.lists.push({ id: uid(), name: String(p.name).trim(), color: p.color || '#5E5CE6' }); break;
    case 'list.update': { const l = S.lists.find((x) => x.id === p.id); if (l) Object.assign(l, p.patch || {}); break; }
    case 'list.remove': S.lists = S.lists.filter((x) => x.id !== p.id); S.tasks.forEach((t) => { if (t.list === p.id) t.list = null; }); break;
    case 'focus.log': S.focusLog.push({ at: Date.now(), minutes: Number(p.minutes) || 0, task: p.task || null }); if (S.focusLog.length > 2000) S.focusLog.shift(); break;
    case 'task.remove': S.tasks = S.tasks.filter((x) => x.id !== p.id); break;
    /* hábitos */
    case 'habit.inc': {
      const h = S.habits.find((x) => x.id === p.id); if (!h) return;
      const d = new Date(); const k = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
      h.log = h.log || {}; h.log[k] = Math.max(0, (h.log[k] || 0) + (p.delta || 1)); if ((p.delta || 1) > 0) addXp(5, 'hábito'); break;
    }
    case 'habit.add': if (!String(p.name || '').trim()) return; S.habits.push({ id: uid(), name: String(p.name).trim(), icon: p.icon || '⭐', goal: Math.max(1, Number(p.goal) || 1), unit: p.unit || 'vez', log: {} }); break;
    case 'habit.remove': S.habits = S.habits.filter((x) => x.id !== p.id); break;
    /* cronômetros e timers */
    case 'timer.add': {
      const name = String(p.name || '').trim() || (p.stopwatch ? 'Cronômetro' : 'Timer');
      if (p.stopwatch) S.timers.push({ id: uid(), name, type: 'stopwatch', startAt: Date.now(), elapsed: 0, paused: false });
      else { const ms = Math.max(1, Number(p.minutes) || 5) * 60000; S.timers.push({ id: uid(), name, type: 'timer', total: ms, endAt: Date.now() + ms, remaining: ms, paused: false, done: false }); }
      break;
    }
    case 'timer.toggle': {
      const t = S.timers.find((x) => x.id === p.id); if (!t) return;
      if (t.type === 'timer') { if (t.paused) { t.endAt = Date.now() + t.remaining; t.paused = false; } else { t.remaining = Math.max(0, t.endAt - Date.now()); t.paused = true; } }
      else if (t.paused) { t.startAt = Date.now(); t.paused = false; } else { t.elapsed += Date.now() - t.startAt; t.paused = true; }
      break;
    }
    case 'timer.snooze': { const t = S.timers.find((x) => x.id === p.id); if (t) { t.endAt = Date.now() + (p.minutes || 5) * 60000; t.done = false; t.paused = false; } break; }
    case 'timer.remove': S.timers = S.timers.filter((x) => x.id !== p.id); break;
    case 'task.clearDone': S.tasks = S.tasks.filter((x) => !x.done); break;
    case 'reminder.add':
      if (!String(p.text || '').trim() || isNaN(new Date(p.when))) return;
      S.reminders.push({ id: uid(), text: String(p.text).trim(), when: new Date(p.when).toISOString(), repeat: p.repeat || 'none', notified: false, alarm: !!p.alarm });
      break;
    case 'reminder.snooze': { const r = S.reminders.find((x) => x.id === p.id); if (r) { r.when = new Date(Date.now() + (p.minutes || 5) * 60000).toISOString(); r.notified = false; } break; }
    case 'task.snooze': { const t = S.tasks.find((x) => x.id === p.id); if (t) { t.snoozeUntil = Date.now() + (p.minutes || 5) * 60000; t.notified = false; } break; }
    case 'reminder.remove': S.reminders = S.reminders.filter((x) => x.id !== p.id); break;
    case 'reminder.complete': {
      const r = S.reminders.find((x) => x.id === p.id); if (!r) return;
      if (r.repeat === 'daily' || r.repeat === 'weekly') advance(r); else S.reminders = S.reminders.filter((x) => x !== r);
      break;
    }
    /* alarmes (despertador) */
    case 'alarm.add': {
      const time = String(p.time || '').trim();
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return;
      const days = [...new Set((Array.isArray(p.days) ? p.days : []).map(Number).filter((n) => n >= 0 && n <= 6))].sort();
      (S.alarms = S.alarms || []).push({
        id: uid(), label: String(p.label || '').trim().slice(0, 60) || 'Alarme', time, days, enabled: true,
        lastFiredAt: 0, snoozedUntil: 0, date: /^\d{4}-\d{2}-\d{2}$/.test(String(p.date || '')) ? String(p.date) : '',
        ringing: false, ringingAt: 0, created: Date.now(),
      });
      break;
    }
    case 'alarm.remove': { closeAlarmWin('alarm', p.id); S.alarms = (S.alarms || []).filter((a) => a.id !== p.id); break; }
    case 'alarm.toggle': {
      const a = (S.alarms || []).find((x) => x.id === p.id); if (!a) return;
      a.enabled = !a.enabled;
      if (!a.enabled) { a.ringing = false; a.ringingAt = 0; a.snoozedUntil = 0; closeAlarmWin('alarm', a.id); }
      break;
    }
    case 'alarm.snooze': {
      const a = (S.alarms || []).find((x) => x.id === p.id); if (!a) return;
      a.ringing = false; a.ringingAt = 0; a.snoozedUntil = Date.now() + Math.max(1, Math.min(120, Number(p.minutes) || 5)) * 60000;
      closeAlarmWin('alarm', a.id);
      break;
    }
    case 'alarm.dismiss': {
      const a = (S.alarms || []).find((x) => x.id === p.id); if (!a) return;
      a.ringing = false; a.ringingAt = 0; a.snoozedUntil = 0;
      closeAlarmWin('alarm', a.id);
      break;
    }
    case 'alarm.test': {
      const a = (S.alarms || []).find((x) => x.id === p.id); if (!a) return;
      a.ringing = true; a.ringingAt = Date.now(); a.lastFiredAt = Date.now();
      ringAlarm(a);
      break;
    }
    case 'shortcut.remove': { const w = find(p.id); if (!w) return; w.data.items = (w.data.items || []).filter((i) => i.id !== p.sid); break; }
    default: return;
  }
  save(); broadcast(); updateTray(); syncNotifWatcher(); syncNotch(); syncMusic();
}

/* ---------------- modo entalho ---------------- */
let notchWin = null, eyeTimer = null, lastEye = '';
const NOTCH_W = 840, NOTCH_H = 570;
const IS_LINUX = process.platform === 'linux';
// em qual monitor o entalho fica (dá para arrastar para o monitor 2); se o monitor sumir, volta para o principal
function notchDisplay() { const id = state.settings.notchCfg.displayId; return (id && screen.getAllDisplays().find((d) => String(d.id) === String(id))) || screen.getPrimaryDisplay(); }
function notchWidth() { return NOTCH_W; }
function notchHeight() { return NOTCH_H; }
// o deslocamento salvo nunca joga o entalho para fora da tela (ex.: a resolução diminuiu ou trocou de monitor)
function notchX() { const b = notchDisplay().bounds; const cor = state.settings.notchCfg.corner; if (cor === 'left') return b.x; if (cor === 'right') return b.x + b.width - NOTCH_W; /* no canto: colado na borda */ const lim = Math.max(0, b.width / 2 - 200); const off = Math.max(-lim, Math.min(lim, Number(state.settings.notchCfg.offsetX) || 0)); return Math.round(b.x + b.width / 2 - NOTCH_W / 2 + off); }
// MacBook com entalho de câmera (Air/Pro de 2021 em diante): a barra de menus é mais alta (~37 pt contra ~25 pt).
// Aí o entalho fechado do Furana fica mais largo que a câmera, com o Furana de um lado e a hora do outro (contornando a câmera).
function hwNotchInfo() {
  if (!MAC.IS_MAC) return null;
  try { const d = notchDisplay(); const mb = d.workArea.y - d.bounds.y; if (state.settings.notchCfg.offsetY > 0) return null; return mb >= 32 ? { h: mb } : null; } catch { return null; }
}
let hwNotchHooked = false;
function sendHwNotch() {
  notch({ hwNotch: hwNotchInfo() || false });
  if (!hwNotchHooked) { hwNotchHooked = true; for (const ev of ['display-metrics-changed', 'display-added', 'display-removed']) screen.on(ev, () => setTimeout(sendHwNotch, 300)); } // trocou de monitor (ex.: ligou um monitor externo sem entalho)
}
// deslocamento para baixo (ex.: no Mac, para a ilha ficar abaixo da barra de menus); perto do topo gruda no topo
// (só no Mac: no Windows o entalho fica sempre colado no topo, mesmo que tenha ficado algum deslocamento salvo)
function notchY() { const b = notchDisplay().bounds; if (!MAC.IS_MAC) return b.y; const off = Math.max(0, Math.min(Math.min(400, b.height - 200), Number(state.settings.notchCfg.offsetY) || 0)); return Math.round(b.y + off); }
let notchDrag = null, shelfHot = false, cornerHot = false, cornerSince = 0, notchAway = 0;
let notchMouseIgnored = true, notchWasInHit = false, notchPlaying = false;
let notchHit = { visible: false, open: false, bubble: false, rect: null };

function setNotchIgnoreMouse(ignore) {
  if (!notchWin || notchWin.isDestroyed()) return;
  const want = !!ignore;
  if (want === notchMouseIgnored) return;
  notchMouseIgnored = want;
  try {
    if (IS_LINUX) notchWin.setIgnoreMouseEvents(want);
    else notchWin.setIgnoreMouseEvents(want, want ? { forward: true } : undefined);
  } catch { /* */ }
}

function isCursorInNotchHit(c, nb) {
  if (!notchHit || !notchHit.visible || !notchHit.rect) return false;
  const r = notchHit.rect;
  if (r.w <= 0 || r.h <= 0) return false;
  const pad = notchHit.open ? 2 : 0;
  const x1 = nb.x + r.x - pad;
  const y1 = nb.y + r.y - pad;
  const x2 = nb.x + r.x + r.w + pad;
  const y2 = nb.y + r.y + r.h + pad;
  return c.x >= x1 && c.x <= x2 && c.y >= y1 && c.y <= y2;
}

function syncNotchMouse(cArg, nbArg) {
  if (!notchWin || notchWin.isDestroyed()) return false;
  if (notchDrag || shelfHot || notchPlaying) {
    setNotchIgnoreMouse(false);
    return true;
  }
  const c = cArg || screen.getCursorScreenPoint();
  const nb = nbArg || notchWin.getBounds();
  const inHit = isCursorInNotchHit(c, nb);
  setNotchIgnoreMouse(!inHit);
  if (IS_LINUX && inHit !== notchWasInHit) {
    notchWasInHit = inHit;
    try {
      if (inHit) notchWin.webContents.send('notch', { hoverEnter: { x: c.x - nb.x, y: c.y - nb.y } });
      else notchWin.webContents.send('notch', { hoverLeave: true });
    } catch { /* */ }
  } else {
    notchWasInHit = inHit;
  }
  return inHit;
}

function syncNotch() {
  if (process.env.DW_CAPTURE) return;
  if (notchWin && !notchWin.isDestroyed() && !notchDrag) {
    const [x, y] = notchWin.getPosition(); const [w, h] = notchWin.getSize();
    const nx = notchX(), ny = notchY(), nw = notchWidth(), nh = notchHeight();
    if (w !== nw || h !== nh) notchWin.setBounds({ x: nx, y: ny, width: nw, height: nh });
    else if (x !== nx || y !== ny) notchWin.setPosition(nx, ny);
  }
  if (state.settings.notch && !notchWin) {
    const b = notchDisplay().bounds;
    notchWin = new BrowserWindow({
      x: notchX(), y: notchY(), width: notchWidth(), height: notchHeight(),
      frame: false, transparent: true, resizable: false, movable: true, skipTaskbar: true, hasShadow: false, show: false,
      alwaysOnTop: true, minimizable: false, maximizable: false, fullscreenable: false, backgroundColor: '#00000000', title: 'Entalho', icon: ICON,
      enableLargerThanScreen: MAC.IS_MAC, // no Mac: deixa a janela subir para a barra de menus (senão o macOS empurra ela para baixo da barra)
      webPreferences: { preload: PRELOAD, contextIsolation: true, backgroundThrottling: false },
    });
    notchWin.setAlwaysOnTop(true, 'screen-saver');
    try { notchWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true }); } catch { /* */ }
    notchMouseIgnored = false;
    notchWasInHit = false;
    notchHit = { visible: false, open: false, bubble: false, rect: null };
    setNotchIgnoreMouse(true);
    notchWin.loadFile(page('notch.html'));
    // clique direito nas respostas: copiar texto, link ou imagem (antes não dava para copiar nada do entalho)
    notchWin.webContents.on('context-menu', (_e, p) => {
      const T = []; const wc = notchWin.webContents;
      if (p.selectionText && p.selectionText.trim()) T.push({ label: 'Copiar', role: 'copy' });
      if (p.linkURL) T.push({ label: 'Copiar link', click: () => clipboard.writeText(p.linkURL) }, { label: 'Abrir link', click: () => shell.openExternal(p.linkURL) });
      if (p.mediaType === 'image' && p.srcURL) T.push({ label: 'Copiar imagem', click: () => wc.copyImageAt(p.x, p.y) }, { label: 'Copiar endereço da imagem', click: () => clipboard.writeText(p.srcURL) });
      if (p.isEditable) T.push({ label: 'Colar', role: 'paste' }, { label: 'Recortar', role: 'cut' }, { label: 'Selecionar tudo', role: 'selectAll' });
      if (T.length) Menu.buildFromTemplate(T).popup({ window: notchWin });
    });
    notchWin.once('ready-to-show', () => {
      notchWin.showInactive();
      notchWin.setAlwaysOnTop(true, 'screen-saver');
      if (IS_LINUX) { try { notchWin.moveTop(); } catch { /* */ } }
      // Mac: o entalho fica NA barra de menus (como o recorte da câmera do MacBook), não embaixo dela
      if (MAC.IS_MAC) { const ny = notchY(); notchWin.setBounds({ x: notchX(), y: ny, width: NOTCH_W, height: NOTCH_H }); setTimeout(() => { if (notchWin && !notchWin.isDestroyed() && notchWin.getBounds().y !== ny) notchWin.setPosition(notchX(), ny); }, 300); }
      sendHwNotch();
    });
    notchWin.on('closed', () => { notchWin = null; clearInterval(eyeTimer); });
    // olhos do mascote seguem o mouse
    eyeTimer = setInterval(() => {
      if (!notchWin || notchWin.isDestroyed()) return;
      const c = screen.getCursorScreenPoint(); const nb = notchWin.getBounds();
      const cor = state.settings.notchCfg.corner;
      const offX = Number(state.settings.notchCfg.offsetX) || 0;
      const shapeCenterX = cor === 'left' ? nb.x + 120 : cor === 'right' ? nb.x + nb.width - 120 : nb.x + nb.width / 2 + offX;
      const dx = c.x - shapeCenterX, dy = c.y - (nb.y + 18);
      const inHit = syncNotchMouse(c, nb);
      // garantia de fechar: o mouse ficou 0,5 s fora da área visível do entalho → avisa
      { const out = !inHit;
        if (!out) notchAway = 0; else if (!notchAway) notchAway = Date.now(); else if (notchAway > 0 && Date.now() - notchAway > 500) { notchAway = -1; notchWin.webContents.send('notch', { away: true }); } }
      // arrastando um arquivo/imagem até o entalho: a janela passa a aceitar o mouse para receber o "soltar"
      // (com o mouse ignorado o Windows/Mac não entregam o arquivo para ela)
      if (!notchDrag) {
        let down = false; try { down = MAC.IS_MAC ? MAC.mouseDown() : desk.isDown(0x01); } catch { down = false; }
        const near = Math.abs(dx) < 200 && c.y >= nb.y && c.y < nb.y + 60;
        if (down && near && !shelfHot) { shelfHot = true; setNotchIgnoreMouse(false); notchWin.webContents.send('notch', { shelfHot: true }); }
        else if (shelfHot && !down) { shelfHot = false; notchWin.webContents.send('notch', { shelfHot: false }); syncNotchMouse(c, nb); }
      }
      // entalho no canto: acorda SOMENTE encostando na borda extrema do cantinho (2px) para nunca bloquear o botão X dos apps
      { if ((cor === 'left' || cor === 'right') && !fsHidden && !notchHit.open) {
          const db = notchDisplay().bounds;
          const atSide = (cor === 'left' ? c.x <= db.x + 2 : c.x >= db.x + db.width - 3) && c.y >= db.y && c.y <= db.y + 42;
          const atTop = c.y <= db.y + 1 && (cor === 'left' ? c.x <= db.x + 24 : c.x >= db.x + db.width - 24);
          const hot = atSide || atTop;
          if (!hot) { cornerHot = false; cornerSince = 0; }
          else if (!cornerHot) {
            if (!cornerSince) cornerSince = Date.now();
            else if (Date.now() - cornerSince >= 350) { cornerHot = true; notchWin.webContents.send('notch', { cornerWake: true }); }
          }
        }
      }
      // modo invisível (ghost) no centro: acorda somente encostando no pixel do topo sobre o entalho
      if (IS_LINUX && state.settings.notchCfg.ghost && !cor && !fsHidden && !notchHit.visible && !notchHit.open) {
        const db = notchDisplay().bounds;
        if (c.y <= db.y + 2 && Math.abs(dx) <= 95) {
          notchWin.webContents.send('notch', { ghostWake: true });
        }
      }
      const key = `${Math.round(dx / 8)},${Math.round(dy / 8)}`; if (key === lastEye) return; lastEye = key;
      notchWin.webContents.send('notch', { eye: { dx, dy } });
    }, 30);
    syncMusic();
  } else if (!state.settings.notch && notchWin) { notchWin.close(); notchWin = null; syncMusic(); }
}
/* ---------------- Furana: cérebro, voz, celular, painel ---------------- */
const ai = require('./ai');
const phone = require('./phone');
const email = require('./email');
let panelWin = null, voicePort = 0, fsHidden = false;
let testWin = null; // janela escondida dos testes (DW_CAPTURE com notch.html)
function notch(msg) { const w = notchWin && !notchWin.isDestroyed() ? notchWin : testWin; if (w && !w.isDestroyed()) w.webContents.send('notch', msg); }
function toPanel(ch, msg) { if (panelWin && !panelWin.isDestroyed()) panelWin.webContents.send(ch, msg); }
function openPanel(tab) {
  if (panelWin && !panelWin.isDestroyed()) {
    if (panelWin.isMinimized()) panelWin.restore();
    panelWin.show(); panelWin.focus(); if (tab) panelWin.webContents.send('tab', tab); return;
  }
  const isLightPanel = state && state.settings && state.settings.panelTheme === 'light';
  const panelBg = isLightPanel ? '#ffffff' : '#141414';
  const panelSym = isLightPanel ? '#0b0b0c' : '#f5f5f5';
  panelWin = new BrowserWindow({
    width: 1140, height: 760, minWidth: 940, minHeight: 620, show: false, title: APP_NAME, icon: ICON,
    titleBarStyle: 'hidden', titleBarOverlay: { color: panelBg, symbolColor: panelSym, height: 44 },
    backgroundColor: panelBg, webPreferences: { preload: PRELOAD, contextIsolation: true, webviewTag: true },
  });
  panelWin.setMenu(null);
  panelWin.loadFile(page('panel.html'), { query: { tab: tab || 'home' } });
  panelWin.once('ready-to-show', () => { panelWin.show(); setTimeout(() => notch({ micCheck: true }), 2500); });
  // depois de fechar as Configurações, o entalho confere se o microfone continua ouvindo (em alguns PCs ele parava)
  panelWin.on('closed', () => { panelWin = null; notch({ voicePause: false }); setTimeout(() => notch({ micCheck: true }), 800); setTimeout(() => notch({ micCheck: true }), 4000); });
}
// tela de ativação (instalação nova sem chave): nada mais do Furana abre até ativar
let activateWin = null;
function openActivate() {
  if (license.OPEN_BUILD) return; // build sem validação: nunca abre a tela de ativação
  if (activateWin && !activateWin.isDestroyed()) { activateWin.focus(); return; }
  if (!openActivate.ipc) {
    openActivate.ipc = true;
    ipcMain.handle('license:activate', async (e, input) => {
      // a tela tem dois campos (chave e e-mail da compra): vale o que funcionar; o e-mail tem preferência (licença pessoal)
      const o = input && typeof input === 'object' ? input : { [String(input || '').includes('@') ? 'email' : 'key']: input };
      const kv = String(o.key || '').trim(), ev = String(o.email || '').trim(); let k, id, email, fail = null, extra = {};
      if (ev.includes('@')) { // e-mail da compra: o servidor devolve a chave daquela pessoa
        const r = await license.fromEmail(ev);
        if (r.ok) { k = r.key; id = r.id; email = ev.toLowerCase(); } else { fail = r.why; if (r.why === 'devices') extra = { limite: r.limite, extras: r.extras }; }
      }
      if (!k && kv) {
        const ok = license.verify(kv);
        if (!ok) fail = fail || 'key';
        else if (license.LAUNCH_IDS.includes(ok.id)) fail = fail || 'launch'; // chave antiga compartilhada (vazou)
        else { const b = await license.bindKey(ok.id); if (b.ok) { k = kv; id = ok.id; email = ev.includes('@') ? ev.toLowerCase() : undefined; } else fail = fail || b.why; }
      }
      if (!k) return { ok: false, why: fail || 'key', ...extra };
      state.settings.license = { key: k, id, email, at: Date.now() }; blockSave = false; writeNow();
      setTimeout(() => { quitting = true; app.relaunch(); app.exit(0); }, 1200);
      return { ok: true };
    });
    // comprar acesso extra (mais computadores): só abre links de pagamento da Cakto
    ipcMain.on('license:extra', (_e, url) => { if (/^https:\/\/pay\.cakto\.com\.br\/[\w-]+$/.test(String(url || ''))) shell.openExternal(url); });
    ipcMain.on('license:buy', () => { const lk = String((state.settings.license || {}).link || ''); shell.openExternal(/^https:\/\/pay\.cakto\.com\.br\//.test(lk) ? lk : license.CHECKOUT); });
    // ✕ da tela de ativação: se o Furana já está liberado (abriu pelo botão "Ativar com e-mail"), só fecha a janela
    // relógio do PC errado quebra a ativação: abre direto a tela de Data e hora do sistema
    ipcMain.on('license:clock', () => { shell.openExternal(process.platform === 'darwin' ? 'x-apple.systempreferences:com.apple.Date-Time-Settings.extension' : 'ms-settings:dateandtime').catch(() => {}); });
    ipcMain.on('license:quit', () => { if (license.licensed(state.settings) && activateWin && !activateWin.isDestroyed()) { activateWin.close(); return; } quitting = true; app.quit(); });
  }
  activateWin = new BrowserWindow({
    width: 540, height: 450, resizable: false, maximizable: false, frame: false, transparent: true, show: false, center: true,
    title: 'Ativar o Furana', icon: ICON, backgroundColor: '#00000000', webPreferences: { preload: PRELOAD, contextIsolation: true },
  });
  // por que está pedindo ativação: chave antiga desativada ou compra reembolsada
  const l0 = state.settings.license || {};
  const q = (license.isLaunch(l0) || l0.legacy) ? { launch: '1' } : l0.revoked ? { revoked: '1', email: l0.email || '' } : (l0.expired || (l0.plano === 'mensal' && !license.licensed(state.settings))) ? { expired: '1', email: l0.email || '' } : {};
  activateWin.loadFile(page('activate.html'), { query: q });
  activateWin.once('ready-to-show', () => { activateWin.show(); activateWin.focus(); });
  activateWin.on('closed', () => { activateWin = null; if (!license.licensed(state.settings)) { quitting = true; app.quit(); } });
}
// tela de nome (primeira abertura): o app não segue sem saber como te chamar
let nameWin = null;
function openNameGate() {
  if (nameWin && !nameWin.isDestroyed()) { nameWin.focus(); return; }
  if (!openNameGate.ipc) {
    openNameGate.ipc = true;
    ipcMain.handle('name:set', (_e, input) => {
      const n = String(input || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
      if (!n) return { ok: false };
      state.settings.userName = n; state.settings.namePrompted = true; writeNow();
      setTimeout(() => {
        quitting = true;
        // AppImage: o binário real mora num mount temporário; reinicia pelo .AppImage (senão o relaunch falha)
        const rel = process.env.APPIMAGE ? { execPath: process.env.APPIMAGE, args: process.argv.slice(1) } : {};
        app.relaunch(rel); app.exit(0);
      }, 700);
      return { ok: true };
    });
    ipcMain.on('name:quit', () => { quitting = true; app.quit(); });
  }
  nameWin = new BrowserWindow({
    width: 480, height: 360, resizable: false, maximizable: false, frame: false, transparent: true, show: false, center: true,
    title: 'Bem-vindo', icon: ICON, backgroundColor: '#00000000', webPreferences: { preload: PRELOAD, contextIsolation: true },
  });
  nameWin.loadFile(page('name.html'));
  nameWin.once('ready-to-show', () => { nameWin.show(); nameWin.focus(); });
  nameWin.on('closed', () => { nameWin = null; if (!state.settings.namePrompted) { quitting = true; app.quit(); } });
}
// reembolso (ou chave usada num PC que não é dela): o servidor avisa e o Furana volta para a tela de ativação
// (sem internet continua funcionando). A chave antiga compartilhada de lançamento já não vale: license.licensed() recusa.
async function checkRevoked() {
  if (license.OPEN_BUILD) return; // build sem validação: não consulta o servidor
  const l = state.settings.license; if (!l || l.legacy || !l.id || process.env.DW_CAPTURE) return;
  const st = await license.status(l.id); if (!st) return; // sem internet: continua valendo
  if (st.revoked || st.foreign) { state.settings.license = { revoked: true, id: l.id, email: l.email, at: Date.now() }; writeNow(); quitting = true; app.relaunch(); app.exit(0); return; }
  // chave que o servidor não conhece (antiga/feita fora da compra): pede para ativar pelo e-mail da compra
  if (st.unknown) { state.settings.license = { legacy: true, email: l.email, at: Date.now() }; writeNow(); quitting = true; app.relaunch(); app.exit(0); return; }
  // assinatura mensal: guarda o plano e o vencimento (aparece em Minha conta); vencida = trava e pede para assinar
  if (st.plano === 'mensal') {
    if (st.expired) { state.settings.license = { ...l, expired: true, link: st.link || '' }; writeNow(); quitting = true; app.relaunch(); app.exit(0); return; }
    if (l.plano !== 'mensal' || l.ate !== st.ate) { state.settings.license = { ...l, plano: 'mensal', ate: st.ate || 0, link: st.link || '' }; save(); }
  }
}
// botão "Ativar com e-mail" no perfil (painel): abre a tela de ativação mesmo com o Furana já liberado
ipcMain.on('license:open', () => { try { openActivate(); } catch { /* */ } });
let onboardWin = null;
function openOnboarding() {
  if (onboardWin && !onboardWin.isDestroyed()) { onboardWin.focus(); return; }
  onboardWin = new BrowserWindow({
    width: 900, height: 640, resizable: false, maximizable: false, frame: false, transparent: true, show: false, center: true,
    title: 'Bem-vindo ao Furana', icon: ICON, backgroundColor: '#00000000', webPreferences: { preload: PRELOAD, contextIsolation: true },
  });
  onboardWin.loadFile(page('onboarding.html'));
  onboardWin.once('ready-to-show', () => { onboardWin.show(); onboardWin.focus(); });
  // a tela nova desliga a tecla de falar e pausa a escuta enquanto testa: se fechar por outro caminho (Alt+F4), devolve as duas
  const keyAntes = state.settings.talkKey || 'Ctrl+Alt+Space';
  onboardWin.on('closed', () => {
    onboardWin = null;
    try { if (!state.settings.talkKey) apply('settings', { talkKey: keyAntes }); } catch { /* */ }
    try { notch({ voicePause: false }); } catch { /* */ }
    if (!state.settings.onboarded) { apply('settings', { onboarded: true }); openPanel('home'); }
  });
}
// durante a apresentação do Furana a música continua, só mais baixa (volume só do Spotify, para não abaixar a voz dele);
// sem Spotify conectado, segue o normal (pausa/abaixa enquanto ele fala). O entalho avisa no fim ('seq:done') e o volume volta.
let seqVol = { prev: -1, orig: -1, t: null, how: '', startAt: 0 }, seqBusyAt = 0;
// volume da música que VOCÊ escolheu (pela voz, pela barrinha ou no Spotify via Furana): a apresentação nunca passa por cima dele
let musUser = { v: -1, at: 0 };
const isMusicApp = (n) => /spotify|deezer|tidal|amazon music|applemusic|youtube ?music/i.test(String(n || ''));
// Modo Furana: avisos direto para a tela cheia (ex.: volume mudou → indicador à esquerda com o ícone do programa)
function immSend(v) { try { if (immWin && !immWin.isDestroyed()) immWin.webContents.send('imm', v); } catch { /* */ } }
// Comandos de voz com atalho (câmera EMEET PIXY): os atalhos Alt+… são do EMEET STUDIO e só funcionam com ele aberto.
// Ele não abre sozinho com o Windows — em 06/12 fechou e "sumiu tudo" para o dono. Agora o Furana abre (minimizado) quando precisa.
const EMEET_EXE = path.join(process.env.ProgramFiles || 'C:\\Program Files', 'EMEET STUDIO', 'bin', '64bit', 'EMEET STUDIO.exe');
const procAberto = (img) => new Promise((ok) => { try { require('child_process').execFile('tasklist', ['/FI', 'IMAGENAME eq ' + img, '/NH', '/FO', 'CSV'], { windowsHide: true, timeout: 5000 }, (e, out) => ok(!e && String(out || '').toLowerCase().includes(img.toLowerCase()))); } catch { ok(false); } });
let emeetAbriuAt = 0;
async function emeetGarante(esperar) {
  try {
    if (process.platform !== 'win32' || !fs.existsSync(EMEET_EXE)) return false;
    if (await procAberto('EMEET STUDIO.exe')) return true;
    if (Date.now() - emeetAbriuAt > 30000) {
      emeetAbriuAt = Date.now(); seqLog('EMEET STUDIO fechado: abrindo para os atalhos da câmera');
      require('child_process').execFile('cmd.exe', ['/c', 'start "" /min "' + EMEET_EXE + '"'], { windowsHide: true, windowsVerbatimArguments: true, cwd: path.dirname(EMEET_EXE) }, () => {});
    }
    if (!esperar) return true;
    for (let i = 0; i < 30; i++) { await new Promise((r) => setTimeout(r, 500)); if (await procAberto('EMEET STUDIO.exe')) { await new Promise((r) => setTimeout(r, Math.max(0, 5000 - (Date.now() - emeetAbriuAt)))); return true; } } // espera abrir e achar a câmera
  } catch { /* */ }
  return false;
}
// com comandos de voz com atalho ligados: deixa o EMEET STUDIO aberto desde que o Furana liga (sem esperar o primeiro comando)
function emeetNoInicio() { try { const k = state.settings.voice && state.settings.voice.keyCmds; if (k && k.on && (k.list || []).some((x) => x && x.keys)) emeetGarante(false); } catch { /* */ } }
// volume SÓ da música: 1º pelo mixer do Windows (app Spotify — não precisa da conta conectada, foi o que falhou no teste
// do dono: o cartão mostrava subindo e o volume não subia); se não der, pela conta do Spotify (Premium). -1 = não deu.
const SEQ_APPS = ['Spotify', 'SpotifyWebHelper'];
async function seqVolGet() {
  if (process.platform === 'win32') for (const a of SEQ_APPS) { const v = await volume.app(a, -1).catch(() => -1); if (v >= 0) { seqVol.how = 'app:' + a; return v; } }
  const v = await music.spVolume().catch(() => -1); if (v >= 0) { seqVol.how = 'sp'; return v; } return -1;
}
async function seqVolSet(x) {
  x = Math.max(0, Math.min(100, Math.round(x)));
  if (String(seqVol.how).startsWith('app:')) { const r = await volume.app(seqVol.how.slice(4), x).catch(() => -1); if (r >= 0) return r; }
  return music.spVolume(x).catch(() => -1);
}
// abaixa/sobe em degraus (fade), não de uma vez
// registro da apresentação (volume da música etc.) para achar falhas: userData/jarvis-log.txt
function seqLog(m) { try { fs.appendFileSync(path.join(app.getPath('userData'), 'jarvis-log.txt'), new Date().toISOString() + ' ' + m + '\n'); } catch { /* */ } }
// volume do PC indo devagar até o alvo (0 = não mexe)
async function seqPcFade(tgt, why) {
  if (!(tgt > 0)) return;
  try { const mv = await volume.get(); if (!(mv >= 0)) return;
    // segurança: nunca sobe o volume do Windows mais de 25 pontos acima do que estava quando a rotina começou (home theater no 10 → no máximo 35, nunca 100)
    if (seqVol.pcBase >= 0 && tgt > seqVol.pcBase + 25) { seqLog('volume do PC limitado: pedia ' + tgt + ', estava ' + seqVol.pcBase); tgt = Math.min(tgt, seqVol.pcBase + 25); } if (tgt <= mv && why === 'final') return; seqLog('volume do PC (' + why + ') ' + mv + ' → ' + tgt); for (let i = 1; i <= 5; i++) { await volume.set(Math.round(mv + ((tgt - mv) * i) / 5)); await new Promise((ok) => setTimeout(ok, 160)); } } catch (e) { seqLog('volume do PC falhou: ' + (e && e.message)); }
}
async function seqMusicDown() {
  const cfg = seqVol.cfg || {};
  seqPcFade(cfg.pcTalk, 'enquanto fala'); // em paralelo
  try {
    const v = await seqVolGet(); seqLog('abaixar: volume atual ' + v + ' via ' + seqVol.how); if (!(v > 0)) return false;
    if (seqVol.prev < 0) seqVol.prev = v; seqVol.orig = seqVol.prev; seqVol.upDone = false;
    const low = cfg.mTalk == null ? 50 : cfg.mTalk; // barra "Música enquanto ele fala" (padrão 50%; 0 = não mexer)
    if (!(low > 0)) { clearTimeout(seqVol.t); seqVol.t = setTimeout(seqMusicUp, 180000); return true; }
    // 06/12: NUNCA sobe a música quando ele começa a falar. Antes, com a barra em 100% e o Spotify em 50, a música ia
    // para 100 na fala dele (e voltava a baixar depois) — o dono ouvia tudo ao contrário.
    if (v <= low) { seqLog('música já está em ' + v + ' (alvo ' + low + '): não mexe'); clearTimeout(seqVol.t); seqVol.t = setTimeout(seqMusicUp, 180000); return true; }
    for (const f of [0.75, 0.5]) { const x = Math.round(v * f); if (x > low) await seqVolSet(x); }
    const r = await seqVolSet(low); seqLog('abaixou para ' + low + ' (resposta ' + r + ')');
    clearTimeout(seqVol.t); seqVol.t = setTimeout(seqMusicUp, 180000); return true;
  } catch (e) { seqLog('abaixar falhou: ' + (e && e.message)); return false; }
}
async function seqMusicUp() {
  clearTimeout(seqVol.t); if (seqVol.upDone) return; seqVol.upDone = true; // o entalho avisa 2 vezes (final e fim): sobe só uma
  seqVol.prev = -1; seqBusyAt = Date.now(); setTimeout(() => { seqBusyAt = 0; }, 60000); // 1 min depois do fim: nada abaixa a música
  const cfg = seqVol.cfg || {};
  let p = cfg.mEnd == null ? 100 : cfg.mEnd; // barras "no final" (padrão: Spotify 100% e PC 100%; 0 = não mexer)
  const orig = seqVol.orig; seqVol.orig = -1;
  // você mudou o volume da música durante a apresentação ("volume 40"): fica o seu, não o da barra
  const seu = musUser.v >= 0 && seqVol.startAt && musUser.at >= seqVol.startAt;
  if (seu) { p = musUser.v; seqLog('você escolheu ' + p + '% durante a apresentação: fica esse'); }
  else if (!(p > 0) && orig > 0) p = orig; // barra em 0 ("não mexer"): devolve o volume de antes, em vez de deixar baixo
  seqLog('subir: alvo ' + p);
  seqPcFade(cfg.pcEnd == null ? 0 : cfg.pcEnd, 'final'); // padrão: não mexe no volume do Windows
  if (!(p > 0)) return;
  try {
    const cur = Math.max(0, await seqVolGet());
    if (seu && Math.abs(cur - p) <= 2) return; // já está no que você escolheu
    for (let i = 1; i <= 3; i++) { const r = await seqVolSet(cur + ((p - cur) * i) / 3); seqLog('subindo ' + Math.round(cur + ((p - cur) * i) / 3) + ' (resposta ' + r + ')'); } // cada passo leva ~0,3 s no Spotify
    for (let k = 0; k < 2; k++) { const now = await seqVolGet(); if (now >= p - 3) break; seqLog('conferindo: está ' + now + ', tentando de novo'); await new Promise((ok) => setTimeout(ok, 600)); await seqVolSet(p); }
  } catch (e) { seqLog('subir falhou: ' + (e && e.message)); }
}
// antes de começar: gera TODAS as falas da voz premium de uma vez (vão para o cache) → entre uma parte e outra não tem espera.
// Enquanto isso a música toca alta (é a abertura); quando estiver pronto, abaixa e ele começa a falar.
let seqPos = 0, seqRun = 0; // qual fala da rotina o entalho está tocando (para gerar só as próximas 2)
async function seqPrepare(seq) {
  const v = state.settings.voice; const t0 = Date.now(); seqVol.upDone = false; seqVol.startAt = t0; seqVol.orig = -1;
  seqVol.cfg = (seq.find((x) => x && x.vol) || {}).vol || {}; // volumes das barras da Apresentação (editor da rotina)
  // pedido do dono: começar a falar logo. Espera só as 2 primeiras falas ficarem prontas; o resto vai sendo gerado
  // enquanto ele fala (cada fala leva vários segundos, dá tempo de sobra; se alguma não estiver pronta, ela sai na hora mesmo)
  try {
    if (v.premium && (loadSecrets().fish || (state.settings.license || {}).id)) { // chave local (dono) ou servidor do Furana (clientes)
      const voice = v.premiumVoice || premiumMod.DEFAULT_VOICE, key = () => loadSecrets().fish, sp = v.premiumSpeed || 1, T = seq.map((x) => (x.clip || x.said ? '' : x.text)); // frases já gravadas (pacote) não gastam crédito nem esperam
      // clientes (servidor): UMA fala por vez — a 1ª pronta e começa; as outras vão sendo geradas uma atrás da outra
      // enquanto ele fala (gera em ~1,5 s, toca em 5–8 s). Assim cada pessoa ocupa só 1 vaga da Fish (aguenta muita gente junto).
      const w = loadSecrets().fish ? 3 : 1;
      // no máximo 2 falas à frente da que está tocando (o entalho avisa a posição em 'seq:pos'); desiste se a rotina parar
      seqPos = 0; const run = ++seqRun; const t1 = Date.now();
      const gate = async (k) => { while (k - seqPos > 2) { if (run !== seqRun || Date.now() - t1 > 300000) return false; await new Promise((r) => setTimeout(r, 200)); } return run === seqRun; };
      await Promise.race([premiumMod.prefetch(T.slice(0, w === 1 ? 1 : 2), voice, key, sp, w), new Promise((ok) => setTimeout(ok, 6000))]);
      premiumMod.prefetch(T.slice(w === 1 ? 1 : 2), voice, key, sp, w, w === 1 ? (k) => gate(k + 1) : null).catch(() => {});
    }
  } catch { /* fala sem pré-carregar */ }
  seqLog('pronto para falar em ' + (Date.now() - t0) + ' ms');
  const left = 1800 - (Date.now() - t0); if (left > 0) await new Promise((ok) => setTimeout(ok, left)); // abertura curtinha da música
  await seqMusicDown();
}
const premiumMod = require('./premium');
// rede de segurança: se o cérebro normal falhar, a resposta NUNCA fica em silêncio
async function chatFallback(text, why) {
  try {
    const st = state.settings.antigravity || {};
    if (st.enabled !== false && st.chatFallback !== false && antigravity.ready()) {
      const r = await antigravity.ask(text, { timeoutSec: 120 });
      if (r && r.ok && String(r.text || '').trim()) return { text: String(r.text).trim(), mood: 'happy', actions: [], via: 'Antigravity · ' + (r.model || '') };
    }
  } catch { /* segue para a mensagem amiga */ }
  console.error('kobiChat falhou:', why && (why.message || why));
  return { text: 'Desculpe, tive um probleminha para pensar agora. Pode repetir em instantes? Se continuar, confira a IA em Configurações → Cérebro.', mood: 'cry', actions: [] };
}
async function kobiChat(text, from, rid) {
  text = String(text || '').trim(); if (!text) return { text: '' };
  state.chat.push({ role: 'user', text, at: Date.now(), from: from || 'pc' });
  notch({ thinking: true });
  let r = null;
  const ombOn = from !== 'openmausbot' && (state.settings.openmausbot || {}).enabled !== false && openmausbot.status().installed;
  const readOnlyAsk = /\b(lista|listar|liste|mostra|mostrar|mostre|leia|ler|leia-me|verifica|verificar|confere|conferir|checa|checar|quais|qual|o que tem|abre|abrir)\b/i.test(text) && !/\b(cria|criar|crie|gera|gerar|gere|salva|salvar|escrev\w*|edita\w*|corrig\w*|faz|fazer|faça|monta\w*|apaga\w*|move\w*|renomeia\w*|instala\w*)\b/i.test(text);
  const needsTeam = ombOn && !readOnlyAsk && /\b(cria|criar|crie|gera|gerar|gere|faz|fazer|faça|escrev|monta|montar|salva|salvar|pdf|html|gr[aá]fico|planilha|script|c[oó]digo|relat[oó]rio|arquivo|site|p[aá]gina|pentest|vulnerabilidade|seguran[cç]a)\b/i.test(text);
  if (needsTeam) {
    try {
      const ombRes = await openmausbot.askAndWait(text, { from: from || 'notch', timeoutMs: 180000 });
      if (ombRes && ombRes.ok && String(ombRes.text || '').trim()) {
        r = { text: String(ombRes.text).trim(), mood: 'happy', actions: [] };
      }
    } catch { /* cai no fluxo normal */ }
  }
  if (!r) {
    try { r = await ai.chat(text); } catch (e) { r = await chatFallback(text, e); }
    const aiCant = r && /\b(n[aã]o consigo|n[aã]o posso|n[aã]o tenho acesso|n[aã]o disponho|no momento n[aã]o)\b/i.test(String(r.text || ''));
    if (aiCant && ombOn) {
      try {
        const ombRes = await openmausbot.askAndWait(text, { from: from || 'notch', timeoutMs: 180000 });
        if (ombRes && ombRes.ok && String(ombRes.text || '').trim()) {
          r = { text: String(ombRes.text).trim(), mood: 'happy', actions: [] };
        }
      } catch { /* segue */ }
    }
  }
  const aiErr = r && (r.error || /^(n[aã]o consegui falar com a ia|cole a chave|escolha um modelo|todas as ias gr[aá]tis est[aã]o no limite|a chave da|a .{1,30} est[aá] no limite)/i.test(String(r.text || '')));
  if (aiErr) { const alt = await chatFallback(text, null); if (alt && alt.via) r = alt; }
  if (!r || !String(r.text || '').trim()) r = await chatFallback(text, null);
  // rotina "Bom dia, Furana": vira uma apresentação em partes (fala + cartão deslizando), tocada pelo entalho
  const seq = ai.takeSeq ? ai.takeSeq() : null; if (seq && seq.length) { r.text = seq.map((x) => x.text).join(' '); await seqPrepare(seq); }
  state.chat.push({ role: 'kobi', text: r.text, mood: r.mood, at: Date.now(), actions: r.actions, sources: r.sources || [] });
  state.chat = state.chat.slice(-150); save();
  notch({ reply: { text: r.text, mood: r.mood, from: from || 'pc', actions: r.actions || [], simple: !!r.simple, rid: rid || 0, sources: r.sources || [], img: r.img || '', imgFrom: r.imgFrom || '', list: r.list || [], card: r.card || null, say: r.say || null, seq: seq && seq.length ? seq : null } });
  toPanel('chat', state.chat);
  setTimeout(() => memLearn(text, r.text).catch(() => {}), 800); // guarda automaticamente a conversa como memória (neurônio) no mapa
  return r;
}
// conversa vinda do Discord: usa o mesmo cérebro, mas sem falar no PC nem abrir o entalho
let curDiscordChan = '';
let discordQueue = Promise.resolve();
function stripDiscordMeta(t) {
  return String(t || '')
    .replace(/\n*\[Arquivo recebido pelo Discord e salvo em:[^\]]*\]/gi, '')
    .replace(/\n*\(Se precisar do conteúdo, use a ferramenta ler_arquivo com esse caminho\.\)/gi, '')
    .replace(/\n*\[Não consegui baixar[^\]]*\]/gi, '')
    .trim();
}
function discordChat(text, meta = {}) {
  const p = discordQueue.then(() => discordChatInner(text, meta), () => discordChatInner(text, meta));
  discordQueue = p.catch(() => {});
  return p;
}
async function discordChatInner(text, meta = {}) {
  text = String(text || '').trim(); if (!text) return { text: '' };
  const prevChan = curDiscordChan;
  curDiscordChan = String(meta.channelId || '');
  try {
  state.chat.push({ role: 'user', text, at: Date.now(), from: 'discord' });
  let r = null;
  try { r = await ai.chat(text); } catch (e) { r = await chatFallback(text, e); }
  const aiErr = r && (r.error || /^(n[aã]o consegui falar com a ia|cole a chave|escolha um modelo|todas as ias gr[aá]tis est[aã]o no limite|a chave da|a .{1,30} est[aá] no limite)/i.test(String(r.text || '')));
  if (aiErr) { const alt = await chatFallback(text, null); if (alt && alt.via) r = alt; }
  if (!r || !String(r.text || '').trim()) r = await chatFallback(text, null);
  let out = String(r.text || '').trim();
  const src = (r.sources || []).filter((x) => x && x.url).slice(0, 3);
  if (src.length) out += '\n\n' + src.map((x) => `• [${String(x.title || x.host || 'fonte').slice(0, 90)}](${x.url})`).join('\n');
  state.chat.push({ role: 'kobi', text: out, mood: r.mood, at: Date.now(), actions: r.actions });
  state.chat = state.chat.slice(-150); save();
  try { toPanel('chat', state.chat); } catch { /* */ }
  if (r && r.heavy && r.heavy.promise && meta.channelId) {
    r.heavy.promise.then((res) => {
      const msg = res && res.ok
        ? `✅ Terminei a tarefa: ${String(res.text || '').replace(/\s+/g, ' ').trim().slice(0, 1500) || 'concluída.'}`
        : `⚠️ Não consegui terminar: ${String((res && res.error) || 'erro desconhecido').slice(0, 600)}`;
      return discordbot.sendChannel(String(meta.channelId), msg);
    }).catch(() => { });
  }
  setTimeout(() => memLearn(text, out).catch(() => { }), 800);
  return { text: out };
  } finally {
    curDiscordChan = prevChan;
  }
}
// memória automática: toda conversa relevante vira um "neurônio" no mapa de memória (Obsidian),
// funcionando com nuvem (Groq/OpenAI), Ollama local ou resumo automático instantâneo (sem precisar de chave)
let memLearnAt = 0;
const MEM_NOISE_RE = /^(oi|ola|olá|ei|hey|ok|okay|sim|nao|não|valeu|obrigad[oa]|tchau|ate mais|até mais|mhm+|hum+|ah+|ouvindo|testando|teste|que horas sao|que horas são|que dia e hoje|que dia é hoje|voce esta me ouvindo|você está me ouvindo|tudo bem|for this|what you|abre este)\b[.!?…\s]*$/i;
function nrmMem(x) { return String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }
function addMemoryUnique(t) {
  t = String(t || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (t.split(' ').length < 2) return null;
  const k = nrmMem(t);
  if (!k || k.length < 6) return null;
  if ((state.memories || []).some((m) => { const mk = nrmMem(m.text); return mk === k || mk.includes(k) || k.includes(mk); })) return null;
  apply('memory.add', { text: t });
  const added = (state.memories || [])[state.memories.length - 1];
  return added || null;
}
function fallbackConvMemory(userText, replyText) {
  const u = String(userText || '').replace(/\s+/g, ' ').trim();
  const r = String(replyText || '').replace(/[*_#`•]/g, '').replace(/\s+/g, ' ').trim();
  if (!u || u.length < 6 || u.split(/\s+/).length < 2 || MEM_NOISE_RE.test(u)) return '';
  const isQ = /\?$/.test(u) || /^(qual|quais|quem|como|onde|quando|quanto|quantos|quantas|o que|por que|porque|que dia)\b/i.test(nrmMem(u));
  if (isQ && r && r.length >= 12 && !/^(desculpe|nao consegui|não consegui|para qual)/i.test(nrmMem(r))) {
    const first = r.split(/(?<=[.!?])\s+/)[0].replace(/,?\s*senhor[.!?]*$/i, '').replace(/[.!?]+$/, '').trim();
    if (first.length >= 12 && first.length <= 105 && !/^(tudo depende|claro|com certeza|sim|nao|não)/i.test(nrmMem(first))) {
      return first;
    }
  }
  const cleanU = u.replace(/^[a-zà-ÿ]/, (c) => c.toUpperCase()).replace(/[.!?]+$/, '').trim();
  return cleanU.length <= 105 ? cleanU : cleanU.slice(0, 102) + '…';
}
async function memLearn(text, reply) {
  if (state.settings.memoryOn === false) return;
  text = stripDiscordMeta(text);
  reply = String(reply || '').trim();
  if (!text || text.length < 6 || text.length > 500 || MEM_NOISE_RE.test(text)) return;
  if (Date.now() - memLearnAt < 1500) return;
  memLearnAt = Date.now();

  const L = state.memories || []; const known = L.slice(-30).map((m) => m.text).join('; ');
  const sys = `Você cria MEMÓRIAS curtas (1 linha) para o mapa mental (estilo Obsidian) do usuário a partir da conversa dele com o assistente. Extraia 1 fato ou resumo curto da conversa em português (até 95 caracteres): gostos, pessoas, rotina, alarmes, pedidos ou assuntos/perguntas importantes que ele conversou (ex.: "Perguntou quando São Padre Pio faleceu (23/09/1968)", "Criou alarme RPG para 18:00", "Pediu sugestões de @ para o X"). NÃO guarde cumprimentos vazios ("oi", "tudo bem", "que horas são"). Não repita o que já existe. Responda SÓ JSON: {"fatos":["..."]}.${known ? '\nJá conhecido: ' + known : ''}`;
  const conv = `Usuário: ${text}${reply ? '\nAssistente: ' + reply.slice(0, 260) : ''}`;
  let extracted = [];

  const hp = resolveHelperProvider();
  if (hp) {
    const model = hp.p === 'groq' ? 'openai/gpt-oss-20b' : hp.models[0];
    try {
      const r = await fetch(hp.url, { method: 'POST', headers: hp.headers, body: JSON.stringify({ model, temperature: 0, max_tokens: /gpt-oss/.test(model) ? 550 : 150, ...(/gpt-oss/.test(model) ? { reasoning_effort: 'low' } : {}), response_format: { type: 'json_object' }, messages: [{ role: 'system', content: sys }, { role: 'user', content: conv }] }), signal: AbortSignal.timeout(7000) });
      if (r.ok) { const j = await r.json(); const out = JSON.parse((j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '{}'); if (Array.isArray(out.fatos)) extracted = out.fatos; }
    } catch { /* tenta Ollama ou resumo local */ }
  }
  if (!extracted.length && (state.settings.ai && state.settings.ai.model)) {
    try {
      const r = await fetch('http://127.0.0.1:11434/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: state.settings.ai.model, stream: false, format: 'json', options: { temperature: 0, num_predict: 120 }, messages: [{ role: 'system', content: sys }, { role: 'user', content: conv }] }), signal: AbortSignal.timeout(6000) });
      if (r.ok) { const j = await r.json(); const out = JSON.parse((j.message && j.message.content) || '{}'); if (Array.isArray(out.fatos)) extracted = out.fatos; }
    } catch { /* Ollama desligado ou lento: usa resumo instantâneo */ }
  }
  if (!extracted.length) {
    const fb = fallbackConvMemory(text, reply);
    if (fb) extracted = [fb];
  }
  const savedIds = [];
  for (const f of extracted.slice(0, 2)) {
    const added = addMemoryUnique(f);
    if (added) savedIds.push(added);
  }
  if (savedIds.length) {
    try { notch({ memfx: { q: savedIds[0].text, hits: savedIds.map((x) => x.id), saved: true } }); } catch { /* */ }
  }
}
function seedMemoriesFromChat() {
  if (state.settings.memoryOn === false || state.settings.memSeeded) return;
  if ((state.memories || []).length > 0) { state.settings.memSeeded = true; save(); return; }
  const ch = state.chat || [];
  if (!ch.length) return;
  let addedAny = false;
  for (let i = 0; i < ch.length; i++) {
    const m = ch[i];
    if (!m || m.role !== 'user') continue;
    const nxt = ch[i + 1] && ch[i + 1].role === 'kobi' ? ch[i + 1].text : '';
    const fb = fallbackConvMemory(m.text, nxt);
    if (fb && addMemoryUnique(fb)) addedAny = true;
  }
  state.settings.memSeeded = true;
  if (addedAny) { save(); broadcast(); } else save();
}
async function sysInfo() {
  const s2 = cpuSnap(); const di = s2.idle - lastCpu.idle, dt = s2.total - lastCpu.total; if (dt > 0) lastCpuVal = Math.max(0, 1 - di / dt); lastCpu = s2;
  let diskFree = '?'; try { const st = await fs.promises.statfs('C:\\'); diskFree = Math.round((st.bavail * st.bsize) / 1073741824); } catch { /* */ }
  const up = os.uptime(); const h = Math.floor(up / 3600), m = Math.floor((up % 3600) / 60);
  return { cpu: Math.round(lastCpuVal * 100), mem: Math.round((1 - os.freemem() / os.totalmem()) * 100), memUsed: ((os.totalmem() - os.freemem()) / 1073741824).toFixed(1), memTotal: Math.round(os.totalmem() / 1073741824), diskFree, uptime: h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : `${h}h ${m}min` };
}
function startVoiceServer() {
  const http = require('http');
  const srv = http.createServer((req, res) => {
    if (req.url.startsWith('/model.tar.gz')) {
      const f = path.join(__dirname, 'assets', 'voice', 'pt.tar.gz');
      res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/gzip', 'Cache-Control': 'no-store' }); // a porta muda a cada abertura: sem cache para não guardar uma cópia por porta
      fs.createReadStream(f).on('error', () => res.end()).pipe(res); return;
    }
    // modelos do reconhecimento de rosto (proteção com rosto)
    const fm = req.url.match(/^\/face\/([\w.-]+)$/);
    if (fm) {
      const f = path.join(__dirname, 'src', 'face', 'model', fm[1]);
      res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Content-Type': fm[1].endsWith('.json') ? 'application/json' : 'application/octet-stream' });
      fs.createReadStream(f).on('error', () => res.end()).pipe(res); return;
    }
    res.writeHead(404); res.end();
  });
  srv.listen(0, '127.0.0.1', () => { voicePort = srv.address().port; });
}
let kobiKeys = [];
let evkeysMode = false;
let winPollMode = false;
let registeringKeys = false;
let hotkeySeq = 0;
const hotkeyLastAt = {};
let kobiKeyState = { openKey: { acc: '', ok: true, modo: 'sistema' }, talkKey: { acc: '', ok: true, modo: 'sistema' }, frontKey: { acc: '', ok: true, modo: 'sistema' } };
function setKeyState(nome, acc, ok, modo) { kobiKeyState[nome] = { acc: acc || '', ok: !!ok, modo: modo || 'sistema' }; }
function toElectronAcc(acc) {
  return String(acc || '').split('+').map((p) => {
    const t = p.trim();
    const low = t.toLowerCase();
    if (low === 'ctrl' || low === 'control') return 'Control';
    if (low === 'cmdorctrl' || low === 'commandorcontrol') return 'CommandOrControl';
    if (low === 'win' || low === 'meta' || low === 'super') return 'Super';
    if (low === 'space' || low === 'spacebar') return 'Space';
    return t;
  }).filter(Boolean).join('+');
}
function wakeNotchWindow(wantFocus) {
  try {
    if (!state.settings.notch) apply('settings', { notch: true });
    if (notchWin && !notchWin.isDestroyed()) {
      fsHidden = false;
      notchWin.setAlwaysOnTop(true, 'screen-saver');
      if (wantFocus) {
        setNotchIgnoreMouse(false);
        notchWin.show();
        notchWin.moveTop();
        notchWin.focus();
      } else {
        notchWin.showInactive();
        notchWin.moveTop();
      }
    }
  } catch { /* ignore */ }
}
function parseWinCombo(acc) {
  const parts = String(acc || '').split('+').map((s) => s.trim()).filter(Boolean);
  const mods = { ctrl: false, alt: false, shift: false, win: false };
  let keyVk = 0;
  for (const p of parts) {
    const l = p.toLowerCase();
    if (l === 'ctrl' || l === 'control' || l === 'commandorcontrol' || l === 'cmdorctrl') mods.ctrl = true;
    else if (l === 'alt' || l === 'option') mods.alt = true;
    else if (l === 'shift') mods.shift = true;
    else if (l === 'super' || l === 'meta' || l === 'win' || l === 'cmd' || l === 'command') mods.win = true;
    else keyVk = vkOf(p);
  }
  return { mods, keyVk };
}
function winComboPressed(parsed) {
  if (!parsed || !parsed.keyVk || !desk.available()) return false;
  if (!desk.isDown(parsed.keyVk)) return false;
  const ctrl = desk.isDown(0x11) || desk.isDown(0xA2) || desk.isDown(0xA3);
  const alt = desk.isDown(0x12) || desk.isDown(0xA4) || desk.isDown(0xA5);
  const shift = desk.isDown(0x10) || desk.isDown(0xA0) || desk.isDown(0xA1);
  const win = desk.isDown(0x5B) || desk.isDown(0x5C);
  return ctrl === parsed.mods.ctrl && alt === parsed.mods.alt && shift === parsed.mods.shift && win === parsed.mods.win;
}
async function registerKobiKeys() {
  const seq = ++hotkeySeq;
  registeringKeys = true;
  for (const k of kobiKeys) { try { globalShortcut.unregister(k); } catch { /* */ } } kobiKeys = [];
  const s = state.settings;
  mouseKeys = {};
  clearInterval(mouseKeyT); mouseKeyT = null;
  winPollMode = false;
  kobiKeyState = {
    openKey: { acc: s.openKey || '', ok: true, modo: 'sistema' },
    talkKey: { acc: s.talkKey || '', ok: true, modo: 'sistema' },
    frontKey: { acc: s.frontKey || '', ok: true, modo: 'sistema' },
  };
  const guarded = (nome, fn) => () => {
    const now = Date.now();
    if (now - (hotkeyLastAt[nome] || 0) < 350) return;
    hotkeyLastAt[nome] = now;
    fn();
  };
  let talkHeld = false;
  const openFn = guarded('openKey', () => {
    const was = !!state.settings.notch && !!(notchWin && !notchWin.isDestroyed());
    wakeNotchWindow(true);
    setTimeout(() => { wakeNotchWindow(true); notch({ open: true }); }, was ? 20 : 320);
  });
  const talkFn = guarded('talkKey', () => {
    const hold = state.settings.talkMode === 'hold' && (evkeysMode || winPollMode || desk.available() || (MAC.IS_MAC && MAC.holdable()));
    if (hold && talkHeld) return;
    talkHeld = hold;
    const was = !!state.settings.notch && !!(notchWin && !notchWin.isDestroyed());
    wakeNotchWindow(false);
    setTimeout(() => { wakeNotchWindow(false); notch(hold ? { talk: true, hold: true } : { talk: true }); }, was ? 20 : 320);
    if (hold && !evkeysMode && !winPollMode) watchRelease(s.talkKey);
  });
  const talkUp = () => { if (!talkHeld) return; talkHeld = false; try { notch({ talkRelease: true }); } catch { /* */ } };
  const frontFn = guarded('frontKey', bringFront);
  const defs = [];
  if (s.openKey) defs.push({ nome: 'openKey', acc: s.openKey, fn: openFn });
  if (s.talkKey) defs.push({ nome: 'talkKey', acc: s.talkKey, fn: talkFn, fnUp: talkUp });
  if (s.frontKey) defs.push({ nome: 'frontKey', acc: s.frontKey, fn: frontFn });

  let r = { ok: false, devices: 0, covered: [] };
  if (process.platform === 'linux') {
    try { r = await evkeys.setBindings(defs.map((d) => ({ name: d.nome, acc: d.acc, fn: d.fn, fnUp: d.fnUp }))); } catch { /* cai no modo normal */ }
    if (seq !== hotkeySeq) return { ok: true, garantido: evkeysMode };
  }
  const coveredSet = new Set(r.ok ? (r.covered || []) : []);
  evkeysMode = r.ok && coveredSet.size > 0;

  const winPolled = [];
  for (const d of defs) {
    if (coveredSet.has(d.acc)) {
      setKeyState(d.nome, d.acc, true, 'garantido');
      continue;
    }
    let ok = false;
    let modo = 'sistema';
    if (/^Mouse[45]$/.test(d.acc)) {
      if (process.platform === 'win32' && desk.available()) {
        winPolled.push({ ...d, parsed: parseWinCombo(d.acc) });
        ok = true; modo = 'garantido';
      }
    } else {
      const eAcc = toElectronAcc(d.acc);
      try { ok = globalShortcut.register(eAcc, d.fn); if (ok) kobiKeys.push(eAcc); } catch { ok = false; }
      // Windows: além do globalShortcut (ou quando outro app/AltGr/tela cheia bloqueia),
      // liga o leitor de baixo nível GetAsyncKeyState como garantia real sem disparo duplo.
      if (process.platform === 'win32' && desk.available()) {
        const parsed = parseWinCombo(d.acc);
        if (parsed.keyVk) {
          winPolled.push({ ...d, parsed });
          ok = true;
          modo = 'garantido';
        }
      }
    }
    setKeyState(d.nome, d.acc, ok, modo);
  }
  if (winPolled.length) {
    winPollMode = true;
    const wasDown = {};
    mouseKeyT = setInterval(() => {
      for (const item of winPolled) {
        let down = false;
        try { down = winComboPressed(item.parsed); } catch { down = false; }
        if (down && !wasDown[item.nome]) item.fn();
        else if (!down && wasDown[item.nome] && item.fnUp) item.fnUp();
        wasDown[item.nome] = down;
      }
    }, 25);
  }
  registeringKeys = false;
  return { ok: true, garantido: evkeysMode || winPollMode, dispositivos: r.devices || 0, frontKey: kobiKeyState.frontKey.ok };
}
evkeys.onDevices = (n) => {
  if (registeringKeys) return;
  if (n > 0 && !evkeysMode) registerKobiKeys();
  else if (n === 0 && evkeysMode) registerKobiKeys();
};
let mouseKeys = {}, mouseKeyT = null;
// "segurar para falar": fica olhando as teclas do atalho; quando soltar qualquer uma, manda ele responder
let pttT = null;
function vkOf(k) {
  const K = { ctrl: 0x11, control: 0x11, commandorcontrol: 0x11, cmdorctrl: 0x11, alt: 0x12, option: 0x12, shift: 0x10, super: 0x5B, meta: 0x5B, win: 0x5B, space: 0x20, enter: 0x0D, return: 0x0D, tab: 0x09, backspace: 0x08, escape: 0x1B, esc: 0x1B, insert: 0x2D, delete: 0x2E, home: 0x24, end: 0x23, pageup: 0x21, pagedown: 0x22, up: 0x26, down: 0x28, left: 0x25, right: 0x27, plus: 0xBB, '=': 0xBB, '-': 0xBD, ',': 0xBC, '.': 0xBE, '/': 0xBF, ';': 0xBA, "'": 0xDE, '[': 0xDB, ']': 0xDD, '\\': 0xDC, '`': 0xC0, mouse4: 0x05, mouse5: 0x06 };
  const l = String(k || '').toLowerCase(); if (K[l]) return K[l];
  if (/^num([0-9])$/.test(l)) return 0x60 + Number(l.slice(3));
  if (/^f([1-9]|1[0-9]|2[0-4])$/.test(l)) return 0x6F + Number(l.slice(1));
  if (/^[a-z0-9]$/.test(l)) return l.toUpperCase().charCodeAt(0);
  return 0;
}
function watchRelease(acc) {
  const started = Date.now();
  // Mac: lê as teclas pelo CoreGraphics. Só solta depois de ter visto a tecla apertada; se em 0,5 s nunca viu
  // (o macOS não deixou ler), desiste e o Furana fica ouvindo até você parar de falar (como antes)
  if (MAC.IS_MAC) {
    clearInterval(pttT); let seen = false;
    pttT = setInterval(() => {
      const down = MAC.keysDown(acc); if (down) seen = true;
      if (!seen && Date.now() - started > 500) { clearInterval(pttT); pttT = null; return; }
      if ((seen && !down) || Date.now() - started > 60000) { clearInterval(pttT); pttT = null; notch({ talkRelease: true }); }
    }, 40);
    return;
  }
  const vks = String(acc).split('+').map(vkOf).filter(Boolean); if (!vks.length) return;
  clearInterval(pttT);
  pttT = setInterval(() => {
    let down = true; try { down = vks.every((v) => desk.isDown(v)); } catch { down = false; }
    if (!down || Date.now() - started > 60000) { clearInterval(pttT); pttT = null; notch({ talkRelease: true }); }
  }, 40);
}
let autoGhost = false;
/* downloads no entalho: Ollama/cérebro (com %) e os downloads do navegador (tamanho e velocidade) */
let dlLast = 0;
function dlOllama(s, label) {
  const st = s.install && s.install.busy ? s.install : s.pull && s.pull.busy ? s.pull : null;
  if (st) { if (Date.now() - dlLast < 400) return; dlLast = Date.now(); notch({ download: { label, pct: Math.max(0, Math.min(100, Number(st.pct) || 0)), status: st.status || '' } }); }
  else { notch({ download: { label, done: true } }); setTimeout(() => notch({ download: null }), 4000); }
}
const DLX = /\.(crdownload|part|partial|download|opdownload)$/i;
let dlWatch = { file: '', size: 0, at: 0, speed: 0, gone: 0 };
function watchDownloads() {
  let dir = ''; try { dir = app.getPath('downloads'); } catch { return; }
  setInterval(() => {
    let best = null;
    try { for (const f of fs.readdirSync(dir)) { if (!DLX.test(f)) continue; let st; try { st = fs.statSync(path.join(dir, f)); } catch { continue; } if (Date.now() - st.mtimeMs > 60000) continue; if (!best || st.mtimeMs > best.m) best = { f, m: st.mtimeMs, size: st.size }; } } catch { return; }
    const now = Date.now();
    if (best) {
      const same = best.f === dlWatch.file; const dt = (now - dlWatch.at) / 1000;
      const sp = same && dt > 0 ? Math.max(0, (best.size - dlWatch.size) / dt) : 0;
      dlWatch = { file: best.f, size: best.size, at: now, speed: same ? dlWatch.speed * 0.6 + sp * 0.4 : 0, gone: 0 };
      const name = best.f.replace(DLX, '').replace(/^Unconfirmed \d+$/i, 'arquivo');
      notch({ download: { label: name, bytes: best.size, speed: dlWatch.speed } });
    } else if (dlWatch.file) {
      const name = dlWatch.file.replace(DLX, ''); dlWatch = { file: '', size: 0, at: 0, speed: 0 };
      const ok = fs.existsSync(path.join(dir, name)); notch({ download: ok ? { label: name, done: true } : null }); if (ok) setTimeout(() => notch({ download: null }), 4000);
    }
  }, 1000);
}
/* abrir um site/vídeo num monitor específico ("no monitor 2"): abre janela nova do navegador e leva para lá */
function displayFor(which) {
  const prim = screen.getPrimaryDisplay(); const others = screen.getAllDisplays().filter((d) => d.id !== prim.id).sort((a, b) => a.bounds.x - b.bounds.x);
  if (which === 'left') return [prim, ...others].sort((a, b) => a.bounds.x - b.bounds.x)[0];
  if (which === 'right') return [prim, ...others].sort((a, b) => b.bounds.x - a.bounds.x)[0];
  const n = Number(which) || 1; return n <= 1 ? prim : others[n - 2] || null;
}
/* ---- rotinas: organizar, minimizar e alternar janelas; VPN ---- */
const wnorm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
// acha a janela de um app pelo título (espera até ms, para quando o app acabou de ser aberto)
async function findWin(app, ms = 0) {
  const q = wnorm(app).replace(/\.exe$/, '').trim(); if (!q || !desk.available()) return null;
  const t0 = Date.now();
  do {
    const L = desk.topWindows().filter((w) => !/^(kobi|entalho|program manager)$/i.test(w.title));
    const w = L.find((x) => wnorm(x.title).endsWith(q)) || L.find((x) => wnorm(x.title).includes(q));
    if (w) return w;
    if (ms) await new Promise((r) => setTimeout(r, 400));
  } while (Date.now() - t0 < ms);
  return null;
}
// pos: 'max' | 'left' | 'right' | 'min' | 'front'; which: monitor 1, 2, 3 (ou vazio = o principal)
async function placeWindow(app, which, pos) {
  if (process.platform !== 'win32') return 'Organizar janelas ainda é só no Windows.';
  const w = await findWin(app, 8000); if (!w) return `Não achei a janela do ${app}.`;
  if (pos === 'min') { desk.minimize(w.h); return `Minimizei o ${app}.`; }
  if (pos === 'front') { desk.focusWin(w.h); return `Trouxe o ${app} para a frente.`; }
  const d = displayFor(which || 1); if (!d) return `Não achei o monitor ${which}.`;
  const a = screen.dipToScreenRect(null, d.workArea);
  const half = Math.floor(a.width / 2);
  const rect = pos === 'left' ? { x: a.x, y: a.y, width: half, height: a.height } : pos === 'right' ? { x: a.x + half, y: a.y, width: a.width - half, height: a.height } : a;
  desk.moveWindow(w.h, rect, pos !== 'left' && pos !== 'right');
  return `Coloquei o ${app} no monitor ${which || 1}${pos === 'left' ? ' à esquerda' : pos === 'right' ? ' à direita' : ''}.`;
}
function minimizeAll() { if (process.platform !== 'win32' || !desk.available()) return 'Minimizar tudo ainda é só no Windows.'; desk.combo([0x5B, 0x4D]); return 'Minimizei as janelas.'; } // Win+M
// VPN do Windows (Configurações → VPN): conecta pelo nome. VPN de outro programa: use o passo "Abrir app" com ele.
function vpnConnect(name) {
  return new Promise((res) => {
    if (process.platform !== 'win32') return res('VPN pelo Furana ainda é só no Windows.');
    const args = name ? [String(name)] : []; if (!args.length) return res('Qual VPN? Coloque o nome igual está em Configurações → VPN.');
    require('child_process').execFile('rasdial', args, { windowsHide: true, timeout: 30000 }, (err, out) => res(err ? `Não consegui conectar a VPN "${name}". Confira o nome em Configurações → VPN.` : `VPN "${name}" conectada.`));
  });
}
function browserExe() {
  if (process.platform !== 'win32') return null;
  let running = ''; try { running = require('child_process').execSync('tasklist /NH /FO CSV', { windowsHide: true, encoding: 'utf8', timeout: 4000 }).toLowerCase(); } catch { /* */ }
  const isOn = (img) => running.includes('"' + img + '"');
  let prog = ''; try { prog = require('child_process').execSync('reg query HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\https\\UserChoice /v ProgId', { windowsHide: true, encoding: 'utf8' }); } catch { /* */ }
  const PF = process.env.ProgramFiles || 'C:\\Program Files', PF86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', LA = process.env.LOCALAPPDATA || '';
  const C = { chrome: [path.join(PF, 'Google\\Chrome\\Application\\chrome.exe'), path.join(PF86, 'Google\\Chrome\\Application\\chrome.exe'), path.join(LA, 'Google\\Chrome\\Application\\chrome.exe')], edge: [path.join(PF86, 'Microsoft\\Edge\\Application\\msedge.exe'), path.join(PF, 'Microsoft\\Edge\\Application\\msedge.exe')], brave: [path.join(PF, 'BraveSoftware\\Brave-Browser\\Application\\brave.exe'), path.join(LA, 'BraveSoftware\\Brave-Browser\\Application\\brave.exe')], firefox: [path.join(PF, 'Mozilla Firefox\\firefox.exe'), path.join(PF86, 'Mozilla Firefox\\firefox.exe')] };
  const def = /Chrome/i.test(prog) ? ['chrome', 'edge'] : /MSEdge/i.test(prog) ? ['edge', 'chrome'] : /Brave/i.test(prog) ? ['brave', 'chrome', 'edge'] : /Firefox/i.test(prog) ? ['firefox', 'chrome', 'edge'] : ['chrome', 'edge', 'brave', 'firefox'];
  const open = [['chrome', 'chrome.exe'], ['brave', 'brave.exe'], ['firefox', 'firefox.exe'], ['edge', 'msedge.exe']].filter(([, img]) => isOn(img)).map(([k]) => k);
  const order = [...new Set([...open, ...def])];
  for (const k of order) { const f = C[k].find((x) => { try { return fs.existsSync(x); } catch { return false; } }); if (f) return { exe: f, kind: k }; }
  return null;
}
// abre numa janela NOVA do navegador que você usa e leva para o monitor pedido.
// Retorna 'ok' (está lá), 'aberto' (abriu mas não deu para mover), 'sem-monitor' (só tem um monitor)
async function openOnMonitor(url, which) {
  const d = displayFor(which); const b = browserExe();
  if (!d) { shell.openExternal(url); return 'sem-monitor'; }
  if (!b || !desk.available()) { shell.openExternal(url); return 'aberto'; }
  const TITLE = { chrome: / - Google Chrome$/, edge: /Microsoft.?Edge$/, brave: / - Brave$/, firefox: /Mozilla Firefox$/ }[b.kind];
  const mine = (w) => TITLE.test(w.title);
  const before = new Set(desk.topWindows().filter(mine).map((w) => String(w.h)));
  let failed = false;
  const ch = require('child_process').spawn(b.exe, ['--new-window', url], { detached: true, stdio: 'ignore', windowsHide: false }); ch.on('error', () => { failed = true; }); ch.unref();
  const phys = screen.dipToScreenRect(null, d.workArea); const t0 = Date.now();
  while (Date.now() - t0 < 9000 && !failed) {
    await new Promise((r) => setTimeout(r, 250));
    const nw = desk.topWindows().find((w) => mine(w) && !before.has(String(w.h)));
    if (nw) { await new Promise((r) => setTimeout(r, 350)); desk.moveWindow(nw.h, phys, true); return 'ok'; }
  }
  if (failed) { shell.openExternal(url); return 'aberto'; }
  return 'aberto';
}
/* ler um site escondido (o Furana estuda sem abrir aba na sua frente): abre numa janela invisível, espera carregar e pega o texto */
// pesquisa como uma pessoa (navegador escondido, Bing): os buscadores bloqueiam pedidos "de robô"
const searchCache = new Map();
async function webSearch(q, max = 8) {
  const key = String(q).toLowerCase().trim(); const c = searchCache.get(key); if (c && Date.now() - c.at < 10 * 60e3) return c.res;
  try {
    const sx = await searxng.search(q, max);
    if (sx && sx.length) { searchCache.set(key, { at: Date.now(), res: sx }); return sx; }
  } catch { /* fallback para navegador oculto */ }
  let w = null;
  try {
    w = new BrowserWindow({ show: false, width: 1200, height: 900, webPreferences: { partition: 'persist:kobi-web', sandbox: true, contextIsolation: true, images: false } });
    w.webContents.setAudioMuted(true); w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    await Promise.race([w.loadURL('https://www.bing.com/search?q=' + encodeURIComponent(q) + '&setlang=pt-BR&cc=BR', { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' }).catch(() => {}), new Promise((r) => setTimeout(r, 12000))]);
    let res = [];
    for (let i = 0; i < 6 && !res.length; i++) {
      res = await w.webContents.executeJavaScript(`(() => {
        const dec = (h) => { try { const u = new URL(h); if (/\\/ck\\/a/.test(u.pathname)) { let s = u.searchParams.get('u') || ''; if (s.startsWith('a1')) s = s.slice(2); s = s.replace(/-/g, '+').replace(/_/g, '/'); return atob(s); } } catch (e) {} return h; };
        return [...document.querySelectorAll('li.b_algo')].map((li) => { const a = li.querySelector('h2 a'); const p = li.querySelector('.b_caption p, p, .b_lineclamp2, .b_lineclamp3'); return a ? { title: (a.textContent || '').trim(), url: dec(a.href), snippet: p ? (p.textContent || '').replace(/\\\\s+/g, ' ').trim() : '' } : null; }).filter(Boolean);
      })()`).catch(() => []);
      if (!res.length) await new Promise((r) => setTimeout(r, 500));
    }
    // resultados que não têm nada a ver (o Bing às vezes devolve páginas genéricas): fica só com os que falam do assunto
    const nq = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const kw = nq(q).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((x) => x.length >= 4 && !/^(musica|musicas|qual|quais|toca|tocar|cena|video|videos|aquela|aquele|onde|quando|como|para|sobre|naquela|daquela|essa|esse)$/.test(x));
    const rel = (r) => { if (!kw.length) return true; const t = nq(r.title + ' ' + r.snippet); return kw.filter((k) => t.includes(k)).length >= Math.min(2, kw.length); };
    res = res.filter(rel);
    // reserva: DuckDuckGo (pelo navegador escondido também)
    if (res.length < 3) {
      await Promise.race([w.loadURL('https://duckduckgo.com/?kl=br-pt&q=' + encodeURIComponent(q), { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' }).catch(() => {}), new Promise((r) => setTimeout(r, 10000))]);
      for (let i = 0; i < 8; i++) {
        const more = await w.webContents.executeJavaScript(`[...document.querySelectorAll('article[data-testid=result]')].map((a) => { const t = a.querySelector('h2'); const l = a.querySelector('a[data-testid=result-title-a]') || a.querySelector('h2 a'); const s = a.querySelector('[data-result=snippet]'); return l ? { title: (t ? t.textContent : l.textContent).trim(), url: l.href, snippet: s ? s.textContent.replace(/\\s+/g, ' ').trim() : '' } : null; }).filter(Boolean)`).catch(() => []);
        if (more.length) { res = res.concat(more.filter(rel)); break; } await new Promise((r) => setTimeout(r, 400));
      }
    }
    res = res.filter((r) => /^https?:/.test(r.url)).slice(0, max);
    if (res.length) searchCache.set(key, { at: Date.now(), res });
    return res;
  } catch { return []; } finally { try { if (w && !w.isDestroyed()) w.destroy(); } catch { /* */ } }
}
// cria um PDF (a IA escreve, o Furana monta, salva em Documentos/Furana e abre)
async function makePdf(title, html, open = true) {
  let w = null;
  try {
    const dir = path.join(app.getPath('documents'), 'Furana'); fs.mkdirSync(dir, { recursive: true });
    const safe = String(title || 'Documento').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Documento';
    let file = path.join(dir, safe + '.pdf'); for (let i = 2; fs.existsSync(file); i++) file = path.join(dir, `${safe} (${i}).pdf`);
    w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } });
    await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    const pdf = await w.webContents.printToPDF({ printBackground: true, pageSize: 'A4', margins: { marginType: 'custom', top: 0.6, bottom: 0.6, left: 0.6, right: 0.6 } });
    fs.writeFileSync(file, pdf); if (open && !process.env.DW_CAPTURE) shell.openPath(file);
    return file;
  } catch (e) { return null; } finally { try { if (w && !w.isDestroyed()) w.destroy(); } catch { /* */ } }
}
async function readPage(url, ms = 15000) {
  try {
    const fast = await searxng.readPageFast(url, Math.min(4500, ms));
    if (fast && fast.text) return fast;
  } catch { /* fallback para BrowserWindow */ }
  let w = null;
  try {
    w = new BrowserWindow({ show: false, width: 1280, height: 900, webPreferences: { partition: 'persist:kobi-web', sandbox: true, contextIsolation: true, images: false, backgroundThrottling: false } });
    w.webContents.setAudioMuted(true);
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    const load = w.loadURL(url, { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' }).catch(() => {});
    await Promise.race([load, new Promise((r) => setTimeout(r, ms))]);
    await new Promise((r) => setTimeout(r, 900)); // sites que montam o texto com JavaScript
    const r = await Promise.race([w.webContents.executeJavaScript(`(() => {
      document.querySelectorAll('script,style,noscript,nav,footer,header,aside,form,iframe,svg,[role=navigation],[aria-hidden=true],.cookie,.ads,.advert').forEach((e) => e.remove());
      const main = document.querySelector('article') || document.querySelector('main') || document.querySelector('[role=main]') || document.body;
      const t = (main ? (main.innerText || main.textContent || '') : '').replace(/\\n{3,}/g, '\\n\\n').replace(/[ \\t]{2,}/g, ' ').trim();
      return { title: document.title || '', text: t.slice(0, 7000), url: location.href };
    })()`), new Promise((r) => setTimeout(() => r(null), 4000))]);
    return r && r.text ? r : null;
  } catch { return null; } finally { try { if (w && !w.isDestroyed()) w.destroy(); } catch { /* */ } }
}
/* ---------- volume e "abaixar a música enquanto o Furana ouve/fala" ----------
   Tudo passa por aqui, uma operação por vez (sem corrida entre abaixar e devolver).
   O entalho pede "abaixa" e confirma a cada segundo; se ele parar de confirmar (travou, fechou, atualizou),
   o volume volta sozinho. Nunca fica abaixado mais que 90 s. */
let volQ = Promise.resolve();
const volOp = (fn) => (volQ = volQ.then(fn, fn).catch(() => {}));
const duck = { active: false, starting: false, prev: -1, low: -1, lastOn: 0, since: 0, offT: null, paused: false };
const musicPlayingNow = () => { try { const m = music.get(); return !!(m && m.ok && m.status === 4); } catch { return false; } };
// "pausar" (padrão): a música para enquanto ele te ouve e volta depois — assim ele ouve só você, nunca a letra da música.
// No laboratório de testes nunca pausa a música de verdade.
const musicMode = () => (process.env.DW_CAPTURE ? 'duck' : (state.settings.voice.musicWhileListening || 'pause'));
const duckFile = () => path.join(app.getPath('userData'), 'duck.json');
function duckSave() { try { if (duck.active) fs.writeFileSync(duckFile(), JSON.stringify({ prev: duck.prev, low: duck.low, paused: duck.paused, at: Date.now() })); else if (fs.existsSync(duckFile())) fs.unlinkSync(duckFile()); } catch { /* */ } }
function duckOn() {
  duck.lastOn = Date.now(); if (duck.offT) { clearTimeout(duck.offT); duck.offT = null; }
  if (duck.active || duck.starting || state.settings.voice.duck === false) return;
  if (seqBusyAt && Date.now() - seqBusyAt < 240000) return; // apresentação do Furana: a música continua (ele abaixa só o Spotify)
  duck.starting = true;
  volOp(async () => {
    try {
      if (duck.active) return;
      if (musicMode() === 'pause') { music.send('pause'); duck.paused = true; duck.prev = -1; duck.since = Date.now(); duck.active = true; duckSave(); return; }
      const v = await volume.get(); if (!(v > 0)) return;
      duck.prev = v; duck.low = Math.max(3, Math.round(v * 0.15)); duck.since = Date.now();
      await volume.set(duck.low); duck.active = true; duckSave();
    } finally { duck.starting = false; }
  });
}
function duckRestore(force) {
  return volOp(async () => {
    duck.offT = null; if (!duck.active) return;
    if (!force && Date.now() - duck.lastOn < 700) return; // pediu para abaixar de novo agora há pouco
    if (duck.paused !== false && duck.prev < 0) { // modo pausar: dá play de novo (se ninguém pediu para deixar pausado)
      if (duck.paused && !musicPlayingNow()) music.send('play');
      duck.paused = false; duck.active = false; duckSave(); return;
    }
    const cur = await volume.get();
    // só devolve se ninguém mexeu no volume nesse meio-tempo (se você mexeu, vale o seu)
    if (cur < 0 || Math.abs(cur - duck.low) <= 5) await volume.set(duck.prev);
    duck.active = false; duck.prev = -1; duckSave();
  });
}
// você pediu "pausa a música" enquanto ele ouvia: fica pausado (não dá play sozinho depois)
function duckKeepPaused() { if (duck.paused) { duck.paused = false; duckSave(); } }
function duckOff(delay = 1500) { if (!duck.active && !duck.starting) return; if (duck.offT) clearTimeout(duck.offT); duck.offT = setTimeout(() => duckRestore(false), delay); }
// rede de segurança: o entalho parou de pedir (travou/fechou) ou já faz tempo demais → devolve
setInterval(() => { if (duck.active && !duck.offT && (Date.now() - duck.lastOn > 3500 || Date.now() - duck.since > 90000)) duckRestore(true); }, 1000);
// Furana fechou ou foi atualizado com a música abaixada: na próxima vez que abrir, devolve
function duckRecover() {
  try {
    const d = JSON.parse(fs.readFileSync(duckFile(), 'utf8')); fs.unlinkSync(duckFile());
    if (d.paused && Date.now() - d.at < 3 * 60e3) { setTimeout(() => { if (!musicPlayingNow()) music.send('play'); }, 4000); return; }
    if (Date.now() - d.at < 30 * 60e3 && d.prev > 0) volOp(async () => { const cur = await volume.get(); if (cur >= 0 && Math.abs(cur - d.low) <= 5) await volume.set(d.prev); });
  } catch { /* nada pendente */ }
}
/* volume de UM programa ("aumenta o som do Rocket League", "Google em 30%"): acha no mixer do Windows pelo nome do processo,
   pela descrição ou pelo título da janela. Devolve { v, from, label } ou null se não achou esse programa com som aberto. */
const VOL_ALIAS = { google: 'chrome', 'google chrome': 'chrome', chrome: 'chrome', navegador: ['chrome', 'msedge', 'firefox', 'brave', 'opera'], edge: 'msedge', 'microsoft edge': 'msedge', discord: 'discord', zap: 'whatsapp', whats: 'whatsapp', whatsapp: 'whatsapp', camera: 'emeet studio', youtube: ['chrome', 'msedge', 'firefox', 'brave', 'opera', 'youtubemusic', 'youtube music'], 'you tube': ['chrome', 'msedge', 'firefox', 'brave', 'opera'] };
const vnorm = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '');
async function volAppFind(target) {
  const list = (await volume.list().catch(() => [])).filter((x) => x && x.name && !/^kobi$/i.test(x.name));
  if (!list.length) return null;
  const raw = String(target || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim(); const al = VOL_ALIAS[raw];
  const wants = (Array.isArray(al) ? al : al ? [al] : []).map(vnorm).concat(vnorm(raw)).filter(Boolean);
  const words = raw.split(/\s+/).filter((w) => w.length >= 3).map(vnorm);
  let best = null, bs = 0;
  for (const x of list) { const n = vnorm(x.name), d = vnorm(x.desc), w = vnorm(x.title); let sc = 0;
    for (const t of wants) { if (n === t || d === t) sc = Math.max(sc, 100); else if ((t.length >= 4 && (n.includes(t) || d.includes(t))) || (n.length >= 4 && t.includes(n))) sc = Math.max(sc, 80); else if (t.length >= 4 && w.includes(t)) sc = Math.max(sc, 60); }
    if (!sc && words.length && words.every((k) => (n + d + w).includes(k))) sc = 50;
    if (sc > bs) { bs = sc; best = x; } }
  return bs >= 50 ? best : null;
}
// ícone do programa (do .exe) para a barrinha do volume no entalho; guarda para não ler de novo
const VOL_ICONS = new Map();
async function volIcon(p) { if (!p) return ''; if (VOL_ICONS.has(p)) return VOL_ICONS.get(p); let d = ''; try { const im = await app.getFileIcon(p, { size: 'normal' }); d = im && !im.isEmpty() ? im.toDataURL() : ''; } catch { /* */ } VOL_ICONS.set(p, d); return d; }
const YT_ICON = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect x="1" y="4" width="22" height="16" rx="5" fill="#f00"/><path d="M10 8.5v7l6-3.5z" fill="#fff"/></svg>');
// YouTube num vídeo solto não deixa o Windows pular: aperta Shift+N (próximo) / Alt+← (voltar) na aba do YouTube e devolve o foco
async function ytKey(act) {
  const ws = desk.topWindows().filter((w) => /youtube/i.test(w.title) && /chrome|edge|firefox|brave|opera/i.test(w.title)); if (!ws.length) return false;
  const w = ws[0]; const before = desk.foreground(); const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  desk.focusWin(w.h); await wait(250); desk.comboKeys(act === 'prev' ? [0x12, 0x25] : [0x10, 0x4E]); await wait(250);
  if (before && before.h && String(before.h) !== String(w.h)) desk.focusWin(before.h); return true;
}
async function volApp(target, { rel = 0, abs = null, step = 0 } = {}) {
  const x = await volAppFind(target); if (!x) return null;
  const base = x.vol >= 0 ? x.vol : await volume.app(x.name, -1); if (base < 0) return null;
  let t = abs != null ? Number(abs) : base + rel * (step || Math.max(10, Math.round(base * 0.2)));
  t = Math.max(0, Math.min(100, Math.round(t)));
  if (rel > 0 && t <= base) t = Math.min(100, base + 5); if (rel < 0 && t >= base) t = Math.max(0, base - 5);
  const v = await volume.app(x.name, t); if (v < 0) return null;
  const yt = /you ?tube|iutube/.test(String(target).toLowerCase());
  const label = yt ? 'YouTube' : (x.desc && x.desc.length <= 30 ? x.desc : '') || String(x.title || '').replace(/\s*\(.*$/, '').slice(0, 30) || x.name;
  const icon = yt ? YT_ICON : await volIcon(x.path);
  try { notch({ volShow: { from: base, to: v, icon, label } }); } catch { /* */ } // barrinha no entalho com o ícone do programa
  const mus = isMusicApp(x.name) || isMusicApp(label); if (mus) musUser = { v, at: Date.now() };
  immSend({ volEv: { from: base, to: v, icon: mus && /spotify/i.test(x.name + ' ' + label) ? '' : icon, label, app: x.name, mus, at: Date.now() } }); // Modo Furana: indicador à esquerda
  return { v, from: base, label };
}
/* volume da MÚSICA ("aumenta a música", "música em 40%", "volume do Spotify"): só o programa que está tocando, NUNCA o volume do PC.
   06/12: "aumenta o volume da música para 100%" mexia no volume geral do PC e o indicador voltava para 37 (o do Spotify).
   No Windows do dono o número do Misturador de volume não aceita mudança de outro programa (E_NOINTERFACE): o Furana mexe no volume
   por canal do Spotify, que soma com o do Misturador e com o de dentro do Spotify. Por isso, no "100%" (e quando já está no máximo
   e você pede mais) também sobe o volume de dentro do Spotify, pela conta conectada. Sem som aberto do Spotify: pela conta.
   Mac/Linux sem nada disso: volume do PC, como antes. Devolve { v, from, label, spotify? } ou null. */
async function volMusic({ rel = 0, abs = null, step = 0 } = {}) {
  let m = null; try { m = await music.get(); } catch { /* */ }
  const src = String((m && m.app) || ''); const alvo = !src || /spotify/i.test(src) ? 'spotify' : src;
  const passo = (b) => step || Math.max(10, Math.round(b * 0.2));
  const r = await volApp(alvo, { rel, abs, step }).catch(() => null);
  if (r) {
    if (alvo === 'spotify' && ((abs != null && Number(abs) >= 100) || (rel > 0 && r.from >= 100))) {
      try { const sv = await music.spVolume(-1); if (sv >= 0 && sv < 100) { const t = abs != null ? 100 : Math.min(100, sv + passo(sv)); const nv = await music.spVolume(t); if (nv >= 0) r.spotify = nv; } } catch { /* sem conta: fica só o do Windows */ }
    }
    return r;
  }
  if (alvo === 'spotify') {
    try {
      const base = await music.spVolume(-1);
      if (base >= 0) {
        let t = abs != null ? Number(abs) : base + rel * passo(base);
        t = Math.max(0, Math.min(100, Math.round(t))); if (rel > 0 && t <= base) t = Math.min(100, base + 5); if (rel < 0 && t >= base) t = Math.max(0, base - 5);
        const v = await music.spVolume(t);
        if (v >= 0) {
          musUser = { v, at: Date.now() };
          try { notch({ volShow: { from: base, to: v, icon: '', label: 'Spotify' } }); } catch { /* */ }
          immSend({ volEv: { from: base, to: v, icon: '', label: 'Spotify', app: 'Spotify', mus: true, at: Date.now() } });
          return { v, from: base, label: 'Spotify' };
        }
      }
    } catch { /* */ }
  }
  if (process.platform !== 'win32') { const v = await volAdjust({ rel, abs, step }); return v >= 0 ? { v, from: -1, label: 'PC', pc: true } : null; }
  return null;
}
/* "aumenta/abaixa o volume": se a música estiver abaixada agora, muda o volume que vai voltar — assim "aumenta" nunca abaixa */
function volAdjust({ rel = 0, abs = null, step = 0 } = {}) {
  return new Promise((resolve) => volOp(async () => { try {
    const ducked = duck.active && duck.prev > 0;
    const base = ducked ? duck.prev : await volume.get();
    if (base < 0) return resolve(-1);
    let t = abs != null ? Number(abs) : base + rel * (step || Math.max(10, Math.round(base * 0.2)));
    t = Math.max(0, Math.min(100, Math.round(t)));
    if (rel > 0 && t <= base) t = Math.min(100, base + 5); // garantia: aumentar sempre sobe
    if (rel < 0 && t >= base) t = Math.max(0, base - 5);
    if (ducked) { duck.prev = t; duckSave(); } else await volume.set(t);
    try { notch({ volShow: { from: base, to: t } }); } catch { /* */ } // o entalho mostra a barrinha subindo/descendo
    immSend({ volEv: { from: base, to: t, label: 'Volume do PC', pc: true, at: Date.now() } });
    resolve(t);
  } catch { resolve(-1); } }));
}
function pollFullscreen() {
  if (!notchWin || notchWin.isDestroyed()) return;
  if (!fsHidden) {
    try { notchWin.setAlwaysOnTop(true, 'screen-saver'); if (IS_LINUX) notchWin.moveTop(); } catch { /* */ }
  }
  const want = state.settings.notchCfg.hideFullscreen, wantAuto = state.settings.notchCfg.autoHide !== false;
  let full = false, covered = false;
  if (want || wantAuto) {
    const own = [...BrowserWindow.getAllWindows()].filter((w) => !w.isDestroyed()).map((w) => desk.hwndOf(w));
    const r = desk.fullscreenRect(own);
    if (r) {
      const d = notchDisplay(); const sf = d.scaleFactor; const B = d.bounds;
      if (want) full = r.left <= B.x * sf + 1 && r.top <= B.y * sf + 1 && r.right >= (B.x + B.width) * sf - 1 && r.bottom >= (B.y + B.height) * sf - 1;
      // janela na frente encostada no topo, embaixo do entalho (ex.: abas do Chrome maximizado)
      const cx = (B.x + B.width / 2) * sf;
      covered = r.top <= B.y * sf + 12 && r.left <= cx - 120 * sf && r.right >= cx + 120 * sf && r.bottom - r.top > 200 * sf;
    }
  }
  if (!wantAuto) covered = false;
  if (covered !== autoGhost) { autoGhost = covered; notch({ autoGhost: covered }); }
  if (full !== fsHidden) {
    fsHidden = full;
    if (full) { fsSince = Date.now(); notchWin.hide(); }
    else if (fsSince && Date.now() - fsSince > 15000) {
      /* saiu de jogo/tela cheia longa: a janela transparente costuma voltar travada (sem animação, sem clique) → recria limpa */
      fsSince = 0; const old = notchWin; notchWin = null;
      try { old.removeAllListeners('closed'); clearInterval(eyeTimer); old.destroy(); } catch { /* */ }
      shelfHot = false; cornerHot = false; cornerSince = 0; notchAway = 0; syncNotch(); console.log('entalho recriado depois de tela cheia');
    } else { fsSince = 0; notchWin.showInactive(); notchWin.setAlwaysOnTop(true, 'screen-saver'); try { notchWin.webContents.invalidate(); } catch { /* */ } }
  }
}
let fsSince = 0;
/* chaves de API guardadas criptografadas (safeStorage do Windows) */
const { safeStorage } = require('electron');
const tts = require('./tts');
const updater = require('./updater');
const secretsFile = () => path.join(app.getPath('userData'), 'secrets.bin');
let secrets = null;
function loadSecrets() {
  if (secrets) return secrets; secrets = {};
  try { const b = fs.readFileSync(secretsFile()); secrets = JSON.parse(safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(b) : b.toString('utf8')); } catch { /* */ }
  return secrets;
}
/* ---------- Proteção com rosto: tela do Furana que pede o rosto (webcam) ou a senha numérica ----------
   Rosto e senha ficam criptografados no PC (safeStorage). É uma camada a mais: não substitui o login do Windows. */
const crypto = require('crypto');
let lockWins = [], lockFails = 0, lockUntil = 0, lockReason = '';
function faceStatus() { const s = loadSecrets(); const f = state.settings.faceLock || {}; return { enrolled: (s.face || []).length, pin: !!s.pin, on: !!f.on, onBoot: f.onBoot !== false, onUnlock: !!f.onUnlock, locked: lockWins.length > 0 }; }
function pinHash(pin, salt) { return crypto.scryptSync(String(pin), salt, 32).toString('hex'); }
function showLock(reason) {
  if (lockWins.length) return; lockReason = reason || ''; lockFails = 0;
  const prim = screen.getPrimaryDisplay();
  for (const d of screen.getAllDisplays()) {
    const main = d.id === prim.id;
    const w = new BrowserWindow({ x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height, frame: false, resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: true, skipTaskbar: true, alwaysOnTop: true, backgroundColor: '#05060a', show: false, title: 'Furana — proteção', webPreferences: { preload: PRELOAD, contextIsolation: true, backgroundThrottling: false } });
    w.setAlwaysOnTop(true, 'screen-saver'); w.setVisibleOnAllWorkspaces(true);
    w.on('close', (e) => { if (lockWins.includes(w) && !quitting) e.preventDefault(); }); // Alt+F4 não fecha
    w.loadFile(page('lock.html'), { query: { main: main ? '1' : '0', reason: lockReason } });
    w.once('ready-to-show', () => { w.setFullScreen(true); w.show(); if (main) w.focus(); });
    lockWins.push(w);
  }
  // mantém a tela de proteção na frente e com o teclado
  const keep = setInterval(() => {
    if (!lockWins.length) { clearInterval(keep); return; }
    const m = lockWins[0]; if (m && !m.isDestroyed()) { m.setAlwaysOnTop(true, 'screen-saver'); if (!m.isFocused() && !lockWins.some((x) => !x.isDestroyed() && x.isFocused())) m.focus(); }
  }, 1500);
}
function unlockNow() {
  const ws = lockWins; lockWins = [];
  for (const w of ws) { try { if (!w.isDestroyed()) w.destroy(); } catch { /* */ } }
  notch({ reply: { text: `Bem-vindo de volta${state.settings.userName ? ', ' + state.settings.userName : ''}! 👋`, mood: 'love', from: 'system' } });
}
function faceIpc() {
  ipcMain.handle('face:status', () => faceStatus());
  ipcMain.handle('face:save', (e, descs) => {
    const L = (Array.isArray(descs) ? descs : []).filter((d) => Array.isArray(d) && d.length === 128).slice(0, 12).map((d) => d.map((x) => Math.round(Number(x) * 1e5) / 1e5));
    if (L.length < 3) return false; loadSecrets(); secrets.face = L; saveSecrets(); return true;
  });
  ipcMain.handle('face:clear', () => { loadSecrets(); delete secrets.face; delete secrets.pin; saveSecrets(); apply('settings', { faceLock: { on: false } }); return true; });
  ipcMain.handle('pin:set', (e, pin) => {
    pin = String(pin || ''); if (!/^\d{4,8}$/.test(pin)) return false;
    const salt = crypto.randomBytes(16).toString('hex'); loadSecrets(); secrets.pin = { salt, hash: pinHash(pin, salt) }; saveSecrets(); return true;
  });
  ipcMain.handle('face:on', (e, on) => { const st = faceStatus(); if (on && (st.enrolled < 3 || !st.pin)) return false; apply('settings', { faceLock: { on: !!on } }); return true; });
  // só a tela de proteção recebe os rostos cadastrados
  ipcMain.handle('lock:faces', (e) => (lockWins.some((w) => !w.isDestroyed() && w.webContents === e.sender) ? (loadSecrets().face || []) : []));
  ipcMain.handle('lock:pin', (e, pin) => {
    if (!lockWins.some((w) => !w.isDestroyed() && w.webContents === e.sender)) return { ok: false };
    const now = Date.now(); if (now < lockUntil) return { ok: false, wait: Math.ceil((lockUntil - now) / 1000) };
    const p = loadSecrets().pin; if (!p) { unlockNow(); return { ok: true }; } // sem senha cadastrada: não prende ninguém
    const a = Buffer.from(pinHash(pin, p.salt), 'hex'), b = Buffer.from(p.hash, 'hex');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) { lockFails = 0; unlockNow(); return { ok: true }; }
    lockFails++; if (lockFails >= 5) { lockUntil = now + 30000; lockFails = 0; return { ok: false, wait: 30 }; }
    return { ok: false, left: 5 - lockFails };
  });
  ipcMain.handle('lock:face-ok', (e) => { if (lockWins.some((w) => !w.isDestroyed() && w.webContents === e.sender)) { unlockNow(); return true; } return false; });
  ipcMain.handle('lock:show', (e, why) => { const st = faceStatus(); if (st.enrolled < 3 || !st.pin) return false; showLock(why || 'teste'); return true; });
  // ao desbloquear o Windows ou voltar da suspensão
  const { powerMonitor } = require('electron');
  const onWake = () => { const f = state.settings.faceLock || {}; const st = faceStatus(); if (f.on && f.onUnlock && st.enrolled >= 3 && st.pin) setTimeout(() => showLock('desbloqueio'), 600); setTimeout(checkAlarms, 1200); };
  powerMonitor.on('unlock-screen', onWake); powerMonitor.on('resume', onWake);
}
function saveSecrets() { const s = JSON.stringify(secrets || {}); fs.writeFileSync(secretsFile(), safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(s) : Buffer.from(s)); }
function getKey(p) { return loadSecrets()[p] || ''; }
/* bichinho virtual: experiência e nível */
function addXp(n, why) {
  const pet = state.pet = state.pet || { xp: 0, level: 1 };
  pet.xp += n; const lv = ai.features.levelOf(pet.xp).level;
  if (lv > (pet.level || 1)) { pet.level = lv; notch({ reply: { text: `🎉 Subi para o nível ${lv}! Obrigado por cuidar de mim${why ? ' (' + why + ')' : ''}!`, mood: 'success', from: 'system' } }); }
}
/* bem-estar: lembretes de água e de pausa */
const lastWell = { water: Date.now(), stretch: Date.now() };
function wellnessTick() {
  const w = state.settings.wellness || {}; if ((state.settings.focusUntil || 0) > Date.now() || fsHidden) return;
  for (const [k, msg, mood] of [['water', '💧 Hora de beber um copo de água!', 'love'], ['stretch', '🧘 Que tal uma pausa? Levanta, alonga e descansa os olhos um pouquinho.', 'happy']]) {
    const c = w[k]; if (!c || !c.on) continue;
    if (Date.now() - lastWell[k] >= (c.every || 60) * 60000) { lastWell[k] = Date.now(); notch({ reply: { text: msg, mood, from: 'system' } }); }
  }
}
/* alertas do PC */
const alertState = { cpuHigh: 0, lastAlert: {} };
async function alertsTick() {
  const A = state.settings.alerts || {}; if (A.on === false) return;
  const s = await sysInfo(); const say = (k, t, every = 3 * 3600e3) => { if (Date.now() - (alertState.lastAlert[k] || 0) > every) { alertState.lastAlert[k] = Date.now(); notch({ reply: { text: t, mood: 'surprised', from: 'system' } }); } };
  alertState.cpuHigh = s.cpu >= 90 ? alertState.cpuHigh + 1 : 0;
  if (alertState.cpuHigh >= 4) say('cpu', `🔥 O processador está em ${s.cpu}% há um tempinho. Quer que eu veja o que está pesado? Diga "como está meu PC".`);
  alertState.memHigh = s.mem >= 95 ? (alertState.memHigh || 0) + 1 : 0;
  if (alertState.memHigh >= 5) say('mem', `🧠 A memória está em ${s.mem}% faz um tempinho. Diga "verifica meu PC" que eu te mostro o que está pesando.`);
  if (Number(s.diskFree) < 10) say('disk', `💾 Só ${s.diskFree} GB livres no disco C:. Que tal esvaziar a lixeira ou limpar os downloads?`);
}
let FRASES_GERAR = null; // frases personalizadas (kobiIpc preenche)
function initKobi() {
  antigravity.init({ getState: () => state, notify: (t) => notch({ reply: { text: t, from: 'system' } }) });
  discordbot.init({
    getState: () => state,
    getToken: () => (loadSecrets().discord || ''),
    chat: discordChat,
    notify: (t) => { try { notch({ reply: { text: t, from: 'system' } }); } catch { /* */ } },
  });
  discordbot.autoStart();
  setTimeout(async () => {
    try {
      const st = await antigravity.status(false);
      const cur = state.settings.antigravity || {};
      if (st && st.ok && st.model && !cur.model) { state.settings.antigravity = { ...cur, model: st.model }; save(); }
    } catch { /* sem Antigravity: segue normalmente */ }
  }, 3500);
  const ctx = {
    getState: () => state, getChat: () => state.chat || [], apply, music, desk, runClaude: runHeavy, bringFront, sysInfo,
    discordSendFile: (file, text) => discordbot.sendFile(curDiscordChan || '', file, text), waRead,
    antigravityAsk: (t, o) => antigravity.ask(t, o), antigravityReady: () => antigravity.ready(), antigravityStart: (t, o) => antigravity.start(t, o),
    frasesGerar: (id) => (FRASES_GERAR ? FRASES_GERAR(id) : Promise.resolve({ ok: false })),
    seqStart: (st) => { seqBusyAt = Date.now(); if (duck.active) duckRestore(true); seqVol.pcBase = -1; volume.get().then((v) => { seqVol.pcBase = v >= 0 ? v : -1; }).catch(() => {}); const pc = st ? Number(st.pcStart) : 0; if (pc > 0) seqPcFade(Math.min(100, pc), 'início'); }, // rotina Furana começando: nada de pausar a música
    musicCmd: (c) => { if (c === 'volup' || c === 'voldown') { volAdjust({ rel: c === 'volup' ? 1 : -1, step: 6 }); return; } if (MAC.IS_MAC && /^vol|mute/.test(c)) { if (c === 'mute') MAC.muteToggle(); else MAC.volStep(c === 'volup' ? 6 : -6); return; } const VK = { volup: 0xAF, voldown: 0xAE, mute: 0xAD }; if (VK[c]) { desk.tapKey(VK[c]); desk.tapKey(VK[c]); } else music.send(c); },
    musicPlay: async (q) => { const app0 = state.settings.musicApp || 'spotify'; if (app0 !== 'spotify') { const q1 = String(q || '').trim() ? await musicFix(q) : ''; return musicOther(app0, q1); }
      const q2 = await musicFix(q);
      // Spotify escolhido mas nem instalado nem conectado: não fica preso procurando, usa o YouTube Music
      if (String(q2 || '').trim() && !(music.status && music.status().connected) && !hasProtocol('spotify')) return musicOther('youtubemusic', q2);
      // Spotify travou (12 s sem tocar) ou deu erro na busca: troca sozinho para o YouTube Music
      if (String(q2 || '').trim()) {
        // Antes: 12 s sem resposta → abria o YouTube Music, mas o pedido ao Spotify continuava e tocava depois
        // (rotina do Furana: "tocou o Spotify, abriu o YouTube e tocou de novo"). Agora: se o Spotify já está tocando,
        // fica nele; espera mais um pouco; e se desistir, o Spotify que chegar atrasado é pausado.
        let gaveUp = false;
        const pP = music.playSearch(q2, (s) => notch({ musicCard: s })).then((r) => { if (gaveUp && r && !/^(Sua conexão|Não consegui|Não deu)/i.test(r)) { try { music.send('pause'); } catch { /* */ } } return r; }).catch(() => null);
        const wait = (ms) => Promise.race([pP, new Promise((res) => setTimeout(() => res(null), ms))]);
        let r0 = await wait(12000);
        if (!r0 && musicPlayingNow()) { seqLog && seqLog('música: Spotify demorou para responder, mas já está tocando: fica no Spotify'); return 'Tocando no Spotify.'; }
        if (!r0) { r0 = await wait(8000); if (!r0 && musicPlayingNow()) return 'Tocando no Spotify.'; }
        if (!r0 || /^(Sua conexão com o Spotify expirou|Não consegui|Não deu)/i.test(r0)) { gaveUp = true; return musicOther('youtubemusic', q2); }
        musicRemember(r0); return r0;
      } const r = await music.playSearch(q2, (s) => notch({ musicCard: s })); musicRemember(r); return r; },
    musicResume: () => music.resume((s) => notch({ musicCard: s })),
    placeWindow, minimizeAll, vpnConnect, browserTask,
    saveRoutines: (list) => { state.routines = (list || []).slice(0, 40); save(); broadcast(); },
    chat: kobiChat,
    setEvents: (list) => { state.events = list; save(); broadcast(); },
    notifyPhone: (t) => { notch({ reply: { text: t, mood: 'happy', from: 'phone' } }); },
    // celular como microfone: o que ele ouviu vira um comando de voz aqui no PC
    // celular só como microfone: o som vai direto para o ouvido do Furana (entalho e Configurações)
    phoneAudio: (buf) => { for (const w of [notchWin, settingsWin, testWin]) if (w && !w.isDestroyed()) w.webContents.send('phoneAudio', buf); },
    phoneMic: (t, wake) => { if (!state.settings.notch) apply('settings', { notch: true }); notch(wake ? { phoneWake: true } : { phoneHeard: t }); },
    getKey, addXp,
    musicDevices: () => music.devices(), musicTransfer: (id) => music.transfer(id),
    onClips: (list) => notch({ clips: list }),
    volAdjust, volApp, volMusic, volPlaying: () => volume.playing(), mediaAct: (re, act) => media.act(re, act), ytKey,
    duckPaused: () => !!(duck.active && duck.paused),
    duckKeepPaused,
    readPage,
    webSearch,
    makePdf,
    openOnMonitor,
    monitors: () => screen.getAllDisplays().length,
    memFx: (o) => notch({ memfx: o }), // animação do cérebro procurando na memória
    showView: (v) => { if (!state.settings.notch) apply('settings', { notch: true }); setTimeout(() => notch({ open: true, view: v }), 200); },
    pcScanOpen: () => { if (!state.settings.notch) apply('settings', { notch: true }); setTimeout(() => notch({ open: true, view: 'pcscan', pcscanStart: true }), 200); },
    pcClean: (o) => pcscan.clean(o),
    onWork: (w) => notch({ work: w || false }),
    preSay: (list) => notch({ preSay: list }), // saudação + "iniciando sistemas Stark" na hora, antes da rotina carregar
    filler: () => { const f = require('./frases').pick(['pensando'], { humor: 0.15 }); if (f) notch({ filler: f }); }, // "Um instante, senhor" enquanto a IA pensa
    searxng,
    opencomputer,
    jasevision,
    antigravityReady: () => antigravity.ready(),
    onOcEvent: (ev) => {
      try { toPanel('oc:ev', ev); } catch { /* */ }
      try {
        if (ev && ev.type === 'approval') notch({ ocApproval: ev });
        else if (ev && ev.type === 'progress') notch({ work: { icon: '🖥️', label: ev.summary || ev.tool, eta: 5, at: Date.now() } });
        else if (ev && (ev.type === 'done' || ev.type === 'error')) notch({ work: false });
      } catch { /* */ }
    },
  };
  // Provisionamento automático multiplataforma (OpenMausBot, repos, GPT-Researcher, yt-dlp, DeskDive, ADB)
  try { bootstrap.ensureAll().catch(() => {}); } catch { /* */ }
  ctx.email = email; email.init(ctx);
  searxng.init(ctx);
  opencomputer.init(ctx);
  deskdive.init(ctx);
  jasevision.init(ctx);
  ai.init(ctx); phone.init(ctx);
  openmausbot.init({
    getState: () => state,
    apply: (type, p) => apply(type, p),
    ai,
    getKey: (p) => loadSecrets()[p] || '',
    chat: (t, from) => kobiChat(t, from),
    searxng,
    opencomputer,
    jasevision,
    session: session.defaultSession,
    notify: (t) => notch({ reply: { text: t, from: 'system' } }),
  });
  // Auto-inicia o OpenMausBot em segundo plano para a equipe multi-agente estar sempre pronta
  if (state.settings.openmausbot && state.settings.openmausbot.enabled !== false && state.settings.openmausbot.autoStart !== false) {
    setTimeout(() => { openmausbot.start().catch(() => {}); }, 2500);
  }
  telegrambot.init({
    getState: () => state,
    saveChatId: (chatId) => {
      try {
        state.settings.integr = state.settings.integr || {};
        state.settings.integr.telegram = { ...(state.settings.integr.telegram || {}), chatId: String(chatId) };
        save();
        broadcast();
      } catch { /* ignore */ }
    },
    ask: async (text) => {
      // Pedidos que envolvem a tela/PC/apps abertos: a Furana executa direto com as ferramentas nativas
      // (ver_tela, controlar_pc, abrir, rodar_comando...) e devolve o resultado REAL + print da tela.
      // Antes isso era delegado ao Operador PC e a Furana respondia só "pedi a ele, te aviso" sem nunca avisar.
      const pcIntent = /\b(tela|print|screenshot|captura|monitor|webcam|camera|c[aâ]mera|abr[ea]|abrir|abre|clica|clicar|digita|digitar|launcher|anydesk|porcentagem|progresso|janela|aplicativo|app|barra|hydra|steam|discord|jogo|aberto|o que (est[aá]|tem) (aberto|na))/i.test(text);
      let screenShot = null;
      if (pcIntent) {
        try {
          const wantsShot = /\b(tela|print|screenshot|captura|mostra|manda.*(foto|imagem))/i.test(text) || /launcher|anydesk|porcentagem|progresso|janela/i.test(text);
          const r = await Promise.race([
            ai.chat(text),
            new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 240000)),
          ]);
          const out = String((r && r.text) || '').trim();
          const promised = /\b(vou (abrir|verificar|ver|fazer|pedir)|ja (vou|volto)|pedi ao|te aviso|assim que)\b/i.test(out.normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
          if (out && !promised) {
            if (wantsShot) { try { const cap = await opencomputer.captureScreenBuffer(); screenShot = cap.buf; } catch { /* sem print */ } }
            return { text: out, photo: screenShot };
          }
        } catch { /* cai para o fluxo da equipe */ }
      }
      const ombCfg = (state.settings && state.settings.openmausbot) || {};
      if (ombCfg.enabled !== false && openmausbot.status().installed) {
        const res = await openmausbot.askAndWait(text, { from: 'telegram', timeoutMs: 420000 });
        if (res && res.ok && res.text) return { text: res.text };
      }
      return kobiChat(text, 'telegram');
    },
  });
  telegrambot.ensure().catch(() => {});
  // App Mobile Furana (Conexões → App Mobile): código 6 dígitos + QR + Túnel Cloudflare + Controle Remoto Meu PC
  mobileapp.init({
    getState: () => state,
    apply: (t, p) => apply(t, p),
    getKey: (p) => (loadSecrets()[p] || ''),
    openmausbot,
    opencomputer,
    ai,
    sttCloud,
    volGet: () => volume.get(),
    volSet: (v) => volume.set(v),
    volAdjust,
    musicGet: () => music.get(),
    musicCmd: (c) => {
      const VK = { volup: 0xAF, voldown: 0xAE, mute: 0xAD };
      if (VK[c]) { desk.tapKey(VK[c]); return; }
      if (['toggle', 'next', 'prev', 'play', 'pause'].includes(c)) music.send(c);
    },
    lockPc: () => {
      const { spawn } = require('child_process');
      if (process.platform === 'linux') { try { require('./linux').lock(); } catch { /* */ } return; }
      if (MAC.IS_MAC) { try { MAC.lock(); } catch { /* */ } return; }
      try { spawn('rundll32.exe', ['user32.dll,LockWorkStation'], { detached: true, stdio: 'ignore' }).unref(); } catch { /* */ }
    },
    chat: (t, from) => kobiChat(t, from),
    version: app.getVersion(),
    notify: (t) => notch({ reply: { text: t, from: 'system', mood: 'happy' } }),
    onMobileStatus: () => mobileapp.status().then((st) => toPanel('mob:status', st)).catch(() => {}),
  });
  app.on('web-contents-created', (_e, contents) => {
    if (contents.getType() !== 'webview') return;
    contents.setWindowOpenHandler(({ url }) => {
      if (url && /^https?:\/\//i.test(url)) shell.openExternal(url);
      return { action: 'deny' };
    });
  });
  ctx.onMcp = (st) => toPanel('mcp', st); require('./mcp').init(ctx); // conexões MCP
  setInterval(wellnessTick, 60e3); setInterval(alertsTick, 30e3);
  if (updater.setEmail) updater.setEmail(() => (state.settings.license && state.settings.license.email) || '');
  setTimeout(() => { updater.check(false).catch(() => {}); }, 15000);
  setInterval(() => { updater.check(false).catch(() => {}); }, 4 * 3600e3);
  startVoiceServer();
  try { seedMemoriesFromChat(); } catch { /* */ }
  try { localstt.init(app.getPath('userData')); if (sttProvider() === 'local' && localstt.available()) localstt.start().catch(() => {}); } catch { /* */ }
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(perm === 'media' || perm === 'notifications'));
  session.defaultSession.setPermissionCheckHandler((wc, perm) => perm === 'media' || perm === 'notifications');
  if (state.settings.phone.enabled) phone.start();
  if (!process.env.DW_CAPTURE) registerKobiKeys();
  setInterval(pollFullscreen, 700);
  try { music.setWebSearch && music.setWebSearch(webSearch); } catch { /* */ }
  if (!process.env.DW_CAPTURE) watchDownloads();
  // celular como microfone conectado? mostra um iconezinho no entalho
  let phoneMicOn = false; setInterval(() => { let on = false; try { const s = phone.status(); on = !!(s.mic && Date.now() - s.mic < 6000); } catch { /* */ } if (on !== phoneMicOn) { phoneMicOn = on; notch({ phoneMic: on }); } }, 1500);
  setInterval(() => { if (state.settings.gcal.ics && Date.now() - (state.settings.gcal.lastSync || 0) > 15 * 60e3) phone.syncGoogle(); }, 60e3);
}
function kobiIpc() {
  ipcMain.handle('ai:chat', (e, text, from, rid) => kobiChat(text, from, rid));
  /* instalado mas desligado (comum logo depois de atualizar o Furana/reiniciar): liga antes de mostrar, senão parece que sumiu */
  ipcMain.handle('ai:status', async () => { const s = await ai.ollamaStatus(); if (s.installed && !s.running && (state.settings.ai.provider || 'ollama') === 'ollama') { await ai.ensureRunning().catch(() => {}); return ai.ollamaStatus(); } return s; });
  ipcMain.handle('ai:keys', () => { const s = loadSecrets(); return Object.fromEntries(Object.keys(ai.CLOUD).map((k) => [k, s[k] ? '••••' + String(s[k]).slice(-4) : ''])); });
  ipcMain.handle('ai:setKey', (e, p, k) => { if (!ai.CLOUD[p]) return false; loadSecrets(); if (k) secrets[p] = String(k).trim(); else delete secrets[p]; saveSecrets(); ai.resetChat(); if (['gemini', 'groq', 'venice', 'openrouter', 'cloudflare'].includes(p)) { try { openmausbot.syncBrainMode().then(() => broadcast()).catch(() => {}); } catch { /* */ } } return true; });
  ipcMain.handle('ai:models', (e, p) => ai.listModels(p));
  ipcMain.handle('ai:test', (e, p, m, t) => ai.testModel(p, m, String(t || '').slice(0, 500)));
  ipcMain.handle('ai:cloud', () => Object.fromEntries(Object.entries(ai.CLOUD).map(([k, v]) => [k, { name: v.name, models: v.models || null }])));
  // SearXNG (pesquisa rápida), OpenComputer (tela + controle em tempo real) e Jase Vision AI (webcam)
  ipcMain.handle('searx:status', () => searxng.status());
  ipcMain.handle('searx:start', () => searxng.start());
  ipcMain.handle('searx:stop', () => { searxng.stop(); return true; });
  ipcMain.handle('searx:install', () => searxng.install());
  ipcMain.handle('searx:search', (_e, q, opts) => searxng.search(q, opts));
  ipcMain.handle('oc:status', () => opencomputer.status());
  ipcMain.handle('oc:initPortal', () => opencomputer.initPortal());
  ipcMain.handle('oc:capture', () => opencomputer.capturePrimaryScreen(null));
  ipcMain.handle('oc:analyze', (_e, q) => opencomputer.analyzeScreen(q));
  ipcMain.handle('oc:run', (_e, goal, opts) => opencomputer.runTask(goal, opts));
  ipcMain.on('oc:abort', () => opencomputer.abort());
  ipcMain.handle('oc:approve', (_e, id, ok) => opencomputer.resolveApproval(id, ok));
  ipcMain.handle('oc:liveStart', (_e, ms) => opencomputer.startLive(ms));
  ipcMain.handle('oc:liveStop', () => opencomputer.stopLive());
  ipcMain.handle('dd:status', () => deskdive.status());
  ipcMain.handle('dd:doctor', () => deskdive.doctor());
  ipcMain.handle('dd:capture', () => deskdive.captureFast());
  ipcMain.handle('dd:start', (_e, opts) => deskdive.startSession(opts));
  ipcMain.handle('dd:stop', () => deskdive.stopSession());
  ipcMain.handle('jv:status', () => jasevision.status());
  ipcMain.handle('jv:capture', (_e, camId) => jasevision.captureWebcamFrame(camId));
  ipcMain.handle('jv:analyze', (_e, q, camId) => jasevision.captureAndAnalyze(q, camId));
  ipcMain.handle('jv:analyzeDataUrl', (_e, dataUrl, q) => jasevision.analyzeDataUrl(dataUrl, q));
  ipcMain.handle('jv:startServer', () => { jasevision.startServer(); return jasevision.status(); });
  ipcMain.handle('jv:stopServer', () => { jasevision.stopServer(); return jasevision.status(); });
  // OpenMausBot (chat multi-agente embutido na aba Conversar)
  ipcMain.handle('omb:status', () => openmausbot.status());
  ipcMain.handle('omb:start', () => openmausbot.start());
  ipcMain.handle('omb:stop', () => { openmausbot.stop(); return openmausbot.status(); });
  ipcMain.handle('omb:restart', () => openmausbot.restart());
  ipcMain.handle('omb:seedTeam', (_e, force) => openmausbot.seedFuranaTeam(!!force));
  ipcMain.handle('omb:syncBrain', (_e, opts) => openmausbot.syncBrainMode(opts));
  ipcMain.handle('omb:brainStatus', () => openmausbot.brainSyncStatus());
  ipcMain.handle('omb:testGemini', () => openmausbot.testGeminiAndModels());
  ipcMain.handle('repos:status', () => require('./repotools').status());
  ipcMain.handle('omb:send', (_e, text) => openmausbot.sendToFurana(text));
  // Telegram (bot bidirecional para conversar com a Furana)
  ipcMain.handle('tg:status', () => telegrambot.status());
  ipcMain.handle('tg:start', () => telegrambot.start());
  ipcMain.handle('tg:stop', () => { telegrambot.stop(); return telegrambot.status(); });
  ipcMain.handle('tg:set', (_e, patch) => {
    state.settings.telegramBot = { ...(state.settings.telegramBot || {}), ...(patch || {}) };
    save(); broadcast();
    return telegrambot.ensure();
  });
  // App Mobile Furana (Conexões → App Mobile)
  ipcMain.handle('mob:status', () => mobileapp.status());
  ipcMain.handle('mob:start', async () => {
    state.settings.mobileApp = { ...(state.settings.mobileApp || {}), enabled: true };
    save(); broadcast();
    const st = await mobileapp.start();
    toPanel('mob:status', st);
    return st;
  });
  ipcMain.handle('mob:stop', async () => {
    state.settings.mobileApp = { ...(state.settings.mobileApp || {}), enabled: false };
    save(); broadcast();
    mobileapp.stop();
    const st = await mobileapp.status();
    toPanel('mob:status', st);
    return st;
  });
  ipcMain.handle('mob:gencode', async () => {
    if (!(await mobileapp.status()).running) {
      state.settings.mobileApp = { ...(state.settings.mobileApp || {}), enabled: true };
      save(); broadcast();
      await mobileapp.start();
    }
    mobileapp.generateCode();
    const st = await mobileapp.status();
    toPanel('mob:status', st);
    return st;
  });
  ipcMain.handle('mob:tunnel', async (_e, on) => {
    state.settings.mobileApp = { ...(state.settings.mobileApp || {}), remoteTunnel: !!on };
    save(); broadcast();
    if (on) mobileapp.startTunnel().catch(() => {});
    else mobileapp.stopTunnel();
    const st = await mobileapp.status();
    toPanel('mob:status', st);
    return st;
  });
  ipcMain.handle('mob:revoke', async (_e, id) => {
    const st = await mobileapp.revokeDevice(String(id || ''));
    toPanel('mob:status', st);
    return st;
  });
  ipcMain.handle('mob:openapk', async () => {
    const st = await mobileapp.status();
    if (st && st.apkPath && fs.existsSync(st.apkPath)) {
      shell.showItemInFolder(st.apkPath);
      return { ok: true, path: st.apkPath };
    }
    return { ok: false, path: st ? st.apkPath : '' };
  });
  // Google Antigravity (CLI agy): tarefas pesadas com a conta que a pessoa já tem, sem chave de API
  ipcMain.handle('ag:status', async (e, force) => {
    const st = await antigravity.status(!!force);
    const cur = state.settings.antigravity || {};
    if (st && st.ok && st.model && !cur.model) { state.settings.antigravity = { ...cur, model: st.model }; save(); broadcast(); }
    return st;
  });
  ipcMain.handle('ag:models', (e, force) => antigravity.models(!!force));
  ipcMain.handle('ag:usage', () => antigravity.usage());
  ipcMain.handle('ag:test', (e, p, m) => antigravity.test(p, m, (state.settings.antigravity || {}).autoApprove !== false));
  ipcMain.handle('ag:run', async (e, p, o) => antigravity.run(String(p || ''), o || {}));
  ipcMain.on('ag:stop', () => { try { antigravity.stop(); } catch { /* */ } });
  ipcMain.handle('ag:login', () => antigravity.openLogin());
  ipcMain.handle('ag:install', () => antigravity.install());
  ipcMain.handle('ag:pick', async () => {
    const r = await dialog.showOpenDialog({ properties: ['openDirectory'], title: 'Onde o Antigravity deve trabalhar?' });
    if (r.canceled || !r.filePaths[0]) return '';
    state.settings.antigravity = { ...(state.settings.antigravity || {}), dir: r.filePaths[0] }; save(); broadcast();
    return r.filePaths[0];
  });
  ipcMain.handle('ag:set', (e, patch) => {
    state.settings.antigravity = { ...(state.settings.antigravity || {}), ...(patch || {}) }; save(); broadcast();
    return antigravity.status(false);
  });
  // Discord: bot que conversa com o Furana pelo app (token fica criptografado em secrets.bin)
  ipcMain.handle('dc:status', () => discordbot.status());
  ipcMain.handle('dc:hasToken', () => { const t = loadSecrets().discord; return t ? '••••' + String(t).slice(-4) : ''; });
  ipcMain.handle('dc:setToken', (e, k) => { loadSecrets(); if (k) secrets.discord = String(k).trim(); else { delete secrets.discord; try { discordbot.disconnect(); } catch { /* */ } } saveSecrets(); return true; });
  ipcMain.handle('dc:connect', (e, t) => discordbot.connect(t));
  ipcMain.handle('dc:disconnect', () => discordbot.disconnect());
  ipcMain.handle('dc:test', (e, t) => discordbot.test(t));
  ipcMain.handle('dc:invite', () => discordbot.inviteUrl());
  ipcMain.handle('dc:open', (e, u) => { const s = String(u || ''); if (/^https:\/\/(discord\.com|discordapp\.com)\//.test(s)) { shell.openExternal(s); return true; } return false; });
  ipcMain.handle('tts:status', () => tts.status());
  // progresso do download da voz: no máximo ~3 avisos por segundo (antes ia um por pedaço baixado e a tela piscava)
  let ttsAt = 0, ttsKey = '';
  const ttsPush = () => { const s = tts.status(); const j = s.job || {}; const k = [j.busy, j.status, j.error].join('|'); const now = Date.now(); if (k === ttsKey && now - ttsAt < 350) return; ttsKey = k; ttsAt = now; toPanel('tts', s); };
  ipcMain.on('tts:install', (e, id) => tts.install(id, ttsPush));
  ipcMain.handle('tts:synth', async (e, text, id, ls) => { try { return await tts.synth(text, id, ls); } catch (err) { return { error: String((err && err.message) || err) }; } });
  // voz premium (Fish Audio) — etapa 1, teste local: ver premium.js
  const premium = require('./premium');
  ipcMain.handle('premium:speak', (e, id, text, voice, speed) => { premium.speak(e.sender, String(id), text, voice, () => loadSecrets().fish, speed); return true; });
  ipcMain.handle('premium:stop', (e, id) => premium.stop(String(id)));
  // a fala da rotina já foi gerada (está no cache)? o entalho espera por ela em vez de cair na voz normal
  ipcMain.handle('premium:ready', (e, text) => { const v = state.settings.voice; return premium.ready(text, v.premiumVoice || premium.DEFAULT_VOICE, v.premiumSpeed || 1); });
  ipcMain.handle('premium:voices', (e, q) => premium.voices(loadSecrets().fish, q));
  // 4.9.30: frases personalizadas (Funções › Frases personalizadas): grava o áudio uma vez e guarda em <userData>/frases-custom
  {
    const frases = require('./frases');
    const item = (id) => ((state.settings.frasesCustom || []).find((x) => x && x.id === id));
    const gerando = new Map();
    const gerar = (id) => {
      const x = item(id); const v = state.settings.voice || {};
      if (!x || x.voz === 'gravada' || !String(x.texto || '').trim()) return Promise.resolve({ ok: false });
      if (!v.premium) return Promise.resolve({ ok: true, live: true }); // sem a voz do Furana: fala na hora com a voz normal (local, rápida)
      const out = frases.genFile(x, v); if (fs.existsSync(out)) return Promise.resolve({ ok: true, file: out });
      if (gerando.has(out)) return gerando.get(out);
      const voice = v.premiumVoice || premium.DEFAULT_VOICE; const sp = v.premiumSpeed || 1; const txt = String(x.texto).trim();
      const p = premium.prefetch([txt], voice, () => loadSecrets().fish, sp, 1).then(() => {
        const src = premium.fileFor(txt, voice, sp); if (!fs.existsSync(src)) return { ok: false, error: 'A voz não respondeu agora. Tente de novo em instantes.' };
        fs.mkdirSync(frases.cDir(), { recursive: true });
        // apaga as versões antigas desta frase (texto ou voz mudaram)
        try { for (const f of fs.readdirSync(frases.cDir())) if (f.startsWith(String(x.id) + '-') && !f.endsWith('-rec.webm')) fs.unlinkSync(path.join(frases.cDir(), f)); } catch { /* */ }
        fs.copyFileSync(src, out); return { ok: true, file: out };
      }).catch((err) => ({ ok: false, error: String((err && err.message) || err) })).finally(() => gerando.delete(out));
      gerando.set(out, p); return p;
    };
    FRASES_GERAR = gerar;
    ipcMain.handle('frases:gerar', (e, id) => gerar(String(id)));
    ipcMain.handle('frases:arquivo', (e, id) => frases.customFile(item(String(id)), state.settings.voice));
    ipcMain.handle('frases:gravacao', (e, id, buf) => {
      try { const x = item(String(id)); if (!x || !buf || buf.byteLength > 5e6) return false; fs.mkdirSync(frases.cDir(), { recursive: true }); fs.writeFileSync(frases.recFile(x), Buffer.from(buf)); return true; } catch { return false; }
    });
    ipcMain.handle('frases:apagar', (e, id) => { try { const k = String(id).replace(/[^\w-]/g, ''); for (const f of fs.readdirSync(frases.cDir())) if (f.startsWith(k + '-')) fs.unlinkSync(path.join(frases.cDir(), f)); } catch { /* */ } return true; });
  }
  ipcMain.handle('premium:hasKey', () => { const s = loadSecrets(); const k = s.eleven || s.fish; return k ? '••••' + String(k).slice(-4) : ''; });
  ipcMain.handle('premium:setKey', (e, k) => { loadSecrets(); if (k) secrets.fish = String(k).trim(); else delete secrets.fish; saveSecrets(); return true; });
  // ElevenLabs: voz premium com a API key do próprio usuário (chave local, só quando o provedor estiver selecionado)
  premium.setEleven(() => ((state.settings.voice && state.settings.voice.premiumProvider === 'elevenlabs') ? { key: loadSecrets().eleven } : null));
  ipcMain.handle('el:hasKey', () => (loadSecrets().eleven ? '••••' + String(secrets.eleven).slice(-4) : ''));
  ipcMain.handle('el:setKey', (e, k) => { loadSecrets(); if (k) secrets.eleven = String(k).trim(); else delete secrets.eleven; saveSecrets(); return true; });
  ipcMain.handle('el:voices', (e, q) => premium.elevenVoices(loadSecrets().eleven, q));
  // voz premium vendida em pacotes (servidor do Furana + Mercado Pago): o cliente não digita chave nenhuma — a licença deste PC
  // identifica a pessoa. Compra: abre o checkout no navegador e fica conferindo o saldo; caiu o pagamento → liga o Furana sozinho.
  const VOZ_API = process.env.KOBI_VOZ_API || 'https://kobi-licencas.hiagorzandonadi.workers.dev';
  const vozAuth = () => { const l = state.settings.license || {}; return { id: l.id, device: license.deviceId() }; };
  premium.setServer(() => ({ api: VOZ_API, ...vozAuth() }), (n) => toPanel('voz', { gasto: n }));
  async function vozPost(p, extra) {
    try { const r = await fetch(VOZ_API + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...vozAuth(), ...(extra || {}) }), signal: AbortSignal.timeout(12000) }); return { status: r.status, j: await r.json().catch(() => null) }; }
    catch { return { status: 0, j: null }; }
  }
  let vozPoll = null;
  function vozLigar() { // mesmo que tocar em "Selecionar" no Furana
    const v = state.settings.voice, a = state.settings.ai;
    v.premiumProvider = ''; v.premium = true; v.tts = true; v.jarvisOwned = true; a.personality = 'jarvis'; save(); broadcast(); // jarvisOwned: libera o entalho Furana
  }
  ipcMain.handle('voz:conta', async () => { const r = await vozPost('/voz/conta'); if (r.j && r.j.ok && ((r.j.total || 0) > 0 || (r.j.falas || 0) > 0) && !state.settings.voice.jarvisOwned) { state.settings.voice.jarvisOwned = true; save(); broadcast(); } return r.j && r.j.ok ? r.j : { ok: false, error: r.status === 403 ? 'licenca' : 'offline' }; });
  ipcMain.handle('voz:comprar', async (e, pacote) => {
    const antes = await vozPost('/voz/conta'); const base = antes.j && antes.j.ok ? antes.j.chars : null;
    const r = await vozPost('/voz/comprar', { pacote: String(pacote || '') });
    if (!r.j || !r.j.ok || !/^https:\/\//.test(String(r.j.link || ''))) return { ok: false, error: (r.j && r.j.error) || 'offline' };
    if (process.env.DW_CAPTURE) console.log('VOZ link (teste, não abre):', r.j.link); else shell.openExternal(r.j.link);
    // confere o saldo a cada 5 s por até 20 min (Pix pode levar um pouco); assim que subir, libera e avisa
    clearInterval(vozPoll); const t0 = Date.now();
    vozPoll = setInterval(async () => {
      if (Date.now() - t0 > 20 * 60e3) { clearInterval(vozPoll); return; }
      const c = await vozPost('/voz/conta'); if (!c.j || !c.j.ok) return;
      if (base == null || c.j.chars > base) {
        clearInterval(vozPoll); const novas = base == null ? c.j.falas : Math.floor((c.j.chars - base) / (c.j.fala || 150));
        vozLigar(); toPanel('voz', { conta: c.j, liberada: novas });
        notch({ reply: { text: `✅ Voz do Furana liberada! Você tem ${c.j.falas} falas.`, from: 'system', mood: 'happy' } });
      }
    }, 5000);
    return { ok: true };
  });
  ipcMain.handle('premium:log', (e, n) => premium.lastLog(n));
  ipcMain.handle('premium:clearCache', () => premium.clearCache());
  ipcMain.handle('upd:status', () => updater.status());
  ipcMain.handle('upd:check', () => updater.check(true));
  ipcMain.on('upd:install', () => updater.install());
  ipcMain.handle('clips:get', () => ai.features.clips());
  // gaveta do entalho (arrastar arquivos para guardar e depois arrastar para fora)
  const shelf = require('./shelf');
  ipcMain.handle('shelf:list', () => shelf.list().catch(() => []));
  ipcMain.handle('shelf:add', (e, p) => shelf.add(p));
  ipcMain.handle('shelf:addBytes', (e, n, b) => { try { return shelf.addBytes(n, b); } catch { return 0; } });
  ipcMain.handle('shelf:addUrl', (e, u) => shelf.addUrl(u).catch(() => 0));
  ipcMain.handle('shelf:addText', (e, t) => { try { return shelf.addText(t); } catch { return 0; } });
  ipcMain.handle('shelf:remove', (e, n) => shelf.remove(n));
  ipcMain.handle('shelf:open', (e, n) => shelf.open(n));
  ipcMain.handle('shelf:yt', (e, id, kind) => shelf.youtube(id, kind, (p) => { try { e.sender.send('notch', { shelfProg: p }); } catch { /* */ } }).catch((err) => ({ ok: false, error: err.message })));
  ipcMain.handle('shelf:ytCancel', () => shelf.youtubeCancel());
  ipcMain.handle('shelf:igLogin', () => shelf.igLogin().catch(() => false));
  // gravador de tela do entalho (por enquanto só para o dono — ver recorder.js)
  require('./recorder').init({ notchWin: () => notchWin, state: () => state });
  // inventário da Loja do Furana (presentes que chegam do site + o que o Furana veste). Por enquanto só para o dono.
  require('./inventory').init({ notchWin: () => notchWin, state: () => state });
  ipcMain.on('shelf:drag', (e, n) => { try { shelf.startDrag(e.sender, n); } catch (err) { console.error('shelf drag', err); } });
  ipcMain.handle('clips:copy', (e, t) => { require('electron').clipboard.writeText(String(t || '')); return true; });
  ipcMain.handle('music:devices', () => music.devices());
  ipcMain.handle('stt:cloud', (e, bytes, name, mode) => sttCloud(bytes, name, mode));
  ipcMain.handle('stt:which', () => sttProvider());
  ipcMain.on('stt:warm', () => sttWarm());
  ipcMain.handle('stt:fix', (e, text, name, mode) => sttFix(text, name, mode));
  ipcMain.handle('stt:vocab', (e, op) => { if (op === 'clear') { state.settings.voice = { ...state.settings.voice, vocab: {} }; save(); } return Object.keys(((state.settings.voice || {}).vocab) || {}).length; });
  ipcMain.handle('vol:get', () => volume.get());
  ipcMain.on('ai:cancel', () => { try { ai.cancel(); } catch { /* */ } });
  ipcMain.handle('notif:apps', () => { syncNotifWatcher(); return [...notifApps].sort(); });
  ipcMain.on('notif:open', (e, n) => { try { openNotif(n); } catch { /* */ } });
  ipcMain.handle('wa:reply', (e, name, text, phone) => waReply(name, text, phone));
  ipcMain.handle('wa:transcribe', (e, name) => waTranscribe(name));
  // WhatsApp no Furana (Celular → WhatsApp no Furana): ligar mostra a janela com o QR; desligar fecha e sai da conta
  ipcMain.handle('waweb:status', () => ({ on: !!state.settings.waWeb, state: waState }));
  ipcMain.handle('waweb:on', (e, on) => {
    if (on) { apply('settings', { waWeb: true }); waStart(true); } else { apply('settings', { waWeb: false }); waStop(true); }
    return { on: !!state.settings.waWeb, state: waState };
  });
  ipcMain.on('waweb:show', () => { if (state.settings.waWeb) waStart(true); });
  ipcMain.handle('mac:say', (e, t, rate, voice) => MAC.say(t, rate, voice ? String(voice).replace(/[^\w ().-]/g, '') : undefined));
  ipcMain.handle('mac:voices', () => MAC.voices());
  ipcMain.on('mac:sayStop', () => MAC.sayStop());
  ipcMain.handle('tts:sys', (e, t, o) => sysSay(t, o || {}));
  ipcMain.on('tts:sysStop', () => sysSayStop());
  ipcMain.handle('vol:set', (e, p) => volume.set(p));
  // barra do player: mexe só no volume do Spotify (mixer do Windows ou pela conta do Spotify); sem Spotify, volume geral
  // volume da MÚSICA (separado do volume do PC): mexe no programa que está tocando no mixer do Windows
  // (app do Spotify, ou o navegador quando é o Spotify/YouTube pela web); sem isso, pela conta do Spotify.
  // Nunca cai no volume geral do PC (para isso tem o cartão "Volume do PC"). v = -1: não deu para ler agora.
  ipcMain.handle('vol:music', async (e, set) => {
    const s = set == null ? -1 : Number(set);
    let m = null; try { m = await music.get(); } catch { /* */ }
    const src = String((m && m.app) || '');
    const PROC = [[/spotify/i, 'Spotify', 'Spotify'], [/chrome/i, 'chrome', 'Chrome'], [/msedge|edge/i, 'msedge', 'Edge'], [/firefox/i, 'firefox', 'Firefox'], [/brave/i, 'brave', 'Brave'], [/opera/i, 'opera', 'Opera'], [/deezer/i, 'Deezer', 'Deezer'], [/tidal/i, 'TIDAL', 'Tidal'], [/amazon/i, 'Amazon Music', 'Amazon Music'], [/applemusic|itunes/i, 'AppleMusic', 'Apple Music'], [/vlc/i, 'vlc', 'VLC']];
    const hit = PROC.find(([re]) => re.test(src));
    const name = hit ? hit[2] : 'Spotify';
    const mine = (r) => { if (s >= 0 && r.v >= 0) musUser = { v: r.v, at: Date.now() }; return r; }; // mexeu na barrinha: vale o seu
    if (!MAC.IS_MAC) {
      for (const p of hit ? [hit[1]] : ['Spotify']) { const a = await volume.app(p, s); if (a >= 0) return mine({ v: a, src: 'app', name }); }
      if (hit && hit[1] !== 'Spotify') { const a = await volume.app('Spotify', s); if (a >= 0) return mine({ v: a, src: 'app', name: 'Spotify' }); }
    }
    const w = await music.spVolume(s); if (w >= 0) return mine({ v: w, src: 'spotify', name: 'Spotify' });
    return { v: -1, src: 'nenhum', name };
  });
  ipcMain.handle('learn:pick', async (e, folder) => {
    const w = BrowserWindow.fromWebContents(e.sender);
    const r = await dialog.showOpenDialog(w, folder ? { title: 'Escolha a pasta', properties: ['openDirectory'] } : { title: 'Escolha o programa, ícone ou arquivo', defaultPath: app.getPath('desktop'), properties: ['openFile', 'dontAddToRecent'], filters: [{ name: 'Programas e atalhos', extensions: ['lnk', 'url', 'exe', 'app', 'bat', 'cmd'] }, { name: 'Qualquer arquivo', extensions: ['*'] }] });
    return r.canceled ? '' : r.filePaths[0] || '';
  });
  ipcMain.handle('learn:open', async (e, t) => {
    t = String(t || '').trim(); if (!t) return false;
    if (/^(https?:\/\/|www\.)/i.test(t) || /^[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/.test(t)) { await shell.openExternal(/^https?:/i.test(t) ? t : 'http' + (/^www\./i.test(t) ? 's' : '') + '://' + t); return true; }
    return (await shell.openPath(t)) === '';
  });
  // segurar o 🎙️ com o mouse: quando o botão esquerdo é solto (em qualquer lugar da tela), ele responde
  ipcMain.on('hold:mouse', () => {
    // Mac: botão do mouse pelo CoreGraphics (soltar fora do entalho também conta)
    if (MAC.IS_MAC && MAC.holdable()) { const t0 = Date.now(); let seen = false; clearInterval(pttT); pttT = setInterval(() => { const down = MAC.mouseDown(); if (down) seen = true; if (!seen && Date.now() - t0 > 500) { clearInterval(pttT); pttT = null; return; } if ((seen && !down) || Date.now() - t0 > 60000) { clearInterval(pttT); pttT = null; notch({ talkRelease: true }); } }, 40); return; }
    if (!desk.available()) return; const t0 = Date.now(); clearInterval(pttT);
    pttT = setInterval(() => { let down = true; try { down = desk.isDown(0x01); } catch { down = false; } if (!down || Date.now() - t0 > 60000) { clearInterval(pttT); pttT = null; notch({ talkRelease: true }); } }, 40);
  });
  ipcMain.on('duck', (e, on) => { if (on) duckOn(); else duckOff(duck.paused ? 900 : 1500); });
  ipcMain.handle('music:transfer', (e, id) => music.transfer(id));
  ipcMain.handle('xp', () => ({ ...(state.pet || { xp: 0 }), ...ai.features.levelOf((state.pet || { xp: 0 }).xp) }));
  ipcMain.on('onboard:done', () => { apply('settings', { onboarded: true }); if (onboardWin && !onboardWin.isDestroyed()) onboardWin.close(); openPanel('home'); setTimeout(() => notch({ reply: { text: `Oba! Eu sou o ${state.settings.notchName || 'Furana'} e já estou aqui em cima. Passe o mouse em mim! 💚`, mood: 'love' } }), 1200); });
  // configura a IA do PC sozinho: instala o Ollama, escolhe o cérebro certo pela memória do PC, baixa e liga
  let autoSetup = false;
  ipcMain.on('ai:autosetup', async () => {
    if (autoSetup) return; autoSetup = true;
    const step = (t) => toPanel('autosetup', t);
    try {
      // o 7b ocupa ~5-6 GB de RAM: só quem escolher no painel; no automático vai o 3b (~2 GB) ou o 1.5b em PC fraco
      const gb = os.totalmem() / 1e9; let model = gb >= 7 ? 'qwen2.5:3b' : 'qwen2.5:1.5b';
      const cb = (label) => async () => { const s = await ai.ollamaStatus(); toPanel('ai', s); dlOllama(s, label); };
      let st = await ai.ollamaStatus();
      if (!st.installed && !st.running) { step('Instalando o Ollama (o motor da IA)…'); await ai.installOllama(cb('Ollama')); }
      step('Ligando o Ollama…'); await ai.ensureRunning().catch(() => {});
      for (let i = 0; i < 40; i++) { st = await ai.ollamaStatus(); if (st.running) break; await new Promise((r) => setTimeout(r, 1000)); }
      if (!st.running) { step('erro:Não consegui ligar o Ollama. Abra o Ollama uma vez pelo menu Iniciar e tente de novo.'); return; }
      /* a pessoa já tem um cérebro baixado no Ollama (ex.: um Qwen dela): usa esse em vez de baixar outro */
      const own = st.models.find((m) => /qwen/i.test(m.name)) || st.models.find((m) => !/embed/i.test(m.name));
      if (own && !st.models.some((m) => m.name === model || m.name.startsWith(model))) model = own.name;
      if (!st.models.some((m) => m.name === model || m.name.startsWith(model))) { step(`Baixando o cérebro (${model}, escolhido para os ${Math.round(gb)} GB de memória do seu PC)…`); await ai.pullModel(model, cb('Cérebro ' + model)); }
      st = await ai.ollamaStatus();
      if (!st.models.some((m) => m.name === model || m.name.startsWith(model))) { step('erro:O download do cérebro não terminou. Confira a internet e tente de novo.'); return; }
      // só volta para "No meu PC" se a pessoa ainda está nesse modo (se trocou para outra IA no meio da instalação, respeita)
      const a0 = state.settings.ai || {};
      if ((a0.provider || 'ollama') === 'ollama' && !a0.autoFree) apply('settings', { ai: { provider: 'ollama', model, autoFree: false, hybrid: true } });
      else apply('settings', { ai: { model } });
      step('ok:' + model); toPanel('ai', st);
      notch({ reply: { text: 'Pronto! Meu cérebro do PC está configurado 🧠 Quando precisar de internet eu uso a nuvem grátis.', mood: 'success', from: 'system' } });
    } catch (e) { step('erro:' + (e.message || e)); } finally { autoSetup = false; }
  });
  ipcMain.on('ai:install', () => ai.installOllama(async () => { const s = await ai.ollamaStatus(); toPanel('ai', s); dlOllama(s, 'Ollama'); }));
  ipcMain.on('ai:pull', (e, model) => { const m = String(model || state.settings.ai.model); ai.pullModel(m, async () => { const s = await ai.ollamaStatus(); toPanel('ai', s); dlOllama(s, 'Cérebro ' + m); }); });
  ipcMain.on('ai:reset', () => { ai.resetChat(); state.chat = []; save(); toPanel('chat', state.chat); });
  ipcMain.handle('chat:get', () => state.chat);
  ipcMain.handle('routine:run', (e, name) => ai.runRoutine(name).then(async (t) => { const seq = ai.takeSeq ? ai.takeSeq() : null; if (seq && seq.length) { await seqPrepare(seq); notch({ reply: { text: seq.map((x) => x.text).join(' '), mood: 'happy', seq, forceTalk: true } }); return t; } notch({ reply: { text: t, mood: 'success' } }); return t; }));
  ipcMain.on('seq:pos', (e, i) => { seqPos = Math.max(seqPos, Number(i) || 0); });
  ipcMain.on('seq:apps', () => {
    if (process.env.DW_CAPTURE) return; /* teste/gravação: não abre apps */ seqLog('fala final: abrindo os apps da rotina (música ainda baixa)'); setTimeout(() => { try { if (ai.runAfterSeq) ai.runAfterSeq(); } catch { /* */ } }, 0); });
  // cancelou a rotina (apertou para falar, chamou ou Parar): para tudo — a música NÃO sobe e os apps da rotina NÃO abrem
ipcMain.on('seq:cancel', () => { seqRun++; clearTimeout(seqVol.t); seqVol.upDone = true; seqBusyAt = 0; try { if (ai.cancelAfterSeq) ai.cancelAfterSeq(); } catch { /* */ } seqLog('rotina cancelada pelo usuário: sem subir música e sem abrir apps'); });
ipcMain.on('seq:done', () => {
    if (process.env.DW_CAPTURE) return; // teste/gravação: não mexe no volume do PC nem do Spotify
    seqLog('entalho pediu para subir a música'); seqMusicUp();
    // passos da rotina depois da apresentação (abrir apps…): rodam agora, em paralelo — a música não espera por eles
    setTimeout(() => { try { if (ai.runAfterSeq) ai.runAfterSeq(); } catch { /* */ } }, 0);
  });
  ipcMain.handle('routine:save', (e, list) => { if (Array.isArray(list)) { state.routines = list.slice(0, 40); save(); broadcast(); } return true; });
  ipcMain.handle('voice:port', () => voicePort);
  // comandos de voz → atalho de teclado (Configurações › Voz): aperta a combinação como se fosse no teclado ("Alt+N+1")
  // um atalho ("Alt+N+1") ou uma SEQUÊNCIA separada por vírgula ("Alt+6, Alt+7, Alt+6, Alt+1"), apertada bem rápido
  // (ex.: a câmera com gimbal "fazer sim" com a cabeça)
  ipcMain.handle('keys:press', async (_e, acc, gap) => {
    const wait = Math.max(20, Math.min(1000, Math.round(Number(gap) || 50))); // velocidade da sequência (ms entre um atalho e outro)
    const seq = String(acc || '').split(',').map((c) => c.split('+').map((k) => k.trim()).filter(Boolean).slice(0, 5)).filter((c) => c.length).slice(0, 40);
    const all = seq.map((c) => c.map(vkOf));
    if (!all.length || all.some((vks) => vks.some((v) => !v || v === 0x05 || v === 0x06)) || !desk.available()) return false;
    await emeetGarante(true); // a câmera só obedece aos atalhos com o EMEET STUDIO aberto: se estiver fechado, abre e espera
    try { for (let i = 0; i < all.length; i++) { if (i) await new Promise((r) => setTimeout(r, wait)); desk.comboKeys(all[i]); } return true; } catch { return false; }
  });
  ipcMain.on('kobi:say', (e, msg) => notch({ reply: msg }));
  ipcMain.on('imm:open', () => openImmersive());
  ipcMain.on('imm:close', () => closeImmersive());
  ipcMain.on('imm:state', (_e, v) => { if (immWin && !immWin.isDestroyed()) immWin.webContents.send('imm', v); });
  // Modo Furana: o que a pessoa digita na tela cheia vai para o entalho como se tivesse falado
  ipcMain.on('imm:act', (e, a) => notch({ immAct: String(a || '').slice(0, 40) }));
  // Modo Furana — dados do "bom dia": manchetes com foto (Google Notícias + miniatura do Bing) e cotações (AwesomeAPI)
  ipcMain.handle('imm:brief', async (_e, what) => {
    const get = async (u, ms = 5000) => { try { const r = await fetch(u, { signal: AbortSignal.timeout(ms), headers: { 'user-agent': 'Mozilla/5.0' } }); return r.ok ? await r.text() : ''; } catch { return ''; } };
    const un = (x) => String(x || '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    const out = { news: [], quotes: [] }; const jobs = [];
    if (!what || what === 'news') jobs.push((async () => {
      const x = await get('https://news.google.com/rss?hl=pt-BR&gl=BR&ceid=BR:pt-419');
      const titles = [...x.matchAll(/<item>[\s\S]*?<title>([\s\S]*?)<\/title>/g)].map((m) => un(m[1]).trim()).filter(Boolean).slice(0, 6);
      out.news = await Promise.all(titles.map(async (full) => {
        const m = /^(.*?)\s+[-–]\s+([^-–]{2,40})$/.exec(full); const t = m ? m[1] : full; const src = m ? m[2] : ''; let img = '', d = '';
        const b = await get('https://www.bing.com/news/search?q=' + encodeURIComponent(t.slice(0, 120)) + '&format=rss&setlang=pt-BR&cc=BR&mkt=pt-BR', 3500);
        const im = /<News:Image>([^<]+)<\/News:Image>/.exec(b); if (im) img = un(im[1]).replace(/^http:/, 'https:') + '&w=960&h=540&c=14';
        const it = /<item>[\s\S]*?<description>([\s\S]*?)<\/description>/.exec(b); if (it) d = un(un(it[1])).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 240);
        return { t, src, img, d };
      }));
    })());
    if (!what || what === 'quotes') jobs.push((async () => {
      try {
        const last = JSON.parse((await get('https://economia.awesomeapi.com.br/json/last/USD-BRL,EUR-BRL,BTC-BRL')) || '{}');
        const hist = await Promise.all(['USD-BRL', 'EUR-BRL', 'BTC-BRL'].map(async (k) => { try { return JSON.parse((await get('https://economia.awesomeapi.com.br/json/daily/' + k + '/12')) || '[]'); } catch { return []; } }));
        out.quotes = ['USDBRL', 'EURBRL', 'BTCBRL'].map((k, i) => { const q = last[k]; if (!q) return null; return { code: q.code, name: { USD: 'Dólar', EUR: 'Euro', BTC: 'Bitcoin' }[q.code] || q.code, bid: Number(q.bid), pct: Number(q.pctChange), hist: (Array.isArray(hist[i]) ? hist[i] : []).map((h) => Number(h.bid)).filter((v) => v > 0).reverse() }; }).filter(Boolean);
      } catch { /* sem cotação agora */ }
    })());
    await Promise.all(jobs); return out;
  });
  ipcMain.on('imm:live', (e, on) => notch({ immLive: !!on }));
  ipcMain.on('imm:ask', (_e, t) => { const s = String(t || '').trim().slice(0, 2000); if (s) notch({ ask: s }); });
  ipcMain.on('kobi:talk', () => { if (!state.settings.notch) apply('settings', { notch: true }); setTimeout(() => notch({ talk: true }), 300); });
  ipcMain.on('app:quit', () => { quitting = true; app.quit(); });
  ipcMain.on('onboard:close', () => { if (onboardWin && !onboardWin.isDestroyed()) onboardWin.close(); });
  ipcMain.on('kobi:mood', (e, m) => notch({ mood: m }));
  ipcMain.on('voice:pause', (e, on) => notch({ voicePause: !!on }));
  // registro da escuta do "Ei, Furana" (o entalho manda a cada 30 s) — para o suporte pedir ao cliente: %APPDATA%\Furana\voz-log.txt
  ipcMain.on('voice:log', (e, t) => { try { fs.writeFileSync(path.join(app.getPath('userData'), 'voz-log.txt'), String(t || '').slice(0, 300000)); } catch { /* */ } });
  ipcMain.on('panel:open', (e, tab) => openPanel(tab));
  // a janela antiga de widgets saiu: tudo abre dentro das Configurações do Furana (Funções → Widgets; Spotify em Música)
  ipcMain.on('widgets:open', (e, tab) => openPanel(tab === 'music' ? 'music' : 'widgets:' + (tab || 'gallery')));
  ipcMain.handle('sysinfo', () => sysInfo());
  ipcMain.handle('phone:info', async () => { const u = phone.urls(); return { ...u, qrPage: await phone.qr(u.page), qrMic: await phone.qr(u.mic), qrIcs: await phone.qr(u.ics), ip: phone.lanIP(), enabled: !!state.settings.phone.enabled, seen: phone.status() }; });
  // libera as portas do celular no Firewall do Windows (o próprio Windows pede a confirmação do usuário)
  ipcMain.handle('phone:firewall', () => new Promise((res) => {
    if (process.platform !== 'win32') return res(true);
    const args = 'advfirewall firewall add rule name="Furana - celular" dir=in action=allow protocol=TCP localport=8766-8767 profile=any';
    const ps = `$p = Start-Process netsh -ArgumentList '${args.replace(/'/g, "''")}' -Verb RunAs -WindowStyle Hidden -Wait -PassThru; exit $p.ExitCode`;
    require('child_process').execFile('powershell.exe', ['-NoProfile', '-Command', ps], { windowsHide: true }, (err) => res(!err));
  }));
  ipcMain.handle('phone:fwcheck', () => new Promise((res) => {
    if (process.platform !== 'win32') return res(true);
    require('child_process').execFile('netsh', ['advfirewall', 'firewall', 'show', 'rule', 'name=Furana - celular'], { windowsHide: true }, (err, out) => res(!err && /8766/.test(String(out))));
  }));
  ipcMain.handle('phone:toggle', (e, on) => { apply('settings', { phone: { enabled: !!on } }); if (on) phone.start(); else phone.stop(); return true; });
  ipcMain.handle('gcal:sync', () => phone.syncGoogle());
  ipcMain.handle('integr:test', (_e, kind, arg) => require('./integrations').test(kind, arg));
  ipcMain.handle('agents:detect', (_e, force) => require('./agents').detect(!!force));
  ipcMain.handle('agents:chat', (e, id, text) => { const st = state.settings; const lid = String((st.license || {}).id || ''); const wc = e.sender;
    // a IA enxerga as tarefas e lembretes do Furana (só leitura; para criar ela pede com [[kobi:…]])
    const dt = (d) => { try { return new Date(d).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };
    const tk = (state.tasks || []).filter((t) => !t.done).slice(0, 20).map((t) => '- ' + (t.title || t.text || '') + (t.due ? ' (prazo ' + dt(t.due) + ')' : ''));
    const rm = (state.reminders || []).filter((r) => !r.notified).slice(0, 10).map((r) => '- ' + (r.text || '') + ' (' + dt(r.when) + ')');
    const ctx = `[Do Furana, agora (${dt(Date.now())}): tarefas pendentes${tk.length ? ':\n' + tk.join('\n') : ': nenhuma'}\nLembretes${rm.length ? ':\n' + rm.join('\n') : ': nenhum'}]`;
    return require('./agents').chat(id, text, { email: (st.mail || {}).user || (lid.includes('@') ? lid : '') || st.accountEmail || '', name: st.userName || '', ctx }, (p) => { try { if (!wc.isDestroyed()) wc.send('agents:prog', p); } catch { /* */ } }); });
  // abrir um arquivo/pasta que a IA criou (só dentro de Documentos/Furana/Projetos)
  ipcMain.handle('agents:open', (_e, p, folder) => { const ws = require('./agents').wsDir(); const full = path.resolve(String(p || ws)); if (full !== ws && !full.startsWith(ws + path.sep)) return false; if (folder) shell.showItemInFolder(full); else shell.openPath(full); return true; });
  // ação pedida pela IA, executada SÓ depois que a pessoa toca no botão
  ipcMain.handle('agents:act', async (_e, a) => {
    a = a || {}; const ws = require('./agents').wsDir();
    if (a.tipo === 'email') {
      const anexo = a.anexo ? path.resolve(ws, String(a.anexo)) : ''; const att = anexo && anexo.startsWith(ws + path.sep) && fs.existsSync(anexo) ? [anexo] : [];
      const r = await email.send({ to: a.para, subject: a.assunto, text: a.texto, attachments: att });
      if (r.ok) return { ok: true, msg: 'E-mail enviado ✅' };
      if (r.notConnected) { shell.openExternal(`mailto:${encodeURIComponent(a.para || '')}?subject=${encodeURIComponent(a.assunto || '')}&body=${encodeURIComponent(a.texto || '')}`); return { ok: true, msg: 'Abri o seu app de e-mail com a mensagem pronta (conecte o e-mail no Furana para enviar direto).' }; }
      return r;
    }
    if (a.tipo === 'lembrete') { apply('reminder.add', { text: String(a.texto || 'Lembrete'), when: new Date(Date.now() + (Number(a.minutos) || 30) * 60000).toISOString() }); return { ok: true, msg: 'Lembrete criado ⏰' }; }
    if (a.tipo === 'tarefa') { apply('task.add', { text: String(a.texto || '') }); return { ok: true, msg: 'Tarefa criada ✅' }; }
    if (a.tipo === 'abrir' && /^https?:\/\//i.test(String(a.url || ''))) { shell.openExternal(String(a.url)); return { ok: true, msg: 'Abri no navegador 🌐' }; }
    return { ok: false, error: 'Não sei fazer essa ação ainda.' };
  });
  ipcMain.handle('agents:reset', (_e, id) => require('./agents').reset(id));
  ipcMain.handle('agents:stop', () => require('./agents').stop());
  ipcMain.handle('mcp:status', () => require('./mcp').status());
  ipcMain.handle('mcp:sync', () => require('./mcp').sync());
  ipcMain.handle('mcp:test', (_e, cfg) => require('./mcp').test(cfg || {}));
  ipcMain.handle('mcp:catalog', () => require('./mcp').CATALOG);
  ipcMain.handle('mcp:folder', async () => { const r = await dialog.showOpenDialog(panelWin, { properties: ['openDirectory'], title: 'Pasta que o Furana pode mexer' }); return r.canceled ? '' : r.filePaths[0]; });
  ipcMain.handle('mail:connect', (e, o) => email.connect(o || {}));
  ipcMain.handle('mail:disconnect', () => { email.disconnect(); return true; });
  ipcMain.handle('mail:status', () => email.status());
  ipcMain.on('gcal:add', (e, id) => { const t = state.tasks.find((x) => x.id === id); if (t) shell.openExternal(phone.googleAddUrl(t)); });
  ipcMain.on('voice:heard', (e, t) => toPanel('heard', t));
}
/* Reconhecimento de fala na nuvem (Whisper) — bem mais preciso que o offline */
const STT = {
  local: { name: 'Parakeet TDT v3 (local)' },
  groq: { url: 'https://api.groq.com/openai/v1/audio/transcriptions', model: 'whisper-large-v3-turbo', fallback: 'whisper-large-v3', name: 'Groq Whisper', verbose: true },
  venice: { url: 'https://api.venice.ai/api/v1/audio/transcriptions', model: 'openai/whisper-large-v3', fallback: 'nvidia/parakeet-tdt-0.6b-v3', name: 'Venice AI Whisper' },
  openai: { url: 'https://api.openai.com/v1/audio/transcriptions', model: 'gpt-4o-mini-transcribe', name: 'ChatGPT' },
  // Voz do Furana na nuvem (servidor do Furana: Deepgram Nova-3, reserva Whisper): grátis, sem configurar chave
  kobi: { url: license.API + '/stt', model: 'kobi', name: 'Furana nuvem' },
};
// licença que pode usar a voz na nuvem do Furana (ativada pelo servidor, com id; a antiga sem servidor não)
const kobiCloudOk = () => { const l = state.settings.license || {}; return !!(l.id && !l.legacy && !l.revoked && license.SERVER_ON); };
function sttProvider() {
  const want = (state.settings.voice && state.settings.voice.stt) || 'groq'; const s = loadSecrets();
  const hasLocal = localstt.available();
  if (want === 'offline' || want === 'local') return hasLocal ? 'local' : null;
  if (want === 'groq') return s.groq ? 'groq' : s.venice ? 'venice' : s.openai ? 'openai' : hasLocal ? 'local' : kobiCloudOk() ? 'kobi' : null;
  if (want === 'venice' || want === 'openai') return s[want] ? want : s.groq ? 'groq' : hasLocal ? 'local' : kobiCloudOk() ? 'kobi' : null;
  if (want === 'kobi') return kobiCloudOk() ? 'kobi' : s.groq ? 'groq' : hasLocal ? 'local' : null;
  // Modo automático: sempre prioriza Groq API (whisper-large-v3-turbo) primeiro
  if (s.groq) return 'groq';
  const curP = state.settings.ai && state.settings.ai.provider;
  if (curP === 'venice' && s.venice) return 'venice';
  return s.venice ? 'venice' : s.openai ? 'openai' : hasLocal ? 'local' : kobiCloudOk() ? 'kobi' : null;
}
// frases que o Whisper "inventa" quando só tem silêncio ou barulho (legendas de vídeo)
const STT_GHOST = /^(legendas?\b.*|.*amara\.org.*|obrigad[oa] por assistir.*|inscreva-se.*|até a próxima|hum+|ah+|\.+|…)[.!?…]*$/i;
// palavrinhas que também aparecem "do nada" mas que as pessoas falam de verdade ("obrigado", "valeu", "tchau"):
// só caem quando o próprio Whisper marca que não tem certeza de que era fala
const STT_MAYBE = /^(obrigad[oa]|tchau|valeu|e aí)[.!?…]*$/i;
const sttBlock = {}; // serviço → até quando ele está no limite de uso (não insiste em pedido que vai falhar)
// um pedido ao reconhecedor → { text, lp, nsp } (lp = certeza média do texto; nsp = chance de ser só barulho)
async function sttOne(p, model, bytes, prompt, ms, mode) {
  if (p === 'local') {
    const r = await localstt.transcribe(bytes, { mode: mode || 'talk', timeoutMs: ms, prompt });
    if (!r || !r.ok) throw new Error((r && r.error) || 'local stt error');
    let t = String(r.text || '').trim();
    if (STT_GHOST.test(t)) t = '';
    return { text: t, lp: 0, nsp: 0, ms: r.ms };
  }
  if (p === 'kobi') { // servidor do Furana: manda o WAV cru com a licença deste PC
    const l = state.settings.license || {};
    const r = await fetch(STT.kobi.url, { method: 'POST', headers: { 'content-type': 'audio/wav', 'x-kobi-id': l.id, 'x-kobi-dev': license.deviceId(), 'x-kobi-prompt': encodeURIComponent(String(prompt || '').slice(0, 500)), 'x-kobi-name': encodeURIComponent(String(state.settings.notchName || 'Furana').slice(0, 30)) }, body: Buffer.from(bytes), signal: AbortSignal.timeout(ms) });
    if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
    const j = await r.json(); let t = String(j.text || '').trim();
    if (STT_GHOST.test(t)) t = '';
    return { text: t, lp: typeof j.conf === 'number' ? Math.log(Math.max(0.01, j.conf)) : 0, nsp: 0 };
  }
  const fd = new FormData();
  fd.append('file', new Blob([Buffer.from(bytes)], { type: 'audio/wav' }), 'fala.wav');
  fd.append('model', model); fd.append('language', 'pt'); fd.append('temperature', '0'); fd.append('response_format', STT[p].verbose ? 'verbose_json' : 'json');
  if (prompt) fd.append('prompt', prompt);
  const r = await fetch(STT[p].url, { method: 'POST', headers: { Authorization: 'Bearer ' + loadSecrets()[p] }, body: fd, signal: AbortSignal.timeout(ms) });
  if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
  const j = await r.json(); let t = String(j.text || '').trim(); let lp = 0, nsp = 0; const graded = Array.isArray(j.segments) && j.segments.length > 0;
  if (graded) {
    // o Whisper marca os pedaços que são silêncio/barulho ou repetição sem sentido: esses saem do texto
    const keep = j.segments.filter((g) => !((g.no_speech_prob || 0) > 0.6 && (g.avg_logprob || 0) < -1) && !((g.compression_ratio || 0) > 2.6));
    if (keep.length !== j.segments.length) t = keep.map((g) => String(g.text || '').trim()).join(' ').trim();
    lp = keep.length ? keep.reduce((a, g) => a + (g.avg_logprob || 0), 0) / keep.length : -9;
    nsp = keep.reduce((a, g) => Math.max(a, g.no_speech_prob || 0), 0);
  }
  if (STT_GHOST.test(t) || (graded && STT_MAYBE.test(t) && (nsp > 0.4 || lp < -0.8))) t = '';
  const out = { text: t, lp: Math.round(lp * 100) / 100, nsp: Math.round(nsp * 100) / 100 };
  if (process.env.KOBI_STT_DEBUG && graded) out.segs = j.segments.map((g) => ({ t: g.text, nsp: Math.round((g.no_speech_prob || 0) * 100) / 100, lp: Math.round((g.avg_logprob || 0) * 100) / 100, cr: Math.round((g.compression_ratio || 0) * 100) / 100 })); // (bancada de testes)
  return out;
}
function sttPrompt(name) {
  // o "prompt" orienta o Whisper: só português e as palavras que esta pessoa usa (aprendidas com o tempo)
  const voc = sttVocabWords().slice(0, 40).join(', ');
  return `Ei, ${name || 'Furana'}. Conversa em português do Brasil com o assistente ${name || 'Furana'}: timer de 5 minutos, toca uma música no Spotify, passa a música do YouTube, próxima música, lembrete, tarefa, volume.${voc ? ' Palavras que aparecem: ' + voc + '.' : ''}`;
}
// abre a conexão com o serviço de voz antes de precisar dela (o primeiro pedido depois de um tempo parado sai ~0,3 s mais rápido)
let sttWarmAt = 0;
function sttWarm() {
  const p = sttProvider(); if (!p || Date.now() - sttWarmAt < 3000) return; sttWarmAt = Date.now();
  if (p === 'local') { localstt.start().catch(() => {}); return; }
  try { fetch(new URL(STT[p].url).origin + '/', { method: 'HEAD', signal: AbortSignal.timeout(3000) }).catch(() => { /* */ }); } catch { /* */ }
}
async function sttCloud(bytes, name, mode) {
  const want = sttProvider(); if (!want || !bytes || !bytes.length) return { text: '', engine: 'offline' };
  const s = loadSecrets(); const v = state.settings.voice || {}; const precise = !!v.dictation; // modo ditado preciso: sempre o Whisper completo
  const fallbacks = (v.stt || 'groq') !== 'offline' && !(want === 'local' && mode === 'wake')
    ? ['groq', 'venice', 'openai'].filter((x) => x !== want && s[x]).concat(want !== 'local' && localstt.available() ? ['local'] : []).concat(want !== 'kobi' && kobiCloudOk() ? ['kobi'] : [])
    : [];
  const order = [want].concat(fallbacks);
  const prompt = sttPrompt(name); const t0 = Date.now(); const budget = precise ? 15000 : 9000; let lastErr = '';
  for (const p of order) {
    if ((sttBlock[p] || 0) > Date.now()) { lastErr = 'limite de uso'; continue; }
    const fast = STT[p].model, full = STT[p].fallback;
    const models = full ? (precise ? [full, fast] : [fast, full]) : [fast]; let limited = 0;
    for (let i = 0; i < models.length; i++) {
      const left = budget - (Date.now() - t0); if (left < 1200) break;
      // o primeiro modelo tem menos tempo: se a internet engasgar, ainda dá para tentar o outro
      const ms = i === 0 && models.length > 1 ? Math.min(left, precise ? 9000 : 5500) : left;
      try { const r = await sttOne(p, models[i], bytes, prompt, ms, mode); return { ...r, engine: p }; }
      catch (err) { lastErr = String((err && err.message) || err); if (err && err.status === 429) limited++; if (err && (err.status === 401 || err.status === 403)) break; }
    }
    if (limited && limited >= models.length) sttBlock[p] = Date.now() + 20000;
  }
  return { text: '', engine: 'offline', error: lastErr };
}
/* ---- o Furana aprende as palavras desta pessoa (nomes, apps, apelidos) ---- */
const nrm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
function levD(a, b) { const m = a.length, n = b.length; if (!m) return n; if (!n) return m; let p = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[n]; }
// chave de som (a mesma do reconhecedor): palavras que soam parecido ficam com chaves parecidas
function phonKey(s) {
  return nrm(s).replace(/ /g, '').replace(/x(?=[^aeiou]|$)/g, 's').replace(/qu/g, 'k').replace(/ch/g, 'x').replace(/ph/g, 'f').replace(/c(?=[ei])/g, 's')
    .replace(/[ckqg]/g, 'k').replace(/[bpv]/g, 'b').replace(/[dt]/g, 't').replace(/[sz]/g, 's').replace(/[uw]/g, 'o').replace(/[ey]/g, 'i')
    .replace(/h/g, '').replace(/l(?=[aeiou])/g, '').replace(/(.)\1+/g, '$1');
}
// palavras que esta pessoa usa: nome do assistente, contatos, atalhos, apelidos de música e o que já foi corrigido
function sttVocabWords() {
  const S = state; const out = new Set(); const add = (x) => { const t = String(x || '').trim(); if (t && t.length <= 40) out.add(t); };
  add(S.settings.notchName); (S.contacts || []).forEach((c) => add(c.name)); (S.settings.learned || []).forEach((l) => add(l.name));
  Object.entries(S.settings.musicAlias || {}).forEach(([k, v]) => { add(k); add(v); });
  Object.entries(((S.settings.voice || {}).vocab) || {}).filter(([k, v]) => !vocabBad(k, v)).map(([, v]) => v).sort((a, b) => (b.n || 0) - (a.n || 0)).forEach((v) => add(v.to));
  return [...out];
}
// nomes que chamam o assistente (o que a pessoa deu, "Furana" e "Furana"): o aprendizado NUNCA troca esses nomes por outra palavra.
// 06/12: o Furana do dono aprendeu "jarvis" → "Jared" (a IA que revisa o texto "corrigiu" o nome duas vezes) e passou a trocar
// todo "Furana" ouvido por "Jared" — o chamado deixou de ser reconhecido. "Jared" também ia na lista de palavras do Whisper.
const assistNames = () => [state.settings.notchName, 'Furana', 'Furana'].map((x) => nrm(x)).filter(Boolean);
function nearAssist(w) {
  const k = phonKey(w); if (k.length < 2) return false;
  return assistNames().some((n) => { const kn = phonKey(n); return k === kn || (kn.length >= 5 && levD(k, kn) <= 2); });
}
const isAssist = (w) => assistNames().includes(nrm(w));
// correção aprendida que mexe no nome do assistente (ou troca por um nome quase igual a ele): não vale
const vocabBad = (k, v) => !!v && ((nearAssist(k) && !isAssist(v.to)) || (nearAssist(v.to) && !isAssist(v.to)));
function vocabPurge() {
  try {
    const V = ((state.settings.voice || {}).vocab) || {}; const bad = Object.keys(V).filter((k) => vocabBad(k, V[k]));
    if (!bad.length) return; const N = { ...V }; bad.forEach((k) => delete N[k]);
    state.settings.voice = { ...state.settings.voice, vocab: N }; save();
  } catch { /* */ }
}
// aplica na hora as correções que já se repetiram (funciona até sem internet)
function applyVocab(text) {
  const V = ((state.settings.voice || {}).vocab) || {}; let t = String(text || '');
  for (const [k, v] of Object.entries(V)) {
    if (!v || !v.to || (v.n || 0) < 2 || vocabBad(k, v)) continue;
    const re = new RegExp('(^|[^\\p{L}\\p{N}])(' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+') + ')(?=$|[^\\p{L}\\p{N}])', 'giu');
    t = t.replace(re, (m0, pre) => pre + v.to);
  }
  return t;
}
// guarda as trocas que a IA fez. Só vale troca para um NOME (da lista desta pessoa ou com maiúscula no meio da frase)
// e que soa parecido: "cobi" → "Furana", "iago" → "Hiagor". Palavra comum por palavra comum não entra (estragaria frases depois).
function learnFrom(before, after) {
  const A = String(before).split(/\s+/).filter(Boolean), B = String(after).split(/\s+/).filter(Boolean);
  if (!A.length || !B.length || A.length > 40 || B.length > 40) return;
  // alinha as palavras iguais (LCS) e compara os trechos que mudaram entre elas ("festa feira" → "Sexta-Feira")
  const a = A.map(nrm), b = B.map(nrm), m = a.length, n = b.length;
  const L = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) L[i][j] = a[i] && a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const pairs = []; let i = 0, j = 0, si = 0, sj = 0;
  const flush = () => { if (i > si && j > sj) pairs.push([A.slice(si, i), B.slice(sj, j), sj]); };
  while (i < m && j < n) { if (a[i] && a[i] === b[j]) { flush(); i++; j++; si = i; sj = j; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
  i = m; j = n; flush();
  const known = new Set(sttVocabWords().map(nrm));
  const V = { ...(((state.settings.voice || {}).vocab) || {}) }; let changed = false;
  for (const [pa, pb, at] of pairs) {
    if (pa.length > 3 || pb.length > 3) continue;
    const x = nrm(pa.join(' ')), y = nrm(pb.join(' ')); if (!x || !y || x === y || x.replace(/ /g, '').length < 3) continue;
    // é um nome? está na lista desta pessoa, ou tem maiúscula sem ser a primeira palavra da frase
    const proper = known.has(y) || pb.some((w, k) => /^[A-ZÀ-Ý]/.test(w) && (at + k > 0) && !/[.!?…]$/.test(B[at + k - 1] || ''));
    if (!proper) continue;
    const kx = phonKey(x), ky = phonKey(y); if (kx.length < 2 || ky.length < 2) continue;
    if (levD(kx, ky) > Math.max(1, Math.floor(Math.max(kx.length, ky.length) / 3))) continue; // só trocas parecidas no som
    const to = pb.join(' ').replace(/[.,!?;:]+$/, ''); if (vocabBad(x, { to })) continue; // nunca troca o nome do assistente
    const cur = V[x] || { to, n: 0 }; V[x] = { to, n: cur.to === to ? (cur.n || 0) + 1 : 1 }; changed = true;
  }
  if (!changed) return;
  const keys = Object.keys(V); if (keys.length > 300) keys.sort((p, q) => (V[p].n || 0) - (V[q].n || 0)).slice(0, keys.length - 300).forEach((k) => delete V[k]);
  state.settings.voice = { ...state.settings.voice, vocab: V }; save();
}
const FIX_MODELS = {
  groq: { url: 'https://api.groq.com/openai/v1/chat/completions', models: ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'] },
  venice: { url: 'https://api.venice.ai/api/v1/chat/completions', models: ['deepseek-v4-1-flash-1017-uncensored', 'qwen-3-8-27b'] },
  openrouter: { url: 'https://openrouter.ai/api/v1/chat/completions', models: ['google/gemini-2.5-flash', 'openrouter/auto'] },
  openai: { url: 'https://api.openai.com/v1/chat/completions', models: ['gpt-4o-mini'] },
};
function resolveHelperProvider() {
  const s = loadSecrets();
  const aiCfg = state.settings.ai || {};
  const curP = aiCfg.provider || '';
  const build = (p) => {
    if (!p || !s[p]) return null;
    if (p === 'cloudflare') {
      const raw = String(s.cloudflare || '').trim();
      const m = raw.match(/^([a-f0-9]{32})\s*[:|\/]\s*(.+)$/i);
      const acc = m ? m[1].trim() : String(aiCfg.cloudflareAccountId || '').trim();
      const tok = m ? m[2].trim() : raw;
      if (!acc || !tok) return null;
      const cm = (curP === 'cloudflare' && aiCfg.cloudModel) || '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
      return { p: 'cloudflare', url: `https://api.cloudflare.com/client/v4/accounts/${acc}/ai/v1/chat/completions`, key: tok, headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, models: [cm, '@cf/meta/llama-3.3-70b-instruct-fp8-fast'] };
    }
    if (!FIX_MODELS[p]) return null;
    const headers = { Authorization: 'Bearer ' + s[p], 'Content-Type': 'application/json' };
    if (p === 'openrouter') { headers['HTTP-Referer'] = 'https://github.com/resenhadev123321/openfurana'; headers['X-Title'] = 'Furana'; }
    const prefModel = (curP === p && aiCfg.cloudModel) ? [aiCfg.cloudModel] : [];
    return { p, url: FIX_MODELS[p].url, key: s[p], headers, models: [...new Set([...prefModel, ...FIX_MODELS[p].models])] };
  };
  const order = [curP, 'groq', 'venice', 'openrouter', 'cloudflare', 'openai'].filter((v, i, a) => v && a.indexOf(v) === i);
  for (const p of order) { const h = build(p); if (h) return h; }
  return null;
}
let fixLearnAt = 0;
// mode 'apply': só aplica o que já aprendeu (na hora, sem internet) · 'learn': a IA estuda a frase em segundo plano, para aprender ·
// sem mode (ditado preciso): a IA corrige a frase antes de usar
async function sttFix(text, name, mode) {
  let t = applyVocab(String(text || '').trim()); if (!t || mode === 'apply') return t;
  const v = state.settings.voice || {}; if (v.learn === false || t.split(' ').length < 2) return t;
  if (mode === 'learn') { if (t.split(' ').length < 3 || Date.now() - fixLearnAt < 15000) return t; fixLearnAt = Date.now(); }
  const hp = resolveHelperProvider(); if (!hp) return t;
  const voc = sttVocabWords().slice(0, 60).join(', ');
  const sys = `Você corrige erros de reconhecimento de voz em português do Brasil. O usuário falou com o assistente "${name || 'Furana'}" no PC. Corrija SÓ palavras que claramente foram transcritas errado pelo som (ex.: "festa feira" → "Sexta-Feira", "cobi" → "Furana", nomes de contatos, apps e músicas). Não traduza, não responda ao pedido, não acrescente nem tire informação, não mude o sentido. Se já estiver certo, devolva igual. Responda só com a frase corrigida, sem aspas.${voc ? '\nVocabulário desta pessoa: ' + voc : ''}`;
  for (const model of hp.models) {
    try {
      const r = await fetch(hp.url, { method: 'POST', headers: hp.headers, body: JSON.stringify({ model, temperature: 0, max_tokens: /gpt-oss/.test(model) ? 600 : 200, ...(/gpt-oss/.test(model) ? { reasoning_effort: 'low' } : {}), messages: [{ role: 'system', content: sys }, { role: 'user', content: t }] }), signal: AbortSignal.timeout(mode === 'learn' ? 8000 : 2500) });
      if (r.status === 404 || r.status === 400) continue; if (!r.ok) return t;
      const j = await r.json(); let out = String((j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '').trim().replace(/^["“']|["”']$/g, '');
      // segurança: se a "correção" mudou demais (respondeu, traduziu, inventou), fica com o original
      if (!out || out.length > t.length * 1.6 + 10 || out.length < t.length * 0.5) return t;
      const wa = nrm(t).split(' '), wb = new Set(nrm(out).split(' ')); const kept = wa.filter((w) => wb.has(w)).length / Math.max(1, wa.length);
      if (kept < 0.45) return t;
      if (out !== t) learnFrom(t, out);
      return out;
    } catch { return t; }
  }
  return t;
}
// ── música mais esperta ──
// guarda os artistas que tocaram (o gosto da pessoa) e, antes de buscar, corrige o nome que a voz entendeu errado
// ("esse DC" → "AC/DC") usando a IA rápida + a lista de artistas que ela ouve
function musicRemember(r) {
  try {
    const m = String(r || '').match(/^Tocando .+? [–-] (.+?)(?:\s*[▶️🎵🎶]|$)/u); if (!m) return;
    const artist = m[1].split(',')[0].trim().slice(0, 60); if (!artist) return;
    const H = { ...(state.settings.musicHist || {}) }; H[artist] = (H[artist] || 0) + 1;
    const top = Object.entries(H).sort((a, b) => b[1] - a[1]).slice(0, 80); state.settings.musicHist = Object.fromEntries(top); save();
    // pediu o mesmo artista de novo: vira memória ("Gosta de ouvir AC/DC")
    if (H[artist] === 2 && state.settings.memoryOn !== false && !(state.memories || []).some((x) => x.text.toLowerCase().includes(artist.toLowerCase()))) apply('memory.add', { text: 'Gosta de ouvir ' + artist });
  } catch { /* */ }
}
// quem não usa Spotify (Configurações → Integrações → Música): abre a busca no app/site escolhido, sem procurar o Spotify
function hasProtocol(p) {
  if (process.platform === 'linux') {
    const { execFileSync } = require('child_process');
    try {
      const h = String(execFileSync('xdg-mime', ['query', 'default', 'x-scheme-handler/' + p], { stdio: ['ignore', 'pipe', 'ignore'], timeout: 2000 }) || '').trim();
      if (h) return true;
    } catch { /* */ }
    try { execFileSync('which', [p], { stdio: 'ignore', timeout: 2000 }); return true; } catch { return false; }
  }
  if (process.platform !== 'win32') return true;
  try { require('child_process').execFileSync('reg', ['query', 'HKCR\\' + p], { windowsHide: true, stdio: 'ignore', timeout: 3000 }); return true; } catch { return false; }
}
function musicOther(app0, q) {
  const e = encodeURIComponent(q || '');
  const N = { youtubemusic: 'YouTube Music', deezer: 'Deezer', youtube: 'YouTube', navegador: 'navegador' };
  let url;
  if (app0 === 'youtubemusic') url = q ? 'https://music.youtube.com/search?q=' + e : 'https://music.youtube.com';
  else if (app0 === 'deezer') url = hasProtocol('deezer') ? (q ? 'deezer://www.deezer.com/search/' + e : 'deezer://www.deezer.com') : (q ? 'https://www.deezer.com/search/' + e : 'https://www.deezer.com');
  else if (app0 === 'youtube') url = q ? 'https://www.youtube.com/results?search_query=' + e : 'https://www.youtube.com';
  else url = 'https://www.google.com/search?q=' + encodeURIComponent((q || 'música') + ' ouvir');
  shell.openExternal(url);
  return q ? `Abrindo "${q}" no ${N[app0] || 'navegador'} 🎵` : `Abrindo o ${N[app0] || 'navegador'} 🎵`;
}
function musicTaste() { return Object.entries(state.settings.musicHist || {}).sort((a, b) => b[1] - a[1]).slice(0, 40).map((x) => x[0]); }
async function musicFix(q) {
  q = String(q || '').trim(); if (!q || q.length > 80) return q;
  const hp = resolveHelperProvider(); if (!hp) return q;
  const taste = musicTaste(); const mem = (state.memories || []).map((x) => x.text).filter((t) => /m[uú]sica|gosta|curte|ouve|banda|cantor|artista/i.test(t)).slice(-15);
  const sys = `Você corrige pedidos de música que vieram de reconhecimento de voz em português e podem ter o nome do artista ou da música escrito errado pelo som (ex.: "esse DC" ou "ei si di si" → "AC/DC", "metálica" → "Metallica", "latãozinho" → "Natanzinho Lima"). Devolva SÓ o texto de busca para o Spotify (artista e/ou música), com o nome escrito certo. Se o pedido já estiver certo ou for vago ("uma música animada"), devolva igual. Nunca invente uma música que a pessoa não pediu.${taste.length ? '\nArtistas que essa pessoa costuma ouvir: ' + taste.join(', ') : ''}${mem.length ? '\nO que ela já contou: ' + mem.join('; ') : ''}`;
  // nomes de bandas pedem um modelo que conhece música: o grande primeiro (na Groq leva ~0,3 s)
  for (const model of (hp.p === 'groq' ? ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'] : hp.models)) {
    try {
      const r = await fetch(hp.url, { method: 'POST', headers: hp.headers, body: JSON.stringify({ model, temperature: 0, max_tokens: /gpt-oss/.test(model) ? 460 : 60, ...(/gpt-oss/.test(model) ? { reasoning_effort: 'low' } : {}), messages: [{ role: 'system', content: sys }, { role: 'user', content: q }] }), signal: AbortSignal.timeout(2500) });
      if (r.status === 404 || r.status === 400) continue; if (!r.ok) return q;
      const j = await r.json(); const out = String((j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '').trim().replace(/^["“']|["”']$/g, '');
      if (!out || out.includes('\n') || out.length > 80) return q;
      return out;
    } catch { return q; }
  }
  return q;
}
let claudeBin = null; // null = não verificado
function hasClaude() {
  if (claudeBin !== null) return claudeBin;
  try { if (MAC.IS_MAC) claudeBin = MAC.whichClaude(); else if (process.platform === 'linux') claudeBin = require('child_process').execFileSync('/bin/sh', ['-lc', 'command -v claude'], { encoding: 'utf8', timeout: 5000 }).trim(); else { const out = require('child_process').execFileSync('where.exe', ['claude'], { windowsHide: true, encoding: 'utf8', timeout: 4000 }); claudeBin = out.split(/\r?\n/).find(Boolean) || ''; } }
  catch { claudeBin = ''; }
  setTimeout(() => { if (!claudeBin) claudeBin = null; }, 60e3); // verifica de novo depois (caso instale)
  return claudeBin;
}
function runClaude(text) {
  text = String(text || '').trim(); if (!text) return { ok: false };
  if (!hasClaude()) return { ok: false, missing: true };
  const file = path.join(os.tmpdir(), `kobi-claude-${Date.now()}.txt`);
  fs.writeFileSync(file, text, 'utf8');
  const dir = state.settings.claudeDir && fs.existsSync(state.settings.claudeDir) ? state.settings.claudeDir : os.homedir();
  const lit = file.replace(/'/g, "''");
  const { spawn } = require('child_process');
  if (MAC.IS_MAC && state.settings.claudeVisible) { MAC.claudeVisible(file, dir); return { ok: true, dir }; }
  // Linux: sempre em segundo plano (pelo shell de login, para achar o claude no PATH)
  if (process.platform === 'linux' && state.settings.claudeVisible) state.settings.claudeVisible = false;
  if (!state.settings.claudeVisible) { // em segundo plano, sem janela; avisa no entalho quando terminar
    const ps = MAC.IS_MAC ? MAC.claudeHidden(file, dir) : process.platform === 'linux' ? spawn('/bin/sh', ['-lc', `claude -p "$(cat '${file.replace(/'/g, "'\\''")}')" --permission-mode acceptEdits`], { cwd: dir }) : spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command',
      `[Console]::OutputEncoding=[Text.Encoding]::UTF8; & claude -p (Get-Content -Raw -Encoding UTF8 -LiteralPath '${lit}') --permission-mode acceptEdits`], { cwd: dir, windowsHide: true });
    let out = '';
    ps.stdout.on('data', (d) => { out += d.toString('utf8'); });
    ps.stderr.on('data', (d) => { out += d.toString('utf8'); }); ps.on('error', (e) => { out += String(e.message || e); });
    const kill = setTimeout(() => { try { ps.kill(); } catch { /* */ } }, 10 * 60e3);
    ps.on('exit', (code) => {
      clearTimeout(kill); try { fs.unlinkSync(file); } catch { /* */ }
      const msg = out.trim().replace(/\x1b\[[0-9;]*m/g, '').slice(-600);
      notch({ reply: code === 0 ? '✅ Claude Code terminou: ' + (msg || 'feito!') : '⚠️ O Claude Code não conseguiu: ' + (msg || 'erro desconhecido') });
    });
    return { ok: true, dir, hidden: true };
  }
  const cmd = `& claude (Get-Content -Raw -Encoding UTF8 -LiteralPath '${lit}')`;
  try {
    spawn('wt.exe', ['-d', dir, 'powershell.exe', '-NoExit', '-ExecutionPolicy', 'Bypass', '-Command', cmd], { detached: true, stdio: 'ignore' }).unref();
  } catch {
    spawn('cmd.exe', ['/c', 'start', '""', 'powershell.exe', '-NoExit', '-ExecutionPolicy', 'Bypass', '-Command', cmd], { cwd: dir, detached: true, stdio: 'ignore', windowsHide: false }).unref();
  }
  return { ok: true, dir };
}
/* tarefas pesadas: Google Antigravity quando estiver pronto (modelo escolhido em Cérebro); senão, Claude Code */
function runHeavy(text) {
  text = String(text || '').trim(); if (!text) return { ok: false };
  try {
    const st = state.settings.antigravity || {};
    if (st.enabled !== false && antigravity.ready()) {
      const task = `Você é o agente do Furana neste computador. Execute a tarefa de verdade, trabalhando dentro da pasta atual e usando as ferramentas necessárias. Não peça confirmação: faça. No fim, responda em português, curto, dizendo o que fez e onde ficou.\n\nTarefa: ${text}`;
      const r = antigravity.start(task, { autoApprove: st.autoApprove !== false });
      if (r && r.ok) {
        const label = r.model || 'modelo padrão';
        try { notch({ work: { icon: '🚀', label: `Antigravity · ${label}`, eta: 90, at: Date.now() } }); } catch { /* */ }
        r.promise.then((res) => {
          try { notch({ work: false }); } catch { /* */ }
          try {
            if (res && res.ok) {
              const msg = String(res.text || '').replace(/\s+/g, ' ').trim().slice(-700) || 'tarefa concluída';
              notch({ reply: { text: `✅ Antigravity terminou: ${msg}`, mood: 'success', from: 'system' } });
            } else {
              notch({ reply: { text: `⚠️ O Antigravity não conseguiu: ${String((res && res.error) || 'erro desconhecido').slice(-400)}`, mood: 'cry', from: 'system' } });
            }
          } catch { /* */ }
        }).catch(() => { });
        return { ok: true, hidden: true, agent: 'antigravity', model: r.model, dir: st.dir || '' };
      }
    }
  } catch { /* cai para o Claude Code */ }
  return runClaude(text);
}
/* voz do sistema quando o Chromium não enxerga nenhuma voz (comum no Linux): fala pelo speech-dispatcher (spd-say) ou espeak-ng */
let sysSayProc = null;
function sysSayKill() {
  const p = sysSayProc; sysSayProc = null;
  if (p) { try { p._kobiStopped = true; p.kill('SIGTERM'); } catch { /* */ } }
}
function sysSayStop() {
  sysSayKill();
  try { require('child_process').execFile('spd-say', ['-S'], { timeout: 3000 }, () => { }); } catch { /* */ }
}
function sysSay(text, o = {}) {
  text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 4000);
  if (!text) return Promise.resolve({ ok: true });
  if (process.platform !== 'linux') return Promise.resolve({ ok: false, error: 'plataforma' });
  sysSayKill();
  const rate = Math.round(Math.max(-100, Math.min(100, ((Number(o.rate) || 1.05) - 1) * 100)));
  const pitch = Math.round(Math.max(-100, Math.min(100, ((Number(o.pitch) || 1.1) - 1) * 100)));
  const vol = Math.round(Math.max(-20, Math.min(0, ((Number(o.volume) == null ? 0.8 : Number(o.volume)) - 1) * 50)));
  return new Promise((resolve) => {
    let done = false, p = null, killT = null;
    const fin = (r) => { if (done) return; done = true; if (killT) clearTimeout(killT); if (sysSayProc === p) sysSayProc = null; resolve(r); };
    const espeak = () => {
      try {
        const q = require('child_process').spawn('espeak-ng', ['-v', 'pt-br', '-s', String(Math.round(170 * (Number(o.rate) || 1.05))), '-a', String(Math.max(60, Math.min(200, Math.round((Number(o.volume) == null ? 0.8 : Number(o.volume)) * 150)))), text], { stdio: 'ignore' });
        q.on('close', (c) => fin({ ok: c === 0, error: c === 0 ? '' : 'espeak' }));
        q.on('error', () => fin({ ok: false, error: 'sem voz do sistema' }));
      } catch { fin({ ok: false, error: 'sem voz do sistema' }); }
    };
    try { p = require('child_process').spawn('spd-say', ['-w', '-l', 'pt-BR', '-r', String(rate), '-p', String(pitch), '-i', String(vol), text], { stdio: 'ignore' }); }
    catch { espeak(); return; }
    sysSayProc = p;
    killT = setTimeout(() => { try { p._kobiStopped = true; p.kill('SIGKILL'); } catch { /* */ } fin({ ok: false, error: 'demorou' }); }, Math.min(120000, 12000 + text.length * 90));
    p.on('error', () => { if (!p._kobiStopped) espeak(); });
    p.on('close', (code) => { if (p._kobiStopped) return fin({ ok: false, error: 'parado' }); if (code !== 0) return espeak(); fin({ ok: true }); });
  });
}
function checkTimers() {
  let changed = false;
  for (const t of state.timers) {
    if (t.type !== 'timer' || t.paused || t.done) continue;
    if (Date.now() >= t.endAt) {
      t.done = true; changed = true; if (/foco/i.test(t.name)) { addXp(15, 'foco'); state.settings.focusUntil = 0; }
      if (Notification.isSupported()) new Notification({ title: '⏰ ' + t.name, body: 'O tempo acabou!', icon: ICON }).show();
      openAlarm({ kind: 'timer', id: t.id, title: t.name, when: new Date().toISOString() });
    }
  }
  if (changed) { save(); broadcast(); }
}

/* ---------------- música ---------------- */
function syncMusic() {
  const need = state.widgets.some((w) => w.type === 'music') || (state.settings.notch && notchWin) || (immWin && !immWin.isDestroyed());
  if (need) music.start((m) => {
    for (const [id, win] of wins) { const w = find(id); if (w && w.type === 'music' && !win.isDestroyed()) win.webContents.send('music', m); }
    if (notchWin && !notchWin.isDestroyed()) notchWin.webContents.send('music', m);
    // 06/12: a tela do Furana também precisa saber quando a música troca (o indicador à esquerda ficava na música anterior)
    try { if (immWin && !immWin.isDestroyed()) immWin.webContents.send('music', m); } catch { /* */ }
  });
  else music.stop();
}
let queueWin = null;
function openQueue(parent) {
  if (queueWin && !queueWin.isDestroyed()) { queueWin.focus(); return; }
  const pb = parent && !parent.isDestroyed() ? parent.getBounds() : null;
  const W = 360, H = 460;
  const ref = pb || { x: 200, y: 200, width: 0, height: 0 };
  const wa = screen.getDisplayNearestPoint({ x: ref.x + 10, y: ref.y + 10 }).workArea;
  let x = ref.x + ref.width - 8; if (x + W > wa.x + wa.width) x = ref.x - W + 8;
  let y = Math.max(wa.y + 8, Math.min(ref.y, wa.y + wa.height - H - 8));
  queueWin = new BrowserWindow({
    x: Math.round(x), y: Math.round(y), width: W, height: H, frame: false, transparent: true, resizable: false, alwaysOnTop: true,
    skipTaskbar: true, show: false, hasShadow: false, backgroundColor: '#00000000', icon: ICON,
    webPreferences: { preload: PRELOAD, contextIsolation: true },
  });
  queueWin.loadFile(page('queue.html'));
  queueWin.once('ready-to-show', () => queueWin.showInactive());
  queueWin.on('closed', () => { queueWin = null; });
}

/* ---------------- atalhos / arquivos ---------------- */
function addFiles(id, paths) {
  const w = find(id); if (!w) return;
  w.data.items = w.data.items || [];
  for (const p of paths || []) {
    if (!p || !fs.existsSync(p)) continue;
    const isDir = fs.statSync(p).isDirectory();
    const ext = path.extname(p).toLowerCase();
    let name = isDir ? path.basename(p) || p : path.basename(p, ['.lnk', '.exe', '.url', '.bat', '.cmd'].includes(ext) ? ext : '');
    let iconPath = p;
    if (ext === '.lnk') {
      try { const l = shell.readShortcutLink(p); iconPath = (l.icon && fs.existsSync(l.icon) && l.icon) || (l.target && fs.existsSync(l.target) && l.target) || p; } catch { /* ignora */ }
    }
    w.data.items.push({ id: uid(), name, target: p, kind: isDir ? 'folder' : 'file', iconPath });
  }
  save(); broadcast();
}
function addUrl(id, raw, name) {
  const w = find(id); if (!w) return;
  let u = String(raw || '').trim(); if (!u) return;
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  let url; try { url = new URL(u); } catch { return; }
  const host = url.hostname.replace(/^www\./, '');
  const auto = host.split('.')[0]; const label = (name && name.trim()) || auto.charAt(0).toUpperCase() + auto.slice(1);
  w.data.items = w.data.items || [];
  w.data.items.push({ id: uid(), name: label, target: url.href, kind: 'url' });
  save(); broadcast();
}
async function pickShortcutFiles(id, win, folder) {
  const opts = folder
    ? { title: 'Escolha uma pasta', properties: ['openDirectory', 'multiSelections'] }
    : {
      title: 'Escolha aplicativos ou arquivos', properties: ['openFile', 'multiSelections'],
      defaultPath: MAC.IS_MAC ? '/Applications' : process.platform === 'linux' ? '/usr/share/applications' : path.join(process.env.ProgramData || 'C:\\ProgramData', 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
      filters: [{ name: 'Aplicativos e atalhos', extensions: ['exe', 'lnk', 'url', 'bat', 'cmd', 'appref-ms'] }, { name: 'Todos os arquivos', extensions: ['*'] }],
    };
  const r = await dialog.showOpenDialog(win, opts);
  if (!r.canceled) addFiles(id, r.filePaths);
}

/* ---------------- janela de formulário (prompt) ---------------- */
function openPrompt(spec, parent) {
  return new Promise((resolve) => {
    const pw = new BrowserWindow({
      width: 380, height: 260, frame: false, transparent: true, resizable: false, alwaysOnTop: true,
      skipTaskbar: true, show: false, minimizable: false, maximizable: false, hasShadow: false,
      backgroundColor: '#00000000', icon: ICON,
      webPreferences: { preload: PRELOAD, contextIsolation: true },
    });
    pw.__spec = spec; pw.__res = resolve; pw.__parent = parent && !parent.isDestroyed() ? parent.getBounds() : null;
    pw.loadFile(page('prompt.html'));
    pw.on('closed', () => { if (pw.__res) { pw.__res(null); pw.__res = null; } });
  });
}
function positionPrompt(pw, h) {
  const W = 380; const pb = pw.__parent;
  const ref = pb ? { x: pb.x + pb.width / 2, y: pb.y + pb.height / 2 } : screen.getCursorScreenPoint();
  const wa = screen.getDisplayNearestPoint({ x: Math.round(ref.x), y: Math.round(ref.y) }).workArea;
  let x = Math.round(ref.x - W / 2), y = Math.round(ref.y - h / 2);
  x = Math.max(wa.x + 8, Math.min(x, wa.x + wa.width - W - 8));
  y = Math.max(wa.y + 8, Math.min(y, wa.y + wa.height - h - 8));
  pw.setResizable(true); pw.setBounds({ x, y, width: W, height: h }); pw.setResizable(false);
}

/* ---------------- menus ---------------- */
function widgetMenu(id, win, extra) {
  const w = find(id); if (!w) return;
  const up = (patch, data) => apply('widget.update', { id, patch, data });
  const tpl = [];
  if (extra && extra.sid) {
    const it = (w.data.items || []).find((i) => i.id === extra.sid);
    if (it) {
      tpl.push(
        { label: `Abrir “${it.name}”`, click: () => openItem(it) },
        {
          label: 'Renomear…', click: async () => {
            const v = await openPrompt({ title: 'Renomear atalho', fields: [{ key: 'name', label: 'Nome', value: it.name }], submit: 'Salvar' }, win);
            if (v && v.name.trim()) { it.name = v.name.trim(); save(); broadcast(); }
          },
        },
        { label: 'Remover atalho', click: () => apply('shortcut.remove', { id, sid: it.id }) },
        { type: 'separator' },
      );
    }
  }
  tpl.push(
    { label: 'Tamanho', submenu: [...Object.keys(SIZES).map((sz) => ({ label: SIZE_LABEL[sz], type: 'radio', checked: !w.cw && w.size === sz, click: () => up({ size: sz }) })),
      { label: `Personalizado${w.cw ? ` (${w.cw}×${w.ch})` : ' — puxe o canto ou ' + (state.settings.modKey || 'Alt') + ' + arrastar'}`, type: 'radio', checked: !!w.cw, enabled: false }] },
    { label: `Flutuar na frente de tudo  (${state.settings.modKey || 'Alt'} + clique)`, type: 'checkbox', checked: !!w.floating, click: (m) => up({ floating: m.checked }) },
    { label: 'Estilo', submenu: STYLES.map(([sid, label]) => ({ label, type: 'radio', checked: (w.style || 'auto') === sid, click: () => up({ style: sid }) })) },
  );
  if (w.type === 'clock') {
    const mode = w.data.mode || (w.size === 'small' ? 'analog' : 'digital');
    tpl.push({ label: 'Mostrador', submenu: [['digital', 'Digital'], ['analog', 'Analógico']].map(([m, l]) => ({ label: l, type: 'radio', checked: mode === m, click: () => up(null, { mode: m }) })) });
  }
  if (w.type === 'shortcuts') {
    tpl.push({
      label: 'Adicionar atalho', submenu: [
        { label: 'Aplicativo ou arquivo…', click: () => pickShortcutFiles(id, win, false) },
        { label: 'Pasta…', click: () => pickShortcutFiles(id, win, true) },
        { label: 'Site…', click: () => promptSite(id, win) },
      ],
    });
  }
  if (w.type === 'tasks') tpl.push({ label: 'Abrir app de Tarefas', click: () => openTasksApp() }, { label: 'Limpar concluídas', click: () => apply('task.clearDone') });
  if (w.type === 'notifs') {
    const cur = w.data.filter || 'all';
    tpl.push(
      { label: 'Mostrar', submenu: NOTIF_FILTERS.map(([f, l]) => ({ label: l, type: 'radio', checked: cur === f, click: () => up(null, { filter: f }) })) },
      { label: 'Limpar notificações do widget', click: () => up(null, { clearedAt: Date.now() }) },
      { label: 'Permissões de notificação do Windows…', click: () => shell.openExternal('ms-settings:privacy-notifications') },
    );
  }
  if (w.type === 'photo') tpl.push({ label: 'Trocar foto…', click: () => pickPhoto(id, win) });
  if (w.type === 'countdown') tpl.push({ label: 'Editar evento…', click: () => win.webContents.send('cmd', 'cd.edit') });
  if (w.type === 'weather') {
    tpl.push({ label: 'Atualizar clima', click: () => win.webContents.send('cmd', 'wx.refresh') }, { label: 'Mudar cidade…', click: () => openSettings('weather') });
  }
  const s = state.settings;
  tpl.push(
    { type: 'separator' },
    { label: 'Meus widgets…', click: () => openSettings('mine') },
    { label: 'Adicionar widget', submenu: Object.entries(TYPES).map(([t, n]) => ({ label: n, click: () => apply('widget.add', { type: t, size: ['tasks', 'reminders', 'shortcuts', 'notifs'].includes(t) ? 'medium' : 'small' }) })) },
    { label: 'Galeria de widgets…', click: () => openSettings('gallery') },
    { label: 'Organizar widgets automaticamente', click: () => arrangeWidgets() },
    { label: 'Aparência…', click: () => openSettings('look') },
    { type: 'separator' },
    { label: 'Travar posição dos widgets', type: 'checkbox', checked: !!s.locked, click: (m) => apply('settings', { locked: m.checked }) },
    { label: 'Sempre no topo', type: 'checkbox', checked: !!s.alwaysOnTop, click: (m) => apply('settings', { alwaysOnTop: m.checked }) },
    { label: 'Iniciar com o Windows', type: 'checkbox', checked: !!s.launchAtStartup, click: (m) => apply('settings', { launchAtStartup: m.checked }) },
    { label: 'Mostrar boas-vindas agora', click: showWelcome },
    { type: 'separator' },
    { label: 'Remover este widget', click: () => apply('widget.remove', { id }) },
    { label: `Sair do ${APP_NAME}`, click: () => { quitting = true; app.quit(); } },
  );
  Menu.buildFromTemplate(tpl).popup({ window: win });
}
async function promptSite(id, win) {
  const v = await openPrompt({
    title: 'Novo atalho de site',
    fields: [{ key: 'url', label: 'Endereço', placeholder: 'ex.: youtube.com' }, { key: 'name', label: 'Nome (opcional)', placeholder: 'YouTube' }],
    submit: 'Adicionar',
  }, win);
  if (v && v.url) addUrl(id, v.url, v.name);
}
async function pickPhoto(id, win) {
  const r = await dialog.showOpenDialog(win, { title: 'Escolha uma foto', properties: ['openFile'], filters: [{ name: 'Imagens', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp'] }] });
  if (!r.canceled && r.filePaths[0]) apply('widget.update', { id, data: { path: r.filePaths[0] } });
}
function openItem(it) {
  if (it.kind === 'url') { if (/^https?:\/\//i.test(it.target)) shell.openExternal(it.target); return; }
  shell.openPath(it.target).then((err) => { if (err) dialog.showErrorBox(APP_NAME, `Não foi possível abrir:\n${it.target}\n\n${err}`); });
}

/* ---------------- configurações / bandeja ---------------- */
// a janela antiga ("DeskWidgets") foi aposentada: tudo de widgets abre dentro das Configurações do Furana
function openSettings(tab) {
  if (tab === 'notch') return openPanel('notch');
  if (tab === 'music') return openPanel('music');
  return openPanel('widgets:' + (['gallery', 'mine', 'look', 'weather', 'general'].includes(tab) ? tab : 'gallery'));
}
function openSettingsOld(tab) {
  if (settingsWin && !settingsWin.isDestroyed()) {
    if (settingsWin.isMinimized()) settingsWin.restore();
    settingsWin.show(); settingsWin.focus();
    if (tab) settingsWin.webContents.send('tab', tab);
    return;
  }
  settingsWin = new BrowserWindow({
    width: 1020, height: 700, minWidth: 860, minHeight: 580, show: false, title: APP_NAME, icon: ICON,
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: '#888888', height: 44 },
    backgroundColor: '#f2f2f7',
    webPreferences: { preload: PRELOAD, contextIsolation: true },
  });
  settingsWin.setMenu(null);
  settingsWin.loadFile(page('settings.html'), { query: { tab: tab || 'gallery' } });
  settingsWin.once('ready-to-show', () => settingsWin.show());
  settingsWin.on('closed', () => { settingsWin = null; });
}
function setStartup(on) {
  const exe = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
  try { if (MAC.IS_MAC) app.setLoginItemSettings({ openAtLogin: on, openAsHidden: true }); else if (process.platform === 'linux') require('./linux').setAutostart(on, exe); else app.setLoginItemSettings({ openAtLogin: on, path: exe, args: ['--hidden'] }); } catch (e) { console.error(e); }
}
function updateTray() {
  if (!tray) return;
  const s = state.settings;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: `Abrir ${APP_NAME}`, click: () => openPanel() },
    { label: `Falar com ${s.notchName || APP_NAME}`, accelerator: (s.talkKey && !/^Mouse/.test(s.talkKey)) ? s.talkKey : undefined, click: () => { if (!s.notch) apply('settings', { notch: true }); setTimeout(() => notch({ talk: true }), 300); } },
    { type: 'separator' },
    { label: 'Widgets…', click: () => openSettings() },
    { label: 'Adicionar widget', submenu: Object.entries(TYPES).map(([t, n]) => ({ label: n, click: () => apply('widget.add', { type: t, size: t === 'tasks' || t === 'reminders' || t === 'shortcuts' ? 'medium' : 'small' }) })) },
    { type: 'separator' },
    { label: 'Trazer widgets para frente', accelerator: s.frontKey || undefined, click: bringFront },
    { label: s.notch ? 'Desativar modo entalho' : 'Ativar modo entalho', click: () => apply('settings', { notch: !s.notch }) },
    { label: 'Entalho não aparece? Modo de compatibilidade', type: 'checkbox', checked: compatOn(), click: () => setCompat(!compatOn()) },
    { label: 'Mostrar boas-vindas', click: showWelcome },
    { label: 'App de Tarefas', click: () => openTasksApp() },
    { label: hidden ? 'Mostrar widgets' : 'Ocultar widgets', click: () => setHidden(!hidden) },
    { type: 'separator' },
    { label: 'Travar posição', type: 'checkbox', checked: !!s.locked, click: (m) => apply('settings', { locked: m.checked }) },
    { label: 'Sempre no topo', type: 'checkbox', checked: !!s.alwaysOnTop, click: (m) => apply('settings', { alwaysOnTop: m.checked }) },
    { label: 'Iniciar com o Windows', type: 'checkbox', checked: !!s.launchAtStartup, click: (m) => apply('settings', { launchAtStartup: m.checked }) },
    { type: 'separator' },
    { label: `Sair do ${APP_NAME}`, click: () => { quitting = true; app.quit(); } },
  ]));
}

/* ---------------- tela de boas-vindas ---------------- */
let welcomeWin = null;
function showWelcome() {
  if (welcomeWin && !welcomeWin.isDestroyed()) { welcomeWin.focus(); return; }
  const b = screen.getPrimaryDisplay().bounds;
  welcomeWin = new BrowserWindow({
    x: b.x, y: b.y, width: b.width, height: b.height, frame: false, transparent: true, resizable: false,
    movable: false, minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: false,
    hasShadow: false, show: false, alwaysOnTop: true, backgroundColor: '#00000000', title: 'Bem-vindo', icon: ICON,
    webPreferences: { preload: PRELOAD, contextIsolation: true },
  });
  welcomeWin.setAlwaysOnTop(true, 'screen-saver');
  welcomeWin.loadFile(page('welcome.html'));
  welcomeWin.once('ready-to-show', () => { welcomeWin.show(); welcomeWin.focus(); welcomeWin.moveTop(); });
  welcomeWin.on('closed', () => { welcomeWin = null; });
}
function defaultName() {
  try { return (os.userInfo().username || '').split(/[\s._-]+/)[0]; } catch { return ''; }
}

/* ---------------- lembretes ---------------- */
function checkReminders() {
  const now = Date.now(); let changed = false;
  for (const r of state.reminders) {
    if (!r.notified && new Date(r.when).getTime() <= now) {
      r.notified = true; changed = true;
      if (Notification.isSupported()) {
        const n = new Notification({ title: 'Lembrete', body: r.text, icon: ICON, silent: false });
        n.on('click', () => bringFront());
        n.show();
      }
      if (r.alarm) openAlarm({ kind: 'reminder', id: r.id, title: r.text, when: r.when });
      if (r.repeat === 'daily' || r.repeat === 'weekly') advance(r);
    }
  }
  for (const t of state.tasks) {
    if (t.done || !t.due || t.notified) continue;
    const wantsAlert = t.remindBefore != null || t.alarm;
    if (!wantsAlert) continue;
    const at = Math.max(new Date(t.due).getTime() - (t.remindBefore || 0) * 60000, t.snoozeUntil || 0);
    if (at > now) continue;
    t.notified = true; changed = true;
    const dueD = new Date(t.due);
    const hhmm = `${String(dueD.getHours()).padStart(2, '0')}:${String(dueD.getMinutes()).padStart(2, '0')}`;
    if (Notification.isSupported()) {
      const n = new Notification({ title: 'Tarefa: ' + t.text, body: t.dueTime ? `Vence às ${hhmm}` : 'Vence hoje', icon: ICON });
      n.on('click', () => openTasksApp());
      n.show();
    }
    if (t.alarm) openAlarm({ kind: 'task', id: t.id, title: t.text, when: t.due });
  }
  if (changed) { save(); broadcast(); }
}

/* ---------------- alarme (no entalho, no mesmo estilo dos outros avisos) ---------------- */
const alarms = new Map();
function openAlarm(info) {
  const payload = { kind: info.kind || 'reminder', id: info.id || '', title: info.title || 'Alarme', when: info.when || new Date().toISOString() };
  const was = state.settings.notch;
  if (!was) apply('settings', { notch: true });
  if (notchWin && !notchWin.isDestroyed()) {
    setTimeout(() => notch({ alarm: payload }), was ? 0 : 300);
    return;
  }
  const key = payload.kind + payload.id; if (alarms.has(key)) return;
  const wa = screen.getPrimaryDisplay().workArea; const W = 440, H = 330;
  const aw = new BrowserWindow({
    x: Math.round(wa.x + wa.width / 2 - W / 2), y: Math.round(wa.y + wa.height / 2 - H / 2), width: W, height: H,
    frame: false, transparent: true, resizable: false, alwaysOnTop: true, skipTaskbar: false, show: false,
    minimizable: false, maximizable: false, hasShadow: false, backgroundColor: '#00000000', title: 'Alarme', icon: ICON,
    webPreferences: { preload: PRELOAD, contextIsolation: true, autoplayPolicy: 'no-user-gesture-required' },
  });
  aw.setAlwaysOnTop(true, 'screen-saver');
  aw.loadFile(page('alarm.html'), { query: { kind: payload.kind, id: payload.id, title: payload.title, when: payload.when } });
  aw.once('ready-to-show', () => { aw.show(); aw.focus(); aw.flashFrame(true); });
  aw.on('closed', () => alarms.delete(key));
  alarms.set(key, aw);
}
function closeAlarmWin(kind, id) {
  const w = alarms.get(kind + id); if (w && !w.isDestroyed()) w.close();
  try { notch({ alarmClear: { kind, id } }); } catch { /* */ }
}
/* alarmes: o horário de hoje (ou o próximo dia marcado) e o disparo */
function alarmAt(a, ref = new Date()) {
  const [h, m] = String(a.time || '07:00').split(':').map(Number);
  const t = new Date(ref); t.setHours(h || 0, m || 0, 0, 0); return t;
}
function alarmDayOk(a, ref = new Date()) { return !a.days || !a.days.length || a.days.includes(ref.getDay()); }
function localYmd(d = new Date()) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function ringAlarm(a) {
  const label = a.label || 'Alarme';
  if (Notification.isSupported()) {
    const n = new Notification({ title: '⏰ ' + label, body: 'Alarme das ' + a.time + ' — toque para abrir', icon: ICON, silent: false });
    n.on('click', () => bringFront());
    n.show();
  }
  openAlarm({ kind: 'alarm', id: a.id, title: label, when: new Date().toISOString() });
}
function checkAlarms() {
  if (!state || !Array.isArray(state.alarms) || !state.alarms.length) return;
  const now = Date.now(); let changed = false;
  for (const a of state.alarms) {
    if (a.ringing) continue;
    let due = false;
    if (a.snoozedUntil) {
      if (now >= a.snoozedUntil) { due = true; a.snoozedUntil = 0; }
      else continue;
    } else {
      if (!a.enabled) continue;
      if (a.date && a.date !== localYmd()) continue;
      const t = alarmAt(a); const diff = now - t.getTime();
      if (diff >= 0 && diff < 10 * 60e3 && alarmDayOk(a) && a.lastFiredAt < t.getTime()) due = true;
    }
    if (due) {
      a.ringing = true; a.ringingAt = now; a.lastFiredAt = now; a.snoozedUntil = 0;
      if (a.date) { a.date = ''; a.enabled = false; }
      changed = true;
      ringAlarm(a);
    }
  }
  if (changed) { save(); broadcast(); }
}

/* ---------------- modo imersivo (tela cheia com HUD) ---------------- */
// abre no monitor do entalho; o entalho continua por cima (sempre no topo) para falar e responder.
// O entalho manda para cá o nível da voz e o estado (imm:state) e daqui vai para a tela.
let immWin = null;
function openImmersive() {
  if (immWin && !immWin.isDestroyed()) { immWin.show(); immWin.focus(); return; }
  const d = notchDisplay(); const b = d.bounds;
  immWin = new BrowserWindow({
    x: b.x, y: b.y, width: b.width, height: b.height, frame: false, fullscreen: true, backgroundColor: '#01060c', show: false,
    title: 'Furana', icon: ICON, autoHideMenuBar: true, skipTaskbar: false,
    webPreferences: { preload: PRELOAD, contextIsolation: true, backgroundThrottling: true },
  });
  immWin.loadFile(page('immersive.html'));
  // Modo Furana: o entalho some (continua ouvindo e respondendo por trás; a resposta aparece na tela cheia) e volta ao sair
  immWin.once('ready-to-show', () => { immWin.show(); immWin.focus(); notch({ imm: true }); if (notchWin && !notchWin.isDestroyed()) notchWin.hide(); try { if (!(state.settings.notch && notchWin) && !state.widgets.some((w) => w.type === 'music')) syncMusic(); } catch { /* */ } }); // sem entalho: liga o leitor de música só para a tela
  immWin.on('closed', () => { immWin = null; notch({ imm: false }); if (notchWin && !notchWin.isDestroyed()) notchWin.showInactive(); });
}
function closeImmersive() { if (immWin && !immWin.isDestroyed()) immWin.close(); }

/* ---------------- app de tarefas ---------------- */
let tasksWin = null;
/* ---------- Otimizar PC (diagnóstico completo + ações com confirmação) ---------- */
const pcopt = require('./pcopt');
let pcoptWin = null;
function openPcOpt() {
  if (pcoptWin && !pcoptWin.isDestroyed()) { if (pcoptWin.isMinimized()) pcoptWin.restore(); pcoptWin.show(); pcoptWin.focus(); return; }
  // cabe na tela mesmo em notebook pequeno (antes passava da altura e cortava os botões)
  const wa = (() => { try { return screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea; } catch { return { width: 1280, height: 800 }; } })();
  const pw = Math.min(980, Math.round(wa.width * 0.92)), ph = Math.min(760, Math.round(wa.height * 0.94));
  pcoptWin = new BrowserWindow({ width: pw, height: ph, minWidth: Math.min(760, pw), minHeight: Math.min(560, ph), center: true, show: false, title: 'Otimizar PC — Furana', icon: ICON, backgroundColor: '#0f1115',
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: '#aaaaaa', height: 40 }, webPreferences: { preload: PRELOAD, contextIsolation: true } });
  pcoptWin.setMenu(null); pcoptWin.loadFile(page('pcopt.html'));
  pcoptWin.once('ready-to-show', () => pcoptWin.show()); pcoptWin.on('closed', () => { pcoptWin = null; });
}
const pcoptFile = () => path.join(app.getPath('userData'), 'pcopt.json');
const pcoptMem = () => { try { return JSON.parse(fs.readFileSync(pcoptFile(), 'utf8')); } catch { return {}; } };
const pcoptSave = (o) => { try { fs.writeFileSync(pcoptFile(), JSON.stringify({ ...pcoptMem(), ...o })); } catch { /* */ } };
async function iconOf(exe) { try { if (!exe || !fs.existsSync(exe)) return ''; return (await app.getFileIcon(exe, { size: 'normal' })).toDataURL(); } catch { return ''; } }
ipcMain.handle('pcopt', async (e, c, p) => {
  if (c === 'open') { openPcOpt(); return true; }
  if (c === 'scan') {
    const r = await pcopt.scan(); if (!r) return { error: true };
    for (const x of [...(r.heavy || []), ...(r.startup || [])]) x.icon = await iconOf(x.exe);
    r.mem0 = pcoptMem(); return r;
  }
  if (c === 'clean') return pcopt.clean(Array.isArray(p) ? p : []);
  if (c === 'kill') return pcopt.closeApp(String((p && p.name) || ''), !!(p && p.force));
  if (c === 'startup') return pcopt.setStartup(p && p.item, !!(p && p.on));
  if (c === 'power') {
    if (p === 'undo') { const prev = pcoptMem().powerPrev; if (!prev) return { ok: false }; const r = await pcopt.powerSet(prev.guid); if (r.ok) pcoptSave({ powerPrev: null }); return r; }
    const r = await pcopt.powerSet('high'); if (r.ok && r.prev && r.prev.guid !== (r.now && r.now.guid) && !pcoptMem().powerPrev) pcoptSave({ powerPrev: r.prev }); return r;
  }
  if (c === 'trim') return pcopt.trimMemory();
  if (c === 'upgrades') return pcopt.upgradesList();
  if (c === 'upgrade') return pcopt.upgradeOne(String(p || ''));
  if (c === 'dns') return pcopt.flushDns();
  if (c === 'drivers') return pcopt.driversList();
  if (c === 'driversInstall') return pcopt.driversInstall(Array.isArray(p) ? p : []);
  if (c === 'progress') return pcopt.progress();
  // Otimização WinUtil (Chris Titus): baixa a versão fixa, confere o arquivo e roda no PowerShell como administrador (o Windows pergunta)
  if (c === 'winutil') { const r = await pcopt.winutil(path.join(app.getPath('userData'), 'winutil')); if (r && r.ok) pcoptSave({ winutil: { at: Date.now() } }); return r; }
  if (c === 'winutilStatus') return pcopt.winutilStatus(path.join(app.getPath('userData'), 'winutil'));
  if (c === 'promax') {
    const r = await pcopt.proMax(); const m = pcoptMem(); const o = {};
    // guarda os valores de ANTES só na primeira vez (rodar de novo não pode apagar o original)
    if (r.user && !m.proMax) o.proMax = { user: r.user, admin: r.admin || [], at: Date.now() };
    else if (m.proMax && r.admin && !(m.proMax.admin || []).length) o.proMax = { ...m.proMax, admin: r.admin };
    if (r.power && r.power.ok && r.power.prev && r.power.prev.guid !== (r.power.now && r.power.now.guid) && !m.powerPrev) o.powerPrev = r.power.prev;
    pcoptSave(o); return { ok: r.ok, adminDenied: r.adminDenied, power: r.power };
  }
  if (c === 'promaxundo') {
    const m = pcoptMem(); if (!m.proMax) return { ok: false };
    const r = await pcopt.proMaxUndo(m.proMax);
    if (m.powerPrev) { const p2 = await pcopt.powerSet(m.powerPrev.guid); if (p2.ok) pcoptSave({ powerPrev: null }); }
    if (r.ok && !r.adminDenied) pcoptSave({ proMax: null }); return r;
  }
  if (c === 'mem') { const m = os.totalmem(), f = os.freemem(); return { memPct: Math.round((1 - f / m) * 100) }; }
  if (c === 'restart') { require('child_process').spawn('shutdown.exe', ['/r', '/t', '10', '/c', 'Reiniciando pelo Furana para deixar o PC mais rápido'], { detached: true, stdio: 'ignore', windowsHide: true }).unref(); return true; }
  if (c === 'restartCancel') { require('child_process').spawn('shutdown.exe', ['/a'], { windowsHide: true }); return true; }
  if (c === 'settings') { shell.openExternal({ startup: 'ms-settings:startupapps', storage: 'ms-settings:storagesense', update: 'ms-settings:windowsupdate' }[p] || 'ms-settings:'); return true; }
  return null;
});
function openTasksApp(view) {
  if (tasksWin && !tasksWin.isDestroyed()) {
    if (tasksWin.isMinimized()) tasksWin.restore();
    tasksWin.show(); tasksWin.focus(); if (view) tasksWin.webContents.send('tab', view); return;
  }
  tasksWin = new BrowserWindow({
    width: 1180, height: 760, minWidth: 900, minHeight: 600, show: false, title: 'Tarefas — DeskWidgets', icon: ICON,
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: '#888888', height: 44 },
    backgroundColor: '#f2f2f7', webPreferences: { preload: PRELOAD, contextIsolation: true },
  });
  tasksWin.setMenu(null);
  tasksWin.loadFile(page('tasks.html'), { query: { view: view || 'today' } });
  tasksWin.once('ready-to-show', () => tasksWin.show());
  tasksWin.on('closed', () => { tasksWin = null; });
}

/* ---------------- notificações do Windows ---------------- */
let notifProc = null, notifs = { access: 'Pending', items: [] };
function syncNotifWatcher() {
  const nc = state.settings.notchCfg.notifs || {};
  const need = process.platform === 'win32' && (state.widgets.some((w) => w.type === 'notifs') || (nc.on && state.settings.notch));
  if (need && !notifProc) {
    let script;
    try { script = fs.readFileSync(path.join(__dirname, 'assets', 'notifs.ps1'), 'utf8').replace('__PPID__', String(process.pid)); } catch { return; }
    const enc = Buffer.from(script, 'utf16le').toString('base64');
    const { spawn } = require('child_process');
    notifProc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', enc], { windowsHide: true });
    let buf = '';
    notifProc.stdout.setEncoding('utf8');
    notifProc.stdout.on('data', (d) => {
      buf += d; let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line.startsWith('{')) continue;
        try {
          const j = JSON.parse(line);
          j.items = (Array.isArray(j.items) ? j.items : j.items ? [j.items] : []).filter((n) => !/deskwidgets|electron/i.test(n.app || ''));
          notifs = j; sendNotifs(); notchNotifs(j.items);
        } catch { /* ignora */ }
      }
    });
    notifProc.on('exit', () => { notifProc = null; });
  } else if (!need && notifProc) { notifProc.kill(); notifProc = null; }
}
/* ---------------- Extensão "Furana no Chrome" (teste) ----------------
   Ponte só no próprio PC (127.0.0.1:47831): a extensão busca o próximo comando e devolve o resultado.
   O piloto (IA rápida com a chave da pessoa) olha a página e decide o próximo passo: abrir, clicar, digitar, rolar.
   Nunca digita senha/cartão/código e para antes de comprar, enviar ou apagar. */
const EXT_PORT = 47831; let extQ = [], extWait = null, extSeen = 0; const extRes = new Map(); let extSeq = 0;
function extServer() {
  const http = require('http');
  const srv = http.createServer((req, res) => {
    const origin = String(req.headers.origin || '');
    if (origin && !origin.startsWith('chrome-extension://')) { res.writeHead(403); return res.end(); } // só a extensão (nenhum site) fala com o Furana
    const send = (o) => { res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': origin || '*' }); res.end(JSON.stringify(o)); };
    if (req.method === 'OPTIONS') { res.writeHead(204, { 'access-control-allow-origin': origin || '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET,POST' }); return res.end(); }
    if (req.url.startsWith('/kobi-ext/next')) { // espera até 25 s por um comando
      extSeen = Date.now();
      if (extQ.length) return send(extQ.shift());
      const t = setTimeout(() => { if (extWait && extWait.res === res) { extWait = null; send({ none: true }); } }, 25000);
      extWait = { res, done: (cmd) => { clearTimeout(t); send(cmd); } }; req.on('close', () => { if (extWait && extWait.res === res) extWait = null; }); return;
    }
    if (req.url.startsWith('/kobi-ext/result') && req.method === 'POST') {
      let body = ''; req.on('data', (d) => { body += d; if (body.length > 2e6) req.destroy(); });
      req.on('end', () => { try { const j = JSON.parse(body); const w = extRes.get(j.id); if (w) { extRes.delete(j.id); w(j); } } catch { /* */ } send({ ok: true }); }); return;
    }
    res.writeHead(404); res.end();
  });
  srv.on('error', () => { /* porta ocupada: a extensão só não conecta */ });
  srv.listen(EXT_PORT, '127.0.0.1');
}
const extConnected = () => Date.now() - extSeen < 40000;
function extCmd(cmd, ms = 20000) {
  return new Promise((resolve) => {
    const id = ++extSeq; const c = { ...cmd, id };
    const t = setTimeout(() => { extRes.delete(id); resolve({ ok: false, error: 'a extensão não respondeu' }); }, ms);
    extRes.set(id, (r) => { clearTimeout(t); resolve(r); });
    if (extWait) { const w = extWait; extWait = null; w.done(c); } else extQ.push(c);
  });
}
async function browserTask(tarefa) {
  if (!extConnected()) return 'A extensão Furana no Chrome não está conectada. Instale em chrome://extensions (modo desenvolvedor → Carregar sem compactação) e deixe o Chrome aberto.';
  const hp = resolveHelperProvider();
  if (!hp) return 'Para pilotar o navegador, conecte uma chave de API (Groq, Venice AI, OpenRouter, Cloudflare AI ou OpenAI) em Cérebro.';
  const model = hp.p === 'groq' ? 'openai/gpt-oss-120b' : hp.models[0];
  const sys = `Você pilota o Google Chrome do usuário para cumprir uma tarefa. A cada passo você recebe a página atual (endereço, título, texto resumido e uma lista numerada de elementos clicáveis e campos) e responde SÓ um JSON com UMA ação:
{"acao":"abrir","url":"https://..."} | {"acao":"clicar","id":N} | {"acao":"digitar","id":N,"texto":"...","enter":true|false} | {"acao":"rolar"} | {"acao":"voltar"} | {"acao":"fim","resposta":"o que foi feito ou o que achou, curto, em português"} | {"acao":"perguntar","resposta":"o que precisa confirmar com o usuário"}
Regras: prefira sites oficiais (para baixar programa, use o site do próprio fabricante). NUNCA digite senha, número de cartão, CPF, códigos ou dados pessoais. ANTES de comprar, pagar, enviar mensagem/e-mail, publicar, apagar ou aceitar termos, use "perguntar". Se a página pedir login, use "perguntar". Seja direto: no máximo 10 passos.`;
  const hist = [{ role: 'system', content: sys }, { role: 'user', content: 'Tarefa: ' + tarefa }];
  let last = '';
  for (let step = 0; step < 10; step++) {
    const snap = await extCmd({ do: 'snapshot' }); if (!snap.ok) return 'Não consegui ler a página: ' + (snap.error || '');
    hist.push({ role: 'user', content: `Página: ${snap.url}\nTítulo: ${snap.title}\nTexto: ${String(snap.text || '').slice(0, 1800)}\nElementos:\n${(snap.els || []).slice(0, 80).map((e) => `[${e.i}] ${e.t}${e.v ? ' = ' + e.v : ''}`).join('\n')}` });
    let act;
    try {
      const r = await fetch(hp.url, { method: 'POST', headers: hp.headers, body: JSON.stringify({ model, temperature: 0, max_tokens: /gpt-oss/.test(model) ? 800 : 400, ...(/gpt-oss/.test(model) ? { reasoning_effort: 'low' } : {}), response_format: { type: 'json_object' }, messages: hist.slice(0, 2).concat(hist.slice(-6)) }), signal: AbortSignal.timeout(30000) });
      const j = await r.json(); act = JSON.parse((j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '{}');
    } catch (e) { return 'O piloto do navegador travou: ' + ((e && e.message) || e); }
    hist.push({ role: 'assistant', content: JSON.stringify(act) });
    if (act.acao === 'fim' || act.acao === 'perguntar') return String(act.resposta || 'Pronto.');
    if (act.acao === 'digitar' && /senha|password|cart[aã]o|cvv|cpf/i.test(String((snap.els || []).find((e) => e.i === act.id)?.t || ''))) return 'Essa parte pede senha ou dados pessoais: faça você mesmo no Chrome, por segurança.';
    const r2 = await extCmd({ do: act.acao, url: act.url, i: act.id, text: act.texto, enter: !!act.enter });
    last = r2.ok ? '' : (r2.error || ''); if (last) hist.push({ role: 'user', content: 'A ação falhou: ' + last });
    await new Promise((ok) => setTimeout(ok, act.acao === 'abrir' || act.acao === 'clicar' ? 2200 : 800));
  }
  return 'Fiz o que deu em 10 passos. Confira no Chrome.';
}
/* ---------------- WhatsApp no Furana (WhatsApp Web numa janela escondida) ----------------
   Liga em Celular → WhatsApp no Furana (desligado por padrão). A pessoa escaneia o QR uma vez.
   As mensagens novas chegam pelas notificações do próprio WhatsApp Web (com nome certo e foto) e a resposta vai
   para a conversa exata de quem mandou, digitada como teclado de verdade (não envia nada sozinho). */
let waWin = null, waState = 'off', waLastAt = 0;
const WA_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
function waBroadcast() { toPanel('waweb', { state: waState }); }
function waStart(show) {
  if (waWin && !waWin.isDestroyed()) { if (show) { waWin.show(); waWin.focus(); } return; }
  waState = 'starting'; waBroadcast();
  waWin = new BrowserWindow({ width: 1000, height: 760, show: !!show, title: 'WhatsApp no Furana — escaneie o QR Code com o celular', icon: ICON, autoHideMenuBar: true,
    webPreferences: { partition: 'persist:kobi-wa', contextIsolation: true, sandbox: true, backgroundThrottling: false } });
  const ses = waWin.webContents.session;
  ses.setPermissionRequestHandler((wc, perm, cb) => cb(perm === 'notifications'));
  ses.setPermissionCheckHandler((wc, perm) => perm === 'notifications');
  waWin.webContents.setUserAgent(WA_UA);
  waWin.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  // as notificações do WhatsApp Web viram notificações do entalho (com o nome de quem mandou)
  const hook = `(() => { if (window.__kobiWa) return; window.__kobiWa = 1;
    const N = function (title, o) { o = o || {}; try { console.log('KOBIWA:' + JSON.stringify({ title: String(title || ''), body: String(o.body || ''), icon: String(o.icon || ''), tag: String(o.tag || '') })); } catch (e) {} return { close() {}, addEventListener() {}, removeEventListener() {} }; };
    N.permission = 'granted'; N.requestPermission = (cb) => { if (cb) cb('granted'); return Promise.resolve('granted'); };
    try { Object.defineProperty(window, 'Notification', { value: N, configurable: true, writable: true }); } catch (e) { window.Notification = N; }
    if (navigator.serviceWorker) navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => { try { r.showNotification = (t, o) => { N(t, o); return Promise.resolve(); }; } catch (e) {} }));
    setInterval(() => { const ok = !!document.querySelector('#pane-side'); const qr = !!document.querySelector('canvas[aria-label], [data-ref]'); console.log('KOBIWASTATE:' + (ok ? 'ready' : qr ? 'qr' : 'loading')); }, 3000);
  })();`;
  waWin.webContents.on('dom-ready', () => { waWin.webContents.executeJavaScript(hook).catch(() => {}); });
  waWin.webContents.on('console-message', (e, level, msg) => {
    const m = String(msg || '');
    if (m.startsWith('KOBIWASTATE:')) { const s = m.slice(12); if (s !== waState) { waState = s; waBroadcast(); if (s === 'ready') setTimeout(waFlush, 4000); if (s === 'ready' && waWin && waWin.isVisible()) setTimeout(() => { try { waWin.hide(); notch({ reply: { text: 'WhatsApp conectado no Furana ✅ Agora dá para responder pelo entalho.', mood: 'love', from: 'system' } }); } catch { /* */ } }, 1500); } return; }
    if (!m.startsWith('KOBIWA:')) return;
    try {
      const n = JSON.parse(m.slice(7)); if (!n.title) return; waLastAt = Date.now();
      waInbox.push({ at: Date.now(), from: n.title, text: n.body || '' }); if (waInbox.length > 150) waInbox.shift();
      const nc = state.settings.notchCfg.notifs || {}; if (!nc.on) return;
      const send = (icon) => notch({ notif: { id: 'wa' + Date.now(), app: 'WhatsApp', title: n.title, body: nc.preview === false ? '' : n.body, icon, src: 'waweb' } });
      const ic = /^(https:|data:image)/.test(n.icon) ? n.icon : '';
      if (ic) send(ic);
      else waAvatar(n.title).then((a) => send(a || ''), () => send('')); // sem foto na notificação: pega a foto da conversa na lista
    } catch { /* */ }
  });
  waWin.on('close', (e) => { if (!quitting && state.settings.waWeb) { e.preventDefault(); waWin.hide(); } }); // fechar só esconde (continua recebendo)
  waWin.on('closed', () => { waWin = null; waState = 'off'; waBroadcast(); });
  waWin.loadURL('https://web.whatsapp.com/');
}
// foto de perfil de uma conversa (pela lista do WhatsApp no Furana); vira data: para o entalho mostrar sem depender de cookies
async function waAvatar(name) {
  if (!waWin || waWin.isDestroyed() || waState !== 'ready') return '';
  const safe = JSON.stringify(String(name || ''));
  const js = `(async () => {
    const s = [...document.querySelectorAll('#pane-side span[title]')].find((x) => x.getAttribute('title') === ${safe}); if (!s) return '';
    const row = s.closest('[role="listitem"], [role="row"]') || s.parentElement; const img = row && row.querySelector('img[src]'); if (!img || !img.src) return '';
    try { const b = await (await fetch(img.src)).blob(); return await new Promise((r) => { const f = new FileReader(); f.onload = () => r(String(f.result || '')); f.onerror = () => r(''); f.readAsDataURL(b); }); } catch { return /^https:/.test(img.src) ? img.src : ''; }
  })()`;
  try { const r = await Promise.race([waWin.webContents.executeJavaScript(js), new Promise((res) => setTimeout(() => res(''), 1500))]); return /^(data:image|https:)/.test(r) && r.length < 400000 ? r : ''; } catch { return ''; }
}
// grava no disco a sessão do WhatsApp (login): sem isso, desligar/reiniciar o PC (o Windows fecha o Furana na marra) perdia o login e pedia o QR de novo
function waFlush() { try { const s = require('electron').session.fromPartition('persist:kobi-wa'); s.flushStorageData(); s.cookies.flushStore().catch(() => {}); } catch { /* */ } }
setInterval(() => { if (state.settings.waWeb && waWin && !waWin.isDestroyed() && waState === 'ready') waFlush(); }, 60e3);
function waStop(logout) {
  if (!logout) waFlush();
  if (waWin && !waWin.isDestroyed()) { const w = waWin; waWin = null; w.destroy(); }
  waState = 'off'; waBroadcast();
  if (logout) { try { require('electron').session.fromPartition('persist:kobi-wa').clearStorageData(); } catch { /* */ } }
}
// responde na conversa de quem mandou: acha a conversa pelo nome (lista ou busca), clica nela e digita como teclado de verdade
/* ler e responder no WhatsApp (pela Conexão WhatsApp no Furana) com fila para evitar conflitos na interface */
const waInbox = [];
let waLock = Promise.resolve();
function withWaLock(fn) {
  const p = waLock.then(fn, fn);
  waLock = p.catch(() => {});
  return p;
}
function waHelpers(wc) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const click = async (x, y) => { wc.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 }); await wait(40); wc.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 }); };
  const rectOf = (js) => wc.executeJavaScript(`(() => { const el = ${js}; if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`).catch(() => null);
  const clearSearch = async () => {
    try {
      const btn = await rectOf(`document.querySelector('#side button[aria-label*="Cancelar"], #side button[aria-label*="Limpar"], #side button[aria-label*="Clear"], #side button[aria-label*="Voltar"], #side span[data-icon="x-alt"], #side span[data-icon="back"]')`);
      if (btn) { await click(btn.x, btn.y); await wait(250); return; }
      const hasTxt = await wc.executeJavaScript(`(() => { const el = document.querySelector('#side div[contenteditable="true"]'); return !!(el && (el.innerText || el.textContent || '').trim()); })()`).catch(() => false);
      if (hasTxt) {
        const sb = await rectOf(`document.querySelector('#side div[contenteditable="true"]')`);
        if (sb) {
          await click(sb.x, sb.y); await wait(60);
          wc.sendInputEvent({ type: 'keyDown', keyCode: 'A', modifiers: ['control'] }); wc.sendInputEvent({ type: 'keyUp', keyCode: 'A', modifiers: ['control'] });
          wc.sendInputEvent({ type: 'keyDown', keyCode: 'BackSpace' }); wc.sendInputEvent({ type: 'keyUp', keyCode: 'BackSpace' });
          wc.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' }); wc.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' });
          await wait(250);
        }
      }
    } catch { /* */ }
  };
  const openChat = async (name, allowPartial, openWait = 1200) => {
    const safe = JSON.stringify(String(name));
    const exactJs = `[...document.querySelectorAll('#pane-side span[title]')].find((s) => s.getAttribute('title') === ${safe})`;
    let r = await rectOf(exactJs);
    let searched = false;
    if (!r) {
      await clearSearch();
      const sb = await rectOf(`document.querySelector('#side div[contenteditable="true"]')`);
      if (!sb) return { error: 'Não achei a busca do WhatsApp.', searched: false };
      await click(sb.x, sb.y); await wait(200); wc.insertText(String(name)); searched = true; await wait(1500);
      r = await rectOf(exactJs);
      if (!r && allowPartial) {
        r = await rectOf(`[...document.querySelectorAll('#pane-side span[title]')].find((s) => (s.getAttribute('title') || '').toLowerCase().includes(${JSON.stringify(String(name).toLowerCase())}))`);
      }
    }
    if (!r) return { error: `Não achei a conversa "${name}" no WhatsApp.`, searched };
    await click(r.x, r.y); await wait(openWait);
    return { ok: true, searched, aberto: await waOpenTitle(wc) };
  };
  return { wait, click, rectOf, clearSearch, openChat };
}

function waRead(name, n) {
  return withWaLock(async () => {
    n = Math.max(1, Math.min(60, Number(n) || 15));
    if (!state.settings.waWeb) return { ok: false, text: 'O WhatsApp não está conectado no Furana. Conecte em Conexões → WhatsApp (escanear o QR uma vez) e eu consigo ler as mensagens.' };
    if (!(await waEnsure())) return { ok: false, text: 'O WhatsApp no Furana não conectou agora. Abra Conexões → WhatsApp e confira se precisa escanear o QR de novo.' };
    const wc = waWin.webContents; const h = waHelpers(wc); let searched = false;
    try {
      if (!String(name || '').trim()) {
        await h.clearSearch();
        const rows = await wc.executeJavaScript(`(() => { const rs = [...document.querySelectorAll('#pane-side [role="row"], #pane-side [role="listitem"]')]; return rs.slice(0, 25).map((r) => String(r.innerText || '').split('\\n').map((x) => x.trim()).filter(Boolean).join(' | ')).filter(Boolean); })()`);
        const rec = waInbox.slice(-15).map((x) => `[${new Date(x.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}] ${x.from}: ${x.text}`);
        if (!rows.length && !rec.length) return { ok: true, text: 'Não vi nenhuma conversa no WhatsApp agora.' };
        return { ok: true, text: (rows.length ? 'Conversas recentes (nome | hora | última mensagem | não lidas):\n' + rows.join('\n') : '') + (rec.length ? '\n\nMensagens que chegaram desde que o Furana abriu:\n' + rec.join('\n') : '') };
      }
      const op = await h.openChat(name, true, 1200);
      searched = !!op.searched;
      if (!op.ok) return { ok: false, text: op.error };
      const msgs = await wc.executeJavaScript(`(() => {
        const pre = [...document.querySelectorAll('#main [data-pre-plain-text]')].slice(-${n}).map((el) => ({ pre: el.getAttribute('data-pre-plain-text') || '', text: String(el.innerText || '').trim() })).filter((m) => m.text || m.pre);
        if (pre.length) return pre;
        return [...document.querySelectorAll('#main .message-in, #main .message-out')].slice(-${n}).map((el) => {
          const copy = el.querySelector('[data-pre-plain-text]');
          const pre = copy ? (copy.getAttribute('data-pre-plain-text') || '') : (el.classList.contains('message-out') ? '[Você]' : '[Contato]');
          const txt = String((copy && copy.innerText) || el.innerText || '').replace(/\\n+/g, ' ').trim();
          return { pre, text: txt };
        }).filter((m) => m.text);
      })()`);
      if (!msgs.length) return { ok: true, text: `Abri a conversa com ${op.aberto || name}, mas não consegui ler mensagens de texto (podem ser só áudios/imagens).` };
      return { ok: true, text: `Últimas ${msgs.length} mensagens de ${op.aberto || name}:\n` + msgs.map((m) => `${m.pre.trim()} ${m.text.replace(/\n+/g, ' ')}`).join('\n') };
    } catch (e) { return { ok: false, text: 'Não consegui ler o WhatsApp agora: ' + ((e && e.message) || e) }; }
    finally { if (searched) await h.clearSearch(); }
  });
}

function waWebReply(name, text) {
  return withWaLock(async () => {
    if (!waWin || waWin.isDestroyed() || waState !== 'ready') return { ok: false, text: 'O WhatsApp no Furana não está conectado.' };
    const wc = waWin.webContents; const h = waHelpers(wc); let searched = false;
    try {
      const op = await h.openChat(name, false, 900);
      searched = !!op.searched;
      if (!op.ok) return { ok: false, text: op.error };
      // confere que a conversa aberta é a certa antes de escrever
      if (!waSameChat(op.aberto, name)) return { ok: false, text: `Abri outra conversa por engano. Não mandei nada.` };
      const box = await h.rectOf(`document.querySelector('#main footer div[contenteditable="true"]')`); if (!box) return { ok: false, text: 'Não achei o campo de mensagem.' };
      await h.click(box.x, box.y); await h.wait(150); wc.insertText(String(text)); await h.wait(250);
      wc.sendInputEvent({ type: 'keyDown', keyCode: 'Enter' }); wc.sendInputEvent({ type: 'char', keyCode: '\r' }); wc.sendInputEvent({ type: 'keyUp', keyCode: 'Enter' });
      return { ok: true, text: `Respondi ${name} no WhatsApp ✅` };
    } catch (e) { return { ok: false, text: 'Não consegui responder agora: ' + ((e && e.message) || e) }; }
    finally { if (searched) await h.clearSearch(); }
  });
}
// Foto de quem mandou, SEM o "WhatsApp no Furana": o app do WhatsApp para Windows põe a foto de perfil na notificação
// (<image placement="appLogoOverride" src="https://…whatsapp.net/…">), e o Windows guarda a notificação no histórico dele
// (%LOCALAPPDATA%\Microsoft\Windows\Notifications\wpndatabase.db). Lemos só o trecho da notificação dessa pessoa (sem banco de dados:
// procura o texto da notificação dentro do arquivo), pegamos o link da foto e baixamos (o link abre sem login).
const waPicCache = new Map(); // nome → data:image
async function waToastAvatar(name) {
  if (process.platform !== 'win32' || !name) return '';
  if (waPicCache.has(name)) return waPicCache.get(name);
  const dir = path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'Windows', 'Notifications');
  const rd = (f) => { try { const fd = fs.openSync(path.join(dir, f), 'r'); try { const st = fs.fstatSync(fd); const b = Buffer.alloc(Math.min(st.size, 64e6)); fs.readSync(fd, b, 0, b.length, 0); return b.toString('utf8'); } finally { fs.closeSync(fd); } } catch { return ''; } };
  const decode = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'");
  const info = waToastScan(name, rd, decode); const url = info.logo;
  if (!/^https:\/\/[^/]*whatsapp\.net\//.test(url)) return '';
  const data = await waFetchImg(url, 300000); if (!data) return '';
  waPicCache.set(name, data); if (waPicCache.size > 200) waPicCache.delete(waPicCache.keys().next().value);
  return data;
}
// procura no histórico do Windows a notificação mais nova dessa pessoa: foto de perfil (appLogoOverride) e, se a mensagem for uma
// foto, a própria imagem (vem como <image> sem placement)
function waToastScan(name, rd, decode) {
  const out = { logo: '', pic: '' };
  for (const txt of [rd('wpndatabase.db-wal'), rd('wpndatabase.db')]) { // o -wal tem as mais novas
    const re = /<toast launch="action=Click&amp;key=msg[\s\S]{0,4000}?<\/toast>/g; let m, logo = '', pic = '';
    while ((m = re.exec(txt))) {
      const t = (m[0].match(/<text>([^<]*)<\/text>/) || [])[1]; if (!t || decode(t).trim() !== String(name).trim()) continue;
      const imgs = [...m[0].matchAll(/<image\b([^>]*)>/g)].map((x) => x[1]);
      const lg = imgs.find((a) => /placement="appLogoOverride"/.test(a)); const inl = imgs.find((a) => !/placement=/.test(a));
      const src = (a) => decode((a.match(/src="(https:[^"]+)"/) || [])[1] || '');
      if (lg) logo = src(lg); pic = inl ? src(inl) : ''; // a foto da mensagem vale só para a notificação mais nova
    }
    if (logo || pic) { out.logo = logo; out.pic = pic; break; }
  }
  return out;
}
async function waFetchImg(url, max) {
  if (!/^https:\/\/[^/]*whatsapp\.net\//.test(url)) return '';
  try { const r = await fetch(url, { signal: AbortSignal.timeout(6000) }); if (!r.ok) return ''; const b = Buffer.from(await r.arrayBuffer()); if (b.length > max) return ''; return 'data:' + (r.headers.get('content-type') || 'image/jpeg') + ';base64,' + b.toString('base64'); } catch { return ''; }
}
// a foto que a pessoa mandou (mensagem "📷 Foto"): pega a imagem da notificação do Windows
async function waToastPic(name) {
  if (process.platform !== 'win32' || !name) return '';
  const dir = path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'Windows', 'Notifications');
  const rd = (f) => { try { const fd = fs.openSync(path.join(dir, f), 'r'); try { const st = fs.fstatSync(fd); const b = Buffer.alloc(Math.min(st.size, 64e6)); fs.readSync(fd, b, 0, b.length, 0); return b.toString('utf8'); } finally { fs.closeSync(fd); } } catch { return ''; } };
  const decode = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'");
  const { pic } = waToastScan(name, rd, decode); return pic ? waFetchImg(pic, 900000) : '';
}
// Transcrever o último áudio que a pessoa mandou (botão "Transcrever" na notificação). Precisa do "WhatsApp no Furana":
// o app do WhatsApp para Windows guarda os áudios criptografados, e a notificação não traz o áudio.
// Abre a conversa (escondida), toca o último áudio recebido sem som só para o WhatsApp entregar o arquivo, converte para WAV 16 kHz e transcreve.
// título da conversa aberta no WhatsApp Web (o lugar muda entre versões: pega o texto do cabeçalho inteiro)
const waOpenTitle = (wc) => wc.executeJavaScript(`(() => { const h = document.querySelector('#main header'); if (!h) return ''; const t = h.querySelector('span[title]'); return ((t && t.getAttribute('title')) || '') + ' | ' + (h.innerText || ''); })()`).catch(() => '');
// é a conversa certa? compara só letras e números (emoji, espaços e maiúsculas não contam)
const waKey = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
const waSameChat = (header, name) => { const k = waKey(name); return !!k && waKey(header).includes(k); };
// "WhatsApp no Furana" sob demanda: o WhatsApp Web escondido pesa ~500 MB de memória. Quem tem o app do WhatsApp para Windows já recebe
// as notificações (com foto) pelo Windows; aí o WhatsApp Web só liga quando a pessoa clica em Responder/Transcrever e desliga sozinho
// depois de 5 minutos sem uso (a conta continua conectada, não pede o QR de novo).
function waDesktopApp() { try { return process.platform === 'win32' && fs.existsSync(path.join(process.env.LOCALAPPDATA || '', 'Packages', '5319275A.WhatsAppDesktop_cv1g1gvanyjgm')); } catch { return false; } }
async function waEnsure() {
  if (!state.settings.waWeb) return false;
  if (waWin && !waWin.isDestroyed() && waState === 'ready') { waIdle(); return true; }
  if (!waWin || waWin.isDestroyed()) waStart(false);
  for (let i = 0; i < 150 && waState !== 'ready'; i++) { await new Promise((r) => setTimeout(r, 300)); if (waState === 'qr') return false; } // até ~45 s
  if (waState === 'ready') { await new Promise((r) => setTimeout(r, 1500)); waIdle(); return true; } // a lista de conversas termina de carregar
  return false;
}
let waIdleT = null;
function waIdle() { clearTimeout(waIdleT); if (!waDesktopApp()) return; waIdleT = setTimeout(() => { if (waWin && !waWin.isDestroyed() && !waWin.isVisible()) waStop(false); }, 5 * 60e3); }
function waTranscribe(name) {
  return withWaLock(async () => {
    if (!(await waEnsure())) return { ok: false, needWa: true, text: state.settings.waWeb ? 'O WhatsApp no Furana não conectou agora. Abra Conexões → WhatsApp e confira se precisa escanear o QR de novo.' : 'Para transcrever áudios, conecte o WhatsApp em Configurações → Conexões (é só escanear o QR uma vez).' };
    const wc = waWin.webContents; const h = waHelpers(wc); const { wait, click, rectOf } = h; let searched = false;
    try {
      const op = await h.openChat(name, false, 1200);
      searched = !!op.searched;
      if (!op.ok) return { ok: false, text: op.error };
      if (!waSameChat(op.aberto, name)) return { ok: false, text: 'Não consegui abrir a conversa certa.' };
    // o botão de play do último áudio RECEBIDO (mensagens de entrada ficam em .message-in)
    const play = await rectOf(`(() => { const L = [...document.querySelectorAll('#main .message-in [data-icon="audio-play"], #main .message-in [data-icon="ptt-play"], #main .message-in button[aria-label*="Reproduzir"], #main .message-in button[aria-label*="Play"]')]; return L[L.length - 1] || null; })()`);
    if (!play) return { ok: false, text: 'Não achei um áudio recebido nessa conversa.' };
    await wc.executeJavaScript(`window.__kobiAud = null; (() => { if (!window.__kobiOrigPlay) window.__kobiOrigPlay = HTMLMediaElement.prototype.play; const o = window.__kobiOrigPlay; HTMLMediaElement.prototype.play = function () { try { this.muted = true; window.__kobiAud = this; } catch (e) {} return o.apply(this, arguments); }; })(); true`);
    await click(play.x, play.y);
    let src = '';
    for (let i = 0; i < 30 && !src; i++) { await wait(200); src = await wc.executeJavaScript(`(() => { const a = window.__kobiAud || [...document.querySelectorAll('audio')].pop(); if (!a || !a.src) return ''; return a.src; })()`); }
    if (!src) { await wc.executeJavaScript('if (window.__kobiOrigPlay) HTMLMediaElement.prototype.play = window.__kobiOrigPlay; true').catch(() => {}); return { ok: false, text: 'O WhatsApp não liberou o áudio agora. Tente de novo.' }; }
    // para o áudio, volta o som normal e converte para WAV 16 kHz mono (o formato que o Furana transcreve)
    const b64 = await wc.executeJavaScript(`(async () => {
      const a = window.__kobiAud; try { a.pause(); a.currentTime = 0; a.muted = false; } catch (e) {}
      if (window.__kobiOrigPlay) HTMLMediaElement.prototype.play = window.__kobiOrigPlay; window.__kobiAud = null;
      const buf = await (await fetch(${JSON.stringify(src)})).arrayBuffer();
      const dec = await new (window.AudioContext || window.webkitAudioContext)().decodeAudioData(buf);
      const sr = 16000, len = Math.ceil(dec.duration * sr); const off = new OfflineAudioContext(1, len, sr); const s = off.createBufferSource(); s.buffer = dec; s.connect(off.destination); s.start(); const out = await off.startRendering();
      const d = out.getChannelData(0); const w = new DataView(new ArrayBuffer(44 + d.length * 2)); const ws = (o, t) => { for (let i = 0; i < t.length; i++) w.setUint8(o + i, t.charCodeAt(i)); };
      ws(0, 'RIFF'); w.setUint32(4, 36 + d.length * 2, true); ws(8, 'WAVE'); ws(12, 'fmt '); w.setUint32(16, 16, true); w.setUint16(20, 1, true); w.setUint16(22, 1, true); w.setUint32(24, sr, true); w.setUint32(28, sr * 2, true); w.setUint16(32, 2, true); w.setUint16(34, 16, true); ws(36, 'data'); w.setUint32(40, d.length * 2, true);
      for (let i = 0; i < d.length; i++) { const v = Math.max(-1, Math.min(1, d[i])); w.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true); }
      const u8 = new Uint8Array(w.buffer); let bin = ''; for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(bin);
    })()`);
    const wav = Buffer.from(b64, 'base64');
    // áudio longo: transcreve em pedaços de ~60 s (o serviço de voz aceita até ~75 s por vez)
    const pcm = wav.subarray(44), SEG = 16000 * 2 * 60; const parts = [];
    for (let i = 0; i < pcm.length; i += SEG) { const p = pcm.subarray(i, i + SEG); const h = Buffer.from(wav.subarray(0, 44)); h.writeUInt32LE(36 + p.length, 4); h.writeUInt32LE(p.length, 40); const r2 = await sttCloud(Buffer.concat([h, p]), ''); if (r2 && r2.text) parts.push(r2.text.trim()); else if (r2 && r2.error && !parts.length) return { ok: false, text: 'Não consegui transcrever agora: ' + r2.error }; }
    const text = parts.join(' ').trim();
    return text ? { ok: true, text } : { ok: false, text: 'Não entendi nada nesse áudio.' };
    } catch (e) { return { ok: false, text: 'Não consegui transcrever agora: ' + ((e && e.message) || e) }; }
    finally { if (searched) await h.clearSearch(); }
  });
}
// notificações novas dos apps escolhidos aparecem no entalho
let notifSeen = null; const notifApps = new Set();
function notchNotifs(items) {
  for (const n of items) if (n.app) notifApps.add(n.app);
  if (!notifSeen) { notifSeen = new Set(items.map((n) => n.id)); return; } // na 1ª leitura só marca o que já existia
  const nc = state.settings.notchCfg.notifs || {}; if (!nc.on) { items.forEach((n) => notifSeen.add(n.id)); return; }
  const allow = (nc.apps || []).map((a) => a.toLowerCase());
  for (const n of items) {
    if (notifSeen.has(n.id)) continue; notifSeen.add(n.id);
    if (Date.now() - (n.time || 0) > 60000) continue; // só as de agora
    if (allow.length && !allow.some((a) => (n.app || '').toLowerCase().includes(a))) continue;
    if (state.settings.waWeb && waState === 'ready' && /whatsapp/i.test(n.app || '')) continue; // já chega pelo WhatsApp no Furana (sem repetir)
    const base = { id: n.id, app: n.app, title: n.title, body: nc.preview === false ? '' : n.body, aumid: n.aumid };
    // WhatsApp do Windows: busca a foto de quem mandou no histórico de notificações (sem precisar do "WhatsApp no Furana")
    if (/whatsapp/i.test(n.app || '') && n.title) {
      const isPic = /📷|foto|imagem|photo|figurinha|sticker/i.test(String(n.body || ''));
      Promise.all([waToastAvatar(n.title).catch(() => ''), isPic ? waToastPic(n.title).catch(() => '') : '']).then(([icon, pic]) => notch({ notif: { ...base, icon, pic } }));
    }
    else notch({ notif: base });
  }
}
function sendNotifs() {
  for (const [id, win] of wins) { const w = find(id); if (w && w.type === 'notifs' && !win.isDestroyed()) win.webContents.send('notifs', notifs); }
}
// responder o WhatsApp pelo entalho: abre o app do WhatsApp, procura a conversa pelo nome da notificação e envia.
// Só no Windows, só com o WhatsApp de PC instalado, e só depois que a pessoa digitou e apertou Enviar.
// Abre a conversa certa pelo NÚMERO (whatsapp://send?phone=…&text=…), que é exato; procurar pelo nome não é confiável.
// Contato sem número salvo → devolve needPhone; o entalho pede o número uma vez e salva em Contatos.
const waNorm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
function waPhone(s) { let d = String(s || '').replace(/\D/g, '').replace(/^0+/, ''); if (d.length === 10 || d.length === 11) d = '55' + d; return d.length >= 12 && d.length <= 13 ? d : ''; }
async function waReply(name, text, phone) {
  name = String(name || '').replace(/\s*\(\d+ mensage[nm]s?\)\s*$/i, '').trim().slice(0, 80); text = String(text || '').trim().slice(0, 1000);
  if (!name || !text) return { ok: false, text: 'Faltou a mensagem.' };
  if (state.settings.waWeb && (await waEnsure())) { const r = await waWebReply(name, text); waIdle(); return r; } // WhatsApp no Furana: conversa exata, sem número (liga na hora se estava dormindo)
  const L0 = state.contacts || []; const c0 = L0.find((x) => waNorm(x.name) === waNorm(name));
  if (!phone && !(c0 && c0.phone)) { // sem o WhatsApp no Furana e sem contato salvo: não pede número, explica como ligar
    openPanel('phone');
    return { ok: false, text: 'Para responder pelo entalho, ligue o "WhatsApp no Furana" em Celular (é só escanear o QR uma vez). Abri a tela para você.' };
  }
  const L = state.contacts || []; const q = waNorm(name);
  let c = L.find((x) => waNorm(x.name) === q);
  if (phone) {
    const tel = waPhone(phone); if (!tel) return { ok: false, needPhone: true, text: 'Esse número não parece certo. Use DDD + número, ex.: 11 91234-5678.' };
    if (c) c.phone = tel; else { c = { id: Date.now().toString(36), name, phone: tel }; state.contacts = [...L, c]; }
    save(); broadcast();
  }
  if (!c || !c.phone) return { ok: false, needPhone: true, text: `Qual o WhatsApp de ${name}? (só na primeira vez)` };
  const hasApp = (() => { try { return !!app.getApplicationNameForProtocol('whatsapp://'); } catch { return false; } })();
  const t = encodeURIComponent(text);
  if (!hasApp) { shell.openExternal(`https://web.whatsapp.com/send?phone=${c.phone}&text=${t}`); return { ok: true, text: `Abri o WhatsApp Web com a mensagem para ${name}. É só apertar Enviar.` }; }
  shell.openExternal(`whatsapp://send?phone=${c.phone}&text=${t}`);
  if (process.platform !== 'win32' || !desk.available()) return { ok: true, text: `Abri a conversa com ${name} com a mensagem pronta. É só apertar Enviar.` };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 16; i++) {
    await wait(500);
    if (/whatsapp/i.test(desk.foregroundTitle())) {
      await wait(1300); // a conversa carregar com o texto
      if (!/whatsapp/i.test(desk.foregroundTitle())) break;
      desk.pressKey(0x0D);
      return { ok: true, text: `Mandei para ${name} no WhatsApp ✅` };
    }
  }
  return { ok: true, text: `Abri a conversa com ${name} com a mensagem pronta, mas não consegui apertar Enviar sozinho. Aperta Enviar lá.` };
}
function openNotif(n) {
  const text = `${n.app} ${n.title} ${n.body}`;
  if (/whatsapp/i.test(text) && /whatsapp/i.test(n.app || '')) { shell.openExternal('whatsapp://'); return; }
  if (n.aumid && /^[\w.!\-{}\\]+$/.test(n.aumid)) {
    require('child_process').spawn('explorer.exe', ['shell:AppsFolder\\' + n.aumid], { detached: true, stdio: 'ignore' }).unref();
  }
}

/* ---------------- CPU ---------------- */
function cpuSnap() { let idle = 0, total = 0; for (const c of os.cpus()) { for (const k in c.times) total += c.times[k]; idle += c.times.idle; } return { idle, total }; }
let lastCpu = cpuSnap(), lastCpuVal = 0, lastCpuAt = 0;

/* ---------------- IPC ---------------- */
function ipc() {
  ipcMain.handle('state:get', () => state);
  ipcMain.handle('info', () => ({ sizes: SIZES, pad: PAD, styles: STYLES, types: TYPES, version: app.getVersion(), dataPath: app.getPath('userData') }));
  ipcMain.handle('action', (e, t, p) => apply(t, p));
  ipcMain.handle('open', (e, { id, sid }) => { const w = find(id); const it = w && (w.data.items || []).find((i) => i.id === sid); if (it) openItem(it); });
  const iconCache = new Map();
  ipcMain.handle('fileIcon', async (e, p) => {
    if (!p) return null; if (iconCache.has(p)) return iconCache.get(p);
    let url = null;
    try { if (fs.existsSync(p)) { const img = await app.getFileIcon(p, { size: 'large' }); if (!img.isEmpty()) url = img.toDataURL(); } } catch { /* ignora */ }
    iconCache.set(p, url); return url;
  });
  ipcMain.handle('sys', () => {
    if (Date.now() - lastCpuAt > 900) {
      const s = cpuSnap(); const di = s.idle - lastCpu.idle, dt = s.total - lastCpu.total;
      if (dt > 0) lastCpuVal = Math.max(0, Math.min(1, 1 - di / dt));
      lastCpu = s; lastCpuAt = Date.now();
    }
    const c = os.cpus();
    return { cpu: lastCpuVal, memTotal: os.totalmem(), memFree: os.freemem(), uptime: os.uptime(), host: os.hostname(), cores: c.length, model: (c[0] && c[0].model || '').trim() };
  });
  ipcMain.on('menu', (e, id, extra) => widgetMenu(id, BrowserWindow.fromWebContents(e.sender), extra));
  ipcMain.on('shortcut:addMenu', (e, id) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    Menu.buildFromTemplate([
      { label: 'Aplicativo ou arquivo…', click: () => pickShortcutFiles(id, win, false) },
      { label: 'Pasta…', click: () => pickShortcutFiles(id, win, true) },
      { label: 'Site…', click: () => promptSite(id, win) },
    ]).popup({ window: win });
  });
  ipcMain.handle('shortcut:addFiles', (e, id, paths) => addFiles(id, paths));
  ipcMain.handle('shortcut:addUrl', (e, id, url, name) => addUrl(id, url, name));
  ipcMain.handle('photo:pick', (e, id) => pickPhoto(id, BrowserWindow.fromWebContents(e.sender)));
  ipcMain.handle('prompt', (e, spec) => openPrompt(spec, BrowserWindow.fromWebContents(e.sender)));
  ipcMain.handle('prompt:spec', (e) => { const w = BrowserWindow.fromWebContents(e.sender); return w && w.__spec; });
  ipcMain.on('prompt:size', (e, h) => {
    const pw = BrowserWindow.fromWebContents(e.sender); if (!pw) return;
    positionPrompt(pw, Math.ceil(h)); if (!pw.isVisible()) { pw.show(); pw.focus(); }
  });
  ipcMain.on('prompt:done', (e, v) => {
    const pw = BrowserWindow.fromWebContents(e.sender); if (!pw) return;
    const r = pw.__res; pw.__res = null; if (r) r(v); pw.close();
  });
  ipcMain.on('settings:open', (e, tab) => openSettings(tab));
  try { require('./dockbar').setup(ipcMain, { apply, dataFile: dataFile() }); } catch (e) { console.error('dockbar', e); } // menu "Barra" (barra flutuante opcional)
  ipcMain.on('titlebar', (e, o) => { const w = BrowserWindow.fromWebContents(e.sender); if (w && !w.isDestroyed()) try { w.setTitleBarOverlay({ color: o.color, symbolColor: o.symbol, height: 44 }); } catch { /* ignora */ } });
  ipcMain.handle('notch:cmd', async (e, c, p) => {
    if ((!notchWin || notchWin.isDestroyed()) && !/^pc(scan|sample)$/.test(c)) return null;
    if (c === 'hitrect') {
      notchHit = (p && typeof p === 'object') ? p : { visible: false, open: false, bubble: false, rect: null };
      syncNotchMouse();
      return true;
    }
    if (c === 'mouse') {
      if (!p) setNotchIgnoreMouse(true);
      else if (notchDrag || shelfHot || notchPlaying) setNotchIgnoreMouse(false);
      else syncNotchMouse();
      return true;
    }
    // Configurações > Entalho: clicou numa animação → o entalho mostra ela na hora (prévia)
    if (c === 'animPreview') { notchWin.webContents.send('notch', { animPreview: p || {} }); return true; }
    // arrastar o entalho: ele segue o mouse; ao soltar, gruda no topo do monitor onde você soltou
    if (c === 'drag') {
      if (notchDrag || state.settings.notchCfg.lockPos) return true;
      const c0 = screen.getCursorScreenPoint(); const [wx, wy] = notchWin.getPosition(); const grab = c0.x - wx, grabY = c0.y - wy;
      notchDrag = setInterval(() => {
        if (!notchWin || notchWin.isDestroyed()) { clearInterval(notchDrag); notchDrag = null; return; }
        const cp = screen.getCursorScreenPoint(); const d = screen.getDisplayNearestPoint(cp);
        let down = true; try { down = desk.isDown(0x01); } catch { down = false; }
        const yOff = (y) => (MAC.IS_MAC ? Math.max(0, Math.min(400, Math.round(y - grabY - d.bounds.y))) : 0); // Mac: sobe e desce também (ex.: abaixo da barra de menus); Windows: só para os lados
        if (down) { notchWin.setPosition(Math.round(cp.x - grab), d.bounds.y + yOff(cp.y)); return; }
        clearInterval(notchDrag); notchDrag = null;
        // centralizado no monitor onde soltou (com o deslocamento que você deu, se ficou perto do meio, gruda no meio)
        const center = d.bounds.x + d.bounds.width / 2; let off = Math.round(cp.x - grab + NOTCH_W / 2 - center); if (Math.abs(off) < 220) off = 0; // perto do meio: gruda no centro
        off = Math.max(-d.bounds.width / 2 + 200, Math.min(d.bounds.width / 2 - 200, off));
        let offY = yOff(cp.y); if (offY < 40) offY = 0; // perto do topo: gruda no topo
        apply('settings', { notchCfg: { displayId: String(d.id), offsetX: off, offsetY: offY } }); syncNotch(); notch({ dragEnd: true });
      }, 16);
      return true;
    }
    if (c === 'focus') { notchWin.focus(); return true; }
    // botão esquerdo do mouse está apertado agora? (null = não dá para saber neste sistema)
    if (c === 'btn') { try { if (MAC.IS_MAC) return MAC.holdable() ? MAC.mouseDown() : null; if (desk.available()) return desk.isDown(0x01); } catch { /* */ } return null; }
    if (c === 'cursor') { const b = notchDisplay().bounds; if (p && p.lock) { const sf = notchDisplay().scaleFactor || 1; desk.lockCursor(Math.round((b.x + b.width / 2) * sf), Math.round((b.y + b.height / 2) * sf), p.ms || 10000); } else desk.unlockCursor(); return true; }
    // brincar: durante o arraste a janela do entalho cobre a tela toda, para o Furana poder ir até lá embaixo
    if (c === 'play') {
      notchPlaying = !!p;
      const b = notchDisplay().bounds;
      if (p) { notchWin.setBounds({ x: b.x, y: b.y, width: b.width, height: b.height }); setNotchIgnoreMouse(false); return { ox: IS_LINUX ? (Number(state.settings.notchCfg.offsetX) || 0) : (notchX() + NOTCH_W / 2 - (b.x + b.width / 2)) }; }
      notchWin.setBounds({ x: notchX(), y: notchY(), width: notchWidth(), height: notchHeight() }); syncNotchMouse(); return true;
    }
    if (c === 'blur') { notchWin.blur(); return true; }
    if (c === 'voice') { if (process.platform !== 'win32') return false; notchWin.focus(); setTimeout(() => desk.combo([0x5B, 0x48]), 150); return true; } // Win+H: digitação por voz do Windows
    if (c === 'claude') return runClaude(p);
    // verificação do PC (Meu PC → Verificar)
    if (c === 'pcscan') return pcscan.scan();
    if (c === 'pcsample') return pcscan.sample();
    if (c === 'pcclean') return pcscan.clean({ recycle: !!(p && p.recycle), dryRun: false });
    if (c === 'pckill') return pcscan.closeApp(String((p && p.name) || p || ''), !!(p && p.force));
    if (c === 'pcopen') { const u = MAC.IS_MAC ? { startup: 'x-apple.systempreferences:com.apple.LoginItems-Settings.extension', storage: 'x-apple.systempreferences:com.apple.settings.Storage' }[p] : { startup: 'ms-settings:startupapps', storage: 'ms-settings:storagesense' }[p]; if (u) shell.openExternal(u); return true; }
    if (c === 'sys') { const m = os.totalmem(), f = os.freemem(); const s2 = cpuSnap(); const di = s2.idle - lastCpu.idle, dt = s2.total - lastCpu.total; if (dt > 0) lastCpuVal = 1 - di / dt; lastCpu = s2; return { cpu: lastCpuVal, mem: 1 - f / m }; }
    if (c === 'pc') {
      const { spawn } = require('child_process');
      if (process.platform === 'linux') { const L = require('./linux'); if (p === 'lock') L.lock(); if (p === 'explorer') shell.openPath(require('os').homedir()); return true; }
      if (MAC.IS_MAC) { if (p === 'lock') MAC.lock(); if (p === 'explorer') MAC.openApp('finder'); if (p === 'calc') MAC.openApp('calculadora'); return true; }
      if (p === 'lock') spawn('rundll32.exe', ['user32.dll,LockWorkStation'], { detached: true, stdio: 'ignore' }).unref();
      if (p === 'snip') shell.openExternal('ms-screenclip:');
      if (p === 'explorer') spawn('explorer.exe', [], { detached: true, stdio: 'ignore' }).unref();
      if (p === 'calc') spawn('calc.exe', [], { detached: true, stdio: 'ignore' }).unref();
      if (p === 'desktop') bringFront();
      if (p === 'settings') openSettings();
      if (p === 'tasks') openTasksApp();
      return true;
    }
    return null;
  });
  // suporte (servidor do Furana)
  const kobiApi = async (p, body) => {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 12000);
    try { const r = await fetch(license.API + p, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal } : { signal: ctl.signal }); const j = await r.json().catch(() => ({})); return r.ok ? j : { error: j.error || (r.status === 429 ? 'wait' : 'erro') }; }
    catch { return { error: 'offline' }; } finally { clearTimeout(t); }
  };
  const supAuth = () => { const l = state.settings.license || {}; return { id: l.id, device: license.deviceId() }; };
  ipcMain.handle('sup:read', () => kobiApi('/suporte/ler', supAuth()));
  ipcMain.handle('grupo:check', () => kobiApi('/grupo', supAuth()));
  ipcMain.handle('conta:cancelar', () => kobiApi('/cancelar', supAuth())); // cancelar a assinatura mensal (Minha conta)
  // nome deste PC para a lista "Computadores conectados" (ex.: "DESKTOP-AB12 · Windows")
  const pcName = () => { const os = require('os'); return (os.hostname() || 'Computador').slice(0, 28) + ' · ' + (process.platform === 'darwin' ? 'Mac' : process.platform === 'linux' ? 'Linux' : 'Windows'); };
  ipcMain.handle('conta:get', () => kobiApi('/conta', { ...supAuth(), name: pcName() }));
  // remover um PC da licença (alvo = outro PC da lista; sem alvo = este). Se for este, a licença sai daqui e o Furana reabre na ativação (dados ficam)
  ipcMain.handle('conta:sair', async (e, alvo) => {
    const r = await kobiApi('/sair', { ...supAuth(), alvo: alvo || undefined });
    if (r && r.ok && r.eu !== false) { const l = state.settings.license || {}; state.settings.license = { removed: true, email: l.email, at: Date.now() }; writeNow(); setTimeout(() => { quitting = true; app.relaunch(); app.exit(0); }, 1800); }
    return r;
  }); // e-mail, data da compra e grupo (Minha conta) // a compra inclui o grupo do WhatsApp?
  ipcMain.handle('sup:send', (e, text) => kobiApi('/suporte/enviar', { ...supAuth(), text: String(text || '').slice(0, 2000) }));
  ipcMain.on('news:open', (e, u) => { if (/^https:\/\/[^\s"'<>]+$/.test(String(u))) shell.openExternal(String(u)); });
  ipcMain.on('open:external', (e, u) => { if (/^https:\/\/((developer|open)\.spotify\.com|platform\.claude\.com|platform\.openai\.com|aistudio\.google\.com|console\.groq\.com|www\.perplexity\.ai|venice\.ai|openrouter\.ai|dash\.cloudflare\.com|github\.com)\//.test(String(u))) shell.openExternal(u); });
  ipcMain.handle('pick:folder', async (e) => { const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { properties: ['openDirectory'] }); return r.canceled ? null : r.filePaths[0]; });
  ipcMain.handle('hotkey:set', async (e, acc) => {
    acc = String(acc || '');
    const antes = state.settings.frontKey || '';
    if (acc === antes) return { ok: true, garantido: evkeysMode };
    state.settings.frontKey = acc;
    await registerKobiKeys();
    if (acc && !kobiKeyState.frontKey.ok) {
      state.settings.frontKey = antes;
      await registerKobiKeys();
      return { ok: false };
    }
    save(); broadcast(); updateTray();
    return { ok: true, garantido: evkeysMode };
  });
  ipcMain.handle('keys:evsetup', async () => {
    if (process.platform !== 'linux') return { ok: false, error: 'so-linux' };
    const regras = [
      'SUBSYSTEM=="input", KERNEL=="event*", ENV{ID_INPUT_KEY}=="1", TAG+="uaccess"',
      'SUBSYSTEM=="input", KERNEL=="event*", ENV{ID_INPUT_MOUSE}=="1", TAG+="uaccess"',
    ];
    const cmd = `printf '%s\\n' ${regras.map((r) => JSON.stringify(r)).join(' ')} > /etc/udev/rules.d/71-kobi-input.rules && udevadm control --reload-rules && udevadm trigger --subsystem-match=input --action=change && (udevadm settle --timeout=5 || true)`;
    const code = await new Promise((resolve) => {
      let p;
      try { p = require('child_process').spawn('pkexec', ['/bin/sh', '-c', cmd], { stdio: 'ignore' }); } catch { return resolve(-1); }
      p.on('error', () => resolve(-1));
      p.on('close', (c) => resolve(c == null ? -1 : c));
    });
    if (code !== 0) return { ok: false, error: 'auth' };
    for (let i = 0; i < 10; i++) {
      await registerKobiKeys();
      if (evkeysMode) return { ok: true, dispositivos: evkeys.count() };
      await new Promise((r) => setTimeout(r, 500));
    }
    return { ok: false, error: 'sem-permissao', dispositivos: evkeys.count() };
  });
  ipcMain.handle('keys:status', () => ({
    openKey: kobiKeyState.openKey, talkKey: kobiKeyState.talkKey, frontKey: kobiKeyState.frontKey,
    modo: (evkeysMode || winPollMode) ? 'garantido' : 'sistema',
    garantido: evkeysMode || winPollMode,
    dispositivos: evkeys.count(),
    linux: process.platform === 'linux',
    wayland: process.platform === 'linux' && (process.env.XDG_SESSION_TYPE === 'wayland' || !!process.env.WAYLAND_DISPLAY),
  }));
  ipcMain.handle('music:get', () => music.get());
  ipcMain.on('music:cmd', (e, c) => {
    const VK = { volup: 0xAF, voldown: 0xAE, mute: 0xAD };
    if (VK[c]) { desk.tapKey(VK[c]); if (c !== 'mute') desk.tapKey(VK[c]); return; }
    if (c === 'open') { shell.openExternal('spotify:'); return; }
    // botões − / + do indicador de música (Modo Furana): volume só da música, nunca o do PC
    if (c === 'musup' || c === 'musdown') { volMusic({ rel: c === 'musup' ? 1 : -1, step: 8 }).catch(() => null); return; }
    if (['toggle', 'next', 'prev'].includes(c) || /^seek \d+$/.test(c)) music.send(c);
  });
  ipcMain.on('music:queue', (e) => openQueue(BrowserWindow.fromWebContents(e.sender)));
  ipcMain.handle('music:queueData', () => music.queue());
  ipcMain.on('music:skipTo', (e, i) => { music.skipTo(Math.max(0, Math.min(30, Number(i) || 0))); });
  ipcMain.on('queue:close', () => { if (queueWin && !queueWin.isDestroyed()) queueWin.close(); });
  ipcMain.handle('spotify:status', () => music.status());
  ipcMain.handle('spotify:connect', (e, id) => music.connect(id));
  ipcMain.handle('spotify:disconnect', () => music.disconnect());
  ipcMain.on('tasks:open', (e, view) => openTasksApp(view));
  ipcMain.on('alarm:close', (e) => { const w = BrowserWindow.fromWebContents(e.sender); if (w) w.close(); });
  ipcMain.on('welcome:show', () => showWelcome());
  ipcMain.on('welcome:close', () => { if (welcomeWin && !welcomeWin.isDestroyed()) welcomeWin.close(); bringFront(); });
  ipcMain.handle('notifs:get', () => notifs);
  ipcMain.on('notifs:open', (e, n) => { if (n) openNotif(n); });
  ipcMain.on('notifs:settings', () => shell.openExternal('ms-settings:privacy-notifications'));
  ipcMain.on('openData', () => shell.openPath(app.getPath('userData')));
  ipcMain.on('quit', () => { quitting = true; app.quit(); });
  ipcMain.handle('compat:get', () => compatOn());
  ipcMain.on('compat:set', (e, on) => { quitting = true; setCompat(!!on); });
}

/* ---------------- boot ---------------- */
// o app antigo (DeskWidgets, antes de virar Furana) não pode ficar aberto junto: fecha e tira da inicialização
function closeOldApp() {
  if (process.platform !== 'win32' || process.env.DW_CAPTURE) return;
  try {
    const { spawn } = require('child_process');
    spawn('taskkill', ['/IM', 'DeskWidgets.exe', '/F'], { windowsHide: true, stdio: 'ignore' }).on('error', () => {});
    spawn('reg', ['delete', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', '/v', 'com.deskwidgets.app', '/f'], { windowsHide: true, stdio: 'ignore' }).on('error', () => {});
  } catch { /* */ }
}
function boot() {
  closeOldApp();
  // Mac: pede permissão do microfone logo no começo (o macOS mostra o aviso uma vez)
  if (MAC.IS_MAC) { try { require('electron').systemPreferences.askForMediaAccess('microphone'); } catch { /* */ } }
  const { s, first } = load(); state = s;
  // até a 3.5.7 o modelo de voz ia para o cache de internet com um endereço novo a cada abertura (centenas de MB): limpa uma vez
  if (!state.settings.cacheLimpo358) { try { require('electron').session.defaultSession.clearCache(); } catch { /* */ } state.settings.cacheLimpo358 = true; }
  // voz mordomo escolhida mas ainda não baixada (instalação nova / 4.9.3): baixa sozinha em segundo plano; até terminar, fala com a voz do sistema
  setTimeout(() => { try { const v = state.settings.voice || {}; if (process.platform === 'win32' && v.neural === 'faber' && !(tts.status().voices.faber || {}).ready) tts.install('faber', () => toPanel('tts', tts.status())); } catch { /* */ } }, 20000);
  // licença: quem já usava o Furana antes da versão paga continua liberado; instalação nova pede a chave
  // (antes: quem já usava ganhava "legacy" e ficava liberado sem e-mail; agora todo mundo ativa pelo e-mail da compra)
  void first;
  if (!process.env.DW_CAPTURE && !license.licensed(state.settings)) { blockSave = true; openActivate(); return; }
  // nome obrigatório na primeira abertura desta build (nunca mais usa o nome do sistema sozinho)
  if (!process.env.DW_CAPTURE && (!state.settings.namePrompted || !state.settings.userName)) { openNameGate(); return; }
  checkRevoked(); setInterval(checkRevoked, 30 * 60 * 1000);
  if (state.settings.waWeb && !waDesktopApp()) setTimeout(() => { try { waStart(false); } catch { /* */ } }, 15000); // com o WhatsApp do PC instalado, as notificações vêm pelo Windows: o WhatsApp Web só liga na hora de responder/transcrever
  try { extServer(); } catch { /* */ } // ponte da extensão Furana no Chrome (só no próprio PC) // WhatsApp no Furana liga escondido (já conectado antes)
  if (process.platform !== 'win32' && state.settings.voice && state.settings.voice.engine === 'windows') state.settings.voice.engine = 'offline';
  if (!state.widgets) state.widgets = defaultWidgets();
  if (!state.events) state.events = [];
  ipc(); kobiIpc(); faceIpc(); initKobi(); duckRecover(); vocabPurge();
  if (!process.env.DW_CAPTURE && !process.env.DW_DATA) setTimeout(emeetNoInicio, 20000); // câmera: EMEET STUDIO aberto para os comandos de voz com atalho
  if (!process.env.DW_CAPTURE && state.settings.showWidgets) state.widgets.forEach(openWidget);
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16, quality: 'best' }));
  tray.setToolTip(APP_NAME);
  tray.on('click', () => openPanel());
  updateTray();
  // frontKey já é registrado junto em registerKobiKeys() (initKobi)
  setInterval(pollMods, 60);
  setInterval(checkReminders, 10000); checkReminders();
  setInterval(checkAlarms, 5000); checkAlarms();
  syncNotifWatcher(); if (!process.env.DW_CAPTURE) syncNotch(); syncMusic();
  setInterval(checkTimers, 1000);
  setInterval(() => { if (pinMode()) applyPinning(); }, 30000);
  if (state.settings.launchAtStartup) setStartup(true);
  save();
  const atLogin = process.argv.includes('--hidden') || (app.getLoginItemSettings().wasOpenedAtLogin);
  // proteção com rosto ao ligar o PC
  { const f = state.settings.faceLock || {}; const st = faceStatus(); if (!process.env.DW_CAPTURE && atLogin && f.on && f.onBoot !== false && st.enrolled >= 3 && st.pin) setTimeout(() => showLock('ligou'), 800); }
  if (process.argv.includes('--tasks')) setTimeout(() => openTasksApp(), 500);
  if (process.env.DW_CAPTURE) { // teste: renderiza uma página escondida e salva a imagem
    const [file, pg, query] = process.env.DW_CAPTURE.split('|');
    const cw = new BrowserWindow({ width: 1180, height: 760, show: false, webPreferences: { preload: PRELOAD, contextIsolation: true, offscreen: true, backgroundThrottling: false } });
    if (/notch\.html/.test(pg)) testWin = cw;
    cw.loadFile(page(pg), { query: Object.fromEntries(new URLSearchParams(query || '')) });
    // gravação de vídeo de teste (só com DW_REC_MAIN: módulo de fora que grava os quadros desta janela escondida)
    if (process.env.DW_REC_MAIN) { try { require(process.env.DW_REC_MAIN)(cw); } catch (e) { console.error('REC', e); } }
    cw.webContents.once('did-finish-load', () => setTimeout(async () => {
      if (process.env.DW_JS) { try { console.log('JS:', JSON.stringify(await cw.webContents.executeJavaScript(process.env.DW_JS))); } catch (e) { console.error(e); } await new Promise((r) => setTimeout(r, 700)); }
      const img = await cw.webContents.capturePage(); fs.writeFileSync(file, img.toPNG()); quitting = true; app.quit();
    }, 1500));
  }
  if (process.argv.includes('--welcome') || (atLogin && state.settings.welcome)) setTimeout(showWelcome, 1500);
  else if (!process.env.DW_CAPTURE && !state.settings.onboarded) openOnboarding();
  else if (!process.env.DW_CAPTURE && (first || !atLogin)) openPanel(first ? 'home' : undefined);
}

app.on('window-all-closed', (e) => { if (!quitting) e.preventDefault(); });
app.on('before-quit', () => { quitting = true; try { antigravity.stop(); } catch { /* */ } try { discordbot.stop(true); } catch { /* */ } try { telegrambot.stop(); } catch { /* */ } try { mobileapp.stop(); } catch { /* */ } if (duck.active && duck.paused) { try { music.send('play'); } catch { /* */ } } if (duck.active && duck.prev > 0) { try { volume.set(duck.prev); } catch { /* */ } } clearTimeout(saveTimer); if (state) writeNow(); });
app.on('will-quit', () => { globalShortcut.unregisterAll(); try { evkeys.close(); } catch { /* */ } try { localstt.stop(); } catch { /* */ } try { searxng.stop(); } catch { /* */ } try { opencomputer.shutdown(); } catch { /* */ } try { deskdive.stopSession(); } catch { /* */ } try { jasevision.stopServer(); } catch { /* */ } try { openmausbot.stop(); } catch { /* */ } try { require('./mcp').closeAll(); } catch { /* */ } if (notifProc) notifProc.kill(); music.stop(); });
