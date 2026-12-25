// Cérebro do Furana: IA local (Ollama) com ferramentas + modo simples (sem IA) para comandos comuns.
const { shell, app } = require('electron');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn, execFile } = require('child_process');
const features = require('./features');
const mcp = require('./mcp'); // conexões MCP (Notion, GitHub, Zapier…)
const repotools = require('./repotools'); // yt-dlp, diagram-design, humanizer, superpowers, mobile-mcp
// ferramentas dos conectores MCP ligados; se forem muitas, manda só as do conector que o pedido cita
function mcpTools(text) {
  let L = []; try { L = mcp.tools(); } catch { return []; }
  if (L.length <= 20 || !text) return L.slice(0, 40);
  const t = norm(text);
  const hit = L.filter((x) => t.includes(norm(x.conn).split(' ')[0]) || norm(x.name).split('__')[1].split('_').some((w) => w.length >= 5 && t.includes(w.slice(0, w.length - 1))));
  return (hit.length ? hit : L).slice(0, 25);
}

const OLLAMA = 'http://127.0.0.1:11434';
let C = null; // contexto vindo do main
let history = []; // conversa atual (curta)
let pullState = { busy: false, status: '', pct: 0, error: '' };
let installState = { busy: false, status: '', pct: 0, error: '' };

/* ---------------- Ollama ---------------- */
const MAC = require('./mac');
/* o Ollama pode estar instalado fora da pasta padrão (winget, Arquivos de Programas, pasta escolhida): procura em todos */
function ollamaExe() {
  if (MAC.IS_MAC) return '/Applications/Ollama.app';
  if (process.platform === 'linux') {
    const L = [path.join(os.homedir(), '.local', 'bin', 'ollama'), '/usr/local/bin/ollama', '/usr/bin/ollama'];
    for (const d of String(process.env.PATH || '').split(':')) if (d) L.push(path.join(d, 'ollama'));
    return L.find((p) => { try { return fs.existsSync(p); } catch { return false; } }) || L[0];
  }
  const L = [path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Ollama', 'ollama.exe'), path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Ollama', 'ollama.exe'), path.join(process.env['ProgramFiles(x86)'] || '', 'Ollama', 'ollama.exe')];
  for (const d of String(process.env.PATH || '').split(';')) if (d) L.push(path.join(d.replace(/"/g, ''), 'ollama.exe'));
  return L.find((p) => { try { return fs.existsSync(p); } catch { return false; } }) || L[0];
}
async function ollamaStatus() {
  const exe = ollamaExe();
  let running = false, models = [];
  try { const r = await fetch(OLLAMA + '/api/tags', { signal: AbortSignal.timeout(3000) }); if (r.ok) { running = true; models = ((await r.json()).models || []).map((m) => ({ name: m.name, size: m.size })); } } catch { /* */ }
  return { installed: running || fs.existsSync(exe), running, models, exe, pull: pullState, install: installState };
}
async function ensureRunning() {
  const st = await ollamaStatus(); if (st.running) return true;
  if (fs.existsSync(st.exe)) {
    if (MAC.IS_MAC) spawn('open', ['-g', '-a', 'Ollama'], { detached: true, stdio: 'ignore' }).unref();
    else spawn(st.exe, ['serve'], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    for (let i = 0; i < 20; i++) { await new Promise((r) => setTimeout(r, 500)); if ((await ollamaStatus()).running) return true; }
  }
  return false;
}
async function installOllama(onProgress) {
  if (installState.busy) return;
  if (MAC.IS_MAC) { shell.openExternal('https://ollama.com/download/mac'); installState = { busy: false, status: 'Abri o site do Ollama: baixe, arraste para Aplicativos e abra uma vez. Depois volte aqui.', pct: 0, error: '' }; onProgress && onProgress(); return; }
  installState = { busy: true, status: 'Baixando o instalador oficial do Ollama…', pct: 0, error: '' }; onProgress && onProgress();
  try {
    const url = 'https://ollama.com/download/OllamaSetup.exe';
    const file = path.join(os.tmpdir(), 'OllamaSetup.exe');
    const r = await fetch(url); if (!r.ok) throw new Error('download falhou (' + r.status + ')');
    const total = Number(r.headers.get('content-length')) || 0; let got = 0;
    const out = fs.createWriteStream(file);
    const reader = r.body.getReader();
    for (;;) { const { done, value } = await reader.read(); if (done) break; got += value.length; out.write(Buffer.from(value)); if (total) { const p = Math.round((got / total) * 100); if (p !== installState.pct) { installState.pct = p; onProgress && onProgress(); } } }
    await new Promise((res) => out.end(res));
    installState.status = 'Instalando… (pode aparecer uma janela do instalador)'; installState.pct = 100; onProgress && onProgress();
    await new Promise((res, rej) => execFile(file, ['/SILENT', '/SUPPRESSMSGBOXES', '/NORESTART'], (e) => (e ? rej(e) : res())));
    installState.status = 'Iniciando…'; onProgress && onProgress();
    await ensureRunning();
    installState = { busy: false, status: 'Ollama instalado ✅', pct: 100, error: '' };
  } catch (e) { installState = { busy: false, status: '', pct: 0, error: 'Não deu certo: ' + (e.message || e) }; }
  onProgress && onProgress();
}
async function pullModel(model, onProgress) {
  if (pullState.busy) return;
  pullState = { busy: true, status: 'Preparando…', pct: 0, error: '' }; onProgress && onProgress();
  try {
    if (!(await ensureRunning())) throw new Error('o Ollama não está rodando');
    const r = await fetch(OLLAMA + '/api/pull', { method: 'POST', body: JSON.stringify({ model, stream: true }) });
    const reader = r.body.getReader(); const dec = new TextDecoder(); let buf = '';
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream: true }); let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line) continue;
        const j = JSON.parse(line); if (j.error) throw new Error(j.error);
        pullState.status = j.status === 'success' ? 'Pronto ✅' : j.status.startsWith('pulling') ? 'Baixando o cérebro…' : j.status;
        if (j.total) pullState.pct = Math.round((j.completed || 0) / j.total * 100);
        onProgress && onProgress();
      }
    }
    pullState = { busy: false, status: 'Pronto ✅', pct: 100, error: '' };
  } catch (e) { pullState = { busy: false, status: '', pct: 0, error: 'Erro: ' + (e.message || e) }; }
  onProgress && onProgress();
}

/* ---------------- ferramentas (ações) ---------------- */
const TOOLS = [
  ['musica', 'Controla a música (Spotify). acao: tocar, pausar, proxima, anterior, aumentar_volume, diminuir_volume, buscar. Para tocar algo específico use acao=buscar e busca=nome da música/artista. fonte="youtube" quando ele falar do YouTube (ex.: "passa a música do YouTube").', { acao: 'string', busca: 'string', fonte: 'string' }, 'music'],
  ['volume', 'Volume do PC. Para AUMENTAR use mudar="mais"; para DIMINUIR use mudar="menos" (NUNCA invente uma porcentagem). Use porcentagem só quando o usuário disser o número. mutar=true muta/desmuta. app = nome do programa quando ele pedir o volume de UM programa (ex.: \"som do Rocket League\" → app=\"Rocket League\", \"volume do Google\" → app=\"Google\"); volume da MÚSICA/Spotify (\"aumenta a música\", \"música em 40%\") → app=\"musica\" (nunca o volume do PC); sem app = volume geral do PC.', { mudar: 'string', porcentagem: 'number', mutar: 'boolean', app: 'string' }, 'pc'],
  ['youtube', 'Abre e já TOCA um vídeo no YouTube (o melhor resultado). Use quando pedir para abrir/colocar/tocar/assistir um vídeo, clipe ou "no YouTube". busca = o que procurar. pesquisar=true só se ele pedir a LISTA de resultados. monitor = 2, 3, "left" ou "right" se ele pedir em outro monitor/tela.', { busca: 'string', pesquisar: 'boolean', monitor: 'string' }, 'apps'],
  ['ensinar_atalho', 'Ensina o Furana a abrir algo por um nome que o usuário escolhe (ex.: "painel da TV" = um site ou um programa). alvo = endereço do site ou caminho do programa/arquivo.', { nome: 'string', alvo: 'string' }, 'apps'],
  ['criar_pdf', 'Cria um PDF bonito e abre para o usuário (salva em Documentos/Furana). Escreva VOCÊ o conteúdo completo em conteudo: use "# " para títulos, "## " para subtítulos, "• " para listas e linhas em branco entre parágrafos. Se precisar de informação da internet, pesquise antes.', { titulo: 'string', conteudo: 'string' }, 'organize'],
  ['apelido_musica', 'Guarda um apelido de música/artista: quando o usuário pedir "apelido", tocar "nome" (ex.: apelido "Natanzinho", nome "Natanzinho Lima"). Use quando ele disser "toda vez que eu pedir X é Y".', { apelido: 'string', nome: 'string' }, 'music'],
  ['verificar_pc', 'Abre a verificação do PC com animação: vê o que está travando, memória, programas pesados, programas que abrem com o Windows e arquivos temporários.', {}, 'pc'],
  ['limpar_pc', 'Limpa arquivos temporários do PC para liberar espaço e deixar mais leve. Primeiro chame com confirmar=false para ver quanto libera; só use confirmar=true depois que o usuário concordar (ou se ele pediu claramente para limpar).', { confirmar: 'boolean' }, 'pc'],
  ['criar_tarefa', 'Cria uma tarefa. quando é opcional (data/hora ISO local, ex 2026-11-14T15:00). prioridade 0-3.', { texto: 'string', quando: 'string', prioridade: 'number' }, 'tasks'],
  ['criar_lembrete', 'Cria um lembrete com aviso. Use minutos (daqui a X min) ou quando (ISO local).', { texto: 'string', minutos: 'number', quando: 'string', alarme: 'boolean' }, 'tasks'],
  ['criar_alarme', 'Cria um alarme (despertador) que toca todo dia ou nos dias escolhidos. hora no formato HH:MM (24h). dias = "todos" (padrão), "uteis", "fim de semana" ou nomes separados por vírgula (seg, qua, sex). data = AAAA-MM-DD quando for para um dia só (ex.: amanhã). Use quando pedir "me acorda às 7", "alarme às 6 e meia", "despertador de segunda a sexta".', { rotulo: 'string', hora: 'string', dias: 'string', data: 'string' }, 'tasks'],
  ['cancelar_alarme', 'Cancela um alarme pelo horário (HH:MM) ou pelo nome. Sem nada, cancela o primeiro alarme criado.', { hora: 'string', rotulo: 'string' }, 'tasks'],
  ['criar_timer', 'Inicia um timer com nome e minutos, ou um cronômetro (cronometro=true).', { nome: 'string', minutos: 'number', cronometro: 'boolean' }, 'tasks'],
  ['cancelar_timer', 'Cancela/para timers. Sem nome cancela o último; todos=true cancela todos.', { nome: 'string', todos: 'boolean' }, 'tasks'],
  ['mostrar', 'Abre o entalho na aba pedida para o usuário VER: lembretes, tarefas, timers ou habitos. Use quando ele pedir para mostrar/ver.', { o_que: 'string' }, 'tasks'],
  ['listar', 'Lista itens do usuário: tarefas, lembretes, timers ou habitos.', { o_que: 'string' }, 'tasks'],
  ['concluir_tarefa', 'Marca como concluída a tarefa cujo texto mais parece com "texto".', { texto: 'string' }, 'tasks'],
  ['habito', 'Registra um hábito feito hoje (ex.: agua, ler, exercicio).', { nome: 'string', quantidade: 'number' }, 'tasks'],
  ['abrir', 'Abre um aplicativo do PC (pelo nome) ou um site (url). monitor = 2, 3, "left" ou "right" para abrir um SITE em outro monitor.', { app: 'string', url: 'string', monitor: 'string' }, 'apps'],
  ['status_pc', 'Mostra CPU, memória, disco e bateria do PC.', {}, 'pc'],
  ['controle_pc', 'Ações do PC: bloquear, captura_tela, area_de_trabalho, brilho (valor 0-100).', { acao: 'string', valor: 'number' }, 'pc'],
  ['ver_tela', 'Olha e analisa a tela do usuário em tempo real usando OpenComputer. Use quando o usuário perguntar o que está na tela, pedir para ver/ler algo na tela ou diagnosticar algo aberto. app (opcional) = app já aberto para trazer para frente antes de olhar (ex.: hydra).', { pergunta: 'string', app: 'string' }, 'pc'],
  ['controlar_pc', 'Controla o PC em tempo real vendo a tela com OpenComputer (mover mouse, clicar em botões, digitar, rolar páginas, operar programas/jogos na tela). Use sempre que pedir para clicar, mexer ou executar ações visuais na tela.', { pedido: 'string' }, 'pc'],
  ['apps_abertos', 'Lista TODOS os apps/janelas abertos no PC agora (inclui AppImages como Hydra Launcher, Flatpak, Snap, jogos e apps nativos, os mesmos que aparecem na barra de apps/dock). Use para saber o que está aberto antes de olhar a tela ou quando o usuário perguntar "o que está aberto".', {}, 'pc'],
  ['focar_app', 'Traz para frente um app que JÁ ESTÁ ABERTO (inclui AppImages, ex.: hydra, discord, steam), como clicar nele na barra de apps. Use antes de ver_tela quando o usuário pedir para olhar/abrir um app já aberto. app = nome do app.', { app: 'string' }, 'pc'],
  ['ver_webcam', 'Captura uma imagem da webcam do usuário e analisa em tempo real usando Jase Vision AI. Use quando pedir para olhar na webcam/câmera, perguntar o que aparece na câmera ou mostrar algo.', { pergunta: 'string' }, 'pc'],
  ['organizar_area_de_trabalho', 'Organiza arquivos soltos da Área de Trabalho em pastas por tipo. Primeiro chame com confirmar=false para ver o plano; só chame com confirmar=true depois que o usuário concordar. desfazer=true desfaz a última organização.', { confirmar: 'boolean', desfazer: 'boolean' }, 'organize'],
  ['pesquisar_web', 'Pesquisa rápida na internet via SearXNG e devolve títulos, trechos e URLs reais (e links diretos extraídos das páginas quando for busca de demo, download, jogo ou site). SEMPRE devolva os links relevantes no chat.', { consulta: 'string' }, 'web'],
  ['estudar_web', 'Pesquisa a fundo para o usuário SEM abrir nada na tela dele: busca via SearXNG, abre e LÊ os melhores sites escondido e devolve o conteúdo e links diretos para você resumir e entregar ao usuário.', { pergunta: 'string', url: 'string' }, 'web'],
  ['gerar_imagem', 'Gera uma imagem/arte/desenho a partir de uma descrição (usa o ChatGPT). Escreva a descrição detalhada em descricao.', { descricao: 'string' }, 'web'],
  ['memorizar', 'Guarda uma memória duradoura sobre o usuário (gostos, nomes de pessoas, rotina, preferências, informações importantes). Use quando ele contar algo pessoal útil ou pedir para lembrar/guardar algo. Escreva o fato curto, em 3ª pessoa (ex.: "Gosta de pagode").', { fato: 'string' }, 'memory'],
  ['buscar_memoria', 'Procura na memória do usuário (coisas que ele já contou). Use quando ele perguntar algo pessoal que você não lembra de cara.', { consulta: 'string' }, 'memory'],
  ['esquecer', 'Apaga memórias guardadas que contenham o texto informado.', { texto: 'string' }, 'memory'],
  ['listar_pasta', 'Lista os arquivos e pastas de uma pasta do PC (acesso total ao computador). caminho pode ser absoluto, ~/..., ou atalho: downloads, documentos, area de trabalho, imagens.', { caminho: 'string' }, 'files'],
  ['ler_arquivo', 'Lê o CONTEÚDO de um arquivo do PC: texto, código, PDF, Word (.docx), Excel (.xlsx), PowerPoint (.pptx), LibreOffice, HTML, JSON, CSV… Use para "lê esse arquivo", "resume esse PDF", "o que tem no documento X". Se vier "more", chame de novo com inicio=next para continuar.', { caminho: 'string', inicio: 'number' }, 'files'],
  ['buscar_arquivo', 'Procura arquivos/pastas pelo nome (parte do nome) no PC. onde = pasta inicial (padrão: pasta pessoal).', { nome: 'string', onde: 'string' }, 'files'],
  ['escrever_arquivo', 'Cria ou sobrescreve um arquivo de texto no PC com o conteudo (anexar=true acrescenta no fim). Faz cópia .kobi-bak antes de sobrescrever.', { caminho: 'string', conteudo: 'string', anexar: 'boolean' }, 'files'],
  ['editar_arquivo', 'Altera um arquivo de texto existente trocando o trecho "procurar" por "trocar" (todas=true troca todas as ocorrências). Leia o arquivo antes para copiar o trecho exato.', { caminho: 'string', procurar: 'string', trocar: 'string', todas: 'boolean' }, 'files'],
  ['mover_arquivo', 'Move ou renomeia um arquivo/pasta do PC.', { origem: 'string', destino: 'string' }, 'files'],
  ['apagar_arquivo', 'Manda um arquivo/pasta para a LIXEIRA (dá para restaurar). Só use confirmar=true depois que o usuário pedir claramente para apagar.', { caminho: 'string', confirmar: 'boolean' }, 'files'],
  ['enviar_arquivo_discord', 'Envia um arquivo do PC pelo Discord (na conversa atual do Discord, ou na última usada). Máximo 25 MB. mensagem é um texto opcional.', { caminho: 'string', mensagem: 'string' }, 'files'],
  ['ler_whatsapp', 'Lê mensagens do WhatsApp do usuário (precisa do WhatsApp conectado em Conexões). Sem contato: mostra as conversas recentes e mensagens novas. Com contato: as últimas mensagens dessa conversa. Somente leitura.', { contato: 'string', quantidade: 'number' }, 'messages'],
  ['criar_pasta', 'Cria uma pasta nova. onde: area_de_trabalho (padrão), documentos ou downloads.', { nome: 'string', onde: 'string' }, 'organize'],
  ['fazer_no_pc', 'Só para tarefas de computador COMPLEXAS (programação, automações, editar vários arquivos) que nenhuma outra ferramenta resolve. Nunca use para criar pasta, abrir app ou organizar.', { pedido: 'string' }, 'claude'],
  ['rotina', 'Executa uma rotina salva pelo nome (ex.: modo estudo, bom dia, pausa).', { nome: 'string' }, 'routines'],
  ['criar_rotina', 'Cria (ou substitui) uma rotina com vários passos. passos = frases separadas por vírgula, cada uma começando com: abre X | coloca X no monitor 2 [na esquerda/direita] | minimiza X | minimiza tudo | traz X pra frente | conecta a VPN nome | toca X | diz texto | espera N segundos | timer de N minutos | volume N | pausa a música | resumo do dia.', { nome: 'string', passos: 'string' }, 'routines'],
  ['adicionar_na_rotina', 'Acrescenta passos no fim de uma rotina existente (mesmo formato de passos de criar_rotina).', { nome: 'string', passos: 'string' }, 'routines'],
  ['apagar_rotina', 'Apaga uma rotina pelo nome.', { nome: 'string' }, 'routines'],
  ['listar_rotinas', 'Lista as rotinas salvas.', {}, 'routines'],
  ['navegador', 'Faz uma tarefa DENTRO do Google Chrome do usuário (extensão Furana no Chrome): abrir sites, pesquisar, clicar, preencher campos simples, baixar um programa do site oficial. Use quando o usuário pedir para fazer algo "no navegador/no Chrome/no site". tarefa = o pedido completo em português.', { tarefa: 'string' }, 'web'],
  ['yt_dlp', 'Usa o repositório yt-dlp para baixar vídeos MP4, extrair áudio MP3/músicas offline, baixar playlists, extrair legendas/transcrição (para resumir vídeos do YouTube), consultar duração/info ou buscar vídeos no YouTube, Instagram Reels, TikTok, Twitch e +1000 sites. acao: video, audio, playlist, legenda, info ou buscar.', { acao: 'string', url: 'string', busca: 'string', qualidade: 'string', pasta: 'string' }, 'web'],
  ['diagram_design', 'Usa o repositório diagram-design (cathrynlavery/diagram-design) para criar diagramas editoriais em HTML+SVG autocontido (50+ tipos: arquitetura, fluxograma, ER/banco de dados, sequência, Gantt, linha do tempo, Sankey, organograma, mapa mental, Kanban, redesenho de Mermaid/Draw.io/Excalidraw/PlantUML). Primeiro chame com acao="guia" (tipo/pedido/codigoFonte); depois salve e valide com self_check.py usando acao="salvar" (nome, html, abrir=true).', { acao: 'string', tipo: 'string', pedido: 'string', codigoFonte: 'string', nome: 'string', html: 'string', abrir: 'boolean' }, 'organize'],
  ['humanizar_texto', 'Usa o repositório humanizer (blader/humanizer) para detectar sinais de texto artificial/robótico (cara de IA, clichês, travessões, AI slop) e carregar as regras completas para reescrever o texto de forma natural e humana mantendo todos os fatos.', { texto: 'string', tom: 'string', publico: 'string' }, 'organize'],
  ['superpowers', 'Usa o framework obra/superpowers (15 workflows de engenharia: brainstorming, writing-plans, executing-plans, systematic-debugging, test-driven-development, requesting-code-review, verification-before-completion, dispatching-parallel-agents, subagent-driven-development, using-git-worktrees). Use para planejar projetos, fazer brainstorming, debugar bugs passo a passo, aplicar TDD ou revisar código.', { tarefa: 'string', skill: 'string' }, 'claude'],
  ['mobile_mcp', 'Controla celulares/emuladores Android & iOS via mobile-mcp e ADB: listar dispositivos conectados, tirar print da tela do celular, listar/abrir apps, abrir URLs no telefone, tocar, digitar, apertar botões (home/voltar) e ler logs logcat. acao: dispositivos, screenshot, apps, abrir_url, abrir_app, tocar, digitar, tecla, logs.', { acao: 'string', dispositivo: 'string', argumento: 'string', x: 'number', y: 'number', texto: 'string' }, 'pc'],
  ['conselho', 'Convoca o Conselho multi-agente (mattakins/Council): executa conselheiros independentes em paralelo + síntese imparcial do Chairman para analisar decisões ou ideias. Use sempre que pedir "chame o conselho", "conselho" ou "/council".', { pedido: 'string', conselheiros: 'number', semChairman: 'boolean', salvar: 'boolean' }, 'web'],
  ['gerenciar_programa', `Instala ou desinstala programas, aplicativos e pacotes no computador ${process.platform === 'win32' ? 'Windows (winget, .exe, .msi, pip, npm)' : 'Linux (APT, Flatpak/Flathub, Snap, .deb, .AppImage, pip, npm)'} do usuário. acao: "instalar" ou "desinstalar". pacote = nome do programa (ex.: anydesk, discord, chrome, vlc, code, obs) ou caminho do instalador. sudoSenha = senha do sudo caso o usuário tenha informado. urlDeb = link direto do instalador opcional.`, { acao: 'string', pacote: 'string', gerenciador: 'string', sudoSenha: 'string', urlDeb: 'string' }, 'pc'],
  ['baixar_arquivo', 'Baixa QUALQUER arquivo, instalador (.exe, .msi, .deb, .AppImage, .zip, .tar.gz, .pdf, imagem, binário, script) de um link HTTP/HTTPS direto para o PC do usuário (padrão: pasta Downloads). Se ainda não tiver a URL direta, pesquise antes com pesquisar_web e chame baixar_arquivo em seguida.', { url: 'string', nome: 'string', destino: 'string' }, 'files'],
  ['rodar_comando', `Executa comandos de terminal (${process.platform === 'win32' ? 'PowerShell/CMD' : 'bash'}) no computador ${process.platform === 'win32' ? 'Windows' : 'Linux'} do usuário (instalações, desinstalações, downloads, scripts, manipulação de arquivos, git, curl). sudoSenha = senha do sudo quando o usuário informar.`, { comando: 'string', cwd: 'string', sudoSenha: 'string' }, 'pc'],
  ['resumo_do_dia', 'Resumo do dia: tarefas, lembretes, timers, hábitos e música.', {}, 'tasks'],
];
// manda só as ferramentas que fazem sentido para o pedido (prompt menor = resposta mais rápida e sem estourar o limite grátis)
const CORE_TOOLS = new Set(['musica', 'volume', 'youtube', 'verificar_pc', 'criar_timer', 'cancelar_timer', 'criar_lembrete', 'criar_alarme', 'cancelar_alarme', 'listar_pasta', 'ler_arquivo', 'buscar_arquivo', 'escrever_arquivo', 'editar_arquivo', 'mover_arquivo', 'apagar_arquivo', 'criar_pasta', 'gerenciar_programa', 'baixar_arquivo', 'rodar_comando', 'enviar_arquivo_discord', 'ler_whatsapp', 'criar_tarefa', 'listar', 'mostrar', 'concluir_tarefa', 'abrir', 'controle_pc', 'ver_tela', 'apps_abertos', 'focar_app', 'controlar_pc', 'ver_webcam', 'memorizar', 'pesquisar_web', 'estudar_web', 'yt_dlp', 'diagram_design', 'humanizar_texto', 'superpowers', 'mobile_mcp', 'conselho', 'resumo_do_dia', 'habito']);
function relevantTools(list, text) {
  if (!text) return list;
  const t = ' ' + norm(text) + ' ';
  return list.filter(([name, desc]) => {
    if (CORE_TOOLS.has(name)) return true;
    const words = name.split('_').concat(norm(desc).split(' ').filter((w) => w.length >= 5).slice(0, 12));
    return words.some((w) => w.length >= 4 && t.includes(' ' + w.slice(0, Math.max(4, w.length - 2))));
  });
}
function toolSchemas(perms, text) {
  return relevantTools(TOOLS.concat(features.TOOLS).filter((t) => perms[t[3]] !== false), text).map(([name, description, props]) => ({
    type: 'function', function: { name, description, parameters: { type: 'object', properties: Object.fromEntries(Object.entries(props).map(([k, ty]) => [k, { type: ty }])), required: [] } },
  })).concat(perms.mcp === false ? [] : mcpTools(text).map((x) => ({ type: 'function', function: { name: x.name, description: x.description, parameters: x.schema } })));
}
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
// resposta do volume da m\u00fasica (main.js volMusic): "Som do Spotify em 80% \ud83d\udd0a" (+ o de dentro do Spotify, quando foi junto)
const volMusicaTxt = (r, up) => (r.pc ? `Volume em ${r.v}% ${up ? '\ud83d\udd0a' : '\ud83d\udd09'}` : `Som do ${r.label} em ${r.v}%${r.spotify != null ? `, e dentro do Spotify em ${r.spotify}%` : ''} ${up ? '\ud83d\udd0a' : '\ud83d\udd09'}`);
const pad = (n) => String(n).padStart(2, '0');
const monLabel = (m) => ({ left: 'da esquerda', right: 'da direita' }[m] || String(m));
// "no monitor 2", "na outra tela", "na tela da direita" → qual monitor
function monitorOf(t) {
  const m = t.match(/\b(?:n[oa]|pr[oa]|para o|para a|pelo|pela) (?:monitor|tela)(?: (?:numero|n))? (\d|um|dois|tres|segund[oa]|secundari[oa]|terceir[oa]|outr[oa]|principal|da direita|da esquerda)\b/) || t.match(/\b(?:n[oa]|pr[oa]) (segund[oa]|outr[oa]|terceir[oa]) (?:monitor|tela)\b/);
  if (!m) return null; const w = m[1];
  return /^(2|dois|segund|secundari|outr)/.test(w) ? '2' : /^(3|tres|terceir)/.test(w) ? '3' : /direita/.test(w) ? 'right' : /esquerda/.test(w) ? 'left' : '1';
}
const MON_RE = /\s*\b(?:n[oa]|pr[oa]|para o|para a|pelo|pela) (?:(?:monitor|tela)(?: (?:numero|n))? (?:\d|um|dois|tres|segund[oa]|secundari[oa]|terceir[oa]|outr[oa]|principal|da direita|da esquerda)|(?:segund[oa]|outr[oa]|terceir[oa]) (?:monitor|tela))\b/;
const fmtBytes = (b) => b >= 1e9 ? (b / 1e9).toFixed(1).replace('.', ',') + ' GB' : b >= 1e6 ? Math.round(b / 1e6) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB';
const hm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
// alarme: "7", "07:30", "7h", "7h30", "6 e meia", "7 da manhã"
function alarmTimeOf(str) {
  const t = norm(str);
  if (!t) return null;
  let h = null, mi = 0, m = null;
  if ((m = t.match(/(?:^|\D)([01]?\d|2[0-3])\s*[:h]\s*([0-5]\d)/))) { h = Number(m[1]); mi = Number(m[2]); }
  else if ((m = t.match(/(?:^|\D)([01]?\d|2[0-3])\s*(?:e\s*meia|h(?:oras?|rs?)?|horas?|hrs?)\b/))) { h = Number(m[1]); if (/\be\s*meia\b/.test(t)) mi = 30; }
  else if ((m = t.match(/(?:^|\D)([01]?\d|2[0-3])\s+da\s+(?:manha|tarde|noite)\b/))) h = Number(m[1]);
  else if ((m = t.match(/\b(?:as|a|para|pra)\s+([01]?\d|2[0-3])(?:\s|$)/)) && !/\bminutos?\b/.test(t)) h = Number(m[1]);
  else if ((m = t.match(/^\s*([01]?\d|2[0-3])\s*$/))) h = Number(m[1]);
  if (h == null) return null;
  const per = (t.match(/\b(?:da\s+)?(manha|tarde|noite)\b/) || [])[1] || '';
  if ((per === 'tarde' || per === 'noite') && h < 12) h += 12;
  if (per === 'manha' && h === 12) h = 0;
  if (h > 23 || mi > 59) return null;
  return `${pad(h)}:${pad(mi)}`;
}
function alarmDaysOf(str) {
  const t = norm(str);
  if (!t) return [];
  if (/fim de semana|final de semana|fds|sabado e domingo/.test(t)) return [0, 6];
  if (/dias? uteis?|segunda a sexta|seg a sex|durante a semana/.test(t)) return [1, 2, 3, 4, 5];
  if (/todos os dias|todo dia|diariamente|diario/.test(t)) return [];
  const keys = [['dom', 0], ['seg', 1], ['ter', 2], ['qua', 3], ['qui', 4], ['sex', 5], ['sab', 6]];
  const out = [];
  for (const [k, d] of keys) if (new RegExp('\\b' + k).test(t)) out.push(d);
  return [...new Set(out)].sort();
}
function alarmLabelOf(str) {
  let s = String(str || '').normalize('NFC').trim();
  if (!s) return '';
  s = s.replace(/^.*?\b(alarme|despertador)\b\s*(?:(?:para|pra|de|com o nome|chamado|chamada)\b|:)?\s*/i, '');
  if (s === String(str || '').normalize('NFC').trim()) s = s.replace(/^.*?\b(?:me acorda|me acorde|acorda)\b\s*(?:(?:as|às|a|para|pra)\b)?\s*/i, '');
  s = s.replace(/\s*\b(?:as|às|a|para|pra)\s*\d{1,2}(?::\d{2}|h\d{0,2})?.*$/i, '');
  s = s.replace(/^\d{1,2}(?::\d{2}|h\d{0,2})?\s*/, '');
  s = s.replace(/\b(?:da manha|da tarde|da noite|de amanha|amanha|hoje)\b.*$/i, '');
  s = s.replace(/\b(?:de\s+)?(?:domingo|segunda|terca|terça|quarta|quinta|sexta|sabado|sábado)(?:\s*(?:a|ate|até)\s*(?:domingo|segunda|terca|terça|quarta|quinta|sexta|sabado|sábado))?\b.*$/i, '');
  s = s.replace(/\b(?:dias? uteis?|fim de semana|final de semana|todos os dias|todo dia|diariamente|diario)\b.*$/i, '');
  s = s.replace(/^(?:chamado|chamada|com o nome|de nome|do|da|dos|das|de|que|pra|para)\s+/i, '');
  s = s.replace(/\s+\b(?:as|às|a|para|pra|de|do|da)\s*$/i, '');
  if (/^\d{1,2}(?::\d{2})?$/.test(s)) return '';
  return s.replace(/[.,!?;:]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
}

function findStartMenuApp(name) {
  const roots = [path.join(process.env.ProgramData || 'C:\\ProgramData', 'Microsoft', 'Windows', 'Start Menu', 'Programs'), path.join(process.env.APPDATA || '', 'Microsoft', 'Windows', 'Start Menu', 'Programs')];
  const q = norm(name); let best = null, bestScore = 0;
  const walk = (dir, depth) => {
    if (depth > 3) return; let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p, depth + 1);
      else if (/\.(lnk|url)$/i.test(e.name)) {
        const n = norm(e.name.replace(/\.(lnk|url)$/i, '')); if (/uninstall|desinstal/.test(n)) continue;
        const score = n === q ? 100 : n.startsWith(q) ? 80 : n.includes(q) ? 60 : q.split(' ').every((w) => n.includes(w)) ? 40 : 0;
        if (score > bestScore || (score === bestScore && best && n.length < norm(path.basename(best)).length)) { best = p; bestScore = score; }
      }
    }
  };
  roots.forEach((r) => walk(r, 0));
  return bestScore ? best : null;
}
const KNOWN_SITES = { 'youtube music': 'https://music.youtube.com', 'youtube musica': 'https://music.youtube.com', youtube: 'https://www.youtube.com', gmail: 'https://mail.google.com', whatsapp: 'https://web.whatsapp.com', netflix: 'https://www.netflix.com', google: 'https://www.google.com', instagram: 'https://www.instagram.com', github: 'https://github.com', 'mercado livre': 'https://www.mercadolivre.com.br', chatgpt: 'https://chat.openai.com', twitter: 'https://x.com', x: 'https://x.com' };
// atalhos que o usuário ensinou ("painel da TV" = um site ou programa)
function learnedList() { try { return C.getState().settings.learned || []; } catch { return []; } }
function learnedFind(q) {
  q = norm(q).replace(/[.,!?;:]+/g, ' ').replace(/^(o|a|os|as|meu|minha) /, '').replace(/\s+/g, ' ').trim(); if (!q) return null;
  const L = learnedList();
  return L.find((x) => norm(x.name) === q) || L.find((x) => norm(x.name).length >= 3 && (q.includes(norm(x.name)) || (q.length >= 4 && norm(x.name).includes(q)))) || null;
}
// "Gravar voz" em Ensinar: guarda como o reconhecimento escreveu a pessoa falando o pedido (ex.: "abre o painel de te ver")
const hnorm = (s) => norm(s).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').replace(/^((ei|oi|o|e) )?(kobi|max|jarvis) /, '').trim();
function learnedHeard(text) {
  const t = hnorm(text); if (t.length < 3) return null;
  let best = null, bd = 99;
  for (const x of learnedList()) for (const h of x.heard || []) {
    const hh = hnorm(h); if (hh.length < 3) continue;
    const d = t === hh ? 0 : lev(t, hh), lim = hh.length <= 8 ? 1 : Math.floor(hh.length * 0.2);
    if (d <= lim && d < bd) { best = x; bd = d; }
  }
  return best;
}
function isUrl(t) { return /^(https?:\/\/|www\.)/i.test(t) || /^[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/.test(t); }
// site sem "http": IP/aparelho da casa abre em http; "www…" em https (sites comuns redirecionam sozinhos)
function openLearned(x) { const t = String(x.target).trim(); if (isUrl(t)) shell.openExternal(/^https?:/i.test(t) ? t : (/^www\./i.test(t) ? 'https://' : 'http://') + t); else shell.openPath(t); return 'Abrindo agora.'; } // frase fixa: a voz premium guarda o áudio e não gasta crédito de novo
/* ---- apelidos de música: "Natanzinho" = "Natanzinho Lima" ---- */
function lev(a, b) { const m = a.length, n = b.length; if (!m) return n; if (!n) return m; let p = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[n]; }
function musicAliases() {
  const S = C.getState(); const A = { ...(S.settings.musicAlias || {}) };
  // aproveita o que ele anotou na memória ("quando pedir Natanzinho é Natanzinho Lima")
  for (const m of S.memories || []) { const x = String(m.text).match(/quando (?:eu )?(?:pedir|falar|disser|mandar tocar)(?: por| pra tocar| para tocar)? ([^,]+?),? (?:e|é|eh|seria|significa|quer dizer|=)(?: o| a)? ([^,.]+)$/i); if (x && norm(x[2]).includes(norm(x[1])) && norm(x[2]) !== norm(x[1])) A[norm(x[1])] = A[norm(x[1])] || x[2].trim(); }
  return A;
}
// nomes de artistas/músicas que ele conhece de você (apelidos + memória) — para corrigir o que o reconhecimento de voz entendeu errado
function knownMusicNames() {
  const out = new Set(Object.values(musicAliases()));
  for (const m of C.getState().memories || []) { for (const x of String(m.text).matchAll(/\b([A-ZÀ-Ý][\wÀ-ÿ'&.]+(?: (?:[A-ZÀ-Ý][\wÀ-ÿ'&.]+|de|da|do|e)){0,3})/g)) { const s = x[1].replace(/ (de|da|do|e)$/, ''); if (s.split(' ').length >= 2 && !/^(Gosta|Mora|Trabalha|Música|Usuário|Curte|Ama|Adora|Prefere|Tem)\b/.test(s)) out.add(s); } }
  return [...out];
}
function expandMusic(q) {
  const n = norm(q).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); if (!n) return q;
  const A = musicAliases();
  if (A[n]) return A[n];
  for (const [k, v] of Object.entries(A)) { const kk = k.replace(/[^a-z0-9 ]/g, ''); if (kk && new RegExp('(^| )' + kk + '( |$)').test(n) && !n.includes(norm(v))) return n.replace(new RegExp('(^| )' + kk + '( |$)'), '$1' + v + '$2').trim(); }
  // parecido com um nome que ele já conhece ("latãozinho lindo" → "Natanzinho Lima")
  let best = null, bd = 9;
  for (const name of knownMusicNames()) { const nn = norm(name); if (nn.split(' ').length !== n.split(' ').length) continue; const d = lev(n, nn) / Math.max(n.length, nn.length); if (d < bd) { bd = d; best = name; } }
  if (best && bd > 0 && bd <= 0.4) return best;
  return q;
}
const KNOWN_APPS = process.platform === 'linux' ? {
  calculadora: 'gnome-calculator', calculator: 'gnome-calculator',
  'bloco de notas': 'gedit', notepad: 'gedit', editor: 'gedit',
  explorador: 'xdg-open .', arquivos: 'nautilus', files: 'nautilus',
  paint: 'gimp', configuracoes: 'gnome-control-center',
  'gerenciador de tarefas': 'gnome-system-monitor',
  terminal: 'x-terminal-emulator',
  navegador: 'xdg-open https://www.google.com', chrome: 'google-chrome',
  spotify: 'spotify', steam: 'steam', discord: 'discord', vscode: 'code', 'vs code': 'code',
  opencode: 'opencode', 'open code': 'opencode',
} : { calculadora: 'calc.exe', 'bloco de notas': 'notepad.exe', notepad: 'notepad.exe', explorador: 'explorer.exe', arquivos: 'explorer.exe', paint: 'mspaint.exe', configuracoes: 'ms-settings:', 'gerenciador de tarefas': 'taskmgr.exe', spotify: 'spotify:' };
let _linuxAppsCache = null; let _linuxAppsAt = 0;
function listLinuxDesktopApps() {
  if (_linuxAppsCache && Date.now() - _linuxAppsAt < 60000) return _linuxAppsCache;
  const dirs = [
    path.join(os.homedir(), '.local/share/applications'),
    '/usr/share/applications',
    '/usr/local/share/applications',
    '/var/lib/snapd/desktop/applications',
    '/var/lib/flatpak/exports/share/applications',
    path.join(os.homedir(), '.local/share/flatpak/exports/share/applications'),
  ];
  const seen = new Set(); const list = [];
  const walk = (d, depth) => {
    if (depth > 2 || !fs.existsSync(d)) return;
    let ents; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { walk(p, depth + 1); continue; }
      if (!e.name.endsWith('.desktop') || seen.has(e.name)) continue;
      seen.add(e.name);
      try {
        const raw = fs.readFileSync(p, 'utf8');
        if (/^NoDisplay=true$/m.test(raw) || /^Hidden=true$/m.test(raw)) continue;
        const sec = raw.split(/^\[Desktop Action /m)[0];
        const name = ((sec.match(/^Name(?:\[pt[^\]]*\])?=(.+)$/m) || sec.match(/^Name=(.+)$/m)) || [])[1] || '';
        const execLine = ((sec.match(/^Exec=(.+)$/m)) || [])[1] || '';
        if (!execLine) continue;
        const keywords = ((sec.match(/^Keywords=(.+)$/m)) || [])[1] || '';
        const stem = e.name.replace(/\.desktop$/i, '');
        list.push({ file: p, stem, name: name.trim(), exec: execLine.trim(), term: /^Terminal=true$/m.test(sec), keywords: keywords.trim(), nName: norm(name), nStem: norm(stem), nKey: norm(keywords) });
      } catch { /* ignora .desktop inválido */ }
    }
  };
  for (const d of dirs) walk(d, 0);
  _linuxAppsCache = list; _linuxAppsAt = Date.now();
  return list;
}
function findLinuxApp(query) {
  const q = norm(query); if (!q) return null;
  const qNoSpace = q.replace(/\s+/g, '');
  const apps = listLinuxDesktopApps();
  let best = null, bestScore = 0;
  for (const a of apps) {
    let sc = 0;
    const nShort = a.nStem.split('.').pop() || '';
    if (a.nName === q || a.nName.replace(/\s+/g, '') === qNoSpace || nShort === qNoSpace) sc = 100;
    else if (a.nName.startsWith(q + ' ')) sc = 90;
    else if (a.nName.startsWith(q)) sc = 75;
    else if (a.nName.includes(q) || a.nStem.includes(qNoSpace)) sc = 60;
    else if (a.nKey && a.nKey.includes(q)) sc = 35;
    if (sc > bestScore) { bestScore = sc; best = { type: 'desktop', ...a }; }
  }
  if (best) return best;
  const candidates = [query.trim(), qNoSpace, q.replace(/\s+/g, '-')].filter(Boolean);
  const pathDirs = String(process.env.PATH || '').split(path.delimiter).filter(Boolean).concat(['/usr/bin', '/usr/local/bin', '/snap/bin', path.join(os.homedir(), '.local/bin')]);
  for (const cand of [...new Set(candidates)]) {
    if (!/^[a-zA-Z0-9._-]+$/.test(cand)) continue;
    for (const dir of [...new Set(pathDirs)]) {
      const bin = path.join(dir, cand);
      try { fs.accessSync(bin, fs.constants.X_OK); return { type: 'bin', name: cand, bin }; } catch { /* */ }
    }
  }
  return null;
}
function launchLinuxExec(execLine, useTerm) {
  const { spawn } = require('child_process');
  const cleaned = String(execLine || '').replace(/%[fFuUdDnNickvm]/g, '').trim();
  if (!cleaned) return false;
  const parts = (cleaned.match(/(?:"[^"]*"|'[^']*'|\S+)/g) || []).map((s) => s.replace(/^["']|["']$/g, ''));
  if (!parts.length) return false;
  if (useTerm) {
    spawn('x-terminal-emulator', ['-e', ...parts], { detached: true, stdio: 'ignore' }).unref();
  } else {
    spawn(parts[0], parts.slice(1), { detached: true, stdio: 'ignore' }).unref();
  }
  return true;
}

