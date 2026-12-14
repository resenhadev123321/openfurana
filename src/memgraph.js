// Memória do Furana em mapa (estilo Obsidian): cada memória é uma bolinha ligada ao assunto dela e às memórias parecidas.
window.MemGraph = (() => {
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const CATS = [
    ['pessoas', '👥', 'Pessoas', '#FF7AC8', /(namorad|espos|marid|filh|\bmae\b|\bpai\b|irma|amig|chefe|\bavo|\btio\b|\btia\b|prim[oa]|cunhad|sogr|se chama|nome d|crianc|bebe|familia|cachorr|gat[oa] |pet\b)/],
    ['gostos', '❤️', 'Gostos', '#FF5A6E', /(gosta|adora|\bama\b|prefer|favorit|curte|odeia|nao gosta|fa de|time|torce|musica|banda|cantor|comida|filme|serie|jogo|romance)/],
    ['rotina', '⏰', 'Rotina', '#FFD25A', /(acorda|dorme|todo dia|toda |segunda|terca|quarta|quinta|sexta|sabado|domingo|de manha|a noite|horario|rotina|academia|treina|almoc|janta|alarme|lembrete|tarefa|timer)/],
    ['trabalho', '💼', 'Trabalho', '#5AD8FF', /(trabalh|empresa|emprego|client|projeto|reuniao|escritorio|vende|loja|negocio|faculdade|estud|curso|escola|prova)/],
    ['conhecimento', '📚', 'Conhecimento', '#70B5FF', /(jesus|deus|biblia|historia|ciencia|quantos anos|quem foi|o que e|como funciona|significa|planeta|universo|guerra|livro|padre|santo|dom pedro|faleceu|morreu|nasceu|perguntou)/],
    ['tecnologia', '💻', 'Tecnologia', '#38E8B0', /(computador|\bpc\b|linux|windows|codigo|program|navegador|site|internet|\bx\b|twitter|instagram|youtube|spotify|discord|obsidian|github|servidor|\brpg\b|sugestoes de @)/],
    ['lugares', '📍', 'Lugares', '#30D158', /(mora|cidade|bairro|endereco|\brua\b|estado|pais|viag|casa d|praia)/],
    ['saude', '💊', 'Saúde', '#B78CFF', /(remedio|medic|alergi|doenc|saude|dieta|peso|dor |exame|dentista)/],
    ['datas', '🎂', 'Datas', '#FF9F0A', /(aniversari|casament|\bdata\b|dia \d|\d{1,2}\/\d{1,2})/],
  ];
  const OTHER = ['outros', '💡', 'Outras coisas', '#9AA0B4'];
  function catOf(text) { const t = norm(text); return CATS.find((c) => c[4].test(t)) || OTHER; }
  const STOP = new Set('que para pra com uma uns umas dos das nos nas pelo pela isso esse essa este esta ele ela eles elas meu minha meus minhas seu sua seus suas tem ter foi ser sao era muito mais menos quando onde como porque tambem sempre nunca gosta gosto chama todo toda dia usuario sobre depois antes ainda'.split(' '));
  function words(text) { return [...new Set(norm(text).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length >= 3 && !STOP.has(w)))]; }
  // monta o mapa: você no centro → assuntos → memórias, e memórias que falam da mesma coisa ligadas entre si
  function build(mems, name) {
    const nodes = [{ id: 'me', kind: 'me', label: name || 'Você', r: 13, color: '#fff' }];
    const links = []; const cats = {};
    for (const m of mems) {
      const c = catOf(m.text);
      if (!cats[c[0]]) { cats[c[0]] = { id: 'c:' + c[0], kind: 'cat', label: c[1] + ' ' + c[2], r: 9, color: c[3] }; nodes.push(cats[c[0]]); links.push(['me', 'c:' + c[0]]); }
      nodes.push({ id: m.id, kind: 'mem', label: m.text, r: m.star ? 7 : 5, color: c[3], star: !!m.star, mem: m, words: words(m.text), cat: c });
      links.push(['c:' + c[0], m.id]);
    }
    const memN = nodes.filter((n) => n.kind === 'mem');
    for (let i = 0; i < memN.length; i++) { let k = 0; for (let j = i + 1; j < memN.length && k < 3; j++) if (memN[i].words.some((w) => memN[j].words.includes(w))) { links.push([memN[i].id, memN[j].id, 1]); k++; } }
    return { nodes, links };
  }
  // posição inicial estável (mesma memória, mesmo lugar)
  const hash = (s) => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) | 0; return h; };

  // simulação de forças simples + desenho no canvas
  function create(canvas, opt = {}) {
    const ctx = canvas.getContext('2d'); let W = 0, H = 0, dpr = 1;
    let G = { nodes: [], links: [] }, byId = {}, hover = null, sel = null, drag = null, glow = new Set(), q = '', alpha = 1, raf = 0, pulses = [], scanning = false, t0 = performance.now();
    function size() { const r = canvas.getBoundingClientRect(); dpr = window.devicePixelRatio || 1; W = r.width; H = r.height; canvas.width = W * dpr; canvas.height = H * dpr; }
    function set(mems, name) {
      if (!W || !H) size();
      const w0 = W || 400, h0 = H || 300;
      const old = byId; G = build(mems, name); byId = {};
      for (const n of G.nodes) {
        const o = old[n.id]; const a = (hash(n.id) % 628) / 100, d = n.kind === 'me' ? 0 : n.kind === 'cat' ? 0.28 : 0.42;
        n.x = o ? o.x : w0 / 2 + Math.cos(a) * d * Math.min(w0, h0) + (Math.random() - 0.5) * 6; n.y = o ? o.y : h0 / 2 + Math.sin(a) * d * Math.min(w0, h0) + (Math.random() - 0.5) * 6;
        n.vx = 0; n.vy = 0; byId[n.id] = n;
      }
      G.L = G.links.map(([a, b, w]) => ({ a: byId[a], b: byId[b], w: w ? 0.3 : 1 })).filter((l) => l.a && l.b);
      alpha = 1; start();
    }
    function step() {
      const N = G.nodes, k = Math.sqrt((W * H) / Math.max(8, N.length)) * 0.55;
      for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) {
        const a = N[i], b = N[j]; let dx = a.x - b.x, dy = a.y - b.y; let d2 = dx * dx + dy * dy || 0.01; if (d2 > 90000) continue;
        const f = Math.min(0.5, (k * k) / d2 * 0.012) * alpha; a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f;
      }
      const R = Math.min(W, H);
      for (const l of G.L) { const dx = l.b.x - l.a.x, dy = l.b.y - l.a.y, d = Math.sqrt(dx * dx + dy * dy) || 1; const want = l.w < 1 ? R * 0.22 : (l.a.kind === 'me' ? R * 0.24 : R * 0.13); const f = (d - want) / d * 0.05 * alpha * l.w; l.a.vx += dx * f; l.a.vy += dy * f; l.b.vx -= dx * f; l.b.vy -= dy * f; }
      for (const n of N) {
        if (n === drag) continue; n.vx += (W / 2 - n.x) * 0.012 * alpha; n.vy += (H / 2 - n.y) * 0.012 * alpha;
        if (n.kind === 'me') { n.vx += (W / 2 - n.x) * 0.05; n.vy += (H / 2 - n.y) * 0.05; }
        n.vx *= 0.82; n.vy *= 0.82; n.x += n.vx; n.y += n.vy; n.x = Math.max(12, Math.min(W - 12, n.x)); n.y = Math.max(12, Math.min(H - 12, n.y));
      }
      alpha = Math.max(scanning ? 0.25 : 0.02, alpha * 0.985);
    }
    const near = (n) => { if (!n) return new Set(); const s = new Set([n.id]); for (const l of G.L) { if (l.a === n) s.add(l.b.id); if (l.b === n) s.add(l.a.id); } return s; };
    function draw(now) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      const focus = hover || sel; const nb = near(focus); const qq = norm(q);
      const match = (n) => qq && n.kind === 'mem' && norm(n.label).includes(qq);
      // ligações
      for (const l of G.L) {
        const hot = focus && (l.a === focus || l.b === focus); const lit = glow.has(l.a.id) || glow.has(l.b.id);
        ctx.strokeStyle = hot ? 'rgba(255,255,255,.55)' : lit ? 'rgba(155,243,90,.55)' : `rgba(255,255,255,${l.w < 1 ? 0.07 : 0.13})`;
        ctx.lineWidth = hot || lit ? 1.4 : 1; ctx.setLineDash(l.w < 1 ? [3, 4] : []); ctx.beginPath(); ctx.moveTo(l.a.x, l.a.y); ctx.lineTo(l.b.x, l.b.y); ctx.stroke();
      }
      ctx.setLineDash([]);
      // pulsos correndo pelas ligações (cérebro trabalhando)
      if (scanning && G.L.length && Math.random() < 0.5) { const l = G.L[Math.floor(Math.random() * G.L.length)]; pulses.push({ l, t: 0, rev: Math.random() < 0.5 }); }
      pulses = pulses.filter((p) => (p.t += 0.035) < 1);
      for (const p of pulses) { const a = p.rev ? p.l.b : p.l.a, b = p.rev ? p.l.a : p.l.b; const x = a.x + (b.x - a.x) * p.t, y = a.y + (b.y - a.y) * p.t; ctx.fillStyle = 'rgba(155,243,90,.95)'; ctx.shadowColor = '#A855F7'; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(x, y, 2, 0, 7); ctx.fill(); ctx.shadowBlur = 0; }
      // bolinhas
      for (const n of G.nodes) {
        const dim = (focus && !nb.has(n.id)) || (qq && n.kind === 'mem' && !match(n));
        const lit = glow.has(n.id) || match(n);
        const pulse = (lit ? 1 + Math.sin(now / 160) * 0.25 : 1) * (opt.mini ? 0.5 : 1);
        ctx.globalAlpha = dim ? 0.18 : 1;
        if (lit || n === focus) { ctx.shadowColor = n.color; ctx.shadowBlur = 18; }
        ctx.fillStyle = n.color; ctx.beginPath(); ctx.arc(n.x, n.y, n.r * pulse, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
        if (n.star) { ctx.fillStyle = '#FFD25A'; ctx.font = '10px sans-serif'; ctx.fillText('★', n.x + n.r - 1, n.y - n.r + 2); }
        // nomes: você e assuntos sempre; memórias quando o mouse passa, quando acende ou quando são poucas
        const showLbl = !opt.mini && (n.kind !== 'mem' || n === focus || lit || (opt.labels !== false && G.nodes.length < 14));
        if (showLbl) {
          const txt = n.kind === 'mem' ? (n.label.length > 34 ? n.label.slice(0, 33) + '…' : n.label) : n.label;
          ctx.font = (n.kind === 'mem' ? '500 11px' : '700 12px') + ' "Segoe UI", system-ui, sans-serif'; ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(0,0,0,.6)'; const tw = ctx.measureText(txt).width; if (n.kind === 'mem') ctx.fillRect(n.x - tw / 2 - 4, n.y + n.r + 3, tw + 8, 15);
          ctx.fillStyle = n.kind === 'mem' ? '#fff' : 'rgba(255,255,255,.85)'; ctx.fillText(txt, n.x, n.y + n.r + 14);
        }
        ctx.globalAlpha = 1;
      }
    }
    function loop(now) { if (!canvas.isConnected) { raf = 0; return; } const r = canvas.getBoundingClientRect(); if (r.width && r.height && (Math.abs(r.width - W) > 1 || Math.abs(r.height - H) > 1)) size(); if (!W || !H) { raf = requestAnimationFrame(loop); return; } step(); draw(now); raf = requestAnimationFrame(loop); }
    function start() { if (!raf) raf = requestAnimationFrame(loop); }
    const at = (e) => { const r = canvas.getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top; let best = null, bd = 16; for (const n of G.nodes) { const d = Math.hypot(n.x - x, n.y - y) - n.r; if (d < bd) { bd = d; best = n; } } return { x, y, n: best }; };
    if (opt.interactive !== false) {
      // a memória só acompanha o mouse enquanto o botão está apertado. No Mac (trackpad) às vezes o "soltar" não chegava
      // e ela ficava grudada no cursor: agora solta também se o botão já não está apertado, se a captura do mouse se perde ou se é cancelada
      const release = () => { drag = null; };
      canvas.addEventListener('pointermove', (e) => { const p = at(e); if (drag && e.buttons === 0) release(); if (drag) { drag.x = p.x; drag.y = p.y; alpha = Math.max(alpha, 0.3); } else { hover = p.n; canvas.style.cursor = p.n ? 'pointer' : 'default'; } });
      canvas.addEventListener('pointerdown', (e) => { const p = at(e); if (p.n) { drag = p.n; try { canvas.setPointerCapture(e.pointerId); } catch { /* */ } } });
      canvas.addEventListener('pointerup', (e) => { const p = at(e); const d = drag; release(); try { canvas.releasePointerCapture(e.pointerId); } catch { /* */ } if (d && (p.n === d || Math.hypot(d.x - p.x, d.y - p.y) <= d.r + 16) && opt.onPick) { sel = d; opt.onPick(d); } });
      canvas.addEventListener('pointercancel', release);
      canvas.addEventListener('lostpointercapture', release);
      window.addEventListener('pointerup', release);
      window.addEventListener('blur', release);
      canvas.addEventListener('pointerleave', () => { hover = null; });
    }
    size();
    return {
      set, start, resize: () => { size(); alpha = 0.6; },
      search(s) { q = s || ''; }, select(id) { sel = id ? byId[id] : null; },
      glow(ids) { glow = new Set(ids || []); }, scan(on) { scanning = !!on; alpha = Math.max(alpha, on ? 0.5 : alpha); },
      get nodes() { return G.nodes; },
    };
  }
  return { create, catOf, words, CATS, OTHER };
})();
