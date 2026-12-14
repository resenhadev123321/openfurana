// Inventário da Loja do Furana dentro do app: presentes que chegam (comprados no site com o e-mail da licença),
// itens que a pessoa já tem e o que o Furana está vestindo. Por enquanto só aparece para o dono (como o gravador).
// Os presentes vêm do servidor (POST /loja/conta com o e-mail da licença). Enquanto o servidor ainda não tem a loja,
// o app só guarda o que já está aqui e o dono pode gerar um presente de teste.
const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto');
const { app, ipcMain, shell } = require('electron');
// A loja abre no navegador (não dentro do Furana, para não gastar memória do app).
// Enquanto o servidor não tem a loja, o próprio Furana serve a página em 127.0.0.1 (ponte local): a compra feita
// ali entra direto no inventário como presente. Antes era a página de teste no claude.ai, que guardava tudo só no
// navegador — por isso os itens "enviados" nunca chegavam no app. Quando a loja for para o servidor, trocar por API + '/loja'.
const PORTA = 47827;

const OWNERS = ['hiagorzandonadi@gmail.com'];
const API = 'https://kobi-licencas.hiagorzandonadi.workers.dev';
let ctx = null, INV = null;

const file = () => path.join(app.getPath('userData'), 'kobi-inventario.json');
const email = () => { const l = ((ctx.state() || {}).settings || {}).license || {}; return String(l.email || '').trim().toLowerCase(); };
function can() { return process.env.KOBI_INV === '1' || OWNERS.includes(email()); }
function load() {
  if (INV) return INV;
  try { INV = JSON.parse(fs.readFileSync(file(), 'utf8')); } catch { INV = null; }
  INV = { owned: [], equip: {}, gifts: [], ...(INV || {}) };
  return INV;
}
function save() { try { fs.writeFileSync(file(), JSON.stringify(INV)); } catch { /* */ } }
const view = () => ({ ok: can(), owned: INV.owned, equip: INV.equip, gifts: INV.gifts });
const tell = (extra) => { try { const w = ctx.notchWin(); if (w && !w.isDestroyed()) w.webContents.send('notch', { inv: { ...view(), ...(extra || {}) } }); } catch { /* */ } };

