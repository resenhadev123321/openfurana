<div align="center">
  <img src="assets/icon.png" alt="OpenFurana" width="128" />

  # OpenFurana (Furana)

  **Agente de IA para desktop — multiagente, por voz, com visão e controle do PC.**

  [![Versão](https://img.shields.io/badge/versão-5.2.0-blue)](https://github.com/resenhadev123321/openfurana/releases)
  [![Plataformas](https://img.shields.io/badge/plataformas-Linux%20%7C%20Windows-informational)](#-requisitos)
  [![Electron](https://img.shields.io/badge/Electron-JavaScript-47848F?logo=electron&logoColor=white)](https://www.electronjs.org/)
  [![Licença](https://img.shields.io/badge/licença-MITNC--1.1-orange)](LICENSE)
</div>

## 📖 Sobre o projeto

O **OpenFurana** (também chamado de **Furana**) é um assistente de desktop multiplataforma para **Linux e Windows**, construído com **Electron**. Ele combina um entalho interativo, uma equipe de agentes especializados, controle por voz, pesquisa na web, visão de tela e controle nativo do computador em um único app.

O projeto foi pensado para ser **modular e extensível**: você pode usar modelos locais via Ollama, conectar suas próprias chaves de APIs de IA, integrar ferramentas externas via MCP e controlar o PC remotamente pelo Telegram ou Discord. As atualizações chegam automaticamente via GitHub Releases.

> Versão atual: **5.2.0** · Autor: **resenhadev**

## 📑 Índice

- [Recursos](#-recursos)
- [Arquitetura](#-arquitetura)
- [Requisitos](#-requisitos)
- [Instalação e uso](#-instalação-e-uso)
- [Configuração](#-configuração)
- [Build e empacotamento](#-build-e-empacotamento)
- [Atualizações](#-atualizações)
- [Solução de problemas](#-solução-de-problemas)
- [Contribuindo](#-contribuindo)
- [Licença](#-licença)
- [Créditos](#-créditos)

## ✨ Recursos

### 🤖 Equipe multiagente (OpenMausBot)

Baseada no [OpenMausBot](https://github.com/milind-soni/OpenMausBot), a equipe conta com **6 agentes especializados**:

- **Furana** — assistente principal
- **Dev** — desenvolvimento e programação
- **Cybersegurança** — análise e segurança
- **Pesquisador** — pesquisa e síntese de informações
- **Operador PC** — automação e controle do computador
- **Criativo** — geração de ideias e conteúdo

Os agentes compartilham memória com sincronização automática em estilo Obsidian (`obsidianmem.js`) e podem alternar instantaneamente entre **IA local (Ollama)** e **APIs na nuvem**.

### 🧠 Provedores de IA integrados

| Provedor | Destaques |
|---|---|
| **Venice AI** | Modelos privados/sem censura, tool-calling, visão, geração de imagens, Conselho e OpenMausBot |
| **OpenRouter** | +400 modelos (incluindo modelos `:free`) em todos os agentes, visão e Conselho |
| **Cloudflare Workers AI** | Inferência rápida na borda, com Account ID automático ou manual |
| **Google Gemini** | Suporte em todos os sistemas de IA |
| **Groq** | Respostas rápidas com failover automático em caso de limite `429` |
| **Claude / ChatGPT / Perplexity** | Integrados como cérebros e ferramentas de chat |
| **Ollama (local)** | Execução offline com dicionário brasileiro de gírias e abreviações ativo no modo local |

### 🎙️ Voz e áudio

- **Transcrição padrão via Groq API** (`whisper-large-v3-turbo`), com fallback automático para Venice AI, OpenAI e Whisper local.
- Comandos de voz, ditado, leitura de respostas (TTS) e reconhecimento do chamado pelo nome.
- Integração com música e controle de reprodução por voz.

### 👁️ Visão, pesquisa e ferramentas integradas

- **GPT-Researcher** — pesquisa web multiplataforma (`assets/gpt_researcher_runner.py`, com fallback integrado)
- **Council** ([mattakins/Council](https://github.com/mattakins/Council)) — conselho multiagente com Chairman
- **yt-dlp** — download de vídeos, áudios, playlists e legendas
- **diagram-design** ([cathrynlavery/diagram-design](https://github.com/cathrynlavery/diagram-design)) — geração de diagramas
- **humanizer** ([blader/humanizer](https://github.com/blader/humanizer)) — humanização de textos
- **superpowers** ([obra/superpowers](https://github.com/obra/superpowers)) — habilidades extras para agentes
- **mobile-mcp** ([mobile-next/mobile-mcp](https://github.com/mobile-next/mobile-mcp)) + ADB — automação de dispositivos móveis
- **DeskDive** ([lymvista/DeskDive](https://github.com/lymvista/DeskDive)), **OpenComputer** e **Jase Vision AI** — visão de tela e controle nativo do computador
- **Visão por webcam** — reconhecimento facial e captura pela câmera

### 🖥️ Produtividade e sistema

- **Entalho interativo (notch)** — barra na parte superior da tela com respostas, notificações, widgets e atalhos.
- **Atalhos globais confiáveis** — no Windows (`GetAsyncKeyState` + `globalShortcut`, resistente a conflitos de AltGr e tela cheia) e no Linux (`evkeys` multidispositivo + `globalShortcut` + foco imediato do entalho).
- **Rotinas, tarefas, lembretes e memória automática** estilo Obsidian.
- **Atualizador automático** conectado ao GitHub Releases.

### 📱 Controle remoto

- **Bot do Telegram** e **bot do Discord** para controlar o PC, a tela e a equipe multiagente remotamente.

## 🏗️ Arquitetura

O app segue o modelo do Electron: um processo principal em Node.js controla janelas, IPC, boot e integrações; o renderer (`src/`) contém as interfaces exibidas ao usuário.

| Arquivo / pasta | Responsabilidade |
|---|---|
| `main.js` | Processo principal do Electron: boot, janelas, IPC, licença, atualizações e orquestração geral |
| `preload.js` | Ponte segura entre o processo principal e as telas (renderer) |
| `src/` | Interfaces: entalho (`notch.*`), painel (`panel.*`), tarefas, loja, onboarding, widgets, câmera, bloqueio, entre outras |
| `agents.js`, `agents-chat.js` | Definição da equipe multiagente e chat entre agentes |
| `openmausbot.js` | Orquestração do OpenMausBot |
| `ai.js` | Provedores de IA, roteamento de requisições e fallbacks |
| `opencomputer.js`, `opencomputer-linux.py`, `deskdive.js`, `jasevision.js` | Controle nativo do computador, automação e visão de tela |
| `integrations.js`, `mcp.js` | Integrações externas e servidores MCP |
| `telegrambot.js`, `discordbot.js` | Controle remoto via Telegram e Discord |
| `voice.js`, `localstt.js`, `tts.js`, `recorder.js` | Voz, transcrição, síntese e gravação |
| `obsidianmem.js`, `src/memgraph.js` | Memória persistente e grafo de memórias |
| `assets/` | Ícone, dicionário PT-BR, runner do GPT-Researcher e arquivos de voz |
| `installer-win/` | Scripts NSIS/PowerShell do instalador para Windows |
| `latest.json` | Metadados da versão e dos instaladores publicados |

## ✅ Requisitos

- **Sistema operacional:** Linux (X11/Wayland) ou Windows 10/11
- **Para desenvolvimento:** Node.js (versão LTS recomendada) e npm
- **Para execução:** Electron (baixado/instalado conforme o fluxo abaixo)
- **Opcional:** Python 3 para o runner do GPT-Researcher e Ollama para uso 100% local
- **Internet:** necessária para provedores de IA na nuvem, atualizações e transcrição via Groq

## 🚀 Instalação e uso

### Para usuários

Baixe o instalador mais recente na página de [Releases](https://github.com/resenhadev123321/openfurana/releases):

- **Windows:** `Furana-Setup-<versão>.exe`
- **Linux:** `Furana-OpenSource.AppImage` (dê permissão de execução antes de abrir)

Na primeira abertura, o Furana pede um nome de usuário e guia a configuração inicial das chaves de IA e do microfone.

### Para desenvolvedores

```bash
git clone https://github.com/resenhadev123321/openfurana.git
cd openfurana
npm install
npx electron .
```

**Ambiente sem monitor (servidor/CI):**

```bash
xvfb-run npx electron . --no-sandbox
```

**Dados isolados para testes** (sem tocar na configuração real):

```bash
DW_DATA=/tmp/teste npx electron .
```

**Capturar screenshot de uma tela sem abrir janela:**

```bash
DW_CAPTURE=/tmp/home.png|panel.html|tab=home npx electron . --no-sandbox
```

## ⚙️ Configuração

- As chaves de API ficam armazenadas localmente em `secrets.bin`, na pasta de dados do app — nada de chaves no código-fonte.
- Configure os provedores pela própria interface de configurações do Furana.
- Para uso local, instale o [Ollama](https://ollama.com/) e selecione o modo local; o dicionário brasileiro de gírias fica ativo automaticamente.
- Para a voz, recomendamos configurar uma chave gratuita da **Groq**; se ela falhar, o app usa os fallbacks disponíveis.
- Consulte [OPENSOURCE-NOTES.md](OPENSOURCE-NOTES.md) para detalhes do build de código aberto e das mudanças em relação à versão original.

## 📦 Build e empacotamento

- **Windows:** scripts em `installer-win/furana-installer.nsi` e `installer-win/install-furana-setup.ps1` (NSIS + PowerShell).
- **Linux (AppImage):** o fluxo resumido é:

```bash
# 1. Empacotar o app.asar (koffi possui binários nativos, por isso o unpack-dir)
npx @electron/asar pack . app.asar --unpack-dir node_modules/koffi

# 2. Substituir resources/app.asar e resources/app.asar.unpacked no AppDir extraído

# 3. Gerar o sistema de arquivos squashfs
mksquashfs <AppDir> app.squashfs -noappend -comp gzip -b 131072 -no-xattrs -all-root

# 4. Juntar com o runtime original (os 188392 primeiros bytes do AppImage original)
head -c 188392 Furana-Linux.AppImage > runtime.bin
cat runtime.bin app.squashfs > Furana-OpenSource.AppImage
chmod +x Furana-OpenSource.AppImage
```

Instruções mais detalhadas estão em [OPENSOURCE-NOTES.md](OPENSOURCE-NOTES.md).

## 🔄 Atualizações

O atualizador automático consulta as releases de `resenhadev123321/openfurana`, baixa o instalador correspondente ao seu sistema (`.exe` no Windows ou `.AppImage` no Linux) e aplica a atualização. As notas de versão e o checklist de publicação ficam em `package.json` e `latest.json`.

## 🧯 Solução de problemas

- **Erro de display no Linux / máquina sem tela:** use `xvfb-run npx electron . --no-sandbox`.
- **Erro de sandbox do Chromium:** adicione `--no-sandbox` ao comando de desenvolvimento.
- **Voz não reconhecida:** verifique o microfone nas configurações e, se possível, configure a chave da Groq; o app alterna automaticamente para os fallbacks.
- **Configuração corrompida em testes:** use `DW_DATA=/tmp/teste` para rodar com dados isolados.
- **Atualização travada:** verifique a conexão com a internet e as permissões de escrita na pasta do app.

## 🤝 Contribuindo

Contribuições são bem-vindas! Abra uma *issue* para relatar bugs ou sugerir recursos e envie um *pull request* com mudanças claras e focadas. Antes de enviar:

- não inclua chaves de API, tokens ou dados pessoais;
- mantenha os avisos de licença e créditos de terceiros;
- revise os assets de terceiros em `assets/`, `src/logos/` e `src/loja/`;
- descreva como testar sua alteração.

## 📄 Licença

Distribuído sob a **MIT + No Capture License (MITNC-1.1)** — `SPDX-License-Identifier: LicenseRef-MITNC-1.1`, baseada em [the-shop/mitnc](https://github.com/the-shop/mitnc). É uma licença *source-available*: o uso, a modificação e a redistribuição são permitidos, sujeitos às condições de atribuição e às restrições de captura/treinamento descritas no texto. Veja o texto completo em [LICENSE](LICENSE).

Copyright (c) 2026 **resenhadev**.

## 🙌 Créditos

- Autor e mantenedor: **resenhadev**
- Projetos de código aberto integrados: [OpenMausBot](https://github.com/milind-soni/OpenMausBot), [Council](https://github.com/mattakins/Council), [diagram-design](https://github.com/cathrynlavery/diagram-design), [humanizer](https://github.com/blader/humanizer), [superpowers](https://github.com/obra/superpowers), [mobile-mcp](https://github.com/mobile-next/mobile-mcp), [DeskDive](https://github.com/lymvista/DeskDive), [yt-dlp](https://github.com/yt-dlp/yt-dlp) e [the-shop/mitnc](https://github.com/the-shop/mitnc).
- Aos demais projetos e comunidades que tornaram o Furana possível.
