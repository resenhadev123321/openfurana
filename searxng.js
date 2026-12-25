'use strict';
// Motor de busca rápido baseado no SearXNG (https://github.com/searxng/searxng).
// Roda uma instância local em 127.0.0.1:8888 com saída JSON habilitada para respostas em ~0,3–1,5s.
const { spawn, execFile } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const H = os.homedir();
const DATA_DIR = process.platform === 'win32'
  ? path.join(process.env.LOCALAPPDATA || path.join(H, 'AppData', 'Local'), 'Furana')
  : path.join(H, '.local', 'share', 'furana');
const REPO_DIR = path.join(DATA_DIR, 'searxng');
const VENV_DIR = path.join(DATA_DIR, 'searxng-venv');
const SETTINGS_FILE = path.join(DATA_DIR, 'searxng-settings.yml');
const LIMITER_FILE = path.join(DATA_DIR, 'limiter.toml');
const DEFAULT_PORT = 8888;
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

let C = null;
let proc = null;
let starting = null;
let installState = { busy: false, status: '', error: '' };
const cache = new Map();

function cfg() {
  try {
    const s = (C && C.getState && C.getState().settings) || {};
    return { enabled: true, autoStart: true, port: DEFAULT_PORT, url: '', ...(s.searxng || {}) };
  } catch {
    return { enabled: true, autoStart: true, port: DEFAULT_PORT, url: '' };
  }
}

function venvPython() {
  return process.platform === 'win32'
    ? path.join(VENV_DIR, 'Scripts', 'python.exe')
    : path.join(VENV_DIR, 'bin', 'python3');
}

function isInstalled() {
  return fs.existsSync(path.join(REPO_DIR, 'searx', 'webapp.py')) && fs.existsSync(venvPython());
}

function ensureSettings(port = DEFAULT_PORT) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(LIMITER_FILE)) {
    fs.writeFileSync(LIMITER_FILE, '[botdetection.ip_limit]\nlink_token = false\n');
  }
  if (!fs.existsSync(SETTINGS_FILE)) {
    const secret = crypto.randomBytes(32).toString('hex');
    const yml = [
      'use_default_settings: true',
      'general:',
      '  instance_name: "Furana SearXNG"',
      '  contact_url: "mailto:furana@localhost"',
      '  enable_metrics: false',
      'search:',
      '  safe_search: 0',
      '  autocomplete: ""',
      '  default_lang: "pt-BR"',
      '  formats:',
      '    - html',
      '    - json',
      'server:',
      `  port: ${port}`,
      '  bind_address: "127.0.0.1"',
      `  secret_key: "${secret}"`,
      '  limiter: false',
      '  image_proxy: false',
      '  method: "GET"',
      'outgoing:',
      '  request_timeout: 4.0',
      '  max_request_timeout: 6.0',
      '  pool_connections: 100',
      '  pool_maxsize: 20',
      '',
    ].join('\n');
    fs.writeFileSync(SETTINGS_FILE, yml);
  }
}

function baseUrl() {
  const c = cfg();
  if (c.url && /^https?:\/\//i.test(c.url.trim())) return c.url.trim().replace(/\/+$/, '');
  return `http://127.0.0.1:${Number(c.port) || DEFAULT_PORT}`;
}

async function isHealthy(url = baseUrl(), timeout = 1200) {
  try {
    const r = await fetch(`${url}/healthz`, { signal: AbortSignal.timeout(timeout) });
    if (r.ok) return true;
    const r2 = await fetch(`${url}/search?q=ping&format=json`, {
      headers: { 'X-Forwarded-For': '127.0.0.1', 'X-Real-IP': '127.0.0.1' },
      signal: AbortSignal.timeout(timeout),
    });
    return r2.ok;
  } catch {
    return false;
  }
}

function execAsync(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: 300000, ...opts }, (err, stdout, stderr) => {
      if (err) reject(new Error(String(stderr || stdout || err.message).slice(-500)));
      else resolve(String(stdout || ''));
    });
  });
}

