// Voz premium (Fish Audio). ETAPA 1 = teste local: a chave do Fish fica criptografada só neste PC (secrets.bin, "fish").
// Na etapa 2 o app deixa de falar com o Fish direto e passa a pedir o áudio ao servidor do Furana (a chave sai do app).
// Docs (lidas em 20/11/2026): POST https://api.fish.audio/v1/tts, header "model", resposta em pedaços (chunked).
const { app } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const FISH = process.env.KOBI_FISH_TEST_URL || 'https://api.fish.audio/v1/tts'; // a variável só existe nos testes (servidor falso local)
const MODEL = 's2.1-pro';
const MAX_WAIT = 7000; // passou disso sem áudio: desiste e o Furana fala com a voz padrão (era 4 s: caía na voz padrão à toa)
const GAP_WAIT = 15000; // pausa no MEIO do áudio (o servidor ainda gerando o resto): espera mais antes de cortar
const MAX_CHARS = 520; // perguntas agora têm resposta falada de 3 a 5 frases (antes 200 = só 1 frase + "o resto está na tela")
// ElevenLabs: voz premium alternativa com a API key do próprio usuário (não passa pelo servidor do Furana)
const EL_API = 'https://api.elevenlabs.io/v1';
// modelo rápido por padrão (flash v2.5): primeira fala em ~1 s. multilingual v2 é mais bonito, porém lento.
const EL_MODEL = process.env.KOBI_EL_MODEL || 'eleven_flash_v2_5';
const EL_DEFAULT_VOICE = '21m00Tcm4TlvDq8ikWAM'; // Rachel (voz padrão da conta, sempre existe)
const EL_KEEPALIVE = 25000; // primeira resposta da ElevenLabs pode demorar; antes 7 s cortava e caía na voz muda do sistema
let EL = null;
function setEleven(fn) { EL = fn; }

const cacheDir = () => path.join(app.getPath('userData'), 'voz-premium-cache');
const logFile = () => path.join(app.getPath('userData'), 'voz-premium-log.jsonl');
const cacheFile = (text, voice) => path.join(cacheDir(), crypto.createHash('sha256').update(voice + '\n' + text).digest('hex').slice(0, 40) + '.mp3');

function log(rec) {
  try {
    const f = logFile();
    try { if (fs.statSync(f).size > 2 * 1024 * 1024) { const L = fs.readFileSync(f, 'utf8').trim().split('\n'); fs.writeFileSync(f, L.slice(-2000).join('\n') + '\n'); } } catch { /* ainda não existe */ }
    fs.appendFileSync(f, JSON.stringify(rec) + '\n');
  } catch { /* registro não pode travar a fala */ }
}
function lastLog(n) {
  try { return fs.readFileSync(logFile(), 'utf8').trim().split('\n').slice(-(n || 20)).map((l) => JSON.parse(l)).reverse(); } catch { return []; }
}
// cache: no máximo ~1500 frases; apaga as mais antigas
let writes = 0;
function prune() {
  try {
    const d = cacheDir(); const L = fs.readdirSync(d).filter((f) => f.endsWith('.mp3')).map((f) => ({ f, t: fs.statSync(path.join(d, f)).mtimeMs })).sort((a, b) => b.t - a.t);
    for (const x of L.slice(1500)) fs.unlinkSync(path.join(d, x.f));
  } catch { /* */ }
}

// servidor do Furana (main.js chama setServer): () => {api, id, device} da licença deste PC; onSpent(caracteres) atualiza o saldo na tela
let SERVER = null, ONSPENT = null;
function setServer(fn, onSpent) { SERVER = fn; ONSPENT = onSpent || null; }

const jobs = new Map();
function stop(id) { const j = jobs.get(id); if (j) { j.stopped = true; try { j.ctl.abort(); } catch { /* */ } } return true; }

