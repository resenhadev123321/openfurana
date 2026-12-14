// Gravador de tela do entalho (parecido com o do Mac): grava a tela toda ou uma área que você escolhe arrastando.
// Aparece para todo mundo. O vídeo vai para Vídeos\Furana.
// A gravação acontece numa janela escondida (src/recorder.html); a escolha da área numa janela transparente (src/recsel.html).
const fs = require('fs'), path = require('path');
const { app, BrowserWindow, ipcMain, screen, desktopCapturer, shell } = require('electron');

const OWNERS = ['hiagorzandonadi@gmail.com'];
let ctx = null, recWin = null, selWin = null, REC = null; // REC = { file, at, mode, display }

const notch = () => { try { const w = ctx.notchWin(); return w && !w.isDestroyed() ? w : null; } catch { return null; } };
const tell = (o) => { const w = notch(); if (w) w.webContents.send('notch', { rec: o }); };
// liberado para todo mundo desde a 4.9.20 ("Gravar a tela"); OWNERS fica só como referência
function can() { return true; }
function dir() { const d = path.join(app.getPath('videos'), 'Furana'); fs.mkdirSync(d, { recursive: true }); return d; }
const p2 = (n) => String(n).padStart(2, '0');
function newFile(ext) {
  const d = new Date(); const base = `Gravação de Tela ${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} às ${p2(d.getHours())}.${p2(d.getMinutes())}.${p2(d.getSeconds())}`;
  let f = path.join(dir(), base + ext), i = 2; while (fs.existsSync(f)) f = path.join(dir(), `${base} (${i++})${ext}`); return f;
}

// janela transparente por cima da tela: arrasta para marcar a área. Devolve { x, y, width, height } (relativo à tela) ou null
function pickArea(display) {
  return new Promise((resolve) => {
    if (selWin && !selWin.isDestroyed()) selWin.close();
    const b = display.bounds;
    selWin = new BrowserWindow({ x: b.x, y: b.y, width: b.width, height: b.height, frame: false, transparent: true, resizable: false, movable: false, skipTaskbar: true, alwaysOnTop: true, fullscreenable: false, hasShadow: false, show: false, enableLargerThanScreen: true, webPreferences: { nodeIntegration: true, contextIsolation: false } });
    selWin.setAlwaysOnTop(true, 'screen-saver'); selWin.setBounds(b);
    let done = false; const fin = (r) => { if (done) return; done = true; ipcMain.removeListener('recsel:done', onDone); try { selWin.close(); } catch { /* */ } selWin = null; resolve(r); };
    const onDone = (e, r) => { if (selWin && e.sender === selWin.webContents) fin(r && r.width >= 16 && r.height >= 16 ? r : null); };
    ipcMain.on('recsel:done', onDone);
    selWin.on('closed', () => fin(null));
    selWin.loadFile(path.join(__dirname, 'src', 'recsel.html'));
    selWin.once('ready-to-show', () => { selWin.show(); selWin.focus(); });
  });
}

