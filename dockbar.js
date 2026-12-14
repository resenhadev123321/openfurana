// Menu "Barra" do Furana: a barra flutuante (dock) é um app à parte e opcional.
// Aqui o Furana baixa, instala, liga/desliga, remove e muda as opções dela
// (escrevendo no config.json da barra, que aplica na hora).
const { net, BrowserWindow, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn, execFile } = require('child_process');

const WIN = process.platform === 'win32';
const LOCAL = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
const ROAM = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
const DIR = path.join(LOCAL, 'Programs', 'vitra-dock');
const EXE = path.join(DIR, 'Vitra Dock.exe');
const UNINST = path.join(DIR, 'Uninstall Vitra Dock.exe');
const CFG = path.join(ROAM, 'Vitra Dock', 'config.json');
const URL = process.env.KOBI_DOCKBAR_URL || 'https://github.com/hiagorzandonadi/kobi/releases/download/barra-v1/VitraDock-Setup.exe';

const readCfg = () => { const s = fs.readFileSync(CFG, 'utf8'); return JSON.parse(s.charCodeAt(0) === 0xFEFF ? s.slice(1) : s); };
let job = null; // { step: 'baixando'|'instalando'|'removendo', pct }

function send(sender, data) {
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send('dockbar', data);
}
function running() {
  return new Promise((resolve) => {
    if (!WIN) return resolve(false);
    execFile('tasklist', ['/FI', 'IMAGENAME eq Vitra Dock.exe', '/FO', 'CSV', '/NH'], { windowsHide: true }, (err, out) => resolve(/Vitra Dock\.exe/i.test(out || '')));
  });
}
async function status() {
  const installed = WIN && fs.existsSync(EXE);
  let cfg = null;
  try { cfg = readCfg(); } catch (e) { /* ainda não abriu */ }
  if (cfg) delete cfg.pinned; // a lista de apps é grande e fica nas opções completas
  return { windows: WIN, installed, running: installed ? await running() : false, cfg, job, ramGB: pcRamGB(), ramRecGB: RAM_REC_GB };
}
function start(extra) {
  if (!fs.existsSync(EXE)) return false;
  spawn(EXE, extra || [], { detached: true, stdio: 'ignore' }).unref();
  return true;
}
function waitExit(ms) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const tick = async () => { if (!(await running()) || Date.now() - t0 > ms) resolve(); else setTimeout(tick, 400); };
    tick();
  });
}
async function stop(noStartup) {
  if (!(await running())) return true;
  start(noStartup ? ['--quit', '--no-startup'] : ['--quit']);
  await waitExit(8000);
  return true;
}
// muda opções da barra: junta com o que já tem e grava (a barra vê e aplica)
function setCfg(patch) {
  let cur = {};
  try { cur = readCfg(); } catch (e) { /* novo */ }
  const next = Object.assign({}, cur, patch);
  if (patch.pills) next.pills = Object.assign({}, cur.pills || {}, patch.pills);
  fs.mkdirSync(path.dirname(CFG), { recursive: true });
  fs.writeFileSync(CFG, JSON.stringify(next, null, 1));
  return true;
}

async function download(dest) {
  if (/^[a-z]:\\/i.test(URL) || URL.startsWith('\\\\')) { fs.copyFileSync(URL, dest); return; } // teste local
  const r = await net.fetch(URL);
  if (!r.ok) throw new Error('download ' + r.status);
  const total = Number(r.headers.get('content-length')) || 0;
  const out = fs.createWriteStream(dest);
  const reader = r.body.getReader();
  let got = 0, lastPct = -1;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    out.write(Buffer.from(value));
    got += value.length;
    const pct = total ? Math.floor((got / total) * 100) : 0;
    if (pct !== lastPct) { lastPct = pct; job.pct = pct; send(null, { job }); }
  }
  await new Promise((res, rej) => { out.end(); out.on('finish', res); out.on('error', rej); });
  if (total && got < total) throw new Error('download incompleto');
}
// aviso antes de ativar: a barra é opcional e gasta memória
const RAM_REC_GB = 8; // recomendado para Windows + navegador + Furana + barra rodarem liso
const pcRamGB = () => Math.round(os.totalmem() / 1073741824);
async function confirmRam(win) {
  const gb = pcRamGB();
  const r = await dialog.showMessageBox(win || undefined, {
    type: 'warning',
    title: 'Ativar a barra flutuante',
    message: 'Atenção: para ativar, a barra consome cerca de 250 MB a mais de memória RAM.',
    detail: `Memória recomendada: ${RAM_REC_GB} GB de RAM. Seu PC tem ${gb} GB` + (gb < RAM_REC_GB ? ' — vai funcionar, mas pode ficar mais lento.' : ' ✓') +
      '\n\nEla troca a barra do Windows pelo dock de vidro e abre junto com o PC. Dá para desligar ou remover quando quiser, aqui no menu Barra.\n\nSe você deseja ativar mesmo assim, clique em Sim.',
    buttons: ['Sim, ativar', 'Não'],
    defaultId: 0, cancelId: 1, noLink: true,
  });
  return r.response === 0;
}
async function install(win) {
  if (!WIN) return { ok: false, error: 'A barra é só para Windows' };
  if (job) return { ok: false, error: 'Já estou fazendo isso' };
  if (!(await confirmRam(win))) return { ok: false, canceled: true };
  const tmp = path.join(os.tmpdir(), 'kobi-barra-setup.exe');
  try {
    job = { step: 'baixando', pct: 0 }; send(null, { job });
    await download(tmp);
    job = { step: 'instalando', pct: 100 }; send(null, { job });
    await new Promise((resolve, reject) => {
      const p = spawn(tmp, ['/S'], { windowsHide: true });
      p.on('exit', resolve); p.on('error', reject);
    });
    for (let i = 0; i < 30 && !fs.existsSync(EXE); i++) await new Promise((r) => setTimeout(r, 500));
    if (!fs.existsSync(EXE)) throw new Error('não instalou');
    start();
    job = null; send(null, { job: null, done: 'instalado' });
    return { ok: true };
  } catch (e) {
    job = null; send(null, { job: null, error: e.message });
    return { ok: false, error: e.message };
  } finally { try { fs.unlinkSync(tmp); } catch (e) { /* */ } }
}
async function uninstall() {
  if (job) return { ok: false };
  job = { step: 'removendo', pct: 0 }; send(null, { job });
  try {
    await stop(true);
    if (fs.existsSync(UNINST)) await new Promise((resolve) => { const p = spawn(UNINST, ['/S'], { windowsHide: true }); p.on('exit', resolve); p.on('error', resolve); });
    for (let i = 0; i < 20 && fs.existsSync(EXE); i++) await new Promise((r) => setTimeout(r, 500));
    return { ok: !fs.existsSync(EXE) };
  } finally { job = null; send(null, { job: null, done: 'removido' }); }
}

