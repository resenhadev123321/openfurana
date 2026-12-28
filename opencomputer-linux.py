#!/usr/bin/env python3
"""
Bridge de captura de tela e controle em tempo real no Linux Wayland/GNOME
via XDG Desktop Portal (RemoteDesktop + ScreenCast + PipeWire/GStreamer).
Comunica por linhas JSON via stdin/stdout com o opencomputer.js.
"""
import base64
import json
import os
import sys
import threading
import time
import uuid

import gi

gi.require_version("Gio", "2.0")
gi.require_version("GLib", "2.0")
gi.require_version("Gst", "1.0")
from gi.repository import Gio, GLib, Gst  # noqa: E402

Gst.init(None)

PORTAL_BUS = "org.freedesktop.portal.Desktop"
PORTAL_PATH = "/org/freedesktop/portal/desktop"
RD_IFACE = "org.freedesktop.portal.RemoteDesktop"
SC_IFACE = "org.freedesktop.portal.ScreenCast"
REQ_IFACE = "org.freedesktop.portal.Request"

BTN_CODES = {
    "left": 0x110,    # BTN_LEFT (272)
    "right": 0x111,   # BTN_RIGHT (273)
    "middle": 0x112,  # BTN_MIDDLE (274)
}

KEYSYM_MAP = {
    "enter": 0xFF0D,
    "return": 0xFF0D,
    "escape": 0xFF1B,
    "esc": 0xFF1B,
    "tab": 0xFF09,
    "backspace": 0xFF08,
    "delete": 0xFFFF,
    "del": 0xFFFF,
    "space": 0x0020,
    "up": 0xFF52,
    "down": 0xFF54,
    "left": 0xFF51,
    "right": 0xFF53,
    "home": 0xFF50,
    "end": 0xFF57,
    "pageup": 0xFF55,
    "pagedown": 0xFF56,
    "control": 0xFFE3,
    "ctrl": 0xFFE3,
    "alt": 0xFFE9,
    "shift": 0xFFE1,
    "meta": 0xFFEB,
    "super": 0xFFEB,
    "command": 0xFFEB,
    "win": 0xFFEB,
    "f1": 0xFFBE,
    "f2": 0xFFBF,
    "f3": 0xFFC0,
    "f4": 0xFFC1,
    "f5": 0xFFC2,
    "f6": 0xFFC3,
    "f7": 0xFFC4,
    "f8": 0xFFC5,
    "f9": 0xFFC6,
    "f10": 0xFFC7,
    "f11": 0xFFC8,
    "f12": 0xFFC9,
}


def keysym_for_char(ch: str) -> int:
    if ch == "\n" or ch == "\r":
        return 0xFF0D
    if ch == "\t":
        return 0xFF09
    cp = ord(ch)
    if 0x20 <= cp <= 0x7E:
        return cp
    return 0x01000000 | cp


def resolve_keysym(name: str) -> int:
    low = str(name or "").strip().lower()
    if low in KEYSYM_MAP:
        return KEYSYM_MAP[low]
    if len(name) == 1:
        return keysym_for_char(name)
    raise ValueError(f"Unsupported key: {name}")


