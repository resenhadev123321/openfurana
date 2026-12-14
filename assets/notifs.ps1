# Lê a central de notificações do Windows e imprime JSON (uma linha) quando muda.
# Leve: a cada volta só confere a lista (número e hora de cada notificação); os detalhes (app, título, texto) são lidos uma vez por
# notificação e guardados. Antes relia tudo de todas a cada 3 s: com a central cheia isso gastava ~7% do processador sem parar.
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$parentPid = __PPID__
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($op, [Type]$t) { $task = $asTask.MakeGenericMethod($t).Invoke($null, @($op)); $task.Wait(-1) | Out-Null; $task.Result }
$asTaskList = $null # (o mesmo, já pronto para a lista de notificações: é o que roda a cada volta)
[Windows.UI.Notifications.Management.UserNotificationListener, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
[Windows.UI.Notifications.UserNotification, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
[Windows.UI.Notifications.KnownNotificationBindings, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
$listener = [Windows.UI.Notifications.Management.UserNotificationListener]::Current
$access = 'Unknown'
try { $access = [string](Await ($listener.RequestAccessAsync()) ([Windows.UI.Notifications.Management.UserNotificationListenerAccessStatus])) } catch { $access = 'Error' }
$listType = [System.Collections.Generic.IReadOnlyList[Windows.UI.Notifications.UserNotification]]
$last = ''; $lastSig = $null; $cache = @{}; $turn = 0
$items = New-Object System.Collections.Generic.List[object]
while ($true) {
  if (($turn % 5) -eq 0 -and -not (Get-Process -Id $parentPid -ErrorAction SilentlyContinue)) { exit }
  $turn++
  $changed = ($turn -eq 1)
  if ($access -eq 'Allowed') {
    try {
      if (-not $asTaskList) { $asTaskList = $asTask.MakeGenericMethod($listType) }
      $task = $asTaskList.Invoke($null, @($listener.GetNotificationsAsync([Windows.UI.Notifications.NotificationKinds]::Toast))); $task.Wait(-1) | Out-Null; $list = $task.Result
      # assinatura da lista (número e hora de cada uma): mudou alguma coisa desde a última volta?
      $sb = New-Object System.Text.StringBuilder
      foreach ($n in $list) { [void]$sb.Append($n.Id).Append(':').Append($n.CreationTime.UtcTicks).Append(',') }
      $sig = $sb.ToString()
      if ($sig -ne $lastSig) {
        $lastSig = $sig; $changed = $true
        $items = New-Object System.Collections.Generic.List[object]; $seen = @{}
        foreach ($n in $list) {
          try {
            $key = "$($n.Id):$($n.CreationTime.UtcTicks)"; $seen[$key] = $true
            $it = $cache[$key]
            if (-not $it) {
              $texts = @()
              $b = $n.Notification.Visual.GetBinding([Windows.UI.Notifications.KnownNotificationBindings]::ToastGeneric)
              if ($b) { $texts = @($b.GetTextElements() | ForEach-Object { $_.Text }) }
              $app = ''; $aumid = ''
              try { $app = $n.AppInfo.DisplayInfo.DisplayName; $aumid = $n.AppInfo.AppUserModelId } catch {}
              $it = [pscustomobject]@{
                id = [string]$n.Id; app = [string]$app; aumid = [string]$aumid
                title = [string]($texts | Select-Object -First 1)
                body = [string](($texts | Select-Object -Skip 1) -join "`n")
                time = $n.CreationTime.ToUnixTimeMilliseconds()
              }
              $cache[$key] = $it
            }
            $items.Add($it)
          } catch {}
        }
        foreach ($k in @($cache.Keys)) { if (-not $seen.ContainsKey($k)) { $cache.Remove($k) } }
      }
    } catch {}
  }
  if ($changed) {
    $json = @{ access = $access; items = @($items.ToArray()) } | ConvertTo-Json -Compress -Depth 4
    if ($json -ne $last) { [Console]::Out.WriteLine($json); [Console]::Out.Flush(); $last = $json }
  }
  Start-Sleep -Seconds 3
}
