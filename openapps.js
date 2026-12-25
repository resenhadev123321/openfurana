// Detecta TODOS os apps/janelas abertos no PC (inclui AppImages, Flatpak, Snap, apps nativos e jogos).
// No Wayland do GNOME o shell bloqueia a lista de janelas (GetWindows/Eval), então combinamos 4 fontes:
//   1) /proc: processos com biblioteca gráfica (wayland/X11) mapeada = apps com janela
//   2) $APPIMAGE no ambiente do processo = identifica o AppImage original (nome do arquivo)
//   3) arquivos .desktop (nome bonito + ícone + comando para reabrir)
//   4) xprop (_NET_CLIENT_LIST) para os títulos das janelas XWayland/X11 + wmctrl/xdotool se existirem
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile, spawn } = require('child_process');

const IS_WIN = process.platform === 'win32';
const GUI_LIBS = /(libwayland-client|libxcb\.so|libX11\.so|libgtk-[34]|libQt[56]Gui|libSDL2|libglfw|libvulkan)/;
// serviços de sessão que usam a lib gráfica mas não são "apps abertos"
const IGNORE = /^(gnome-shell|gnome-session.*|gsd-|gjs|ibus|evolution|xdg-|at-spi|tracker|Xwayland|Xorg|dbus|pipewire|wireplumber|pulseaudio|gvfs|goa-|nautilus-autostart|polkit|mutter|gdm|plasmashell-helper|kded|fcitx|snapd-desktop|update-notifier|gnome-software --gapplication|gnome-keyring|ssh-agent|zorin-.*-daemon|applet|indicator|clipboard|conky|sh|bash|zsh|python3?|node|furana-helper|touchegg|mutter-x11-frames|.*copyq.*|power-profiles.*|brave-browser-s.*|gnome-.*-(daemon|helper)|xdg-.*|ydotool.*)$/i;
const IGNORE_CMD = /(--type=(zygote|gpu-process|renderer|utility|crashpad-handler)|chrome_crashpad|gnome-shell|\bgsd-|ibus-|at-spi|xdg-desktop-portal|evolution-|tracker-|gvfsd|dconf-service|zorin-appindicator|openmausbot|desktop-entry\.mjs)/;

function rd(p) { try { return fs.readFileSync(p); } catch { return null; } }
function rds(p) { const b = rd(p); return b ? b.toString('utf8') : ''; }