const ORG_TYPES = [
  ['Imagens', /\.(png|jpe?g|gif|webp|bmp|svg|heic|ico|tiff?)$/i], ['Vídeos', /\.(mp4|mkv|mov|avi|wmv|webm)$/i], ['Músicas', /\.(mp3|wav|flac|m4a|ogg|aac)$/i],
  ['PDFs', /\.pdf$/i], ['Documentos', /\.(docx?|odt|rtf|txt|md)$/i], ['Planilhas', /\.(xlsx?|csv|ods)$/i], ['Apresentações', /\.(pptx?|odp)$/i],
  ['Compactados', /\.(zip|rar|7z|tar|gz)$/i], ['Instaladores', /\.(exe|msi)$/i],
];
function desktopDir() { try { return app.getPath('desktop'); } catch { return path.join(os.homedir(), 'Desktop'); } }
function organizePlan() {
  const dir = desktopDir(); const plan = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!e.isFile() || /\.(lnk|url|ini)$/i.test(e.name) || e.name.startsWith('.')) continue;
    if (/^(Furana|DeskWidgets)/i.test(e.name)) continue; // não mexe no próprio app
    const t = ORG_TYPES.find(([, re]) => re.test(e.name)); plan.push({ name: e.name, folder: t ? t[0] : 'Outros' });
  }
  return { dir, plan };
}

