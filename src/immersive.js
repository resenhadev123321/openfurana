// Modo Furana (antes "modo imersivo"), minimalista: tela preta, uma nuvem de partículas azuis ligadas por
// linhas finas (plexus) que respira, se deforma e brilha com a voz; a legenda do que ele diz embaixo e uma linha de comando.
// Só abre para quem tem a voz do Furana (saldo de falas no servidor); sem saldo mostra o bloqueio.
// O entalho manda (imm:state, ~12x/s) voz, estado, conversa recente e tarefa em andamento; o que é digitado aqui vai
// para o entalho (imm:ask) e é tratado como se tivesse sido falado. Desenha a ~30 quadros e para quando a janela some.
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let S = null, V = { level: 0, mode: 'off', speaking: false, busy: false, say: '', heard: '', log: [], work: null };
// sem animação só se desligar no Furana. (06/12: NÃO segue o "Efeitos de animação" do Windows — no PC do dono ele está
// desligado e a tela do Furana perdia os voos dos cards e todas as transições)
const still = () => !!(S && S.settings.kobi && S.settings.kobi.anim === false);

/* ---------- acesso: precisa da voz do Furana ---------- */
let liberado = false;
async function checarVoz() {
  let c = null; try { c = await api.vozConta(); } catch { /* sem internet */ }
  const falas = c && c.ok ? Number(c.falas || 0) : null;
  liberado = falas != null ? falas > 0 : !!(S && S.settings.voice && (S.settings.voice.jarvisOwned || S.settings.voice.premium));
  $('lock').classList.toggle('on', !liberado);
  if (liberado && typeof live !== 'undefined') api.immLive && api.immLive(live); // ouvindo sempre (o entalho reabre a escuta sozinho)
  if (falas === 0 && c && c.total) $('lockMsg').innerHTML = 'Suas falas da <b>voz do Furana</b> acabaram.<br>Recarregue um pacote e o Modo Furana volta na hora.';
}
$('buy').addEventListener('click', () => { api.openSettings('voice'); api.immClose(); });
$('lockClose').addEventListener('click', () => api.immClose());

