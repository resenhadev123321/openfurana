// Gaveta do entalho: você arrasta arquivos (ou imagens de qualquer site) para o entalho, eles ficam guardados
// numa pasta do Furana, e depois você arrasta de volta para onde quiser (WhatsApp, pasta, e-mail...).
// Os arquivos são COPIADOS: o original continua onde estava.
const fs = require('fs'), path = require('path');
const { app, nativeImage, shell } = require('electron');

const MAX_BYTES = 200 * 1024 * 1024; // uma imagem/arquivo baixado de site: até 200 MB
const IMG = /\.(png|jpe?g|gif|webp|bmp|ico|avif|heic|svg)$/i;
let DIR = '';
function dir() { if (!DIR) DIR = path.join(app.getPath('userData'), 'gaveta'); fs.mkdirSync(DIR, { recursive: true }); return DIR; }

function safeName(n) {
  let s = String(n || '').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/^\.+/, '').trim().slice(0, 120);
  return s || 'arquivo';
}
// nome livre na gaveta: "foto.png", "foto (2).png"...
function freeName(n) {
  const d = dir(); n = safeName(n); const ext = path.extname(n), base = n.slice(0, n.length - ext.length);
  let out = n, i = 2; while (fs.existsSync(path.join(d, out))) out = `${base} (${i++})${ext}`;
  return out;
}
// só aceita nomes que estão dentro da gaveta (nada de "../")
function inShelf(name) { const p = path.join(dir(), path.basename(String(name || ''))); return p.startsWith(dir()) && fs.existsSync(p) ? p : ''; }

const thumbs = new Map(); // caminho|mtime -> dataURL
async function thumb(p, st) {
  const k = p + '|' + st.mtimeMs; if (thumbs.has(k)) return thumbs.get(k);
  let url = '';
  try {
    if (IMG.test(p) && !/\.svg$/i.test(p) && st.size < 40 * 1024 * 1024) { const im = nativeImage.createFromPath(p); if (!im.isEmpty()) { const s = im.getSize(); url = (s.width > s.height ? im.resize({ width: 160 }) : im.resize({ height: 160 })).toDataURL(); } }
    if (!url) { const ic = await app.getFileIcon(p, { size: 'large' }); if (ic && !ic.isEmpty()) url = ic.toDataURL(); }
  } catch { /* sem miniatura */ }
  thumbs.set(k, url); return url;
}

async function list() {
  const d = dir(); const out = [];
  for (const name of fs.readdirSync(d)) {
    try { const p = path.join(d, name); const st = fs.statSync(p); out.push({ name, size: st.isDirectory() ? 0 : st.size, folder: st.isDirectory(), at: st.mtimeMs, img: IMG.test(name), thumb: await thumb(p, st) }); } catch { /* */ }
  }
  return out.sort((a, b) => b.at - a.at);
}

