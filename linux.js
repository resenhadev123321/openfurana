// Coisas específicas do Linux (o resto do Furana é igual ao Windows e ao Mac).
// Usa ferramentas que vêm na maioria das distribuições: playerctl (música, MPRIS), pactl/amixer (volume),
// xdg-open (abrir), loginctl (bloquear). Se uma delas faltar, o recurso só fica quietinho (nada quebra).
const { execFile, spawn } = require('child_process');
const fs = require('fs');

const IS_LINUX = process.platform === 'linux';
const run = (cmd, args, timeout = 4000) => new Promise((res) => { try { execFile(cmd, args, { timeout }, (e, out) => res(e ? null : String(out || '').trim())); } catch { res(null); } });

/* ---------- música: qualquer player que fale MPRIS (Spotify, VLC, navegador…) ---------- */
let musicT = null;
async function musicPoll(cb) {
  const r = await run('playerctl', ['metadata', '--format', '{{status}}||{{title}}||{{artist}}||{{album}}||{{mpris:artUrl}}||{{mpris:length}}||{{position}}||{{playerName}}']);
  if (!r) { cb({ ok: false }); return; }
  const [st, title, artist, album, art, len, pos, player] = r.split('||');
  if (!title || st === 'Stopped') { cb({ ok: false }); return; }
  const us = (x) => (Number(x) || 0) / 1e6;
  const app = player ? player.charAt(0).toUpperCase() + player.slice(1) : 'Música';
  cb({ ok: true, app, title, artist, album, artMac: /^https?:/.test(art) ? art : null, status: st === 'Playing' ? 4 : 5, pos: us(pos), dur: us(len), upd: Date.now(), key: `${title}|${artist}` });
}
function musicStart(cb) { if (musicT) return; musicPoll(cb); musicT = setInterval(() => musicPoll(cb), 1500); }
function musicStop() { clearInterval(musicT); musicT = null; }
function musicSend(cmd) {
  const m = { toggle: 'play-pause', play: 'play', pause: 'pause', next: 'next', prev: 'previous' }[String(cmd).trim()];
  if (m) run('playerctl', [m]);
}

/* ---------- volume do sistema (PulseAudio/PipeWire; se não tiver, ALSA) ---------- */
async function volGet() {
  let r = await run('pactl', ['get-sink-volume', '@DEFAULT_SINK@']);
  let m = r && r.match(/(\d+)%/); if (m) return Number(m[1]);
  r = await run('amixer', ['get', 'Master']); m = r && r.match(/\[(\d+)%\]/); return m ? Number(m[1]) : -1;
}
async function volSet(p) {
  const v = Math.max(0, Math.min(100, Math.round(Number(p) || 0)));
  if ((await run('pactl', ['set-sink-volume', '@DEFAULT_SINK@', v + '%'])) !== null) { if (v > 0) await run('pactl', ['set-sink-mute', '@DEFAULT_SINK@', '0']); }
  else await run('amixer', ['set', 'Master', v + '%', v > 0 ? 'unmute' : 'mute']);
  return volGet();
}
async function volStep(d) { const v = await volGet(); return v >= 0 ? volSet(v + d) : -1; }
async function muteToggle() { if ((await run('pactl', ['set-sink-mute', '@DEFAULT_SINK@', 'toggle'])) === null) await run('amixer', ['set', 'Master', 'toggle']); }

/* ---------- outros ---------- */
function machineId() { for (const f of ['/etc/machine-id', '/var/lib/dbus/machine-id']) { try { const s = fs.readFileSync(f, 'utf8').trim(); if (s) return s; } catch { /* */ } } return ''; }
const lock = () => { try { spawn('loginctl', ['lock-session'], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref(); } catch { /* */ } };
// abrir com o Furana ao ligar o PC: arquivo .desktop em ~/.config/autostart (o jeito padrão no Linux)
function setAutostart(on, exe) {
  const dir = require('path').join(require('os').homedir(), '.config', 'autostart'); const f = require('path').join(dir, 'kobi.desktop');
  try {
    if (!on) { fs.rmSync(f, { force: true }); return; }
    fs.mkdirSync(dir, { recursive: true });
    const bin = process.env.APPIMAGE || exe; // AppImage: o caminho do próprio arquivo
    fs.writeFileSync(f, `[Desktop Entry]\nType=Application\nName=Furana\nExec="${bin}" --hidden\nX-GNOME-Autostart-enabled=true\n`);
  } catch { /* */ }
}
module.exports = { IS_LINUX, musicStart, musicStop, musicSend, volGet, volSet, volStep, muteToggle, machineId, lock, setAutostart };
