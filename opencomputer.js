'use strict';
// Sistema de visão de tela e controle do PC em tempo real baseado no OpenComputer
// (https://github.com/andykr1k/OpenComputer):
// - Grade normalizada 0..1000 + view_region para zoom em alvos pequenos
// - Captura de verificação automática após cada ação de mouse/teclado
// - Suporte a Linux Wayland (XDG Desktop Portal RemoteDesktop + ScreenCast/PipeWire),
//   Linux X11 (libXtst via koffi), Windows (user32.dll via koffi) e macOS.
const { BrowserWindow, desktopCapturer, nativeImage, screen, shell } = require('electron');
const { spawn, execFile } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const IS_LINUX = process.platform === 'linux';
const IS_WIN = process.platform === 'win32';
const IS_MAC = process.platform === 'darwin';
const IS_WAYLAND = IS_LINUX && (process.env.XDG_SESSION_TYPE === 'wayland' || !!process.env.WAYLAND_DISPLAY);

const READ_ONLY_TOOLS = new Set(['view_screen', 'view_region', 'wait', 'ask_user']);

const SYSTEM_PROMPT = `Você é o módulo OpenComputer integrado ao assistente Furana, operando o computador do usuário em tempo real.

Princípios de operação:
- Responda SEMPRE em português do Brasil, de forma clara e objetiva.
- Execute exatamente o que o usuário pediu, com o menor número possível de ações deliberadas.
- Uma captura fresca da tela principal é anexada automaticamente no início de cada pedido. Analise-a antes da primeira ação.
- Toda imagem retornada representa uma grade normalizada de 1000x1000, independentemente da resolução real: topo-esquerda=(0,0), centro=(500,500), base-direita=(1000,1000). Mire sempre no centro visual do botão/campo desejado.
- Use view_region para dar zoom em botões pequenos ou áreas densas antes de clicar. As coordenadas seguintes passam a valer dentro da região ampliada até a próxima ação.
- Toda ação de mouse/teclado retorna uma captura atualizada de verificação. Observe o resultado antes de continuar; não repita uma ação que já deu certo.
- Se faltar alguma informação importante para não errar o alvo, use ask_user para perguntar em 1 frase curta.
- Nunca confirme que concluiu algo sem verificar na última imagem.`;

const OC_TOOLS = [
  ocTool('ask_user', 'Pausa e faz uma pergunta curta ao usuário antes de agir quando faltar informação.', {
    question: { type: 'string', description: 'Pergunta curta e objetiva em português.' },
  }, ['question']),
  ocTool('view_screen', 'Captura a tela principal inteira (grade normalizada 0..1000).', {}),
  ocTool('view_region', 'Amplia uma região retangular da última imagem capturada (grade 0..1000).', {
    left: coordSchema('Borda esquerda'),
    top: coordSchema('Borda superior'),
    right: coordSchema('Borda direita'),
    bottom: coordSchema('Borda inferior'),
  }, ['left', 'top', 'right', 'bottom']),
  ocTool('move_mouse', 'Move o cursor para as coordenadas normalizadas x,y.', {
    x: coordSchema('Posição horizontal'),
    y: coordSchema('Posição vertical'),
  }, ['x', 'y']),
  ocTool('left_click', 'Clique esquerdo no cursor atual ou nas coordenadas normalizadas x,y.', {
    x: coordSchema('Posição horizontal opcional'),
    y: coordSchema('Posição vertical opcional'),
  }),
  ocTool('right_click', 'Clique direito no cursor atual ou nas coordenadas normalizadas x,y.', {
    x: coordSchema('Posição horizontal opcional'),
    y: coordSchema('Posição vertical opcional'),
  }),
  ocTool('middle_click', 'Clique do meio no cursor atual ou nas coordenadas normalizadas x,y.', {
    x: coordSchema('Posição horizontal opcional'),
    y: coordSchema('Posição vertical opcional'),
  }),
  ocTool('double_click', 'Duplo clique esquerdo no cursor atual ou nas coordenadas normalizadas x,y.', {
    x: coordSchema('Posição horizontal opcional'),
    y: coordSchema('Posição vertical opcional'),
  }),
  ocTool('drag', 'Arrasta de (startX, startY) até (endX, endY) na grade normalizada.', {
    startX: coordSchema('X inicial'),
    startY: coordSchema('Y inicial'),
    endX: coordSchema('X final'),
    endY: coordSchema('Y final'),
  }, ['startX', 'startY', 'endX', 'endY']),
  ocTool('scroll', 'Rola a tela na direção escolhida.', {
    direction: { type: 'string', enum: ['up', 'down', 'left', 'right'] },
    amount: { type: 'number', minimum: 1, maximum: 20 },
    x: coordSchema('X opcional antes de rolar'),
    y: coordSchema('Y opcional antes de rolar'),
  }, ['direction', 'amount']),
  ocTool('type_text', 'Digita texto literal no aplicativo em foco.', {
    text: { type: 'string' },
  }, ['text']),
  ocTool('press_key', 'Pressiona uma tecla ou atalho (ex.: enter, tab, escape, c com modifiers ["control"]).', {
    key: { type: 'string' },
    modifiers: { type: 'array', items: { type: 'string' } },
  }, ['key']),
  ocTool('open_url', 'Abre uma URL http/https no navegador padrão.', {
    url: { type: 'string' },
  }, ['url']),
  ocTool('wait', 'Aguarda um intervalo curto para a tela atualizar.', {
    milliseconds: { type: 'number', minimum: 50, maximum: 10000 },
  }, ['milliseconds']),
];

function ocTool(name, description, properties, required = []) {
  return {
    type: 'function',
    function: {
      name,
      description,
      parameters: { type: 'object', properties, required, additionalProperties: false },
    },
  };
}

function coordSchema(desc) {
  return { type: 'number', minimum: 0, maximum: 1000, description: `${desc} (0..1000 na imagem atual).` };
}

function scaleCoordinate(value, fromSpan, toSpan) {
  const clamped = Math.max(0, Math.min(fromSpan - 1, Math.round(value)));
  return Math.min(toSpan - 1, Math.round((clamped * toSpan) / fromSpan));
}

/* ---------- Contexto & estado ---------- */
let C = null;
let pyProc = null;
let pyBuf = '';
let pyReqId = 0;
const pyPending = new Map();
let portalReady = false;
let initPortalPromise = null;
let inputMode = 'portal';
// No Wayland o mouse/teclado só funcionam pela sessão do portal (ou pelo uinput, plano B). Antes só a captura de tela
// iniciava essa sessão: se o mouse/teclado fossem usados antes ou depois de o helper reiniciar, caíam no X11 (que não
// controla janelas Wayland) e o Furana ficava "sem acesso" ao teclado e mouse.
async function waylandInputReady() {
  if (!IS_WAYLAND) return false;
  if (portalReady) return true;
  try { await initPortal(); return true; } catch { return false; }
}
let lastCapture = null; // { targetLeft, targetTop, targetWidth, targetHeight, width, height, jpegB64, at }
let activeAbort = null;
let busy = false;
let liveTimer = null;
const pendingApprovals = new Map();

