// Acesso a arquivos do PC para o Furana: listar, ler (texto, PDF, Word, Excel, PowerPoint, LibreOffice...), escrever, editar, mover, buscar e apagar (vai para a lixeira).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

const MAX_READ = 12000;       // caracteres devolvidos para a IA de uma vez (evita estourar limite de tokens)
const MAX_BYTES = 40 * 1024 * 1024;

function home() { return os.homedir(); }
let xdgCache = null;
function readXdgDirs() {
  if (xdgCache) return xdgCache;
  const h = home(); const map = {};
  try {
    const raw = fs.readFileSync(path.join(h, '.config', 'user-dirs.dirs'), 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^XDG_([A-Z]+)_DIR=(?:"([^"]+)"|'([^']+)'|(\S+))/);
      if (!m) continue;
      let val = m[2] || m[3] || m[4] || '';
      val = val.replace(/^\$HOME(?=\/|$)/, h).replace(/^\$\{HOME\}(?=\/|$)/, h);
      if (val) map[m[1].toLowerCase()] = val;
    }
  } catch { /* sem user-dirs.dirs */ }
  xdgCache = map;
  return map;
}
function userDir(kind) {
  const h = home();
  const k = String(kind || '').toLowerCase();
  const xdg = readXdgDirs();
  if (xdg[k] && fs.existsSync(xdg[k])) return xdg[k];
  const candsMap = {
    desktop: ['Área de trabalho', 'Área de Trabalho', 'Desktop'],
    documents: ['Documentos', 'Documents'],
    downloads: ['Downloads', 'Transferências'],
    pictures: ['Imagens', 'Pictures'],
    videos: ['Vídeos', 'Videos'],
    music: ['Músicas', 'Música', 'Music'],
  };
  for (const c of (candsMap[k] || [k])) {
    const p = path.join(h, c);
    if (fs.existsSync(p)) return p;
  }
  return xdg[k] || path.join(h, (candsMap[k] && candsMap[k][0]) || k);
}
function special(name) {
  const m = {
    desktop: 'desktop', 'area de trabalho': 'desktop', 'área de trabalho': 'desktop',
    downloads: 'downloads',
    documentos: 'documents', documents: 'documents',
    imagens: 'pictures', fotos: 'pictures', pictures: 'pictures',
    musicas: 'music', 'músicas': 'music', musica: 'music', 'música': 'music', music: 'music',
    videos: 'videos', 'vídeos': 'videos',
  };
  const k = String(name || '').toLowerCase();
  return m[k] ? userDir(m[k]) : null;
}
// aceita ~, atalhos ("downloads/foo.pdf"), caminho absoluto e relativo à pasta pessoal
function resolve(p) {
  p = String(p || '').trim().replace(/^["']|["']$/g, '');
  if (!p) return home();
  if (p === '~') return home();
  if (p.startsWith('~/')) return path.join(home(), p.slice(2));
  if (path.isAbsolute(p)) return path.normalize(p);
  const first = p.split(/[\\/]/)[0]; const sp = special(first);
  if (sp) return path.join(sp, p.slice(first.length).replace(/^[\\/]+/, '').replace(/\\/g, path.sep));
  return path.join(home(), p.replace(/\\/g, path.sep));
}
const human = (b) => b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b >= 1e6 ? (b / 1e6).toFixed(1) + ' MB' : b >= 1e3 ? Math.round(b / 1e3) + ' KB' : b + ' B';

function run(cmd, args, input) {
  return new Promise((ok, bad) => {
    const p = execFile(cmd, args, { maxBuffer: 80 * 1024 * 1024, timeout: 30000, encoding: 'utf8' }, (e, out) => (e ? bad(e) : ok(out)));
    if (input != null && p.stdin) { p.stdin.end(input); }
  });
}
const decXml = (s) => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
const stripXml = (x) => decXml(String(x).replace(/>\s*\n\s*</g, '><').replace(/<\/w:p>(?=<\/w:tc>)/g, '').replace(/<w:tab\/>/g, '\t').replace(/<\/w:p>|<\/a:p>|<text:p[^>]*>|<\/text:p>|<\/w:tr>|<\/row>|<\/si>|<w:br\/>/g, '\n').replace(/<\/w:tc>|<\/c>/g, '\t').replace(/<[^>]+>/g, '')).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n');
async function zipText(file, entries) {
  const names = (await run('unzip', ['-Z1', file])).split('\n').map((s) => s.trim()).filter(Boolean);
  const pick = names.filter((n) => entries.some((re) => re.test(n))).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  let out = '';
  for (const n of pick.slice(0, 60)) out += stripXml(await run('unzip', ['-p', file, n])) + '\n';
  return out;
}
function colIndex(ref) {
  const m = String(ref || '').match(/^([A-Za-z]+)/); if (!m) return -1;
  let idx = 0; for (const ch of m[1].toUpperCase()) idx = idx * 26 + (ch.charCodeAt(0) - 64);
  return idx - 1;
}
async function readXlsx(file) {
  const names = (await run('unzip', ['-Z1', file])).split('\n').map((s) => s.trim()).filter(Boolean);
  const strings = [];
  if (names.includes('xl/sharedStrings.xml')) {
    const sx = await run('unzip', ['-p', file, 'xl/sharedStrings.xml']).catch(() => '');
    for (const si of sx.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
      let val = '';
      for (const t of si[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)) val += decXml(t[1]);
      strings.push(val);
    }
  }
  const sheetNames = names.filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  if (!sheetNames.length) return zipText(file, [/\.xml$/]);
  const parts = [];
  for (const sn of sheetNames.slice(0, 20)) {
    const xml = await run('unzip', ['-p', file, sn]).catch(() => '');
    const rows = [];
    for (const rm of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
      const cells = [];
      for (const cm of rm[1].matchAll(/<c\b([^>]*)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = cm[1] || ''; const body = cm[2] || '';
        const t = (attrs.match(/\bt=["']([^"']+)["']/) || [])[1] || '';
        const r = (attrs.match(/\br=["']([^"']+)["']/) || [])[1] || '';
        let v = '';
        if (t === 's') {
          const idx = Number(((body.match(/<v>([\s\S]*?)<\/v>/) || [])[1] || '').trim());
          if (!Number.isNaN(idx) && strings[idx] != null) v = strings[idx];
        } else if (t === 'inlineStr') {
          for (const tm of body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)) v += decXml(tm[1]);
        } else if (t === 'b') {
          const bv = ((body.match(/<v>([\s\S]*?)<\/v>/) || [])[1] || '').trim();
          v = bv === '1' ? 'TRUE' : bv === '0' ? 'FALSE' : bv;
        } else {
          v = decXml(((body.match(/<v>([\s\S]*?)<\/v>/) || [])[1] || '').trim());
        }
        const ci = colIndex(r);
        if (ci >= 0 && ci < 200) cells[ci] = v; else cells.push(v);
      }
      const line = cells.map((x) => (x == null ? '' : String(x))).join('\t').replace(/\t+$/, '');
      if (line.trim()) rows.push(line);
    }
    if (rows.length) parts.push(`[${path.basename(sn, '.xml')}]\n` + rows.join('\n'));
  }
  return parts.join('\n\n') || zipText(file, [/^xl\/worksheets\/sheet\d+\.xml$/]);
}
async function convertOffice(file, extTo) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kobi-doc-'));
  const loProf = path.join(tmp, 'lo-prof');
  try {
    let converted = false;
    for (const bin of ['libreoffice', 'soffice']) {
      try { await run(bin, ['--headless', '-env:UserInstallation=file://' + loProf, '--convert-to', extTo, '--outdir', tmp, file]); converted = true; break; } catch { /* tenta próximo binário */ }
    }
    if (!converted) return null;
    const files = fs.readdirSync(tmp).filter((f) => f !== 'lo-prof');
    const out = files.find((f) => f.toLowerCase().endsWith('.' + extTo)) || files[0];
    return out ? fs.readFileSync(path.join(tmp, out), 'utf8') : null;
  } finally {
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* */ }
  }
}

