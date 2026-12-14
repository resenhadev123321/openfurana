/* Animações da ilha do Furana (versão 3, refeitas do zero) — Configurações > Entalho.
   Regra de ouro: nunca mexer no "transform" da ilha (ela é centralizada com translateX(-50%)).
   Tudo que mexe na ilha usa as propriedades separadas translate / scale / rotate, que somam com o transform
   sem tirar a ilha do centro, mais largura/altura/clip-path. O tamanho final é medido na hora.
   Usado na ilha de verdade (notch.js) e no palco de prévia do painel (panel.js). */
(function () {
  const ENTER = ['padrao', 'gota', 'cometa', 'tv', 'iris', 'ziper', 'chuva', 'virada', 'montagem', 'hacker'];
  const LISTEN = ['padrao', 'aurora', 'linha', 'ecos', 'borda', 'respira'];
  const COLORS = { kobi: '#A855F7', azul: '#4FC3FF', roxo: '#A98BFF', rosa: '#FF6FB5', laranja: '#FFA14F', branco: '#FFFFFF', arco: '' };
  const RAINBOW = ['#4FC3FF', '#A98BFF', '#FF6FB5', '#FFA14F', '#A855F7'];
  const EASE = 'cubic-bezier(.2,.9,.25,1)';

  // mola de verdade (física): devolve [0..1] com o "passou do ponto e voltou"
  function springCurve(n, k, d) { const out = []; let x = 0, v = 0; const dt = 1 / 60; for (let i = 0; i < n; i++) { const a = k * (1 - x) - d * v; v += a * dt; x += v * dt; out.push(x); } out[n - 1] = 1; return out; }

  function parts(shape) {
    const bub = shape.querySelector('.bub'); if (!bub) return {};
    const kb = bub.querySelector('[data-kobi]');
    const say = bub.querySelector('.say, .apt');
    const tx = bub.querySelector('.tx') || say;
    const side = [...bub.children].filter((c) => c !== kb && c !== tx && !(tx && tx.contains(c)) && getComputedStyle(c).display !== 'none');
    return { bub, kb, say, tx, side };
  }
  function measure(shape) {
    const tr = shape.style.transition; shape.style.transition = 'none'; // corta a transição do CSS: as duas brigavam
    const r = shape.getBoundingClientRect(); return { w: r.width, h: r.height, br: getComputedStyle(shape).borderRadius, tr };
  }
  const px = (n) => Math.round(n) + 'px';
  function track(list, shape, box) {
    Promise.all(list.filter(Boolean).map((a) => a.finished.catch(() => {}))).then(() => { if (shape.style.transition === 'none') shape.style.transition = box.tr; });
  }
  const fadeIn = (el, delay, dur, from) => el && el.animate([{ opacity: 0, translate: from || '0 -6px' }, { opacity: 1, translate: '0 0' }], { duration: dur, delay, easing: EASE, fill: 'backwards' });
  // divide o texto em letras (para as animações de texto) e devolve as letras; volta ao texto normal no fim
  function splitText(say, ms) {
    if (!say || say.children.length) return [];
    const full = say.textContent; say.textContent = '';
    const L = [...full].map((ch) => { const s = document.createElement('span'); s.textContent = ch; s.style.display = 'inline-block'; s.style.whiteSpace = 'pre'; say.appendChild(s); return s; });
    setTimeout(() => { if (say.isConnected && say.children.length === L.length && L.every((s) => s.parentNode === say)) say.textContent = full; }, ms);
    return L;
  }

  function enter(shape, st) {
    if (!shape || !st || st === 'padrao') return [];
    shape.getAnimations().forEach((a) => { if (a.id === 'kenter') a.cancel(); });
    const P = parts(shape); const { bub, kb, say, tx, side = [] } = P;
    const B = measure(shape); const W = B.w, H = B.h, R = B.br;
    const A = []; const S = (kf, o) => { const a = shape.animate(kf, { fill: 'none', ...o }); a.id = 'kenter'; A.push(a); return a; };
    if (st === 'gota') {
      // uma gotinha cai do topo, quica e se espalha virando a ilha
      S([
        { width: '16px', height: '16px', borderRadius: '50%', translate: '0 -18px' },
        { width: '16px', height: '20px', borderRadius: '50%', translate: '0 10px', offset: 0.3, easing: 'cubic-bezier(.5,0,.8,.6)' },
        { width: '22px', height: '14px', borderRadius: '50%', translate: '0 4px', offset: 0.4 },
        { width: px(W * 1.04), height: px(H * 0.9), borderRadius: R, translate: '0 0', offset: 0.75, easing: EASE },
        { width: px(W), height: px(H), borderRadius: R, translate: '0 0' },
      ], { duration: 820 });
      if (bub) A.push(fadeIn(bub, 520, 320));
    } else if (st === 'cometa') {
      // entra voando do lado esquerdo da tela com um rastro de luz e freia com uma molinha no meio
      const far = Math.max(500, (window.innerWidth || 1200) * 0.55);
      const sp = springCurve(46, 190, 15);
      S(sp.map((x, i) => ({ translate: `${(-far * (1 - x)).toFixed(1)}px 0`, width: px(W * (1 + Math.max(0, 1 - x) * 0.5)), offset: i / (sp.length - 1) })), { duration: 760 });
      S([{ boxShadow: '-60px 0 40px -10px rgba(120,200,255,.55)' }, { boxShadow: '-20px 0 30px -12px rgba(120,200,255,.35)', offset: 0.5 }, { boxShadow: '0 6px 22px rgba(0,0,0,.35)' }], { duration: 760, easing: 'ease-out' });
      if (bub) A.push(bub.animate([{ opacity: 0, filter: 'blur(4px)' }, { opacity: 1, filter: 'blur(0)' }], { duration: 380, delay: 300, fill: 'backwards' }));
    } else if (st === 'tv') {
      // TV antiga ligando: um risco de luz branca na largura toda que abre para cima e para baixo
      S([
        { width: '4px', height: '2px', background: '#fff', borderRadius: '2px', boxShadow: '0 0 18px 4px rgba(255,255,255,.9)' },
        { width: px(W), height: '2px', background: '#fff', borderRadius: '2px', boxShadow: '0 0 18px 4px rgba(255,255,255,.8)', offset: 0.35, easing: 'ease-out' },
        { width: px(W), height: px(H), background: '#3a3a3a', borderRadius: R, offset: 0.62, easing: EASE },
        { width: px(W), height: px(H), background: '#000', borderRadius: R },
      ], { duration: 640 });
      if (bub) A.push(bub.animate([{ opacity: 0 }, { opacity: 0, offset: 0.55 }, { opacity: 1, offset: 0.62 }, { opacity: 0.3, offset: 0.7 }, { opacity: 1, offset: 0.8 }, { opacity: 1 }], { duration: 760, fill: 'backwards' }));
    } else if (st === 'iris') {
      // abre como a íris de uma câmera, a partir do robô
      const kr = kb && kb.getBoundingClientRect(); const kx = kr && kr.width ? kr.left + kr.width / 2 - shape.getBoundingClientRect().left : 30;
      S([{ clipPath: `circle(0px at ${px(kx)} 50%)` }, { clipPath: `circle(${px(W * 1.1)} at ${px(kx)} 50%)` }], { duration: 620, easing: 'cubic-bezier(.6,0,.2,1)' });
      if (kb) A.push(kb.animate([{ scale: '0', rotate: '-90deg' }, { scale: '1.25', rotate: '8deg', offset: 0.6 }, { scale: '1', rotate: '0deg' }], { duration: 560, easing: 'ease-out', fill: 'backwards' }));
    } else if (st === 'ziper') {
      // abre do meio para os lados, como um zíper; o conteúdo vem do centro
      S([{ clipPath: 'inset(0 50% 0 50%)', height: px(H * 0.7) }, { clipPath: 'inset(0 0% 0 0%)', height: px(H), offset: 0.75 }, { clipPath: 'inset(0 0% 0 0%)', height: px(H) }], { duration: 560, easing: 'cubic-bezier(.65,0,.25,1)' });
      if (kb) A.push(kb.animate([{ translate: px(W * 0.35) + ' 0', opacity: 0 }, { translate: '0 0', opacity: 1 }], { duration: 520, delay: 80, easing: EASE, fill: 'backwards' }));
      if (tx) A.push(tx.animate([{ translate: px(W * 0.18) + ' 0', opacity: 0 }, { translate: '0 0', opacity: 1 }], { duration: 520, delay: 120, easing: EASE, fill: 'backwards' }));
      side.forEach((el) => A.push(el.animate([{ translate: px(-W * 0.3) + ' 0', opacity: 0 }, { translate: '0 0', opacity: 1 }], { duration: 520, delay: 100, easing: EASE, fill: 'backwards' })));
    } else if (st === 'chuva') {
      // a ilha abre e as letras caem uma a uma lá de cima; o robô cai por último e quica
      S([{ height: '0px', borderRadius: R }, { height: px(H), borderRadius: R }], { duration: 260, easing: EASE });
      splitText(say, 1600).forEach((s, i) => A.push(s.animate([{ translate: '0 -40px', opacity: 0, rotate: (i % 2 ? 18 : -18) + 'deg' }, { translate: '0 3px', opacity: 1, rotate: '0deg', offset: 0.7 }, { translate: '0 0' }], { duration: 520, delay: 200 + i * 55, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'backwards' })));
      if (kb) A.push(kb.animate([{ translate: '0 -60px' }, { translate: '0 4px', offset: 0.6, easing: 'ease-in' }, { translate: '0 -6px', offset: 0.8, easing: 'ease-out' }, { translate: '0 0' }], { duration: 620, delay: 120, easing: 'ease-in', fill: 'backwards' }));
      side.forEach((el, i) => A.push(fadeIn(el, 420 + i * 60, 300, '0 -14px')));
    } else if (st === 'virada') {
      // a ilha vira como uma plaquinha 3D, de cima para baixo
      const par = shape.parentElement; const oldP = par.style.perspective; par.style.perspective = '600px';
      const oldO = shape.style.transformOrigin; shape.style.transformOrigin = 'top center';
      const a = S([{ rotate: 'x -100deg', opacity: 0.2 }, { rotate: 'x 18deg', opacity: 1, offset: 0.55 }, { rotate: 'x -7deg', offset: 0.78 }, { rotate: 'x 0deg' }], { duration: 760, easing: 'ease-out' });
      const back = () => { par.style.perspective = oldP; shape.style.transformOrigin = oldO; }; a.finished.then(back, back);
    } else if (st === 'montagem') {
      // a ilha aparece vazia e cada peça chega voando de um lado e encaixa com um "clique"
      S([{ scale: '0.6 0.6', opacity: 0 }, { scale: '1 1', opacity: 1 }], { duration: 300, easing: EASE });
      const pcs = [kb, ...splitText(say, 1500), ...side].filter(Boolean);
      pcs.forEach((el, i) => { const ang = ((i * 137.5) % 360) * Math.PI / 180; const d = 50 + (i % 3) * 18; A.push(el.animate([{ translate: `${(Math.cos(ang) * d).toFixed(0)}px ${(Math.sin(ang) * d * 0.5).toFixed(0)}px`, opacity: 0, scale: '0.4' }, { translate: '0 0', opacity: 1, scale: '1.15', offset: 0.8 }, { translate: '0 0', scale: '1' }], { duration: 480, delay: 160 + i * 35, easing: 'cubic-bezier(.3,1.4,.5,1)', fill: 'backwards' })); });
    } else if (st === 'hacker') {
      // falha de sinal colorida e o texto se decifra com letras aleatórias
      S([
        { clipPath: 'inset(40% 0 45% 0)', translate: '-6px 0', boxShadow: '-3px 0 0 #ff2a6d, 3px 0 0 #05d9e8', easing: 'steps(1, end)' },
        { clipPath: 'inset(10% 0 60% 0)', translate: '5px 0', boxShadow: '3px 0 0 #ff2a6d, -3px 0 0 #05d9e8', offset: 0.15, easing: 'steps(1, end)' },
        { clipPath: 'inset(55% 0 5% 0)', translate: '-3px 0', offset: 0.3, easing: 'steps(1, end)' },
        { clipPath: 'inset(0% 0 0% 0)', translate: '2px 0', boxShadow: '-2px 0 0 #ff2a6d, 2px 0 0 #05d9e8', offset: 0.45, easing: 'steps(1, end)' },
        { clipPath: 'inset(0% 0 0% 0)', translate: '0 0', boxShadow: '0 6px 22px rgba(0,0,0,.35)' },
      ], { duration: 520 });
      if (say && !say.children.length) {
        const full = say.textContent; const CH = '01#$%&*@!?<>/=+'; let f = 0;
        const tick = () => { if (!say.isConnected) return; f++; const done = Math.floor(f / 2); say.textContent = [...full].map((c, i) => (i < done || c === ' ' ? c : CH[(Math.random() * CH.length) | 0])).join(''); if (done < full.length) setTimeout(tick, 40); else say.textContent = full; };
        setTimeout(tick, 120);
      }
    }
    track(A.filter((a) => a && a.id === 'kenter'), shape, B);
    return A;
  }

  // a ilha já estava aparecendo (ex.: com a música): não "desce" de novo, só estica para os lados a partir de onde está,
  // com uma molinha, e o conteúdo novo entra deslizando
  function grow(shape, from) {
    if (!shape || !from) return [];
    shape.getAnimations().forEach((a) => { if (a.id === 'kenter') a.cancel(); });
    const { bub, kb, tx, side = [] } = parts(shape);
    const B = measure(shape); const sp = springCurve(40, 260, 22);
    const a = shape.animate(sp.map((x, i) => ({ width: px(from.w + (B.w - from.w) * x), height: px(from.h + (B.h - from.h) * Math.min(1, x)), offset: i / (sp.length - 1) })), { duration: 560 }); a.id = 'kenter';
    const A = [a];
    if (kb) A.push(kb.animate([{ scale: '0.85' }, { scale: '1.08', offset: 0.6 }, { scale: '1' }], { duration: 420, easing: 'ease-out' }));
    if (tx) A.push(tx.animate([{ opacity: 0, translate: '-12px 0' }, { opacity: 1, translate: '0 0' }], { duration: 380, delay: 90, easing: EASE, fill: 'backwards' }));
    side.forEach((el, i) => A.push(el.animate([{ opacity: 0, translate: '10px 0' }, { opacity: 1, translate: '0 0' }], { duration: 360, delay: 140 + i * 40, easing: EASE, fill: 'backwards' })));
    track([a], shape, B);
    return A;
  }
  /* ---------- enquanto ouve ---------- */
  const ST = new WeakMap(); // estado de cada ilha (a de verdade e a do palco)
  function colorOf(c) { return c && Object.prototype.hasOwnProperty.call(COLORS, c) ? c : 'azul'; }
  function setListen(shape, st, on, color, sim) {
    if (!shape) return;
    let s = ST.get(shape); if (!s) { s = { lv: 0, tg: 0 }; ST.set(shape, s); }
    s.st = on ? (LISTEN.includes(st) ? st : 'padrao') : ''; s.color = colorOf(color); s.sim = !!sim;
    shape.dataset.klst = s.st; shape.style.setProperty('--klc', COLORS[s.color] || '#4FC3FF');
    shape.classList.toggle('klarco', s.color === 'arco');
    let cv = shape.querySelector(':scope > canvas.klcv');
    const needCv = ['aurora', 'linha', 'ecos'].includes(s.st);
    if (needCv && !cv) { cv = document.createElement('canvas'); cv.className = 'klcv'; shape.insertBefore(cv, shape.firstChild); }
    if (!needCv && cv) cv.remove();
    let ring = shape.querySelector(':scope > .klst'); if (s.st === 'borda' && !ring) { ring = document.createElement('div'); ring.className = 'klst'; shape.appendChild(ring); } if (s.st !== 'borda' && ring) ring.remove();
    if (s.st !== 'respira') { shape.style.removeProperty('scale'); if (s.glow) { shape.style.removeProperty('box-shadow'); s.glow = false; } }
    s.pp = []; s.kbEl = null;
    if (s.st && s.st !== 'padrao' && !s.raf) loop(shape);
  }
  function level(shape, v) { const s = ST.get(shape); if (s) s.tg = Math.max(0, Math.min(1, v)); }
  function loop(shape) {
    const s = ST.get(shape); let t0 = performance.now();
    const step = (now) => {
      if (!s.st || s.st === 'padrao' || !shape.isConnected) { s.raf = 0; return; }
      const dt = Math.min(0.05, (now - t0) / 1000); t0 = now; s.t = (s.t || 0) + dt;
      if (s.sim) { const ph = s.t * 1.7; s.tg = Math.max(0, Math.sin(ph) * 0.6 + Math.sin(ph * 2.3) * 0.3 + 0.15) * (Math.sin(s.t * 0.6) > -0.6 ? 1 : 0.1); }
      s.lv += (s.tg - s.lv) * Math.min(1, dt * (s.tg > s.lv ? 18 : 6));
      draw(shape, s, dt);
      s.raf = requestAnimationFrame(step);
    };
    s.raf = requestAnimationFrame(step);
  }
  function hexA(h, a) { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
  function draw(shape, s, dt) {
    const lv = s.lv; const col = COLORS[s.color] || '#4FC3FF'; const arco = s.color === 'arco';
    if (s.st === 'borda') { shape.style.setProperty('--klv', (0.35 + lv * 0.65).toFixed(2)); return; }
    if (s.st === 'respira') { s.glow = true; shape.style.scale = (1 + lv * 0.07).toFixed(3); shape.style.boxShadow = `0 ${(4 + lv * 6).toFixed(0)}px ${(14 + lv * 30).toFixed(0)}px ${hexA(arco ? '#A98BFF' : col, 0.25 + lv * 0.45)}`; return; }
    const cv = shape.querySelector(':scope > canvas.klcv'); if (!cv) return;
    const dpr = window.devicePixelRatio || 1; const W = shape.clientWidth, H = shape.clientHeight; if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    const cols = arco ? RAINBOW : [col, col, col, col, col];
    if (s.st === 'aurora') {
      // aurora: manchas de luz coloridas e borradas que passeiam dentro da ilha e acendem com a sua voz
      c.save(); c.filter = 'blur(10px)';
      for (let i = 0; i < 4; i++) {
        const x = W * (0.5 + 0.42 * Math.sin(s.t * (0.35 + i * 0.13) + i * 1.9)); const y = H * (0.75 + 0.25 * Math.sin(s.t * 0.8 + i));
        const r = H * (1.1 + lv * 1.2 + 0.25 * Math.sin(s.t * 1.3 + i)); const cc = cols[i % cols.length];
        const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, hexA(cc, 0.22 + lv * 0.5)); g.addColorStop(1, hexA(cc, 0));
        c.fillStyle = g; c.fillRect(0, 0, W, H);
      }
      c.restore();
      // brilho fino na beirada de baixo
      const lg = c.createLinearGradient(0, 0, W, 0); cols.forEach((cc, i) => lg.addColorStop(i / Math.max(1, cols.length - 1), hexA(cc, 0.35 + lv * 0.6)));
      c.fillStyle = lg; c.fillRect(W * 0.08, H - 1.5, W * 0.84, 1.5);
    } else if (s.st === 'linha') {
      // linha de voz: um traço de luz na beirada de baixo que abre do meio para os lados conforme o volume
      const half = W * (0.06 + 0.42 * lv); const y = H - 2.2; const cx = W / 2;
      const g = c.createLinearGradient(cx - half, 0, cx + half, 0);
      if (arco) RAINBOW.forEach((cc, i) => g.addColorStop(i / (RAINBOW.length - 1), hexA(cc, 0.95)));
      else { g.addColorStop(0, hexA(col, 0)); g.addColorStop(0.2, hexA(col, 0.9)); g.addColorStop(0.5, '#ffffff'); g.addColorStop(0.8, hexA(col, 0.9)); g.addColorStop(1, hexA(col, 0)); }
      c.shadowColor = arco ? '#A98BFF' : col; c.shadowBlur = 10 + lv * 14; c.fillStyle = g;
      c.beginPath(); if (c.roundRect) c.roundRect(cx - half, y - 1.2, half * 2, 2.4, 1.2); else c.rect(cx - half, y - 1.2, half * 2, 2.4); c.fill();
      // reflexo suave subindo da linha
      c.shadowBlur = 0; const rg = c.createLinearGradient(0, H, 0, H * 0.35); rg.addColorStop(0, hexA(arco ? '#A98BFF' : col, 0.18 + lv * 0.3)); rg.addColorStop(1, hexA(arco ? '#A98BFF' : col, 0));
      c.fillStyle = rg; c.beginPath(); c.ellipse(cx, H, half * 1.05, H * 0.65, 0, Math.PI, 0); c.fill();
    } else if (s.st === 'ecos') {
      // ecos: cada vez que a sua voz bate mais forte, sai um anel do robô, como uma gota na água
      const kb = s.kbEl && s.kbEl.isConnected ? s.kbEl : (s.kbEl = shape.querySelector('.bub [data-kobi]'));
      const sr = shape.getBoundingClientRect(); const kr = kb ? kb.getBoundingClientRect() : null;
      const kx = kr && kr.width ? kr.left + kr.width / 2 - sr.left : 26; const ky = H / 2;
      s.pp = s.pp || []; s.cd = (s.cd || 0) - dt;
      if (s.cd <= 0 && lv > 0.18 && lv >= (s.prev || 0)) { s.pp.push({ r: 10, a: 0.35 + lv * 0.6, c: arco ? RAINBOW[(s.ri = ((s.ri || 0) + 1) % RAINBOW.length)] : col }); s.cd = 0.22 - lv * 0.1; }
      s.prev = lv;
      s.pp = s.pp.filter((p) => (p.a -= dt * 0.75) > 0);
      s.pp.forEach((p) => { p.r += dt * (110 + 60 * lv); c.beginPath(); c.arc(kx, ky, p.r, 0, Math.PI * 2); c.strokeStyle = hexA(p.c, p.a); c.lineWidth = 1.6; c.shadowColor = p.c; c.shadowBlur = 6; c.stroke(); });
      c.shadowBlur = 0;
      // halo atrás do robô
      const hg = c.createRadialGradient(kx, ky, 0, kx, ky, 22 + lv * 10); hg.addColorStop(0, hexA(arco ? '#A98BFF' : col, 0.2 + lv * 0.45)); hg.addColorStop(1, hexA(arco ? '#A98BFF' : col, 0));
      c.fillStyle = hg; c.fillRect(0, 0, W, H);
    }
  }
  // palco de prévia do painel: toca a animação de entrada e deixa o "ouvindo" rodando com uma voz de mentira
  function stage(el, enterSt, listenSt, color) { if (!el) return; setListen(el, listenSt, true, color, true); if (enterSt && enterSt !== 'padrao') enter(el, enterSt); else el.animate([{ translate: '0 -110%' }, { translate: '0 0' }], { duration: 420, easing: EASE }); }

  /* ---- troca de música na ilha: "onda de cor" e "disco", um de cada vez ---- */
  const ARTC = new Map();
  // cor viva da capa (média puxando para as cores mais saturadas); null se a imagem não deixar ler
  function artColor(url) {
    return new Promise((res) => {
      if (!url) return res(null); if (ARTC.has(url)) return res(ARTC.get(url));
      let done = false; const fin = (v) => { if (done) return; done = true; ARTC.set(url, v); res(v); };
      const im = new Image(); im.crossOrigin = 'anonymous';
      im.onload = () => { try {
        const c = document.createElement('canvas'); c.width = c.height = 12; const g = c.getContext('2d'); g.drawImage(im, 0, 0, 12, 12);
        const d = g.getImageData(0, 0, 12, 12).data; let r = 0, gg = 0, b = 0, w = 0;
        for (let i = 0; i < d.length; i += 4) { const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]); const s = mx ? (mx - mn) / mx : 0; const wt = 0.05 + s * s * (mx / 255); r += d[i] * wt; gg += d[i + 1] * wt; b += d[i + 2] * wt; w += wt; }
        let col = [r / w, gg / w, b / w]; const m = Math.max(...col) || 1, k = Math.max(1, 190 / m); col = col.map((v) => Math.min(255, Math.round(v * k)));
        fin('#' + col.map((v) => v.toString(16).padStart(2, '0')).join(''));
      } catch { fin(null); } };
      im.onerror = () => fin(null); im.src = url; setTimeout(() => { if (!done) res(null); }, 250);
    });
  }
  // troca de música (opção "Expandir", estilo iPhone): a ilha vira um cartão com a capa grande, segura ~2 s e volta a ser a ilha
  // old não é usado (a ilha some com o conteúdo antigo na hora); neu = conteúdo novo já na ilha
  const SOFT = 'cubic-bezier(.3,1.12,.4,1)'; // mola leve: passa so um tiquinho e assenta
  let swapN = 0;
  // "Onda": uma faixa na cor de destaque atravessa a ilha de ponta a ponta (cobre tudo de verde) e, quando passa, a música nova já está lá
  function slideSwap(shape, old, neu, col) {
    let ghost = null;
    neu.style.opacity = '0';
    if (old && old.el && old.r) {
      const sr = shape.getBoundingClientRect(); ghost = old.el;
      Object.assign(ghost.style, { position: 'absolute', left: (old.r.left - sr.left) + 'px', top: (old.r.top - sr.top) + 'px', height: old.r.height + 'px', width: 'auto', margin: '0', pointerEvents: 'none', zIndex: '5', opacity: '' });
      shape.appendChild(ghost);
    }
    const w = document.createElement('div');
    Object.assign(w.style, { position: 'absolute', inset: '0', background: col, borderRadius: 'inherit', pointerEvents: 'none', zIndex: '7', boxShadow: `0 0 24px ${col}` });
    shape.appendChild(w);
    w.animate([{ transform: 'translateX(-105%)' }, { transform: 'translateX(0)', offset: 0.45 }, { transform: 'translateX(0)', offset: 0.55 }, { transform: 'translateX(105%)' }], { duration: 900, easing: 'cubic-bezier(.65,0,.35,1)' }).onfinish = () => w.remove();
    // no meio (ilha toda verde) troca o conteúdo por baixo
    setTimeout(() => {
      if (ghost) ghost.remove();
      neu.style.opacity = '';
      const im = neu.querySelector('img');
      im && im.animate([{ scale: '.6' }, { scale: '1.15', offset: 0.6 }, { scale: '1' }], { duration: 480, delay: 120, easing: EASE });
    }, 450);
  }
  async function trackSwap(shape, old, neu, art, color) {
    if (!shape || !neu) return;
    const toHex = (c) => { c = String(c || '').trim(); if (/^#[0-9a-f]{6}$/i.test(c)) return c; if (/^#[0-9a-f]{3}$/i.test(c)) return '#' + [...c.slice(1)].map((x) => x + x).join(''); const m = c.match(/rgba?\((\d+)[ ,]+(\d+)[ ,]+(\d+)/); return m ? '#' + [m[1], m[2], m[3]].map((v) => (+v).toString(16).padStart(2, '0')).join('') : ''; };
    const col = toHex(color) || '#A855F7';
    // alterna: uma troca abre o cartão, a outra desliza com brilho (se o cartão já está aberto, continua nele)
    if (!shape.querySelector(':scope > .kxcard') && swapN++ % 2) return slideSwap(shape, old, neu, col);
    const title =(neu.querySelector('.nm') || {}).textContent || '', artist = (neu.querySelector('.ar') || {}).textContent || '';
    const img = art || ((neu.querySelector('img') || {}).src || '');
    // cartão anterior ainda na tela (trocou rápido): só atualiza
    let card = shape.querySelector(':scope > .kxcard');
    const fresh = !card;
    if (fresh) { card = document.createElement('div'); card.className = 'kxcard'; shape.appendChild(card); }
    card.innerHTML = `<div class="kxc">${img ? '<img alt="">' : '<span>🎵</span>'}</div><div class="kxt"><b></b><span></span><div class="kxp"><i></i></div></div><span class="eqm"><b></b><b></b><b></b></span>`;
    if (img) card.querySelector('img').src = img;
    card.querySelector('.kxt b').textContent = title; card.querySelector('.kxt span').textContent = artist;
    card.style.setProperty('--kxa', col);
    clearTimeout(shape._kx1); clearTimeout(shape._kx2); clearTimeout(shape._kx3);
    if (fresh) shape._kxTr = shape.style.transition; // transição original do CSS (volta no fim)
    const B = measure(shape); B.tr = shape._kxTr; const W = Math.max(B.w, 360), H = 86;
    // 1) a ilha antiga some na hora (sem ficar por cima do cartão) · 2) a ilha cresce · 3) o cartão aparece
    shape.classList.remove('kxret'); shape.classList.add('kxon');
    if (fresh) {
      (shape._kxA && shape._kxA.cancel());
      shape._kxA = shape.animate([{ width: px(B.w), height: px(B.h) }, { width: px(W), height: px(H) }], { duration: 520, easing: SOFT, fill: 'forwards' });
      card.animate([{ opacity: 0, transform: 'translateY(-4px)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: 60, easing: EASE, fill: 'backwards' });
    } else card.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 260 });
    // barrinha por scaleX (não redesenha a ilha a cada quadro)
    card.querySelector('.kxp i').animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 2300, easing: 'linear', fill: 'forwards' });
    shape._kx1 = setTimeout(() => {
      // encolhe já: o cartão desbota enquanto a ilha normal aparece por baixo (sem ficar preto no meio)
      const big = shape.getBoundingClientRect();
      // sem a transição do CSS durante a volta (ela brigava com esta e deixava a parte preta em cima)
      shape.style.transition = 'none';
      if (shape._kxA) shape._kxA.cancel();
      shape.getAnimations().forEach((a) => { const k = a.effect && a.effect.getKeyframes && a.effect.getKeyframes()[0]; if (k && (k.height || k.width)) a.cancel(); });
      shape.classList.remove('kxon'); shape.classList.add('kxret');
      const cs = getComputedStyle(shape), tw = parseFloat(cs.width) || big.width, th = parseFloat(cs.height) || 36;
      shape._kxA = shape.animate([{ width: px(big.width), height: px(big.height) }, { width: px(tw), height: px(th) }], { duration: 420, easing: 'cubic-bezier(.25,1,.4,1)' });
      shape._kxA.finished.catch(() => {}).then(() => { shape.style.transition = B.tr || ''; });
      card.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.92)' }], { duration: 220, easing: 'ease-in', fill: 'forwards' });
      shape._kx2 = setTimeout(() => card.remove(), 240);
      shape._kx3 = setTimeout(() => shape.classList.remove('kxret'), 600);
    }, 2300);
  }

  const CSS = `
  .kxon > .pill { opacity: 0 !important; transition: none !important; }
  .kxret > .pill { animation: kxpin .28s ease-out .06s backwards; }
  @keyframes kxpin { from { opacity: 0; } to { opacity: 1; } }
  .kxcard { transform-origin: center top; position: absolute; inset: 0; z-index: 8; display: flex; align-items: center; gap: 14px; padding: 8px 20px 0; pointer-events: none; }
  .kxcard .kxc { width: 52px; height: 52px; border-radius: 12px; overflow: hidden; flex: none; background: #1c1c1c; display: flex; align-items: center; justify-content: center; font-size: 22px; }
  .kxcard .kxc img { width: 100%; height: 100%; object-fit: cover; }
  .kxcard .kxt { display: flex; flex-direction: column; gap: 3px; min-width: 0; flex: 1; }
  .kxcard .kxt b { color: #fff; font-size: 15px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .kxcard .kxt span { color: rgba(255,255,255,.55); font-size: 12.5px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .kxcard .kxp { height: 3px; border-radius: 2px; background: rgba(255,255,255,.14); margin-top: 6px; overflow: hidden; }
  .kxcard .kxp i { display: block; height: 100%; width: 100%; transform: scaleX(0); transform-origin: left center; background: var(--kxa, #A855F7); border-radius: 2px; }
  .kxcard .eqm { flex: none; }
  [data-klst] > canvas.klcv { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; border-radius: inherit; }
  [data-klst] > .klst { position: absolute; inset: 0; border-radius: inherit; pointer-events: none; z-index: 6; }
  @property --kla { syntax: '<angle>'; inherits: false; initial-value: 0deg; }
  [data-klst="borda"] > .klst { padding: 2px; opacity: var(--klv, .6); background: conic-gradient(from var(--kla), transparent 0 55%, var(--klc) 75%, #fff 80%, var(--klc) 85%, transparent 100%);
    -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude; animation: klSpin 1.8s linear infinite !important; }
  .klarco[data-klst="borda"] > .klst { background: conic-gradient(from var(--kla), #4FC3FF, #A98BFF, #FF6FB5, #FFA14F, #A855F7, #4FC3FF); }
  @keyframes klSpin { to { --kla: 360deg; } }
  [data-klst]:not([data-klst="padrao"]):not([data-klst=""]) .lvl i, [data-klst]:not([data-klst="padrao"]):not([data-klst=""]) .apl i { background: var(--klc) !important; }`;
  if (!document.getElementById('kanim-css')) { const s = document.createElement('style'); s.id = 'kanim-css'; s.textContent = CSS; document.head.appendChild(s); }
  window.KANIM = { ENTER, LISTEN, COLORS, enter, grow, setListen, level, stage, trackSwap, artColor };
})();
