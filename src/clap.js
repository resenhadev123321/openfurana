// Detector de "duas palmas" no som do microfone (usado pelo voice.js; também roda no Node para os testes).
// Medido nas palmas reais do dono (microfone com eco/ruído/ganho automático do Windows): uma palma de verdade NÃO
// é um estalo limpo — vem com repiques a cada ~70 ms e uma cauda de eco. Por isso ele olha o GRUPO inteiro:
//  - o grupo começa com um estalo forte saindo do silêncio (bem acima do som de fundo, medido o tempo todo);
//  - dentro do grupo conta os estalos (subida brusca em ≤ 15 ms, com "corpo" de ≥ 10 ms — clique de teclado não tem);
//    estalos a menos de 90 ms um do outro contam como um só (é o repique da mesma palma);
//  - o grupo termina quando fica 0,75 s quieto. Se passar de 1,6 s sem parar é som contínuo (música/fala): descarta;
//  - vale como "duas palmas": 2 a 6 estalos, do 1º ao último entre 0,12 s e 1,2 s, e pouco som "cheio" no meio
//    (fala/música ficam altas o tempo todo; palmas são picos com quase nada entre eles).
(function (g) {
  function create(o) {
    o = o || {};
    const BMS = 5;
    let sr = 0, B = 0, acc = 0, accN = 0;
    let P = []; let base = 0; let n = 0;
    let bg = 0.004;
    let st = null;      // grupo em andamento: { s, peak, last, tr: [{i, p}] }
    let hold = 0;       // depois de som longo: espera ficar quieto antes de armar de novo (índice até quando)
    let lastFire = -1e9;
    let tlog = [];      // estalos soltos fora de grupo (teclado, mouse): índices dos blocos
    const minAbs = o.minAbs || 0.03, ratio = o.ratio || 6;
    const at = (i) => (i - base >= 0 && i - base < P.length ? P[i - base] : 0);
    const mx = (a, b) => { let m = 0; for (let i = a; i <= b; i++) { const v = at(i); if (v > m) m = v; } return m; };
    const mn = (a, b) => { let m = 1e9; for (let i = a; i <= b; i++) { const v = at(i); if (v < m) m = v; } return m; };
    function setRate(r) { sr = r; B = Math.max(16, Math.round((r * BMS) / 1000)); }
    function updBg() { const L = P.slice(Math.max(0, P.length - 400)); if (L.length < 20) return; L.sort((a, b) => a - b); bg = Math.max(0.0015, L[Math.floor(L.length * 0.3)]); }
    const T = () => Math.max(minAbs, bg * ratio);
    // estalo em k: subida brusca (≥ 2,5× o menor dos 15 ms antes) e corpo (o bloco seguinte ainda ≥ 30%)
    const sharp = (k, thr) => { const p = at(k); return p >= thr && p >= at(k - 1) && p >= at(k + 1) && p >= 2.5 * mn(k - 4, k - 1) && at(k + 1) >= p * 0.3 && at(k + 2) >= p * 0.15; };
    function finish(k) {
      const s = st; st = null; const tr = s.tr;
      const info = { at: (s.s * BMS) / 1000, n: tr.length, peak: s.peak, bg };
      let ok = tr.length >= 2 && tr.length <= 6;
      const span = tr.length ? tr[tr.length - 1].i - tr[0].i : 0; info.span = (span * BMS) / 1000;
      if (span < 24 || span > 240) ok = false; // 0,12 – 1,2 s
      if (tr.length >= 2 && tr[1].i - tr[0].i > 140) ok = false; // 1ª e 2ª palma até 0,7 s
      // quanto do tempo o som ficou "cheio" (≥ 30% do pico) entre o 1º estalo e 100 ms depois do último
      let full = 0, tot = 0; const z = (tr.length ? tr[tr.length - 1].i : s.s) + 20;
      for (let i = s.s; i <= z; i++) { tot++; if (at(i) >= s.peak * 0.3) full++; }
      info.full = tot ? full / tot : 1; if (info.full > 0.3) ok = false;
      // palmas de força parecida (a mais fraca ≥ 25% da mais forte)
      if (tr.length >= 2) { const ps = tr.map((x) => x.p); if (Math.min(...ps) < Math.max(...ps) * 0.25) ok = false; }
      info.ok = ok; if (o.onOnset) o.onOnset(info);
      if (ok && k - lastFire >= (o.cooldownMs == null ? 30000 : o.cooldownMs) / BMS) { lastFire = k; if (o.onClap) o.onClap({ at: (tr[tr.length - 1].i * BMS) / 1000, gap: ((tr[1].i - tr[0].i) * BMS) / 1000, n: tr.length, peak: s.peak, bg }); }
    }
    function step(k) { // k = bloco avaliado (≥ 3 blocos atrás do último medido, para ver o "corpo")
      const p = at(k), thr = T();
      if (!st) {
        if (k < hold) { if (p >= Math.max(thr, bg * 3)) hold = k + 80; return; }
        // começa um grupo: estalo forte saindo do quieto (os 300 ms antes bem abaixo dele)
        // teclado (cliente com teclado mecânico disparava a rotina): 3+ estalos nos 3 s antes = alguém digitando → não é palma
        if (sharp(k, thr * 0.7)) { tlog.push(k); if (tlog.length > 40) tlog.shift(); }
        const typing = tlog.filter((i) => i < k - 2 && i > k - 600).length >= 3;
        if (!typing && sharp(k, thr) && mx(k - 60, k - 2) < p / 3) st = { s: k, peak: p, last: k, tr: [{ i: k, p }] };
        return;
      }
      if (p > st.peak) st.peak = p;
      const quiet = Math.max(st.peak * 0.12, bg * 3, thr * 0.5);
      if (p >= quiet) st.last = k;
      if (sharp(k, Math.max(thr * 0.7, st.peak * 0.3))) {
        const L = st.tr[st.tr.length - 1];
        if (k - L.i < 18) { if (p > L.p) L.p = p; } else st.tr.push({ i: k, p }); // < 90 ms = repique da mesma palma
      }
      if (k - st.s > 360) { st = null; hold = k + 80; return; }
      if (st.tr.length > 6) { for (const x of st.tr) tlog.push(x.i); st = null; hold = k + 80; return; } // muitos estalos seguidos: é digitação // som longo (> 1,8 s): não é palma
      if (k - st.last >= 150) finish(k); // 0,75 s quieto: fim do grupo (dá tempo da 2ª palma mais espaçada)
    }
    let k = 0;
    function push(d, rate) {
      if (rate && rate !== sr) { setRate(rate); acc = 0; accN = 0; }
      if (!B) setRate(rate || 48000);
      for (let s = 0; s < d.length; s++) {
        const v = d[s] < 0 ? -d[s] : d[s]; if (v > acc) acc = v;
        if (++accN === B) {
          P.push(acc); n++; acc = 0; accN = 0;
          if (n % 10 === 0) updBg();
          while (k <= n - 4) { step(k); k++; }
          if (P.length > 900) { const cut = P.length - 700; P = P.slice(cut); base += cut; }
        }
      }
    }
    function reset() { P = []; base = n; k = n; st = null; acc = 0; accN = 0; }
    return { push, reset, get bg() { return bg; } };
  }
  g.KobiClap = { create };
  if (typeof module !== 'undefined' && module.exports) module.exports = { create };
})(typeof window !== 'undefined' ? window : globalThis);