/* ---------- a nuvem (plexus): pontos ligados por fios finos, forma irregular e viva — leve até sem placa de vídeo, 60 quadros ---------- */
// (desenho pronto em tamanhos fixos, névoa cacheada, um traço por camada e qualidade que se ajusta sozinha se o PC apertar)
const cv = $('cv'); const cx = cv.getContext('2d');
let W = 0, H = 0;
function fit() { W = cv.offsetWidth || 900; H = cv.offsetHeight || 800; cv.width = W; cv.height = H; }
fit(); addEventListener('resize', fit);
let lv = 0, lvT = 0;
function nivel(s) {
  return V.speaking ? 0.42 + 0.58 * Math.abs(Math.sin(s * 8.7) * Math.sin(s * 3.9) + 0.35 * Math.sin(s * 19)) : ouvindoAgora() ? Math.max(0.18, Math.min(1, (V.level || 0) * 10)) : V.busy || V.work ? 0.25 + 0.1 * Math.sin(s * 5) : 0.06;
}
// forma orgânica: vários lóbulos sobrepostos + fiapos soltos (como fumaça de luz)
const LOB = [[0, 0, 0, 0.6, 5], [0.36, 0.1, 0.08, 0.42, 2], [-0.34, -0.06, 0.14, 0.44, 2], [0.06, 0.3, -0.18, 0.36, 1.5], [-0.12, -0.32, -0.08, 0.38, 1.5], [0.22, -0.22, 0.3, 0.3, 1], [-0.26, 0.24, -0.26, 0.3, 1]];
const LW = LOB.reduce((a, l) => a + l[4], 0);
const N = 950;
const P = new Float32Array(N * 3), SD = new Float32Array(N * 3);
for (let i = 0; i < N; i++) {
  let x, y, z;
  const th = Math.random() * 6.2832, ph = Math.acos(2 * Math.random() - 1);
  if (i < N * 0.07) { const r = 0.75 + Math.random() * 0.55; x = r * Math.sin(ph) * Math.cos(th); y = r * Math.cos(ph) * 0.8; z = r * Math.sin(ph) * Math.sin(th); }
  else {
    let q = Math.random() * LW, l = LOB[0]; for (const L of LOB) { q -= L[4]; if (q <= 0) { l = L; break; } }
    const r = l[3] * Math.pow(Math.random(), 0.45);
    x = l[0] + r * Math.sin(ph) * Math.cos(th); y = l[1] + r * Math.cos(ph) * 0.9; z = l[2] + r * Math.sin(ph) * Math.sin(th);
  }
  P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; SD[i * 3] = Math.random(); SD[i * 3 + 1] = Math.random(); SD[i * 3 + 2] = Math.random();
}
// fios: cada ponto liga nos 2 vizinhos mais próximos (grade para ser rápido)
const E = (() => {
  const cell = 0.14, G = new Map(), key = (a, b, c) => a + ',' + b + ',' + c, out = [];
  for (let i = 0; i < N; i++) { const k = key(Math.floor(P[i * 3] / cell), Math.floor(P[i * 3 + 1] / cell), Math.floor(P[i * 3 + 2] / cell)); (G.get(k) || G.set(k, []).get(k)).push(i); }
  for (let i = 0; i < N; i++) {
    const a = Math.floor(P[i * 3] / cell), b = Math.floor(P[i * 3 + 1] / cell), c = Math.floor(P[i * 3 + 2] / cell), near = [];
    for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (let w = -1; w <= 1; w++) for (const j of G.get(key(a + u, b + v, c + w)) || []) {
      if (j <= i) continue; const dx = P[i * 3] - P[j * 3], dy = P[i * 3 + 1] - P[j * 3 + 1], dz = P[i * 3 + 2] - P[j * 3 + 2], d = dx * dx + dy * dy + dz * dz;
      if (d < 0.0196) near.push([d, j]);
    }
    near.sort((p, q) => p[0] - q[0]); for (const [, j] of near.slice(0, 2)) out.push(i, j);
  }
  return new Uint16Array(out);
})();
const X = new Float32Array(N), Y = new Float32Array(N), D = new Float32Array(N), PZ = new Float32Array(N);
// pontos de luz prontos em 5 tamanhos (copiar sem redimensionar é bem mais rápido) + névoa; refeitos só quando a cor muda
const SZ = [4, 7, 11, 16, 24]; const SPR = SZ.map((s) => { const c = document.createElement('canvas'); c.width = c.height = s; return c; });
const HAZE = document.createElement('canvas'); HAZE.width = HAZE.height = 256; let sprKey = '';
function pintaLuzes(r, g, b) {
  const k = r + ',' + g + ',' + b; if (k === sprKey) return; sprKey = k;
  SPR.forEach((c, i) => { const s = SZ[i], h = s / 2, x = c.getContext('2d'); x.clearRect(0, 0, s, s); const gr = x.createRadialGradient(h, h, 0, h, h, h); gr.addColorStop(0, 'rgba(240,252,255,1)'); gr.addColorStop(0.22, `rgba(${r},${g},${b},.95)`); gr.addColorStop(0.5, `rgba(${r},${g},${b},.28)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`); x.fillStyle = gr; x.fillRect(0, 0, s, s); });
  const hx = HAZE.getContext('2d'); hx.clearRect(0, 0, 256, 256); const hg = hx.createRadialGradient(128, 128, 0, 128, 128, 128); hg.addColorStop(0, `rgba(${r},${g},${b},.2)`); hg.addColorStop(0.45, `rgba(${r},${g},${b},.07)`); hg.addColorStop(1, `rgba(${r},${g},${b},0)`); hx.fillStyle = hg; hx.fillRect(0, 0, 256, 256);
}
const glowEl = $('glow'); if (glowEl) glowEl.style.display = 'none'; // o brilho agora é desenhado aqui (o desfoque em CSS pesava muito)
// parado quando algo cobre a tela inteira (painel do Claude aberto, apresentação no meio) — economiza processador
function nuvemCoberta() { const st = $('stage'); return (st && st.classList.contains('on') && !st.classList.contains('min')) || document.body.classList.contains('showing'); }
const col = [0.35, 0.82, 1.0];
let t0 = performance.now(), tt = 0, lastF = t0, Q = 1, ema = 6;
function frame(now) {
  requestAnimationFrame(frame); if (document.hidden || nuvemCoberta()) { lastF = now; return; }
  const tA = performance.now();
  const dt = Math.min(0.05, (now - lastF) / 1000); lastF = now;
  const s = (now - t0) / 1000; lvT = nivel(s); lv += (lvT - lv) * Math.min(1, dt * 10);
  // orbe 3D do Furana (orbe-kobi.js): se o WebGL funcionou, ele desenha no lugar da nuvem 2D
  if (window.ORBE) {
    const est = V.speaking ? 'speaking' : ouvindoAgora() ? 'listening' : V.busy || V.work ? 'thinking' : 'idle';
    try { window.ORBE.frame(est, lv); } catch (e) { console.warn('orbe 3D falhou, volta a nuvem', e); window.ORBE = null; }
    if (window.ORBE) { if (!frame.limpo) { cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, W, H); frame.limpo = true; } return; }
  }
  tt += dt * (0.9 + lv * 1.2); // sempre em movimento; acelera quando ele fala
  // cor: ouvindo = verde (na hora que começa a ouvir), pensando/executando = laranja, falando/parado = ciano
  const ouv = ouvindoAgora(); const alvo = ouv ? [0.2, 1.0, 0.55] : (V.busy || V.work) && !V.speaking ? [1.0, 0.62, 0.28] : [0.3, 0.8, 1.0];
  const kc = Math.min(1, dt * (ouv ? 9 : 3)); for (let i = 0; i < 3; i++) col[i] += (alvo[i] - col[i]) * kc;
  const R = Math.round(col[0] * 255), Gc = Math.round(col[1] * 255), B = Math.round(col[2] * 255); pintaLuzes(R >> 3 << 3, Gc >> 3 << 3, B >> 3 << 3);
  // gira de verdade em 3D (eixo vertical + inclina pra frente/trás + balança de lado), e a nuvem passeia de um lado pro outro
  const t = tt, a = 0.11 + lv * 0.16, ang = t * 0.42, ca = Math.cos(ang), sa = Math.sin(ang);
  const tx = 0.3 + 0.38 * Math.sin(t * 0.37), ct = Math.cos(tx), st = Math.sin(tx), tz = 0.22 * Math.sin(t * 0.23), cz = Math.cos(tz), sz2 = Math.sin(tz);
  const S0 = Math.min(W, H) * 0.4, cxp = W / 2 + Math.sin(t * 0.31) * W * 0.05, cyp = H / 2 + Math.sin(t * 0.47) * H * 0.03;
  for (let i = 0; i < N; i++) {
    let x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; const sd = SD[i * 3], sp = 0.6 + SD[i * 3 + 2];
    const dx = Math.sin(y * 3.1 + t * 0.9 + sd) + Math.sin(z * 4.3 - t * 1.2), dy = Math.sin(z * 2.7 + t * 1.1) + Math.sin(x * 3.7 + t * 0.7 + sd), dz = Math.sin(x * 3.3 - t) + Math.sin(y * 2.9 + t * 1.4);
    x += a * dx * 0.5 + 0.035 * Math.sin(t * 1.3 * sp + sd * 20); y += a * dy * 0.5 + 0.035 * Math.cos(t * 1.1 * sp + sd * 31); z += a * dz * 0.5 + 0.035 * Math.sin(t * 0.9 * sp + sd * 13);
    const br = 1 + 0.03 * Math.sin(t * 1.6) + lv * 0.14 * Math.sin(t * 6 + (x * x + y * y + z * z) * 9);
    x *= br; y *= br; z *= br;
    const x2 = x * ca + z * sa, z2 = -x * sa + z * ca; const y3 = y * ct - z2 * st, z3 = y * st + z2 * ct;
    const x4 = x2 * cz - y3 * sz2, y4 = x2 * sz2 + y3 * cz;
    const per = 2.0 / (2.0 + Math.max(-0.9, z3)); // não deixa ponto "colar" na câmera (vira fio gigante)
    X[i] = cxp + x4 * per * S0; Y[i] = cyp + y4 * per * S0; PZ[i] = per; D[i] = Math.max(0.08, Math.min(1, 0.55 - z3 * 0.7));
  }
  cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, W, H); cx.globalCompositeOperation = 'lighter';
  // névoa atrás (pronta, só escala)
  cx.globalAlpha = Math.min(1, 0.6 + lv * 0.7); const hz = S0 * (1.15 + lv * 0.15); cx.drawImage(HAZE, cxp - hz, cyp - hz, hz * 2, hz * 2);
  // fios em 4 camadas de profundidade (um traço por camada); se o PC apertar, desenha metade
  const L4 = [new Path2D(), new Path2D(), new Path2D(), new Path2D()]; const passo = Q < 0.75 ? 4 : 2;
  for (let e = 0; e < E.length; e += passo) { const i = E[e], j = E[e + 1]; const b = Math.min(3, ((D[i] + D[j]) * 2) | 0); L4[b].moveTo(X[i], Y[i]); L4[b].lineTo(X[j], Y[j]); }
  cx.globalAlpha = 1; cx.lineWidth = 0.7;
  for (let b = 0; b < 4; b++) { cx.strokeStyle = `rgba(${R},${Gc},${B},${((0.07 + b * 0.08) * (1 + lv * 0.9)).toFixed(3)})`; cx.stroke(L4[b]); }
  // pontos: brilho pronto no tamanho mais perto; alguns piscam forte de vez em quando
  const pulo = Q < 0.6 ? 2 : 1;
  for (let i = 0; i < N; i += pulo) {
    const sd = SD[i * 3 + 1], tw = Math.pow(Math.max(0, Math.sin(s * (0.8 + SD[i * 3 + 2] * 2.4) + SD[i * 3] * 40)), 30) * (0.6 + lv);
    const sz = (3 + sd * 5 + tw * 9) * PZ[i] * (1 + lv * 0.5); const k = sz < 5.5 ? 0 : sz < 9 ? 1 : sz < 13.5 ? 2 : sz < 20 ? 3 : 4; const h = SZ[k] / 2;
    cx.globalAlpha = Math.min(1, D[i] * (0.35 + sd * 0.45) + tw); cx.drawImage(SPR[k], X[i] - h, Y[i] - h);
  }
  // HUD: anel de áudio (barrinhas em volta) quando ele fala ou te ouve + dois arcos finos girando
  cx.globalAlpha = 1; const RR = S0 * 0.94;
  if (lv > 0.1) {
    const ring = new Path2D(), n = 120, amp = Math.min(1, (lv - 0.1) * 1.6);
    for (let b = 0; b < n; b++) { const an = (b / n) * 6.2832 + t * 0.2; const hh = S0 * (0.012 + amp * 0.12 * (0.3 + 0.7 * Math.abs(Math.sin(b * 0.7 + s * 9) * Math.sin(b * 0.23 - s * 5.3)))); const c1 = Math.cos(an), s1 = Math.sin(an); ring.moveTo(cxp + c1 * RR, cyp + s1 * RR); ring.lineTo(cxp + c1 * (RR + hh), cyp + s1 * (RR + hh)); }
    cx.lineWidth = 1.5; cx.strokeStyle = `rgba(${R},${Gc},${B},${(0.1 + amp * 0.32).toFixed(3)})`; cx.stroke(ring);
  }
  const hud = new Path2D(); const a1 = t * 0.3, a2 = -t * 0.22, R2 = S0 * 1.06, R3 = S0 * 1.11;
  hud.arc(cxp, cyp, R2, a1, a1 + 1.7); hud.moveTo(cxp + Math.cos(a1 + 3.3) * R2, cyp + Math.sin(a1 + 3.3) * R2); hud.arc(cxp, cyp, R2, a1 + 3.3, a1 + 4.3);
  hud.moveTo(cxp + Math.cos(a2) * R3, cyp + Math.sin(a2) * R3); hud.arc(cxp, cyp, R3, a2, a2 + 0.9);
  cx.lineWidth = 1; cx.strokeStyle = `rgba(${R},${Gc},${B},${(0.1 + lv * 0.15).toFixed(3)})`; cx.stroke(hud);
  cx.globalCompositeOperation = 'source-over';
  // qualidade automática: se o quadro passa de ~11 ms (PC apertado), desenha menos fios/pontos; volta quando folgar
  const ms = performance.now() - tA; ema += (ms - ema) * 0.05; if (ema > 11 && Q > 0.5) Q -= 0.01; else if (ema < 6 && Q < 1) Q += 0.005;
}
requestAnimationFrame(frame);
cv.addEventListener('click', () => api.kobiTalk());

