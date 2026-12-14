// Música: lê o que está tocando (controles de mídia do Windows) + conta Spotify (capa e fila).
const { app, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const http = require('http');
const { spawn } = require('child_process');

const REDIRECT_PORT = 8765;
const REDIRECT = `http://127.0.0.1:${REDIRECT_PORT}/callback`;
const SCOPES = 'user-read-currently-playing user-read-playback-state user-modify-playback-state';

let proc = null, now = { ok: false }, onChange = () => {}, artKey = '', artUrl = null;
const authFile = () => path.join(app.getPath('userData'), 'spotify.json');
let auth = null;
function loadAuth() { if (auth) return auth; try { auth = JSON.parse(fs.readFileSync(authFile(), 'utf8')); } catch { auth = {}; } return auth; }
function saveAuth() { try { fs.writeFileSync(authFile(), JSON.stringify(auth)); } catch { /* */ } }

const MAC = require('./mac'); const LNX = require('./linux');
// no Mac e no Linux o leitor é do próprio sistema (AppleScript / playerctl); no Windows é o PowerShell
const NATIVE = MAC.IS_MAC ? MAC : LNX.IS_LINUX ? LNX : null;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// leitor de música do Windows (um PowerShell escondido). Se ele fechar ou travar, o Furana abre outro sozinho.
let wantRun = false, lastBeat = 0, restarts = 0, watchT = null;
function spawnReader() {
  if (proc || NATIVE) return;
  let script;
  try { script = fs.readFileSync(path.join(__dirname, 'assets', 'music.ps1'), 'utf8').replace('__PPID__', String(process.pid)); } catch { return; }
  let p;
  try { p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { windowsHide: true }); } catch { return; }
  proc = p; lastBeat = Date.now();
  let buf = '';
  p.stdout.setEncoding('utf8');
  p.stdout.on('data', (d) => {
    lastBeat = Date.now();
    buf += d; let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith('{')) continue;
      try {
        const j = JSON.parse(line);
        if (j.hb) { restarts = 0; continue; } // só o "estou vivo" do leitor
        if (j.ok && j.key !== artKey) { artKey = j.key; artUrl = null; fetchArt(j); }
        now = { ...j, art: j.ok ? artUrl : null, connected: isConnected() };
        onChange(now);
      } catch { /* */ }
    }
  });
  p.on('error', () => { /* o 'exit' cuida */ });
  p.stdin.on('error', () => { /* leitor fechou no meio de um comando */ });
  p.on('exit', () => {
    if (proc === p) proc = null;
    if (wantRun) setTimeout(() => { if (wantRun && !proc) spawnReader(); }, Math.min(30000, 1500 * ++restarts));
  });
}
function start(cb) {
  onChange = cb || onChange;
  if (NATIVE) { NATIVE.musicStart((j) => { if (j.ok && j.key !== artKey) { artKey = j.key; artUrl = j.artMac || null; } now = { ...j, art: j.ok ? artUrl : null, connected: isConnected() }; onChange(now); }); return; }
  wantRun = true;
  // vigia: leitor mudo há mais de 25 s = travou (ele manda um sinal a cada ~5 s) → fecha, e o 'exit' abre outro
  if (!watchT) watchT = setInterval(() => { if (wantRun && proc && Date.now() - lastBeat > 25000) { try { proc.kill(); } catch { /* */ } } else if (wantRun && !proc) spawnReader(); }, 10000);
  spawnReader();
}
function stop() { if (NATIVE) { NATIVE.musicStop(); return; } wantRun = false; clearInterval(watchT); watchT = null; if (proc) { try { proc.stdin.end(); proc.kill(); } catch { /* */ } proc = null; } }
function send(cmd) {
  if (NATIVE) { NATIVE.musicSend(cmd); return; }
  if (!proc && wantRun) spawnReader(); // o leitor tinha fechado: abre de novo e o comando entra na fila dele
  try { if (proc && proc.stdin.writable) proc.stdin.write(cmd + '\n'); } catch { /* */ }
}
const get = () => ({ ...now, connected: isConnected() });

