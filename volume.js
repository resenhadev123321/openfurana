// Volume do Windows (0–100) por um PowerShell que fica aberto e fala com o Core Audio.
const { spawn } = require('child_process');

const SCRIPT = `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices;
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
  int f(); int g(); int h(); int i();
  int SetMasterVolumeLevelScalar(float fLevel, Guid ctx);
  int j();
  int GetMasterVolumeLevelScalar(out float pfLevel);
  int k(); int l(); int m(); int n();
  int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, Guid ctx);
  int GetMute(out bool pbMute);
}
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice { int Activate(ref Guid id, int clsCtx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
[Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionManager2 { int f(); int g(); int GetSessionEnumerator(out IAudioSessionEnumerator e); }
[Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionEnumerator { int GetCount(out int c); int GetSession(int i, out IAudioSessionControl2 s); }
[ComImport, Guid("bfb7ff88-7239-4fc9-8fa2-07c950be9c6d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionControl2 { int a(); int b(); int c(); int d(); int e(); int f(); int g(); int h(); int i(); int j(); int k(); int GetProcessId(out uint pid); }
[ComImport, Guid("87CE5498-68D6-44E5-9215-6F24C2AA2E5D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface ISimpleAudioVolume { int SetMasterVolume(float l, ref Guid ctx); int GetMasterVolume(out float l); int SetMute([MarshalAs(UnmanagedType.Bool)] bool m, ref Guid ctx); }
// no Windows 11 novo (26300) a sessão de outro app não entrega o ISimpleAudioVolume, só o volume por canal
// nível do som saindo agora (para saber quem está tocando de verdade)
[ComImport, Guid("C02216F6-8C67-4B5B-9D00-D008E73E0064"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioMeterInformation { int GetPeakValue(out float p); }
[ComImport, Guid("1C158861-B533-4B30-B1CF-E853E51C59B8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IChannelAudioVolume { int GetChannelCount(out uint n); int SetChannelVolume(uint i, float l, ref Guid ctx); int GetChannelVolume(uint i, out float l); }
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator { int f(); int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice ep); }
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDE { }
[Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceCollection { int GetCount(out int c); int Item(int i, out IMMDevice d); }
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumeratorAll { int EnumAudioEndpoints(int flow, int mask, out IMMDeviceCollection c); }
public class KobiVol {
  [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool QueryFullProcessImageNameW(IntPtr h, uint flags, System.Text.StringBuilder name, ref uint size);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  // caminho do .exe mesmo de jogo protegido (anti-cheat): só pede "informação limitada"
  static string ExePath(uint pid) { IntPtr h = OpenProcess(0x1000, false, pid); if (h == IntPtr.Zero) return ""; try { var sb = new System.Text.StringBuilder(1024); uint n = 1024; return QueryFullProcessImageNameW(h, 0, sb, ref n) ? sb.ToString() : ""; } finally { CloseHandle(h); } }
  static IMMDevice Dev() { var e = new MMDE() as IMMDeviceEnumerator; IMMDevice d; Marshal.ThrowExceptionForHR(e.GetDefaultAudioEndpoint(0, 1, out d)); return d; }
  static IAudioEndpointVolume V() { object o; var id = typeof(IAudioEndpointVolume).GUID; Marshal.ThrowExceptionForHR(Dev().Activate(ref id, 23, IntPtr.Zero, out o)); return (IAudioEndpointVolume)o; }
  // volume de um app só (ex.: spotify) no mixer do Windows; -1 se o app não está tocando nada
  // a sessão de áudio de outro app só aceita mudar volume numa thread MTA (o PowerShell roda em STA)
  public static int App(string name, int set) { int r = -1; var t = new System.Threading.Thread(() => { try { r = AppMta(name, set); } catch { r = -1; } }); t.SetApartmentState(System.Threading.ApartmentState.MTA); t.Start(); t.Join(); return r; }
  // procura o app em TODOS os aparelhos de som ativos (o Spotify pode estar tocando num fone que não é o padrão do Windows)
  static int AppMta(string name, int set) {
    int res = -1; IMMDeviceCollection col; var all = new MMDE() as IMMDeviceEnumeratorAll;
    if (all != null && all.EnumAudioEndpoints(0, 1, out col) == 0) { int nd; col.GetCount(out nd); for (int k = 0; k < nd; k++) { IMMDevice d; if (col.Item(k, out d) != 0) continue; try { int r = AppOn(d, name, set); if (r >= 0) res = r; } catch { } } }
    if (res < 0) res = AppOn(Dev(), name, set);
    return res;
  }
  static int AppOn(IMMDevice dev, string name, int set) {
    object o; var id = typeof(IAudioSessionManager2).GUID; Marshal.ThrowExceptionForHR(dev.Activate(ref id, 23, IntPtr.Zero, out o));
    IAudioSessionEnumerator en; ((IAudioSessionManager2)o).GetSessionEnumerator(out en); int n; en.GetCount(out n); int res = -1;
    for (int i = 0; i < n; i++) { IAudioSessionControl2 s; en.GetSession(i, out s); uint pid; s.GetProcessId(out pid); if (pid == 0) continue;
      string pn = ""; try { pn = System.Diagnostics.Process.GetProcessById((int)pid).ProcessName; } catch { continue; }
      if (!pn.Equals(name, StringComparison.OrdinalIgnoreCase)) continue;
      try { if (set >= 0) SetVol(s, set); res = VolOf(s); } catch { } }
    return res;
  }
  // programas com som aberto agora (todos os aparelhos): nome do processo, descrição, título da janela e volume — para "volume do Rocket League"
  public static string List() { string r = "[]"; var t = new System.Threading.Thread(() => { try { r = ListMta(); } catch { r = "[]"; } }); t.SetApartmentState(System.Threading.ApartmentState.MTA); t.Start(); t.Join(); return r; }
  static string Q = ((char)34).ToString(); static string Esc(string x) { return (x ?? "").Replace(((char)92).ToString(), "/").Replace(Q, "'").Replace(((char)13).ToString(), " ").Replace(((char)10).ToString(), " "); }
  static string ListMta() {
    var seen = new System.Collections.Generic.HashSet<string>(); var sb = new System.Text.StringBuilder("["); var devs = new System.Collections.Generic.List<IMMDevice>();
    IMMDeviceCollection col; var all = new MMDE() as IMMDeviceEnumeratorAll;
    if (all != null && all.EnumAudioEndpoints(0, 1, out col) == 0) { int nd; col.GetCount(out nd); for (int k = 0; k < nd; k++) { IMMDevice d; if (col.Item(k, out d) == 0) devs.Add(d); } }
    if (devs.Count == 0) devs.Add(Dev());
    foreach (var dev in devs) { try {
      object o; var id = typeof(IAudioSessionManager2).GUID; Marshal.ThrowExceptionForHR(dev.Activate(ref id, 23, IntPtr.Zero, out o));
      IAudioSessionEnumerator en; ((IAudioSessionManager2)o).GetSessionEnumerator(out en); int n; en.GetCount(out n);
      for (int i = 0; i < n; i++) { try { IAudioSessionControl2 s; en.GetSession(i, out s); uint pid; s.GetProcessId(out pid); if (pid == 0) continue;
        var p = System.Diagnostics.Process.GetProcessById((int)pid); string pn = p.ProcessName; if (!seen.Add(pn.ToLowerInvariant())) continue;
        string desc = "", path = ExePath(pid); try { if (path == "") path = p.MainModule.FileName; desc = System.Diagnostics.FileVersionInfo.GetVersionInfo(path).FileDescription; } catch { }
        string title = ""; try { title = p.MainWindowTitle; } catch { }
        if (title == "") { try { foreach (var q in System.Diagnostics.Process.GetProcessesByName(pn)) { if (q.MainWindowTitle != "") { title = q.MainWindowTitle; break; } } } catch { } }
        int vv = VolOf(s); float v = vv < 0 ? -1 : vv / 100f;
        if (sb.Length > 1) sb.Append(",");
        sb.Append("{" + Q + "name" + Q + ":" + Q + Esc(pn) + Q + "," + Q + "desc" + Q + ":" + Q + Esc(desc) + Q + "," + Q + "title" + Q + ":" + Q + Esc(title) + Q + "," + Q + "path" + Q + ":" + Q + Esc(path) + Q + "," + Q + "vol" + Q + ":" + (v < 0 ? -1 : (int)Math.Round(v * 100)) + "}");
      } catch { } }
    } catch { } }
    return sb.Append("]").ToString();
  }
  static int VolOf(object s) {
    try { float v; ((ISimpleAudioVolume)s).GetMasterVolume(out v); return (int)Math.Round(v * 100); } catch { }
    try { var c = (IChannelAudioVolume)s; uint n; c.GetChannelCount(out n); float m = 0; for (uint i = 0; i < n; i++) { float f; c.GetChannelVolume(i, out f); if (f > m) m = f; } return n > 0 ? (int)Math.Round(m * 100) : -1; } catch { }
    return -1;
  }
  static void SetVol(object s, int set) {
    var g = Guid.Empty; float l = Math.Max(0, Math.Min(100, set)) / 100f;
    try { var sv = (ISimpleAudioVolume)s; sv.SetMasterVolume(l, ref g); if (set > 0) sv.SetMute(false, ref g); return; } catch { }
    var c = (IChannelAudioVolume)s; uint n; c.GetChannelCount(out n); for (uint i = 0; i < n; i++) c.SetChannelVolume(i, l, ref g);
  }
  // quem está saindo som AGORA: "chrome,RocketLeague" (pico do medidor > 0)
  public static string Playing() { string r = ""; var t = new System.Threading.Thread(() => { try { r = PlayingMta(); } catch { r = ""; } }); t.SetApartmentState(System.Threading.ApartmentState.MTA); t.Start(); t.Join(); return r; }
  static string PlayingMta() {
    var names = new System.Collections.Generic.HashSet<string>(); IMMDeviceCollection col; var all = new MMDE() as IMMDeviceEnumeratorAll; var devs = new System.Collections.Generic.List<IMMDevice>();
    if (all != null && all.EnumAudioEndpoints(0, 1, out col) == 0) { int nd; col.GetCount(out nd); for (int k = 0; k < nd; k++) { IMMDevice d; if (col.Item(k, out d) == 0) devs.Add(d); } }
    if (devs.Count == 0) devs.Add(Dev());
    foreach (var dev in devs) { try { object o; var id = typeof(IAudioSessionManager2).GUID; Marshal.ThrowExceptionForHR(dev.Activate(ref id, 23, IntPtr.Zero, out o));
      IAudioSessionEnumerator en; ((IAudioSessionManager2)o).GetSessionEnumerator(out en); int n; en.GetCount(out n);
      for (int i = 0; i < n; i++) { try { IAudioSessionControl2 s; en.GetSession(i, out s); uint pid; s.GetProcessId(out pid); if (pid == 0) continue;
        float pk = 0; ((IAudioMeterInformation)s).GetPeakValue(out pk); if (pk > 0.0005f) names.Add(System.Diagnostics.Process.GetProcessById((int)pid).ProcessName); } catch { } } } catch { } }
    return string.Join(",", names);
  }
  public static int Get() { float v; Marshal.ThrowExceptionForHR(V().GetMasterVolumeLevelScalar(out v)); return (int)Math.Round(v * 100); }
  public static void Set(int p) { var a = V(); Marshal.ThrowExceptionForHR(a.SetMasterVolumeLevelScalar(Math.Max(0, Math.Min(100, p)) / 100f, Guid.Empty)); if (p > 0) a.SetMute(false, Guid.Empty); }
}
"@
[Console]::Out.WriteLine('ready'); [Console]::Out.Flush()
while ($true) {
  $l = [Console]::In.ReadLine(); if ($l -eq $null) { break }
  try { if ($l -eq 'playing') { [Console]::Out.WriteLine('P:' + [KobiVol]::Playing()) } elseif ($l -eq 'list') { [Console]::Out.WriteLine([KobiVol]::List()) } elseif ($l.StartsWith('app ')) { $p = $l.Split(' '); [Console]::Out.WriteLine([KobiVol]::App($p[1], [int]$p[2])) } else { if ($l.StartsWith('set ')) { [KobiVol]::Set([int]$l.Substring(4)) }; [Console]::Out.WriteLine([KobiVol]::Get()) } } catch { [Console]::Out.WriteLine('-1') }
  [Console]::Out.Flush()
}
`;

