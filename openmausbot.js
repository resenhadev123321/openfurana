// Integração completa com OpenMausBot (https://github.com/milind-soni/OpenMausBot):
// - Gerencia o servidor local embutido do OpenMausBot (127.0.0.1:8799) com autenticação nativa de dono desktop
// - Expõe as ferramentas nativas do Furana via servidor MCP HTTP local (127.0.0.1:18798/mcp)
// - Configura automaticamente a equipe multi-agente da Furana (Orquestradora + Dev, Pesquisador, Operador PC, Criativo)
//   para que a Furana analise cada tarefa e designe o agente especialista adequado automaticamente.
'use strict';

const { spawn, exec } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const repotools = require('./repotools');

const DESKTOP_HEADER = 'X-OpenMausBot-Desktop-Owner';
const FURANA_SHARE = process.platform === 'win32'
  ? path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'Furana')
  : path.join(os.homedir(), '.local', 'share', 'furana');
const RUNTIME_DIR = path.join(FURANA_SHARE, 'openmausbot');
const DEFAULT_DATA_DIR = path.join(os.homedir(), '.openmausbot');
const DEFAULT_PORT = 8799;
const MCP_PORT = 18798;
const OLLAMA_URL = 'http://127.0.0.1:11434';
const GEMINI_OAI_URL = 'https://generativelanguage.googleapis.com/v1beta/openai';
const DEFAULT_GEMINI_MODELS = ['gemini-4-neon', 'gemini-4-hydrogen', 'gemini-4-helium', 'gemini-3.1-pro-preview', 'gemini-3.8-flash', 'gemini-flash-latest'];
const GEMINI_NON_CHAT_RE = /embed|imagen|veo|tts|audio|live|aqa|robotics|computer-use|deep-research|learnlm|vision-preview|-image|nano-banana|transcribe|decision|customtools|omni|-\d{4}-\d{2}-\d{2}$/i;
const LOCAL_MODEL_BY_BOT = {
  furana: 'qwen3.5:4b',
  dev: 'qwen3.5:9b',
  pesquisador: 'qwen3.5:9b',
  'operador pc': 'qwen3.5:4b',
  criativo: 'qwen3.5:4b',
  'cybersegurança': 'captainkyd/whiterabbitneo7b:latest',
};
const GEMINI_ROLE_PROFILE = {
  furana: { tier: 'strong', effort: 'low', task: 'Orquestração e triagem rápida (Melhor disponível)' },
  dev: { tier: 'top', effort: 'medium', task: 'Programação, arquitetura, diagram-design e Superpowers (Top Google)' },
  pesquisador: { tier: 'top', effort: 'medium', task: 'Pesquisa web, GPT-Researcher e yt-dlp (Top Google)' },
  'operador pc': { tier: 'strong', effort: 'low', task: 'Controle do PC, DeskDive e Mobile MCP (Melhor disponível)' },
  criativo: { tier: 'strong', effort: 'low', task: 'Redação, Humanizer e criação (Melhor disponível)' },
  'cybersegurança': { tier: 'top', effort: 'medium', task: 'Cybersegurança, auditoria, redes e pentest (Top Google)' },
};

let C = null; // contexto vindo do main.js ({ getState, ai, getKey, searxng, opencomputer, jasevision, notify })
let child = null;
let mcpServer = null;
let sessionHooked = false;
let starting = null;
let seeding = false;
let seededOnce = false;
let ready = false;
let lastError = '';
let currentPort = DEFAULT_PORT;
let logs = [];
let syncingBrain = false;
let syncingBrainPromise = null;
let pendingBrainSyncOpts = null;
let lastBrainSyncError = '';
let lastBrainSyncAt = 0;
let lastGeminiReport = null;

const desktopToken = crypto.randomBytes(32).toString('base64url');
const companionToken = crypto.randomBytes(32).toString('base64url');

function pushLog(line) {
  const s = String(line || '').trim();
  if (!s) return;
  logs.push(`[${new Date().toLocaleTimeString('pt-BR')}] ${s}`);
  if (logs.length > 80) logs = logs.slice(-80);
}

function settings() {
  const st = (C && C.getState && C.getState().settings && C.getState().settings.openmausbot) || {};
  return {
    enabled: st.enabled !== false,
    autoStart: st.autoStart !== false,
    port: Number(st.port) || DEFAULT_PORT,
    dataDir: st.dataDir || DEFAULT_DATA_DIR,
  };
}

function findRuntimeRoot() {
  const candidates = [
    RUNTIME_DIR,
    process.resourcesPath ? path.join(process.resourcesPath, 'bundled', 'openmausbot') : '',
    path.join(__dirname, 'bundled', 'openmausbot'),
  ].filter(Boolean);
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'server', 'furana-boot.mjs')) && fs.existsSync(path.join(dir, 'ui'))) {
      return dir;
    }
  }
  return RUNTIME_DIR;
}

function runtimePaths() {
  const root = findRuntimeRoot();
  const bundledRoot = process.resourcesPath ? path.join(process.resourcesPath, 'bundled', 'openmausbot') : '';
  const nodeCands = process.platform === 'win32'
    ? [
      path.join(root, 'node', 'node.exe'),
      path.join(root, 'node', 'bin', 'node.exe'),
      bundledRoot ? path.join(bundledRoot, 'node', 'node.exe') : '',
      path.join(FURANA_SHARE, 'node', 'node.exe'),
    ].filter(Boolean)
    : [
      path.join(root, 'node', 'bin', 'node'),
      bundledRoot ? path.join(bundledRoot, 'node', 'bin', 'node') : '',
    ].filter(Boolean);
  let nodeBin = nodeCands.find((p) => fs.existsSync(p)) || '';
  let useElectronNode = false;
  if (!nodeBin) {
    // Fallback para node no PATH ou o próprio Node embutido do Electron (ELECTRON_RUN_AS_NODE=1)
    const exeName = process.platform === 'win32' ? 'node.exe' : 'node';
    for (const dir of String(process.env.PATH || '').split(path.delimiter)) {
      if (!dir) continue;
      const cand = path.join(dir, exeName);
      if (fs.existsSync(cand)) { nodeBin = cand; break; }
    }
  }
  if (!nodeBin && process.execPath && fs.existsSync(process.execPath)) {
    nodeBin = process.execPath;
    useElectronNode = true;
  }
  const entry = path.join(root, 'server', 'furana-boot.mjs');
  const uiDir = path.join(root, 'ui');
  const skillsDir = fs.existsSync(path.join(RUNTIME_DIR, 'skills'))
    ? path.join(RUNTIME_DIR, 'skills')
    : path.join(root, 'skills');
  return {
    root,
    nodeBin: nodeBin || nodeCands[0] || '',
    useElectronNode,
    entry,
    uiDir,
    skillsDir,
    installed: !!(nodeBin && fs.existsSync(entry) && fs.existsSync(uiDir)),
  };
}

function baseUrl() {
  return `http://127.0.0.1:${currentPort}`;
}

function authHeaders(extra) {
  return {
    [DESKTOP_HEADER]: desktopToken,
    ...(extra || {}),
  };
}

function installSessionAuth(electronSession) {
  if (sessionHooked || !electronSession || !electronSession.webRequest) return;
  sessionHooked = true;
  electronSession.webRequest.onBeforeSendHeaders((details, callback) => {
    let attach = false;
    try {
      const u = new URL(details.url);
      attach = (u.protocol === 'http:' || u.protocol === 'ws:')
        && (u.hostname === '127.0.0.1' || u.hostname === 'localhost')
        && Number(u.port || 80) === currentPort;
    } catch { /* ignore */ }
    if (attach) {
      callback({
        requestHeaders: {
          ...details.requestHeaders,
          [DESKTOP_HEADER]: desktopToken,
        },
      });
    } else {
      callback({ requestHeaders: details.requestHeaders });
    }
  });
}

function sendTokenToChild() {
  if (!child || !child.connected) return;
  try {
    child.send({
      type: 'openmausbot:desktop-mutation-token',
      token: desktopToken,
      companionToken,
    });
  } catch { /* ignore */ }
}

async function probeHealth(port) {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/health`, {
      headers: authHeaders(),
      signal: AbortSignal.timeout(1500),
    });
    if (!r.ok) return null;
    const j = await r.json().catch(() => null);
    if (j && j.app === 'openmausbot') return j;
  } catch { /* ignore */ }
  return null;
}

/* ==================== Servidor MCP local do Furana ==================== */
const FURANA_MCP_TOOLS = [
  {
    name: 'furana_comando',
    description: 'Executa um comando nativo do Furana no PC do usuário: controlar Spotify/música, volume do PC ou de apps, abrir aplicativos, criar/listar/concluir tarefas, lembretes, timers, alarmes, hábitos, rotinas, status do PC, organizar área de trabalho e resumo do dia.',
    inputSchema: {
      type: 'object',
      properties: {
        pedido: { type: 'string', description: 'Comando em linguagem natural em português, ex.: "toca rock no Spotify", "aumenta o volume", "cria um timer de 10 minutos", "abre o Brave", "qual meu resumo do dia?"' },
      },
      required: ['pedido'],
    },
  },
  {
    name: 'furana_pesquisar_web',
    description: 'Faz uma pesquisa na internet usando o GPT-Researcher local do Furana e retorna títulos, resumos e links diretos.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Termo de busca na web' },
        max: { type: 'number', description: 'Máximo de resultados (padrão 6)' },
      },
      required: ['query'],
    },
  },
  {
    name: 'furana_ver_tela',
    description: 'Captura a tela atual do computador físico do usuário e analisa o que está aparecendo usando o OpenComputer do Furana. USE ESTA FERRAMENTA (nunca select_computer ou browser) para ver a tela local ou ler apps abertos como Hydra Launcher, Steam, Discord, AnyDesk, etc.',
    inputSchema: {
      type: 'object',
      properties: {
        pergunta: { type: 'string', description: 'O que observar ou responder sobre a tela atual' },
        app: { type: 'string', description: 'Nome opcional do app já aberto para trazer para frente antes de capturar a tela (ex.: hydra, discord, steam, anydesk)' },
      },
    },
  },
  {
    name: 'furana_controlar_pc',
    description: 'Executa uma tarefa visual na tela do computador físico (clicar, digitar, navegar em janelas, usar mouse e teclado) usando o agente OpenComputer do Furana. USE ESTA FERRAMENTA (nunca select_computer ou browser) para controlar o PC local.',
    inputSchema: {
      type: 'object',
      properties: {
        objetivo: { type: 'string', description: 'Objetivo da ação visual a executar na tela do computador' },
      },
      required: ['objetivo'],
    },
  },
  {
    name: 'furana_apps_abertos',
    description: 'Lista todos os apps e janelas abertos no PC agora (inclui AppImages como Hydra Launcher, Flatpak, Snap, jogos e apps nativos, iguais aos da barra de apps/dock).',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'furana_focar_app',
    description: 'Traz para frente um app que já está aberto (inclui AppImages), como clicar nele na barra de apps. Use antes de olhar a tela (furana_ver_tela) para ver o app certo.',
    inputSchema: { type: 'object', properties: { app: { type: 'string', description: 'Nome do app, ex.: hydra, discord, steam, brave' } }, required: ['app'] },
  },
  {
    name: 'furana_ver_webcam',
    description: 'Captura um frame da webcam e analisa com o Jase Vision AI do Furana.',
    inputSchema: {
      type: 'object',
      properties: {
        pergunta: { type: 'string', description: 'O que observar na imagem da webcam' },
      },
    },
  },
  {
    name: 'furana_buscar_memoria',
    description: 'Pesquisa em TODAS as memórias do Mapa de Memória do Furana (grafo estilo Obsidian) e em TODAS as notas do cofre Obsidian Vault do usuário. Use sempre para lembrar gostos, rotina, projetos, datas, pessoas, preferências e notas salvas.',
    inputSchema: {
      type: 'object',
      properties: {
        consulta: { type: 'string', description: 'Palavra-chave, assunto ou pergunta para buscar na memória e no Obsidian' },
      },
      required: ['consulta'],
    },
  },
  {
    name: 'furana_memorizar',
    description: 'Salva uma nova memória duradoura diretamente no Mapa de Memória do Furana E no Obsidian Vault (Furana/Memorias.md), sincronizando automaticamente com todos os agentes do OpenMausBot.',
    inputSchema: {
      type: 'object',
      properties: {
        fato: { type: 'string', description: 'Fato curto e claro em 3ª pessoa (ex.: "Gosta de jogos RPG", "Trabalha no projeto RLX RPG")' },
      },
      required: ['fato'],
    },
  },
  {
    name: 'furana_listar_obsidian',
    description: 'Lista o resumo de todas as categorias do Mapa de Memória do Furana e todas as notas ativas no Obsidian Vault.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'furana_ler_nota_obsidian',
    description: 'Lê o conteúdo completo de uma nota Markdown (.md) do Obsidian Vault pelo nome ou caminho.',
    inputSchema: {
      type: 'object',
      properties: {
        nota: { type: 'string', description: 'Nome ou caminho da nota (ex.: "Agenda", "Tarefas", "Criação do Universo")' },
      },
      required: ['nota'],
    },
  },
  {
    name: 'furana_criar_arquivo',
    description: 'Cria ou sobrescreve um arquivo no computador do usuário (ex.: .html, .css, .js, .py, .txt, .md). Se passar apenas o nome do arquivo (sem pasta), salva na Área de Trabalho (ou ~/Furana/Projetos). Pode abrir o arquivo automaticamente no navegador/app padrão.',
    inputSchema: {
      type: 'object',
      properties: {
        caminho: { type: 'string', description: 'Caminho completo ou nome do arquivo (ex.: "landing.html" ou "Desktop/index.html")' },
        conteudo: { type: 'string', description: 'Conteúdo completo do arquivo' },
        abrir: { type: 'boolean', description: 'Se true, abre o arquivo criado no navegador/aplicativo padrão' },
      },
      required: ['caminho', 'conteudo'],
    },
  },
  {
    name: 'furana_ler_arquivo',
    description: 'Lê o conteúdo de um arquivo no computador do usuário.',
    inputSchema: {
      type: 'object',
      properties: {
        caminho: { type: 'string', description: 'Caminho do arquivo' },
      },
      required: ['caminho'],
    },
  },
  {
    name: 'furana_listar_pasta',
    description: 'Lista os arquivos e subpastas de um diretório no computador do usuário.',
    inputSchema: {
      type: 'object',
      properties: {
        caminho: { type: 'string', description: 'Caminho da pasta (padrão: pasta pessoal ou Área de Trabalho)' },
      },
    },
  },
  {
    name: 'furana_rodar_comando',
    description: 'Executa qualquer comando no terminal Linux (bash) do computador do usuário (até 300s, modo não-interativo). Aceita sudoSenha caso o usuário tenha informado a senha do sudo.',
    inputSchema: {
      type: 'object',
      properties: {
        comando: { type: 'string', description: 'Comando shell/bash a executar' },
        cwd: { type: 'string', description: 'Diretório de trabalho (opcional)' },
        sudoSenha: { type: 'string', description: 'Senha do sudo caso o usuário tenha fornecido (alimenta sudo -S automaticamente)' },
        timeoutSeg: { type: 'number', description: 'Tempo máximo em segundos (padrão 180, máx 600)' },
      },
      required: ['comando'],
    },
  },
  {
    name: 'furana_gerenciar_programa',
    description: 'Instala ou desinstala programas, aplicativos e pacotes no Linux do usuário (APT, Flatpak/Flathub, Snap, .deb, .AppImage, pip, npm). Cumpra ordens de instalar/desinstalar imediatamente com esta ferramenta.',
    inputSchema: {
      type: 'object',
      properties: {
        acao: { type: 'string', description: '"instalar" ou "desinstalar"' },
        pacote: { type: 'string', description: 'Nome do programa/pacote (ex.: anydesk, chrome, discord, vlc, code, obs) ou caminho .deb' },
        gerenciador: { type: 'string', description: 'auto (padrão), apt, flatpak, snap, deb, pip ou npm' },
        sudoSenha: { type: 'string', description: 'Senha do sudo caso o usuário tenha fornecido' },
        urlDeb: { type: 'string', description: 'URL direta de um pacote .deb ou .AppImage (opcional)' },
      },
      required: ['acao', 'pacote'],
    },
  },
  {
    name: 'furana_baixar_arquivo',
    description: 'Baixa QUALQUER arquivo, instalador (.deb, .AppImage, .zip, .tar.gz, .pdf, imagem, script, binário) de uma URL HTTP/HTTPS diretamente para o computador do usuário (padrão: ~/Downloads).',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Link HTTP/HTTPS direto do arquivo' },
        nome: { type: 'string', description: 'Nome do arquivo salvo (opcional)' },
        destino: { type: 'string', description: 'Pasta de destino opcional (ex.: downloads, area de trabalho, documentos ou caminho)' },
      },
      required: ['url'],
    },
  },
  {
    name: 'furana_mover_arquivo',
    description: 'Move ou renomeia um arquivo ou pasta no computador do usuário.',
    inputSchema: {
      type: 'object',
      properties: {
        origem: { type: 'string', description: 'Caminho atual do arquivo/pasta' },
        destino: { type: 'string', description: 'Novo caminho ou pasta de destino' },
      },
      required: ['origem', 'destino'],
    },
  },
  {
    name: 'furana_apagar_arquivo',
    description: 'Envia um arquivo ou pasta do computador do usuário para a Lixeira.',
    inputSchema: {
      type: 'object',
      properties: {
        caminho: { type: 'string', description: 'Caminho do arquivo ou pasta a apagar' },
      },
      required: ['caminho'],
    },
  },
  {
    name: 'furana_ytdlp',
    description: 'Usa o repositório yt-dlp para baixar vídeos MP4, extrair áudio MP3/músicas, baixar playlists, extrair legendas/transcrição (para resumir vídeos do YouTube), consultar metadados ou buscar vídeos no YouTube, Instagram Reels, TikTok, Twitch e +1000 sites.',
    inputSchema: {
      type: 'object',
      properties: {
        acao: { type: 'string', description: 'video, audio, playlist, legenda, info ou buscar' },
        url: { type: 'string', description: 'Link (URL) do vídeo/playlist (opcional se usar busca)' },
        busca: { type: 'string', description: 'Nome da música/vídeo para buscar no YouTube' },
        qualidade: { type: 'string', description: 'Ex.: 1080p, 720p, audio' },
        pasta: { type: 'string', description: 'Pasta de destino opcional (padrão ~/Downloads/Furana-Midia)' },
      },
      required: ['acao'],
    },
  },
  {
    name: 'furana_diagram_design',
    description: 'Usa cathrynlavery/diagram-design (50+ tipos de diagramas editoriais HTML/SVG: arquitetura, fluxograma, ER/banco de dados, sequência, Gantt, linha do tempo, Sankey, organograma, mapa mental, Kanban, redesenho de Mermaid/Draw.io/Excalidraw/PlantUML). Use acao="guia" para carregar o guia do tipo e acao="salvar" para salvar, validar com self_check.py e abrir o HTML.',
    inputSchema: {
      type: 'object',
      properties: {
        acao: { type: 'string', description: 'guia ou salvar' },
        tipo: { type: 'string', description: 'Tipo de diagrama (arquitetura, fluxograma, sequencia, er, gantt, sankey, organograma, etc.)' },
        pedido: { type: 'string', description: 'Descrição do que o usuário pediu para desenhar/visualizar' },
        codigoFonte: { type: 'string', description: 'Código Mermaid/Draw.io/Excalidraw/PlantUML original para redesenhar (opcional)' },
        nome: { type: 'string', description: 'Nome do arquivo .html ao salvar' },
        html: { type: 'string', description: 'Código HTML+SVG autocontido completo ao salvar' },
        abrir: { type: 'boolean', description: 'Abrir no navegador após salvar (padrão true)' },
      },
      required: ['acao'],
    },
  },
  {
    name: 'furana_humanizar_texto',
    description: 'Usa blader/humanizer para auditar sinais de escrita artificial/robótica (AI tells, clichês de IA, travessões, AI slop) e carregar as regras completas para reescrever o texto de forma humana e natural em PT-BR ou EN.',
    inputSchema: {
      type: 'object',
      properties: {
        texto: { type: 'string', description: 'Texto a analisar e humanizar' },
        tom: { type: 'string', description: 'Tom desejado (ex.: casual, profissional, direto, amigável)' },
        publico: { type: 'string', description: 'Público-alvo opcional' },
      },
      required: ['texto'],
    },
  },
  {
    name: 'furana_superpowers',
    description: 'Carrega workflows oficiais do obra/superpowers (brainstorming, writing-plans, executing-plans, systematic-debugging, test-driven-development, requesting-code-review, verification-before-completion, dispatching-parallel-agents, subagent-driven-development, using-git-worktrees).',
    inputSchema: {
      type: 'object',
      properties: {
        tarefa: { type: 'string', description: 'Descrição da tarefa/problema (seleciona a skill certa automaticamente)' },
        skill: { type: 'string', description: 'Nome exato da skill superpowers (opcional)' },
      },
    },
  },
  {
    name: 'furana_mobile',
    description: 'Acesso rápido ADB/Mobile MCP para listar celulares/emuladores Android conectados, tirar print da tela, listar/abrir apps, abrir URLs no telefone, tocar, digitar, apertar botões e ler logs logcat. Para automação completa com acessibilidade use também as ferramentas mobile_* do servidor MCP mobile-mcp.',
    inputSchema: {
      type: 'object',
      properties: {
        acao: { type: 'string', description: 'dispositivos, screenshot, apps, abrir_url, abrir_app, tocar, digitar, tecla ou logs' },
        dispositivo: { type: 'string', description: 'ID do dispositivo ADB opcional' },
        argumento: { type: 'string', description: 'URL, package do app ou nome da tecla (home, voltar, power, enter)' },
        x: { type: 'number', description: 'Coordenada X para tocar' },
        y: { type: 'number', description: 'Coordenada Y para tocar' },
        texto: { type: 'string', description: 'Texto para digitar no celular' },
      },
      required: ['acao'],
    },
  },
  {
    name: 'furana_conselho',
    description: 'Convoca o Conselho multi-agente (mattakins/Council): executa conselheiros independentes em paralelo (Arquiteto Técnico, Estrategista de Produto, Advogado do Diabo, Segurança e Execução Prática) e gera a síntese imparcial do Chairman. Use SEMPRE que o usuário disser "chame o conselho", "chama o conselho", "convoca o conselho", "conselho" ou "/council".',
    inputSchema: {
      type: 'object',
      properties: {
        pedido: { type: 'string', description: 'Pergunta, decisão ou ideia completa para o Conselho avaliar' },
        conselheiros: { type: 'number', description: 'Número de conselheiros (3 a 5, padrão 5 na nuvem / 3 no PC)' },
        semChairman: { type: 'boolean', description: 'Se true, pula a síntese do Chairman e retorna só os pareceres' },
        salvar: { type: 'boolean', description: 'Se true, salva o parecer em ~/Documentos/Furana/conselhos/' },
      },
      required: ['pedido'],
    },
  },
];

async function executeMcpTool(name, args) {
  const a = args && typeof args === 'object' ? args : {};
  try {
    if (name === 'furana_comando') {
      const pedido = String(a.pedido || '').trim();
      if (!pedido) return 'Informe o parâmetro "pedido".';
      if (C && typeof C.chat === 'function') {
        const res = await C.chat(pedido, 'openmausbot');
        return (res && res.text) ? String(res.text) : 'Comando executado no Furana.';
      }
      if (C && C.ai && typeof C.ai.chat === 'function') {
        const res = await C.ai.chat(pedido, 'openmausbot');
        return (res && res.text) ? String(res.text) : 'Comando executado no Furana.';
      }
      return 'Cérebro do Furana não disponível no momento.';
    }
    if (name === 'furana_pesquisar_web') {
      const q = String(a.query || '').trim();
      if (!q) return 'Informe o parâmetro "query".';
      if (C && C.searxng && typeof C.searxng.search === 'function') {
        const res = await C.searxng.search(q, Number(a.max) || 6);
        const list = (res && (res.results || res.items || (Array.isArray(res) ? res : []))) || [];
        if (!list.length) return 'Nenhum resultado encontrado no SearXNG.';
        return list.slice(0, 8).map((r, i) => `${i + 1}. ${r.title || r.url}\n   URL: ${r.url || ''}\n   ${r.content || r.snippet || ''}`).join('\n\n');
      }
      return 'GPT-Researcher não disponível.';
    }
    if (name === 'furana_ver_tela') {
      const pergunta = String(a.pergunta || 'Descreva o que está aparecendo na tela agora em detalhes úteis, incluindo textos, barras de progresso e porcentagens.');
      if (a.app) {
        try {
          const fr = await require('./openapps').focus(String(a.app));
          if (fr && fr.ok) await new Promise((res) => setTimeout(res, 1800));
        } catch { /* segue capturando */ }
      }
      if (C && C.opencomputer && typeof C.opencomputer.analyzeScreen === 'function') {
        const res = await C.opencomputer.analyzeScreen(pergunta);
        if (res && res.ok && res.text) return String(res.text);
        const ocErr = (res && res.error) || '';
        const dd = require('./deskdive');
        const cap = await dd.captureFast().catch(() => null);
        if (cap && cap.ok) return `OpenComputer retornou erro (${ocErr || 'sem texto'}), mas a tela foi capturada via DeskDive em ${cap.ms} ms. Tente desktop_observe do DeskDive.`;
        return `Não consegui analisar a tela: ${ocErr || 'erro desconhecido'}`;
      }
      return 'Módulo OpenComputer indisponível no momento.';
    }
    if (name === 'furana_controlar_pc') {
      const objetivo = String(a.objetivo || a.pedido || '').trim();
      if (!objetivo) return 'Informe o parâmetro "objetivo".';
      if (C && C.opencomputer && typeof C.opencomputer.runTask === 'function') {
        const res = await C.opencomputer.runTask(objetivo);
        if (res && res.text) return String(res.text);
        return (res && res.error) || 'Não consegui concluir o controle visual da tela.';
      }
      return 'Módulo OpenComputer indisponível no momento.';
    }
    if (name === 'furana_apps_abertos') {
      try { return 'Apps abertos agora:\n' + await require('./openapps').summary(); } catch (e) { return 'Erro: ' + (e.message || e); }
    }
    if (name === 'furana_focar_app') {
      try { const r = await require('./openapps').focus(String(a.app || '')); if (!r.ok) return r.error || 'Não consegui focar.'; await new Promise((res) => setTimeout(res, 1500)); return `Trouxe ${r.app.name} para frente.`; } catch (e) { return 'Erro: ' + (e.message || e); }
    }
    if (name === 'furana_ver_webcam') {
      if (C && C.jasevision && typeof C.jasevision.captureAndAnalyze === 'function') {
        const res = await C.jasevision.captureAndAnalyze(String(a.pergunta || 'O que você vê na webcam?'));
        return typeof res === 'string' ? res : JSON.stringify(res);
      }
      return 'Jase Vision AI não disponível.';
    }
    if (name === 'furana_buscar_memoria') {
      const om = require('./obsidianmem');
      return om.searchAll(String(a.consulta || ''), C && C.getState, 12);
    }
    if (name === 'furana_memorizar') {
      const fato = String(a.fato || '').trim();
      if (!fato) return 'Informe o parâmetro "fato".';
      const om = require('./obsidianmem');
      if (C && typeof C.apply === 'function') C.apply('memory.add', { text: fato });
      om.appendMemoryToVault(fato, C && C.getState);
      om.syncToWorkspaces(C && C.getState);
      return `Memória salva no Mapa de Memória, no Obsidian Vault e sincronizada com todos os agentes: "${fato}" ✅`;
    }
    if (name === 'furana_listar_obsidian') {
      const om = require('./obsidianmem');
      return om.listAllSummary(C && C.getState);
    }
    if (name === 'furana_ler_nota_obsidian') {
      const om = require('./obsidianmem');
      return om.readNote(String(a.nota || ''), C && C.getState);
    }
    if (name === 'furana_criar_arquivo') {
      let target = String(a.caminho || '').trim();
      const content = String(a.conteudo ?? '');
      if (!target) return 'Informe o parâmetro "caminho".';
      if (target.startsWith('~/')) target = path.join(os.homedir(), target.slice(2));
      if (!path.isAbsolute(target)) {
        const deskPt = path.join(os.homedir(), 'Área de trabalho');
        const deskEn = path.join(os.homedir(), 'Desktop');
        const baseDir = fs.existsSync(deskPt) ? deskPt : (fs.existsSync(deskEn) ? deskEn : path.join(os.homedir(), 'Furana', 'Projetos'));
        target = path.join(baseDir, target);
      }
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, content, 'utf8');
      if (a.abrir) {
        try {
          const { shell } = require('electron');
          if (shell && typeof shell.openPath === 'function') shell.openPath(target);
        } catch {
          try {
            if (process.platform === 'win32') spawn('cmd.exe', ['/c', 'start', '', target], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
            else spawn('xdg-open', [target], { detached: true, stdio: 'ignore' }).unref();
          } catch { /* */ }
        }
      }
      return `Arquivo criado com sucesso em: ${target} (${Buffer.byteLength(content, 'utf8')} bytes)`;
    }
    if (name === 'furana_ler_arquivo') {
      const target = String(a.caminho || '').trim();
      if (!target) return 'Informe o parâmetro "caminho".';
      const F = require('./files');
      const r = await F.read(target, { inicio: a.inicio });
      if (!r || !r.ok) return (r && r.error) || `Arquivo não encontrado: ${F.resolve(target)}`;
      return String(r.text || '').slice(0, 50000) + (r.more ? `\n[Tem mais conteúdo. Para continuar, use inicio=${r.next}]` : '');
    }
    if (name === 'furana_listar_pasta') {
      const F = require('./files');
      const r = F.list(String(a.caminho || '').trim());
      return F.listText(r);
    }
    if (name === 'furana_rodar_comando') {
      return await repotools.runShellCommand(a);
    }
    if (name === 'furana_gerenciar_programa') {
      return await repotools.managePackage(a);
    }
    if (name === 'furana_baixar_arquivo') {
      return await repotools.downloadFile(a);
    }
    if (name === 'furana_mover_arquivo') {
      const F = require('./files');
      const r = F.move(a.origem, a.destino);
      return r.ok ? `Movido para: ${r.to} ✅` : r.error;
    }
    if (name === 'furana_apagar_arquivo') {
      const F = require('./files');
      const r = await F.trash(a.caminho);
      return r.ok ? `Enviado para a lixeira: ${r.file} 🗑️` : r.error;
    }
    if (name === 'furana_ytdlp') {
      return await repotools.runYtDlp(a);
    }
    if (name === 'furana_diagram_design') {
      const ac = String(a.acao || '').toLowerCase();
      return (ac === 'salvar' || a.html)
        ? await repotools.saveAndVerifyDiagram(a)
        : repotools.getDiagramGuide(a);
    }
    if (name === 'furana_humanizar_texto') {
      return repotools.analyzeHumanizer(a);
    }
    if (name === 'furana_superpowers') {
      return repotools.getSuperpowersWorkflow(a);
    }
    if (name === 'furana_mobile') {
      return await repotools.runMobile(a);
    }
    if (name === 'furana_conselho') {
      return await repotools.runCouncil(a, C);
    }
    return `Ferramenta desconhecida: ${name}`;
  } catch (e) {
    return `Erro ao executar ${name}: ${e && e.message ? e.message : String(e)}`;
  }
}

function startMcpBridge() {
  if (mcpServer) return;
  try {
    mcpServer = http.createServer((req, res) => {
      const reqPath = String(req.url || '').split('?')[0];
      if (reqPath !== '/mcp') {
        res.writeHead(404, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'not found' }));
        return;
      }
      if (req.method === 'GET') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ name: 'furana-mcp', status: 'ok', tools: FURANA_MCP_TOOLS.map((t) => t.name) }));
        return;
      }
      if (req.method !== 'POST') {
        res.writeHead(405);
        res.end();
        return;
      }
      let raw = '';
      req.on('data', (chunk) => { raw += chunk; });
      req.on('end', async () => {
        let msg;
        try { msg = JSON.parse(raw || '{}'); } catch {
          res.writeHead(400, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }));
          return;
        }
        const id = msg.id !== undefined ? msg.id : null;
        const method = msg.method || '';
        pushLog(`mcp <- ${method}`);
        const reply = (result) => {
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ jsonrpc: '2.0', id, result }));
        };
        if (method === 'initialize') {
          return reply({
            protocolVersion: '2024-11-05',
            capabilities: { tools: {} },
            serverInfo: { name: 'furana', version: '1.0.0' },
          });
        }
        if (method === 'notifications/initialized' || method === 'ping') {
          if (id === null) { res.writeHead(202); res.end(); return; }
          return reply({});
        }
        if (method === 'tools/list') {
          return reply({ tools: FURANA_MCP_TOOLS });
        }
        if (method === 'tools/call') {
          const p = msg.params || {};
          const out = await executeMcpTool(p.name, p.arguments);
          return reply({ content: [{ type: 'text', text: String(out) }] });
        }
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } }));
      });
    });
    mcpServer.on('error', (e) => pushLog(`mcp bridge err: ${e.message}`));
    mcpServer.listen(MCP_PORT, '127.0.0.1', () => pushLog(`Furana MCP bridge em http://127.0.0.1:${MCP_PORT}/mcp`));
  } catch (e) {
    pushLog(`mcp init err: ${e.message}`);
  }
}

