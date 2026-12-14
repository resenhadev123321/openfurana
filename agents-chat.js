// Conversa com as IAs do PC (parte 2 do agents.js): pasta de projetos, arquivos criados e ações do Furana.
// A IA só cria/edita arquivos dentro de Documentos/Furana/Projetos. Para coisas fora disso (e-mail, lembrete…)
// ela PEDE ao Furana com um bloco [[kobi:{...}]] e a pessoa confirma tocando no botão.
const fs = require('fs'), path = require('path'), os = require('os');
const { spawn } = require('child_process');
const isWin = process.platform === 'win32';
const q = (s) => (isWin ? '"' + String(s).replace(/"/g, "'") + '"' : String(s));
function wsDir() { let docs; try { docs = require('electron').app.getPath('documents'); } catch { docs = path.join(os.homedir(), 'Documents'); } const d = path.join(docs, 'Furana', 'Projetos'); fs.mkdirSync(d, { recursive: true }); return d; }

const sessions = {}, hist = {}; let running = null, stopped = false;
const clean = (s) => String(s || '').replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').trim();
function run(cmd, args, input, ms, cwd, onLine) {
  return new Promise((res) => {
    let out = '', err = '', buf = ''; const env = { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' };
    // Mac/Linux: aberto pelo Dock o PATH vem curto; a IA (script do Node) precisa achar o "node" e as ferramentas dela
    if (!isWin) { const H = os.homedir(); const extra = [cmd.startsWith('/') ? path.dirname(cmd) : '', '/opt/homebrew/bin', '/usr/local/bin', path.join(H, '.local', 'bin'), path.join(H, '.npm-global', 'bin'), path.join(H, '.bun', 'bin'), path.join(H, '.volta', 'bin')].filter(Boolean);
      env.PATH = [...new Set([...extra, ...String(env.PATH || '/usr/bin:/bin').split(':')])].join(':'); }
    const p = spawn(cmd, args, { cwd, env, windowsHide: true, shell: isWin }); running = p;
    const tm = setTimeout(() => { stop(); err += '\n(demorou demais)'; }, ms);
    p.stdout.on('data', (d) => { const s = d.toString('utf8'); out += s; if (!onLine) return; buf += s; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (l) { try { onLine(l); } catch { /* */ } } } });
    p.stderr.on('data', (d) => { err += d.toString('utf8'); });
    p.on('error', (e) => { clearTimeout(tm); running = null; res({ code: -1, out, err: String(e.message || e) }); });
    p.on('close', (code) => { clearTimeout(tm); running = null; res({ code, out, err }); });
    try { p.stdin.end(input, 'utf8'); } catch { /* */ }
  });
}
function sys(u) {
  return [
    'Contexto: a pessoa está falando com você pela aba "Inteligência Artificial" do Furana, um assistente de PC independente (o Furana não é feito por você nem usa você por trás; não diga isso).',
    'Responda em português do Brasil, curto e claro (texto simples).',
    'A pessoa vê o seu progresso ao vivo: antes de cada etapa de um trabalho maior, diga numa frase curta o que vai fazer agora (ex.: "Vou montar a página principal.").',
    `Sua pasta de trabalho é ${wsDir()}. Crie e edite arquivos SÓ dentro dela (cada projeto numa subpasta com nome simples, ex.: site-salao). Para sites, faça um index.html completo e bonito (CSS dentro do arquivo, responsivo). Não rode comandos nem instale nada.`,
    'Para pedir ao Furana algo fora da pasta, escreva no FIM da resposta uma linha por ação, exatamente assim (JSON numa linha só):',
    '[[kobi:{"tipo":"email","para":"endereço","assunto":"…","texto":"…","anexo":"caminho de um arquivo da pasta (opcional)"}]]',
    '[[kobi:{"tipo":"lembrete","texto":"…","minutos":30}]]   [[kobi:{"tipo":"tarefa","texto":"…"}]]   [[kobi:{"tipo":"abrir","url":"https://…"}]]',
    'Cada mensagem pode vir com um bloco [Do Furana, agora: …] com as tarefas e lembretes da pessoa: use para responder sobre a agenda dela.',
    'O Furana mostra um botão e a PESSOA confirma; então diga "é só tocar em Enviar/Criar" em vez de dizer que já fez.',
    u.email ? `Quando a pessoa disser "para mim"/"meu e-mail", use: ${u.email}.` : 'Se ela pedir e-mail "para mim", pergunte o endereço.',
    u.name ? `O nome da pessoa é ${u.name}.` : '',
  ].filter(Boolean).join('\n');
}
// arquivos criados/alterados na pasta durante a resposta
function changed(dir, since) {
  const out = []; const walk = (d, depth) => { if (depth > 4 || out.length > 40) return; let ents = []; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) { if (e.name.startsWith('.') || e.name === 'node_modules') continue; const p = path.join(d, e.name); if (e.isDirectory()) walk(p, depth + 1); else { try { if (fs.statSync(p).mtimeMs >= since - 1000) out.push(p); } catch { /* */ } } } };
  walk(dir, 0); return out.slice(0, 20).map((p) => ({ path: p, name: path.relative(dir, p).replace(/\\/g, '/'), web: /\.html?$/i.test(p) }));
}
function parseActions(text) {
  const acts = []; const rest = String(text).replace(/\[\[kobi:(\{[\s\S]*?\})\]\]/g, (_, j) => { try { const a = JSON.parse(j); if (a && a.tipo) acts.push(a); } catch { /* */ } return ''; });
  return { text: rest.trim(), actions: acts.slice(0, 5) };
}
const BIN = { claude: 'claude', codex: 'codex', gemini: 'gemini' };
// progresso ao vivo: o que a IA está fazendo agora (passos), o que ela vai dizendo e os arquivos que já existem
const base = (p) => path.basename(String(p || '')) || 'arquivo';
function toolStep(name, inp) {
  inp = inp || {}; const f = inp.file_path || inp.path || inp.notebook_path;
  if (/^(Write|create_file|write_file)$/i.test(name)) return ['📝', 'Criando ' + base(f)];
  if (/Edit/i.test(name)) return ['✏️', 'Editando ' + base(f)];
  if (/^(Read|read_file)$/i.test(name)) return ['👀', 'Lendo ' + base(f)];
  if (/Glob|Grep|LS|list|search_files/i.test(name)) return ['🔎', 'Olhando os arquivos'];
  if (/Web/i.test(name)) return ['🌐', 'Pesquisando na internet'];
  if (/Todo/i.test(name)) return ['🗒️', 'Planejando os passos'];
  if (/Bash|shell|command/i.test(name)) return ['⚙️', 'Rodando um comando'];
  return ['⚙️', 'Trabalhando'];
}
async function chat(a, text, u, onProg) {
  const id = a.id; if (running) return { ok: false, error: 'Espere a resposta anterior terminar.' };
  const dir = wsDir(); const t0 = Date.now(); let r, reply = ''; stopped = false;
  // achou o programa só pela pasta de instalação (fora do PATH): roda pelo caminho completo
  // Windows: pelo nome quando está no PATH (roda pelo cmd). Mac/Linux: sempre pelo caminho completo (o PATH do app é curto)
  const exe = isWin ? (a.viaPath || !a.path ? (BIN[id] || id) : q(a.path)) : (a.path || BIN[id] || id);
  const prog = (o) => { if (onProg) { try { onProg(o); } catch { /* */ } } };
  // vigia a pasta: cada arquivo novo aparece na hora (dá para abrir a prévia antes de terminar)
  const seen = new Set(); const parsed = id === 'claude' || id === 'codex';
  const watch = setInterval(() => { for (const f of changed(dir, t0)) { if (seen.has(f.path)) continue; seen.add(f.path); prog({ file: f }); if (!parsed) prog({ step: ['📝', 'Salvou ' + f.name] }); } }, 1500);
  prog({ step: ['💭', 'Pensando'] });
  try {
  if (id === 'claude') {
    const args = ['-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--permission-mode', 'acceptEdits'];
    if (sessions.claude) args.push('--resume', sessions.claude);
    let fin = null; const said = []; let blk = null, lastP = 0, streamed = false;
    const input = (sessions.claude ? '' : sys(u) + '\n\n---\n') + (u.ctx ? u.ctx + '\n\n' : '') + 'Mensagem da pessoa: ' + text;
    const onLine = (l) => {
      let j; try { j = JSON.parse(l); } catch { return; }
      // enquanto ele escreve um arquivo grande: "Escrevendo index.html… 120 linhas"
      if (j.type === 'stream_event' && j.event) {
        const ev = j.event; streamed = true;
        if (ev.type === 'content_block_start' && ev.content_block && ev.content_block.type === 'tool_use') { blk = { name: ev.content_block.name, buf: '', file: '' }; if (!/Write|Edit/i.test(blk.name)) prog({ step: toolStep(blk.name, {}) }); }
        else if (ev.type === 'content_block_delta' && blk && ev.delta && ev.delta.type === 'input_json_delta') {
          blk.buf += ev.delta.partial_json || '';
          if (!blk.file) { const m = blk.buf.match(/"(?:file_path|path)"\s*:\s*"((?:[^"\\]|\\.)*)"/); if (m) blk.file = m[1].replace(/\\\\/g, '\\'); }
          if (Date.now() - lastP > 900 && /Write|Edit/i.test(blk.name) && blk.file) { lastP = Date.now(); const n = (blk.buf.match(/\\n/g) || []).length; prog({ step: [/Write/i.test(blk.name) ? '📝' : '✏️', (/Write/i.test(blk.name) ? 'Escrevendo ' : 'Editando ') + base(blk.file) + (n > 3 ? '… ' + n + ' linhas' : '')] }); }
          // conteúdo parcial do arquivo (só no Write): vai para a prévia ao vivo
          if (/^Write$/i.test(blk.name) && blk.file && Date.now() - (blk.codeAt || 0) > 250) { blk.codeAt = Date.now(); const i = blk.buf.indexOf('"content"'); if (i >= 0) { let c = blk.buf.slice(blk.buf.indexOf('"', i + 9) + 1); c = c.replace(/\\(u[0-9a-fA-F]{4}|.)/g, (m, x) => x[0] === 'u' && x.length === 5 ? String.fromCharCode(parseInt(x.slice(1), 16)) : x === 'n' ? '\n' : x === 't' ? '\t' : x === 'r' ? '' : x); prog({ code: { file: blk.file, name: base(blk.file), text: c.slice(0, 200000) } }); } }
        } else if (ev.type === 'content_block_stop') { if (blk && /^Write$/i.test(blk.name) && blk.file) prog({ code: { file: blk.file, name: base(blk.file), done: true } }); blk = null; }
        return;
      }
      if (j.session_id && j.type === 'system') sessions.claude = j.session_id;
      if (j.type === 'assistant' && j.message && Array.isArray(j.message.content)) for (const c of j.message.content) {
        if (c.type === 'tool_use') { if (!streamed || !/Write|Edit/i.test(c.name)) prog({ step: toolStep(c.name, c.input) }); }
        else if (c.type === 'text' && c.text && c.text.trim()) { said.push(c.text.trim()); prog({ say: c.text.trim() }); }
      }
      if (j.type === 'result') fin = j;
    };
    r = await run(exe, args, input, 8 * 60e3, dir, onLine);
    if (!fin && /unknown option|include-partial/i.test(r.err)) r = await run(exe, args.filter((x) => x !== '--include-partial-messages'), input, 8 * 60e3, dir, onLine); // versão antiga do Claude Code
    if (fin) { if (fin.session_id) sessions.claude = fin.session_id; reply = fin.result || said.slice(-1)[0] || ''; if (fin.is_error) return { ok: false, error: clean(reply) || 'O Claude Code deu erro.' }; }
    else { try { const j = JSON.parse(r.out.slice(r.out.indexOf('{'))); if (j.session_id) sessions.claude = j.session_id; reply = j.result || ''; } catch { reply = said.slice(-1)[0] || ''; } }
  } else {
    const h = (hist[id] || []).slice(-8); const prompt = sys(u) + '\n\n' + (u.ctx ? u.ctx + '\n\n' : '') + (h.length ? 'Conversa até agora:\n' + h.map((m) => (m.role === 'user' ? 'Pessoa: ' : 'Você: ') + m.text).join('\n') + '\n\nNova mensagem da pessoa: ' : 'Mensagem da pessoa: ') + text;
    if (id === 'codex') {
      const f = path.join(os.tmpdir(), 'kobi-codex-' + Date.now() + '.txt');
      const onLine = (l) => {
        let j; try { j = JSON.parse(l); } catch { return; }
        const it = j.item || j.msg || {}; const t = it.type || j.type || '';
        if (/agent_message/.test(t) && (it.text || it.message)) prog({ say: String(it.text || it.message).trim() });
        else if (/file_change|patch/.test(t)) { const ch = it.changes || []; const p0 = Array.isArray(ch) ? (ch[0] || {}).path : Object.keys(ch)[0]; prog({ step: ['📝', 'Mexendo em ' + base(p0)] }); }
        else if (/command/.test(t) && /started|begin/.test(j.type || t)) prog({ step: ['⚙️', 'Rodando um comando'] });
        else if (/reasoning/.test(t)) prog({ step: ['💭', 'Pensando'] });
      };
      const cargs = ['exec', '--skip-git-repo-check', '--color', 'never', '-s', 'workspace-write', '-o', q(f)];
      r = await run(exe, [...cargs, '--json', '-'], prompt, 8 * 60e3, dir, onLine);
      if (/unexpected argument|--json/i.test(r.err) && !fs.existsSync(f)) r = await run(exe, [...cargs, '-'], prompt, 8 * 60e3, dir); // versão antiga do Codex
      try { reply = fs.readFileSync(f, 'utf8'); fs.unlinkSync(f); } catch { reply = clean(r.out).split('\n').filter((l) => !l.startsWith('{')).slice(-12).join('\n'); }
    } else {
      r = await run(exe, ['--approval-mode', 'auto_edit'], prompt, 8 * 60e3, dir);
      if (/unknown|approval-mode/i.test(r.err) && !clean(r.out)) r = await run(exe, [], prompt, 8 * 60e3, dir); // versão antiga do Gemini
      reply = clean(r.out);
    }
  }
  } finally { clearInterval(watch); }
  if (stopped) { const fs2 = changed(dir, t0); return { ok: true, text: '⏹️ Cancelado. ' + (fs2.length ? 'O que já tinha ficado pronto está nos arquivos abaixo.' : 'Não ficou nada pela metade.'), actions: [], files: fs2, dir }; }
  reply = clean(reply);
  if (!reply) {
    const e = clean(r.err);
    if (/login|auth|sign in|not logged|unauthori|api key|credential/i.test(e)) return { ok: false, error: `O ${a.name} não está conectado na sua conta. Abra o terminal, digite "${a.bin}" e faça o login uma vez.` };
    return { ok: false, error: `O ${a.name} não respondeu.` + (e ? ' ' + e.split('\n').filter(Boolean).slice(-2).join(' ').slice(0, 240) : '') };
  }
  const pa = parseActions(reply);
  (hist[id] = hist[id] || []).push({ role: 'user', text }, { role: 'ai', text: pa.text });
  return { ok: true, text: pa.text || 'Pronto.', actions: pa.actions, files: withMentioned(changed(dir, t0), pa.text, dir), dir };
}
// arquivos que a IA só CITOU na resposta ("está em …\landing-teste\index.html"): também ganham o botão Abrir
// (só os que existem de verdade dentro da pasta de projetos)
function withMentioned(files, text, dir) {
  const out = files.slice(); const seen = new Set(out.map((f) => f.path.toLowerCase()));
  const cands = String(text || '').match(/(?:[A-Za-z]:[\\/][^\n*?"<>|]+?|[\w.-]+(?:[\\/][\w .-]+)+?)\.(?:html?|pdf|txt|md|png|jpe?g|svg|css|js|json|csv|docx?|xlsx?)\b/gi) || [];
  for (const c of cands) {
    let p = c.trim().replace(/^[`'"(\s]+/, '');
    p = path.isAbsolute(p) ? path.resolve(p) : path.resolve(dir, p);
    if ((p + path.sep).toLowerCase().indexOf((dir + path.sep).toLowerCase()) !== 0 && p.toLowerCase().indexOf(dir.toLowerCase() + path.sep) !== 0) continue;
    if (seen.has(p.toLowerCase())) continue; try { if (!fs.statSync(p).isFile()) continue; } catch { continue; }
    seen.add(p.toLowerCase()); out.push({ path: p, name: path.relative(dir, p).replace(/\\/g, '/'), web: /\.html?$/i.test(p) });
    if (out.length >= 8) break;
  }
  return out;
}
function reset(id) { delete sessions[id]; delete hist[id]; return true; }
// no Windows a IA roda dentro de um cmd: matar só ele deixava a IA trabalhando por trás. Mata a árvore toda.
function stop() {
  const p = running; if (!p) return true; stopped = true;
  if (isWin && p.pid) { try { require('child_process').spawnSync('taskkill', ['/pid', String(p.pid), '/T', '/F'], { windowsHide: true }); } catch { /* */ } }
  try { p.kill(); } catch { /* */ }
  return true;
}
module.exports = { chat, reset, stop, wsDir };