class PortalController:
    def __init__(self):
        self.bus = Gio.bus_get_sync(Gio.BusType.SESSION, None)
        self.sender = self.bus.get_unique_name().lstrip(":").replace(".", "_")
        self.session_path = None
        self.stream_id = None
        self.stream_w = 1920
        self.stream_h = 1080
        self.restore_token = ""
        self.pipeline = None
        self.appsink = None
        self.pw_fd = None
        self._cap_stop = threading.Event()
        self._cap_thread = None
        self._frame_lock = threading.Lock()
        self._first_frame = threading.Event()
        self.last_frame_b64 = ""
        self.loop = GLib.MainLoop()
        self._loop_thread = threading.Thread(target=self.loop.run, daemon=True)
        self._loop_thread.start()

    def _portal_req(self, iface: str, method: str, builder_fn):
        token = "furana_" + uuid.uuid4().hex[:12]
        expected_path = f"/org/freedesktop/portal/desktop/request/{self.sender}/{token}"
        done = threading.Event()
        result = {"code": -1, "data": {}}

        def on_signal(_conn, _sender, _obj, _iface, _sig, params):
            code, data = params.unpack()
            result["code"] = int(code)
            result["data"] = data or {}
            done.set()

        sub_id = self.bus.signal_subscribe(
            PORTAL_BUS,
            REQ_IFACE,
            "Response",
            expected_path,
            None,
            Gio.DBusSignalFlags.NONE,
            on_signal,
        )
        try:
            variant = builder_fn(token)
            self.bus.call_sync(
                PORTAL_BUS,
                PORTAL_PATH,
                iface,
                method,
                variant,
                GLib.VariantType("(o)"),
                Gio.DBusCallFlags.NONE,
                -1,
                None,
            )
            if not done.wait(90.0):
                raise TimeoutError(f"Timeout aguardando aprovação em {iface}.{method}")
            if result["code"] != 0:
                raise RuntimeError(f"Permissão negada ou cancelada ({result['code']})")
            return result["data"]
        finally:
            self.bus.signal_unsubscribe(sub_id)

    def ensure_session(self, restore_token: str = ""):
        if self.session_path and self.stream_id is not None and self.appsink is not None:
            return {
                "ok": True,
                "stream_id": self.stream_id,
                "width": self.stream_w,
                "height": self.stream_h,
                "restore_token": self.restore_token,
            }

        token_file = os.path.expanduser("~/.config/furana/wayland_remotedesktop.token")
        os.makedirs(os.path.dirname(token_file), exist_ok=True)
        tok = str(restore_token or "").strip()
        if not tok and os.path.exists(token_file):
            try:
                tok = open(token_file, "r", encoding="utf-8").read().strip()
            except Exception:
                tok = ""

        try:
            return self._open_portal_session(tok)
        except Exception:
            if tok:
                try:
                    if os.path.exists(token_file):
                        os.remove(token_file)
                except Exception:
                    pass
                return self._open_portal_session("")
            raise

    def _open_portal_session(self, restore_token: str = ""):
        self.close()
        sess_tok = "fsess_" + uuid.uuid4().hex[:10]
        token_file = os.path.expanduser("~/.config/furana/wayland_remotedesktop.token")

        data = self._portal_req(
            RD_IFACE,
            "CreateSession",
            lambda tok: GLib.Variant(
                "(a{sv})",
                ({
                    "handle_token": GLib.Variant("s", tok),
                    "session_handle_token": GLib.Variant("s", sess_tok),
                },),
            ),
        )
        self.session_path = data["session_handle"]

        rd_opts = lambda tok: GLib.Variant(
            "(oa{sv})",
            (
                self.session_path,
                {
                    "handle_token": GLib.Variant("s", tok),
                    "types": GLib.Variant("u", 3),        # Keyboard (1) | Pointer (2)
                    "persist_mode": GLib.Variant("u", 2), # Persistent
                    **(
                        {"restore_token": GLib.Variant("s", restore_token)}
                        if restore_token
                        else {}
                    ),
                },
            ),
        )
        self._portal_req(RD_IFACE, "SelectDevices", rd_opts)

        self._portal_req(
            SC_IFACE,
            "SelectSources",
            lambda tok: GLib.Variant(
                "(oa{sv})",
                (
                    self.session_path,
                    {
                        "handle_token": GLib.Variant("s", tok),
                        "types": GLib.Variant("u", 1),       # Monitor
                        "multiple": GLib.Variant("b", False),
                        "cursor_mode": GLib.Variant("u", 2), # Embedded cursor
                    },
                ),
            ),
        )

        start_data = self._portal_req(
            RD_IFACE,
            "Start",
            lambda tok: GLib.Variant(
                "(osa{sv})",
                (
                    self.session_path,
                    "",
                    {"handle_token": GLib.Variant("s", tok)},
                ),
            ),
        )
        self.restore_token = str(start_data.get("restore_token") or restore_token or "")
        if self.restore_token:
            try:
                with open(token_file, "w", encoding="utf-8") as tf:
                    tf.write(self.restore_token)
            except Exception:
                pass
        streams = start_data.get("streams") or []
        if not streams:
            raise RuntimeError("Nenhum monitor foi compartilhado pelo portal.")
        node_id, props = streams[0]
        self.stream_id = int(node_id)
        size = props.get("size") if isinstance(props, dict) else None
        if size and len(size) == 2:
            self.stream_w, self.stream_h = int(size[0]), int(size[1])

        res_fd, fd_list = self.bus.call_with_unix_fd_list_sync(
            PORTAL_BUS,
            PORTAL_PATH,
            SC_IFACE,
            "OpenPipeWireRemote",
            GLib.Variant("(oa{sv})", (self.session_path, {})),
            GLib.VariantType("(h)"),
            Gio.DBusCallFlags.NONE,
            -1,
            None,
            None,
        )
        fd_idx = res_fd.unpack()[0]
        self.pw_fd = fd_list.steal_fds()[fd_idx]

        pipe_str = (
            f"pipewiresrc fd={self.pw_fd} path={self.stream_id} do-timestamp=true "
            f"! videoconvert ! video/x-raw,format=RGB "
            f"! jpegenc quality=76 ! appsink name=sink emit-signals=false max-buffers=1 drop=true sync=false"
        )
        self.pipeline = Gst.parse_launch(pipe_str)
        self.appsink = self.pipeline.get_by_name("sink")
        self._cap_stop.clear()
        self._first_frame.clear()
        self.last_frame_b64 = ""
        self.pipeline.set_state(Gst.State.PLAYING)
        self._cap_thread = threading.Thread(target=self._capture_loop, daemon=True)
        self._cap_thread.start()
        # Aquece o primeiro frame
        self.grab_frame(timeout_ms=5000)
        return {
            "ok": True,
            "stream_id": self.stream_id,
            "width": self.stream_w,
            "height": self.stream_h,
            "restore_token": self.restore_token,
        }

    def _capture_loop(self):
        while not self._cap_stop.is_set() and self.appsink:
            sample = self.appsink.emit("try-pull-sample", 200 * Gst.MSECOND)
            if sample is None:
                continue
            # Drena se já houver frame mais novo na fila
            while not self._cap_stop.is_set():
                nxt = self.appsink.emit("try-pull-sample", 0)
                if not nxt:
                    break
                sample = nxt
            buf = sample.get_buffer()
            caps = sample.get_caps()
            st = caps.get_structure(0) if caps and caps.get_size() > 0 else None
            w = st.get_int("width")[1] if st and st.has_field("width") else self.stream_w
            h = st.get_int("height")[1] if st and st.has_field("height") else self.stream_h
            ok, mapinfo = buf.map(Gst.MapFlags.READ)
            if not ok:
                continue
            try:
                b64 = base64.b64encode(bytes(mapinfo.data)).decode("ascii")
            finally:
                buf.unmap(mapinfo)
            with self._frame_lock:
                self.stream_w = int(w)
                self.stream_h = int(h)
                self.last_frame_b64 = b64
            self._first_frame.set()

    def grab_frame(self, timeout_ms: int = 2500):
        if not self.appsink:
            raise RuntimeError("PipeWire stream não iniciado.")
        if not self._first_frame.is_set():
            if not self._first_frame.wait(max(0.5, float(timeout_ms) / 1000.0)):
                raise TimeoutError("Não foi possível capturar o primeiro frame da tela.")
        with self._frame_lock:
            return {
                "ok": True,
                "width": self.stream_w,
                "height": self.stream_h,
                "jpeg_b64": self.last_frame_b64,
            }

    def move(self, x: float, y: float):
        self.bus.call_sync(
            PORTAL_BUS,
            PORTAL_PATH,
            RD_IFACE,
            "NotifyPointerMotionAbsolute",
            GLib.Variant("(oa{sv}udd)", (self.session_path, {}, self.stream_id, float(x), float(y))),
            None,
            Gio.DBusCallFlags.NONE,
            -1,
            None,
        )

    def button(self, btn: str, down: bool):
        code = BTN_CODES[btn]
        self.bus.call_sync(
            PORTAL_BUS,
            PORTAL_PATH,
            RD_IFACE,
            "NotifyPointerButton",
            GLib.Variant("(oa{sv}iu)", (self.session_path, {}, code, 1 if down else 0)),
            None,
            Gio.DBusCallFlags.NONE,
            -1,
            None,
        )

    def click(self, btn: str = "left", count: int = 1):
        for _ in range(count):
            self.button(btn, True)
            time.sleep(0.025)
            self.button(btn, False)
            if count > 1:
                time.sleep(0.06)

    def drag(self, x1: float, y1: float, x2: float, y2: float):
        self.move(x1, y1)
        time.sleep(0.04)
        self.button("left", True)
        steps = 12
        for i in range(1, steps + 1):
            t = i / steps
            self.move(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t)
            time.sleep(0.015)
        self.button("left", False)

    def scroll(self, direction: str, amount: int = 3):
        axis = 0 if direction in ("up", "down") else 1
        step = -1 if direction in ("up", "left") else 1
        for _ in range(max(1, min(20, int(amount)))):
            self.bus.call_sync(
                PORTAL_BUS,
                PORTAL_PATH,
                RD_IFACE,
                "NotifyPointerAxisDiscrete",
                GLib.Variant("(oa{sv}ui)", (self.session_path, {}, axis, step)),
                None,
                Gio.DBusCallFlags.NONE,
                -1,
                None,
            )
            time.sleep(0.02)

    def keysym(self, ks: int, down: bool):
        self.bus.call_sync(
            PORTAL_BUS,
            PORTAL_PATH,
            RD_IFACE,
            "NotifyKeyboardKeysym",
            GLib.Variant("(oa{sv}iu)", (self.session_path, {}, int(ks), 1 if down else 0)),
            None,
            Gio.DBusCallFlags.NONE,
            -1,
            None,
        )

    def type_text(self, text: str):
        for ch in str(text):
            ks = keysym_for_char(ch)
            self.keysym(ks, True)
            time.sleep(0.01)
            self.keysym(ks, False)
            time.sleep(0.01)

    def press_key(self, key: str, modifiers=None):
        mods = [resolve_keysym(m) for m in (modifiers or [])]
        ks = resolve_keysym(key)
        for m in mods:
            self.keysym(m, True)
            time.sleep(0.015)
        self.keysym(ks, True)
        time.sleep(0.025)
        self.keysym(ks, False)
        for m in reversed(mods):
            time.sleep(0.015)
            self.keysym(m, False)

    def close(self):
        self._cap_stop.set()
        self._first_frame.clear()
        self.last_frame_b64 = ""
        if self.pipeline:
            try:
                self.pipeline.set_state(Gst.State.NULL)
            except Exception:
                pass
            self.pipeline = None
            self.appsink = None
        if self.pw_fd is not None:
            try:
                os.close(self.pw_fd)
            except Exception:
                pass
            self.pw_fd = None
        if self.session_path:
            try:
                self.bus.call_sync(
                    PORTAL_BUS,
                    self.session_path,
                    "org.freedesktop.portal.Session",
                    "Close",
                    None,
                    None,
                    Gio.DBusCallFlags.NONE,
                    -1,
                    None,
                )
            except Exception:
                pass
            self.session_path = None
        self.stream_id = None