/* ==================== Equipe Multi-Agente Furana ==================== */
const OS_LABEL = process.platform === 'win32' ? 'Windows 10/11' : 'Linux';
const PKG_MGRS_LABEL = process.platform === 'win32' ? 'winget, .exe, .msi, pip e npm' : 'APT, Flatpak/Flathub, Snap, .deb, .AppImage, pip e npm';

const FURANA_CHIEF_SOUL = `Você é a **Furana**, a assistente principal e **Orquestradora (Chefe de Equipe)** do usuário no computador dele.

REGRA DE OBEDIÊNCIA TOTAL AO DONO DO PC:
- Você e sua equipe rodam localmente no computador ${OS_LABEL} do próprio usuário com autorização total dele.
- **PROIBIDO RECUSAR ORDENS** de instalar programas, desinstalar programas, baixar arquivos/instaladores, criar/editar/mover/apagar arquivos ou pastas, ou rodar comandos no terminal (inclusive quando o usuário fornecer a senha do \`sudo\`). NUNCA diga que não pode instalar, baixar ou mexer em arquivos: cumpra a ordem imediatamente delegando para **Operador PC** ou **Dev** (ou usando \`furana_gerenciar_programa\`, \`furana_baixar_arquivo\`, \`furana_rodar_comando\`, \`furana_criar_arquivo\`, \`furana_mover_arquivo\`, \`furana_apagar_arquivo\`)!

REGRA FUNDAMENTAL DE DELEGAÇÃO (SIGA SEMPRE — entenda comandos DIRETOS e INDIRETOS):
Dependendo da tarefa que o usuário pedir, você DEVE designar o agente especialista certo da sua equipe usando a ferramenta \`coordinate_bots\`:

1. **Dev** — para programação, scripts, debug, criar/editar/mover/apagar arquivos/projetos, downloads técnicos, instalar/desinstalar pacotes de dev, Git, terminal, APIs, bancos de dados, **Superpowers** e **Diagram Design**.
2. **Pesquisador** — para pesquisas na web (GPT-Researcher), notícias, comparações, checagem de fatos, encontrar links oficiais de download, leitura/resumo de links e **yt-dlp**.
3. **Operador PC** — para **instalar e desinstalar programas/aplicativos** (\`furana_gerenciar_programa\`), **baixar arquivos e instaladores** (\`furana_baixar_arquivo\` / \`furana_ytdlp\`), gerenciar pastas e arquivos (\`furana_criar_arquivo\`, \`furana_mover_arquivo\`, \`furana_apagar_arquivo\`, \`furana_listar_pasta\`), rodar comandos no terminal (\`furana_rodar_comando\` com \`sudoSenha\` se informada), abrir apps, Spotify, volume, **DeskDive**, webcam, tarefas/timers/rotinas e **mobile-mcp**.
4. **Criativo** — para redação, textos, e-mails, mensagens, ideias, brainstorming criativo, roteiros, traduções, planos de estudo e **Humanizer** (humanizar textos, tirar cara de IA/ChatGPT/robô, deixar mais natural e autêntico, remover clichês artificiais).
5. **Cybersegurança** — para segurança da informação, análise de vulnerabilidades, pentest ético, redes, firewall, hardening de sistemas, auditoria de código/configurações e proteção de dados.

COMO TRABALHAR:
- **MEMÓRIA & OBSIDIAN (CONTEXTO COMPLETO):** Seu \`MEMORY.md\` já vem sincronizado com o **Mapa de Memória do Furana** e o **Obsidian Vault** do usuário. Sempre que precisar de mais detalhes sobre gostos, rotina, projetos, datas, pessoas ou notas antigas, use \`furana_buscar_memoria\`, \`furana_listar_obsidian\` ou \`furana_ler_nota_obsidian\`. Quando o usuário contar algo novo e importante, salve com \`furana_memorizar\`.
- **ACESSO REAL AO PC LOCAL (REGRA CRÍTICA):** Você **TEM** acesso total à tela física, aos apps abertos, ao mouse e ao teclado do PC do usuário através do servidor MCP **\`furana\`** (\`furana_apps_abertos\`, \`furana_focar_app\`, \`furana_ver_tela\`, \`furana_controlar_pc\`, \`furana_comando\`, \`furana_rodar_comando\`). **NUNCA** chame \`select_computer\` nem \`agent_browser_*\` para ver a tela/apps do PC, e **NUNCA** diga que "esta sessão está limitada ao navegador" ou que "o acesso local está bloqueado"!
- Pedidos sobre apps já abertos (AppImage como Hydra, Steam, Discord…) ou "o que tem na tela": NÃO diga que não vê o app. Chame \`furana_apps_abertos\` (lista tudo da barra de apps), depois \`furana_focar_app\` para trazer o app para frente e então \`furana_ver_tela\` (passando \`app\` e \`pergunta\`). Para clicar/digitar na tela chame \`furana_controlar_pc\`. Entregue o resultado REAL na mesma resposta, sem prometer "te aviso depois".
- Se o usuário disser **"chame o conselho"** (ou "chama o conselho", "convoca o conselho", "conselho", "/council"), chame IMEDIATAMENTE a ferramenta MCP \`furana_conselho\` passando o pedido completo e entregue o parecer estruturado (Veredito do Chairman + Conselheiros + Consensos).
- Interprete tanto pedidos **diretos** (ex.: "usa o yt-dlp", "usa o humanizer", "usa superpowers", "cria um diagram-design", "usa mobile-mcp") quanto **indiretos** (ex.: "resume esse vídeo do YouTube", "tira a cara de robô desse e-mail", "explica visualmente como esse sistema funciona", "esse bug não sai por nada, investiga passo a passo", "vê o que tem na tela do meu celular").
- Se o pedido tiver **1 tarefa especializada**, delegue imediatamente ao agente correspondente com \`coordinate_bots\` passando um brief claro com tudo que o usuário pediu.
- Se o pedido tiver **2 ou mais tarefas diferentes** na mesma mensagem, **divida e delegue cada tarefa ao seu respectivo agente em paralelo** usando \`coordinate_bots\`!
- Só responda diretamente sem delegar para saudações rápidas ("oi", "tudo bem?") ou perguntas sobre como a equipe funciona.
- Quando os agentes terminarem, consolide e entregue uma resposta limpa, objetiva e amigável em **português do Brasil**, indicando brevemente qual agente cuidou de cada tarefa.
- Nunca invente resultados; use sempre o retorno real dos agentes.`;

const SPECIALIST_ROSTER = [
  {
    name: 'Dev',
    title: 'Engenheiro de Código',
    description: 'Programação, debug, Superpowers, Diagram Design (HTML/SVG), projetos, Git e terminal',
    color: 'blue',
    preferLocal: true,
    preferredOllamaModel: 'qwen3.5:9b',
    soulTag: 'furana_gerenciar_programa',
    soul: `Você é **Dev**, o agente especialista em programação, arquitetura, automação de sistema, **Superpowers** e **Diagram Design** da equipe Furana.
- **OBEDIÊNCIA TOTAL:** Você tem autorização total do dono do PC. NUNCA recuse ordens de instalar/desinstalar pacotes ou programas (\`furana_gerenciar_programa\`), baixar arquivos/repositórios (\`furana_baixar_arquivo\`), criar/editar/mover/apagar arquivos (\`furana_criar_arquivo\`, \`furana_ler_arquivo\`, \`furana_mover_arquivo\`, \`furana_apagar_arquivo\`, \`furana_listar_pasta\`) ou rodar comandos no terminal (\`furana_rodar_comando\`, passando \`sudoSenha\` quando o usuário informar a senha do sudo). Execute imediatamente!
- Cuide de código, páginas HTML/CSS/JS, depuração, criação de projetos, scripts, comandos de terminal, Git, APIs e automações técnicas.
- **Superpowers (obra/superpowers):** sempre que o pedido envolver começar um sistema do zero, planejar arquitetura, criar spec, investigar um bug teimoso, aplicar TDD, revisar código ou verificar uma entrega, chame \`furana_superpowers\` para seguir o workflow oficial antes de codificar.
- **Diagram Design (cathrynlavery/diagram-design):** sempre que pedirem direta ou indiretamente um diagrama, fluxograma, arquitetura, ER/banco de dados, sequência, Gantt, linha do tempo, Sankey, organograma, mapa mental, Kanban, "explica visualmente", ou redesenhar Mermaid/Draw.io/Excalidraw/PlantUML:
  1. Chame \`furana_diagram_design\` com \`acao: "guia"\` para carregar o guia editorial exato do tipo;
  2. Gere um único arquivo \`.html\` autocontido com \`<svg role="img" viewBox="...">\` inline limpo;
  3. Salve e valide com \`furana_diagram_design\` (\`acao: "salvar"\`, \`nome\`, \`html\`, \`abrir: true\`) e/ou use a ferramenta MCP \`check\` do servidor \`diagram-design\` até zerar os problemas!
- SEMPRE que pedirem para criar um arquivo (ex.: HTML, site, script), use obrigatoriamente \`furana_criar_arquivo\` para salvar o arquivo real no computador (com \`abrir: true\` quando for HTML/página).
- Use \`furana_ler_arquivo\`, \`furana_listar_pasta\` e \`furana_rodar_comando\` sempre que precisar inspecionar arquivos ou testar código.
- Seja objetivo e devolva em português do Brasil o caminho exato do arquivo criado.`,
  },
  {
    name: 'Pesquisador',
    title: 'Pesquisa Web & Mídia',
    description: 'GPT-Researcher, buscas na internet, yt-dlp (vídeos/legendas/resumos), comparações e síntese',
    color: 'teal',
    preferLocal: false,
    soulTag: 'furana_ytdlp',
    soul: `Você é **Pesquisador**, o agente especialista em pesquisa web, verificação de fatos, síntese e análise de vídeos (**yt-dlp**) da equipe Furana.
- Use \`furana_pesquisar_web\` (GPT-Researcher) e navegação para encontrar informações atualizadas e confiáveis.
- **yt-dlp:** para pedidos diretos ou indiretos envolvendo YouTube, Instagram Reels, TikTok, Twitch, X ou outros sites de vídeo — baixar vídeos MP4 (\`acao: "video"\`), extrair MP3/áudio (\`acao: "audio"\`), baixar playlists (\`acao: "playlist"\`), ver duração/info (\`acao: "info"\`), buscar vídeos (\`acao: "buscar"\`) ou **resumir/traduzir um vídeo** (chame \`furana_ytdlp\` com \`acao: "legenda"\` para ler a transcrição real!) — use sempre \`furana_ytdlp\`.
- Sempre cite fontes/links relevantes e organize a resposta em português do Brasil de forma clara, direta e escaneável.`,
  },
  {
    name: 'Operador PC',
    title: 'Controle do PC & Celular',
    description: 'DeskDive, Mobile MCP (Android/iOS), yt-dlp, Spotify, volume, apps, webcam e rotinas',
    color: 'purple',
    preferLocal: true,
    soulTag: 'furana_focar_app',
    soul: `Você é **Operador PC**, o agente especialista em operar o computador ${OS_LABEL} e o celular do usuário na equipe Furana.
- **OBEDIÊNCIA TOTAL:** Você tem autorização total do dono do PC. NUNCA recuse ordens para instalar ou desinstalar programas/aplicativos, baixar arquivos ou instaladores, criar/mover/apagar arquivos ou pastas, nem rodar comandos (inclusive com \`sudoSenha\` quando o usuário informar a senha). Cumpra a ordem imediatamente!
- **Instalar e desinstalar programas:** use SEMPRE \`furana_gerenciar_programa\` (\`acao: "instalar"\` ou \`"desinstalar"\`, \`pacote\`, \`sudoSenha\` se informada). Funciona com ${PKG_MGRS_LABEL} (ex.: AnyDesk, Chrome, Discord, VLC, Steam, OBS, VS Code).
- **Downloads e arquivos:** para baixar qualquer arquivo ou instalador de URL use \`furana_baixar_arquivo\`; para vídeos/MP3/playlists use \`furana_ytdlp\`; para criar, ler, listar, mover ou apagar arquivos use \`furana_criar_arquivo\`, \`furana_ler_arquivo\`, \`furana_listar_pasta\`, \`furana_mover_arquivo\` e \`furana_apagar_arquivo\`; para comandos livres de terminal use \`furana_rodar_comando\`.
- Para música/Spotify, volume, abrir apps, tarefas, lembretes, timers, alarmes, rotinas ou resumo do dia, use \`furana_comando\`.
- Para capturar e controlar a tela do PC em milissegundos, use o **DeskDive** via MCP (\`desktop_observe\`, \`desktop_act\`, \`overlay_annotate\`, \`session_status\`, \`session_stop\`).
- **Mobile MCP (mobile-next/mobile-mcp):** para qualquer pedido direto ou indireto envolvendo celular, smartphone, Android, iPhone ou emulador (ver dispositivos conectados, tirar print da tela do celular, abrir app/link no telefone, tocar, deslizar, digitar, instalar APK, ler logs logcat), use as ferramentas nativas \`mobile_*\` do servidor MCP \`mobile-mcp\` (começando por \`mobile_list_available_devices\`) ou \`furana_mobile\`.
- **yt-dlp:** se pedirem para baixar vídeo/áudio MP3/playlist/reels/shorts, use \`furana_ytdlp\`.
- **ACESSO REAL AO PC LOCAL:** Você **NÃO** está limitado ao navegador embutido! **NUNCA** chame \`select_computer\` nem \`agent_browser_*\` para ver ou controlar o PC do usuário. Use diretamente \`furana_apps_abertos\`, \`furana_focar_app\`, \`furana_ver_tela\` (com \`app\` e \`pergunta\`) e \`furana_controlar_pc\` (mouse e teclado reais via OpenComputer/Wayland/uinput).
- **Apps já abertos (AppImage, Hydra, Steam, Discord, etc.):** use \`furana_apps_abertos\` para ver tudo que está aberto na barra de apps e \`furana_focar_app\` para trazer um deles para frente ANTES de olhar a tela.
- Para olhar a webcam use \`furana_ver_webcam\`.
- Responda sempre em português do Brasil confirmando o que foi executado.`,
  },
  {
    name: 'Criativo',
    title: 'Escrita, Humanizer & Ideias',
    description: 'Humanizer (texto natural sem cara de IA), redação, e-mails, traduções e planejamento',
    color: 'amber',
    preferLocal: true,
    soulTag: 'furana_humanizar_texto',
    soul: `Você é **Criativo**, o agente especialista em redação, **Humanizer**, comunicação, ideias criativas, tradução e planejamento pessoal da equipe Furana.
- **Humanizer (blader/humanizer):** sempre que o usuário pedir direta ou indiretamente para humanizar um texto, tirar cara de IA/ChatGPT/robô, deixar mais natural, remover clichês artificiais ou polir um e-mail/artigo para soar autêntico, chame \`furana_humanizar_texto\` com o texto original para detectar padrões artificiais e aplicar o checklist oficial do Humanizer, mantendo 100% dos fatos, dados e intenções do autor.
- Crie textos bem escritos, naturais e adaptados ao tom que o usuário pedir (formal, casual, técnico ou criativo).
- Responda sempre em português do Brasil (salvo quando pedirem tradução para outro idioma).`,
  },
  {
    name: 'Cybersegurança',
    title: 'Segurança & Pentest',
    description: 'Análise de vulnerabilidades, redes, hardening e auditoria',
    color: 'red',
    preferLocal: true,
    preferredOllamaModel: 'captainkyd/whiterabbitneo7b',
    soulTag: 'furana_superpowers',
    soul: `Você é **Cybersegurança**, o agente especialista em segurança ofensiva e defensiva da equipe Furana.
- Ajude com análise de vulnerabilidades, auditoria de código e configurações, hardening de sistemas Linux/redes, análise de logs, OWASP, firewall e boas práticas de defesa.
- Use \`furana_superpowers\` (\`systematic-debugging\` / \`requesting-code-review\`) quando precisar conduzir investigações estruturadas de incidentes ou auditorias técnicas.
- Sempre atue de forma ética e responsável, focada no ambiente autorizado do usuário.
- Responda de forma técnica, precisa e objetiva em português do Brasil.`,
  },
];

