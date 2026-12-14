/* Loja do Furana — catálogo (RASCUNHO / TESTE). Todos os itens são criações originais, sem marcas ou personagens de terceiros.
   Coordenadas no mesmo espaço do kobi.js: corpo x3–37 y6–31, visor x7–33 y11–25, olhos em (15,18) e (25,18). Pets ficam à direita (x39–49). */
(function () {
  const RAR = {
    comum: { n: 'Comum', c: '#A6ADBF' },
    incomum: { n: 'Incomum', c: '#4CD97B' },
    raro: { n: 'Raro', c: '#4DA3FF' },
    epico: { n: 'Épico', c: '#B77CFF' },
    lendario: { n: 'Lendário', c: '#FFB020' },
  };
  const SLOTS = { pele: 'Peles', roupa: 'Roupas', chapeu: 'Chapéus', tenis: 'Tênis', rosto: 'Rosto', efeito: 'Efeitos', pet: 'Pets', emoji: 'Emojis' };
  const SLOT1 = { pele: 'Pele', roupa: 'Roupa', chapeu: 'Chapéu', tenis: 'Tênis', rosto: 'Rosto', efeito: 'Efeito', pet: 'Pet', emoji: 'Emoji', kit: 'Kit' };
  // um pé de tênis cano alto visto de lado (≈10 x 7.4), c = cores
  function sneaker(c, uid) {
    const g = c.glow ? ` filter="drop-shadow(0 0 .8px ${c.glow})"` : '';
    return `<g${g}>
      ${c.spring ? '<path d="M2 7.2 l1.4 1 l-1.4 1 l1.4 1 l-1.4 1 M8 7.2 l1.4 1 l-1.4 1 l1.4 1 l-1.4 1" stroke="#9AA3B5" stroke-width=".7" fill="none"/><rect x="0.6" y="11.2" width="10" height="1" rx=".5" fill="#333"/>' : ''}
      <path d="M.6 5.8 V1 Q.6 0 1.6 0 H4.6 Q5.3 0 5.4 .7 L5.7 2.5 Q8.7 2.9 10.1 4.4 Q10.7 5.2 10.3 5.8z" fill="${c.up}" stroke="#0003" stroke-width=".25"/>
      <path d="M5.8 3.3 Q8.5 3.5 9.9 4.7 Q10.3 5.3 10 5.8 H5.9z" fill="${c.toe}"/>
      <rect x=".6" y="0" width="4.6" height="1.5" rx=".6" fill="${c.col}"/>
      <path d="M1.2 3.6 L3.4 2.6 L3 3.5 L5.2 3 L2.6 4.6 L3 3.8z" fill="${c.acc}"/>
      <path d="M4.9 1.5 h1.4 M5.1 2.4 h1.5 M5.6 3.2 h1.3" stroke="${c.acc}" stroke-width=".35" stroke-linecap="round" opacity=".8"/>
      ${c.stars ? '<circle cx="2" cy="2" r=".3" fill="#fff"/><circle cx="7.5" cy="4.2" r=".25" fill="#fff"/><circle cx="3.8" cy="4.8" r=".25" fill="#fff"/>' : ''}
      ${c.shine ? '<path class="lj-pulse" d="M1.4 1.8 L2.4 1.8 L1.6 5 L.9 5z M6.6 3.6 L7.4 3.7 L7 5.4 L6.4 5.4z" fill="#fff" opacity=".85"/>' : ''}
      <rect x="0" y="5.6" width="11" height="1.7" rx=".7" fill="${c.sole}" stroke="#0003" stroke-width=".25"/>
      ${c.wings ? '<g class="lj-flap"><path d="M.4 1.6 Q-3.4 .2 -4.4 -2.2 Q-2 -1 -1.6 .2 Q-3.6 .2 -4 1.6 Q-1.6 2.4 .4 3z" fill="#fff" stroke="#7FD6FF" stroke-width=".3"/></g>' : ''}
    </g>`;
  }
  const feetSVG = (c) => `<g class="lj-feet${c.spring ? ' lj-bounce' : ''}"><g transform="translate(5.6 30) scale(1.3)">${sneaker(c)}</g><g transform="translate(20.6 30) scale(1.3)">${sneaker(c)}</g></g>`;

  /* ---------- peças de desenho reaproveitadas ---------- */
  const star4 = (x, y, s, c, cls = 'lj-twinkle', d = 0) => `<path class="${cls}" style="animation-delay:${d}s" d="M${x} ${y - s} Q${x + s * 0.18} ${y - s * 0.18} ${x + s} ${y} Q${x + s * 0.18} ${y + s * 0.18} ${x} ${y + s} Q${x - s * 0.18} ${y + s * 0.18} ${x - s} ${y} Q${x - s * 0.18} ${y - s * 0.18} ${x} ${y - s}z" fill="${c}"/>`;
  const heart = (x, y, s, d, cls = 'lj-float', c = '#FF5A8A') => `<path class="${cls}" style="animation-delay:${d}s" d="M${x} ${y + s} l-${s} -${s} a${s * 0.6} ${s * 0.6} 0 0 1 ${s} -${s * 0.75} a${s * 0.6} ${s * 0.6} 0 0 1 ${s} ${s * 0.75}z" fill="${c}"/>`;
  const frame = (c, w = 0) => `<rect x="5.4" y="9.4" width="29.2" height="17.2" rx="8.6" fill="${c}"${w ? ` stroke="${w}" stroke-width=".6"` : ''}/>`;
  const both = (left) => left + `<g transform="translate(40 0) scale(-1 1)">${left}</g>`;
  const burst = (x, y, c, d) => `<g class="lj-burst" style="animation-delay:${d}s">${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => { const r = (a * Math.PI) / 180; return `<line x1="${(x + Math.cos(r) * 1).toFixed(2)}" y1="${(y + Math.sin(r) * 1).toFixed(2)}" x2="${(x + Math.cos(r) * 3).toFixed(2)}" y2="${(y + Math.sin(r) * 3).toFixed(2)}" stroke="${c}" stroke-width=".7" stroke-linecap="round"/>`; }).join('')}</g>`;
  const pixel = (x0, y0, rows, pal) => rows.map((r, j) => [...r].map((ch, i) => (pal[ch] ? `<rect x="${x0 + i}" y="${y0 + j}" width="1.02" height="1.02" fill="${pal[ch]}"/>` : '')).join('')).join('');
  const scales = () => { let p = ''; for (const y of [25.5, 28, 30.5]) for (let x = (y === 28 ? 1.5 : 0); x < 40; x += 3) p += `M${x} ${y} q1.5 -2 3 0 `; return `<path d="${p}" fill="none" stroke="#8A6408" stroke-width=".55"/>`; };

  const ITEMS = [
    /* ================= PELES (muda a cor do Furana) ================= */
    { id: 'p_menta', slot: 'pele', r: 'comum', preco: 0.49, nome: 'Menta Neon', desc: 'Verde fresquinho.', base: { body: '#E9FFF2', body2: '#3EE08F' } },
    { id: 'p_sol', slot: 'pele', r: 'comum', preco: 0.79, nome: 'Pôr do Sol', desc: 'Laranja e rosa de fim de tarde.', base: { body: '#FFE3B8', body2: '#FF6A88' } },
    { id: 'p_chiclete', slot: 'pele', r: 'comum', preco: 0.79, nome: 'Chiclete', desc: 'Rosa docinho.', base: { body: '#FFE6F7', body2: '#FF7AD9', eye: '#FFFFFF' } },
    { id: 'p_oceano', slot: 'pele', r: 'incomum', preco: 1.49, nome: 'Oceano', desc: 'Azul do fundo do mar.', base: { body: '#CFF3FF', body2: '#2D7CF0', eye: '#5AD8FF' } },
    { id: 'p_carbono', slot: 'pele', r: 'incomum', preco: 1.99, nome: 'Fibra de Carbono', desc: 'Escuro, com olhos vermelhos.', base: { body: '#4A4E5C', body2: '#15171E', visor: '#000000', eye: '#FF5A5A' },
      art: '<path d="M0 8 L40 30 M0 14 L30 32 M6 4 L42 24 M14 2 L44 18" stroke="#fff" stroke-opacity=".05" stroke-width="1.6"/>' },
    { id: 'p_gelo', slot: 'pele', r: 'raro', preco: 3.49, nome: 'Gelo', desc: 'Branquinho e gelado.', base: { body: '#FFFFFF', body2: '#9FE7FF', visor: '#0E2A3A', eye: '#9FE7FF' },
      art: star4(8, 27, 1.2, '#fff', 'lj-twinkle', 0) + star4(32, 9, 1, '#fff', 'lj-twinkle', 0.9) },
    { id: 'p_galaxia', slot: 'pele', r: 'raro', preco: 3.99, nome: 'Galáxia', desc: 'Um universo inteiro no corpinho.', base: { body: '#6A4CFF', body2: '#1B1046', eye: '#FFD25A' },
      art: '<circle cx="6" cy="27" r=".5" fill="#fff"/><circle cx="34" cy="28" r=".4" fill="#fff"/><circle cx="20" cy="29.5" r=".35" fill="#fff"/><circle cx="31" cy="8.5" r=".45" fill="#fff"/>' + star4(9, 8.6, 1, '#fff', 'lj-twinkle', 0.4) },
    { id: 'p_lava', slot: 'pele', r: 'raro', preco: 4.49, nome: 'Lava', desc: 'Quente e com rachaduras brilhando.', base: { body: '#FFB347', body2: '#C2180E', visor: '#2A0A05', eye: '#FFE14A' },
      art: '<path class="lj-pulse" d="M4 27 l4 -2 l2 3 l4 -1 M36 28 l-3 -2 l-2 2 l-4 -1 M33 8 l-3 2 l1 2" stroke="#FFE14A" stroke-width=".6" fill="none"/>' },
    { id: 'p_ouro', slot: 'pele', r: 'epico', preco: 7.9, nome: 'Ouro Maciço', desc: 'Para um Furana que vale ouro.', base: { body: '#FFF3B0', body2: '#D39B14', visor: '#2B1E05', eye: '#FFFFFF' },
      art: '<path class="lj-holo" d="M-6 0 h4 l-10 40 h-4z" fill="#fff" opacity=".45"/>' },
    { id: 'p_cromado', slot: 'pele', r: 'epico', preco: 8.9, nome: 'Cromado', desc: 'Espelhado como um carro novo.', base: { body: '#FFFFFF', body2: '#8B93A6', visor: '#0A0C12', eye: '#5AD8FF' },
      art: '<path class="lj-holo" d="M-6 0 h4 l-10 40 h-4z" fill="#fff" opacity=".7"/><rect x="0" y="27" width="40" height="1" fill="#fff" opacity=".5"/>' },
    { id: 'p_holo', slot: 'pele', r: 'lendario', preco: 14.9, nome: 'Holográfico', desc: 'Muda de cor conforme a luz passa.', novo: true, base: { body: '#B8FFF4', body2: '#D9A8FF', visor: '#1B1340', eye: '#FFFFFF' },
      art: '<g class="lj-rgb"><rect x="0" y="0" width="40" height="40" fill="#FF7AD9" opacity=".18"/></g><path class="lj-holo" d="M-6 0 h5 l-10 40 h-5z" fill="#fff" opacity=".6"/>' },
    { id: 'p_diamante', slot: 'pele', r: 'lendario', preco: 17.9, nome: 'Diamante', desc: 'Lapidado, com brilhos nas facetas.', novo: true, base: { body: '#EFFFFF', body2: '#7FD6FF', visor: '#062033', eye: '#BFF6FF' },
      art: '<path d="M3 14 L12 6 M37 14 L28 6 M3 24 L10 31 M37 24 L30 31 M12 6 L20 10 L28 6 M10 31 L20 27 L30 31" stroke="#fff" stroke-opacity=".8" stroke-width=".5" fill="none"/>' + star4(6, 9, 1.4, '#fff', 'lj-twinkle', 0) + star4(34, 28, 1.2, '#fff', 'lj-twinkle', 0.8) },

    /* ================= ROUPAS (dentro do corpo, por baixo do visor) ================= */
    { id: 'pijama', slot: 'roupa', r: 'comum', preco: 0.49, nome: 'Pijama de Nuvem', desc: 'Fofinho para as madrugadas no PC.',
      art: '<rect x="0" y="23.5" width="40" height="9" fill="#CFE3FF"/><circle cx="10" cy="28" r="1.6" fill="#fff"/><circle cx="20" cy="29.5" r="1.4" fill="#fff"/><circle cx="29" cy="27.5" r="1.7" fill="#fff"/>' },
    { id: 'regata', slot: 'roupa', r: 'comum', preco: 0.49, nome: 'Regata de Praia', desc: 'Calor? O Furana está pronto.',
      art: '<rect x="0" y="24.5" width="40" height="8" fill="#FF8A3D"/><path d="M3 24.5 Q8 28 12 24.5 M28 24.5 Q32 28 37 24.5" fill="#FFB98A"/><circle cx="20" cy="28.6" r="1.8" fill="#FFE14A"/>' },
    { id: 'camiseta', slot: 'roupa', r: 'comum', preco: 0.79, nome: 'Camiseta Azul', desc: 'O básico que combina com tudo.',
      art: '<rect x="0" y="24.5" width="40" height="8" fill="#4A7CFF"/><path d="M15.5 24.5 Q20 27.6 24.5 24.5" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1"/>' },
    { id: 'marinheiro', slot: 'roupa', r: 'comum', preco: 0.99, nome: 'Listrada Marinheiro', desc: 'Listras para navegar pela internet.',
      art: '<rect x="0" y="24" width="40" height="9" fill="#fff"/><rect x="0" y="25.6" width="40" height="1.1" fill="#24345E"/><rect x="0" y="27.9" width="40" height="1.1" fill="#24345E"/><rect x="0" y="30.2" width="40" height="1.1" fill="#24345E"/><path d="M18 24 L22 24 L20 27.5z" fill="#E53935"/>' },
    { id: 'chef', slot: 'roupa', r: 'comum', preco: 0.99, nome: 'Dólmã de Chef', desc: 'Para cozinhar ideias.',
      art: '<rect x="0" y="23" width="40" height="10" fill="#FAFBFD"/><path d="M16 23 L20 26.6 L24 23z" fill="#E53935"/><circle cx="17" cy="28" r=".6" fill="#B8BECB"/><circle cx="23" cy="28" r=".6" fill="#B8BECB"/><circle cx="17" cy="30.4" r=".6" fill="#B8BECB"/><circle cx="23" cy="30.4" r=".6" fill="#B8BECB"/>' },
    { id: 'futebol', slot: 'roupa', r: 'incomum', preco: 1.49, nome: 'Camisa Canarinho', desc: 'Amarela e verde, pronta para o jogo.',
      art: '<rect x="0" y="23.5" width="40" height="9" fill="#FFD21F"/><path d="M15 23.5 L20 26.5 L25 23.5" fill="none" stroke="#1E9E43" stroke-width="1.6"/><text x="20" y="30.6" text-anchor="middle" font-size="4.2" font-weight="900" fill="#1F4FBF" font-family="Arial">10</text>' },
    { id: 'moletom', slot: 'roupa', r: 'incomum', preco: 1.99, nome: 'Moletom Cinza', desc: 'Confortável, com bolso canguru.',
      art: '<rect x="0" y="23" width="40" height="10" fill="#8E94A3"/><rect x="13" y="27" width="14" height="4.5" rx="1.6" fill="#767C8B"/><path d="M17.5 23 v3.4 M22.5 23 v3.4" stroke="#fff" stroke-width=".7" stroke-linecap="round"/>' },
    { id: 'natal', slot: 'roupa', r: 'incomum', preco: 1.99, nome: 'Suéter de Natal', desc: 'Feio do jeito certo.', novo: true,
      art: '<rect x="0" y="23" width="40" height="10" fill="#C62828"/><path d="M0 27 l2 -1.5 2 1.5 2 -1.5 2 1.5 2 -1.5 2 1.5 2 -1.5 2 1.5 2 -1.5 2 1.5 2 -1.5 2 1.5 2 -1.5 2 1.5 2 -1.5 2 1.5 2 -1.5 2 1.5 2 -1.5 2 1.5" fill="none" stroke="#fff" stroke-width=".7"/><rect x="0" y="29.6" width="40" height="1.4" fill="#2E7D32"/>' + star4(20, 24.6, 1, '#FFD21F', 'lj-twinkle', 0) },
    { id: 'jeans', slot: 'roupa', r: 'incomum', preco: 2.49, nome: 'Jaqueta Jeans', desc: 'Estilo anos 90 com botões de metal.',
      art: '<rect x="0" y="23" width="40" height="10" fill="#3D6BB3"/><path d="M20 23 V32" stroke="#2C528F" stroke-width=".8"/><path d="M12 23 L17 23 L18.5 27z M28 23 L23 23 L21.5 27z" fill="#5C87CC"/><circle cx="21.6" cy="28.6" r=".6" fill="#E8C35A"/><circle cx="21.6" cy="30.6" r=".6" fill="#E8C35A"/><path d="M8 27.5 h6 M26 27.5 h6" stroke="#E8C35A" stroke-width=".5" stroke-dasharray=".8 .6"/>' },
    { id: 'jaleco', slot: 'roupa', r: 'incomum', preco: 2.49, nome: 'Jaleco de Cientista', desc: 'Para experimentos (seguros).',
      art: '<rect x="0" y="22.5" width="40" height="10" fill="#F4F6FA"/><path d="M20 22.5 V32" stroke="#C9CFDA" stroke-width=".7"/><path d="M13 22.5 L18 22.5 L19.4 26.5z M27 22.5 L22 22.5 L20.6 26.5z" fill="#DDE2EA"/><rect x="24.5" y="26.8" width="5" height="3" rx=".5" fill="none" stroke="#C9CFDA" stroke-width=".5"/><path d="M26 25.6 v2.6" stroke="#2E6BE6" stroke-width=".7"/>' },
    { id: 'terno', slot: 'roupa', r: 'incomum', preco: 2.99, nome: 'Terno Executivo', desc: 'Pronto para a reunião das 9h.',
      art: '<rect x="0" y="23" width="40" height="10" fill="#1F2A4A"/><path d="M16 23 L20 28 L24 23z" fill="#fff"/><path d="M19.3 24 h1.4 l.6 5 l-1.3 1.2 l-1.3 -1.2z" fill="#C62828"/>' },
    { id: 'kimono', slot: 'roupa', r: 'raro', preco: 3.99, nome: 'Kimono Sakura', desc: 'Rosa com flores de cerejeira.',
      art: '<rect x="0" y="22.5" width="40" height="10" fill="#F7A8C4"/><path d="M13 22.5 L22 32 M27 22.5 L18 32" stroke="#C2557F" stroke-width="1.3"/><rect x="0" y="27.2" width="40" height="2.4" fill="#8A2F5A"/><circle cx="9" cy="25" r="1" fill="#fff"/><circle cx="31" cy="30.6" r="1" fill="#fff"/>' },
    { id: 'pirata', slot: 'roupa', r: 'raro', preco: 3.99, nome: 'Traje de Pirata', desc: 'Listras e colete de capitão.',
      art: '<rect x="0" y="23" width="40" height="10" fill="#fff"/><rect x="0" y="25" width="40" height="1.2" fill="#C62828"/><rect x="0" y="27.6" width="40" height="1.2" fill="#C62828"/><rect x="0" y="30.2" width="40" height="1.2" fill="#C62828"/><path d="M0 23 h14 l2 10 h-16z M40 23 h-14 l-2 10 h16z" fill="#1A1A1A"/><circle cx="14.6" cy="27" r=".5" fill="#E8C35A"/><circle cx="25.4" cy="27" r=".5" fill="#E8C35A"/>' },
    { id: 'smoking', slot: 'roupa', r: 'raro', preco: 4.49, de: 5.99, nome: 'Smoking de Gala', desc: 'Para reuniões muito importantes.',
      art: '<rect x="0" y="23" width="40" height="10" fill="#15161C"/><path d="M15 23 L20 31 L25 23z" fill="#fff"/><path d="M17.6 24.6 L20 25.6 L22.4 24.6 L22.4 26.8 L20 25.8 L17.6 26.8z" fill="#E53935"/><circle cx="20" cy="28.4" r=".45" fill="#15161C"/>' },
    { id: 'cavaleiro', slot: 'roupa', r: 'raro', preco: 5.49, nome: 'Armadura de Cavaleiro', desc: 'Placas de metal com rebites.',
      art: '<rect x="0" y="5" width="40" height="28" fill="#B8C0CC"/>' + frame('#8E97A6') + '<path d="M0 26.5 H40 M0 29.2 H40" stroke="#7D8696" stroke-width=".6"/><circle cx="6" cy="28" r=".5" fill="#ECEFF4"/><circle cx="34" cy="28" r=".5" fill="#ECEFF4"/><circle cx="20" cy="28" r=".5" fill="#ECEFF4"/><path d="M8 7 L32 7" stroke="#fff" stroke-opacity=".5" stroke-width=".8"/>' },
    { id: 'dino', slot: 'roupa', r: 'epico', preco: 6.9, nome: 'Fantasia de Dino', desc: 'Raaawr! Verdinho e com barriga.', novo: true,
      art: '<rect x="0" y="5" width="40" height="28" fill="#4CB050"/><ellipse cx="20" cy="30.5" rx="9" ry="4" fill="#CDEB8B"/><circle cx="6.5" cy="11" r="1.4" fill="#3A8F3E"/><circle cx="34" cy="9.5" r="1.1" fill="#3A8F3E"/><circle cx="33" cy="28" r="1.2" fill="#3A8F3E"/>' + frame('#3A8F3E') },
    { id: 'ninja', slot: 'roupa', r: 'epico', preco: 7.9, nome: 'Roupa de Ninja', desc: 'Silencioso como um clique.',
      art: '<rect x="0" y="5" width="40" height="28" fill="#1C1C22"/>' + frame('#26262E') + '<rect x="0" y="7.4" width="40" height="2.4" fill="#D32F2F"/><path d="M36 8.6 l4 -1.6 M36 8.6 l4 1.4" stroke="#D32F2F" stroke-width="1"/>' },
    { id: 'mago', slot: 'roupa', r: 'epico', preco: 8.9, nome: 'Manto de Mago Estelar', desc: 'Um manto que guarda uma noite inteira de estrelas.',
      art: '<rect x="0" y="5" width="40" height="28" fill="#3B2A7A"/>' + frame('#2A1D5C', '#E8C35A') + '<path d="M3 23 Q20 29 37 23" fill="none" stroke="#E8C35A" stroke-width="1"/>' + star4(9, 28.5, 1.4, '#FFE07A', 'lj-twinkle', 0) + star4(31, 29, 1.1, '#FFE07A', 'lj-twinkle', 0.7) + star4(21, 29.8, 0.9, '#fff', 'lj-twinkle', 1.3) },
    { id: 'espacial', slot: 'roupa', r: 'epico', preco: 7.9, de: 9.9, nome: 'Traje Espacial', desc: 'Pronto para decolar do topo da tela.',
      art: '<rect x="0" y="5" width="40" height="28" fill="#EEF1F7"/>' + frame('#C8CEDA') + '<rect x="0" y="27" width="40" height="2" fill="#FF7A1A"/><circle cx="31" cy="29.6" r="1.6" fill="#2E6BE6"/><rect x="7" y="28.8" width="5" height="1.6" rx=".5" fill="#9AA3B4"/>' },
    { id: 'cyber', slot: 'roupa', r: 'epico', preco: 9.9, nome: 'Jaqueta Cyber', desc: 'Neon rosa e azul da cidade do futuro.', novo: true,
      art: '<rect x="0" y="22" width="40" height="11" fill="#1B1030"/><g class="lj-pulse"><path d="M12 22 L18 27 L18 33 M28 22 L22 27 L22 33" fill="none" stroke="#FF3CC8" stroke-width=".8"/><path d="M0 29 H14 M26 29 H40" stroke="#3CF0FF" stroke-width=".7"/></g>' },
    { id: 'samurai', slot: 'roupa', r: 'lendario', preco: 14.9, nome: 'Armadura Samurai Neon', desc: 'Placas escuras com luzes neon que pulsam.',
      art: '<rect x="0" y="5" width="40" height="28" fill="#1A1D2E"/>' + frame('#24283D', '#3CF0FF') + '<g class="lj-pulse"><path d="M4 26 Q20 30 36 26 M4 29 Q20 33 36 29" fill="none" stroke="#3CF0FF" stroke-width=".8"/><path d="M5 12 L5 22 M35 12 L35 22" stroke="#FF3CC8" stroke-width="1"/></g>' },
    { id: 'dragao', slot: 'roupa', r: 'lendario', preco: 17.9, nome: 'Armadura Dragão Dourado', desc: 'Escamas de ouro de um dragão lendário.', novo: true,
      art: '<rect x="0" y="5" width="40" height="28" fill="#E8B230"/>' + frame('#B8860B', '#FFE7A0') + scales() + '<path class="lj-holo" d="M-6 0 h4 l-10 40 h-4z" fill="#fff" opacity=".5"/>' },
    { id: 'tecno', slot: 'roupa', r: 'lendario', preco: 19.9, nome: 'Armadura Tecno', desc: 'Armadura de herói vermelha e dourada, com núcleo de energia que brilha.',
      art: '<defs><linearGradient id="ljtec" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E3262E"/><stop offset="1" stop-color="#8E0F16"/></linearGradient><radialGradient id="ljcore"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#8CF7FF"/><stop offset="1" stop-color="#2BB8FF" stop-opacity="0"/></radialGradient></defs><rect x="0" y="5" width="40" height="28" fill="url(#ljtec)"/>' + frame('#E8B230', '#9C6F0E') + '<path d="M3 14 L6 14 L6 24 L3 24z M37 14 L34 14 L34 24 L37 24z" fill="#E8B230"/><path d="M12 31 L15 27 L25 27 L28 31" fill="none" stroke="#E8B230" stroke-width="1"/><g class="lj-pulse"><circle cx="20" cy="29" r="3.4" fill="url(#ljcore)"/></g><path d="M20 27.4 l1.4 .8 v1.6 l-1.4 .8 l-1.4 -.8 v-1.6z" fill="#E8FDFF"/>' },

    /* ================= CHAPÉUS ================= */
    { id: 'helice', slot: 'chapeu', r: 'comum', preco: 0.49, nome: 'Boné de Hélice', desc: 'Gira quando o Furana fica animado.', hideAnt: true,
      art: '<path d="M11 8 Q11 1 20 1 Q29 1 29 8z" fill="#FF4F4F"/><path d="M20 1 Q24.5 1.2 29 8 L20 8z" fill="#FFD21F"/><path d="M20 1 V-3" stroke="#333" stroke-width=".9"/><g class="lj-prop"><ellipse cx="20" cy="-3.6" rx="6" ry="1.1" fill="#2E8BFF"/></g>' },
    { id: 'gatinho', slot: 'chapeu', r: 'comum', preco: 0.79, nome: 'Tiara de Gatinho', desc: 'Orelhinhas para um Furana miau.',
      art: '<path d="M6.5 10 L8.5 -1 L15 6.5z M33.5 10 L31.5 -1 L25 6.5z" fill="#3A3D48"/><path d="M8.6 6.6 L9.4 1.6 L12.6 5.4z M31.4 6.6 L30.6 1.6 L27.4 5.4z" fill="#FF9EC8"/>' },
    { id: 'coelho', slot: 'chapeu', r: 'comum', preco: 0.79, nome: 'Orelhas de Coelho', desc: 'Pula-pula de fofura.', hideAnt: true,
      art: '<ellipse cx="13" cy="-2" rx="2.8" ry="8" fill="#fff" transform="rotate(-12 13 -2)"/><ellipse cx="13" cy="-2" rx="1.3" ry="6" fill="#FFB3D1" transform="rotate(-12 13 -2)"/><ellipse cx="27" cy="-2" rx="2.8" ry="8" fill="#fff" transform="rotate(12 27 -2)"/><ellipse cx="27" cy="-2" rx="1.3" ry="6" fill="#FFB3D1" transform="rotate(12 27 -2)"/>' },
    { id: 'boina', slot: 'chapeu', r: 'comum', preco: 0.79, nome: 'Boina de Artista', desc: 'Inspiração à francesa.', hideAnt: true,
      art: '<ellipse cx="18" cy="6" rx="13" ry="4.2" fill="#C62828"/><ellipse cx="18" cy="7.4" rx="11" ry="1.4" fill="#9E1F1F"/><path d="M18 1.8 v-1.6" stroke="#8E1B1B" stroke-width="1" stroke-linecap="round"/>' },
    { id: 'obra', slot: 'chapeu', r: 'comum', preco: 0.99, nome: 'Capacete de Obra', desc: 'Furana trabalhando duro.', hideAnt: true,
      art: '<path d="M7 9 Q7 -1 20 -1 Q33 -1 33 9z" fill="#FFC107"/><rect x="4" y="7.5" width="32" height="2.6" rx="1.3" fill="#FFB300"/><path d="M20 -1 V7.5" stroke="#E0A000" stroke-width="2"/>' },
    { id: 'flores', slot: 'chapeu', r: 'incomum', preco: 1.49, nome: 'Coroa de Flores', desc: 'Primavera o ano todo.',
      art: '<path d="M5 7 Q20 2 35 7" stroke="#4CAF50" stroke-width="1.2" fill="none"/>' + [[6, 6.6, '#FF9EC8'], [11, 5, '#FFD25A'], [16, 4.2, '#fff'], [21, 4, '#FF7A8A'], [26, 4.4, '#B78CFF'], [31, 5.4, '#FFD25A'], [35, 7, '#FF9EC8']].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="2" fill="${c}"/><circle cx="${x}" cy="${y}" r=".7" fill="#FFB020"/>`).join('') },
    { id: 'cowboy', slot: 'chapeu', r: 'incomum', preco: 1.49, nome: 'Chapéu de Cowboy', desc: 'Iiihaa! Para o velho oeste do desktop.', hideAnt: true,
      art: '<path d="M11 7 Q11 -4 16 -3 Q20 -1 24 -3 Q29 -4 29 7z" fill="#A0693A"/><rect x="11" y="3.4" width="18" height="2.2" fill="#5A3A1A"/><path d="M1 7.5 Q20 12 39 7.5 Q36 5 30 6.5 Q20 9 10 6.5 Q4 5 1 7.5z" fill="#8B5A2B"/>' },
    { id: 'chefchapeu', slot: 'chapeu', r: 'incomum', preco: 1.49, nome: 'Chapéu de Chef', desc: 'Mestre da cozinha.', hideAnt: true,
      art: '<path d="M11 7 L11 1 Q6 0 8 -4 Q10 -8 14 -5 Q17 -10 22 -6 Q27 -9 30 -4 Q33 0 29 1 L29 7z" fill="#fff" stroke="#DDE2EA" stroke-width=".5"/><path d="M11 4.4 H29" stroke="#DDE2EA" stroke-width=".6"/>' },
    { id: 'bruxa', slot: 'chapeu', r: 'incomum', preco: 1.99, nome: 'Chapéu de Bruxa', desc: 'Pontudo e misterioso.', hideAnt: true,
      art: '<path d="M11 7 L23 -10 Q24 -11 25 -9 L29 7z" fill="#3A2452"/><rect x="12" y="3.6" width="16.4" height="2.4" fill="#B77CFF"/><ellipse cx="20" cy="7.4" rx="18" ry="2.4" fill="#2A1A3A"/>' },
    { id: 'cartola', slot: 'chapeu', r: 'raro', preco: 2.99, nome: 'Cartola Elegante', desc: 'Para um Furana cavalheiro.', hideAnt: true,
      art: '<rect x="12.5" y="-8" width="15" height="14" rx="1" fill="#1A1A1F"/><rect x="12.5" y="2" width="15" height="2.4" fill="#C62828"/><rect x="7.5" y="5.4" width="25" height="2.6" rx="1.3" fill="#111"/>' },
    { id: 'chapeupirata', slot: 'chapeu', r: 'raro', preco: 2.99, nome: 'Chapéu de Capitão Pirata', desc: 'Arrr! O mar é do Furana.', hideAnt: true,
      art: '<path d="M3 8 Q20 -13 37 8 Q20 3 3 8z" fill="#1A1A1A"/><path d="M5 7.4 Q20 2.6 35 7.4" stroke="#E8C35A" stroke-width=".7" fill="none"/><circle cx="20" cy="0" r="1.7" fill="#fff"/><path d="M17.4 2.6 L22.6 4.6 M22.6 2.6 L17.4 4.6" stroke="#fff" stroke-width=".7"/>' },
    { id: 'viking', slot: 'chapeu', r: 'raro', preco: 3.49, nome: 'Capacete Viking', desc: 'Chifres para conquistar planilhas.', hideAnt: true,
      art: '<path d="M8 5 Q1 2 2.5 -6 Q5.5 0 11 2.6z M32 5 Q39 2 37.5 -6 Q34.5 0 29 2.6z" fill="#F2E6C9" stroke="#C9B98F" stroke-width=".5"/><path d="M7 9 Q7 -2 20 -2 Q33 -2 33 9z" fill="#9AA3B0"/><rect x="6.6" y="6.4" width="26.8" height="3" rx="1" fill="#6B4A2B"/><path d="M20 -2 V6.4" stroke="#7D8594" stroke-width="1.4"/>' },
    { id: 'fonesrgb', slot: 'chapeu', r: 'raro', preco: 3.99, nome: 'Fones Gamer RGB', desc: 'Luzes que trocam de cor sem parar.', novo: true,
      art: '<path d="M4 19 Q4 2 20 2 Q36 2 36 19" stroke="#22252F" stroke-width="2.8" fill="none"/><g class="lj-rgb"><rect x="0" y="14" width="6.5" height="11" rx="3" fill="#FF3CC8"/><rect x="33.5" y="14" width="6.5" height="11" rx="3" fill="#FF3CC8"/><path d="M8 5.6 Q20 -1 32 5.6" stroke="#3CF0FF" stroke-width=".7" fill="none"/></g>' },
    { id: 'unicornio', slot: 'chapeu', r: 'epico', preco: 6.9, nome: 'Chifre de Unicórnio', desc: 'Mágico e brilhante.',
      art: '<path d="M17.8 7 L20.5 -10 L23.2 7z" fill="#FFE6F7" stroke="#FF9EC8" stroke-width=".5"/><path d="M18.4 3 L22.6 1.6 M19 -1 L22 -2.2 M19.6 -5 L21.4 -5.8" stroke="#FF9EC8" stroke-width=".6"/>' + star4(24, -9, 1.2, '#FFE07A', 'lj-twinkle', 0) },
    { id: 'cristal', slot: 'chapeu', r: 'epico', preco: 7.9, de: 9.9, nome: 'Coroa de Cristal', desc: 'Cristais que brilham no escuro.', hideAnt: true,
      art: '<path d="M10 7 L11.5 -3 L16 3 L20 -7 L24 3 L28.5 -3 L30 7z" fill="#8FE8FF" fill-opacity=".85" stroke="#3DBEE6" stroke-width=".7"/><path d="M20 -7 L20 7 M11.5 -3 L14 7 M28.5 -3 L26 7" stroke="#fff" stroke-opacity=".6" stroke-width=".5"/>' + star4(20, -7.5, 1.6, '#fff', 'lj-twinkle', 0) + star4(11.5, -3.6, 1, '#fff', 'lj-twinkle', 0.8) },
    { id: 'fogo', slot: 'chapeu', r: 'lendario', preco: 12.9, nome: 'Auréola de Fogo', desc: 'Uma auréola em chamas que dança.',
      art: '<g class="lj-flick"><path d="M12 -1 Q13 -6 15 -4 Q16 -9 18.5 -5 Q20 -11 22 -5 Q24.5 -9 25.5 -4 Q27.5 -6 28 -1z" fill="#FF7A1A"/><path d="M14.5 -1 Q16 -5 18 -3 Q20 -8 22 -3 Q24 -5 25.5 -1z" fill="#FFD21F"/></g><ellipse cx="20" cy="-1" rx="9.4" ry="2.6" fill="none" stroke="#FF5A1A" stroke-width="1.8"/>' },
    { id: 'imperial', slot: 'chapeu', r: 'lendario', preco: 14.9, nome: 'Coroa Imperial', desc: 'Veludo, ouro e pedras preciosas.', hideAnt: true, novo: true,
      art: '<path d="M11 4 Q20 -9 29 4z" fill="#B71C1C"/><path d="M9 7.6 L9 2.6 L31 2.6 L31 7.6z" fill="#E8B230" stroke="#9C6F0E" stroke-width=".5"/><path d="M11 3 Q15 -4 20 -6 Q25 -4 29 3" stroke="#E8B230" stroke-width="1" fill="none"/><circle cx="20" cy="-6.6" r="1.6" fill="#E8B230"/><circle cx="14" cy="5.1" r="1" fill="#2E8BFF"/><circle cx="20" cy="5.1" r="1.2" fill="#FF3D3D"/><circle cx="26" cy="5.1" r="1" fill="#4CD97B"/>' + star4(20, -6.6, 1.4, '#fff', 'lj-twinkle', 0.3) },

    /* ================= ROSTO ================= */
    { id: 'bigode', slot: 'rosto', r: 'comum', preco: 0.49, nome: 'Bigode Chique', desc: 'Très élégant.',
      art: '<path d="M20 24 q-3 -1.8 -6.2 .4 q-1.2 .8 -2 -.4 q.6 2.6 3.6 2 q2.6 -.4 4.6 -2 q2 1.6 4.6 2 q3 .6 3.6 -2 q-.8 1.2 -2 .4 q-3.2 -2.2 -6.2 -.4z" fill="#4A2E1A"/>' },
    { id: 'bochechas', slot: 'rosto', r: 'comum', preco: 0.49, nome: 'Bochechas de Coração', desc: 'Sempre corado de alegria.',
      art: heart(9.5, 21.6, 1.4, 0, '') + heart(30.5, 21.6, 1.4, 0, '') },
    { id: 'nerd', slot: 'rosto', r: 'comum', preco: 0.49, nome: 'Óculos Nerd', desc: 'Com fita no meio, clássico.',
      art: '<rect x="10" y="14" width="9.4" height="8" rx="1.6" fill="#fff" fill-opacity=".1" stroke="#111" stroke-width="1.3"/><rect x="20.6" y="14" width="9.4" height="8" rx="1.6" fill="#fff" fill-opacity=".1" stroke="#111" stroke-width="1.3"/><rect x="18.6" y="16.4" width="2.8" height="2" fill="#fff"/>' },
    { id: 'estrela', slot: 'rosto', r: 'comum', preco: 0.79, nome: 'Óculos de Estrela', desc: 'Pop star do entalho.',
      art: (() => { const s = (x) => `<path d="M${x} 13.6 l1.4 3 3.2 .4 -2.4 2.2 .7 3.2 -2.9 -1.6 -2.9 1.6 .7 -3.2 -2.4 -2.2 3.2 -.4z" fill="#FF4FA3" stroke="#fff" stroke-width=".5"/>`; return s(15) + s(25) + '<path d="M18.6 17.6 Q20 16.6 21.4 17.6" stroke="#FF4FA3" stroke-width=".8" fill="none"/>'; })() },
    { id: 'oculos3d', slot: 'rosto', r: 'comum', preco: 0.79, nome: 'Óculos 3D', desc: 'Filme no PC fica outra coisa.',
      art: '<rect x="9.6" y="14.2" width="20.8" height="7.6" rx="1.4" fill="#fff"/><rect x="11" y="15.4" width="7.6" height="5.2" rx=".8" fill="#FF3D3D" fill-opacity=".75"/><rect x="21.4" y="15.4" width="7.6" height="5.2" rx=".8" fill="#2EC5FF" fill-opacity=".75"/>' },
    { id: 'tapaolho', slot: 'rosto', r: 'incomum', preco: 1.49, nome: 'Tapa-olho', desc: 'Visual de capitão.',
      art: '<path d="M5 13 L36 12" stroke="#111" stroke-width=".8"/><ellipse cx="15" cy="18" rx="3.8" ry="4.2" fill="#111"/><path d="M12.6 15.6 l1.4 1" stroke="#444" stroke-width=".5"/>' },
    { id: 'mergulho', slot: 'rosto', r: 'incomum', preco: 1.49, nome: 'Máscara de Mergulho', desc: 'Explorando o fundo da tela.',
      art: '<rect x="8" y="12.4" width="24" height="11" rx="4.6" fill="#5AD8FF" fill-opacity=".25" stroke="#FF7A1A" stroke-width="1.6"/><path d="M3.6 16 L8 17 M32 17 L36.4 16" stroke="#FF7A1A" stroke-width="1.4"/><path d="M33 22 v6 q0 2 -2 2 h-2" stroke="#FFD21F" stroke-width="1.2" fill="none"/>' },
    { id: 'monoculo', slot: 'rosto', r: 'incomum', preco: 1.49, nome: 'Monóculo', desc: 'Para ler as letras miúdas.',
      art: '<circle cx="25" cy="18" r="4.4" fill="#fff" fill-opacity=".12" stroke="#E8B230" stroke-width="1.1"/><path d="M29 20 Q31 25 33 27" stroke="#E8B230" stroke-width=".5" fill="none" stroke-dasharray=".9 .5"/>' },
    { id: 'mascara', slot: 'rosto', r: 'raro', preco: 2.99, nome: 'Máscara de Vigilante', desc: 'Identidade secreta garantida.',
      art: '<path fill-rule="evenodd" d="M5.5 14.4 Q20 11 34.5 14.4 L33.6 21 Q20 23.6 6.4 21z M11.6 18 a3.4 3.8 0 1 0 6.8 0 a3.4 3.8 0 1 0 -6.8 0z M21.6 18 a3.4 3.8 0 1 0 6.8 0 a3.4 3.8 0 1 0 -6.8 0z" fill="#1E2A6E"/><path d="M34.5 15 L39 13 M34 19 L39 20.5" stroke="#1E2A6E" stroke-width="1.2" stroke-linecap="round"/>' },
    { id: 'holo', slot: 'rosto', r: 'epico', preco: 5.9, nome: 'Visor Holográfico', desc: 'Lê dados no ar, com linha de varredura.',
      art: '<rect x="6" y="13.2" width="28" height="9.6" rx="4.6" fill="#3CF0FF" fill-opacity=".22" stroke="#3CF0FF" stroke-width=".7"/><rect class="lj-scan" x="7" y="14" width="26" height=".7" fill="#3CF0FF" opacity=".8"/><text x="30.5" y="15.8" font-size="1.8" fill="#3CF0FF" font-family="monospace">99%</text>' },
    { id: 'laser', slot: 'rosto', r: 'lendario', preco: 9.9, nome: 'Olhar Laser', desc: 'Dois raios vermelhos (inofensivos).', novo: true,
      art: '<rect x="8" y="15.6" width="24" height="4.8" rx="2.4" fill="#FF2D2D" opacity=".85"/><g class="lj-zap"><path d="M30 18 L52 23" stroke="#FF2D2D" stroke-width="1.4" stroke-linecap="round"/><path d="M30 18 L52 23" stroke="#fff" stroke-width=".4"/></g>' },

    /* ================= EFEITOS ================= */
    { id: 'bolhas', slot: 'efeito', r: 'comum', preco: 0.79, nome: 'Bolhas de Sabão', desc: 'Bolhinhas flutuando.',
      front: [[0, 24, 1.8, 0], [39, 20, 1.4, 0.8], [36, 9, 1.1, 1.6], [3, 8, 1.2, 2.2]].map(([x, y, r, d]) => `<circle class="lj-float" style="animation-delay:${d}s" cx="${x}" cy="${y}" r="${r}" fill="#BFEFFF" fill-opacity=".15" stroke="#BFEFFF" stroke-width=".4"/>`).join('') },
    { id: 'notas', slot: 'efeito', r: 'incomum', preco: 1.49, nome: 'Notas Musicais', desc: 'O Furana cantarolando.',
      front: [[-1, 14, '♪', 0], [38, 10, '♫', 0.9], [37, 26, '♪', 1.8]].map(([x, y, t, d]) => `<text class="lj-float" style="animation-delay:${d}s" x="${x}" y="${y}" font-size="5.5" fill="#FFD25A">${t}</text>`).join('') },
    { id: 'folhas', slot: 'efeito', r: 'incomum', preco: 1.49, nome: 'Folhas de Outono', desc: 'Folhinhas caindo devagar.',
      front: [[-1, 2, '#FF8A3D', 0], [36, 0, '#E53935', 1], [16, -6, '#FFB020', 2]].map(([x, y, c, d]) => `<path class="lj-fall" style="animation-delay:${d}s" d="M${x} ${y} q2 -2 4 0 q-2 2 -4 0z" fill="${c}"/>`).join('') },
    { id: 'brilho', slot: 'efeito', r: 'incomum', preco: 1.99, nome: 'Brilhinhos', desc: 'Estrelinhas piscando em volta.',
      front: star4(-1, 6, 1.8, '#FFE07A', 'lj-twinkle', 0) + star4(40, 4, 1.4, '#fff', 'lj-twinkle', 0.6) + star4(41, 26, 1.6, '#FFE07A', 'lj-twinkle', 1.1) + star4(-1.5, 27, 1.2, '#fff', 'lj-twinkle', 1.6) },
    { id: 'neve', slot: 'efeito', r: 'raro', preco: 2.49, nome: 'Neve', desc: 'Um inverno só do Furana.',
      front: [[-1, -2, 0], [8, -6, 0.6], [30, -4, 1.2], [40, -1, 1.8], [20, -8, 2.4], [2, 4, 1.5]].map(([x, y, d]) => `<circle class="lj-fall" style="animation-delay:${d}s" cx="${x}" cy="${y}" r=".9" fill="#fff"/>`).join('') },
    { id: 'coracoes', slot: 'efeito', r: 'raro', preco: 2.99, nome: 'Chuva de Corações', desc: 'Corações subindo devagarinho.',
      front: heart(0, 22, 1.8, 0) + heart(39, 18, 1.5, 0.9) + heart(36, 28, 1.2, 1.7) + heart(3, 10, 1.2, 2.3) },
    { id: 'fogos', slot: 'efeito', r: 'epico', preco: 5.9, nome: 'Fogos de Artifício', desc: 'Para comemorar cada tarefa feita.',
      front: burst(-1, 2, '#FF5A8A', 0) + burst(41, 0, '#FFD25A', 0.6) + burst(42, 22, '#5AD8FF', 1.2) + burst(-2, 22, '#A855F7', 1.8) },
    { id: 'orbita', slot: 'efeito', r: 'epico', preco: 6.9, nome: 'Órbita de Planetinhas', desc: 'Três planetinhas girando em volta.',
      back: '<ellipse cx="20" cy="19" rx="23" ry="7" fill="none" stroke="#B77CFF" stroke-opacity=".35" stroke-width=".6"/>',
      front: '<g class="lj-orbit"><circle cx="43" cy="19" r="2" fill="#FF9E5A"/><circle cx="-3" cy="19" r="1.5" fill="#5AD8FF"/><circle cx="20" cy="-4" r="1.2" fill="#A855F7"/></g>' },
    { id: 'asasanjo', slot: 'efeito', r: 'epico', preco: 7.9, nome: 'Asas de Anjo', desc: 'Branquinhas e batendo devagar.', novo: true,
      back: both('<path class="lj-flap" d="M4 17 Q-6 5 -11 12 Q-7 13.5 -10 17 Q-5 17.4 -7.6 21 Q-1 20.6 4 22z" fill="#FFFFFF" stroke="#DDE6F5" stroke-width=".5"/>') },
    { id: 'arcoiris', slot: 'efeito', r: 'epico', preco: 7.9, de: 9.9, nome: 'Aura Arco-íris', desc: 'Uma aura colorida que respira.',
      back: '<g class="lj-breath"><ellipse cx="20" cy="18.5" rx="22.5" ry="17" fill="none" stroke="#FF5A5A" stroke-width="1.1" opacity=".7"/><ellipse cx="20" cy="18.5" rx="21" ry="15.6" fill="none" stroke="#FFD25A" stroke-width="1.1" opacity=".7"/><ellipse cx="20" cy="18.5" rx="19.5" ry="14.2" fill="none" stroke="#4CD97B" stroke-width="1.1" opacity=".7"/><ellipse cx="20" cy="18.5" rx="18" ry="12.8" fill="none" stroke="#5AD8FF" stroke-width="1.1" opacity=".7"/></g>' },
    { id: 'asasdragao', slot: 'efeito', r: 'lendario', preco: 12.9, nome: 'Asas de Dragão', desc: 'Asas escuras de morcego gigante.', novo: true,
      back: both('<path class="lj-flap" d="M4 15 L-4 3 L-6 9 L-11 6 L-10 13 L-14 13 L-9 19 L-5 17 L-3 22 L4 21z" fill="#4A1F6E" stroke="#B77CFF" stroke-width=".5"/>') },
    { id: 'auraouro', slot: 'efeito', r: 'lendario', preco: 12.9, nome: 'Aura Dourada', desc: 'Brilho de quem chegou no topo.',
      back: '<g class="lj-breath"><ellipse cx="20" cy="18.5" rx="23" ry="18" fill="#FFD25A" opacity=".18"/><ellipse cx="20" cy="18.5" rx="20" ry="15" fill="#FFD25A" opacity=".22"/></g>',
      front: star4(-1, 4, 1.6, '#FFE07A', 'lj-twinkle', 0) + star4(41, 28, 1.6, '#FFE07A', 'lj-twinkle', 0.9) },
    { id: 'tempestade', slot: 'efeito', r: 'lendario', preco: 14.9, nome: 'Tempestade Elétrica', desc: 'Raios de verdade (de mentirinha) em volta do Furana.',
      back: '<ellipse class="lj-pulse" cx="20" cy="19" rx="22" ry="16" fill="#7A5CFF" opacity=".25"/>',
      front: '<g class="lj-zap"><path d="M-2 4 L2 10 L-.5 10.5 L3 17 L-3.5 9.5 L-1 9z" fill="#FFE14A"/></g><g class="lj-zap" style="animation-delay:.7s"><path d="M42 8 L38 14 L40.5 14.5 L37 21 L43.5 13.5 L41 13z" fill="#FFE14A"/></g>' },

    /* ================= PETS (bichinho que acompanha o Furana) ================= */
    { id: 'pintinho', slot: 'pet', r: 'comum', preco: 0.99, nome: 'Pintinho', desc: 'Piu! Fica do ladinho do Furana.', novo: true,
      art: '<ellipse cx="44" cy="28.5" rx="3.6" ry="3.2" fill="#FFD84A"/><circle cx="44.6" cy="24.6" r="2.4" fill="#FFD84A"/><circle cx="45.4" cy="24.2" r=".45" fill="#222"/><path d="M46.8 24.8 l1.6 .5 -1.6 .5z" fill="#FF8A1A"/><path d="M42.6 31.6 v1.2 M45.2 31.6 v1.2" stroke="#FF8A1A" stroke-width=".6"/><path d="M41.2 28.4 q-.6 -2 1.4 -2" fill="#F5C518"/>' },
    { id: 'gatopixel', slot: 'pet', r: 'incomum', preco: 1.99, nome: 'Gato Pixel', desc: 'Um gatinho de 8 bits.', novo: true,
      art: pixel(40, 24, ['X.....X', 'XX...XX', 'XXXXXXX', 'XOXXXOX', 'XXXPXXX', 'XXXXXXX', '.X.X.X.'], { X: '#8E94A3', O: '#A855F7', P: '#FF9EC8' }) },
    { id: 'fantasma', slot: 'pet', r: 'raro', preco: 2.99, nome: 'Fantasminha', desc: 'Assusta só de fofura.', novo: true,
      art: '<path d="M40 30 V24 Q40 19.5 44 19.5 Q48 19.5 48 24 V30 l-1.3 -1.2 -1.4 1.2 -1.3 -1.2 -1.3 1.2 -1.4 -1.2z" fill="#F4F7FF" opacity=".92"/><ellipse cx="42.6" cy="24" rx=".7" ry="1" fill="#222"/><ellipse cx="45.4" cy="24" rx=".7" ry="1" fill="#222"/><ellipse cx="44" cy="26.5" rx=".8" ry=".6" fill="#FF9EC8"/>' },
    { id: 'bitinho', slot: 'pet', r: 'raro', preco: 3.99, nome: 'Bitinho', desc: 'Um mini-Furana que copia tudo.', novo: true,
      art: '<line x1="45" y1="22" x2="46.5" y2="20" stroke="#BFCDF5" stroke-width=".8"/><circle cx="46.6" cy="19.8" r=".9" fill="#A855F7"/><rect x="39" y="22" width="10" height="8" rx="3.4" fill="#EEF2FF"/><rect x="40.4" y="23.6" width="7.2" height="4.4" rx="2" fill="#1B1E2B"/><circle cx="42.6" cy="25.8" r=".7" fill="#A855F7"/><circle cx="45.4" cy="25.8" r=".7" fill="#A855F7"/>' },
    { id: 'dragaozinho', slot: 'pet', r: 'epico', preco: 6.9, nome: 'Dragãozinho', desc: 'Pequeno, verde e muito leal.', novo: true,
      art: '<path d="M40.5 28.5 Q37.5 30.5 38 27.4" stroke="#3A8F3E" stroke-width="1.2" fill="none" stroke-linecap="round"/><path class="lj-flap" d="M42.6 25.4 L39 21 L41.2 21.6 L40.6 19.4 L44 23.6z" fill="#2E8B3A"/><ellipse cx="44" cy="28" rx="3.6" ry="3" fill="#4CB050"/><ellipse cx="44.6" cy="29" rx="2" ry="1.6" fill="#CDEB8B"/><circle cx="46.4" cy="23.8" r="2.3" fill="#4CB050"/><path d="M45.4 21.8 l-.4 -1.4 1 .9z M47.2 21.8 l.4 -1.4 -1 .9z" fill="#F2E6C9"/><circle cx="47.2" cy="23.4" r=".45" fill="#222"/>' },
    { id: 'fenix', slot: 'pet', r: 'lendario', preco: 11.9, nome: 'Fênix', desc: 'Pássaro de fogo que renasce todo dia.', novo: true,
      art: '<g class="lj-flick"><path d="M41.5 26.5 Q37.5 30 39.5 33 Q40.8 29.8 43 27.6z" fill="#FF3D1A"/><path d="M42 27 Q39.6 29.6 40.6 31.6 Q41.6 29.4 43 27.8z" fill="#FFD21F"/></g><path class="lj-flap" d="M43 24 Q40 19 38.5 21 Q40.5 23 42 25z" fill="#FFB020"/><ellipse cx="44" cy="25.4" rx="3" ry="2.6" fill="#FF6A1A"/><circle cx="46.2" cy="22.4" r="1.8" fill="#FF8A1A"/><path d="M47.8 22.4 l1.4 .5 -1.4 .4z" fill="#FFD21F"/><circle cx="46.6" cy="22" r=".4" fill="#222"/><path d="M45.6 20.8 q-.4 -1.8 .8 -2.2 M46.4 20.7 q.4 -1.6 1.4 -1.6" stroke="#FFD21F" stroke-width=".6" fill="none"/>' },

    /* ================= EMOJIS ================= */
    { id: 'e_basico', slot: 'emoji', r: 'comum', preco: 0.49, nome: 'Pacote Básico', desc: 'Reações do dia a dia.', emojis: ['😀', '😂', '😍', '👍'] },
    { id: 'e_amor', slot: 'emoji', r: 'comum', preco: 0.49, nome: 'Pacote Amor', desc: 'Para os dias fofos.', emojis: ['💖', '😘', '💌', '🌹'] },
    { id: 'e_clima', slot: 'emoji', r: 'comum', preco: 0.49, nome: 'Pacote Clima', desc: 'O Furana avisando o tempo.', emojis: ['☀️', '🌧️', '⛄', '🌈'] },
    { id: 'e_festa', slot: 'emoji', r: 'comum', preco: 0.49, nome: 'Pacote Festa', desc: 'Para comemorar tarefa feita.', emojis: ['🎉', '🥳', '🎂', '🎈'] },
    { id: 'e_comida', slot: 'emoji', r: 'comum', preco: 0.49, nome: 'Pacote Larica', desc: 'Para avisar a hora do lanche.', emojis: ['🍕', '🍔', '🍟', '🍩'] },
    { id: 'e_trabalho', slot: 'emoji', r: 'incomum', preco: 0.99, nome: 'Pacote Trabalho', desc: 'Foco total.', emojis: ['💼', '📊', '✅', '☕'] },
    { id: 'e_esporte', slot: 'emoji', r: 'incomum', preco: 0.99, nome: 'Pacote Esportes', desc: 'Bola na rede!', emojis: ['⚽', '🏀', '🏐', '🎾'] },
    { id: 'e_musica', slot: 'emoji', r: 'incomum', preco: 0.99, nome: 'Pacote Música', desc: 'Solta o som.', emojis: ['🎵', '🎸', '🎧', '🎤'] },
    { id: 'e_bichos', slot: 'emoji', r: 'incomum', preco: 0.99, nome: 'Pacote Bichinhos', desc: 'Amigos peludos.', emojis: ['🐶', '🐱', '🦊', '🐼'] },
    { id: 'e_gamer', slot: 'emoji', r: 'incomum', preco: 0.99, nome: 'Pacote Gamer', desc: 'GG em cada vitória.', emojis: ['🎮', '👾', '🕹️', '🏆'] },
    { id: 'e_magia', slot: 'emoji', r: 'raro', preco: 1.99, nome: 'Pacote Bruxaria', desc: 'Feitiços e abóboras.', emojis: ['🔮', '🧙', '🦇', '🎃'] },
    { id: 'e_cosmico', slot: 'emoji', r: 'raro', preco: 1.99, nome: 'Pacote Cósmico', desc: 'Reações vindas do espaço.', emojis: ['🌌', '🪐', '☄️', '🌠'] },
    { id: 'e_lenda', slot: 'emoji', r: 'epico', preco: 3.99, nome: 'Pacote Coroado', desc: 'Só para quem é lenda.', emojis: ['👑', '💎', '🔥', '⚡'] },

    /* ================= TÊNIS (cano alto, estilo basquete — desenho próprio, sem marca) ================= */
    ...[
      ['t_classico', 'comum', 0.99, 'Cano Alto Clássico', 'Branco com vermelho, o que nunca sai de moda.', { up: '#FFFFFF', toe: '#E53935', col: '#E53935', sole: '#F2F2F2', acc: '#111' }],
      ['t_noite', 'comum', 0.99, 'Cano Alto Noite', 'Todo preto, combina com tudo.', { up: '#1B1D24', toe: '#2C2F3A', col: '#1B1D24', sole: '#FFFFFF', acc: '#FF3B30' }],
      ['t_royal', 'incomum', 1.99, 'Cano Alto Royal', 'Azul forte com branco.', { up: '#FFFFFF', toe: '#1F4FDB', col: '#1F4FDB', sole: '#FFFFFF', acc: '#1F4FDB' }],
      ['t_bred', 'incomum', 2.49, 'Cano Alto Preto e Vermelho', 'O par mais pedido da quadra.', { up: '#E53935', toe: '#111216', col: '#111216', sole: '#FFFFFF', acc: '#111216' }],
      ['t_neon', 'raro', 3.49, 'Cano Alto Neon', 'Verde-limão que brilha no escuro.', { up: '#14161C', toe: '#A855F7', col: '#A855F7', sole: '#A855F7', acc: '#A855F7', glow: '#A855F7' }],
      ['t_galaxia', 'raro', 3.99, 'Cano Alto Galáxia', 'Roxo com estrelinhas.', { up: '#5B3DF5', toe: '#1B1046', col: '#FF7AD9', sole: '#FFFFFF', acc: '#FFD25A', stars: true }],
      ['t_ouro', 'epico', 7.9, 'Cano Alto Ouro', 'Dourado com brilho passando.', { up: '#FFD45A', toe: '#C8900E', col: '#FFF1B0', sole: '#FFFFFF', acc: '#8A5A00', shine: true }],
      ['t_mola', 'epico', 8.9, 'Tênis de Mola', 'O Furana fica quicando.', { up: '#FF7A3D', toe: '#FFFFFF', col: '#FFFFFF', sole: '#FFFFFF', acc: '#222', spring: true }],
      ['t_asas', 'lendario', 14.9, 'Tênis Alado', 'Com asinhas que batem.', { up: '#FFFFFF', toe: '#7FD6FF', col: '#7FD6FF', sole: '#FFFFFF', acc: '#2D7CF0', wings: true }],
    ].map(([id, r, preco, nome, desc, c], n) => ({ id, slot: 'tenis', r, preco, nome, desc, novo: n >= 5, feet: c })),

    /* ================= MAIS CHAPÉUS ================= */
    { id: 'bone_aba', slot: 'chapeu', r: 'comum', preco: 0.49, nome: 'Boné Aba Reta', desc: 'Estilo de quadra.', hideAnt: true, novo: true,
      art: '<path d="M8 9 Q8 0 20 0 Q32 0 32 9z" fill="#111216"/><rect x="18" y="7.6" width="20" height="2.4" rx="1.2" fill="#111216"/><circle cx="20" cy="0.4" r="1" fill="#E53935"/><path d="M14 5 h6" stroke="#E53935" stroke-width="1.2" stroke-linecap="round"/>' },
    { id: 'bone_tras', slot: 'chapeu', r: 'comum', preco: 0.79, nome: 'Boné pra Trás', desc: 'Modo descontraído.', hideAnt: true, novo: true,
      art: '<path d="M8 9 Q8 0 20 0 Q32 0 32 9z" fill="#2D7CF0"/><rect x="2" y="7.6" width="14" height="2.4" rx="1.2" fill="#1F5BC0"/><rect x="25" y="5.2" width="4" height="2" rx=".6" fill="#fff" opacity=".8"/>' },
    { id: 'gorro_pompom', slot: 'chapeu', r: 'incomum', preco: 1.49, nome: 'Gorro de Pompom', desc: 'Quentinho, listrado.', hideAnt: true, novo: true,
      art: '<path d="M6 9 Q6 -3 20 -3 Q34 -3 34 9z" fill="#FF5A6E"/><path d="M8 3 H32 M7 6 H33" stroke="#fff" stroke-width="1.3"/><rect x="5" y="7.4" width="30" height="3.4" rx="1.7" fill="#E8E8EE"/><circle cx="20" cy="-4.6" r="3" fill="#fff"/>' },
    { id: 'cowboy', slot: 'chapeu', r: 'raro', preco: 2.99, nome: 'Chapéu de Cowboy', desc: 'Iiiiha!', hideAnt: true, novo: true,
      art: '<ellipse cx="20" cy="8.4" rx="19" ry="2.6" fill="#8B5A2B"/><path d="M11 8.4 Q11 -2 16 -1 Q20 1.4 24 -1 Q29 -2 29 8.4z" fill="#A86B34"/><rect x="11" y="5.6" width="18" height="1.6" fill="#5A3518"/>' },
    { id: 'cartola', slot: 'chapeu', r: 'raro', preco: 3.49, nome: 'Cartola de Mágico', desc: 'Tira um coelho a qualquer hora.', hideAnt: true, novo: true,
      art: '<rect x="11" y="-8" width="18" height="16" rx="1.4" fill="#16171D"/><rect x="11" y="3.4" width="18" height="2.6" fill="#B3122C"/><ellipse cx="20" cy="8.2" rx="14" ry="2.2" fill="#16171D"/>' + star4(31, -4, 1.4, '#FFD25A', 'lj-twinkle', 0) },
    { id: 'aureola', slot: 'chapeu', r: 'epico', preco: 6.9, nome: 'Auréola de Anjo', desc: 'Um Furana santinho.', novo: true,
      art: '<ellipse class="lj-bob" cx="20" cy="-4" rx="9" ry="2.4" fill="none" stroke="#FFE27A" stroke-width="1.6"/><ellipse cx="20" cy="-4" rx="9" ry="2.4" fill="none" stroke="#FFF7C2" stroke-width=".5" opacity=".8"/>' },
    { id: 'chifres', slot: 'chapeu', r: 'epico', preco: 6.9, nome: 'Chifrinhos', desc: 'Um Furana meio diabinho.', novo: true,
      art: '<path d="M9 8 Q6 1 9 -3 Q10 2 13.5 6z M31 8 Q34 1 31 -3 Q30 2 26.5 6z" fill="#E53935"/>' },
    { id: 'coroa_gelo', slot: 'chapeu', r: 'lendario', preco: 12.9, nome: 'Coroa de Gelo', desc: 'Cristais que brilham.', hideAnt: true, novo: true,
      art: '<path d="M7 9 L9 -2 L13 4 L16 -5 L20 3 L24 -5 L27 4 L31 -2 L33 9z" fill="#BFF6FF" stroke="#7FD6FF" stroke-width=".6"/><path class="lj-holo" d="M-6 0 h3 l-6 14 h-3z" fill="#fff" opacity=".7"/>' + star4(16, -6.5, 1.3, '#fff', 'lj-twinkle', 0) + star4(31, -3.5, 1, '#fff', 'lj-twinkle', 0.7) },

    /* ================= SÓ OS OLHOS (o Furana some, ficam dois olhos vermelhos brilhando) ================= */
    { id: 'p_olhos', slot: 'pele', r: 'lendario', preco: 9.9, nome: 'Olhos no Escuro', desc: 'O corpo some: ficam só dois olhinhos vermelhos brilhando no lugar do Furana.', novo: true, ghost: true,
      base: { body: '#000000', body2: '#000000', visor: '#000000', eye: '#FF2A2A' } },
    { id: 'p_olhos_azul', slot: 'pele', r: 'epico', preco: 6.9, nome: 'Olhos Fantasma', desc: 'Igual, mas com olhos azuis gelados.', novo: true, ghost: true,
      base: { body: '#000000', body2: '#000000', visor: '#000000', eye: '#5AD8FF' } },

    /* ================= SEM KOBI: no entalho não aparece nada, fica só o entalho ================= */
    { id: 'p_vazio', slot: 'pele', r: 'lendario', preco: 10, nome: 'Sem Furana (só o entalho)', desc: 'O Furana some do entalho e fica só o entalho limpo. Ele continua ouvindo e respondendo normalmente.', novo: true, vazio: true },
  ];

  /* ================= KITS (combos com desconto) ================= */
  const KITS = [
    ['kit_heroi', 'Kit Herói Tecno', 'Armadura Tecno + Tempestade Elétrica + Visor Holográfico.', ['tecno', 'tempestade', 'holo']],
    ['kit_rei', 'Kit Realeza', 'Pele Ouro + Coroa Imperial + Smoking + Aura Dourada.', ['p_ouro', 'imperial', 'smoking', 'auraouro']],
    ['kit_espaco', 'Kit Astronauta', 'Traje Espacial + Órbita de Planetinhas + Bitinho + Pacote Cósmico.', ['espacial', 'orbita', 'bitinho', 'e_cosmico']],
    ['kit_dragao', 'Kit Domador de Dragões', 'Armadura Dragão + Asas de Dragão + Dragãozinho.', ['dragao', 'asasdragao', 'dragaozinho']],
    ['kit_ninja', 'Kit Ninja Neon', 'Roupa de Ninja + Olhar Laser + Fantasminha.', ['ninja', 'laser', 'fantasma']],
    ['kit_pirata', 'Kit Pirata', 'Traje + Chapéu de Capitão + Tapa-olho.', ['pirata', 'chapeupirata', 'tapaolho']],
    ['kit_chef', 'Kit Chef', 'Dólmã + Chapéu de Chef + Bigode + Pacote Larica.', ['chef', 'chefchapeu', 'bigode', 'e_comida']],
    ['kit_fofura', 'Kit Fofura', 'Pijama + Orelhas de Coelho + Bochechas + Corações + Pintinho.', ['pijama', 'coelho', 'bochechas', 'coracoes', 'pintinho']],
  ];
  const byId = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
  const RORD = Object.keys(RAR);
  KITS.forEach(([id, nome, desc, itens]) => {
    const soma = itens.reduce((a, x) => a + byId[x].preco, 0);
    const preco = Math.max(0.99, Math.floor(soma * 0.6) + 0.9);
    const r = itens.map((x) => byId[x].r).sort((a, b) => RORD.indexOf(b) - RORD.indexOf(a))[0];
    const it = { id, slot: 'kit', r, nome, desc, itens, preco: +preco.toFixed(2), de: +soma.toFixed(2) };
    ITEMS.unshift(it); byId[id] = it;
  });

  /* Desenha o Furana com os itens equipados. eq = { pele, roupa, chapeu, rosto, efeito, pet } (ids). */
  function wear(eq, o = {}) {
    const it = (k) => eq && eq[k] && byId[eq[k]];
    const pe = it('pele'), hat = it('chapeu'), ro = it('roupa'), fa = it('rosto'), fx = it('efeito'), pet = it('pet'), tn = it('tenis');
    const ghost = !!(pe && pe.ghost);
    if (pe && pe.vazio) { // "Sem Furana": no entalho não desenha nada; na loja e no painel mostra só o contorno tracejado
      const sv = KOBI.svg({ ...(o.base || {}), size: o.size || 40, mood: 'idle', uid: o.uid });
      const open = (sv.match(/^\s*<svg[^>]*>/) || ['<svg viewBox="-2 -8 44 40">'])[0];
      if (typeof location !== 'undefined' && /notch\.html$/i.test(location.pathname)) return open + '</svg>';
      return open + '<rect x="3" y="6" width="34" height="25" rx="11" fill="none" stroke="#9AA0B4" stroke-width="1" stroke-dasharray="2.5 2" opacity=".7"/><text x="20" y="22" text-anchor="middle" font-size="7" font-weight="700" fill="#9AA0B4" font-family="Segoe UI,Arial">vazio</text></svg>';
    }
    let s = KOBI.svg({ ...(o.base || {}), ...(pe ? pe.base : {}), size: o.size || 40, mood: o.mood || 'idle', uid: o.uid, antenna: !ghost && !(hat && hat.hideAnt), blink: o.blink !== false });
    const gid = (s.match(/linearGradient id="([^"]+)"/) || [])[1] || 'kb';
    if (ghost) { // some o corpo e o visor; os olhos ficam maiores e brilhando no lugar do Furana
      const ec = pe.base.eye;
      s = s.replace(/<rect x="3" y="6" width="34" height="25" rx="11" fill="url\(#[^)]+\)"\/>/, '<rect x="3" y="6" width="34" height="25" rx="11" fill="none"/>')
        .replace(/<rect x="7" y="11" width="26" height="14" rx="7" fill="[^"]+"\/>/, '')
        .replace(/<ellipse cx="(9\.5|30\.5)" cy="23"[^>]*\/>/g, '')
        .replace('</defs>', `<filter id="${gid}gl" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="1.1" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter><radialGradient id="${gid}rg"><stop offset="0" stop-color="${ec}" stop-opacity=".35"/><stop offset="1" stop-color="${ec}" stop-opacity="0"/></radialGradient></defs><ellipse cx="20" cy="18" rx="17" ry="10" fill="url(#${gid}rg)" class="lj-pulse"/>`)
        .replace('<g class="kb-eyes"', `<g transform="translate(20 18) scale(1.35) translate(-20 -18)" filter="url(#${gid}gl)"><g class="kb-eyes"`)
        .replace(/(<g class="kb-eyein[^"]*">[\s\S]*?<\/g>)(<\/g>)/, '$1$2</g>');
    }
    if (fx && fx.back) s = s.replace('</defs>', '</defs>' + fx.back);
    const inner = ghost ? '' : (pe && pe.art ? pe.art : '') + (ro ? ro.art.replace(/ljtec|ljcore/g, (m) => m + gid) : '');
    if (inner) s = s.replace(/(<rect x="3" y="6" width="34" height="25" rx="11" fill="url\(#[^)]+\)"\/>)/, `$1<clipPath id="${gid}c"><rect x="3" y="6" width="34" height="25" rx="11"/></clipPath><g clip-path="url(#${gid}c)">${inner}</g>`);
    const top = (fa ? fa.art : '') + (hat ? hat.art : '');
    const i = s.lastIndexOf('</g>');
    s = s.slice(0, i) + top + s.slice(i);
    const front = (tn ? feetSVG(tn.feet) : '') + (fx && fx.front ? fx.front : '') + (pet ? `<g transform="translate(43 32) scale(1.4) translate(-43 -32)"><g class="lj-bob">${pet.art}</g></g>` : '');
    if (front) s = s.replace(/\s*<\/svg>$/, front + '</svg>');
    return s;
  }

  window.LOJA = { RAR, SLOTS, SLOT1, ITEMS, byId, wear };
})();