async function install() {
  if (installState.busy) return { ok: false, error: 'Instalação já em andamento.' };
  installState = { busy: true, status: 'Clonando searxng/searxng do GitHub…', error: '' };
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(path.join(REPO_DIR, 'searx', 'webapp.py'))) {
      if (fs.existsSync(REPO_DIR)) fs.rmSync(REPO_DIR, { recursive: true, force: true });
      await execAsync('git', ['clone', '--depth', '1', 'https://github.com/searxng/searxng.git', REPO_DIR]);
    }
    const py = venvPython();
    if (!fs.existsSync(py)) {
      installState.status = 'Criando ambiente Python…';
      await execAsync('python3', ['-m', 'venv', '--without-pip', VENV_DIR]);
      const getPip = path.join(os.tmpdir(), 'furana-get-pip.py');
      const r = await fetch('https://bootstrap.pypa.io/get-pip.py', { signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error('Falha ao baixar get-pip.py');
      fs.writeFileSync(getPip, Buffer.from(await r.arrayBuffer()));
      await execAsync(py, [getPip]);
      try { fs.rmSync(getPip, { force: true }); } catch { /* */ }
    }
    installState.status = 'Instalando dependências do SearXNG…';
    const pip = process.platform === 'win32' ? path.join(VENV_DIR, 'Scripts', 'pip.exe') : path.join(VENV_DIR, 'bin', 'pip');
    await execAsync(pip, ['install', '-r', path.join(REPO_DIR, 'requirements.txt')]);
    ensureSettings(Number(cfg().port) || DEFAULT_PORT);
    installState = { busy: false, status: 'SearXNG instalado ✅', error: '' };
    return { ok: true };
  } catch (e) {
    installState = { busy: false, status: '', error: String(e.message || e) };
    return { ok: false, error: installState.error };
  }
}

function findSystemPython() {
  const cands = process.platform === 'win32'
    ? ['python.exe', 'python3.exe', 'py.exe']
    : ['python3', 'python'];
  for (const name of cands) {
    for (const dir of String(process.env.PATH || '').split(path.delimiter)) {
      if (!dir) continue;
      const full = path.join(dir, name);
      try { if (fs.statSync(full).isFile()) return full; } catch { /* ignore */ }
    }
  }
  return '';
}

function gprPaths() {
  const venvPy = process.platform === 'win32'
    ? path.join(DATA_DIR, 'gpt-researcher-venv', 'Scripts', 'python.exe')
    : path.join(DATA_DIR, 'gpt-researcher-venv', 'bin', 'python');
  const shareRunner = path.join(DATA_DIR, 'gpt_researcher_runner.py');
  const assetRunner = path.join(__dirname, 'assets', 'gpt_researcher_runner.py');
  const bundledRunner = process.resourcesPath ? path.join(process.resourcesPath, 'bundled', 'gpt_researcher_runner.py') : '';
  const runner = [shareRunner, bundledRunner, assetRunner].find((p) => p && fs.existsSync(p)) || shareRunner;
  const py = fs.existsSync(venvPy) ? venvPy : findSystemPython();
  return {
    venvPy,
    py,
    hasVenv: fs.existsSync(venvPy),
    runner,
  };
}

async function start() {
  const c = cfg();
  if (!c.enabled) return false;
  const g = gprPaths();
  return !!(g.runner && fs.existsSync(g.runner));
}

function stop() {
  try { if (proc && !proc.killed) proc.kill('SIGTERM'); } catch { /* */ }
  proc = null;
}

async function status() {
  const c = cfg();
  const g = gprPaths();
  const installed = !!(g.runner && fs.existsSync(g.runner));
  return {
    enabled: c.enabled !== false,
    installed,
    running: installed && c.enabled !== false,
    engine: 'gpt-researcher',
    url: g.hasVenv ? 'GPT-Researcher (local + venv)' : g.py ? 'GPT-Researcher (local Python)' : 'GPT-Researcher (modo leve)',
    port: 0,
    customUrl: '',
    install: installState,
  };
}