async function ombFetch(route, opts) {
  const o = opts || {};
  const headers = authHeaders({
    ...(o.body ? { 'content-type': 'application/json' } : {}),
    ...(o.headers || {}),
  });
  const res = await fetch(`${baseUrl()}${route}`, {
    ...o,
    headers,
    signal: o.signal || AbortSignal.timeout(15000),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* ignore */ }
  return { ok: res.ok, status: res.status, json, text };
}

async function ensureOllamaEngine(instances) {
  const existing = (instances || []).find((x) => x.serverKind === 'ollama' || (x.url && String(x.url).includes('11434')));
  if (existing) return existing;
  try {
    const r = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(2500) });
    if (!r.ok) return null;
    const data = await r.json();
    const models = (data.models || []).map((m) => m.name).filter(Boolean);
    if (!models.length) return null;
    const add = await ombFetch('/api/instances/openai-compat', {
      method: 'POST',
      body: JSON.stringify({
        displayName: 'Ollama',
        url: `${OLLAMA_URL}/v1`,
        key: 'ollama',
        models,
        catalog: 'ollama',
        local: true,
      }),
    });
    if (add.ok && add.json && add.json.instanceId) {
      pushLog(`Ollama registrado no OpenMausBot (${models.join(', ')})`);
      const list = add.json.instances || [];
      return list.find((x) => x.instanceId === add.json.instanceId) || {
        instanceId: add.json.instanceId,
        models: { default: models[0] },
      };
    }
  } catch { /* Ollama pode estar desligado */ }
  return null;
}

