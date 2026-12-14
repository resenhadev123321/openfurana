// Tela de proteção do Furana: reconhece seu rosto pela webcam; se não der, senha numérica.
const $ = (id) => document.getElementById(id);
const Q = new URLSearchParams(location.search); const IS_MAIN = Q.get('main') !== '0';
let S = null, LOOK = {}, faces = [], stream = null, done = false, pin = '', okStreak = 0;

function clock() { const d = new Date(); $('hh').textContent = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); $('dd').textContent = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }); }
setInterval(clock, 1000); clock();
function kobi(mood, size = 96) { try { const h = KOBI.svg({ ...LOOK, size, mood, uid: 'lk' + size, blink: true }); $('kobi').innerHTML = h; $('kobi2').innerHTML = KOBI.svg({ ...LOOK, size: 80, mood, uid: 'lk2', blink: true }); } catch { /* */ } }
const say = (m, s) => { $('msg').textContent = m; if (s != null) $('sub').textContent = s; };

/* ---------- senha ---------- */
const MAXP = 8;
$('pad').innerHTML = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'ok'].map((k) => `<button data-k="${k}" class="${k === 'ok' ? 'ok' : ''}">${k === 'ok' ? 'OK' : k}</button>`).join('');
function drawDots() { $('dots').innerHTML = Array.from({ length: Math.max(4, pin.length) }, (_, i) => `<i class="${i < pin.length ? 'on' : ''}"></i>`).join(''); }
function pinMode() { document.body.classList.add('pinmode'); kobi('happy'); say('Digite sua senha', 'Use o teclado ou toque nos números'); drawDots(); }
async function tryPin() {
  if (!pin) return; const r = await api.lockPin(pin); pin = ''; drawDots();
  if (r && r.ok) return welcome();
  $('dots').classList.remove('shake'); void $('dots').offsetWidth; $('dots').classList.add('shake'); kobi('cry');
  if (r && r.wait) say('Muitas tentativas 😬', `Espere ${r.wait} segundos e tente de novo`); else say('Senha errada', r && r.left ? `Você ainda tem ${r.left} tentativa(s)` : '');
}
function key(k) {
  if (done) return;
  if (!document.body.classList.contains('pinmode')) pinMode();
  if (/^\d$/.test(k) && pin.length < MAXP) pin += k; else if (k === '⌫') pin = pin.slice(0, -1); else if (k === 'ok') return tryPin();
  drawDots();
}
$('pad').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) key(b.dataset.k); });
document.addEventListener('keydown', (e) => {
  if (!IS_MAIN) return;
  if (/^\d$/.test(e.key)) key(e.key); else if (e.key === 'Backspace') key('⌫'); else if (e.key === 'Enter') key('ok');
  if (e.key === 'Escape' || (e.altKey && e.key === 'F4')) e.preventDefault();
});
$('usepin').onclick = pinMode;
$('usecam').onclick = () => { document.body.classList.remove('pinmode'); pin = ''; okStreak = 0; say('Olhe para a câmera 👀', 'Estou te procurando…'); kobi('happy'); };
const _pinMode = pinMode; // no modo senha, se a câmera funciona, dá para voltar ao rosto
pinMode = function () { _pinMode(); $('usecam').style.display = stream && faces.length ? '' : 'none'; };

/* ---------- rosto ---------- */
async function welcome() {
  if (done) return; done = true; document.body.classList.add('ok'); kobi('love');
  say(`Oi${S && S.settings.userName ? ', ' + S.settings.userName : ''}! 💚`, 'Bem-vindo de volta');
  KFace.stop(stream);
  setTimeout(() => document.body.classList.add('bye'), 700);
  setTimeout(() => api.lockFaceOk(), 1150);
}
async function faceLoop() {
  const v = $('v'); let tries = 0;
  while (!done) {
    if (document.body.classList.contains('pinmode')) { await new Promise((r) => setTimeout(r, 400)); continue; }
    let r = null; try { r = await KFace.describe(v); } catch { /* */ }
    if (!r) { okStreak = 0; document.body.classList.remove('no'); if (++tries % 8 === 0) say('Olhe para a câmera 👀', 'Chegue um pouco mais perto e deixe o rosto iluminado'); kobi('idle'); }
    else {
      const dist = KFace.match(r.d, faces);
      if (dist < KFace.THRESHOLD) { if (++okStreak >= 2) return welcome(); say('Reconhecendo…', ''); kobi('surprised'); }
      else { okStreak = 0; document.body.classList.add('no'); say('Hmm, não te reconheci 🤔', 'Tente de novo ou use a senha'); kobi('think'); setTimeout(() => document.body.classList.remove('no'), 900); }
    }
    await new Promise((res) => setTimeout(res, 180));
  }
}
(async () => {
  S = await api.getState(); LOOK = S.settings.kobi || {};
  document.documentElement.style.setProperty('--acc', (S.settings.notchCfg && S.settings.notchCfg.accent) || '#A855F7');
  kobi('happy');
  if (!IS_MAIN) { $('stage').innerHTML = `<div class="other">${KOBI.svg({ ...LOOK, size: 110, mood: 'happy', uid: 'o' })}<div class="msg">Desbloqueie na tela principal</div></div>`; return; }
  faces = await api.lockFaces();
  if (!faces.length) { document.body.classList.add('nocam'); return pinMode(); }
  try {
    say('Olhe para a câmera 👀', 'Ligando a câmera…');
    stream = await KFace.camera($('v'), (S.settings.faceLock || {}).camId || undefined);
    say('Olhe para a câmera 👀', 'Preparando o reconhecimento…');
    await KFace.load(); say('Olhe para a câmera 👀', 'Estou te procurando…');
    faceLoop();
  } catch (e) {
    document.body.classList.add('nocam'); $('nocamTxt').textContent = 'Não consegui usar a câmera'; pinMode(); say('Não consegui usar a câmera 📷', 'Digite sua senha');
  }
})();