/* ---------- Spotify Web API ---------- */
const isConnected = () => { const a = loadAuth(); return !!(a.clientId && a.refresh); };
function status() { const a = loadAuth(); return { connected: isConnected(), clientId: a.clientId || '', redirect: REDIRECT, user: a.user || '' }; }

// Renova o acesso. Só UM pedido por vez: o Spotify troca a chave de renovação a cada uso, então dois pedidos juntos
// (capa + fila + tocar, na virada da hora) faziam o segundo falhar e a conta "desconectava sozinha".
let refreshing = null;
async function token(force) {
  const a = loadAuth(); if (!a.refresh) return null;
  if (!force && a.access && a.exp > Date.now() + 30e3) return a.access;
  if (refreshing) return refreshing;
  refreshing = (async () => {
    const used = a.refresh;
    for (let i = 0; i < 3; i++) {
      try {
        const r = await fetch('https://accounts.spotify.com/api/token', {
          method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: used, client_id: a.clientId }), signal: AbortSignal.timeout(10000),
        });
        if (r.ok) {
          const j = await r.json();
          a.access = j.access_token; a.exp = Date.now() + (j.expires_in || 3600) * 1000; if (j.refresh_token) a.refresh = j.refresh_token; saveAuth();
          return a.access;
        }
        let why = ''; try { why = String((await r.json()).error || ''); } catch { /* */ }
        // só desconecta quando o Spotify diz que a autorização acabou de verdade (e não por falha passageira)
        if (r.status === 400 && why === 'invalid_grant') { if (a.refresh === used) { a.refresh = null; a.access = null; saveAuth(); } return null; }
        if (r.status < 500 && r.status !== 429) return null;
      } catch { /* sem internet agora: tenta de novo */ }
      await wait(700 * (i + 1));
    }
    return null;
  })();
  try { return await refreshing; } finally { refreshing = null; }
}
// um pedido ao Spotify, com limite de tempo e nova tentativa nos erros passageiros → Response (ou null se não deu)
async function sp(method, pathname, body) {
  let res = null;
  for (let i = 0; i < 3; i++) {
    const t = await token(i > 0 && res && res.status === 401); if (!t) return res;
    try {
      res = await fetch('https://api.spotify.com/v1' + pathname, { method, headers: body ? { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' } : { Authorization: 'Bearer ' + t }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(9000) });
    } catch { res = null; await wait(500); continue; }
    if (res.status === 401) continue; // acesso vencido antes da hora: renova e repete
    if (res.status === 429) { await wait(Math.min(3000, (Number(res.headers.get('retry-after')) || 1) * 1000)); continue; }
    if (res.status >= 500 && res.status !== 502) { await wait(700); continue; }
    return res;
  }
  return res;
}
async function api(pathname) {
  const r = await sp('GET', pathname);
  if (!r || r.status === 204 || !r.ok) return null;
  return r.json();
}
function pickImg(images, min) { if (!images || !images.length) return null; const s = [...images].sort((a, b) => a.width - b.width); return (s.find((i) => i.width >= min) || s[s.length - 1]).url; }
// capa da música: a conta do Spotify demora a mostrar a faixa nova — se ela ainda diz a música ANTERIOR, espera e pergunta de novo.
// (06/12: depois de 3 tentativas ficava com a capa da música anterior — "mostra a imagem da última música, não da que mandei tocar".
//  Agora só usa a capa quando o nome bate; se não bater de jeito nenhum, fica sem capa, que é melhor que a errada.)
const artNome = (s) => nrm(String(s || '').replace(/\s*[-–(\[].*$/, ''));
async function fetchArt(j, tries = 0) {
  if (!isConnected() || artKey !== j.key) return;
  const fonte = String(j.app || j.source || j.appId || ''); if (fonte && !/spotify/i.test(fonte)) return; // YouTube etc.: a conta do Spotify não sabe a capa
  try {
    const cur = await api('/me/player/currently-playing');
    const it = cur && cur.item; if (!it) return;
    const a = artNome(it.name), b = artNome(j.title);
    const bate = !!it && (!b || !a || a === b || (a.length >= 4 && b.includes(a)) || (b.length >= 4 && a.includes(b)));
    if (!bate) { if (tries < 8 && artKey === j.key) setTimeout(() => fetchArt(j, tries + 1), tries < 3 ? 1200 : 2500); return; }
    if (artKey === j.key) { artUrl = pickImg(it.album && it.album.images, 300); now = { ...now, art: artUrl }; onChange(now); }
  } catch { /* */ }
}
async function queue() {
  if (!isConnected()) return { connected: false, items: [] };
  try {
    const q = await api('/me/player/queue');
    if (!q) return { connected: true, items: [], error: 'Nada tocando no Spotify agora.' };
    const map = (t) => t && ({ name: t.name, artist: (t.artists || []).map((a) => a.name).join(', ') || (t.show && t.show.name) || '', art: pickImg((t.album && t.album.images) || t.images, 64), dur: Math.round((t.duration_ms || 0) / 1000) });
    return { connected: true, current: map(q.currently_playing), items: (q.queue || []).slice(0, 20).map(map) };
  } catch (e) { return { connected: true, items: [], error: 'Não foi possível ler a fila.' }; }
}
// tocar algo pelo nome: com conta conectada (Premium) toca direto; senão abre a busca no Spotify
// abre o Spotify escondido (minimizado), só para ter onde tocar
function launchSpotifyBg() {
  if (MAC.IS_MAC) { MAC.spotifyBg(); return; }
  const exe = path.join(process.env.APPDATA || '', 'Spotify', 'Spotify.exe');
  try {
    if (fs.existsSync(exe)) { spawn(exe, ['--minimized'], { detached: true, stdio: 'ignore' }).unref(); return; }
    spawn('explorer.exe', ['shell:AppsFolder\\SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify'], { detached: true, stdio: 'ignore' }).unref();
  } catch { /* */ }
}
async function pickDevice() {
  const r = await sp('GET', '/me/player/devices');
  let j = {}; try { if (r && r.ok) j = await r.json(); } catch { /* */ } const L = (j.devices || []).filter((d) => d && d.id && !d.is_restricted);
  // outro aparelho (Echo, celular…) só se ele já for o ativo; senão, sempre o Spotify deste PC
  return L.find((d) => d.is_active) || L.find((d) => d.type === 'Computer' && String(d.name || '').toLowerCase() === require('os').hostname().toLowerCase()) || L.find((d) => d.type === 'Computer') || null;
}
// confere se o Spotify está mesmo tocando a faixa pedida (o "play" às vezes só retoma a anterior)
async function nowUri() { try { const r = await sp('GET', '/me/player/currently-playing'); if (r && r.status === 200) { const j = await r.json(); return (j && j.item && j.item.uri) || ''; } } catch { /* */ } return ''; }
const played = (p) => !!p && (p.ok || p.status === 204);
// por que o Spotify recusou? (403 pode ser falta de Premium ou só "já está tocando / não pode agora")
async function whyNot(p) { try { const j = await p.json(); return String((j.error && (j.error.reason || j.error.message)) || ''); } catch { return ''; } }
// manda tocar: no aparelho ativo; se não tem nenhum, usa o do PC; se o Spotify está fechado, abre escondido e espera ele aparecer
async function playOn(body, onOpening) {
  let p = await sp('PUT', '/me/player/play', body);
  if (played(p) || (p && p.status === 403)) return p;
  let dev = await pickDevice();
  if (!dev) { onOpening && onOpening(); launchSpotifyBg(); for (let i = 0; i < 20 && !dev; i++) { await wait(1000); dev = await pickDevice(); } }
  if (!dev) return p;
  for (let i = 0; i < 4; i++) { // o aparelho acabou de aparecer: às vezes ele ainda não aceita o comando na primeira
    p = await sp('PUT', '/me/player/play?device_id=' + encodeURIComponent(dev.id), body);
    if (played(p) || (p && p.status === 403)) return p;
    await wait(1200);
  }
  return p;
}
// onStep({ state: 'search'|'found'|'opening'|'playing'|'fail', q, track, text }) mostra o cartão animado no entalho
const nrm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
// limpa o pedido: "Natanzinho Lima no Spotify, por favor." -> "natanzinho lima"
function cleanQuery(q) {
  return String(q || '').replace(/[.,!?;:"“”]+/g, ' ')
    .replace(/\b(n[oa]s? |pelo |pela |do |de )?spotify\b/gi, ' ').replace(/\b(pra|para) (mim|nos|nois|a gente)\b/gi, ' ')
    .replace(/(^|\s)(por favor|pfv|agora|aí|ai|ae|kobi)(?=\s|$)/gi, ' ')
    .replace(/^\s*(a |o |as |os |uma |um )?(musica|música|musicas|músicas|som|sons|cancao|canção)\s+(d[oa]s?|de)\s+/i, '')
    .replace(/\s+/g, ' ').trim();
}
const webCache = new Map();
let webSearchFn = null; // busca pelo navegador escondido (o buscador não bloqueia)
function setWebSearch(f) { webSearchFn = f; }
// procura no buscador um link do Spotify (música, artista, playlist) para o nome pedido
async function webFindSpotify(q) {
  if (webCache.has(nrm(q))) return webCache.get(nrm(q));
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';
  const qq = q + ' site:open.spotify.com';
  let h = '';
  if (webSearchFn) { try { const res = await webSearchFn(qq, 10); h = res.filter((r) => /open\.spotify\.com/.test(r.url)).map((r) => `<a class="result__a" href="${r.url}">${String(r.title).replace(/[<>]/g, '')}</a>`).join(''); } catch { /* */ } }
  if (!/open\.spotify\.com/.test(h)) try { const r = await fetch('https://html.duckduckgo.com/html/?q=' + encodeURIComponent(qq), { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) }); if (r.status === 200) h = await r.text(); } catch { /* */ }
  if (!/open\.spotify\.com/.test(h)) { // reserva: versão "lite" do buscador
    try { const r = await fetch('https://lite.duckduckgo.com/lite/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': UA }, body: 'q=' + encodeURIComponent(qq), signal: AbortSignal.timeout(8000) }); if (r.status === 200) h = (await r.text()).replace(/<a([^>]*)href="([^"]*open\.spotify\.com[^"]*)"([^>]*)>/g, '<a class="result__a" href="$2">'); } catch { /* */ }
  }
  if (!h) return null;
  const re = /<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g; let m; const out = [];
  while ((m = re.exec(h)) && out.length < 8) {
    let href = m[1]; const u = href.match(/uddg=([^&]+)/); if (u) href = decodeURIComponent(u[1]);
    const s = href.match(/open\.spotify\.com\/(?:intl-[a-z]+\/)?(track|artist|playlist|album)\/([A-Za-z0-9]{22})/); if (!s) continue;
    const title = m[2].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').trim();
    out.push({ kind: s[1], uri: `spotify:${s[1]}:${s[2]}`, title: title.replace(/\s*[|\-–]\s*Spotify.*$/i, '').replace(/^(.*?) - song( and lyrics)? by (.*)$/i, '$1').trim(), raw: title });
  }
  if (!out.length) return null;
  // escolhe o resultado que mais combina com o pedido (palavras em comum)
  const nq = nrm(q), qw = nq.split(' ').filter((w) => w.length > 1);
  for (const x of out) {
    x.title = x.title.replace(/^listen to (.*?)( songs)?$/i, '$1').trim();
    const by = x.raw.match(/song(?: and lyrics)? by (.*?)\s*\|/i); if (by) x.artist = by[1];
    const tw = nrm(x.raw).split(' '); x.score = qw.filter((w) => tw.includes(w)).length / (qw.length || 1) + (x.kind === 'artist' && nrm(x.title) === nq ? 1 : 0) + (x.kind === 'track' ? 0.05 : 0);
  }
  out.sort((a, b) => b.score - a.score);
  const best = out[0].score >= 0.5 ? out[0] : null; if (best) webCache.set(nq, best); return best;
}
async function playSearch(q, onStep = () => {}) {
  q = cleanQuery(q); if (!q) return resume(onStep).then((r) => r || 'O que você quer ouvir?');
  onStep({ state: 'search', q });
  if (isConnected()) {
    try {
      const t = await token();
      if (!t) {
        // a autorização acabou de verdade → pede para conectar de novo; se foi só a internet, tenta pelo caminho sem conta (abaixo)
        if (!isConnected()) { const text = 'Sua conexão com o Spotify expirou. Conecte de novo em Configurações → Música.'; onStep({ state: 'fail', q, text }); return text; }
        throw new Error('sem acesso agora');
      }
      // (market=from_token sempre dava 403: o Furana não pede essa permissão; busca direto sem ele)
      const r = await sp('GET', '/search?type=track,artist&limit=5&q=' + encodeURIComponent(q));
      if (!r || !r.ok) throw new Error('busca falhou'); // Spotify fora do ar ou sem internet: não é "não achei"
      const j = await r.json();
      const artists = (j.artists && j.artists.items) || []; const tracks = (j.tracks && j.tracks.items) || [];
      // pediu um artista ("toca Natanzinho Lima")? toca as músicas dele
      const ar = artists.find((x) => nrm(x.name) === nrm(q)) || artists.find((x) => nrm(q).includes(nrm(x.name)) && nrm(x.name).length >= 4 && (x.popularity || 0) > 20);
      const tr = tracks[0];
      if (!ar && !tr) { const text = `Não achei "${q}" no Spotify. Pode falar o nome da música ou do cantor de outro jeito?`; onStep({ state: 'fail', q, text }); return text; }
      const track = ar && !(tr && nrm(tr.name) === nrm(q))
        ? { name: ar.name, artist: 'Músicas do artista', art: ((ar.images || [])[1] || (ar.images || [])[0] || {}).url || '' }
        : { name: tr.name, artist: tr.artists.map((x) => x.name).join(', '), art: (tr.album && tr.album.images && (tr.album.images[1] || tr.album.images[0]) || {}).url || '' };
      const isArtist = track.artist === 'Músicas do artista';
      // faixa: toca dentro do álbum (context_uri + offset), que o Spotify respeita melhor do que uma lista solta
      const body = isArtist ? { context_uri: ar.uri } : tr.album && tr.album.uri ? { context_uri: tr.album.uri, offset: { uri: tr.uri } } : { uris: [tr.uri] };
      onStep({ state: 'found', q, track });
      // se já está tocando outra coisa, pausa antes (senão às vezes o "play" só retoma a música anterior)
      if (now && now.ok && now.status === 4) { try { await sp('PUT', '/me/player/pause'); await wait(300); } catch { /* */ } }
      let p = await playOn(body, () => onStep({ state: 'opening', q, track }));
      if (played(p) && !isArtist) { // confere se trocou de verdade; tenta de novo até 3 vezes
        for (let i = 0; i < 3; i++) { await wait(700); const u = await nowUri(); if (!u || u === tr.uri) break; p = await playOn(body); }
      }
      if (played(p)) { const text = `Tocando ${track.name}${isArtist ? '' : ' – ' + track.artist} 🎶`; onStep({ state: 'playing', q, track }); return text; }
      const uri = body.context_uri && isArtist ? body.context_uri : tr ? tr.uri : body.context_uri;
      if (p && p.status === 403) {
        const why = await whyNot(p);
        if (/premium/i.test(why)) { shell.openExternal(uri); const text = `Abri ${track.name} no Spotify — tocar direto pelo Furana precisa do Spotify Premium.`; onStep({ state: 'fail', q, track, text }); return text; }
      }
      shell.openExternal(uri); const text = `Abri ${track.name} no Spotify. Se não começar, dê play lá.`; onStep({ state: 'fail', q, track, text }); return text;
    } catch { /* cai para a busca */ }
  }
  // sem a conta conectada: acha a música/artista na internet e toca direto no app do Spotify
  try {
    const hit = await webFindSpotify(q);
    if (hit) {
      const track = { name: hit.title || q, artist: hit.kind === 'artist' ? 'Músicas do artista' : (hit.artist || ''), art: '' };
      onStep({ state: 'found', q, track });
      if (MAC.IS_MAC) {
        if (await MAC.spotifyPlayUri(hit.uri)) { setTimeout(() => MAC.spotifyHide(), 1200); onStep({ state: 'playing', q, track }); return `Tocando ${track.name} 🎶`; }
      } else {
        // com o Spotify já aberto, abrir o link já troca a faixa; mandar "play" por cima retomava a música anterior
        const wasOpen = !!(now && now.ok);
        shell.openExternal(hit.uri); await new Promise((r) => setTimeout(r, 2500)); if (!wasOpen) send('play');
        onStep({ state: 'playing', q, track }); return `Abri ${track.name} no Spotify 🎶`;
      }
    }
  } catch { /* usa a busca */ }
  shell.openExternal('spotify:search:' + encodeURIComponent(q));
  const text = `Abri a busca por "${q}" no Spotify. Conecte sua conta em Configurações → Música para eu tocar direto, sem abrir o Spotify.`;
  onStep({ state: 'fail', q, text }); return text;
}
// dá play no que estava tocando (sem abrir o Spotify na frente); null = não deu, usa o jeito antigo
async function resume(step = () => {}) {
  // o entalho mostra "sua música" girando enquanto abre: TODO caminho daqui termina com 'playing' ou 'done',
  // senão o aviso ficava preso no entalho para sempre
  let opened = false; const onStep = (s) => { if (s && s.state === 'opening') opened = true; step(s); };
  const finish = (n) => { if (!opened) return; if (n && n.title) step({ state: 'playing', q: '', track: { name: n.title, artist: n.artist, art: n.art || '' } }); else step({ state: 'done' }); };
  if (!isConnected()) {
    if (now && now.ok) { send('play'); return 'Dando play ▶'; }
    onStep({ state: 'opening', q: 'sua música' }); launchSpotifyBg();
    for (let i = 0; i < 24 && !(now && now.ok); i++) await new Promise((r) => setTimeout(r, 500));
    await new Promise((r) => setTimeout(r, 1200)); send('play');
    if (now && now.ok) { setTimeout(() => finish(now), 1500); return 'Abri o Spotify e dei play ▶'; }
    finish(null); return null;
  }
  try {
    const p = await playOn(null, () => onStep({ state: 'opening', q: 'sua música' }));
    // 403 sem ser falta de Premium = "já está tocando" (o Spotify recusa o play repetido): conta como feito
    const ok = played(p) || (p && p.status === 403 && !/premium/i.test(await whyNot(p)) && now && now.ok && now.status === 4);
    if (ok) { setTimeout(() => finish(get()), 1800); return 'Dando play ▶'; }
    // não deu pela conta (sem Premium, sem internet…): tenta pelo controle de mídia do Windows
    finish(null);
    if (now && now.ok) { send('play'); return 'Dando play ▶'; }
    return null;
  } catch { finish(null); return null; }
}
function skipTo(index) { for (let i = 0; i <= index; i++) send('next'); }

let server = null;
function connect(clientId) {
  return new Promise((resolve) => {
    clientId = String(clientId || '').trim();
    if (!/^[a-f0-9]{32}$/i.test(clientId)) { resolve({ ok: false, error: 'Client ID inválido (são 32 letras/números).' }); return; }
    const verifier = crypto.randomBytes(48).toString('base64url');
    const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
    const st = crypto.randomBytes(12).toString('hex');
    if (server) { try { server.close(); } catch { /* */ } }
    const done = (res) => { setTimeout(() => { try { server.close(); } catch { /* */ } server = null; }, 500); resolve(res); };
    server = http.createServer(async (req, res) => {
      const u = new URL(req.url, REDIRECT);
      if (u.pathname !== '/callback') { res.writeHead(404); res.end(); return; }
      const code = u.searchParams.get('code');
      const page = (msg) => `<!doctype html><meta charset="utf-8"><body style="font-family:Segoe UI,sans-serif;background:#121212;color:#fff;display:grid;place-items:center;height:100vh;margin:0"><div style="text-align:center"><div style="font-size:54px">🎧</div><h2>${msg}</h2><p style="opacity:.6">Pode fechar esta aba e voltar para o DeskWidgets.</p></div>`;
      if (!code || u.searchParams.get('state') !== st) { res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(page('Conexão cancelada')); done({ ok: false, error: 'Autorização cancelada.' }); return; }
      try {
        const r = await fetch('https://accounts.spotify.com/api/token', {
          method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT, client_id: clientId, code_verifier: verifier }),
        });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error_description || j.error || 'erro');
        auth = { clientId, access: j.access_token, refresh: j.refresh_token, exp: Date.now() + j.expires_in * 1000 };
        saveAuth();
        try { const me = await api('/me'); if (me) { auth.user = me.display_name || me.id; saveAuth(); } } catch { /* */ }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(page('Spotify conectado! ✅'));
        artKey = ''; send('refresh');
        done({ ok: true });
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(page('Não deu certo: ' + String(e.message || e)));
        done({ ok: false, error: String(e.message || e) });
      }
    });
    server.on('error', () => done({ ok: false, error: `A porta ${REDIRECT_PORT} está em uso.` }));
    server.listen(REDIRECT_PORT, '127.0.0.1', () => {
      const url = 'https://accounts.spotify.com/authorize?' + new URLSearchParams({ client_id: clientId, response_type: 'code', redirect_uri: REDIRECT, code_challenge_method: 'S256', code_challenge: challenge, scope: SCOPES, state: st });
      shell.openExternal(url);
    });
    setTimeout(() => { if (server) done({ ok: false, error: 'Tempo esgotado. Tente de novo.' }); }, 5 * 60e3);
  });
}
function disconnect() { const a = loadAuth(); auth = { clientId: a.clientId }; saveAuth(); artUrl = null; now = { ...now, art: null, connected: false }; onChange(now); }

// dispositivos do Spotify Connect (PC, celular, caixas…) e trocar onde toca
const DEV_ICON = { Computer: '💻', Smartphone: '📱', Speaker: '🔊', TV: '📺', Tablet: '📱', CastAudio: '🔊', CastVideo: '📺', AVR: '🔊', STB: '📺', AudioDongle: '🎧', GameConsole: '🎮', Automobile: '🚗' };
async function devices() {
  if (!isConnected()) return { ok: false, error: 'Conecte sua conta do Spotify em Configurações → Música.', devices: [] };
  try { const j = await api('/me/player/devices'); return { ok: true, devices: ((j && j.devices) || []).map((d) => ({ id: d.id, name: d.name, type: d.type, icon: DEV_ICON[d.type] || '🔈', active: d.is_active, volume: d.volume_percent })) }; }
  catch { return { ok: false, error: 'Não consegui ler os dispositivos.', devices: [] }; }
}
async function transfer(id) {
  try {
    const r = await sp('PUT', '/me/player', { device_ids: [id], play: true });
    if (played(r)) return { ok: true };
    if (!r) return { ok: false, error: 'Não consegui falar com o Spotify agora. Confira a internet e tente de novo.' };
    return { ok: false, error: r.status === 403 ? 'Trocar o dispositivo pelo Furana precisa do Spotify Premium.' : 'Não consegui trocar (' + r.status + ').' };
  } catch (e) { return { ok: false, error: String(e.message || e) }; }
}
// volume só do Spotify (no aparelho que está tocando); -1 se não der (sem conta conectada / sem Premium / nada tocando)
async function spVolume(set) {
  if (!isConnected()) return -1;
  try {
    const d = (await devices()).devices.find((x) => x.active); if (!d || d.volume == null) return -1;
    if (set == null || set < 0) return d.volume;
    const v = Math.max(0, Math.min(100, Math.round(set)));
    const r = await sp('PUT', '/me/player/volume?volume_percent=' + v);
    return played(r) ? v : -1;
  } catch { return -1; }
}
module.exports = { start, stop, send, get, status, connect, disconnect, queue, skipTo, playSearch, resume, devices, transfer, setWebSearch, spVolume };
