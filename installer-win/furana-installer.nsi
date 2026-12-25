Unicode True
SetCompressor zlib

!define APP_NAME "Furana"
!define APP_VERSION "5.2.0"
!define APP_PUBLISHER "Furana OpenSource"
!define APP_EXE "Furana.exe"
!define REG_APP_KEY "Software\Furana"
!define REG_UNINST_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Furana"
!define ICON_PATH "/home/melo/Downloads/Furana-OpenSource-src/assets/icon.ico"
!define STAGE_APP "/tmp/furana-win-stage/app"
!define STAGE_SHARE "/tmp/furana-win-stage/share"

Name "${APP_NAME} ${APP_VERSION}"
OutFile "/home/melo/Downloads/Furana-Setup-${APP_VERSION}.exe"
InstallDir "$LOCALAPPDATA\Furana\app"
InstallDirRegKey HKCU "${REG_APP_KEY}" "InstallDir"
RequestExecutionLevel user
BrandingText "${APP_NAME} v${APP_VERSION} - Windows 10 / 11 (x64)"

VIProductVersion "5.2.0.0"
VIAddVersionKey "ProductName" "${APP_NAME}"
VIAddVersionKey "CompanyName" "${APP_PUBLISHER}"
VIAddVersionKey "FileDescription" "Instalador do ${APP_NAME} (App + Skills + Repos + Ferramentas)"
VIAddVersionKey "FileVersion" "${APP_VERSION}"
VIAddVersionKey "ProductVersion" "${APP_VERSION}"
VIAddVersionKey "LegalCopyright" "${APP_PUBLISHER}"
VIAddVersionKey "OriginalFilename" "Furana-Setup-${APP_VERSION}.exe"

!include "MUI2.nsh"
!include "nsDialogs.nsh"
!include "LogicLib.nsh"
!include "FileFunc.nsh"
!include "WordFunc.nsh"

!define MUI_ABORTWARNING
!define MUI_ICON "${ICON_PATH}"
!define MUI_UNICON "${ICON_PATH}"

Var ExistingFound
Var ExistingVer
Var ExistingDir
Var ExistingLegacyDir
Var ExistingIsOlder
Var ExistingAction
Var RadioUpdate
Var RadioUninstall

Var InstallLocalModels
Var RadioApiOnly
Var RadioInstallLocal

Var CmdParams
Var ForceRun
Var IsAutoUpdated

; ==================== Páginas do Instalador ====================
!insertmacro MUI_PAGE_WELCOME
Page custom ExistingInstallPage ExistingInstallPageLeave
Page custom LocalModelsPage LocalModelsPageLeave
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES

!define MUI_FINISHPAGE_RUN "$INSTDIR\${APP_EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "Iniciar o Furana agora"
!insertmacro MUI_PAGE_FINISH

; ==================== Páginas do Desinstalador ====================
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "PortugueseBR"

