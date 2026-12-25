# OpenFurana (Furana v5.2.0)

Assistente de desktop multiplataforma (Linux e Windows) baseado em Electron, com entalho interativo, equipe multi-agente OpenMausBot, controle por voz via Groq Whisper API, pesquisa web com GPT-Researcher, visão de tela/controle nativo (DeskDive + OpenComputer) e visão pela webcam.

## Recursos principais

- **Equipe Multi-Agente ([OpenMausBot](https://github.com/milind-soni/OpenMausBot))**: 6 agentes especializados (Furana, Dev, Cybersegurança, Pesquisador, Operador PC e Criativo) com sincronização automática de memória estilo Obsidian (`obsidianmem.js`) e troca instantânea entre IA Local (Ollama) e APIs.
- **Múltiplas APIs de IA integradas em todos os sistemas**:
  - **Venice AI** (`https://api.venice.ai/api/v1`) — modelos privados/sem censura, tool-calling, visão, geração de imagens, Conselho e OpenMausBot.
  - **OpenRouter** (`https://openrouter.ai/api/v1`) — +400 modelos (incluindo modelos `:free`) em todos os agentes, visão e Conselho.
  - **Cloudflare Workers AI** (`https://api.cloudflare.com/client/v4/accounts/{ACCOUNT_ID}/ai/v1`) — inferência rápida na borda com suporte a Account ID automático ou manual.
  - **Google Gemini**, **Groq** (com failover automático 429), **Claude**, **ChatGPT**, **Perplexity** e **Ollama local** (com dicionário brasileiro de gírias e abreviações ativo apenas no modo local).
- **Transcrição de Voz via Groq API**: motor padrão **Groq Whisper (`whisper-large-v3-turbo`)**, com fallback automático para Venice AI, OpenAI e Whisper local.
- **Repositórios & Ferramentas Embutidos (Linux & Windows)**:
  - **GPT-Researcher** (`gpt_researcher_runner.py` multiplataforma com fallback integrado)
  - **Council** (`mattakins/Council` — Conselho multi-agente + Chairman)
  - **yt-dlp** (vídeos, áudios MP3, playlists e legendas)
  - **diagram-design** (`cathrynlavery/diagram-design`)
  - **humanizer** (`blader/humanizer`)
  - **superpowers** (`obra/superpowers`)
  - **mobile-mcp** (`mobile-next/mobile-mcp` + ADB)
  - **DeskDive** (`lymvista/DeskDive`) + **OpenComputer** + **Jase Vision AI**
- **Atalhos Globais Confiáveis**: modo garantido no Windows (`GetAsyncKeyState` + `globalShortcut`, resistente a conflitos de AltGr/tela cheia) e Linux (`evkeys` multi-dispositivo + `globalShortcut` + foco imediato do entalho).
- **Atualizador Automático via GitHub Releases**: verifica automaticamente novas versões em `resenhadev123321/openfurana`, baixa e atualiza o instalador Windows (`.exe`) ou Linux (`.AppImage`).
- **Bot do Telegram & Discord**: controle remoto completo do PC, tela e equipe multi-agente.

## Rodar em desenvolvimento

```bash
npm install
npx electron .
```

## Licença

Distribuído sob a **MIT + No Capture License (MITNC-1.1)** (`SPDX-License-Identifier: LicenseRef-MITNC-1.1`), baseada em [the-shop/mitnc](https://github.com/the-shop/mitnc). Veja o texto completo em [LICENSE](LICENSE).

Assinado por **resenhadev**.
