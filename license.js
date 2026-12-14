// Licença do Kobi: chave assinada (Ed25519). O app só confere a assinatura com a chave pública;
// a chave privada fica fora do projeto (%USERPROFILE%\.kobi\license-private.pem) e só ela gera chaves novas.
const crypto = require('crypto');

// Build de código aberto: a validação de conta fica desligada. Tudo que roda no próprio
// computador abre direto; só os recursos que dependem do servidor do Furana (voz na nuvem,
// suporte pelo app, loja) continuam precisando de uma conta real — e só funcionam com o
// back-end original configurado abaixo. Troque para false para voltar ao modo licenciado.
const OPEN_BUILD = true;

const PUBLIC_KEY = 'MCowBQYDK2VwAyEAFQKL5so0nswcTyQxruKIrrkdAtTXTII90Orm+kywouM=';
const CHECKOUT = 'https://pay.cakto.com.br/3wiymiu_1331867'; // assinatura mensal R$ 68,90 (desde 16/11/2026 só vende o mensal)
const AB = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // base32 sem I, L, O, U (não confunde ao digitar)

function b32enc(buf) {
  let bits = 0, val = 0, out = '';
  for (const b of buf) { val = (val << 8) | b; bits += 8; while (bits >= 5) { out += AB[(val >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += AB[(val << (5 - bits)) & 31];
  return out;
}
function b32dec(str) {
  const s = String(str || '').toUpperCase().replace(/^KOBI/, '').replace(/[^0-9A-Z]/g, '').replace(/[IL]/g, '1').replace(/O/g, '0');
  let bits = 0, val = 0; const out = [];
  for (const ch of s) { const i = AB.indexOf(ch); if (i < 0) return null; val = ((val << 5) | i) & 0xffff; bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  return Buffer.from(out);
}
const pretty = (raw) => 'KOBI-' + raw.match(/.{1,6}/g).join('-');

// chave = 6 bytes de identificação + 64 bytes de assinatura
function verify(key) {
  try {
    const buf = b32dec(key); if (!buf || buf.length < 70) return null;
    const id = buf.subarray(0, 6), sig = buf.subarray(6, 70);
    const pub = crypto.createPublicKey({ key: Buffer.from(PUBLIC_KEY, 'base64'), format: 'der', type: 'spki' });
    if (!crypto.verify(null, Buffer.concat([Buffer.from('kobi1:'), id]), pub, sig)) return null;
    return { id: id.toString('hex') };
  } catch { return null; }
}
function sign(privatePem, idBuf) {
  const id = idBuf || crypto.randomBytes(6);
  const sig = crypto.sign(null, Buffer.concat([Buffer.from('kobi1:'), id]), crypto.createPrivateKey(privatePem));
  return pretty(b32enc(Buffer.concat([id, sig])));
}

// a licença salva vale? (quem já usava o Kobi antes da versão paga continua liberado)
// chave única que ia na página de download pública até a 3.5.3 (vazou): não vale mais; cada comprador ativa pelo e-mail
const LAUNCH_IDS = ['64322d0a1bf5'];
function licensed(settings) {
  if (OPEN_BUILD) return true;
  const l = settings && settings.license; if (!l) return false;
  if (l.revoked || l.expired) return false;
  // assinatura mensal sem conseguir conferir no servidor (sem internet): vale até 10 dias depois do vencimento salvo
  if (l.plano === 'mensal' && Number(l.ate) && Date.now() > Number(l.ate) + 10 * 86400000) return false;
  if (isLaunch(l)) return false;
  if (l.legacy) return false; // "usuário antigo" sem e-mail não vale mais: todo mundo ativa pelo e-mail da compra (assim reembolso corta de verdade)
  return !!(l.key && verify(l.key));
}
// a licença salva é a chave antiga compartilhada? (confere pelo id e também pela própria chave)
function isLaunch(l) {
  if (OPEN_BUILD) return false;
  if (!l) return false; if (l.id && LAUNCH_IDS.includes(l.id)) return true;
  const v = l.key && verify(l.key); return !!(v && LAUNCH_IDS.includes(v.id));
}

// servidor de licenças (server/worker.js): chave por comprador e cancelamento no reembolso
const API = 'https://kobi-licencas.hiagorzandonadi.workers.dev';
// Primeiro pela conexão do Windows (Chromium: usa o proxy e os certificados do sistema, então passa por antivírus
// que inspecionam HTTPS, proxies de empresa etc.); se falhar, tenta pelo Node. Só dá "sem internet" se os dois falharem.
function sysFetch(url, opts) {
  try { const { net, app } = require('electron'); if (net && typeof net.fetch === 'function' && app && app.isReady()) return net.fetch(url, opts); } catch { /* fora do Electron */ }
  return fetch(url, opts);
}
async function call1(f, p, opts) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 12000);
  try { const r = await f(API + p, { ...opts, signal: ctl.signal }); return { status: r.status, body: await r.json().catch(() => ({})) }; }
  finally { clearTimeout(t); }
}
async function call(p, opts) {
  try { return await call1(sysFetch, p, opts); }
  catch (e1) { try { return await call1(fetch, p, opts); } catch (e2) { const e = new Error('rede'); e.errs = [e1, e2]; throw e; } }
}
// Por que não conectou? Relógio do PC errado quebra o HTTPS e parece "sem internet".
// Confere a hora pelo cabeçalho Date do servidor por HTTP simples (não manda nenhum dado da pessoa).
async function offlineWhy(err) {
  const txt = (err && err.errs ? err.errs : [err]).map((x) => String(x && x.message) + ' ' + String(x && x.cause && (x.cause.code || x.cause.message))).join(' ');
  if (/CERT_DATE_INVALID|CERT_NOT_YET_VALID|CERT_HAS_EXPIRED/i.test(txt)) return 'relogio';
  try {
    const r = await fetch(API.replace(/^https:/, 'http:') + '/', { redirect: 'manual', signal: AbortSignal.timeout(6000) });
    const d = Date.parse(r.headers.get('date') || ''); if (d && Math.abs(Date.now() - d) > 10 * 60000) return 'relogio';
  } catch { /* sem resposta nem por HTTP: é internet mesmo (ou bloqueio) */ }
  return 'offline';
}
const SERVER_ON = !/__WORKERS_SUB__/.test(API);

// identificação deste computador (não muda ao reinstalar o Kobi). Só vai o hash, nunca o número real.
let devCache = null;
// Código deste PC. Antes: se o Windows demorasse mais de 5 s para responder (PC lento logo depois de atualizar/ligar),
// caía num código "reserva" diferente → o mesmo PC parecia outro, pedia ativação de novo e gastava uma 2ª vaga.
// Agora: tenta de novo com mais tempo e guarda o código bom num arquivo, que vale nas próximas vezes.
function deviceId() {
  if (devCache) return devCache;
  const os = require('os'), fs = require('fs'), path = require('path'); const { execSync } = require('child_process');
  let file = ''; try { file = path.join(require('electron').app.getPath('userData'), 'device-id'); } catch { /* fora do Electron */ }
  const hash = (raw) => crypto.createHash('sha256').update('kobi-dev:' + raw).digest('hex').slice(0, 32);
  const read = (ms) => {
    if (process.platform === 'win32') return (execSync('reg query "HKLM\\SOFTWARE\\Microsoft\\Cryptography" /v MachineGuid', { encoding: 'utf8', windowsHide: true, timeout: ms }).match(/MachineGuid\s+REG_SZ\s+(\S+)/) || [])[1] || '';
    if (process.platform === 'linux') return require('./linux').machineId();
    if (process.platform === 'darwin') return (execSync('ioreg -rd1 -c IOPlatformExpertDevice', { encoding: 'utf8', timeout: ms }).match(/"IOPlatformUUID" = "([^"]+)"/) || [])[1] || '';
    return fs.readFileSync('/etc/machine-id', 'utf8').trim();
  };
  let raw = '';
  for (const ms of [5000, 15000]) { try { const rd = read(ms); if (rd) { raw = rd; break; } } catch { /* tenta de novo com mais tempo */ } }
  if (raw) { devCache = hash(raw); try { if (file && (!fs.existsSync(file) || fs.readFileSync(file, 'utf8').trim() !== devCache)) fs.writeFileSync(file, devCache); } catch { /* */ } return devCache; }
  // não deu para ler agora: usa o código bom guardado da última vez (o mesmo PC continua sendo o mesmo PC)
  try { const saved = file && fs.readFileSync(file, 'utf8').trim(); if (/^[0-9a-f]{32}$/.test(saved)) { devCache = saved; return devCache; } } catch { /* */ }
  devCache = hash(os.hostname() + '|' + os.userInfo().username + '|' + os.cpus().length + '|' + (os.cpus()[0] || {}).model);
  return devCache;
}
const post = (p, b) => call(p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
const why = (r) => r.status === 429 ? 'wait' : ({ revoked: 'revoked', devices: 'devices', notfound: 'notfound' })[r.body.error] || 'notfound';

// e-mail da compra → { ok, key, id } | { ok:false, why:'notfound'|'revoked'|'devices'|'wait'|'offline' }
async function fromEmail(email) {
  if (OPEN_BUILD) return { ok: false, why: 'noserver' };
  if (!SERVER_ON) return { ok: false, why: 'noserver' };
  try {
    const r = await post('/activate', { email, device: deviceId() });
    if (r.body.key && verify(r.body.key)) return { ok: true, key: r.body.key, id: verify(r.body.key).id };
    // já está em todos os PCs que a compra permite: devolve o limite e os links para comprar mais acessos
    return { ok: false, why: why(r), ...(r.body.error === 'devices' ? { limite: r.body.limite || 2, extras: Array.isArray(r.body.extras) ? r.body.extras : [] } : {}) };
  } catch (e) { return { ok: false, why: await offlineWhy(e) }; }
}
// chave digitada: precisa existir no servidor e cabe em até 2 computadores
async function bindKey(id) {
  if (OPEN_BUILD) return { ok: true };
  if (!SERVER_ON) return { ok: true };
  try { const r = await post('/bind', { id, device: deviceId() }); return r.status === 200 ? { ok: true } : { ok: false, why: why(r) }; }
  catch (e) { return { ok: false, why: await offlineWhy(e) }; }
}
// true = cancelada (reembolso) ou chave usada num PC que não é dela; false = vale; null = sem internet (continua valendo)
async function isRevoked(id) {
  if (OPEN_BUILD) return null;
  if (!SERVER_ON) return null;
  try { const r = await call('/check?id=' + encodeURIComponent(id) + '&dev=' + deviceId()); return r.status === 200 ? !!(r.body.revoked || r.body.foreign) : null; } catch { return null; }
}

// conferência completa: cancelada, PC errado e a assinatura (plano, vencimento). null = sem internet / servidor fora
async function status(id) {
  if (OPEN_BUILD) return null;
  if (!SERVER_ON) return null;
  try { const r = await call('/check?id=' + encodeURIComponent(id) + '&dev=' + deviceId()); return r.status === 200 ? r.body : null; } catch { return null; }
}

module.exports = { status, verify, sign, licensed, fromEmail, bindKey, isRevoked, deviceId, CHECKOUT, SERVER_ON, LAUNCH_IDS, isLaunch, API, OPEN_BUILD };