// conversa com a loja do servidor usando a licença deste PC (id + device, igual ao /conta)
const auth = () => { const l = ((ctx.state() || {}).settings || {}).license || {}; let device = ''; try { device = require('./license').deviceId(); } catch { /* */ } return { id: l.id, device }; };
async function srv(p, extra) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 9000);
  try {
    const r = await fetch(API + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...auth(), ...(extra || {}) }), signal: ctl.signal });
    return { status: r.status, j: await r.json().catch(() => null) };
  } catch { return { status: 0, j: null }; } finally { clearTimeout(t); }
}
// presentes que vieram do servidor entram no inventário (cada um uma vez só)
function mergeGifts(list) {
  load(); if (!Array.isArray(list)) return 0;
  const have = new Set(INV.gifts.map((g) => g.id)); const ab = INV.opened || [];
  const novos = list.filter((g) => g && g.id && Array.isArray(g.itens) && !have.has(String(g.id)) && !ab.includes(String(g.id)));
  if (!novos.length) return 0;
  INV.gifts.push(...novos.map((g) => ({ id: String(g.id), at: g.at || Date.now(), itens: g.itens.map(String).filter(okId), cor: g.cor || '', ...(g.roleta ? { roleta: true, caixa: String(g.caixa || '') } : {}) })));
  save(); tell({ arrived: novos.length }); return novos.length;
}
// saldo e presentes da loja no servidor. null = loja ainda não está no servidor (aí a loja aberta pelo app fica no modo teste)
let SRV = false; // a loja do servidor respondeu: daí em diante presente de teste local não vale
async function conta() {
  const r = await srv('/loja/conta');
  if (r.status === 200 && r.j && r.j.ok) { SRV = true; mergeGifts(r.j.gifts); return r.j; }
  return r.status === 404 ? null : { erro: r.status ? 'servidor' : 'sem_internet' };
}
// busca presentes novos no servidor (botão "Buscar minhas compras")
let lastSync = 0;
async function sync() {
  if (!can()) return view();
  load();
  if (Date.now() - lastSync < 10000) return { ...view(), novos: 0, cedo: true }; // evita clique repetido
  lastSync = Date.now();
  const n0 = INV.gifts.length; const c = await conta();
  const erro = c && c.erro ? (c.erro === 'sem_internet' ? 'Sem conexão com o servidor. Confira a internet.' : 'O servidor não respondeu. Tente de novo.') : '';
  return { ...view(), novos: Math.max(0, INV.gifts.length - n0), erro };
}
// pieces = as peças dos kits/caixas que vieram no presente (quem sabe o catálogo é o entalho)
function openGift(id, pieces) {
  load(); const i = INV.gifts.findIndex((g) => g.id === id); if (i < 0) return { ok: false };
  const g = INV.gifts.splice(i, 1)[0];
  for (const x of [...g.itens, ...(Array.isArray(pieces) ? pieces.map(String) : [])]) if (!INV.owned.includes(x)) INV.owned.push(x);
  INV.opened = [...(INV.opened || []), g.id].slice(-200);
  save(); tell(); return { ok: true, itens: g.itens };
}
function equip(slot, id) {
  load(); slot = String(slot || '');
  if (id) { if (!INV.owned.includes(String(id))) return view(); INV.equip[slot] = String(id); } else delete INV.equip[slot];
  save(); tell(); return view();
}
function equipMany(map) { load(); for (const [s, id] of Object.entries(map || {})) if (INV.owned.includes(String(id))) INV.equip[s] = String(id); save(); tell(); return view(); }
// presente de teste (só o dono): para ver o "Você ganhou!" antes da loja estar no ar
function testGift(itens) {
  if (!can()) return { ok: false };
  load(); const g = { id: 'teste-' + Date.now(), at: Date.now(), itens: (itens && itens.length ? itens : ['t_bred', 'cartola']).map(String), cor: '' };
  INV.gifts.push(g); save(); tell({ arrived: 1 }); return { ok: true };
}

// trocar tudo que o Furana veste de uma vez (o provador da loja manda o look inteiro); só vale item que a pessoa tem
function setEquip(map) {
  load(); const eq = {};
  for (const [s, id] of Object.entries(map || {})) if (/^[a-z]{2,12}$/.test(s) && INV.owned.includes(String(id))) eq[s] = String(id);
  INV.equip = eq; save(); tell(); return view();
}
// presente que chegou da loja local (mesmo formato do que viria do servidor)
const okId = (x) => typeof x === 'string' && /^[a-z0-9_]{1,40}$/i.test(x);
function addGift(g) {
  load();
  const itens = (Array.isArray(g && g.itens) ? g.itens : []).map(String).filter(okId).slice(0, 40);
  if (!itens.length) return { ok: false, erro: 'presente vazio' };
  const id = 'loja-' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
  const cor = /^#[0-9a-f]{3,8}$/i.test(String(g.cor || '')) ? String(g.cor) : '';
  INV.gifts.push({ id, at: Date.now(), itens, cor }); save(); tell({ arrived: 1 });
  return { ok: true, id };
}