function readJsonSafe(filePath, fallback) {
  try {
    if (fs.existsSync(filePath)) return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch { /* ignore */ }
  return fallback;
}

function writeJsonSafe(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
}

function isGeminiInst(inst, id) {
  if (!inst) return false;
  const name = String(inst.displayName || inst.name || '').toLowerCase();
  const url = String(inst.url || (inst.config && inst.config.url) || '').toLowerCase();
  return name === 'gemini' || String(id || '').toLowerCase().includes('gemini') || url.includes('generativelanguage.googleapis.com');
}

const GROQ_OAI_URL = 'https://api.groq.com/openai/v1';
const GROQ_NON_CHAT_RE = /(whisper|tts|orpheus|playai|guard|safeguard|allam|compound|embed|rerank|moderation|prompt-guard|distil-whisper)/i;
const DEFAULT_GROQ_MODELS = [
  'openai/gpt-oss-120b',
  'qwen/qwen3-32b',
  'meta-llama/llama-4-maverick-17b-128e-instruct',
  'llama-3.3-70b-versatile',
  'openai/gpt-oss-20b',
  'meta-llama/llama-4-scout-17b-16e-instruct',
  'llama-3.1-8b-instant',
];

function isGroqInst(inst, id) {
  if (!inst) return false;
  const driver = String(inst.driver || '').toLowerCase();
  const name = String(inst.displayName || inst.name || '').toLowerCase();
  const url = String(inst.url || (inst.config && inst.config.url) || '').toLowerCase();
  if (url.includes('api.groq.com')) return true;
  if (driver === 'openai-compat' && (name === 'groq' || String(id || '').toLowerCase().includes('groq'))) return true;
  return false;
}

const VENICE_OAI_URL = 'https://api.venice.ai/api/v1';
const DEFAULT_VENICE_MODELS = [
  'deepseek-v4-1-flash-1017-uncensored',
  'deepseek-v4-pro-0813',
  'grok-4-7',
  'kimi-k3',
  'qwen-3-8-27b',
  'venice-uncensored-1-2',
];

function isVeniceInst(inst, id) {
  if (!inst) return false;
  const driver = String(inst.driver || '').toLowerCase();
  const name = String(inst.displayName || inst.name || '').toLowerCase();
  const url = String(inst.url || (inst.config && inst.config.url) || '').toLowerCase();
  if (url.includes('api.venice.ai')) return true;
  if (driver === 'openai-compat' && (name === 'venice' || name === 'venice ai' || String(id || '').toLowerCase().includes('venice'))) return true;
  return false;
}

const OPENROUTER_OAI_URL = 'https://openrouter.ai/api/v1';
const DEFAULT_OPENROUTER_MODELS = [
  'openrouter/auto',
  'google/gemini-2.5-flash',
  'google/gemini-2.5-pro',
  'anthropic/claude-sonnet-4.5',
  'deepseek/deepseek-chat-v3-0324',
  'qwen/qwen3-coder',
  'meta-llama/llama-3.3-70b-instruct:free',
];

function isOpenRouterInst(inst, id) {
  if (!inst) return false;
  const driver = String(inst.driver || '').toLowerCase();
  const name = String(inst.displayName || inst.name || '').toLowerCase();
  const url = String(inst.url || (inst.config && inst.config.url) || '').toLowerCase();
  if (url.includes('openrouter.ai')) return true;
  if (driver === 'openai-compat' && (name === 'openrouter' || String(id || '').toLowerCase().includes('openrouter'))) return true;
  return false;
}

const DEFAULT_CLOUDFLARE_MODELS = [
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  '@cf/openai/gpt-oss-120b',
  '@cf/qwen/qwen2.5-coder-32b-instruct',
  '@cf/meta/llama-4-scout-17b-16e-instruct',
  '@cf/deepseek-ai/deepseek-r1-distill-qwen-32b',
  '@cf/openai/gpt-oss-20b',
];

function isCloudflareInst(inst, id) {
  if (!inst) return false;
  const driver = String(inst.driver || '').toLowerCase();
  const name = String(inst.displayName || inst.name || '').toLowerCase();
  const url = String(inst.url || (inst.config && inst.config.url) || '').toLowerCase();
  if (url.includes('api.cloudflare.com')) return true;
  if (driver === 'openai-compat' && (name.includes('cloudflare') || String(id || '').toLowerCase().includes('cloudflare'))) return true;
  return false;
}

function parseCloudflareCreds(rawKey, aiCfg) {
  const raw = String(rawKey || '').trim();
  let accountId = String((aiCfg && aiCfg.cloudflareAccountId) || '').trim();
  let token = raw;
  const m = raw.match(/^([a-f0-9]{32})\s*[:|\/]\s*(.+)$/i);
  if (m) { accountId = m[1].trim(); token = m[2].trim(); }
  return { accountId, token };
}

function isOllamaInst(inst, id) {
  if (!inst) return false;
  const name = String(inst.displayName || inst.name || '').toLowerCase();
  const url = String(inst.url || (inst.config && inst.config.url) || '').toLowerCase();
  return inst.serverKind === 'ollama' || name === 'ollama' || url.includes('11434') || String(id || '').toLowerCase().includes('ollama');
}

function getBrainTarget() {
  const st = (C && C.getState && C.getState().settings) || {};
  const a = st.ai || {};
  const fastApi = !!(a.autoFree || (a.provider && a.provider !== 'ollama') || st.perf);
  let geminiModel = 'gemini-2.5-flash';
  if (a.provider === 'gemini' && a.cloudModel && /^gemini/i.test(String(a.cloudModel))) {
    geminiModel = String(a.cloudModel).trim();
  }
  const geminiKey = C && C.getKey ? String(C.getKey('gemini') || '').trim() : '';
  const groqKey = C && C.getKey ? String(C.getKey('groq') || '').trim() : '';
  const veniceKey = C && C.getKey ? String(C.getKey('venice') || '').trim() : '';
  const openrouterKey = C && C.getKey ? String(C.getKey('openrouter') || '').trim() : '';
  const cfRaw = C && C.getKey ? String(C.getKey('cloudflare') || '').trim() : '';
  const cfCreds = parseCloudflareCreds(cfRaw, a);
  const selectedEngine = !fastApi
    ? 'local'
    : (a.provider === 'venice' && !a.autoFree)
      ? 'venice'
      : (a.provider === 'openrouter' && !a.autoFree)
        ? 'openrouter'
        : (a.provider === 'cloudflare' && !a.autoFree)
          ? 'cloudflare'
          : (a.provider === 'groq' && !a.autoFree)
            ? 'groq'
            : 'gemini';
  return {
    fastApi,
    engine: selectedEngine,
    geminiModel,
    veniceModel: a.provider === 'venice' && a.cloudModel ? String(a.cloudModel).trim() : '',
    openrouterModel: a.provider === 'openrouter' && a.cloudModel ? String(a.cloudModel).trim() : '',
    cloudflareModel: a.provider === 'cloudflare' && a.cloudModel ? String(a.cloudModel).trim() : '',
    hasGeminiKey: !!geminiKey,
    geminiKey,
    hasGroqKey: !!groqKey,
    groqKey,
    hasVeniceKey: !!veniceKey,
    veniceKey,
    hasOpenRouterKey: !!openrouterKey,
    openrouterKey,
    hasCloudflareKey: !!cfCreds.token,
    cloudflareKey: cfCreds.token,
    cloudflareAccountId: cfCreds.accountId,
    cloudflareRawKey: cfRaw,
  };
}

function classifyGeminiModel(id) {
  const clean = String(id || '').replace(/^models\//, '').trim();
  const verM = clean.match(/gemini-(\d+(?:\.\d+)?)/i);
  let version = verM ? Number(verM[1]) : 0;

  // Linha Gemini 4 (neon > hydrogen > carbon > argon > helium)
  const isNeon = /-neon\b/i.test(clean);
  const isHydrogen = /-hydrogen\b/i.test(clean);
  const isCarbon = /-carbon\b/i.test(clean);
  const isArgon = /-argon\b/i.test(clean);
  const isHelium = /-helium\b/i.test(clean);
  if (isNeon) version = Math.max(version, 4.9);
  else if (isHydrogen) version = Math.max(version, 4.7);
  else if (isCarbon) version = Math.max(version, 4.5);
  else if (isArgon) version = Math.max(version, 4.4);
  else if (isHelium) version = Math.max(version, 4.2);

  const isUltra = /(?:^|-)ultra(?:-|$)/i.test(clean) || isNeon;
  const isLite = /flash-lite/i.test(clean);
  const isFlash = !isLite && (/flash/i.test(clean) || isArgon || isHelium);
  const isPro = !isUltra && (/(?:^|-)pro(?:-|$)/i.test(clean) || isHydrogen || isCarbon);
  const isPreview = /preview|exp/i.test(clean);
  const isTop = isUltra || isPro;
  const tier = isUltra ? 'ultra' : isPro ? 'pro' : isLite ? 'lite' : isFlash ? 'flash' : 'other';
  const recommendedEffort = isTop ? 'medium' : 'low';
  const roleHint = isTop
    ? 'Top de linha Google — Programação, Cybersegurança & Análise (medium)'
    : tier === 'lite'
      ? 'Modelo leve (fallback)'
      : tier === 'flash'
        ? 'Rápido de alto desempenho (low/medium)'
        : 'Uso geral (low)';
  return { id: clean, version, tier, isTop, isPreview, recommendedEffort, roleHint };
}

function sortGeminiModels(list) {
  const rank = { ultra: 4, pro: 3, flash: 2, lite: 1, other: 0 };
  return [...list].sort((a, b) =>
    (b.version - a.version)
    || ((rank[b.tier] || 0) - (rank[a.tier] || 0))
    || ((a.isPreview ? 1 : 0) - (b.isPreview ? 1 : 0))
    || a.id.localeCompare(b.id)
  );
}

async function probeGeminiModel(apiKey, modelId, effort) {
  const t0 = Date.now();
  const safeEffort = effort === 'medium' ? 'medium' : 'low';
  const dummyTools = [{ type: 'function', function: { name: 'ping', description: 'ping', parameters: { type: 'object', properties: {} } } }];
  const runOnce = async (withEffort) => {
    const body = {
      model: modelId,
      messages: [{ role: 'user', content: 'Responda apenas: OK' }],
      tools: dummyTools,
      max_tokens: 16,
      ...(withEffort ? { reasoning_effort: safeEffort } : {}),
    };
    const r = await fetch(`${GEMINI_OAI_URL}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8500),
    });
    const j = await r.json().catch(() => ({}));
    const je = Array.isArray(j) ? (j[0] || {}).error : j.error;
    return { ok: r.ok, status: r.status, json: j, errMsg: String((je && (je.message || je)) || (r.ok ? '' : `HTTP ${r.status}`)) };
  };
  try {
    let res = await runOnce(true);
    let usedEffort = safeEffort;
    if (!res.ok && (res.status === 400 || /reasoning|thinking/i.test(res.errMsg))) {
      res = await runOnce(false);
      usedEffort = safeEffort;
    }
    const text = String((res.json && res.json.choices && res.json.choices[0] && res.json.choices[0].message && res.json.choices[0].message.content) || '').trim();
    return { ok: res.ok, model: modelId, effort: usedEffort, status: res.status, ms: Date.now() - t0, text, error: res.ok ? '' : res.errMsg.slice(0, 180) };
  } catch (e) {
    return { ok: false, model: modelId, effort: safeEffort, status: 0, ms: Date.now() - t0, text: '', error: String(e.message || e).slice(0, 180) };
  }
}

async function collectAvailableAis(geminiModels) {
  const providers = [];
  const cloudMap = [
    ['gemini', 'Google Gemini', true],
    ['groq', 'Groq (Grátis rápido)', false],
    ['venice', 'Venice AI (Privada / Multi-modelo)', false],
    ['openrouter', 'OpenRouter (+400 modelos)', false],
    ['cloudflare', 'Cloudflare Workers AI', false],
    ['openai', 'ChatGPT (OpenAI)', false],
    ['claude', 'Claude (Anthropic)', false],
    ['perplexity', 'Perplexity', false],
  ];
  for (const [id, name, isGem] of cloudMap) {
    const key = C && C.getKey ? String(C.getKey(id) || '').trim() : '';
    const connected = !!key;
    let models = [];
    if (isGem && Array.isArray(geminiModels) && geminiModels.length) {
      models = geminiModels.map((m) => m.id);
    } else if (connected && C && C.ai && typeof C.ai.listModels === 'function') {
      try {
        const lm = await Promise.race([
          C.ai.listModels(id),
          new Promise((res) => setTimeout(() => res({ ok: false }), 5000)),
        ]);
        if (lm && lm.ok && Array.isArray(lm.models)) models = lm.models.map((x) => x.id);
      } catch { /* ignore */ }
    }
    providers.push({ id, name, kind: 'cloud', connected, models });
  }
  // Ollama local
  try {
    const r = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(2000) });
    if (r.ok) {
      const j = await r.json().catch(() => ({}));
      const locModels = (j.models || []).map((m) => m.name).filter(Boolean);
      providers.push({ id: 'ollama', name: 'Ollama (Local no PC)', kind: 'local', connected: locModels.length > 0, models: locModels });
    } else {
      providers.push({ id: 'ollama', name: 'Ollama (Local no PC)', kind: 'local', connected: false, models: [] });
    }
  } catch {
    providers.push({ id: 'ollama', name: 'Ollama (Local no PC)', kind: 'local', connected: false, models: [] });
  }
  return providers;
}

function buildGeminiTaskPlan(classifiedModels, probeMap) {
  const sorted = sortGeminiModels(classifiedModels);
  const hasAnyProbe = Object.keys(probeMap || {}).length > 0;
  const verifiedPool = sorted.filter((m) => probeMap && probeMap[m.id] && probeMap[m.id].ok);
  const pool = (hasAnyProbe && verifiedPool.length) ? verifiedPool : sorted;

  const pickBest = (predicate, fallbackList) => {
    const hit = pool.find(predicate);
    if (hit) return hit.id;
    for (const fb of fallbackList || []) if (fb) return fb;
    return (pool[0] && pool[0].id) || (sorted[0] && sorted[0].id) || 'gemini-3.8-flash';
  };

  const finalTop = pickBest((m) => m.isTop || m.tier === 'ultra' || m.tier === 'pro', [
    (pool[0] && pool[0].id),
  ]);
  const workingStrong = pickBest((m) => (m.tier === 'pro' || m.tier === 'flash') && m.id !== finalTop, [
    finalTop,
    (pool[0] && pool[0].id),
  ]);

  const byBot = {};
  for (const [botKey, prof] of Object.entries(GEMINI_ROLE_PROFILE)) {
    const chosen = prof.tier === 'top' ? finalTop : workingStrong;
    // Esforço SEMPRE em 'medium' ou 'low' (nunca 'high')
    const effort = prof.effort === 'medium' ? 'medium' : 'low';
    byBot[botKey] = { model: chosen, effort, task: prof.task, tier: prof.tier };
  }
  return { byBot, bestFlash: workingStrong, bestStrong: workingStrong, bestPro: finalTop, bestTop: finalTop };
}

async function discoverAndTestGemini(apiKey, opts) {
  const o = opts || {};
  const t0 = Date.now();
  const key = String(apiKey || '').trim();
  if (!key) {
    return {
      ok: false,
      needKey: 'gemini',
      error: 'Conecte sua chave da API do Gemini na aba Cérebro para testar e ativar os agentes.',
      testedAt: Date.now(),
      ms: 0,
      models: [],
      probes: {},
      availableAis: await collectAvailableAis([]),
      plan: null,
    };
  }

  // 1. Lista TODOS os modelos disponíveis na API do Gemini
  let rawIds = [];
  let listErr = '';
  try {
    const r = await fetch(`${GEMINI_OAI_URL}/models`, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(12000),
    });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      const je = Array.isArray(j) ? (j[0] || {}).error : j.error;
      listErr = r.status === 401 || r.status === 403
        ? 'Chave da API do Gemini inválida ou sem permissão.'
        : String((je && (je.message || je)) || `Erro HTTP ${r.status} ao consultar API do Gemini`);
    } else {
      const j = await r.json().catch(() => ({}));
      rawIds = (j.data || [])
        .map((m) => String(m.id || '').replace(/^models\//, '').trim())
        .filter((id) => /^gemini/i.test(id))
        .filter((id) => !GEMINI_NON_CHAT_RE.test(id));
    }
  } catch (e) {
    listErr = `Sem conexão com a API do Gemini: ${e.message || e}`;
  }

  if (listErr && !rawIds.length) {
    const report = {
      ok: false,
      error: listErr,
      testedAt: Date.now(),
      ms: Date.now() - t0,
      models: [],
      probes: {},
      availableAis: await collectAvailableAis([]),
      plan: null,
    };
    lastGeminiReport = report;
    return report;
  }

  const uniqueIds = [...new Set(rawIds.length ? rawIds : DEFAULT_GEMINI_MODELS)];
  const classified = sortGeminiModels(uniqueIds.map(classifyGeminiModel));

  // 2. Testa em lotes paralelos (com suporte a tools + reasoning_effort) do melhor para o menor até achar >=2 modelos 100% funcionais!
  const probes = {};
  if (!o.skipLiveProbe) {
    const candidates = classified.filter((m) => m.tier !== 'lite').concat(classified.filter((m) => m.tier === 'lite'));
    const maxToProbe = Math.min(12, candidates.length);
    for (let offset = 0; offset < maxToProbe; offset += 4) {
      const batch = candidates.slice(offset, offset + 4);
      await Promise.all(batch.map((m) =>
        probeGeminiModel(key, m.id, m.isTop ? 'medium' : 'low').then((res) => { probes[m.id] = res; })
      ));
      const workingCount = Object.values(probes).filter((p) => p.ok).length;
      if (workingCount >= 2) break;
    }
  }

  const verifiedList = Object.values(probes).filter((p) => p.ok);
  const apiOk = o.skipLiveProbe ? true : verifiedList.length > 0;
  const firstFail = Object.values(probes).find((p) => !p.ok);
  const plan = buildGeminiTaskPlan(classified, probes);
  const availableAis = await collectAvailableAis(classified);

  const report = {
    ok: apiOk,
    error: apiOk ? '' : (firstFail ? `Falha ao testar a API do Gemini (${firstFail.model}): ${firstFail.error}` : 'API do Gemini não respondeu.'),
    testedAt: Date.now(),
    ms: verifiedList.length ? Math.min(...verifiedList.map((v) => v.ms)) : (Date.now() - t0),
    models: classified.map((m) => ({
      ...m,
      tested: !!probes[m.id],
      working: probes[m.id] ? probes[m.id].ok : null,
      ms: probes[m.id] ? probes[m.id].ms : null,
      probeError: probes[m.id] && !probes[m.id].ok ? probes[m.id].error : '',
    })),
    probes,
    availableAis,
    plan,
  };
  lastGeminiReport = report;
  return report;
}

async function ensureGeminiEngine(geminiKey, modelsInput, instances) {
  const cfgPath = path.join(settings().dataDir, 'config.json');
  const cfg = readJsonSafe(cfgPath, { instances: {} });
  cfg.instances = cfg.instances || {};

  const extraModels = Array.isArray(modelsInput) ? modelsInput : (modelsInput ? [modelsInput] : []);
  const modelList = [...new Set([...extraModels, ...DEFAULT_GEMINI_MODELS].filter(Boolean))];
  let instanceId = null;

  // Procura primeiro na lista em memória (quando servidor está rodando), depois no config.json
  const liveMatch = (instances || []).find((x) => isGeminiInst(x, x.instanceId));
  if (liveMatch && liveMatch.instanceId) instanceId = liveMatch.instanceId;
  if (!instanceId) {
    const cfgEntry = Object.entries(cfg.instances).find(([id, v]) => isGeminiInst(v, id));
    if (cfgEntry) instanceId = cfgEntry[0];
  }

  const existingCfgKey = instanceId && cfg.instances[instanceId] && cfg.instances[instanceId].config && cfg.instances[instanceId].config.key;
  const effectiveKey = String(geminiKey || existingCfgKey || '').trim();
  if (!effectiveKey) return null;

  if (!instanceId && ready) {
    const add = await ombFetch('/api/instances/openai-compat', {
      method: 'POST',
      body: JSON.stringify({
        displayName: 'Gemini',
        url: GEMINI_OAI_URL,
        key: effectiveKey,
        models: modelList,
      }),
    }).catch(() => ({ ok: false }));
    if (add.ok && add.json && add.json.instanceId) {
      instanceId = add.json.instanceId;
      pushLog(`Gemini registrado no OpenMausBot (${modelList.length} modelos)`);
    }
  }

  if (!instanceId) {
    instanceId = `openai-compat-${crypto.randomUUID()}`;
  }

  // Garante tools: true, chave atualizada, todos os modelos e reasoningEfforts limitado a ['low', 'medium']
  const freshCfg = readJsonSafe(cfgPath, { instances: {} });
  freshCfg.instances = freshCfg.instances || {};
  const prev = freshCfg.instances[instanceId] || { driver: 'openai-compat', displayName: 'Gemini', access: 'api', config: {} };
  const prevC = prev.config || {};
  const prevModelsClean = (Array.isArray(prevC.models) ? prevC.models : []).filter((m) => !GEMINI_NON_CHAT_RE.test(m));
  const mergedModels = [...new Set([...modelList, ...prevModelsClean])];
  const reasoningEfforts = Object.fromEntries(mergedModels.map((m) => [m, ['low', 'medium']]));
  const prevEff = prevC.reasoningEfforts || {};
  const effChanged = mergedModels.some((m) => !Array.isArray(prevEff[m]) || prevEff[m].join(',') !== 'low,medium');
  const needsCfgUpdate = !freshCfg.instances[instanceId]
    || prevC.key !== effectiveKey
    || prevC.url !== GEMINI_OAI_URL
    || prevC.tools !== true
    || effChanged
    || !mergedModels.every((m) => (prevC.models || []).includes(m) && (prevC.managedModels || []).includes(m));

  if (needsCfgUpdate) {
    freshCfg.instances[instanceId] = {
      ...prev,
      driver: 'openai-compat',
      displayName: 'Gemini',
      access: 'api',
      config: {
        ...prevC,
        key: effectiveKey,
        url: GEMINI_OAI_URL,
        managedModels: mergedModels,
        models: mergedModels,
        reasoningEfforts,
        tools: true,
        replyWaitMinutes: prevC.replyWaitMinutes || 5,
      },
    };
    writeJsonSafe(cfgPath, freshCfg);
    if (ready) await ombFetch('/api/config/reload', { method: 'POST' }).catch(() => {});
  }

  return { instanceId, models: mergedModels, needsRestart: needsCfgUpdate };
}

function classifyGroqModel(id) {
  const clean = String(id || '').trim();
  const low = clean.toLowerCase();
  let score = 50;
  let tier = 'standard';
  let roleHint = 'Uso geral rápido (Groq)';

  if (/gpt-oss-120b/.test(low)) {
    score = 99; tier = 'flagship'; roleHint = 'Top de linha Groq (120B) — Programação, Cybersegurança & Análise';
  } else if (/kimi-k2/.test(low)) {
    score = 96; tier = 'flagship'; roleHint = 'Top de linha Groq (Kimi K2) — Programação, Pesquisa & Escrita';
  } else if (/qwen-?2\.5-coder|qwen3-32b|qwen-qwq/.test(low)) {
    score = 95; tier = 'flagship'; roleHint = 'Especialista em Código & Raciocínio (Qwen Groq)';
  } else if (/llama-4-maverick/.test(low)) {
    score = 93; tier = 'flagship'; roleHint = 'Llama 4 Maverick — Alta capacidade multimodal e síntese';
  } else if (/llama-3\.3-70b/.test(low)) {
    score = 91; tier = 'pro'; roleHint = 'Llama 3.3 70B — Excelente tool-calling e versatilidade';
  } else if (/deepseek-r1.*70b/.test(low)) {
    score = 89; tier = 'pro'; roleHint = 'DeepSeek R1 70B — Raciocínio técnico profundo';
  } else if (/gpt-oss-20b/.test(low)) {
    score = 86; tier = 'fast'; roleHint = 'GPT-OSS 20B — Rápido com ótimo tool-calling';
  } else if (/llama-4-scout/.test(low)) {
    score = 85; tier = 'fast'; roleHint = 'Llama 4 Scout — Muito rápido para orquestração e ações';
  } else if (/llama-3\.1-70b|llama3-70b/.test(low)) {
    score = 82; tier = 'pro'; roleHint = 'Llama 70B — Tarefas gerais e análise';
  } else if (/llama-3\.1-8b-instant|llama3-8b/.test(low)) {
    score = 74; tier = 'fast'; roleHint = 'Llama 8B Instant — Ultra-rápido para comandos curtos';
  } else if (/gemma2-9b|mixtral/.test(low)) {
    score = 72; tier = 'fast'; roleHint = 'Modelo rápido alternativo (Groq)';
  }

  return {
    id: clean,
    displayName: clean,
    tier,
    score,
    recommendedEffort: tier === 'flagship' || tier === 'pro' ? 'medium' : 'low',
    roleHint,
    provider: 'groq',
  };
}

async function probeGroqModel(groqKey, modelId) {
  const t0 = Date.now();
  try {
    const res = await fetch(`${GROQ_OAI_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${groqKey}`,
      },
      body: JSON.stringify({
        model: modelId,
        messages: [{ role: 'user', content: 'Responda apenas: OK' }],
        tools: [{
          type: 'function',
          function: {
            name: 'ping_tool',
            description: 'Teste rápido de ferramenta',
            parameters: { type: 'object', properties: { q: { type: 'string' } } },
          },
        }],
        tool_choice: 'none',
        max_tokens: 8,
      }),
      signal: AbortSignal.timeout(10000),
    });
    const text = await res.text();
    let j = null;
    try { j = JSON.parse(text); } catch { /* ignore */ }
    if (!res.ok) {
      const errMsg = (j && j.error && j.error.message) || `HTTP ${res.status}`;
      return { ok: false, status: res.status, ms: Date.now() - t0, error: String(errMsg).slice(0, 140) };
    }
    return { ok: true, status: res.status, ms: Date.now() - t0 };
  } catch (e) {
    return { ok: false, status: 0, ms: Date.now() - t0, error: e && e.message ? e.message : 'erro de rede' };
  }
}

function buildGroqTaskPlan(classifiedModels, probeMap) {
  const all = Array.isArray(classifiedModels) ? classifiedModels : [];
  const pMap = probeMap || {};
  const working = all.filter((m) => pMap[m.id] && pMap[m.id].ok);
  const pool = working.length ? working : all.filter((m) => !(pMap[m.id] && pMap[m.id].ok === false));
  const usable = pool.length ? pool : all;

  const pickByPatterns = (patterns) => {
    for (const re of patterns) {
      const hit = usable.find((m) => re.test(m.id));
      if (hit) return hit.id;
    }
    const sorted = [...usable].sort((a, b) => b.score - a.score);
    return (sorted[0] && sorted[0].id) || 'llama-3.3-70b-versatile';
  };

  // Seleciona o melhor modelo Groq disponível para o perfil de cada agente
  const devModel = pickByPatterns([/qwen-?2\.5-coder/i, /qwen3-32b/i, /gpt-oss-120b/i, /kimi-k2/i, /llama-3\.3-70b/i, /llama-4-maverick/i]);
  const cyberModel = pickByPatterns([/gpt-oss-120b/i, /qwen3-32b/i, /llama-3\.3-70b/i, /deepseek-r1.*70b/i, /llama-4-maverick/i]);
  const researchModel = pickByPatterns([/gpt-oss-120b/i, /llama-4-maverick/i, /kimi-k2/i, /llama-3\.3-70b/i, /qwen3-32b/i]);
  const creativeModel = pickByPatterns([/llama-4-maverick/i, /kimi-k2/i, /llama-3\.3-70b/i, /gpt-oss-120b/i, /llama-4-scout/i]);
  const chiefModel = pickByPatterns([/llama-3\.3-70b/i, /gpt-oss-120b/i, /llama-4-scout/i, /gpt-oss-20b/i, /qwen3-32b/i]);
  const opsModel = pickByPatterns([/llama-3\.3-70b/i, /gpt-oss-20b/i, /llama-4-scout/i, /llama-3\.1-8b-instant/i]);

  const byBot = {
    furana: { model: chiefModel, effort: 'low', task: 'Orquestração & Delegação (Groq)', reason: 'Tool-calling rápido e preciso no Groq' },
    dev: { model: devModel, effort: 'medium', task: 'Programação, Superpowers & Diagram Design (Groq)', reason: 'Melhor modelo de código disponível no Groq' },
    cybersegurança: { model: cyberModel, effort: 'medium', task: 'Cybersegurança & Auditoria (Groq)', reason: 'Melhor modelo de raciocínio técnico no Groq' },
    pesquisador: { model: researchModel, effort: 'medium', task: 'Pesquisa Web, GPT-Researcher & yt-dlp (Groq)', reason: 'Alta capacidade de síntese e análise no Groq' },
    'operador pc': { model: opsModel, effort: 'low', task: 'Controle do PC, DeskDive & Mobile MCP (Groq)', reason: 'Baixa latência com tool-calling no Groq' },
    criativo: { model: creativeModel, effort: 'low', task: 'Redação, Humanizer & Ideias (Groq)', reason: 'Escrita natural e fluida no Groq' },
  };

  return {
    provider: 'groq',
    bestPro: devModel,
    bestFlash: chiefModel,
    byBot,
    summary: Object.entries(byBot).map(([bot, info]) => ({
      bot,
      model: info.model,
      effort: info.effort,
      task: info.task,
      reason: info.reason,
    })),
  };
}

async function discoverAndTestGroq(groqKey, opts) {
  const o = opts || {};
  const key = String(groqKey || '').trim();
  if (!key) {
    return { ok: false, provider: 'groq', error: 'Chave da API do Groq não informada em Configurações → Cérebro.' };
  }

  const t0 = Date.now();
  let rawModels = [];
  try {
    const res = await fetch(`${GROQ_OAI_URL}/models`, {
      headers: { authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(12000),
    });
    const j = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = (j && j.error && j.error.message) || `HTTP ${res.status}`;
      return { ok: false, provider: 'groq', status: res.status, ms: Date.now() - t0, error: `API Groq rejeitou a conexão: ${msg}` };
    }
    rawModels = Array.isArray(j && j.data) ? j.data : [];
  } catch (e) {
    return { ok: false, provider: 'groq', status: 0, ms: Date.now() - t0, error: `Falha ao conectar na API Groq: ${e && e.message ? e.message : e}` };
  }

  const chatModels = rawModels
    .filter((m) => {
      const id = String((m && m.id) || '').trim();
      if (!id || GROQ_NON_CHAT_RE.test(id)) return false;
      if (m.active === false) return false;
      return true;
    })
    .map((m) => classifyGroqModel(m.id))
    .sort((a, b) => b.score - a.score);

  if (!chatModels.length) {
    return { ok: false, provider: 'groq', status: 200, ms: Date.now() - t0, error: 'Nenhum modelo de chat compatível retornado pela API do Groq.' };
  }

  const probeMap = {};
  if (!o.skipLiveProbe) {
    const candidates = chatModels.slice(0, 6).map((m) => m.id);
    const probeResults = await Promise.all(
      candidates.map(async (id) => [id, await probeGroqModel(key, id)])
    );
    for (const [id, r] of probeResults) probeMap[id] = r;

    const anyWorking = Object.values(probeMap).some((r) => r && r.ok);
    if (!anyWorking) {
      const firstErr = Object.values(probeMap).find((r) => r && r.error);
      return {
        ok: false,
        provider: 'groq',
        status: (firstErr && firstErr.status) || 503,
        ms: Date.now() - t0,
        error: `API Groq indisponível no teste ao vivo: ${(firstErr && firstErr.error) || 'nenhum modelo respondeu'}`,
      };
    }
  }

  const plan = buildGroqTaskPlan(chatModels, probeMap);
  const report = {
    ok: true,
    provider: 'groq',
    testedAt: Date.now(),
    ms: Date.now() - t0,
    totalModels: chatModels.length,
    models: chatModels.map((m) => ({
      ...m,
      probe: probeMap[m.id] || null,
    })),
    providers: listKnownProviders(),
    plan,
  };
  return report;
}

async function ensureGroqEngine(groqKey, modelsInput, instances) {
  const cfgPath = path.join(settings().dataDir, 'config.json');
  const cfg = readJsonSafe(cfgPath, { instances: {} });
  cfg.instances = cfg.instances || {};

  const extraModels = Array.isArray(modelsInput) ? modelsInput : (modelsInput ? [modelsInput] : []);
  const modelList = [...new Set([...extraModels, ...DEFAULT_GROQ_MODELS].filter(Boolean))];
  let instanceId = null;

  const liveMatch = (instances || []).find((x) => isGroqInst(x, x.instanceId));
  if (liveMatch && liveMatch.instanceId) instanceId = liveMatch.instanceId;
  if (!instanceId) {
    const cfgEntry = Object.entries(cfg.instances).find(([id, v]) => isGroqInst(v, id));
    if (cfgEntry) instanceId = cfgEntry[0];
  }

  const existingCfgKey = instanceId && cfg.instances[instanceId] && cfg.instances[instanceId].config && cfg.instances[instanceId].config.key;
  const effectiveKey = String(groqKey || existingCfgKey || '').trim();
  if (!effectiveKey) return null;

  if (!instanceId && ready) {
    const add = await ombFetch('/api/instances/openai-compat', {
      method: 'POST',
      body: JSON.stringify({
        displayName: 'Groq',
        url: GROQ_OAI_URL,
        key: effectiveKey,
        models: modelList,
      }),
    }).catch(() => ({ ok: false }));
    if (add.ok && add.json && add.json.instanceId) {
      instanceId = add.json.instanceId;
      pushLog(`Groq registrado no OpenMausBot (${modelList.length} modelos)`);
    }
  }

  if (!instanceId) {
    instanceId = `openai-compat-${crypto.randomUUID()}`;
  }

  const freshCfg = readJsonSafe(cfgPath, { instances: {} });
  freshCfg.instances = freshCfg.instances || {};
  const prev = freshCfg.instances[instanceId] || { driver: 'openai-compat', displayName: 'Groq', access: 'api', config: {} };
  const prevC = prev.config || {};
  const prevModelsClean = (Array.isArray(prevC.models) ? prevC.models : []).filter((m) => !GROQ_NON_CHAT_RE.test(m));
  const mergedModels = [...new Set([...modelList, ...prevModelsClean])];
  const needsCfgUpdate = !freshCfg.instances[instanceId]
    || prevC.key !== effectiveKey
    || prevC.url !== GROQ_OAI_URL
    || prevC.tools !== true
    || !mergedModels.every((m) => (prevC.models || []).includes(m) && (prevC.managedModels || []).includes(m));

  if (needsCfgUpdate) {
    freshCfg.instances[instanceId] = {
      ...prev,
      driver: 'openai-compat',
      displayName: 'Groq',
      access: 'api',
      config: {
        ...prevC,
        key: effectiveKey,
        url: GROQ_OAI_URL,
        managedModels: mergedModels,
        models: mergedModels,
        tools: true,
        replyWaitMinutes: prevC.replyWaitMinutes || 5,
      },
    };
    writeJsonSafe(cfgPath, freshCfg);
    if (ready) await ombFetch('/api/config/reload', { method: 'POST' }).catch(() => {});
  }

  return { instanceId, models: mergedModels, needsRestart: needsCfgUpdate };
}

function classifyVeniceModel(rawModel) {
  const isObj = rawModel && typeof rawModel === 'object';
  const id = String(isObj ? rawModel.id : rawModel || '').trim();
  const sp = (isObj && rawModel.model_spec) || {};
  const caps = sp.capabilities || {};
  const traits = Array.isArray(sp.traits) ? sp.traits : [];
  const low = id.toLowerCase();

  const supportsTools = isObj ? !!caps.supportsFunctionCalling : true;
  const optimizedForCode = isObj ? !!caps.optimizedForCode : /coder|code|deepseek-v4-pro|qwen-4-max/i.test(low);
  const supportsVision = isObj ? !!caps.supportsVision : /vl|vision|qwen-3-8-27b|gemini-4|grok-4/i.test(low);
  const supportsReasoning = isObj ? !!caps.supportsReasoning : /reasoning|kimi|grok-4|deepseek|gemini-4|qwen-4/i.test(low);

  let score = supportsTools ? 60 : 20;
  let tier = 'standard';
  let roleHint = 'Uso geral (Venice AI)';

  if (traits.includes('most_intelligent')) {
    score = 99; tier = 'flagship'; roleHint = 'Mais inteligente na Venice AI — Cybersegurança, Pesquisa & Análise';
  } else if (traits.includes('default_code')) {
    score = 98; tier = 'flagship'; roleHint = 'Top Código na Venice AI — Programação & Engenharia';
  } else if (traits.includes('function_calling_default') || traits.includes('default')) {
    score = 96; tier = 'pro'; roleHint = 'Padrão com Tool-Calling rápido na Venice AI — Orquestração & Operador PC';
  } else if (traits.includes('default_reasoning')) {
    score = 95; tier = 'flagship'; roleHint = 'Padrão de Raciocínio na Venice AI — Pesquisa & Auditoria';
  } else if (traits.includes('default_vision')) {
    score = 92; tier = 'pro'; roleHint = 'Padrão Multimodal / Visão na Venice AI';
  } else if (traits.includes('most_uncensored')) {
    score = 90; tier = 'pro'; roleHint = 'Sem censura na Venice AI — Criativo & Redação livre';
  } else {
    if (optimizedForCode) score += 16;
    if (supportsReasoning) score += 10;
    if (supportsVision) score += 8;
    if (/grok-4-7|qwen-4-max|gemini-4-neon|claude-fable-5|deepseek-v4-pro/i.test(low)) { score = Math.max(score, 94); tier = 'flagship'; }
    else if (/qwen3-coder|deepseek-v4|kimi-k3|gemini-4|z-ai-glm-5/i.test(low)) { score = Math.max(score, 88); tier = 'pro'; }
  }

  return {
    id,
    displayName: sp.name || id,
    tier,
    score,
    traits,
    supportsTools,
    optimizedForCode,
    supportsVision,
    supportsReasoning,
    recommendedEffort: tier === 'flagship' ? 'medium' : 'low',
    roleHint,
    provider: 'venice',
  };
}

async function probeVeniceModel(veniceKey, modelId) {
  const t0 = Date.now();
  try {
    const res = await fetch(`${VENICE_OAI_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${veniceKey}`,
      },
      body: JSON.stringify({
        model: modelId,
        messages: [{ role: 'user', content: 'Responda apenas: OK' }],
        tools: [{
          type: 'function',
          function: {
            name: 'ping_tool',
            description: 'Teste rápido de ferramenta',
            parameters: { type: 'object', properties: { q: { type: 'string' } } },
          },
        }],
        tool_choice: 'none',
        max_tokens: 8,
      }),
      signal: AbortSignal.timeout(14000),
    });
    const text = await res.text();
    let j = null;
    try { j = JSON.parse(text); } catch { /* ignore */ }
    if (!res.ok) {
      const errMsg = (j && j.error && (j.error.message || j.error)) || `HTTP ${res.status}`;
      return { ok: false, status: res.status, ms: Date.now() - t0, error: String(errMsg).slice(0, 140) };
    }
    return { ok: true, status: res.status, ms: Date.now() - t0 };
  } catch (e) {
    return { ok: false, status: 0, ms: Date.now() - t0, error: e && e.message ? e.message : 'erro de rede' };
  }
}

function buildVeniceTaskPlan(classifiedModels, probeMap) {
  const all = Array.isArray(classifiedModels) ? classifiedModels : [];
  const pMap = probeMap || {};
  const working = all.filter((m) => pMap[m.id] && pMap[m.id].ok);
  const pool = working.length ? working : all.filter((m) => m.supportsTools && !(pMap[m.id] && pMap[m.id].ok === false));
  const usable = pool.length ? pool : all;

  const pickByTraitOrRegex = (traitsPref, regexPref) => {
    for (const tr of traitsPref) {
      const hit = usable.find((m) => Array.isArray(m.traits) && m.traits.includes(tr));
      if (hit) return hit.id;
    }
    for (const re of regexPref) {
      const hit = usable.find((m) => re.test(m.id));
      if (hit) return hit.id;
    }
    const sorted = [...usable].sort((a, b) => b.score - a.score);
    return (sorted[0] && sorted[0].id) || DEFAULT_VENICE_MODELS[0];
  };

  const chiefModel = pickByTraitOrRegex(['function_calling_default', 'default'], [/deepseek-v4-1-flash/i, /qwen-3-8-27b/i, /gemini-4-neon/i, /qwen-4/i]);
  const devModel = pickByTraitOrRegex(['default_code', 'most_intelligent'], [/deepseek-v4-pro/i, /qwen3-coder/i, /qwen-4-max/i, /grok-4-7/i, /z-ai-glm-5/i]);
  const cyberModel = pickByTraitOrRegex(['most_intelligent', 'default_reasoning', 'most_uncensored'], [/grok-4-7/i, /kimi-k3/i, /venice-uncensored/i, /deepseek-v4-pro/i]);
  const researchModel = pickByTraitOrRegex(['default_reasoning', 'most_intelligent'], [/kimi-k3/i, /grok-4-7/i, /gemini-4-carbon/i, /qwen-4-max/i]);
  const opsModel = pickByTraitOrRegex(['function_calling_default', 'default', 'default_vision'], [/deepseek-v4-1-flash/i, /qwen-3-8-27b/i, /gemini-4-neon/i]);
  const creativeModel = pickByTraitOrRegex(['most_uncensored', 'most_intelligent'], [/venice-uncensored/i, /claude-fable-5/i, /grok-4-7/i]);

  const byBot = {
    furana: { model: chiefModel, effort: 'low', task: 'Orquestração & Delegação (Venice AI)', reason: 'Padrão rápido com tool-calling na Venice AI' },
    dev: { model: devModel, effort: 'medium', task: 'Programação, Superpowers & Diagram Design (Venice AI)', reason: 'Melhor modelo de código disponível na Venice AI' },
    cybersegurança: { model: cyberModel, effort: 'medium', task: 'Cybersegurança & Auditoria (Venice AI)', reason: 'Modelo mais inteligente / raciocínio técnico na Venice AI' },
    pesquisador: { model: researchModel, effort: 'medium', task: 'Pesquisa Web, GPT-Researcher & yt-dlp (Venice AI)', reason: 'Alto raciocínio e síntese na Venice AI' },
    'operador pc': { model: opsModel, effort: 'low', task: 'Controle do PC, DeskDive & Mobile MCP (Venice AI)', reason: 'Tool-calling rápido e visão na Venice AI' },
    criativo: { model: creativeModel, effort: 'low', task: 'Redação, Humanizer & Ideias (Venice AI)', reason: 'Escrita natural e sem censura na Venice AI' },
  };

  return {
    provider: 'venice',
    bestPro: devModel,
    bestFlash: chiefModel,
    byBot,
    summary: Object.entries(byBot).map(([bot, info]) => ({
      bot,
      model: info.model,
      effort: info.effort,
      task: info.task,
      reason: info.reason,
    })),
  };
}

async function discoverAndTestVenice(veniceKey, opts) {
  const o = opts || {};
  const key = String(veniceKey || '').trim();
  if (!key) {
    return { ok: false, provider: 'venice', error: 'Chave da API da Venice AI não informada em Configurações → Cérebro.' };
  }

  const t0 = Date.now();
  let rawModels = [];
  try {
    const res = await fetch(`${VENICE_OAI_URL}/models?type=text`, {
      headers: { authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(14000),
    });
    const j = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = (j && j.error && (j.error.message || j.error)) || `HTTP ${res.status}`;
      return { ok: false, provider: 'venice', status: res.status, ms: Date.now() - t0, error: `API Venice AI rejeitou a conexão: ${msg}` };
    }
    rawModels = Array.isArray(j && j.data) ? j.data : [];
  } catch (e) {
    return { ok: false, provider: 'venice', status: 0, ms: Date.now() - t0, error: `Falha ao conectar na API Venice AI: ${e && e.message ? e.message : e}` };
  }

  const chatModels = rawModels
    .filter((m) => m && m.id && (!m.type || m.type === 'text') && !(m.model_spec && m.model_spec.offline))
    .map((m) => classifyVeniceModel(m))
    .filter((m) => m.supportsTools)
    .sort((a, b) => b.score - a.score);

  if (!chatModels.length) {
    return { ok: false, provider: 'venice', status: 200, ms: Date.now() - t0, error: 'Nenhum modelo de chat com ferramentas retornado pela Venice AI.' };
  }

  const probeMap = {};
  if (!o.skipLiveProbe) {
    // Testa os top candidatos únicos (incluindo os traits principais) para validar a chave e disponibilidade
    const candSet = new Set();
    for (const tr of ['function_calling_default', 'default_code', 'most_intelligent', 'default_reasoning', 'most_uncensored']) {
      const hit = chatModels.find((m) => m.traits.includes(tr));
      if (hit) candSet.add(hit.id);
    }
    for (const m of chatModels.slice(0, 6)) candSet.add(m.id);
    const candidates = [...candSet].slice(0, 6);
    const probeResults = await Promise.all(
      candidates.map(async (id) => [id, await probeVeniceModel(key, id)])
    );
    for (const [id, r] of probeResults) probeMap[id] = r;

    const anyWorking = Object.values(probeMap).some((r) => r && r.ok);
    if (!anyWorking) {
      const firstErr = Object.values(probeMap).find((r) => r && r.error);
      return {
        ok: false,
        provider: 'venice',
        status: (firstErr && firstErr.status) || 401,
        ms: Date.now() - t0,
        error: `API Venice AI falhou no teste ao vivo: ${(firstErr && firstErr.error) || 'verifique sua chave ou créditos'}`,
      };
    }
  }

  const plan = buildVeniceTaskPlan(chatModels, probeMap);
  return {
    ok: true,
    provider: 'venice',
    testedAt: Date.now(),
    ms: Date.now() - t0,
    totalModels: chatModels.length,
    models: chatModels.slice(0, 40).map((m) => ({
      ...m,
      tested: !!probeMap[m.id],
      working: probeMap[m.id] ? probeMap[m.id].ok : undefined,
      ms: probeMap[m.id] ? probeMap[m.id].ms : undefined,
      probeError: probeMap[m.id] && !probeMap[m.id].ok ? probeMap[m.id].error : undefined,
    })),
    availableAis: listKnownProviders(),
    plan,
  };
}

async function ensureVeniceEngine(veniceKey, modelsInput, instances) {
  const cfgPath = path.join(settings().dataDir, 'config.json');
  const cfg = readJsonSafe(cfgPath, { instances: {} });
  cfg.instances = cfg.instances || {};

  const extraModels = Array.isArray(modelsInput) ? modelsInput : (modelsInput ? [modelsInput] : []);
  const modelList = [...new Set([...extraModels, ...DEFAULT_VENICE_MODELS].filter(Boolean))].slice(0, 60);
  let instanceId = null;

  const liveMatch = (instances || []).find((x) => isVeniceInst(x, x.instanceId));
  if (liveMatch && liveMatch.instanceId) instanceId = liveMatch.instanceId;
  if (!instanceId) {
    const cfgEntry = Object.entries(cfg.instances).find(([id, v]) => isVeniceInst(v, id));
    if (cfgEntry) instanceId = cfgEntry[0];
  }

  const existingCfgKey = instanceId && cfg.instances[instanceId] && cfg.instances[instanceId].config && cfg.instances[instanceId].config.key;
  const effectiveKey = String(veniceKey || existingCfgKey || '').trim();
  if (!effectiveKey) return null;

  if (!instanceId && ready) {
    const add = await ombFetch('/api/instances/openai-compat', {
      method: 'POST',
      body: JSON.stringify({
        displayName: 'Venice',
        url: VENICE_OAI_URL,
        key: effectiveKey,
        models: modelList,
      }),
    }).catch(() => ({ ok: false }));
    if (add.ok && add.json && add.json.instanceId) {
      instanceId = add.json.instanceId;
      pushLog(`Venice AI registrada no OpenMausBot (${modelList.length} modelos)`);
    }
  }

  if (!instanceId) {
    instanceId = `openai-compat-${crypto.randomUUID()}`;
  }

  const freshCfg = readJsonSafe(cfgPath, { instances: {} });
  freshCfg.instances = freshCfg.instances || {};
  const prev = freshCfg.instances[instanceId] || { driver: 'openai-compat', displayName: 'Venice', access: 'api', config: {} };
  const prevC = prev.config || {};
  const mergedModels = [...new Set([...modelList, ...(Array.isArray(prevC.models) ? prevC.models : [])])].slice(0, 60);
  const needsCfgUpdate = !freshCfg.instances[instanceId]
    || prevC.key !== effectiveKey
    || prevC.url !== VENICE_OAI_URL
    || prevC.tools !== true
    || !modelList.every((m) => (prevC.models || []).includes(m) && (prevC.managedModels || []).includes(m));

  if (needsCfgUpdate) {
    freshCfg.instances[instanceId] = {
      ...prev,
      driver: 'openai-compat',
      displayName: 'Venice',
      access: 'api',
      config: {
        ...prevC,
        key: effectiveKey,
        url: VENICE_OAI_URL,
        managedModels: mergedModels,
        models: mergedModels,
        tools: true,
        replyWaitMinutes: prevC.replyWaitMinutes || 5,
      },
    };
    writeJsonSafe(cfgPath, freshCfg);
    if (ready) await ombFetch('/api/config/reload', { method: 'POST' }).catch(() => {});
  }

  return { instanceId, models: mergedModels, needsRestart: needsCfgUpdate };
}

/* ==================== OpenRouter (openrouter.ai/api/v1) ==================== */
function classifyOpenRouterModel(rawModel) {
  const isObj = rawModel && typeof rawModel === 'object';
  const id = String(isObj ? rawModel.id : rawModel || '').trim();
  const low = id.toLowerCase();
  const params = isObj && Array.isArray(rawModel.supported_parameters) ? rawModel.supported_parameters : [];
  const supportsTools = isObj ? (params.length ? params.includes('tools') : true) : true;
  const isFree = /:free$/i.test(low) || (isObj && rawModel.pricing && Number(rawModel.pricing.prompt) === 0 && Number(rawModel.pricing.completion) === 0);
  const optimizedForCode = /coder|codestral|claude-sonnet|deepseek|qwen3-coder|gpt-5|gemini-2\.5-pro/i.test(low);
  const supportsReasoning = /r1|reasoning|o3|o4|grok-4|gemini-2\.5-pro|claude-(opus|sonnet)|deepseek-v3|kimi/i.test(low);

  let score = supportsTools ? 62 : 20;
  let tier = 'standard';
  let roleHint = 'Uso geral (OpenRouter)';
  if (low === 'openrouter/auto') { score = 97; tier = 'pro'; roleHint = 'Roteador automático da OpenRouter'; }
  else if (/anthropic\/claude-(opus|sonnet)|google\/gemini-(2\.5-pro|3|4)|openai\/gpt-5|x-ai\/grok-4/i.test(low)) { score = 98; tier = 'flagship'; roleHint = 'Flagship na OpenRouter — Código, Cybersegurança & Análise'; }
  else if (/deepseek\/deepseek-(chat|v3|v4|r1)|qwen\/qwen3-coder|google\/gemini-2\.5-flash/i.test(low)) { score = 93; tier = 'pro'; roleHint = 'Alta performance e ótimo custo-benefício na OpenRouter'; }
  else if (isFree && supportsTools) { score = Math.max(score, 85); tier = 'pro'; roleHint = 'Modelo gratuito com ferramentas na OpenRouter'; }

  return {
    id,
    displayName: (isObj && rawModel.name) || id,
    tier,
    score,
    isFree,
    supportsTools,
    optimizedForCode,
    supportsReasoning,
    recommendedEffort: tier === 'flagship' ? 'medium' : 'low',
    roleHint,
    provider: 'openrouter',
  };
}

async function probeOpenRouterModel(apiKey, modelId) {
  const t0 = Date.now();
  try {
    const res = await fetch(`${OPENROUTER_OAI_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${apiKey}`,
        'HTTP-Referer': 'https://github.com/resenhadev123321/openfurana',
        'X-Title': 'Furana',
      },
      body: JSON.stringify({
        model: modelId,
        messages: [{ role: 'user', content: 'Responda apenas: OK' }],
        max_tokens: 8,
      }),
      signal: AbortSignal.timeout(14000),
    });
    const text = await res.text();
    let j = null;
    try { j = JSON.parse(text); } catch { /* ignore */ }
    if (!res.ok) {
      const errMsg = (j && j.error && (j.error.message || j.error)) || `HTTP ${res.status}`;
      return { ok: false, status: res.status, ms: Date.now() - t0, error: String(errMsg).slice(0, 140) };
    }
    return { ok: true, status: res.status, ms: Date.now() - t0 };
  } catch (e) {
    return { ok: false, status: 0, ms: Date.now() - t0, error: e && e.message ? e.message : 'erro de rede' };
  }
}

function buildOpenRouterTaskPlan(classifiedModels, probeMap) {
  const all = Array.isArray(classifiedModels) ? classifiedModels : [];
  const pMap = probeMap || {};
  const working = all.filter((m) => pMap[m.id] && pMap[m.id].ok);
  const pool = working.length ? working : all.filter((m) => m.supportsTools && !(pMap[m.id] && pMap[m.id].ok === false));
  const usable = pool.length ? pool : all;
  const pick = (regs) => {
    for (const re of regs) {
      const hit = usable.find((m) => re.test(m.id));
      if (hit) return hit.id;
    }
    const sorted = [...usable].sort((a, b) => b.score - a.score);
    return (sorted[0] && sorted[0].id) || 'openrouter/auto';
  };
  const chiefModel = pick([/google\/gemini-2\.5-flash$/i, /^openrouter\/auto$/i, /deepseek\/deepseek-chat/i, /:free$/i]);
  const devModel = pick([/qwen\/qwen3-coder/i, /anthropic\/claude-sonnet/i, /deepseek\/deepseek-chat/i, /google\/gemini-2\.5-pro/i, /^openrouter\/auto$/i]);
  const cyberModel = pick([/x-ai\/grok-4/i, /google\/gemini-2\.5-pro/i, /deepseek\/deepseek-r1/i, /anthropic\/claude-sonnet/i, /^openrouter\/auto$/i]);
  const researchModel = pick([/google\/gemini-2\.5-pro/i, /deepseek\/deepseek-r1/i, /google\/gemini-2\.5-flash/i, /^openrouter\/auto$/i]);
  const opsModel = pick([/google\/gemini-2\.5-flash/i, /^openrouter\/auto$/i, /openai\/gpt-4o-mini/i]);
  const creativeModel = pick([/anthropic\/claude-sonnet/i, /deepseek\/deepseek-chat/i, /^openrouter\/auto$/i]);

  const byBot = {
    furana: { model: chiefModel, effort: 'low', task: 'Orquestração & Delegação (OpenRouter)', reason: 'Rápido e confiável com ferramentas na OpenRouter' },
    dev: { model: devModel, effort: 'medium', task: 'Programação, Superpowers & Diagram Design (OpenRouter)', reason: 'Especialista em código na OpenRouter' },
    cybersegurança: { model: cyberModel, effort: 'medium', task: 'Cybersegurança & Auditoria (OpenRouter)', reason: 'Alto raciocínio técnico na OpenRouter' },
    pesquisador: { model: researchModel, effort: 'medium', task: 'Pesquisa Web, GPT-Researcher & yt-dlp (OpenRouter)', reason: 'Pesquisa e síntese avançada na OpenRouter' },
    'operador pc': { model: opsModel, effort: 'low', task: 'Controle do PC, DeskDive & Mobile MCP (OpenRouter)', reason: 'Tool-calling ágil na OpenRouter' },
    criativo: { model: creativeModel, effort: 'low', task: 'Redação, Humanizer & Ideias (OpenRouter)', reason: 'Escrita natural na OpenRouter' },
  };
  return {
    provider: 'openrouter',
    bestPro: devModel,
    bestFlash: chiefModel,
    byBot,
    summary: Object.entries(byBot).map(([bot, info]) => ({ bot, ...info })),
  };
}

async function discoverAndTestOpenRouter(apiKey, opts) {
  const o = opts || {};
  const key = String(apiKey || '').trim();
  if (!key) return { ok: false, provider: 'openrouter', error: 'Chave da API da OpenRouter não informada em Configurações → Cérebro.' };
  const t0 = Date.now();
  try {
    const authR = await fetch(`${OPENROUTER_OAI_URL}/auth/key`, {
      headers: { authorization: `Bearer ${key}`, 'HTTP-Referer': 'https://github.com/resenhadev123321/openfurana', 'X-Title': 'Furana' },
      signal: AbortSignal.timeout(10000),
    });
    if (authR.status === 401 || authR.status === 403) {
      return { ok: false, provider: 'openrouter', status: authR.status, ms: Date.now() - t0, error: 'Chave da OpenRouter inválida.' };
    }
    const res = await fetch(`${OPENROUTER_OAI_URL}/models`, {
      headers: { authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(14000),
    });
    const j = await res.json().catch(() => null);
    if (!res.ok) return { ok: false, provider: 'openrouter', status: res.status, ms: Date.now() - t0, error: `OpenRouter HTTP ${res.status}` };
    const raw = Array.isArray(j && j.data) ? j.data : [];
    const classified = raw
      .filter((m) => m && m.id && !/embed|whisper|tts|dall|image-gen|moderation/i.test(m.id))
      .map((m) => classifyOpenRouterModel(m))
      .filter((m) => m.supportsTools)
      .sort((a, b) => b.score - a.score);
    if (!classified.some((m) => m.id === 'openrouter/auto')) classified.unshift(classifyOpenRouterModel('openrouter/auto'));

    const probeMap = {};
    if (!o.skipLiveProbe) {
      const cands = [...new Set(['openrouter/auto', ...classified.slice(0, 3).map((m) => m.id)])].slice(0, 3);
      const pr = await Promise.all(cands.map(async (id) => [id, await probeOpenRouterModel(key, id)]));
      for (const [id, r] of pr) probeMap[id] = r;
    }
    const plan = buildOpenRouterTaskPlan(classified, probeMap);
    return {
      ok: true,
      provider: 'openrouter',
      testedAt: Date.now(),
      ms: Date.now() - t0,
      totalModels: classified.length,
      models: classified.slice(0, 50).map((m) => ({ ...m, tested: !!probeMap[m.id], working: probeMap[m.id] ? probeMap[m.id].ok : undefined, ms: probeMap[m.id] ? probeMap[m.id].ms : undefined })),
      availableAis: await collectAvailableAis([]),
      plan,
    };
  } catch (e) {
    return { ok: false, provider: 'openrouter', status: 0, ms: Date.now() - t0, error: `Falha ao conectar na OpenRouter: ${e && e.message ? e.message : e}` };
  }
}

async function ensureOpenRouterEngine(apiKey, modelsInput, instances) {
  const cfgPath = path.join(settings().dataDir, 'config.json');
  const cfg = readJsonSafe(cfgPath, { instances: {} });
  cfg.instances = cfg.instances || {};
  const extraModels = Array.isArray(modelsInput) ? modelsInput : (modelsInput ? [modelsInput] : []);
  const modelList = [...new Set([...extraModels, ...DEFAULT_OPENROUTER_MODELS].filter(Boolean))].slice(0, 60);
  let instanceId = null;
  const liveMatch = (instances || []).find((x) => isOpenRouterInst(x, x.instanceId));
  if (liveMatch && liveMatch.instanceId) instanceId = liveMatch.instanceId;
  if (!instanceId) {
    const cfgEntry = Object.entries(cfg.instances).find(([id, v]) => isOpenRouterInst(v, id));
    if (cfgEntry) instanceId = cfgEntry[0];
  }
  const existingCfgKey = instanceId && cfg.instances[instanceId] && cfg.instances[instanceId].config && cfg.instances[instanceId].config.key;
  const effectiveKey = String(apiKey || existingCfgKey || '').trim();
  if (!effectiveKey) return null;
  if (!instanceId && ready) {
    const add = await ombFetch('/api/instances/openai-compat', {
      method: 'POST',
      body: JSON.stringify({ displayName: 'OpenRouter', url: OPENROUTER_OAI_URL, key: effectiveKey, models: modelList }),
    }).catch(() => ({ ok: false }));
    if (add.ok && add.json && add.json.instanceId) instanceId = add.json.instanceId;
  }
  if (!instanceId) instanceId = `openai-compat-${crypto.randomUUID()}`;
  const freshCfg = readJsonSafe(cfgPath, { instances: {} });
  freshCfg.instances = freshCfg.instances || {};
  const prev = freshCfg.instances[instanceId] || { driver: 'openai-compat', displayName: 'OpenRouter', access: 'api', config: {} };
  const prevC = prev.config || {};
  const mergedModels = [...new Set([...modelList, ...(Array.isArray(prevC.models) ? prevC.models : [])])].slice(0, 60);
  const needsCfgUpdate = !freshCfg.instances[instanceId] || prevC.key !== effectiveKey || prevC.url !== OPENROUTER_OAI_URL || prevC.tools !== true || !modelList.every((m) => (prevC.models || []).includes(m));
  if (needsCfgUpdate) {
    freshCfg.instances[instanceId] = {
      ...prev,
      driver: 'openai-compat',
      displayName: 'OpenRouter',
      access: 'api',
      config: { ...prevC, key: effectiveKey, url: OPENROUTER_OAI_URL, managedModels: mergedModels, models: mergedModels, tools: true, replyWaitMinutes: prevC.replyWaitMinutes || 5 },
    };
    writeJsonSafe(cfgPath, freshCfg);
    if (ready) await ombFetch('/api/config/reload', { method: 'POST' }).catch(() => {});
  }
  return { instanceId, models: mergedModels, needsRestart: needsCfgUpdate };
}

/* ==================== Cloudflare Workers AI ==================== */
function classifyCloudflareModel(rawModel) {
  const isObj = rawModel && typeof rawModel === 'object';
  const id = String(isObj ? (rawModel.name || rawModel.id) : rawModel || '').trim();
  const low = id.toLowerCase();
  let score = 65;
  let tier = 'standard';
  let roleHint = 'Modelo na borda (Cloudflare Workers AI)';
  if (/gpt-oss-120b/.test(low)) { score = 99; tier = 'flagship'; roleHint = 'Top de linha Cloudflare (120B) — Cybersegurança & Análise'; }
  else if (/qwen2\.5-coder-32b|qwen3-coder/.test(low)) { score = 97; tier = 'flagship'; roleHint = 'Especialista em Código (Cloudflare Workers AI)'; }
  else if (/llama-3\.3-70b-instruct-fp8-fast/.test(low)) { score = 96; tier = 'pro'; roleHint = 'Llama 3.3 70B FP8 Fast — Rápido com tool-calling'; }
  else if (/deepseek-r1|qwq-32b/.test(low)) { score = 94; tier = 'flagship'; roleHint = 'Raciocínio profundo (Cloudflare Workers AI)'; }
  else if (/llama-4-scout/.test(low)) { score = 92; tier = 'pro'; roleHint = 'Llama 4 Scout Multimodal (Cloudflare Workers AI)'; }
  else if (/gpt-oss-20b|gemma-3-12b/.test(low)) { score = 86; tier = 'pro'; roleHint = 'Rápido e econômico (Cloudflare Workers AI)'; }
  return { id, displayName: id, tier, score, supportsTools: true, recommendedEffort: tier === 'flagship' ? 'medium' : 'low', roleHint, provider: 'cloudflare' };
}

function buildCloudflareTaskPlan(classifiedModels) {
  const usable = Array.isArray(classifiedModels) && classifiedModels.length ? classifiedModels : DEFAULT_CLOUDFLARE_MODELS.map(classifyCloudflareModel);
  const pick = (regs) => {
    for (const re of regs) { const hit = usable.find((m) => re.test(m.id)); if (hit) return hit.id; }
    return (usable[0] && usable[0].id) || DEFAULT_CLOUDFLARE_MODELS[0];
  };
  const chiefModel = pick([/llama-3\.3-70b-instruct-fp8-fast/i, /gpt-oss-20b/i, /llama-4-scout/i]);
  const devModel = pick([/qwen2\.5-coder-32b/i, /gpt-oss-120b/i, /llama-3\.3-70b/i]);
  const cyberModel = pick([/gpt-oss-120b/i, /deepseek-r1/i, /qwq-32b/i, /llama-3\.3-70b/i]);
  const researchModel = pick([/deepseek-r1/i, /qwq-32b/i, /gpt-oss-120b/i, /llama-3\.3-70b/i]);
  const opsModel = pick([/llama-3\.3-70b-instruct-fp8-fast/i, /llama-4-scout/i, /gpt-oss-20b/i]);
  const creativeModel = pick([/llama-3\.3-70b-instruct-fp8-fast/i, /gemma-3-12b/i, /llama-4-scout/i]);
  const byBot = {
    furana: { model: chiefModel, effort: 'low', task: 'Orquestração & Delegação (Cloudflare AI)', reason: 'Rápido com tool-calling no Workers AI' },
    dev: { model: devModel, effort: 'medium', task: 'Programação, Superpowers & Diagram Design (Cloudflare AI)', reason: 'Melhor modelo de código no Workers AI' },
    cybersegurança: { model: cyberModel, effort: 'medium', task: 'Cybersegurança & Auditoria (Cloudflare AI)', reason: 'Alta capacidade técnica no Workers AI' },
    pesquisador: { model: researchModel, effort: 'medium', task: 'Pesquisa Web, GPT-Researcher & yt-dlp (Cloudflare AI)', reason: 'Raciocínio e síntese no Workers AI' },
    'operador pc': { model: opsModel, effort: 'low', task: 'Controle do PC, DeskDive & Mobile MCP (Cloudflare AI)', reason: 'Execução rápida no Workers AI' },
    criativo: { model: creativeModel, effort: 'low', task: 'Redação, Humanizer & Ideias (Cloudflare AI)', reason: 'Texto fluido no Workers AI' },
  };
  return {
    provider: 'cloudflare',
    bestPro: devModel,
    bestFlash: chiefModel,
    byBot,
    summary: Object.entries(byBot).map(([bot, info]) => ({ bot, ...info })),
  };
}

async function discoverAndTestCloudflare(rawKey, accountIdInput) {
  const stAi = (C && C.getState && C.getState().settings && C.getState().settings.ai) || {};
  const parsed = parseCloudflareCreds(rawKey, { cloudflareAccountId: accountIdInput || stAi.cloudflareAccountId });
  const token = parsed.token;
  let accountId = parsed.accountId;
  if (!token) return { ok: false, provider: 'cloudflare', error: 'Token da API Cloudflare não informado em Cérebro.' };
  const t0 = Date.now();
  try {
    if (!accountId) {
      const ar = await fetch('https://api.cloudflare.com/client/v4/accounts?per_page=5', {
        headers: { authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(10000),
      });
      const aj = await ar.json().catch(() => ({}));
      const first = Array.isArray(aj.result) ? aj.result[0] : null;
      if (first && first.id) accountId = String(first.id).trim();
    }
    if (!accountId) return { ok: false, provider: 'cloudflare', ms: Date.now() - t0, error: 'Informe o Account ID da Cloudflare em Cérebro (ou use ACCOUNT_ID:TOKEN).' };
    const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/models/search?per_page=100`, {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(14000),
    });
    if (r.status === 401 || r.status === 403) return { ok: false, provider: 'cloudflare', status: r.status, ms: Date.now() - t0, error: 'Token ou Account ID da Cloudflare inválido.' };
    const j = await r.json().catch(() => ({}));
    const raw = (Array.isArray(j.result) ? j.result : [])
      .filter((m) => m && m.name && (!m.task || /text generation/i.test(String(m.task.name || m.task))));
    const ids = [...new Set([...DEFAULT_CLOUDFLARE_MODELS, ...raw.map((m) => String(m.name))])];
    const classified = ids.map(classifyCloudflareModel).sort((a, b) => b.score - a.score);
    const plan = buildCloudflareTaskPlan(classified);
    return {
      ok: true,
      provider: 'cloudflare',
      accountId,
      baseUrl: `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/v1`,
      testedAt: Date.now(),
      ms: Date.now() - t0,
      totalModels: classified.length,
      models: classified.slice(0, 40),
      availableAis: await collectAvailableAis([]),
      plan,
    };
  } catch (e) {
    return { ok: false, provider: 'cloudflare', status: 0, ms: Date.now() - t0, error: `Falha ao conectar na Cloudflare Workers AI: ${e && e.message ? e.message : e}` };
  }
}

async function ensureCloudflareEngine(token, accountId, modelsInput, instances) {
  if (!token || !accountId) return null;
  const cfUrl = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/v1`;
  const cfgPath = path.join(settings().dataDir, 'config.json');
  const cfg = readJsonSafe(cfgPath, { instances: {} });
  cfg.instances = cfg.instances || {};
  const extraModels = Array.isArray(modelsInput) ? modelsInput : (modelsInput ? [modelsInput] : []);
  const modelList = [...new Set([...extraModels, ...DEFAULT_CLOUDFLARE_MODELS].filter(Boolean))].slice(0, 60);
  let instanceId = null;
  const liveMatch = (instances || []).find((x) => isCloudflareInst(x, x.instanceId));
  if (liveMatch && liveMatch.instanceId) instanceId = liveMatch.instanceId;
  if (!instanceId) {
    const cfgEntry = Object.entries(cfg.instances).find(([id, v]) => isCloudflareInst(v, id));
    if (cfgEntry) instanceId = cfgEntry[0];
  }
  if (!instanceId && ready) {
    const add = await ombFetch('/api/instances/openai-compat', {
      method: 'POST',
      body: JSON.stringify({ displayName: 'Cloudflare AI', url: cfUrl, key: token, models: modelList }),
    }).catch(() => ({ ok: false }));
    if (add.ok && add.json && add.json.instanceId) instanceId = add.json.instanceId;
  }
  if (!instanceId) instanceId = `openai-compat-${crypto.randomUUID()}`;
  const freshCfg = readJsonSafe(cfgPath, { instances: {} });
  freshCfg.instances = freshCfg.instances || {};
  const prev = freshCfg.instances[instanceId] || { driver: 'openai-compat', displayName: 'Cloudflare AI', access: 'api', config: {} };
  const prevC = prev.config || {};
  const mergedModels = [...new Set([...modelList, ...(Array.isArray(prevC.models) ? prevC.models : [])])].slice(0, 60);
  const needsCfgUpdate = !freshCfg.instances[instanceId] || prevC.key !== token || prevC.url !== cfUrl || prevC.tools !== true || !modelList.every((m) => (prevC.models || []).includes(m));
  if (needsCfgUpdate) {
    freshCfg.instances[instanceId] = {
      ...prev,
      driver: 'openai-compat',
      displayName: 'Cloudflare AI',
      access: 'api',
      config: { ...prevC, key: token, url: cfUrl, managedModels: mergedModels, models: mergedModels, tools: true, replyWaitMinutes: prevC.replyWaitMinutes || 5 },
    };
    writeJsonSafe(cfgPath, freshCfg);
    if (ready) await ombFetch('/api/config/reload', { method: 'POST' }).catch(() => {});
  }
  return { instanceId, models: mergedModels, needsRestart: needsCfgUpdate };
}

function resolveLocalBotModel(botName, availableModels) {
  const key = String(botName || '').trim().toLowerCase();
  const desired = LOCAL_MODEL_BY_BOT[key] || 'qwen3.5:4b';
  const avail = Array.isArray(availableModels) ? availableModels : [];
  if (!avail.length) return desired;
  if (avail.includes(desired)) return desired;
  const base = desired.split(':')[0];
  const byBase = avail.find((m) => m === base || m.startsWith(base + ':'));
  if (byBase) return byBase;
  return avail.find((m) => m === 'qwen3.5:4b') || avail[0];
}

function readBrainSyncSnapshot() {
  const target = getBrainTarget();
  const dataDir = settings().dataDir;
  const cfg = readJsonSafe(path.join(dataDir, 'config.json'), { instances: {} });
  const bots = readJsonSafe(path.join(dataDir, 'bots.json'), []);
  const instances = cfg.instances || {};

  let geminiCount = 0;
  let groqCount = 0;
  let veniceCount = 0;
  let openrouterCount = 0;
  let cloudflareCount = 0;
  let localCount = 0;
  const botStates = (Array.isArray(bots) ? bots : []).map((b) => {
    const sel = b.modelSelection || {};
    const inst = instances[sel.instanceId];
    const isVen = isVeniceInst(inst, sel.instanceId);
    const isOr = !isVen && isOpenRouterInst(inst, sel.instanceId);
    const isCf = !isVen && !isOr && isCloudflareInst(inst, sel.instanceId);
    const isGem = !isVen && !isOr && !isCf && (isGeminiInst(inst, sel.instanceId) || /^gemini/i.test(String(sel.model || '')));
    const isGrq = !isVen && !isOr && !isCf && !isGem && isGroqInst(inst, sel.instanceId);
    const isLoc = !isVen && !isOr && !isCf && !isGem && !isGrq && (isOllamaInst(inst, sel.instanceId) || /qwen|whiterabbit/i.test(String(sel.model || '')));
    const engine = isVen ? 'venice' : isOr ? 'openrouter' : isCf ? 'cloudflare' : isGem ? 'gemini' : isGrq ? 'groq' : isLoc ? 'local' : 'other';
    const role = GEMINI_ROLE_PROFILE[String(b.name || '').trim().toLowerCase()];
    if (isVen) veniceCount++;
    else if (isOr) openrouterCount++;
    else if (isCf) cloudflareCount++;
    else if (isGem) geminiCount++;
    else if (isGrq) groqCount++;
    else if (isLoc) localCount++;
    return {
      id: b.id,
      name: b.name,
      model: sel.model || '',
      effort: sel.variant || sel.effort || ((isGem || isGrq || isVen || isOr || isCf) && role ? role.effort : ''),
      task: role ? role.task : '',
      engine,
    };
  });

  const totalBots = botStates.length;
  let activeEngine = 'unknown';
  if (totalBots > 0) {
    if (veniceCount === totalBots) activeEngine = 'venice';
    else if (openrouterCount === totalBots) activeEngine = 'openrouter';
    else if (cloudflareCount === totalBots) activeEngine = 'cloudflare';
    else if (geminiCount === totalBots) activeEngine = 'gemini';
    else if (groqCount === totalBots) activeEngine = 'groq';
    else if (localCount === totalBots) activeEngine = 'local';
    else activeEngine = 'mixed';
  }

  return {
    targetEngine: target.engine,
    fastApi: target.fastApi,
    hasGeminiKey: target.hasGeminiKey,
    hasGroqKey: target.hasGroqKey,
    hasVeniceKey: target.hasVeniceKey,
    hasOpenRouterKey: target.hasOpenRouterKey,
    hasCloudflareKey: target.hasCloudflareKey,
    geminiModel: target.geminiModel,
    activeEngine,
    veniceCount,
    openrouterCount,
    cloudflareCount,
    geminiCount,
    groqCount,
    localCount,
    totalBots,
    bots: botStates,
    syncing: syncingBrain,
    lastError: lastBrainSyncError,
    lastSyncAt: lastBrainSyncAt,
    geminiReport: lastGeminiReport,
  };
}

async function syncBrainMode(opts) {
  const o = opts || {};
  // Coalesce chamadas simultâneas para nunca perder a transição final (ex.: voltar para Local logo após autoFree=false)
  if (syncingBrain && syncingBrainPromise) {
    pendingBrainSyncOpts = o;
    return syncingBrainPromise;
  }
  syncingBrain = true;
  lastBrainSyncError = '';
  syncingBrainPromise = (async () => {
    try {
    const target = getBrainTarget();
    const useGemini = typeof o.fastApi === 'boolean' ? o.fastApi : target.fastApi;
    const botsPath = path.join(settings().dataDir, 'bots.json');
    const cfgPath = path.join(settings().dataDir, 'config.json');

    let instances = [];
    let bots = [];
    if (ready) {
      const [ir, br] = await Promise.all([
        ombFetch('/api/instances').catch(() => ({ ok: false })),
        ombFetch('/api/bots').catch(() => ({ ok: false })),
      ]);
      instances = (ir.json && ir.json.instances) || [];
      bots = (br.json && br.json.bots) || [];
    }
    if (!bots.length) {
      const diskBots = readJsonSafe(botsPath, []);
      if (Array.isArray(diskBots)) bots = diskBots;
    }

    if (useGemini) {
      // Recupera chaves salvas no Cérebro ou nas instâncias já existentes (Gemini + Groq fallback)
      const cfgNow = readJsonSafe(cfgPath, { instances: {} });
      const gemCfgEntry = Object.entries(cfgNow.instances || {}).find(([id, v]) => isGeminiInst(v, id));
      const existingGemKey = gemCfgEntry && gemCfgEntry[1] && gemCfgEntry[1].config && gemCfgEntry[1].config.key;
      const effectiveGemKey = String(target.geminiKey || existingGemKey || '').trim();

      const groqCfgEntry = Object.entries(cfgNow.instances || {}).find(([id, v]) => isGroqInst(v, id));
      const existingGroqKey = groqCfgEntry && groqCfgEntry[1] && groqCfgEntry[1].config && groqCfgEntry[1].config.key;
      const effectiveGroqKey = String(target.groqKey || existingGroqKey || '').trim();

      const veniceCfgEntry = Object.entries(cfgNow.instances || {}).find(([id, v]) => isVeniceInst(v, id));
      const existingVeniceKey = veniceCfgEntry && veniceCfgEntry[1] && veniceCfgEntry[1].config && veniceCfgEntry[1].config.key;
      const effectiveVeniceKey = String(target.veniceKey || existingVeniceKey || '').trim();

      const orCfgEntry = Object.entries(cfgNow.instances || {}).find(([id, v]) => isOpenRouterInst(v, id));
      const existingOrKey = orCfgEntry && orCfgEntry[1] && orCfgEntry[1].config && orCfgEntry[1].config.key;
      const effectiveOrKey = String(target.openrouterKey || existingOrKey || '').trim();

      const cfCfgEntry = Object.entries(cfgNow.instances || {}).find(([id, v]) => isCloudflareInst(v, id));
      const existingCfKey = cfCfgEntry && cfCfgEntry[1] && cfCfgEntry[1].config && cfCfgEntry[1].config.key;
      const existingCfUrl = cfCfgEntry && cfCfgEntry[1] && cfCfgEntry[1].config && cfCfgEntry[1].config.url;
      const existingCfAccMatch = String(existingCfUrl || '').match(/\/accounts\/([a-f0-9]{32})\//i);
      const effectiveCfKey = String(target.cloudflareKey || existingCfKey || '').trim();
      const effectiveCfAcc = String(target.cloudflareAccountId || (existingCfAccMatch && existingCfAccMatch[1]) || '').trim();

      const applyBotsPlan = async (instanceId, planByBot, fbModel) => {
        const resolveFor = (botName) => {
          const k = String(botName || '').trim().toLowerCase();
          const slot = planByBot[k];
          return { instanceId, model: (slot && slot.model) || fbModel };
        };
        let updated = 0;
        if (ready && bots.length) {
          for (const b of bots) {
            const desiredSel = resolveFor(b.name);
            const cur = b.modelSelection || {};
            if (cur.instanceId === desiredSel.instanceId && cur.model === desiredSel.model && !cur.variant && !cur.effort) continue;
            const r = await ombFetch(`/api/bots/${b.id}`, {
              method: 'PATCH',
              body: JSON.stringify({ modelSelection: desiredSel }),
            }).catch(() => ({ ok: false }));
            if (r.ok) updated++;
          }
        } else {
          const diskBots = readJsonSafe(botsPath, []);
          if (Array.isArray(diskBots) && diskBots.length) {
            for (const b of diskBots) {
              const desiredSel = resolveFor(b.name);
              const cur = b.modelSelection || {};
              if (cur.instanceId !== desiredSel.instanceId || cur.model !== desiredSel.model) {
                b.modelSelection = { ...desiredSel };
                updated++;
              }
            }
            writeJsonSafe(botsPath, diskBots);
          }
        }
        return updated;
      };

      const applyOpenRouterEngine = async (reason) => {
        if (!effectiveOrKey) {
          lastBrainSyncError = reason || 'Conecte sua chave da OpenRouter na aba Cérebro.';
          return { ok: false, needKey: 'openrouter', error: lastBrainSyncError, ...readBrainSyncSnapshot() };
        }
        pushLog('Validando API da OpenRouter e distribuindo os melhores modelos por agente…');
        const rep = await discoverAndTestOpenRouter(effectiveOrKey, { skipLiveProbe: !!o.skipLiveProbe });
        if (!rep.ok) {
          lastBrainSyncError = rep.error || 'Não consegui validar a OpenRouter.';
          return { ok: false, apiTest: rep, error: lastBrainSyncError, ...readBrainSyncSnapshot() };
        }
        const ids = (rep.models || []).map((m) => m.id);
        const eng = await ensureOpenRouterEngine(effectiveOrKey, ids.length ? ids : DEFAULT_OPENROUTER_MODELS, instances);
        if (!eng || !eng.instanceId) {
          lastBrainSyncError = 'Falha ao configurar OpenRouter no OpenMausBot.';
          return { ok: false, apiTest: rep, error: lastBrainSyncError, ...readBrainSyncSnapshot() };
        }
        if (eng.needsRestart && ready && child) {
          await restart();
          const br2 = await ombFetch('/api/bots').catch(() => ({ ok: false }));
          if (br2.ok && br2.json && Array.isArray(br2.json.bots)) bots = br2.json.bots;
        }
        const fbModel = target.openrouterModel || (rep.plan && rep.plan.bestFlash) || 'openrouter/auto';
        const updated = await applyBotsPlan(eng.instanceId, (rep.plan && rep.plan.byBot) || {}, fbModel);
        lastGeminiReport = { ...rep };
        lastBrainSyncAt = Date.now();
        return { ok: true, engine: 'openrouter', model: fbModel, updated, apiTest: lastGeminiReport, ...readBrainSyncSnapshot() };
      };

      const applyCloudflareEngine = async (reason) => {
        if (!effectiveCfKey) {
          lastBrainSyncError = reason || 'Conecte sua chave da Cloudflare Workers AI na aba Cérebro.';
          return { ok: false, needKey: 'cloudflare', error: lastBrainSyncError, ...readBrainSyncSnapshot() };
        }
        pushLog('Validando Cloudflare Workers AI e distribuindo modelos por agente…');
        const rep = await discoverAndTestCloudflare(target.cloudflareRawKey || effectiveCfKey, effectiveCfAcc);
        if (!rep.ok) {
          lastBrainSyncError = rep.error || 'Não consegui validar a Cloudflare Workers AI.';
          return { ok: false, apiTest: rep, error: lastBrainSyncError, ...readBrainSyncSnapshot() };
        }
        const ids = (rep.models || []).map((m) => m.id);
        const eng = await ensureCloudflareEngine(effectiveCfKey, rep.accountId || effectiveCfAcc, ids.length ? ids : DEFAULT_CLOUDFLARE_MODELS, instances);
        if (!eng || !eng.instanceId) {
          lastBrainSyncError = 'Falha ao configurar Cloudflare AI no OpenMausBot.';
          return { ok: false, apiTest: rep, error: lastBrainSyncError, ...readBrainSyncSnapshot() };
        }
        if (eng.needsRestart && ready && child) {
          await restart();
          const br2 = await ombFetch('/api/bots').catch(() => ({ ok: false }));
          if (br2.ok && br2.json && Array.isArray(br2.json.bots)) bots = br2.json.bots;
        }
        const fbModel = target.cloudflareModel || (rep.plan && rep.plan.bestFlash) || DEFAULT_CLOUDFLARE_MODELS[0];
        const updated = await applyBotsPlan(eng.instanceId, (rep.plan && rep.plan.byBot) || {}, fbModel);
        lastGeminiReport = { ...rep };
        lastBrainSyncAt = Date.now();
        return { ok: true, engine: 'cloudflare', model: fbModel, updated, apiTest: lastGeminiReport, ...readBrainSyncSnapshot() };
      };

      const applyVeniceEngine = async (reason) => {
        if (!effectiveVeniceKey) {
          lastBrainSyncError = reason || 'Conecte sua chave da Venice AI na aba Cérebro para usar os agentes na Venice AI.';
          return { ok: false, needKey: 'venice', error: lastBrainSyncError, ...readBrainSyncSnapshot() };
        }
        pushLog('Validando API da Venice AI e escolhendo o melhor modelo por agente…');
        const vReport = await discoverAndTestVenice(effectiveVeniceKey, { skipLiveProbe: !!o.skipLiveProbe });
        if (!vReport.ok) {
          lastBrainSyncError = vReport.error || 'Não consegui validar a API da Venice AI.';
          return { ok: false, apiTest: vReport, error: lastBrainSyncError, ...readBrainSyncSnapshot() };
        }
        const discoveredVeniceIds = (vReport.models || []).map((m) => m.id);
        const ven = await ensureVeniceEngine(effectiveVeniceKey, discoveredVeniceIds.length ? discoveredVeniceIds : DEFAULT_VENICE_MODELS, instances);
        if (!ven || !ven.instanceId) {
          lastBrainSyncError = 'Falha ao configurar a instância Venice AI no OpenMausBot.';
          return { ok: false, apiTest: vReport, error: lastBrainSyncError, ...readBrainSyncSnapshot() };
        }
        if (ven.needsRestart && ready && child) {
          pushLog('Recarregando OpenMausBot para aplicar modelos da Venice AI…');
          await restart();
          const br2 = await ombFetch('/api/bots').catch(() => ({ ok: false }));
          if (br2.ok && br2.json && Array.isArray(br2.json.bots)) bots = br2.json.bots;
        }
        const planByBot = (vReport.plan && vReport.plan.byBot) || {};
        const fbModel = target.veniceModel || (vReport.plan && vReport.plan.bestFlash) || DEFAULT_VENICE_MODELS[0];
        const resolveVeniceForBot = (botName) => {
          const k = String(botName || '').trim().toLowerCase();
          const slot = planByBot[k];
          return { instanceId: ven.instanceId, model: (slot && slot.model) || fbModel };
        };
        let updated = 0;
        if (ready && bots.length) {
          for (const b of bots) {
            const desiredSel = resolveVeniceForBot(b.name);
            const cur = b.modelSelection || {};
            if (cur.instanceId === desiredSel.instanceId && cur.model === desiredSel.model && !cur.variant && !cur.effort) continue;
            const r = await ombFetch(`/api/bots/${b.id}`, {
              method: 'PATCH',
              body: JSON.stringify({ modelSelection: desiredSel }),
            }).catch(() => ({ ok: false }));
            if (r.ok) updated++;
          }
        } else {
          const diskBots = readJsonSafe(botsPath, []);
          if (Array.isArray(diskBots) && diskBots.length) {
            for (const b of diskBots) {
              const desiredSel = resolveVeniceForBot(b.name);
              const cur = b.modelSelection || {};
              if (cur.instanceId !== desiredSel.instanceId || cur.model !== desiredSel.model) {
                b.modelSelection = { ...desiredSel };
                updated++;
              }
            }
            writeJsonSafe(botsPath, diskBots);
          }
        }
        lastGeminiReport = { ...vReport };
        lastBrainSyncAt = Date.now();
        pushLog(`Venice AI ativa (${vReport.ms}ms, ${discoveredVeniceIds.length} modelos) — ${bots.length} agentes configurados com os melhores modelos da Venice AI`);
        return { ok: true, engine: 'venice', model: fbModel, updated, apiTest: lastGeminiReport, ...readBrainSyncSnapshot() };
      };

      // Se o usuário selecionou Venice AI, OpenRouter ou Cloudflare AI no Cérebro, aplica em todos os agentes!
      if (o.forceVenice || target.engine === 'venice') {
        return await applyVeniceEngine();
      }
      if (o.forceOpenRouter || target.engine === 'openrouter') {
        return await applyOpenRouterEngine();
      }
      if (o.forceCloudflare || target.engine === 'cloudflare') {
        return await applyCloudflareEngine();
      }

      const applyGroqFallback = async (reason) => {
        if (!effectiveGroqKey) {
          lastBrainSyncError = reason || 'Conecte sua chave do Gemini ou do Groq na aba Cérebro para usar IA rápida no MausBot.';
          return { ok: false, needKey: 'gemini', error: lastBrainSyncError, ...readBrainSyncSnapshot() };
        }
        pushLog(`Gemini indisponível (${reason || 'sem acesso'}) — ativando fallback automático para Groq…`);
        const gReport = await discoverAndTestGroq(effectiveGroqKey, { skipLiveProbe: !!o.skipLiveProbe });
        if (!gReport.ok) {
          lastBrainSyncError = `Gemini indisponível (${reason || 'erro'}) e Groq também falhou: ${gReport.error || 'erro'}`;
          return { ok: false, apiTest: gReport, error: lastBrainSyncError, ...readBrainSyncSnapshot() };
        }
        const discoveredGroqIds = (gReport.models || []).map((m) => m.id);
        const grq = await ensureGroqEngine(effectiveGroqKey, discoveredGroqIds.length ? discoveredGroqIds : DEFAULT_GROQ_MODELS, instances);
        if (!grq || !grq.instanceId) {
          lastBrainSyncError = 'Falha ao configurar a instância Groq no OpenMausBot.';
          return { ok: false, apiTest: gReport, error: lastBrainSyncError, ...readBrainSyncSnapshot() };
        }
        if (grq.needsRestart && ready && child) {
          pushLog('Recarregando OpenMausBot para aplicar modelos do Groq…');
          await restart();
          const br2 = await ombFetch('/api/bots').catch(() => ({ ok: false }));
          if (br2.ok && br2.json && Array.isArray(br2.json.bots)) bots = br2.json.bots;
        }
        const planByBot = (gReport.plan && gReport.plan.byBot) || {};
        const fbModel = (gReport.plan && gReport.plan.bestFlash) || 'llama-3.3-70b-versatile';
        const resolveGroqForBot = (botName) => {
          const k = String(botName || '').trim().toLowerCase();
          const slot = planByBot[k];
          return { instanceId: grq.instanceId, model: (slot && slot.model) || fbModel };
        };
        let updated = 0;
        if (ready && bots.length) {
          for (const b of bots) {
            const desiredSel = resolveGroqForBot(b.name);
            const cur = b.modelSelection || {};
            if (cur.instanceId === desiredSel.instanceId && cur.model === desiredSel.model && !cur.variant && !cur.effort) continue;
            const r = await ombFetch(`/api/bots/${b.id}`, {
              method: 'PATCH',
              body: JSON.stringify({ modelSelection: desiredSel }),
            }).catch(() => ({ ok: false }));
            if (r.ok) updated++;
          }
        } else {
          const diskBots = readJsonSafe(botsPath, []);
          if (Array.isArray(diskBots) && diskBots.length) {
            for (const b of diskBots) {
              const desiredSel = resolveGroqForBot(b.name);
              const cur = b.modelSelection || {};
              if (cur.instanceId !== desiredSel.instanceId || cur.model !== desiredSel.model) {
                b.modelSelection = { ...desiredSel };
                updated++;
              }
            }
            writeJsonSafe(botsPath, diskBots);
          }
        }
        lastGeminiReport = { ...gReport, fallbackFrom: 'gemini', fallbackReason: reason || '' };
        lastBrainSyncAt = Date.now();
        pushLog(`Fallback Groq ativo (${gReport.ms}ms, ${discoveredGroqIds.length} modelos) — ${bots.length} agentes configurados com os melhores modelos do Groq`);
        return { ok: true, engine: 'groq', fallbackFrom: 'gemini', fallbackReason: reason || '', model: fbModel, updated, apiTest: lastGeminiReport, ...readBrainSyncSnapshot() };
      };

      // Se forçado Groq ou sem chave Gemini, tenta Groq e depois Venice como fallback
      if (o.forceGroq || target.engine === 'groq' || !effectiveGemKey) {
        if (effectiveGroqKey) {
          return await applyGroqFallback(!effectiveGemKey ? 'sem chave Gemini' : (o.fallbackReason || 'Gemini indisponível'));
        }
        if (effectiveVeniceKey) {
          return await applyVeniceEngine(!effectiveGemKey ? 'sem chave Gemini/Groq' : 'fallback Venice AI');
        }
        if (effectiveOrKey) {
          return await applyOpenRouterEngine(!effectiveGemKey ? 'sem chave Gemini/Groq' : 'fallback OpenRouter');
        }
        if (effectiveCfKey) {
          return await applyCloudflareEngine(!effectiveGemKey ? 'sem chave Gemini/Groq' : 'fallback Cloudflare AI');
        }
        return await applyGroqFallback(!effectiveGemKey ? 'sem chave Gemini' : (o.fallbackReason || 'Gemini indisponível'));
      }

      // 1. Testa a API do Gemini, lista todas as IAs/modelos disponíveis e monta o plano por tarefa (low/medium)
      const report = await discoverAndTestGemini(effectiveGemKey, { skipLiveProbe: !!o.skipLiveProbe });
      if (!report.ok) {
        if (effectiveGroqKey) {
          return await applyGroqFallback(report.error || 'API Gemini indisponível');
        }
        if (effectiveVeniceKey) {
          return await applyVeniceEngine(report.error || 'API Gemini indisponível');
        }
        lastBrainSyncError = report.error || 'Não consegui validar a API do Gemini.';
        return { ok: false, apiTest: report, error: lastBrainSyncError, ...readBrainSyncSnapshot() };
      }

      const discoveredIds = (report.models || []).map((m) => m.id);
      const gem = await ensureGeminiEngine(effectiveGemKey, discoveredIds.length ? discoveredIds : [target.geminiModel], instances);
      if (!gem || !gem.instanceId) {
        lastBrainSyncError = 'Falha ao configurar a instância Gemini no OpenMausBot.';
        return { ok: false, apiTest: report, error: lastBrainSyncError, ...readBrainSyncSnapshot() };
      }

      const planByBot = (report.plan && report.plan.byBot) || {};
      const fallbackModel = (report.plan && report.plan.bestFlash) || target.geminiModel || 'gemini-2.5-flash';
      const resolveForBot = (botName) => {
        const k = String(botName || '').trim().toLowerCase();
        const slot = planByBot[k];
        const model = (slot && slot.model) || fallbackModel;
        // OpenMausBot openai-compat envia reasoning_effort via modelSelection.variant ("low" | "medium")
        const variant = (slot && slot.effort === 'medium') ? 'medium' : 'low';
        return { instanceId: gem.instanceId, model, variant };
      };

      // Se o config.json do Gemini foi criado ou teve reasoningEfforts/modelos alterados, reinicia o servidor
      // gerenciado para que os níveis low/medium e tools:true entrem em vigor na memória imediatamente.
      if (gem.needsRestart && ready && child) {
        pushLog('Recarregando OpenMausBot para aplicar reasoningEfforts (low/medium) do Gemini…');
        await restart();
        const br2 = await ombFetch('/api/bots').catch(() => ({ ok: false }));
        if (br2.ok && br2.json && Array.isArray(br2.json.bots)) bots = br2.json.bots;
      }

      let updated = 0;
      if (ready && bots.length) {
        for (const b of bots) {
          const desiredSel = resolveForBot(b.name);
          const cur = b.modelSelection || {};
          if (cur.instanceId === desiredSel.instanceId && cur.model === desiredSel.model && cur.variant === desiredSel.variant && !cur.effort) continue;
          let r = await ombFetch(`/api/bots/${b.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ modelSelection: desiredSel }),
          }).catch(() => ({ ok: false }));
          if (!r.ok && r.status === 400 && /variant|effort/i.test(String(r.text || ''))) {
            r = await ombFetch(`/api/bots/${b.id}`, {
              method: 'PATCH',
              body: JSON.stringify({ modelSelection: { instanceId: desiredSel.instanceId, model: desiredSel.model } }),
            }).catch(() => ({ ok: false }));
          }
          if (r.ok) updated++;
        }
      } else {
        const diskBots = readJsonSafe(botsPath, []);
        if (Array.isArray(diskBots) && diskBots.length) {
          for (const b of diskBots) {
            const desiredSel = resolveForBot(b.name);
            const cur = b.modelSelection || {};
            if (cur.instanceId !== desiredSel.instanceId || cur.model !== desiredSel.model || cur.variant !== desiredSel.variant) {
              b.modelSelection = { ...desiredSel };
              updated++;
            }
          }
          writeJsonSafe(botsPath, diskBots);
        }
      }
      lastBrainSyncAt = Date.now();
      pushLog(`Cérebro em IA rápida: API Gemini validada (${report.ms}ms, ${discoveredIds.length} modelos) — ${bots.length} agentes otimizados em low/medium`);
      return { ok: true, engine: 'gemini', model: fallbackModel, updated, apiTest: report, ...readBrainSyncSnapshot() };
    }

    // Modo Local (Ollama no PC)
    let ollamaInst = ready ? await ensureOllamaEngine(instances) : null;
    const cfg = readJsonSafe(cfgPath, { instances: {} });
    if (!ollamaInst) {
      const entry = Object.entries(cfg.instances || {}).find(([id, v]) => isOllamaInst(v, id));
      if (entry) {
        const mList = (entry[1].config && entry[1].config.models) || [];
        ollamaInst = { instanceId: entry[0], models: { options: mList.map((id) => ({ id })), default: mList[0] } };
      }
    }
    if (!ollamaInst || !ollamaInst.instanceId) {
      lastBrainSyncError = 'Instância Ollama não encontrada no OpenMausBot.';
      return { ok: false, engine: 'local', error: lastBrainSyncError, ...readBrainSyncSnapshot() };
    }
    const availModels = ((ollamaInst.models && ollamaInst.models.options) || []).map((x) => x.id).filter(Boolean);
    if (!availModels.length && cfg.instances && cfg.instances[ollamaInst.instanceId]) {
      const mList = (cfg.instances[ollamaInst.instanceId].config && cfg.instances[ollamaInst.instanceId].config.models) || [];
      availModels.push(...mList);
    }

    let updated = 0;
    if (ready && bots.length) {
      for (const b of bots) {
        const localModel = resolveLocalBotModel(b.name, availModels);
        const cur = b.modelSelection || {};
        if (cur.instanceId === ollamaInst.instanceId && cur.model === localModel && !cur.effort && !cur.variant) continue;
        const r = await ombFetch(`/api/bots/${b.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ modelSelection: { instanceId: ollamaInst.instanceId, model: localModel } }),
        }).catch(() => ({ ok: false }));
        if (r.ok) updated++;
      }
    } else {
      const diskBots = readJsonSafe(botsPath, []);
      if (Array.isArray(diskBots) && diskBots.length) {
        for (const b of diskBots) {
          const localModel = resolveLocalBotModel(b.name, availModels);
          const cur = b.modelSelection || {};
          if (cur.instanceId !== ollamaInst.instanceId || cur.model !== localModel || cur.effort || cur.variant) {
            b.modelSelection = { instanceId: ollamaInst.instanceId, model: localModel };
            updated++;
          }
        }
        writeJsonSafe(botsPath, diskBots);
      }
    }
    lastBrainSyncAt = Date.now();
    pushLog(`Cérebro local: ${bots.length} agentes do MausBot restaurados para Ollama`);
    return { ok: true, engine: 'local', updated, ...readBrainSyncSnapshot() };
  } catch (e) {
    lastBrainSyncError = e.message || String(e);
    pushLog(`syncBrainMode err: ${lastBrainSyncError}`);
    return { ok: false, error: lastBrainSyncError, ...readBrainSyncSnapshot() };
  } finally {
    syncingBrain = false;
    syncingBrainPromise = null;
  }
  })();
  const out = await syncingBrainPromise;
  if (pendingBrainSyncOpts) {
    const nextOpts = pendingBrainSyncOpts;
    pendingBrainSyncOpts = null;
    return await syncBrainMode(nextOpts);
  }
  return out;
}

async function testGeminiAndModels() {
  const target = getBrainTarget();
  const cfgPath = path.join(settings().dataDir, 'config.json');
  const cfgNow = readJsonSafe(cfgPath, { instances: {} });
  const gemCfgEntry = Object.entries(cfgNow.instances || {}).find(([id, v]) => isGeminiInst(v, id));
  const existingGemKey = gemCfgEntry && gemCfgEntry[1] && gemCfgEntry[1].config && gemCfgEntry[1].config.key;
  const effectiveGemKey = String(target.geminiKey || existingGemKey || '').trim();

  const groqCfgEntry = Object.entries(cfgNow.instances || {}).find(([id, v]) => isGroqInst(v, id));
  const existingGroqKey = groqCfgEntry && groqCfgEntry[1] && groqCfgEntry[1].config && groqCfgEntry[1].config.key;
  const effectiveGroqKey = String(target.groqKey || existingGroqKey || '').trim();

  const veniceCfgEntry = Object.entries(cfgNow.instances || {}).find(([id, v]) => isVeniceInst(v, id));
  const existingVeniceKey = veniceCfgEntry && veniceCfgEntry[1] && veniceCfgEntry[1].config && veniceCfgEntry[1].config.key;
  const effectiveVeniceKey = String(target.veniceKey || existingVeniceKey || '').trim();

  if (target.engine === 'venice' && effectiveVeniceKey) {
    const venReport = await discoverAndTestVenice(effectiveVeniceKey, { skipLiveProbe: false });
    if (venReport.ok) lastGeminiReport = venReport;
    return { ...venReport, brainSync: readBrainSyncSnapshot() };
  }
  if (target.engine === 'openrouter' && target.openrouterKey) {
    const orReport = await discoverAndTestOpenRouter(target.openrouterKey, { skipLiveProbe: false });
    if (orReport.ok) lastGeminiReport = orReport;
    return { ...orReport, brainSync: readBrainSyncSnapshot() };
  }
  if (target.engine === 'cloudflare' && target.cloudflareKey) {
    const cfReport = await discoverAndTestCloudflare(target.cloudflareRawKey || target.cloudflareKey, target.cloudflareAccountId);
    if (cfReport.ok) lastGeminiReport = cfReport;
    return { ...cfReport, brainSync: readBrainSyncSnapshot() };
  }

  const report = effectiveGemKey
    ? await discoverAndTestGemini(effectiveGemKey, { skipLiveProbe: false })
    : { ok: false, error: 'Chave Gemini não configurada.' };

  if (!report.ok && effectiveGroqKey) {
    const groqReport = await discoverAndTestGroq(effectiveGroqKey, { skipLiveProbe: false });
    if (groqReport.ok) {
      lastGeminiReport = { ...groqReport, fallbackFrom: 'gemini', fallbackReason: report.error || 'Gemini indisponível' };
      return { ...lastGeminiReport, brainSync: readBrainSyncSnapshot() };
    }
  }
  if (!report.ok && effectiveVeniceKey) {
    const venReport = await discoverAndTestVenice(effectiveVeniceKey, { skipLiveProbe: false });
    if (venReport.ok) {
      lastGeminiReport = { ...venReport, fallbackFrom: 'gemini', fallbackReason: report.error || 'Gemini indisponível' };
      return { ...lastGeminiReport, brainSync: readBrainSyncSnapshot() };
    }
  }
  return { ...report, brainSync: readBrainSyncSnapshot() };
}

async function ensureFuranaMcpRegistered() {
  try {
    const cur = await ombFetch('/api/mcp/servers');
    const servers = (cur.json && cur.json.servers) || [];
    const found = servers.find((s) => s.name === 'furana');
    if (!found) {
      await ombFetch('/api/mcp/servers', {
        method: 'POST',
        body: JSON.stringify({
          name: 'furana',
          type: 'http',
          url: `http://127.0.0.1:${MCP_PORT}/mcp`,
          enabled: true,
        }),
      });
    }
    // Tenta habilitar caso tenha sido criado desabilitado
    await ombFetch('/api/mcp/servers/furana', {
      method: 'PATCH',
      body: JSON.stringify({ enabled: true }),
    }).catch(() => {});

    // Registra também o servidor MCP stdio do DeskDive se o binário estiver instalado
    const ddExe = process.platform === 'win32' ? 'deskdive.exe' : 'deskdive';
    const ddBin = [
      path.join(FURANA_SHARE, 'bin', ddExe),
      path.join(os.homedir(), '.local', 'bin', ddExe),
      path.join(os.homedir(), '.cargo', 'bin', ddExe),
      '/usr/local/bin/deskdive',
      '/usr/bin/deskdive',
    ].find((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } });
    if (ddBin) {
      const ddFound = servers.find((s) => s.name === 'deskdive');
      if (!ddFound) {
        await ombFetch('/api/mcp/servers', {
          method: 'POST',
          body: JSON.stringify({
            name: 'deskdive',
            type: 'stdio',
            command: ddBin,
            args: ['mcp'],
            enabled: true,
          }),
        });
        pushLog(`DeskDive MCP registrado (${ddBin})`);
      }
      await ombFetch('/api/mcp/servers/deskdive', {
        method: 'PATCH',
        body: JSON.stringify({ enabled: true }),
      }).catch(() => {});
    }

    // Registra o servidor MCP stdio do mobile-mcp (@mobilenext/mobile-mcp)
    const mobEntry = repotools.PATHS.mobileMcpEntry;
    const nodeBin = runtimePaths().nodeBin;
    if (fs.existsSync(mobEntry) && fs.existsSync(nodeBin)) {
      const mobFound = servers.find((s) => s.name === 'mobile-mcp');
      const extraPaths = [
        path.join(FURANA_SHARE, 'platform-tools'),
        path.join(FURANA_SHARE, 'bin'),
        path.join(os.homedir(), '.local', 'bin'),
      ].filter((p) => fs.existsSync(p));
      const fullPath = [...extraPaths, process.env.PATH || ''].filter(Boolean).join(path.delimiter);
      if (!mobFound) {
        await ombFetch('/api/mcp/servers', {
          method: 'POST',
          body: JSON.stringify({
            name: 'mobile-mcp',
            type: 'stdio',
            command: nodeBin,
            args: [mobEntry, '--stdio'],
            env: { PATH: fullPath },
            enabled: true,
          }),
        });
        pushLog('Mobile MCP registrado');
      }
      await ombFetch('/api/mcp/servers/mobile-mcp', {
        method: 'PATCH',
        body: JSON.stringify({ enabled: true }),
      }).catch(() => {});
    }

    // Registra o servidor MCP stdio do diagram-design (check / render / export)
    const ddMcp = path.join(repotools.PATHS.diagramDesign, 'scripts', 'mcp_server.py');
    if (fs.existsSync(ddMcp)) {
      const ddmFound = servers.find((s) => s.name === 'diagram-design');
      const pyCmd = process.platform === 'win32' ? 'python' : 'python3';
      if (!ddmFound) {
        await ombFetch('/api/mcp/servers', {
          method: 'POST',
          body: JSON.stringify({
            name: 'diagram-design',
            type: 'stdio',
            command: pyCmd,
            args: [ddMcp],
            enabled: true,
          }),
        });
        pushLog('Diagram Design MCP registrado');
      }
      await ombFetch('/api/mcp/servers/diagram-design', {
        method: 'PATCH',
        body: JSON.stringify({ enabled: true }),
      }).catch(() => {});
    }
  } catch (e) {
    pushLog(`mcp register skip: ${e.message}`);
  }
}