function stripTags(s) {
  return String(s || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function searchSearxng(q, opts = {}) {
  const max = Math.max(1, Math.min(20, Number(opts.max) || 8));
  const c = cfg();
  if (!c.enabled) return [];
  if (!c.url && !await isHealthy(baseUrl(), 600)) {
    const ok = await start();
    if (!ok) return [];
  }
  const params = new URLSearchParams({
    q: String(q || '').trim(),
    format: 'json',
    language: opts.language || 'pt-BR',
    safesearch: '0',
  });
  if (opts.categories) params.set('categories', opts.categories);
  if (opts.timeRange) params.set('time_range', opts.timeRange);
  if (opts.engines) params.set('engines', opts.engines);
  try {
    const r = await fetch(`${baseUrl()}/search?${params.toString()}`, {
      headers: {
        Accept: 'application/json',
        'X-Forwarded-For': '127.0.0.1',
        'X-Real-IP': '127.0.0.1',
        'User-Agent': 'Furana-Assistant/1.0',
      },
      signal: AbortSignal.timeout(opts.timeoutMs || 4500),
    });
    if (!r.ok) return [];
    const j = await r.json();
    const seen = new Set();
    const out = [];
    for (const item of j.results || []) {
      const url = String(item.url || '').trim();
      if (!/^https?:\/\//i.test(url) || seen.has(url)) continue;
      seen.add(url);
      out.push({
        title: stripTags(item.title || url).slice(0, 140),
        url,
        snippet: stripTags(item.content || item.snippet || '').slice(0, 320),
        engine: item.engine || (item.engines && item.engines[0]) || 'searxng',
        score: Number(item.score) || 0,
      });
      if (out.length >= max) break;
    }
    return out;
  } catch {
    return [];
  }
}

// Fallback rápido via HTTP puro (sem abrir BrowserWindow lento) caso SearXNG ainda não esteja pronto
async function searchHttpFallback(q, max = 8) {
  try {
    const r = await fetch('https://html.duckduckgo.com/html/?q=' + encodeURIComponent(q) + '&kl=br-pt', {
      headers: { 'User-Agent': UA, 'Accept-Language': 'pt-BR,pt;q=0.9' },
      signal: AbortSignal.timeout(4000),
    });
    if (!r.ok) return [];
    const h = await r.text();
    const out = [];
    const re = /<a[^>]+class="result__a"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?(?:class="result__snippet"[^>]*>([\s\S]*?)<\/a>)?/g;
    let m;
    while ((m = re.exec(h)) && out.length < max) {
      let u = stripTags(m[1]);
      try {
        const full = u.startsWith('//') ? 'https:' + u : u;
        const p = new URL(full, 'https://duckduckgo.com');
        u = p.searchParams.get('uddg') || full;
      } catch { /* */ }
      if (!/^https?:\/\//i.test(u) || /duckduckgo\.com\/y\.js/i.test(u)) continue;
      out.push({ title: stripTags(m[2]), url: u, snippet: stripTags(m[3] || ''), engine: 'duckduckgo' });
    }
    return out;
  } catch {
    return [];
  }
}

async function search(q, maxOrOpts = 8) {
  const opts = typeof maxOrOpts === 'number' ? { max: maxOrOpts } : (maxOrOpts || {});
  const max = Number(opts.max) || 8;
  const key = `${String(q || '').toLowerCase().trim()}|${opts.categories || ''}|${opts.timeRange || ''}|${max}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 10 * 60e3) return hit.res;

  let res = [];
  const g = gprPaths();
  const gprPy = g.py;
  const gprRunner = g.runner;
  if (gprPy && fs.existsSync(gprRunner)) {
    try {
      const gprEnv = { ...process.env };
      try {
        const st = (C && C.getState && C.getState().settings) || {};
        const aiCfg = st.ai || {};
        const p = aiCfg.provider || '';
        const getK = (k) => (C && C.getKey ? String(C.getKey(k) || '').trim() : '');
        if (p === 'venice' && getK('venice')) {
          const vm = String(aiCfg.cloudModel || 'deepseek-v4-1-flash-1017-uncensored').trim();
          gprEnv.VENICE_API_KEY = getK('venice');
          gprEnv.OPENAI_API_KEY = getK('venice');
          gprEnv.OPENAI_BASE_URL = 'https://api.venice.ai/api/v1';
          gprEnv.FAST_LLM = `openai:${vm}`;
          gprEnv.SMART_LLM = `openai:${vm}`;
        } else if (p === 'openrouter' && getK('openrouter')) {
          const om = String(aiCfg.cloudModel || 'openrouter/auto').trim();
          gprEnv.OPENROUTER_API_KEY = getK('openrouter');
          gprEnv.OPENAI_API_KEY = getK('openrouter');
          gprEnv.OPENAI_BASE_URL = 'https://openrouter.ai/api/v1';
          gprEnv.FAST_LLM = `openai:${om}`;
          gprEnv.SMART_LLM = `openai:${om}`;
        } else if (p === 'cloudflare' && getK('cloudflare')) {
          const rawCf = getK('cloudflare');
          const parts = rawCf.includes(':') ? rawCf.split(':') : [aiCfg.cloudflareAccountId || '', rawCf];
          const accId = String(parts[0] || aiCfg.cloudflareAccountId || '').trim();
          const cfTok = String(parts.slice(1).join(':') || rawCf).trim();
          if (accId && cfTok) {
            const cm = String(aiCfg.cloudModel || '@cf/meta/llama-3.3-70b-instruct-fp8-fast').trim();
            gprEnv.OPENAI_API_KEY = cfTok;
            gprEnv.OPENAI_BASE_URL = `https://api.cloudflare.com/client/v4/accounts/${accId}/ai/v1`;
            gprEnv.FAST_LLM = `openai:${cm}`;
            gprEnv.SMART_LLM = `openai:${cm}`;
          }
        }
      } catch { /* fallback local env */ }
      const out = await new Promise((resolve, reject) => {
        execFile(gprPy, [gprRunner, '--quick', String(q || ''), String(max)], { timeout: 25000, maxBuffer: 4 * 1024 * 1024, env: gprEnv, windowsHide: true }, (err, stdout) => {
          if (err) return reject(err);
          resolve(stdout);
        });
      });
      const parsed = JSON.parse(String(out || '{}'));
      if (parsed && Array.isArray(parsed.results) && parsed.results.length) {
        res = parsed.results.map((r) => {
          let host = '';
          try { host = new URL(r.url).hostname.replace(/^www\./, ''); } catch { /* */ }
          return { title: r.title || r.url, url: r.url, host, content: r.content || '', engine: 'gpt-researcher' };
        });
      }
    } catch { /* fallback abaixo */ }
  }
  if (!res.length) res = await searchHttpFallback(q, max);
  if (res.length) {
    if (cache.size > 150) cache.clear();
    cache.set(key, { at: Date.now(), res });
  }
  return res;
}