function cfg() {
  try {
    const s = (C && C.getState && C.getState().settings) || {};
    return {
      enabled: true,
      permissionMode: 'auto', // 'ask' ou 'auto'
      maxToolSteps: 20,
      baseUrl: '',
      apiKey: '',
      model: '',
      restoreToken: '',
      ...(s.opencomputer || {}),
    };
  } catch {
    return { enabled: true, permissionMode: 'auto', maxToolSteps: 20, baseUrl: '', apiKey: '', model: '', restoreToken: '' };
  }
}

function emitEvent(ev) {
  try { C && C.onOcEvent && C.onOcEvent(ev); } catch { /* */ }
}

/* ---------- Driver Linux Wayland (Portal RemoteDesktop + ScreenCast) ---------- */
function ensurePyBridge() {
  if (pyProc && !pyProc.killed) return pyProc;
  const rawScript = path.join(__dirname, 'opencomputer-linux.py');
  let script = rawScript.includes('app.asar' + path.sep)
    ? rawScript.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep)
    : rawScript;
  if (!fs.existsSync(script)) {
    const tmpScript = path.join(os.tmpdir(), 'furana-opencomputer-linux.py');
    fs.writeFileSync(tmpScript, fs.readFileSync(rawScript));
    script = tmpScript;
  }
  pyProc = spawn('python3', [script], { stdio: ['pipe', 'pipe', 'pipe'] });
  pyBuf = '';
  pyProc.stdout.on('data', (chunk) => {
    pyBuf += chunk.toString('utf8');
    let idx;
    while ((idx = pyBuf.indexOf('\n')) >= 0) {
      const line = pyBuf.slice(0, idx).trim();
      pyBuf = pyBuf.slice(idx + 1);
      if (!line) continue;
      try {
        const msg = JSON.parse(line);
        const p = pyPending.get(msg.id);
        if (p) {
          pyPending.delete(msg.id);
          clearTimeout(p.t);
          p.resolve(msg);
        }
      } catch { /* */ }
    }
  });
  pyProc.on('exit', () => {
    portalReady = false;
    pyProc = null;
    for (const [id, p] of pyPending) {
      clearTimeout(p.t);
      p.reject(new Error('Portal encerrado.'));
      pyPending.delete(id);
    }
  });
  return pyProc;
}

function pyCall(cmd, args = {}, timeoutMs = 95000) {
  const p = ensurePyBridge();
  const id = ++pyReqId;
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => {
      pyPending.delete(id);
      reject(new Error(`Timeout em ${cmd}`));
    }, timeoutMs);
    pyPending.set(id, { resolve, reject, t });
    p.stdin.write(JSON.stringify({ id, cmd, args }) + '\n');
  }).then((res) => {
    if (!res || !res.ok) throw new Error((res && res.error) || `Falha em ${cmd}`);
    return res;
  });
}

async function initPortal() {
  if (!IS_WAYLAND) return { ok: true, mode: IS_LINUX ? 'x11' : process.platform };
  if (portalReady) return { ok: true, mode: inputMode };
  if (initPortalPromise) return initPortalPromise;
  initPortalPromise = (async () => {
    const c = cfg();
    let dw = 1920, dh = 1080;
    try { const d = screen.getPrimaryDisplay(); dw = Math.round(d.size.width * (d.scaleFactor || 1)); dh = Math.round(d.size.height * (d.scaleFactor || 1)); } catch { /* */ }
    const r = await pyCall('init', { restore_token: c.restoreToken || '', width: dw, height: dh }, 95000);
    portalReady = true;
    inputMode = r.mode || 'portal';
    if (r.restore_token && r.restore_token !== c.restoreToken && C && C.apply) {
      C.apply('settings', { opencomputer: { restoreToken: r.restore_token } });
    }
    return r;
  })();
  try {
    return await initPortalPromise;
  } finally {
    initPortalPromise = null;
  }
}

/* ---------- Driver X11 (libXtst via koffi) / Windows (user32.dll via koffi) ---------- */
let x11Api = null;
function getX11() {
  if (x11Api !== null) return x11Api;
  if (!IS_LINUX) { x11Api = false; return false; }
  try {
    const koffi = require('koffi');
    const x11 = koffi.load('libX11.so.6');
    const xtst = koffi.load('libXtst.so.6');
    const XOpenDisplay = x11.func('void* XOpenDisplay(const char *name)');
    const XDefaultScreen = x11.func('int XDefaultScreen(void *dpy)');
    const XStringToKeysym = x11.func('ulong XStringToKeysym(const char *str)');
    const XKeysymToKeycode = x11.func('uint8 XKeysymToKeycode(void *dpy, ulong keysym)');
    const XFlush = x11.func('int XFlush(void *dpy)');
    const XTestFakeMotionEvent = xtst.func('int XTestFakeMotionEvent(void *dpy, int screen, int x, int y, ulong delay)');
    const XTestFakeButtonEvent = xtst.func('int XTestFakeButtonEvent(void *dpy, uint button, int is_press, ulong delay)');
    const XTestFakeKeyEvent = xtst.func('int XTestFakeKeyEvent(void *dpy, uint keycode, int is_press, ulong delay)');
    const dpy = XOpenDisplay(null);
    if (!dpy) { x11Api = false; return false; }
    x11Api = { dpy, scr: XDefaultScreen(dpy), XStringToKeysym, XKeysymToKeycode, XFlush, XTestFakeMotionEvent, XTestFakeButtonEvent, XTestFakeKeyEvent };
    return x11Api;
  } catch {
    x11Api = false;
    return false;
  }
}

let winApi = null;
function getWin() {
  if (winApi !== null) return winApi;
  if (!IS_WIN) { winApi = false; return false; }
  try {
    const koffi = require('koffi');
    const u = koffi.load('user32.dll');
    winApi = {
      SetCursorPos: u.func('bool __stdcall SetCursorPos(int x, int y)'),
      mouse_event: u.func('void __stdcall mouse_event(uint32_t dwFlags, uint32_t dx, uint32_t dy, int32_t dwData, uintptr_t dwExtraInfo)'),
      keybd_event: u.func('void __stdcall keybd_event(uint8_t bVk, uint8_t bScan, uint32_t dwFlags, uintptr_t dwExtraInfo)'),
      VkKeyScanW: u.func('int16_t __stdcall VkKeyScanW(uint16_t ch)'),
      MapVirtualKeyW: u.func('uint32_t __stdcall MapVirtualKeyW(uint32_t uCode, uint32_t uMapType)'),
    };
    return winApi;
  } catch {
    winApi = false;
    return false;
  }
}

const WIN_VK = {
  enter: 0x0D, return: 0x0D, escape: 0x1B, esc: 0x1B, tab: 0x09, backspace: 0x08, delete: 0x2E, space: 0x20,
  up: 0x26, down: 0x28, left: 0x25, right: 0x27, home: 0x24, end: 0x23, pageup: 0x21, pagedown: 0x22,
  control: 0x11, ctrl: 0x11, alt: 0x12, shift: 0x10, meta: 0x5B, super: 0x5B, command: 0x5B, win: 0x5B,
};