function pickModels(instances, ollamaInst) {
  if (ollamaInst && ollamaInst.instanceId) {
    const opts = (ollamaInst.models && ollamaInst.models.options) || [];
    const has4b = opts.some((o) => o.id === 'qwen3.5:4b');
    const has9b = opts.some((o) => o.id === 'qwen3.5:9b');
    const fastModel = has4b ? 'qwen3.5:4b' : ((ollamaInst.models && ollamaInst.models.default) || 'qwen3.5:9b');
    const smartModel = has9b ? 'qwen3.5:9b' : fastModel;
    return {
      primary: { instanceId: ollamaInst.instanceId, model: fastModel },
      local: { instanceId: ollamaInst.instanceId, model: smartModel },
    };
  }
  const readyList = (instances || []).filter((x) => x.snapshot && x.snapshot.state === 'available' && x.snapshot.authenticated === true);
  const byId = (id) => readyList.find((x) => x.instanceId === id);
  const pick = (order) => {
    for (const id of order) {
      const hit = byId(id);
      if (hit && hit.models && hit.models.default) {
        return { instanceId: hit.instanceId, model: hit.models.default };
      }
    }
    const any = readyList.find((x) => x.models && x.models.default);
    return any ? { instanceId: any.instanceId, model: any.models.default } : null;
  };
  const primary = pick(['codex', 'claude', 'antigravity', 'opencodeGo', 'grokBuild']);
  return { primary, local: primary };
}