async function start(opts) {
  opts = opts || {};
  if (!can()) return { ok: false, error: 'Função ainda não liberada.' };
  if (REC) return { ok: false, error: 'Já está gravando.' };
  const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  let area = opts.area && process.env.KOBI_REC === '1' ? opts.area : null; // testes: área já escolhida
  if (opts.mode === 'area' && !area) { area = await pickArea(display); if (!area) return { ok: false, cancel: true }; await new Promise((r) => setTimeout(r, 200)); } // a tela escura sumir antes de gravar
  const srcs = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } });
  const src = srcs.find((s) => String(s.display_id) === String(display.id)) || srcs[0];
  if (!src) return { ok: false, error: 'Não achei a tela para gravar.' };
  const sf = display.scaleFactor || 1;
  const fps = [24, 30, 60].includes(Number(opts.fps)) ? Number(opts.fps) : 30;
  const res = ['1080', '720', '480'].includes(String(opts.res)) ? Number(opts.res) : 0; // 0 = original
  const cam = opts.cam && typeof opts.cam === 'object' ? { shape: String(opts.cam.shape || 'circle'), pos: String(opts.cam.pos || 'br'), size: String(opts.cam.size || 'm') } : null;
  const cfg = { sourceId: src.id, w: Math.round(display.size.width * sf), h: Math.round(display.size.height * sf), sf, area, mic: !!opts.mic, sys: opts.sys !== false && process.platform === 'win32', fileBase: newFile(''), fps, res, fmt: opts.fmt === 'webm' ? 'webm' : 'mp4', cam };
  REC = { at: 0, mode: area ? 'area' : 'full', display: display.id, hide: !!opts.hideKobi };
  recWin = new BrowserWindow({ show: false, width: 320, height: 200, skipTaskbar: true, webPreferences: { nodeIntegration: true, contextIsolation: false, backgroundThrottling: false, partition: 'kobi-rec' } });
  // sessão só desta janela (não mexe nas permissões do resto do Furana): libera tela e microfone
  recWin.webContents.session.setPermissionRequestHandler((wc, perm, cb) => cb(perm === 'media'));
  recWin.webContents.session.setPermissionCheckHandler((wc, perm) => perm === 'media');
  recWin.on('closed', () => { recWin = null; if (REC) { const r = REC; REC = null; if (r.hide) protect(false); tell({ on: false, error: r.at ? '' : 'A gravação parou.' }); } });
  await recWin.loadFile(path.join(__dirname, 'src', 'recorder.html'));
  const r = await new Promise((resolve) => {
    const t = setTimeout(() => resolve({ ok: false, error: 'A gravação não começou.' }), 15000);
    ipcMain.once('rec:started', (e, x) => { clearTimeout(t); resolve(x); });
    recWin.webContents.send('rec:go', cfg);
  });
  if (!r || !r.ok) { const w = recWin; REC = null; if (w) w.destroy(); return { ok: false, error: (r && r.error) || 'Não consegui gravar.' }; }
  REC.at = Date.now(); REC.file = r.file; REC.paused = false; REC.pausedMs = 0; REC.pauseAt = 0; REC.mic = !!r.mic; REC.muted = false;
  if (REC.hide) protect(true);
  tell({ ...snap(), audio: r.audio || '' });
  return { ok: true, at: REC.at };
}
// estado que o entalho mostra (tempo descontando as pausas, pausa, microfone)
function snap() { return REC && REC.at ? { on: true, at: REC.at, mode: REC.mode, paused: !!REC.paused, pausedMs: REC.pausedMs || 0, pauseAt: REC.pauseAt || 0, mic: !!REC.mic, muted: !!REC.muted } : { on: false }; }
function pause(on) {
  if (!REC || !recWin || !REC.at) return { on: false };
  on = on == null ? !REC.paused : !!on; if (on === REC.paused) return snap();
  if (on) REC.pauseAt = Date.now(); else { REC.pausedMs += Date.now() - REC.pauseAt; REC.pauseAt = 0; }
  REC.paused = on; recWin.webContents.send('rec:pause', on); const s = snap(); tell(s); return s;
}
function mute(on) {
  if (!REC || !recWin || !REC.mic) return snap();
  REC.muted = on == null ? !REC.muted : !!on; recWin.webContents.send('rec:mute', REC.muted); const s = snap(); tell(s); return s;
}
// "esconder o Furana do vídeo": o entalho continua na tela, mas não aparece na gravação
function protect(on) { const w = notch(); try { if (w) w.setContentProtection(!!on); } catch { /* */ } }

// cancel = para e apaga o vídeo (botão ✕ do entalho)
function stop(cancel) {
  if (!REC || !recWin) return Promise.resolve({ ok: false });
  const r = REC;
  return new Promise((resolve) => {
    const t = setTimeout(() => finish({ ok: true, file: r.file }), 8000);
    const finish = (x) => { clearTimeout(t); ipcMain.removeListener('rec:stopped', onStop); REC = null; if (r.hide) protect(false); const w = recWin; recWin = null; if (w && !w.isDestroyed()) w.destroy();
      const file = (x && x.file) || r.file; const ms = Date.now() - r.at - (r.pausedMs || 0) - (r.paused ? Date.now() - r.pauseAt : 0);
      if (cancel) { try { if (file) fs.unlinkSync(file); } catch { /* */ } tell({ on: false, canceled: true }); resolve({ ok: true, canceled: true }); return; }
      tell({ on: false, saved: file && fs.existsSync(file) ? file : '', ms, error: x && x.error ? x.error : '' }); resolve({ ok: !!file, file, ms }); };
    const onStop = (e, x) => finish(x);
    ipcMain.on('rec:stopped', onStop);
    recWin.webContents.send('rec:stop');
  });
}

function list() {
  try {
    const d = dir();
    return fs.readdirSync(d).filter((n) => /\.(mp4|webm)$/i.test(n)).map((n) => { const st = fs.statSync(path.join(d, n)); return { name: n, size: st.size, at: st.mtimeMs }; })
      .sort((a, b) => b.at - a.at).slice(0, 6);
  } catch { return []; }
}
function open(name, folder) {
  const d = dir(); const p = name ? path.join(d, path.basename(String(name))) : '';
  if (folder || !p || !fs.existsSync(p)) { if (p && fs.existsSync(p)) shell.showItemInFolder(p); else shell.openPath(d); return true; }
  shell.openPath(p); return true;
}

function init(c) {
  ctx = c;
  ipcMain.handle('rec:can', () => can());
  ipcMain.handle('rec:start', (e, o) => start(o).catch((err) => { REC = null; return { ok: false, error: String(err && err.message || err) }; }));
  ipcMain.handle('rec:stop', () => stop());
  ipcMain.handle('rec:cancel', () => stop(true));
  ipcMain.handle('rec:pause', (e, on) => pause(on));
  ipcMain.handle('rec:mute', (e, on) => mute(on));
  ipcMain.handle('rec:state', () => snap());
  ipcMain.handle('rec:list', () => list());
  ipcMain.handle('rec:open', (e, name, folder) => open(name, folder));
  app.on('before-quit', () => { if (REC && recWin) { try { recWin.webContents.send('rec:stop'); } catch { /* */ } } });
}

module.exports = { init, start, stop, pause, mute, can, list };