/* ---------- legenda, estado e histórico ---------- */
// ouvindo de verdade: no "ouvindo sempre" o microfone fica aberto direto, então só conta quando tem voz chegando.
// Com a escuta esperando o "Furana" (V.wl), a esfera NÃO reage a qualquer conversa: só depois que você chama (V.armed).
function ouvindoAgora() {
  if (V.mode !== 'talk') return false;
  if (V.wl) return !!V.armed;
  if (V.live) return (V.level || 0) > 0.025 || !!V.heard;
  return true;
}
function paintStatus() {
  const ouv = ouvindoAgora();
  const st = V.speaking ? 'falando' : ouv ? 'ouvindo' : V.work ? 'executando' : V.busy ? 'pensando' : V.mode === 'talk' && V.live ? 'à escuta' : V.wl ? 'diga “jarvis”' : 'online';
  $('st').textContent = st; $('mic').classList.toggle('live', ouv); $('mic').classList.toggle('open', V.mode === 'talk' && !ouv); document.body.classList.toggle('ouvindo', ouv);
  $('work').textContent = V.work ? (V.work.icon ? V.work.icon + ' ' : '') + (V.work.label || 'Trabalhando') + '…' : '';
}
let lastU = 0, lastK = 0, typeT = null, youFim = 0, youAt = 0, subAt = Date.now();
// "VOCÊ": pílula com o que ele está entendendo AO VIVO — rascunho apagado (reconhecedor rápido) → texto do Whisper → frase final ✓
function youPinta(txt, kind) {
  const el = $('you'), t = $('youT'); if (txt) youAt = Date.now();
  if (el.dataset.k !== kind) { el.dataset.k = kind; el.className = 'you on ' + kind; if (kind === 'final' && !still()) el.animate([{ transform: 'scale(1.04)' }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,1.4,.4,1)' }); }
  if (t.textContent !== txt) t.textContent = txt;
}
function youSome() { const el = $('you'); if (!el.dataset.k) return; el.dataset.k = ''; el.className = 'you'; }
function paintSub() {
  const L2 = V.log || []; const u = [...L2].reverse().find((m) => m.role === 'user'); const k = [...L2].reverse().find((m) => m.role === 'kobi');
  const ouv = ouvindoAgora(); const rasc = V.draft && Date.now() - (V.draftAt || 0) < 4000 ? V.draft : '';
  if (u && u.at !== lastU) { const novo = !!lastU || Date.now() - u.at < 15e3; lastU = u.at; if (novo) { youFim = Date.now(); youPinta(u.text, 'final'); $('say').textContent = ''; ackSome(); } }
  else if (V.mode === 'talk' && V.heard) youPinta(V.heard, 'ouviu');
  else if (V.mode === 'talk' && ouv && rasc) youPinta(rasc, 'rascunho');
  else if (V.mode === 'talk' && ouv && Date.now() - youFim > 2500) youPinta('', 'ouvindo');
  else { const dk = $('you').dataset.k; if ((dk === 'ouvindo' && !ouv) || ((dk === 'ouviu' || dk === 'rascunho') && Date.now() - youAt > 2500)) youSome(); } // parou de ouvir sem frase: some
  if (k && k.at !== lastK && k.at >= (u ? u.at : 0)) { const novo = !!lastK || Date.now() - k.at < 15e3; lastK = k.at; if (novo) resposta(k.text); }
  // some sozinho depois de um tempo parado (sem ouvir, falar ou pensar)
  if (V.mode === 'talk' || V.speaking || V.busy || V.work) subAt = Date.now();
  else if (Date.now() - subAt > 9000) { youSome(); if (!CAP) $('say').style.opacity = 0; }
}
// resposta curta ("Pausei", "Pronto", "Volume em 40%"): chip discreto com ícone, em vez da legenda grande
const ACK_IC = {
  ok: '<path d="M5 12.5l4.2 4.2L19 7"/>', pause: '<path d="M8 5v14M16 5v14"/>', play: '<path d="M7 5l12 7-12 7z"/>', next: '<path d="M5 5l10 7-10 7zM19 5v14"/>',
  vol: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
};
let ackT = null;
function ackIcone(t) { return /paus|parei a m/i.test(t) ? 'pause' : /pr[oó]xim|pulei|avancei/i.test(t) ? 'next' : /volume|som d|aument|abaix|baixei|subi/i.test(t) ? 'vol' : /toc|play|retom|voltei a tocar|continuando/i.test(t) ? 'play' : 'ok'; }
function ackMostra(t) {
  const el = $('ack'); const ic = ackIcone(t);
  el.innerHTML = `<div class="ackP"><i class="${ic}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ACK_IC[ic]}</svg></i><span>${esc(t)}</span></div>`;
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  clearTimeout(ackT); ackT = setTimeout(ackSome, 4200);
}
function ackSome() { clearTimeout(ackT); $('ack').classList.remove('on'); }
function resposta(t) {
  const s = String(t || '').replace(/\s+/g, ' ').trim(); const w = s.split(' ').filter(Boolean).length;
  if (s && w <= 6 && s.length <= 48 && !/\?\s*$/.test(s)) { CAP = null; $('say').style.opacity = 0; ackMostra(s.replace(/[.!]+$/, '')); return; }
  ackSome(); legenda(s);
}
// legenda: em vez do texto inteiro, mostra só o trecho que ele está falando agora (acompanha a voz)
let CAP = null;
function legenda(t) {
  const words = String(t || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean); const chunks = []; let cur = [];
  for (const w of words) { cur.push(w); if (cur.length >= 9 || (cur.length >= 4 && /[.!?;:,]$/.test(w))) { chunks.push(cur); cur = []; } }
  if (cur.length) chunks.push(cur);
  let acc = 0; CAP = { text: t, n: words.length, chunks: chunks.map((c) => { const o = { s: acc, w: c }; acc += c.length; return o; }), at: Date.now(), started: 0, shown: -1, ended: 0 };
  const el = $('say'); el.classList.add('cap'); el.textContent = ''; el.style.opacity = 1;
  // se ele não for falar (resposta só em texto), mostra a frase toda depois de um instante
  setTimeout(() => { if (CAP && CAP.text === t && !CAP.started) { el.classList.remove('cap'); typeIt(t); CAP = null; } }, 2200);
}
setInterval(() => {
  if (!CAP) return; const el = $('say');
  if (V.speaking) {
    if (!CAP.started) CAP.started = Date.now(); CAP.ended = 0;
    const p = typeof V.prog === 'number' && V.prog > 0 ? V.prog : Math.min(0.999, (Date.now() - CAP.started) / 1000 / Math.max(1.2, CAP.n / 2.6));
    const wi = Math.floor(p * CAP.n); let ci = CAP.chunks.findIndex((c) => wi < c.s + c.w.length); if (ci < 0) ci = CAP.chunks.length - 1;
    if (ci !== CAP.shown) { CAP.shown = ci; const c = CAP.chunks[ci]; el.innerHTML = esc(c.w.join(' ')); el.style.opacity = 1; }
  } else if (CAP.started) {
    if (!CAP.ended) CAP.ended = Date.now();
    if (Date.now() - CAP.ended > 1500) { el.style.opacity = 0; CAP = null; }
  }
}, 90);
function typeIt(t) {
  const el = $('say'); el.style.opacity = 1; t = String(t || ''); clearInterval(typeT);
  if (still()) { el.textContent = t; return; } let i = 0; el.textContent = '';
  typeT = setInterval(() => { i += 2; el.textContent = t.slice(0, i); if (i >= t.length) clearInterval(typeT); }, 22);
}
let histSig = '';
function paintHist() {
  const L2 = (V.log || []).slice(-30); const sig = L2.map((m) => m.at).join(','); if (sig === histSig) return; histSig = sig;
  const lnk = (s) => esc(s).replace(/https?:\/\/[^\s<>"')\]]+/gi, (m) => { const c = m.replace(/[.,;:!?]+$/, ''); return `<a href="#" data-url="${c}" style="color:#7dd3fc;text-decoration:underline;word-break:break-all">${c}</a>${m.slice(c.length)}`; });
  $('hist').innerHTML = L2.length ? L2.map((m) => `<div class="m ${m.role === 'user' ? 'u' : 'k'}"><b>${m.role === 'user' ? 'VOCÊ' : 'Furana'}</b><span>${lnk(m.text)}</span></div>`).join('') : '<div class="none">Nenhuma conversa ainda.</div>';
  $('hist').scrollTop = 1e9;
}
$('histB').addEventListener('click', () => $('hist').classList.toggle('on'));

/* ---------- sons curtos (WebAudio, sem arquivo) ---------- */
let AC = null;
// sino de vidro (o mesmo do "comecei a ouvir"): fundamental + parciais suaves, cauda longa e um eco curtinho
function som(tipo) {
  if (S && S.settings.kobi && S.settings.kobi.sounds === false) return;
  try {
    AC = AC || new AudioContext(); const t0 = AC.currentTime + 0.01;
    if (!AC.__out) { const out = AC.createGain(), dl = AC.createDelay(), fb = AC.createGain(), lp = AC.createBiquadFilter(); dl.delayTime.value = 0.12; fb.gain.value = 0.22; lp.type = 'lowpass'; lp.frequency.value = 2600; out.connect(AC.destination); out.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(AC.destination); AC.__out = out; }
    const notas = tipo === 'ouvir' ? [[784, 0, 0.14], [1175, 0.085, 0.11]] : tipo === 'card' ? [[1319, 0, 0.05], [1976, 0.055, 0.035]] : tipo === 'pronto' ? [[1047, 0, 0.08], [1319, 0.08, 0.07], [1568, 0.16, 0.06]] : tipo === 'alarme' ? [[1568, 0, 0.12], [1319, 0.18, 0.1]] : [[1760, 0, 0.03]];
    for (const [f, d, v] of notas) {
      const g = AC.createGain(); g.gain.setValueAtTime(0.0001, t0 + d); g.gain.exponentialRampToValueAtTime(v, t0 + d + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + (tipo ? 0.75 : 0.12)); g.connect(AC.__out);
      for (const [m, a] of [[1, 1], [2, 0.18], [3.01, 0.05]]) { const o = AC.createOscillator(); o.type = 'sine'; o.frequency.value = f * m; const og = AC.createGain(); og.gain.value = a; o.connect(og).connect(g); o.start(t0 + d); o.stop(t0 + d + 0.8); }
    }
  } catch { /* sem áudio */ }
}

/* ---------- cards do lado (aparecem conforme o assunto) ---------- */
const WX = { 0: ['☀️', 'Céu limpo'], 1: ['🌤️', 'Poucas nuvens'], 2: ['⛅', 'Parcialmente nublado'], 3: ['☁️', 'Nublado'], 45: ['🌫️', 'Neblina'], 48: ['🌫️', 'Neblina'], 51: ['🌦️', 'Garoa'], 53: ['🌦️', 'Garoa'], 55: ['🌦️', 'Garoa forte'], 61: ['🌧️', 'Chuva fraca'], 63: ['🌧️', 'Chuva'], 65: ['🌧️', 'Chuva forte'], 80: ['🌦️', 'Pancadas de chuva'], 81: ['🌧️', 'Pancadas de chuva'], 82: ['⛈️', 'Chuva muito forte'], 95: ['⛈️', 'Tempestade'], 96: ['⛈️', 'Tempestade com granizo'], 99: ['⛈️', 'Tempestade com granizo'] };
const wx = (c, day = 1) => { const w = WX[c] || WX[Math.floor(c / 10) * 10 + 1] || ['🌡️', '']; return !day && c <= 2 ? ['🌙', w[1]] : w; };
const cardT = {};
const cardEl = (id) => document.querySelector(`.card[data-c="${id}"]`); // na pilha ou solto (arrastado para outro lugar)
let CARD_QUIET = false; // card criado pela apresentação: sem voo próprio nem som (a apresentação já anima a chegada)
// cards espalhados: duas colunas (uma de cada lado da esfera); o card novo vai para o lado mais vazio.
// A esquerda fica livre quando o painel de tarefas ou o Claude minimizado estão lá.
function colunaLivre() {
  const R = $('cards'), L = $('cardsL'); const esqOcupada = $('tarefas').classList.contains('on') || $('stage').classList.contains('min') || innerWidth < 1100;
  if (esqOcupada) return R;
  const peso = (b) => [...b.children].reduce((a, x) => a + (x.classList.contains('mini') ? 0.4 : 1), 0);
  return peso(L) < peso(R) ? L : R;
}
function card(id, titulo, html) {
  let el = cardEl(id); const novo = !el; const box = novo ? colunaLivre() : el.parentElement;
  if (novo) {
    el = document.createElement('div'); el.className = 'card'; el.dataset.c = id; box.prepend(el);
    // em cada coluna: o mais novo em cima e aberto; os de baixo encolhem (clique abre de novo); no máximo 3 por lado
    while (box.children.length > 3) box.lastElementChild.remove();
    [...box.children].forEach((x, i) => x.classList.toggle('mini', x !== el && i > 0));
  }
  el.innerHTML = `<button class="x" title="Fechar">✕</button><h4>${esc(titulo)}</h4>${html}`;
  el.querySelector('.x').onclick = (e) => { e.stopPropagation(); fechaCard(el); };
  if (novo) { if (CARD_QUIET) el.style.animation = 'none'; else { som('card'); if (!(typeof SH !== 'undefined' && SH.on)) voaDoMeio(el, id === 'clima'); } }
  clearTimeout(cardT[id]); const vence = () => { if (id === 'mus' && MUS && MUS.status === 4) { cardT[id] = setTimeout(vence, 30e3); return; } fechaCard(el); }; cardT[id] = setTimeout(vence, id === 'job' ? 150e3 : 120e3);
  return el;
}
document.addEventListener('click', (e) => { const c = e.target.closest('.cards .card.mini'); if (!c || e.target.closest('button')) return; [...c.parentElement.children].forEach((x) => x.classList.toggle('mini', x !== c)); });
// card novo: nasce da esfera (um raio de luz sai dela até o lugar do card), voa em curva e pousa com um brilho na borda;
// os outros cards da coluna descem juntos, suave
function voaDoMeio(el, scan) {
  if (still()) return;
  if (scan) { el.classList.add('scan'); setTimeout(() => el.classList.remove('scan'), 2200); } // previsão: "escaneando" ao pousar
  const box = el.parentElement; const outros = [...box.children].filter((x) => x !== el); const antes = new Map(outros.map((x) => [x, x.getBoundingClientRect().top]));
  requestAnimationFrame(() => {
    for (const x of outros) { const d = antes.get(x) - x.getBoundingClientRect().top; if (d) x.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 650, delay: 120, fill: 'backwards', easing: 'cubic-bezier(.65,0,.25,1)' }); }
    const r = el.getBoundingClientRect(); const ox = innerWidth / 2, oy = innerHeight * 0.43; const esq = box.id === 'cardsL';
    const dx = ox - (r.left + r.width / 2), dy = oy - (r.top + r.height / 2);
    el.style.animation = 'none';
    el.animate([
      { transform: `translate(${dx}px,${dy}px) scale(.12)`, opacity: 0, filter: 'blur(16px) brightness(2.2)' },
      { transform: `translate(${dx * 0.42}px,${dy * 0.42 - 46}px) scale(.82) rotate(${esq ? 2 : -2}deg)`, opacity: 1, filter: 'blur(3px) brightness(1.5)', offset: 0.5 },
      { transform: 'translate(0,-4px) scale(1.015)', filter: 'blur(0) brightness(1.1)', offset: 0.82 },
      { transform: 'none', opacity: 1, filter: 'blur(0) brightness(1)' },
    ], { duration: 1150, easing: 'cubic-bezier(.22,.9,.24,1)' });
    raio(ox, oy, esq ? r.right : r.left, r.top + Math.min(r.height / 2, 60));
    const g = document.createElement('i'); g.className = 'glint'; el.appendChild(g); setTimeout(() => g.remove(), 2400);
  });
}
// raio de luz da esfera até o card (some sozinho)
function raio(x1, y1, x2, y2) {
  if (still()) return; const d = document.createElement('i'); d.className = 'raio';
  Object.assign(d.style, { left: x1 + 'px', top: y1 + 'px', width: Math.hypot(x2 - x1, y2 - y1) + 'px', transform: `rotate(${Math.atan2(y2 - y1, x2 - x1)}rad)` });
  document.body.appendChild(d); setTimeout(() => d.remove(), 1300);
}
function fechaCard(el) { if (!el || !el.isConnected) return; el.classList.add('out'); setTimeout(() => el.remove(), 450); }
// clima: busca uma vez (o slide grande e o card do lado usam os mesmos dados)
async function climaDados() {
  const c = S && S.settings.city; if (!c || c.lat == null) return null;
  const F = S.settings.unit === 'F';
  try {
    const d = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}&current=temperature_2m,weather_code,apparent_temperature,is_day,relative_humidity_2m,wind_speed_10m&hourly=temperature_2m,weather_code,precipitation_probability,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=5${F ? '&temperature_unit=fahrenheit' : ''}`)).json(); return d && d.current ? { c, d, F } : null;
  } catch { return null; } // sem internet: o Furana responde por voz mesmo assim
}
async function cardClima() { const W = await climaDados(); if (W) return cardClimaDe(W); }
function cardClimaDe(W) {
  const { c, d } = W;
  try {
    const cu = d.current; const [ic, txt] = wx(cu.weather_code, cu.is_day);
    const h0 = d.hourly.time.findIndex((t) => t >= cu.time.slice(0, 13)); const hrs = [];
    for (let i = Math.max(0, h0) + 1; hrs.length < 5 && i < d.hourly.time.length; i += 2) hrs.push(`<div>${d.hourly.time[i].slice(11, 13)}h<i>${wx(d.hourly.weather_code[i], d.hourly.is_day[i])[0]}</i><b>${Math.round(d.hourly.temperature_2m[i])}°</b></div>`);
    const lo = Math.min(...d.daily.temperature_2m_min), hi = Math.max(...d.daily.temperature_2m_max), sp = Math.max(1, hi - lo);
    const dias = d.daily.time.map((t, i) => { const nm = i === 0 ? 'Hoje' : new Date(t + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
      const a = d.daily.temperature_2m_min[i], b = d.daily.temperature_2m_max[i];
      return `<div><span>${nm}</span><span>${wx(d.daily.weather_code[i])[0]}</span><span class="bar"><i style="left:${((a - lo) / sp) * 100}%;right:${100 - ((b - lo) / sp) * 100}%"></i></span><span>${Math.round(a)}° / ${Math.round(b)}°</span></div>`; }).join('');
    return card('clima', (c.name || 'Clima').split(',')[0], `<div class="wxNow"><span class="ic">${ic}</span><div><b>${Math.round(cu.temperature_2m)}°</b><small>${txt} · sensação ${Math.round(cu.apparent_temperature)}°</small><small>💧 ${cu.relative_humidity_2m}% · 💨 ${Math.round(cu.wind_speed_10m)} km/h · ☔ ${d.daily.precipitation_probability_max[0] ?? 0}%</small></div></div><div class="wxHrs">${hrs.join('')}</div><div class="wxDays">${dias}</div>`);
  } catch { return null; }
}
function arco(p, cor) { const r = 40, L = 2 * Math.PI * r; return `<svg viewBox="0 0 96 96"><circle cx="48" cy="48" r="${r}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="6"/><circle cx="48" cy="48" r="${r}" fill="none" stroke="${cor}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${(L * p) / 100} ${L}" transform="rotate(-90 48 48)"/><text x="48" y="55" text-anchor="middle" fill="#fff" font-size="20" font-weight="300">${p}%</text></svg>`; }
async function cardPC() {
  try { const s = await api.sysinfo(); cardPCDe(s); } catch { /* */ }
}
function cardPCDe(s) {
  { return card('pc', 'Seu PC',`<div class="gauge2"><div>${arco(s.cpu, '#3AD6FF')}CPU</div><div>${arco(s.mem, '#8b7bff')}MEMÓRIA</div></div><div class="wxHrs"><div>RAM<i>🧠</i><b>${s.memUsed}/${s.memTotal} GB</b></div><div>Disco livre<i>💽</i><b>${s.diskFree} GB</b></div><div>Ligado há<i>⏱️</i><b>${s.uptime}</b></div></div>`); }
}
// música: capa grande, fundo com a capa desfocada, barra do tempo e controles (anterior / tocar-pausar / próxima)
let MUS = null, musSig = '';
const mmss = (s) => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const mPos = () => { if (!MUS || !MUS.dur) return 0; let p = MUS.pos || 0; if (MUS.status === 4 && MUS.upd) p += (Date.now() - MUS.upd) / 1000; return Math.min(MUS.dur, p); };
const SVGM = { prev: '<path d="M6 5v14M19 5 9 12l10 7z" fill="currentColor"/>', next: '<path d="M18 5v14M5 5l10 7-10 7z" fill="currentColor"/>', play: '<path d="M7 4.5v15l13-7.5z" fill="currentColor"/>', pause: '<path d="M7 4h4v16H7zM13 4h4v16h-4z" fill="currentColor"/>' };
function pintaMusica(forcar) {
  const m = MUS; if (!m || !m.ok) return; const box = cardEl('mus'); if (!box && !forcar) return;
  const sig = [m.title, m.artist, m.art, m.status].join('|');
  if (sig !== musSig || !box) {
    musSig = sig; const art = /^(https:|file:|data:)/.test(m.art || '') ? esc(m.art) : '';
    const el = card('mus', '', `<div class="bg" style="${art ? `background-image:url('${art}')` : ''}"></div><div class="in"><h4>Tocando agora${m.status === 4 ? '<span class="eq"><i></i><i></i><i></i></span>' : ''}</h4>
      <div class="row">${art ? `<img src="${art}" alt="">` : '<div class="art">🎵</div>'}<div><b>${esc(m.title || '')}</b><span>${esc(m.artist || '')}</span></div></div>
      ${m.dur ? `<div class="pb"><i data-mp></i></div><div class="tm"><span data-mt></span><span>${mmss(m.dur)}</span></div>` : ''}
      <div class="ctl"><button data-mc="prev" title="Anterior"><svg viewBox="0 0 24 24">${SVGM.prev}</svg></button><button class="pp" data-mc="toggle" title="Tocar/pausar"><svg viewBox="0 0 24 24">${m.status === 4 ? SVGM.pause : SVGM.play}</svg></button><button data-mc="next" title="Próxima"><svg viewBox="0 0 24 24">${SVGM.next}</svg></button></div>${MUSVOL >= 0 ? `<div class="mvr"><span>🔈</span><input type="range" class="mvol" min="0" max="100" value="${MUSVOL}" title="Volume da música"><span>🔊</span></div>` : ''}</div>`);
    el.classList.add('mus3'); const h = el.querySelector(':scope > h4'); if (h) h.remove();
  }
  const b = cardEl('mus'); if (!b) return;
  const i = b.querySelector('[data-mp]'); if (i && m.dur) i.style.width = (mPos() / m.dur) * 100 + '%'; const t = b.querySelector('[data-mt]'); if (t) t.textContent = mmss(mPos());
}
setInterval(() => pintaMusica(false), 1000);
api.onMusic && api.onMusic((m) => {
  const antes = MUS; MUS = m; pintaMusica(false);
  hudSegue(m, antes); // indicador à esquerda: acompanha a música (trocou, pausou, chegou a capa)
});
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-mc]'); if (b) { api.musicCmd(b.dataset.mc); som(''); return; }
  const v = e.target.closest('[data-mv]'); if (v) { api.musicCmd(Number(v.dataset.mv) > 0 ? 'musup' : 'musdown'); } // − / + do indicador: volume só da música
});
// volume da música (só do programa que está tocando, não do PC): barrinha no card
let MUSVOL = -1, mvT = null;
async function lerVolume() { try { const v = await api.musicVol(); MUSVOL = v && v.v >= 0 ? v.v : -1; } catch { MUSVOL = -1; } }
document.addEventListener('input', (e) => { if (!e.target.classList.contains('mvol')) return; MUSVOL = Number(e.target.value); clearTimeout(mvT); mvT = setTimeout(() => api.musicVol(MUSVOL), 120); });
async function cardMusica() { try { MUS = await api.getMusic(); if (MUS && MUS.ok) { await lerVolume(); musSig = ''; pintaMusica(true); } } catch { /* */ } }
/* ---------- indicador de música/volume à esquerda (no lugar do card/slide de música) ----------
   Pedido de música ("toca", "pausa", "próxima", "aumenta o som") ou volume mudando: aparece embaixo à esquerda com o ícone do
   Spotify (ou do app / do PC), a capa, o nome da música e a barra de volume deslizando do valor antigo para o novo. Some sozinho. */
