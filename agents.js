// IAs de programação instaladas no PC (Claude Code, Codex, Gemini CLI…).
// O Furana descobre sozinho quais existem e conversa com elas pelo "modo sem janela" de cada uma,
// usando a conta/assinatura que a própria pessoa já tem. Nada de login passa pelo Furana.
const { spawn, execFile } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');
const H = os.homedir();
const AGENTS = [
  { id: 'claude', name: 'Claude Code', by: 'Anthropic', bin: 'claude', color: '#D97757', login: [path.join(H, '.claude', '.credentials.json'), path.join(H, '.claude.json')], site: 'https://claude.com/claude-code' },
  { id: 'codex', name: 'Codex', by: 'OpenAI', bin: 'codex', color: '#10A37F', login: [path.join(H, '.codex', 'auth.json')], site: 'https://developers.openai.com/codex/cli' },
  { id: 'gemini', name: 'Gemini CLI', by: 'Google', bin: 'gemini', color: '#4285F4', login: [path.join(H, '.gemini', 'oauth_creds.json'), path.join(H, '.gemini', 'google_accounts.json'), path.join(H, '.gemini', 'settings.json')], site: 'https://github.com/google-gemini/gemini-cli' },
];
const isWin = process.platform === 'win32';
const q = (s) => (isWin ? '"' + String(s).replace(/"/g, "'") + '"' : String(s)); // no Windows roda pelo cmd: texto com espaço vai entre aspas
function which(bin) {
  return new Promise((res) => {
    const done = (err, out) => res(!err && String(out).split(/\r?\n/).map((s) => s.trim()).find(Boolean) || '');
    if (isWin) execFile('where.exe', [bin], { windowsHide: true, timeout: 15000 }, done); // com o PC ocupado o where demora
    // Mac/Linux: aberto pelo Dock/Finder o app não tem o PATH do Terminal. Pergunta ao shell de login E interativo
    // (carrega .zprofile e .zshrc, onde ficam Homebrew, nvm, npm…) e pega a última linha que é um caminho.
    else execFile(process.env.SHELL || (process.platform === 'darwin' ? '/bin/zsh' : '/bin/bash'), ['-ilc', 'command -v ' + bin], { timeout: 10000 }, (err, out) => {
      const p = String(out || '').split(/\r?\n/).map((s) => s.trim()).filter((s) => s.startsWith('/')).pop() || '';
      res(p);
    });
  });
}
// se não está no PATH do Furana (instalou com o Furana aberto, ou o Windows não passou a pasta do npm),
// procura nas pastas onde esses programas costumam ser instalados
// PATH atual do Windows (do registro), e não o que o Furana herdou ao abrir: quem instala o Node/Gemini com o Furana aberto
// não precisa reiniciar o Furana para ele achar
let regPath = { at: 0, dirs: [] };
function freshPathDirs() {
  if (!isWin) return [];
  if (Date.now() - regPath.at < 20000) return regPath.dirs;
  const dirs = [];
  try {
    const { execFileSync } = require('child_process');
    for (const k of ['HKCU\\Environment', 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment']) {
      try {
        const out = execFileSync('reg.exe', ['query', k, '/v', 'Path'], { windowsHide: true, timeout: 4000, encoding: 'utf8' });
        const m = /Path\s+REG_(?:EXPAND_)?SZ\s+(.+)/i.exec(out); if (!m) continue;
        for (let d of m[1].split(';')) { d = d.trim().replace(/%([^%]+)%/g, (_, v) => process.env[v] || process.env[v.toUpperCase()] || ''); if (d) dirs.push(d); }
      } catch { /* chave sem Path */ }
    }
  } catch { /* */ }
  regPath = { at: Date.now(), dirs }; return dirs;
}
function known(bin) {
  const E = process.env; const L = [];
  if (isWin) {
    for (const d of freshPathDirs()) for (const ext of ['.cmd', '.exe', '.bat']) L.push(path.join(d, bin + ext));
    const ap = E.APPDATA || path.join(H, 'AppData', 'Roaming'), lap = E.LOCALAPPDATA || path.join(H, 'AppData', 'Local');
    L.push(path.join(ap, 'npm', bin + '.cmd'), path.join(H, '.local', 'bin', bin + '.exe'), path.join(lap, 'Microsoft', 'WinGet', 'Links', bin + '.exe'),
      path.join(E.ProgramFiles || 'C:\\Program Files', 'nodejs', bin + '.cmd'), path.join(H, 'scoop', 'shims', bin + '.cmd'), path.join(H, 'scoop', 'shims', bin + '.exe'),
      path.join(lap, 'pnpm', bin + '.cmd'), path.join(H, '.bun', 'bin', bin + '.exe'), path.join(lap, 'Volta', 'bin', bin + '.cmd'));
  } else {
    L.push('/opt/homebrew/bin/' + bin, '/usr/local/bin/' + bin, path.join(H, '.local', 'bin', bin), path.join(H, '.npm-global', 'bin', bin), path.join(H, '.bun', 'bin', bin), path.join(H, '.volta', 'bin', bin), path.join(H, '.claude', 'local', bin),
      path.join(H, 'Library', 'pnpm', bin), path.join(H, '.npm', 'bin', bin), '/opt/homebrew/opt/node/bin/' + bin);
    // nvm: uma pasta por versão do Node (a mais nova primeiro)
    try { const nv = path.join(H, '.nvm', 'versions', 'node'); fs.readdirSync(nv).sort().reverse().forEach((v) => L.push(path.join(nv, v, 'bin', bin))); } catch { /* sem nvm */ }
  }
  return L.find((f) => { try { return fs.statSync(f).isFile(); } catch { return false; } }) || '';
}
// muita gente tem o APP do Claude (ou só usa o Gemini no navegador) e acha que o Furana devia achar.
// O Furana conversa com as versões de terminal; aqui só detecta o app para explicar a diferença.
function deskApp(id) {
  if (id !== 'claude') return false;
  const E = process.env, lap = E.LOCALAPPDATA || path.join(H, 'AppData', 'Local');
  const L = isWin ? [path.join(lap, 'AnthropicClaude'), path.join(lap, 'Programs', 'Claude'), path.join(lap, 'Programs', 'claude-desktop')]
    : process.platform === 'darwin' ? ['/Applications/Claude.app', path.join(H, 'Applications', 'Claude.app')] : [];
  return L.some((f) => { try { return fs.existsSync(f); } catch { return false; } });
}
let cache = null, cacheAt = 0;
async function detect(force) {
  if (cache && !force && Date.now() - cacheAt < 60e3) return cache;
  // junta ao PATH do Furana as pastas novas do registro (Node/npm instalados com o Furana aberto): achar E conseguir rodar
  if (isWin) { const cur = (process.env.PATH || '').split(';').map((s) => s.toLowerCase()); const add = freshPathDirs().filter((d) => !cur.includes(d.toLowerCase())); if (add.length) process.env.PATH = (process.env.PATH || '') + ';' + add.join(';'); }
  cache = await Promise.all(AGENTS.map(async (a) => { const w = await which(a.bin); const p = w || known(a.bin); return { viaPath: !!w, id: a.id, name: a.name, by: a.by, color: a.color, site: a.site, found: !!p, path: p, desk: !p && deskApp(a.id), logged: a.login.some((f) => { try { return fs.existsSync(f); } catch { return false; } }) }; }));
  cacheAt = Date.now(); return cache;
}

// a conversa (pasta de projetos, arquivos criados e ações do Furana) fica em agents-chat.js
const AC = require('./agents-chat');
async function chat(id, text, u, onProg) {
  text = String(text || '').trim(); if (!text) return { ok: false, error: 'Mensagem vazia.' };
  const a = (await detect()).find((x) => x.id === id); if (!a) return { ok: false, error: 'IA desconhecida.' };
  if (!a.found) return { ok: false, error: `O ${a.name} não está instalado neste PC.` };
  return AC.chat({ ...a, bin: (AGENTS.find((x) => x.id === id) || {}).bin }, text, u || {}, onProg);
}
module.exports = { detect, chat, reset: AC.reset, stop: AC.stop, wsDir: AC.wsDir, AGENTS };