# ---------------------------------------------------------------------------
# Plano B: /dev/uinput (teclado + mouse virtuais). Funciona em Wayland e X11 sem janela de permissão,
# quando o portal RemoteDesktop é recusado/expira. Precisa de acesso de escrita a /dev/uinput.
# ---------------------------------------------------------------------------
import fcntl
import struct

_LET = "abcdefghijklmnopqrstuvwxyz"
_LET_CODES = [30, 48, 46, 32, 18, 33, 34, 35, 23, 36, 37, 38, 50, 49, 24, 25, 16, 19, 31, 20, 22, 47, 17, 45, 21, 44]
EV_KEY_MAP = {c: k for c, k in zip(_LET, _LET_CODES)}
for i, c in enumerate("1234567890"):
    EV_KEY_MAP[c] = 2 + i
EV_KEY_MAP.update({" ": 57, "\n": 28, "\t": 15, "-": 12, "=": 13, "[": 26, "]": 27, ";": 39, "'": 40, "`": 41,
                   "\\": 43, ",": 51, ".": 52, "/": 53})
SHIFT_CHARS = {"!": "1", "@": "2", "#": "3", "$": "4", "%": "5", "^": "6", "&": "7", "*": "8", "(": "9", ")": "0",
               "_": "-", "+": "=", "{": "[", "}": "]", ":": ";", '"': "'", "~": "`", "|": "\\", "<": ",", ">": ".", "?": "/"}
