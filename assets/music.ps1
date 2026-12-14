# Lê a mídia tocando (Spotify primeiro) pelos controles de mídia do Windows e aceita comandos pela entrada padrão.
# Feito para nunca travar: toda chamada ao Windows tem limite de tempo, e a cada ~5 s ele avisa o Kobi que está vivo ({"hb":1}).
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$parentPid = __PPID__
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
# espera no máximo 3 s; se o Windows não responder, devolve vazio (antes ficava preso para sempre)
function Await($op, [Type]$t) {
  try { $task = $asTask.MakeGenericMethod($t).Invoke($null, @($op)); if ($task.Wait(3000)) { return $task.Result } } catch { }
  return $null
}
[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime] | Out-Null
[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType = WindowsRuntime] | Out-Null
[Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime] | Out-Null
$script:mgr = $null
# o gerenciador de mídia do Windows: se não veio (PC acabou de ligar) ou deu erro, pega de novo na próxima volta
function Get-Mgr {
  if (-not $script:mgr) { $script:mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]) }
  return $script:mgr
}
function Get-Session {
  $m = Get-Mgr
  if (-not $m) { return $null }
  try {
    $all = @($m.GetSessions())
    $sp = $all | Where-Object { $_.SourceAppUserModelId -match 'Spotify' } | Select-Object -First 1
    if ($sp) { return $sp }
    return $m.GetCurrentSession()
  } catch { $script:mgr = $null; return $null }
}

$stdin = [Console]::OpenStandardInput()
$rbuf = New-Object byte[] 4096
$pending = $stdin.ReadAsync($rbuf, 0, 4096)
$lastOut = ''; $tick = 99; $hb = 0

while ($true) {
  try {
    $cmds = @()
    if ($pending.IsCompleted) {
      $n = $pending.Result
      if ($n -le 0) { exit }
      $cmds = [Text.Encoding]::UTF8.GetString($rbuf, 0, $n) -split "`n" | ForEach-Object { $_.Trim() } | Where-Object { $_ }
      $pending = $stdin.ReadAsync($rbuf, 0, 4096)
    }
    foreach ($cmd in $cmds) {
      $s = Get-Session
      if ($s) {
        switch -regex ($cmd) {
          '^toggle$' { $null = $s.TryTogglePlayPauseAsync() }
          '^play$' { $null = $s.TryPlayAsync() }
          '^pause$' { $null = $s.TryPauseAsync() }
          '^next$' { $null = $s.TrySkipNextAsync() }
          '^prev$' { $null = $s.TrySkipPreviousAsync() }
          '^seek (\d+)$' { $null = $s.TryChangePlaybackPositionAsync([long]$matches[1]) }
        }
      }
      if ($cmd -eq 'refresh') { $lastOut = '' }
      Start-Sleep -Milliseconds 350
      $tick = 99
    }
    $tick++
    if ($tick -ge 4) {
      $tick = 0
      if (-not (Get-Process -Id $parentPid -ErrorAction SilentlyContinue)) { exit }
      $s = Get-Session
      $o = @{ ok = $false }
      $skip = $false
      if ($s) {
        $p = Await ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
        if ($p) {
          $pb = $s.GetPlaybackInfo(); $tl = $s.GetTimelineProperties()
          $key = "$($p.Title)|$($p.Artist)"
          $o = @{
            ok = $true; app = [string]$s.SourceAppUserModelId; title = [string]$p.Title; artist = [string]$p.Artist; album = [string]$p.AlbumTitle
            status = [int]$pb.PlaybackStatus; pos = [double]$tl.Position.TotalSeconds; dur = [double]$tl.EndTime.TotalSeconds
            upd = [double]$tl.LastUpdatedTime.ToUnixTimeMilliseconds(); key = $key
          }
        } else { $skip = $true } # o Windows demorou a responder: mantém o que já estava na tela e tenta de novo
      }
      if (-not $skip) {
        $json = $o | ConvertTo-Json -Compress
        if ($json -ne $lastOut) { $lastOut = $json; [Console]::Out.WriteLine($json); [Console]::Out.Flush() }
      }
    }
    $hb++
    if ($hb -ge 20) { $hb = 0; [Console]::Out.WriteLine('{"hb":1}'); [Console]::Out.Flush() }
  } catch { $script:mgr = $null }
  Start-Sleep -Milliseconds 250
}