// Fala: manda o áudio para a janela em pedaços ("premium:ev" {id, type:'chunk'|'end'|'error'}). Nunca joga erro.
async function speak(wc, id, text, voice, getKey, speed, pre) { // pre = fala adiantada da rotina (pode esperar na fila do servidor)
  text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, MAX_CHARS); voice = String(voice || '').trim();
  speed = Math.max(0.5, Math.min(2, Math.round((Number(speed) || 1) * 100) / 100)); // prosody.speed do Fish (0.5 a 2)
  const ckey = speed === 1 ? voice : voice + '@' + speed; // a velocidade entra no cache (mesma frase em outra velocidade = outro áudio)
  const t0 = Date.now();
  const rec = { at: new Date().toISOString(), chars: text.length, bytes: 0, waitMs: 0, cache: false, voice, ok: false };
  const send = (m) => { try { if (wc && !wc.isDestroyed()) wc.send('premium:ev', { id, ...m }); } catch { /* janela fechou */ } };
  const job = { ctl: new AbortController(), stopped: false, why: '' }; jobs.set(id, job);
  let timer = null;
  try {
    if (!text) throw new Error('sem texto');
    if (!voice && !(EL && EL() && EL().key)) throw new Error('nenhuma voz escolhida');
    const file = cacheFile(text, ckey);
    if (fs.existsSync(file)) {
      const b = fs.readFileSync(file); try { fs.utimesSync(file, new Date(), new Date()); } catch { /* */ }
      Object.assign(rec, { cache: true, bytes: b.length, waitMs: Date.now() - t0, ok: true });
      send({ type: 'chunk', data: b }); send({ type: 'end' }); return;
    }
    // com chave do Fish neste PC (só o dono, para testes): fala direto com o Fish. Sem chave (todo cliente): pelo servidor
    // do Furana, que usa a chave dele e desconta do saldo de falas comprado (a pessoa nunca digita chave nenhuma).
    const el = EL && EL(); const elKey = el && el.key;
    const key = !elKey && getKey && getKey(); const sv = !elKey && !key && SERVER ? SERVER() : null;
    if (!elKey && !key && !(sv && sv.id && sv.device)) throw new Error('voz premium sem licença');
    const lim = pre ? 30000 : (elKey ? EL_KEEPALIVE : MAX_WAIT);
    const arm = (why, ms) => { clearTimeout(timer); timer = setTimeout(() => { job.why = why; try { job.ctl.abort(); } catch { /* */ } }, ms || lim); };
    arm('demorou mais de ' + Math.round(lim / 1000) + ' s');
    let elVoice = String(voice || '').trim();
    // sem voz escolhida (ou sobrou o ID do Fish de antes): usa a voz padrão da ElevenLabs em vez de dar 404
    if (elKey && (!elVoice || elVoice === DEFAULT_VOICE)) elVoice = EL_DEFAULT_VOICE;
    const elFetch = (vid) => fetch(EL_API + '/text-to-speech/' + encodeURIComponent(vid) + '?output_format=mp3_44100_128', {
      method: 'POST', signal: job.ctl.signal,
      headers: { 'xi-api-key': elKey, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
      body: JSON.stringify({ text, model_id: EL_MODEL, voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0, use_speaker_boost: true } }),
    });
    let r = elKey ? await elFetch(elVoice) : key ? await fetch(FISH, {
      method: 'POST', signal: job.ctl.signal,
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', model: MODEL },
      body: JSON.stringify({ text, reference_id: voice, format: 'mp3', mp3_bitrate: 64, latency: 'balanced', normalize: true, ...(speed !== 1 ? { prosody: { speed } } : {}) }),
    }) : await fetch(sv.api + '/voz/tts', {
      method: 'POST', signal: job.ctl.signal, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: sv.id, device: sv.device, text, voice, speed, ...(pre ? { pre: true } : {}) }),
    });
    // voz da conta que não existe/sem permissão: tenta a voz padrão uma vez antes de desistir
    if (elKey && (r.status === 404 || r.status === 422) && elVoice !== EL_DEFAULT_VOICE) { try { r = await elFetch(EL_DEFAULT_VOICE); } catch { /* mantém o erro original */ } }
    rec.via = elKey ? 'elevenlabs' : key ? 'fish' : 'servidor';
    if (!r.ok) {
      const c = r.status; const e = new Error(c === 402 ? 'Créditos de voz esgotados' : c === 401 ? (elKey ? 'chave da ElevenLabs inválida' : 'chave do Fish inválida') : c === 403 ? 'licença não reconhecida' : c === 429 ? 'muitos pedidos ao mesmo tempo' : (c === 400 || c === 404 || c === 422) ? 'voz não encontrada' : (elKey ? 'a ElevenLabs respondeu ' : key ? 'o Fish respondeu ' : 'o servidor respondeu ') + c);
      e.code = c; throw e;
    }
    if (!key && !elKey) { try { const n = Number(r.headers.get('x-custo')) || 0; if (n && ONSPENT) ONSPENT(n); } catch { /* */ } }
    const reader = r.body.getReader(); const parts = [];
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      if (!rec.bytes) rec.waitMs = Date.now() - t0;
      arm('o áudio parou no meio', Math.max(lim, GAP_WAIT));
      const b = Buffer.from(value); parts.push(b); rec.bytes += b.length; send({ type: 'chunk', data: b });
    }
    clearTimeout(timer);
    if (!rec.bytes) throw new Error('veio sem áudio');
    try { fs.mkdirSync(cacheDir(), { recursive: true }); fs.writeFileSync(file + '.part', Buffer.concat(parts)); fs.renameSync(file + '.part', file); if (++writes % 50 === 0) prune(); } catch { /* sem cache desta vez */ }
    rec.ok = true; send({ type: 'end' });
  } catch (e) {
    clearTimeout(timer);
    rec.error = job.stopped ? 'parado' : job.why || String((e && e.message) || e).slice(0, 120); if (e && e.code) rec.code = e.code;
    if (!rec.waitMs) rec.waitMs = Date.now() - t0;
    send({ type: 'error', error: rec.error, code: (e && e.code) || 0, started: rec.bytes > 0 });
  } finally { jobs.delete(id); log(rec); }
}