/* ---------- ponte local: o Furana serve a loja em 127.0.0.1 e recebe as compras ---------- */
// Segurança: só escuta no 127.0.0.1; confere o Host (contra DNS rebinding); a API exige o token secreto no
// cabeçalho x-kobi + JSON (outro site não consegue mandar esse cabeçalho sem a liberação de CORS, que não damos).
let httpSrv = null, porta = 0;
const tok = () => { load(); if (!INV.tok) { INV.tok = crypto.randomBytes(18).toString('hex'); save(); } return INV.tok; };
const lojaUrl = () => `http://127.0.0.1:${porta}/?t=${tok()}`;
const ARQ = { '/': ['src/loja/index.html', 'text/html; charset=utf-8'], '/index.html': ['src/loja/index.html', 'text/html; charset=utf-8'], '/kobi.js': ['src/kobi.js', 'text/javascript; charset=utf-8'], '/itens.js': ['src/loja-itens.js', 'text/javascript; charset=utf-8'] };
function ponte() {
  if (httpSrv) return Promise.resolve(porta);
  return new Promise((ok) => {
    const s = http.createServer((req, res) => {
      const host = String(req.headers.host || '');
      if (host !== `127.0.0.1:${porta}` && host !== `localhost:${porta}`) { res.writeHead(403); return res.end(); }
      const u = new URL(req.url, 'http://127.0.0.1'); const p = u.pathname;
      const head = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
      const json = (code, obj) => { res.writeHead(code, { ...head, 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };
      if (p.startsWith('/api/')) {
        if (req.headers['x-kobi'] !== tok()) return json(401, { ok: false, erro: 'token' });
        if (!can()) return json(403, { ok: false, erro: 'licença' });
        // srv = saldo/presentes da loja no servidor (Cakto); null = servidor ainda sem loja → página fica no modo teste
        if (req.method === 'GET' && p === '/api/inv') { conta().then((c) => { load(); json(200, { ...view(), email: email(), srv: c }); }); return; }
        if (req.method !== 'POST' || !String(req.headers['content-type'] || '').startsWith('application/json')) return json(405, { ok: false });
        let b = ''; req.on('data', (d) => { b += d; if (b.length > 20000) req.destroy(); });
        req.on('end', () => {
          let j = null; try { j = JSON.parse(b || '{}'); } catch { return json(400, { ok: false }); }
          // compra de verdade: o servidor confere saldo e preço, desconta e devolve os presentes (que já entram aqui)
          if (p === '/api/comprar') return srv('/loja/comprar', { itens: (Array.isArray(j.itens) ? j.itens : []).map(String).filter(okId).slice(0, 40) }).then((r) => { if (r.j && r.j.ok) mergeGifts(r.j.gifts); json(200, r.j || { error: r.status ? 'servidor' : 'sem_internet' }); });
          if (p === '/api/presente') return json(SRV ? 403 : 200, SRV ? { ok: false, erro: 'servidor' } : addGift(j)); // modo teste (servidor ainda sem loja)
          if (p === '/api/vestir') return json(200, { ...setEquip(j.equip), ok: true });
          if (p === '/api/abrir') return json(200, openGift(String(j.id || ''), (Array.isArray(j.pieces) ? j.pieces : []).map(String).filter(okId).slice(0, 80)));
          return json(404, { ok: false });
        });
        return;
      }
      const a = req.method === 'GET' && ARQ[p];
      if (!a) { res.writeHead(404, head); return res.end('404'); }
      fs.readFile(path.join(__dirname, a[0]), (e, d) => { if (e) { res.writeHead(404, head); return res.end('404'); } res.writeHead(200, { ...head, 'Content-Type': a[1] }); res.end(d); });
    });
    const go = (pt) => s.listen(pt, '127.0.0.1');
    s.on('listening', () => { httpSrv = s; porta = s.address().port; ok(porta); });
    s.on('error', (e) => { if (e && e.code === 'EADDRINUSE' && !porta) { porta = -1; go(0); } else ok(0); }); // porta ocupada: pega outra
    go(PORTA);
  });
}

function init(c) {
  ctx = c; load();
  ipcMain.handle('inv:get', () => { load(); return view(); });
  ipcMain.handle('inv:sync', () => sync());
  ipcMain.handle('inv:open', (e, id, pieces) => openGift(String(id), pieces));
  ipcMain.handle('inv:equip', (e, slot, id) => equip(slot, id));
  ipcMain.handle('inv:equipMany', (e, map) => equipMany(map));
  ipcMain.handle('inv:test', (e, itens) => testGift(itens));
  ipcMain.handle('inv:loja', async () => { if (!can()) return false; const pt = await ponte(); if (!pt) return false; shell.openExternal(lojaUrl()); return true; });
  // a ponte sobe junto com o app (só para quem pode ver a loja), assim a página aberta no navegador continua funcionando
  setTimeout(() => { if (can()) ponte(); }, 4000);
  // não busca sozinho no servidor: só quando a pessoa toca em "Buscar minhas compras" no Inventário (poupa o servidor)
}

module.exports = { init, sync, openGift, equip, testGift, can, addGift, setEquip, ponte, lojaUrl };