function X11KeyName(k) {
  const m = {
    enter: 'Return', return: 'Return', escape: 'Escape', esc: 'Escape', tab: 'Tab', backspace: 'BackSpace',
    delete: 'Delete', space: 'space', up: 'Up', down: 'Down', left: 'Left', right: 'Right',
    home: 'Home', end: 'End', pageup: 'Page_Up', pagedown: 'Page_Down',
    control: 'Control_L', ctrl: 'Control_L', alt: 'Alt_L', shift: 'Shift_L', meta: 'Super_L', super: 'Super_L',
  };
  const low = String(k || '').trim().toLowerCase();
  if (m[low]) return m[low];
  if (/^f([1-9]|1[0-2])$/.test(low)) return low.toUpperCase();
  return String(k || '').trim();
}

/* ---------- Captura de tela (Wayland Portal + desktopCapturer fallback) ---------- */
let captureInFlight = null;
async function captureScreenBuffer() {
  if (captureInFlight) return captureInFlight;
  captureInFlight = (async () => {
    const display = screen.getPrimaryDisplay();
    const bounds = display.bounds;

    // No Wayland usa SOMENTE o Portal PipeWire persistente (nunca cai no desktopCapturer do Electron que abre popup toda hora)
    if (IS_WAYLAND) {
      if (!portalReady) await initPortal();
      const c = cfg();
      const r = await pyCall('capture', { restore_token: c.restoreToken || '', timeout_ms: 4000 }, 95000);
      if (!portalReady) portalReady = true;
      const buf = Buffer.from(r.jpeg_b64, 'base64');
      return { buf, width: r.width || bounds.width, height: r.height || bounds.height, bounds, source: 'wayland-portal' };
    }

    const sf = display.scaleFactor || 1;
    const thumbW = Math.max(640, Math.round(display.size.width * Math.min(sf, 1.5)));
    const thumbH = Math.max(360, Math.round(display.size.height * Math.min(sf, 1.5)));
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: thumbW, height: thumbH }, fetchWindowIcons: false });
    const source = sources.find((s) => s.display_id === String(display.id)) || sources[0];
    if (!source || source.thumbnail.isEmpty()) {
      throw new Error('Não consegui capturar a tela.');
    }
    const sz = source.thumbnail.getSize();
    return { buf: source.thumbnail.toJPEG(78), width: sz.width, height: sz.height, bounds, source: 'electron' };
  })();
  try {
    return await captureInFlight;
  } finally {
    captureInFlight = null;
  }
}

async function capturePrimaryScreen(region = null) {
  const cap = await captureScreenBuffer();
  const img = nativeImage.createFromBuffer(cap.buf);
  const { width: imageWidth, height: imageHeight } = img.getSize();
  const displayBounds = cap.bounds;

  const base = region ? lastCapture : null;
  if (region && !base) throw new Error('view_screen precisa ser chamado antes de view_region.');

  const targetLeft = region && base ? base.targetLeft + scaleCoordinate(region.left, 1001, base.targetWidth) : displayBounds.x;
  const targetTop = region && base ? base.targetTop + scaleCoordinate(region.top, 1001, base.targetHeight) : displayBounds.y;
  const targetRight = region && base ? base.targetLeft + scaleCoordinate(region.right, 1001, base.targetWidth) : displayBounds.x + displayBounds.width - 1;
  const targetBottom = region && base ? base.targetTop + scaleCoordinate(region.bottom, 1001, base.targetHeight) : displayBounds.y + displayBounds.height - 1;
  const targetWidth = Math.max(2, targetRight - targetLeft + 1);
  const targetHeight = Math.max(2, targetBottom - targetTop + 1);

  let outImg = img;
  if (region) {
    const il = scaleCoordinate(targetLeft - displayBounds.x, displayBounds.width, imageWidth);
    const it = scaleCoordinate(targetTop - displayBounds.y, displayBounds.height, imageHeight);
    const ir = scaleCoordinate(targetRight - displayBounds.x, displayBounds.width, imageWidth);
    const ib = scaleCoordinate(targetBottom - displayBounds.y, displayBounds.height, imageHeight);
    outImg = img.crop({ x: il, y: it, width: Math.max(2, ir - il + 1), height: Math.max(2, ib - it + 1) });
  }

  const outSize = outImg.getSize();
  const jpegBuf = outImg.toJPEG(region ? 86 : 78);
  const b64 = jpegBuf.toString('base64');
  const dataUrl = `data:image/jpeg;base64,${b64}`;

  lastCapture = {
    targetLeft,
    targetTop,
    targetWidth,
    targetHeight,
    width: outSize.width,
    height: outSize.height,
    jpegB64: b64,
    dataUrl,
    at: Date.now(),
    source: cap.source,
  };

  return {
    ok: true,
    width: outSize.width,
    height: outSize.height,
    source: cap.source,
    dataUrl,
    base64: b64,
    text: `${region ? 'Região da tela' : 'Tela principal'} capturada em ${outSize.width}x${outSize.height}. Trate esta imagem como uma grade normalizada 1000x1000: topo-esquerda=(0,0), centro=(500,500), base-direita=(1000,1000).`,
  };
}

function mapNormalizedToNative(nx, ny) {
  if (!lastCapture) throw new Error('Chame view_screen antes de usar coordenadas.');
  const x = Number(nx), y = Number(ny);
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x > 1000 || y > 1000) {
    throw new Error('Coordenadas devem estar entre 0 e 1000.');
  }
  return {
    x: lastCapture.targetLeft + scaleCoordinate(x, 1001, lastCapture.targetWidth),
    y: lastCapture.targetTop + scaleCoordinate(y, 1001, lastCapture.targetHeight),
  };
}

/* ---------- Execução de Mouse / Teclado ---------- */
async function nativeMove(x, y) {
  if (await waylandInputReady()) { await pyCall('move', { x, y }, 5000); return; }
  if (IS_WIN) { getWin().SetCursorPos(Math.round(x), Math.round(y)); return; }
  if (IS_LINUX) {
    const X = getX11();
    if (!X) throw new Error('Controle X11 indisponível.');
    X.XTestFakeMotionEvent(X.dpy, X.scr, Math.round(x), Math.round(y), 0);
    X.XFlush(X.dpy);
    return;
  }
  throw new Error('Plataforma sem driver nativo de mouse.');
}

async function nativeClick(button = 'left', count = 1, coords = null) {
  if (await waylandInputReady()) {
    await pyCall('click', { button, count, ...(coords || {}) }, 5000);
    return;
  }
  if (coords) await nativeMove(coords.x, coords.y);
  if (IS_WIN) {
    const w = getWin();
    const ev = button === 'right' ? [0x0008, 0x0010] : button === 'middle' ? [0x0020, 0x0040] : [0x0002, 0x0004];
    for (let i = 0; i < count; i++) {
      w.mouse_event(ev[0], 0, 0, 0, 0);
      w.mouse_event(ev[1], 0, 0, 0, 0);
    }
    return;
  }
  if (IS_LINUX) {
    const X = getX11();
    if (!X) throw new Error('Controle X11 indisponível.');
    const btn = button === 'right' ? 3 : button === 'middle' ? 2 : 1;
    for (let i = 0; i < count; i++) {
      X.XTestFakeButtonEvent(X.dpy, btn, 1, 0);
      X.XFlush(X.dpy);
      await new Promise((r) => setTimeout(r, 25));
      X.XTestFakeButtonEvent(X.dpy, btn, 0, 0);
      X.XFlush(X.dpy);
    }
  }
}

