'use strict';
// Provisionador multiplataforma (Linux + Windows + macOS) do ambiente completo do Furana:
// - Garante que OpenMausBot, todos os repositórios (Council, diagram-design, humanizer,
//   superpowers, mobile-mcp), GPT-Researcher, yt-dlp, DeskDive e ADB estejam sempre prontos.
// - Primeiro copia/sincroniza do diretório embutido (resources/bundled dentro do AppImage ou
//   instalador Windows) para FURANA_SHARE (~/.local/share/furana ou %LOCALAPPDATA%\Furana).
// - Se o app for rodado direto do código-fonte (git clone) sem resources/bundled, faz
//   auto-instalação em segundo plano dos repositórios GitHub e do runner do GPT-Researcher.

const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const IS_WIN = process.platform === 'win32';
const HOME = os.homedir();
const FURANA_SHARE = IS_WIN
  ? path.join(process.env.LOCALAPPDATA || path.join(HOME, 'AppData', 'Local'), 'Furana')
  : path.join(HOME, '.local', 'share', 'furana');

const REPO_SPECS = [
  { name: 'Council', url: 'https://github.com/mattakins/Council.git', marker: 'README.md' },
  { name: 'diagram-design', url: 'https://github.com/cathrynlavery/diagram-design.git', marker: path.join('skills', 'diagram-design', 'SKILL.md') },
  { name: 'humanizer', url: 'https://github.com/blader/humanizer.git', marker: 'SKILL.md' },
  { name: 'superpowers', url: 'https://github.com/obra/superpowers.git', marker: 'skills' },
  { name: 'mobile-mcp', url: 'https://github.com/mobile-next/mobile-mcp.git', marker: 'package.json' },
];

let state = {
  ready: false,
  running: false,
  bundled: '',
  copied: [],
  cloned: [],
  errors: [],
};

function findBundledDir() {
  const candidates = [
    process.resourcesPath ? path.join(process.resourcesPath, 'bundled') : '',
    path.join(__dirname, '..', 'bundled'),
    path.join(__dirname, 'bundled'),
  ].filter(Boolean);
  for (const dir of candidates) {
    try {
      if (fs.existsSync(dir) && fs.statSync(dir).isDirectory()) return dir;
    } catch { /* ignore */ }
  }
  return '';
}

function copyDirMerge(src, dst) {
  if (!fs.existsSync(src)) return false;
  fs.mkdirSync(dst, { recursive: true });
  fs.cpSync(src, dst, { recursive: true, force: false, errorOnExist: false });
  return true;
}

function copyFileAlways(src, dst) {
  if (!fs.existsSync(src)) return false;
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
  return true;
}

function ensureExecBit(p) {
  if (IS_WIN || !p || !fs.existsSync(p)) return;
  try { fs.chmodSync(p, 0o755); } catch { /* ignore */ }
}

function runCmd(bin, args, timeoutMs = 120000) {
  return new Promise((resolve) => {
    execFile(bin, args, { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024, windowsHide: true }, (err, stdout, stderr) => {
      resolve({ ok: !err, stdout: String(stdout || ''), stderr: String(stderr || ''), error: err ? err.message : '' });
    });
  });
}

function ensureGptResearcherRunner() {
  const dst = path.join(FURANA_SHARE, 'gpt_researcher_runner.py');
  const bundled = findBundledDir();
  const candidates = [
    path.join(__dirname, 'assets', 'gpt_researcher_runner.py'),
    bundled ? path.join(bundled, 'gpt_researcher_runner.py') : '',
  ].filter(Boolean);
  for (const src of candidates) {
    if (fs.existsSync(src)) {
      try {
        copyFileAlways(src, dst);
        ensureExecBit(dst);
        return true;
      } catch (e) {
        state.errors.push(`gpt_researcher_runner.py: ${e.message}`);
      }
    }
  }
  return fs.existsSync(dst);
}