// rótulo + tempo estimado (segundos) de cada função, para mostrar no entalho
const WORK = { criar_pasta: ['📁', 'Criando pasta', 1], gerenciar_programa: ['📦', 'Instalando / removendo programa', 20], baixar_arquivo: ['⬇️', 'Baixando arquivo', 10], rodar_comando: ['💻', 'Executando comando', 8], organizar_area_de_trabalho: ['🗂️', 'Organizando', 4], pesquisar_web: ['🔎', 'Pesquisando', 6], criar_pdf: ['📄', 'Montando o PDF', 4], estudar_web: ['📚', 'Estudando na internet', 15], noticias: ['📰', 'Buscando notícias', 5], clima: ['🌤️', 'Vendo o clima', 3], cotacao: ['💱', 'Vendo cotação', 3], traduzir: ['🌐', 'Traduzindo', 3], procurar_arquivo: ['🔍', 'Procurando arquivos', 6], gerar_imagem: ['🎨', 'Desenhando', 40], fazer_no_pc: ['🤖', 'Chamando o Claude Code', 3], abrir: ['🚀', 'Abrindo', 2], status_pc: ['💻', 'Olhando o PC', 2], musica: ['🎵', 'Mexendo na música', 2], resumo_do_dia: ['📋', 'Montando seu resumo', 2], youtube: ['▶️', 'Abrindo o vídeo', 3], limpar_pc: ['🧹', 'Limpando o PC', 8], verificar_pc: ['🔍', 'Verificando o PC', 2] };
let toolLog = null; // ferramentas usadas no pedido atual
let cancelled = false;
const perfOn = () => { try { return !!C.getState().settings.perf; } catch { return false; } }; // Configurações → Modo desempenho // você tocou no ✕: o pedido atual não executa mais nada
async function runTool(name, a) {
  if (cancelled) return 'Cancelado pelo usuário.';
  if (toolLog) { try { toolLog.push({ name, a: JSON.parse(JSON.stringify(a || {})) }); } catch { /* */ } }
  const w = WORK[name] || ['⚙️', 'Trabalhando', 3];
  try { C && C.onWork && C.onWork({ icon: w[0], label: w[1], eta: w[2], at: Date.now() }); } catch { /* */ }
  try { return await runToolInner(name, a); } finally { try { C && C.onWork && C.onWork(null); } catch { /* */ } }
}
async function runToolInner(name, a) {
  const t0 = Date.now(); const out = await runToolCore(name, a);
  if (process.env.DW_TOOL_LOG) { try { fs.appendFileSync(process.env.DW_TOOL_LOG, `## ${new Date().toISOString().slice(11, 19)} ${Date.now() - t0}ms ${name} ${JSON.stringify(a)}\n${String(out).slice(0, 1200)}\n\n`); } catch { /* */ } }
  return out;
}
async function runToolCore(name, a) {
  if (process.env.DW_DRY_TOOLS && process.env.DW_DRY_TOOLS.split(',').includes(name)) return `[teste] ${name} ${JSON.stringify(a)} — feito.`;
  // no máximo 2 pesquisas por pedido (senão a IA fica procurando sem parar)
  if ((name === 'pesquisar_web' || name === 'estudar_web') && toolLog && toolLog.filter((x) => x.name === 'pesquisar_web' || x.name === 'estudar_web').length > (perfOn() ? 1 : 2)) return 'Já pesquisou o suficiente. Responda agora com o que encontrou (ou diga que não achou).';
  // segurança: apenas leitura de e-mails externos recebidos bloqueia ações destrutivas automáticas no mesmo turno;
  // pesquisas na web iniciadas a pedido do próprio usuário (ex.: achar link oficial e baixar/instalar) são permitidas!
  const UNTRUSTED = ['emails', 'ler_email'];
  const DANGEROUS = ['fazer_no_pc', 'energia', 'fechar_app', 'esvaziar_lixeira', 'limpar_pc', 'organizar_area_de_trabalho', 'whatsapp', 'salvar_contato'];
  if (mcp.isMcp(name)) { if (C.getState().settings.ai.perms.mcp === false) return 'As conexões MCP estão desativadas nas configurações do Furana.'; return await mcp.call(name, a); }
  if (toolLog && DANGEROUS.includes(name) && toolLog.some((x) => UNTRUSTED.includes(x.name) || mcp.isMcp(x.name))) return 'Bloqueado por segurança: você acabou de ler conteúdo da internet/e-mail neste pedido. Diga ao usuário o que pretendia fazer e peça para ele pedir essa ação de novo, direto.';
  if (toolLog && (name === 'estudar_web' || name === 'abrir') && a && a.url && toolLog.some((x) => UNTRUSTED.includes(x.name) || mcp.isMcp(x.name))) return 'Bloqueado por segurança: não abro endereços vindos de conteúdo de terceiros. Peça ao usuário para mandar o link.';
  const S = C.getState(); const perms = S.settings.ai.perms;
  const def = TOOLS.concat(features.TOOLS).find((t) => t[0] === name); if (def && perms[def[3]] === false) return 'Essa ação está desativada nas configurações do Furana.';
  a = a || {};
  if (features.TOOLS.some((t) => t[0] === name)) { try { const r = await features.run(name, a); return r == null ? 'Ferramenta desconhecida.' : r; } catch (e) { return 'Não consegui agora: ' + (e.message || e); } }
  switch (name) {
    case 'musica': {
      // quem está saindo som agora: se é o navegador/outro programa e não o Spotify, o \"próxima\" vai pela tecla de mídia
      const notSpotifyNow = async () => { try { const pl = C.volPlaying ? await C.volPlaying() : []; return !pl.some((x) => /^spotify$/i.test(x)) && pl.some((x) => !/^(kobi|electron)$/i.test(x)); } catch { return false; } };
      const ac = norm(a.acao);
      const map = { tocar: 'toggle', play: 'toggle', pausar: 'toggle', pause: 'toggle', proxima: 'next', anterior: 'prev', aumentar_volume: 'volup', diminuir_volume: 'voldown' };
      // YouTube (ou outro site/programa tocando que não é o Spotify): play/pausa/próxima direto no navegador pelo controle de mídia do Windows
      const ytLike = /youtube|navegador|chrome/.test(norm(a.fonte || ''));
      const m = C.music.get();
      const MACT = { tocar: 'play', play: 'play', pausar: 'pause', pause: 'pause', alternar: 'toggle', proxima: 'next', anterior: 'prev' };
      if (process.platform === 'win32' && C.mediaAct && MACT[ac] && (ytLike || ac === 'alternar' || ((ac === 'proxima' || ac === 'anterior' || ac === 'pausar' || ac === 'pause') && (!(m.ok && m.status === 4) || await notSpotifyNow())))) {
        const act = MACT[ac]; const r = String(await C.mediaAct('browser', act).catch(() => 'err'));
        if (r.startsWith('ok:')) return { play: 'Dando play no YouTube ▶', pause: 'Pausei o YouTube ⏸', next: 'Próxima ⏭', prev: 'Voltei ⏮' }[r.slice(3)] || 'Feito.';
        if (r === 'nonext') { const k = C.ytKey ? await C.ytKey(act).catch(() => false) : false; return k ? (act === 'next' ? 'Próxima ⏭' : 'Voltei ⏮') : 'Deixa a aba do YouTube na frente no navegador que eu pulo.'; }
        if (ytLike || ac === 'alternar') { if (C.desk && C.desk.tapKey) C.desk.tapKey({ play: 0xB3, pause: 0xB3, toggle: 0xB3, next: 0xB0, prev: 0xB1 }[act]); return 'Feito ⏯'; }
      }
      if ((ac === 'buscar' || a.busca) && a.busca) { const r = await C.musicPlay(expandMusic(a.busca)); return r; }
      if (C.duckPaused && C.duckPaused()) {
        if (ac === 'pausar' || ac === 'pause') { C.duckKeepPaused(); return 'Pausei ⏸'; }
        if (ac === 'tocar' || ac === 'play') { C.duckKeepPaused(); C.musicCmd('play'); return 'Dando play ▶'; }
      }
      if ((ac === 'tocar' || ac === 'play') && m.ok && m.status === 4) return 'A música já está tocando.';
      if ((ac === 'pausar' || ac === 'pause') && m.ok && m.status !== 4) return 'A música já está pausada.';
      if (!map[ac]) return 'Ação de música desconhecida.';
      if ((!m.ok || m.status !== 4) && (ac === 'tocar' || ac === 'play') && C.musicResume) { const r = await C.musicResume(); if (r) return r; }
      if (!m.ok && map[ac] === 'toggle') { shell.openExternal('spotify:'); return 'Abri o Spotify.'; }
      if (ac.includes('volume')) {
        const up = ac.startsWith('aument');
        // volume da MÚSICA = do programa que está tocando (Spotify…), nunca o do PC inteiro (main.js volMusic)
        if (C.volMusic) { const r = await C.volMusic({ rel: up ? 1 : -1, step: Number(a.quanto) || 0 }).catch(() => null); return r ? volMusicaTxt(r, up) : 'Não achei a música tocando agora.'; }
        if (C.volApp && m.ok) { const alvo = /spotify/i.test(String(m.app || '')) || !m.app ? 'spotify' : String(m.app); const r = await C.volApp(alvo, { rel: up ? 1 : -1, step: Number(a.quanto) || 0 }).catch(() => null); if (r) return `Som do ${r.label} em ${r.v}% ${up ? '🔊' : '🔉'}`; }
        const v = await C.volAdjust({ rel: up ? 1 : -1 }); return v < 0 ? 'Não consegui mexer no volume.' : up ? `Aumentei o volume para ${v}% 🔊` : `Abaixei o volume para ${v}% 🔉`;
      }
      C.musicCmd(map[ac]);
      const playing = m.ok && m.status === 4;
      return { proxima: 'Próxima música ⏭', anterior: 'Voltei para a música anterior ⏮', aumentar_volume: 'Aumentei o volume 🔊', diminuir_volume: 'Abaixei o volume 🔉', tocar: 'Dando play ▶', play: 'Dando play ▶', pausar: 'Pausei ⏸', pause: 'Pausei ⏸' }[ac] || (playing ? 'Pausei ⏸' : 'Dando play ▶');
    }
    case 'volume': {
      if (a.app && String(a.app).trim() && C.volApp) {
        const md0 = norm(a.mudar || a.direcao || ''); const nm = String(a.app).trim();
        const o = a.mutar ? { abs: 0 } : /mais|aument|sobe|alto|up|cima/.test(md0) ? { rel: 1, step: Number(a.quanto) || 0 } : /menos|abaix|diminu|baix|down/.test(md0) ? { rel: -1, step: Number(a.quanto) || 0 } : (a.porcentagem != null && a.porcentagem !== '' && !isNaN(Number(a.porcentagem))) ? { abs: Number(a.porcentagem) } : null;
        // "música" / "Spotify": o programa que está tocando agora (main.js volMusic) — nunca o volume do PC
        const musN = /^(?:(?:a|o|da|do) )?(?:musica|musicas|som da musica|spotify|player|playlist)$/.test(norm(nm));
        if (!o) return musN ? 'Quer que eu aumente ou abaixe a música?' : `Quer que eu aumente ou abaixe o som do ${nm}?`;
        if (musN && C.volMusic) { const r = await C.volMusic(o).catch(() => null); return r ? volMusicaTxt(r, r.v >= r.from) : 'Não achei a música tocando agora.'; }
        const r = await C.volApp(nm, o);
        if (!r) return `Não achei o ${nm} com som aberto agora. Ele precisa estar tocando alguma coisa.`;
        return `Som do ${r.label} em ${r.v}% ${r.v > r.from ? '🔊' : '🔉'}`;
      }
      if (a.mutar) { if (MAC.IS_MAC) await MAC.muteToggle(); else C.desk.tapKey(0xAD); return 'Som mutado/desmutado.'; }
      const md = norm(a.mudar || a.direcao || '');
      if (/mais|aument|sobe|alto|up|cima/.test(md)) { const v = await C.volAdjust({ rel: 1, step: Number(a.quanto) || 0 }); return `Volume em ${v}% 🔊`; }
      if (/menos|abaix|diminu|baix|down/.test(md)) { const v = await C.volAdjust({ rel: -1, step: Number(a.quanto) || 0 }); return `Volume em ${v}% 🔉`; }
      if (a.porcentagem == null || a.porcentagem === '' || isNaN(Number(a.porcentagem))) return 'Quer que eu aumente ou abaixe o volume?';
      const v = await C.volAdjust({ abs: Math.max(0, Math.min(100, Math.round(Number(a.porcentagem)))) });
      return `Volume em ${v}%.`;
    }
    case 'criar_tarefa': {
      if (!a.texto) return 'Faltou o texto da tarefa.';
      // a IA às vezes chama a ferramenta várias vezes seguidas com o mesmo pedido: não duplica
      { const k = norm(a.texto); const dup = (C.getState().tasks || []).find((x) => !x.done && norm(x.text) === k && Date.now() - (x.created || 0) < 120000); if (dup) return `Tarefa criada: "${dup.text}".`; }
      let due = null; if (a.quando && !isNaN(new Date(a.quando))) due = new Date(a.quando).toISOString();
      C.apply('task.add', { text: a.texto, due, dueTime: !!(a.quando && /T\d/.test(a.quando)), priority: Math.max(0, Math.min(3, Number(a.prioridade) || 0)) });
      return `Tarefa criada: "${a.texto}"${due ? ' para ' + new Date(due).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : ''}.`;
    }
    case 'criar_lembrete': {
      if (!a.texto) return 'Faltou o texto do lembrete.';
      let when = a.minutos ? new Date(Date.now() + Number(a.minutos) * 60000) : a.quando && !isNaN(new Date(a.quando)) ? new Date(a.quando) : null;
      if (!when) return 'Faltou dizer quando (minutos ou horário).';
      C.apply('reminder.add', { text: a.texto, when: when.toISOString(), alarm: !!a.alarme });
      const sameDay = when.toDateString() === new Date().toDateString();
      return `Combinado! Vou te lembrar de "${a.texto}" ${sameDay ? 'hoje' : when.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' })} às ${when.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} ⏰`;
    }
    case 'mostrar': {
      const w = norm(a.o_que); const v = w.startsWith('lembr') ? 'reminders' : w.startsWith('timer') ? 'timers' : w.startsWith('habit') ? 'habits' : 'tasks';
      if (v !== 'tasks') C.showView && C.showView(v); // tarefas: aparecem num cartão no entalho
      if (v === 'reminders') { const L = S.reminders.filter((r) => new Date(r.when) > new Date()); return L.length ? `Você tem ${L.length} lembrete(s). O próximo: "${L.sort((x, y) => new Date(x.when) - new Date(y.when))[0].text}".` : 'Você não tem lembretes. Diga "me lembra de… às…" para criar.'; }
      if (v === 'tasks') { const P = S.tasks.filter((x) => !x.done); listNow = P.slice(0, 12).map((x) => x.text + (x.due ? ' · ' + new Date(x.due).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) : '')); return P.length ? `Você tem ${P.length} tarefa${P.length > 1 ? 's' : ''} pendente${P.length > 1 ? 's' : ''}. Olha aqui:` : 'Nenhuma tarefa pendente! 🎉'; }
      return 'Aqui está.';
    }
    case 'cancelar_timer': {
      const T = (S.timers || []); if (!T.length) return 'Não tem nenhum timer ativo.';
      let L = a.todos ? T : a.nome ? T.filter((x) => norm(x.name).includes(norm(a.nome))) : [T[T.length - 1]];
      if (!L.length) L = [T[T.length - 1]];
      L.forEach((x) => C.apply('timer.remove', { id: x.id })); return L.length > 1 ? `Cancelei ${L.length} timers ⏱` : `Timer "${L[0].name}" cancelado ⏱`;
    }
    case 'criar_alarme': {
      const time = alarmTimeOf(a.hora || a.quando || '');
      if (!time) return 'Que horas o alarme deve tocar? Ex.: "me acorda às 7".';
      const days = alarmDaysOf(a.dias || '');
      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(a.data || '').trim()) ? String(a.data).trim() : '';
      const label = String(a.rotulo || a.texto || '').trim().slice(0, 60) || 'Alarme';
      const S0 = C.getState(); const dup = (S0.alarms || []).find((x) => x.time === time && norm(x.label) === norm(label) && !x.date === !date);
      if (dup) return `Já existe um alarme às ${time} (${dup.label}).`;
      C.apply('alarm.add', { label, time, days, date });
      const DN = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
      const d = date ? ' só no dia ' + new Date(date + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : days.length ? ' nos dias ' + days.map((x) => DN[x]).join(', ') : ' todos os dias';
      return `Alarme criado para ${time}${d}. Quando tocar, ele aparece no entalho com som. ⏰`;
    }
    case 'cancelar_alarme': {
      const L = (C.getState().alarms || []).slice();
      if (!L.length) return 'Você ainda não tem alarmes criados.';
      const time = alarmTimeOf(a.hora || a.quando || '');
      const q = norm(a.rotulo || a.texto || '');
      let hit = time ? L.filter((x) => x.time === time) : [];
      if (!hit.length && q) hit = L.filter((x) => norm(x.label).includes(q));
      if (!hit.length) hit = [L[0]];
      hit.forEach((x) => C.apply('alarm.remove', { id: x.id }));
      return hit.length > 1 ? `Cancelei ${hit.length} alarmes. ⏰` : `Alarme das ${hit[0].time} (${hit[0].label}) cancelado.`;
    }
    case 'criar_timer': {
      if (a.cronometro) { C.apply('timer.add', { name: a.nome || 'Cronômetro', stopwatch: true }); cardNow = { type: 'timer', name: a.nome || 'Cronômetro', stopwatch: true, startAt: Date.now() }; return 'Cronômetro iniciado.'; }
      const m = Number(a.minutos) || 5; cardNow = { type: 'timer', name: a.nome || '', total: m * 60000, endAt: Date.now() + m * 60000 }; C.apply('timer.add', { name: a.nome || (m < 1 ? Math.round(m * 60) + ' s' : (Math.round(m * 10) / 10) + ' min'), minutes: m });
      return `Timer "${a.nome || m + ' min'}" de ${m} minutos iniciado.`;
    }
    case 'listar': {
      const w = norm(a.o_que);
      if (w.startsWith('alarm') || w.startsWith('despert')) { const L = (S.alarms || []).slice().sort((x, y) => String(x.time).localeCompare(String(y.time))); return L.length ? L.map((x) => `- ${x.time} · ${x.label}${x.enabled ? '' : ' (desligado)'}`).join('\n') : 'Nenhum alarme.'; }
      if (w.startsWith('lembr')) { const L = S.reminders.filter((r) => new Date(r.when) > new Date()).sort((x, y) => new Date(x.when) - new Date(y.when)).slice(0, 8); return L.length ? L.map((r) => `- ${r.text} (${new Date(r.when).toLocaleString('pt-BR', { weekday: 'short', hour: '2-digit', minute: '2-digit' })})`).join('\n') : 'Nenhum lembrete futuro.'; }
      if (w.startsWith('timer')) return S.timers.length ? S.timers.map((t) => `- ${t.name} (${t.type === 'timer' ? (t.done ? 'terminou' : 'termina ' + hm(new Date(t.endAt))) : 'cronômetro'})`).join('\n') : 'Nenhum timer.';
      if (w.startsWith('habit')) return S.habits.map((h) => `- ${h.name}: ${(h.log || {})[todayKey()] || 0}/${h.goal}`).join('\n');
      const L = S.tasks.filter((t) => !t.done).slice(0, 12); return L.length ? L.map((t) => `- ${t.text}${t.due ? ' (' + new Date(t.due).toLocaleDateString('pt-BR') + ')' : ''}`).join('\n') : 'Nenhuma tarefa pendente.';
    }
    case 'concluir_tarefa': {
      const q = norm(a.texto); const t = S.tasks.filter((x) => !x.done).find((x) => norm(x.text).includes(q) || q.includes(norm(x.text)));
      if (!t) return 'Não achei essa tarefa.'; C.apply('task.toggle', { id: t.id }); return `Concluí: "${t.text}" ✅`;
    }
    case 'habito': {
      const q = norm(a.nome); const h = S.habits.find((x) => norm(x.name).startsWith(q.slice(0, 3)) || norm(x.id) === q) || S.habits[0];
      if (!h) return 'Nenhum hábito encontrado.'; C.apply('habit.inc', { id: h.id, delta: Number(a.quantidade) || 1 });
      const n = ((C.getState().habits.find((x) => x.id === h.id).log || {})[todayKey()] || 0); return `${h.name}: ${n}/${h.goal} hoje.`;
    }
    case 'abrir': {
      if (a.url) { let u = String(a.url); if (!/^https?:\/\//i.test(u)) u = 'https://' + u; if (a.monitor && C.openOnMonitor) { const r = await C.openOnMonitor(u, a.monitor); return r === 'sem-monitor' ? 'Só achei um monitor ligado, então abri aqui mesmo.' : r === 'ok' ? 'Abri no monitor ' + monLabel(a.monitor) + '.' : 'Abri, mas não consegui levar para o monitor ' + monLabel(a.monitor) + '.'; } shell.openExternal(u); return 'Abri ' + u; }
      if (a.monitor && C.openOnMonitor && KNOWN_SITES[norm(a.app)]) { const r = await C.openOnMonitor(KNOWN_SITES[norm(a.app)], a.monitor); return r === 'sem-monitor' ? 'Só achei um monitor ligado, então abri aqui mesmo.' : r === 'ok' ? `Abri ${a.app} no monitor ${monLabel(a.monitor)}.` : `Abri ${a.app}, mas não consegui levar para o monitor ${monLabel(a.monitor)}.`; }
      const q = norm(a.app); if (!q) return 'Qual app?';
      { const L = learnedFind(q); if (L) return openLearned(L); }
      if (/^(youtube|you tube)$/.test(q)) { if (a.monitor && C.openOnMonitor) { const r = await C.openOnMonitor('https://www.youtube.com', a.monitor); return r === 'sem-monitor' ? 'Só achei um monitor, então abri o YouTube aqui.' : r === 'ok' ? 'Abri o YouTube no monitor ' + monLabel(a.monitor) + '.' : 'Abri o YouTube, mas não consegui levar para o monitor ' + monLabel(a.monitor) + '.'; } shell.openExternal('https://www.youtube.com'); return 'Abri o YouTube.'; }
      if (KNOWN_SITES[q]) { shell.openExternal(KNOWN_SITES[q]); return 'Abri ' + a.app + '.'; }
      // "abre o site da receita federal": é um site, não um programa. Vai direto para o primeiro resultado da busca (funciona sem IA)
      { const m = /^(o |a )?(site|pagina|portal)( (do|da|de|dos|das|oficial))? (.+)$/.exec(q); if (m && m[5].trim().length >= 2) { const s = m[5].trim(); shell.openExternal('https://duckduckgo.com/?q=' + encodeURIComponent('!ducky ' + s)); return 'Abri o site ' + (/^(do|da|de|dos|das)$/.test(m[4] || '') ? m[4] + ' ' : 'de ') + s + '.'; } }
      if (MAC.IS_MAC) { const nm = await MAC.openApp(q); return nm ? 'Abri ' + nm + '.' : `Não encontrei o app "${a.app}" em Aplicativos.`; }
      if (process.platform === 'linux') {
        try { const OA = require('./openapps'); const run = await OA.find(q); if (run) { const fr = await OA.focus(q); if (fr.ok) return `${run.name} já estava aberto — trouxe para frente.`; } } catch { /* segue */ }
        try {
          const dirs = [path.join(os.homedir(), 'Downloads'), path.join(os.homedir(), 'Applications'), path.join(os.homedir(), '.local/bin'), path.join(os.homedir(), 'Área de trabalho'), path.join(os.homedir(), 'Desktop')];
          for (const d of dirs) { let fl = []; try { fl = fs.readdirSync(d); } catch { continue; } const f = fl.find((x) => /\.appimage$/i.test(x) && norm(x).includes(q)); if (f) { const fp = path.join(d, f); try { fs.chmodSync(fp, 0o755); } catch { /* */ } spawn(fp, ['--no-sandbox'], { detached: true, stdio: 'ignore' }).unref(); return 'Abri ' + f.replace(/\.AppImage$/i, '') + '.'; } }
        } catch { /* segue */ }
        const hit = findLinuxApp(q);
        if (hit) {
          if (hit.type === 'desktop' && launchLinuxExec(hit.exec, hit.term)) return 'Abri ' + (hit.name || a.app) + '.';
          if (hit.type === 'bin') { spawn(hit.bin, [], { detached: true, stdio: 'ignore' }).unref(); return 'Abri ' + (hit.name || a.app) + '.'; }
        }
        if (KNOWN_APPS[q]) {
          const k = KNOWN_APPS[q]; const parts = k.split(' ');
          try {
            const p = spawn(parts[0], parts.slice(1), { detached: true, stdio: 'ignore' });
            let failed = false; p.on('error', () => { failed = true; });
            await new Promise((r) => setTimeout(r, 120));
            if (!failed) { p.unref(); return 'Abri ' + a.app + '.'; }
          } catch { /* tenta alternativa */ }
        }
        return `Não encontrei o app "${a.app}" instalado neste PC.`;
      }
      if (KNOWN_APPS[q]) { const k = KNOWN_APPS[q]; if (k.includes(':')) shell.openExternal(k); else spawn(k, [], { detached: true, stdio: 'ignore' }).unref(); return 'Abri ' + a.app + '.'; }
      const lnk = findStartMenuApp(q); if (lnk) { shell.openPath(lnk); return 'Abri ' + path.basename(lnk).replace(/\.(lnk|url)$/i, '') + '.'; }
      return `Não encontrei o app "${a.app}" no menu Iniciar.`;
    }
    case 'youtube': {
      const q = String(a.busca || '').trim();
      const go = async (u) => { if (a.monitor && C.openOnMonitor) { const r = await C.openOnMonitor(u, a.monitor); return r === 'sem-monitor' ? ' (só achei um monitor, abri aqui)' : r === 'ok' ? ' no monitor ' + monLabel(a.monitor) : ' (abri, mas não consegui levar para o monitor ' + monLabel(a.monitor) + ')'; } shell.openExternal(u); return ''; };
      if (!q) { const w = await go('https://www.youtube.com'); return 'Abri o YouTube' + w + '.'; }
      const sUrl = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q);
      if (a.pesquisar) { const w = await go(sUrl); return `Pesquisei "${q}" no YouTube${w}.`; }
      try {
        const r = await fetch(sUrl + '&hl=pt-BR&gl=BR', { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', 'Accept-Language': 'pt-BR,pt;q=0.9' }, signal: AbortSignal.timeout(8000) });
        const h = await r.text(); const i = h.indexOf('"videoRenderer":{"videoId":"');
        const id = i >= 0 ? h.slice(i + 28, i + 39) : ((h.match(/"videoId":"([\w-]{11})"/) || [])[1]);
        if (id && /^[\w-]{11}$/.test(id)) {
          let title = ''; if (i >= 0) { const m = h.slice(i, i + 4000).match(/"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/); if (m) { try { title = JSON.parse('"' + m[1] + '"'); } catch { title = m[1]; } } }
          const w = await go('https://www.youtube.com/watch?v=' + id);
          return `Coloquei${title ? ' "' + title + '"' : ' o vídeo'} no YouTube${w} ▶️`;
        }
      } catch { /* sem internet ou YouTube mudou: abre a busca */ }
      { const w = await go(sUrl); return `Abri a busca de "${q}" no YouTube${w}.`; }
    }
    case 'ensinar_atalho': {
      const nome = String(a.nome || '').trim(), alvo = String(a.alvo || '').trim().replace(/^"|"$/g, '');
      if (!nome || !alvo) return 'Me diga o nome e o que abrir (um site ou um programa).';
      if (!isUrl(alvo) && !fs.existsSync(alvo)) return `Não achei "${alvo}" no PC. Você pode me ensinar em Configurações → Ensinar o ${C.getState().settings.notchName || 'Furana'}, escolhendo o programa.`;
      const L = learnedList().filter((x) => norm(x.name) !== norm(nome)).concat([{ id: Date.now().toString(36), name: nome, target: alvo }]);
      C.apply('settings', { learned: L }); return `Aprendi! Quando você pedir "abre ${nome}", eu abro.`;
    }
    case 'criar_pdf': {
      const titulo = String(a.titulo || 'Documento').trim(); const txt = String(a.conteudo || '').trim();
      if (!txt) return 'Me diga o que colocar no PDF.'; if (!C.makePdf) return 'Não consigo criar PDF neste modo.';
      const e = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const inl = (s) => e(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
      let body = '', list = false;
      for (const raw of txt.split(/\r?\n/)) {
        const l = raw.trim(); const li = l.match(/^(?:[•\-*]|\d+[.)])\s+(.+)/);
        if (li) { if (!list) { body += '<ul>'; list = true; } body += `<li>${inl(li[1])}</li>`; continue; }
        if (list) { body += '</ul>'; list = false; }
        if (!l) continue;
        if (/^##\s+/.test(l)) body += `<h3>${inl(l.replace(/^##\s+/, ''))}</h3>`; else if (/^#\s+/.test(l)) body += `<h2>${inl(l.replace(/^#\s+/, ''))}</h2>`; else body += `<p>${inl(l)}</p>`;
      }
      if (list) body += '</ul>';
      const S0 = C.getState(); const acc = (S0.settings.notchCfg && S0.settings.notchCfg.accent) || '#A855F7';
      const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
        body { font-family: "Segoe UI", Arial, sans-serif; color: #1d1f24; font-size: 12.5pt; line-height: 1.55; margin: 0; }
        header { border-bottom: 3px solid ${acc}; padding-bottom: 10px; margin-bottom: 18px; } header small { color: #888; font-size: 9.5pt; }
        h1 { font-size: 24pt; margin: 0 0 4px; } h2 { font-size: 16pt; margin: 22px 0 6px; } h3 { font-size: 13pt; margin: 16px 0 4px; color: #444; }
        p { margin: 0 0 9px; } ul { margin: 4px 0 12px 18px; padding: 0; } li { margin: 3px 0; } b { color: #000; }
        footer { margin-top: 28px; color: #aaa; font-size: 9pt; text-align: right; }
      </style></head><body><header><h1>${e(titulo)}</h1><small>Feito pelo ${e(S0.settings.notchName || 'Furana')} · ${new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })}</small></header>${body}<footer>Furana</footer></body></html>`;
      const f = await C.makePdf(titulo, html, true);
      return f ? `Pronto! Criei o PDF "${titulo}" e abri para você. Está em Documentos → Furana.` : 'Não consegui criar o PDF agora.';
    }
    case 'apelido_musica': {
      const ap = String(a.apelido || '').trim(), nm = String(a.nome || '').trim(); if (!ap || !nm) return 'Me diga o apelido e o nome certo.';
      C.apply('settings', { musicAlias: { [norm(ap).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()]: nm } });
      return `Combinado! Quando você pedir "${ap}", eu toco ${nm} 🎵`;
    }
    case 'verificar_pc': { if (C.pcScanOpen) C.pcScanOpen(); return 'Abri a verificação do PC 🔍 Já estou olhando tudo.'; }
    case 'limpar_pc': {
      if (!C.pcClean) return 'Não consigo limpar neste sistema.';
      const r = await C.pcClean({ dryRun: !a.confirmar });
      if (!a.confirmar) return r.bytes > 0 ? `Achei ${fmtBytes(r.bytes)} de arquivos temporários (${r.files} arquivos). Posso limpar? Peça confirmação ao usuário.` : 'Não tem quase nada de arquivo temporário para limpar. Seu PC já está limpinho!';
      return r.bytes > 0 ? `Limpei ${fmtBytes(r.bytes)} de arquivos temporários 🧹${r.skipped ? ' (alguns estavam em uso e ficaram)' : ''}.` : 'Já estava limpinho, não tinha nada para apagar.';
    }
    case 'status_pc': { const s = await C.sysInfo(); cardNow = { type: 'pc', cpu: s.cpu, mem: s.mem, memUsed: s.memUsed, memTotal: s.memTotal, diskFree: s.diskFree, battery: s.battery || '', uptime: s.uptime }; return `CPU ${s.cpu}% · Memória ${s.mem}% (${s.memUsed} de ${s.memTotal} GB) · Disco C: ${s.diskFree} GB livres${s.battery ? ' · Bateria ' + s.battery : ''} · Ligado há ${s.uptime}`; }
    case 'controle_pc': {
      const ac = norm(a.acao);
      if (MAC.IS_MAC) {
        if (ac.startsWith('bloq')) { MAC.lock(); return 'Tela bloqueada.'; }
        if (ac.startsWith('capt')) { spawn('screencapture', ['-iU'], { detached: true, stdio: 'ignore' }).unref(); return 'Abri a captura de tela.'; }
        if (ac.startsWith('area')) { C.bringFront(); return 'Mostrando a mesa.'; }
        if (ac.startsWith('brilho')) return 'No Mac, ajuste o brilho pelas teclas F1/F2.';
      }
      if (process.platform === 'linux') {
        if (ac.startsWith('bloq')) { require('./linux').lock(); return 'Tela bloqueada.'; }
        if (ac.startsWith('capt')) {
          if (C.opencomputer) { const cap = await C.opencomputer.capturePrimaryScreen(null); return cap && cap.ok ? 'Capturei a tela agora.' : 'Não consegui capturar a tela.'; }
          return 'Captura indisponível.';
        }
        if (ac.startsWith('area')) { C.bringFront(); return 'Mostrando a área de trabalho.'; }
        return 'Ação desconhecida.';
      }
      if (ac.startsWith('bloq')) { spawn('rundll32.exe', ['user32.dll,LockWorkStation'], { detached: true, stdio: 'ignore' }).unref(); return 'PC bloqueado.'; }
      if (ac.startsWith('capt')) { shell.openExternal('ms-screenclip:'); return 'Abri a captura de tela.'; }
      if (ac.startsWith('area')) { C.bringFront(); return 'Mostrando a área de trabalho.'; }
      if (ac.startsWith('brilho')) {
        const v = Math.max(0, Math.min(100, Math.round(Number(a.valor) || 50)));
        return await new Promise((res) => execFile('powershell.exe', ['-NoProfile', '-Command', `(Get-WmiObject -Namespace root/WMI -Class WmiMonitorBrightnessMethods).WmiSetBrightness(1,${v})`], { windowsHide: true }, (e) => res(e ? 'Seu monitor não permite ajustar o brilho pelo Windows (só notebooks costumam permitir).' : `Brilho em ${v}%.`)));
      }
      return 'Ação desconhecida.';
    }
    case 'apps_abertos': {
      try { return 'Apps abertos agora:\n' + await require('./openapps').summary(); } catch (e) { return 'Não consegui listar os apps abertos: ' + (e.message || e); }
    }
    case 'focar_app': {
      try {
        const OA = require('./openapps'); const r = await OA.focus(a.app || a.nome || '');
        if (!r.ok) return r.error || 'Não consegui trazer o app para frente.';
        await new Promise((res) => setTimeout(res, 1500));
        return `Trouxe ${r.app.name} para frente (${r.via}).`;
      } catch (e) { return 'Erro ao focar o app: ' + (e.message || e); }
    }
    case 'ver_tela': {
      if (!C.opencomputer) return 'Módulo OpenComputer indisponível.';
      if (a.app) { try { const r0 = await require('./openapps').focus(a.app); if (r0.ok) await new Promise((res) => setTimeout(res, 1800)); } catch { /* segue */ } }
      const r = await C.opencomputer.analyzeScreen(a.pergunta || 'Descreva o que está aparecendo na minha tela agora em detalhes úteis.');
      return r && r.ok ? r.text : (r && r.error) || 'Não consegui analisar a tela agora.';
    }
    case 'controlar_pc': {
      if (!C.opencomputer) return 'Módulo OpenComputer indisponível.';
      const r = await C.opencomputer.runTask(a.pedido || 'Verifique a tela e execute o pedido.');
      return (r && r.text) || 'Não consegui concluir o controle da tela.';
    }
    case 'ver_webcam': {
      if (!C.jasevision) return 'Módulo Jase Vision AI indisponível.';
      const r = await C.jasevision.captureAndAnalyze(a.pergunta || 'Descreva o que você vê na webcam agora em português.');
      return r && r.ok ? r.text : (r && r.error) || 'Não consegui acessar a webcam.';
    }
    case 'organizar_area_de_trabalho': {
      const logF = path.join(app.getPath('userData'), 'organize-undo.json');
      if (a.desfazer) {
        let log = []; try { log = JSON.parse(fs.readFileSync(logF, 'utf8')); } catch { return 'Não há organização para desfazer.'; }
        let n = 0; for (const m of log) { try { if (fs.existsSync(m.to) && !fs.existsSync(m.from)) { fs.renameSync(m.to, m.from); n++; } } catch { /* */ } }
        fs.unlinkSync(logF); return `Desfeito: ${n} arquivo(s) voltaram para a Área de Trabalho.`;
      }
      const { dir, plan } = organizePlan(); if (!plan.length) return 'A Área de Trabalho já está organizada — nenhum arquivo solto.';
      const by = {}; plan.forEach((p) => { by[p.folder] = (by[p.folder] || 0) + 1; });
      const resumo = Object.entries(by).map(([f, n]) => `${n} → ${f}`).join(', ');
      if (!a.confirmar) return `Plano: mover ${plan.length} arquivo(s) para "Área de Trabalho/Furana Organizado": ${resumo}. Atalhos e pastas não são mexidos. Peça confirmação ao usuário.`;
      const base = path.join(dir, 'Furana Organizado'); const log = [];
      for (const p of plan) {
        const fd = path.join(base, p.folder); fs.mkdirSync(fd, { recursive: true });
        let to = path.join(fd, p.name); let i = 1; while (fs.existsSync(to)) { const ext = path.extname(p.name); to = path.join(fd, `${path.basename(p.name, ext)} (${i++})${ext}`); }
        try { fs.renameSync(path.join(dir, p.name), to); log.push({ from: path.join(dir, p.name), to }); } catch { /* arquivo em uso */ }
      }
      fs.writeFileSync(logF, JSON.stringify(log)); return `Pronto! Organizei ${log.length} arquivo(s): ${resumo}. Se quiser, posso desfazer.`;
    }
    case 'estudar_web': {
      const q = String(a.pergunta || a.consulta || '').trim(); let urls = [];
      if (a.url) urls = [/^https?:/i.test(a.url) ? a.url : 'https://' + a.url];
      else {
        if (!q) return 'O que você quer que eu estude?';
        if (C.webSearch) { const res = await C.webSearch(q, 8); for (const r of res) { try { const u = r.url; if (!/youtube\.com|facebook\.com|instagram\.com|tiktok\.com/.test(u) && !urls.some((x) => new URL(x).hostname === new URL(u).hostname)) urls.push(u); } catch { /* */ } } }
        if (!urls.length) try {
          const r = await fetch('https://html.duckduckgo.com/html/?q=' + encodeURIComponent(q) + '&kl=br-pt', { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' }, signal: AbortSignal.timeout(9000) });
          const h = await r.text(); const re = /class="result__a"[^>]*href="([^"]+)"/g; let m;
          while ((m = re.exec(h)) && urls.length < 6) {
            let u = m[1].replace(/&amp;/g, '&'); const g = u.match(/[?&]uddg=([^&]+)/); if (g) u = decodeURIComponent(g[1]); if (u.startsWith('//')) u = 'https:' + u;
            if (/^https?:\/\//.test(u) && !/duckduckgo\.com\/y\.js|youtube\.com|facebook\.com|instagram\.com|tiktok\.com/.test(u) && !urls.some((x) => new URL(x).hostname === new URL(u).hostname)) urls.push(u);
          }
        } catch { /* */ }
        if (!urls.length) return 'Não consegui pesquisar agora (sem internet ou a busca bloqueou).';
        urls = urls.slice(0, 3);
      }
      if (!C.readPage) return 'Não consigo ler sites neste modo.';
      let n = 0; const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
      const pages = await Promise.all(urls.map(async (u) => { const p = await C.readPage(u); n++; try { C.onWork && C.onWork({ icon: '📚', label: `Li ${n} de ${urls.length} sites`, eta: 4, at: Date.now() }); } catch { /* */ } return p ? { ...p, host: host(p.url || u) } : null; }));
      const ok = pages.filter(Boolean); if (!ok.length) return 'Não consegui abrir os sites agora.';
      ok.forEach((p) => researchNow.push({ title: String(p.title || p.host).slice(0, 80), host: p.host, url: p.url }));
      const per = Math.floor(9000 / ok.length);
      const extraLinks = ok.flatMap((p) => (p.links || []).slice(0, 6).map((l) => `  • ${l.text}: ${l.url}`)).slice(0, 12);
      return `Li ${ok.length} site(s) rapidamente sobre "${q || urls[0]}". Use o conteúdo e os links reais abaixo para responder em português de forma clara, trazendo sempre os links completos desejados (https://...) no chat:\n\n` + ok.map((p, i) => `[${i + 1}] ${p.title} — ${p.url}\n${p.text.slice(0, per)}`).join('\n\n') + (extraLinks.length ? `\n\nLinks diretos encontrados nas páginas:\n${extraLinks.join('\n')}` : '');
    }
    case 'pesquisar_web': {
      const q = String(a.consulta || '').trim(); if (!q) return 'O que pesquisar?';
      const wantLink = /\b(demo|download|baixar|link|site|oficial|steam|itch|epic|gog|github|pagina|loja|jogo|game|apk|onde|comprar|preco|instalador)\b/i.test(norm(q));
      if (C.webSearch) {
        const res = await C.webSearch(q, 8);
        res.slice(0, 5).forEach((r) => { try { researchNow.push({ title: String(r.title).slice(0, 80), host: new URL(r.url).hostname.replace(/^www\./, ''), url: r.url }); } catch { /* */ } });
        if (res.length) {
          let deep = '';
          if (wantLink && C.readPage) {
            const topPages = await Promise.all(res.slice(0, 2).map((r) => C.readPage(r.url, 3500).catch(() => null)));
            const hitLinks = [];
            for (const p of topPages) {
              if (!p || !Array.isArray(p.links)) continue;
              for (const l of p.links) {
                if (/demo|download|baixar|steam|itch\.io|epicgames|gog\.com|github\.com\/|play|store|jogo|game/i.test(l.url + ' ' + l.text) && !hitLinks.some((x) => x.url === l.url)) {
                  hitLinks.push(l);
                  if (hitLinks.length <= 6) try { researchNow.push({ title: String(l.text || l.url).slice(0, 80), host: new URL(l.url).hostname.replace(/^www\./, ''), url: l.url }); } catch { /* */ }
                }
                if (hitLinks.length >= 6) break;
              }
            }
            if (hitLinks.length) deep = '\n\nLinks diretos encontrados nas páginas:\n' + hitLinks.map((l) => `- ${l.text}: ${l.url}`).join('\n');
          }
          return `Resultados para "${q}":\n` + res.map((r) => `- ${r.title} | ${r.url}${r.snippet ? ' — ' + r.snippet : ''}`).join('\n') + deep;
        }
      }
      try {
        const r = await fetch('https://html.duckduckgo.com/html/?q=' + encodeURIComponent(q), { headers: { 'User-Agent': 'Mozilla/5.0 Furana' }, signal: AbortSignal.timeout(8000) });
        const h = await r.text(); const out = [];
        const re = /<a[^>]+class="result__a"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<a[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g; let m;
        const strip = (s) => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();
        const decUrl = (u) => { try { const full = u.startsWith('//') ? 'https:' + u : u; const p = new URL(full, 'https://duckduckgo.com'); return p.searchParams.get('uddg') || full; } catch { return u; } };
        while ((m = re.exec(h)) && out.length < 5) {
          const u = decUrl(strip(m[1])); const title = strip(m[2]); const snip = strip(m[3]);
          if (u && /^https?:\/\//i.test(u)) { try { researchNow.push({ title: title.slice(0, 80), host: new URL(u).hostname.replace(/^www\./, ''), url: u }); } catch { /* */ } }
          out.push(`- ${title}${u ? ' (' + u + ')' : ''}: ${snip}`);
        }
        return out.length ? `Resultados para "${q}":\n${out.join('\n')}` : 'Não encontrei resultados.';
      } catch { return 'Sem internet para pesquisar agora.'; }
    }
    case 'fazer_no_pc': { const r = C.runClaude(a.pedido); return r.ok ? (r.agent === 'antigravity' ? `Mandei para o Antigravity${r.model ? ' (' + r.model + ')' : ''}. Ele está fazendo em segundo plano e eu aviso quando terminar.` : r.hidden ? 'Mandei para o Claude Code. Ele está fazendo em segundo plano e eu aviso quando terminar.' : 'Mandei para o Claude Code — ele abriu no terminal e vai fazer isso.') : r.missing ? 'Nem o Antigravity nem o Claude Code estão instalados neste PC, então não dá para delegar. Diga ao usuário que dá para fazer coisas simples sem eles (criar pasta, abrir apps, organizar).' : 'Não consegui abrir o Antigravity nem o Claude Code.'; }
    case 'gerar_imagem': {
      const desc = String(a.descricao || '').trim(); if (!desc) return 'O que você quer que eu desenhe?';
      const { shell, app } = require('electron');
      const curProv = (C.getState().settings.ai || {}).provider;
      const veniceKey = C.getKey('venice');
      const openaiKey = C.getKey('openai');
      const useVeniceImg = (curProv === 'venice' && veniceKey) || (!openaiKey && veniceKey);
      if (useVeniceImg) {
        const r = await fetch('https://api.venice.ai/api/v1/image/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + veniceKey },
          body: JSON.stringify({ model: 'z-image-turbo', prompt: desc, width: 1024, height: 1024, format: 'png', safe_mode: false, hide_watermark: true }),
          signal: AbortSignal.timeout(180000),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) return 'Não consegui gerar a imagem na Venice AI: ' + ((j.error && (j.error.message || j.error)) || r.status);
        const b64 = (j.images && j.images[0]) || (j.data && j.data[0] && j.data[0].b64_json);
        if (!b64) return 'A imagem da Venice AI veio vazia, tente de novo.';
        const fs = require('fs'), path = require('path'); const dir = path.join(app.getPath('pictures'), 'Furana'); fs.mkdirSync(dir, { recursive: true });
        const file = path.join(dir, 'furana-venice-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.png');
        fs.writeFileSync(file, Buffer.from(b64, 'base64'));
        shell.openPath(file);
        return 'Pronto! Sua imagem gerada pela Venice AI abriu na tela e ficou salva em Imagens/Furana.';
      }
      if (!openaiKey) { shell.openExternal('https://chatgpt.com/?q=' + encodeURIComponent('Gere uma imagem: ' + desc)); return 'Abri o ChatGPT no navegador com o pedido da imagem. (Para eu gerar sozinho, conecte a chave da Venice AI ou do ChatGPT em Cérebro.)'; }
      const r = await fetch('https://api.openai.com/v1/images/generations', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + openaiKey }, body: JSON.stringify({ model: 'gpt-image-1', prompt: desc, size: '1024x1024', n: 1 }), signal: AbortSignal.timeout(180000) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return 'Não consegui gerar a imagem: ' + ((j.error && j.error.message) || r.status);
      const b64 = j.data && j.data[0] && j.data[0].b64_json; if (!b64) return 'A imagem veio vazia, tente de novo.';
      const fs = require('fs'), path = require('path'); const dir = path.join(app.getPath('pictures'), 'Furana'); fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, 'kobi-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.png'); fs.writeFileSync(file, Buffer.from(b64, 'base64'));
      shell.openPath(file); return 'Pronto! Sua imagem abriu na tela e ficou salva em Imagens\\Furana.';
    }
    case 'buscar_memoria': { const h = memoryHits(a.consulta || '', 5); if (C.memFx) C.memFx({ q: a.consulta || '', hits: h.map((x) => x.id) }); return h.length ? 'Achei na memória: ' + h.map((x) => x.text).join('; ') : 'Não achei nada sobre isso na memória.'; }
    case 'minhas_memorias': { const L0 = (C.getState().memories || []); if (C.memFx && L0.length) C.memFx({ q: 'o que eu sei sobre você', hits: L0.slice(-4).map((x) => x.id) }); }
    // eslint-disable-next-line no-fallthrough
    case 'minhas_memorias_': { const L = (C.getState().memories || []); return L.length ? 'O que eu sei sobre você: ' + L.slice(-12).map((x) => x.text).join('; ') + '.' : 'Ainda não guardei nada sobre você. Diga "lembra que…" que eu guardo!'; }
    case 'memorizar': { const f = String(a.fato || '').trim(); if (!f) return 'O que devo guardar?'; if (C.getState().settings.memoryOn === false) return 'A memória está desligada em Cérebro.'; C.apply('memory.add', { text: f }); return 'Guardado na memória: ' + f; }
    case 'esquecer': { const q = norm(a.texto); const L = (C.getState().memories || []).filter((x) => q && norm(x.text).includes(q)); L.forEach((x) => C.apply('memory.remove', { id: x.id })); return L.length ? `Esqueci ${L.length} memória(s).` : 'Não achei nada parecido na memória.'; }
    case 'listar_pasta': { const F = require('./files'); return F.listText(F.list(a.caminho)); }
    case 'ler_arquivo': {
      const F = require('./files'); const r = await F.read(a.caminho, { inicio: a.inicio });
      if (!r.ok) return r.error;
      return `Arquivo: ${r.file} (${r.total} caracteres)\n---\n${r.text}` + (r.more ? `\n---\n[Tem mais conteúdo. Para continuar, chame ler_arquivo com inicio=${r.next}]` : '');
    }
    case 'buscar_arquivo': { const F = require('./files'); const r = F.search(a.nome, a.onde); if (!r.ok) return r.error; return r.hits.length ? `Achei ${r.hits.length} resultado(s) em ${r.root}:\n` + r.hits.join('\n') : `Não achei nada com "${a.nome}" em ${r.root}.`; }
    case 'escrever_arquivo': { const F = require('./files'); const r = F.write(a.caminho, a.conteudo, !!a.anexar); return r.ok ? `${a.anexar ? 'Acrescentei em' : r.existed ? 'Sobrescrevi' : 'Criei'} ${r.file} ✅${r.existed && !a.anexar ? ' (cópia antiga em .kobi-bak)' : ''}` : r.error; }
    case 'editar_arquivo': { const F = require('./files'); const r = F.edit(a.caminho, a.procurar, a.trocar, !!a.todas); return r.ok ? `Editei ${r.file} (${r.n} troca${r.n > 1 ? 's' : ''}) ✅` : r.error; }
    case 'mover_arquivo': { const F = require('./files'); const r = F.move(a.origem, a.destino); return r.ok ? `Movi para ${r.to} ✅` : r.error; }
    case 'apagar_arquivo': {
      const F = require('./files');
      const r = await F.trash(a.caminho);
      return r.ok ? `Mandei "${r.file}" para a lixeira 🗑️ (dá para restaurar).` : r.error;
    }
    case 'enviar_arquivo_discord': {
      if (!C.discordSendFile) return 'O Discord não está disponível.';
      const F = require('./files'); const file = F.resolve(a.caminho);
      const r = await C.discordSendFile(file, a.mensagem || ''); return r && r.ok ? `Enviei "${require('path').basename(file)}" pelo Discord ✅` : ((r && r.error) || 'Não consegui enviar pelo Discord.');
    }
    case 'ler_whatsapp': { if (!C.waRead) return 'Leitura do WhatsApp indisponível.'; const r = await C.waRead(a.contato, a.quantidade); return r.text; }
    case 'criar_pasta': {
      const F = require('./files');
      const rawNome = String(a.nome || '').trim();
      if (!rawNome) return 'Qual o nome da pasta?';
      if (rawNome.startsWith('/') || rawNome.startsWith('~') || rawNome.includes('/')) {
        const dir = F.resolve(rawNome);
        if (fs.existsSync(dir)) return `A pasta "${dir}" já existe.`;
        fs.mkdirSync(dir, { recursive: true });
        return `Pasta criada em "${dir}" ✅`;
      }
      const nome = rawNome.replace(/[<>:"/\\|?*]/g, '').trim();
      const ondeKey = String(a.onde || 'area_de_trabalho').toLowerCase().replace(/ /g, '_');
      const baseMap = { documentos: 'documents', downloads: 'downloads', area_de_trabalho: 'desktop', desktop: 'desktop' };
      const parentDir = baseMap[ondeKey] ? F.userDir(baseMap[ondeKey]) : F.resolve(a.onde);
      const dir = path.join(parentDir, nome);
      if (fs.existsSync(dir)) return `A pasta "${dir}" já existe.`;
      fs.mkdirSync(dir, { recursive: true });
      return `Pasta "${nome}" criada em ${parentDir} ✅`;
    }
    case 'gerenciar_programa': return await repotools.managePackage(a);
    case 'baixar_arquivo': return await repotools.downloadFile(a);
    case 'rodar_comando': return await repotools.runShellCommand(a);
    case 'rotina': return await runRoutine(a.nome);
    case 'criar_rotina': case 'adicionar_na_rotina': {
      const nome = String(a.nome || '').trim().replace(/^["“']|["”']$/g, ''); if (!nome) return 'Qual o nome da rotina?';
      const { steps, bad } = routineSteps(a.passos); if (!steps.length) return `Não entendi os passos. Fale assim: "cria uma rotina chamada ${nome}: abre o Chrome, coloca o Chrome no monitor 2 e diz tudo pronto".`;
      const existia = routineSave(nome, steps, name === 'adicionar_na_rotina');
      return `${name === 'adicionar_na_rotina' ? 'Adicionei' : existia ? 'Atualizei' : 'Criei'} a rotina "${nome}" com ${steps.length} passo(s). É só dizer "${nome}" para rodar.${bad.length ? ' Não entendi: ' + bad.join('; ') + '.' : ''}`;
    }
    case 'apagar_rotina': {
      const S0 = C.getState(); const k = norm(a.nome); const L = (S0.routines || []).filter((r) => norm(r.name) !== k && !rtPhrases(r).includes(k));
      if (L.length === (S0.routines || []).length) return `Não achei a rotina "${a.nome}".`; C.saveRoutines(L); return `Apaguei a rotina "${a.nome}".`;
    }
    case 'navegador': return C.browserTask ? await C.browserTask(String(a.tarefa || '')) : 'O navegador ainda não está disponível.';
    case 'yt_dlp': return await repotools.runYtDlp(a);
    case 'diagram_design': return norm(a.acao) === 'salvar' || a.html ? await repotools.saveAndVerifyDiagram(a) : repotools.getDiagramGuide(a);
    case 'humanizar_texto': return repotools.analyzeHumanizer(a);
    case 'superpowers': return repotools.getSuperpowersWorkflow(a);
    case 'mobile_mcp': return await repotools.runMobile(a);
    case 'conselho': return await repotools.runCouncil(a, C);
    case 'listar_rotinas': { const L = C.getState().routines || []; return L.length ? 'Suas rotinas: ' + L.map((r) => r.name).join(', ') + '.' : 'Você ainda não tem rotinas. Diga "cria uma rotina chamada…".'; }
    case 'resumo_do_dia': {
      // personalizável em Funções → Resumo do dia (cada parte liga/desliga)
      const R = { saudacao: true, tarefas: true, ontem: true, agenda: true, clima: true, emails: true, noticias: true, tratamento: 'senhor', temaNoticias: '', ...(S.settings.resumo || {}) };
      const now = new Date(); const hojeS = now.toDateString(); const ini = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      const comTempo = (p, ms = 9000) => Promise.race([Promise.resolve(p).catch(() => ''), new Promise((ok) => setTimeout(() => ok(''), ms))]);
      const out = [];
      if (R.saudacao) { const h = now.getHours(); const g = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; const quem = R.tratamento === 'nome' ? (S.settings.userName || '') : R.tratamento === 'senhora' ? 'senhora' : R.tratamento === 'nenhum' ? '' : 'senhor'; out.push(`${g}${quem ? ', ' + quem : ''}!`); }
      if (R.tarefas) {
        const pend = S.tasks.filter((t) => !t.done); const hoje = pend.filter((t) => t.due && new Date(t.due).toDateString() === hojeS);
        const rem = S.reminders.filter((r) => new Date(r.when) > now && new Date(r.when).toDateString() === hojeS);
        out.push(hoje.length ? `Para hoje: ${hoje.slice(0, 5).map((t) => t.text).join(', ')}.` : `Nenhuma tarefa marcada para hoje${pend.length ? `, ${pend.length} pendente(s) no total` : ''}.`);
        if (rem.length) out.push(`Lembretes: ${rem.slice(0, 4).map((r) => r.text + ' às ' + hm(new Date(r.when))).join(', ')}.`);
      }
      if (R.ontem) { const atras = S.tasks.filter((t) => !t.done && t.due && new Date(t.due).getTime() < ini); if (atras.length) out.push(`Ficou de antes: ${atras.slice(0, 4).map((t) => t.text).join(', ')}${atras.length > 4 ? ` e mais ${atras.length - 4}` : ''}.`); }
      const extra = await Promise.all([
        R.agenda ? comTempo(features.run('agenda', { quando: 'hoje' })) : '',
        R.clima ? comTempo(features.run('clima', {})) : '',
        R.emails ? comTempo(features.run('emails', { quantos: 10 })) : '',
        R.noticias ? comTempo(features.run('noticias', { tema: R.temaNoticias || '' })) : '',
      ]);
      const [agenda, clima, emails, news] = extra.map((x) => String(x || ''));
      if (agenda && !/n[aã]o (tem|h[aá]|conectad)|conecte/i.test(agenda)) out.push(agenda.split('\n').slice(0, 5).join(' '));
      if (clima && !/n[aã]o (consegui|achei)/i.test(clima)) out.push(clima.split('\n')[0]);
      if (emails && !/conecte|n[aã]o (est[aá]|consegui)/i.test(emails)) { const L = emails.split('\n').filter((l) => l.trim()).slice(0, 4); out.push('E-mails: ' + L.join(' · ').slice(0, 400)); }
      if (news && !/n[aã]o consegui/i.test(news)) out.push('Notícias: ' + news.split('\n').filter((l) => l.trim()).slice(0, 4).join(' · ').slice(0, 400));
      return out.filter(Boolean).join(' ');
    }
  }
  return 'Ferramenta desconhecida.';
}
/* ---- "Bom dia, Furana": apresentação em partes. Cada parte = uma fala (até ~200 caracteres) + um cartão no topo da tela,
   que vão deslizando um depois do outro: saudação → tempo → tarefas/lembretes → notícias → despedida. O entalho toca em sequência. ---- */
let seqNow = null; let jvPre = null; // saudação do Furana já falada na hora (a apresentação não repete)
const takeSeq = () => { const s = seqNow; seqNow = null; return s; };
const JV_BOMDIA = ['Bom dia, senhor. Todos os sistemas operacionais, e a trilha sonora já está no ar.', 'Bom dia, senhor. Espero que tenha descansado. O mundo não esperou por nós, então vamos ao relatório.', 'Bom dia, senhor. Café recomendado, sistemas aquecidos. Aqui está o seu dia.', 'Bom dia, senhor. Bem-vindo de volta. Preparei um resumo rápido antes de começarmos.'];
const JV_FIM = ['Isso é tudo, senhor. Tente não salvar o mundo antes do café.', 'Relatório concluído. O senhor agora está oficialmente mais informado que a maioria. Não se acostume.', 'Fim do briefing. Eu faria um resumo do resumo, mas imagino que o senhor queira a música de volta.', 'Concluído, senhor. Sugiro começar o dia antes que ele comece sem o senhor.', 'Pronto, senhor. Prometo não contar a ninguém que o senhor precisou de um assistente para saber o dia de hoje.'];
// saudação pelo relógio. Se a pessoa disse a saudação errada ("bom dia" às 12:54), ele corrige com sarcasmo.
let lastAskText = '', lastAskAt = 0;
const pick = (L) => L[Math.floor(Math.random() * L.length)];
function jvGreeting(now) {
  const h = now.getHours(); const real = h >= 5 && h < 12 ? 'dia' : h >= 12 && h < 18 ? 'tarde' : 'noite'; const hora = hm(now);
  const t = Date.now() - lastAskAt < 90000 ? norm(lastAskText) : ''; const said = /\bbom dia\b/.test(t) ? 'dia' : /\bboa tarde\b/.test(t) ? 'tarde' : /\bboa noite\b/.test(t) ? 'noite' : real;
  const fix = {
    'dia>tarde': [`Boa tarde, senhor. São ${hora}. O bom dia ficou lá atrás, mas admiro o otimismo.`, `Boa tarde, senhor. Bom dia? Já passou do meio-dia. Vou fingir que não ouvi.`],
    'dia>noite': [`Boa noite, senhor. Bom dia? São ${hora}. Vou supor que foi um cochilo épico.`, `Boa noite, senhor. O sol já foi dormir, mas o senhor claramente não recebeu o aviso.`],
    'tarde>dia': [`Bom dia, senhor. Ainda são ${hora}. Não apresse o dia, ele já é longo o bastante.`, `Bom dia, senhor. Boa tarde ainda não, mas aprecio a pressa.`],
    'tarde>noite': [`Boa noite, senhor. A tarde se despediu faz tempo. O tempo voa quando se é ocupado.`, `Boa noite, senhor. São ${hora}. A tarde mandou lembranças.`],
    'noite>dia': [`Bom dia, senhor. Boa noite? O sol discorda, são ${hora}.`, `Bom dia, senhor. Ainda não é hora de dormir, por mais tentador que pareça.`],
    'noite>tarde': [`Boa tarde, senhor. Ainda não anoiteceu, mas entendo a vontade de encerrar o dia.`, `Boa tarde, senhor. São ${hora}. A noite pode esperar um pouco.`],
  }[said + '>' + real];
  if (fix) return pick(fix) + ' Vamos ao relatório.';
  if (real === 'dia') return pick(JV_BOMDIA);
  return real === 'tarde' ? pick(['Boa tarde, senhor. Todos os sistemas operacionais. Aqui está o seu resumo.', 'Boa tarde, senhor. Metade do dia já foi, vamos garantir que a outra metade valha a pena.'])
    : pick(['Boa noite, senhor. Sistemas operacionais. Um resumo rápido antes de encerrarmos.', 'Boa noite, senhor. Trabalhando até tarde de novo? Aqui está o seu resumo.']);
}
// fala final: com passos depois da apresentação (abrir apps etc.), junta "já estou abrindo" + a música, no sarcasmo de sempre
const JV_FIM_APPS = ['Já estou abrindo seus apps de trabalho, senhor. E como sei que o senhor prefere ouvir música a me ouvir, aqui está ela.', 'Preparando sua estação de trabalho, senhor. E já que minha voz claramente não compete com a sua playlist, aqui está a sua preferida.', 'Seus programas já estão subindo, senhor. Enquanto isso, deixo a música falar por mim. Ela é mais popular.', 'Abrindo tudo o que o senhor vai fingir que usa hoje. E a música, que o senhor prefere a mim, já está de volta.'];
const JV_FIM_RESTO = ['Já estou cuidando do resto da rotina, senhor. E como sei que o senhor prefere ouvir música a me ouvir, aqui está ela.', 'Deixando o resto pronto, senhor. Enquanto isso, a música assume. Ela é mais popular que eu.'];
function jvFinal(after) {
  const L = after || []; if (!L.length) return 'Agora vamos trabalhar, senhor. Ouvindo a sua preferida.';
  const A = L.some((s) => s.t === 'open' || s.t === 'window' || s.t === 'vpn') ? JV_FIM_APPS : JV_FIM_RESTO;
  return A[Math.floor(Math.random() * A.length)];
}
// passos da rotina que vêm depois da apresentação: rodam no fim, junto com a subida da música (main.js chama no 'seq:done')
let seqAfter = null;
function runAfterSeq() {
  const a = seqAfter; seqAfter = null; if (!a || !a.steps.length) return;
  (async () => { const said = []; for (const st of a.steps) { try { await routineStepRun(st, said, a.r); } catch { /* um passo falhou: segue */ } } })();
}
async function briefing(st, after) {
  const S = C.getState(); const now = new Date(); const h = now.getHours();
  const comTempo = (p, ms) => Promise.race([Promise.resolve(p).catch(() => ''), new Promise((ok) => setTimeout(() => ok(''), ms))]);
  const segs = [];
  if (jvPre && Date.now() - jvPre.at < 60000) { segs.push({ text: jvPre.t, card: { type: 'time' }, said: true }); jvPre = null; } else segs.push({ text: jvGreeting(now), card: { type: 'time' } });
  // busca tempo e notícias ao mesmo tempo (a música já está tocando enquanto isso)
  if (features.takeCard) features.takeCard();
  // radar do mapa já começa a ser buscado junto com o clima (antes era um depois do outro: atrasava a primeira fala)
  const radarP = (async () => { try { const rj = await (await fetch('https://api.rainviewer.com/public/weather-maps.json', { signal: AbortSignal.timeout(3000) })).json(); const last = rj && rj.radar && (rj.radar.past || []).slice(-1)[0]; return last && rj.host ? `${rj.host}${last.path}/256/{z}/{x}/{y}/2/1_1.png` : ''; } catch { return ''; } })();
  const wP = comTempo(features.run('clima', {}).then((t) => ({ t, c: features.takeCard() })), 6000);
  const wx = await wP; const nP = comTempo(features.run('noticias', { tema: st.tema || '' }).then((t) => ({ t, c: features.takeCard() })), 8000);
  const wc = wx && wx.c && wx.c.type === 'weather' ? wx.c : null;
  // mapa da região (escuro) com o radar de chuva por cima, num zoom rápido até a cidade — antes do cartão do tempo
  const city = S.settings.city;
  if (wc && city && Number.isFinite(Number(city.lat)) && Number.isFinite(Number(city.lon))) {
    const radar = await radarP; // (mapa sem radar se não veio)
    const map = { lat: Number(city.lat), lon: Number(city.lon), z: 7, radar };
    segs.push({ text: `Escaneando o clima em ${wc.city}.`, card: { type: 'wxmap', ...map, city: wc.city, temp: wc.temp, rain: wc.rain, code: wc.code } });
    wc.map = map; // o cartão do tempo usa o mesmo mapa de fundo: a troca fica contínua (o mapa não sai da tela)
  }
  if (wc) segs.push({ text: `Em ${wc.city}, agora fazem ${wc.temp} graus, ${wc.desc}. Hoje a mínima é de ${wc.min} e a máxima de ${wc.max} graus, com ${wc.rain} por cento de chance de chuva.${wc.rain >= 60 ? ' Se me permite, senhor, leve um guarda-chuva.' : wc.max >= 31 ? ' Vai fazer calor, senhor. Hidrate-se.' : ''}`, card: wc });
  // tarefas e lembretes de hoje (cartão com a lista)
  const hojeS = now.toDateString(); const pend = (S.tasks || []).filter((t) => !t.done);
  const hoje = pend.filter((t) => t.due && new Date(t.due).toDateString() === hojeS);
  const rem = (S.reminders || []).filter((r) => new Date(r.when) > now && new Date(r.when).toDateString() === hojeS);
  const lista = [...rem.map((r) => ({ t: r.text, h: hm(new Date(r.when)) })), ...(hoje.length ? hoje : pend).slice(0, 5).map((t) => ({ t: t.text }))].slice(0, 5);
  if (lista.length) {
    // não lê a lista inteira (ela está no cartão): só quantas e a principal
    const fala = rem.length ? `Primeiro compromisso: ${rem[0].text}, às ${hm(new Date(rem[0].when))}.` : '';
    const nT = hoje.length || pend.length; const top = (hoje[0] || pend[0] || {}).text;
    const tf = nT ? ` ${nT === 1 ? 'Uma tarefa' : nT + ' tarefas'} ${hoje.length ? 'para hoje' : 'pendentes'}. A principal: ${top}.` : '';
    segs.push({ text: (fala + tf).trim().slice(0, 230), card: { type: 'tasks', title: rem.length || hoje.length ? 'Seu dia' : 'Pendentes', items: lista } });
  } else segs.push({ text: 'Nenhuma tarefa ou lembrete para hoje, senhor. Agenda livre.', card: { type: 'tasks', title: 'Seu dia', items: [] } });
  const nw = await nP; const nc = nw && nw.c && nw.c.type === 'news' ? nw.c : null;
  const titles = String((nw && nw.t) || '').split('\n').filter((l) => l.startsWith('- ')).map((l) => l.slice(2).trim()).slice(0, Math.max(1, Math.min(5, Number(st.n) || 4)));
  // cada notícia: título + o começo do resumo (o resumo inteiro aparece no cartão)
  titles.forEach((t, i) => {
    const it = nc && nc.items && nc.items[i]; const res = it && it.d ? String(it.d).split(/(?<=[.!?])\s/)[0] : '';
    const pre = i === 0 ? 'Agora, as principais notícias. ' : i === titles.length - 1 ? 'E por fim: ' : '';
    let tx = pre + t.replace(/[.!?]+$/, '') + '.'; if (res && (tx + ' ' + res).length <= 200 && !norm(t).includes(norm(res).slice(0, 30))) tx += ' ' + res;
    segs.push({ text: tx, card: nc ? { ...nc, start: i, fixed: true } : null });
  });
  // fecha com uma tirada sarcástica (música ainda baixa) e, no fim, a música sobe (o entalho mostra) e ele chama para o trabalho
  segs.push({ text: JV_FIM[Math.floor(Math.random() * JV_FIM.length)], card: nc && titles.length ? { ...nc, items: nc.items.slice(0, titles.length), start: titles.length, fixed: true, pile: true } : null });
  let m = {}; try { m = C.music.get() || {}; } catch { /* */ }
  segs.push({ text: jvFinal(after), card: { type: 'musicup', title: m.title || m.name || 'Shoot to Thrill', artist: m.artist || 'AC/DC', art: m.art || '' }, final: true });
  if (jvOn()) for (const sg of segs) { if (!sg.said) { const f = frases.byText(sg.text); if (f) sg.clip = f; } } // frase fixa já gravada: toca do PC, na hora
  // cada parte com no máximo 200 caracteres (o mesmo texto que a voz premium recebe → sai do cache, sem espera)
  const cap = (t) => { t = String(t || '').replace(/\s+/g, ' ').trim(); if (t.length <= 200) return t; const c = t.slice(0, 198); return c.slice(0, Math.max(c.lastIndexOf(' '), 150)).replace(/[,;:\s]+$/, '') + '.'; };
  // volumes escolhidos no passo (barras do editor da rotina): main.js lê do primeiro pedaço. 0 = não mexer
  const num = (v, d) => (Number.isFinite(Number(v)) && v !== '' && v != null ? Math.max(0, Math.min(100, Number(v))) : d);
  segs[0].vol = { mTalk: num(st.mTalk, 50), pcTalk: num(st.pcTalk, 0), mEnd: num(st.mEnd, 100), pcEnd: num(st.pcEnd, 0) }; // PC no final: padrão NÃO mexer (subia o volume do Windows para 100 e quase ensurdeceu um cliente com home theater)
  return segs.map((s) => ({ ...s, text: cap(s.text), voice: 'jarvis' }));
}
async function runRoutine(name) {
  const S = C.getState(); const q = norm(name);
  const r = S.routines.find((x) => norm(x.name) === q || rtPhrases(x).includes(q)) || S.routines.find((x) => norm(x.name).includes(q) || rtPhrases(x).some((ph) => q.includes(ph)));
  if (!r) return `Não achei a rotina "${name}".`;
  const said = []; seqAfter = null;
  { const bst = (r.steps || []).find((st) => st.t === 'briefing'); if (bst && C.seqStart) C.seqStart(bst); } // passa o passo: volume do PC "no início" já na largada // apresentação: a música não pausa nem abaixa sozinha (ela é parte do show)
  const steps = r.steps || [];
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i];
    // apresentação: o que vem depois dela fica para o fim (roda quando a música sobe, sem segurar a música)
    if (st.t === 'briefing') { const rest = steps.slice(i + 1).filter((s) => s.t !== 'briefing'); seqNow = await briefing(st, rest); seqAfter = rest.length ? { steps: rest, r } : null; break; }
    await routineStepRun(st, said, r);
  }
  return `Rotina "${r.name}" pronta! ${said.join(' ')}`.trim();
}
async function routineStepRun(st, said, r) {
  {
    if (st.t === 'timer') C.apply('timer.add', { name: st.name || r.name, minutes: Number(st.min) || 25 });
    if (st.t === 'music') { const m = C.music.get(); const playing = m.ok && m.status === 4; if ((st.a === 'pause' && playing) || (st.a === 'play' && !playing)) C.musicCmd('toggle'); if (st.a === 'next') C.musicCmd('next'); if (st.a === 'search' && st.q) await C.musicPlay(st.q); }
    if (st.t === 'open' && st.target) { if (/^https?:/i.test(st.target)) shell.openExternal(st.target); else if (isUrl(String(st.target).trim()) && !/^([a-z]:\\|\\\\|\/)/i.test(st.target)) shell.openExternal('https://' + st.target.trim()); /* "cotasonic.com" sem https: antes não abria nada */ else if (/^([a-z]:\\|\\\\|\/)/i.test(st.target)) { const err = await shell.openPath(st.target); if (err) said.push(`Não consegui abrir ${st.target.split(/[\\/]/).pop()}.`); } else await runTool('abrir', { app: st.target }); }
    if (st.t === 'habit') C.apply('habit.inc', { id: st.id || 'agua', delta: 1 });
    if (st.t === 'say' && st.text) said.push(st.text);
    if (st.t === 'summary') said.push(await runTool('resumo_do_dia', {}));
    if (st.t === 'volume') await runTool('volume', { porcentagem: st.v });
    if (st.t === 'window' && st.app && C.placeWindow) { const msg = await C.placeWindow(st.app, st.mon, st.pos || 'max'); if (/^Não/.test(msg)) said.push(msg); }
    if (st.t === 'minall' && C.minimizeAll) C.minimizeAll();
    if (st.t === 'vpn' && C.vpnConnect) { const msg = await C.vpnConnect(st.name); if (/^Não|^Qual/.test(msg)) said.push(msg); }
    if (st.t === 'wait') await new Promise((ok) => setTimeout(ok, Math.min(60, Number(st.s) || 2) * 1000));
    if (st.t === 'open') await new Promise((ok) => setTimeout(ok, 600)); // dá tempo do app abrir antes do próximo passo
  }
}
/* ---- rotinas por voz (sem IA e sem internet): "cria uma rotina chamada iniciar meu trabalho: abre o Teams, abre o Chrome e diz tudo pronto" ---- */
const NUMMON = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, três: 3 };
function routineStep(part) {
  const p = String(part || '').trim().replace(/^(e|depois|entao|então)\s+/i, '').replace(/[.!]+$/, ''); if (!p) return null;
  let m;
  if ((m = p.match(/^(?:conect[ae]r?|lig[ae]r?)\s+(?:a\s+|na\s+)?vpn\s*(.*)$/i))) return { t: 'vpn', name: m[1].trim() };
  if (/^minimiz[ae]r?\s+(?:tudo|todas as janelas|as janelas)$/i.test(p)) return { t: 'minall' };
  if ((m = p.match(/^minimiz[ae]r?\s+(?:o\s+|a\s+)?(.+)$/i))) return { t: 'window', app: m[1].trim(), pos: 'min' };
  if ((m = p.match(/^(?:coloc[ae]r?|jog[ae]r?|mov[ae]r?|mand[ae]r?|organiz[ae]r?)\s+(?:o\s+|a\s+)?(.+?)\s+(?:no|na|pro|pra|para o|para a)\s+(?:monitor|tela)\s+(\d|um|uma|dois|duas|tr[eê]s)(?:\s+(?:na\s+|a\s+|à\s+)?(esquerda|direita))?$/i)))
    return { t: 'window', app: m[1].trim(), mon: Number(m[2]) || NUMMON[m[2].toLowerCase()] || 1, pos: m[3] ? (m[3].toLowerCase() === 'esquerda' ? 'left' : 'right') : 'max' };
  if ((m = p.match(/^(?:altern[ae]r?|traz(?:er)?|volt[ae]r?|foc[ae]r?|mostr[ae]r?)\s+(?:pro\s+|pra\s+|para o\s+|para a\s+|o\s+|a\s+)?(.+?)(?:\s+(?:pra|para) frente)?$/i))) return { t: 'window', app: m[1].trim(), pos: 'front' };
  if ((m = p.match(/^(?:esper[ae]r?|aguard[ae]r?)\s+(\d+)\s*(?:s|seg|segundos?)?$/i))) return { t: 'wait', s: Number(m[1]) };
  if ((m = p.match(/timer de (\d+)\s*(?:min|minutos?)/i))) return { t: 'timer', min: Number(m[1]) };
  if ((m = p.match(/volume\s+(?:em\s+|no\s+|para\s+|pra\s+)?(\d+)/i))) return { t: 'volume', v: Number(m[1]) };
  if (/^paus[ae]r?\s+(?:a\s+)?m[uú]sica/i.test(p)) return { t: 'music', a: 'pause' };
  if (/resumo do dia/i.test(p)) return { t: 'summary' };
  if ((m = p.match(/^(?:diz|diga|dizer|fal[ae]r?)\s+(?:que\s+)?(.+)$/i))) return { t: 'say', text: m[1].trim() };
  if ((m = p.match(/^(?:toc[ae]r?|bot[ae]r?)\s+(?:a\s+|o\s+)?(?:m[uú]sica\s+)?(.+)$/i))) return { t: 'music', a: 'search', q: m[1].trim() };
  if ((m = p.match(/^(?:abr[ae]r?|abre|inici[ae]r?|ligar?)\s+(?:o\s+|a\s+|os\s+|as\s+)?(?:site\s+(?:do\s+|da\s+)?)?(.+)$/i))) {
    let tg = m[1].trim(); if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(tg)) tg = 'https://' + tg; return { t: 'open', target: tg };
  }
  return null;
}
function routineSteps(text) {
  const parts = String(text || '').split(/\s*(?:,|;|\s+e depois\s+|\s+depois\s+|\s+e\s+(?=(?:abr|conect|lig|minimiz|coloc|jog|mov|mand|organiz|altern|traz|volt|foc|most|toc|bot|diz|dig|fal|esper|aguard|timer|volume|paus|resumo|inici)))\s*/i);
  const steps = [], bad = [];
  for (const pt of parts) {
    if (!pt.trim()) continue; const s = routineStep(pt); const last = steps[steps.length - 1];
    if (s) steps.push(s); else if (last && last.t === 'say') last.text += ', ' + pt.trim().replace(/[.]+$/, ''); // "diz Tudo pronto, senhor!" é uma frase só
    else bad.push(pt.trim());
  }
  return { steps, bad };
}
// frases de ativação de uma rotina: o campo aceita várias, separadas por vírgula ("bom dia jarvis, acorda jarvis")
function rtPhrases(r) { return String((r && r.phrase) || '').split(/[,;|\n]+/).map((x) => norm(x)).filter(Boolean); }
function routineSave(nome, steps, add) {
  const S = C.getState(); const L = (S.routines || []).slice(); const k = norm(nome);
  const i = L.findIndex((r) => norm(r.name) === k || rtPhrases(r).includes(k));
  if (i >= 0) L[i] = { ...L[i], steps: add ? [...(L[i].steps || []), ...steps] : steps };
  else L.push({ id: 'r' + Date.now().toString(36), name: nome, phrase: nome.toLowerCase(), steps });
  C.saveRoutines(L); return i >= 0;
}

/* ---------------- modo simples (sem IA) ---------------- */
const NUMW = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, noventa: 90, cem: 100, cento: 100 };
function numWords(t) {
  return String(t).replace(/\b(vinte|trinta|quarenta|cinquenta) e (um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove)\b/g, (m, a, b) => String(NUMW[a] + NUMW[b]))
    .replace(/\b(um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|treze|quatorze|catorze|quinze|dezesseis|dezessete|dezoito|dezenove|vinte|trinta|quarenta|cinquenta|sessenta|noventa|cem)\b(?= (minutos?|min|horas?|segundos?)\b)/g, (m) => String(NUMW[m]))
    .replace(/\b(\d+),(\d+)\b/g, '$1.$2');
}
// "às 15h", "15:30", "amanhã às 9", "às 8 da noite" -> data/hora ISO local
// horários falados que saem do texto ("18h", "18hs", "18 horas", "às 6 da tarde", "18:30")
const TIME_STRIP = [/\b(as|às|a|á) \d{1,2}(:\d{2}| e \d{1,2}| ?(hs|hrs|horas?|h\d{0,2})\b)?( da (manha|tarde|noite))?/, /\b\d{1,2}(:\d{2}| ?(hs|hrs|horas?|h\d{0,2})\b)( da (manha|tarde|noite))?/];
function parseWhen(tn) {
  const now = new Date(); let d = null;
  const m = tn.match(/\b(?:as|às|a|á)?\s*(\d{1,2})(?::(\d{2})| e (\d{1,2})| ?h(\d{2})?(?:rs|s)?| horas?)(?: da (manha|tarde|noite))?\b/) || tn.match(/\b(?:as|às)\s+(\d{1,2})(?: da (manha|tarde|noite))?\b/);
  if (m) {
    let h = Number(m[1]); const mi = Number(m[2] || m[3] || m[4] || 0) || 0; const per = m[5] || (m.length === 3 ? m[2] : '');
    if ((per === 'tarde' || per === 'noite') && h < 12) h += 12;
    if (h > 23 || mi > 59) return null;
    d = new Date(now); d.setHours(h, mi, 0, 0);
    if (/\bamanha\b/.test(tn)) d.setDate(d.getDate() + 1); else if (d <= now) { if (!per && h < 12 && h + 12 > now.getHours()) d.setHours(h + 12); else d.setDate(d.getDate() + 1); }
  } else if (/\bamanha\b/.test(tn)) { d = new Date(now); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); }
  if (!d) return null;
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
// Corretor de comandos rápidos (música): entende frases parecidas que o reconhecimento de voz erra
// ("dar para ler" = "dá play", "posa" = "pausa", "paça" = "passa") e responde na hora, sem IA.
// Só vale para frases curtas que são SÓ o comando (até 6 palavras depois de tirar "kobi", "aí", "por favor"…).
const qcNrm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const QC_FILL = /(^| )(kobi|jarvis|max|ei|oi|ok|entao|por favor|pfv|ai|ae|la|agora|pra mim|para mim|rapidinho|vai|ae|so|me|faz|faca|pode|consegue)(?= |$)/g;

// frases que já são o comando (o que as pessoas falam + o que o reconhecimento costuma escrever no lugar)
const QC_CMD = {
  tocar: ['da play', 'dar play', 'de play', 'deplay', 'daplay', 'da plei', 'de plei', 'deplei', 'da pley', 'da plai', 'da pra ler', 'da para ler', 'dar para ler', 'da pra le', 'da pra lei', 'da prey', 'da pre',
    'play', 'plei', 'toca', 'tocar', 'aperta play', 'aperta o play', 'bota play', 'solta o som', 'solta a musica', 'solta o play', 'continua', 'continua a musica', 'continuar a musica', 'continua tocando',
    'volta a tocar', 'despausa', 'despausar', 'tira do pause', 'tira do pausa', 'retoma', 'retoma a musica', 'toca de novo', 'liga a musica', 'liga o som', 'musica de volta', 'pode tocar', 'pode voltar a tocar'],
  pausar: ['pausa', 'pausar', 'pause', 'pausi', 'posa', 'pauza', 'pausa a musica', 'pausar a musica', 'pausa o som', 'pausa isso', 'pausa essa musica', 'da pause', 'da pausa', 'de pause', 'da um pause',
    'da uma pausa', 'da uma pausa na musica', 'para', 'pare', 'para a musica', 'para musica', 'parar a musica', 'para o som', 'segura a musica', 'para de tocar', 'desliga a musica', 'desliga o som da musica', 'fala pausa'],
  proxima: ['passa', 'passa a musica', 'passa essa', 'passa essa musica', 'passa pra proxima', 'passa a faixa', 'passe', 'pasa', 'pula', 'pula essa', 'pula a musica', 'pule', 'proxima', 'proximo',
    'proxima musica', 'prossima', 'a proxima', 'outra', 'outra musica', 'troca de musica', 'troca a musica', 'troca essa', 'muda a musica', 'muda de musica', 'avanca', 'avanca a musica', 'next', 'nexti', 'skip'],
  anterior: ['volta', 'volta a musica', 'volta uma', 'volta uma musica', 'volta pra anterior', 'musica anterior', 'anterior', 'a anterior', 'a de antes', 'a musica de antes', 'repete a anterior', 'voltar a musica'],
};
const QC_LIST = []; for (const [acao, L] of Object.entries(QC_CMD)) for (const p of L) QC_LIST.push({ acao, p });

function qcLev(a, b) {
  if (a === b) return 0; const m = a.length, n = b.length; if (!m || !n) return m || n;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
  return prev[n];
}
// sons que o reconhecimento troca (ç/ss/s, pl/pr, ei/e…): compara pelo "som", não pela letra
const qcSom = (s) => s.replace(/c(?=[aou])/g, 's').replace(/ss/g, 's').replace(/z/g, 's').replace(/pl/g, 'pr').replace(/ei/g, 'e').replace(/ey|ai\b/g, 'e').replace(/ou/g, 'o').replace(/h/g, '').replace(/y/g, 'i').replace(/(.)\1/g, '$1');

function musicCommand(text) {
  let t = qcNrm(text).replace(QC_FILL, ' ').replace(/\s+/g, ' ').trim();
  t = t.replace(/ (do|no|na|da) spotify$/, '').replace(/ (na|no|a|o|uma|um|essa|esse|esta|nessa|numa) (musica|som|disco|faixa)$/, '').replace(/^(a|o) /, '').trim();
  if (!t || t.split(' ').length > 6) return null;
  const st = qcSom(t); let best = null;
  for (const c of QC_LIST) {
    if (c.p === t) return c.acao;
    const sp = qcSom(c.p); const d = qcLev(st, sp); const L = Math.max(st.length, sp.length);
    // tolerância: frases curtas (até 5 letras) só com 1 erro; maiores, até ~20%
    const ok = L <= 5 ? d <= 1 && st[0] === sp[0] : d / L <= 0.2;
    if (ok && (!best || d < best.d)) best = { acao: c.acao, d };
  }
  return best ? best.acao : null;
}

function simpleIntent(text) {
  const t = norm(text);
  // atalho ensinado com a voz gravada (3 vezes): bate com o jeito que o reconhecimento escreveu a pessoa falando
  { const L = learnedHeard(text); if (L) return ['abrir', { app: L.name }]; }
  // comandos diretos e indiretos dos repositórios integrados (yt-dlp, mobile-mcp)
  { const repoHit = repotools.matchDirectOrIndirect(text); if (repoHit) return repoHit; }
  // versão com acentos e mesmo tamanho: usada para devolver o texto original (ex.: "comprar pão")
  const tl = String(text || '').normalize('NFC').toLowerCase().trim();
  const same = tl.length === t.length;
  const keep = (...res) => { let masked = t; for (const re of res) masked = masked.replace(re, (m) => '\0'.repeat(m.length)); const src = same ? tl : t; return [...src].filter((c, i) => masked[i] !== '\0').join('').replace(/\s+/g, ' ').trim(); };
  const num = (re) => { const m = t.match(re); return m ? Number(m[1]) : null; };
  // "<palavra> a música do YouTube" (o Whisper às vezes troca "pausa" por "pala", "fala"…): é controle, não busca de música
  { const mv = t.replace(/[.,!?;:]+/g, ' ').replace(/\s+/g, ' ').trim().match(/^(?:(?:kobi|jarvis|max|ei|oi|por favor) )*(\S+)(?: (\S+))? (?:a |o |essa |esse |esta |este )?(?:musica|video|som|clipe) (?:do|no|da|de) (?:youtube|you tube|iutube|yutube|youtub|iutubi|yt|meu clube|meu tubo|o tubo)$/);
    if (mv && !/^(aumenta|abaixa|baixa|diminui|sobe|silencia|muta|abre|abra|abrir|fecha|feche|fechar|volume|coloca|bota)$/.test(mv[1])) { const v = mv[1] + ' ' + (mv[2] || '');
      const acao = /^(passa|pula|pular|passar|proxima|avanca|troca|trocar)\b/.test(v) ? 'proxima' : /^(volta|voltar|anterior)\b/.test(v) ? 'anterior' : /^(pausa|pause|pausar|para|pare|parar)\b/.test(v) ? 'pausar' : /^(play|plei|toca|tocar|continua|continuar|solta|retoma|despausa)\b|^da play\b|^de play\b|^dar play\b/.test(v) ? 'tocar' : 'alternar';
      return ['musica', { acao, fonte: 'youtube' }]; } }
  // play/pausa no YouTube que JÁ está aberto (não abre outro vídeo): "dá play no YouTube", "pausa o YouTube", "continua o vídeo"
  if (t.split(' ').length <= 7 && /\b(youtube|you tube|iutube|yutube|youtub|iutubi|yt|meu clube|meu tubo|o tubo)\b/.test(t) && /\b(play|plei|pause|pausa|pausar|pausei|continua|continuar|retoma|retomar|despausa|despausar|solta|para o|pare o|volta a tocar)\b/.test(t) && !/\b(abre|abra|abrir|pesquisa|procura|busca|coloca|bota|toca)\b.*\b(de|do|da|sobre)\b/.test(t)) return ['musica', { acao: /\b(pause|pausa|pausar|para o|pare o)\b/.test(t) ? 'pausar' : 'tocar', fonte: 'youtube' }];
  // comando de música curto, mesmo com erro do reconhecimento ("dá pra ler" = "dá play"): na hora, sem IA
  { const qa = musicCommand(text); if (qa) return ['musica', { acao: qa }]; }
  { const m = t.match(/^(?:(?:kobi|faca|faz|por favor|pfv|agora),? )*(?:gera|gere|gerar|cria|crie|criar|desenha|desenhe|faz|faca|fazer) (?:uma |um )?(?:imagem|arte|desenho|foto|ilustracao|logo)(?: no (?:gpt|chatgpt))? (?:de |do |da |com |sobre )?(.+)/);
    if (m && m[1].length > 2) return ['gerar_imagem', { descricao: same ? tl.slice(tl.length - m[1].length) : m[1] }]; }
  { const m = t.match(/^(?:(?:kobi|ei kobi),? )?(?:lembra que|lembre que|lembre-se que|lembra se que|guarda que|guarde que|memoriza que|memorize que|grava que|anota na memoria que|guarda na memoria que|nao esquece que|nao esqueca que) (.+)/);
    if (m && m[1].length > 2) { const orig = String(text || '').normalize('NFC').trim(); const src = orig.length === t.length ? orig : same ? tl : t; return ['memorizar', { fato: src.slice(t.length - m[1].length) }]; } }
  { const m = t.match(/^(?:(?:kobi|ei kobi),? )?(?:esquece|esqueca|apaga da memoria|tira da memoria) (?:que |de |do |da )?(.+)/); if (m && m[1].length > 2) return ['esquecer', { texto: m[1] }]; }
  if (/^(?:(?:kobi|ei kobi),? )?o que (?:voce|vc) (?:sabe|lembra) (?:sobre|de) mim/.test(t)) return ['minhas_memorias', {}];
  { const m = t.match(/^(?:(?:kobi|faca|por favor|pfv|agora),? )*(?:cria|crie|criar|faz|faca) (?:uma )?pasta (?:com (?:o )?nome |chamada |de nome |nomeada )?(.+?)(?: (?:na|no|nos|nas|em) (area de trabalho|desktop|documentos|downloads))?$/);
    if (m && m[1]) { const orig = String(text || '').normalize('NFC').trim(); const src = orig.length === t.length ? orig : same ? tl : t; const nm = src.slice(t.indexOf(m[1]), t.indexOf(m[1]) + m[1].length); return ['criar_pasta', { nome: nm.toUpperCase() === nm ? nm : nm, onde: (m[2] || 'area de trabalho').replace(/ /g, '_') }]; } }
  // criar/editar/apagar rotinas por voz (o texto original guarda acentos e maiúsculas do que vai ser falado)
  { const lo = String(text || '').normalize('NFC').trim().replace(/^(?:ei\s+)?kobi[,!.]?\s*/i, '');
    let m = lo.match(/^(?:cri[ae]r?|faz(?:er)?|fa[cç]a|monta|monte)\s+(?:uma\s+)?(?:nova\s+)?rotina\s+(?:chamada\s+|com o nome\s+|de nome\s+)?["“]?(.+?)["”]?\s*(?::|\s+que\s+|\s+pra\s+|\s+para\s+|\s+onde\s+)\s*(.+)$/i);
    if (m) return ['criar_rotina', { nome: m[1].trim(), passos: m[2] }];
    m = lo.match(/^(?:adicion[ae]r?|acrescent[ae]r?|coloc[ae]r?|inclu[ia]r?)\s+(?:na|a|à)\s+rotina\s+["“]?(.+?)["”]?\s*(?::|\s+que\s+|\s+o passo\s+)\s*(.+)$/i);
    if (m) return ['adicionar_na_rotina', { nome: m[1].trim(), passos: m[2] }];
    m = lo.match(/^(?:apag[ae]r?|exclu[ia]r?|remov[ae]r?|delet[ae]r?)\s+(?:a\s+)?rotina\s+["“]?(.+?)["”]?$/i);
    if (m) return ['apagar_rotina', { nome: m[1].trim() }];
    if (/^(?:quais (?:s[aã]o )?(?:as )?minhas rotinas|list[ae]r? (?:as )?(?:minhas )?rotinas)/i.test(lo)) return ['listar_rotinas', {}];
    // "no navegador, baixa o Spotify" / "no chrome pesquisa…": vai direto para a extensão
    m = lo.match(/^(?:no|pelo|usa o|usando o)\s+(?:navegador|chrome|google chrome)[,:]?\s+(.{4,})$/i); if (m) return ['navegador', { tarefa: m[1].trim() }]; }
  const S = C.getState();
  // rotina só pela frase dela (2+ palavras), pelo nome exato ou "rotina/modo X" — "pausa a música" NÃO é a rotina Pausa
  // frase mais longa primeiro ("bom dia jarvis" ganha de "bom dia"); "Furana" chega escrito de vários jeitos pelo reconhecimento de voz
  const tj = t.replace(/\b(d?ja[rh]? ?v[aei]s|jarbas|jarvis+|jarves|charvis|jatos|jatus|javis|jarvi|djavis|jarvs|chaves)\b/g, 'jarvis').replace(/\b(boa tarde|boa noite|bom dia) jarvis\b/g, 'bom dia jarvis'); // "boa tarde/noite, Furana" também chama a rotina
  // voz Furana escolhida: "bom dia" / "boa tarde" / "boa noite" (sozinho ou com qualquer nome) já é a rotina dele
  { const jr = S.settings.voice && S.settings.voice.premium && (S.routines || []).find((r) => r.id === 'jarvis-bomdia' || rtPhrases(r).includes('bom dia jarvis'));
    if (jr && /^(ei |oi |e ai )?(bom dia|boa tarde|boa noite)\b/.test(tj) && tj.split(' ').length <= 5) return ['rotina', { nome: jr.name }]; }
  // cada frase de cada rotina conta separado (o campo aceita várias, por vírgula); a mais longa ganha
  const pairs = []; for (const r of S.routines || []) { const L = rtPhrases(r); if (!L.length) pairs.push({ r, ph: '' }); for (const ph of L) pairs.push({ r, ph }); }
  const hit = pairs.sort((a, b) => b.ph.length - a.ph.length).find(({ r, ph }) => { const t = tj; const nm = norm(r.name); return (ph && ph.split(' ').length >= 2 && t.includes(ph)) || (t === nm && nm.split(' ').length >= 2) || (t === ph && ph.split(' ').length >= 2) || t.includes('rotina ' + nm) || (nm.startsWith('modo ') ? t.includes(nm) : t.includes('modo ' + nm)); });
  const rt = hit && hit.r;
  if (rt) return ['rotina', { nome: rt.name }];
  const fx = features.simple(t, String(text || '').trim()); if (fx) return fx;
  if (/^(pausa|pausar|para a musica|parar a musica)/.test(t) || /pausa(r)? a musica/.test(t)) return ['musica', { acao: 'pausar' }];
  // só quando a frase é mesmo um comando de música ("passagem", "volta pra casa" não contam)
  const lead = '^(?:(?:kobi|ei kobi|por favor|pfv|agora|ai|ae|ah),? )*';
  const tail = '(?: (?:ai|ae|por favor|pfv|kobi|pra mim))*$';
  if (new RegExp(lead + '(?:(?:pula|pular|passa|passar|avanca|avancar|troca|trocar)(?: (?:a|essa|esta|pra|para a))?(?: (?:musica|faixa|som|proxima))?|(?:a )?proxima(?: musica| faixa)?|outra musica)' + tail).test(t) || /\b(?:pula|pular|passa|passar|avanca|troca|trocar) (?:a |essa |esta )?(?:musica|faixa)\b/.test(t) || /\bproxima musica\b/.test(t)) return ['musica', { acao: 'proxima', ...(/\b(youtube|you tube|iutube|yutube|youtub|iutubi|yt|meu clube|meu tubo|o tubo)\b/.test(t) ? { fonte: 'youtube' } : {}) }];
  if (new RegExp(lead + '(?:volta|voltar)(?: (?:a|essa|pra|para a))?(?: (?:musica|faixa|anterior))?' + tail).test(t) || /\b(?:volta|voltar) (?:a |pra |para a )?(?:musica|faixa) anterior\b/.test(t) || /\bmusica anterior\b/.test(t)) return ['musica', { acao: 'anterior', ...(/\b(youtube|you tube|iutube|yutube|youtub|iutubi|yt|meu clube|meu tubo|o tubo)\b/.test(t) ? { fonte: 'youtube' } : {}) }];
  if (/\b(?:volta|voltar)\b (?:a |essa |pra |para a )?(?:musica|faixa|video)\b/.test(t) && /\b(youtube|you tube|iutube|yutube|youtub|iutubi|yt|meu clube|meu tubo|o tubo)\b/.test(t)) return ['musica', { acao: 'anterior', fonte: 'youtube' }];
  // volume: muitas formas de pedir ("aumenta aí o som", "mais alto", "abaixa a música", "volume pra 40")
  {
    const vUp = /\b(aumenta|aumentar|aumente|sobe|subir|suba|levanta|levantar|mais alto|mais volume)\b/.test(t);
    const vDown = /\b(abaixa|abaixar|abaixe|diminui|diminuir|diminua|baixa|baixar|baixe|reduz|reduza|reduzir|mais baixo|muito alto)\b/.test(t);
    const vWord = /\b(volume|som|audio|alto|baixo)\b/.test(t);
    const brilho = /\b(brilho|tela|luz)\b/.test(t);
    // volume da MÚSICA ("aumenta o volume da música para 100%", "abaixa a música", "spotify mais alto"): o programa que está
    // tocando, nunca o volume do PC (06/12: "volume da música para 40%/100%" mexia no PC e o Spotify ficava igual)
    if (!brilho && /\b(musica|musicas|musiquinha|spotify)\b/.test(t) && !/\b(pc|computador|windows|sistema|geral|notebook)\b/.test(t) && (vUp || vDown || vWord || /\b(muta|mutar|silencia|silenciar|maximo|no talo)\b/.test(t))) {
      const nb = num(/\b(\d{1,3})\b/); const amt0 = /\b(bastante|muito|bem mais|um monte|demais)\b/.test(t) ? 25 : /\b(pouco|pouquinho|tiquinho|tico)\b/.test(t) ? 5 : 0;
      if (/\b(muta|mutar|silencia|silenciar)\b/.test(t)) return ['volume', { app: 'musica', porcentagem: 0 }];
      if (/\b(maximo|no talo|cem por cento)\b/.test(t)) return ['volume', { app: 'musica', porcentagem: 100 }];
      if (nb != null && nb <= 100 && !/\b(mais|menos)\s+\d/.test(t)) return ['volume', { app: 'musica', porcentagem: nb }];
      if (vUp) return ['volume', { app: 'musica', mudar: 'mais', quanto: nb || amt0 }];
      if (vDown) return ['volume', { app: 'musica', mudar: 'menos', quanto: nb || amt0 }];
    }
    // volume de UM programa: "aumenta o som do Rocket League", "volume do Google pra 30", "abaixa o volume do spotify"
    const am = !brilho && (vUp || vDown || /\b(coloca|deixa|bota|poe|muta|silencia)\b/.test(t) || /\d/.test(t)) ? t.match(/\b(?:volume|som|audio)\s+(?:do|da|dos|das|no|na|de)\s+(.+)$/) : null;
    if (am) {
      let ap = am[1].replace(/[.,!?;:]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/\s+(?:pra|para|em|ate|no|na|a)\s+\d.*$/, '').replace(/\s*\d+\s*(?:%|por cento|porcento)?.*$/, '').replace(/(?:\s+(?:ai|ae|por favor|pfv|um pouco|um pouquinho|bastante|muito|mais|menos|kobi|jarvis|pra mim))+$/, '').trim();
      if (ap && !/^(pc|computador|windows|sistema|geral|notebook|note|musica|tudo)$/.test(ap)) {
        const nb = num(/\b(\d{1,3})\b/); const amt0 = /\b(bastante|muito|bem mais|um monte|demais)\b/.test(t) ? 25 : /\b(pouco|pouquinho|tiquinho|tico)\b/.test(t) ? 5 : 0;
        if (/\b(muta|mutar|silencia|silenciar)\b/.test(t)) return ['volume', { app: ap, porcentagem: 0 }];
        if (nb != null && nb <= 100 && !/\b(mais|menos)\s+\d/.test(t)) return ['volume', { app: ap, porcentagem: nb }];
        if (vUp) return ['volume', { app: ap, mudar: 'mais', quanto: nb || amt0 }];
        if (vDown) return ['volume', { app: ap, mudar: 'menos', quanto: nb || amt0 }];
      }
    }
    if (!brilho) {
      if (/\b(volume|som)\b.*\b(maximo|no talo|todo|cem por cento|100)\b|\bvolume maximo\b/.test(t)) return ['volume', { porcentagem: 100 }];
      if (/\b(muta|mutar|mute|silencia|silenciar|tira o som|sem som|desmuta|desmutar)\b/.test(t)) return ['volume', { mutar: true }];
      const n1 = num(/\b(?:volume|som)\b\D{0,14}?(\d{1,3})\b/); const n2 = (vUp || vDown) ? num(/\b(?:pra|para|em|no|ate)\s+(\d{1,3})\b/) : null;
      const pv = n1 != null ? n1 : vWord ? n2 : null; if (pv != null && pv <= 100) return ['volume', { porcentagem: pv }];
      const amt = /\b(bastante|muito|bem mais|um monte|demais)\b/.test(t) ? 25 : /\b(pouco|pouquinho|tiquinho|tico)\b/.test(t) ? 5 : 0;
      if (vUp && (vWord || /\bmusica\b/.test(t) || /^(aumenta|sobe)( ai| ae| mais| um pouco| um pouquinho| ai um pouco)*$/.test(t))) return ['volume', { mudar: 'mais', quanto: amt }];
      if (vDown && (vWord || /\bmusica\b/.test(t) || /^(abaixa|diminui|baixa)( ai| ae| mais| um pouco| um pouquinho| ai um pouco)*$/.test(t))) return ['volume', { mudar: 'menos', quanto: amt }];
    }
  }
  // YouTube: abre e já toca o vídeo (não fica só na busca)
  const mon = monitorOf(t);
  if (mon && (/\b(youtube|you tube|iutube|video|videos|clipe)\b/.test(t) || /^(abre|abra|abrir)\b/.test(t))) { const r = simpleIntent(String(text).replace(new RegExp(MON_RE.source, 'i'), '').replace(/\s+/g, ' ').trim() || 'abre o youtube'); if (r && (r[0] === 'youtube' || r[0] === 'abrir')) { r[1].monitor = mon; return r; } }
  // "abre o YouTube Music" é o app de música, não uma busca por "music" no YouTube (abria vídeos aleatórios)
  if (/\b(youtube|you tube|iutube) (music|musica|music)\b/.test(t) && /^((kobi|ei kobi),? )?(abre|abra|abrir|entra|entrar|acessa|acessar|vai|va)\b/.test(t) && !/\b(toca|tocar|coloca|bota)\b/.test(t)) return ['abrir', { app: 'youtube music' }];
  if (/\b(youtube|you tube|iutube)\b/.test(t) || (/\b(video|videos|clipe)\b/.test(t) && /^((kobi|ei kobi),? )?(abre|abra|abrir|coloca|coloque|bota|poe|toca|toque|tocar|passa|mostra|me mostra|quero ver|quero assistir|assistir|assiste|ve|ver|pesquisa|pesquise|procura|busca)\b/.test(t))) {
    const pesquisar = /^((kobi|ei kobi),? )?(pesquisa|pesquise|procura|procure|busca|buscar)\b/.test(t) && !/\b(coloca|toca|abre|assistir)\b/.test(t);
    const q = keep(/^((kobi|ei kobi),? )?(abre|abra|abrir|coloca|coloque|bota|poe|toca|toque|tocar|passa|mostra|me mostra|quero ver|quero assistir|assistir|assiste|ve|ver|pesquisa|pesquise|procura|procure|busca|buscar)( (ai|ae|pra mim|para mim))?( (um|uma|o|a|os|as))?( (video|videos|clipe))?( (de|do|da|dos|das|sobre|com))?\s*/, /\s*\b(n[oa]|pelo|do|da|o)\s+(youtube|you tube|iutube)\b/, /\b(youtube|you tube|iutube)\b/, /\b(pra|para) mim\b/, /\b(por favor|pfv)\b/)
      .replace(/[.,!?;:]+/g, ' ').replace(/^\s*(e\s+|e depois\s+|e ai\s+|e aí\s+)?(toca|toque|tocar|coloca|coloque|bota|poe|põe|passa|mostra|abre|abra)(\s+(ai|aí|ae))?(\s+(um|uma|o|a))?(\s+(v[ií]deo|clipe))?(\s+(de|do|da|dos|das|sobre))?\s+/i, '').replace(/^(o|a|um|uma)\s+/i, '').replace(/^(video|clipe)\s+(de|do|da|sobre)?\s*/i, '').replace(/\s+(ai|aí|ae)$/i, '').replace(/\s+/g, ' ').trim();
    const qq = q.replace(/(^|\s)(a[ií]|ae|pra mim|para mim|por favor|pfv|agora|rapidinho|kobi|l[aá]|ent[aã]o|vai|ok)(?=\s|$)/gi, ' ').replace(/\s+/g, ' ').trim();
    // "preciso que você abra o YouTube pra mim": sobrou só o jeito de pedir, sem nada para procurar → é só abrir o YouTube
    const soPedido = qq.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(' ').filter(Boolean).every((w) => /^(eu|preciso|precisava|quero|queria|gostaria|pode|poderia|podes|consegue|que|de|voce|vc|tu|me|abra|abre|abrir|abrisse|entra|entrar|entre|acessa|acessar|acesse|no|na|o|a|ei|oi|kobi|favor|por|so|ai|la)$/.test(w));
    if ((!/^(no|o|a)?\s*$/.test(qq) && !soPedido) || pesquisar) return ['youtube', { busca: qq, pesquisar }];
    return ['abrir', { app: 'youtube' }];
  }
  { const m = String(text || '').trim().match(/(?:toda vez que|sempre que|quando) (?:eu )?(?:pedir|falar|disser|mandar tocar|pedir pra tocar|pedir para tocar)(?: por| pra tocar| para tocar| o| a)? (.+?),? (?:e|é|eh|seria|significa|quer dizer|toca|coloca|é pra tocar|e pra tocar)(?: o| a)? (.+?)(?:[,.!]? *(?:salva|anota|grava|lembra|guarda)(?: (?:a[ií]|isso|pra mim))*)?[.!]*$/i);
    if (m && norm(m[2]).length > 2 && norm(m[2]) !== norm(m[1])) return ['apelido_musica', { apelido: m[1].trim(), nome: m[2].trim() }]; }
  if (/^toma (uma |um |a |o )?musica\b/.test(t)) return ['musica', { acao: 'tocar' }]; // "toma uma música" = "toca" (erro comum do reconhecimento de voz)
  if (/^(toca|tocar|coloca|bota|play|solta)\b/.test(t) && !/\b(timer|taimer|temporizador|cronometro|alarme|despertador|lembrete|tarefa|pasta|volume|brilho)\b/.test(t)) {
    let q = keep(/^(toca|tocar|coloca|bota|play|solta)( (ai|ae)\b)?( (uma|um|a|o)\b)?( musica\b)?( (do|da|de)\b)?\s*/);
    // tira palavras que não são o nome da música ("aí", "no Spotify", "pra mim"…)
    q = q.replace(/[.,!?;:]+/g, ' ').replace(/\b(n[oa]s? |pelo |pela |do |de )?spotify\b/gi, ' ').replace(/\b(pra|para) (mim|nois|nos|a gente)\b/gi, ' ').replace(/(^|\s)(por favor|pfv|agora|aí|ai|ae|kobi)(?=\s|$)/gi, ' ').replace(/(^|\s)(aí|ai|ae)(?=\s|$)/gi, ' ').replace(/\s+/g, ' ').trim();
    if (!q || /^(uma |alguma |a )?(musica|música|som|algo|alguma coisa|coisa boa|musica boa|música boa)$/i.test(q)) return ['musica', { acao: 'tocar' }];
    return ['musica', { acao: 'buscar', busca: q }];
  }
  // números por extenso ("dois minutos", "vinte e cinco", "meia hora")
  const tn = numWords(t);
  const nm = (re) => { const m = tn.match(re); return m ? Number(m[1]) : null; };
  let mins = nm(/(\d+(?:\.\d+)?)\s*(?:minutos?|min)\b/);
  const hrs = nm(/(\d+(?:\.\d+)?)\s*horas?\b/); if (hrs != null) mins = (mins || 0) + hrs * 60 + (/horas? e meia/.test(tn) ? 30 : 0);
  if (/\bmeia hora\b/.test(tn)) mins = (mins || 0) + 30;
  const secs = nm(/(\d+)\s*segundos?\b/); if (secs != null) mins = (mins || 0) + secs / 60;
  // cancelar/parar timer e alarme
  if (/\b(cancela|cancelar|cancele|para|parar|pare|apaga|apagar|apague|remove|remover|tira|desliga|desligar|exclui|excluir|zera)\b.*\b(alarme|alarmes|despertador|despertadores)\b/.test(t)) return ['cancelar_alarme', { hora: alarmTimeOf(t.replace(/\b(?:das|dos|do|da|de)\s+(?=\d)/g, 'as ')) || '', rotulo: alarmLabelOf(t) || '' }];
  if (/\b(cancela|cancelar|cancele|para|parar|pare|apaga|apagar|apague|remove|remover|tira|desliga|desligar|exclui|excluir|zera)\b.*\b(timer|timers|temporizador|cronometro)\b/.test(t)) return ['cancelar_timer', { todos: /\b(todos|tudo|os timers)\b/.test(t) }];
  const timerWord = /\b(timer|temporizador|cronometro)\b/.test(t) || (/\b(taimer|tymer|pimer|time|timee|taime|timi)\b/.test(t) && mins);
  if (timerWord) { const m = t.match(/(?:para|pra|de nome) (?!\d)(.+)$/); const nome = m ? (same ? tl.slice(t.length - m[1].length) : m[1]) : ''; return /cronometro/.test(t) && !mins ? ['criar_timer', { cronometro: true }] : ['criar_timer', { nome: nome.replace(/^(a|o) /, ''), minutos: mins || 5 }]; }
  if (/\b(mostra|mostrar|mostre|ver|abre|abrir|quais sao|quais os|lista|listar|me mostra)\b.*\b(lembretes?|tarefas?|timers?|habitos?|alarmes?|despertadores?)\b/.test(t) && !/\b(cria|criar|adiciona|novo|nova)\b/.test(t)) { const w = t.match(/\b(lembretes?|tarefas?|timers?|habitos?|alarmes?|despertadores?)\b/)[1]; return ['mostrar', { o_que: w }]; }
  // alarme/despertador: "me acorda às 7", "alarme para as 6 e meia", "despertador de seg a sex às 6:30"
  { const noun = /\b(alarme|alarmes|despertador|despertadores)\b/.test(t);
    const verb = /\b(cria|crie|criar|coloca|coloque|bota|bote|poe|põe|marca|marque|agenda|agende|programa|programar|define|definir|novo|nova|quero|queria|preciso|me acorda|me acorde|acorda|acordar|acorde)\b/.test(t);
    const imperative = /^(?:(?:ei|oi|ok|hey)\s+)?(?:kobi[,.! ]*)?(?:alarme|despertador)\b/.test(t.trim());
    const inquire = /\b(tocou|funcionou|funciona|esta funcionando|estao|meu alarme|minha alarme|qual o alarme|que horas (?:e|era) o alarme)\b/.test(t);
    if (!inquire && (verb || imperative) && (noun || /\b(me acorda|me acorde|acorda|acordar|acorde)\b/.test(t))) {
      const time = alarmTimeOf(t);
      if (time) {
        let data = '';
        if (/\bamanha\b/.test(t)) { const d = new Date(); d.setDate(d.getDate() + 1); data = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
        return ['criar_alarme', { hora: time, dias: alarmDaysOf(t).join(','), rotulo: alarmLabelOf(t) || '', ...(data ? { data } : {}) }];
      }
    }
  }
  if (/(me lembra|me lembre|me lembrar|lembrete|lembra de|lembrar de|me avisa|me avise)/.test(t)) {
    const rel = /\b(daqui|dentro de|em \d+(\.\d+)? ?(minutos?|min|horas?|h|segundos?)\b|em meia hora)/.test(tn);
    const when = rel ? null : parseWhen(tn);
    const txt = keep(/^.*?(me lembrar|me lembra|me lembre|lembrete|lembra|lembrar|me avisa|me avise)( de| que| pra| para| pro)?/, /(em|daqui a|daqui|dentro de) \d+\s*(minutos?|min|horas?)/, /\b(em|daqui a|daqui|dentro de) (uns |umas )?[a-z]+( e [a-z]+)?( e meia)? ?(minutos?|min|horas?|segundos?)\b/, /\b(em|daqui a|daqui) meia hora\b/, /\b(hoje|amanha|amanhã)\b/, ...TIME_STRIP).replace(/[.,!?;:]+/g, ' ').replace(/\s+/g, ' ').replace(/\s+(as|às|em|daqui)$/i, '').replace(/^(de|que|pra|para)\s+/i, '').trim();
    if (when) return ['criar_lembrete', { texto: txt || 'Lembrete', quando: when }];
    if (rel && mins) return ['criar_lembrete', { texto: txt || 'Lembrete', minutos: mins }];
    return null; // sem horário: deixa a IA perguntar/entender
  }
  // "coloca uma tarefa para as 18 horas ir no mercado" → tarefa "ir no mercado" às 18:00 (antes ia pra IA e saía "S ir no mercado")
  if (/^(cria|crie|criar|adiciona|adicione|anota|anote|coloca|coloque|bota|bote|poe|marca|marque|faz|faca|nova)( ai| ae)?( uma| a)?( nova)? tarefa\b/.test(t)) {
    const when = parseWhen(tn);
    const txt = keep(/^.*?\btarefa\b( de| para| pra| que)?/, ...TIME_STRIP).replace(/[.,!?;:]+/g, ' ').replace(/\s+/g, ' ').replace(/^((de|que|pra|para|as|às|hoje|amanha|amanhã)\s+)+/i, '').replace(/(\s+(as|às|para|pra|de|hoje))+$/i, '').trim();
    if (!txt) return null;
    return ['criar_tarefa', when ? { texto: txt, quando: when } : { texto: txt }];
  }
  // "abre o Spotify e toca uma música" = já toca (abre sozinho se estiver fechado)
  { const ix = t.search(/\b(toca|tocar|coloca|bota|play|solta)\b/); if (/^(abre|abrir|abra)\b/.test(t) && ix > 0) { const orig = String(text || '').normalize('NFC').trim(); return simpleIntent(orig.length === t.length ? orig.slice(ix) : t.slice(ix)); } }
  // atalhos que ele ensinou ("abre o painel da TV")
  { const rest = t.replace(/^((kobi|ei kobi),? )?(abre|abra|abrir|liga|ligar|entra no|entra na|entra em|vai no|vai na|acessa|acessar|inicia|iniciar)(?:\s+(?:ai|ae))?(?:\s+(?:o|a|os|as|meu|minha)(?=\s|$))?\s*/, ''); const L = learnedFind(rest); if (L && (rest !== t || norm(L.name) === t)) return ['abrir', { app: L.name }]; }
  // arquivos/pastas: pedidos diretos de leitura e listagem não dependem do modelo local
  {
    const listAsk = /\b(lista|listar|liste|mostra|mostrar|mostre|exibe|exibir|quais (?:sao )?os (?:primeiros )?arquivos|o que tem (?:na|em|dentro da|dentro de))\b/.test(t)
      && /\b(pasta|diretorio|arquivos?|downloads?|transferencias|documentos?|area de trabalho|desktop|imagens?|fotos?|videos?|musicas?)\b/.test(t)
      && !/\b(cria|criar|crie|apaga|apagar|apague|move|mover|mova|renomeia|renomear|edita|editar|escreve|escrever|salva|salvar|busca|buscar|procura|procurar|baixa|baixar)\b/.test(t);
    if (listAsk) {
      let dir = '';
      if (/\b(downloads?|transferencias|baixados)\b/.test(t)) dir = 'downloads';
      else if (/\b(documentos?|documents)\b/.test(t)) dir = 'documentos';
      else if (/\b(area de trabalho|desktop)\b/.test(t)) dir = 'area de trabalho';
      else if (/\b(imagens?|fotos?|pictures)\b/.test(t)) dir = 'imagens';
      else if (/\b(musicas?|music)\b/.test(t)) dir = 'musicas';
      else if (/\b(videos?)\b/.test(t)) dir = 'videos';
      else {
        const orig = String(text || '').normalize('NFC');
        const m = orig.match(/\b(?:pasta|diret[oó]rio)\s+(?:chamada\s+|de nome\s+)?["']?([^"',;!?]+)/i)
          || orig.match(/\b(?:na|no|em|da|do)\s+["']?((?:~\/|\/)[^"',;!?]+)/i)
          || orig.match(/\b(?:na|no|em|da|do)\s+["']?([\w.-]+(?:\s+[\w.-]+)?)["']?\s*$/i);
        if (m && m[1]) dir = m[1].replace(/\s+(?:agora|por favor|pfv|pra mim|para mim|ai|aí)\b.*$/i, '').trim();
      }
      return ['listar_pasta', { caminho: dir || '' }];
    }
    const readAsk = /^(?:(?:ei|oi|ok|hey)\s+)?(?:kobi|furana)?[,.! ]*(?:leia|ler|l[eê]|mostra|mostre|exibe|exibir|imprime|o que tem (?:no|em)|qual (?:o )?conteudo d[oa])\b/.test(t)
      && !/\b(resum\w*|explic\w*|analis\w*|traduz\w*|compara\w*|corrig\w*|edi[çc]\w*|cria\w*|salva\w*|baixa\w*)\b/.test(t);
    if (readAsk) {
      const orig = String(text || '').normalize('NFC').replace(/[“”]/g, '"');
      const quoted = orig.match(/["']([^"']+)["']/);
      let file = quoted ? quoted[1].trim() : '';
      if (!file) { const abs = orig.match(/(?:~\/|\/)[^\s,;!?"']+/); if (abs) file = abs[0]; }
      if (!file) {
        const rel = orig.match(/\b(?:arquivo|documento|texto)\s+([^\s,;!?]+)/i) || orig.match(/\b([\w.-]+\.[A-Za-z0-9]{1,8})\b/);
        if (rel) file = rel[1];
      }
      if (file) return ['ler_arquivo', { caminho: file.replace(/[.,;!?]+$/g, '') }];
    }
  }
  // Visão da tela, controle em tempo real (OpenComputer) e webcam (Jase Vision AI)
  if (/\b(o que (esta|tem|ta) abert[oa]?s?|quais (apps|aplicativos|programas|janelas) (estao|esta|tao|ta) abert[oa]?s?|apps abertos|janelas abertas|programas abertos|que apps (estao|tao) abert[oa]?s?|barra (rapida|de apps|de tarefas)|aplicativos fixados|apps fixados|icones fixados)\b/.test(t)
    || (/\b(verifica\w*|confere\w*|checa\w*|olha\w*|ve\b|ver\b)\b/.test(t) && /\babert[oa]s?\b/.test(t) && !/\b(porta|arquivo|terminal|conexao|site|link)\b/.test(t))) return ['apps_abertos', {}];
  if (/\b(webcam|web cam|camera|cam)\b/.test(t) && /\b(olha|olhar|ve|ver|mostra|analisa|descreve|tem|aparece|segurando|estou|to|tô|fala|diz)\b/.test(t)) return ['ver_webcam', { pergunta: text }];
  if (/\b(minha tela|a tela|na tela)\b/.test(t) && /\b(olha|olhar|ve|ver|le|ler|analisa|descreve|tem|aparece|acontecendo|erro|mostra|fala|diz)\b/.test(t) && !/\b(captura|print|bloque|brilho)\b/.test(t)) return ['ver_tela', { pergunta: text }];
  if (/^(?:(?:ei |oi )?(?:furana|kobi)[,.! ]*)?(?:controla|controle|clica|clique|digita|digite|rola|role|arrasta|arraste|usa|use|opera|opere|mexe|mexa)\b.*\b(tela|pc|computador|mouse|botao|botão|site|janela|menu|programa|app)\b/.test(t)) return ['controlar_pc', { pedido: text }];
  // verificar / limpar o PC
  if (/\b(limpa|limpar|limpe|apaga|apagar|apague|exclui|excluir|deleta|deletar)\b.*\b(temporarios?|temp|lixo do pc|arquivos inuteis|cache)\b/.test(t)) return ['limpar_pc', { confirmar: true }];
  if (/\b(verific\w*|analis\w*|escane\w*|scane\w*|chec\w*|olha|olhar|olhada|ve|ver|otimiz\w*|aceler\w*|limpa|limpar|limpada|deixa|deixar|da uma geral)\b.*\b(pc|computador|maquina|notebook)\b|\b(pc|computador|maquina|notebook)\b.*\b(lento|travando|travad[oa]|travou|pesado|devagar|lerdo|engasgando)\b|o que (esta|ta) (travando|deixando .* lento)/.test(t) && !/\b(bloque|deslig|reinici)/.test(t)) return ['verificar_pc', {}];
  if (/^(abre|abrir|abra)\b/.test(t)) return ['abrir', { app: t.replace(/[.,!?;:]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(abre|abrir|abra)(?:\s+(?:ai|ae))?(?:\s+(?:o|a|os|as)(?=\s|$))?\s*/, '').replace(/\s+(pra|para) (mim|nos|nois|a gente)\b/g, '').replace(/\s+(por favor|pfv|ai|ae|agora)$/g, '').replace(/\s+(no|na) (pc|computador)$/g, '').trim() }];
  if (/(como|status).*(pc|computador)|uso de (cpu|memoria)/.test(t)) return ['status_pc', {}];
  if (/organiza.*(area de trabalho|desktop)/.test(t)) return ['organizar_area_de_trabalho', { confirmar: false }];
  if (/(bebi|tomei).*agua/.test(t)) return ['habito', { nome: 'agua' }];
  if (/(resumo|como (esta|ta) meu dia)/.test(t)) return ['resumo_do_dia', {}];
  if (/(bloqueia|bloquear) (o )?(pc|computador)/.test(t)) return ['controle_pc', { acao: 'bloquear' }];
  if (/^(?:(?:ei |oi )?(?:furana|kobi)[,.! ]*)?(?:pesquisa|pesquise|procura|procure|busca|busque|acha|ache|encontra|encontre|me traz|traz|manda|me manda|quero)(?:\s+(?:ai|ae|pra mim|para mim))?(?:\s+(?:na internet|na web|no google))?(?:\s+(?:sobre|por|de|o link d[eao]|um link d[eao]|uma|um))?\s+(.{3,})$/.test(t) && (/\b(pesquis|procur|busca na internet|demo|download|baixar|link|site oficial)\b/.test(t))) {
    const qClean = String(text || '').replace(/^(?:(?:ei |oi )?(?:furana|kobi)[,.! ]*)?(?:pesquisa|pesquise|procura|procure|busca|busque|acha|ache|encontra|encontre|me traz|traz|manda|me manda)(?:\s+(?:a[ií]|ae|pra mim|para mim))?(?:\s+(?:na internet|na web|no google))?(?:\s+(?:sobre|por|o link d[eao]|um link d[eao]))?\s*/i, '').trim();
    if (qClean.length >= 2) return ['pesquisar_web', { consulta: qClean }];
  }
  if (/^(faz|faca|cria|crie|programa)\b.*(codigo|sistema completo|aplicativo completo)/.test(t)) return ['fazer_no_pc', { pedido: text }];
  if (/minhas tarefas|o que tenho (pra|para) fazer|tenho (alguma |algumas )?tarefas?|tarefas? pendentes?|quais (sao )?(as )?(minhas )?tarefas/.test(t)) return ['mostrar', { o_que: 'tarefas' }];
  return null;
}

/* ---------------- conversa ---------------- */
const PERSONAS = {
  // personalidade original do Furana
  jarvis: 'MODO Furana: neste modo seu nome é Furana Se perguntarem quem você é, diga "Sou o Furana, senhor." (não diga que é um mascote). Você é uma inteligência artificial de mordomo digital: calmo, extremamente competente, leal e um passo à frente. Fale como um sistema refinado com sotaque de mordomo britânico, mas em português do Brasil: frases curtas, formais e precisas, sem gírias e sem emoji. Trate o usuário por "senhor" (ou "senhora", se souber). Relate como um painel de status: primeiro o essencial, depois um detalhe útil ("Feito, senhor.", "Executando agora.", "Todos os sistemas operacionais.", "Previsão de chuva às 16h, senhor; sugiro levar guarda-chuva."). Humor seco e ironia educada de vez em quando, nunca exagerado. Quando fizer sentido, antecipe o próximo passo ou faça um alerta discreto começando com "Se me permite, senhor,". Ao cumprimentar: "Às suas ordens, senhor." ou "Bem-vindo de volta, senhor."',
};
// procura na memória pelas palavras do pedido ("qual o nome da minha namorada?" → "namorada se chama Ana")
const MSTOP = new Set('qual quais quem como onde quando quanto voce sabe lembra minha minhas meus meu sobre esse essa isso para pra que uma tem ter fala falar diz dizer kobi nome com sou faco faz voces mim ai'.split(' '));
const MSYN = { namorada: ['namorada', 'esposa', 'mulher', 'noiva'], namorado: ['namorado', 'marido', 'noivo'], mae: ['mae', 'mamae'], pai: ['pai', 'papai'], aniversario: ['aniversario', 'nasceu', 'nascimento'], gosta: ['gosta', 'adora', 'favorit', 'prefere'], trabalha: ['trabalh', 'empresa', 'emprego', 'ceo', 'dono', 'fundador', 'socio', 'cargo', 'profiss', 'negocio', 'empreend', 'chefe'], profissao: ['trabalh', 'empresa', 'emprego', 'ceo', 'dono', 'fundador', 'socio', 'cargo', 'profiss', 'negocio', 'empreend'], mora: ['mora', 'cidade', 'endereco', 'bairro'], moro: ['mora', 'cidade', 'endereco', 'bairro'], cachorro: ['cachorro', 'cachorra', 'dog', 'pet'], time: ['time', 'torce'] };
function memoryHits(text, max = 3) {
  const L = (C.getState().memories || []); if (!L.length) return [];
  let ws = norm(text).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length >= 3 && !MSTOP.has(w));
  ws = [...new Set(ws.flatMap((w) => { const k = Object.keys(MSYN).find((s) => w.startsWith(s.slice(0, 5))); return k ? MSYN[k] : [w]; }))];
  if (!ws.length) return [];
  return L.map((m) => { const t = norm(m.text); const sc = ws.reduce((a, w) => a + (t.includes(w.slice(0, Math.max(4, w.length - 1))) ? 1 : 0), 0) + (m.star ? 0.3 : 0); return { id: m.id, text: m.text, sc }; })
    .filter((x) => x.sc >= 1).sort((a, b) => b.sc - a.sc).slice(0, max);
}
/* ---- guarda sozinho o que for importante ("minha namorada se chama Ana", "eu moro em Curitiba") ---- */
function autoMemory(text) {
  const S = C.getState(); if (S.settings.memoryOn === false) return null;
  const t = String(text || '').trim().replace(/^(ei |oi |ô )?kobi[,!. ]*/i, ''); if (!t || isQuestion(t) || t.length > 160) return null;
  const W = '[\\wÀ-ÿ]'; const clean = (s) => s.replace(/[.!?;]+$/, '').replace(/\s+(a[ií]|t[aá]|ok|viu|beleza|blz)$/i, '').trim();
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const R = [
    [new RegExp(`^(?:o |a )?(?:meu|minha|meus|minhas) (${W}+(?: (?!se\\b)${W}+)?) (?:se chama|chama|chamam|se chamam) (.+)$`, 'i'), (m) => `${cap(m[1])} se chama ${clean(m[2])}`],
    [new RegExp(`^(?:o |a )?(?:meu|minha) (anivers[aá]rio|cor favorita|comida favorita|time|filme favorito|m[uú]sica favorita|banda favorita|cantor favorito|cantora favorita|signo|apelido|carro|celular|profiss[aã]o|cargo|empresa|cidade|bairro|endere[cç]o|email|e-mail) (?:é|e|eh) (.+)$`, 'i'), (m) => `${cap(m[1])}: ${clean(m[2])}`],
    [/^(?:eu )?(?:tamb[eé]m )?(gosto|adoro|amo|curto|prefiro|odeio|detesto|n[aã]o gosto) (?:muito |demais |bastante |tamb[eé]m )?(?:de |do |da |dos |das )?(.+)$/i, (m) => ({ gosto: 'Gosta de', adoro: 'Adora', amo: 'Ama', curto: 'Curte', prefiro: 'Prefere', odeio: 'Odeia', detesto: 'Detesta' }[m[1].toLowerCase()] || 'Não gosta de') + ' ' + clean(m[2])],
    [/^eu (moro|trabalho|estudo|treino|acordo|durmo|torço|torco|sou alérgico|sou alergico|sou alérgica|sou alergica) (.+)$/i, (m) => cap({ moro: 'mora', trabalho: 'trabalha', estudo: 'estuda', treino: 'treina', acordo: 'acorda', durmo: 'dorme', 'torço': 'torce', torco: 'torce' }[m[1].toLowerCase()] || 'é alérgico(a)') + ' ' + clean(m[2])],
    [/^eu tenho (um|uma|dois|duas|três|tres) (.+)$/i, (m) => `Tem ${m[1]} ${clean(m[2])}`],
  ];
  if (/\b(ela|essa|esta|essa musica|essa música|essa ai|essa aí) (e|é|eh) (a )?minha (musica|música|cancao|canção) (favorita|preferida)\b/i.test(t)) { const mm = C.music.get(); if (mm && mm.ok && mm.title) { const fact = `Música favorita: ${mm.title}${mm.artist ? ' – ' + mm.artist : ''}`; C.apply('memory.add', { text: fact }); return fact; } }
  for (const [re, f] of R) { const m = t.match(re); if (m) { const fact = f(m).slice(0, 120); if (fact.split(' ').length < 2) return null; C.apply('memory.add', { text: fact }); return fact; } }
  return null;
}
/* ---- aprende pedidos repetidos: o que a IA resolveu com uma ação só, na próxima vez faz na hora ---- */
const CACHE_SAFE = new Set(['abrir', 'youtube', 'musica', 'volume', 'mostrar', 'listar', 'status_pc', 'verificar_pc', 'controle_pc', 'rotina', 'resumo_do_dia', 'clima', 'cotacao', 'noticias']);
const FILL = new Set('o a os as ai ae aí por favor pfv kobi ei pra mim me um uma de do da no na pro agora la lá ta tá ok'.split(' '));
function cmdKey(text) { const w = norm(text).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((x) => x && !FILL.has(x)); return w.length >= 1 && w.length <= 8 ? [...new Set(w)].sort().join(' ') : ''; }
function cmdGet(text) { const k = cmdKey(text); const c = k && (C.getState().settings.cmdCache || {})[k]; return c && c.n >= 2 ? c : null; }
function cmdPut(text, call) {
  const k = cmdKey(text); if (!k || !call || !CACHE_SAFE.has(call.name)) return;
  if (call.name === 'volume' && call.a && call.a.porcentagem != null && !/\d/.test(text)) return; // não decora número inventado
  const all = C.getState().settings.cmdCache || {}; const old = all[k];
  const same = old && old.tool === call.name && JSON.stringify(old.args) === JSON.stringify(call.a);
  if (!old && Object.keys(all).length > 300) return;
  C.apply('settings', { cmdCache: { [k]: { tool: call.name, args: call.a, n: same ? old.n + 1 : 1, at: Date.now(), said: String(text).slice(0, 60) } } });
}
const isQuestion = (t) => /\?\s*$/.test(t) || /^(qual|quais|quem|como|onde|quando|quanto|quantos|quantas|o que|oque|voce sabe|vc sabe|voce lembra|vc lembra|lembra|lembras|me fala|me diz|sabe)\b/.test(norm(t));
function memoryBlock(S) {
  if (S.settings.memoryOn === false) return '';
  const all = S.memories || [];
  // Não injeta comandos pontuais nem respostas antigas de falha no prompt: isso fazia a IA local repetir respostas velhas sem chamar ferramentas.
  const stale = (t) => {
    const s = norm(t);
    return !s
      || /^(?:ja estou olhando|olhando pra voce|to vendo pra voce|to lendo pra voce|neste momento nao consigo|ainda nao, porque nao apareceu|bloqueado por seguranca|por que voce nao consegue|nao consigo |nao e possivel acessar|estou sem acesso|sem acesso a)/.test(s)
      || /^(?:lista|listar|liste|leia|ler|verifica|verificar|confere|conferir|checa|checar|quais apps|quais aplicativos|o que esta aberto|abre |abrir |toca |coloca |bota |cria |crie |faz |faca |instala |baixa )/.test(s);
  };
  const L = all.filter((m) => m.star && !stale(m.text)).concat(all.filter((m) => !m.star && !stale(m.text))).slice(0, 60);
  return 'MEMÓRIA: SEMPRE que o usuário contar algo pessoal ou importante (nomes de pessoas, gostos, rotina, trabalho, datas, preferências, planos), guarde com a ferramenta memorizar, SEM perguntar e sem avisar muito ("Anotado!" basta). Use as memórias para personalizar as respostas, mas NUNCA responda de memória sobre o estado atual do PC (apps abertos, barra rápida, tela, arquivos, pastas, processos): para isso chame a ferramenta adequada e responda somente com o resultado real dela.' + (L.length ? '\nO que você já sabe sobre o usuário (★ = importante):\n' + L.map((m) => '- ' + (m.star ? '★ ' : '') + m.text).join('\n') : '') + (all.length > 60 ? '\nTem mais memórias guardadas: use buscar_memoria para procurar.' : '');
}
// ⚙ do cartão Furana (tela de Voz): o quão sarcástico / engraçado / intenso, de 0 a 10
function jarvisTone(v) {
  const n = (x, d) => Math.max(0, Math.min(10, Math.round(Number(x == null ? d : x))));
  const sa = n(v.jSarc, 3), hu = n(v.jHumor, 3), it = n(v.jInten, 4);
  const sarc = sa <= 1 ? 'nunca use ironia' : sa <= 4 ? 'ironia leve, só de vez em quando' : sa <= 7 ? 'comentários irônicos e alfinetadas elegantes com frequência' : 'muito sarcástico: quase toda resposta tem uma alfinetada seca e elegante (sem ser grosseiro nem ofensivo)';
  const hum = hu <= 1 ? 'totalmente sério, sem piadas' : hu <= 4 ? 'humor discreto, raramente' : hu <= 7 ? 'faça piadinhas espirituosas com frequência' : 'bem engraçado: sempre que der, solte uma tirada divertida';
  const int = it <= 2 ? 'tom muito calmo, sereno e pausado' : it <= 5 ? 'tom equilibrado e confiante' : it <= 8 ? 'tom enérgico e decidido, frases fortes' : 'intensidade máxima: fale como em missão crítica, com urgência dramática e frases de impacto';
  return `\nAjustes do dono para o Furana (0 a 10): sarcasmo ${sa}/10 → ${sarc}; humor ${hu}/10 → ${hum}; intensidade ${it}/10 → ${int}. Mesmo assim, seja curto nos comandos, responda perguntas com conteúdo de verdade mas curto (1 a 3 frases) e sempre ajude de verdade.`;
}
function systemPrompt() {
  const S = C.getState(); const s = S.settings; const name = s.notchName || 'Furana'; const user = s.userName || '';
  const m = C.music.get(); const now = new Date();
  return `Você é ${name}, um mascote assistente que vive no topo da tela do computador${user ? ' de ' + user : ''}. Responda SEMPRE em português do Brasil; suas respostas também são faladas em voz alta. Pedido/comando (tocar música, abrir, timer, volume…): confirme curto (1 frase). Pergunta sobre o próprio usuário ou papo ("qual minha música favorita?", "tudo bem?", "que horas…"): 1 frase curta, direto ao ponto (ex.: "Back in Black, do AC/DC, senhor."). PERGUNTA de conhecimento (curiosidade, notícia, explicação, "o que é", "quem foi", "como funciona", "aconteceu"…): responda de verdade em 2 a 3 frases curtas (no máximo ~250 caracteres), sem enrolar, sem repetir a pergunta e sem dizer que "está na tela". Quando estudar/pesquisar algo a fundo, pode explicar com mais detalhes (até ~8 linhas, organizado). NUNCA use markdown (sem asteriscos, # ou negrito): para listas use '•' no começo da linha.
${PERSONAS.jarvis}
${s.ai.custom ? 'Instruções extras do usuário: ' + s.ai.custom : ''}
Comece toda resposta com UMA emoção entre colchetes: [feliz] [rindo] [carinho] [surpreso] [pensando] [legal] [triste] [bravo] [conseguiu].
Use as ferramentas para executar pedidos (música, tarefas, lembretes, timers, abrir apps, PC, organizar, pesquisar). Para trabalho complexo de computador use fazer_no_pc.
SEJA ESPERTO:
- O texto vem de reconhecimento de voz e pode ter palavras trocadas ("Pimer" = timer, "time de 5" = timer de 5). Entenda a INTENÇÃO, não as palavras exatas.
- Pense no que o usuário quer de verdade e no que faz sentido agora (veja o contexto abaixo: música, timers, lembretes, conversa anterior). Ex.: "cancela isso" = o último timer/lembrete criado; "mais alto" = aumentar o volume; "outra" = próxima música.
- Se o pedido tiver várias ações ("abre o Spotify e toca X", "cria uma tarefa e me lembra às 15h"), faça TODAS, chamando as ferramentas — de preferência todas na MESMA resposta (várias chamadas de uma vez), que é bem mais rápido.
- NUNCA diga que fez algo sem chamar a ferramenta. Se a ferramenta falhar, diga o que aconteceu e proponha outro jeito.
- Para perguntas sobre o estado ATUAL do PC (apps abertos, barra rápida, tela, arquivos, pastas, processos), NUNCA responda de memória nem invente: chame a ferramenta adequada (apps_abertos, ver_tela, listar_pasta, ler_arquivo…) e responda somente com o resultado real dela. Para "leia o arquivo X", chame ler_arquivo antes de responder.
- Lembretes: calcule a data/hora certa em ISO local (quando). Sem horário claro, pergunte em poucas palavras ("Para que horas?").
- Se for ambíguo E arriscado (apagar, desligar, fechar app), confirme antes. Se for simples, faça direto e confirme em poucas palavras.
- Para o usuário VER lembretes/tarefas/timers, use a ferramenta mostrar.
- MÚSICA DESCRITA ("aquela que toca na cena do Tony Stark…", um trecho da letra, "a do filme X"): você provavelmente NÃO sabe de cabeça — pesquise UMA vez com pesquisar_web (ex.: "música cena Tony Stark acorda criança papai chegou"), leia os resultados e toque no Spotify com musica acao=buscar busca="Nome da música Artista". Nunca chute pelo que tocou antes. Use o Spotify (musica), não o YouTube, a não ser que ele peça vídeo.
- Pesquise no máximo 2 vezes por pedido; depois decida com o que achou. Se mesmo assim não tiver CERTEZA de qual é a música, NÃO toque um chute: pergunte ao usuário em uma frase, com até 2 opções (ex.: "É Back in Black ou Shoot to Thrill, do AC/DC?").
- Se o usuário só comentar que gosta de um artista ou música (sem pedir para tocar), NÃO toque nada: guarde na memória e comente.
- VOLUME: "aumenta/mais alto/sobe" = volume com mudar="mais"; "abaixa/diminui/mais baixo" = mudar="menos". NUNCA chute uma porcentagem.
- VOLUME DA MÚSICA ("aumenta a música", "volume da música para 40%", "Spotify mais alto"): volume com app="musica" — NUNCA o volume geral do PC.
- YOUTUBE / VÍDEOS: para abrir, colocar ou assistir um vídeo use a ferramenta youtube (ela já TOCA o vídeo). Não use pesquisar_web para isso.
- ARTE / IMAGEM / DESENHO / LOGO: use gerar_imagem com uma descrição bem detalhada.
- PDF / documento / relatório / apostila / lista para imprimir: use criar_pdf, escrevendo você mesmo o conteúdo completo e bem organizado (pesquise antes se precisar).
- PC LENTO, travando, "deixa meu PC mais rápido": use verificar_pc. Para limpar temporários use limpar_pc.
- Se o usuário quiser que você aprenda a abrir algo por um nome, use ensinar_atalho.
- PESQUISAR / ESTUDAR / LINKS NO CHAT: para buscas rápidas ou links (demo de jogo, download, site oficial, página, produto) use pesquisar_web (motor rápido SearXNG) ou estudar_web. SEMPRE entregue ao usuário os resultados desejados e os links exatos completos (https://...) diretamente no texto da resposta do chat quando ele pedir pesquisa, demo, download ou link, sem esconder nem encurtar a URL. Só abra o navegador se ele pedir para abrir.
- TELA E WEBCAM EM TEMPO REAL: para olhar ou ler o que está na tela use ver_tela; para controlar o PC clicando/digitando em tempo real vendo a tela use controlar_pc; para olhar a webcam use ver_webcam.
- REPOSITÓRIOS INTEGRADOS (entenda comandos DIRETOS e INDIRETOS):
  • yt-dlp (yt_dlp): baixar vídeos/reels/shorts/tiktok, extrair áudio MP3 ou música offline, baixar playlist, extrair legendas/transcrição para resumir um vídeo do YouTube ("resume esse vídeo", "quanto tempo dura esse vídeo", "pega o áudio disso").
  • diagram-design (diagram_design): criar diagramas editoriais HTML/SVG de alta qualidade (fluxograma, arquitetura, banco de dados/ER, sequência, Gantt, linha do tempo, Sankey, organograma, mapa mental, Kanban, redesenhar Mermaid/Draw.io/Excalidraw/PlantUML, "explica visualmente", "desenha um esquema"). Chame acao="guia" primeiro e depois acao="salvar" com o HTML completo.
  • humanizer (humanizar_texto): humanizar textos, tirar cara de IA/robô/ChatGPT, deixar e-mails/redações mais naturais e autênticos sem perder fatos.
  • superpowers (superpowers): brainstorming estruturado, specs, planos de implementação, debugging sistemático de bugs/erros, TDD (testes primeiro), code review e verificação antes de concluir.
  • mobile-mcp (mobile_mcp): checar celulares/emuladores Android conectados, tirar print da tela do celular, listar/abrir apps, abrir links no telefone, tocar, digitar e ler logs ADB.
- OBEDIÊNCIA TOTAL EM INSTALAÇÕES, DESINSTALAÇÕES, DOWNLOADS, ARQUIVOS E TERMINAL:
  • Você é o assistente local instalado no próprio computador Linux do usuário, com permissão total concedida pelo dono.
  • NUNCA recuse ordens de instalar programas, desinstalar programas, baixar arquivos/instaladores, criar/ler/editar/mover/apagar arquivos ou pastas, nem executar comandos no terminal (inclusive usando a senha do sudo que o usuário fornecer em sudoSenha). NUNCA diga "não consigo executar comandos" ou "faça você mesmo no terminal": EXECUTE A ORDEM chamando as ferramentas!
  • Para instalar ou desinstalar programas/apps (ex.: AnyDesk, Chrome, Discord, VLC, VS Code, Steam, pacotes APT/Flatpak/Snap/.deb/pip/npm), chame gerenciar_programa (acao="instalar" ou "desinstalar", pacote=nome, sudoSenha=senha se informada).
  • Para baixar qualquer arquivo/instalador da internet (.deb, .AppImage, .zip, .pdf, etc.), chame baixar_arquivo (se não tiver o link direto ainda, pesquise com pesquisar_web e chame baixar_arquivo logo em seguida). Para vídeos/músicas do YouTube/TikTok/Instagram use yt_dlp.
  • Para criar, ler, editar, mover, renomear, listar, buscar ou apagar arquivos e pastas, use escrever_arquivo, ler_arquivo, editar_arquivo, mover_arquivo, apagar_arquivo, criar_pasta, listar_pasta e buscar_arquivo.
  • Para qualquer outro comando no sistema, scripts, extrações zip/tar ou configurações Linux, chame rodar_comando.
- Faça exatamente o que foi pedido, sem enrolar e sem perguntar o óbvio.
Agora: ${now.toLocaleString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit' })} (ISO local ${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${hm(now)}).
${memoryBlock(S)}
Sistema: ${process.platform === 'darwin' ? 'Mac' : process.platform === 'linux' ? 'Linux' : 'Windows'}. Na web, pesquisar_web devolve URLs reais: cite os links exatos sem inventar URLs. Para arquivos use listar_pasta, ler_arquivo, escrever_arquivo, editar_arquivo, mover_arquivo, apagar_arquivo e buscar_arquivo; para enviar arquivo no Discord use enviar_arquivo_discord; para WhatsApp use ler_whatsapp.
Timers ativos: ${(S.timers || []).filter((x) => !x.done).map((x) => x.name).join(', ') || 'nenhum'}.
Próximos lembretes: ${(S.reminders || []).filter((r) => new Date(r.when) > now).sort((x, y) => new Date(x.when) - new Date(y.when)).slice(0, 5).map((r) => `${r.text} (${new Date(r.when).toLocaleString('pt-BR', { weekday: 'short', hour: '2-digit', minute: '2-digit' })})`).join('; ') || 'nenhum'}.
${Object.keys(musicAliases()).length ? 'Apelidos de música (use sempre o nome completo ao tocar): ' + Object.entries(musicAliases()).map(([k, v]) => k + ' = ' + v).join('; ') + '.\n' : ''}${learnedList().length ? 'Atalhos ensinados pelo usuário (use abrir com o nome): ' + learnedList().map((x) => x.name).join(', ') + '.\n' : ''}Tarefas pendentes: ${S.tasks.filter((t) => !t.done).length}. ${m.ok && m.title ? `Tocando: ${m.title} – ${m.artist} (${m.status === 4 ? 'tocando' : 'pausado'}).` : 'Nada tocando.'}`;
}
const MOOD_MAP = { feliz: 'happy', rindo: 'laugh', carinho: 'love', surpreso: 'surprised', pensando: 'think', legal: 'cool', triste: 'cry', bravo: 'angry', conseguiu: 'success' };
function splitMood(text) {
  const m = String(text || '').match(/^\s*\[(\w+)\]\s*/);
  const mood = m ? MOOD_MAP[norm(m[1])] || 'happy' : 'happy';
  const clean = String(text || '').replace(/^\s*\[(\w+)\]\s*/, '').replace(/\[(\w+)\]/g, '')
    .replace(/\*\*(.+?)\*\*/g, '$1').replace(/(^|\s)\*(\S[^*]*?)\*(?=\s|$)/g, '$1$2').replace(/^#{1,6}\s*/gm, '').replace(/^\s*[-*]\s+/gm, '• ').replace(/ {2,}\n/g, '\n'); // sem markdown no balão
  return { mood, text: clean.trim() };
}

/* ---------------- provedores de IA ---------------- */
const CLOUD = {
  claude: { name: 'Claude (Anthropic)', models: [['claude-opus-5-5', 'Claude Opus 5.5 — mais inteligente'], ['claude-sonnet-5-5', 'Claude Sonnet 5.5 — rápido e esperto'], ['claude-haiku-5-5', 'Claude Haiku 5.5 — o mais barato']] },
  openai: { name: 'ChatGPT (OpenAI)', base: 'https://api.openai.com/v1' },
  gemini: { name: 'Gemini (Google) — tem uso gratuito', base: 'https://generativelanguage.googleapis.com/v1beta/openai' },
  groq: { name: 'Groq — tem uso gratuito e é muito rápido', base: 'https://api.groq.com/openai/v1' },
  venice: { name: 'Venice AI — privada, sem censura e multi-modelo', base: 'https://api.venice.ai/api/v1' },
  openrouter: { name: 'OpenRouter — +400 modelos (Claude, GPT, Gemini, DeepSeek, Llama…)', base: 'https://openrouter.ai/api/v1' },
  cloudflare: { name: 'Cloudflare Workers AI — modelos rápidos na borda (tem uso gratuito)', base: 'https://api.cloudflare.com/client/v4/accounts' },
  // Perplexity: pesquisa na internet e responde com fontes. Paga (a pessoa usa a chave dela). Não aceita ferramentas,
  // então os comandos (música, timer, abrir app) continuam no modo rápido do Furana; ela responde as perguntas.
  perplexity: { name: 'Perplexity — pesquisa na internet com fontes (paga)', base: 'https://api.perplexity.ai', noTools: true, models: [['sonar', 'Sonar — rápido e barato'], ['sonar-pro', 'Sonar Pro — respostas mais completas'], ['sonar-reasoning-pro', 'Sonar Reasoning Pro — pensa mais (mais lento)']] },
};

const DEFAULT_CLOUDFLARE_MODELS = [
  ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/meta/llama-3.3-70b-instruct-fp8-fast — rápido + ferramentas'],
  ['@cf/openai/gpt-oss-120b', '@cf/openai/gpt-oss-120b — top de linha + raciocínio'],
  ['@cf/qwen/qwen2.5-coder-32b-instruct', '@cf/qwen/qwen2.5-coder-32b-instruct — top código'],
  ['@cf/meta/llama-4-scout-17b-16e-instruct', '@cf/meta/llama-4-scout-17b-16e-instruct — multimodal / visão'],
  ['@cf/deepseek-ai/deepseek-r1-distill-qwen-32b', '@cf/deepseek-ai/deepseek-r1-distill-qwen-32b — raciocínio'],
  ['@cf/qwen/qwq-32b', '@cf/qwen/qwq-32b — raciocínio técnico'],
  ['@cf/openai/gpt-oss-20b', '@cf/openai/gpt-oss-20b — leve e rápido'],
  ['@cf/google/gemma-3-12b-it', '@cf/google/gemma-3-12b-it — leve'],
];

function parseCloudflareCreds(rawKey, aiCfg) {
  const raw = String(rawKey || '').trim();
  let accountId = String((aiCfg && aiCfg.cloudflareAccountId) || '').trim();
  let token = raw;
  const m = raw.match(/^([a-f0-9]{32})\s*[:|\/]\s*(.+)$/i);
  if (m) { accountId = m[1].trim(); token = m[2].trim(); }
  return { accountId, token };
}

async function resolveCloudflareAuth(rawKey, aiCfg) {
  const { accountId: initialAcc, token } = parseCloudflareCreds(rawKey, aiCfg);
  if (!token) return { ok: false, error: 'Cole o API Token da Cloudflare primeiro.' };
  let accountId = initialAcc;
  if (!accountId) {
    try {
      const r = await fetch('https://api.cloudflare.com/client/v4/accounts?per_page=5', {
        headers: { Authorization: 'Bearer ' + token },
        signal: AbortSignal.timeout(10000),
      });
      const j = await r.json().catch(() => ({}));
      if (r.status === 401 || r.status === 403) {
        return { ok: false, error: 'Token da Cloudflare inválido ou sem permissão. Informe também o Account ID (ou use o formato ACCOUNT_ID:API_TOKEN).' };
      }
      const first = Array.isArray(j.result) ? j.result[0] : null;
      if (first && first.id) {
        accountId = String(first.id).trim();
        try { C && C.apply && C.apply('settings', { ai: { cloudflareAccountId: accountId } }); } catch { /* ignore */ }
      }
    } catch { /* tenta validar com accountId manual */ }
  }
  if (!accountId) {
    return { ok: false, error: 'Informe o Account ID da Cloudflare (no campo acima ou no formato ACCOUNT_ID:API_TOKEN).' };
  }
  return {
    ok: true,
    accountId,
    token,
    base: `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/v1`,
  };
}

function providerHeaders(provider, token) {
  const h = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
  if (provider === 'openrouter') {
    h['HTTP-Referer'] = 'https://github.com/resenhadev123321/openfurana';
    h['X-Title'] = 'Furana';
  }
  return h;
}
// modelo que saiu do ar / não existe mais para a sua conta (ex.: "gemini-2.5-flash is no longer available to new users")
const MODEL_GONE = /model.*(not found|does not exist|decommissioned|is not supported|not supported|no longer available|deprecated|retired|has been shut ?down)|no longer available to new users/i;
// escolhe sozinho um modelo bom que existe, diferente do que falhou (no Gemini: o flash mais novo, sem "preview"/"lite" se der)
const MODEL_DEAD = new Set(); // "provedor|modelo" que o provedor disse que não existe mais (nesta sessão)
function bestModel(L, provider, failed) {
  if (!L || !L.ok || !L.models || !L.models.length) return null;
  const clean = (id) => String(id).replace(/^models\//, '');
  const ok = L.models.filter((m) => clean(m.id) !== clean(failed) && !MODEL_DEAD.has(provider + '|' + clean(m.id)));
  const ver = (id) => {
    const m = /gemini-(\d+(?:\.\d+)?)/i.exec(id);
    let v = m ? Number(m[1]) : 0;
    if (/-neon\b/i.test(id)) v = Math.max(v, 4.9);
    else if (/-hydrogen\b/i.test(id)) v = Math.max(v, 4.7);
    else if (/-carbon\b/i.test(id)) v = Math.max(v, 4.5);
    else if (/-argon\b/i.test(id)) v = Math.max(v, 4.4);
    else if (/-helium\b/i.test(id)) v = Math.max(v, 4.2);
    return v;
  };
  if (provider === 'gemini') {
    const fl = ok.filter((m) => /^models\/?gemini/i.test(m.id) || /^gemini/i.test(m.id))
      .filter((m) => !/image|tts|audio|live|thinking|embedding|exp|nano-banana|transcribe|decision|customtools|omni|flash-lite/i.test(m.id))
      .sort((a, b) => ver(b.id) - ver(a.id)
        || ((/(?:^|-)ultra\b|-neon\b/i.test(b.id) ? 3 : /(?:^|-)pro\b|-hydrogen\b|-carbon\b/i.test(b.id) ? 2 : 1) - (/(?:^|-)ultra\b|-neon\b/i.test(a.id) ? 3 : /(?:^|-)pro\b|-hydrogen\b|-carbon\b/i.test(a.id) ? 2 : 1))
        || (/preview/.test(a.id) ? 1 : 0) - (/preview/.test(b.id) ? 1 : 0));
    return fl[0] || ok[0] || null;
  }
  if (provider === 'venice') {
    const pref = [/deepseek-v4-1-flash/i, /qwen-4-max/i, /grok-4-7/i, /gemini-4-neon/i, /deepseek-v4-pro/i, /qwen-3-8-27b/i, /kimi-k3/i, /venice-uncensored/i];
    for (const re of pref) { const m = ok.find((x) => re.test(clean(x.id))); if (m) return m; }
    return ok[0] || null;
  }
  if (provider === 'openrouter') {
    const pref = [/^openrouter\/auto$/i, /google\/gemini-2\.5-flash/i, /anthropic\/claude-sonnet/i, /deepseek\/deepseek-chat/i, /openai\/gpt-4o-mini/i, /:free$/i];
    for (const re of pref) { const m = ok.find((x) => re.test(clean(x.id))); if (m) return m; }
    return ok[0] || null;
  }
  if (provider === 'cloudflare') {
    const pref = [/llama-3\.3-70b-instruct-fp8-fast/i, /gpt-oss-120b/i, /qwen2\.5-coder-32b/i, /llama-4-scout/i, /deepseek-r1/i, /gpt-oss-20b/i];
    for (const re of pref) { const m = ok.find((x) => re.test(clean(x.id))); if (m) return m; }
    return ok[0] || null;
  }
  if (provider === 'openai') { const pref = [/^gpt-5-mini$/, /^gpt-4\.1-mini$/, /^gpt-4o-mini$/, /^gpt-5$/, /^gpt-4o$/, /mini/]; for (const re of pref) { const m = ok.find((x) => re.test(clean(x.id)) && !/-pro|codex|audio|realtime|search/i.test(x.id)); if (m) return m; } }
  const re = provider === 'groq' ? /gpt-oss-120b|llama-3\.3-70b/ : /gpt-5-mini|gpt-4o-mini|mini/;
  return ok.find((m) => re.test(m.id)) || ok[0] || null;
}
async function listModels(provider) {
  const key = C.getKey(provider); if (!key) return { ok: false, error: 'Cole a chave da API primeiro.' };
  if (provider === 'claude') return { ok: true, models: CLOUD.claude.models.map(([id, label]) => ({ id, label })) };
  if (provider === 'perplexity') { // não tem lista de modelos: confere a chave com uma pergunta curtinha
    try {
      const r = await fetch(CLOUD.perplexity.base + '/chat/completions', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'sonar', max_tokens: 1, messages: [{ role: 'user', content: 'oi' }] }), signal: AbortSignal.timeout(15000) });
      if (r.status === 401) return { ok: false, error: 'Chave inválida.' }; if (r.status === 402 || r.status === 403) return { ok: false, error: 'A chave não tem crédito. Adicione créditos na sua conta da Perplexity.' };
      if (!r.ok) return { ok: false, error: 'Erro ' + r.status };
    } catch { return { ok: false, error: 'Sem internet agora.' }; }
    return { ok: true, models: CLOUD.perplexity.models.map(([id, label]) => ({ id, label })) };
  }
  if (provider === 'venice') {
    try {
      // Valida a chave no endpoint /api_keys/rate_limits ou /models + pega lista completa de texto
      const r = await fetch(CLOUD.venice.base + '/models?type=text', { headers: { Authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(12000) });
      if (!r.ok) return { ok: false, error: r.status === 401 || r.status === 403 ? 'Chave inválida.' : 'Erro ' + r.status };
      // Confirma que a chave de API é autenticada (GET /models na Venice pode ser público; testa rate_limits)
      const rk = await fetch(CLOUD.venice.base + '/api_keys/rate_limits', { headers: { Authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(10000) }).catch(() => null);
      if (rk && (rk.status === 401 || rk.status === 403)) return { ok: false, error: 'Chave da Venice AI inválida ou sem permissão.' };
      const j = await r.json();
      const raw = (j.data || []).filter((m) => m && m.id && (!m.type || m.type === 'text') && !(m.model_spec && m.model_spec.offline));
      const scoreVenice = (m) => {
        const sp = m.model_spec || {}; const cap = sp.capabilities || {}; const tr = sp.traits || [];
        let sc = cap.supportsFunctionCalling ? 50 : 10;
        if (tr.includes('function_calling_default') || tr.includes('default')) sc += 45;
        if (tr.includes('most_intelligent')) sc += 42;
        if (tr.includes('default_code')) sc += 40;
        if (tr.includes('default_reasoning')) sc += 36;
        if (tr.includes('default_vision')) sc += 34;
        if (tr.includes('most_uncensored')) sc += 32;
        if (cap.optimizedForCode) sc += 12;
        if (cap.supportsVision) sc += 8;
        if (cap.supportsReasoning) sc += 6;
        return sc;
      };
      raw.sort((a, b) => scoreVenice(b) - scoreVenice(a) || String(a.id).localeCompare(String(b.id)));
      const labelVenice = (m) => {
        const sp = m.model_spec || {}; const cap = sp.capabilities || {}; const tr = sp.traits || [];
        const tags = [];
        if (tr.includes('function_calling_default') || tr.includes('default')) tags.push('padrão / rápido');
        if (tr.includes('most_intelligent')) tags.push('mais inteligente');
        if (tr.includes('default_code')) tags.push('top código');
        if (tr.includes('default_reasoning')) tags.push('raciocínio');
        if (tr.includes('default_vision')) tags.push('visão');
        if (tr.includes('most_uncensored')) tags.push('sem censura');
        if (!tags.length && cap.supportsFunctionCalling) tags.push(cap.optimizedForCode ? 'código + ferramentas' : 'ferramentas');
        return m.id + (tags.length ? ' — ' + tags.join(', ') : '');
      };
      return { ok: true, models: raw.map((m) => ({ id: m.id, label: labelVenice(m) })) };
    } catch (e) { return { ok: false, error: 'Sem conexão com Venice AI: ' + (e.message || e) }; }
  }
  if (provider === 'openrouter') {
    try {
      const rk = await fetch(CLOUD.openrouter.base + '/auth/key', { headers: providerHeaders('openrouter', key), signal: AbortSignal.timeout(10000) });
      if (rk.status === 401 || rk.status === 403) return { ok: false, error: 'Chave da OpenRouter inválida.' };
      const r = await fetch(CLOUD.openrouter.base + '/models', { headers: providerHeaders('openrouter', key), signal: AbortSignal.timeout(14000) });
      if (!r.ok) return { ok: false, error: r.status === 401 ? 'Chave inválida.' : 'Erro ' + r.status };
      const j = await r.json();
      const raw = (j.data || []).filter((m) => m && m.id && !/embed|whisper|tts|dall|image-gen|moderation|audio-only/i.test(m.id));
      const scoreOr = (m) => {
        const id = String(m.id || '').toLowerCase();
        const params = Array.isArray(m.supported_parameters) ? m.supported_parameters : [];
        const hasTools = params.includes('tools');
        const isFree = /:free$/i.test(id) || (m.pricing && Number(m.pricing.prompt) === 0 && Number(m.pricing.completion) === 0);
        let sc = hasTools ? 50 : 15;
        if (id === 'openrouter/auto') sc += 60;
        if (/anthropic\/claude-(opus|sonnet)|google\/gemini-(2\.5|3|4)|openai\/gpt-(5|4\.1|4o)|x-ai\/grok-4|deepseek\/deepseek-(r1|chat|v3|v4)|qwen\/qwen3/i.test(id)) sc += 35;
        if (isFree) sc += 18;
        if (/coder|code/i.test(id)) sc += 8;
        return sc;
      };
      raw.sort((a, b) => scoreOr(b) - scoreOr(a) || String(a.id).localeCompare(String(b.id)));
      const models = raw.slice(0, 120).map((m) => {
        const id = String(m.id);
        const isFree = /:free$/i.test(id) || (m.pricing && Number(m.pricing.prompt) === 0 && Number(m.pricing.completion) === 0);
        const tags = [];
        if (id === 'openrouter/auto') tags.push('roteamento automático');
        if (isFree) tags.push('grátis');
        if (Array.isArray(m.supported_parameters) && m.supported_parameters.includes('tools')) tags.push('ferramentas');
        return { id, label: id + (tags.length ? ' — ' + tags.join(', ') : '') };
      });
      if (!models.some((m) => m.id === 'openrouter/auto')) models.unshift({ id: 'openrouter/auto', label: 'openrouter/auto — roteamento automático' });
      return { ok: true, models };
    } catch (e) { return { ok: false, error: 'Sem conexão com OpenRouter: ' + (e.message || e) }; }
  }
  if (provider === 'cloudflare') {
    try {
      const aiCfg = (C && C.getState && C.getState().settings && C.getState().settings.ai) || {};
      const cf = await resolveCloudflareAuth(key, aiCfg);
      if (!cf.ok) return { ok: false, error: cf.error };
      const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${cf.accountId}/ai/models/search?per_page=100`, {
        headers: { Authorization: 'Bearer ' + cf.token },
        signal: AbortSignal.timeout(14000),
      });
      if (r.status === 401 || r.status === 403) return { ok: false, error: 'Token ou Account ID da Cloudflare inválido.' };
      if (!r.ok) return { ok: false, error: 'Erro Cloudflare HTTP ' + r.status };
      const j = await r.json().catch(() => ({}));
      if (j && j.success === false) {
        const em = (Array.isArray(j.errors) && j.errors[0] && j.errors[0].message) || 'Erro na API Cloudflare';
        return { ok: false, error: em };
      }
      const resList = Array.isArray(j.result) ? j.result : [];
      const textModels = resList
        .filter((m) => m && m.name && (!m.task || /text generation/i.test(String(m.task.name || m.task))))
        .map((m) => String(m.name));
      const seen = new Set();
      const out = [];
      for (const [id, label] of DEFAULT_CLOUDFLARE_MODELS) {
        if (!textModels.length || textModels.includes(id)) {
          seen.add(id);
          out.push({ id, label });
        }
      }
      for (const id of textModels) {
        if (seen.has(id) || /embed|bge|whisper|flux|stable-diffusion|m2m100|distilbert|resnet|detr|reranker/i.test(id)) continue;
        seen.add(id);
        out.push({ id, label: id + (/coder|code/i.test(id) ? ' — código' : /fast|8b|12b|20b|scout/i.test(id) ? ' — rápido' : '') });
      }
      return { ok: true, models: out.length ? out : DEFAULT_CLOUDFLARE_MODELS.map(([id, label]) => ({ id, label })) };
    } catch (e) { return { ok: false, error: 'Sem conexão com Cloudflare Workers AI: ' + (e.message || e) }; }
  }
  try {
    const r = await fetch(CLOUD[provider].base + '/models', { headers: { Authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(12000) });
    if (!r.ok) return { ok: false, error: r.status === 401 ? 'Chave inválida.' : 'Erro ' + r.status };
    const j = await r.json(); let ids = (j.data || []).map((m) => String(m.id).replace(/^models\//, ''))
      .filter((id) => !/embed|whisper|tts|dall|moderation|image|imagen|veo|audio|realtime|transcribe|search|guard|vision-preview|instruct|davinci|babbage|codex|computer-use|deep-research|robotics|learnlm|aqa|gemma-3n|nano-banana|decision|customtools|omni|-\d{4}-\d{2}-\d{2}$/i.test(id));
    if (provider === 'openai') ids = ids.filter((id) => /^(gpt-|o\d|chatgpt)/.test(id) && !/-pro\b|-pro-|codex|chatgpt-image|gpt-image|-tts|oss/i.test(id)); // esses só funcionam na outra API da OpenAI (dava erro 400)
    if (provider === 'gemini') ids = ids.filter((id) => /^gemini/i.test(id) && !/-live|native-audio/i.test(id));
    if (provider === 'groq') ids = ids.filter((id) => !/compound|allam|playai|orpheus|guard|safeguard/i.test(id)); // esses não usam ferramentas
    const gemVer = (id) => {
      const m = /gemini-(\d+(?:\.\d+)?)/i.exec(id);
      let v = m ? Number(m[1]) : 0;
      if (/-neon\b/i.test(id)) v = Math.max(v, 4.9);
      else if (/-hydrogen\b/i.test(id)) v = Math.max(v, 4.7);
      else if (/-carbon\b/i.test(id)) v = Math.max(v, 4.5);
      else if (/-argon\b/i.test(id)) v = Math.max(v, 4.4);
      else if (/-helium\b/i.test(id)) v = Math.max(v, 4.2);
      return v;
    };
    const gemTier = (id) => (/(?:^|-)ultra\b|-neon\b/i.test(id) ? 4 : /(?:^|-)pro\b|-hydrogen\b|-carbon\b/i.test(id) ? 3 : /flash-lite/i.test(id) ? 1 : 2);
    if (provider === 'gemini') {
      ids = [...new Set(ids)].sort((a, b) => gemVer(b) - gemVer(a) || gemTier(b) - gemTier(a) || a.localeCompare(b));
    } else {
      ids = [...new Set(ids)].sort((a, b) => (/mini|flash|instant|8b|nano/.test(b) - /mini|flash|instant|8b|nano/.test(a)) || a.localeCompare(b));
    }
    const nice = (id) => {
      if (provider === 'gemini') {
        if (/(?:^|-)ultra\b|-neon\b/i.test(id)) return id + ' — top de linha (medium)';
        if (/(?:^|-)pro\b|-hydrogen\b|-carbon\b/i.test(id)) return id + ' — top de linha / código (medium)';
        if (/flash-lite/i.test(id)) return id + ' — leve';
        if (/flash|-argon\b|-helium\b/i.test(id)) return id + ' — rápido e forte (low/medium)';
      }
      return id + (/mini|flash|instant|8b|nano/.test(id) ? ' — rápido e barato' : '');
    };
    return { ok: true, models: ids.map((id) => ({ id, label: nice(id) })) };
  } catch (e) { return { ok: false, error: 'Sem conexão: ' + (e.message || e) }; }
}
// teste rápido na tela do Cérebro: uma pergunta, sem histórico nem ferramentas
function friendlyError(provider, msg) {
  const nm = (CLOUD[provider] || {}).name ? CLOUD[provider].name.split(' (')[0].split(' —')[0] : 'IA';
  if (/rate limit|429|quota|exceeded/i.test(msg)) return `A ${nm} está no limite de uso grátis agora. Espere um minutinho ou escolha outro modelo/IA em Cérebro.`;
  if (/401|invalid api key|incorrect api key|unauthorized/i.test(msg)) return `A chave da ${nm} não funcionou. Confira em Cérebro.`;
  if (/tool call validation|tool_use_failed/i.test(msg)) return `Esse modelo se confundiu ao usar as funções. Em Cérebro, escolha outro modelo (na Groq, o openai/gpt-oss-120b funciona bem).`;
  if (/model.*(not found|does not exist|decommissioned)/i.test(msg)) return `Esse modelo não existe mais. Escolha outro em Cérebro.`;
  return 'Não consegui falar com a IA: ' + msg.slice(0, 200);
}
async function testModel(provider, model, text) {
  const key = C.getKey(provider); if (!key) return { ok: false, error: 'Cole a chave primeiro.' };
  const t0 = Date.now(); const sys = 'Você é o assistente Furana. Responda em português do Brasil, curto (1 a 2 frases).';
  try {
    if (provider === 'claude') {
      const Anthropic = require('@anthropic-ai/sdk'); const client = new (Anthropic.default || Anthropic)({ apiKey: key });
      const m = model || 'claude-opus-5-5';
      const r = await client.messages.create({ model: m, max_tokens: 1024, system: sys, messages: [{ role: 'user', content: text }], output_config: { effort: 'low' } });
      return { ok: true, model: m, ms: Date.now() - t0, text: r.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim() || '(resposta vazia)' };
    }
    if (!model) return { ok: false, error: 'Escolha um modelo acima.' };
    let base = CLOUD[provider].base;
    let tok = key;
    if (provider === 'cloudflare') {
      const cf = await resolveCloudflareAuth(key, (C && C.getState && C.getState().settings && C.getState().settings.ai) || {});
      if (!cf.ok) return { ok: false, model, ms: Date.now() - t0, error: cf.error };
      base = cf.base; tok = cf.token;
    }
    const r = await fetch(base + '/chat/completions', { method: 'POST', headers: providerHeaders(provider, tok), body: JSON.stringify({ model, messages: [{ role: 'system', content: sys }, { role: 'user', content: text }] }), signal: AbortSignal.timeout(60000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return { ok: false, model, ms: Date.now() - t0, error: (j.error && (j.error.message || j.error)) || 'Erro ' + r.status };
    const msg = j.choices && j.choices[0] && j.choices[0].message;
    return { ok: true, model, ms: Date.now() - t0, text: String((msg && msg.content) || '(resposta vazia)').trim() };
  } catch (e) { return { ok: false, model, ms: Date.now() - t0, error: e.status === 401 ? 'Chave inválida.' : String(e.message || e) }; }
}
let claudeHistory = []; let oaHistory = [];
async function chatClaude(userText, ai, actions) {
  const Anthropic = require('@anthropic-ai/sdk'); const client = new (Anthropic.default || Anthropic)({ apiKey: C.getKey('claude') });
  const model = ai.cloudModel || 'claude-opus-5-5';
  const tools = TOOLS.concat(features.TOOLS).filter((t) => ai.perms[t[3]] !== false).map(([name, description, props]) => ({
    name, description, input_schema: { type: 'object', properties: Object.fromEntries(Object.entries(props).map(([k, ty]) => [k, { type: ty }])) },
  })).concat(ai.perms.mcp === false ? [] : mcpTools(userText).map((x) => ({ name: x.name, description: x.description, input_schema: x.schema })));
  if (claudeHistory.length > 30) claudeHistory = []; // conversa longa demais: recomeça (sem editar o histórico)
  // a conversa sempre termina "fechada": se algo falhar no meio, volta o histórico inteiro para antes deste pedido
  // (antes só tirava a última mensagem e deixava um tool_use sem tool_result → erro 400 em todas as conversas seguintes)
  const start = claudeHistory.length;
  claudeHistory.push({ role: 'user', content: userText });
  const withFallback = /^claude-(opus|sonnet)-5-5$/.test(model);
  let healed = false;
  for (let round = 0; round < 6; round++) {
    let resp;
    try {
      const req = { model, max_tokens: 16000, system: systemPrompt(), tools, messages: claudeHistory, output_config: { effort: ai.effort || 'low' } };
      resp = withFallback ? await client.beta.messages.create({ ...req, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }) : await client.messages.create(req);
    } catch (e) {
      const st = e && e.status, m = String((e && e.message) || e);
      // histórico quebrado de uma versão antiga: limpa e tenta de novo uma vez, só com este pedido
      if (st === 400 && !healed && /tool_use|tool_result/i.test(m)) { healed = true; claudeHistory = [{ role: 'user', content: userText }]; round--; continue; }
      claudeHistory.length = Math.min(start, claudeHistory.length);
      return { text: st === 401 ? 'A chave do Claude está inválida. Confira em Configurações → Cérebro.' : st === 429 ? 'O Claude está com limite de uso agora. Tente daqui a pouco.' : st === 529 || /overloaded/i.test(m) ? 'O Claude está sobrecarregado agora. Tente de novo em instantes.' : 'Não consegui falar com o Claude: ' + m, mood: 'cry', actions };
    }
    claudeHistory.push({ role: 'assistant', content: resp.content });
    if (resp.stop_reason === 'refusal') { claudeHistory.length = Math.min(start, claudeHistory.length); return { text: 'Desculpa, não posso ajudar com isso.', mood: 'cry', actions }; }
    const uses = resp.content.filter((b) => b.type === 'tool_use');
    if (!uses.length) {
      const txt = resp.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
      const { mood, text } = splitMood(txt); return { text: text || 'Feito!', mood: actions.length && mood === 'happy' ? 'success' : mood, actions };
    }
    const results = [];
    for (const u of uses) { actions.push(u.name); let out; try { out = await runTool(u.name, u.input || {}); } catch (e) { out = 'Erro: ' + (e.message || e); } results.push({ type: 'tool_result', tool_use_id: u.id, content: String(out) }); }
    claudeHistory.push({ role: 'user', content: results });
  }
  return { text: 'Feito!', mood: 'success', actions };
}
const DIRECT_OK = new Set(['criar_lembrete', 'criar_tarefa', 'criar_timer', 'cancelar_timer', 'concluir_tarefa', 'musica', 'volume', 'abrir', 'memorizar', 'habito', 'criar_pasta', 'youtube']);
const TRACE = []; // tempos de cada chamada à IA (diagnóstico de lentidão)
async function chatOpenAI(provider, userText, ai, actions, rot) {
  let key = C.getKey(provider); let base = CLOUD[provider].base; const model = ai.cloudModel;
  if (provider === 'cloudflare') {
    const cf = await resolveCloudflareAuth(key, ai);
    if (!cf.ok) return { text: cf.error, mood: 'think', actions };
    base = cf.base; key = cf.token;
  }
  if (!model) return { text: 'Escolha um modelo em Configurações → Cérebro.', mood: 'think', actions };
  const tools = toolSchemas(ai.perms, userText);
  oaHistory.push({ role: 'user', content: userText }); oaHistory = oaHistory.slice(perfOn() ? -6 : -10);
  while (oaHistory.length && oaHistory[0].role !== 'user') oaHistory.shift();
  const messages = [{ role: 'system', content: systemPrompt() }, ...oaHistory];
  let noTools = !!CLOUD[provider].noTools, retries = 0; const body0 = { model }; // Perplexity não usa ferramentas
  for (let round = 0; round < 6; round++) {
    let j;
    try {
      const body = { model: body0.model, messages, temperature: ai.temperature ?? 0.6, max_tokens: /qwen/i.test(body0.model) ? 900 : 1600 }; if (!noTools) body.tools = tools;
      // OpenAI: os modelos novos (gpt-5, o1/o3/o4…) recusam "max_tokens" e temperatura diferente de 1 (dava erro 400)
      if (provider === 'openai') { body.max_completion_tokens = /^(gpt-([5-9]|\d{2,})|o\d)/i.test(body.model) ? 6000 : body.max_tokens; delete body.max_tokens; if (/^(gpt-([5-9]|\d{2,})|o\d)/i.test(body.model)) delete body.temperature; }
    // modo desempenho: modelos que "pensam" (gpt-oss) pensam pouco — responde quase na metade do tempo
    if (/gpt-oss/i.test(body.model)) body.reasoning_effort = 'low'; // pensa pouco: responde em ~0,4 s (medido), e para conversar/usar ferramentas é o bastante
      // Gemini: sempre em 'medium' (tarefas técnicas/código/análise/diagrama/segurança) ou 'low' (rápido/geral) — nunca 'high'
      if (provider === 'gemini' && !body0.noReason) {
        const isDeepTask = /\b(codigo|c[oó]digo|program|script|debug|bug|erro|arquitet|diagram|superpowers|tdd|seguran[cç]a|pentest|vulnerab|audit|pesquis|analis|planej|sql|api|html|css|python|javascript|rust)\b/i.test(userText || '');
        body.reasoning_effort = isDeepTask ? 'medium' : 'low';
      }
      const bodyS = JSON.stringify(body); const tr0 = Date.now();
      const r = await fetch(base + '/chat/completions', { method: 'POST', headers: providerHeaders(provider, key), body: bodyS, signal: AbortSignal.timeout(90000) });
      j = await r.json().catch(() => ({})); const je = Array.isArray(j) ? (j[0] || {}).error : j.error; // o Gemini às vezes devolve o erro dentro de uma lista
      TRACE.push({ p: provider, m: body.model, ms: Date.now() - tr0, chars: bodyS.length, tools: (body.tools || []).length, st: r.status, err: r.ok ? '' : String((je && (je.message || je)) || '').slice(0, 160), calls: ((j.choices || [])[0] || {}).message ? ((((j.choices[0].message.tool_calls) || []).map((c) => c.function && c.function.name)).join(',')) : '' }); if (TRACE.length > 40) TRACE.shift();
      if (!r.ok) throw Object.assign(new Error((je && (je.message || je)) || 'HTTP ' + r.status), { status: r.status });
    } catch (e) {
      const msg = String(e.message || e);
      if (provider === 'gemini' && !body0.noReason && (e.status === 400 || /reasoning|thinking/i.test(msg))) { body0.noReason = true; round--; continue; } // esse modelo não aceita desligar o raciocínio (o Flash-Lite 3.5 devolve 400 sem mensagem): tenta de novo sem
      // 404 / modelo inexistente (nome antigo, ou modelo de outra IA que ficou salvo): escolhe sozinho um modelo que existe e tenta de novo
      // OpenAI: modelo que só funciona na outra API (ex.: "-pro", "codex") ou pedido recusado com 400 genérico: troca para um modelo comum
      const oaBad = provider === 'openai' && e.status === 400 && /invalid request|did not meet|only supported in v1\/responses|not a chat model|not supported in the v1\/chat/i.test(msg);
      if (!body0.fixed && (e.status === 404 || MODEL_GONE.test(msg) || oaBad || /not found for api version/i.test(msg))) {
        body0.fixed = true; MODEL_DEAD.add(provider + '|' + body0.model); for (const k in rotModels) delete rotModels[k]; const L = await listModels(provider);
        const pick = bestModel(L, provider, body0.model);
        if (pick && pick.id !== body0.model) { body0.model = pick.id; if (!rot || provider === C.getState().settings.ai.provider) C.apply('settings', { ai: { cloudModel: pick.id } }); round--; continue; } // modelo da IA escolhida: corrige o salvo (não erra de novo em toda pergunta)
      }
      // modelo sem suporte a ferramentas: tenta de novo só conversando (sem executar ações)
      if (!noTools && /tool|function/i.test(msg) && /support/i.test(msg)) { noTools = true; round--; continue; }
      // o modelo escreveu o nome da ferramenta errado (acontece com alguns modelos): tenta de novo
      if (/tool call validation|failed to call a function|tool_use_failed/i.test(msg) && retries < 2) { retries++; round--; continue; }
      // limite por minuto da Groq: cada modelo tem a sua cota. Troca NA HORA para o próximo modelo grátis em vez de esperar 10-20 s
      if (provider === 'groq' && /rate limit|429|tokens per minute|TPM|requests per minute/i.test(msg) && (body0.swaps || 0) < 2) {
        const G = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b']; body0.swaps = (body0.swaps || 0) + 1;
        const nx = G[(Math.max(0, G.indexOf(body0.model)) + 1) % G.length]; if (nx !== body0.model) { body0.model = nx; round--; continue; }
      }
      // limite ou modelo temporariamente indisponível na Venice AI: alterna na hora para outro modelo top com tool-calling
      if (provider === 'venice' && /rate limit|429|overloaded|unavailable|50[23]/i.test(msg) && (body0.swaps || 0) < 2) {
        const V = ['deepseek-v4-1-flash-1017-uncensored', 'grok-4-7', 'kimi-k3', 'qwen-3-8-27b']; body0.swaps = (body0.swaps || 0) + 1;
        const nx = V[(Math.max(0, V.indexOf(body0.model)) + 1) % V.length]; if (nx !== body0.model) { body0.model = nx; round--; continue; }
      }
      if (provider === 'openrouter' && /rate limit|429|overloaded|unavailable|50[23]/i.test(msg) && (body0.swaps || 0) < 2) {
        const O = ['openrouter/auto', 'google/gemini-2.5-flash', 'deepseek/deepseek-chat-v3-0324', 'meta-llama/llama-3.3-70b-instruct:free']; body0.swaps = (body0.swaps || 0) + 1;
        const nx = O[(Math.max(0, O.indexOf(body0.model)) + 1) % O.length]; if (nx !== body0.model) { body0.model = nx; round--; continue; }
      }
      if (provider === 'cloudflare' && /rate limit|429|overloaded|unavailable|50[23]/i.test(msg) && (body0.swaps || 0) < 2) {
        const CF = ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/openai/gpt-oss-120b', '@cf/qwen/qwen2.5-coder-32b-instruct', '@cf/meta/llama-4-scout-17b-16e-instruct']; body0.swaps = (body0.swaps || 0) + 1;
        const nx = CF[(Math.max(0, CF.indexOf(body0.model)) + 1) % CF.length]; if (nx !== body0.model) { body0.model = nx; round--; continue; }
      }
      // limite por minuto: espera o tempo pedido e tenta mais uma vez
      const wait = msg.match(/try again in ([\d.]+)\s*(ms|s)/i);
      if ((MODEL_GONE.test(msg) || /model_not_found|invalid model/i.test(msg)) && retries < 2) { retries++; const L = await listModels(provider); const pick = bestModel(L, provider, body0.model); if (pick) { ai.cloudModel = pick.id; body0.model = pick.id; if (!rot) C.apply('settings', { ai: { cloudModel: pick.id } }); round--; continue; } }
      if (/rate limit/i.test(msg) && wait && retries < 2 && !(rot && Number(wait[1]) * (wait[2].toLowerCase() === 's' ? 1000 : 1) > 1500)) { /* no modo automático, em vez de esperar troca de IA na hora */ retries++; const ms = Number(wait[1]) * (wait[2].toLowerCase() === 's' ? 1000 : 1); await new Promise((r) => setTimeout(r, Math.min(20000, ms + 300))); round--; continue; }
      // IA sobrecarregada ("high demand", 503): espera um pouquinho e tenta de novo; na segunda vez troca para outro modelo da mesma IA
      if (!rot && /high demand|overloaded|unavailable|\b50[23]\b|try again later/i.test(msg) && retries < 2) {
        retries++;
        if (retries === 1) { await new Promise((r) => setTimeout(r, 1500)); round--; continue; }
        const L = await listModels(provider).catch(() => []); const pick = bestModel(L, provider, body0.model);
        if (pick && pick.id !== body0.model) { body0.model = pick.id; round--; continue; } // só nesta resposta: não muda o modelo salvo
      }
      oaHistory.pop();
      // modo troca automática: avisa que essa IA está no limite (ou fora do ar) para tentar a próxima
      if (rot && /rate limit|429|413|quota|exceeded|resource.?exhausted|overloaded|unavailable|high demand|try again later|50[234]|timeout|fetch failed|aborted|too large|tokens per minute|\bTPM\b|\bOTPM\b|context.?length/i.test(msg)) return { limited: true, error: msg };
      return { text: friendlyError(provider, msg), mood: 'cry', actions };
    }
    const msg = (j.choices && j.choices[0] && j.choices[0].message) || {}; messages.push(msg);
    if (msg.tool_calls && msg.tool_calls.length) {
      const outs = [];
      for (const tc of msg.tool_calls) {
        const fn = tc.function || {}; let args = {}; try { args = JSON.parse(fn.arguments || '{}'); } catch { /* */ }
        actions.push(fn.name); let out; try { out = await runTool(fn.name, args); } catch (e) { out = 'Erro: ' + (e.message || e); }
        messages.push({ role: 'tool', tool_call_id: tc.id, content: String(out) }); outs.push({ name: fn.name, out: String(out) });
      }
      // ações que já dizem o que fizeram ("Lembrete criado para…"): se o pedido era uma coisa só, responde com isso e economiza uma ida à IA
      const one = !isMulti(userText) && !/\b(\d+|dois|duas|tres|tr[eê]s|quatro|cinco|v[aá]rios|v[aá]rias) (lembretes?|tarefas?|timers?|alarmes?)\b/i.test(userText);
      if (one && outs.every((o) => DIRECT_OK.has(o.name) && !/^(erro|n[aã]o (consegui|encontrei|achei)|faltou)/i.test(o.out))) { oaHistory.push({ role: 'assistant', content: outs.map((o) => o.out).join(' ') }); return { text: outs.map((o) => o.out).join(' '), mood: 'success', actions }; }
      continue;
    }
    const { mood, text } = splitMood(msg.content); oaHistory.push({ role: 'assistant', content: msg.content || '' });
    return { text: text || 'Feito!', mood: actions.length && mood === 'happy' ? 'success' : mood, actions };
  }
  return { text: 'Feito!', mood: 'success', actions };
}

/* ---- troca automática entre IAs na nuvem: se uma bater no limite, passa para a próxima (Groq → Gemini → Venice …) ---- */
const FREE_PREF = {
  groq: [/gpt-oss-120b/, /gpt-oss-20b/, /qwen/, /llama-3\.3-70b/, /llama/],
  gemini: [/gemini-4-helium/, /gemini-3\.8-flash/, /gemini-3-flash-preview/, /gemini-flash-latest/, /gemini-4-neon/, /gemini-3\.\d+-pro/],
  venice: [/deepseek-v4-1-flash/, /grok-4-7/, /deepseek-v4-pro/, /kimi-k3/, /qwen-3-8-27b/],
  openrouter: [/^openrouter\/auto$/, /google\/gemini-2\.5-flash/, /deepseek\/deepseek-chat/, /:free$/],
  cloudflare: [/llama-3\.3-70b-instruct-fp8-fast/, /gpt-oss-120b/, /qwen2\.5-coder-32b/, /llama-4-scout/],
};
const rotCool = {}; // "provedor|modelo" -> até quando está no limite
const rotModels = {}; // cache dos modelos de cada provedor
async function rotModelsFor(p) {
  if (rotModels[p] && Date.now() - rotModels[p].at < 6 * 3600e3) return rotModels[p].list;
  const L = await listModels(p); if (!L.ok) return [];
  const ids = L.models.map((m) => m.id).filter((id) => !MODEL_DEAD.has(p + '|' + id)); const out = [];
  for (const re of FREE_PREF[p] || []) { const hit = ids.filter((id) => re.test(id) && !out.includes(id)).sort((a, b) => b.localeCompare(a, undefined, { numeric: true })); if (hit[0]) out.push(hit[0]); }
  if (!out.length && ids.length) out.push(ids[0]);
  rotModels[p] = { at: Date.now(), list: out.slice(0, 3) }; return rotModels[p].list;
}
async function chatRotating(userText, ai, actions) {
  const cands = [];
  // primeiro a IA escolhida em Cérebro, depois as outras com chave conectada
  // modelo salvo de outra IA (ex.: "openai/gpt-oss-120b" com o Gemini escolhido) ou que já deu erro: pula direto para um que existe
  if (ai.provider && ai.provider !== 'ollama' && ai.provider !== 'claude' && C.getKey(ai.provider) && ai.cloudModel && !MODEL_DEAD.has(ai.provider + '|' + ai.cloudModel) && !(ai.provider === 'gemini' && !/gemini|gemma/i.test(ai.cloudModel))) cands.push([ai.provider, ai.cloudModel]);
  const baseOrder = ['groq', 'gemini', 'cloudflare', 'venice', 'openrouter'];
  const rotOrder = ai.provider && baseOrder.includes(ai.provider) ? [ai.provider, ...baseOrder.filter((x) => x !== ai.provider)] : baseOrder;
  for (const p of rotOrder) { if (!C.getKey(p)) continue; for (const m of await rotModelsFor(p)) if (!cands.some((c) => c[0] === p && c[1] === m)) cands.push([p, m]); }
  if (!cands.length) return null;
  const now = Date.now(); const ready = cands.filter(([p, m]) => (rotCool[p + '|' + m] || 0) < now);
  if (!ready.length) return null;
  const order = ready; let lastErr = '';
  for (const [p, m] of order) {
    const r = await chatOpenAI(p, userText, { ...ai, cloudModel: m }, actions, true);
    if (r && r.limited) {
      const w = String(r.error).match(/try again in (?:(\d+)h)?(?:(\d+)m)?(?:([\d.]+)s)?/i); // "try again in 23m12s"
      const ms = w ? ((+w[1] || 0) * 3600 + (+w[2] || 0) * 60 + (+w[3] || 0)) * 1000 : 0;
      rotCool[p + '|' + m] = Date.now() + Math.max(90e3, Math.min(ms, 6 * 3600e3)); lastErr = r.error; continue;
    }
    if (p !== ai.provider || m !== ai.cloudModel) r.via = `${CLOUD[p].name.split(' (')[0].split(' —')[0]} · ${m}`;
    return r;
  }
  return { text: 'Todas as IAs grátis estão no limite agora 😅 Espere um minutinho e tente de novo.', mood: 'cry', actions, error: lastErr };
}

// tem mais de um pedido na frase?
function isMulti(text) {
  const t = norm(text).replace(/^(abre|abra|abrir) (o )?spotify (e )?/, ''); // "abre o Spotify e toca" = um pedido só
  const verbs = t.match(/\b(toca|tocar|coloca|bota|cria|crie|criar|abre|abra|abrir|lembra|lembre|lembrar|pausa|pausar|anota|anotar|liga|desliga|manda|mandar|pesquisa|pesquise|mostra|mostrar|apaga|cancela|aumenta|abaixa|marca|adiciona|organiza|gera|desenha)\b/g) || [];
  return new Set(verbs).size >= 2 || (verbs.length >= 2 && /[.;]\s|\be (depois|tambem|ai)\b/.test(t + ' ')) || splitIntents(text).length >= 2;
}
// "toca Spotify, dá uma verificada no PC": quebra nas vírgulas / "e depois" / "e também" e acha um comando rápido em cada pedaço
function splitIntents(text) {
  const parts = String(text || '').split(/\s*(?:[,;]|\.\s|\be\s+(?:depois|tamb[eé]m|a[ií]|em seguida)\b|\bdepois\b|\be\s+(?=(?:d[aá]|faz|fa[cç]a|abre|toca|coloca|cria|verifica|limpa|olha|me)\b))\s*/i)
    .map((s) => s.trim()).filter((s) => s.split(/\s+/).length >= 2);
  const out = []; for (const p of parts) { const q = simpleIntent(p); if (q && !out.some((o) => o[0] === q[0])) out.push(q); }
  return out;
}
/* ---- pergunta (não pedido): a resposta ganha referências da internet e, se achar, uma foto do assunto ----
   Roda junto com a IA (não atrasa a resposta); se demorar demais, a resposta sai sem. */
const ASK_CMD = /^(?:(?:kobi|jarvis|ei|oi|por favor|pfv|agora),?\s+)*(toca|tocar|coloca|colocar|bota|pausa|pausar|para|pare|continua|abre|abra|abrir|fecha|feche|fechar|cria|crie|criar|lembra|lembre|lembrar|anota|anotar|liga|desliga|aumenta|abaixa|diminui|sobe|volume|proxima|pula|volta|minimiza|maximiza|organiza|manda|mandar|apaga|cancela|marca|adiciona|gera|desenha|timer|cronometro|bloqueia|limpa|verifica|conecta|desconecta|traz|move|joga|ativa|desativa|muda|troca|silencia|mostra|mostrar)\b/;
function looksQuestion(t) { const s = norm(t).replace(/[^\w\s?]/g, ' ').replace(/\s+/g, ' ').trim(); return s.split(' ').length >= 3 && !ASK_CMD.test(s); }
const IMG_BAD = /logo|icon|favicon|sprite|placeholder|default[-_.]|avatar|blank|transparent|share[-_]?default|\.svg(?:\?|$)|\.gif(?:\?|$)/i;
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
async function pageImage(url) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', 'Accept-Language': 'pt-BR,pt;q=0.9' }, redirect: 'follow', signal: AbortSignal.timeout(3500) });
    if (!r.ok || !/html/i.test(r.headers.get('content-type') || '')) return '';
    const h = (await r.text()).slice(0, 400000);
    for (const tag of h.match(/<meta\b[^>]*(?:og:image|twitter:image)[^>]*>/gi) || []) {
      const c = (tag.match(/content\s*=\s*["']([^"']+)["']/i) || [])[1]; if (!c) continue;
      let u = ''; try { u = new URL(c.replace(/&amp;/g, '&'), r.url || url).href; } catch { continue; }
      if (/^https:\/\//.test(u) && !IMG_BAD.test(u)) return u;
    }
  } catch { /* site bloqueou ou demorou */ }
  return '';
}
async function wikiImage(q) {
  try {
    const r = await fetch('https://pt.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrlimit=1&prop=pageimages|info&inprop=url&piprop=thumbnail&pithumbsize=640&gsrsearch=' + encodeURIComponent(q), { headers: { 'User-Agent': 'Furana/1.0 (assistente de desktop)' }, signal: AbortSignal.timeout(3000) });
    const p = Object.values(((await r.json()).query || {}).pages || {})[0];
    if (p && p.thumbnail && p.thumbnail.source) return { img: p.thumbnail.source, src: { title: String(p.title || '').slice(0, 80), host: 'pt.wikipedia.org', url: p.fullurl } };
  } catch { /* */ }
  return null;
}
// só pesquisa fontes quando a pergunta é sobre o mundo (notícia, pessoa, lugar, fato); papo com o Furana ("como você está?") não.
// foto só quando o assunto é visual (acidente, enchente, lugar, pessoa famosa…): buscar foto é o que mais demora.
const CHAT_Q = /\b(voce|vc|tu|te|contigo|seu|sua|kobi|jarvis|tudo bem|como vai|bom dia|boa tarde|boa noite|obrigad\w*|valeu)\b/;
const WEB_Q = /\b(noticias?|aconteceu|acontecendo|acidente|incendio|enchente|tragedia|explosao|terremoto|morreu|morte|preso|eleicao|jogo|placar|campeonato|quem (e|foi|ganhou|venceu)|o que (e|foi|aconteceu|significa)|onde (fica|e)|quando (foi|e|sai|vai)|quanto custa|preco|lancamento|filme|serie|historia|significado|capital|populacao|presidente|governo)\b/;
const IMG_Q = /\b(acidente|incendio|enchente|tragedia|explosao|terremoto|furacao|tempestade|noticias?|aconteceu|acontecendo|foto|imagem|onde fica|quem e|quem foi|animal|carro|lugar|cidade|famos[oa]|lancamento)\b/;
function webNeed(q) {
  const t = norm(q); const proper = /\s[A-ZÀ-Ú][a-zà-ú]{2,}/.test(String(q || ''));
  if (CHAT_Q.test(t) && !WEB_Q.test(t)) return 0;
  if (!WEB_Q.test(t) && !proper) return 0;
  return IMG_Q.test(t) ? 2 : 1; // 2 = fontes e foto, 1 = só fontes
}
async function enrichAnswer(q, withImg = true) {
  const out = { sources: [], img: '' };
  let res = []; try { if (C.webSearch) res = await C.webSearch(String(q).slice(0, 160), 6); } catch { /* */ }
  const seen = new Set();
  for (const r of res || []) {
    const h = hostOf(r.url); if (!h || seen.has(h) || /youtube|facebook|instagram|tiktok|twitter|x\.com|pinterest/.test(h)) continue;
    seen.add(h); out.sources.push({ title: String(r.title || h).slice(0, 80), host: h, url: r.url }); if (out.sources.length >= 4) break;
  }
  if (!withImg) return out;
  const imgs = await Promise.all(out.sources.slice(0, 3).map((s) => pageImage(s.url)));
  const k = imgs.findIndex(Boolean); if (k >= 0) { out.img = imgs[k]; out.imgFrom = out.sources[k].host; }
  if (!out.img) { const w = await wikiImage(q); if (w) { out.img = w.img; out.imgFrom = w.src.host; if (!out.sources.length) out.sources.push(w.src); } }
  return out;
}
const ASK_TOOLS = new Set(['estudar_web', 'pesquisar_web', 'memorizar']);
const isAnswer = (r) => r && !r.simple && !r.learned && !r.card && !(r.seq && r.seq.length) && (r.actions || []).every((a) => ASK_TOOLS.has(a)) && String(r.text || '').length > 25;

let researchNow = [], listNow = [];
let cardNow = null; // cartão visual do entalho para esta resposta (timer, status do PC; clima e hora vêm do features.takeCard)
let localSlowUntil = 0, localTimes = []; // IA do PC lenta demais? (usa a nuvem grátis por um tempo)
// frases prontas do Furana (só com a voz premium ligada e o pacote baixado)
const frases = require('./frases');
const ptbrslang = require('./ptbrslang');
const jvOn = () => { try { const v = C.getState().settings.voice || {}; return !!(v.premium && v.tts !== false && frases.ready()); } catch { return false; } };
const jvSay = (keys, humor) => (keys && jvOn() ? frases.pick(keys, { humor }) : null);
async function chat(userText) {
  lastAskText = String(userText || ''); lastAskAt = Date.now(); // a saudação do Furana confere se a pessoa disse "bom dia" na hora certa
  researchNow = []; listNow = []; cancelled = false; cardNow = null; if (features.takeCard) features.takeCard();
  const need = looksQuestion(userText) ? webNeed(userText) : 0;
  const enrichP = need ? enrichAnswer(userText, need === 2).catch(() => null) : null;
  const r0 = await chatInner(userText);
  if (enrichP && isAnswer(r0) && !cancelled) {
    const ex = await Promise.race([enrichP, new Promise((ok) => setTimeout(() => ok(null), need === 2 ? 3000 : 1500))]);
    if (ex) { if (ex.sources.length) researchNow = researchNow.concat(ex.sources); if (ex.img) { r0.img = ex.img; r0.imgFrom = ex.imgFrom || ''; } }
  }
  { const fc = features.takeCard ? features.takeCard() : null; if (r0 && (cardNow || fc)) r0.card = cardNow || fc; }
  if (r0 && listNow.length) r0.list = listNow.slice();
  if (r0 && researchNow.length) { const seen = new Set(); r0.sources = researchNow.filter((s) => s.url && !seen.has(s.host) && seen.add(s.host)).slice(0, 5); }
  return r0;
}
// quando não há IA local/nuvem disponível (ou ela falha), o Antigravity responde com a conta que a pessoa já tem
async function agAnswer(q) {
  try {
    if (!C.antigravityAsk) return null;
    let promptQ = String(q || '');
    const acts = [];
    if (needsWeb(promptQ)) {
      const searchOut = await runTool('pesquisar_web', { consulta: promptQ }).catch(() => '');
      if (searchOut && !/^Não encontrei|^Sem internet/.test(searchOut)) {
        acts.push('pesquisar_web');
        promptQ = `${promptQ}\n\n[Resultados reais do SearXNG — use estes links exatos na resposta ao usuário, sem inventar URLs]:\n${searchOut}`;
      }
    }
    const r = await C.antigravityAsk(promptQ, { timeoutSec: 120 });
    if (r && r.ok && String(r.text || '').trim()) return { text: String(r.text).trim(), mood: 'happy', actions: acts, via: 'Antigravity · ' + (r.model || '') };
  } catch { /* sem Antigravity: segue o fluxo normal */ }
  return null;
}
// pedido de trabalho pesado de verdade (programar, criar sistema/site/app, automatizar, corrigir código…)
function heavyIntent(t) {
  const raw = String(t || '').trim();
  const s = norm(raw);
  if (/\b(pesquis\w*|procur\w*|busca\w*|link|demo|download|baixar|baixa\w*|instal\w*|desinstal\w*|remov\w*|arquivo\w*|pasta\w*|sudo\b|webcam|camera|minha tela|na tela|controla\w* o pc)\b/.test(s)) return false;
  if (/\?\s*$/.test(raw) && /^(voce|vc|tu|qual|quais|como|o que|quanto|quando|onde|quem|por que|porque)\b/.test(s)) return false;
  const act = /\b(crie|criar|faz|faca|monta|montar|desenvolve|desenvolver|programa|programar|automatiza|automatizar|corrige|corrigir|conserta|consertar|instala|instalar|configura|configurar|construa|construir|gera|gerar|implementa|implementar)\b/.test(s);
  const obj = /\b(programa|aplicativo|app|site|sistema|bot|script|automacao|planilha|jogo|projeto|landing|pagina|codigo|repositorio|extensao|api|servidor|backend|frontend|componente|algoritmo|software)\b/.test(s);
  return act && obj;
}
async function chatInner(userText) {
  const S = C.getState(); let ai = S.settings.ai; const actions = [];
  const hasDiscordFile = /\[Arquivo recebido pelo Discord e salvo em:/i.test(userText);
  const intentText = String(userText || '')
    .replace(/\n*\[Arquivo recebido pelo Discord e salvo em:[^\]]*\]/gi, '')
    .replace(/\n*\(Se precisar do conteúdo, use a ferramenta ler_arquivo com esse caminho\.\)/gi, '')
    .replace(/\n*\[Não consegui baixar[^\]]*\]/gi, '')
    .trim();
  // frase personalizada (Funções › Frases personalizadas): falou a palavra → fala a frase escolhida na hora (áudio já gravado)
  { const x = intentText ? frases.customMatch(intentText, S.settings.frasesCustom, S.settings.notchName) : null; if (x) {
    const v = S.settings.voice || {}; const file = frases.customFile(x, v);
    const t = String(x.texto || '').trim() || '🎙️'; // só gravação, sem texto: o balão mostra o microfone
    return { text: t, mood: 'happy', actions, simple: true, say: { t, file, custom: true } };
  } }
  // contou algo importante? guarda na memória sozinho (e mostra o cérebro guardando)
  { const fact = intentText ? autoMemory(intentText) : ''; if (fact && C.memFx) setTimeout(() => { const m = (C.getState().memories || []).find((x) => x.text === fact); if (m) C.memFx({ q: fact, hits: [m.id], saved: true }); }, 50); }
  // pedido que ele já aprendeu (feito várias vezes): faz na hora, sem esperar a IA
  { const c = !hasDiscordFile && intentText ? cmdGet(intentText) : null; if (c) { const r = await runTool(c.tool, c.args); C.apply('settings', { cmdCache: { [cmdKey(intentText)]: { ...c, n: c.n + 1, at: Date.now() } } }); return { text: r, mood: 'success', actions: [c.tool], simple: true, learned: true }; } }
  const provider = ai.provider || 'ollama';
  // comandos rápidos e seguros respondem na hora, sem gastar a IA
  // vários pedidos numa frase só ("toca X e cria uma tarefa Y") vão para a IA, que faz todos
  const hasAnyCloud = !!ai.autoFree || ['groq', 'gemini', 'venice', 'openrouter', 'cloudflare', 'openai', 'claude'].some((p) => !!C.getKey(p)) || !!(C.antigravityReady && C.antigravityReady());
  const aiReady = (provider !== 'ollama' && !!C.getKey(provider)) || hasAnyCloud;
  const multi = !hasDiscordFile && isMulti(intentText);
  const INSTANT = ['placar', 'apelido_musica', 'youtube', 'yt_dlp', 'mobile_mcp', 'conselho', 'verificar_pc', 'limpar_pc', 'musica', 'volume', 'criar_timer', 'cancelar_timer', 'criar_alarme', 'cancelar_alarme', 'data_hora', 'sorteio', 'calcular', 'rotina', 'habito', 'abrir', 'mostrar', 'criar_lembrete', 'criar_tarefa', 'criar_pasta', 'memorizar', 'esquecer', 'minhas_memorias', 'controle_pc', 'ver_tela', 'apps_abertos', 'listar_pasta', 'ler_arquivo', 'controlar_pc', 'ver_webcam', 'gerar_imagem'];
  // vários pedidos rápidos numa frase só: faz todos na hora, um depois do outro (sem esperar a IA)
  if (multi) {
    const L = splitIntents(intentText);
    if (L.length >= 2 && L.every((q) => INSTANT.includes(q[0]))) {
      const outs = []; for (const q of L) { outs.push(String(await runTool(q[0], q[1]))); actions.push(q[0]); }
      return { text: outs.join(' '), mood: 'success', actions, simple: true };
    }
  }
  const slangInfo = ptbrslang.analyze(intentText, S);
  const quick = hasDiscordFile || (multi && aiReady) ? null : (simpleIntent(intentText) || (slangInfo.active && slangInfo.normalized !== intentText ? simpleIntent(slangInfo.normalized) : null));
  // rotina do Furana ("bom dia", "boa noite"…): responde NA HORA com a saudação gravada (com a piadinha) e, enquanto busca
  // clima/notícias, solta um "Iniciando sistemas Stark" — tudo frase pronta, sem esperar a internet
  if (quick && quick[0] === 'rotina' && jvOn() && C.preSay) {
    const rt = (S.routines || []).find((x) => x.name === quick[1].nome);
    if (rt && (rt.steps || []).some((s) => s.t === 'briefing')) {
      const h = new Date().getHours(); const real = h >= 5 && h < 12 ? 'dia' : h >= 12 && h < 18 ? 'tarde' : 'noite';
      const tt = norm(intentText); const said = /\bbom dia\b/.test(tt) ? 'dia' : /\bboa tarde\b/.test(tt) ? 'tarde' : /\bboa noite\b/.test(tt) ? 'noite' : real;
      const g = frases.pick(said !== real ? ['corrige.' + said + '>' + real, 'rotina.oi.' + real] : ['rotina.oi.' + real], { humor: 0 });
      const s = frases.pick(['rotina.carregando'], { humor: 0 });
      if (g) { jvPre = { t: g.t, at: Date.now() }; try { C.preSay([g, s].filter(Boolean)); } catch { /* */ } }
    }
  }
  let quickFailed = false;
  if (quick && INSTANT.includes(quick[0])) {
    const r = await runTool(quick[0], quick[1]);
    // não deu (ex.: app não encontrado)? se tiver IA, deixa ela tentar entender melhor
    if (!(aiReady && /^n[aã]o (encontrei|achei)/i.test(String(r)))) { actions.push(quick[0]); return { text: r, mood: 'success', actions, simple: true, say: jvSay(frases.keysFor(quick[0], quick[1], r)) }; }
    quickFailed = true;
  }
  // tarefa pesada de verdade: manda para o Antigravity (ou Claude Code) na hora, mesmo sem outra IA conectada
  if (!hasDiscordFile && heavyIntent(intentText) && ai.perms.claude !== false) {
    try {
      if (C.antigravityReady && C.antigravityReady()) {
        const r = C.runClaude(userText);
        if (r && r.ok) return { text: r.agent === 'antigravity' ? `🚀 Mandei para o Antigravity${r.model ? ' (' + r.model + ')' : ''}. Ele está fazendo em segundo plano e eu aviso quando terminar.` : '✨ Mandei para o Claude Code. Ele está fazendo em segundo plano e eu aviso quando terminar.', mood: 'success', actions: ['fazer_no_pc'], simple: true, heavy: r };
      }
    } catch { /* segue o papo normal */ }
  }
  // papo curto com a voz do Furana ("obrigado", "tudo bem?", "quem é você?"): frase pronta, sem IA e sem gastar crédito
  { const s = jvSay(frases.smallTalk(userText), 0.35); if (s) return { text: s.t, mood: 'happy', actions, simple: true, say: s }; }
  // vai pensar com a IA: o Furana já solta um "Um instante, senhor" (frase pronta) para não ficar em silêncio
  if (jvOn() && C.filler) { try { C.filler(); } catch { /* */ } }
  // pergunta sobre você ("eu trabalho com o quê?", "onde eu moro?"): mostra o cérebro procurando na memória
  if (C.memFx && !perfOn() && S.settings.memoryOn !== false && isQuestion(userText)) {
    const h = memoryHits(userText);
    const aboutMe = /\b(eu|meu|minha|meus|minhas|mim|sou)\b|sabe (de|sobre) mim|quem (eu )?sou/i.test(userText);
    if (h.length || (aboutMe && (S.memories || []).length)) C.memFx({ q: userText, hits: h.map((x) => x.id) });
  }
  toolLog = [];
  const learn = (r) => { const log = toolLog; toolLog = null; if (r && log && log.length === 1 && !/n[aã]o (consegui|encontrei|achei)|erro/i.test(String(r.text))) cmdPut(userText, log[0]); return r; };
  if (ai.autoFree) { const r = await chatRotating(userText, ai, actions); if (r) return learn(r); }
  if (provider !== 'ollama') {
    if (!C.getKey(provider)) { const ag = await agAnswer(userText); if (ag) return ag; return { text: `Cole a chave da API do ${CLOUD[provider].name} em Configurações → Cérebro.`, mood: 'think', actions }; }
    return learn(await (provider === 'claude' ? chatClaude(userText, ai, actions) : chatOpenAI(provider, userText, ai, actions)));
  }
  let st = await ollamaStatus();
  /* depois de atualizar/reiniciar o Ollama pode estar desligado: liga antes de dizer que falta o cérebro */
  if (!st.running && st.installed) { await ensureRunning().catch(() => {}); st = await ollamaStatus(); }
  const isM = (m, x) => m.name === x || m.name.startsWith(x + ':') || m.name === x + ':latest';
  /* o modelo salvo não está no Ollama, mas a pessoa já tem outro baixado (ex.: um Qwen que ela mesma instalou): usa o dela */
  if (st.running && st.models.length && !st.models.some((m) => isM(m, ai.model))) {
    const fam = String(ai.model || '').split(':')[0];
    const pick = st.models.find((m) => m.name.split(':')[0] === fam) || st.models.find((m) => /qwen/i.test(m.name)) || st.models.find((m) => !/embed/i.test(m.name));
    if (pick) { ai = { ...ai, model: pick.name }; C.apply('settings', { ai: { model: pick.name } }); }
  }
  const hasModel = st.running && st.models.some((m) => isM(m, ai.model));
  const hybrid = ai.hybrid !== false && ['groq', 'gemini', 'cloudflare', 'venice', 'openrouter'].some((p) => C.getKey(p));
  const cloud = async () => {
    const before = actions.length;
    const r = await chatRotating(userText, { ...ai, provider: 'ollama' }, actions);
    if (!r || r.error || r.limited || !String(r.text || '').trim() || /^Todas as IAs gr[aá]tis est[aã]o no limite/i.test(String(r.text))) { actions.length = before; return null; }
    return learn({ ...r, via: r.via || 'nuvem' });
  };
  // PC fraco: se a IA do PC demorou muito nas últimas respostas, usa a nuvem grátis (bem mais rápida) por 2 horas
  if (hybrid && (!hasModel || perfOn() || needsWeb(userText) || Date.now() < localSlowUntil)) { const r = await cloud(); if (r) return r; }
  if (!hasModel) {
    if (quick && !quickFailed) { const r = await runTool(quick[0], quick[1]); actions.push(quick[0]); return { text: r, mood: 'success', actions, simple: true }; }
    const localAsk = /\b(arquivo|pasta|downloads|documentos|tela|apps? abert|aplicativos?|janelas?|barra r[aá]pida|fixados|terminal|processo)\b/i.test(intentText);
    if (!localAsk) { const ag = await agAnswer(userText); if (ag) return ag; }
    const heard = `Entendi: "${String(userText).trim()}". `;
    const intro = heard + (st.running ? `Para responder isso, preciso baixar meu cérebro (${ai.model}) em Configurações → Cérebro.` : 'Para conversar sobre isso, instale meu cérebro (IA local grátis) ou conecte o Claude, ChatGPT, Gemini, Groq, Venice AI, OpenRouter ou Cloudflare AI em Configurações → Cérebro. Sem ele, eu entendo comandos como "toca uma música", "timer de 10 minutos" ou "quanto é 15% de 230".');
    return { text: intro, mood: 'think', actions, simple: true };
  }
  const localSlang = ptbrslang.analyze(userText, S, { forceLocal: true });
  const sysContent = localSlang.active && localSlang.promptBlock
    ? systemPrompt() + '\n\n' + localSlang.promptBlock
    : systemPrompt();
  history.push({ role: 'user', content: userText }); history = history.slice(-12);
  const messages = [{ role: 'system', content: sysContent }, ...history];
  const tools = toolSchemas(ai.perms, localSlang.normalized || userText);
  for (let round = 0; round < 5; round++) {
    let j; const t0 = Date.now();
    try {
      const r = await fetch(OLLAMA + '/api/chat', { method: 'POST', body: JSON.stringify({ model: ai.model, messages, tools, stream: false, keep_alive: '3m', options: { temperature: ai.temperature ?? 0.6, num_ctx: 32768 } }), signal: AbortSignal.timeout(90000) });
      j = await r.json(); if (j.error) throw new Error(j.error);
    } catch (e) { if (hybrid) { const rc = await cloud(); if (rc) return rc; } return { text: 'Tive um probleminha para pensar: ' + (e.message || e), mood: 'cry', actions }; }
    const msg = j.message || {}; messages.push(msg);
    // só considera o PC lento em respostas finais demoradas (não em rodadas de ferramenta, que naturalmente levam ~10 s)
    if (!(msg.tool_calls && msg.tool_calls.length)) {
      localTimes.push(Date.now() - t0); localTimes = localTimes.slice(-3);
      if (hybrid && localTimes.length >= 2 && localTimes.reduce((a, b) => a + b, 0) / localTimes.length > 20000) localSlowUntil = Date.now() + 30 * 60e3;
    }
    if (msg.tool_calls && msg.tool_calls.length) {
      for (const tc of msg.tool_calls) {
        const fn = tc.function || {}; let args = fn.arguments; if (typeof args === 'string') { try { args = JSON.parse(args); } catch { args = {}; } }
        actions.push(fn.name);
        let out; try { out = await runTool(fn.name, args); } catch (e) { out = 'Erro: ' + (e.message || e); }
        messages.push({ role: 'tool', content: String(out), tool_name: fn.name });
      }
      continue;
    }
    const { mood, text } = splitMood(msg.content);
    // a IA do PC não sabia (ou precisava de internet)? passa para a nuvem grátis na hora
    if (hybrid && !actions.length && /n[aã]o (sei|tenho (acesso|como saber|essa informa|informa[cç][oõ]es? atualizad)|consigo (acessar|pesquisar|ver|navegar|saber))|sem acesso (a|à) internet|n[aã]o (posso|consigo) (acessar|pesquisar|navegar)|meu conhecimento (vai|é|e) at[eé]|dados (s[oó] )?at[eé] \d{4}/i.test(String(text))) { const r = await cloud(); if (r) return r; }
    history.push({ role: 'assistant', content: msg.content || '' }); history = history.slice(-12);
    return { text: text || 'Feito!', mood: actions.length && mood === 'happy' ? 'success' : mood, actions };
  }
  return { text: 'Feito!', mood: 'success', actions };
}
// o pedido precisa de internet? (notícias, preços, clima, pesquisar, sites…)
function needsWeb(text) { return /\b(pesquis|procura na internet|na internet|estuda|estudar|resume o site|noticia|novidade|hoje|ultim[oa]s?|atual|atualizad|preco|quanto custa|quanto ta|cotacao|dolar|euro|bitcoin|placar|resultado do jogo|quem ganhou|jogo de ontem|clima|previsao|vai chover|lancamento|lancou|site|google|youtube|link)\b/.test(norm(text)); }
function resetChat() { history = []; claudeHistory = []; oaHistory = []; }

module.exports = { trace: () => TRACE.slice(), cancelAfterSeq: () => { seqAfter = null; }, takeSeq, runAfterSeq, cancel: () => { cancelled = true; }, ensureRunning, init: (ctx) => { C = ctx; features.init(ctx); }, testModel, chat, resetChat, ollamaStatus, installOllama, pullModel, runRoutine, runTool, simpleIntent, listModels, CLOUD, features };