async function nativeDrag(x1, y1, x2, y2) {
  if (await waylandInputReady()) { await pyCall('drag', { x1, y1, x2, y2 }, 8000); return; }
  await nativeMove(x1, y1);
  if (IS_WIN) {
    const w = getWin();
    w.mouse_event(0x0002, 0, 0, 0, 0);
    await new Promise((r) => setTimeout(r, 40));
    w.SetCursorPos(Math.round(x2), Math.round(y2));
    await new Promise((r) => setTimeout(r, 40));
    w.mouse_event(0x0004, 0, 0, 0, 0);
    return;
  }
  if (IS_LINUX) {
    const X = getX11();
    if (!X) throw new Error('Controle X11 indisponível.');
    X.XTestFakeButtonEvent(X.dpy, 1, 1, 0); X.XFlush(X.dpy);
    await new Promise((r) => setTimeout(r, 40));
    X.XTestFakeMotionEvent(X.dpy, X.scr, Math.round(x2), Math.round(y2), 0); X.XFlush(X.dpy);
    await new Promise((r) => setTimeout(r, 40));
    X.XTestFakeButtonEvent(X.dpy, 1, 0, 0); X.XFlush(X.dpy);
  }
}

async function nativeScroll(direction, amount, coords = null) {
  if (await waylandInputReady()) {
    await pyCall('scroll', { direction, amount, ...(coords || {}) }, 6000);
    return;
  }
  if (coords) await nativeMove(coords.x, coords.y);
  if (IS_WIN) {
    const w = getWin();
    const isH = direction === 'left' || direction === 'right';
    const delta = (direction === 'up' || direction === 'right' ? 120 : -120) * Math.min(20, Math.max(1, amount));
    w.mouse_event(isH ? 0x01000 : 0x0800, 0, 0, delta, 0);
    return;
  }
  if (IS_LINUX) {
    const X = getX11();
    if (!X) throw new Error('Controle X11 indisponível.');
    const btn = direction === 'up' ? 4 : direction === 'down' ? 5 : direction === 'left' ? 6 : 7;
    for (let i = 0; i < Math.min(20, Math.max(1, amount)); i++) {
      X.XTestFakeButtonEvent(X.dpy, btn, 1, 0);
      X.XTestFakeButtonEvent(X.dpy, btn, 0, 0);
      X.XFlush(X.dpy);
    }
  }
}

async function nativeType(text) {
  if (await waylandInputReady()) { await pyCall('type', { text }, 15000); return; }
  if (IS_WIN) {
    const w = getWin();
    for (const ch of String(text || '')) {
      const r = w.VkKeyScanW(ch.charCodeAt(0));
      if (r === -1) continue;
      const vk = r & 0xff, sh = (r >> 8) & 1;
      if (sh) w.keybd_event(0x10, 0, 0, 0);
      w.keybd_event(vk, 0, 0, 0);
      w.keybd_event(vk, 0, 2, 0);
      if (sh) w.keybd_event(0x10, 0, 2, 0);
    }
    return;
  }
  if (IS_LINUX) {
    const X = getX11();
    if (!X) throw new Error('Controle X11 indisponível.');
    for (const ch of String(text || '')) {
      const ks = ch === '\n' ? 0xFF0D : ch === ' ' ? 0x0020 : ch.charCodeAt(0);
      const kc = X.XKeysymToKeycode(X.dpy, ks);
      if (!kc) continue;
      X.XTestFakeKeyEvent(X.dpy, kc, 1, 0);
      X.XTestFakeKeyEvent(X.dpy, kc, 0, 0);
      X.XFlush(X.dpy);
    }
  }
}

async function nativePressKey(key, modifiers = []) {
  if (await waylandInputReady()) { await pyCall('key', { key, modifiers }, 5000); return; }
  if (IS_WIN) {
    const w = getWin();
    const resolve = (k) => {
      const low = String(k || '').trim().toLowerCase();
      if (WIN_VK[low]) return WIN_VK[low];
      if (/^[a-z0-9]$/i.test(low)) return low.toUpperCase().charCodeAt(0);
      throw new Error(`Tecla não suportada: ${k}`);
    };
    const mods = modifiers.map(resolve);
    const vk = resolve(key);
    for (const m of mods) w.keybd_event(m, 0, 0, 0);
    w.keybd_event(vk, 0, 0, 0);
    w.keybd_event(vk, 0, 2, 0);
    for (const m of mods.reverse()) w.keybd_event(m, 0, 2, 0);
    return;
  }
  if (IS_LINUX) {
    const X = getX11();
    if (!X) throw new Error('Controle X11 indisponível.');
    const kcOf = (k) => X.XKeysymToKeycode(X.dpy, X.XStringToKeysym(X11KeyName(k)));
    const mods = modifiers.map(kcOf).filter(Boolean);
    const kc = kcOf(key);
    if (!kc) throw new Error(`Tecla não suportada: ${key}`);
    for (const m of mods) X.XTestFakeKeyEvent(X.dpy, m, 1, 0);
    X.XTestFakeKeyEvent(X.dpy, kc, 1, 0);
    X.XTestFakeKeyEvent(X.dpy, kc, 0, 0);
    for (const m of mods.reverse()) X.XTestFakeKeyEvent(X.dpy, m, 0, 0);
    X.XFlush(X.dpy);
  }
}

/* ---------- Aprovação de ações ---------- */
function summarizeAction(name, args) {
  switch (name) {
    case 'view_screen': return 'Ver a tela';
    case 'view_region': return `Ampliar região (${args.left}, ${args.top})..(${args.right}, ${args.bottom})`;
    case 'move_mouse': return `Mover mouse para (${args.x}, ${args.y})`;
    case 'left_click': return args.x == null ? 'Clique esquerdo' : `Clicar em (${args.x}, ${args.y})`;
    case 'right_click': return args.x == null ? 'Clique direito' : `Clique direito em (${args.x}, ${args.y})`;
    case 'middle_click': return args.x == null ? 'Clique do meio' : `Clique do meio em (${args.x}, ${args.y})`;
    case 'double_click': return args.x == null ? 'Duplo clique' : `Duplo clique em (${args.x}, ${args.y})`;
    case 'drag': return `Arrastar de (${args.startX}, ${args.startY}) até (${args.endX}, ${args.endY})`;
    case 'scroll': return `Rolar ${args.direction || 'down'} (${args.amount || 3})`;
    case 'type_text': return `Digitar ${String(args.text || '').length} caracteres`;
    case 'press_key': return `Pressionar ${args.modifiers && args.modifiers.length ? args.modifiers.join('+') + '+' : ''}${args.key}`;
    case 'open_url': return `Abrir link ${args.url}`;
    case 'wait': return `Aguardar ${args.milliseconds || 1000} ms`;
    default: return name;
  }
}

function requestApproval(tool, args, summary, signal) {
  const id = crypto.randomUUID();
  emitEvent({ type: 'approval', id, tool, args, summary });
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolveApproval(id, false), 60000);
    const onAbort = () => resolveApproval(id, false);
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
    pendingApprovals.set(id, { resolve, timer, onAbort, signal });
  });
}

function resolveApproval(id, approved) {
  const p = pendingApprovals.get(id);
  if (!p) return false;
  pendingApprovals.delete(id);
  clearTimeout(p.timer);
  if (p.signal && p.onAbort) p.signal.removeEventListener('abort', p.onAbort);
  emitEvent({ type: 'approval-resolved', id, approved: !!approved });
  p.resolve(!!approved);
  return true;
}

