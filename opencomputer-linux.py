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

        self.close()
        sess_tok = "fsess_" + uuid.uuid4().hex[:10]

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
            f"! jpegenc quality=80 ! appsink name=sink emit-signals=false max-buffers=1 drop=true"
        )
        self.pipeline = Gst.parse_launch(pipe_str)
        self.appsink = self.pipeline.get_by_name("sink")
        self.pipeline.set_state(Gst.State.PLAYING)
        # Aquece o primeiro frame
        self.grab_frame(timeout_ms=4000)
        return {
            "ok": True,
            "stream_id": self.stream_id,
            "width": self.stream_w,
            "height": self.stream_h,
            "restore_token": self.restore_token,
        }

    def grab_frame(self, timeout_ms: int = 2500):
        if not self.appsink:
            raise RuntimeError("PipeWire stream não iniciado.")
        # Drena frame antigo se houver um mais recente disponível
        sample = self.appsink.emit("try-pull-sample", 50 * Gst.MSECOND)
        latest = sample
        while True:
            nxt = self.appsink.emit("try-pull-sample", 0)
            if not nxt:
                break
            latest = nxt
        if not latest:
            latest = self.appsink.emit("try-pull-sample", timeout_ms * Gst.MSECOND)
        if not latest:
            raise TimeoutError("Não foi possível capturar um frame da tela.")
        buf = latest.get_buffer()
        caps = latest.get_caps()
        st = caps.get_structure(0) if caps and caps.get_size() > 0 else None
        w = st.get_int("width")[1] if st and st.has_field("width") else self.stream_w
        h = st.get_int("height")[1] if st and st.has_field("height") else self.stream_h
        ok, mapinfo = buf.map(Gst.MapFlags.READ)
        if not ok:
            raise RuntimeError("Falha ao ler buffer de imagem.")
        try:
            raw = bytes(mapinfo.data)
        finally:
            buf.unmap(mapinfo)
        self.stream_w = int(w)
        self.stream_h = int(h)
        return {
            "ok": True,
            "width": self.stream_w,
            "height": self.stream_h,
            "jpeg_b64": base64.b64encode(raw).decode("ascii"),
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


def main():
    ctrl = PortalController()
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
                res = ctrl.ensure_session(args.get("restore_token") or "")
            elif cmd == "capture":
                ctrl.ensure_session(args.get("restore_token") or "")
                res = ctrl.grab_frame(int(args.get("timeout_ms") or 2500))
            elif cmd == "move":
                ctrl.move(args["x"], args["y"])
                res = {"ok": True}
            elif cmd == "click":
                if args.get("x") is not None and args.get("y") is not None:
                    ctrl.move(args["x"], args["y"])
                    time.sleep(0.03)
                ctrl.click(args.get("button", "left"), int(args.get("count", 1)))
                res = {"ok": True}
            elif cmd == "drag":
                ctrl.drag(args["x1"], args["y1"], args["x2"], args["y2"])
                res = {"ok": True}
            elif cmd == "scroll":
                if args.get("x") is not None and args.get("y") is not None:
                    ctrl.move(args["x"], args["y"])
                    time.sleep(0.03)
                ctrl.scroll(args.get("direction", "down"), int(args.get("amount", 3)))
                res = {"ok": True}
            elif cmd == "type":
                ctrl.type_text(args.get("text", ""))
                res = {"ok": True}
            elif cmd == "key":
                ctrl.press_key(args.get("key", ""), args.get("modifiers") or [])
                res = {"ok": True}
            elif cmd == "close":
                ctrl.close()
                res = {"ok": True}
            else:
                res = {"ok": False, "error": f"Unknown cmd: {cmd}"}
            sys.stdout.write(json.dumps({"id": req_id, **res}) + "\n")
            sys.stdout.flush()
        except Exception as e:
            sys.stdout.write(json.dumps({"id": req_id, "ok": False, "error": str(e)}) + "\n")
            sys.stdout.flush()
    ctrl.close()


if __name__ == "__main__":
    main()