// ---- apps fixados da barra (o menu fica todo dentro do Furana) ----
const { app: eApp, nativeImage, shell } = require('electron');
const UWP = path.join(ROAM, 'Vitra Dock', 'uwp-logos.json');
const uid = () => Math.random().toString(36).slice(2, 10);
const baseName = (p) => (p || '').split(/[\\/]/).pop().toLowerCase();
async function iconOf(it) {
  try {
    if (it.type === 'app' && it.aumid) {
      let logos = {}; try { logos = JSON.parse(fs.readFileSync(UWP, 'utf8')); } catch (e) { /* */ }
      const f = logos[it.aumid]; if (f && fs.existsSync(f)) { const im = nativeImage.createFromPath(f); if (!im.isEmpty()) return im.resize({ width: 48, height: 48 }).toDataURL(); }
      return '';
    }
    const p = (it.icon || it.target || '').replace(/,-?\d+$/, '');
    if (!p || /^https?:/i.test(p) || !fs.existsSync(p)) return '';
    const im = await eApp.getFileIcon(p, { size: 'large' });
    return im.isEmpty() ? '' : im.toDataURL();
  } catch (e) { return ''; }
}
async function pins() {
  let c = {}; try { c = readCfg(); } catch (e) { /* */ }
  const list = Array.isArray(c.pinned) ? c.pinned : [];
  const out = [];
  for (const it of list) out.push({ id: it.id, name: it.name, type: it.type, emoji: it.emoji || '', bg: it.bg || '', icon: await iconOf(it) });
  return out;
}
function savePins(fn) {
  let c = {}; try { c = readCfg(); } catch (e) { /* */ }
  c.pinned = fn(Array.isArray(c.pinned) ? c.pinned : []);
  fs.writeFileSync(CFG, JSON.stringify(c, null, 1));
}
function itemFromPath(p) {
  const name = path.basename(p).replace(/\.(lnk|exe|url|bat)$/i, '');
  if (/\.lnk$/i.test(p)) {
    let s = {}; try { s = shell.readShortcutLink(p); } catch (e) { /* */ }
    const m = /--app-id=([a-z]+)/.exec(s.args || '');
    const exe = s.target ? baseName(s.target) : '';
    return { id: uid(), name, type: 'lnk', target: p, exe: m ? '' : exe, aumid: m ? 'Chrome._crx_' + m[1] : (exe === 'chrome.exe' ? 'Chrome' : ''), icon: s.icon && fs.existsSync(s.icon) ? s.icon : (s.target || '') };
  }
  if (/\.exe$/i.test(p)) return { id: uid(), name, type: 'exe', target: p, exe: baseName(p), aumid: '', icon: p };
  return { id: uid(), name, type: 'lnk', target: p, exe: '', aumid: '', icon: p };
}
async function pinCmd(cmd, arg, win) {
  if (cmd === 'pins') return pins();
  if (cmd === 'pin-move') { savePins((l) => { const i = l.findIndex((x) => x.id === arg.id), j = i + arg.d; if (i >= 0 && j >= 0 && j < l.length) l.splice(j, 0, l.splice(i, 1)[0]); return l; }); return pins(); }
  if (cmd === 'pin-del') { savePins((l) => l.filter((x) => x.id !== arg)); return pins(); }
  if (cmd === 'pin-file') {
    const r = await dialog.showOpenDialog(win || undefined, { title: 'Escolha um programa ou atalho', filters: [{ name: 'Programas e atalhos', extensions: ['exe', 'lnk', 'url', 'bat'] }, { name: 'Todos', extensions: ['*'] }], properties: ['openFile'] });
    if (r.canceled || !r.filePaths[0]) return null;
    const it = itemFromPath(r.filePaths[0]);
    savePins((l) => l.concat(it)); return pins();
  }
  if (cmd === 'pin-url') {
    let url = String(arg.url || '').trim(); if (!url) return null;
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    let host = ''; try { host = new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return null; }
    const name = String(arg.name || '').trim() || host.split('.')[0].replace(/^./, (x) => x.toUpperCase());
    savePins((l) => l.concat({ id: uid(), name, type: 'url', target: url, matchTitle: name.toLowerCase(), exe: '', emoji: '🌐', bg: 'linear-gradient(135deg,#3a7bd5,#00d2ff)', icon: '' }));
    return pins();
  }
  return null;
}