function setWindowsPassThrough(on) {
  try {
    for (const w of BrowserWindow.getAllWindows()) {
      if (!w.isDestroyed() && w.isAlwaysOnTop()) w.setIgnoreMouseEvents(!!on, on ? { forward: true } : undefined);
    }
  } catch { /* */ }
}

async function executeTool(name, rawArgs, requireApproval, signal) {
  if (signal && signal.aborted) throw new Error('Tarefa interrompida.');
  const args = typeof rawArgs === 'string' ? (() => { try { return JSON.parse(rawArgs || '{}'); } catch { return {}; } })() : (rawArgs || {});
  const summary = summarizeAction(name, args);
  emitEvent({ type: 'progress', tool: name, summary });

  if (requireApproval && !READ_ONLY_TOOLS.has(name)) {
    const ok = await requestApproval(name, args, summary, signal);
    if (signal && signal.aborted) throw new Error('Tarefa interrompida.');
    if (!ok) return { text: `Usuário recusou: ${summary}` };
  }

  const mutating = !READ_ONLY_TOOLS.has(name);
  if (mutating) setWindowsPassThrough(true);
  try {
    switch (name) {
      case 'view_screen':
        return await capturePrimaryScreen(null);
      case 'view_region': {
        const reg = { left: Number(args.left), top: Number(args.top), right: Number(args.right), bottom: Number(args.bottom) };
        if (Object.values(reg).some((v) => !Number.isFinite(v) || v < 0 || v > 1000) || reg.right <= reg.left || reg.bottom <= reg.top) {
          throw new Error('Região inválida na grade 0..1000.');
        }
        return await capturePrimaryScreen(reg);
      }
      case 'move_mouse': {
        const pt = mapNormalizedToNative(args.x, args.y);
        await nativeMove(pt.x, pt.y);
        return await verifyAfter(`Mouse movido para (${Math.round(pt.x)}, ${Math.round(pt.y)}).`, 350);
      }
      case 'left_click':
      case 'right_click':
      case 'middle_click':
      case 'double_click': {
        const coords = args.x != null && args.y != null ? mapNormalizedToNative(args.x, args.y) : null;
        const btn = name === 'right_click' ? 'right' : name === 'middle_click' ? 'middle' : 'left';
        const cnt = name === 'double_click' ? 2 : 1;
        await nativeClick(btn, cnt, coords);
        return await verifyAfter(`${summary} concluído.`);
      }
      case 'drag': {
        const p1 = mapNormalizedToNative(args.startX, args.startY);
        const p2 = mapNormalizedToNative(args.endX, args.endY);
        await nativeDrag(p1.x, p1.y, p2.x, p2.y);
        return await verifyAfter(`${summary} concluído.`, 450);
      }
      case 'scroll': {
        const coords = args.x != null && args.y != null ? mapNormalizedToNative(args.x, args.y) : null;
        const dir = ['up', 'down', 'left', 'right'].includes(args.direction) ? args.direction : 'down';
        const amt = Math.min(20, Math.max(1, Math.round(Number(args.amount) || 3)));
        await nativeScroll(dir, amt, coords);
        return await verifyAfter(`Rolou ${dir} (${amt}).`, 400);
      }
      case 'type_text': {
        const txt = String(args.text || '');
        if (!txt) throw new Error('type_text precisa de texto.');
        await nativeType(txt);
        return await verifyAfter(`Digitou ${txt.length} caractere(s).`);
      }
      case 'press_key': {
        const mods = Array.isArray(args.modifiers) ? args.modifiers.map(String) : [];
        await nativePressKey(String(args.key || ''), mods);
        return await verifyAfter(`Tecla ${args.key} pressionada.`);
      }
      case 'open_url': {
        const u = new URL(String(args.url || ''));
        if (!['http:', 'https:'].includes(u.protocol)) throw new Error('Somente URLs http/https são permitidas.');
        await shell.openExternal(u.toString());
        return await verifyAfter(`Abri ${u.toString()} no navegador.`, 1000);
      }
      case 'wait': {
        const ms = Math.min(10000, Math.max(50, Number(args.milliseconds) || 1000));
        await new Promise((r) => setTimeout(r, ms));
        return await verifyAfter(`Aguardou ${ms} ms.`, 0);
      }
      default:
        throw new Error(`Ferramenta desconhecida: ${name}`);
    }
  } finally {
    if (mutating) setWindowsPassThrough(false);
  }
}

async function verifyAfter(text, delayMs = 300) {
  if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
  const shot = await capturePrimaryScreen(null);
  return { text: `${text} Verificação: ${shot.text}`, dataUrl: shot.dataUrl, base64: shot.base64 };
}

/* ---------- Roteador Multimodal de Visão (OpenComputer + Jase Vision AI) ---------- */
const CLOUD_BASES = {
  openai: 'https://api.openai.com/v1',
  gemini: 'https://generativelanguage.googleapis.com/v1beta/openai',
  groq: 'https://api.groq.com/openai/v1',
  venice: 'https://api.venice.ai/api/v1',
  openrouter: 'https://openrouter.ai/api/v1',
};

function pickGroqVisionModel() {
  return 'meta-llama/llama-4-scout-17b-16e-instruct';
}

function pickVeniceVisionModel(aiCfg) {
  const m = aiCfg && aiCfg.provider === 'venice' ? String(aiCfg.cloudModel || '').trim() : '';
  if (m && /qwen-3-8-27b|gemini-|grok-4|claude-|gpt-5|gpt-4|glm-5-3|mistral-small|llama-4|vision|vl/i.test(m)) return m;
  return 'qwen-3-8-27b';
}

function pickOpenRouterVisionModel(aiCfg) {
  const m = aiCfg && aiCfg.provider === 'openrouter' ? String(aiCfg.cloudModel || '').trim() : '';
  if (m && /gemini|claude|gpt-4o|gpt-5|grok-4|llama-4|vision|vl/i.test(m)) return m;
  return 'google/gemini-2.5-flash';
}

function resolveCloudflareVision(rawKey, aiCfg) {
  const raw = String(rawKey || '').trim();
  let acc = String((aiCfg && aiCfg.cloudflareAccountId) || '').trim();
  let tok = raw;
  const m = raw.match(/^([a-f0-9]{32})\s*[:|\/]\s*(.+)$/i);
  if (m) { acc = m[1].trim(); tok = m[2].trim(); }
  if (!acc || !tok) return null;
  const chosen = aiCfg && aiCfg.provider === 'cloudflare' && /llama-4-scout|vision/i.test(String(aiCfg.cloudModel || ''))
    ? String(aiCfg.cloudModel).trim()
    : '@cf/meta/llama-4-scout-17b-16e-instruct';
  return { kind: 'openai', provider: 'cloudflare', base: `https://api.cloudflare.com/client/v4/accounts/${acc}/ai/v1`, key: tok, model: chosen };
}

function pickOllamaVisionModel(models) {
  const pref = [/qwen.*vl/i, /qwen3\.5/i, /minicpm-v/i, /llama.*vision/i, /llava/i, /moondream/i, /gemma3/i];
  for (const re of pref) {
    const hit = (models || []).find((m) => re.test(m.name || ''));
    if (hit) return hit.name;
  }
  return '';
}

