'use strict';
/*
  Atalhos "garantidos" no Linux (X11 e Wayland).

  O globalShortcut do Electron pede a combinação ao sistema. Se outro programa já
  usa a mesma tecla, o pedido falha e o atalho não funciona. Aqui a gente faz
  diferente: lê os eventos do teclado direto do kernel (/dev/input/event*), sem
  "reservar" nada. Assim o atalho do Furana dispara mesmo que outro app esteja usando
  a mesma combinação.

  Precisa de permissão de leitura em /dev/input/event*. No Linux normal o grupo
  "input" tem essa permissão; o Furana oferece um botão que instala uma regra udev
  (uaccess) para o usuário da sessão, sem precisar reiniciar.

  Módulo sem dependências nativas: só fs + leitura dos eventos (input_event).
*/
const fs = require('fs');
const path = require('path');

const IS_LINUX = process.platform === 'linux';

// código evdev -> nome usado nas configurações (os mesmos nomes que o painel grava)
const CODE_NAME = {
  1: 'Escape',
  2: '1', 3: '2', 4: '3', 5: '4', 6: '5', 7: '6', 8: '7', 9: '8', 10: '9', 11: '0',
  12: '-', 13: '=', 14: 'Backspace', 15: 'Tab',
  16: 'Q', 17: 'W', 18: 'E', 19: 'R', 20: 'T', 21: 'Y', 22: 'U', 23: 'I', 24: 'O', 25: 'P',
  26: '[', 27: ']', 28: 'Enter',
  30: 'A', 31: 'S', 32: 'D', 33: 'F', 34: 'G', 35: 'H', 36: 'J', 37: 'K', 38: 'L',
  39: ';', 40: "'", 41: '`', 43: '\\',
  44: 'Z', 45: 'X', 46: 'C', 47: 'V', 48: 'B', 49: 'N', 50: 'M',
  51: ',', 52: '.', 53: '/',
  57: 'Space',
  59: 'F1', 60: 'F2', 61: 'F3', 62: 'F4', 63: 'F5', 64: 'F6', 65: 'F7', 66: 'F8', 67: 'F9', 68: 'F10',
  87: 'F11', 88: 'F12',
  110: 'Insert', 102: 'Home', 107: 'End', 104: 'PageUp', 109: 'PageDown', 119: 'Pause',
  103: 'Up', 108: 'Down', 105: 'Left', 106: 'Right', 111: 'Delete',
  82: 'num0', 79: 'num1', 80: 'num2', 81: 'num3', 75: 'num4', 76: 'num5', 77: 'num6',
  71: 'num7', 72: 'num8', 73: 'num9',
  275: 'Mouse4', 276: 'Mouse5', 113: 'Mouse4', 114: 'Mouse5', // botões laterais do mouse (BTN_SIDE/BTN_EXTRA)
};
// teclas modificadoras -> nome usado no atalho
const MOD_CODE = {
  29: 'Ctrl', 97: 'Ctrl',
  56: 'Alt', 100: 'Alt',
  42: 'Shift', 54: 'Shift',
  125: 'Super', 126: 'Super',
};
const NAME_CODES = {};
for (const [code, name] of Object.entries(CODE_NAME)) (NAME_CODES[name] || (NAME_CODES[name] = [])).push(Number(code));

const MODS = new Set(['Ctrl', 'Alt', 'Shift', 'Super']);
const ALIASES = {
  Control: 'Ctrl',
  CommandOrControl: 'Ctrl',
  CmdOrCtrl: 'Ctrl',
  Option: 'Alt',
  Cmd: 'Super',
  Command: 'Super',
  Meta: 'Super',
  Win: 'Super',
  Return: 'Enter',
  Esc: 'Escape',
  Plus: '=',
};

function parseAcc(acc) {
  const parts = String(acc || '').split('+').map((s) => s.trim()).filter(Boolean);
  const mods = new Set();
  let key = '';
  for (const p of parts) {
    const nome = ALIASES[p] || p;
    if (MODS.has(nome)) mods.add(nome); else key = nome;
  }
  return { mods, key };
}