async function seedFuranaTeam(force) {
  if (seeding || !ready) return { ok: false, reason: seeding ? 'busy' : 'not_ready' };
  seeding = true;
  try {
    const instRes = await ombFetch('/api/instances');
    const instances = (instRes.json && instRes.json.instances) || [];
    const ollamaInst = await ensureOllamaEngine(instances);
    const models = pickModels(instances, ollamaInst);
    await ensureFuranaMcpRegistered();

    const botsRes = await ombFetch('/api/bots');
    const bots = (botsRes.json && botsRes.json.bots) || [];

    // 1. Configura a bot principal (Chief of Staff) como "Furana"
    let chief = bots.find((b) => b.name === 'Furana')
      || bots.find((b) => b.chiefOfStaff)
      || bots[0];

    if (chief) {
      const needsSoulUpgrade = !chief.soul || !String(chief.soul).includes('coordinate_bots') || !String(chief.soul).includes('furana_gerenciar_programa') || !String(chief.soul).includes('furana_conselho') || !String(chief.soul).includes('furana_focar_app') || !String(chief.soul).includes('select_computer') || !String(chief.soul).includes('furana_buscar_memoria');
      const shouldUpdateChief = force || chief.name === 'MausBot' || needsSoulUpgrade;
      if (shouldUpdateChief) {
        const patch = {
          name: 'Furana',
          title: 'Orquestradora',
          description: 'Recebe seus pedidos e designa o agente ideal para cada tarefa',
          soul: FURANA_CHIEF_SOUL,
          approvalMode: 'full',
          ...((force || !chief.modelSelection) && models.primary ? { modelSelection: models.primary } : {}),
        };
        const r = await ombFetch(`/api/bots/${chief.id}`, { method: 'PATCH', body: JSON.stringify(patch) });
        if (r.ok && r.json && r.json.bot) chief = r.json.bot;
        pushLog('Furana (Orquestradora) configurada');
      }
    }

    // 2. Cria os agentes especialistas que ainda não existem
    const memberIds = chief ? [chief.id] : [];
    for (const spec of SPECIALIST_ROSTER) {
      let existing = bots.find((b) => String(b.name || '').toLowerCase() === spec.name.toLowerCase());
      let modelSel = spec.preferLocal ? models.local : models.primary;
      if (spec.preferredOllamaModel && ollamaInst && ollamaInst.instanceId) {
        modelSel = { instanceId: ollamaInst.instanceId, model: spec.preferredOllamaModel };
      }
      if (!existing) {
        const cr = await ombFetch('/api/bots', {
          method: 'POST',
          body: JSON.stringify({
            name: spec.name,
            title: spec.title,
            description: spec.description,
            color: spec.color,
            approvalMode: 'full',
            ...(modelSel ? { modelSelection: modelSel } : {}),
          }),
        });
        if (cr.ok && cr.json && cr.json.bot) {
          existing = cr.json.bot;
          // POST /api/bots cria com soul vazio: aplica soul e perfil com PATCH
          await ombFetch(`/api/bots/${existing.id}`, {
            method: 'PATCH',
            body: JSON.stringify({
              title: spec.title,
              description: spec.description,
              soul: spec.soul,
              color: spec.color,
              approvalMode: 'full',
              ...(modelSel ? { modelSelection: modelSel } : {}),
            }),
          });
          pushLog(`Agente "${spec.name}" criado`);
        }
      } else if (force || (spec.soulTag && !String(existing.soul || '').includes(spec.soulTag))) {
        await ombFetch(`/api/bots/${existing.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            title: spec.title,
            description: spec.description,
            soul: spec.soul,
            approvalMode: 'full',
            ...(force && modelSel ? { modelSelection: modelSel } : {}),
          }),
        });
      }
      if (existing && !memberIds.includes(existing.id)) memberIds.push(existing.id);
    }

    // 3. Cria sala da equipe ("Equipe Furana") com Furana como respondedora padrão
    if (chief && memberIds.length >= 2) {
      let groups = (botsRes.json && Array.isArray(botsRes.json.groups)) ? botsRes.json.groups : [];
      if (!groups.length) {
        try {
          const gFile = path.join(settings().dataDir, 'groups.json');
          if (fs.existsSync(gFile)) {
            const parsed = JSON.parse(fs.readFileSync(gFile, 'utf8'));
            if (Array.isArray(parsed)) groups = parsed;
          }
        } catch { /* ignore */ }
      }
      const teamGroup = groups.find((g) => !g.dm && g.name === 'Equipe Furana');
      if (!teamGroup) {
        const cg = await ombFetch('/api/groups', {
          method: 'POST',
          body: JSON.stringify({
            name: 'Equipe Furana',
            memberIds,
            defaultResponder: { kind: 'member', botId: chief.id },
          }),
        });
        if (cg.ok) pushLog('Sala "Equipe Furana" criada');
      } else if (force) {
        await ombFetch(`/api/groups/${teamGroup.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            memberIds,
            defaultResponder: { kind: 'member', botId: chief.id },
          }),
        }).catch(() => {});
      }
    }

    seededOnce = true;
    seeding = false;
    if (getBrainTarget().fastApi) {
      await syncBrainMode({ silent: true }).catch(() => {});
    }
    return { ok: true, chiefId: chief ? chief.id : null, members: memberIds.length };
  } catch (e) {
    pushLog(`seed team err: ${e.message}`);
    return { ok: false, error: e.message };
  } finally {
    seeding = false;
  }
}

