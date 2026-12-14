// Prende janelas à camada da área de trabalho (abaixo de todos os apps, visíveis no "Mostrar área de trabalho").
let api = null;
try {
  const koffi = require('koffi');
  const u = koffi.load('user32.dll');
  const EnumProc = koffi.proto('bool __stdcall EnumProc(intptr hwnd, intptr lparam)');
  const RECT = koffi.struct('RECT', { left: 'long', top: 'long', right: 'long', bottom: 'long' });
  api = {
    koffi, EnumProc, RECT,
    GetForegroundWindow: u.func('intptr __stdcall GetForegroundWindow()'),
    GetWindowRect: u.func('bool __stdcall GetWindowRect(intptr hwnd, _Out_ RECT *rect)'),
    GetClassNameW: u.func('int __stdcall GetClassNameW(intptr hwnd, _Out_ uint16_t *buf, int max)'),
    FindWindowW: u.func('intptr __stdcall FindWindowW(str16 cls, str16 name)'),
    FindWindowExW: u.func('intptr __stdcall FindWindowExW(intptr parent, intptr after, str16 cls, str16 name)'),
    EnumWindows: u.func('bool __stdcall EnumWindows(EnumProc *cb, intptr lparam)'),
    SetWindowLongPtrW: u.func('intptr __stdcall SetWindowLongPtrW(intptr hwnd, int idx, intptr val)'),
    SetWindowPos: u.func('bool __stdcall SetWindowPos(intptr hwnd, intptr after, int x, int y, int cx, int cy, uint flags)'),
    IsWindow: u.func('bool __stdcall IsWindow(intptr hwnd)'),
    keybd_event: u.func('void __stdcall keybd_event(uint8 vk, uint8 scan, uint32 flags, uintptr extra)'),
    GetAsyncKeyState: u.func('int16 __stdcall GetAsyncKeyState(int vk)'),
    SetCursorPos: u.func('bool __stdcall SetCursorPos(int x, int y)'),
    ShowCursor: u.func('int __stdcall ShowCursor(bool show)'),
    ShowWindow: u.func('bool __stdcall ShowWindow(intptr hwnd, int cmd)'),
    GetWindowTextW: u.func('int __stdcall GetWindowTextW(intptr hwnd, _Out_ uint16_t *buf, int max)'),
    IsWindowVisible: u.func('bool __stdcall IsWindowVisible(intptr hwnd)'),
    SendMessageTimeoutW: u.func('intptr __stdcall SendMessageTimeoutW(intptr hwnd, uint msg, uintptr w, intptr l, uint flags, uint timeout, _Out_ uintptr *res)'),
    SetForegroundWindow: u.func('bool __stdcall SetForegroundWindow(intptr hwnd)'),
    IsIconic: u.func('bool __stdcall IsIconic(intptr hwnd)'),
    MapVirtualKeyW: u.func('uint __stdcall MapVirtualKeyW(uint code, uint type)'),
  };
} catch (e) { api = null; }

let owner = 0;
function findDesktop() {
  if (!api) return 0;
  const progman = api.FindWindowW('Progman', null);
  if (!progman) return 0;
  try { api.SendMessageTimeoutW(progman, 0x052C, 0xD, 0x1, 0, 1000, [0]); } catch { /* */ }
  if (api.FindWindowExW(progman, 0, 'SHELLDLL_DefView', null)) return progman;
  let found = 0;
  const cb = api.koffi.register((hwnd) => {
    if (api.FindWindowExW(hwnd, 0, 'SHELLDLL_DefView', null)) { found = hwnd; return false; }
    return true;
  }, api.koffi.pointer(api.EnumProc));
  try { api.EnumWindows(cb, 0); } finally { api.koffi.unregister(cb); }
  return found || progman;
}
const hwndOf = (win) => { const b = win.getNativeWindowHandle(); return b.length >= 8 ? Number(b.readBigUInt64LE(0)) : b.readUInt32LE(0); };

