// Controle de mídia do Windows (o mesmo das teclas de mídia e do painel de som): play, pausa, próxima, anterior
// direto num programa (ex.: o Chrome com o YouTube), sem depender de qual app o Windows acha que é o "atual".
// Um PowerShell fica aberto (como em volume.js) e responde uma linha por pedido.
const { spawn } = require('child_process');
const SCRIPT = "$ErrorActionPreference = 'Stop'\nAdd-Type -AssemblyName System.Runtime.WindowsRuntime\n$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -like 'IAsyncOperation*' })[0]\nfunction Await($op, $type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }\n[void][Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]\n$M = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]\n$P = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties]\n$mgr = Await ($M::RequestAsync()) $M\nfunction Esc($x) { if ($null -eq $x) { return '' }; return ([string]$x).Replace([string][char]92, '/').Replace([string][char]34, \"'\") }\n[Console]::Out.WriteLine('ready'); [Console]::Out.Flush()\nwhile ($true) {\n  $l = [Console]::In.ReadLine(); if ($null -eq $l) { break }\n  $out = 'no'\n  try {\n    if ($l -eq 'list') {\n      $items = @(); foreach ($s in $mgr.GetSessions()) { $pi = $s.GetPlaybackInfo(); $t = ''; try { $mp = Await ($s.TryGetMediaPropertiesAsync()) $P; $t = $mp.Title } catch { }\n        $items += '{\"app\":\"' + (Esc $s.SourceAppUserModelId) + '\",\"status\":\"' + $pi.PlaybackStatus + '\",\"next\":' + ([string]$pi.Controls.IsNextEnabled).ToLower() + ',\"prev\":' + ([string]$pi.Controls.IsPreviousEnabled).ToLower() + ',\"title\":\"' + (Esc $t) + '\"}' }\n      $out = '[' + ($items -join ',') + ']'\n    } elseif ($l.StartsWith('do ')) {\n      $parts = $l.Split(' '); $re = $parts[1]; $act = $parts[2]\n      $s = $null; foreach ($x in $mgr.GetSessions()) { if ($x.SourceAppUserModelId -match $re) { $s = $x; break } }\n      if ($null -eq $s) { $out = 'nosession' } else {\n        $pi = $s.GetPlaybackInfo(); $st = [string]$pi.PlaybackStatus\n        if ($act -eq 'toggle') { $act = if ($st -eq 'Playing') { 'pause' } else { 'play' } }\n        $ok = $false\n        switch ($act) {\n          'play' { $ok = Await ($s.TryPlayAsync()) ([bool]) }\n          'pause' { $ok = Await ($s.TryPauseAsync()) ([bool]) }\n          'next' { if (-not $pi.Controls.IsNextEnabled) { $out = 'nonext' } else { $ok = Await ($s.TrySkipNextAsync()) ([bool]) } }\n          'prev' { if (-not $pi.Controls.IsPreviousEnabled) { $out = 'nonext' } else { $ok = Await ($s.TrySkipPreviousAsync()) ([bool]) } }\n        }\n        if ($out -ne 'nonext') { $out = if ($ok) { 'ok:' + $act } else { 'no' } }\n      }\n    }\n  } catch { $out = 'err' }\n  [Console]::Out.WriteLine($out); [Console]::Out.Flush()\n}\r\n";
let proc = null, buf = '', waiters = [], ready = null;
function start() {
  if (proc) return ready;
  proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(SCRIPT, 'utf16le').toString('base64')], { windowsHide: true });
  ready = new Promise((res) => {
    proc.stdout.on('data', (d) => { buf += d.toString(); let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line === 'ready') { res(true); continue; } const w = waiters.shift(); if (w) w(line); } });
    setTimeout(() => res(false), 15000);
  });
  proc.on('exit', () => { proc = null; waiters.splice(0).forEach((w) => w('err')); });
  proc.on('error', () => { proc = null; });
  return ready;
}
async function cmd(line) { if (process.platform !== 'win32') return 'no'; await start(); if (!proc) return 'err'; return new Promise((res) => { waiters.push(res); try { proc.stdin.write(line + '\n'); } catch { waiters.pop(); res('err'); } setTimeout(() => { const i = waiters.indexOf(res); if (i >= 0) { waiters.splice(i, 1); res('err'); } }, 8000); }); }
const BROWSER = 'chrome|msedge|edge|firefox|brave|opera';
module.exports = {
  // [{ app, status: 'Playing'|'Paused'..., next, prev, title }]
  list: async () => { try { return JSON.parse(await cmd('list')); } catch { return []; } },
  // re = expressão do app ("chrome|msedge" ou 'browser'); act = play | pause | toggle | next | prev
  // devolve 'ok:play' | 'nonext' (o site não deixa pular) | 'nosession' | 'no' | 'err'
  act: (re, act) => cmd('do ' + (re === 'browser' ? BROWSER : String(re).replace(/\s+/g, '')) + ' ' + act),
  warm: () => { start(); },
  stop: () => { try { proc && proc.kill(); } catch { /* */ } proc = null; },
};