; ==================== Inicialização & Detecção de Versão Antiga ====================
Function .onInit
  StrCpy $ExistingFound "0"
  StrCpy $ExistingVer ""
  StrCpy $ExistingDir ""
  StrCpy $ExistingLegacyDir ""
  StrCpy $ExistingIsOlder "0"
  StrCpy $ExistingAction "update"
  StrCpy $InstallLocalModels "0"
  StrCpy $ForceRun "0"
  StrCpy $IsAutoUpdated "0"

  ${GetParameters} $CmdParams
  ClearErrors
  ${GetOptions} $CmdParams "--force-run" $0
  ${IfNot} ${Errors}
    StrCpy $ForceRun "1"
  ${EndIf}
  ClearErrors
  ${GetOptions} $CmdParams "--updated" $0
  ${IfNot} ${Errors}
    StrCpy $IsAutoUpdated "1"
  ${EndIf}
  ClearErrors

  ; 1. Verificar registro do Furana
  ReadRegStr $ExistingVer HKCU "${REG_APP_KEY}" "Version"
  ReadRegStr $ExistingDir HKCU "${REG_APP_KEY}" "InstallDir"
  ${If} $ExistingVer == ""
    ReadRegStr $ExistingVer HKCU "${REG_UNINST_KEY}" "DisplayVersion"
  ${EndIf}
  ${If} $ExistingDir != ""
    ${If} ${FileExists} "$ExistingDir\${APP_EXE}"
      StrCpy $ExistingFound "1"
      StrCpy $INSTDIR "$ExistingDir"
    ${EndIf}
  ${EndIf}
  ${If} $ExistingFound == "0"
    ${If} ${FileExists} "$LOCALAPPDATA\Furana\app\${APP_EXE}"
      StrCpy $ExistingFound "1"
      StrCpy $ExistingDir "$LOCALAPPDATA\Furana\app"
      ${If} $ExistingVer == ""
        StrCpy $ExistingVer "anterior"
      ${EndIf}
    ${EndIf}
  ${EndIf}

  ; 2. Verificar instalação legada (Kobi -> Furana)
  ${If} ${FileExists} "$LOCALAPPDATA\Programs\kobi\Kobi.exe"
    StrCpy $ExistingLegacyDir "$LOCALAPPDATA\Programs\kobi"
    ${If} $ExistingFound == "0"
      StrCpy $ExistingFound "1"
      StrCpy $ExistingVer "legada (Kobi)"
    ${EndIf}
  ${EndIf}
  ${If} ${FileExists} "$LOCALAPPDATA\Programs\Kobi\Kobi.exe"
    StrCpy $ExistingLegacyDir "$LOCALAPPDATA\Programs\Kobi"
    ${If} $ExistingFound == "0"
      StrCpy $ExistingFound "1"
      StrCpy $ExistingVer "legada (Kobi)"
    ${EndIf}
  ${EndIf}

  ; Comparar versão se numérica
  ${If} $ExistingFound == "1"
    ${If} $ExistingVer != ""
    ${AndIf} $ExistingVer != "anterior"
    ${AndIf} $ExistingVer != "legada (Kobi)"
      ${VersionCompare} "${APP_VERSION}" "$ExistingVer" $1
      ; $1 == 1 => APP_VERSION > ExistingVer (versão mais recente sendo instalada sobre antiga!)
      ${If} $1 == 1
        StrCpy $ExistingIsOlder "1"
      ${EndIf}
    ${Else}
      StrCpy $ExistingIsOlder "1"
    ${EndIf}
  ${EndIf}
FunctionEnd

; ==================== Página 1: Versão Antiga Detectada (Atualizar ou Desinstalar) ====================
Function ExistingInstallPage
  ${If} $ExistingFound == "0"
    Abort
  ${EndIf}
  ${If} ${Silent}
    Abort
  ${EndIf}

  ${If} $ExistingIsOlder == "1"
    !insertmacro MUI_HEADER_TEXT "Versão Anterior Detectada" "Uma versão mais antiga do Furana foi encontrada neste computador."
  ${Else}
    !insertmacro MUI_HEADER_TEXT "Instalação Existente Detectada" "O Furana já está instalado neste computador."
  ${EndIf}

  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}

  ${If} $ExistingIsOlder == "1"
    ${NSD_CreateLabel} 0 0 100% 34u "Detectamos uma versão anterior instalada (versão: $ExistingVer).$\r$\nVocê está executando o instalador mais recente do Furana v${APP_VERSION}. O que deseja fazer?"
  ${Else}
    ${NSD_CreateLabel} 0 0 100% 34u "Detectamos uma instalação do Furana neste computador (versão: $ExistingVer).$\r$\nEscolha abaixo se deseja atualizar/reparar para a v${APP_VERSION} ou desinstalar:"
  ${EndIf}
  Pop $1

  ${NSD_CreateRadioButton} 10u 42u 95% 16u "Atualizar para o Furana v${APP_VERSION} (Recomendado)"
  Pop $RadioUpdate
  ${NSD_CreateLabel} 24u 58u 92% 20u "Atualiza o aplicativo, o nome de processo Furana.exe, todas as skills, repositórios e ferramentas mantendo suas conversas e chaves de API."
  Pop $1

  ${NSD_CreateRadioButton} 10u 84u 95% 16u "Desinstalar o Furana deste computador"
  Pop $RadioUninstall
  ${NSD_CreateLabel} 24u 100u 92% 20u "Encerra o aplicativo e remove os arquivos instalados, atalhos e registros do Windows."
  Pop $1

  ${If} $ExistingAction == "uninstall"
    ${NSD_Check} $RadioUninstall
  ${Else}
    ${NSD_Check} $RadioUpdate
  ${EndIf}

  nsDialogs::Show
FunctionEnd

