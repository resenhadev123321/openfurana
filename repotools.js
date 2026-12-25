// Integração unificada dos 5 repositórios GitHub no Furana + OpenMausBot:
// 1. yt-dlp (yt-dlp/yt-dlp) — baixar vídeos, áudios MP3, playlists, legendas/transcrições e metadados
// 2. diagram-design (cathrynlavery/diagram-design) — diagramas editoriais HTML/SVG (50+ tipos) + self_check.py
// 3. humanizer (blader/humanizer) — detecção de sinais de IA e reescrita natural/humana (PT-BR e EN)
// 4. superpowers (obra/superpowers) — 15 workflows de engenharia (brainstorming, planos, TDD, debug sistemático, review, verificação)
// 5. mobile-mcp (mobile-next/mobile-mcp) — controle de celulares/emuladores Android & iOS via MCP + ADB
'use strict';

const { execFile, spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const HOME = os.homedir();
const IS_WIN = process.platform === 'win32';
const FURANA_SHARE = IS_WIN
  ? path.join(process.env.LOCALAPPDATA || path.join(HOME, 'AppData', 'Local'), 'Furana')
  : path.join(HOME, '.local', 'share', 'furana');
const BUNDLED_DIR = process.resourcesPath ? path.join(process.resourcesPath, 'bundled') : '';
const REPOS_DIR = path.join(FURANA_SHARE, 'repos');
function resolveRepoPath(...parts) {
  const primary = path.join(REPOS_DIR, ...parts);
  if (fs.existsSync(primary)) return primary;
  if (BUNDLED_DIR) {
    const fallback = path.join(BUNDLED_DIR, 'repos', ...parts);
    if (fs.existsSync(fallback)) return fallback;
  }
  return primary;
}
function getSysDir(kind, fallbackSub) {
  try { return require('./files').userDir(kind); } catch { return path.join(HOME, fallbackSub); }
}
const MEDIA_DIR = path.join(getSysDir('downloads', 'Downloads'), 'Furana-Midia');
const DIAGRAMS_DIR = path.join(getSysDir('documents', IS_WIN ? 'Documents' : 'Documentos'), 'Furana', 'diagramas');

const PATHS = {
  ytdlp: IS_WIN
    ? [
      path.join(FURANA_SHARE, 'bin', 'yt-dlp.exe'),
      BUNDLED_DIR ? path.join(BUNDLED_DIR, 'bin', 'yt-dlp.exe') : '',
      path.join(HOME, '.local', 'bin', 'yt-dlp.exe'),
    ].filter(Boolean)
    : [
      path.join(FURANA_SHARE, 'bin', 'yt-dlp'),
      BUNDLED_DIR ? path.join(BUNDLED_DIR, 'bin', 'yt-dlp') : '',
      path.join(HOME, '.local', 'bin', 'yt-dlp'),
      '/usr/local/bin/yt-dlp',
      '/usr/bin/yt-dlp',
    ].filter(Boolean),
  adb: IS_WIN
    ? [
      path.join(FURANA_SHARE, 'platform-tools', 'adb.exe'),
      BUNDLED_DIR ? path.join(BUNDLED_DIR, 'platform-tools', 'adb.exe') : '',
      path.join(FURANA_SHARE, 'bin', 'adb.exe'),
      path.join(HOME, '.local', 'bin', 'adb.exe'),
    ].filter(Boolean)
    : [
      path.join(FURANA_SHARE, 'platform-tools', 'adb'),
      BUNDLED_DIR ? path.join(BUNDLED_DIR, 'platform-tools', 'adb') : '',
      path.join(HOME, '.local', 'bin', 'adb'),
      '/usr/bin/adb',
    ].filter(Boolean),
  get diagramDesign() { return resolveRepoPath('diagram-design', 'skills', 'diagram-design'); },
  get humanizer() { return resolveRepoPath('humanizer'); },
  get superpowers() { return resolveRepoPath('superpowers', 'skills'); },
  get mobileMcpEntry() { return resolveRepoPath('mobile-mcp', 'node_modules', '@mobilenext', 'mobile-mcp', 'lib', 'index.js'); },
  get ombNode() {
    const cands = IS_WIN
      ? [
        path.join(FURANA_SHARE, 'openmausbot', 'node', 'node.exe'),
        BUNDLED_DIR ? path.join(BUNDLED_DIR, 'openmausbot', 'node', 'node.exe') : '',
      ]
      : [
        path.join(FURANA_SHARE, 'openmausbot', 'node', 'bin', 'node'),
        BUNDLED_DIR ? path.join(BUNDLED_DIR, 'openmausbot', 'node', 'bin', 'node') : '',
      ];
    return cands.find((p) => p && fs.existsSync(p)) || cands[0];
  },
};

function norm(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

function findBin(candidates, pathExeName) {
  for (const p of candidates) {
    try { if (fs.statSync(p).isFile()) return p; } catch { /* ignore */ }
  }
  if (pathExeName) {
    for (const dir of String(process.env.PATH || '').split(path.delimiter)) {
      if (!dir) continue;
      const p = path.join(dir, pathExeName);
      try { if (fs.statSync(p).isFile()) return p; } catch { /* ignore */ }
    }
  }
  return '';
}

function openFileCrossPlatform(target) {
  try {
    const el = require('electron');
    if (el && el.shell && typeof el.shell.openPath === 'function') {
      el.shell.openPath(target);
      return;
    }
  } catch { /* fallback */ }
  try {
    if (IS_WIN) spawn('cmd.exe', ['/c', 'start', '', target], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    else if (process.platform === 'darwin') spawn('open', [target], { detached: true, stdio: 'ignore' }).unref();
    else spawn('xdg-open', [target], { detached: true, stdio: 'ignore' }).unref();
  } catch { /* ignore */ }
}

function execFileAsync(bin, args, opts) {
  return new Promise((resolve) => {
    const extraBins = [
      path.join(FURANA_SHARE, 'bin'),
      path.join(FURANA_SHARE, 'platform-tools'),
      path.join(HOME, '.local', 'bin'),
    ].filter((p) => fs.existsSync(p));
    const env = {
      ...process.env,
      PATH: [...extraBins, process.env.PATH || (IS_WIN ? '' : '/usr/local/bin:/usr/bin:/bin')].filter(Boolean).join(path.delimiter),
      ...(opts && opts.env ? opts.env : {}),
    };
    execFile(bin, args, {
      timeout: (opts && opts.timeout) || 120000,
      maxBuffer: 8 * 1024 * 1024,
      cwd: (opts && opts.cwd) || HOME,
      windowsHide: true,
      env,
    }, (err, stdout, stderr) => {
      resolve({
        ok: !err,
        code: err ? err.code : 0,
        stdout: String(stdout || ''),
        stderr: String(stderr || ''),
        error: err ? err.message : '',
      });
    });
  });
}

/* ==================== 1. yt-dlp ==================== */
function cleanSubtitleText(raw) {
  const lines = String(raw || '').split(/\r?\n/);
  const out = [];
  let prev = '';
  for (let line of lines) {
    line = line
      .replace(/<\d{2}:\d{2}:\d{2}[.,]\d{3}>/g, '')
      .replace(/<\/?[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .trim();
    if (!line) continue;
    if (/^(WEBVTT|Kind:|Language:|NOTE\b|STYLE\b)/i.test(line)) continue;
    if (/^\d+$/.test(line)) continue;
    if (/^\d{2}:\d{2}:\d{2}[.,]\d{3}\s*-->/.test(line)) continue;
    if (/^\d{2}:\d{2}[.,]\d{3}\s*-->/.test(line)) continue;
    if (line === prev) continue;
    // Evita sobreposição típica de legendas rolantes do YouTube
    if (prev && line.startsWith(prev) && line.length > prev.length) {
      out[out.length - 1] = line;
    } else if (prev && prev.endsWith(line)) {
      continue;
    } else {
      out.push(line);
    }
    prev = line;
  }
  return out.join(' ').replace(/\s+/g, ' ').trim();
}

function fmtDuration(sec) {
  const n = Number(sec);
  if (!Number.isFinite(n) || n <= 0) return '';
  const h = Math.floor(n / 3600);
  const m = Math.floor((n % 3600) / 60);
  const s = Math.floor(n % 60);
  return h > 0 ? `${h}h${String(m).padStart(2, '0')}m${String(s).padStart(2, '0')}s` : `${m}m${String(s).padStart(2, '0')}s`;
}

async function runYtDlp(input) {
  const a = input || {};
  const bin = findBin(PATHS.ytdlp, IS_WIN ? 'yt-dlp.exe' : 'yt-dlp');
  if (!bin) return 'yt-dlp não está instalado.';

  let acao = norm(a.acao || 'video');
  if (/audio|mp3|musica|som/.test(acao)) acao = 'audio';
  else if (/legend|transcri|texto|subtit|resum/.test(acao)) acao = 'legenda';
  else if (/info|meta|detalh|durac|qualid/.test(acao)) acao = 'info';
  else if (/busc|procur|pesquis|search/.test(acao)) acao = 'buscar';
  else if (/playlist|lista/.test(acao)) acao = 'playlist';
  else acao = 'video';

  const rawTarget = String(a.url || a.busca || '').trim();
  if (!rawTarget) return 'Informe o link (URL) ou o nome do vídeo/música para o yt-dlp.';

  const isUrl = /^https?:\/\//i.test(rawTarget);
  const target = isUrl ? rawTarget : (acao === 'buscar' ? `ytsearch5:${rawTarget}` : `ytsearch1:${rawTarget}`);
  const outDir = a.pasta ? path.resolve(String(a.pasta).replace(/^~(?=$|[\\/])/, HOME)) : MEDIA_DIR;
  fs.mkdirSync(outDir, { recursive: true });

  if (acao === 'buscar') {
    const r = await execFileAsync(bin, ['--flat-playlist', '--dump-json', '--no-warnings', target], { timeout: 30000 });
    if (!r.ok && !r.stdout.trim()) return `Não consegui buscar no YouTube: ${(r.stderr || r.error).slice(0, 240)}`;
    const items = r.stdout.trim().split('\n').map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
    if (!items.length) return `Nenhum vídeo encontrado para "${rawTarget}".`;
    return `Resultados do YouTube para "${rawTarget}":\n` + items.slice(0, 5).map((it, idx) => {
      const u = it.webpage_url || it.url || (it.id ? `https://www.youtube.com/watch?v=${it.id}` : '');
      const dur = fmtDuration(it.duration);
      return `${idx + 1}. ${it.title || 'Sem título'}${it.channel || it.uploader ? ` — ${it.channel || it.uploader}` : ''}${dur ? ` (${dur})` : ''}\n   ${u}`;
    }).join('\n');
  }

  if (acao === 'info') {
    const r = await execFileAsync(bin, ['--dump-single-json', '--no-warnings', '--no-playlist', target], { timeout: 35000 });
    if (!r.ok && !r.stdout.trim()) return `Não consegui ler informações do link: ${(r.stderr || r.error).slice(0, 240)}`;
    try {
      const j = JSON.parse(r.stdout.trim().split('\n').pop());
      const v = (j.entries && j.entries[0]) || j;
      const heights = [...new Set((v.formats || []).map((f) => f.height).filter(Boolean))].sort((x, y) => y - x).slice(0, 6);
      return [
        `Título: ${v.title || 'Sem título'}`,
        v.uploader || v.channel ? `Canal: ${v.uploader || v.channel}` : '',
        v.duration ? `Duração: ${fmtDuration(v.duration)}` : '',
        v.view_count ? `Visualizações: ${Number(v.view_count).toLocaleString('pt-BR')}` : '',
        heights.length ? `Resoluções disponíveis: ${heights.map((h) => h + 'p').join(', ')}` : '',
        v.webpage_url ? `Link: ${v.webpage_url}` : '',
        v.description ? `Descrição: ${String(v.description).replace(/\s+/g, ' ').slice(0, 420)}` : '',
      ].filter(Boolean).join('\n');
    } catch (e) {
      return `Erro ao ler metadados: ${e.message}`;
    }
  }

  if (acao === 'legenda') {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'furana-sub-'));
    try {
      const r = await execFileAsync(bin, [
        '--skip-download',
        '--no-playlist',
        '--write-subs',
        '--write-auto-subs',
        '--sub-langs', 'pt,pt-BR,pt-PT,en,en-US,es',
        '--sub-format', 'vtt/srt/best',
        '--print', 'title',
        '-o', path.join(tmp, '%(id)s.%(ext)s'),
        target,
      ], { timeout: 45000 });
      const files = fs.readdirSync(tmp).filter((f) => /\.(vtt|srt|ttml|srv\d)$/i.test(f));
      if (!files.length) {
        return `Este vídeo não possui legendas disponíveis para extração automática.${r.stderr ? ' (' + r.stderr.trim().slice(0, 180) + ')' : ''}`;
      }
      // Prioriza português sobre inglês
      files.sort((x, y) => (/\.(pt|pt-BR)\./i.test(y) ? 1 : 0) - (/\.(pt|pt-BR)\./i.test(x) ? 1 : 0));
      const picked = files[0];
      const text = cleanSubtitleText(fs.readFileSync(path.join(tmp, picked), 'utf8'));
      const title = r.stdout.trim().split('\n')[0] || '';
      const truncated = text.length > 14000 ? text.slice(0, 14000) + '… [truncado]' : text;
      return `${title ? `Vídeo: ${title}\n` : ''}Legenda extraída (${picked}):\n\n${truncated}`;
    } finally {
      try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ }
    }
  }

  // video | audio | playlist
  const outTpl = path.join(outDir, '%(title).120B [%(id)s].%(ext)s');
  const args = ['--no-warnings', '--restrict-filenames', '--print', 'after_move:filepath', '-o', outTpl];
  if (acao === 'playlist') {
    args.push('--yes-playlist', '--playlist-end', String(Math.min(50, Math.max(1, Number(a.limite) || 20))));
  } else {
    args.push('--no-playlist');
  }

  const wantAudio = acao === 'audio' || /audio|mp3/i.test(String(a.qualidade || ''));
  if (wantAudio) {
    args.push('-x', '--audio-format', 'mp3', '--audio-quality', '0', '--embed-metadata');
  } else {
    const q = String(a.qualidade || '').match(/(\d{3,4})p?/i);
    if (q) {
      const h = Number(q[1]);
      args.push('-f', `bv*[height<=${h}][ext=mp4]+ba[ext=m4a]/b[height<=${h}][ext=mp4]/bv*[height<=${h}]+ba/b`);
    } else {
      args.push('-f', 'bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]/bv*+ba/b');
    }
    args.push('--merge-output-format', 'mp4');
  }
  args.push(target);

  const r = await execFileAsync(bin, args, { timeout: 240000 });
  const saved = r.stdout.trim().split('\n').map((s) => s.trim()).filter((s) => s && fs.existsSync(s));
  if (!r.ok && !saved.length) {
    return `Erro no yt-dlp: ${(r.stderr || r.error || r.stdout).trim().slice(0, 320)}`;
  }
  if (saved.length) {
    return `Download concluído (${wantAudio ? 'MP3' : 'MP4'}) via yt-dlp!\nArquivo(s) salvo(s):\n${saved.map((f) => `- ${f}`).join('\n')}`;
  }
  return `Download finalizado na pasta ${outDir}.`;
}

/* ==================== 2. diagram-design ==================== */
const DIAGRAM_REF_MAP = [
  { re: /mermaid/i, ref: 'import-mermaid.md', label: 'Redesenho de Mermaid' },
  { re: /draw\.?io/i, ref: 'import-drawio.md', label: 'Redesenho de Draw.io' },
  { re: /excalidraw/i, ref: 'import-excalidraw.md', label: 'Redesenho de Excalidraw' },
  { re: /plantuml/i, ref: 'import-plantuml.md', label: 'Redesenho de PlantUML' },
  { re: /sequen|oauth|handshake|chamada.*servi|interac/i, ref: 'type-sequence.md', label: 'Diagrama de Sequência' },
  { re: /banco.*dados|tabela|sql|postgres|mysql|schema|entidade|relacionamento|\berd\b|\ber\b/i, ref: 'type-er.md', label: 'Diagrama ER / Banco de Dados' },
  { re: /arquitet|microserv|backend|frontend|infra|cloud|sistema|deploy|servid/i, ref: 'type-architecture.md', label: 'Arquitetura de Sistema' },
  { re: /fluxograma|flowchart|fluxo de decis|processo|workflow|algoritmo|passo a passo/i, ref: 'type-flowchart.md', label: 'Fluxograma' },
  { re: /gantt|cronograma|projeto.*prazo/i, ref: 'type-gantt.md', label: 'Gráfico de Gantt / Cronograma' },
  { re: /linha do tempo|timeline|histori|marcos|roadmap/i, ref: 'type-timeline.md', label: 'Linha do Tempo' },
  { re: /sankey|or[cç]amento|dinheiro|receita|despesa|funil|convers[aã]o|fluxo financeiro/i, ref: 'type-sankey.md', label: 'Diagrama Sankey' },
  { re: /organograma|equipe|hierarquia|departament|cargos|org.?chart/i, ref: 'type-org-chart.md', label: 'Organograma' },
  { re: /kanban|backlog|sprint|quadro/i, ref: 'type-kanban.md', label: 'Quadro Kanban' },
  { re: /uml|classe|orienta.*objeto/i, ref: 'type-uml-class.md', label: 'Diagrama de Classes UML' },
  { re: /estado|state|maquina de estado|ciclo de vida/i, ref: 'type-state.md', label: 'Diagrama de Estados' },
  { re: /fluxo de dados|data.?flow|pipeline|etl/i, ref: 'type-data-flow.md', label: 'Fluxo de Dados' },
  { re: /mapa mental|mind.?map|arvore|tree|taxonomia|categoria/i, ref: 'type-tree.md', label: 'Árvore / Mapa Mental' },
  { re: /jornada|journey|cliente|usuario|blueprint|atendimento/i, ref: 'type-journey.md', label: 'Jornada do Usuário' },
  { re: /espinha de peixe|ishikawa|fishbone|causa raiz/i, ref: 'type-fishbone.md', label: 'Espinha de Peixe (Ishikawa)' },
  { re: /git|branch|commit/i, ref: 'type-git-graph.md', label: 'Grafo Git' },
  { re: /calor|heatmap|matriz/i, ref: 'type-heatmap.md', label: 'Mapa de Calor' },
  { re: /quadrante|matriz 2x2|swot|prioriza/i, ref: 'type-quadrant.md', label: 'Quadrante / Matriz 2x2' },
  { re: /venn|intersec|sobrepos/i, ref: 'type-venn.md', label: 'Diagrama de Venn' },
  { re: /radar|aranha|competenc/i, ref: 'type-radar.md', label: 'Gráfico Radar' },
  { re: /piramid|hierarq.*nivel/i, ref: 'type-pyramid.md', label: 'Pirâmide' },
  { re: /camada|layers|pilha|stack/i, ref: 'type-layers.md', label: 'Diagrama em Camadas' },
  { re: /raia|swimlane|responsavel.*etapa/i, ref: 'type-swimlane.md', label: 'Diagrama de Raias (Swimlane)' },
];

function getDiagramGuide(input) {
  const a = input || {};
  const refsDir = path.join(PATHS.diagramDesign, 'references');
  if (!fs.existsSync(refsDir)) return 'Repositório diagram-design não encontrado em ~/.local/share/furana/repos/diagram-design.';

  const query = `${a.tipo || ''} ${a.pedido || ''} ${a.codigoFonte || ''}`.trim();
  const hit = DIAGRAM_REF_MAP.find((r) => r.re.test(query)) || { ref: 'type-architecture.md', label: 'Arquitetura / Diagrama Editorial' };
  const refPath = path.join(refsDir, hit.ref);
  const stylePath = path.join(refsDir, 'style-guide.md');

  const refText = fs.existsSync(refPath) ? fs.readFileSync(refPath, 'utf8').slice(0, 7500) : '';
  const styleText = fs.existsSync(stylePath) ? fs.readFileSync(stylePath, 'utf8').slice(0, 3500) : '';
  const allTypes = fs.readdirSync(refsDir).filter((f) => f.startsWith('type-')).map((f) => f.replace(/^type-|\.md$/g, ''));

  return [
    `# Diagram Design — Guia selecionado: ${hit.label} (${hit.ref})`,
    `Tipos suportados (${allTypes.length}): ${allTypes.join(', ')}`,
    'REGRAS OBRIGATÓRIAS:',
    '1. Gere UM ÚNICO arquivo `.html` autocontido com `<svg role="img" viewBox="...">` inline, `<title>` e `<desc>`, paleta limpa (1 cor de destaque principal, fundo editorial claro/escuro coerente, tipografia forte, sem poluição visual).',
    '2. Zero dependências externas pesadas (sem CDN de JS/Mermaid; SVG puro + CSS inline).',
    '3. Salve com `furana_diagram_design` (acao="salvar", nome="meu-diagrama.html", html="...") para rodar o validador oficial `self_check.py` e abrir no navegador!',
    '',
    '## Regras de Estilo (style-guide.md)',
    styleText,
    '',
    `## Referência Específica (${hit.ref})`,
    refText,
  ].join('\n');
}

async function saveAndVerifyDiagram(input) {
  const a = input || {};
  const html = String(a.html || '').trim();
  if (!html) return 'Forneça o código HTML completo do diagrama em `html`.';
  fs.mkdirSync(DIAGRAMS_DIR, { recursive: true });
  let base = String(a.nome || `diagrama-${Date.now()}`).replace(/[^a-zA-Z0-9._-]/g, '-');
  if (!/\.html?$/i.test(base)) base += '.html';
  const target = path.join(DIAGRAMS_DIR, base);
  fs.writeFileSync(target, html, 'utf8');

  // Executa validador oficial do cathrynlavery/diagram-design (self_check.py)
  let checkReport = '';
  const selfCheck = path.join(PATHS.diagramDesign, 'scripts', 'self_check.py');
  if (fs.existsSync(selfCheck)) {
    const pyCmd = IS_WIN ? 'python' : 'python3';
    const chk = await execFileAsync(pyCmd, [selfCheck, target], { timeout: 20000 });
    const out = [chk.stdout, chk.stderr].filter(Boolean).join('\n').trim();
    checkReport = chk.ok
      ? `Validação self_check.py: APROVADO ✅${out ? '\n' + out.slice(0, 600) : ''}`
      : (chk.code === 'ENOENT' ? '' : `Validação self_check.py encontrou pontos para ajustar:\n${out.slice(0, 1200)}`);
  }

  if (a.abrir !== false) {
    openFileCrossPlatform(target);
  }
  return `Diagrama salvo em: ${target}${checkReport ? '\n' + checkReport : ''}`;
}

/* ==================== 3. humanizer ==================== */
const AI_TELL_PATTERNS = [
  { label: 'Clichê PT-BR ("no mundo atual / em constante evolução")', re: /\b(no mundo atual|em constante evolu[cç][aã]o|nos dias de hoje|no cen[aá]rio atual)\b/gi },
  { label: 'Clichê PT-BR ("mergulhar fundo / jornada / revolucionar / potencializar")', re: /\b(mergulhar fundo|vamos mergulhar|jornada transformadora|revolucionar|potencializar|desbloquear todo o potencial|alavancar)\b/gi },
  { label: 'Fórmula de transição mecânica ("vale ressaltar / é crucial / além disso")', re: /\b(vale ressaltar|vale destacar|[eé] crucial notar|[eé] fundamental destacar|em suma|por fim, podemos concluir|al[eé]m disso, [eé] importante)\b/gi },
  { label: 'Contraste artificial ("não apenas X, mas também Y" / "not just X, but Y")', re: /\b(n[aã]o apenas .{3,60} mas tamb[eé]m|n[aã]o se trata apenas de|not just .{3,60} but also|isn't just .{3,50}—it's)\b/gi },
  { label: 'Vocabulário típico de IA em inglês (delve/tapestry/testament/pivotal/vibrant)', re: /\b(delve|tapestry|testament to|pivotal|vibrant|realm|ever-evolving|game-changer|fostering|underscore[sd]?|seamless(?:ly)?)\b/gi },
  { label: 'Excesso de travessões (—)', re: /—/g, minCount: 3 },
  { label: 'Rótulos em negrito em lista (**Item:** ...)', re: /(?:^|\n)\s*[-*•]\s*\*\*[^*]{2,40}:\*\*/g, minCount: 2 },
];

function analyzeHumanizer(input) {
  const a = input || {};
  const texto = String(a.texto || '').trim();
  const skillPath = path.join(PATHS.humanizer, 'SKILL.md');
  const skillMd = fs.existsSync(skillPath) ? fs.readFileSync(skillPath, 'utf8') : '';

  const findings = [];
  if (texto) {
    for (const pat of AI_TELL_PATTERNS) {
      const m = texto.match(pat.re);
      const count = m ? m.length : 0;
      if (count >= (pat.minCount || 1)) {
        findings.push(`- ${pat.label}: ${count} ocorrência(s) (${[...new Set(m.slice(0, 4))].join(', ')})`);
      }
    }
  }

  const rulesSnippet = skillMd
    ? skillMd.replace(/^---[\s\S]*?---\s*/, '').slice(0, 8500)
    : 'Reescreva com linguagem direta, humana, sem clichês, sem travessões excessivos, sem introduções ou conclusões infladas, preservando todos os fatos, nomes e citações.';

  return [
    '# Auditoria Humanizer (blader/humanizer v5.0)',
    a.tom ? `Tom pedido: ${a.tom}` : '',
    a.publico ? `Público-alvo: ${a.publico}` : '',
    texto ? (findings.length ? `Sinais de texto artificial detectados:\n${findings.join('\n')}` : 'Nenhum clichê óbvio na varredura automática — aplique revisão de ritmo, naturalidade e voz humana mesmo assim.') : 'Nenhum texto enviado para varredura; siga o guia abaixo.',
    '',
    'INSTRUÇÃO: Reescreva o texto mantendo 100% dos fatos, dados, nomes e intenção do autor, eliminando toda artificialidade e entregando a versão final pronta (sem notas meta de IA).',
    '',
    '## Regras do Humanizer (SKILL.md)',
    rulesSnippet,
  ].filter(Boolean).join('\n');
}

/* ==================== 4. superpowers ==================== */
const SUPERPOWERS_ROUTE_MAP = [
  { skill: 'systematic-debugging', re: /\b(bug|erro|crash|quebr|falha|debug|investigar|causa raiz|nao funciona|n[aã]o funciona|exce[cç][aã]o|travando|stacktrace)\b/i },
  { skill: 'brainstorming', re: /\b(brainstorm|ideia|come[cç]ar|criar um sistema|construir|novo projeto|requisito|spec|especifica[cç][aã]o|desenhar solu[cç][aã]o)\b/i },
  { skill: 'writing-plans', re: /\b(plano|planejar|planejamento|roteiro|etapas|arquitetar|organizar desenvolvimento|dividir tarefas)\b/i },
  { skill: 'executing-plans', re: /\b(executar plano|seguir o plano|implementar passo a passo)\b/i },
  { skill: 'test-driven-development', re: /\b(tdd|teste primeiro|test.?driven|escrever testes|cobertura de testes|teste unit[aá]rio)\b/i },
  { skill: 'requesting-code-review', re: /\b(code review|revisar c[oó]digo|revis[aã]o de c[oó]digo|auditar|review do pr|analisar c[oó]digo)\b/i },
  { skill: 'receiving-code-review', re: /\b(receber review|responder feedback|coment[aá]rios do pr)\b/i },
  { skill: 'verification-before-completion', re: /\b(verificar|validar antes|conferir se funciona|provar que funciona|revis[aã]o final|antes de entregar)\b/i },
  { skill: 'dispatching-parallel-agents', re: /\b(paralelo|v[aá]rios agentes|tarefas independentes|ao mesmo tempo)\b/i },
  { skill: 'subagent-driven-development', re: /\b(subagente|subagent|delegar etapas|aut[oô]nomo)\b/i },
  { skill: 'using-git-worktrees', re: /\b(worktree|isolad[ao] no git|branch isolada)\b/i },
  { skill: 'finishing-a-development-branch', re: /\b(finalizar branch|merge|fechar branch|preparar pr|pull request)\b/i },
  { skill: 'writing-skills', re: /\b(criar skill|escrever skill|nova habilidade)\b/i },
];

function listSuperpowers() {
  if (!fs.existsSync(PATHS.superpowers)) return [];
  return fs.readdirSync(PATHS.superpowers)
    .filter((d) => fs.existsSync(path.join(PATHS.superpowers, d, 'SKILL.md')))
    .sort();
}

function getSuperpowersWorkflow(input) {
  const a = input || {};
  const available = listSuperpowers();
  if (!available.length) return 'Repositório obra/superpowers não encontrado em ~/.local/share/furana/repos/superpowers.';

  const reqSkill = norm(a.skill || '');
  const tarefa = String(a.tarefa || '').trim();
  let chosen = available.find((s) => norm(s) === reqSkill || (reqSkill && norm(s).includes(reqSkill)));

  if (!chosen && tarefa) {
    const hit = SUPERPOWERS_ROUTE_MAP.find((r) => r.re.test(tarefa));
    if (hit && available.includes(hit.skill)) chosen = hit.skill;
  }
  if (!chosen) chosen = available.includes('using-superpowers') ? 'using-superpowers' : available[0];

  const md = fs.readFileSync(path.join(PATHS.superpowers, chosen, 'SKILL.md'), 'utf8');
  return [
    `# Superpowers — Skill ativada: ${chosen}`,
    `Skills disponíveis (${available.length}): ${available.join(', ')}`,
    '',
    md.slice(0, 12000),
  ].join('\n');
}

/* ==================== 5. mobile-mcp + ADB ==================== */
async function listAdbDevices() {
  const adb = findBin(PATHS.adb, IS_WIN ? 'adb.exe' : 'adb');
  if (!adb) return { ok: false, adb: '', devices: [] };
  const r = await execFileAsync(adb, ['devices', '-l'], { timeout: 10000 });
  if (!r.ok) return { ok: false, adb, devices: [], error: r.stderr || r.error };
  const devices = r.stdout
    .split('\n')
    .slice(1)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('*'))
    .map((l) => {
      const parts = l.split(/\s+/);
      const id = parts[0];
      const state = parts[1] || 'unknown';
      const modelM = l.match(/model:(\S+)/);
      return { id, state, model: modelM ? modelM[1] : id };
    });
  return { ok: true, adb, devices };
}

async function runMobile(input) {
  const a = input || {};
  const acao = norm(a.acao || 'dispositivos');
  const adb = findBin(PATHS.adb, IS_WIN ? 'adb.exe' : 'adb');
  const hasMcp = fs.existsSync(PATHS.mobileMcpEntry);

  if (!adb) {
    return `ADB não encontrado. Mobile MCP está ${hasMcp ? 'instalado' : 'ausente'}. Conecte um dispositivo Android com Depuração USB ou emulador.`;
  }

  const devInfo = await listAdbDevices();
  const readyDevs = devInfo.devices.filter((d) => d.state === 'device');
  const targetId = a.dispositivo || (readyDevs[0] && readyDevs[0].id) || '';

  if (/status|disposit|device|list|conect/.test(acao)) {
    if (!devInfo.devices.length) {
      return `Mobile MCP ativo (${hasMcp ? 'pronto' : 'não instalado'}) e ADB pronto, mas nenhum celular/emulador Android foi detectado no momento. Ative a Depuração USB no celular e conecte no PC (ou abra um emulador Android).`;
    }
    return `Dispositivos detectados (ADB + Mobile MCP):\n` + devInfo.devices.map((d) => `- ${d.id} (${d.model}) — estado: ${d.state}`).join('\n');
  }

  if (!targetId) {
    return 'Nenhum celular ou emulador Android pronto conectado (use Depuração USB no aparelho e autorize este PC).';
  }
  const baseArgs = ['-s', targetId];

  if (/print|screen|captur|tela/.test(acao)) {
    const outDir = path.join(getSysDir('pictures', IS_WIN ? 'Pictures' : 'Imagens'), 'Furana-Mobile');
    fs.mkdirSync(outDir, { recursive: true });
    const outFile = path.join(outDir, `mobile-${Date.now()}.png`);
    const r = await execFileAsync(adb, [...baseArgs, 'exec-out', 'screencap', '-p'], { timeout: 15000 });
    // exec-out binary precisa de spawn para preservar bytes PNG intactos
    const saved = await new Promise((resolve) => {
      const p = spawn(adb, [...baseArgs, 'exec-out', 'screencap', '-p'], { windowsHide: true });
      const chunks = [];
      p.stdout.on('data', (c) => chunks.push(c));
      p.on('close', (code) => {
        if (code === 0 && chunks.length) {
          fs.writeFileSync(outFile, Buffer.concat(chunks));
          resolve(true);
        } else resolve(false);
      });
      p.on('error', () => resolve(false));
    });
    if (!saved) return `Não consegui capturar a tela do dispositivo ${targetId}: ${r.stderr || r.error}`;
    openFileCrossPlatform(outFile);
    return `Screenshot do celular (${targetId}) salvo em: ${outFile}`;
  }

  if (/apps|aplicativ/.test(acao)) {
    const r = await execFileAsync(adb, [...baseArgs, 'shell', 'pm', 'list', 'packages', '-3'], { timeout: 15000 });
    const pkgs = r.stdout.split('\n').map((l) => l.replace(/^package:/, '').trim()).filter(Boolean);
    return pkgs.length ? `Apps instalados no celular (${pkgs.length}):\n${pkgs.slice(0, 40).join('\n')}` : 'Nenhum app de usuário listado.';
  }

  if (/abrir_url|url|link|site/.test(acao) && a.argumento) {
    const url = /^https?:\/\//i.test(a.argumento) ? a.argumento : 'https://' + a.argumento;
    const r = await execFileAsync(adb, [...baseArgs, 'shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', url], { timeout: 15000 });
    return r.ok ? `Abri ${url} no celular (${targetId}) ✅` : `Erro ao abrir URL no celular: ${r.stderr || r.error}`;
  }

  if (/abrir_app|launch|iniciar/.test(acao) && a.argumento) {
    const pkg = String(a.argumento).trim();
    const r = await execFileAsync(adb, [...baseArgs, 'shell', 'monkey', '-p', pkg, '-c', 'android.intent.category.LAUNCHER', '1'], { timeout: 15000 });
    return r.ok ? `App ${pkg} aberto no celular (${targetId}) ✅` : `Erro ao abrir app ${pkg}: ${r.stderr || r.error}`;
  }

  if (/tocar|tap|clicar/.test(acao) && a.x != null && a.y != null) {
    const r = await execFileAsync(adb, [...baseArgs, 'shell', 'input', 'tap', String(a.x), String(a.y)], { timeout: 10000 });
    return r.ok ? `Toquei em (${a.x}, ${a.y}) no celular (${targetId}) ✅` : `Erro no toque: ${r.stderr || r.error}`;
  }

  if (/digitar|escrever|texto/.test(acao) && (a.texto || a.argumento)) {
    const txt = String(a.texto || a.argumento).replace(/\s/g, '%s');
    const r = await execFileAsync(adb, [...baseArgs, 'shell', 'input', 'text', txt], { timeout: 10000 });
    return r.ok ? `Texto digitado no celular (${targetId}) ✅` : `Erro ao digitar: ${r.stderr || r.error}`;
  }

  if (/tecla|botao|home|voltar|back|power/.test(acao)) {
    const kMap = { home: '3', voltar: '4', back: '4', power: '26', enter: '66', volume_mais: '24', volume_menos: '25' };
    const code = kMap[norm(a.argumento || acao)] || '3';
    const r = await execFileAsync(adb, [...baseArgs, 'shell', 'input', 'keyevent', code], { timeout: 10000 });
    return r.ok ? `Botão acionado no celular (${targetId}) ✅` : `Erro ao pressionar botão: ${r.stderr || r.error}`;
  }

  if (/logs|logcat/.test(acao)) {
    const r = await execFileAsync(adb, [...baseArgs, 'logcat', '-d', '-t', '60'], { timeout: 15000 });
    return r.ok ? `Últimos logs do Android (${targetId}):\n${r.stdout.slice(-4000)}` : `Erro ao ler logs: ${r.stderr || r.error}`;
  }

  return `Use o servidor MCP mobile-mcp (37 ferramentas nativas: mobile_list_elements_on_screen, mobile_take_screenshot, mobile_launch_app, mobile_click_on_screen_at_coordinates, etc.) ou informe acao: dispositivos, screenshot, apps, abrir_url, abrir_app, tocar, digitar, tecla, logs.`;
}

/* ==================== Interpretador de comandos diretos e indiretos ==================== */
function extractUrl(text) {
  const m = String(text || '').match(/https?:\/\/[^\s"'<>]+/i);
  return m ? m[0].replace(/[.,;!?)]+$/, '') : '';
}

function matchDirectOrIndirect(text) {
  const raw = String(text || '').trim();
  const t = norm(raw);
  const url = extractUrl(raw);

  // 1. yt-dlp — comandos diretos e indiretos (vídeo, MP3, playlist, legenda, info, busca)
  // Nota: pedidos de "resumir vídeo" ficam para a IA chamar yt_dlp(acao="legenda") e resumir o conteúdo!
  const ytSite = /youtube\.com|youtu\.be|tiktok\.com|instagram\.com\/(?:reel|p|tv)|twitch\.tv|vimeo\.com|x\.com\/.*\/status|twitter\.com\/.*\/status/i.test(url);
  if (!/\b(resum\w*|explic\w*|traduz\w*|o que .* fala)\b/.test(t) && (/\byt-?dlp\b/.test(t) || /\b(baixa\w*|baixe|salva\w*|extrai\w*|converte\w*|pega\w*)\b.*\b(video|audio|mp3|mp4|musica|playlist|reels|shorts|tiktok|clipe|legenda|transcricao)\b/.test(t) || (ytSite && /\b(baixa\w*|salva\w*|extrai\w*|audio|mp3|mp4|legenda|transcricao|duracao|info|qualidade|quanto tempo)\b/.test(t)))) {
    // Não rouba "abaixa o volume da música"
    if (!/\b(volume|som)\b/.test(t) || url || /\b(mp3|mp4|yt-?dlp|video|playlist|reels|shorts|tiktok|legenda|transcricao)\b/.test(t)) {
      let acao = 'video';
      if (/\b(legenda\w*|subtitulo\w*|transcricao|transcrev\w*)\b/.test(t)) acao = 'legenda';
      else if (/\b(audio|mp3|musica|som offline|so o audio|escutar offline)\b/.test(t)) acao = 'audio';
      else if (/\b(playlist)\b/.test(t)) acao = 'playlist';
      else if (/\b(info|metadados|duracao|quanto tempo|qualidade|resolucao)\b/.test(t)) acao = 'info';
      const cleaned = raw
        .replace(url, '')
        .replace(/\b(?:yt-?dlp|baixa[r]?|baixe|salva[r]?|extrai[r]?|converte[r]?|pega[r]?|me da|quero|pra mim|por favor|esse|este|essa|esta|o|a|um|uma|em|no|na|do|da|de|video|audio|mp3|mp4|musica|offline|clipe|reels|shorts|playlist|legenda|transcricao|info)\b/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (url || cleaned.length >= 2) {
        return ['yt_dlp', { acao, url: url || '', busca: url ? '' : cleaned }];
      }
    }
  }

  // 2. mobile-mcp — comandos diretos e indiretos de celular/Android/emulador
  if (/\b(mobile.?mcp|adb)\b/.test(t) || /\b(celular|smartphone|android|emulador|telefone)\b/.test(t)) {
    if (/\b(conectad\w*|dispositiv\w*|tem algum|lista\w*|quais|status|ta ligado|esta ligado)\b/.test(t)) {
      return ['mobile_mcp', { acao: 'dispositivos' }];
    }
    if (/\b(print|screenshot|captur\w*|foto da tela|ver a tela|o que tem na tela)\b/.test(t)) {
      return ['mobile_mcp', { acao: 'screenshot' }];
    }
    if (/\b(apps|aplicativos)\b.*\b(instalad\w*|lista\w*|quais)\b|\b(lista\w*|quais)\b.*\b(apps|aplicativos)\b/.test(t)) {
      return ['mobile_mcp', { acao: 'apps' }];
    }
    if (/\b(logs|logcat)\b/.test(t)) {
      return ['mobile_mcp', { acao: 'logs' }];
    }
    if (url && /\b(abre|abrir|manda\w*|envia\w*)\b/.test(t)) {
      return ['mobile_mcp', { acao: 'abrir_url', argumento: url }];
    }
  }

  // 3. Conselho (mattakins/Council) — "chame o conselho", "convoca o conselho", "/council"
  {
    const cm = raw.match(/^(?:(?:furana|kobi|ei|oi)[,!.]?\s+)?(?:(?:cham[ae]r?|convoc[ae]r?|re[uú]n[aei]r?|consult[ae]r?|pergunt[ae]r?\s+(?:pro|para o))\s+(?:o\s+)?conselho|[\/$]council)\b[:,\s-]*(.*)$/i);
    if (cm) {
      const rest = String(cm[1] || '').trim();
      if (rest.length >= 3) {
        const semChairman = /\b(sem chairman|no chairman|skip synthesis|just the council)\b/i.test(rest);
        const salvar = /\b(salva|salvar|save)\b/i.test(rest);
        return ['conselho', { pedido: rest, semChairman, salvar }];
      }
    }
  }

  return null;
}

/* ==================== 6. Conselho (mattakins/Council) ==================== */
const COUNCIL_ADVISORS = [
  { name: 'Arquiteto Técnico', focus: 'viabilidade técnica, arquitetura, complexidade, escala e alternativas de engenharia' },
  { name: 'Estrategista de Produto', focus: 'valor real para o usuário, simplicidade, experiência, impacto e prioridades' },
  { name: 'Advogado do Diabo', focus: 'riscos ocultos, falhas prováveis, premissas questionáveis, casos de borda e armadilhas' },
  { name: 'Segurança & Confiabilidade', focus: 'segurança, privacidade, resiliência, manutenção a longo prazo e pontos de falha' },
  { name: 'Execução Prática', focus: 'o caminho mais rápido e enxuto para validar e entregar hoje (YAGNI, custo/tempo)' },
];

async function callCouncilLlm(sysPrompt, userPrompt, ctx, effortLevel) {
  const st = (ctx && ctx.getState && ctx.getState().settings) || {};
  const a = st.ai || {};
  const useApi = !!(a.autoFree || (a.provider && a.provider !== 'ollama') || st.perf);
  const getKey = (p) => (ctx && ctx.getKey ? String(ctx.getKey(p) || '').trim() : '');

  const gemKey = getKey('gemini');
  const venKey = getKey('venice');
  const orKey = getKey('openrouter');
  const cfRaw = getKey('cloudflare');
  const cfParts = cfRaw.match(/^([a-f0-9]{32})\s*[:|\/]\s*(.+)$/i);
  const cfAcc = cfParts ? cfParts[1].trim() : String(a.cloudflareAccountId || '').trim();
  const cfKey = cfAcc ? (cfParts ? cfParts[2].trim() : cfRaw) : '';
  const groqKey = getKey('groq');
  const oaiKey = getKey('openai');

  if (useApi && (gemKey || venKey || orKey || cfKey || groqKey || oaiKey)) {
    const keyMap = { gemini: gemKey, venice: venKey, openrouter: orKey, cloudflare: cfKey, groq: groqKey, openai: oaiKey };
    const order = [a.provider, 'gemini', 'venice', 'openrouter', 'cloudflare', 'groq', 'openai'].filter((v, i, arr) => v && v !== 'ollama' && arr.indexOf(v) === i);
    const provider = order.find((p) => keyMap[p]) || 'gemini';
    const key = keyMap[provider];
    const base = provider === 'gemini'
      ? 'https://generativelanguage.googleapis.com/v1beta/openai'
      : provider === 'venice'
        ? 'https://api.venice.ai/api/v1'
        : provider === 'openrouter'
          ? 'https://openrouter.ai/api/v1'
          : provider === 'cloudflare'
            ? `https://api.cloudflare.com/client/v4/accounts/${cfAcc}/ai/v1`
            : provider === 'groq'
              ? 'https://api.groq.com/openai/v1'
              : 'https://api.openai.com/v1';
    let model = a.provider === provider && a.cloudModel ? a.cloudModel : '';
    if (!model) {
      model = provider === 'gemini'
        ? (effortLevel === 'medium' ? 'gemini-4-helium' : 'gemini-3.8-flash')
        : provider === 'venice'
          ? (effortLevel === 'medium' ? 'grok-4-7' : 'deepseek-v4-1-flash-1017-uncensored')
          : provider === 'openrouter'
            ? (effortLevel === 'medium' ? 'openrouter/auto' : 'google/gemini-2.5-flash')
            : provider === 'cloudflare'
              ? (effortLevel === 'medium' ? '@cf/openai/gpt-oss-120b' : '@cf/meta/llama-3.3-70b-instruct-fp8-fast')
              : provider === 'groq'
                ? 'openai/gpt-oss-120b'
                : 'gpt-4o-mini';
    }
    const headers = { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
    if (provider === 'openrouter') {
      headers['HTTP-Referer'] = 'https://github.com/resenhadev123321/openfurana';
      headers['X-Title'] = 'Furana';
    }
    const body = {
      model,
      messages: [
        { role: 'system', content: sysPrompt },
        { role: 'user', content: userPrompt },
      ],
      max_tokens: effortLevel === 'medium' ? 1400 : 500,
      ...(provider === 'gemini' ? { reasoning_effort: effortLevel === 'medium' ? 'medium' : 'low' } : {}),
    };
    const r = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(45000),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) {
      return { ok: true, model, text: String(j.choices[0].message.content).trim() };
    }
    // Se modelo escolhido falhou (ex.: 404/429), tenta fallback rápido no mesmo provedor
    const fallbacks = provider === 'gemini'
      ? ['gemini-3.8-flash', 'gemini-4-helium', 'gemini-flash-latest']
      : provider === 'venice'
        ? ['deepseek-v4-1-flash-1017-uncensored', 'grok-4-7', 'kimi-k3', 'qwen-3-8-27b']
        : provider === 'openrouter'
          ? ['openrouter/auto', 'google/gemini-2.5-flash', 'deepseek/deepseek-chat-v3-0324', 'meta-llama/llama-3.3-70b-instruct:free']
          : provider === 'cloudflare'
            ? ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/openai/gpt-oss-120b', '@cf/qwen/qwen2.5-coder-32b-instruct', '@cf/meta/llama-4-scout-17b-16e-instruct']
            : provider === 'groq'
              ? ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'llama-3.3-70b-versatile']
              : [];
    for (const fb of fallbacks) {
      if (fb === model) continue;
      const r2 = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          ...body,
          model: fb,
          ...(provider === 'gemini' ? { reasoning_effort: effortLevel === 'medium' ? 'medium' : 'low' } : {}),
        }),
        signal: AbortSignal.timeout(35000),
      });
      const j2 = await r2.json().catch(() => ({}));
      if (r2.ok && j2.choices && j2.choices[0] && j2.choices[0].message && j2.choices[0].message.content) {
        return { ok: true, model: fb, text: String(j2.choices[0].message.content).trim() };
      }
    }
  }

  // Modo Local (Ollama)
  const localModel = (a.model && !/embed/i.test(a.model)) ? a.model : 'qwen3.5:4b';
  try {
    const r = await fetch('http://127.0.0.1:11434/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: localModel,
        stream: false,
        think: false,
        keep_alive: '3m',
        options: { temperature: 0.5, num_ctx: 6144 },
        messages: [
          { role: 'system', content: sysPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
      signal: AbortSignal.timeout(90000),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.message && j.message.content) {
      return { ok: true, model: localModel, text: String(j.message.content).trim() };
    }
    return { ok: false, error: j.error || `Ollama HTTP ${r.status}` };
  } catch (e) {
    return { ok: false, error: e.message || 'Ollama indisponível' };
  }
}

async function runCouncil(input, ctx) {
  const a = input || {};
  const pedido = String(a.pedido || a.pergunta || a.query || '').trim();
  if (!pedido) return 'Informe a pergunta, decisão ou ideia para o Conselho analisar.';

  const st = (ctx && ctx.getState && ctx.getState().settings) || {};
  const aiCfg = st.ai || {};
  const isCloud = !!(aiCfg.autoFree || (aiCfg.provider && aiCfg.provider !== 'ollama') || st.perf)
    && !!(ctx && ctx.getKey && (ctx.getKey('gemini') || ctx.getKey('venice') || ctx.getKey('openrouter') || ctx.getKey('cloudflare') || ctx.getKey('groq') || ctx.getKey('openai')));

  const count = Math.min(5, Math.max(3, Number(a.conselheiros) || (isCloud ? 5 : 3)));
  const advisors = COUNCIL_ADVISORS.slice(0, count);

  const askAdvisor = async (adv) => {
    const sys = `Você é o conselheiro "${adv.name}" do Conselho Furana. Seu foco exclusivo é: ${adv.focus}. Responda em português do Brasil em 3 a 5 linhas objetivas, começando com sua posição clara (ex.: RECOMENDO / CUIDADO / ALTERNATIVA) e os motivos principais.`;
    const r = await callCouncilLlm(sys, `Questão para o Conselho:\n${pedido}`, ctx, 'low');
    return { name: adv.name, ...r };
  };

  let opinions = [];
  if (isCloud) {
    opinions = await Promise.all(advisors.map(askAdvisor));
  } else {
    // Em Ollama local executa sequencialmente para evitar disputa de VRAM/RAM
    for (const adv of advisors) opinions.push(await askAdvisor(adv));
  }

  const okOpinions = opinions.filter((o) => o.ok && o.text);
  if (!okOpinions.length) {
    const err = (opinions[0] && opinions[0].error) || 'Nenhuma IA respondeu';
    return `Não consegui reunir o Conselho agora (${err}). Verifique se o Ollama está rodando ou se a chave da API em Cérebro está conectada.`;
  }

  const opinionsBlock = okOpinions.map((o) => `### ${o.name} (${o.model})\n${o.text}`).join('\n\n');

  let finalDoc = '';
  if (a.semChairman) {
    finalDoc = `## 🏛️ Parecer dos Conselheiros (${okOpinions.length})\n\n${opinionsBlock}`;
  } else {
    const chairSys = `Você é o **Chairman** do Conselho (framework mattakins/Council). Você recebeu apenas a pergunta e os pareceres independentes dos conselheiros. Sintetize de forma imparcial, clara e acionável em português do Brasil com as seções:\n1. **Veredito do Chairman** (decisão direta + por quê)\n2. **Consensos & Divergências** (onde concordam e onde divergem)\n3. **Próximo Passo Recomendado** (ação concreta imediata)`;
    const chairRes = await callCouncilLlm(chairSys, `Pergunta:\n${pedido}\n\nPareceres dos Conselheiros:\n${opinionsBlock}`, ctx, 'medium');
    const chairText = chairRes.ok ? chairRes.text : 'Síntese indisponível; veja os pareceres individuais abaixo.';
    finalDoc = [
      `## 🏛️ Conselho Furana (${okOpinions.length} conselheiros${chairRes.ok ? ` · Chairman: ${chairRes.model}` : ''})`,
      '',
      chairText,
      '',
      '---',
      '### Pareceres Individuais',
      opinionsBlock,
    ].join('\n');
  }

  if (a.salvar) {
    const outDir = path.join(getSysDir('documents', IS_WIN ? 'Documents' : 'Documentos'), 'Furana', 'conselhos');
    fs.mkdirSync(outDir, { recursive: true });
    const d = new Date();
    const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const slug = norm(pedido).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').split('-').slice(0, 4).join('-') || 'decisao';
    const outFile = path.join(outDir, `council-${ymd}-${slug}.md`);
    fs.writeFileSync(outFile, `# Conselho: ${pedido}\n\n${finalDoc}\n`, 'utf8');
    finalDoc += `\n\n📄 Salvo em: ${outFile}`;
  }

  return finalDoc;
}

/* ==================== 7. Terminal, Downloads, Instalação e Desinstalação ==================== */
function humanBytes(b) {
  return b >= 1e9 ? (b / 1e9).toFixed(2) + ' GB' : b >= 1e6 ? (b / 1e6).toFixed(2) + ' MB' : b >= 1e3 ? Math.round(b / 1e3) + ' KB' : b + ' B';
}

function resolveUserPath(p, defaultDir) {
  try {
    const F = require('./files');
    if (!p) return defaultDir || F.userDir('downloads');
    return F.resolve(p);
  } catch {
    const s = String(p || '').trim();
    if (!s) return defaultDir || path.join(HOME, 'Downloads');
    if (s.startsWith('~/')) return path.join(HOME, s.slice(2));
    return path.isAbsolute(s) ? s : path.join(defaultDir || HOME, s);
  }
}

function runBashWithSudo(cmd, opts) {
  const o = opts || {};
  const sudoPass = o.sudoSenha ? String(o.sudoSenha) : '';
  const timeoutMs = Math.min(600000, Math.max(5000, (Number(o.timeoutSeg) || 180) * 1000));
  const cwd = o.cwd && fs.existsSync(String(o.cwd)) ? String(o.cwd) : HOME;

  // Windows 10/11: executa via PowerShell não-interativo
  if (IS_WIN) {
    return new Promise((resolve) => {
      const extraBins = [path.join(FURANA_SHARE, 'bin'), path.join(FURANA_SHARE, 'platform-tools')].filter((p) => fs.existsSync(p));
      const env = {
        ...process.env,
        PATH: [...extraBins, process.env.PATH || ''].filter(Boolean).join(';'),
      };
      const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', String(cmd || '')], {
        cwd,
        env,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let stdout = '';
      let stderr = '';
      let killedByTimeout = false;
      const timer = setTimeout(() => {
        killedByTimeout = true;
        try { child.kill(); } catch { /* ignore */ }
      }, timeoutMs);
      child.stdout.on('data', (d) => { stdout += d.toString(); if (stdout.length > 1024 * 1024) stdout = stdout.slice(-1024 * 1024); });
      child.stderr.on('data', (d) => { stderr += d.toString(); if (stderr.length > 512 * 1024) stderr = stderr.slice(-512 * 1024); });
      child.on('close', (code) => {
        clearTimeout(timer);
        resolve({
          ok: code === 0 && !killedByTimeout,
          code: killedByTimeout ? 124 : code,
          timedOut: killedByTimeout,
          output: [stdout, stderr].filter(Boolean).join('\n').trim().slice(-12000),
        });
      });
      child.on('error', (err) => {
        clearTimeout(timer);
        resolve({ ok: false, code: -1, timedOut: false, output: err.message });
      });
    });
  }

  // Se houver senha do sudo e o comando usar sudo, injeta -S -p '' para ler do stdin sem travar em TTY
  let finalCmd = String(cmd || '');
  if (sudoPass && /\bsudo\b/.test(finalCmd)) {
    finalCmd = finalCmd.replace(/\bsudo\s+(?!-S\b)/g, "sudo -S -p '' ");
  }

  return new Promise((resolve) => {
    const env = {
      ...process.env,
      DEBIAN_FRONTEND: 'noninteractive',
      APT_LISTCHANGES_FRONTEND: 'none',
      PATH: `${path.join(HOME, '.local', 'bin')}:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/snap/bin:${process.env.PATH || ''}`,
    };
    const child = spawn('bash', ['-lc', finalCmd], { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let killedByTimeout = false;

    const timer = setTimeout(() => {
      killedByTimeout = true;
      try { child.kill('SIGTERM'); } catch { /* ignore */ }
      setTimeout(() => { try { child.kill('SIGKILL'); } catch { /* ignore */ } }, 2000);
    }, timeoutMs);

    child.stdout.on('data', (d) => {
      stdout += d.toString();
      if (stdout.length > 1024 * 1024) stdout = stdout.slice(-1024 * 1024);
    });
    child.stderr.on('data', (d) => {
      stderr += d.toString();
      if (stderr.length > 512 * 1024) stderr = stderr.slice(-512 * 1024);
    });

    if (sudoPass && child.stdin) {
      // Envia a senha algumas vezes caso o script encadeie múltiplos comandos sudo
      try {
        child.stdin.write(`${sudoPass}\n${sudoPass}\n${sudoPass}\n`);
        child.stdin.end();
      } catch { /* ignore */ }
    } else if (child.stdin) {
      try { child.stdin.end(); } catch { /* ignore */ }
    }

    child.on('close', (code) => {
      clearTimeout(timer);
      let out = [stdout, stderr].filter(Boolean).join('\n').trim();
      if (sudoPass) {
        out = out.split(sudoPass).join('***');
      }
      resolve({
        ok: code === 0 && !killedByTimeout,
        code: killedByTimeout ? 124 : code,
        timedOut: killedByTimeout,
        output: out.slice(-12000),
      });
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ ok: false, code: -1, timedOut: false, output: err.message });
    });
  });
}

async function runShellCommand(input) {
  const a = input || {};
  const cmd = String(a.comando || a.cmd || '').trim();
  if (!cmd) return 'Informe o parâmetro "comando".';
  const res = await runBashWithSudo(cmd, {
    cwd: a.cwd ? resolveUserPath(a.cwd, HOME) : HOME,
    sudoSenha: a.sudoSenha || a.senha || '',
    timeoutSeg: a.timeoutSeg || 180,
  });
  if (res.timedOut) {
    return `Tempo limite atingido (${a.timeoutSeg || 180}s).\nSaída parcial:\n${res.output || '(sem saída)'}`;
  }
  if (!res.ok) {
    return `Comando terminou com código ${res.code}:\n${res.output || '(sem saída)'}`;
  }
  return res.output || 'Comando executado com sucesso (sem saída de texto).';
}

async function downloadFile(input) {
  const a = input || {};
  const url = String(a.url || '').trim();
  if (!url || !/^https?:\/\//i.test(url)) {
    return 'Informe uma URL válida (http:// ou https://) em "url". Para baixar vídeos do YouTube/TikTok/Instagram use yt_dlp.';
  }

  let destDir = resolveUserPath(a.destino || 'downloads');
  let explicitFile = '';
  if (a.destino && /\.[a-zA-Z0-9]{1,8}$/.test(String(a.destino)) && !fs.existsSync(destDir)) {
    explicitFile = destDir;
    destDir = path.dirname(destDir);
  }
  fs.mkdirSync(destDir, { recursive: true });

  let fileName = String(a.nome || '').trim().replace(/[\\/]/g, '_');
  if (!fileName && explicitFile) fileName = path.basename(explicitFile);
  if (!fileName) {
    try {
      const u = new URL(url);
      const base = decodeURIComponent(path.basename(u.pathname || '')).replace(/[<>:"|?*]/g, '_');
      if (base && base !== '/' && base.includes('.')) fileName = base;
    } catch { /* ignore */ }
  }
  if (!fileName) fileName = `download-${Date.now()}`;

  const outPath = path.join(destDir, fileName);
  const curlCmd = IS_WIN ? 'curl.exe' : 'curl';
  const r = await execFileAsync(curlCmd, [
    '-fL',
    '--retry', '2',
    '--connect-timeout', '20',
    '--max-time', '600',
    '-A', 'Mozilla/5.0 FuranaDownloader/5.0',
    '-o', outPath,
    url,
  ], { timeout: 610000 });

  if (!r.ok || !fs.existsSync(outPath)) {
    // Fallback via Node fetch (caso curl.exe não esteja disponível)
    try {
      const resp = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 FuranaDownloader/5.0' }, signal: AbortSignal.timeout(600000) });
      if (!resp.ok) return `Falha ao baixar ${url}: HTTP ${resp.status}`;
      const ab = await resp.arrayBuffer();
      fs.writeFileSync(outPath, Buffer.from(ab));
    } catch (e) {
      return `Falha ao baixar ${url}: ${(r.stderr || r.error || e.message || 'erro HTTP').trim().slice(0, 300)}`;
    }
  }

  const st = fs.statSync(outPath);
  if (/\.appimage$/i.test(outPath)) {
    try { fs.chmodSync(outPath, 0o755); } catch { /* ignore */ }
  }
  return `Download concluído ✅\nArquivo: ${outPath}\nTamanho: ${humanBytes(st.size)}`;
}

const KNOWN_APPS = {
  anydesk: { flatpak: 'com.anydesk.Anydesk', apt: 'anydesk' },
  chrome: { flatpak: 'com.google.Chrome', debUrl: 'https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb', apt: 'google-chrome-stable' },
  'google-chrome': { flatpak: 'com.google.Chrome', debUrl: 'https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb', apt: 'google-chrome-stable' },
  discord: { flatpak: 'com.discordapp.Discord', debUrl: 'https://discord.com/api/download?platform=linux&format=deb', apt: 'discord' },
  vscode: { flatpak: 'com.visualstudio.code', snap: 'code --classic', apt: 'code' },
  code: { flatpak: 'com.visualstudio.code', snap: 'code --classic', apt: 'code' },
  obs: { flatpak: 'com.obsproject.Studio', apt: 'obs-studio' },
  'obs-studio': { flatpak: 'com.obsproject.Studio', apt: 'obs-studio' },
  vlc: { apt: 'vlc', flatpak: 'org.videolan.VLC' },
  gimp: { apt: 'gimp', flatpak: 'org.gimp.GIMP' },
  spotify: { flatpak: 'com.spotify.Client', snap: 'spotify' },
  steam: { flatpak: 'com.valvesoftware.Steam', apt: 'steam' },
  telegram: { flatpak: 'org.telegram.desktop', apt: 'telegram-desktop' },
  brave: { flatpak: 'com.brave.Browser', apt: 'brave-browser' },
  zoom: { flatpak: 'us.zoom.Zoom' },
  postman: { flatpak: 'com.getpostman.Postman' },
  insomnia: { flatpak: 'rest.insomnia.Insomnia' },
  dbeaver: { flatpak: 'io.dbeaver.DBeaverCommunity' },
  blender: { apt: 'blender', flatpak: 'org.blender.Blender' },
  krita: { apt: 'krita', flatpak: 'org.kde.krita' },
  inkscape: { apt: 'inkscape', flatpak: 'org.inkscape.Inkscape' },
  audacity: { apt: 'audacity', flatpak: 'org.audacityteam.Audacity' },
  qbittorrent: { apt: 'qbittorrent', flatpak: 'org.qbittorrent.qBittorrent' },
  remmina: { apt: 'remmina', flatpak: 'org.remmina.Remmina' },
  rustdesk: { flatpak: 'com.rustdesk.RustDesk' },
  lutris: { flatpak: 'net.lutris.Lutris', apt: 'lutris' },
  heroic: { flatpak: 'com.heroicgameslauncher.hgl' },
  bottles: { flatpak: 'com.usebottles.bottles' },
  sober: { flatpak: 'org.vinegarhq.Sober' },
  roblox: { flatpak: 'org.vinegarhq.Sober' },
};

async function canRunPasswordlessSudo() {
  const r = await execFileAsync('sudo', ['-n', 'true'], { timeout: 3000 });
  return r.ok;
}

async function hasAptCandidate(pkg) {
  if (!/^[a-z0-9][a-z0-9+.-]*$/i.test(pkg)) return false;
  const r = await execFileAsync('apt-cache', ['policy', pkg], { timeout: 6000 });
  if (!r.ok) return false;
  const m = r.stdout.match(/Candidate:\s*(\S+)/i) || r.stdout.match(/Candidato:\s*(\S+)/i);
  return !!(m && m[1] && m[1] !== '(none)' && m[1] !== '(nenhum)');
}

async function findFlatpakAppId(query) {
  if (/^[a-z0-9_]+\.[a-z0-9_-]+\.[a-z0-9_.-]+$/i.test(query)) return query;
  const r = await execFileAsync('flatpak', ['search', '--columns=application', query], { timeout: 15000 });
  if (!r.ok) return '';
  const ids = r.stdout.split('\n').map((l) => l.trim()).filter((l) => /^[a-z0-9_]+\.[a-z0-9_-]+\.[a-z0-9_.-]+$/i.test(l));
  if (!ids.length) return '';
  const low = query.toLowerCase();
  return ids.find((id) => id.toLowerCase().endsWith('.' + low) || id.toLowerCase().includes(low)) || ids[0];
}

const KNOWN_WIN_WINGET = {
  anydesk: 'AnyDeskSoftwareGmbH.AnyDesk',
  chrome: 'Google.Chrome',
  'google-chrome': 'Google.Chrome',
  discord: 'Discord.Discord',
  vscode: 'Microsoft.VisualStudioCode',
  code: 'Microsoft.VisualStudioCode',
  obs: 'OBSProject.OBSStudio',
  'obs-studio': 'OBSProject.OBSStudio',
  vlc: 'VideoLAN.VLC',
  gimp: 'GIMP.GIMP',
  spotify: 'Spotify.Spotify',
  steam: 'Valve.Steam',
  telegram: 'Telegram.TelegramDesktop',
  brave: 'Brave.Brave',
  zoom: 'Zoom.Zoom',
  postman: 'Postman.Postman',
  insomnia: 'Insomnia.Insomnia',
  dbeaver: 'dbeaver.dbeaver',
  blender: 'BlenderFoundation.Blender',
  krita: 'KDE.Krita',
  inkscape: 'Inkscape.Inkscape',
  audacity: 'Audacity.Audacity',
  qbittorrent: 'qBittorrent.qBittorrent',
  rustdesk: 'RustDesk.RustDesk',
  '7zip': '7zip.7zip',
  git: 'Git.Git',
  python: 'Python.Python.3.12',
  nodejs: 'OpenJS.NodeJS.LTS',
  ollama: 'Ollama.Ollama',
  ffmpeg: 'Gyan.FFmpeg',
};

async function managePackageWindows(a, acao, rawPkg, urlInstaller, mgr) {
  const key = norm(rawPkg).replace(/\s+/g, '-');
  const wingetId = KNOWN_WIN_WINGET[key] || KNOWN_WIN_WINGET[norm(rawPkg)] || '';

  if (acao === 'instalar') {
    if (urlInstaller || /\.(exe|msi)$/i.test(rawPkg)) {
      let localFile = rawPkg;
      if (urlInstaller) {
        const ext = /\.msi(?:\?|$)/i.test(urlInstaller) ? '.msi' : '.exe';
        const dlName = `${key || 'instalador'}${ext}`;
        const dlOut = await downloadFile({ url: urlInstaller, destino: 'downloads', nome: dlName });
        if (!dlOut.includes('Download concluído')) return dlOut;
        const m = dlOut.match(/Arquivo:\s*(.+)/);
        localFile = m ? m[1].trim() : path.join(resolveUserPath('downloads'), dlName);
      } else {
        localFile = resolveUserPath(rawPkg);
      }
      const cmd = /\.msi$/i.test(localFile)
        ? `Start-Process msiexec.exe -ArgumentList '/i','"${localFile}"','/qn','/norestart' -Wait`
        : `Start-Process -FilePath "${localFile}" -ArgumentList '/S' -Wait`;
      const r = await runBashWithSudo(cmd, { timeoutSeg: 300 });
      return r.ok ? `Instalador executado com sucesso (${localFile}) ✅` : `Instalador baixado em ${localFile} (código ${r.code}).`;
    }
    if (mgr === 'pip') {
      const r = await runBashWithSudo(`python -m pip install --user "${rawPkg}"`, { timeoutSeg: 240 });
      return r.ok ? `Pacote Python "${rawPkg}" instalado ✅` : `Erro no pip:\n${r.output.slice(-600)}`;
    }
    if (mgr === 'npm') {
      const r = await runBashWithSudo(`npm install -g "${rawPkg}"`, { timeoutSeg: 240 });
      return r.ok ? `Pacote npm "${rawPkg}" instalado ✅` : `Erro no npm:\n${r.output.slice(-600)}`;
    }
    // WinGet (nativo do Windows 10/11)
    const wgTarget = wingetId ? `-e --id "${wingetId}"` : `"${rawPkg}"`;
    const r = await runBashWithSudo(`winget install ${wgTarget} --accept-package-agreements --accept-source-agreements --silent`, { timeoutSeg: 360 });
    if (r.ok) return `"${rawPkg}" instalado com sucesso no Windows via WinGet ✅`;
    return `Erro ao instalar "${rawPkg}" via WinGet:\n${r.output.slice(-800)}`;
  }

  // Desinstalar no Windows 10/11
  if (mgr === 'pip') {
    const r = await runBashWithSudo(`python -m pip uninstall -y "${rawPkg}"`, { timeoutSeg: 120 });
    return r.ok ? `Pacote Python "${rawPkg}" removido ✅` : `Erro no pip:\n${r.output.slice(-500)}`;
  }
  if (mgr === 'npm') {
    const r = await runBashWithSudo(`npm uninstall -g "${rawPkg}"`, { timeoutSeg: 120 });
    return r.ok ? `Pacote npm "${rawPkg}" removido ✅` : `Erro no npm:\n${r.output.slice(-500)}`;
  }
  const wgTarget = wingetId ? `-e --id "${wingetId}"` : `"${rawPkg}"`;
  const r = await runBashWithSudo(`winget uninstall ${wgTarget} --silent`, { timeoutSeg: 300 });
  return r.ok ? `"${rawPkg}" desinstalado com sucesso via WinGet ✅` : `Erro ao desinstalar "${rawPkg}" via WinGet:\n${r.output.slice(-800)}`;
}

async function managePackage(input) {
  const a = input || {};
  const acao = /desinstal|remov|apag|uninstal|purge/i.test(norm(a.acao || 'instalar')) ? 'desinstalar' : 'instalar';
  const rawPkg = String(a.pacote || a.programa || a.nome || '').trim();
  const urlDeb = String(a.urlDeb || (/^https?:\/\//i.test(rawPkg) ? rawPkg : '') || '').trim();
  const sudoSenha = String(a.sudoSenha || a.senha || '').trim();
  const mgr = norm(a.gerenciador || 'auto');

  if (!rawPkg && !urlDeb) return 'Informe o nome do programa/pacote em "pacote" (ou link em "urlDeb").';
  if (IS_WIN) return await managePackageWindows(a, acao, rawPkg, urlDeb, mgr);

  const key = norm(rawPkg).replace(/\s+/g, '-');
  const known = KNOWN_APPS[key] || KNOWN_APPS[norm(rawPkg)] || null;
  const canSudo = !!sudoSenha || await canRunPasswordlessSudo();

  if (acao === 'instalar') {
    // 1. Instalação via URL direta (.deb ou .AppImage) ou arquivo local .deb
    if (urlDeb || /\.deb$/i.test(rawPkg)) {
      let localFile = rawPkg;
      if (urlDeb) {
        const isAppImg = /\.appimage(?:\?|$)/i.test(urlDeb);
        const dlName = isAppImg ? `${key || 'app'}.AppImage` : `${key || 'pacote'}.deb`;
        const dlOut = await downloadFile({ url: urlDeb, destino: 'downloads', nome: dlName });
        if (!dlOut.includes('Download concluído')) return dlOut;
        const m = dlOut.match(/Arquivo:\s*(.+)/);
        localFile = m ? m[1].trim() : path.join(resolveUserPath('downloads'), dlName);
        if (isAppImg) return `AppImage baixado e tornado executável ✅\nCaminho: ${localFile}`;
      } else {
        localFile = resolveUserPath(rawPkg);
      }
      if (!canSudo) {
        return `Arquivo .deb pronto em ${localFile}, mas preciso da senha do sudo (parâmetro sudoSenha) para concluir a instalação no sistema com apt/dpkg.`;
      }
      const r = await runBashWithSudo(`sudo apt-get install -y "${localFile}"`, { sudoSenha, timeoutSeg: 300 });
      return r.ok
        ? `Programa instalado com sucesso a partir de ${localFile} ✅\n${r.output.slice(-600)}`
        : `Erro ao instalar ${localFile}:\n${r.output.slice(-900)}`;
    }

    // 2. Gerenciador explícito pip / npm
    if (mgr === 'pip') {
      const r = await runBashWithSudo(`python3 -m pip install --user "${rawPkg}" || python3 -m pip install --user --break-system-packages "${rawPkg}"`, { timeoutSeg: 240 });
      return r.ok ? `Pacote Python "${rawPkg}" instalado ✅\n${r.output.slice(-500)}` : `Erro no pip:\n${r.output.slice(-800)}`;
    }
    if (mgr === 'npm') {
      const r = await runBashWithSudo(`npm install -g "${rawPkg}"`, { sudoSenha, timeoutSeg: 240 });
      return r.ok ? `Pacote npm "${rawPkg}" instalado ✅\n${r.output.slice(-500)}` : `Erro no npm:\n${r.output.slice(-800)}`;
    }

    // 3. APT (quando pedido explicitamente ou disponível nos repositórios + sudo disponível)
    const aptPkg = (known && known.apt) || rawPkg;
    if (mgr === 'apt' || (mgr === 'auto' && canSudo && await hasAptCandidate(aptPkg))) {
      if (!canSudo) return `Para instalar "${aptPkg}" via APT preciso da senha do sudo (ou permita instalar via Flatpak sem sudo).`;
      const r = await runBashWithSudo(`sudo apt-get update -y && sudo apt-get install -y "${aptPkg}"`, { sudoSenha, timeoutSeg: 300 });
      if (r.ok) return `"${aptPkg}" instalado com sucesso via APT ✅`;
      if (mgr === 'apt') return `Falha ao instalar "${aptPkg}" via APT:\n${r.output.slice(-900)}`;
    }

    // 4.DEB oficial conhecido quando canSudo está disponível e o usuário prefere pacote nativo
    if (mgr === 'deb' || (mgr === 'auto' && known && known.debUrl && canSudo && !known.flatpak)) {
      return await managePackage({ ...a, urlDeb: known.debUrl, gerenciador: 'deb' });
    }

    // 5. Flatpak (Flathub --user não exige sudo e funciona para AnyDesk, Discord, Chrome, Spotify, Steam, OBS, etc.!)
    if (mgr === 'flatpak' || mgr === 'auto') {
      const fpId = (known && known.flatpak) || await findFlatpakAppId(rawPkg);
      if (fpId) {
        let r = await runBashWithSudo(`flatpak install --user -y --noninteractive flathub "${fpId}"`, { timeoutSeg: 360 });
        if (!r.ok && canSudo) {
          r = await runBashWithSudo(`sudo flatpak install --system -y --noninteractive flathub "${fpId}"`, { sudoSenha, timeoutSeg: 360 });
        }
        if (r.ok) return `"${rawPkg}" (${fpId}) instalado com sucesso via Flatpak (Flathub) ✅`;
        if (mgr === 'flatpak') return `Falha ao instalar "${fpId}" via Flatpak:\n${r.output.slice(-900)}`;
      }
    }

    // 6. Se conhecido tiver debUrl e sudo estiver disponível
    if (known && known.debUrl && canSudo) {
      return await managePackage({ ...a, urlDeb: known.debUrl, gerenciador: 'deb' });
    }

    // 7. Snap como último fallback
    if ((mgr === 'snap' || mgr === 'auto') && canSudo) {
      const snapCmd = (known && known.snap) || `"${rawPkg}"`;
      const r = await runBashWithSudo(`sudo snap install ${snapCmd}`, { sudoSenha, timeoutSeg: 300 });
      if (r.ok) return `"${rawPkg}" instalado com sucesso via Snap ✅`;
    }

    return `Não encontrei um pacote pronto para "${rawPkg}" nos repositórios APT/Flathub${!canSudo ? ' (ou faltou a senha do sudo para pacotes de sistema)' : ''}. Você pode passar o link direto do .deb/.AppImage em urlDeb ou usar rodar_comando.`;
  }

  // ==================== DESINSTALAR ====================
  const logs = [];

  // 1. Verifica Flatpak instalado (user ou system)
  const fpList = await execFileAsync('flatpak', ['list', '--columns=application,installation'], { timeout: 10000 });
  if (fpList.ok) {
    const targetFp = (known && known.flatpak) || '';
    const hitLine = fpList.stdout.split('\n').map((l) => l.trim()).filter(Boolean).find((l) => {
      const id = l.split(/\s+/)[0] || '';
      return (targetFp && id.toLowerCase() === targetFp.toLowerCase()) || id.toLowerCase().includes(norm(rawPkg).replace(/\s+/g, ''));
    });
    if (hitLine) {
      const [appId, instKind] = hitLine.split(/\s+/);
      const cmd = instKind === 'user'
        ? `flatpak uninstall --user -y --noninteractive "${appId}"`
        : (canSudo ? `sudo flatpak uninstall --system -y --noninteractive "${appId}"` : `flatpak uninstall -y --noninteractive "${appId}"`);
      const r = await runBashWithSudo(cmd, { sudoSenha, timeoutSeg: 180 });
      if (r.ok) logs.push(`Removido do Flatpak: ${appId} ✅`);
      else logs.push(`Falha ao remover Flatpak ${appId}: ${r.output.slice(-400)}`);
    }
  }

  // 2. Verifica dpkg / APT instalado
  const aptCand = (known && known.apt) || rawPkg;
  const dp = await execFileAsync('dpkg-query', ['-W', '-f=${Status}', aptCand], { timeout: 6000 });
  if (dp.ok && /install ok installed/i.test(dp.stdout)) {
    if (!canSudo) {
      logs.push(`O pacote "${aptCand}" está instalado via APT/dpkg, mas preciso da senha do sudo (sudoSenha) para desinstalá-lo.`);
    } else {
      const r = await runBashWithSudo(`sudo apt-get remove -y "${aptCand}"`, { sudoSenha, timeoutSeg: 240 });
      if (r.ok) logs.push(`Desinstalado via APT: ${aptCand} ✅`);
      else logs.push(`Erro ao desinstalar ${aptCand} via APT: ${r.output.slice(-400)}`);
    }
  }

  // 3. Verifica Snap instalado
  const sn = await execFileAsync('snap', ['list', rawPkg], { timeout: 6000 });
  if (sn.ok) {
    if (!canSudo) {
      logs.push(`"${rawPkg}" está instalado via Snap, mas preciso da senha do sudo para removê-lo.`);
    } else {
      const r = await runBashWithSudo(`sudo snap remove "${rawPkg}"`, { sudoSenha, timeoutSeg: 240 });
      if (r.ok) logs.push(`Removido do Snap: ${rawPkg} ✅`);
      else logs.push(`Erro ao remover Snap ${rawPkg}: ${r.output.slice(-400)}`);
    }
  }

  if (mgr === 'pip') {
    const r = await runBashWithSudo(`python3 -m pip uninstall -y "${rawPkg}"`, { timeoutSeg: 120 });
    if (r.ok) logs.push(`Pacote Python "${rawPkg}" removido ✅`);
  } else if (mgr === 'npm') {
    const r = await runBashWithSudo(`npm uninstall -g "${rawPkg}"`, { sudoSenha, timeoutSeg: 120 });
    if (r.ok) logs.push(`Pacote npm "${rawPkg}" removido ✅`);
  }

  if (logs.length) return logs.join('\n');
  return `Não encontrei "${rawPkg}" instalado no APT, Flatpak ou Snap.`;
}

/* ==================== Status para o Painel ==================== */
async function status() {
  const ytdlpBin = findBin(PATHS.ytdlp, IS_WIN ? 'yt-dlp.exe' : 'yt-dlp');
  const adbBin = findBin(PATHS.adb, IS_WIN ? 'adb.exe' : 'adb');
  let ytdlpVer = '';
  if (ytdlpBin) {
    const r = await execFileAsync(ytdlpBin, ['--version'], { timeout: 4000 });
    if (r.ok) ytdlpVer = r.stdout.trim();
  }
  const adbInfo = adbBin ? await listAdbDevices() : { ok: false, devices: [] };
  const spList = listSuperpowers();
  const ddReady = fs.existsSync(path.join(PATHS.diagramDesign, 'SKILL.md'));
  const ddRefs = ddReady ? fs.readdirSync(path.join(PATHS.diagramDesign, 'references')).filter((f) => f.startsWith('type-')).length : 0;
  const humReady = fs.existsSync(path.join(PATHS.humanizer, 'SKILL.md'));
  const mobReady = fs.existsSync(PATHS.mobileMcpEntry);

  return {
    ytdlp: { ok: !!ytdlpBin, version: ytdlpVer, bin: ytdlpBin, repo: 'yt-dlp/yt-dlp' },
    diagramDesign: { ok: ddReady, types: ddRefs, mcp: fs.existsSync(path.join(PATHS.diagramDesign, 'scripts', 'mcp_server.py')), repo: 'cathrynlavery/diagram-design' },
    humanizer: { ok: humReady, version: '5.0.0', repo: 'blader/humanizer' },
    superpowers: { ok: spList.length > 0, count: spList.length, skills: spList, repo: 'obra/superpowers' },
    mobileMcp: { ok: mobReady, adb: !!adbBin, devices: adbInfo.devices || [], repo: 'mobile-next/mobile-mcp' },
  };
}

module.exports = {
  PATHS,
  status,
  runYtDlp,
  getDiagramGuide,
  saveAndVerifyDiagram,
  analyzeHumanizer,
  getSuperpowersWorkflow,
  listSuperpowers,
  runMobile,
  listAdbDevices,
  runCouncil,
  runShellCommand,
  downloadFile,
  managePackage,
  matchDirectOrIndirect,
};