let desktopCache = null;
function desktopEntries() {
  if (desktopCache && Date.now() - desktopCache.at < 60000) return desktopCache.list;
  const dirs = ['/usr/share/applications', '/usr/local/share/applications', path.join(os.homedir(), '.local/share/applications'),
    '/var/lib/flatpak/exports/share/applications', path.join(os.homedir(), '.local/share/flatpak/exports/share/applications'), '/var/lib/snapd/desktop/applications'];
  const list = [];
  for (const d of dirs) {
    let files = []; try { files = fs.readdirSync(d); } catch { continue; }
    for (const f of files) {
      if (!f.endsWith('.desktop')) continue;
      const txt = rds(path.join(d, f)); if (!txt) continue;
      const g = (k) => { const m = txt.match(new RegExp('^' + k + '=(.*)$', 'm')); return m ? m[1].trim() : ''; };
      if (/^NoDisplay=true/m.test(txt) && !/AppImage/i.test(txt)) { /* ainda usa para casar nome */ }
      const exec = g('Exec').replace(/%[a-zA-Z]/g, '').replace(/"/g, '').trim();
      list.push({ id: f.replace(/\.desktop$/, ''), file: path.join(d, f), name: g('Name'), exec, wm: g('StartupWMClass'), icon: g('Icon') });
    }
  }
  desktopCache = { at: Date.now(), list };
  return list;
}

function prettyFromAppImage(p) {
  let b = path.basename(p).replace(/\.appimage$/i, '');
  b = b.replace(/[-_.]?v?\d+(\.\d+)+.*$/, '').replace(/[-_](x86_64|amd64|linux|x64).*$/i, '').replace(/[-_]+/g, ' ').trim();
  return b ? b.charAt(0).toUpperCase() + b.slice(1) : path.basename(p);
}

function procInfo(pid) {
  const base = '/proc/' + pid;
  const cmdRaw = rds(base + '/cmdline'); if (!cmdRaw) return null;
  const args = cmdRaw.split('\0').filter(Boolean);
  let exe = ''; try { exe = fs.readlinkSync(base + '/exe'); } catch { return null; }
  const env = rds(base + '/environ');
  const getEnv = (k) => { const m = env.match(new RegExp('(?:^|\\0)' + k + '=([^\\0]*)')); return m ? m[1] : ''; };
  let ppid = 0, comm = '', start = 0;
  const stat = rds(base + '/stat'); const m = stat.match(/^\d+ \((.*)\) \S (\d+) .*? (\d+) \d+ \d+ \d+ \d+/s);
  if (m) { comm = m[1]; ppid = Number(m[2]); }
  return { pid: Number(pid), ppid, comm, exe, args, cmd: args.join(' '), appimage: getEnv('APPIMAGE'), appdir: getEnv('APPDIR'), flatpak: getEnv('FLATPAK_ID'), snap: getEnv('SNAP_NAME'), display: getEnv('WAYLAND_DISPLAY') || getEnv('DISPLAY'), start };
}

function hasGui(pid) {
  const maps = rds('/proc/' + pid + '/maps'); if (!maps) return false;
  return GUI_LIBS.test(maps);
}

function xwindows() {
  return new Promise((resolve) => {
    execFile('xprop', ['-root', '_NET_CLIENT_LIST'], { timeout: 2500 }, (e, out) => {
      if (e || !out) return resolve([]);
      const ids = (out.match(/0x[0-9a-f]+/gi) || []);
      let left = ids.length; const res = [];
      if (!left) return resolve([]);
      for (const id of ids) {
        execFile('xprop', ['-id', id, '_NET_WM_PID', '_NET_WM_NAME', 'WM_CLASS'], { timeout: 2500 }, (e2, o2) => {
          if (!e2 && o2) {
            const pid = Number((o2.match(/_NET_WM_PID\(CARDINAL\) = (\d+)/) || [])[1]) || 0;
            const title = ((o2.match(/_NET_WM_NAME\(\w+\) = "(.*)"/) || [])[1]) || '';
            const cls = ((o2.match(/WM_CLASS\(STRING\) = "(.*?)", "(.*?)"/) || [])[2]) || '';
            res.push({ id, pid, title, cls });
          }
          if (--left === 0) resolve(res);
        });
      }
    });
  });
}

function matchDesktop(info) {
  const entries = desktopEntries();
  const exeBase = path.basename(info.exe).toLowerCase();
  const cmdBase = path.basename(info.args[0] || '').toLowerCase();
  const ai = info.appimage ? path.basename(info.appimage).toLowerCase() : '';
  for (const e of entries) {
    const ex = (e.exec || '').toLowerCase();
    if (!ex) continue;
    if (ai && ex.includes(ai)) return e;
    const exBase = path.basename(ex.split(/\s+/)[0] || '');
    if (exBase && (exBase === exeBase || exBase === cmdBase)) return e;
    if (exBase.length >= 4 && exeBase.length >= 4 && (exBase.startsWith(exeBase) || exeBase.startsWith(exBase)) && /^(?!.*(setup|install))/.test(e.name || '')) return e;
    if (e.wm && (e.wm.toLowerCase() === exeBase || e.wm.toLowerCase() === info.comm.toLowerCase())) return e;
  }
  return null;
}

async function list() {
  if (IS_WIN) return listWindows();
  const own = process.pid;
  const procs = new Map();
  let pids = []; try { pids = fs.readdirSync('/proc').filter((x) => /^\d+$/.test(x)); } catch { return []; }
  const uid = typeof process.getuid === 'function' ? process.getuid() : -1;
  for (const pid of pids) {
    try { if (uid >= 0 && fs.statSync('/proc/' + pid).uid !== uid) continue; } catch { continue; }
    const info = procInfo(pid); if (!info) continue;
    procs.set(info.pid, info);
  }
  const xw = await xwindows();
  const xByPid = new Map(); xw.forEach((w) => { if (w.pid) xByPid.set(w.pid, w); });

  const groups = new Map(); // chave do app -> item
  for (const info of procs.values()) {
    if (info.pid === own) continue;
    if (IGNORE_CMD.test(info.cmd)) continue;
    if (IGNORE.test(info.comm) || IGNORE.test(path.basename(info.exe))) continue;
    if (/^\/(usr\/)?(s?bin|lib(exec)?)\//.test(info.exe) && /(daemon|helper|agent|service|indicator)/i.test(info.cmd) && !xByPid.has(info.pid)) continue;
    if (!hasGui(info.pid) && !xByPid.has(info.pid)) continue;
    // sobe até o processo raiz do mesmo app (AppImage/Electron: filhos --type=)
    let root = info; const seen = new Set();
    while (root.ppid && procs.has(root.ppid) && !seen.has(root.ppid)) {
      seen.add(root.pid);
      const par = procs.get(root.ppid);
      if (path.basename(par.exe) === path.basename(root.exe) || (par.appimage && par.appimage === root.appimage) || /\.AppImage/i.test(par.cmd)) root = par; else break;
    }
    const key = root.appimage || root.exe + '|' + (root.flatpak || '');
    if (groups.has(key)) { groups.get(key).pids.push(info.pid); continue; }
    const dt = matchDesktop(root) || matchDesktop(info);
    const kind = root.appimage || /\.mount_|\.AppImage/i.test(root.exe + root.cmd) ? 'appimage' : root.flatpak ? 'flatpak' : root.snap ? 'snap' : 'nativo';
    let name = (dt && dt.name) || (root.appimage ? prettyFromAppImage(root.appimage) : '') || root.flatpak || path.basename(root.exe);
    const xwin = xByPid.get(info.pid) || xByPid.get(root.pid);
    let relaunch = '';
    if (root.appimage) relaunch = JSON.stringify([root.appimage]);
    else if (dt && dt.id) relaunch = JSON.stringify(['gtk-launch', dt.id]);
    else relaunch = JSON.stringify([root.exe].concat(root.args.slice(1)));
    groups.set(key, { name, kind, pid: root.pid, pids: [info.pid], exe: root.exe, appimage: root.appimage || '', desktopId: (dt && dt.id) || '', title: (xwin && xwin.title) || '', relaunch, comm: root.comm });
  }
  const out = [...groups.values()].filter((g) => !/^(furana|electron)$/i.test(g.name) || true);
  out.sort((a, b) => a.name.localeCompare(b.name));
  return out.map((g) => ({ ...g, pids: [...new Set(g.pids)].slice(0, 8) }));
}

function listWindows() {
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-Command', "Get-Process | Where-Object {$_.MainWindowTitle} | Select-Object Id,ProcessName,MainWindowTitle,Path | ConvertTo-Json -Compress"], { timeout: 8000, windowsHide: true }, (e, out) => {
      if (e || !out) return resolve([]);
      try {
        let j = JSON.parse(out); if (!Array.isArray(j)) j = [j];
        resolve(j.map((p) => ({ name: p.ProcessName, kind: 'nativo', pid: p.Id, pids: [p.Id], exe: p.Path || '', appimage: '', desktopId: '', title: p.MainWindowTitle || '', relaunch: JSON.stringify([p.Path || p.ProcessName]), comm: p.ProcessName })));
      } catch { resolve([]); }
    });
  });
}