const SPOTIFY_SVG = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11.5" fill="#1ed760"/><path d="M6.3 9.2c3.9-1.15 8.4-.85 11.7 1.15M6.9 12.5c3.2-.9 6.9-.6 9.7 1M7.6 15.6c2.6-.65 5.3-.45 7.5.85" fill="none" stroke="#04130a" stroke-width="1.75" stroke-linecap="round"/></svg>';
const SPK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/><path d="M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
// 06/12 (pedido do dono): enquanto a música TOCA o indicador fica na tela, com ⏮ ⏯ ⏭ e − / + do volume da música;
// pausou = some em 7 s; volume do PC/de outro app aparece um instante e volta para a música. Pedido "toca X": só aparece
// quando a música TROCA (antes mostrava em 1,3 s a que ainda estava tocando, com a capa dela).
const HUD = { t: null, v: -1, mv: -1, ate: 0, mus: false, playing: false, temp: false, ms: 0, sobre: false, espera: null, te: null };
const ehSpotify = (m) => !/(deezer|youtube|tidal|apple|amazon|chrome|edge|firefox|opera|vlc)/i.test(String((m && (m.app || m.source || m.appId)) || ''));
const VOLM_SVG = { menos: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 12h5"/></svg>', mais: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 12h5M19 9.5v5"/></svg>' };
function hudMonta() {
  const el = $('mhud'); if (el.firstChild) return el;
  el.innerHTML = '<div class="mhIc"><div class="mhArt"></div><span class="mhBadge"></span><i class="mhRing"></i></div><div class="mhTx"><b></b><span></span></div><div class="mhEq"><i></i><i></i><i></i><i></i><i></i></div><div class="mhVol"><div class="mhBar"><s></s><i></i></div><em></em></div>'
    + `<div class="mhCtl"><button class="mv" data-mv="-1" title="Abaixar a música">${VOLM_SVG.menos}</button><button data-mc="prev" title="Anterior"><svg viewBox="0 0 24 24">${SVGM.prev}</svg></button><button class="pp" data-mc="toggle" title="Tocar/pausar"><svg viewBox="0 0 24 24">${SVGM.pause}</svg></button><button data-mc="next" title="Próxima"><svg viewBox="0 0 24 24">${SVGM.next}</svg></button><button class="mv" data-mv="1" title="Aumentar a música">${VOLM_SVG.mais}</button></div>`;
  el.addEventListener('mouseenter', () => { HUD.sobre = true; clearTimeout(HUD.t); }); el.addEventListener('mouseleave', () => { HUD.sobre = false; hudAgenda(); });
  return el;
}
function hudLiga(on) { const el = $('mhud'); el.classList.toggle('on', on); document.body.classList.toggle('mhOn', on); if (!on) { HUD.mus = false; HUD.temp = false; } }
function hud(o) {
  const el = hudMonta(); const arte = /^(https:|file:|data:)/.test(o.art || '') ? o.art : '';
  // a barra mostra o volume DA MÚSICA quando mostra a música (HUD.mv); depois de mostrar o do PC/de outro app, volta para ele
  let to = o.to, from = o.from; if (o.mus && !(to >= 0) && HUD.mv >= 0 && HUD.v !== HUD.mv) { to = HUD.mv; from = HUD.mv; }
  el.classList.toggle('spot', !!o.spot); el.classList.toggle('pc', !!o.pc); el.classList.toggle('tocando', !!o.playing); el.classList.toggle('semvol', !(to >= 0) && !(o.mus ? HUD.mv >= 0 : HUD.v >= 0));
  el.classList.toggle('mus', !!o.mus); const pp = el.querySelector('.mhCtl .pp svg'); if (pp) pp.innerHTML = o.playing ? SVGM.pause : SVGM.play;
  const art = el.querySelector('.mhArt'); art.style.backgroundImage = arte ? `url("${arte.replace(/"/g, '%22')}")` : '';
  art.innerHTML = arte ? '' : o.spot ? SPOTIFY_SVG : /^data:image\//.test(o.icon || '') ? `<img src="${esc(o.icon)}" alt="">` : SPK_SVG;
  el.querySelector('.mhBadge').innerHTML = arte && o.spot ? SPOTIFY_SVG : '';
  el.querySelector('.mhTx b').textContent = o.title || ''; el.querySelector('.mhTx span').textContent = o.sub || '';
  if (to >= 0) { hudVol(from, to); if (o.mus) HUD.mv = to; }
  if (!o.quieto) { const ring = el.querySelector('.mhRing'); ring.classList.remove('on'); void ring.offsetWidth; ring.classList.add('on'); }
  if (!el.classList.contains('on') && !still()) som('');
  hudLiga(true); HUD.mus = !!o.mus; HUD.playing = !!o.playing; HUD.temp = !!o.temp; HUD.ms = o.ms || 0; HUD.ate = Date.now() + (o.ms || 5500);
  hudAgenda();
}
// quando o indicador some: música tocando = fica; pausada = 7 s; volume (PC, app, barrinha da música) = 3,5 s e volta para a música tocando
function hudAgenda() {
  clearTimeout(HUD.t); if (HUD.sobre) return;
  if (HUD.mus && !HUD.temp && HUD.playing) return;
  const ms = HUD.temp ? 3500 : HUD.mus ? Math.max(HUD.ms || 0, 7000) : (HUD.ms || 5500);
  HUD.t = setTimeout(() => { if (MUS && MUS.ok && MUS.status === 4 && liberado) hud(hudDeMusica(MUS, { quieto: true })); else hudLiga(false); }, ms);
}
// a música mudou (vem do leitor de música): troca de faixa, pausa, capa que chegou depois
function hudSegue(m, antes) {
  if (!liberado) return; const on = $('mhud').classList.contains('on');
  if (!m || !m.ok) { if (on && HUD.mus) hudLiga(false); return; }
  const trocou = !antes || !antes.ok || antes.title !== m.title || antes.artist !== m.artist; const st = !antes || antes.status !== m.status;
  // aparecendo agora sem saber o volume da música: lê o volume junto (hudMusica)
  const mostra = () => { if (HUD.mv >= 0) hud(hudDeMusica(m)); else hudMusica(); };
  if (HUD.espera) { if ((m.title + '|' + m.status) !== HUD.espera.sig) { HUD.espera = null; clearTimeout(HUD.te); mostra(); } return; }
  if (on && HUD.mus && !HUD.temp) { if (trocou || st) hud(hudDeMusica(m)); else if (antes && antes.art !== m.art) hud(hudDeMusica(m, { quieto: true })); return; }
  if (!on && m.status === 4 && (trocou || st)) mostra(); // começou a tocar com ele fechado: aparece e fica
}
// pedido de voz sobre música: "toca X", "próxima", "pausa" → espera a música mudar; volume → o próprio aviso de volume mostra
function hudEspera(t) {
  if (/\b(volume|som|aumenta|aumente|abaixa|abaixe|diminui|diminua|sobe|baixa|mais alto|mais baixo|muta|silencia)\b/i.test(t)) return;
  if (!/\b(toca|tocar|toque|coloca|coloque|bota|bote|p[oõ]e|ponha|pula|pular|passa|passar|pr[oó]xima|avan[cç]a|volta|voltar|anterior|pausa|pausar|para a m[uú]sica|continua|continuar|despausa|retoma|play|solta)\b/i.test(t)) { setTimeout(() => hudMusica(), 1300); return; }
  HUD.espera = { sig: MUS && MUS.ok ? MUS.title + '|' + MUS.status : '' };
  clearTimeout(HUD.te); HUD.te = setTimeout(() => { if (HUD.espera) { HUD.espera = null; hudMusica(); } }, 12000); // não mudou nada: mostra como está
}
function hudVol(from, to) {
  const el = $('mhud'); const bar = el.querySelector('.mhBar i'), rastro = el.querySelector('.mhBar s'), em = el.querySelector('.mhVol em');
  const a = from >= 0 ? from : HUD.v >= 0 ? HUD.v : to; HUD.v = to; el.classList.remove('semvol');
  rastro.style.width = a + '%'; // onde estava (fica um rastro apagado)
  bar.style.transition = 'none'; bar.style.width = a + '%'; void bar.offsetWidth; bar.style.transition = ''; bar.style.width = to + '%';
  el.classList.toggle('sobe', to > a); el.classList.toggle('desce', to < a);
  const ini = performance.now(); const f = (t) => { const k = Math.min(1, (t - ini) / 750); em.textContent = Math.round(a + (to - a) * (1 - Math.pow(1 - k, 3))) + '%'; if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f);
}
function hudDeMusica(m, extra) {
  return { mus: true, spot: ehSpotify(m), art: m.art, title: m.title || 'Música', sub: (m.status === 4 ? '' : 'Pausado · ') + (m.artist || ''), playing: m.status === 4, ...extra };
}
async function hudMusica(ms) {
  try { MUS = await api.getMusic(); } catch { /* */ } if (!MUS || !MUS.ok) return;
  let v = -1; try { const r = await api.musicVol(); v = r && r.v >= 0 ? r.v : -1; } catch { /* */ }
  hud(hudDeMusica(MUS, { to: v, from: HUD.mv >= 0 ? HUD.mv : v, ms }));
}
// volume mudou (pedido de voz, rotina ou na mão): vem do app principal
let lastVolAt = 0;
function hudVolEv(e) {
  if (!e || !e.at || e.at === lastVolAt) return; lastVolAt = e.at; if (Date.now() - e.at > 8000) return;
  if (e.pc) { hud({ pc: true, temp: true, title: 'Volume do PC', sub: e.to === 0 ? 'Mudo' : 'Todos os sons', from: e.from, to: e.to }); return; }
  if (e.mus && MUS && MUS.ok) { hud(hudDeMusica(MUS, { temp: true, spot: !e.icon || ehSpotify(MUS), from: e.from, to: e.to, sub: `Volume do ${e.label || 'Spotify'}` })); return; }
  hud({ temp: true, spot: !e.icon && /spotify/i.test(e.app || e.label || ''), icon: e.icon, title: e.label || e.app || 'Volume', sub: 'Volume do app', from: e.from, to: e.to });
}
function topico(t) {
  t = String(t || '').toLowerCase();
  if (/bom dia|boa tarde|boa noite|resumo do (meu )?dia|meu dia|rotina|fechar o dia/.test(t)) return 'dia';
  if (/tarefa|afazer|pend[eê]ncia|o que (eu )?(tenho|preciso) (pra|para|de) fazer|to-?do/.test(t)) return 'tarefas';
  if (/\b(verifica|verificar|verifique|escaneia|escanear|analisa|analisar|limpa|limpar|otimiza|otimizar)\b.*\b(pc|computador|m[aá]quina|notebook)\b/.test(t)) return 'pcscan';
  if (/clima|tempo\b|temperatura|previs|chov|chuva|calor|frio|graus/.test(t)) return 'clima';
  if (/\bpc\b|computador|desempenho|cpu|mem[oó]ria|processador/.test(t)) return 'pc';
  if (/m[uú]sica|toca|tocando|spotify|playlist|pausa|pr[oó]xima|volta a m/.test(t)) return 'mus';
  if (/not[ií]cia/.test(t)) return 'news';
  return '';
}
let esperaTxt = 0;
// pedidos de construir (vão para o painel do Claude, não ganham card de resposta)
const CONSTRUIR = /\b(?:faz|fa[cç]a|fazer|cria|crie|criar|monta|monte|montar|constr[oó]i|construa|construir|gera|gere|gerar|desenvolve|desenvolva|programa|programe)\b[^.?!]{0,60}?\b(?:landing\s*page|landpage|site|website|p[aá]gina|app\b|aplicativo|sistema|jogo|game|script|c[oó]digo|html|portf[oó]lio|loja|dashboard|calculadora|formul[aá]rio)\b|\bclaude\b/i;
function cardsDe(t, at) {
  const tp = topico(t);
  // tudo que tem apresentação própria abre grande no meio e depois vai para o lado (jarvis-show.js); sem ela, vira card direto
  if (tp === 'dia') { if (typeof briefing === 'function') briefing(); else cardClima(); }
  else if (tp === 'tarefas') { if (typeof painelTarefas === 'function') painelTarefas(true); }
  else if (tp === 'clima') { if (typeof showClima === 'function') showClima(); else cardClima(); }
  else if (tp === 'pc') { if (typeof showPC === 'function') showPC(); else cardPC(); }
  else if (tp === 'mus') hudEspera(t); // sem card nem slide grande: só o indicador à esquerda (quando a música mudar)
  // todo pedido ganha o card do que ele está fazendo — menos os que já têm apresentação própria
  if (!/timer|cron[oô]metro|temporizador|me avisa em|despertador/i.test(t) && !CONSTRUIR.test(t) && !['clima', 'pc', 'mus', 'dia', 'news', 'tarefas', 'pcscan'].includes(tp)) jobNovo(t, at);
}
// timer / cronômetro: anel grande contando, barulhinho e pulso vermelho quando acaba
let TIM = null, timSig = '';
function cardTimer(c) {
  const sig = (c.endAt || 0) + '|' + (c.startAt || 0); if (sig === timSig) return; timSig = sig; TIM = { ...c, tocou: false };
  const R = 62, L = 2 * Math.PI * R;
  const el = card('timer', (c.stopwatch ? 'Cronômetro' : 'Timer') + (c.name ? ' · ' + c.name : ''), `<div class="tmr"><svg viewBox="0 0 150 150"><circle cx="75" cy="75" r="${R}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="8"/><circle class="arc" cx="75" cy="75" r="${R}" fill="none" stroke="url(#tg)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${L} ${L}" transform="rotate(-90 75 75)"/><defs><linearGradient id="tg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3AD6FF"/><stop offset="1" stop-color="#8b7bff"/></linearGradient></defs></svg><div class="tv"><b data-tt>--:--</b><span data-tl>${c.stopwatch ? 'correndo' : 'restante'}</span></div></div>${c.stopwatch ? '' : `<div class="tfim">Termina às ${new Date(c.endAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</div>`}`);
  el.classList.add('tmrc'); el.dataset.len = L;
}
const relogio = (ms) => { const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
setInterval(() => {
  const el = cardEl('timer'); if (!el || !TIM) return; const L = Number(el.dataset.len);
  const left = TIM.stopwatch ? Date.now() - (TIM.startAt || Date.now()) : (TIM.endAt || 0) - Date.now();
  const tt = el.querySelector('[data-tt]'); if (tt) tt.textContent = relogio(left); const h4 = el.querySelector('h4'); if (h4) h4.dataset.t = relogio(left);
  const arc = el.querySelector('.arc'); if (arc) arc.style.strokeDashoffset = TIM.stopwatch ? ((Date.now() / 1000) % 60) / 60 * -L + L : TIM.total ? (1 - Math.max(0, left) / TIM.total) * L : 0;
  if (!TIM.stopwatch && left <= 0 && !TIM.tocou) { TIM.tocou = true; el.classList.add('acabou'); const tl = el.querySelector('[data-tl]'); if (tl) tl.textContent = 'acabou!'; [0, 700, 1400].forEach((d) => setTimeout(() => som('alarme'), d)); }
}, 250);
// card "tarefa": mostra o pedido, o que ele está fazendo agora (pesquisando, abrindo…) e depois a resposta com as fontes
let JOB = null, jobSig = '';
function jobNovo(t, at) { const o = cardEl('job'); if (o) o.remove(); JOB ={ q: t, at, steps: [['🧠', 'Entendendo o pedido']], done: false, text: '', src: [], img: '' }; jobSig = ''; jobPinta(); }
function jobTick(k) {
  if (!JOB) return;
  if (V.work && V.work.label) { const l = V.work.label; if (!JOB.steps.some((s) => s[1] === l)) JOB.steps.push([V.work.icon || '⚙️', l]); }
  else if (V.busy && JOB.steps.length === 1 && Date.now() - JOB.at > 1200) JOB.steps.push(['🔎', 'Pesquisando']);
  if (k && k.at >= JOB.at && !JOB.done) { JOB.done = true; JOB.text = k.text; JOB.src = V.src || []; JOB.img = /^https:\/\//.test(V.img || '') ? V.img : ''; }
  jobPinta();
}
function jobPinta() {
  const j = JOB; if (!j) return; const sig = j.steps.length + '|' + j.done + '|' + (j.src || []).length; if (sig === jobSig) return; jobSig = sig;
  const passos = j.steps.map((s, i) => `<div class="${!j.done && i === j.steps.length - 1 ? 'now' : 'ok'}"><span>${!j.done && i === j.steps.length - 1 ? '<i class="sp"></i>' : '✓'}</span>${esc(s[0])} ${esc(s[1])}</div>`).join('') + (j.done ? '<div class="ok"><span>✓</span>💬 Respondido</div>' : '');
  const fim = j.done ? `${j.img ? `<img class="jimg" src="${esc(j.img)}" alt="">` : ''}<div class="txt2">${esc(String(j.text).slice(0, 420))}</div>${(j.src || []).length ? `<div class="jsrc">${j.src.map((s) => `<button data-url="${esc(s.url || '')}" title="${esc(s.title || '')}">${esc(s.host || '')}</button>`).join('')}</div>` : ''}` : '';
  const el = card('job', j.done ? 'Resposta' : 'Fazendo agora', `<div class="jq">“${esc(j.q)}”</div><div class="jst">${passos}</div>${fim}`);
  el.classList.toggle('busy', !j.done); const im = el.querySelector('.jimg'); if (im) im.addEventListener('error', () => im.remove());
}
document.addEventListener('click', (e) => { const b = e.target.closest('.jsrc [data-url], #hist a[data-url]'); if (b && /^https?:/.test(b.dataset.url)) { e.preventDefault(); api.openExternal && api.openExternal(b.dataset.url); } });
// notícias: foto grande da principal + lista com miniatura, manchete e fonte
let newsSig = '';
function cardNoticias(c) {
  const L = (c.items || []).filter((n) => n && n.t); if (!L.length) return; const sig = L.map((n) => n.t).join('|'); if (sig === newsSig) return; newsSig = sig;
  const h = L[0], img = (u) => (/^https:\/\//.test(u || '') ? esc(String(u).replace(/&w=\d+&h=\d+&c=\d+/, '') + '&w=640&h=360&c=7&rs=1&p=0') : ''); // recortada, sem bordas
  const top = `<div class="nwTop${img(h.img) ? '' : ' noimg'}">${img(h.img) ? `<img src="${img(h.img)}" alt="">` : ''}<div class="ov"><small>${esc(h.src || 'Destaque')}</small><b>${esc(h.t)}</b></div></div>${h.d ? `<div class="nwD">${esc(h.d)}</div>` : ''}`;
  const rest = L.slice(1, 5).map((n, i) => `<div style="animation-delay:${0.15 + i * 0.09}s">${img(n.img) ? `<img src="${img(n.img)}" alt="">` : '<i>📰</i>'}<div><b>${esc(n.t)}</b><span>${esc(n.src || '')}</span></div></div>`).join('');
  card('news', 'Notícias · ' + new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', ''), top + `<div class="nwL">${rest}</div>`);
  const el = cardEl('news'); if (el) el.classList.add('news');
  // foto que não carrega: some (na principal) ou vira ícone (na lista) — sem onerror no HTML, que a CSP bloqueia
  if (el) el.querySelectorAll('img').forEach((im) => im.addEventListener('error', () => { if (im.closest('.nwTop')) { im.closest('.nwTop').classList.add('noimg'); im.remove(); } else { const i = document.createElement('i'); i.textContent = '📰'; im.replaceWith(i); } }));
  esperaTxt = 0; return el;
}
let lastCU = 0, lastCK = 0, eraTalk = false, lastClaudeAt = 0;
function cardsTick() {
  eraTalk = V.mode === 'talk'; // o som de "comecei a ouvir" vem do próprio microfone (voice.js); aqui não repete (no "ouvindo sempre" ele reabre o tempo todo)
  const L2 = V.log || []; const u = [...L2].reverse().find((m) => m.role === 'user'); const k = [...L2].reverse().find((m) => m.role === 'kobi');
  if (u && u.at !== lastCU) { lastCU = u.at; if (lastCU > Date.now() - 120e3) cardsDe(u.text, u.at); }
  // notícias, cotação e resumos: a resposta vira um card para ler com calma
  if (V.card && V.card.type === 'news' && V.card.items) { if (typeof showNoticias === 'function') showNoticias(V.card); else cardNoticias(V.card); }
  if (V.card && V.card.type === 'timer') cardTimer(V.card);
  if (typeof scanTick === 'function') scanTick(V.scan); // verificação do PC acontecendo: mostra no meio da tela
  if (V.claude && V.claude.at !== lastClaudeAt) { lastClaudeAt = V.claude.at; if (Date.now() - V.claude.at < 20000) claudeVoz(V.claude); } // "faz uma landing page…" pela voz
  jobTick(k && k.at >= (u ? u.at : 0) ? k : null);
  if (k && k.at !== lastCK) lastCK = k.at;
}
// música tocando com a tela aberta: o indicador à esquerda aparece um instante
setTimeout(async () => { try { MUS = await api.getMusic(); if (MUS && MUS.ok && MUS.status === 4 && liberado) hudMusica(6000); } catch { /* */ } }, 2500);
api.onImm && api.onImm((v) => { V = { ...V, ...v }; paintStatus(); if (v.volEv) hudVolEv(v.volEv); if (liberado) { paintSub(); paintHist(); cardsTick(); } });

/* ---------- comando ---------- */
function ask(t) { t = String(t || '').trim(); if (!t || !liberado) return; if (claudeMode) { askClaude(t); return; } api.immAsk(t); $('q').value = ''; $('q').blur(); }

/* ---------- Claude Code: pede algo (ex.: "faz uma landing page") e mostra ele construindo, com a página aparecendo ao vivo ---------- */
let claudeMode = false, CL = null;
const PH = 'Fale com o Furana ou digite aqui…';
function setClaude(on) { claudeMode = !!on; $('claudeB').classList.toggle('on', claudeMode); document.body.classList.toggle('claude', claudeMode); $('q').placeholder = claudeMode ? 'Peça pro Claude… ex.: faz uma landing page de barbearia' : PH; if (claudeMode) $('q').focus(); }
$('claudeB').addEventListener('click', () => { const st = $('stage'); if (st.classList.contains('min') || (CL && CL.run)) { claudeAbre(); return; } setClaude(!claudeMode); });
// painel do Claude: aberto grande no meio, minimizado flutuando à esquerda (a página continua aparecendo) ou fechado.
// Aberto, a voz vai direto para o Claude (o entalho sabe pelo "claude:on"); minimizado/fechado, volta para o Furana
function flipBox(mudar) {
  const el = $('stage').querySelector('.stBox'); const a = el.getBoundingClientRect(); mudar(); const b = el.getBoundingClientRect();
  if (still() || !a.width || !b.width || !$('stage').classList.contains('on')) return;
  el.animate([{ transformOrigin: '0 0', transform: `translate(${a.left - b.left}px,${a.top - b.top}px) scale(${a.width / b.width},${a.height / b.height})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: 560, easing: 'cubic-bezier(.65,0,.25,1)' });
}
function claudeAbre() { const st = $('stage'); const era = st.classList.contains('on'); if (!era) { st.classList.remove('min'); st.classList.add('on'); } else flipBox(() => st.classList.remove('min')); api.immAct && api.immAct('claude:on'); }
function claudeMin() { const st = $('stage'); if (!CL) { claudeFecha(); return; } flipBox(() => st.classList.add('min')); api.immAct && api.immAct('claude:off'); setClaude(false); }
function claudeFecha() { const st = $('stage'); st.classList.remove('on', 'min'); api.immAct && api.immAct('claude:off'); setClaude(false); }
function claudeVoz(c) { if (c.cmd === 'min') { claudeMin(); return; } setClaude(true); if (c.text) askClaude(c.text); else claudeAbre(); }
$('stage').querySelector('.stBox').addEventListener('click', (e) => { if ($('stage').classList.contains('min') && !e.target.closest('#stX')) claudeAbre(); });
function stepAdd(ic, txt, cls) {
  const s = $('steps'); const last = s.lastElementChild;
  if (!cls && last && !last.classList.contains('say') && last.dataset.k === txt.replace(/….*$/, '')) { last.lastChild.textContent = txt; return; }
  const d = document.createElement('div'); if (cls) d.className = cls; d.dataset.k = txt.replace(/….*$/, ''); d.innerHTML = `<span>${esc(ic)}</span><span></span>`; d.lastChild.textContent = txt; s.appendChild(d); s.scrollTop = 1e9;
}
async function askClaude(t) {
  $('q').value = ''; $('q').blur();
  if (CL && CL.run) { claudeAbre(); stepAdd('⏳', 'Espere ele terminar este pedido — depois eu mando o próximo.'); return; }
  CL = { run: true, html: '', file: '', web: null, lastPrev: 0 };
  const pv = document.querySelector('.stPrev'); pv.classList.remove('feito'); pv.classList.add('building');
  $('stAsk').textContent = t; $('steps').innerHTML = ''; $('code').textContent = ''; $('stFt').className = 'stFt'; $('stFt').innerHTML = '';
  const fr = $('prev'); fr.removeAttribute('src'); fr.setAttribute('sandbox', ''); fr.srcdoc = ''; $('prevEmpty').style.display = ''; $('prevName').textContent = 'prévia';
  $('stStep').textContent = 'Pensando…'; $('stage').classList.add('run'); claudeAbre(); som('card');
  let r; try { r = await api.agentChat('claude', t); } catch (e) { r = { ok: false, error: 'Não consegui falar com o Claude Code.' }; }
  CL.run = false; $('stage').classList.remove('run'); pv.classList.remove('building'); if (r && r.ok) { pv.classList.add('feito'); setTimeout(() => pv.classList.remove('feito'), 1800); }
  const ft = $('stFt'); ft.classList.add('on');
  if (!r || !r.ok) { $('stStep').textContent = 'Não deu certo'; ft.innerHTML = `<p class="err">${esc((r && r.error) || 'O Claude Code não respondeu.')}</p><button id="ftClose">Fechar</button>`; }
  else {
    const web = (r.files || []).find((f) => f.web) || CL.web; const f0 = web || (r.files || [])[0];
    $('stStep').textContent = 'Pronto ✓'; som('pronto');
    ft.innerHTML = `<p>${esc(r.text || 'Pronto.')}</p>${f0 ? `<button class="pri" id="ftOpen">${web ? 'Abrir no navegador' : 'Abrir'}</button><button id="ftDir">Abrir pasta</button>` : ''}<button id="ftClose">Fechar</button>`;
    if (web) { fr.removeAttribute('srcdoc'); fr.setAttribute('sandbox', 'allow-scripts'); fr.src = 'file:///' + web.path.replace(/\\/g, '/'); $('prevEmpty').style.display = 'none'; $('prevName').textContent = web.name; }
    if (f0) { $('ftOpen').onclick = () => api.agentOpen(f0.path); $('ftDir').onclick = () => api.agentOpen(f0.path, true); }
  }
  const c = $('ftClose'); if (c) c.onclick = () => claudeMin();
}
api.onAgentProg && api.onAgentProg((p) => {
  if (!CL || !CL.run) return;
  if (p.step) { $('stStep').textContent = p.step[1] + '…'; stepAdd(p.step[0], p.step[1]); }
  if (p.say) stepAdd('💬', p.say, 'say');
  if (p.file && p.file.web) CL.web = p.file;
  if (p.code && p.code.text != null) {
    const txt = p.code.text; const lines = txt.split('\n'); $('code').textContent = lines.slice(-60).join('\n');
    // página sendo escrita: mostra o HTML parcial ao vivo (o navegador desenha o que já chegou)
    if (/\.html?$/i.test(p.code.name || '') && Date.now() - CL.lastPrev > 700) { CL.lastPrev = Date.now(); const fr = $('prev'); fr.removeAttribute('src'); fr.setAttribute('sandbox', ''); fr.srcdoc = txt; $('prevEmpty').style.display = 'none'; $('prevName').textContent = p.code.name + ' · construindo…'; }
  }
});
$('stStop').addEventListener('click', () => api.agentStop());
$('stX').addEventListener('click', (e) => { e.stopPropagation(); if ($('stage').classList.contains('min')) claudeFecha(); else claudeMin(); }); // ✕ grande = minimiza à esquerda; ✕ minimizado = fecha
$('q').addEventListener('keydown', (e) => { if (e.key === 'Enter') ask($('q').value); });
$('mic').addEventListener('click', () => api.kobiTalk());
// atalhos do que ele faz: ícones de traço fino (mesmo estilo), um toque e ele já faz; os que precisam de detalhe preenchem a linha
const IC = {
  dia: '<path d="M12 3v2M12 19v2M5 12H3M21 12h-2M6.3 6.3 4.9 4.9M19.1 19.1l-1.4-1.4M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4"/><circle cx="12" cy="12" r="4"/>',
  clima: '<path d="M7 18h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6.1 11.2 3.5 3.5 0 0 0 7 18z"/>',
  news: '<rect x="3" y="5" width="15" height="15" rx="2"/><path d="M18 9h2a1 1 0 0 1 1 1v8a2 2 0 0 1-4 0M7 9h7M7 13h7M7 17h4"/>',
  musica: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  pc: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  agenda: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  lembrete: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0"/>',
  busca: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  app: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  dolar: '<path d="M12 2v20M17 6.5C16 5 14.3 4.5 12 4.5c-2.8 0-4.5 1.3-4.5 3.3 0 4.7 9.5 2.5 9.5 7.6 0 2.1-2 3.6-5 3.6-2.4 0-4.2-.8-5.2-2.4"/>',
};
function sugestoes() {
  const h = new Date().getHours();
  const out = [['dia', h < 12 ? 'Bom dia' : h < 18 ? 'Meu dia' : 'Fechar dia', h < 18 ? 'me dá um resumo do meu dia: clima, agenda e notícias' : 'o que ficou pendente hoje e o que tenho amanhã?'],
    ['clima', 'Clima', 'como vai estar o tempo hoje e nos próximos dias?'], ['news', 'Notícias', 'quais as notícias mais importantes de hoje?'], ['musica', 'Música', 'toca uma música'],
    ['pc', 'Meu PC', 'como está o desempenho do meu PC?'], ['agenda', 'Agenda', 'o que tenho na agenda hoje?'], ['dolar', 'Cotação', 'qual a cotação do dólar e do euro hoje?'],
    ['lembrete', 'Lembrete', '', 'me lembra de '], ['busca', 'Pesquisar', '', 'pesquisa '], ['app', 'Abrir', '', 'abre o ']];
  $('sug').innerHTML = out.map(([i, l, q, f], n) => `<button ${q ? `data-ask="${esc(q)}"` : `data-fill="${esc(f)}"`} style="animation-delay:${(n * 0.04).toFixed(2)}s"><span class="o"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${IC[i]}</svg></span>${esc(l)}</button>`).join('');
}
document.addEventListener('mousedown', (e) => {
  const b = e.target.closest('[data-ask]'); if (b) { e.preventDefault(); ask(b.dataset.ask); return; }
  const f = e.target.closest('[data-fill]'); if (f) { e.preventDefault(); const q = $('q'); q.value = f.dataset.fill; q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
});
// ouvindo sempre: lembra a escolha (padrão ligado) e avisa o entalho
let live = true; try { live = localStorage.getItem('jarvisLive') !== '0'; } catch { /* */ }
function setLive(on) { live = !!on; try { localStorage.setItem('jarvisLive', live ? '1' : '0'); } catch { /* */ } $('live').classList.toggle('on', live); if (liberado) api.immLive && api.immLive(live); }
$('live').addEventListener('click', () => { setLive(!live); som(live ? 'ouvir' : ''); });
$('live').classList.toggle('on', live);

/* ---------- relógio e ligações ---------- */
function clock() { $('clk').textContent = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); }
api.onState((s) => { S = s; document.body.classList.toggle('still', still()); });
(async () => { S = await api.getState(); document.body.classList.toggle('still', still()); sugestoes(); paintStatus(); await checarVoz(); if (liberado && typeof avisoMemoria === 'function') avisoMemoria(); })();
clock(); setInterval(clock, 10e3); setInterval(sugestoes, 30 * 60e3); setInterval(checarVoz, 5 * 60e3);
$('close').addEventListener('click', () => api.immClose());
// Esc: pula a apresentação → minimiza o Claude → fecha o aviso/histórico → sai do modo
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (typeof SH !== 'undefined' && SH.on) { showPula(); return; }
  const st = $('stage'); if (st.classList.contains('on') && !st.classList.contains('min')) { claudeMin(); return; }
  const av = $('aviso'); if (av && av.classList.contains('on')) { av.classList.remove('on'); return; }
  if ($('hist').classList.contains('on')) $('hist').classList.remove('on'); else api.immClose();
});
