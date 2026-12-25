param(
  [string]$ShareDir = "$env:LOCALAPPDATA\Furana",
  [int]$InstallLocalModels = 0,
  [int]$WriteChoice = 1,
  [string]$Version = "5.0.0"
)

$ErrorActionPreference = "Continue"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Write-Host "Configurando ambiente Furana $Version em $ShareDir ..."

# 1. Gravar escolha do instalador (modo local vs modo API)
if ($WriteChoice -eq 1) {
  try {
    New-Item -ItemType Directory -Force -Path $ShareDir | Out-Null
    $choiceObj = @{
      installLocalModels = ($InstallLocalModels -eq 1)
      version = $Version
      installedAt = (Get-Date).ToString("o")
    }
    $choiceJson = $choiceObj | ConvertTo-Json -Depth 4
    [System.IO.File]::WriteAllText((Join-Path $ShareDir "installer-choice.json"), $choiceJson, (New-Object System.Text.UTF8Encoding($false)))
    Write-Host "Preferencia de IA inicial salva (installLocalModels=$($InstallLocalModels -eq 1))."
  } catch {
    Write-Host "Aviso ao gravar installer-choice.json: $_"
  }
}

# 2. Adicionar bin (yt-dlp.exe) e platform-tools (adb.exe) ao PATH do usuario
try {
  $binDir = Join-Path $ShareDir "bin"
  $adbDir = Join-Path $ShareDir "platform-tools"
  $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
  if (-not $userPath) { $userPath = "" }
  $parts = $userPath -split ";" | Where-Object { $_ -ne "" }
  $changed = $false
  foreach ($d in @($binDir, $adbDir)) {
    if ((Test-Path $d) -and ($parts -notcontains $d)) {
      $parts += $d
      $changed = $true
    }
  }
  if ($changed) {
    [Environment]::SetEnvironmentVariable("Path", ($parts -join ";"), "User")
    Write-Host "Adicionados yt-dlp e adb ao PATH do usuario."
  }
} catch {
  Write-Host "Aviso ao atualizar PATH: $_"
}

# 3. Configurar ~/.openmausbot/config.json preservando conversas/chaves existentes
try {
  $ombDir = Join-Path $env:USERPROFILE ".openmausbot"
  New-Item -ItemType Directory -Force -Path $ombDir | Out-Null
  $cfgPath = Join-Path $ombDir "config.json"
  $cfg = @{}
  if (Test-Path $cfgPath) {
    try {
      $raw = Get-Content -Path $cfgPath -Raw -Encoding UTF8
      $parsed = $raw | ConvertFrom-Json
      foreach ($p in $parsed.PSObject.Properties) { $cfg[$p.Name] = $p.Value }
    } catch {}
  }
  if (-not $cfg.ContainsKey("mcpServers") -or -not $cfg["mcpServers"]) {
    $cfg["mcpServers"] = @{}
  } else {
    $mcpHash = @{}
    foreach ($p in $cfg["mcpServers"].PSObject.Properties) { $mcpHash[$p.Name] = $p.Value }
    $cfg["mcpServers"] = $mcpHash
  }

  $nodeExe = Join-Path $ShareDir "openmausbot\node\node.exe"
  $mobileEntry = Join-Path $ShareDir "repos\mobile-mcp\node_modules\@mobilenext\mobile-mcp\lib\index.js"
  $adbDir = Join-Path $ShareDir "platform-tools"
  if ((Test-Path $nodeExe) -and (Test-Path $mobileEntry)) {
    $cfg["mcpServers"]["mobile-mcp"] = @{
      type = "stdio"
      command = $nodeExe
      args = @($mobileEntry, "--stdio")
      env = @{
        ANDROID_HOME = $ShareDir
        PATH = "$adbDir;$env:PATH"
      }
    }
  }

  $diagScript = Join-Path $ShareDir "repos\diagram-design\skills\diagram-design\scripts\mcp_server.py"
  $pyCmd = Get-Command python -ErrorAction SilentlyContinue
  if (-not $pyCmd) { $pyCmd = Get-Command python3 -ErrorAction SilentlyContinue }
  if ($pyCmd -and (Test-Path $diagScript)) {
    $cfg["mcpServers"]["diagram-design"] = @{
      type = "stdio"
      command = $pyCmd.Source
      args = @($diagScript)
    }
  }

  $ddExe = Join-Path $ShareDir "bin\deskdive.exe"
  if (Test-Path $ddExe) {
    $cfg["mcpServers"]["deskdive"] = @{
      type = "stdio"
      command = $ddExe
      args = @("mcp")
    }
  }

  $outJson = $cfg | ConvertTo-Json -Depth 10
  [System.IO.File]::WriteAllText($cfgPath, $outJson, (New-Object System.Text.UTF8Encoding($false)))
  Write-Host "Servidores MCP (mobile-mcp, diagram-design, deskdive) configurados no OpenMausBot."

  # 3b. Se Python estiver instalado no PC, prepara ambiente leve do GPT-Researcher (runner ja funciona mesmo sem venv)
  $gprVenvPy = Join-Path $ShareDir "gpt-researcher-venv\Scripts\python.exe"
  if ($pyCmd -and -not (Test-Path $gprVenvPy)) {
    try {
      Write-Host "Configurando ambiente Python do GPT-Researcher..."
      & $pyCmd.Source -m venv (Join-Path $ShareDir "gpt-researcher-venv") 2>&1 | Out-Null
      if (Test-Path $gprVenvPy) {
        & $gprVenvPy -m pip install --quiet --disable-pip-version-check duckduckgo-search ddgs gpt-researcher 2>&1 | Out-Null
        Write-Host "GPT-Researcher venv configurado com sucesso."
      }
    } catch {
      Write-Host "Aviso ao preparar venv GPT-Researcher (o modo leve nativo continua funcionando): $_"
    }
  }
} catch {
  Write-Host "Aviso ao atualizar config.json do OpenMausBot: $_"
}