function touch(p) { try { const t = new Date(); fs.utimesSync(p, t, t); } catch { /* */ } }
function add(paths) {
  let n = 0;
  for (const src of [].concat(paths || []).slice(0, 50)) {
    try {
      if (!src || !fs.existsSync(src)) continue;
      if (path.dirname(path.resolve(src)) === dir()) continue; // já está na gaveta
      const dst = path.join(dir(), freeName(path.basename(src)));
      if (fs.statSync(src).isDirectory()) fs.cpSync(src, dst, { recursive: true }); else fs.copyFileSync(src, dst);
      touch(dst); n++;
    } catch { /* pula esse */ }
  }
  return n;
}
function addBytes(name, bytes) {
  const b = Buffer.from(bytes || []); if (!b.length || b.length > MAX_BYTES) return 0;
  const dst = path.join(dir(), freeName(name || 'imagem.png')); fs.writeFileSync(dst, b); return 1;
}
const EXT = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif', 'image/webp': '.webp', 'image/bmp': '.bmp', 'image/svg+xml': '.svg', 'image/avif': '.avif', 'application/pdf': '.pdf', 'video/mp4': '.mp4', 'audio/mpeg': '.mp3' };
// imagem/arquivo de um site (link http/https ou imagem embutida data:)
async function addUrl(url) {
  url = String(url || '').trim();
  let m = /^data:([\w/+.-]+);base64,(.+)$/s.exec(url);
  if (m) return addBytes('imagem' + (EXT[m[1]] || '.bin'), Buffer.from(m[2], 'base64'));
  if (!/^https?:\/\//i.test(url)) return 0;
  const r = await fetch(url, { signal: AbortSignal.timeout(30000), redirect: 'follow' });
  if (!r.ok) return 0;
  const len = Number(r.headers.get('content-length') || 0); if (len > MAX_BYTES) return 0;
  const type = String(r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (type === 'text/html') return 0; // era um link de página, não um arquivo
  const buf = Buffer.from(await r.arrayBuffer());
  let name = ''; try { name = decodeURIComponent(path.basename(new URL(r.url || url).pathname)); } catch { /* */ }
  const cd = /filename\*?=(?:UTF-8'')?"?([^";]+)/i.exec(r.headers.get('content-disposition') || ''); if (cd) { try { name = decodeURIComponent(cd[1]); } catch { name = cd[1]; } }
  if (!name || !path.extname(name)) name = (name || 'imagem') + (EXT[type] || (type.startsWith('image/') ? '.' + type.slice(6) : '.bin'));
  return addBytes(name, buf);
}
function addText(t) {
  t = String(t || '').trim(); if (!t) return 0;
  const first = t.split('\n')[0].slice(0, 40).trim() || 'texto';
  fs.writeFileSync(path.join(dir(), freeName(first + '.txt')), t, 'utf8'); return 1;
}
function remove(names) {
  let n = 0;
  for (const name of [].concat(names || [])) { const p = inShelf(name); if (p) { try { fs.rmSync(p, { recursive: true, force: true }); n++; } catch { /* */ } } }
  return n;
}
function open(name) { if (!name) return shell.openPath(dir()); const p = inShelf(name); return p ? shell.openPath(p) : ''; }

// arrastar para fora: o sistema leva os arquivos de verdade (o WhatsApp recebe como foto/documento)
let dragIcon = null;
function startDrag(wc, names) {
  const files = [].concat(names || []).map(inShelf).filter(Boolean); if (!files.length) return;
  let icon = null;
  try { if (files.length === 1 && IMG.test(files[0]) && !/\.svg$/i.test(files[0])) { const im = nativeImage.createFromPath(files[0]); if (!im.isEmpty()) icon = im.resize({ width: 64 }); } } catch { /* */ }
  if (!icon) { if (!dragIcon) { try { dragIcon = nativeImage.createFromPath(path.join(__dirname, 'assets', 'icon.png')); if (!dragIcon.isEmpty()) dragIcon = dragIcon.resize({ width: 48 }); } catch { /* */ } } icon = dragIcon; }
  if (!icon || icon.isEmpty()) icon = nativeImage.createFromDataURL('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=');
  wc.startDrag(files.length === 1 ? { file: files[0], icon } : { file: files[0], files, icon });
}