async function readText(file) {
  const ext = path.extname(file).toLowerCase();
  if (ext === '.pdf') {
    try { return await run('pdftotext', ['-enc', 'UTF-8', '-layout', file, '-']); }
    catch { throw new Error('Não consegui ler esse PDF (pode ser escaneado, só imagem, ou o pdftotext não está instalado: sudo apt install poppler-utils).'); }
  }
  if (ext === '.docx' || ext === '.dotx') return zipText(file, [/^word\/document\.xml$/, /^word\/(header|footer)\d*\.xml$/]);
  if (ext === '.pptx') return zipText(file, [/^ppt\/slides\/slide\d+\.xml$/]);
  if (ext === '.xlsx') return readXlsx(file);
  if (ext === '.odt' || ext === '.ods' || ext === '.odp') return zipText(file, [/^content\.xml$/]);
  if (ext === '.doc' || ext === '.xls' || ext === '.ppt') {
    if (ext === '.doc') {
      try { return await run('antiword', [file]); } catch { /* tenta catdoc / libreoffice */ }
      try { return await run('catdoc', [file]); } catch { /* tenta libreoffice */ }
    }
    const conv = await convertOffice(file, ext === '.xls' ? 'csv' : 'txt');
    if (conv != null) return conv;
    throw new Error(`Arquivo ${ext} antigo: instale libreoffice (ou antiword para .doc) ou salve no formato moderno.`);
  }
  if (ext === '.rtf') return String(fs.readFileSync(file, 'latin1')).replace(/\\par[d]?/g, '\n').replace(/\\'[0-9a-f]{2}/g, '').replace(/\\[a-z]+-?\d* ?/g, '').replace(/[{}]/g, '');
  if (ext === '.html' || ext === '.htm') return stripXml(fs.readFileSync(file, 'utf8').replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<\/(p|div|li|h\d|tr)>/gi, '\n'));
  const buf = fs.readFileSync(file);
  if (buf.slice(0, 4096).includes(0)) throw new Error('Esse arquivo é binário (imagem, vídeo, programa…) e não dá para ler como texto.');
  return buf.toString('utf8');
}