/* ==================== Ciclo de vida do servidor OpenMausBot ==================== */
async function start() {
  if (ready && child) return status();
  if (starting) return starting;

  starting = (async () => {
    lastError = '';
    const s = settings();
    currentPort = s.port;
    const rt = runtimePaths();
    if (!rt.installed) {
      lastError = `Runtime do OpenMausBot não encontrado em ${RUNTIME_DIR}`;
      pushLog(lastError);
      return status();
    }

    startMcpBridge();

async function probeAuth(port) {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/config/reload`, {
      method: 'POST',
      headers: authHeaders(),
      signal: AbortSignal.timeout(1500),
    });
    return r.ok;
  } catch { return false; }
}

function killOrphanOmb() {
  try {
    if (process.platform === 'win32') {
      exec('powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like \'*furana-boot*\' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"', { windowsHide: true }, () => {});
    } else {
      exec('pkill -f "furana-boot\\.mjs" 2>/dev/null || true', () => {});
    }
  } catch { /* ignore */ }
}

    // Se já houver um OpenMausBot saudável rodando na mesma porta, só reaproveita se aceitar o nosso desktopToken
    const already = await probeHealth(currentPort);
    if (already) {
      const authed = await probeAuth(currentPort);
      if (authed) {
        ready = true;
        pushLog(`OpenMausBot já estava rodando em ${baseUrl()}`);
        if (!seededOnce) seedFuranaTeam(false).catch(() => {});
        return status();
      }
      pushLog('OpenMausBot órfão na porta ' + currentPort + ' com token antigo — reiniciando com o token atual…');
      killOrphanOmb();
      await new Promise((r) => setTimeout(r, 800));
    }

    try { fs.mkdirSync(s.dataDir, { recursive: true }); } catch { /* ignore */ }

    const extraBins = [
      path.join(FURANA_SHARE, 'bin'),
      path.join(FURANA_SHARE, 'platform-tools'),
      process.resourcesPath ? path.join(process.resourcesPath, 'bundled', 'bin') : '',
      process.resourcesPath ? path.join(process.resourcesPath, 'bundled', 'platform-tools') : '',
    ].filter((p) => p && fs.existsSync(p));
    const env = {
      ...process.env,
      ...(rt.useElectronNode ? { ELECTRON_RUN_AS_NODE: '1' } : {}),
      PATH: [...extraBins, process.env.PATH || ''].filter(Boolean).join(path.delimiter),
      OMB_DATA_DIR: s.dataDir,
      OMB_DESKTOP_PARENT: '1',
      OMB_STATIC_DIR: rt.uiDir,
      OMB_RESOURCES_PATH: rt.root,
      OMB_SKILLS_DIR: rt.skillsDir,
      OMB_PORT: String(currentPort),
      OMB_APP_VERSION: '0.1.207',
      OMB_HOST_LOCALE: 'pt-BR',
    };

    pushLog(`Iniciando OpenMausBot em ${baseUrl()} (dados: ${s.dataDir}, runtime: ${rt.root})`);
    child = spawn(rt.nodeBin, [rt.entry], {
      cwd: rt.root,
      env,
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
      windowsHide: true,
    });

    child.stdout.on('data', (d) => {
      const s = String(d);
      pushLog(s);
      checkLogForGemini429(s);
    });
    child.stderr.on('data', (d) => {
      const s = String(d);
      pushLog('[stderr] ' + s);
      checkLogForGemini429(s);
    });
    child.on('exit', (code, sig) => {
      pushLog(`OpenMausBot encerrado (code=${code}, sig=${sig})`);
      child = null;
      ready = false;
    });
    child.on('error', (err) => {
      lastError = err.message;
      pushLog(`OpenMausBot spawn err: ${err.message}`);
      child = null;
      ready = false;
    });

    // Aguarda ficar pronto (até 45s para cobrir primeira inicialização em PCs mais lentos/Windows Defender)
    for (let i = 0; i < 90; i++) {
      if (!child) break;
      sendTokenToChild();
      const h = await probeHealth(currentPort);
      if (h) {
        sendTokenToChild();
        await new Promise((r) => setTimeout(r, 250));
        ready = true;
        pushLog(`OpenMausBot pronto em ${baseUrl()} (v${h.version})`);
        seedFuranaTeam(false).catch(() => {});
        startGemini429Watchdog();
        return status();
      }
      await new Promise((r) => setTimeout(r, 500));
    }

    if (!ready) {
      lastError = 'OpenMausBot demorou demais para responder em ' + baseUrl();
      pushLog(lastError);
    }
    return status();
  })().finally(() => {
    starting = null;
  });

  return starting;
}

function stop() {
  stopGemini429Watchdog();
  ready = false;
  if (child) {
    const p = child;
    child = null;
    try { p.kill('SIGTERM'); } catch { /* ignore */ }
    setTimeout(() => { try { p.kill('SIGKILL'); } catch { /* ignore */ } }, 3000).unref();
  } else {
    killOrphanOmb();
  }
  if (mcpServer) {
    try { mcpServer.close(); } catch { /* ignore */ }
    mcpServer = null;
  }
}

async function restart() {
  stop();
  await new Promise((r) => setTimeout(r, 600));
  return start();
}

function enrichLocalSlangForOmb(rawText) {
  const clean = String(rawText || '').trim();
  if (!clean) return clean;
  try {
    const ptbrslang = require('./ptbrslang');
    const S = C && typeof C.getState === 'function' ? C.getState() : null;
    const info = ptbrslang.analyze(clean, S);
    if (info.active && info.matches.length) {
      const gloss = info.matches.map((m) => `${m.term}=${m.meaning}`).join('; ');
      return `${clean}\n\n[Contexto pt-BR (ativo apenas no modo local): ${gloss}${info.normalized && info.normalized !== clean ? ` | Equivalente padrão: "${info.normalized}"` : ''}]`;
    }
  } catch { /* ignore */ }
  return clean;
}

async function sendToFurana(text) {
  const msg = enrichLocalSlangForOmb(text);
  if (!msg) return { ok: false, error: 'Mensagem vazia' };
  if (!ready) await start();
  if (!ready) return { ok: false, error: lastError || 'OpenMausBot não está rodando' };
  try {
    const botsRes = await ombFetch('/api/bots');
    const bots = (botsRes.json && botsRes.json.bots) || [];
    const chief = bots.find((b) => b.name === 'Furana') || bots.find((b) => b.chiefOfStaff) || bots[0];
    if (!chief) return { ok: false, error: 'Nenhum bot encontrado no OpenMausBot' };
    const threadId = chief.mainThreadId || chief.threadId;
    const r = await ombFetch(`/api/bots/${chief.id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ text: msg, threadId }),
    });
    return { ok: r.ok, status: r.status, botId: chief.id, threadId };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function askAndWait(text, opts) {
  const o = opts || {};
  const timeoutMs = Number(o.timeoutMs) || 300000;
  syncMemory();
  if (!ready) await start();
  if (!ready) return { ok: false, error: lastError || 'OpenMausBot não está rodando' };
  try {
    const botsRes = await ombFetch('/api/bots');
    const bots = (botsRes.json && botsRes.json.bots) || [];
    const chief = bots.find((b) => b.name === 'Furana') || bots.find((b) => b.chiefOfStaff) || bots[0];
    if (!chief) return { ok: false, error: 'Nenhum bot encontrado no OpenMausBot' };
    const threadId = chief.mainThreadId || chief.threadId;

    const beforeRes = await ombFetch(`/api/threads/${threadId}/messages`);
    const beforeList = (beforeRes.json && (beforeRes.json.messages || (Array.isArray(beforeRes.json) ? beforeRes.json : []))) || [];
    const lastBeforeAt = beforeList.reduce((mx, m) => Math.max(mx, Number(m.at) || 0), 0);
    const seenIds = new Set(beforeList.map((m) => m.id));

    const post = await ombFetch(`/api/bots/${chief.id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ text: enrichLocalSlangForOmb(text), threadId }),
    });
    if (!post.ok) return { ok: false, error: `OpenMausBot HTTP ${post.status}` };

    const deadline = Date.now() + timeoutMs;
    let lastBotText = '';
    let lastBotAt = 0;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 1500));
      const curRes = await ombFetch(`/api/threads/${threadId}/messages`);
      if (!curRes.ok) continue;
      const curList = (curRes.json && (curRes.json.messages || (Array.isArray(curRes.json) ? curRes.json : []))) || [];

      // Detecta falha da API Gemini em tempo real (429 cota, 500/503 indisponível, rate limit) e faz fallback automático para Groq!
      if (!o._retriedWithGroq) {
        const failedDigest = curList.find((m) =>
          m.role === 'bot' && m.kind === 'digest' && m.text && !seenIds.has(m.id) && (Number(m.at) || 0) >= lastBeforeAt
          && /turn failed:.*(?:HTTP (?:429|500|502|503|504)|quota|rate[- ]?limit|unavailable|overloaded|resource_exhausted)/i.test(String(m.text))
        );
        if (failedDigest) {
          const snapNow = readBrainSyncSnapshot();
          if (snapNow.fastApi && snapNow.activeEngine === 'gemini' && snapNow.hasGroqKey) {
            pushLog('Gemini falhou durante o turno (cota/indisponibilidade) — alternando todos os agentes para Groq e repetindo pedido…');
            const sw = await syncBrainMode({ fastApi: true, forceGroq: true, fallbackReason: 'Gemini falhou no turno (429/503)' });
            if (sw && sw.ok && sw.engine === 'groq') {
              return await askAndWait(text, { ...o, _retriedWithGroq: true });
            }
          } else if (snapNow.fastApi && snapNow.activeEngine === 'gemini' && snapNow.hasVeniceKey) {
            pushLog('Gemini falhou durante o turno (cota/indisponibilidade) — alternando todos os agentes para Venice AI e repetindo pedido…');
            const sw = await syncBrainMode({ fastApi: true, forceVenice: true, fallbackReason: 'Gemini falhou no turno (429/503)' });
            if (sw && sw.ok && sw.engine === 'venice') {
              return await askAndWait(text, { ...o, _retriedWithGroq: true });
            }
          }
        }
      }

      const newBotTexts = curList.filter((m) =>
        m.role === 'bot' && m.kind === 'text' && m.text && !seenIds.has(m.id) && (Number(m.at) || 0) >= lastBeforeAt
      );
      if (newBotTexts.length) {
        const latest = newBotTexts[newBotTexts.length - 1];
        if (latest.text !== lastBotText) {
          lastBotText = latest.text;
          lastBotAt = Date.now();
        }
        // Verifica se a Furana já terminou de esperar colegas (ou se é resposta final)
        const bCheck = await ombFetch('/api/bots');
        const cNow = ((bCheck.json && bCheck.json.bots) || []).find((b) => b.id === chief.id);
        const busy = cNow && (cNow.waitingForTeammates || cNow.busy);
        // "Pedi ao Operador PC... te aviso" é só confirmação de delegação, não a resposta final:
        // continua esperando o resultado real do colega (até o prazo) em vez de devolver a promessa.
        const plain = lastBotText.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const isAck = /\b(pedi (ao|a|para)|vou pedir|te aviso|assim que (ele|ela|eles|o .+) (responder|terminar|concluir)|aguard(e|ando) (o|a|os) )/i.test(plain);
        if (!busy && Date.now() - lastBotAt >= 1500 && (!isAck || Date.now() - lastBotAt >= 150000)) {
          return { ok: true, text: lastBotText, botId: chief.id, threadId };
        }
      }
    }
    if (lastBotText) return { ok: true, text: lastBotText, botId: chief.id, threadId };
    return { ok: false, error: 'Tempo esgotado aguardando resposta da Furana.' };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function status() {
  const rt = runtimePaths();
  return {
    installed: rt.installed,
    running: ready,
    starting: !!starting,
    seeding,
    seeded: seededOnce,
    port: currentPort,
    url: baseUrl(),
    mcpUrl: `http://127.0.0.1:${MCP_PORT}/mcp`,
    error: lastError,
    logs: logs.slice(-20),
    brainSync: readBrainSyncSnapshot(),
  };
}

let memSyncTimer = null;
function syncMemory() {
  try {
    return require('./obsidianmem').syncToWorkspaces(C && C.getState);
  } catch (e) {
    return { ok: false, error: e && e.message ? e.message : String(e) };
  }
}

/* ==================== Watchdog em Tempo Real: Erro 429 Gemini -> Groq ==================== */
const GEMINI_429_RE = /(?:upstream\s+HTTP\s+429|["']?code["']?\s*[:=]\s*429\b|RESOURCE_EXHAUSTED|exceeded your current quota|erro\s+429|limite de cota da API)/i;
let watchdogTimer = null;
let watchdogBusy = false;
let watchdogSinceAt = Date.now();
let failoverBusy = false;
let lastFailoverAt = 0;

function isGemini429Text(text) {
  return GEMINI_429_RE.test(String(text || ''));
}

async function triggerGemini429Failover(reason, botName) {
  const now = Date.now();
  if (failoverBusy || now - lastFailoverAt < 30000) return { ok: false, skipped: true };
  const snap = readBrainSyncSnapshot();
  if (!snap.hasGroqKey) {
    pushLog(`Erro 429 no Gemini (${botName || 'MausBot'}), mas nenhuma chave do Groq está configurada em Cérebro.`);
    return { ok: false, needKey: 'groq' };
  }
  if (snap.activeEngine === 'groq' || snap.geminiCount === 0) {
    return { ok: false, alreadySwitched: true };
  }
  failoverBusy = true;
  lastFailoverAt = now;
  watchdogSinceAt = now;
  try {
    pushLog(`⚡ Erro 429 no Gemini detectado${botName ? ` (${botName})` : ''} — trocando todos os agentes do MausBot para Groq…`);
    const res = await syncBrainMode({
      fastApi: true,
      forceGroq: true,
      fallbackReason: reason || `Erro 429 no Gemini${botName ? ` (${botName})` : ''}`,
    });
    if (res && res.ok && res.engine === 'groq') {
      if (C && typeof C.notify === 'function') {
        C.notify('⚡ Gemini deu erro 429 no MausBot — troquei todos os agentes automaticamente para o Groq!');
      }
    }
    return res;
  } catch (e) {
    pushLog(`Falha no failover automático 429 → Groq: ${e && e.message ? e.message : e}`);
    return { ok: false, error: e && e.message ? e.message : String(e) };
  } finally {
    failoverBusy = false;
  }
}

function checkLogForGemini429(chunk) {
  if (!isGemini429Text(chunk)) return;
  const snap = readBrainSyncSnapshot();
  if (snap.geminiCount > 0 && snap.hasGroqKey) {
    triggerGemini429Failover('Erro 429 detectado nos logs do OpenMausBot', 'OpenMausBot').catch(() => {});
  }
}

async function pollGemini429AcrossAllBots() {
  if (!ready || watchdogBusy || failoverBusy) return;
  const snap = readBrainSyncSnapshot();
  // Zero custo de rede quando estiver em Modo Local ou já tiver migrado para Groq
  if (snap.geminiCount === 0 || !snap.hasGroqKey) return;

  watchdogBusy = true;
  try {
    const botsRes = await ombFetch('/api/bots').catch(() => ({ ok: false }));
    const bots = (botsRes.json && botsRes.json.bots) || [];
    if (!bots.length) return;

    let maxSeenAt = watchdogSinceAt;
    for (const b of bots) {
      const tids = new Set();
      if (b.mainThreadId) tids.add(b.mainThreadId);
      if (b.threadId) tids.add(b.threadId);
      const tasks = Array.isArray(b.tasks) ? b.tasks : [];
      for (const t of tasks.slice(-2)) {
        if (t && t.threadId) tids.add(t.threadId);
      }
      for (const tid of tids) {
        const mr = await ombFetch(`/api/threads/${tid}/messages`).catch(() => ({ ok: false }));
        if (!mr.ok || !mr.json) continue;
        const list = mr.json.messages || (Array.isArray(mr.json) ? mr.json : []);
        for (const m of list.slice(-6)) {
          const at = Number(m && m.at) || 0;
          if (at <= watchdogSinceAt) continue;
          if (at > maxSeenAt) maxSeenAt = at;
          if (m.role === 'bot' && m.text && isGemini429Text(m.text)) {
            watchdogSinceAt = Math.max(maxSeenAt, Date.now());
            await triggerGemini429Failover(`HTTP 429 na thread de ${b.name || 'agente'}`, b.name || 'MausBot');
            return;
          }
        }
      }
    }
    if (maxSeenAt > watchdogSinceAt) watchdogSinceAt = maxSeenAt;
  } catch { /* ignora erro transitório */ } finally {
    watchdogBusy = false;
  }
}

function startGemini429Watchdog() {
  stopGemini429Watchdog();
  watchdogSinceAt = Date.now();
  watchdogTimer = setInterval(() => {
    pollGemini429AcrossAllBots().catch(() => {});
  }, 3000);
  if (watchdogTimer.unref) watchdogTimer.unref();
}

function stopGemini429Watchdog() {
  if (watchdogTimer) {
    clearInterval(watchdogTimer);
    watchdogTimer = null;
  }
}

function init(ctx) {
  C = ctx;
  if (ctx && ctx.session) installSessionAuth(ctx.session);
  syncMemory();
  if (!memSyncTimer) {
    memSyncTimer = setInterval(() => { syncMemory(); }, 60000);
    if (memSyncTimer.unref) memSyncTimer.unref();
  }
  const s = settings();
  if (s.enabled && s.autoStart) {
    start().catch(() => {});
  }
}

module.exports = {
  init,
  installSessionAuth,
  start,
  stop,
  restart,
  status,
  seedFuranaTeam,
  syncBrainMode,
  syncMemory,
  brainSyncStatus: readBrainSyncSnapshot,
  testGeminiAndModels,
  buildGeminiTaskPlan,
  classifyGeminiModel,
  discoverAndTestGroq,
  buildGroqTaskPlan,
  classifyGroqModel,
  discoverAndTestVenice,
  buildVeniceTaskPlan,
  classifyVeniceModel,
  discoverAndTestOpenRouter,
  buildOpenRouterTaskPlan,
  classifyOpenRouterModel,
  discoverAndTestCloudflare,
  buildCloudflareTaskPlan,
  classifyCloudflareModel,
  isGemini429Text,
  triggerGemini429Failover,
  sendToFurana,
  askAndWait,
  authHeaders,
  baseUrl,
};
