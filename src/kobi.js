/* Furana — mascote (SVG) com humores, estilos de olho e acessórios. Usado no entalho e no painel. */
(function () {
  const MOODS = {
    idle: 'Repouso', listen: 'Ouvindo', think: 'Pensando', talk: 'Falando', happy: 'Feliz', laugh: 'Rindo',
    love: 'Carinho', cool: 'Descolado', surprised: 'Surpreso', angry: 'Bravo', cry: 'Chorando', sleep: 'Dormindo', success: 'Conseguiu!',
  };
  const EYES = { round: 'Redondos', oval: 'Ovais', pixel: 'Pixel', big: 'Grandões', line: 'Tracinho' };
  const ACCESSORIES = {
    none: 'Nenhum', party: 'Chapéu de festa', crown: 'Coroa', headphones: 'Fones', bow: 'Laço', beanie: 'Gorro',
    cap: 'Boné', glasses: 'Óculos', halo: 'Auréola', horns: 'Chifrinhos', flower: 'Florzinha', santa: 'Gorro de Natal',
  };
  const BODIES = [
    ['Nuvem', '#F4F7FF', '#BFCDF5'], ['Menta', '#E8FFF4', '#9EE6C3'], ['Pêssego', '#FFF1E8', '#FFC2A3'], ['Lavanda', '#F6EEFF', '#CDB4FF'],
    ['Limão', '#FBFFE6', '#DDEB8A'], ['Céu', '#EAF7FF', '#94D0FF'], ['Rosa', '#FFEFF6', '#FFB3D1'], ['Grafite', '#6B6F7E', '#3A3D48'], ['Ouro', '#FFF6D6', '#F2C94C'],
  ];
  const EYE_COLORS = ['#A855F7', '#5AD8FF', '#FF7AC8', '#FFD25A', '#FFFFFF', '#FF5A5A', '#B78CFF'];

  function eyesFor(mood, style, c) {
    const L = 15, R = 25, Y = 18;
    const shape = (x, extra = '') => {
      if (style === 'mini') return `<rect x="${x - 2.1}" y="${Y - 3.8}" width="4.2" height="7.6" rx="2.1" fill="${c}" ${extra}/>`;
      if (style === 'pixel') return `<rect x="${x - 2.4}" y="${Y - 3}" width="4.8" height="6" rx="0.6" fill="${c}" ${extra}/>`;
      if (style === 'oval') return `<ellipse cx="${x}" cy="${Y}" rx="2.2" ry="3.6" fill="${c}" ${extra}/>`;
      if (style === 'big') return `<circle cx="${x}" cy="${Y}" r="3.7" fill="${c}" ${extra}/><circle cx="${x - 1.2}" cy="${Y - 1.4}" r="1.1" fill="#fff" opacity=".85"/>`;
      if (style === 'line') return `<rect x="${x - 3}" y="${Y - 0.9}" width="6" height="1.8" rx="0.9" fill="${c}" ${extra}/>`;
      return `<ellipse cx="${x}" cy="${Y}" rx="2.6" ry="3.3" fill="${c}" ${extra}/>`;
    };
    const arcUp = (x) => `<path d="M${x - 3} ${Y + 1.2} Q${x} ${Y - 3.2} ${x + 3} ${Y + 1.2}" stroke="${c}" stroke-width="1.9" fill="none" stroke-linecap="round"/>`;
    const arcDown = (x) => `<path d="M${x - 3} ${Y - 1} Q${x} ${Y + 2.6} ${x + 3} ${Y - 1}" stroke="${c}" stroke-width="1.9" fill="none" stroke-linecap="round"/>`;
    const heart = (x) => `<path d="M${x} ${Y + 3} l-3.2 -3.2 a1.9 1.9 0 0 1 3.2 -2.4 a1.9 1.9 0 0 1 3.2 2.4z" fill="#FF5A8A"/>`;
    const star = (x) => `<path d="M${x} ${Y - 3.6} l1.1 2.4 2.6.3-1.9 1.8.5 2.6-2.3-1.3-2.3 1.3.5-2.6-1.9-1.8 2.6-.3z" fill="#FFD25A"/>`;
    switch (mood) {
      case 'happy': return arcUp(L) + arcUp(R);
      case 'laugh': return arcUp(L) + arcUp(R) + `<path d="M17 21.5 Q20 25 23 21.5z" fill="${c}"/>`;
      case 'love': return heart(L) + heart(R);
      case 'success': return star(L) + star(R);
      case 'sleep': return arcDown(L) + arcDown(R);
      case 'cool': return `<rect x="9.5" y="14.5" width="21" height="6.4" rx="3" fill="#0A0A0E"/><rect x="11" y="15.6" width="7" height="2" rx="1" fill="#fff" opacity=".35"/>`;
      case 'surprised': return `<circle cx="${L}" cy="${Y}" r="3.8" fill="none" stroke="${c}" stroke-width="1.6"/><circle cx="${R}" cy="${Y}" r="3.8" fill="none" stroke="${c}" stroke-width="1.6"/><ellipse cx="20" cy="23" rx="1.4" ry="1.7" fill="${c}"/>`;
      case 'angry': return shape(L) + shape(R) + `<path d="M11.5 12.8 L18 15" stroke="${c}" stroke-width="1.6" stroke-linecap="round"/><path d="M28.5 12.8 L22 15" stroke="${c}" stroke-width="1.6" stroke-linecap="round"/>`;
      case 'cry': return arcDown(L) + arcDown(R) + `<path d="M13 20.5 q-1 2.5 0 3.6 q1 -1.1 0 -3.6z" fill="#5AD8FF"/><path d="M27 20.5 q-1 2.5 0 3.6 q1 -1.1 0 -3.6z" fill="#5AD8FF"/>`;
      case 'think': return `<g transform="translate(1.2 -1.6)">${shape(L)}${shape(R)}</g><circle cx="31" cy="12" r=".9" fill="${c}" opacity=".7"/>`;
      default: return shape(L) + shape(R);
    }
  }
  function accessory(a, body2) {
    switch (a) {
      case 'party': return '<path d="M12 7 L17 -6 L22 7z" fill="#FF5AA0"/><path d="M13.6 3 l7 0" stroke="#FFD25A" stroke-width="1.4"/><circle cx="17" cy="-6.5" r="1.8" fill="#FFD25A"/>';
      case 'crown': return '<path d="M10 7 L11 -1 L15.5 3.5 L20 -3 L24.5 3.5 L29 -1 L30 7z" fill="#F2C94C" stroke="#C99A1B" stroke-width=".7"/><circle cx="20" cy="2.5" r="1.2" fill="#FF5A5A"/>';
      case 'headphones': return '<path d="M4 19 Q4 2 20 2 Q36 2 36 19" stroke="#2B2E3B" stroke-width="2.6" fill="none"/><rect x="0.5" y="15" width="5.5" height="10" rx="2.5" fill="#FF5A8A"/><rect x="34" y="15" width="5.5" height="10" rx="2.5" fill="#FF5A8A"/>';
      case 'bow': return '<path d="M26 6 l-5 -4 v8z M26 6 l5 -4 v8z" fill="#FF5AA0"/><circle cx="26" cy="6" r="1.6" fill="#D93A7E"/>';
      case 'beanie': return '<path d="M5 10 Q5 -2 20 -2 Q35 -2 35 10z" fill="#5A7CFF"/><rect x="4" y="7.5" width="32" height="4" rx="2" fill="#3F5BD9"/><circle cx="20" cy="-3" r="2.6" fill="#fff"/>';
      case 'santa': return '<path d="M6 9 Q8 -3 22 -2 Q30 -1 34 6 L36 9z" fill="#E53935"/><rect x="4" y="7" width="32" height="4" rx="2" fill="#fff"/><circle cx="35" cy="5" r="2.4" fill="#fff"/>';
      case 'cap': return '<path d="M6 10 Q6 0 20 0 Q32 0 33 10z" fill="#30D158"/><path d="M20 9 L40 10 L38 12 L20 11z" fill="#1E9E43"/>';
      case 'glasses': return '<circle cx="15" cy="18" r="5" fill="none" stroke="#2B2E3B" stroke-width="1.4"/><circle cx="25" cy="18" r="5" fill="none" stroke="#2B2E3B" stroke-width="1.4"/><path d="M20 18h0" stroke="#2B2E3B" stroke-width="1.4"/>';
      case 'halo': return '<ellipse cx="20" cy="-1" rx="9" ry="2.6" fill="none" stroke="#FFD25A" stroke-width="1.8"/>';
      case 'horns': return `<path d="M9 8 L7 0 L13 6z" fill="#FF5A5A"/><path d="M31 8 L33 0 L27 6z" fill="#FF5A5A"/>`;
      case 'flower': return '<g transform="translate(29 5)"><circle r="2.2" cx="0" cy="-2.6" fill="#FF9EC8"/><circle r="2.2" cx="2.5" cy="0" fill="#FF9EC8"/><circle r="2.2" cx="0" cy="2.6" fill="#FF9EC8"/><circle r="2.2" cx="-2.5" cy="0" fill="#FF9EC8"/><circle r="1.6" fill="#FFD25A"/></g>';
      default: return '';
    }
  }
  // opts: { body, body2, visor, eye, eyeStyle, accessory, antenna, mood, blink, size, uid }
  function svg(o = {}) {
    const k = { body: '#F4F7FF', body2: '#BFCDF5', visor: '#1B1E2B', eye: '#A855F7', eyeStyle: 'round', accessory: 'none', antenna: true, blink: true, ...o };
    const size = k.size || 40; const id = 'kb' + (k.uid || Math.random().toString(36).slice(2, 7));
    const mood = k.mood || 'idle';
    const antC = mood === 'listen' ? '#FF453A' : mood === 'think' ? '#FFD60A' : mood === 'talk' ? '#5AD8FF' : k.eye;
    const ant = k.antenna && !['crown', 'beanie', 'santa', 'cap', 'party'].includes(k.accessory)
      ? `<line x1="27" y1="7" x2="31" y2="1.8" stroke="${k.body2}" stroke-width="2" stroke-linecap="round"/><circle class="kb-ant${mood === 'listen' || mood === 'think' ? ' kb-pulse' : ''}" cx="31.5" cy="1.8" r="2.4" fill="${antC}"/>` : '';
    const waves = mood === 'listen' ? '<path class="kb-wave" d="M37 14 q2.5 4 0 8" stroke="#FF453A" stroke-width="1.3" fill="none" stroke-linecap="round"/><path class="kb-wave kb-w2" d="M39.5 12 q3.8 6 0 12" stroke="#FF453A" stroke-width="1.1" fill="none" stroke-linecap="round" opacity=".7"/>' : '';
    const zz = mood === 'sleep' ? '<text x="33" y="6" font-size="6" font-weight="800" fill="#9BB0FF" class="kb-zz">z</text>' : '';
    const blink = k.blink && ['idle', 'listen', 'talk', 'think', 'angry'].includes(mood) ? ' kb-blink' : '';
    // rosto "Minimalista": quadradinho branco liso com olhos pretos em pílula (sem visor e sem antena)
    if (k.face === 'mini') {
      // sempre branquinho; sem antena o corpo fica no meio da altura (o espaço de cima era para a antena/chapéu)
      const bodyC = '#FFFFFF'; const eyeC = '#0B0C10';
      const em = eyesFor(mood, 'mini', eyeC);
      return `<svg class="kobi kb-${mood}" width="${size}" height="${size * 0.8}" viewBox="-2 -1.5 44 40" overflow="visible">
      <g class="kb-bodyg"><rect x="4" y="6" width="32" height="25" rx="8" fill="${bodyC}"/>
      <g class="kb-eyes" data-eyes><g class="kb-eyein${blink}">${em}</g></g>
      ${mood === 'talk' ? `<rect class="kb-mouth" x="17.5" y="24" width="5" height="1.6" rx=".8" fill="${eyeC}"/>` : ''}
      ${accessory(k.accessory, k.body2)}</g>${waves}${zz}
    </svg>`;
    }
    return `<svg class="kobi kb-${mood}" width="${size}" height="${size * 0.8}" viewBox="-2 -8 44 40" overflow="visible">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${k.body}"/><stop offset="1" stop-color="${k.body2}"/></linearGradient></defs>
      ${ant}
      <g class="kb-bodyg"><rect x="3" y="6" width="34" height="25" rx="11" fill="url(#${id})"/>
      <rect x="7" y="11" width="26" height="14" rx="7" fill="${k.visor}"/>
      <g class="kb-eyes" data-eyes><g class="kb-eyein${blink}">${eyesFor(mood, k.eyeStyle, k.eye)}</g></g>
      ${mood === 'talk' ? `<rect class="kb-mouth" x="17.5" y="22" width="5" height="1.6" rx=".8" fill="${k.eye}"/>` : ''}
      ${['love', 'happy', 'laugh'].includes(mood) ? '<ellipse cx="9.5" cy="23" rx="2" ry="1.1" fill="#FF8FB1" opacity=".55"/><ellipse cx="30.5" cy="23" rx="2" ry="1.1" fill="#FF8FB1" opacity=".55"/>' : ''}
      ${accessory(k.accessory, k.body2)}</g>${waves}${zz}
    </svg>`;
  }
  const CSS = `
  .kobi { overflow: visible; display: block; }
  .kobi .kb-eyes { transition: transform .12s ease-out; }
  .kobi .kb-blink { transform-origin: center; transform-box: fill-box; }
  .kobi.kb-blinknow .kb-blink { animation: kbBlink .3s ease-in-out; }
  @keyframes kbBlink { 0%, 100% { transform: scaleY(1); } 45%, 55% { transform: scaleY(.08); } }
  .kobi .kb-pulse { animation: kbPulse 1s infinite; }
  @keyframes kbPulse { 50% { opacity: .3; } }
  .kobi .kb-wave { animation: kbWave 1s infinite; } .kobi .kb-w2 { animation-delay: .25s; }
  @keyframes kbWave { 0%, 100% { opacity: .2; } 50% { opacity: 1; } }
  .kobi.kb-talk .kb-mouth { animation: kbTalk .28s infinite alternate; transform-origin: center; transform-box: fill-box; }
  @keyframes kbTalk { to { transform: scaleY(2.6); } }
  .kobi.kb-laugh .kb-bodyg, .kobi.kb-happy .kb-bodyg { animation: kbBounce .5s ease-in-out 3; transform-origin: 50% 100%; transform-box: fill-box; }
  @keyframes kbBounce { 50% { transform: translateY(-1.6px); } }
  .kobi.kb-angry .kb-bodyg { animation: kbShake .12s 6; } @keyframes kbShake { 50% { transform: translateX(.8px); } }
  .kobi.kb-surprised .kb-bodyg { animation: kbPop .3s ease; transform-origin: 50% 100%; transform-box: fill-box; } @keyframes kbPop { 50% { transform: scale(1.08); } }
  .kobi .kb-zz { animation: kbZz 2s infinite; } @keyframes kbZz { 0% { opacity: 0; transform: translate(0,0); } 50% { opacity: 1; } 100% { opacity: 0; transform: translate(3px,-5px); } }
  .kb-noanim .kobi * { animation: none !important; }`;
  if (!document.getElementById('kobi-css')) { const st = document.createElement('style'); st.id = 'kobi-css'; st.textContent = CSS; document.head.appendChild(st); }
  // piscada: em vez de uma animação infinita (que redesenha a tela 60x por segundo o tempo todo),
  // uma piscada rápida a cada 4–6 s. A tela só trabalha durante a piscada.
  if (!window.__kobiBlink) {
    window.__kobiBlink = true;
    const blinkOnce = () => {
      if (!document.hidden) {
        const els = new Set(); document.querySelectorAll('.kobi .kb-blink').forEach((g) => { const s = g.closest('.kobi'); if (s) els.add(s); });
        els.forEach((s) => { s.classList.add('kb-blinknow'); setTimeout(() => s.classList.remove('kb-blinknow'), 320); });
      }
      setTimeout(blinkOnce, 4000 + Math.random() * 2000);
    };
    setTimeout(blinkOnce, 3000);
  }
  function lookAt(root, dx, dy, intensity = 1) {
    const len = Math.hypot(dx, dy) || 1; const k = Math.min(1, len / 500) * intensity;
    const tx = (dx / len) * 1.8 * k, ty = (dy / len) * 1.4 * k;
    root.querySelectorAll('[data-eyes]').forEach((g) => g.setAttribute('transform', `translate(${tx.toFixed(2)} ${ty.toFixed(2)})`));
  }
  window.KOBI = { svg, lookAt, MOODS, EYES, ACCESSORIES, BODIES, EYE_COLORS };
})();