NAMED_KEYS = {"enter": 28, "return": 28, "escape": 1, "esc": 1, "tab": 15, "backspace": 14, "delete": 111, "del": 111,
              "space": 57, "up": 103, "down": 108, "left": 105, "right": 106, "home": 102, "end": 107,
              "pageup": 104, "pagedown": 109, "control": 29, "ctrl": 29, "alt": 56, "shift": 42, "meta": 125,
              "super": 125, "command": 125, "win": 125}
for _i in range(12):
    NAMED_KEYS["f%d" % (_i + 1)] = 59 + _i if _i < 10 else 87 + (_i - 10)


class UinputController:
    def __init__(self, width: int = 1920, height: int = 1080):
        self.w = max(1, int(width))
        self.h = max(1, int(height))
        self.fd = os.open("/dev/uinput", os.O_WRONLY | os.O_NONBLOCK)
        UI_SET_EVBIT, UI_SET_KEYBIT, UI_SET_RELBIT, UI_SET_ABSBIT = 0x40045564, 0x40045565, 0x40045566, 0x40045567
        for ev in (0, 1, 2, 3):  # SYN, KEY, REL, ABS
            fcntl.ioctl(self.fd, UI_SET_EVBIT, ev)
        for code in range(1, 249):
            fcntl.ioctl(self.fd, UI_SET_KEYBIT, code)
        for code in (0x110, 0x111, 0x112):
            fcntl.ioctl(self.fd, UI_SET_KEYBIT, code)
        for rel in (6, 8, 11):  # HWHEEL, WHEEL (REL_HWHEEL=6, REL_WHEEL=8)
            fcntl.ioctl(self.fd, UI_SET_RELBIT, rel)
        fcntl.ioctl(self.fd, UI_SET_ABSBIT, 0)
        fcntl.ioctl(self.fd, UI_SET_ABSBIT, 1)
        name = b"Furana Virtual Input".ljust(80, b"\0")
        absmax = [0] * 64
        absmin = [0] * 64
        absmax[0] = self.w
        absmax[1] = self.h
        dev = name + struct.pack("<HHHHi", 0x03, 0x1234, 0x5678, 1, 0)
        dev += struct.pack("<64i", *absmax) + struct.pack("<64i", *absmin) + struct.pack("<64i", *([0] * 64)) + struct.pack("<64i", *([0] * 64))
        os.write(self.fd, dev)
        fcntl.ioctl(self.fd, 0x5501)  # UI_DEV_CREATE
        time.sleep(0.4)

    def _ev(self, t, c, v):
        os.write(self.fd, struct.pack("llHHi", 0, 0, t, c, v))

    def _syn(self):
        self._ev(0, 0, 0)

    def move(self, x, y):
        self._ev(3, 0, int(max(0, min(self.w, x))))
        self._ev(3, 1, int(max(0, min(self.h, y))))
        self._syn()

    def button(self, btn, down):
        self._ev(1, BTN_CODES[btn], 1 if down else 0)
        self._syn()

    def click(self, btn="left", count=1):
        for _ in range(count):
            self.button(btn, True)
            time.sleep(0.03)
            self.button(btn, False)
            if count > 1:
                time.sleep(0.06)

    def drag(self, x1, y1, x2, y2):
        self.move(x1, y1)
        time.sleep(0.05)
        self.button("left", True)
        for i in range(1, 13):
            t = i / 12
            self.move(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t)
            time.sleep(0.015)
        self.button("left", False)

    def scroll(self, direction, amount=3):
        rel = 8 if direction in ("up", "down") else 6
        val = 1 if direction in ("up", "right") else -1
        for _ in range(max(1, min(20, int(amount)))):
            self._ev(2, rel, val)
            self._syn()
            time.sleep(0.02)

    def _key(self, code, down):
        self._ev(1, code, 1 if down else 0)
        self._syn()

    def _tap(self, code, shift=False):
        if shift:
            self._key(42, True)
        self._key(code, True)
        time.sleep(0.01)
        self._key(code, False)
        if shift:
            self._key(42, False)
        time.sleep(0.01)

    def type_text(self, text):
        for ch in str(text):
            if ch in SHIFT_CHARS:
                self._tap(EV_KEY_MAP[SHIFT_CHARS[ch]], True)
            elif ch.lower() in EV_KEY_MAP:
                self._tap(EV_KEY_MAP[ch.lower()], ch.isupper())
            # caracteres fora do teclado US (acentos etc.) não são suportados neste plano B

    def press_key(self, key, modifiers=None):
        def code_of(k):
            low = str(k or "").strip().lower()
            if low in NAMED_KEYS:
                return NAMED_KEYS[low]
            if low in EV_KEY_MAP:
                return EV_KEY_MAP[low]
            raise ValueError(f"Unsupported key: {k}")
        mods = [code_of(m) for m in (modifiers or [])]
        code = code_of(key)
        for m in mods:
            self._key(m, True)
            time.sleep(0.015)
        self._key(code, True)
        time.sleep(0.025)
        self._key(code, False)
        for m in reversed(mods):
            time.sleep(0.015)
            self._key(m, False)

    def close(self):
        try:
            fcntl.ioctl(self.fd, 0x5502)  # UI_DEV_DESTROY
            os.close(self.fd)
        except Exception:
            pass



