# OpenFurana

Assistente de desktop open-source baseado em Electron, com entalho interativo, controle por voz, pesquisa web ultrarrápida, visão de tela e controle do PC em tempo real, e visão pela webcam.

## Recursos principais

- **Pesquisa Web Rápida ([SearXNG](https://github.com/searxng/searxng))**: busca local via API JSON (`searxng.js`) com extração rápida de links diretos no chat (ex.: demos de jogos, downloads e sites oficiais).
- **Visão de Tela & Controle em Tempo Real ([OpenComputer](https://github.com/andykr1k/OpenComputer))**: captura de tela em grade normalizada `0..1000`, `view_region`, cliques, digitação, atalhos e verificação visual após cada ação, com suporte a Linux Wayland (XDG Desktop Portal RemoteDesktop + ScreenCast/PipeWire), Linux X11 (`libXtst`), Windows e macOS.
- **Visão pela Webcam ([Jase Vision AI](https://github.com/Jazblue/jase-vision-ai))**: captura sob demanda e servidor local compatível (`/`, `/analyse`, `/upload`) usando Ollama (`MiniCPM-V`) ou a IA com visão configurada no Furana.
- **Interface de Chat Moderna**: respostas centralizadas com suporte a blocos de código, links clicáveis, cartões de fontes e atalhos rápidos.

## Rodar em desenvolvimento

```bash
npm install
npx electron .
```

Veja [OPENSOURCE-NOTES.md](OPENSOURCE-NOTES.md) para detalhes de build e empacotamento do AppImage.
