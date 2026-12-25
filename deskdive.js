// Integração nativa com DeskDive (https://github.com/lymvista/DeskDive):
// Binário Rust (<6 ms captura X11/XWayland, cliques locais em ms, servidor MCP stdio `deskdive mcp`).
'use strict';

const { spawn, execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const DEFAULTS = { enabled: true, session: 'auto', textOnly: true };

let C = null;
let sessionProc = null;
let lastDoctor = null;
let lastError = '';
let logs = [];

function init(ctx) {
  C = ctx;
}

function pushLog(line) {
  const s = String(line || '').trim();
  if (!s) return;
  logs.push(`[${new Date().toLocaleTimeString('pt-BR')}] ${s}`);
  if (logs.length > 40) logs = logs.slice(-40);
}

function settings() {
  try {
    return { ...DEFAULTS, ...(((C && C.getState && C.getState().settings) || {}).deskdive || {}) };
  } catch {
    return { ...DEFAULTS };
  }
}

function findBin() {
  const H = os.homedir();
  const exe = process.platform === 'win32' ? 'deskdive.exe' : 'deskdive';
  const shareBin = process.platform === 'win32'
    ? path.join(process.env.LOCALAPPDATA || path.join(H, 'AppData', 'Local'), 'Furana', 'bin', exe)
    : path.join(H, '.local', 'share', 'furana', 'bin', exe);
  const bundledBin = process.resourcesPath ? path.join(process.resourcesPath, 'bundled', 'bin', exe) : '';
  const candidates = [
    shareBin,
    bundledBin,
    path.join(H, '.local', 'bin', exe),
    path.join(H, '.cargo', 'bin', exe),
    '/usr/local/bin/deskdive',
    '/usr/bin/deskdive',
  ].filter(Boolean);
  for (const p of String(process.env.PATH || '').split(path.delimiter)) {
    if (p) candidates.push(path.join(p, exe));
  }
  return candidates.find((p) => {
    try { return fs.statSync(p).isFile(); } catch { return false; }
  }) || '';
}

function configPath() {
  return path.join(os.homedir(), '.config', 'deskdive', 'config.toml');
}

function status() {
  const bin = findBin();
  const s = settings();
  return {
    installed: !!bin,
    bin,
    enabled: s.enabled !== false,
    running: !!sessionProc,
    pid: sessionProc ? sessionProc.pid : null,
    configExists: fs.existsSync(configPath()),
    configPath: configPath(),
    doctor: lastDoctor,
    error: lastError,
    logs: logs.slice(-12),
  };
}

function doctor() {
  const bin = findBin();
  if (!bin) return Promise.resolve({ ok: false, error: 'Binário deskdive não encontrado em ~/.local/bin/deskdive' });
  return new Promise((resolve) => {
    execFile(bin, ['doctor', '--json'], { timeout: 15000, maxBuffer: 2 * 1024 * 1024 }, (err, stdout, stderr) => {
      const raw = String(stdout || '').trim();
      try {
        const parsed = JSON.parse(raw);
        lastDoctor = parsed;
        lastError = '';
        resolve({ ok: true, doctor: parsed });
      } catch (e) {
        lastError = String(stderr || (err && err.message) || e.message || 'Falha no doctor');
        resolve({ ok: false, error: lastError });
      }
    });
  });
}

function captureFast() {
  const bin = findBin();
  if (!bin) return Promise.resolve({ ok: false, error: 'DeskDive não instalado.' });
  const t0 = Date.now();
  return new Promise((resolve) => {
    const proc = spawn(bin, ['mcp'], { stdio: ['pipe', 'pipe', 'pipe'] });
    let buf = '';
    let errBuf = '';
    let done = false;
    const finish = (res) => {
      if (done) return;
      done = true;
      try { proc.kill('SIGTERM'); } catch { /* */ }
      resolve(res);
    };
    const timer = setTimeout(() => finish({ ok: false, error: errBuf.trim() || 'Timeout na captura do DeskDive' }), 12000);

    proc.stderr.on('data', (d) => { errBuf += String(d); });
    proc.stdout.on('data', (d) => {
      buf += String(d);
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() || '';
      for (const line of lines) {
        if (!line.trim()) continue;
        let msg;
        try { msg = JSON.parse(line); } catch { continue; }
        if (msg.id === 2) {
          clearTimeout(timer);
          if (msg.error) {
            return finish({ ok: false, error: msg.error.message || JSON.stringify(msg.error) });
          }
          const content = (msg.result && msg.result.content) || [];
          const img = content.find((c) => c && c.type === 'image' && c.data);
          const txt = content.find((c) => c && c.type === 'text' && c.text);
          if (img) {
            return finish({
              ok: true,
              ms: Date.now() - t0,
              dataUrl: `data:${img.mimeType || 'image/png'};base64,${img.data}`,
              meta: txt ? txt.text : '',
            });
          }
          return finish({ ok: false, error: (txt && txt.text) || 'Sem imagem retornada pelo desktop_observe' });
        }
      }
    });
    proc.on('error', (e) => { clearTimeout(timer); finish({ ok: false, error: e.message }); });

    const reqs = [
      JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'furana', version: '1.0' } } }),
      JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
      JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'desktop_observe', arguments: {} } }),
    ].join('\n') + '\n';
    proc.stdin.write(reqs);
  });
}

function startSession(opts) {
  const bin = findBin();
  if (!bin) return { ok: false, error: 'DeskDive não instalado.' };
  if (sessionProc) return { ok: true, status: status() };

  const o = opts || {};
  const s = settings();
  const args = ['run'];
  if (o.textOnly !== undefined ? o.textOnly : s.textOnly) args.push('--text-only');
  if (fs.existsSync(configPath())) args.push('--config', configPath());
  if (s.session && s.session !== 'auto') args.push('--session', s.session);

  lastError = '';
  pushLog(`Iniciando: ${bin} ${args.join(' ')}`);
  sessionProc = spawn(bin, args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  sessionProc.stdout.on('data', (d) => pushLog(d));
  sessionProc.stderr.on('data', (d) => pushLog('[stderr] ' + d));
  sessionProc.on('exit', (code, sig) => {
    pushLog(`Sessão encerrada (code=${code}, sig=${sig})`);
    sessionProc = null;
  });
  sessionProc.on('error', (e) => {
    lastError = e.message;
    pushLog('Erro: ' + e.message);
    sessionProc = null;
  });
  return { ok: true, status: status() };
}

function stopSession() {
  if (!sessionProc) return status();
  const p = sessionProc;
  sessionProc = null;
  try { p.kill('SIGTERM'); } catch { /* */ }
  setTimeout(() => { try { p.kill('SIGKILL'); } catch { /* */ } }, 2000).unref();
  return status();
}

module.exports = {
  init,
  findBin,
  configPath,
  status,
  doctor,
  captureFast,
  startSession,
  stopSession,
};