async function resolveVisionBackend(prefer = {}) {
  const oc = cfg();
  if (prefer.baseUrl || oc.baseUrl) {
    return {
      kind: 'openai',
      base: (prefer.baseUrl || oc.baseUrl).replace(/\/+$/, ''),
      key: prefer.apiKey || oc.apiKey || '',
      model: prefer.model || oc.model || 'Qwen/Qwen2.5-VL-7B-Instruct',
    };
  }
  const s = (C && C.getState && C.getState().settings) || {};
  const aiCfg = s.ai || {};
  const getKey = (p) => (C && C.getKey ? C.getKey(p) : '');

  // Se o usuário pediu Ollama explicitamente (ex.: jase-vision-ai com MiniCPM-V) ou Ollama tem VLM rodando
  if (prefer.ollamaModel || aiCfg.provider === 'ollama') {
    try {
      const r = await fetch('http://127.0.0.1:11434/api/tags', { signal: AbortSignal.timeout(1500) });
      if (r.ok) {
        const models = ((await r.json()).models || []);
        const vm = prefer.ollamaModel && models.some((m) => m.name === prefer.ollamaModel)
          ? prefer.ollamaModel
          : pickOllamaVisionModel(models);
        if (vm) return { kind: 'ollama', model: vm };
      }
    } catch { /* Ollama indisponível */ }
  }

  // Prioriza provedor selecionado se suporta visão, senão tenta Gemini -> Venice -> OpenRouter -> Cloudflare -> OpenAI -> Claude -> Groq -> Antigravity
  const order = [aiCfg.provider, 'gemini', 'venice', 'openrouter', 'cloudflare', 'openai', 'claude', 'groq'].filter((v, i, a) => v && v !== 'ollama' && a.indexOf(v) === i);
  for (const p of order) {
    const key = getKey(p);
    if (!key) continue;
    if (p === 'claude') {
      return { kind: 'claude', key, model: (aiCfg.provider === 'claude' && aiCfg.cloudModel) || 'claude-sonnet-5-5' };
    }
    if (p === 'gemini') {
      const m = aiCfg.provider === 'gemini' && aiCfg.cloudModel && /gemini/i.test(aiCfg.cloudModel)
        ? aiCfg.cloudModel : 'gemini-2.5-flash';
      return { kind: 'openai', provider: 'gemini', base: CLOUD_BASES.gemini, key, model: m };
    }
    if (p === 'venice') {
      return { kind: 'openai', provider: 'venice', base: CLOUD_BASES.venice, key, model: pickVeniceVisionModel(aiCfg) };
    }
    if (p === 'openrouter') {
      return { kind: 'openai', provider: 'openrouter', base: CLOUD_BASES.openrouter, key, model: pickOpenRouterVisionModel(aiCfg) };
    }
    if (p === 'cloudflare') {
      const cf = resolveCloudflareVision(key, aiCfg);
      if (cf) return cf;
    }
    if (p === 'openai') {
      const m = aiCfg.provider === 'openai' && aiCfg.cloudModel ? aiCfg.cloudModel : 'gpt-4o-mini';
      return { kind: 'openai', provider: 'openai', base: CLOUD_BASES.openai, key, model: m };
    }
    if (p === 'groq') {
      return { kind: 'openai', provider: 'groq', base: CLOUD_BASES.groq, key, model: pickGroqVisionModel() };
    }
  }

  // Fallback para Google Antigravity CLI se habilitado
  if (C && C.antigravityReady && C.antigravityReady()) {
    return { kind: 'antigravity' };
  }
  return null;
}