async function read(p, opts = {}) {
  const file = resolve(p);
  if (!fs.existsSync(file)) return { ok: false, error: `Não achei "${file}".` };
  const stt = fs.statSync(file);
  if (stt.isDirectory()) return { ok: false, error: 'Isso é uma pasta, use listar_pasta.' };
  if (stt.size > MAX_BYTES) return { ok: false, error: `Arquivo grande demais (${human(stt.size)}).` };
  try {
    let t = String(await readText(file)).replace(/\r\n/g, '\n').trim();
    if (!t) return { ok: false, error: 'Não encontrei texto nesse arquivo (pode ser um PDF escaneado, só imagens).' };
    const from = Math.max(0, Number(opts.inicio) || 0);
    const total = t.length; t = t.slice(from, from + MAX_READ);
    return { ok: true, file, text: t, total, more: from + t.length < total, next: from + t.length };
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
}

function list(p) {
  const dir = resolve(p);
  if (!fs.existsSync(dir)) return { ok: false, error: `Não achei "${dir}".` };
  if (!fs.statSync(dir).isDirectory()) return { ok: false, error: 'Isso é um arquivo, não uma pasta.' };
  const items = fs.readdirSync(dir, { withFileTypes: true }).map((e) => {
    let size = 0, mt = 0; try { const s = fs.statSync(path.join(dir, e.name)); size = s.size; mt = s.mtimeMs; } catch { /* */ }
    return { name: e.name, dir: e.isDirectory(), size, mt };
  }).sort((a, b) => (b.dir - a.dir) || a.name.localeCompare(b.name));
  return { ok: true, dir, items };
}
function listText(r) {
  if (!r.ok) return r.error;
  const L = r.items.slice(0, 200).map((x) => `${x.dir ? '📁' : '📄'} ${x.name}${x.dir ? '/' : ' (' + human(x.size) + ')'}`);
  return `${r.dir} — ${r.items.length} item(ns):\n` + (L.join('\n') || '(vazia)') + (r.items.length > 200 ? '\n…' : '');
}

function write(p, content, append) {
  const file = resolve(p);
  if (!path.basename(file)) return { ok: false, error: 'Caminho inválido.' };
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const existed = fs.existsSync(file);
    if (existed && !append && fs.statSync(file).isFile()) { try { fs.copyFileSync(file, file + '.kobi-bak'); } catch { /* */ } } // cópia de segurança antes de sobrescrever
    if (append) fs.appendFileSync(file, String(content == null ? '' : content)); else fs.writeFileSync(file, String(content == null ? '' : content));
    return { ok: true, file, existed };
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
}
function edit(p, find, repl, all) {
  const file = resolve(p);
  if (!fs.existsSync(file)) return { ok: false, error: `Não achei "${file}".` };
  try {
    if (fs.statSync(file).isDirectory()) return { ok: false, error: 'Isso é uma pasta, não um arquivo.' };
    const buf = fs.readFileSync(file);
    if (buf.slice(0, 4096).includes(0)) return { ok: false, error: 'Esse arquivo é binário e não dá para editar como texto.' };
    const t = buf.toString('utf8'); find = String(find == null ? '' : find);
    if (!find) return { ok: false, error: 'Diga o trecho que devo trocar.' };
    const n = t.split(find).length - 1; if (!n) return { ok: false, error: 'Não achei esse trecho no arquivo.' };
    if (n > 1 && !all) return { ok: false, error: `O trecho aparece ${n} vezes. Seja mais específico ou use todas=true.` };
    try { fs.copyFileSync(file, file + '.kobi-bak'); } catch { /* */ }
    fs.writeFileSync(file, all ? t.split(find).join(String(repl == null ? '' : repl)) : t.replace(find, () => String(repl == null ? '' : repl)));
    return { ok: true, file, n: all ? n : 1 };
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
}
function move(from, to) {
  const a = resolve(from); let b = resolve(to);
  if (!fs.existsSync(a)) return { ok: false, error: `Não achei "${a}".` };
  try {
    if (fs.existsSync(b) && fs.statSync(b).isDirectory()) b = path.join(b, path.basename(a));
    const aReal = fs.realpathSync(a);
    const bParent = fs.existsSync(path.dirname(b)) ? fs.realpathSync(path.dirname(b)) : path.dirname(b);
    const bCheck = path.join(bParent, path.basename(b));
    if (fs.statSync(a).isDirectory() && (b === a || b.startsWith(a + path.sep) || bCheck === aReal || bCheck.startsWith(aReal + path.sep))) {
      return { ok: false, error: 'Não dá para mover uma pasta para dentro dela mesma.' };
    }
    if (fs.existsSync(b)) return { ok: false, error: `Já existe "${b}".` };
    fs.mkdirSync(path.dirname(b), { recursive: true });
    try { fs.renameSync(a, b); } catch { fs.cpSync(a, b, { recursive: true }); fs.rmSync(a, { recursive: true, force: true }); }
    return { ok: true, from: a, to: b };
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
}
async function trash(p) {
  const file = resolve(p);
  if (!fs.existsSync(file)) return { ok: false, error: `Não achei "${file}".` };
  let real = file; try { real = fs.realpathSync(file); } catch { /* */ }
  const h = home();
  const blocked = new Set(['/', h, '/home', '/etc', '/usr', '/var', '/opt', '/boot', '/lib', '/lib64', '/bin', '/sbin', '/dev', '/proc', '/sys', '/root', '/run', '/snap']);
  if (blocked.has(file) || blocked.has(real) || path.dirname(file) === '/' || path.dirname(real) === '/') {
    return { ok: false, error: 'Por segurança não apago essa pasta.' };
  }
  try {
    const el = require('electron');
    if (el && el.shell && typeof el.shell.trashItem === 'function') {
      await el.shell.trashItem(file);
      return { ok: true, file };
    }
  } catch { /* fallback para gio trash */ }
  try {
    await run('gio', ['trash', file]);
    return { ok: true, file };
  } catch (e) {
    return { ok: false, error: 'Não consegui mandar para a lixeira: ' + String((e && e.message) || e) };
  }
}
// procura por nome (parte do nome) a partir de uma pasta; limitado em tempo e quantidade
function search(name, where, maxHits = 40) {
  const root = resolve(where || '~'); const q = String(name || '').toLowerCase().trim(); const out = [];
  if (!q) return { ok: false, error: 'O que devo procurar?' };
  const skip = new Set(['node_modules', '.git', '.cache', '.npm', '.local', '.cargo', 'proc', 'sys', 'dev', 'snap']);
  const t0 = Date.now();
  const walk = (d, depth) => {
    if (out.length >= maxHits || depth > 8 || Date.now() - t0 > 8000) return;
    let ents; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      if (out.length >= maxHits) return;
      if (e.name.toLowerCase().includes(q)) out.push(path.join(d, e.name) + (e.isDirectory() ? '/' : ''));
      if (e.isDirectory() && !e.isSymbolicLink() && !skip.has(e.name)) walk(path.join(d, e.name), depth + 1);
    }
  };
  walk(root, 0);
  return { ok: true, root, hits: out };
}

module.exports = { resolve, userDir, read, list, listText, write, edit, move, trash, search, human };