function create(opts = {}) {
  const dir = opts.dir || '/dev/input';
  const fixedPaths = Array.isArray(opts.paths) ? opts.paths.slice() : null;
  const bindings = new Map(); // acc -> [{ name, fn, fnUp }]
  const devices = new Map(); // caminho -> estado do leitor
  let scanning = false, timer = null, pollTimer = null, notifyT = null, notifyCount = -1;
  let onDevices = null;
  const lastFired = new Map(); // acc -> timestamp (evita disparo duplo de dois teclados)
  const readBuf = Buffer.allocUnsafe(4096);

  const size = (process.arch === 'ia32' || process.arch === 'arm') ? 16 : 24; // struct input_event
  const off = (size === 24) ? 16 : 8;
  const paths = () => {
    if (fixedPaths) return fixedPaths.slice();
    try { return fs.readdirSync(dir).filter((n) => /^event\d+$/.test(n)).map((n) => path.join(dir, n)); } catch { return []; }
  };

  function notify() {
    if (!onDevices) return;
    clearTimeout(notifyT);
    notifyT = setTimeout(() => {
      const n = devices.size;
      if (n === notifyCount) return;
      notifyCount = n;
      try { onDevices(n); } catch { /* */ }
    }, 180);
    if (notifyT.unref) notifyT.unref();
  }

  function fire(acc, nomes, down) {
    const arr = bindings.get(acc); if (!arr) return;
    for (const b of arr) {
      try {
        if (down) { if (b.fn) b.fn(); }
        else if (b.fnUp) b.fnUp();
      } catch { /* um atalho com erro não pode derrubar o leitor */ }
    }
  }

  function activeMods(now) {
    const out = new Set();
    for (const d of devices.values()) {
      for (const [m, ts] of d.mods) {
        if (now - ts > 15000) d.mods.delete(m); // evita modificador preso se um teclado desconectou
        else out.add(m);
      }
    }
    return out;
  }

  function handle(dev, code, value) {
    const now = Date.now();
    const mod = MOD_CODE[code];
    if (mod) {
      if (value === 0) {
        dev.mods.delete(mod);
        for (const d of devices.values()) {
          if (d.fired.size) { for (const acc of [...d.fired]) { if (!/\+/.test(acc)) continue; fire(acc, null, false); d.fired.delete(acc); } }
        }
      } else if (value === 1 || value === 2) dev.mods.set(mod, now);
      return;
    }
    const key = CODE_NAME[code];
    if (!key) return;
    if (value === 0) {
      dev.down.delete(code);
      if (dev.fired.size) { for (const acc of [...dev.fired]) { if (parseAcc(acc).key !== key) continue; fire(acc, null, false); dev.fired.delete(acc); } }
      return;
    }
    if (value !== 1) return; // 2 = repetição automática
    if (dev.down.has(code)) return;
    dev.down.add(code);

    // Une modificadores entre todos os dispositivos (ex.: notebook + teclado USB ou teclado + mouse lateral)
    const heldMods = activeMods(now);
    for (const [acc] of bindings) {
      const p = parseAcc(acc);
      if (p.key !== key) continue;
      if (p.mods.size !== heldMods.size) continue;
      let ok = true;
      for (const m of p.mods) if (!heldMods.has(m)) { ok = false; break; }
      if (!ok) continue;
      if (now - (lastFired.get(acc) || 0) < 250) continue; // dois teclados mandando a mesma tecla
      lastFired.set(acc, now);
      dev.fired.add(acc);
      fire(acc, null, true);
    }
  }

  function feed(dev, chunk) {
    dev.buf = dev.buf.length ? Buffer.concat([dev.buf, chunk]) : chunk;
    while (dev.buf.length >= size) {
      const e = dev.buf.subarray(0, size);
      dev.buf = dev.buf.subarray(size);
      const type = e.readUInt16LE(off);
      if (type !== 1) continue; // só EV_KEY
      handle(dev, e.readUInt16LE(off + 2), e.readInt32LE(off + 4));
    }
  }

  function closeDevice(p) {
    const dev = devices.get(p);
    if (!dev) return;
    devices.delete(p);
    try { fs.closeSync(dev.fd); } catch { /* */ }
    notify();
    if (!devices.size && pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  }

  function pollAll() {
    if (!bindings.size || !devices.size) return;
    for (const [p, dev] of [...devices]) {
      while (true) {
        let n = 0;
        try {
          n = fs.readSync(dev.fd, readBuf, 0, readBuf.length, null);
        } catch (e) {
          if (e && (e.code === 'EAGAIN' || e.code === 'EWOULDBLOCK')) break;
          closeDevice(p);
          break;
        }
        if (n === 0) {
          if (fixedPaths) break;
          closeDevice(p);
          break;
        }
        try { feed(dev, readBuf.subarray(0, n)); } catch { /* pacote estranho */ }
        if (n < readBuf.length) break;
      }
    }
  }

  function ensurePoll() {
    if (pollTimer || !devices.size || !bindings.size) return;
    pollTimer = setInterval(pollAll, 16);
    if (pollTimer.unref) pollTimer.unref();
  }

  function openDevice(p) {
    if (devices.has(p)) return Promise.resolve(true);
    let fd;
    try {
      fd = fs.openSync(p, fs.constants.O_RDONLY | (fs.constants.O_NONBLOCK || 0));
    } catch {
      return Promise.resolve(false);
    }
    const dev = { path: p, fd, buf: Buffer.alloc(0), down: new Set(), mods: new Map(), fired: new Set() };
    devices.set(p, dev);
    notify();
    return Promise.resolve(true);
  }

  async function scan() {
    if (!IS_LINUX && !fixedPaths) return 0;
    if (scanning) return devices.size;
    scanning = true;
    try {
      const list = paths();
      const have = new Set(devices.keys());
      await Promise.all(list.map((p) => openDevice(p)));
      for (const p of [...have]) {
        if (!list.includes(p)) closeDevice(p);
      }
      ensurePoll();
    } finally { scanning = false; }
    return devices.size;
  }

  function ensureTimer() {
    if (timer) return;
    timer = setInterval(() => { if (bindings.size) scan(); }, 5000);
    if (timer.unref) timer.unref();
  }

  async function setBindings(list) {
    bindings.clear();
    for (const b of list || []) {
      if (!b || !b.acc || (!b.fn && !b.fnUp)) continue;
      const p = parseAcc(b.acc);
      if (!p.key || !NAME_CODES[p.key]) continue; // combinação que o leitor não conhece: fica no globalShortcut
      const acc = String(b.acc);
      if (!bindings.has(acc)) bindings.set(acc, []);
      bindings.get(acc).push({ name: b.name || '', fn: b.fn, fnUp: b.fnUp });
    }
    const n = await scan();
    ensureTimer();
    ensurePoll();
    return { ok: n > 0, devices: n, covered: [...bindings.keys()] };
  }

  return {
    setBindings, scan,
    count: () => devices.size,
    hasBindings: () => bindings.size > 0,
    covered: (list) => {
      const wanted = (list || []).filter(Boolean).map(String);
      return wanted.every((acc) => bindings.has(acc));
    },
    get onDevices() { return onDevices; },
    set onDevices(fn) { onDevices = typeof fn === 'function' ? fn : null; },
    close() {
      clearInterval(timer); timer = null;
      clearInterval(pollTimer); pollTimer = null;
      clearTimeout(notifyT);
      for (const d of devices.values()) { try { fs.closeSync(d.fd); } catch { /* */ } }
      devices.clear();
    },
  };
}

module.exports = { create, parseAcc, CODE_NAME, MOD_CODE };