// ---- pedidos da barra (painel da esquerda: adicionar / concluir tarefa) ----
// A barra grava "kobi-cmd-*.json" na pasta dela; o Furana lê, aplica com as próprias regras e apaga.
// Só estes tipos são aceitos (nada além de tarefas e lembretes).
const CMD_OK = new Set(['task.add', 'task.toggle', 'task.remove', 'reminder.complete', 'reminder.add']);
function watchCmds(apply, dataFile) {
  if (!WIN || typeof apply !== 'function') return;
  const dir = path.dirname(CFG);
  const mine = String(dataFile || '').toLowerCase();
  // avisa a barra que este Furana está ouvindo (e de qual arquivo de dados ele cuida)
  const beat = () => { try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'kobi-listen-' + process.pid + '.json'), JSON.stringify({ dataFile, t: Date.now() })); } catch (e) { /* */ } };
  beat(); setInterval(beat, 10000);
  process.on('exit', () => { try { fs.unlinkSync(path.join(dir, 'kobi-listen-' + process.pid + '.json')); } catch (e) { /* */ } });
  const run = () => {
    let files = [];
    try { files = fs.readdirSync(dir).filter((f) => /^kobi-cmd-\d+-\w+\.json$/.test(f)).sort(); } catch (e) { return; }
    for (const f of files) {
      const p = path.join(dir, f);
      try {
        const j = JSON.parse(fs.readFileSync(p, 'utf8'));
        const to = String((Array.isArray(j) ? (j[0] || {}).to : j.to) || '').toLowerCase();
        if (!to || to !== mine) continue; // pedido para outro Furana (ex.: o de teste): deixa
        fs.unlinkSync(p);
        for (const c of (Array.isArray(j) ? j : [j]).slice(0, 20)) {
          if (!c || !CMD_OK.has(c.type)) continue;
          const arg = {};
          if (c.type === 'task.add') arg.text = String(c.text || '').slice(0, 300);
          else if (c.type === 'reminder.add') { arg.text = String(c.text || '').slice(0, 300); arg.when = String(c.when || ''); }
          else arg.id = String(c.id || '');
          apply(c.type, arg);
        }
      } catch (e) { try { if (Date.now() - fs.statSync(p).mtimeMs > 10000) fs.unlinkSync(p); } catch (e2) { /* */ } }
    }
  };
  try { fs.mkdirSync(dir, { recursive: true }); fs.watch(dir, (ev, f) => { if (f && /^kobi-cmd-/.test(f)) setTimeout(run, 80); }); } catch (e) { /* */ }
  setInterval(run, 5000); // garantia
  run();
}

function setup(ipcMain, opts) {
  try { watchCmds(opts && opts.apply, opts && opts.dataFile); } catch (e) { /* */ }
  ipcMain.handle('dockbar', async (e, cmd, arg) => {
    try {
      switch (cmd) {
        case 'status': return await status();
        case 'install': return await install(BrowserWindow.fromWebContents(e.sender));
        // religar depois de desligada também mostra o aviso da memória
        // ligar/desligar vale também para quando o PC ligar
        case 'start': if (!(await confirmRam(BrowserWindow.fromWebContents(e.sender)))) return false; setCfg({ startWithWindows: true }); return start();
        case 'stop': setCfg({ startWithWindows: false }); await new Promise((r) => setTimeout(r, 400)); return await stop(true);
        case 'settings': return start(['--settings']);
        case 'set': return setCfg(arg || {});
        case 'uninstall': return await uninstall();
        case 'pins': case 'pin-move': case 'pin-del': case 'pin-file': case 'pin-url': return await pinCmd(cmd, arg, BrowserWindow.fromWebContents(e.sender));
      }
    } catch (err) { return { ok: false, error: err.message }; }
    return null;
  });
}
module.exports = { setup };
