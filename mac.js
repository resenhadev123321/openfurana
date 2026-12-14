// Coisas específicas do macOS (o resto do Furana é igual no Windows e no Mac).
const { execFile, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const IS_MAC = process.platform === 'darwin';

function osa(script, timeout = 5000) {
  return new Promise((res) => execFile('osascript', ['-e', script], { timeout }, (e, out) => res(e ? null : String(out || '').trim())));
}
const q = (s) => String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"');

/* ---------- música (Spotify pelo AppleScript) ---------- */
let musicT = null;
async function musicPoll(cb) {
  const r = await osa(`if application "Spotify" is running then
  tell application "Spotify"
    if player state is stopped then return "STOP"
    set t to current track
    return (name of t) & "||" & (artist of t) & "||" & (album of t) & "||" & (artwork url of t) & "||" & ((duration of t) / 1000) & "||" & (player position) & "||" & (player state as string) & "||" & (id of t)
  end tell
else
  return ""
end if`);
  if (!r || r === 'STOP') { cb({ ok: false }); return; }
  const [title, artist, album, art, dur, pos, st, id] = r.split('||');
  const num = (x) => Number(String(x).replace(',', '.')) || 0;
  cb({ ok: true, app: 'Spotify', title, artist, album, artMac: art, status: st === 'playing' ? 4 : 5, pos: num(pos), dur: num(dur), upd: Date.now(), key: `${title}|${artist}`, id });
}
function musicStart(cb) { if (musicT) return; musicPoll(cb); musicT = setInterval(() => musicPoll(cb), 1500); }
function musicStop() { clearInterval(musicT); musicT = null; }
function musicSend(cmd) {
  const m = { toggle: 'playpause', play: 'play', pause: 'pause', next: 'next track', prev: 'previous track' }[String(cmd).trim()];
  if (m) osa(`tell application "Spotify" to ${m}`);
}
function spotifyPlayUri(uri) { return osa(`tell application "Spotify"
  activate
  delay 0.4
  play track "${q(uri)}"
end tell`, 15000).then((r) => r !== null); }
function spotifyHide() { osa('tell application "System Events" to set visible of process "Spotify" to false'); }
function spotifyBg() { spawn('open', ['-g', '-j', '-a', 'Spotify'], { detached: true, stdio: 'ignore' }).unref(); }

/* ---------- volume do sistema ---------- */
async function volGet() { const r = await osa('output volume of (get volume settings)'); const n = Number(r); return Number.isFinite(n) ? n : -1; }
async function volSet(p) { const v = Math.max(0, Math.min(100, Math.round(Number(p) || 0))); await osa(`set volume output volume ${v}` + (v > 0 ? ' without output muted' : '')); return volGet(); }
async function volStep(d) { const v = await volGet(); if (v >= 0) return volSet(v + d); return -1; }
async function muteToggle() { const m = await osa('output muted of (get volume settings)'); await osa(`set volume output muted ${m === 'true' ? 'false' : 'true'}`); }

/* ---------- apps ---------- */
const MAC_APPS = { calculadora: 'Calculator', 'bloco de notas': 'TextEdit', notepad: 'TextEdit', explorador: 'Finder', arquivos: 'Finder', finder: 'Finder', configuracoes: 'System Settings', 'ajustes': 'System Settings', paint: 'Preview', 'gerenciador de tarefas': 'Activity Monitor', 'monitor de atividade': 'Activity Monitor', spotify: 'Spotify', terminal: 'Terminal', safari: 'Safari', chrome: 'Google Chrome', 'google chrome': 'Google Chrome', whatsapp: 'WhatsApp', notas: 'Notes', calendario: 'Calendar', mensagens: 'Messages', musica: 'Music', fotos: 'Photos', mail: 'Mail' };
function findApp(name) {
  const n = String(name || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (MAC_APPS[n]) return MAC_APPS[n];
  for (const dir of ['/Applications', '/System/Applications', '/System/Applications/Utilities', path.join(os.homedir(), 'Applications')]) {
    try {
      const hit = fs.readdirSync(dir).filter((f) => f.endsWith('.app')).find((f) => f.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\.app$/, '').includes(n));
      if (hit) return path.join(dir, hit);
    } catch { /* */ }
  }
  return null;
}
function openApp(name) { return new Promise((res) => { const a = findApp(name); if (!a) return res(null); execFile('open', a.startsWith('/') ? [a] : ['-a', a], (e) => res(e ? null : path.basename(a).replace(/\.app$/, ''))); }); }
function quitApp(name) { const a = findApp(name) || name; const n = path.basename(a).replace(/\.app$/, ''); return osa(`tell application "${q(n)}" to quit`).then((r) => r !== null); }
const emptyTrash = () => osa('tell application "Finder" to empty trash');
const lock = () => { spawn('pmset', ['displaysleepnow'], { detached: true, stdio: 'ignore' }).unref(); };
const power = (what) => osa(`tell application "System Events" to ${{ off: 'shut down', restart: 'restart', sleep: 'sleep' }[what]}`);

/* ---------- Claude Code ---------- */
// aberto pelo Dock o app não tem o PATH do Terminal: pergunta ao zsh de login+interativo (lê .zprofile e .zshrc) e, se não vier, procura nas pastas de costume
function whichClaude() {
  try { const p = require('child_process').execFileSync('/bin/zsh', ['-ilc', 'command -v claude'], { encoding: 'utf8', timeout: 8000 }).split('\n').map((s) => s.trim()).filter((s) => s.startsWith('/')).pop(); if (p) return p; } catch { /* */ }
  const H = os.homedir(); const L = ['/opt/homebrew/bin/claude', '/usr/local/bin/claude', path.join(H, '.local', 'bin', 'claude'), path.join(H, '.claude', 'local', 'claude'), path.join(H, '.npm-global', 'bin', 'claude')];
  try { const nv = path.join(H, '.nvm', 'versions', 'node'); fs.readdirSync(nv).sort().reverse().forEach((v) => L.push(path.join(nv, v, 'bin', 'claude'))); } catch { /* */ }
  return L.find((f) => { try { return fs.statSync(f).isFile(); } catch { return false; } }) || '';
}
function claudeVisible(file, dir) { return osa(`tell application "Terminal"
  activate
  do script "cd " & quoted form of "${q(dir)}" & " && claude \\"$(cat " & quoted form of "${q(file)}" & ")\\""
end tell`); }
function claudeHidden(file, dir) { return spawn('/bin/zsh', ['-ilc', `claude -p "$(cat '${file.replace(/'/g, "'\\''")}')" --permission-mode acceptEdits`], { cwd: dir }); }

let sayProc = null;
let sayStopped = false;
function say(text, rate, voice) {
  // voz em português (Luciana); se ela não existir no Mac, usa a voz padrão do sistema
  return new Promise((res) => {
    sayStop(); sayStopped = false;
    const run = (v) => {
      const args = (v ? ['-v', v] : []).concat(['-r', String(Math.round(175 * (rate || 1))), String(text || '')]);
      const me = spawn('say', args); sayProc = me;
      me.on('exit', (code) => { if (sayProc === me) sayProc = null; if (code && v && !sayStopped) run(''); else res(); });
      me.on('error', () => res());
    };
    run(voice === undefined ? 'Luciana' : voice);
  });
}
/* ---------- "segurar para falar" no Mac: saber se uma tecla / o botão do mouse ainda está apertado ----------
   CoreGraphics (CGEventSourceKeyState / CGEventSourceButtonState) pelo koffi. Se o macOS não deixar ler
   (sem permissão), quem chama percebe e volta para o modo "fala até parar". */
let CG = null;
function cg() {
  if (CG !== null) return CG; CG = false;
  if (!IS_MAC) return CG;
  try {
    const koffi = require('koffi'); const lib = koffi.load('/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics');
    CG = { key: lib.func('bool CGEventSourceKeyState(int32 state, uint16 key)'), btn: lib.func('bool CGEventSourceButtonState(int32 state, uint32 button)') };
  } catch { CG = false; }
  return CG;
}
// teclas do atalho (como no Electron: "Ctrl+Alt+Space", "PageDown"…) → códigos de tecla do Mac
const MK = { ctrl: 59, control: 59, alt: 58, option: 58, shift: 56, cmd: 55, command: 55, super: 55, meta: 55, commandorcontrol: 55, cmdorctrl: 55, space: 49, enter: 36, return: 36, tab: 48, backspace: 51, delete: 117, escape: 53, home: 115, end: 119, pageup: 116, pagedown: 121, up: 126, down: 125, left: 123, right: 124,
  f1: 122, f2: 120, f3: 99, f4: 118, f5: 96, f6: 97, f7: 98, f8: 100, f9: 101, f10: 109, f11: 103, f12: 111,
  a: 0, s: 1, d: 2, f: 3, h: 4, g: 5, z: 6, x: 7, c: 8, v: 9, b: 11, q: 12, w: 13, e: 14, r: 15, y: 16, t: 17, 1: 18, 2: 19, 3: 20, 4: 21, 6: 22, 5: 23, 9: 25, 7: 26, 8: 28, 0: 29, o: 31, u: 32, i: 34, p: 35, l: 37, j: 38, k: 40, n: 45, m: 46 };
const keysOf = (acc) => String(acc || '').split('+').map((k) => MK[k.trim().toLowerCase()]).filter((x) => x !== undefined);
function holdable() { return !!cg(); }
function keysDown(acc) { const c = cg(); if (!c) return false; const ks = keysOf(acc); if (!ks.length) return false; try { return ks.every((k) => c.key(0, k) || c.key(1, k)); } catch { return false; } }
function mouseDown() { const c = cg(); if (!c) return false; try { return c.btn(0, 0) || c.btn(1, 0); } catch { return false; } }
// vozes instaladas no Mac ("say -v ?"): português primeiro
function voices() {
  return new Promise((res) => execFile('say', ['-v', '?'], { timeout: 6000 }, (e, out) => {
    if (e) return res([]);
    const L = String(out || '').split('\n').map((l) => l.match(/^(.+?)\s{2,}([a-z]{2}[_-][A-Z]{2})\s/)).filter(Boolean).map((m) => ({ name: m[1].trim(), lang: m[2].replace('_', '-') }));
    res(L.filter((v) => /^pt/i.test(v.lang)).concat(L.filter((v) => !/^pt/i.test(v.lang))));
  }));
}
function sayStop() { sayStopped = true; if (sayProc) { try { sayProc.kill(); } catch { /* */ } sayProc = null; } }
module.exports = { holdable, keysDown, mouseDown, voices, spotifyPlayUri, spotifyHide, say, sayStop, IS_MAC, osa, musicStart, musicStop, musicSend, spotifyBg, volGet, volSet, volStep, muteToggle, findApp, openApp, quitApp, emptyTrash, lock, power, whichClaude, claudeVisible, claudeHidden };