Function ExistingInstallPageLeave
  ${NSD_GetState} $RadioUninstall $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $ExistingAction "uninstall"
    MessageBox MB_YESNO|MB_ICONQUESTION "Tem certeza que deseja desinstalar o Furana deste computador agora?" IDYES do_uninst IDNO cancel_uninst
    cancel_uninst:
      Abort
    do_uninst:
      nsExec::ExecToStack 'taskkill /F /IM Furana.exe /T'
      nsExec::ExecToStack 'taskkill /F /IM Kobi.exe /T'
      nsExec::ExecToStack 'taskkill /F /IM kobi.exe /T'
      Sleep 800
      ${If} $ExistingDir != ""
        RMDir /r "$ExistingDir"
      ${EndIf}
      RMDir /r "$LOCALAPPDATA\Furana\app"
      ${If} $ExistingLegacyDir != ""
        RMDir /r "$ExistingLegacyDir"
      ${EndIf}
      Delete "$DESKTOP\Furana.lnk"
      Delete "$DESKTOP\Kobi.lnk"
      RMDir /r "$SMPROGRAMS\Furana"
      RMDir /r "$SMPROGRAMS\Kobi"
      DeleteRegKey HKCU "${REG_UNINST_KEY}"
      DeleteRegKey HKCU "${REG_APP_KEY}"
      DeleteRegKey HKCU "Software\Kobi"

      MessageBox MB_YESNO|MB_ICONQUESTION "Deseja remover também as skills, repositórios e ferramentas instaladas em $LOCALAPPDATA\Furana?" IDYES wipe_share IDNO finish_uninst
      wipe_share:
        RMDir /r "$LOCALAPPDATA\Furana"
      finish_uninst:
        MessageBox MB_OK|MB_ICONINFORMATION "O Furana foi desinstalado com sucesso."
        Quit
  ${Else}
    StrCpy $ExistingAction "update"
  ${EndIf}
FunctionEnd

; ==================== Página 2: Modelos de IA Locais Recomendados vs Modo API ====================
Function LocalModelsPage
  ${If} ${Silent}
    Abort
  ${EndIf}

  !insertmacro MUI_HEADER_TEXT "Modelos de IA Locais (Opcional)" "Escolha se deseja baixar os modelos locais recomendados agora ou usar apenas APIs."

  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}

  ${NSD_CreateLabel} 0 0 100% 26u "Você gostaria de instalar agora os modelos de IA locais recomendados no seu PC (via Ollama)?"
  Pop $1

  ${NSD_CreateRadioButton} 10u 30u 95% 16u "Não — usar apenas os Modos de API por enquanto (Mais rápido e leve)"
  Pop $RadioApiOnly
  ${NSD_CreateLabel} 24u 46u 92% 28u "Inicia o Furana pronto para IA Rápida por API (Venice AI, OpenRouter, Cloudflare AI, Gemini, Groq, etc.) sem baixar gigabytes agora. Você poderá instalar e usar modelos locais depois a qualquer momento em Cérebro -> No meu PC."
  Pop $1

  ${NSD_CreateRadioButton} 10u 80u 95% 16u "Sim — instalar Ollama + Modelos Locais Recomendados agora"
  Pop $RadioInstallLocal
  ${NSD_CreateLabel} 24u 96u 92% 30u "Baixa e configura automaticamente o Ollama com Qwen 3.5 4B (Geral), Qwen 3.5 9B (Dev) e WhiteRabbitNeo 7B (Cybersegurança). Requer internet (~14 GB de download)."
  Pop $1

  ${If} $InstallLocalModels == "1"
    ${NSD_Check} $RadioInstallLocal
  ${Else}
    ${NSD_Check} $RadioApiOnly
  ${EndIf}

  nsDialogs::Show
FunctionEnd

Function LocalModelsPageLeave
  ${NSD_GetState} $RadioInstallLocal $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $InstallLocalModels "1"
  ${Else}
    StrCpy $InstallLocalModels "0"
  ${EndIf}
FunctionEnd