function provisionFromBundledSync() {
  fs.mkdirSync(FURANA_SHARE, { recursive: true });
  ensureGptResearcherRunner();

  const bundled = findBundledDir();
  state.bundled = bundled;
  if (!bundled) return;

  // 1. Repositórios (Council, diagram-design, humanizer, superpowers, mobile-mcp)
  const bRepos = path.join(bundled, 'repos');
  if (fs.existsSync(bRepos)) {
    const dstRepos = path.join(FURANA_SHARE, 'repos');
    fs.mkdirSync(dstRepos, { recursive: true });
    for (const spec of REPO_SPECS) {
      const srcRepo = path.join(bRepos, spec.name);
      const dstRepo = path.join(dstRepos, spec.name);
      if (fs.existsSync(srcRepo) && !fs.existsSync(path.join(dstRepo, spec.marker))) {
        try {
          copyDirMerge(srcRepo, dstRepo);
          state.copied.push(`repos/${spec.name}`);
        } catch (e) {
          state.errors.push(`repos/${spec.name}: ${e.message}`);
        }
      }
    }
  }

  // 2. Binários (yt-dlp, deskdive)
  const bBin = path.join(bundled, 'bin');
  if (fs.existsSync(bBin)) {
    const dstBin = path.join(FURANA_SHARE, 'bin');
    fs.mkdirSync(dstBin, { recursive: true });
    for (const name of fs.readdirSync(bBin)) {
      const src = path.join(bBin, name);
      const dst = path.join(dstBin, name);
      if (!fs.existsSync(dst)) {
        try {
          fs.cpSync(src, dst, { recursive: true, force: false });
          ensureExecBit(dst);
          state.copied.push(`bin/${name}`);
        } catch (e) {
          state.errors.push(`bin/${name}: ${e.message}`);
        }
      } else {
        ensureExecBit(dst);
      }
    }
  }

  // 3. Platform-tools (adb)
  const bPt = path.join(bundled, 'platform-tools');
  if (fs.existsSync(bPt)) {
    const dstPt = path.join(FURANA_SHARE, 'platform-tools');
    const adbName = IS_WIN ? 'adb.exe' : 'adb';
    if (!fs.existsSync(path.join(dstPt, adbName))) {
      try {
        copyDirMerge(bPt, dstPt);
        ensureExecBit(path.join(dstPt, adbName));
        state.copied.push('platform-tools');
      } catch (e) {
        state.errors.push(`platform-tools: ${e.message}`);
      }
    }
  }

  // 4. OpenMausBot (server + ui + skills + node)
  // Nota: openmausbot.js também lê direto de resources/bundled/openmausbot se ainda não foi copiado,
  // mas sincronizar para FURANA_SHARE garante skills graváveis e MCPs funcionando fora do mount somente-leitura do AppImage.
  const bOmb = path.join(bundled, 'openmausbot');
  const dstOmb = path.join(FURANA_SHARE, 'openmausbot');
  if (fs.existsSync(path.join(bOmb, 'server', 'furana-boot.mjs'))) {
    const needOmb = !fs.existsSync(path.join(dstOmb, 'server', 'furana-boot.mjs'))
      || !fs.existsSync(path.join(dstOmb, 'ui'))
      || !fs.existsSync(path.join(dstOmb, 'skills'));
    if (needOmb) {
      try {
        copyDirMerge(bOmb, dstOmb);
        ensureExecBit(path.join(dstOmb, 'node', 'bin', 'node'));
        state.copied.push('openmausbot');
      } catch (e) {
        state.errors.push(`openmausbot: ${e.message}`);
      }
    } else {
      // Garante que skills novas do bundle sejam sincronizadas sem apagar customizações
      try {
        if (fs.existsSync(path.join(bOmb, 'skills'))) {
          copyDirMerge(path.join(bOmb, 'skills'), path.join(dstOmb, 'skills'));
        }
      } catch { /* ignore */ }
    }
  }
}

async function provisionMissingOnlineAsync() {
  const dstRepos = path.join(FURANA_SHARE, 'repos');
  fs.mkdirSync(dstRepos, { recursive: true });

  // Clona repositórios faltantes automaticamente se git existir (ex.: instalação via código-fonte)
  const missing = REPO_SPECS.filter((spec) => !fs.existsSync(path.join(dstRepos, spec.name, spec.marker)));
  if (missing.length) {
    const hasGit = await runCmd(IS_WIN ? 'git.exe' : 'git', ['--version'], 5000);
    if (hasGit.ok) {
      for (const spec of missing) {
        const dst = path.join(dstRepos, spec.name);
        if (fs.existsSync(dst)) continue;
        const r = await runCmd(IS_WIN ? 'git.exe' : 'git', ['clone', '--depth', '1', spec.url, dst], 90000);
        if (r.ok) state.cloned.push(`repos/${spec.name}`);
      }
    }
  }

  // Baixa yt-dlp se estiver ausente em todos os locais
  const ytdlpName = IS_WIN ? 'yt-dlp.exe' : 'yt-dlp';
  const ytdlpLocal = path.join(FURANA_SHARE, 'bin', ytdlpName);
  const ytdlpAlt = IS_WIN ? '' : path.join(HOME, '.local', 'bin', 'yt-dlp');
  if (!fs.existsSync(ytdlpLocal) && (!ytdlpAlt || !fs.existsSync(ytdlpAlt))) {
    try {
      const url = IS_WIN
        ? 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe'
        : 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux';
      const resp = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(45000) });
      if (resp.ok) {
        const buf = Buffer.from(await resp.arrayBuffer());
        if (buf.length > 500000) {
          fs.mkdirSync(path.dirname(ytdlpLocal), { recursive: true });
          fs.writeFileSync(ytdlpLocal, buf);
          ensureExecBit(ytdlpLocal);
          state.cloned.push(`bin/${ytdlpName}`);
        }
      }
    } catch { /* sem internet ou bloqueado */ }
  }
}

let bootPromise = null;
function ensureAll() {
  if (bootPromise) return bootPromise;
  state.running = true;
  // Passo síncrono rápido garante runner + assets embutidos antes de subir serviços
  try { provisionFromBundledSync(); } catch (e) { state.errors.push(e.message); }
  bootPromise = provisionMissingOnlineAsync()
    .catch((e) => { state.errors.push(String((e && e.message) || e)); })
    .finally(() => {
      state.running = false;
      state.ready = true;
    });
  return bootPromise;
}

module.exports = {
  FURANA_SHARE,
  findBundledDir,
  ensureGptResearcherRunner,
  ensureAll,
  status: () => ({ ...state }),
};