function ensureOwner() {
  if (!api) return 0;
  if (!owner || !api.IsWindow(owner)) owner = findDesktop();
  return owner;
}
function pin(win) {
  if (!api || !win || win.isDestroyed()) return false;
  const o = ensureOwner(); if (!o) return false;
  const h = hwndOf(win);
  api.SetWindowLongPtrW(h, -8, o); // GWLP_HWNDPARENT = dono
  api.SetWindowPos(h, 1, 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0010); // HWND_BOTTOM, NOSIZE|NOMOVE|NOACTIVATE
  return true;
}
function unpin(win) {
  if (!api || !win || win.isDestroyed()) return;
  api.SetWindowLongPtrW(hwndOf(win), -8, 0);
}
function sendToBack(win) {
  if (!api || !win || win.isDestroyed()) return;
  api.SetWindowPos(hwndOf(win), 1, 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0010);
}
// tecla virtual (volume/mídia): pressiona e solta
function tapKey(vk) { if (!api) return; api.keybd_event(vk, 0, 1, 0); api.keybd_event(vk, 0, 1 | 2, 0); }
// tecla comum (Enter, Tab…): pressiona e solta, sem a marca de tecla estendida
function pressKey(vk) { if (!api) return; api.keybd_event(vk, 0, 0, 0); api.keybd_event(vk, 0, 2, 0); }
// título da janela que está na frente
function foregroundTitle() { if (!api) return ''; try { const h = api.GetForegroundWindow(); if (!h) return ''; const b = new Uint16Array(300); const n = api.GetWindowTextW(h, b, 300); return String.fromCharCode(...b.slice(0, n)); } catch { return ''; } }
// combinação (ex.: Win+H): aperta todas e solta na ordem inversa
function combo(vks) { if (!api) return; for (const v of vks) api.keybd_event(v, 0, v === 0x5B ? 1 : 0, 0); for (const v of [...vks].reverse()) api.keybd_event(v, 0, (v === 0x5B ? 1 : 0) | 2, 0); }
// combinação de comando de voz (Alt+N+1…): igual a combo, mas manda também o código físico da tecla —
// programas de câmera, jogos e o OBS às vezes só reconhecem o atalho com ele
const EXT_VK = new Set([0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x28, 0x2D, 0x2E, 0x5B]);
function comboKeys(vks) {
  if (!api) return; const sc = (v) => { try { return api.MapVirtualKeyW(v, 0) & 0xff; } catch { return 0; } };
  const fl = (v) => (EXT_VK.has(v) ? 1 : 0);
  for (const v of vks) api.keybd_event(v, sc(v), fl(v), 0);
  for (const v of [...vks].reverse()) api.keybd_event(v, sc(v), fl(v) | 2, 0);
}
// tecla está pressionada agora?
const VK = { Alt: 0x12, Ctrl: 0x11, Shift: 0x10, Win: 0x5B };
function isDown(name) { if (!api) return false; const vk = typeof name === 'number' ? name : (VK[name] || 0x12); return (api.GetAsyncKeyState(vk) & 0x8000) !== 0; }
// existe um app em tela cheia na frente? (jogos, vídeos) — em pixels físicos
function fullscreenRect(ownHwnds) {
  if (!api) return null;
  try {
    const h = api.GetForegroundWindow(); if (!h || ownHwnds.includes(h)) return null;
    const buf = new Uint16Array(64); const n = api.GetClassNameW(h, buf, 64); const cls = String.fromCharCode(...buf.slice(0, n));
    if (/^(Progman|WorkerW|Shell_TrayWnd|Windows\.UI\.Core\.CoreWindow)$/.test(cls)) return null;
    const r = {}; api.GetWindowRect(h, r); return r;
  } catch { return null; }
}
// prende o ponteiro num ponto por um tempo (brincadeira do monstrinho)
let lockT = null;
function lockCursor(x, y, ms) {
  if (!api) return; clearInterval(lockT); const until = Date.now() + ms;
  lockT = setInterval(() => { try { api.SetCursorPos(x, y); } catch { /* */ } if (Date.now() > until) { clearInterval(lockT); lockT = null; } }, 10);
}
function unlockCursor() { clearInterval(lockT); lockT = null; }
// janela que está na frente (handle + classe + retângulo)
function foreground() {
  if (!api) return null;
  try { const h = api.GetForegroundWindow(); if (!h) return null; const buf = new Uint16Array(64); const n = api.GetClassNameW(h, buf, 64); const r = {}; api.GetWindowRect(h, r); return { h, cls: String.fromCharCode(...buf.slice(0, n)), r }; } catch { return null; }
}
// janelas visíveis com título (para achar a janela nova do navegador)
function topWindows() {
  if (!api) return []; const out = [];
  const cb = api.koffi.register((hwnd) => { try { if (api.IsWindowVisible(hwnd)) { const b = new Uint16Array(300); const n = api.GetWindowTextW(hwnd, b, 300); if (n > 0) out.push({ h: hwnd, title: String.fromCharCode(...b.slice(0, n)) }); } } catch { /* */ } return true; }, api.koffi.pointer(api.EnumProc));
  try { api.EnumWindows(cb, 0); } finally { api.koffi.unregister(cb); }
  return out;
}
// leva uma janela para outro monitor e maximiza (rect em pixels físicos)
function moveWindow(h, rect, maximize = true) {
  if (!api || !h) return false;
  try { api.ShowWindow(h, 9); api.SetWindowPos(h, 0, rect.x, rect.y, rect.width, rect.height, 0x0004 | 0x0040); if (maximize) api.ShowWindow(h, 3); return true; } catch { return false; }
}
// rotinas: minimizar uma janela e trazer uma janela para a frente (restaura se estiver minimizada)
function minimize(h) { if (!api || !h) return false; try { return api.ShowWindow(h, 6); } catch { return false; } }
function focusWin(h) {
  if (!api || !h) return false;
  try { if (api.IsIconic(h)) api.ShowWindow(h, 9); else api.ShowWindow(h, 5); tapKey(0x12); return api.SetForegroundWindow(h); } catch { return false; } // Alt solto: o Windows deixa trocar o foco
}
module.exports = { minimize, focusWin, topWindows, foreground, moveWindow, lockCursor, unlockCursor, available: () => !!api, pin, unpin, sendToBack, tapKey, pressKey, foregroundTitle, combo, comboKeys, isDown, fullscreenRect, hwndOf, reset: () => { owner = 0; } };
