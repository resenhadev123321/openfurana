// Orbe 3D do Furana para o Modo Furana — código próprio do Furana, feito do zero. Usa só a biblioteca three.js
// (licença MIT, aviso em vendor/three-LICENSE.txt).
// O que desenha: uma esfera de partículas com uma malha bem fina por cima, um núcleo de luz no meio, anéis de HUD
// girando em volta e uma coroa de barrinhas de áudio. Parada ela respira; ouvindo ondula com a sua voz (verde);
// falando solta anéis de luz do centro para fora (ciano); pensando gira faixas em espiral (laranja).
// immersive.js chama window.ORBE.frame(estado, nivel) a cada quadro (estado: idle | listening | thinking | speaking,
// nivel 0..1). Sem WebGL (ou se algum shader não compilar) window.ORBE não existe e a nuvem 2D desenha no lugar.
(function orbeKobi() {
  'use strict';
  const tela = document.getElementById('orb3d');
  if (!tela || typeof THREE === 'undefined') return;

  let r3;
  try {
    r3 = new THREE.WebGLRenderer({ canvas: tela, alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  } catch (e) { console.warn('orbe Furana: sem WebGL, fica a nuvem 2D', e); return; }
  r3.setClearColor(0x000000, 0);

  // câmera: com 30° de abertura e distância 5,6 a esfera (raio 1) ocupa ~1/3 da altura do quadro
  const DIST = 5.6;
  const cam = new THREE.PerspectiveCamera(30, 900 / 800, 0.1, 40);
  cam.position.set(0, 0, DIST);
  const cena = new THREE.Scene();
  const cor = new THREE.Color(0.3, 0.8, 1.0);
  const U = {
    uTime: { value: 0 }, uLevel: { value: 0 }, uSpeak: { value: 0 }, uListen: { value: 0 }, uThink: { value: 0 },
    uDist: { value: DIST }, uPix: { value: 1 }, uColor: { value: cor },
  };
  // luz somada (pré-multiplicada): o que fica por cima clareia, nunca escurece
  const SOMA = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };

  /* ---------- shaders ---------- */
  // forma viva da esfera: quanto cada ponto sai do raio (x) e o brilho extra das ondas (y)
  const FORMA = `
    uniform float uTime;
    uniform float uLevel;
    uniform float uSpeak;
    uniform float uListen;
    uniform float uThink;
    uniform float uDist;
    float kbOndas(vec3 d, float t) {
      return sin(d.x * 4.6 + t * 1.1) * sin(d.y * 4.1 - t * 0.85)
           + 0.6 * sin(d.z * 5.5 + d.x * 1.8 + t * 0.7)
           + 0.3 * sin((d.x - d.y + d.z) * 8.5 - t * 1.9);
    }
    vec2 kbForma(vec3 d, float peso) {
      float t = uTime;
      vec3 w = normalize((modelMatrix * vec4(d, 0.0)).xyz);
      float ang = acos(clamp(w.z, -1.0, 1.0));                          // 0 = ponto virado para a tela
      float n = kbOndas(d, t);
      float onda = sin(ang * 9.0 - t * 7.0);                            // falando: anéis saindo do centro
      float faixa = sin(atan(d.z, d.x + 0.00001) * 3.0 + d.y * 3.0 - t * 2.6); // pensando: faixas em espiral
      float desl = 0.04 * n + 0.016 * sin(t * 1.3)
                 + uListen * uLevel * 0.11 * n
                 + uSpeak * uLevel * 0.05 * onda
                 + uThink * 0.035 * faixa
                 + uLevel * 0.05;
      float luz = uSpeak * uLevel * pow(max(0.0, onda), 6.0) * 0.9
                + uThink * pow(max(0.0, faixa), 10.0) * 0.8
                + uListen * uLevel * 0.35;
      return vec2(desl * peso, luz);
    }
  `;
  const VS_PONTOS = `
    uniform float uPix;
    attribute float aSeed;
    attribute float aKind;
    varying float vA;
    varying float vHot;
    void main() {
      vec3 d = normalize(position);
      float r0 = length(position);
      float casca = 1.0 - step(0.5, aKind);
      float poeira = step(1.5, aKind);
      float miolo = 1.0 - casca - poeira;
      vec2 f = kbForma(d, casca + miolo * 0.35 + poeira * 1.6);
      float t = uTime;
      vec3 p = d * r0 * (1.0 + f.x);
      p += (0.008 + poeira * 0.03) * vec3(sin(t * 1.7 + aSeed * 41.0), cos(t * 1.3 + aSeed * 29.0), sin(t * 1.1 + aSeed * 17.0));
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      float perto = clamp((mv.z + uDist) / 2.4 + 0.5, 0.0, 1.0);
      float pisca = pow(max(0.0, sin(t * (0.5 + aSeed * 1.7) + aSeed * 71.0)), 30.0);
      float tam = casca * 2.4 + miolo * 1.7 + poeira * 1.5 + aSeed * 1.3 + pisca * 2.8 + uLevel * 0.8;
      gl_PointSize = tam * uPix * (uDist / -mv.z);
      vA = (casca * 0.8 + miolo * 0.45 + poeira * 0.32) * (0.28 + 0.72 * perto) * (1.0 + f.y) + pisca * 0.8;
      vHot = clamp(pisca + f.y * 0.5, 0.0, 1.0);
    }
  `;
  const FS_PONTOS = `
    uniform vec3 uColor;
    varying float vA;
    varying float vHot;
    void main() {
      vec2 c = gl_PointCoord - vec2(0.5);
      float r2 = dot(c, c) * 4.0;
      if (r2 > 1.0) discard;
      float k = 1.0 - r2;
      k = k * k;
      float a = min(1.0, k * vA);
      vec3 cl = mix(uColor, vec3(0.88, 0.97, 1.0), min(1.0, 0.3 * k + 0.6 * vHot));
      gl_FragColor = vec4(cl * a, a);
    }
  `;
  const VS_MALHA = `
    varying float vA;
    void main() {
      vec3 d = normalize(position);
      vec2 f = kbForma(d, 1.0);
      vec4 mv = modelViewMatrix * vec4(d * (1.0 + f.x), 1.0);
      gl_Position = projectionMatrix * mv;
      float perto = clamp((mv.z + uDist) / 2.4 + 0.5, 0.0, 1.0);
      vA = (0.025 + 0.085 * perto) * (1.0 + f.y * 1.5) * (1.0 + uLevel * 0.5);
    }
  `;
  const FS_MALHA = `
    uniform vec3 uColor;
    varying float vA;
    void main() { float a = min(1.0, vA); gl_FragColor = vec4(uColor * a, a); }
  `;
  const VS_BRILHO = `
    varying vec2 vQ;
    void main() { vQ = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `;
  const FS_BRILHO = `
    uniform vec3 uColor;
    uniform float uLevel;
    varying vec2 vQ;
    void main() {
      float r = length(vQ);
      float nucleo = exp(-r * r * 24.0) * (0.45 + 0.75 * uLevel);
      float dentro = exp(-r * r * 2.4) * (0.08 + 0.14 * uLevel);
      float aro = exp(-(r - 1.03) * (r - 1.03) * 110.0) * (0.04 + 0.08 * uLevel);
      float a = min(1.0, nucleo + dentro + aro);
      if (a < 0.002) discard;
      vec3 cl = mix(uColor, vec3(0.9, 0.98, 1.0), min(1.0, nucleo) * 0.75);
      gl_FragColor = vec4(cl * a, a);
    }
  `;
  const VS_LINHA = `void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
  const FS_LINHA = `
    uniform vec3 uColor;
    uniform float uAlpha;
    void main() { gl_FragColor = vec4(uColor * uAlpha, uAlpha); }
  `;
  const matPontos = new THREE.ShaderMaterial({ uniforms: U, vertexShader: FORMA + VS_PONTOS, fragmentShader: FS_PONTOS, ...SOMA });
  const matMalha = new THREE.ShaderMaterial({ uniforms: U, vertexShader: FORMA + VS_MALHA, fragmentShader: FS_MALHA, ...SOMA });
  const matBrilho = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS_BRILHO, fragmentShader: FS_BRILHO, ...SOMA });
  const matLinha = (alfa) => new THREE.ShaderMaterial({ uniforms: { uColor: U.uColor, uAlpha: { value: alfa } }, vertexShader: VS_LINHA, fragmentShader: FS_LINHA, ...SOMA });

  /* ---------- partículas ---------- */
  function dirAleatoria() { const z = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, s = Math.sqrt(1 - z * z); return [Math.cos(a) * s, Math.sin(a) * s, z]; }
  function geoPontos(lista) { // [x, y, z, semente, tipo] — tipo 0 casca, 1 miolo, 2 poeira solta em volta
    const n = lista.length, pos = new Float32Array(n * 3), sem = new Float32Array(n), tipo = new Float32Array(n);
    lista.forEach((p, i) => { pos[i * 3] = p[0]; pos[i * 3 + 1] = p[1]; pos[i * 3 + 2] = p[2]; sem[i] = p[3]; tipo[i] = p[4]; });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(sem, 1));
    g.setAttribute('aKind', new THREE.BufferAttribute(tipo, 1));
    return g;
  }
  const casca = [], miolo = [];
  const NC = 2300, OURO = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < NC; i++) { // espalhados por igual na superfície (espiral dourada), com um pouco de folga no raio
    const y = 1 - (2 * i + 1) / NC, rr = Math.sqrt(1 - y * y), a = i * OURO, r = 0.97 + Math.random() * 0.06;
    casca.push([Math.cos(a) * rr * r, y * r, Math.sin(a) * rr * r, Math.random(), 0]);
  }
  for (let i = 0; i < 320; i++) { const d = dirAleatoria(), r = 1.07 + Math.random() * 0.26; casca.push([d[0] * r, d[1] * r, d[2] * r, Math.random(), 2]); }
  for (let i = 0; i < 700; i++) { const d = dirAleatoria(), r = 0.12 + 0.75 * Math.pow(Math.random(), 0.75); miolo.push([d[0] * r, d[1] * r, d[2] * r, Math.random(), 1]); }

  const orbe = new THREE.Group(); cena.add(orbe);
  const brilho = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 2.9), matBrilho); brilho.renderOrder = 0; cena.add(brilho);
  const malha = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(1, 4)), matMalha); malha.renderOrder = 1; orbe.add(malha);
  const pontos = new THREE.Points(geoPontos(casca), matPontos); pontos.renderOrder = 2; orbe.add(pontos);
  const mioloG = new THREE.Group(); orbe.add(mioloG);
  const pontosMiolo = new THREE.Points(geoPontos(miolo), matPontos); pontosMiolo.renderOrder = 2; mioloG.add(pontosMiolo);

  /* ---------- anéis de HUD ---------- */
  function linhas(v) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); return g; }
  function arcos(raio, partes) { // pedaços de círculo [início, fim] em radianos
    const v = [];
    for (const [a0, a1] of partes) {
      const n = Math.max(2, Math.ceil((a1 - a0) * 16));
      for (let i = 0; i < n; i++) {
        const x0 = a0 + (a1 - a0) * i / n, x1 = a0 + (a1 - a0) * (i + 1) / n;
        v.push(Math.cos(x0) * raio, Math.sin(x0) * raio, 0, Math.cos(x1) * raio, Math.sin(x1) * raio, 0);
      }
    }
    return linhas(v);
  }
  function tracos(raio, n, compr) { // régua: um traço a cada 1/n de volta, mais comprido a cada 6
    const v = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), L = i % 6 === 0 ? compr * 2.2 : compr; v.push(c * raio, s * raio, 0, c * (raio + L), s * (raio + L), 0); }
    return linhas(v);
  }
  const aneis = [
    { geo: arcos(1.2, [[0.0, 1.85], [2.3, 3.0], [3.45, 5.6]]), giro: [0.22, 0.0, 0.0], vel: 0.2, alfa: 0.34 },
    { geo: tracos(1.27, 96, 0.03), giro: [1.25, 0.25, 0.0], vel: -0.12, alfa: 0.24 },
    { geo: arcos(1.34, [[0.3, 1.2], [2.9, 3.7], [4.6, 4.95]]), giro: [-1.15, 0.5, 0.4], vel: 0.34, alfa: 0.3 },
  ].map((a) => {
    const base = new THREE.Group(); base.rotation.set(a.giro[0], a.giro[1], a.giro[2]); cena.add(base);
    const mat = matLinha(a.alfa), l = new THREE.LineSegments(a.geo, mat); l.renderOrder = 3; base.add(l);
    return { l, mat, vel: a.vel, alfa: a.alfa };
  });

  /* ---------- barrinhas de áudio (de frente para a tela) ---------- */
  const NB = 120, RB = 1.12, barPos = new Float32Array(NB * 6);
  const barGeo = new THREE.BufferGeometry(); barGeo.setAttribute('position', new THREE.BufferAttribute(barPos, 3));
  const barMat = matLinha(0); const barras = new THREE.LineSegments(barGeo, barMat); barras.renderOrder = 3; cena.add(barras);
  function barrasPinta(t, amp) {
    for (let i = 0; i < NB; i++) {
      const a = (i / NB) * Math.PI * 2 + t * 0.15, c = Math.cos(a), s = Math.sin(a);
      const h = 0.012 + amp * 0.17 * (0.25 + 0.75 * Math.abs(Math.sin(i * 0.71 + t * 8.3) * Math.sin(i * 0.19 - t * 4.9)));
      const k = i * 6; barPos[k] = c * RB; barPos[k + 1] = s * RB; barPos[k + 2] = 0; barPos[k + 3] = c * (RB + h); barPos[k + 4] = s * (RB + h); barPos[k + 5] = 0;
    }
    barGeo.attributes.position.needsUpdate = true;
  }
  barrasPinta(0, 0);
  cena.traverse((o) => { o.frustumCulled = false; }); // a forma muda no shader: não deixa o three "cortar" pedaços

  /* ---------- tamanho e qualidade ---------- */
  const prBase = Math.min(window.devicePixelRatio || 1, 1.5), PASSOS = [1, 0.8, 0.65, 0.5];
  let pr = prBase, passo = 0, wA = 0, hA = 0, prA = 0, media = 16, lentoDesde = 0;
  function ajusta() {
    const w = tela.clientWidth || 900, h = tela.clientHeight || 800;
    if (w === wA && h === hA && pr === prA) return;
    wA = w; hA = h; prA = pr;
    r3.setPixelRatio(pr); r3.setSize(w, h, false);
    cam.aspect = w / h; cam.updateProjectionMatrix();
    U.uPix.value = pr * Math.min(w, h) / 800; // pontos acompanham o tamanho do quadro
  }
  // PC apertado (sem placa de vídeo / modo compatível): baixa a resolução do desenho em degraus, nunca trava
  function qualidade(dtMs) {
    media += (dtMs - media) * 0.05;
    if (media > 36 && passo < PASSOS.length - 1) {
      const agora = performance.now();
      if (!lentoDesde) lentoDesde = agora;
      else if (agora - lentoDesde > 1500) { passo++; pr = prBase * PASSOS[passo]; lentoDesde = 0; media = 24; }
    } else lentoDesde = 0;
  }

  /* ---------- quadro ---------- */
  const ALVO = { idle: [0.3, 0.8, 1.0], speaking: [0.3, 0.8, 1.0], listening: [0.2, 1.0, 0.55], thinking: [1.0, 0.62, 0.28] };
  let ultimo = 0, tempo = 0;
  function quadro(estado, nivel) {
    const agora = performance.now();
    let dt = ultimo ? (agora - ultimo) / 1000 : 1 / 60; ultimo = agora;
    if (!(dt > 0) || dt > 0.25) dt = 1 / 60; // voltou de uma pausa: continua de onde estava
    else qualidade(dt * 1000);
    ajusta();
    const lv = Math.max(0, Math.min(1, Number(nivel) || 0));
    const fala = estado === 'speaking' ? 1 : 0, ouve = estado === 'listening' ? 1 : 0, pensa = estado === 'thinking' ? 1 : 0;
    const k = Math.min(1, dt * 4);
    U.uSpeak.value += (fala - U.uSpeak.value) * k;
    U.uListen.value += (ouve - U.uListen.value) * k;
    U.uThink.value += (pensa - U.uThink.value) * k;
    U.uLevel.value = lv;
    tempo += dt * (0.85 + lv * 0.9 + U.uThink.value * 0.6);
    U.uTime.value = tempo;
    const alvo = ALVO[estado] || ALVO.idle, kc = Math.min(1, dt * (ouve ? 9 : 3));
    cor.r += (alvo[0] - cor.r) * kc; cor.g += (alvo[1] - cor.g) * kc; cor.b += (alvo[2] - cor.b) * kc;
    orbe.rotation.y += dt * (0.14 + lv * 0.22 + U.uThink.value * 0.5);
    orbe.rotation.x = 0.32 + 0.12 * Math.sin(tempo * 0.27);
    orbe.rotation.z = 0.07 * Math.sin(tempo * 0.19);
    mioloG.rotation.y -= dt * (0.35 + U.uThink.value * 0.8);
    for (const a of aneis) { a.l.rotation.z += dt * a.vel * (1 + U.uThink.value * 2.2 + lv * 0.6); a.mat.uniforms.uAlpha.value = a.alfa * (0.75 + lv * 0.6 + U.uThink.value * 0.3); }
    const amp = Math.max(0, Math.min(1, (lv - 0.1) * 1.6)) * Math.max(U.uSpeak.value, U.uListen.value);
    barrasPinta(tempo, amp); barMat.uniforms.uAlpha.value = 0.05 + amp * 0.38;
    r3.render(cena, cam);
  }

  // confere se tudo compilou antes de assumir o lugar da nuvem 2D
  try { ajusta(); r3.compile(cena, cam); r3.render(cena, cam); } catch (e) { console.warn('orbe Furana: falhou ao desenhar, fica a nuvem 2D', e); try { r3.dispose(); } catch { /* */ } return; }
  if ((r3.info.programs || []).some((p) => p.diagnostics && p.diagnostics.runnable === false)) { console.warn('orbe Furana: shader não compilou, fica a nuvem 2D'); r3.dispose(); return; }
  tela.addEventListener('webglcontextlost', (e) => { e.preventDefault(); console.warn('orbe Furana: perdeu o WebGL, volta a nuvem 2D'); window.ORBE = null; }, false);
  window.ORBE = {
    frame: quadro,
    info: () => ({ pr: Math.round(pr * 100) / 100, passo, msQuadro: Math.round(media), webgl2: !!r3.capabilities.isWebGL2 }),
  };
})();