function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }

async function find(query) {
  const q = norm(query); if (!q) return null;
  const apps = await list();
  const score = (a) => {
    const hay = [a.name, a.comm, path.basename(a.appimage || ''), a.title, a.desktopId, path.basename(a.exe)].map(norm);
    let s = 0;
    for (const h of hay) { if (!h) continue; if (h === q) s = Math.max(s, 100); else if (h.includes(q)) s = Math.max(s, 70); else if (q.includes(h) && h.length > 2) s = Math.max(s, 50); }
    return s;
  };
  const best = apps.map((a) => [score(a), a]).filter((x) => x[0] > 0).sort((a, b) => b[0] - a[0])[0];
  return best ? best[1] : null;
}

// Traz o app para frente. Wayland não deixa programas externos focarem janelas, então usamos (em ordem):
// wmctrl/xdotool (X11) -> reabrir o mesmo AppImage/.desktop (apps de instância única levantam a janela já aberta).
async function focus(query) {
  const app = await find(query);
  if (!app) return { ok: false, error: `Não encontrei nenhum app aberto parecido com "${query}".` };
  const tryExec = (cmd, args) => new Promise((res) => execFile(cmd, args, { timeout: 4000 }, (e) => res(!e)));
  if (process.platform !== 'win32') {
    if (app.title && await tryExec('wmctrl', ['-a', app.title])) return { ok: true, app, via: 'wmctrl' };
    if (await tryExec('xdotool', ['search', '--pid', String(app.pid), 'windowactivate'])) return { ok: true, app, via: 'xdotool' };
  }
  try {
    const argv = JSON.parse(app.relaunch || '[]');
    if (argv.length) { spawn(argv[0], argv.slice(1), { detached: true, stdio: 'ignore' }).unref(); return { ok: true, app, via: 'relaunch' }; }
  } catch { /* */ }
  return { ok: false, app, error: 'Não consegui trazer a janela para frente.' };
}

async function summary() {
  const apps = await list();
  if (!apps.length) return 'Não detectei nenhum app com janela aberta agora.';
  return apps.map((a) => `• ${a.name} [${a.kind}] (pid ${a.pid})${a.title ? ' — "' + a.title + '"' : ''}${a.appimage ? ' — ' + path.basename(a.appimage) : ''}`).join('\n');
}

module.exports = { list, find, focus, summary };
