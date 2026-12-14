// Integrações (conectores) do Furana: Webhooks (Zapier, Make, IFTTT, n8n), Todoist, Home Assistant, Smart Life (Tuya) e Telegram.
// As chaves ficam só neste PC (data.json do usuário). Nada passa por servidor do Furana.
let C = null;
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
const cfg = () => ((C && C.getState().settings.integr) || {});
const T = (ms) => AbortSignal.timeout(ms || 12000);

async function http(url, opts = {}) {
  const r = await fetch(url, { ...opts, signal: T(opts.timeout) });
  const txt = await r.text(); let body = txt; try { body = txt ? JSON.parse(txt) : null; } catch { /* texto */ }
  if (!r.ok) { const e = new Error(`HTTP ${r.status}${typeof body === 'object' && body && (body.message || body.description || body.error) ? ': ' + (body.message || body.description || body.error) : ''}`); e.status = r.status; throw e; }
  return body;
}
const okUrl = (u) => /^https?:\/\//i.test(String(u || '').trim());

/* ---------- Webhooks ---------- */
function findHook(nome) {
  const L = (cfg().webhooks || []).filter((h) => h && okUrl(h.url)); if (!L.length) return null;
  if (!nome) return L.length === 1 ? L[0] : null;
  const k = norm(nome); return L.find((h) => norm(h.name) === k) || L.find((h) => norm(h.name).includes(k) || k.includes(norm(h.name))) || null;
}
async function fireHook(h, texto) {
  const body = { evento: h.name, texto: texto || '', origem: 'Furana', quando: new Date().toISOString() };
  await http(h.url.trim(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return `Pronto! Disparei "${h.name}" ⚡`;
}

/* ---------- Todoist ---------- */
// A API nova (v1) substituiu a REST v2; tentamos a nova e caímos na antiga se precisar.
async function todo(path, opts = {}) {
  const tok = (cfg().todoist || {}).token; if (!tok) throw new Error('sem token');
  const h = { Authorization: 'Bearer ' + tok.trim(), 'Content-Type': 'application/json' };
  try { return await http('https://api.todoist.com/api/v1/' + path, { ...opts, headers: h }); }
  catch (e) { if (e.status === 401 || e.status === 403) throw e; return await http('https://api.todoist.com/rest/v2/' + path, { ...opts, headers: h }); }
}
const asList = (x) => (Array.isArray(x) ? x : x && Array.isArray(x.results) ? x.results : []);

/* ---------- Home Assistant ---------- */
function haBase() { const h = cfg().ha || {}; return { url: String(h.url || '').trim().replace(/\/+$/, ''), token: String(h.token || '').trim() }; }
async function ha(path, opts = {}) {
  const { url, token } = haBase(); if (!url || !token) throw new Error('sem configuração');
  return http(url + '/api/' + path, { ...opts, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' } });
}
const HA_DOMAINS = ['light', 'switch', 'fan', 'cover', 'climate', 'media_player', 'scene', 'script', 'lock', 'input_boolean', 'vacuum', 'automation'];
function haMatch(states, nome) {
  const k = norm(nome).replace(/^(a|o|as|os) /, '');
  const L = states.filter((s) => HA_DOMAINS.includes(s.entity_id.split('.')[0]));
  const nm = (s) => norm((s.attributes && s.attributes.friendly_name) || s.entity_id.split('.')[1].replace(/_/g, ' '));
  return L.find((s) => nm(s) === k) || L.find((s) => nm(s).includes(k)) || L.find((s) => k.split(' ').filter((w) => w.length > 2).every((w) => nm(s).includes(w))) || null;
}

/* ---------- Smart Life / Tuya (lâmpadas e tomadas Wi-Fi) ----------
   Mesmo login do Home Assistant oficial (tuya-device-sharing-sdk, licença MIT): o usuário pega o "Código do usuário"
   no app Smart Life, o Furana mostra um QR, o app escaneia e libera. Sem conta de desenvolvedor.
   Toda chamada depois do login vai criptografada (AES-GCM) e assinada (HMAC), igual ao SDK. */
const crypto = require('crypto');
const SL_CLIENT = 'HA_3y9q4ak7g4ephrvke', SL_SCHEMA = 'haauthorize', SL_GW = 'https://apigw.iotbing.com';
const sl = () => cfg().smartlife || {};
const slOn = () => !!(sl().refreshToken && sl().endpoint);
const slSave = (patch) => C.apply('settings', { integr: { smartlife: { ...sl(), ...patch } } });
let slPending = null; // login esperando o QR ser escaneado: { userCode, qr }
let slCache = { at: 0, list: [] };
const SL_AB = 'ABCDEFGHJKMNPQRSTWXYZabcdefhijkmnprstwxyz2345678';
function slEnc(txt, secret) {
  let n = ''; for (let i = 0; i < 12; i++) n += SL_AB[crypto.randomInt(SL_AB.length)];
  const c = crypto.createCipheriv('aes-128-gcm', Buffer.from(secret, 'utf8'), Buffer.from(n, 'utf8'));
  const ct = Buffer.concat([c.update(txt, 'utf8'), c.final(), c.getAuthTag()]);
  return Buffer.from(n, 'utf8').toString('base64') + ct.toString('base64');
}
function slDec(b64, secret) {
  const b = Buffer.from(String(b64 || ''), 'base64'); if (b.length < 29) return String(b64 || '');
  const d = crypto.createDecipheriv('aes-128-gcm', Buffer.from(secret, 'utf8'), b.subarray(0, 12)); d.setAuthTag(b.subarray(b.length - 16));
  return Buffer.concat([d.update(b.subarray(12, b.length - 16)), d.final()]).toString('utf8');
}
async function slReq(method, path, params, body, noRefresh) {
  if (!noRefresh) await slRefresh();
  const s = sl(); const rid = crypto.randomUUID();
  const hashKey = crypto.createHash('md5').update(rid + (s.refreshToken || '')).digest('hex');
  const secret = crypto.createHmac('sha256', rid).update(hashKey).digest('hex').slice(0, 16);
  let url = String(s.endpoint || '').replace(/\/+$/, '') + path, qEnc = '', bEnc = '';
  if (params && Object.keys(params).length) { qEnc = slEnc(JSON.stringify(params), secret); url += '?encdata=' + encodeURIComponent(qEnc); }
  if (body && Object.keys(body).length) bEnc = slEnc(JSON.stringify(body), secret);
  const h = { 'X-appKey': SL_CLIENT, 'X-requestId': rid, 'X-sid': '', 'X-time': String(Date.now()) }; if (s.accessToken) h['X-token'] = s.accessToken;
  const signStr = ['X-appKey', 'X-requestId', 'X-sid', 'X-time', 'X-token'].filter((k) => h[k]).map((k) => k + '=' + h[k]).join('||') + qEnc + bEnc;
  h['X-sign'] = crypto.createHmac('sha256', hashKey).update(signStr).digest('hex');
  if (bEnc) h['Content-Type'] = 'application/json';
  const j = await http(url, { method, headers: h, body: bEnc ? JSON.stringify({ encdata: bEnc }) : undefined });
  if (!j || !j.success) { const e = new Error((j && j.msg) || 'a Smart Life recusou'); e.code = j && j.code; throw e; }
  let res = slDec(j.result, secret); try { res = JSON.parse(res); } catch { /* texto */ }
  return { ...j, result: res };
}
let slRefreshing = null;
async function slRefresh() {
  const s = sl(); if (!s.refreshToken || (s.expireAt || 0) - 60000 > Date.now()) return;
  if (slRefreshing) return slRefreshing;
  slRefreshing = (async () => {
    try { const j = await slReq('GET', '/v1.0/m/token/' + s.refreshToken, null, null, true); const r = j.result || {}; if (r.accessToken) slSave({ accessToken: r.accessToken, refreshToken: r.refreshToken, uid: r.uid, expireAt: Number(j.t || Date.now()) + Number(r.expireTime || 0) * 1000 }); }
    catch { /* continua com o token que tem */ } finally { slRefreshing = null; }
  })();
  return slRefreshing;
}
// qual "botão" liga/desliga o aparelho (lâmpada: switch_led; tomada/interruptor: switch_1, switch…)
const SL_SW = ['switch_led', 'switch_1', 'switch', 'switch_2', 'switch_3', 'switch_led_1'];
const SL_KIND = (cat) => ({ dj: 'luz', dd: 'fita de led', xdd: 'luz de teto', fwd: 'luz', dc: 'cordão de luz', tgq: 'dimmer', tgkg: 'dimmer', kg: 'interruptor', cz: 'tomada', pc: 'filtro de linha', fs: 'ventilador', cl: 'cortina', kt: 'ar-condicionado' }[cat] || 'aparelho');
const SL_LIGHT = new Set(['dj', 'dd', 'xdd', 'fwd', 'dc', 'tgq', 'tgkg', 'fsd', 'gyd']);
async function slDevices(fresh) {
  if (!fresh && Date.now() - slCache.at < 60000 && slCache.list.length) return slCache.list;
  const homes = (await slReq('GET', '/v1.0/m/life/users/homes')).result || [];
  const out = [];
  for (const hm of homes) {
    const L = (await slReq('GET', '/v1.0/m/life/ha/home/devices', { homeId: String(hm.ownerId) })).result || [];
    for (const d of L) {
      const st = {}; for (const x of d.status || []) if (x && 'code' in x) st[x.code] = x.value;
      const sw = SL_SW.find((c) => typeof st[c] === 'boolean') || '';
      out.push({ id: d.id, name: String(d.name || 'Aparelho'), cat: d.category || '', online: d.online !== false, sw, on: sw ? !!st[sw] : null, light: SL_LIGHT.has(d.category) || sw === 'switch_led' });
    }
  }
  slCache = { at: Date.now(), list: out };
  slSave({ devices: out.map((d) => ({ id: d.id, name: d.name, cat: d.cat, light: d.light, sw: d.sw })), lastSync: Date.now() });
  return out;
}
// "a luz", "luz do quarto", "abajur", "todas as luzes": acha sem precisar do nome exato
function slPick(devs, nome) {
  const L = devs.filter((d) => d.sw); const k = norm(nome).replace(/^(a|o|as|os|minha|meu) /, '').trim();
  const nm = (d) => norm(d.name);
  if (/^(todas|todos|tudo)\b|\b(luzes|lampadas)\b/.test(k)) { const lights = L.filter((d) => d.light); return { all: lights.length ? lights : L }; }
  const generic = !k || /^(luz|lampada|lamp|abajur|luminaria|led)$/.test(k);
  const hit = generic ? L.find((d) => nm(d) === k) : L.find((d) => nm(d) === k) || L.find((d) => k && nm(d).includes(k)) || L.find((d) => k && k.includes(nm(d))) || L.find((d) => { const w = k.split(' ').filter((x) => x.length > 2 && !/^(luz|lampada|da|do|de)$/.test(x)); return w.length && w.every((x) => nm(d).includes(x)); });
  if (hit) return { one: hit };
  if (generic) {
    const lights = L.filter((d) => d.light); const pool = lights.length ? lights : L;
    if (pool.length === 1) return { one: pool[0] };
    const main = pool.find((d) => d.id === sl().main); if (main) return { one: main };
    return { ask: pool };
  }
  return { none: L };
}
async function slSet(d, on) { await slReq('POST', `/v1.1/m/thing/${d.id}/commands`, null, { commands: [{ code: d.sw, value: on }] }); d.on = on; }
async function slCmd(acao, dispositivo) {
  const ac = norm(acao); const devs = await slDevices();
  if (ac.startsWith('list')) { const L = devs.filter((d) => d.sw); return L.length ? 'Seus aparelhos da Smart Life:\n' + L.map((d) => `- ${d.name} (${SL_KIND(d.cat)}): ${!d.online ? 'sem conexão' : d.on ? 'ligado' : 'desligado'}`).join('\n') : 'Não achei lâmpadas nem tomadas na sua conta Smart Life.'; }
  const p = slPick(devs, dispositivo || '');
  if (p.ask) return `Você tem ${p.ask.length} luzes: ${p.ask.map((d) => d.name).join(', ')}. Qual delas? (Dá para escolher a principal em Configurações → Integrações.)`;
  if (p.none) return null; // não é da Smart Life: deixa o Home Assistant tentar
  const targets = p.all || [p.one];
  const want = ac.startsWith('est') || ac.startsWith('como') ? null : ac.startsWith('deslig') || ac.startsWith('apag') ? false : ac.startsWith('altern') || ac.startsWith('troc') ? 'toggle' : true;
  if (want === null) return targets.map((d) => `${d.name} está ${!d.online ? 'sem conexão' : d.on ? 'ligada' : 'desligada'}.`).join(' ');
  const off = targets.filter((d) => !d.online);
  for (const d of targets.filter((x) => x.online)) await slSet(d, want === 'toggle' ? !d.on : want);
  const verb = want === false ? 'Apaguei' : want === 'toggle' ? 'Alternei' : 'Acendi';
  const names = targets.filter((x) => x.online).map((d) => d.name);
  return (names.length ? `${verb} ${p.all ? 'as luzes' : names[0]} 💡` : '') + (off.length ? ` ${off.map((d) => d.name).join(', ')} está sem conexão (confira se está na tomada e no Wi-Fi).` : '');
}

/* ---------- Telegram ---------- */
async function tg(method, body) {
  const t = (cfg().telegram || {}).token; if (!t) throw new Error('sem token');
  const j = await http(`https://api.telegram.org/bot${t.trim()}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  if (!j || !j.ok) throw new Error((j && j.description) || 'Telegram recusou'); return j.result;
}

/* ---------- ferramentas para a IA ---------- */
const TOOLS = [
  ['disparar_integracao', 'Dispara uma integração (webhook) que o usuário criou em Integrações, pelo nome (ex.: "planilha de gastos", "luz da sala", "avisar equipe"). texto = informação para mandar junto (opcional). Funciona com Zapier, Make, IFTTT, n8n e Home Assistant.', { nome: 'string', texto: 'string' }, 'integrations'],
  ['todoist', 'Todoist (lista de tarefas do usuário na nuvem): acao=adicionar (texto, quando em linguagem natural como "amanhã 15h") ou acao=listar (tarefas de hoje e atrasadas).', { acao: 'string', texto: 'string', quando: 'string' }, 'integrations'],
  ['casa_inteligente', 'Controla a casa (lâmpadas e tomadas da Smart Life/Tuya e o Home Assistant): acao=ligar, desligar, alternar ou estado; dispositivo = nome do aparelho/cena (ex.: luz, luz da sala, abajur, todas as luzes, ventilador, cena cinema). "acende/apaga a luz" sem nome também funciona. acao=listar mostra os aparelhos.', { acao: 'string', dispositivo: 'string' }, 'integrations'],
  ['telegram', 'Manda uma mensagem para o PRÓPRIO usuário no Telegram (o bot dele), ex.: "me manda no telegram a lista de compras". mensagem = o texto.', { mensagem: 'string' }, 'integrations'],
  ['integracoes', 'Lista as integrações conectadas no Furana.', {}, 'integrations'],
];

async function run(name, a) {
  a = a || {}; const I = cfg();
  switch (name) {
    case 'integracoes': {
      const L = [];
      if ((I.webhooks || []).length) L.push('Webhooks: ' + I.webhooks.map((h) => h.name).join(', '));
      if (I.todoist && I.todoist.token) L.push('Todoist');
      if (I.ha && I.ha.url && I.ha.token) L.push('Home Assistant');
      if (slOn()) L.push('Smart Life');
      if (I.telegram && I.telegram.token && I.telegram.chatId) L.push('Telegram');
      return L.length ? 'Integrações conectadas: ' + L.join(' · ') : 'Nenhuma integração conectada ainda. Abra Configurações → Integrações.';
    }
    case 'disparar_integracao': {
      const all = (I.webhooks || []).filter((h) => okUrl(h.url)); if (!all.length) return 'Você ainda não criou nenhum webhook. Abra Configurações → Integrações → Webhooks.';
      const h = findHook(a.nome); if (!h) return `Não achei a integração "${a.nome || ''}". Tenho: ${all.map((x) => x.name).join(', ')}.`;
      try { return await fireHook(h, a.texto); } catch (e) { return `Não consegui disparar "${h.name}": ${e.message}`; }
    }
    case 'todoist': {
      if (!(I.todoist && I.todoist.token)) return 'O Todoist não está conectado. Abra Configurações → Integrações e cole o seu token do Todoist.';
      const ac = norm(a.acao);
      try {
        if (ac.startsWith('list') || ac.startsWith('ver') || !a.texto) {
          let L; try { L = asList(await todo('tasks/filter?query=' + encodeURIComponent('today | overdue'))); } catch { L = asList(await todo('tasks?filter=' + encodeURIComponent('today | overdue'))); }
          return L.length ? 'No Todoist (hoje e atrasadas):\n' + L.slice(0, 12).map((t) => `- ${t.content}${t.due && t.due.string ? ' (' + t.due.string + ')' : ''}`).join('\n') : 'Nada para hoje no Todoist 🎉';
        }
        const body = { content: String(a.texto).slice(0, 500) }; if (a.quando) { body.due_string = String(a.quando); body.due_lang = 'pt'; }
        const t = await todo('tasks', { method: 'POST', body: JSON.stringify(body) });
        return `Adicionei no Todoist: "${(t && t.content) || a.texto}"${t && t.due && t.due.string ? ' — ' + t.due.string : ''} ✅`;
      } catch (e) { return e.status === 401 || e.status === 403 ? 'O Todoist recusou o token. Confira em Configurações → Integrações.' : 'Não consegui falar com o Todoist: ' + e.message; }
    }
    case 'casa_inteligente': {
      // Smart Life primeiro (lâmpadas/tomadas Wi-Fi); se o aparelho não for de lá, tenta o Home Assistant
      if (slOn()) {
        try { const r = await slCmd(a.acao, a.dispositivo); if (r) return r; }
        catch (e) { if (!haBase().token) return /token|sess|login|expir|1010|401/i.test(String(e.message) + ' ' + e.code) ? 'A conexão com a Smart Life expirou. Conecte de novo em Configurações → Integrações (é só escanear o QR).' : 'Não consegui falar com a Smart Life agora: ' + e.message; }
      }
      const { url, token } = haBase(); if (!url || !token) return slOn() ? `Não achei "${a.dispositivo || ''}" na sua Smart Life. Diga "lista meus aparelhos" para ver os nomes.` : 'Nenhuma casa inteligente conectada. Abra Configurações → Integrações → Smart Life e escaneie o QR.';
      try {
        const states = await ha('states'); const ac = norm(a.acao);
        if (ac.startsWith('list')) { const L = states.filter((s) => ['light', 'switch', 'fan', 'scene', 'cover', 'climate'].includes(s.entity_id.split('.')[0])).slice(0, 25); return L.length ? 'Aparelhos:\n' + L.map((s) => `- ${(s.attributes && s.attributes.friendly_name) || s.entity_id}: ${s.state}`).join('\n') : 'Não achei aparelhos no Home Assistant.'; }
        const ent = haMatch(states, a.dispositivo || ''); if (!ent) return `Não achei "${a.dispositivo}" no Home Assistant. Diga "lista meus aparelhos" para ver os nomes.`;
        const nm = (ent.attributes && ent.attributes.friendly_name) || ent.entity_id; const dom = ent.entity_id.split('.')[0];
        if (ac.startsWith('est') || ac.startsWith('como')) return `${nm} está ${ent.state === 'on' ? 'ligado' : ent.state === 'off' ? 'desligado' : ent.state}.`;
        let svc = ac.startsWith('deslig') || ac.startsWith('apag') ? 'turn_off' : ac.startsWith('altern') || ac.startsWith('troc') ? 'toggle' : 'turn_on';
        let domain = 'homeassistant';
        if (dom === 'scene' || dom === 'script') { domain = dom; svc = 'turn_on'; }
        if (dom === 'cover') { domain = 'cover'; svc = svc === 'turn_off' ? 'close_cover' : svc === 'toggle' ? 'toggle' : 'open_cover'; }
        if (dom === 'lock') { domain = 'lock'; svc = svc === 'turn_off' ? 'unlock' : 'lock'; }
        await ha(`services/${domain}/${svc}`, { method: 'POST', body: JSON.stringify({ entity_id: ent.entity_id }) });
        const said = { turn_on: 'Liguei', turn_off: 'Desliguei', toggle: 'Alternei', open_cover: 'Abri', close_cover: 'Fechei', lock: 'Tranquei', unlock: 'Destranquei' }[svc] || 'Feito:';
        return `${said} ${nm} 🏠`;
      } catch (e) { return e.status === 401 ? 'O Home Assistant recusou o token. Confira em Configurações → Integrações.' : 'Não consegui falar com o Home Assistant: ' + e.message; }
    }
    case 'telegram': {
      const t = I.telegram || {}; if (!t.token || !t.chatId) return 'O Telegram não está conectado. Abra Configurações → Integrações → Telegram.';
      const msg = String(a.mensagem || '').trim(); if (!msg) return 'O que eu mando no Telegram?';
      try { await tg('sendMessage', { chat_id: t.chatId, text: msg.slice(0, 4000) }); return 'Mandei no seu Telegram 📨'; } catch (e) { return 'Não consegui mandar no Telegram: ' + e.message; }
    }
  }
  return null;
}

/* ---------- testes do painel (botão "Testar") ---------- */
async function test(kind, arg) {
  const I = cfg();
  try {
    if (kind === 'webhook') { const h = (I.webhooks || [])[Number(arg)]; if (!h || !okUrl(h.url)) return { ok: false, error: 'Cole um endereço que começa com https://' }; await fireHook(h, 'Teste do Furana'); return { ok: true, msg: `Webhook "${h.name}" respondeu ✅` }; }
    if (kind === 'todoist') { const L = await (async () => { try { return asList(await todo('projects')); } catch (e) { throw e; } })(); return { ok: true, msg: `Todoist conectado ✅ (${L.length} projeto(s))` }; }
    // Smart Life: 1) código do usuário → QR  2) o painel pergunta a cada 2 s se já escaneou  3) lista os aparelhos
    if (kind === 'slqr') {
      const code = String(arg || '').trim(); if (!code) return { ok: false, error: 'Cole o Código do usuário do app Smart Life.' };
      const j = await http(`${SL_GW}/v1.0/m/life/home-assistant/qrcode/tokens?clientid=${SL_CLIENT}&usercode=${encodeURIComponent(code)}&schema=${SL_SCHEMA}`, { method: 'POST' });
      if (!j || !j.success || !j.result || !j.result.qrcode) return { ok: false, error: 'A Smart Life não aceitou esse código. Confira se copiou o Código do usuário certinho.' + (j && j.msg ? ' (' + j.msg + ')' : '') };
      slPending = { userCode: code, qr: j.result.qrcode };
      return { ok: true, qr: await require('qrcode').toDataURL('tuyaSmart--qrLogin?token=' + j.result.qrcode, { margin: 1, width: 300, color: { dark: '#0b0b10', light: '#ffffff' } }) };
    }
    if (kind === 'slpoll') {
      if (!slPending) return { ok: false, error: 'Gere o QR de novo.' };
      const j = await http(`${SL_GW}/v1.0/m/life/home-assistant/qrcode/tokens/${slPending.qr}?clientid=${SL_CLIENT}&usercode=${encodeURIComponent(slPending.userCode)}`).catch(() => null);
      if (!j || !j.success || !j.result || !j.result.access_token) return { ok: false, wait: true };
      const r = j.result;
      slSave({ userCode: slPending.userCode, endpoint: r.endpoint, uid: r.uid, terminalId: r.terminal_id, user: r.username || '', accessToken: r.access_token, refreshToken: r.refresh_token, expireAt: Number(j.t || Date.now()) + Number(r.expire_time || 0) * 1000 });
      slPending = null;
      const L = (await slDevices(true)).filter((d) => d.sw);
      return { ok: true, msg: `Smart Life conectada ✅ ${L.length} aparelho(s): ${L.map((d) => d.name).join(', ') || 'nenhum ainda'}` };
    }
    if (kind === 'sltest') { const L = (await slDevices(true)).filter((d) => d.sw); return { ok: true, msg: `Smart Life ✅ ${L.length} aparelho(s): ${L.map((d) => d.name + (d.online ? '' : ' (sem conexão)')).join(', ')}` }; }
    if (kind === 'sltoggle') { const d = (await slDevices()).find((x) => x.id === arg); if (!d) return { ok: false, error: 'Aparelho não encontrado' }; await slSet(d, !d.on); return { ok: true, msg: `${d.name}: ${d.on ? 'acesa 💡' : 'apagada'}` }; }
    if (kind === 'ha') { const j = await ha(''); const st = await ha('states'); return { ok: true, msg: `${(j && j.message) || 'Home Assistant'} ✅ · ${st.filter((s) => HA_DOMAINS.includes(s.entity_id.split('.')[0])).length} aparelho(s)` }; }
    if (kind === 'telegram') {
      const me = await tg('getMe'); let chatId = (I.telegram || {}).chatId;
      if (!chatId) {
        const ups = await tg('getUpdates', { limit: 20 }); const last = (ups || []).reverse().find((u) => u.message && u.message.chat);
        if (!last) return { ok: false, error: `Abra o Telegram, procure @${me.username}, toque em Começar/Start e mande "oi". Depois toque em Testar de novo.` };
        chatId = String(last.message.chat.id); C.apply('settings', { integr: { telegram: { ...(I.telegram || {}), chatId } } });
      }
      await tg('sendMessage', { chat_id: chatId, text: '✅ O Furana está conectado ao seu Telegram!' });
      return { ok: true, msg: `Telegram conectado ✅ (bot @${me.username})` };
    }
  } catch (e) {
    const auth = e.status === 401 || e.status === 403 || /unauthorized|not found/i.test(e.message);
    return { ok: false, error: auth ? 'A chave/token foi recusada. Confira se copiou inteira.' : 'Não consegui conectar: ' + e.message };
  }
  return { ok: false, error: 'Integração desconhecida' };
}

// modo sem IA: frases diretas
function simple(t, raw) {
  const tg2 = t.match(/^(me )?(manda|envia)( isso)? (no|pro|para o|pelo) telegram:? (.+)$/); if (tg2) return ['telegram', { mensagem: raw.replace(/^.*?telegram:?\s*/i, '') }];
  const td = t.match(/^(adiciona|coloca|poe|bota) no todoist:? (.+)$/); if (td) return ['todoist', { acao: 'adicionar', texto: raw.replace(/^.*?todoist:?\s*/i, '') }];
  if (/^(minhas tarefas|o que tem) no todoist/.test(t)) return ['todoist', { acao: 'listar' }];
  const d = t.match(/^(dispara|disparar|aciona|ativa) (a )?(integracao|webhook) (.+)$/); if (d) return ['disparar_integracao', { nome: d[4] }];
  const h = t.match(/^(liga|desliga|acende|apaga) (a |o |as |os )?(.+)$/); if (h && ((cfg().ha || {}).token || slOn()) && !/\b(pc|computador|musica|tela|monitor|timer|alarme|wifi|bluetooth|spotify|youtube|som|volume|microfone|camera|vpn|modo)\b/.test(h[3])) return ['casa_inteligente', { acao: /^(desliga|apaga)/.test(h[1]) ? 'desligar' : 'ligar', dispositivo: h[3] }];
  return null;
}

module.exports = { init: (ctx) => { C = ctx; }, TOOLS, run, test, simple };
