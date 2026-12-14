// Google Antigravity (CLI "agy") — usa a conta/assinatura que a pessoa já tem
// para tarefas PESADAS de computador: criar projetos, mexer em vários arquivos,
// rodar comandos, pesquisar e construir coisas. Nada de login passa pelo Furana.
'use strict';
const { spawn, execFile, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const H = os.homedir();
const isWin = process.platform === 'win32';
const CACHE_MS = 10 * 60e3;
const WORKSPACE = path.join(H, 'Furana', 'Antigravity');
const DEFAULTS = { enabled: true, model: '', autoApprove: true, chatFallback: true, dir: '', timeoutSec: 600 };

let C = null; // contexto do main.js (getState)
let binCache, binAt = 0;
let modelsCache = null, modelsAt = 0;
let active = null; // { child, promise } da tarefa em andamento
let installing = false;

function init(ctx) { C = ctx; }

function rawSettings() {
  try { return ((C && C.getState && C.getState().settings) || {}).antigravity || {}; } catch { return {}; }
}
function settings() {
  const s = { ...DEFAULTS, ...rawSettings() };
  if (!s.dir || !fs.existsSync(s.dir)) {
    try { fs.mkdirSync(WORKSPACE, { recursive: true }); s.dir = WORKSPACE; } catch { s.dir = H; }
  }
  return s;
}
function pickModel(saved, list) {
  const ids = (list || []).map((m) => m.id);
  if (saved && (!ids.length || ids.includes(saved))) return saved;
  const pref = ['gemini-4-neon-high', 'gemini-4-neon-medium', 'gemini-4-carbon-high', 'claude-sonnet-5-5-high', 'claude-sonnet-5-5-medium', 'gemini-4-neon-low'];
  return pref.find((id) => ids.includes(id)) || ids[0] || saved || '';
}
function groupOf(id) {
  if (/^gemini-4-neon/i.test(id)) return 'Gemini 4 Neon';
  if (/^gemini-4-carbon/i.test(id)) return 'Gemini 4 Carbon';
  if (/^gemini-4-hydrogen/i.test(id)) return 'Gemini 4 Hydrogen';
  if (/orchestrator/i.test(id)) return 'Orquestrador';
  if (/^claude/i.test(id)) return 'Claude';
  if (/^(gpt|o\d)/i.test(id)) return 'OpenAI';
  return 'Outros';
}

function knownPaths() {
  if (isWin) {
    const lap = process.env.LOCALAPPDATA || path.join(H, 'AppData', 'Local');
    const ap = process.env.APPDATA || path.join(H, 'AppData', 'Roaming');
    return [
      path.join(lap, 'agy', 'bin', 'agy.exe'),
      path.join(lap, 'Programs', 'agy', 'agy.exe'),
      path.join(H, '.local', 'bin', 'agy.exe'),
      path.join(ap, 'npm', 'agy.cmd'),
      path.join(H, 'scoop', 'shims', 'agy.exe'),
    ];
  }
  return [
    path.join(H, '.local', 'bin', 'agy'),
    '/usr/local/bin/agy',
    '/opt/homebrew/bin/agy',
    '/usr/bin/agy',
  ];
}
function findBin(force) {
  if (!force && binCache !== undefined && Date.now() - binAt < 60e3) return binCache;
  let b = knownPaths().find((f) => { try { return fs.statSync(f).isFile(); } catch { return false; } }) || '';
  if (!b) {
    try {
      if (isWin) {
        const out = execFileSync('where.exe', ['agy'], { encoding: 'utf8', timeout: 5000, windowsHide: true });
        b = String(out).split(/\r?\n/).map((s) => s.trim()).find(Boolean) || '';
      } else {
        const sh = process.env.SHELL || '/bin/sh';
        const out = execFileSync(sh, ['-lc', 'command -v agy'], { encoding: 'utf8', timeout: 8000, stdio: ['ignore', 'pipe', 'ignore'] });
        b = String(out).split(/\r?\n/).map((s) => s.trim()).filter((s) => s.startsWith('/')).pop() || '';
      }
    } catch { b = ''; }
  }
  binCache = b; binAt = Date.now();
  return b;
}
function ready() { return !!settings().enabled && !!findBin(); }
function installed() { return !!findBin(); }

function execP(bin, args, opts) {
  return new Promise((resolve) => {
    execFile(bin, args, { timeout: 45000, windowsHide: true, maxBuffer: 8 * 1024 * 1024, ...opts }, (err, stdout, stderr) => {
      resolve({ err, stdout: String(stdout || ''), stderr: String(stderr || '') });
    });
  });
}

async function models(force) {
  if (!force && modelsCache && Date.now() - modelsAt < CACHE_MS) return modelsCache;
  const bin = findBin(force);
  if (!bin) return (modelsCache = { ok: false, found: false, models: [], error: 'O Google Antigravity CLI (agy) não está instalado.' });
  const { err, stdout, stderr } = await execP(bin, ['models'], { timeout: 60000 });
  const lines = stdout.split(/\r?\n/);
  const out = [];
  for (const line of lines) {
    const s = line.replace(/\x1b\[[0-9;]*m/g, '').trim();
    if (!s || /^(fetching|buscando|available|modelos)/i.test(s)) continue;
    let id = '', label = '';
    if (s.includes('\t')) { const p = s.split('\t'); id = p[0].trim(); label = p.slice(1).join(' ').trim(); }
    else { const m = s.match(/^([a-zA-Z0-9][\w.:\-]*)\s+(.+)$/); if (!m) continue; id = m[1]; label = m[2].trim(); }
    if (!/^[a-z0-9][\w.:\-]*$/i.test(id)) continue;
    if (out.some((x) => x.id === id)) continue;
    out.push({ id, label: label || id, group: groupOf(id) });
  }
  const ok = !err || out.length > 0;
  const error = ok ? '' : (stderr || stdout || err.message || 'Não consegui falar com o Antigravity.').replace(/\x1b\[[0-9;]*m/g, '').trim().slice(-600);
  modelsCache = { ok, found: true, bin, models: out, error };
  modelsAt = Date.now();
  return modelsCache;
}

async function status(force) {
  const st = settings();
  const bin = findBin(force);
  if (!bin) return { ok: false, found: false, enabled: st.enabled, models: [], error: '', model: st.model, savedModel: st.model, dir: st.dir, autoApprove: st.autoApprove, busy: !!active };
  const m = await models(force);
  const chosen = pickModel(st.model, m.models);
  return {
    ok: !!m.ok, found: true, logged: !!m.ok, bin, models: m.models || [], error: m.error || '',
    enabled: st.enabled, model: chosen, savedModel: st.model, dir: st.dir,
    autoApprove: st.autoApprove, chatFallback: st.chatFallback, busy: !!active, installing,
  };
}

function cleanErr(s) { return String(s || '').replace(/\x1b\[[0-9;]*m/g, '').trim().slice(-900); }
function parseResult(out, err, code, ms) {
  const raw = String(out || '').trim();
  let j = null;
  if (raw) {
    try { j = JSON.parse(raw); } catch {
      const lines = raw.split(/\r?\n/).reverse();
      for (const l of lines) {
        try { const x = JSON.parse(l); if (x && (x.response !== undefined || x.result || x.error)) { j = x; break; } } catch { /* linha que não é JSON */ }
      }
    }
  }
  if (j && j.result) j = j.result;
  if (j) {
    const text = String(j.response || '').trim();
    const ok = j.status === 'SUCCESS' || (!j.status && !j.error);
    return { ok, text, error: ok ? '' : cleanErr(j.error || j.response || ('status ' + j.status)), conversationId: j.conversation_id, usage: j.usage, ms };
  }
  return { ok: false, text: '', error: cleanErr(err || raw) || `O Antigravity terminou com código ${code} sem resposta.`, ms };
}

function run(prompt, opts = {}) {
  const st = settings();
  const bin = opts.bin || findBin();
  if (!bin) return Promise.resolve({ ok: false, missing: true, error: 'O Google Antigravity CLI (agy) não está instalado.' });
  const model = opts.model || st.model || '';
  const dir = opts.dir && fs.existsSync(opts.dir) ? opts.dir : st.dir;
  const timeoutSec = Math.max(30, Math.min(3600, Number(opts.timeoutSec || st.timeoutSec || 600)));
  const text = String(prompt || '').slice(0, 30000);
  const args = ['-p', text, '--output-format', 'json', '--print-timeout', timeoutSec + 's'];
  if (model) args.push('--model', model);
  if (opts.effort) args.push('--effort', opts.effort);
  if (opts.mode) args.push('--mode', opts.mode);
  if (opts.autoApprove !== undefined ? opts.autoApprove : st.autoApprove) args.push('--dangerously-skip-permissions');
  const t0 = Date.now();
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(bin, args, { cwd: dir, env: process.env, windowsHide: true });
    } catch (e) {
      return resolve({ ok: false, error: cleanErr(e.message || e), ms: 0 });
    }
    let out = '', err = '', done = false;
    const finish = (r) => { if (done) return; done = true; clearTimeout(killT); try { if (active && active.child === child) active = null; } catch { /* */ } resolve({ ...r, model, dir, ms: Date.now() - t0 }); };
    const killT = setTimeout(() => { try { child.kill('SIGKILL'); } catch { /* */ } finish({ ok: false, error: 'O Antigravity demorou demais e foi interrompido.' }); }, (timeoutSec + 30) * 1000);
    try { child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8'); } catch { /* */ }
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', (e) => finish({ ok: false, error: cleanErr(e.message || e) }));
    child.on('close', (code) => finish(parseResult(out, err, code, Date.now() - t0)));
    const p = new Promise((ok) => { child.on('close', ok); child.on('error', ok); });
    if (active) { try { child.kill(); } catch { /* */ } finish({ ok: false, busy: true, error: 'O Antigravity já está ocupado com outra tarefa.' }); return; }
    active = { child, promise: p };
  });
}

// começa uma tarefa pesada e devolve NA HORA; quem chamou acompanha a promessa
function start(prompt, opts = {}) {
  const st = settings();
  if (!st.enabled) return { ok: false, disabled: true };
  const bin = findBin();
  if (!bin) return { ok: false, missing: true };
  if (active) return { ok: false, busy: true };
  const model = opts.model || st.model;
  const promise = run(prompt, { ...opts, bin, model, autoApprove: opts.autoApprove !== undefined ? opts.autoApprove : st.autoApprove });
  return { ok: true, agent: 'antigravity', model, promise };
}

// pergunta rápida (sem ferramentas) — usada no teste e quando nenhuma outra IA está disponível
async function ask(text, opts = {}) {
  const st = settings();
  if (!st.enabled) return { ok: false, disabled: true, error: 'O Antigravity está desligado nas configurações.' };
  if (active) return { ok: false, busy: true, error: 'O Antigravity está ocupado com uma tarefa pesada.' };
  const nome = (() => { try { return C.getState().settings.notchName || 'Furana'; } catch { return 'Furana'; } })();
  let hist = '';
  try {
    const L = (C.getChat && C.getChat()) || [];
    hist = L.slice(-7, -1).filter((x) => x && x.text).map((x) => (x.role === 'user' ? 'Usuário: ' : 'Furana: ') + String(x.text).replace(/\s+/g, ' ').slice(0, 300)).join('\n');
  } catch { /* sem histórico */ }
  const prompt = `Você é o ${nome}, um assistente pessoal brasileiro. Responda em português do Brasil, de forma curta e direta (até 4 frases), sem usar ferramentas e sem mexer em arquivos.${hist ? '\n\nConversa até agora:\n' + hist : ''}\n\nPergunta do usuário: ${String(text || '').slice(0, 4000)}`;
  return run(prompt, { model: opts.model || st.model, dir: st.dir, timeoutSec: opts.timeoutSec || 90, autoApprove: false });
}

async function test(prompt, model, autoApprove) {
  if (active) return { ok: false, error: 'O Antigravity já está ocupado com outra tarefa.' };
  const st = settings();
  const q = String(prompt || '').trim() || 'Responda apenas: conectado!';
  return run(q, { model: model || st.model, dir: st.dir, timeoutSec: 180, autoApprove: autoApprove !== undefined ? !!autoApprove : st.autoApprove });
}

async function usage() {
  const bin = findBin();
  if (!bin) return { ok: false, error: 'O Google Antigravity CLI (agy) não está instalado.' };
  const { err, stdout, stderr } = await execP(bin, ['usage', '--json'], { timeout: 45000 });
  try {
    const j = JSON.parse(stdout);
    return { ok: j.status === 'SUCCESS', text: String(j.response || ''), usage: j.usage, error: j.status === 'SUCCESS' ? '' : cleanErr(j.response || err), raw: j };
  } catch {
    const e = cleanErr(stderr || stdout || (err && err.message));
    return { ok: false, error: e || 'Não consegui ver a cota do Antigravity.' };
  }
}

function stop() {
  if (!active) return false;
  try { active.child.kill('SIGTERM'); setTimeout(() => { try { active && active.child.kill('SIGKILL'); } catch { /* */ } }, 2000); } catch { /* */ }
  return true;
}

// abre um terminal para a pessoa entrar na conta (só quando precisar)
function openLogin() {
  const bin = findBin();
  if (!bin) return false;
  const has = (c) => { try { execFileSync('which', [c], { stdio: 'ignore', timeout: 3000 }); return true; } catch { return false; } };
  const q = (s) => '"' + String(s).replace(/"/g, '\\"') + '"';
  let tries;
  if (isWin) tries = [['cmd.exe', ['/c', 'start', '""', 'cmd.exe', '/k', q(bin)]]];
  else if (process.platform === 'darwin') tries = [['open', ['-a', 'Terminal', bin]]];
  else tries = [
    ['konsole', ['-e', bin]],
    ['gnome-terminal', ['--', bin]],
    ['xfce4-terminal', ['-e', bin]],
    ['x-terminal-emulator', ['-e', bin]],
    ['xterm', ['-e', bin]],
  ].filter(([c]) => has(c));
  for (const [cmd, args] of tries) {
    try { spawn(cmd, args, { detached: true, stdio: 'ignore' }).unref(); return true; } catch { /* tenta o próximo */ }
  }
  return false;
}

function install() {
  if (installing) return { ok: false, busy: true };
  if (isWin) return { ok: false, error: 'No Windows, baixe o instalador em https://antigravity.google/download/ e instale o CLI pelo app.' };
  if (!['linux', 'darwin'].includes(process.platform)) return { ok: false, error: 'Instalação automática disponível só no Linux e no macOS.' };
  installing = true;
  const ps = spawn('/bin/bash', ['-lc', 'curl -fsSL https://antigravity.google/cli/install.sh | bash'], { env: process.env, windowsHide: true });
  let out = '';
  ps.stdout.on('data', (d) => { out += d; });
  ps.stderr.on('data', (d) => { out += d; });
  ps.on('close', (code) => { installing = false; binCache = undefined; modelsCache = null; try { if (C && C.notify) C.notify(code === 0 ? '✅ Antigravity CLI instalado!' : '⚠️ A instalação do Antigravity não terminou: ' + cleanErr(out).slice(-200)); } catch { /* */ } });
  ps.on('error', () => { installing = false; });
  return { ok: true };
}

module.exports = { init, ready, installed, settings, findBin, models, status, run, start, ask, test, usage, stop, openLogin, install, busy: () => !!active, installing: () => installing };