let proc = null, buf = '', waiters = [], ready = null, last = -1, appPending = false;
function start() {
  if (proc) return ready;
  proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(SCRIPT, 'utf16le').toString('base64')], { windowsHide: true });
  ready = new Promise((res) => {
    proc.stdout.on('data', (d) => {
      buf += d.toString(); let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (line === 'ready') { res(true); continue; }
        const w0 = waiters[0]; if (w0 && w0.raw) { waiters.shift(); w0(line); continue; }
        const n = Number(line); const w = waiters.shift(); if (Number.isFinite(n) && n >= 0 && !(w && w.app)) last = n; if (w) w(Number.isFinite(n) ? n : -1);
      }
    });
  });
  proc.on('exit', () => { proc = null; waiters.splice(0).forEach((w) => w(-1)); });
  proc.on('error', () => { proc = null; });
  return ready;
}
async function cmd(line) {
  await start(); if (!proc) return -1;
  return new Promise((res) => { res.app = line.startsWith('app '); res.raw = line === 'list' || line === 'playing'; waiters.push(res); try { proc.stdin.write(line + '\n'); } catch { waiters.pop(); res(-1); } });
}
const MAC = require('./mac'); const LNX = require('./linux');
const NATIVE = MAC.IS_MAC ? MAC : LNX.IS_LINUX ? LNX : null; // Mac e Linux: comandos do próprio sistema
module.exports = NATIVE ? { get: NATIVE.volGet, set: NATIVE.volSet, app: async () => -1, list: async () => [], playing: async () => [], get last() { return -1; }, warm: () => {}, stop: () => {} } : {
  get: () => cmd('get'),
  set: (p) => cmd('set ' + Math.round(Number(p) || 0)),
  // volume só de um app (mixer do Windows). set = -1 só lê. Devolve -1 se o app não tem som aberto
  // programas com som aberto: [{ name, desc, title, vol }]
  // programas saindo som agora: ['chrome', 'Spotify']
  playing: async () => { try { const r = await cmd('playing'); return typeof r === 'string' ? r.replace(/^P:/, '').split(',').map((x) => x.trim()).filter(Boolean) : []; } catch { return []; } },
  list: async () => { try { const r = await cmd('list'); return typeof r === 'string' ? JSON.parse(r) : []; } catch { return []; } },
  app: (name, set = -1) => cmd('app ' + String(name).replace(/[^\w.-]/g, '') + ' ' + Math.round(set)),
  get last() { return last; },
  warm: () => { start(); },
  stop: () => { try { proc && proc.kill(); } catch { /* */ } proc = null; },
};