async function visionComplete(backend, messages, tools = null, signal = null) {
  if (backend.kind === 'claude') {
    const Anthropic = require('@anthropic-ai/sdk');
    const client = new (Anthropic.default || Anthropic)({ apiKey: backend.key });
    const sys = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
    const claudeMsgs = messages.filter((m) => m.role !== 'system').map((m) => {
      if (Array.isArray(m.content)) {
        return {
          role: m.role === 'tool' ? 'user' : m.role,
          content: m.content.map((b) => {
            if (b.type === 'image_url' && b.image_url && b.image_url.url) {
              const m2 = b.image_url.url.match(/^data:(image\/\w+);base64,(.+)$/);
              if (m2) return { type: 'image', source: { type: 'base64', media_type: m2[1], data: m2[2] } };
            }
            return b.type === 'text' ? { type: 'text', text: b.text } : b;
          }),
        };
      }
      if (m.role === 'tool') return { role: 'user', content: [{ type: 'tool_result', tool_use_id: m.tool_call_id, content: String(m.content || '') }] };
      if (m.tool_calls) {
        return {
          role: 'assistant',
          content: m.tool_calls.map((tc) => ({
            type: 'tool_use',
            id: tc.id,
            name: tc.function.name,
            input: (() => { try { return JSON.parse(tc.function.arguments || '{}'); } catch { return {}; } })(),
          })),
        };
      }
      return { role: m.role, content: String(m.content || '') };
    });
    const req = { model: backend.model, max_tokens: 2048, system: sys, messages: claudeMsgs };
    if (tools && tools.length) {
      req.tools = tools.map((t) => ({ name: t.function.name, description: t.function.description, input_schema: t.function.parameters }));
    }
    const r = await client.messages.create(req);
    const tcalls = r.content.filter((b) => b.type === 'tool_use').map((b) => ({
      id: b.id,
      function: { name: b.name, arguments: JSON.stringify(b.input || {}) },
    }));
    const text = r.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
    return { role: 'assistant', content: text, tool_calls: tcalls.length ? tcalls : undefined };
  }

  if (backend.kind === 'ollama') {
    const oMsgs = messages.map((m) => {
      if (Array.isArray(m.content)) {
        const txt = m.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
        const imgs = m.content.filter((b) => b.type === 'image_url').map((b) => String(b.image_url.url || '').split(',').pop()).filter(Boolean);
        return { role: m.role, content: txt, ...(imgs.length ? { images: imgs } : {}) };
      }
      return { role: m.role, content: String(m.content || ''), ...(m.tool_calls ? { tool_calls: m.tool_calls } : {}) };
    });
    const body = { model: backend.model, messages: oMsgs, stream: false, options: { temperature: 0.2, num_ctx: 8192 } };
    if (tools && tools.length) body.tools = tools;
    const r = await fetch('http://127.0.0.1:11434/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(90000)]) : AbortSignal.timeout(90000),
    });
    const j = await r.json();
    if (!r.ok || j.error) throw new Error(j.error || `Ollama HTTP ${r.status}`);
    const msg = j.message || {};
    const tcalls = (msg.tool_calls || []).map((tc, i) => ({
      id: tc.id || `call_${i}_${Date.now()}`,
      function: {
        name: tc.function && tc.function.name,
        arguments: typeof (tc.function && tc.function.arguments) === 'string'
          ? tc.function.arguments
          : JSON.stringify((tc.function && tc.function.arguments) || {}),
      },
    }));
    return { role: 'assistant', content: msg.content || '', tool_calls: tcalls.length ? tcalls : undefined };
  }

  // OpenAI-compatible (Gemini, OpenAI, Groq, vLLM)
  const body = {
    model: backend.model,
    messages,
    temperature: 0.2,
    max_tokens: 2048,
    ...(tools && tools.length ? { tools, tool_choice: 'auto' } : {}),
  };
  const r = await fetch(`${backend.base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(backend.key ? { Authorization: `Bearer ${backend.key}` } : {}),
    },
    body: JSON.stringify(body),
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(90000)]) : AbortSignal.timeout(90000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const errObj = Array.isArray(j) ? (j[0] || {}).error : j.error;
    throw new Error((errObj && (errObj.message || errObj)) || `HTTP ${r.status}`);
  }
  return (j.choices && j.choices[0] && j.choices[0].message) || { role: 'assistant', content: '' };
}

async function analyzeImageWithPrompt(imageBase64, promptText, prefer = {}) {
  const backend = await resolveVisionBackend(prefer);
  if (!backend) {
    return { ok: false, error: 'Nenhuma IA com visão está configurada (conecte Gemini, ChatGPT, Claude, Groq ou Ollama com modelo de visão).' };
  }
  const dataUrl = imageBase64.startsWith('data:') ? imageBase64 : `data:image/jpeg;base64,${imageBase64}`;
  if (backend.kind === 'antigravity') {
    const tmpDir = path.join(os.tmpdir(), 'furana-vision');
    fs.mkdirSync(tmpDir, { recursive: true });
    const imgPath = path.join(tmpDir, `frame-${Date.now()}.jpg`);
    fs.writeFileSync(imgPath, Buffer.from(dataUrl.split(',').pop(), 'base64'));
    try {
      const ag = require('./antigravity');
      const r = await ag.run(`Leia a imagem em ${imgPath} e responda em português do Brasil: ${promptText}`, { timeoutSec: 90, autoApprove: true });
      return r && r.ok ? { ok: true, text: r.text, model: r.model || 'Antigravity' } : { ok: false, error: (r && r.error) || 'Antigravity não conseguiu analisar.' };
    } finally {
      try { fs.rmSync(imgPath, { force: true }); } catch { /* */ }
    }
  }
  const msg = await visionComplete(backend, [
    { role: 'system', content: 'Você é o assistente Furana. Responda sempre em português do Brasil, de forma clara, precisa e concisa.' },
    { role: 'user', content: [{ type: 'text', text: promptText }, { type: 'image_url', image_url: { url: dataUrl } }] },
  ]);
  return { ok: true, text: String(msg.content || '').trim(), model: backend.model };
}

/* ---------- API de alto nível para o Furana ---------- */
async function analyzeScreen(question = 'Descreva o que está aparecendo na minha tela agora.') {
  const shot = await capturePrimaryScreen(null);
  const res = await analyzeImageWithPrompt(shot.dataUrl, question);
  return { ...res, dataUrl: shot.dataUrl, width: shot.width, height: shot.height };
}

async function runTask(goal, opts = {}) {
  if (busy) return { ok: false, text: 'O controle de tela já está executando outra tarefa.' };
  const backend = await resolveVisionBackend(opts);
  if (!backend || backend.kind === 'antigravity') {
    return {
      ok: false,
      text: 'Para controlar a tela em tempo real com OpenComputer, conecte o Gemini, ChatGPT, Claude, Groq ou um modelo multimodal local (Ollama / vLLM) em Configurações → Cérebro.',
    };
  }

  busy = true;
  activeAbort = new AbortController();
  const signal = activeAbort.signal;
  const c = cfg();
  const maxSteps = Math.max(1, Math.min(35, Number(opts.maxSteps || c.maxToolSteps) || 20));
  const requireApproval = opts.requireApproval !== undefined ? !!opts.requireApproval : c.permissionMode === 'ask';

  try {
    emitEvent({ type: 'start', goal });
    if (IS_WAYLAND && !portalReady) await initPortal();
    const initial = await capturePrimaryScreen(null);
    emitEvent({ type: 'frame', dataUrl: initial.dataUrl, width: initial.width, height: initial.height });

    const baseMessages = [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: String(goal || '').trim() },
    ];
    let messages = [
      ...baseMessages,
      {
        role: 'user',
        content: [
          { type: 'text', text: `Captura inicial da tela (${initial.width}x${initial.height}). Grade 0..1000:` },
          { type: 'image_url', image_url: { url: initial.dataUrl } },
        ],
      },
    ];

    const ledger = [];
    for (let step = 0; step <= maxSteps; step++) {
      if (signal.aborted) throw new Error('Tarefa interrompida pelo usuário.');
      const assistant = await visionComplete(backend, messages, OC_TOOLS, signal);
      if (!assistant.tool_calls || !assistant.tool_calls.length) {
        const text = String(assistant.content || '').trim() || 'Concluído.';
        emitEvent({ type: 'done', text });
        return { ok: true, text, steps: ledger };
      }

      const qCall = assistant.tool_calls.find((tc) => tc.function && tc.function.name === 'ask_user');
      if (qCall) {
        let q = 'Preciso de mais detalhes para continuar.';
        try { q = JSON.parse(qCall.function.arguments || '{}').question || q; } catch { /* */ }
        emitEvent({ type: 'done', text: q });
        return { ok: true, text: q, steps: ledger };
      }

      if (step === maxSteps) throw new Error('Limite máximo de passos atingido.');

      let latestShot = null;
      const toolMsgs = [];
      const roundLog = [];
      for (const tc of assistant.tool_calls) {
        if (signal.aborted) throw new Error('Tarefa interrompida pelo usuário.');
        const fn = tc.function || {};
        try {
          const out = await executeTool(fn.name, fn.arguments, requireApproval, signal);
          toolMsgs.push({ role: 'tool', tool_call_id: tc.id, content: out.text });
          roundLog.push(`${fn.name}: ${out.text}`);
          if (out.dataUrl) {
            latestShot = out.dataUrl;
            emitEvent({ type: 'frame', dataUrl: out.dataUrl, width: out.width, height: out.height });
          }
        } catch (e) {
          const errTxt = `Erro: ${e.message || e}`;
          toolMsgs.push({ role: 'tool', tool_call_id: tc.id, content: errTxt });
          roundLog.push(`${fn.name}: ${errTxt}`);
        }
      }

      messages = [...baseMessages];
      if (ledger.length) {
        messages.push({ role: 'user', content: `Histórico compacto das ações já realizadas:\n${ledger.slice(-20).join('\n')}` });
      }
      messages.push(assistant, ...toolMsgs);
      if (latestShot) {
        messages.push({
          role: 'user',
          content: [
            { type: 'text', text: 'Imagem mais recente da tela após a última ação (grade 0..1000):' },
            { type: 'image_url', image_url: { url: latestShot } },
          ],
        });
      }
      ledger.push(...roundLog);
    }
    return { ok: true, text: 'Concluído.', steps: ledger };
  } catch (e) {
    const err = String((e && e.message) || e);
    emitEvent({ type: 'error', error: err });
    return { ok: false, text: err };
  } finally {
    busy = false;
    activeAbort = null;
  }
}

function abort() {
  try { activeAbort && activeAbort.abort(); } catch { /* */ }
  for (const id of [...pendingApprovals.keys()]) resolveApproval(id, false);
}

function startLive(intervalMs = 1200) {
  stopLive();
  const ms = Math.max(500, Math.min(5000, Number(intervalMs) || 1200));
  const tick = async () => {
    try {
      const cap = await capturePrimaryScreen(null);
      emitEvent({ type: 'live-frame', dataUrl: cap.dataUrl, width: cap.width, height: cap.height, source: cap.source });
    } catch (e) {
      emitEvent({ type: 'live-error', error: String((e && e.message) || e) });
    }
  };
  tick();
  liveTimer = setInterval(tick, ms);
  return { ok: true };
}

function stopLive() {
  if (liveTimer) clearInterval(liveTimer);
  liveTimer = null;
  return { ok: true };
}

function status() {
  const c = cfg();
  return {
    enabled: c.enabled !== false,
    wayland: IS_WAYLAND,
    portalReady,
    inputMode,
    busy,
    live: !!liveTimer,
    permissionMode: c.permissionMode || 'auto',
    maxToolSteps: Number(c.maxToolSteps) || 20,
    hasRestoreToken: !!c.restoreToken,
    lastFrameAt: lastCapture ? lastCapture.at : 0,
  };
}

function shutdown() {
  stopLive();
  abort();
  try {
    if (pyProc && !pyProc.killed) {
      pyProc.stdin.write(JSON.stringify({ id: ++pyReqId, cmd: 'close' }) + '\n');
      setTimeout(() => { try { pyProc && pyProc.kill(); } catch { /* */ } }, 300);
    }
  } catch { /* */ }
}

async function remoteInput(cmd) {
  const c = cmd || {};
  const act = String(c.action || '').toLowerCase();
  const disp = screen.getPrimaryDisplay();
  const b = (disp && disp.bounds) || { x: 0, y: 0, width: 1920, height: 1080 };
  const scale = (disp && disp.scaleFactor) || 1;
  const toAbs = (rawX, rawY, isNorm01) => {
    const x = isNorm01 ? Math.max(0, Math.min(1, Number(rawX))) * 1000 : Math.max(0, Math.min(1000, Number(rawX)));
    const y = isNorm01 ? Math.max(0, Math.min(1, Number(rawY))) * 1000 : Math.max(0, Math.min(1000, Number(rawY)));
    if (lastCapture && lastCapture.targetWidth > 0 && lastCapture.targetHeight > 0) {
      return {
        x: Math.round(lastCapture.targetLeft + scaleCoordinate(x, 1001, lastCapture.targetWidth)),
        y: Math.round(lastCapture.targetTop + scaleCoordinate(y, 1001, lastCapture.targetHeight)),
      };
    }
    return {
      x: Math.round(b.x + (x / 1000) * b.width * (IS_WIN ? scale : 1)),
      y: Math.round(b.y + (y / 1000) * b.height * (IS_WIN ? scale : 1)),
    };
  };
  const readPoint = () => {
    if (c.nx != null && c.ny != null) return toAbs(c.nx, c.ny, true);
    if (c.x != null && c.y != null) return toAbs(c.x, c.y, false);
    return null;
  };

  if (act === 'move') {
    const p = readPoint();
    if (!p) return { ok: false, error: 'Coordenadas ausentes' };
    await nativeMove(p.x, p.y);
    return { ok: true, x: p.x, y: p.y };
  }
  if (act === 'move_rel') {
    const cur = screen.getCursorScreenPoint ? screen.getCursorScreenPoint() : { x: Math.round(b.width / 2), y: Math.round(b.height / 2) };
    const nx = Math.max(b.x, Math.min(b.x + b.width - 1, Math.round(cur.x + (Number(c.dx) || 0))));
    const ny = Math.max(b.y, Math.min(b.y + b.height - 1, Math.round(cur.y + (Number(c.dy) || 0))));
    await nativeMove(nx, ny);
    return { ok: true, x: nx, y: ny };
  }
  if (act === 'click') {
    const coords = readPoint();
    const btn = c.button === 'right' ? 'right' : c.button === 'middle' ? 'middle' : 'left';
    await nativeClick(btn, 1, coords);
    return { ok: true };
  }
  if (act === 'double_click') {
    const coords = readPoint();
    await nativeClick('left', 2, coords);
    return { ok: true };
  }
  if (act === 'drag') {
    const p1 = (c.nx1 != null && c.ny1 != null) ? toAbs(c.nx1, c.ny1, true) : toAbs(c.x1, c.y1, false);
    const p2 = (c.nx2 != null && c.ny2 != null) ? toAbs(c.nx2, c.ny2, true) : toAbs(c.x2, c.y2, false);
    await nativeDrag(p1.x, p1.y, p2.x, p2.y);
    return { ok: true };
  }
  if (act === 'scroll') {
    const coords = readPoint();
    const dy = c.dy != null ? Number(c.dy) : (c.delta != null ? -Number(c.delta) : 0);
    const dx = Number(c.dx) || 0;
    if (Math.abs(dy) >= Math.abs(dx)) {
      const dir = c.direction || (dy < 0 ? 'up' : 'down');
      await nativeScroll(dir, Math.min(12, Math.max(1, Math.round(Math.abs(dy) || Number(c.amount) || 3))), coords);
    } else {
      const dir = c.direction || (dx < 0 ? 'left' : 'right');
      await nativeScroll(dir, Math.min(12, Math.max(1, Math.round(Math.abs(dx) || Number(c.amount) || 3))), coords);
    }
    return { ok: true };
  }
  if (act === 'type') {
    const txt = String(c.text || '');
    if (!txt) return { ok: true };
    // Para textos com acentos/UTF-8 (PT-BR, emojis) ou textos longos, usa clipboard + Ctrl+V para 100% de fidelidade
    if (/[^\x20-\x7e]/.test(txt) || txt.length > 24) {
      try {
        const { clipboard } = require('electron');
        if (clipboard && typeof clipboard.writeText === 'function') {
          const prev = clipboard.readText();
          clipboard.writeText(txt);
          await new Promise((r) => setTimeout(r, 35));
          await nativePressKey('v', ['ctrl']);
          setTimeout(() => { try { if (prev !== undefined) clipboard.writeText(prev); } catch { /* */ } }, 350);
          return { ok: true, mode: 'clipboard' };
        }
      } catch { /* fallback nativeType */ }
    }
    await nativeType(txt);
    return { ok: true, mode: 'native' };
  }
  if (act === 'key') {
    const raw = String(c.combo || c.key || '').trim();
    if (!raw) return { ok: false, error: 'Tecla vazia' };
    const parts = raw.split('+').map((s) => s.trim()).filter(Boolean);
    const key = parts.pop();
    const mods = parts.map((m) => {
      const l = m.toLowerCase();
      if (l === 'control') return 'ctrl';
      if (l === 'win' || l === 'meta' || l === 'cmd') return 'super';
      return l;
    });
    await nativePressKey(key, mods);
    return { ok: true };
  }
  return { ok: false, error: 'Ação remota desconhecida: ' + act };
}

function init(ctx) {
  C = ctx;
}

module.exports = {
  init,
  status,
  initPortal,
  capturePrimaryScreen,
  captureScreenBuffer,
  analyzeScreen,
  analyzeImageWithPrompt,
  runTask,
  executeTool,
  remoteInput,
  resolveApproval,
  abort,
  startLive,
  stopLive,
  shutdown,
  resolveVisionBackend,
};