def main():
    ctrl = PortalController()
    uin = None
    scr = {"w": 1920, "h": 1080}

    def inp():
        # entrada: portal quando a sessão existe; senão /dev/uinput
        if ctrl.session_path and ctrl.stream_id is not None:
            return ctrl
        return uin

    def ensure_uinput():
        nonlocal uin
        if uin is None:
            uin = UinputController(scr["w"], scr["h"])
        return uin

    for raw in sys.stdin:
        raw = raw.strip()
        if not raw:
            continue
        req_id = None
        try:
            msg = json.loads(raw)
            req_id = msg.get("id")
            cmd = msg.get("cmd")
            args = msg.get("args") or {}
            if cmd == "init":
                try:
                    res = ctrl.ensure_session(args.get("restore_token") or "")
                    res["mode"] = "portal"
                    scr["w"], scr["h"] = int(res.get("width") or 1920), int(res.get("height") or 1080)
                except Exception as pe:
                    # portal recusado/indisponível: tenta o teclado/mouse virtual (uinput)
                    if args.get("width"):
                        scr["w"], scr["h"] = int(args["width"]), int(args["height"])
                    ensure_uinput()
                    res = {"ok": True, "mode": "uinput", "width": scr["w"], "height": scr["h"], "restore_token": args.get("restore_token") or "", "portal_error": str(pe)}
            elif cmd == "capture":
                ctrl.ensure_session(args.get("restore_token") or "")
                res = ctrl.grab_frame(int(args.get("timeout_ms") or 2500))
            elif cmd == "move":
                inp().move(args["x"], args["y"])
                res = {"ok": True}
            elif cmd == "click":
                c = inp()
                if args.get("x") is not None and args.get("y") is not None:
                    c.move(args["x"], args["y"])
                    time.sleep(0.03)
                c.click(args.get("button", "left"), int(args.get("count", 1)))
                res = {"ok": True}
            elif cmd == "drag":
                inp().drag(args["x1"], args["y1"], args["x2"], args["y2"])
                res = {"ok": True}
            elif cmd == "scroll":
                c = inp()
                if args.get("x") is not None and args.get("y") is not None:
                    c.move(args["x"], args["y"])
                    time.sleep(0.03)
                c.scroll(args.get("direction", "down"), int(args.get("amount", 3)))
                res = {"ok": True}
            elif cmd == "type":
                inp().type_text(args.get("text", ""))
                res = {"ok": True}
            elif cmd == "key":
                inp().press_key(args.get("key", ""), args.get("modifiers") or [])
                res = {"ok": True}
            elif cmd == "close":
                ctrl.close()
                if uin:
                    uin.close()
                    uin = None
                res = {"ok": True}
            else:
                res = {"ok": False, "error": f"Unknown cmd: {cmd}"}
            sys.stdout.write(json.dumps({"id": req_id, **res}) + "\n")
            sys.stdout.flush()
        except Exception as e:
            sys.stdout.write(json.dumps({"id": req_id, "ok": False, "error": str(e)}) + "\n")
            sys.stdout.flush()
    ctrl.close()
    if uin:
        uin.close()


if __name__ == "__main__":
    main()