// vozes em português da biblioteca pública do Fish (para escolher no teste)
async function voices(key, q) {
  if (!key) return { ok: false, error: 'Cole a chave do Fish Audio primeiro.' };
  try {
    const u = new URL('https://api.fish.audio/model'); u.searchParams.set('page_size', '40'); u.searchParams.set('language', 'pt'); if (q) u.searchParams.set('title', String(q).slice(0, 60));
    const r = await fetch(u, { headers: { Authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(10000) });
    if (r.status === 401) return { ok: false, error: 'Essa chave do Fish não funcionou.' };
    if (!r.ok) return { ok: false, error: 'O Fish respondeu ' + r.status };
    const j = await r.json();
    return { ok: true, items: (j.items || []).map((m) => ({ id: m._id || m.id, title: String(m.title || '').slice(0, 60), desc: String(m.description || '').slice(0, 90), langs: m.languages || [] })).filter((m) => m.id) };
  } catch (e) { return { ok: false, error: 'Sem conexão com o Fish (' + String((e && e.message) || e).slice(0, 60) + ')' }; }
}
// gera várias falas para o cache (apresentação do Furana), sem mandar áudio para nenhuma janela.
// workers = quantas ao mesmo tempo. A rotina usa 1: cada fala leva ~1,5 s para gerar e ~5–8 s para tocar, então uma
// por vez já fica sempre à frente — e cada cliente ocupa só 1 das vagas simultâneas da Fish (antes eram 3).
// Uma fala que falhou (Fish lotada) tenta de novo uma vez, um pouco depois.
// gate(k) (opcional): espera antes de gerar a fala k — a rotina usa para ficar só 2 falas à frente do que está tocando
// (assim a fila do servidor atende primeiro quem precisa da próxima fala agora). Fila cheia: tenta de novo até 4 vezes.
async function prefetch(texts, voice, getKey, speed, workers, gate) {
  const none = { isDestroyed: () => false, send: () => {} }; const q = texts.map((t, k) => ({ t, k }));
  const one = (t) => new Promise((ok) => { const id = 'pf' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); speak(none, id, t, voice, getKey, speed, true).then(() => ok(lastOk(t, voice, speed))); });
  const worker = async () => { while (q.length) { const { t, k } = q.shift(); if (!t) continue; /* frase já gravada no pacote: não gera */ if (gate && !(await gate(k))) return; for (let a = 0; a < 4; a++) { if (await one(t)) break; await new Promise((r) => setTimeout(r, 800 + a * 700)); } } };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(3, workers || 3)) }, worker));
}
// a fala já está no cache deste PC?
function lastOk(text, voice, speed) {
  text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, MAX_CHARS); speed = Math.max(0.5, Math.min(2, Math.round((Number(speed) || 1) * 100) / 100));
  try { return fs.existsSync(cacheFile(text, speed === 1 ? voice : voice + '@' + speed)); } catch { return false; }
}
// vozes da conta ElevenLabs (GET /v1/voices). key = API key do usuário
async function elevenVoices(key, q) {
  if (!key) return { ok: false, error: 'Cole a API key da ElevenLabs primeiro.' };
  try {
    const r = await fetch(EL_API + '/voices?page_size=100', { headers: { 'xi-api-key': String(key) }, signal: AbortSignal.timeout(12000) });
    if (r.status === 401) return { ok: false, error: 'Essa API key da ElevenLabs não funcionou.' };
    if (!r.ok) return { ok: false, error: 'A ElevenLabs respondeu ' + r.status };
    const j = await r.json();
    const items = (j.voices || []).map((v) => {
      const lb = v.labels || {};
      return { id: v.voice_id, title: String(v.name || '').slice(0, 60), desc: [v.category, lb.accent || lb.language || lb.description || ''].filter(Boolean).join(' · ') };
    }).filter((x) => x.id);
    const qq = String(q || '').toLowerCase().trim();
    return { ok: true, items: qq ? items.filter((x) => (x.title + ' ' + x.desc).toLowerCase().includes(qq)) : items };
  } catch (e) { return { ok: false, error: 'Sem conexão com a ElevenLabs (' + String((e && e.message) || e).slice(0, 60) + ')' }; }
}

const DEFAULT_VOICE = '82d13948027e4be69892dd3d0104e681'; // voz Furana escolhida pelo dono (igual ao src/voice.js)
function clearCache() { try { fs.rmSync(cacheDir(), { recursive: true, force: true }); } catch { /* */ } return true; }

// caminho do áudio no cache (frases personalizadas copiam daqui para a pasta delas, que não é apagada)
const fileFor = (text, voice, speed) => { text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, MAX_CHARS); speed = Math.max(0.5, Math.min(2, Math.round((Number(speed) || 1) * 100) / 100)); return cacheFile(text, speed === 1 ? voice : voice + '@' + speed); };
module.exports = { speak, stop, voices, elevenVoices, setEleven, lastLog, clearCache, prefetch, setServer, ready: lastOk, fileFor, DEFAULT_VOICE, MAX_CHARS };