# 4. Instalar Ollama + Modelos Locais Recomendados se o usuario escolheu Sim
if ($InstallLocalModels -eq 1) {
  Write-Host "Verificando instalacao do Ollama..."
  $ollamaExe = $null
  $cmd = Get-Command ollama -ErrorAction SilentlyContinue
  if ($cmd) { $ollamaExe = $cmd.Source }
  $defaultOllama = Join-Path $env:LOCALAPPDATA "Programs\Ollama\ollama.exe"
  if (-not $ollamaExe -and (Test-Path $defaultOllama)) { $ollamaExe = $defaultOllama }

  if (-not $ollamaExe) {
    $setupPath = Join-Path $env:TEMP "OllamaSetup.exe"
    Write-Host "Baixando Ollama oficial para Windows..."
    try {
      Invoke-WebRequest -Uri "https://ollama.com/download/OllamaSetup.exe" -OutFile $setupPath -UseBasicParsing
      Write-Host "Instalando Ollama..."
      Start-Process -FilePath $setupPath -ArgumentList "/SILENT", "/NORESTART" -Wait
      if (Test-Path $defaultOllama) { $ollamaExe = $defaultOllama }
      else {
        $cmd2 = Get-Command ollama -ErrorAction SilentlyContinue
        if ($cmd2) { $ollamaExe = $cmd2.Source }
      }
    } catch {
      Write-Host "Nao foi possivel baixar/instalar o Ollama agora: $_. Voce pode instalar depois na aba Cerebro do Furana."
    }
  }

  if ($ollamaExe -and (Test-Path $ollamaExe)) {
    Write-Host "Iniciando servidor local do Ollama..."
    try {
      $pong = $false
      try {
        $r = Invoke-WebRequest -Uri "http://127.0.0.1:11434/api/tags" -TimeoutSec 2 -UseBasicParsing
        if ($r.StatusCode -eq 200) { $pong = $true }
      } catch {}
      if (-not $pong) {
        Start-Process -FilePath $ollamaExe -ArgumentList "serve" -WindowStyle Hidden
        Start-Sleep -Seconds 4
      }
      foreach ($mdl in @("qwen3.5:4b", "qwen3.5:9b", "captainkyd/whiterabbitneo7b")) {
        Write-Host "Baixando modelo local recomendado: $mdl ..."
        & $ollamaExe pull $mdl
      }
      Write-Host "Modelos locais recomendados prontos!"
    } catch {
      Write-Host "Aviso ao baixar modelos locais: $_. Voce pode concluir pela aba Cerebro -> No meu PC."
    }
  }
} else {
  Write-Host "Modo API selecionado: pulando download de modelos locais (disponivel a qualquer momento em Cerebro -> No meu PC)."
}

exit 0