// Lê uma página rapidamente via fetch (~300–2500ms) e extrai texto + links relevantes (ex.: link de demo/download/Steam/itch.io)
async function readPageFast(url, timeoutMs = 4500) {
  try {
    const r = await fetch(url, {
      headers: { 'User-Agent': UA, 'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8' },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!r.ok || !/html|text|json/i.test(r.headers.get('content-type') || '')) return null;
    const raw = (await r.text()).slice(0, 450000);
    const titleM = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = stripTags(titleM ? titleM[1] : '').slice(0, 140) || r.url || url;

    const links = [];
    const seen = new Set();
    const linkRe = /<a\b[^>]*href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let lm;
    while ((lm = linkRe.exec(raw)) && links.length < 25) {
      let href = stripTags(lm[1]);
      if (!href || /^(javascript|mailto|tel):/i.test(href)) continue;
      try { href = new URL(href, r.url || url).href; } catch { continue; }
      if (!/^https?:\/\//i.test(href) || seen.has(href)) continue;
      const label = stripTags(lm[2]).slice(0, 80);
      if (label.length < 2 && !/demo|download|baixar|steam|itch|epic|gog|github|releases|play/i.test(href)) continue;
      seen.add(href);
      links.push({ text: label || href, url: href });
    }

    const cleaned = raw
      .replace(/<(script|style|noscript|svg|nav|footer|header|aside)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ');
    const text = stripTags(cleaned).slice(0, 10000);
    if (text.length < 120) return null;
    return { title, url: r.url || url, text, links };
  } catch {
    return null;
  }
}

function init(ctx) {
  C = ctx;
  if (cfg().enabled !== false && cfg().autoStart !== false) {
    start().catch(() => {});
  }
}

module.exports = {
  init,
  start,
  stop,
  install,
  status,
  search,
  readPageFast,
  isInstalled,
};