// YouTube: baixa o vídeo (MP4) ou só a música (M4A) para a gaveta usando o yt-dlp (programa gratuito).
// Ele é baixado sozinho na primeira vez, do GitHub oficial do yt-dlp, para a pasta do Furana. Sem ffmpeg:
// vídeo = melhor MP4 que já vem com som; música = melhor áudio M4A.
const YTDLP = { win32: 'yt-dlp.exe', darwin: 'yt-dlp_macos', linux: 'yt-dlp_linux' }[process.platform] || 'yt-dlp_linux';
function ytdlpPath() { return path.join(app.getPath('userData'), 'bin', YTDLP); }
async function ensureYtdlp(onProg) {
  const p = ytdlpPath(); if (fs.existsSync(p) && fs.statSync(p).size > 1e6) return p;
  fs.mkdirSync(path.dirname(p), { recursive: true }); onProg && onProg({ step: 'prep' });
  const r = await fetch('https://github.com/yt-dlp/yt-dlp/releases/latest/download/' + YTDLP, { redirect: 'follow', signal: AbortSignal.timeout(120000) });
  if (!r.ok) throw new Error('baixar yt-dlp: ' + r.status);
  const tmp = p + '.part'; fs.writeFileSync(tmp, Buffer.from(await r.arrayBuffer())); fs.renameSync(tmp, p);
  if (process.platform !== 'win32') fs.chmodSync(p, 0o755);
  return p;
}
// ffmpeg: junta o vídeo e o som (o YouTube manda separados). Baixado só na primeira vez que você baixa um vídeo.
const FFM = {
  win32: { url: 'https://github.com/yt-dlp/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip', file: 'ffmpeg.zip', exe: 'ffmpeg.exe' },
  darwin: { url: 'https://evermeet.cx/ffmpeg/getrelease/zip', file: 'ffmpeg.zip', exe: 'ffmpeg' },
  linux: { url: 'https://github.com/yt-dlp/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-linux64-gpl.tar.xz', file: 'ffmpeg.tar.xz', exe: 'ffmpeg' },
}[process.platform];
function findFile(d, name) { for (const n of fs.readdirSync(d)) { const p = path.join(d, n); const st = fs.statSync(p); if (st.isDirectory()) { const r = findFile(p, name); if (r) return r; } else if (n === name) return p; } return ''; }
async function ensureFfmpeg(onProg) {
  if (!FFM) return '';
  const bin = path.dirname(ytdlpPath()); const out = path.join(bin, FFM.exe);
  if (fs.existsSync(out) && fs.statSync(out).size > 1e6) return out;
  fs.mkdirSync(bin, { recursive: true }); onProg && onProg({ step: 'ffmpeg' });
  const r = await fetch(FFM.url, { redirect: 'follow', signal: AbortSignal.timeout(10 * 60000) });
  if (!r.ok) throw new Error('baixar ffmpeg: ' + r.status);
  const arc = path.join(bin, FFM.file); fs.writeFileSync(arc, Buffer.from(await r.arrayBuffer()));
  const tmp = path.join(bin, 'ffmpeg-tmp'); fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp);
  const { execFileSync } = require('child_process');
  if (process.platform === 'darwin') execFileSync('unzip', ['-o', '-q', arc, '-d', tmp]);
  else execFileSync('tar', [process.platform === 'linux' ? '-xJf' : '-xf', arc, '-C', tmp], { windowsHide: true });
  const f = findFile(tmp, FFM.exe); if (!f) throw new Error('ffmpeg não encontrado no pacote');
  fs.copyFileSync(f, out); if (process.platform !== 'win32') fs.chmodSync(out, 0o755);
  fs.rmSync(tmp, { recursive: true, force: true }); fs.rmSync(arc, { force: true });
  return out;
}
let ytBusy = null;
// Instagram não deixa baixar sem login: a pessoa entra na conta dela uma vez numa janela do Furana
// (sessão própria "persist:kobi-ig", a senha fica só com o Instagram) e o yt-dlp usa esses cookies.
const IG_PART = 'persist:kobi-ig';
const igSes = () => require('electron').session.fromPartition(IG_PART);
async function igLogged() { try { return (await igSes().cookies.get({ name: 'sessionid' })).some((c) => /instagram\.com$/.test(c.domain.replace(/^\./, ''))); } catch { return false; } }
async function igCookieFile() {
  const cs = (await igSes().cookies.get({})).filter((c) => /(^|\.)instagram\.com$/.test(c.domain.replace(/^\./, '')));
  if (!cs.some((c) => c.name === 'sessionid')) return '';
  const L = ['# Netscape HTTP Cookie File'];
  for (const c of cs) { const d = c.domain.startsWith('.') ? c.domain : '.' + c.domain; L.push([d, 'TRUE', c.path || '/', c.secure ? 'TRUE' : 'FALSE', Math.round(c.expirationDate || (Date.now() / 1000 + 86400 * 30)), c.name, c.value].join('\t')); }
  const f = path.join(require('os').tmpdir(), 'kobi-ig-' + process.pid + '-' + Date.now() + '.txt');
  fs.writeFileSync(f, L.join('\n') + '\n', { mode: 0o600 }); return f;
}
let igWin = null;
function igLogin() {
  const { BrowserWindow } = require('electron');
  if (igWin && !igWin.isDestroyed()) { igWin.focus(); return Promise.resolve(false); }
  return new Promise((res) => {
    igWin = new BrowserWindow({ width: 460, height: 720, title: 'Conectar o Instagram ao Furana', autoHideMenuBar: true, webPreferences: { partition: IG_PART, sandbox: true, contextIsolation: true } });
    igWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    let done = false; const fim = (ok) => { if (done) return; done = true; clearInterval(t); try { if (!igWin.isDestroyed()) igWin.close(); } catch { /* */ } igWin = null; res(ok); };
    const t = setInterval(async () => { if (await igLogged()) fim(true); }, 1500);
    igWin.on('closed', async () => fim(await igLogged()));
    igWin.loadURL('https://www.instagram.com/accounts/login/');
  });
}
// id = código de 11 letras do YouTube, ou "ig:<código>" de um Reels/post do Instagram
const IG_CODE = /^ig:([\w-]{5,40})$/;
async function youtube(id, kind, onProg) {
  const s = String(id || ''); const ig = IG_CODE.exec(s);
  if (!ig && !/^[\w-]{11}$/.test(s)) return { ok: false, error: 'id' };
  if (ytBusy) return { ok: false, error: 'busy' };
  const ck = ig ? await igCookieFile() : '';
  if (ig && !ck) return { ok: false, error: 'iglogin' };
  const bin = await ensureYtdlp(onProg);
  // vídeo: H.264 + AAC até 1080p, juntado em MP4 (abre no WhatsApp e em qualquer PC). Música: M4A (não precisa juntar)
  // Instagram: sempre com o ffmpeg (alguns posts não têm o áudio separado, então tira o som do vídeo)
  const ff = kind === 'audio' && !ig ? '' : await ensureFfmpeg(onProg);
  const vid = ff ? ['-f', 'bv*+ba/b', '-S', 'vcodec:h264,res:1080,acodec:m4a', '--merge-output-format', 'mp4', '--ffmpeg-location', ff] : ['-f', 'best[vcodec!=none][acodec!=none]'];
  const aud = ig ? ['-f', 'ba[ext=m4a]/ba/b', '-x', '--audio-format', 'm4a', '--ffmpeg-location', ff] : ['-f', 'bestaudio[ext=m4a]/bestaudio'];
  const fmtArgs = kind === 'audio' ? aud : vid;
  onProg && onProg({ step: 'start' });
  const link = ig ? 'https://www.instagram.com/p/' + ig[1] + '/' : 'https://www.youtube.com/watch?v=' + s;
  const out0 = ig ? 'Instagram %(uploader|)s %(id)s.%(ext)s' : '%(title).90B.%(ext)s';
  const args = ['--no-playlist', '--newline', '--progress', '--no-mtime', ...fmtArgs, ...(ck ? ['--cookies', ck] : []), '-P', dir(), '-o', out0, '--windows-filenames', '--print', 'after_move:filepath', link];
  return new Promise((res) => {
    const { spawn } = require('child_process');
    const ch = spawn(bin, args, { windowsHide: true }); ytBusy = ch; let out = '', err = '';
    const onLine = (l) => { const m = /\[download\]\s+([\d.]+)%/.exec(l); if (m) onProg && onProg({ step: 'down', pct: Number(m[1]) }); else if (l.trim() && !l.startsWith('[')) out = l.trim(); };
    let buf = ''; ch.stdout.on('data', (d) => { buf += d; const L = buf.split(/\r?\n/); buf = L.pop(); L.forEach(onLine); });
    let ebuf = ''; ch.stderr.on('data', (d) => { err += d; ebuf += d; const L = ebuf.split(/\r?\n/); ebuf = L.pop(); L.forEach((l) => { const m = /\[download\]\s+([\d.]+)%/.exec(l); if (m) onProg && onProg({ step: 'down', pct: Number(m[1]) }); }); });
    const t = setTimeout(() => { try { ch.kill(); } catch { /* */ } }, 15 * 60000);
    ch.on('error', (e) => { clearTimeout(t); ytBusy = null; res({ ok: false, error: e.message }); });
    ch.on('close', (code) => {
      clearTimeout(t); ytBusy = null; if (ck) { try { fs.unlinkSync(ck); } catch { /* */ } }
      if (buf) onLine(buf); const f = out && fs.existsSync(out) ? out : ''; if (f) touch(f);
      if (code === 0 && f) return res({ ok: true, name: path.basename(f) });
      if (ig && /login|cookies|rate-limit|not granting/i.test(err)) return res({ ok: false, error: 'iglogin' }); // login venceu: conecta de novo
      res({ ok: false, error: (err.split('\n').filter(Boolean).pop() || 'erro ' + code).slice(0, 200) });
    });
  });
}
function youtubeCancel() { if (ytBusy) { try { ytBusy.kill(); } catch { /* */ } } }

module.exports = { dir, list, add, addBytes, addUrl, addText, remove, open, startDrag, youtube, youtubeCancel, igLogin, igLogged };