; ==================== Seção Principal de Instalação ====================
Section "Furana + Skills + Repos + Ferramentas" SecMain
  SectionIn RO

  DetailPrint "Encerrando processos antigos (Furana / Kobi)..."
  nsExec::ExecToStack 'taskkill /F /IM Furana.exe /T'
  nsExec::ExecToStack 'taskkill /F /IM Kobi.exe /T'
  nsExec::ExecToStack 'taskkill /F /IM kobi.exe /T'
  Sleep 800

  ; Se havia Kobi legado, remover atalhos antigos para substituir por Furana
  ${If} $ExistingLegacyDir != ""
    Delete "$DESKTOP\Kobi.lnk"
    RMDir /r "$SMPROGRAMS\Kobi"
  ${EndIf}

  DetailPrint "Instalando aplicativo Furana (${APP_EXE})..."
  SetOutPath "$INSTDIR"
  File /r "${STAGE_APP}\*.*"

  DetailPrint "Instalando OpenMausBot, Node.js, Skills, Repositórios, yt-dlp e ADB..."
  SetOutPath "$LOCALAPPDATA\Furana"
  File /r "${STAGE_SHARE}\*.*"

  ; Executar configuração pós-instalação (PATH, MCP servers, escolha de IA e modelos locais opcionais)
  StrCpy $2 "1"
  ${If} $IsAutoUpdated == "1"
    StrCpy $2 "0"
  ${EndIf}

  ${If} $InstallLocalModels == "1"
    DetailPrint "Instalando Ollama e baixando modelos locais recomendados (isso pode levar alguns minutos)..."
  ${Else}
    DetailPrint "Configurando skills, repositórios, servidores MCP e Modo API..."
  ${EndIf}
  nsExec::ExecToLog 'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$LOCALAPPDATA\Furana\install-furana-setup.ps1" -ShareDir "$LOCALAPPDATA\Furana" -InstallLocalModels $InstallLocalModels -WriteChoice $2 -Version "${APP_VERSION}"'

  DetailPrint "Criando desinstalador e atalhos do Windows..."
  WriteUninstaller "$INSTDIR\Uninstall-Furana.exe"

  CreateDirectory "$SMPROGRAMS\Furana"
  CreateShortcut "$SMPROGRAMS\Furana\Furana.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\${APP_EXE}" 0
  CreateShortcut "$SMPROGRAMS\Furana\Desinstalar Furana.lnk" "$INSTDIR\Uninstall-Furana.exe" "" "$INSTDIR\Uninstall-Furana.exe" 0
  CreateShortcut "$DESKTOP\Furana.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\${APP_EXE}" 0

  ; Gravar chaves de registro (usadas para detectar versão antiga em futuras atualizações e no Painel de Controle / Apps do Windows 10/11)
  WriteRegStr HKCU "${REG_APP_KEY}" "Version" "${APP_VERSION}"
  WriteRegStr HKCU "${REG_APP_KEY}" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${REG_APP_KEY}" "ShareDir" "$LOCALAPPDATA\Furana"

  WriteRegStr HKCU "${REG_UNINST_KEY}" "DisplayName" "${APP_NAME}"
  WriteRegStr HKCU "${REG_UNINST_KEY}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "${REG_UNINST_KEY}" "Publisher" "${APP_PUBLISHER}"
  WriteRegStr HKCU "${REG_UNINST_KEY}" "DisplayIcon" "$INSTDIR\${APP_EXE}"
  WriteRegStr HKCU "${REG_UNINST_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${REG_UNINST_KEY}" "UninstallString" '"$INSTDIR\Uninstall-Furana.exe"'
  WriteRegStr HKCU "${REG_UNINST_KEY}" "QuietUninstallString" '"$INSTDIR\Uninstall-Furana.exe" /S'
  WriteRegDWORD HKCU "${REG_UNINST_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${REG_UNINST_KEY}" "NoRepair" 1

  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  ${GetSize} "$LOCALAPPDATA\Furana" "/S=0K" $3 $1 $2
  IntOp $0 $0 + $3
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "${REG_UNINST_KEY}" "EstimatedSize" "$0"
SectionEnd

Function .onInstSuccess
  ${If} ${Silent}
  ${AndIf} $ForceRun == "1"
    Exec '"$INSTDIR\${APP_EXE}"'
  ${EndIf}
FunctionEnd

; ==================== Seção de Desinstalação ====================
Section "Uninstall"
  DetailPrint "Encerrando Furana.exe..."
  nsExec::ExecToStack 'taskkill /F /IM Furana.exe /T'
  Sleep 800

  RMDir /r "$INSTDIR"
  Delete "$DESKTOP\Furana.lnk"
  RMDir /r "$SMPROGRAMS\Furana"
  DeleteRegKey HKCU "${REG_UNINST_KEY}"
  DeleteRegKey HKCU "${REG_APP_KEY}"

  ${IfNot} ${Silent}
    MessageBox MB_YESNO|MB_ICONQUESTION "Deseja remover também as skills, repositórios e ferramentas em $LOCALAPPDATA\Furana? (Escolha 'Não' para manter seus dados para uma futura reinstalação)" IDYES un_wipe IDNO un_keep
    un_wipe:
      RMDir /r "$LOCALAPPDATA\Furana"
    un_keep:
  ${EndIf}
SectionEnd
