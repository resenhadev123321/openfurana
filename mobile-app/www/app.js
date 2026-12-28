/* ==========================================================================
   FURANA MOBILE — App Controller
   - Verification Gate (6-digit OTP + Camera QR Scanner via jsQR)
   - LAN <-> Cloudflare Remote Tunnel Auto-Failover
   - Multi-Agent OpenMausBot Chat + Voice (Groq Whisper) + PC File Transfer
   - "Meu PC" Remote Desktop (Direct Touch / Virtual Trackpad, Pinch Zoom 1x-5x,
     Native Keyboard + Special Keys, Immersive Fullscreen, Quick PC Controls)
   - Awwwards / Moderno Clean Live Customization Studio
   ========================================================================== */
'use strict';

(function () {
  const $ = (id) => document.getElementById(id);
  const qs = (sel, root = document) => root.querySelector(sel);
  const qsa = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const Android = window.FuranaAndroid || null;
  const STORE_CONN = 'furana_mobile_conn_v1';
  const STORE_THEME = 'furana_mobile_theme_v1';

  /* ==================== 1. THEME & DESIGN ENGINE ==================== */
  const PRESETS = [
    {
      id: 'moderno-clean',
      name: 'Moderno Clean',
      tag: 'Linear / Apple · Padrão',
      swatch: 'linear-gradient(135deg,#09090D,#8B5CF6)',
      cfg: {
        style: 'moderno', mode: 'dark', bgType: 'gradient',
        accent: '#8B5CF6', bg1: '#09090D', bg2: '#151226',
        userBg: '#7C3AED', botBg: '#161622', text: '#F4F4F8',
        glass: 18, surfaceOp: 74, radius: 18, fontSize: 15,
        bubble: 'glass', font: 'sans', density: 'normal', grain: true,
      },
    },
    {
      id: 'awwwards-editorial',
      name: 'Awwwards Editorial',
      tag: 'Aurora · Serif · Alto Contraste',
      swatch: 'linear-gradient(135deg,#0B0A0F,#E8C58E)',
      cfg: {
        style: 'awwwards', mode: 'dark', bgType: 'aurora',
        accent: '#E8C58E', bg1: '#0B0A0F', bg2: '#221B2E',
        userBg: '#B8925A', botBg: '#15131D', text: '#FAF6EE',
        glass: 24, surfaceOp: 62, radius: 14, fontSize: 15,
        bubble: 'editorial', font: 'sans', density: 'relaxed', grain: true,
      },
    },
    {
      id: 'awwwards-kinetic',
      name: 'Kinetic Neon',
      tag: 'Cyber Editorial · Grade',
      swatch: 'linear-gradient(135deg,#05060A,#22D3EE)',
      cfg: {
        style: 'kinetic', mode: 'dark', bgType: 'grid',
        accent: '#22D3EE', bg1: '#05060A', bg2: '#0B1A24',
        userBg: '#0891B2', botBg: '#0B1018', text: '#E6FAFF',
        glass: 12, surfaceOp: 78, radius: 6, fontSize: 14,
        bubble: 'outline', font: 'mono', density: 'compact', grain: true,
      },
    },
    {
      id: 'moderno-claro',
      name: 'Moderno Claro',
      tag: 'Porcelana · Minimalista',
      swatch: 'linear-gradient(135deg,#F4F5FA,#2563EB)',
      cfg: {
        style: 'moderno', mode: 'light', bgType: 'gradient',
        accent: '#2563EB', bg1: '#F4F5FA', bg2: '#E3ECFF',
        userBg: '#2563EB', botBg: '#FFFFFF', text: '#111322',
        glass: 20, surfaceOp: 82, radius: 18, fontSize: 15,
        bubble: 'glass', font: 'sans', density: 'normal', grain: false,
      },
    },
    {
      id: 'awwwards-velvet',
      name: 'Awwwards Velvet',
      tag: 'Aurora Rosa · Luxo',
      swatch: 'linear-gradient(135deg,#0F0614,#F43F5E)',
      cfg: {
        style: 'awwwards', mode: 'dark', bgType: 'aurora',
        accent: '#F43F5E', bg1: '#0F0614', bg2: '#2B0D24',
        userBg: '#E11D48', botBg: '#1C0E22', text: '#FFF1F4',
        glass: 22, surfaceOp: 66, radius: 22, fontSize: 15,
        bubble: 'glass', font: 'sans', density: 'normal', grain: true,
      },
    },
    {
      id: 'terminal-noir',
      name: 'Terminal Noir',
      tag: 'Hacker · Esmeralda',
      swatch: 'linear-gradient(135deg,#070B09,#10B981)',
      cfg: {
        style: 'kinetic', mode: 'dark', bgType: 'grid',
        accent: '#10B981', bg1: '#070B09', bg2: '#0B1F17',
        userBg: '#059669', botBg: '#0D1512', text: '#E6FFF4',
        glass: 10, surfaceOp: 84, radius: 8, fontSize: 14,
        bubble: 'solid', font: 'mono', density: 'compact', grain: false,
      },
    },
  ];

  const ACCENT_SWATCHES = ['#8B5CF6', '#38BDF8', '#22D3EE', '#10B981', '#F43F5E', '#F59E0B', '#E8C58E', '#EC4899', '#2563EB', '#FFFFFF'];

  const DEFAULT_THEME = {
    preset: 'moderno-clean',
    ...PRESETS[0].cfg,
    photoData: '',
    bgBlur: 8,
    bgDim: 55,
  };

  let theme = loadTheme();

  function loadTheme() {
    try {
      const raw = localStorage.getItem(STORE_THEME);
      if (raw) return { ...DEFAULT_THEME, ...JSON.parse(raw) };
    } catch { /* ignore */ }
    return { ...DEFAULT_THEME };
  }

  function saveTheme() {
    try { localStorage.setItem(STORE_THEME, JSON.stringify(theme)); } catch { /* quota */ }
  }

  function hexToRgb(hex) {
    const h = String(hex || '#8B5CF6').replace('#', '').trim();
    const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0');
    const n = parseInt(full.slice(0, 6), 16);
    return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
  }

  function contrastFg(hex) {
    const [r, g, b] = hexToRgb(hex).split(',').map((v) => Number(v.trim()));
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return lum > 0.64 ? '#0B0B12' : '#FFFFFF';
  }

  function applyTheme(save = true) {
    const root = document.documentElement;
    root.dataset.style = theme.style || 'moderno';
    root.dataset.mode = theme.mode || 'dark';
    root.dataset.bubble = theme.bubble || 'glass';
    root.dataset.font = theme.font || 'sans';
    root.dataset.density = theme.density || 'normal';

    const s = root.style;
    s.setProperty('--accent', theme.accent);
    s.setProperty('--accent-rgb', hexToRgb(theme.accent));
    s.setProperty('--bg1', theme.bg1);
    s.setProperty('--bg2', theme.bg2);
    s.setProperty('--user-bg', theme.userBg);
    s.setProperty('--user-fg', contrastFg(theme.userBg));
    s.setProperty('--bot-bg', theme.botBg);
    s.setProperty('--fg', theme.text);
    s.setProperty('--glass-blur', `${theme.glass}px`);
    s.setProperty('--surface-op', String((theme.surfaceOp || 72) / 100));
    s.setProperty('--radius', `${theme.radius}px`);
    s.setProperty('--radius-sm', `${Math.max(4, Math.round(theme.radius * 0.62))}px`);
    s.setProperty('--font-size', `${theme.fontSize}px`);
    s.setProperty('--bg-blur', `${theme.bgBlur}px`);
    s.setProperty('--bg-dim', String((theme.bgDim || 55) / 100));

    // Photo background
    const photoEl = $('bgPhoto');
    if (theme.bgType === 'photo' && theme.photoData) {
      photoEl.style.backgroundImage = `url("${theme.photoData}")`;
      photoEl.classList.add('active');
    } else {
      photoEl.classList.remove('active');
    }

    // Grid & Grain
    $('bgGrid').classList.toggle('active', theme.bgType === 'grid');
    $('bgGrain').classList.toggle('off', !theme.grain);

    // Status bar theme color
    const meta = qs('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme.bg1);
    if (Android && Android.setStatusBarLight) {
      try { Android.setStatusBarLight(theme.mode === 'light'); } catch { /* */ }
    }

    syncStudioInputs();
    if (save) saveTheme();
  }

  /* Procedural 60fps Aurora / Gradient Canvas */
  let auroraRaf = 0;
  function startBgCanvas() {
    const canvas = $('bgCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let w = 0, h = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      h = canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
    };
    resize();
    window.addEventListener('resize', resize);

    let t = 0;
    const draw = () => {
      auroraRaf = requestAnimationFrame(draw);
      if (document.hidden || document.body.classList.contains('pc-fullscreen')) return;

      if (theme.bgType === 'photo' && theme.photoData) {
        ctx.clearRect(0, 0, w, h);
        return;
      }

      if (theme.bgType === 'solid') {
        ctx.fillStyle = theme.bg1;
        ctx.fillRect(0, 0, w, h);
        return;
      }

      const g = ctx.createLinearGradient(0, 0, w * 0.85, h);
      g.addColorStop(0, theme.bg1);
      g.addColorStop(1, theme.bg2);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      if (theme.bgType === 'aurora') {
        t += 0.008;
        const blobs = [
          { x: 0.25 + Math.sin(t * 0.9) * 0.22, y: 0.22 + Math.cos(t * 0.7) * 0.16, r: 0.56, col: `rgba(${hexToRgb(theme.accent)}, 0.30)` },
          { x: 0.78 + Math.cos(t * 0.65) * 0.18, y: 0.62 + Math.sin(t * 0.8) * 0.2, r: 0.52, col: `rgba(56, 189, 248, ${theme.mode === 'light' ? 0.18 : 0.22})` },
          { x: 0.5 + Math.sin(t * 0.5) * 0.25, y: 0.88 + Math.cos(t * 0.6) * 0.1, r: 0.48, col: `rgba(${hexToRgb(theme.userBg)}, 0.22)` },
        ];
        for (const b of blobs) {
          const rad = Math.max(w, h) * b.r;
          const rg = ctx.createRadialGradient(w * b.x, h * b.y, 0, w * b.x, h * b.y, rad);
          rg.addColorStop(0, b.col);
          rg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = rg;
          ctx.fillRect(0, 0, w, h);
        }
      } else if (theme.bgType === 'grid') {
        const rg = ctx.createRadialGradient(w * 0.5, h * 0.12, 0, w * 0.5, h * 0.12, Math.max(w, h) * 0.6);
        rg.addColorStop(0, `rgba(${hexToRgb(theme.accent)}, 0.16)`);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, w, h);
      }
    };
    draw();
  }

  function initStudioUI() {
    // Presets
    const pg = $('presetGrid');
    pg.innerHTML = PRESETS.map((p) => `
      <button class="preset-card" data-preset="${p.id}" type="button">
        <div class="preset-swatch" style="background:${p.swatch}"></div>
        <div class="preset-name">${p.name}</div>
        <div class="preset-tag">${p.tag}</div>
      </button>
    `).join('');
    pg.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-preset]');
      if (!btn) return;
      const p = PRESETS.find((x) => x.id === btn.dataset.preset);
      if (!p) return;
      theme = { ...theme, ...p.cfg, preset: p.id };
      applyTheme();
      toast(`Preset "${p.name}" aplicado ✨`);
      haptic(12);
    });

    // Swatches
    const sw = $('accentSwatches');
    sw.innerHTML = ACCENT_SWATCHES.map((c) => `<button class="swatch" data-swatch="${c}" style="background:${c}" type="button" aria-label="Cor ${c}"></button>`).join('');
    sw.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-swatch]');
      if (!btn) return;
      theme.accent = btn.dataset.swatch;
      theme.userBg = btn.dataset.swatch === '#FFFFFF' ? '#2563EB' : btn.dataset.swatch;
      theme.preset = 'custom';
      applyTheme();
      haptic(8);
    });

    // Segmented controls & pills
    $('segStyle').addEventListener('click', (e) => {
      const b = e.target.closest('[data-style-pick]');
      if (!b) return;
      theme.style = b.dataset.stylePick;
      theme.preset = 'custom';
      if (theme.style === 'awwwards' && theme.bgType === 'solid') theme.bgType = 'aurora';
      if (theme.style === 'kinetic') { theme.bgType = 'grid'; theme.radius = 6; }
      applyTheme();
    });
    $('segMode').addEventListener('click', (e) => {
      const b = e.target.closest('[data-mode-pick]');
      if (!b) return;
      theme.mode = b.dataset.modePick;
      if (theme.mode === 'light') {
        theme.bg1 = '#F4F5FA'; theme.bg2 = '#E3ECFF'; theme.botBg = '#FFFFFF'; theme.text = '#111322';
      } else {
        theme.bg1 = '#09090D'; theme.bg2 = '#151226'; theme.botBg = '#161622'; theme.text = '#F4F4F8';
      }
      theme.preset = 'custom';
      applyTheme();
    });
    $('bgTypeGrid').addEventListener('click', (e) => {
      const b = e.target.closest('[data-bg-type]');
      if (!b) return;
      theme.bgType = b.dataset.bgType;
      theme.preset = 'custom';
      applyTheme();
    });
    $('bubbleGrid').addEventListener('click', (e) => {
      const b = e.target.closest('[data-bubble-pick]');
      if (!b) return;
      theme.bubble = b.dataset.bubblePick;
      theme.preset = 'custom';
      applyTheme();
    });
    $('fontGrid').addEventListener('click', (e) => {
      const b = e.target.closest('[data-font-pick]');
      if (!b) return;
      theme.font = b.dataset.fontPick;
      theme.preset = 'custom';
      applyTheme();
    });
    $('segDensity').addEventListener('click', (e) => {
      const b = e.target.closest('[data-density-pick]');
      if (!b) return;
      theme.density = b.dataset.densityPick;
      applyTheme();
    });

    // Color pickers
    const bindCol = (id, key) => $(id).addEventListener('input', (e) => { theme[key] = e.target.value; theme.preset = 'custom'; applyTheme(); });
    bindCol('colAccent', 'accent');
    bindCol('colBg1', 'bg1');
    bindCol('colBg2', 'bg2');
    bindCol('colUser', 'userBg');
    bindCol('colBot', 'botBg');
    bindCol('colText', 'text');

    // Sliders
    const bindRng = (id, key) => $(id).addEventListener('input', (e) => { theme[key] = Number(e.target.value); applyTheme(); });
    bindRng('rngGlass', 'glass');
    bindRng('rngSurfaceOp', 'surfaceOp');
    bindRng('rngRadius', 'radius');
    bindRng('rngFontSize', 'fontSize');
    bindRng('rngBgBlur', 'bgBlur');
    bindRng('rngBgDim', 'bgDim');

    $('chkGrain').addEventListener('change', (e) => { theme.grain = e.target.checked; applyTheme(); });

    // Photo Wallpaper Picker (compresses to <= 1280px JPEG so localStorage handles it smoothly)
    $('btnPickBgPhoto').addEventListener('click', () => $('bgPhotoInput').click());
    $('bgPhotoInput').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const dataUrl = await compressImageFile(file, 1280, 0.78);
        theme.photoData = dataUrl;
        theme.bgType = 'photo';
        applyTheme();
        toast('Foto de fundo aplicada 🖼️');
      } catch {
        toast('Não consegui carregar essa imagem.');
      }
      e.target.value = '';
    });
    $('btnClearBgPhoto').addEventListener('click', () => {
      theme.photoData = '';
      if (theme.bgType === 'photo') theme.bgType = 'gradient';
      applyTheme();
      toast('Foto removida');
    });

    $('btnExportTheme').addEventListener('click', () => {
      const clean = { ...theme, photoData: theme.photoData ? '(foto local)' : '' };
      copyToClipboard(JSON.stringify(clean, null, 2));
      toast('JSON do tema copiado 📋');
    });
    $('btnResetTheme').addEventListener('click', () => {
      theme = { ...DEFAULT_THEME };
      applyTheme();
      toast('Visual restaurado para Moderno Clean');
    });
  }

  function syncStudioInputs() {
    qsa('[data-preset]').forEach((b) => b.classList.toggle('active', b.dataset.preset === theme.preset));
    qsa('[data-style-pick]').forEach((b) => b.classList.toggle('active', b.dataset.stylePick === theme.style));
    qsa('[data-mode-pick]').forEach((b) => b.classList.toggle('active', b.dataset.modePick === theme.mode));
    qsa('[data-bg-type]').forEach((b) => b.classList.toggle('active', b.dataset.bgType === theme.bgType));
    qsa('[data-bubble-pick]').forEach((b) => b.classList.toggle('active', b.dataset.bubblePick === theme.bubble));
    qsa('[data-font-pick]').forEach((b) => b.classList.toggle('active', b.dataset.fontPick === theme.font));
    qsa('[data-density-pick]').forEach((b) => b.classList.toggle('active', b.dataset.densityPick === theme.density));
    qsa('[data-swatch]').forEach((b) => b.classList.toggle('active', b.dataset.swatch.toLowerCase() === String(theme.accent).toLowerCase()));

    $('photoControls').classList.toggle('hidden', theme.bgType !== 'photo');
    $('colAccent').value = toHex6(theme.accent);
    $('colBg1').value = toHex6(theme.bg1);
    $('colBg2').value = toHex6(theme.bg2);
    $('colUser').value = toHex6(theme.userBg);
    $('colBot').value = toHex6(theme.botBg);
    $('colText').value = toHex6(theme.text);

    $('rngGlass').value = theme.glass;
    $('lblGlass').textContent = `${theme.glass}px`;
    $('rngSurfaceOp').value = theme.surfaceOp;
    $('lblSurfaceOp').textContent = `${theme.surfaceOp}%`;
    $('rngRadius').value = theme.radius;
    $('lblRadius').textContent = `${theme.radius}px`;
    $('rngFontSize').value = theme.fontSize;
    $('lblFontSize').textContent = `${theme.fontSize}px`;
    $('rngBgBlur').value = theme.bgBlur;
    $('lblBgBlur').textContent = `${theme.bgBlur}px`;
    $('rngBgDim').value = theme.bgDim;
    $('lblBgDim').textContent = `${theme.bgDim}%`;
    $('chkGrain').checked = !!theme.grain;

    const pObj = PRESETS.find((p) => p.id === theme.preset);
    $('previewBadge').textContent = pObj ? pObj.name : (theme.style === 'awwwards' ? 'Awwwards Custom' : theme.style === 'kinetic' ? 'Kinetic Custom' : 'Moderno Custom');
  }

  function toHex6(c) {
    const s = String(c || '#8B5CF6').trim();
    if (/^#[0-9a-fA-F]{6}$/.test(s)) return s;
    if (/^#[0-9a-fA-F]{3}$/.test(s)) return '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
    return '#8B5CF6';
  }

  function compressImageFile(file, maxSide, quality) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(img.width * scale));
          c.height = Math.max(1, Math.round(img.height * scale));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /* ==================== 2. CONNECTION & AUTO-FAILOVER ==================== */
  let conn = loadConn();
  let activeBaseUrl = '';
  let activeRoute = 'off'; // lan | remote | off
  let lastPingMs = 0;

  function loadConn() {
    try {
      const raw = localStorage.getItem(STORE_CONN);
      if (raw) return JSON.parse(raw);
    } catch { /* */ }
    return { token: '', lanUrl: '', remoteUrl: '', pcName: '', assistantName: 'Furana', deviceName: '' };
  }

  function saveConn() {
    try { localStorage.setItem(STORE_CONN, JSON.stringify(conn)); } catch { /* */ }
  }

  function normalizeUrl(u) {
    let s = String(u || '').trim().replace(/\/+$/, '');
    if (!s) return '';
    if (!/^https?:\/\//i.test(s)) s = (/trycloudflare\.com|ngrok/i.test(s) ? 'https://' : 'http://') + s;
    return s;
  }

  function deviceNameGuess() {
    if (Android && Android.getDeviceName) {
      try { const n = Android.getDeviceName(); if (n) return n; } catch { /* */ }
    }
    const ua = navigator.userAgent || '';
    if (/Android/i.test(ua)) return 'Android Furana';
    if (/iPhone|iPad/i.test(ua)) return 'iPhone / iPad';
    return 'Navegador Mobile';
  }

  async function probeUrl(base, timeoutMs = 2600) {
    if (!base) return null;
    const t0 = performance.now();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const r = await fetch(`${base}/api/mobile/ping`, { signal: ctrl.signal, cache: 'no-store' });
      const j = await r.json().catch(() => null);
      if (r.ok && j && j.ok) return { base, ms: Math.round(performance.now() - t0), info: j };
    } catch { /* */ } finally { clearTimeout(timer); }
    return null;
  }

  async function resolveBestRoute(force = false) {
    if (!force && activeBaseUrl) return activeBaseUrl;
    const lan = normalizeUrl(conn.lanUrl);
    const rem = normalizeUrl(conn.remoteUrl);
    // Try LAN first (fast timeout), fallback to Cloudflare Tunnel
    if (lan) {
      const p = await probeUrl(lan, 2000);
      if (p) {
        activeBaseUrl = lan;
        activeRoute = /trycloudflare\.com/i.test(lan) ? 'remote' : 'lan';
        lastPingMs = p.ms;
        updateConnBadges();
        return activeBaseUrl;
      }
    }
    if (rem) {
      const p = await probeUrl(rem, 4500);
      if (p) {
        activeBaseUrl = rem;
        activeRoute = 'remote';
        lastPingMs = p.ms;
        updateConnBadges();
        return activeBaseUrl;
      }
    }
    activeRoute = 'off';
    updateConnBadges();
    return lan || rem || '';
  }

  async function apiFetch(endpoint, opts = {}) {
    let base = await resolveBestRoute(false);
    if (!base) throw new Error('Endereço do PC não configurado.');
    const doReq = async (b) => {
      const headers = { ...(opts.headers || {}) };
      if (conn.token) headers['X-Furana-Mobile-Token'] = conn.token;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs || 15000);
      try {
        const res = await fetch(`${b}${endpoint}`, { ...opts, headers, signal: ctrl.signal });
        return res;
      } finally { clearTimeout(timer); }
    };

    try {
      const res = await doReq(base);
      if (res.status === 401 && !opts.noLogoutOn401) {
        handleSessionRevoked();
        throw new Error('Sessão expirada ou revogada no PC.');
      }
      return res;
    } catch (err) {
      // Auto-failover to alternate URL (LAN <-> Remote)
      const alt = base === normalizeUrl(conn.lanUrl) ? normalizeUrl(conn.remoteUrl) : normalizeUrl(conn.lanUrl);
      if (alt && alt !== base) {
        const res2 = await doReq(alt);
        if (res2.ok) {
          activeBaseUrl = alt;
          activeRoute = alt === normalizeUrl(conn.lanUrl) ? 'lan' : 'remote';
          updateConnBadges();
        }
        return res2;
      }
      activeRoute = 'off';
      updateConnBadges();
      throw err;
    }
  }

  async function apiJson(endpoint, opts = {}) {
    const res = await apiFetch(endpoint, opts);
    const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
    if (!res.ok && !data.error) data.error = `HTTP ${res.status}`;
    return data;
  }

  function updateConnBadges() {
    const dot = $('connDot');
    const txt = $('connText');
    dot.className = 'status-dot ' + (activeRoute === 'lan' ? 'lan' : activeRoute === 'remote' ? 'remote' : 'off');
    if (activeRoute === 'lan') txt.textContent = `Wi-Fi Local · ${lastPingMs}ms`;
    else if (activeRoute === 'remote') txt.textContent = `Túnel Remoto · ${lastPingMs}ms`;
    else txt.textContent = 'Offline · tentando reconectar';

    $('infoPc').textContent = conn.pcName || 'PC Furana';
    $('infoRoute').textContent = activeRoute === 'lan' ? 'Wi-Fi Local (LAN)' : activeRoute === 'remote' ? 'Cloudflare Tunnel (4G/5G)' : 'Desconectado';
    $('infoPing').textContent = lastPingMs ? `${lastPingMs} ms` : '—';
    $('infoDev').textContent = conn.deviceName || deviceNameGuess();
    $('cfgLanUrl').value = conn.lanUrl || '';
    $('cfgRemoteUrl').value = conn.remoteUrl || '';
  }

  function handleSessionRevoked() {
    conn.token = '';
    saveConn();
    stopAllLoops();
    showGate('Sessão revogada no PC. Gere um novo código em Conexões → App Mobile.');
  }

  /* ==================== 3. VERIFICATION GATE & QR SCANNER ==================== */
  let qrStream = null;
  let qrLoopRaf = 0;

  function initGateUI() {
    const boxes = qsa('.otp-box');
    boxes.forEach((box, idx) => {
      box.addEventListener('input', () => {
        const clean = box.value.replace(/\D/g, '');
        if (clean.length > 1) {
          fillOtp(clean);
          return;
        }
        box.value = clean;
        if (clean && idx < boxes.length - 1) boxes[idx + 1].focus();
      });
      box.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace' && !box.value && idx > 0) {
          boxes[idx - 1].focus();
        } else if (e.key === 'Enter') {
          doPair();
        }
      });
      box.addEventListener('paste', (e) => {
        const text = (e.clipboardData || window.clipboardData).getData('text');
        const digits = String(text || '').replace(/\D/g, '');
        if (digits.length >= 6) {
          e.preventDefault();
          fillOtp(digits);
        }
      });
    });

    // If opened directly from PC HTTP server (browser mode), prefill origin
    if (/^https?:/i.test(location.protocol) && !conn.lanUrl) {
      $('inpHostUrl').value = location.origin;
    } else if (conn.lanUrl || conn.remoteUrl) {
      $('inpHostUrl').value = conn.lanUrl || conn.remoteUrl;
      $('inpRemoteUrl').value = conn.remoteUrl || '';
    }

    $('btnPair').addEventListener('click', doPair);
    $('btnScanQr').addEventListener('click', openQrScanner);
    $('btnCloseQr').addEventListener('click', closeQrScanner);
    $('btnGateTheme').addEventListener('click', () => {
      // Allow testing/customizing visual theme straight from the login screen too
      $('gateView').classList.add('hidden');
      $('appShell').classList.remove('hidden');
      switchTab('visual');
      toast('Personalize e toque em Conexão ou voltar para parear 🎨');
    });
  }

  function fillOtp(digits) {
    const clean = String(digits || '').replace(/\D/g, '').slice(0, 6);
    const boxes = qsa('.otp-box');
    boxes.forEach((b, i) => { b.value = clean[i] || ''; });
    if (clean.length === 6) boxes[5].focus();
  }

  function readOtp() {
    return qsa('.otp-box').map((b) => b.value.trim()).join('').replace(/\D/g, '');
  }

  function showGate(errMsg) {
    $('appShell').classList.add('hidden');
    $('gateView').classList.remove('hidden');
    const errEl = $('gateErr');
    if (errMsg) {
      errEl.textContent = errMsg;
      errEl.classList.remove('hidden');
    } else {
      errEl.classList.add('hidden');
    }
  }

  async function doPair() {
    const code = readOtp();
    const hostUrl = normalizeUrl($('inpHostUrl').value);
    const remoteUrl = normalizeUrl($('inpRemoteUrl').value);
    const errEl = $('gateErr');
    errEl.classList.add('hidden');

    if (code.length !== 6) {
      errEl.textContent = 'Digite os 6 dígitos do código de verificação mostrado no PC.';
      errEl.classList.remove('hidden');
      return;
    }
    if (!hostUrl && !remoteUrl) {
      errEl.textContent = 'Informe o endereço do PC ou escaneie o QR Code.';
      errEl.classList.remove('hidden');
      return;
    }

    const btn = $('btnPair');
    btn.disabled = true;
    $('btnPairTxt').textContent = 'Verificando código…';

    const targets = [hostUrl, remoteUrl].filter(Boolean);
    let lastErr = 'Não consegui alcançar o PC. Confira se o App Mobile está ativado no PC e se o endereço está certo.';

    try {
      for (const target of targets) {
        try {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 7000);
          const res = await fetch(`${target}/api/mobile/pair`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code, deviceName: deviceNameGuess(), platform: Android ? 'android-apk' : 'web' }),
            signal: ctrl.signal,
          });
          clearTimeout(timer);
          const data = await res.json().catch(() => ({}));
          if (res.ok && data.ok && data.token) {
            conn = {
              token: data.token,
              deviceId: data.deviceId,
              deviceName: deviceNameGuess(),
              pcName: data.pcName || 'PC Furana',
              assistantName: data.assistantName || 'Furana',
              lanUrl: normalizeUrl(data.lanUrl || (target.includes('trycloudflare') ? '' : target)),
              remoteUrl: normalizeUrl(data.remoteUrl || (target.includes('trycloudflare') ? target : remoteUrl)),
            };
            saveConn();
            activeBaseUrl = target;
            activeRoute = target.includes('trycloudflare') ? 'remote' : 'lan';
            haptic(25);
            toast(`Conectado a ${conn.pcName} ✓`);
            enterApp();
            return;
          }
          if (data.error) lastErr = data.error;
        } catch { /* try next target */ }
      }
      errEl.textContent = lastErr;
      errEl.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      $('btnPairTxt').textContent = 'Verificar e Conectar';
    }
  }

  async function openQrScanner() {
    $('qrModal').classList.remove('hidden');
    $('qrStatus').textContent = 'Abrindo câmera…';
    try {
      qrStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      const video = $('qrVideo');
      video.srcObject = qrStream;
      await video.play();
      $('qrStatus').textContent = 'Aponte para o QR Code em Conexões → App Mobile no PC.';
      scanQrLoop();
    } catch (e) {
      $('qrStatus').textContent = 'Sem acesso à câmera. Permita a câmera nas configurações ou digite o código manualmente.';
    }
  }

  function closeQrScanner() {
    cancelAnimationFrame(qrLoopRaf);
    qrLoopRaf = 0;
    if (qrStream) {
      qrStream.getTracks().forEach((t) => t.stop());
      qrStream = null;
    }
    $('qrModal').classList.add('hidden');
  }

  function scanQrLoop() {
    const video = $('qrVideo');
    const canvas = $('qrCanvas');
    if (!qrStream || video.readyState < 2) {
      qrLoopRaf = requestAnimationFrame(scanQrLoop);
      return;
    }
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let decoded = '';
    if (typeof window.jsQR === 'function') {
      const code = window.jsQR(imgData.data, imgData.width, imgData.height, { inversionAttempts: 'dontInvert' });
      if (code && code.data) decoded = code.data;
    }
    if (decoded) {
      handleQrDecoded(decoded);
      return;
    }
    qrLoopRaf = requestAnimationFrame(scanQrLoop);
  }

  function handleQrDecoded(raw) {
    closeQrScanner();
    try {
      const data = JSON.parse(raw);
      if (data && data.app === 'furana-mobile') {
        if (data.lan) $('inpHostUrl').value = data.lan;
        if (data.remote) $('inpRemoteUrl').value = data.remote;
        if (data.code) fillOtp(data.code);
        showGate();
        toast('QR lido! Conectando automaticamente…');
        haptic(20);
        setTimeout(doPair, 250);
        return;
      }
    } catch { /* fallback plain URL */ }
    if (/^https?:\/\//i.test(raw)) {
      $('inpHostUrl').value = raw;
      toast('Endereço preenchido via QR. Digite o código de 6 dígitos.');
    } else {
      toast('QR Code não é da Furana.');
    }
  }

  /* ==================== 4. NAVIGATION & SHELL ==================== */
  let currentTab = 'chat';
  const TAB_INDEX = { chat: '01', pc: '02', visual: '03', conn: '04' };

  function enterApp() {
    $('gateView').classList.add('hidden');
    $('appShell').classList.remove('hidden');
    $('hdrTitle').textContent = conn.assistantName || 'Furana';
    updateConnBadges();
    switchTab('chat');
    refreshSessionAndAgents();
    startChatPoll();
  }

  function switchTab(name) {
    currentTab = name;
    qsa('.tab-panel').forEach((el) => el.classList.toggle('active', el.dataset.tab === name));
    qsa('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.go === name));
    $('hdrStyleTag').textContent = TAB_INDEX[name] || '01';

    if (name === 'pc') {
      startScreenStream();
      loadPcStatus();
      loadPcApps();
    } else {
      stopScreenStream();
      if (pcFullscreen) setPcFullscreen(false);
    }
    if (name === 'conn') {
      updateConnBadges();
    }
  }

  function initNavUI() {
    qsa('.nav-btn').forEach((b) => {
      b.addEventListener('click', () => {
        if (!conn.token && b.dataset.go !== 'visual') {
          showGate();
          return;
        }
        switchTab(b.dataset.go);
        haptic(6);
      });
    });

    $('btnRefreshNow').addEventListener('click', async () => {
      haptic(8);
      if (currentTab === 'chat') {
        await refreshSessionAndAgents();
        await pollMessages(true);
        toast('Chat atualizado ✓');
      } else if (currentTab === 'pc') {
        await loadPcStatus();
        await loadPcApps();
        toast('Status do PC atualizado ✓');
      } else {
        await testConnection();
      }
    });

    // Connection tab controls
    $('btnTestConn').addEventListener('click', testConnection);
    $('btnRepairQr').addEventListener('click', openQrScanner);
    $('btnSaveUrls').addEventListener('click', async () => {
      conn.lanUrl = normalizeUrl($('cfgLanUrl').value);
      conn.remoteUrl = normalizeUrl($('cfgRemoteUrl').value);
      saveConn();
      activeBaseUrl = '';
      await testConnection();
    });
    $('btnLogout').addEventListener('click', () => {
      conn.token = '';
      saveConn();
      stopAllLoops();
      showGate();
      toast('Desconectado deste PC.');
    });
  }

  async function testConnection() {
    activeBaseUrl = '';
    await resolveBestRoute(true);
    try {
      const s = await apiJson('/api/mobile/session');
      if (s && s.ok) {
        conn.pcName = s.pcName || conn.pcName;
        conn.assistantName = s.assistantName || conn.assistantName;
        if (s.lanUrl) conn.lanUrl = s.lanUrl;
        if (s.remoteUrl) conn.remoteUrl = s.remoteUrl;
        saveConn();
        updateConnBadges();
        toast(`Conectado (${activeRoute === 'lan' ? 'Wi-Fi' : 'Remoto'} · ${lastPingMs}ms) ✓`);
      }
    } catch (e) {
      toast('Não foi possível conectar agora.');
    }
  }

  /* ==================== 5. MULTI-AGENT CHAT + VOICE + FILES ==================== */
  let agents = [];
  let selectedBotId = '';
  let lastMsgSig = '';
  let pendingAttachments = []; // [{ name, path, size }]
  let chatPollTimer = null;
  let mediaRecorder = null;
  let voiceChunks = [];
  let voiceStartAt = 0;
  let voiceTickTimer = null;

  const AGENT_COLORS = {
    purple: '#A855F7', blue: '#38BDF8', red: '#EF4444', green: '#10B981',
    amber: '#F59E0B', orange: '#F97316', pink: '#EC4899', teal: '#14B8A6',
  };

  async function refreshSessionAndAgents() {
    if (!conn.token) return;
    try {
      const [s, ag] = await Promise.all([
        apiJson('/api/mobile/session').catch(() => null),
        apiJson('/api/mobile/agents').catch(() => null),
      ]);
      if (s && s.ok) {
        conn.pcName = s.pcName || conn.pcName;
        conn.assistantName = s.assistantName || conn.assistantName;
        if (s.lanUrl) conn.lanUrl = s.lanUrl;
        if (s.remoteUrl) conn.remoteUrl = s.remoteUrl;
        saveConn();
        updateConnBadges();
      }
      if (ag && ag.ok && Array.isArray(ag.agents)) {
        agents = ag.agents;
        if (!selectedBotId && agents.length) selectedBotId = agents[0].id;
        renderAgentStrip();
      }
      await pollMessages(true);
    } catch { /* ignore */ }
  }

  function renderAgentStrip() {
    const strip = $('agentStrip');
    if (!agents.length) {
      strip.innerHTML = `<button class="agent-pill active" type="button"><span class="agent-dot"></span><span>${esc(conn.assistantName || 'Furana')}</span></button>`;
      return;
    }
    strip.innerHTML = agents.map((a) => {
      const active = a.id === selectedBotId ? 'active' : '';
      const dotCol = AGENT_COLORS[a.color] || 'var(--accent)';
      return `<button class="agent-pill ${active}" data-bot="${esc(a.id)}" type="button">
        ${a.busy ? '<span class="agent-spin"></span>' : `<span class="agent-dot" style="background:${dotCol}"></span>`}
        <span>${esc(a.name)}</span>
      </button>`;
    }).join('');
  }

  function startChatPoll() {
    stopChatPoll();
    chatPollTimer = setInterval(() => {
      if (currentTab === 'chat' && !document.hidden && conn.token) {
        pollMessages(false);
      }
    }, 1500);
  }
  function stopChatPoll() {
    if (chatPollTimer) { clearInterval(chatPollTimer); chatPollTimer = null; }
  }

  async function pollMessages(forceRender) {
    if (!conn.token) return;
    try {
      const q = selectedBotId ? `?botId=${encodeURIComponent(selectedBotId)}&limit=60` : '?limit=60';
      const data = await apiJson(`/api/mobile/messages${q}`);
      if (!data || !data.ok) return;

      // Update busy banner
      const busy = !!data.busy;
      const banner = $('busyBanner');
      if (busy) {
        const bName = (data.bot && data.bot.name) || 'Furana';
        $('busyText').textContent = data.bot && data.bot.waitingForTeammates
          ? `${bName} delegando para a equipe…`
          : data.lastActivity
            ? `${bName}: ${data.lastActivity}`
            : `${bName} processando…`;
        banner.classList.remove('hidden');
      } else {
        banner.classList.add('hidden');
      }

      // Sync agent header title & busy pill
      if (data.bot) {
        const ag = agents.find((a) => a.id === data.bot.id);
        if (ag && ag.busy !== busy) {
          ag.busy = busy;
          renderAgentStrip();
        }
        $('hdrTitle').textContent = data.bot.name || conn.assistantName || 'Furana';
      }

      const msgs = Array.isArray(data.messages) ? data.messages : [];
      const sig = msgs.map((m) => `${m.id}:${m.text.length}`).join('|');
      if (forceRender || sig !== lastMsgSig) {
        lastMsgSig = sig;
        renderMessages(msgs);
      }
    } catch { /* silent */ }
  }

  function renderMessages(msgs) {
    const feed = $('chatFeed');
    const empty = $('emptyChat');
    if (!msgs.length) {
      feed.innerHTML = '';
      feed.appendChild(empty);
      empty.classList.remove('hidden');
      return;
    }
    const atBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 110;
    const html = msgs.map((m) => {
      const cls = m.role === 'user' ? 'user' : 'bot';
      const time = m.at ? new Date(m.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
      return `<div class="msg-row ${cls}">
        <div class="bubble ${cls}">${renderMarkdown(m.text)}</div>
        ${time ? `<div class="msg-time">${time}</div>` : ''}
      </div>`;
    }).join('');
    feed.innerHTML = html;
    if (atBottom) feed.scrollTop = feed.scrollHeight;
  }

  function initChatUI() {
    $('agentStrip').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-bot]');
      if (!btn) return;
      selectedBotId = btn.dataset.bot;
      lastMsgSig = '';
      renderAgentStrip();
      pollMessages(true);
      haptic(8);
    });

    // Quick prompt chips
    $('chatFeed').addEventListener('click', (e) => {
      const chip = e.target.closest('[data-prompt]');
      if (chip) {
        $('chatInput').value = chip.dataset.prompt;
        sendMessage();
        return;
      }
      const copyBtn = e.target.closest('.copy-code-btn');
      if (copyBtn) {
        const pre = copyBtn.closest('pre');
        const code = pre ? pre.querySelector('code').textContent : '';
        copyToClipboard(code);
        toast('Código copiado ✓');
      }
    });

    // Auto-grow textarea
    const inp = $('chatInput');
    inp.addEventListener('input', () => {
      inp.style.height = 'auto';
      inp.style.height = Math.min(120, inp.scrollHeight) + 'px';
    });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });
    $('btnSend').addEventListener('click', sendMessage);

    // File attachments
    $('btnAttach').addEventListener('click', () => $('fileInput').click());
    $('fileInput').addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      for (const f of files) {
        await uploadAttachment(f);
      }
    });
    $('attachPreview').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-rm-att]');
      if (!btn) return;
      pendingAttachments.splice(Number(btn.dataset.rmAtt), 1);
      renderAttachments();
    });

    // Voice recording
    $('btnMic').addEventListener('click', startVoiceRecording);
    $('btnVoiceCancel').addEventListener('click', () => stopVoiceRecording(false));
    $('btnVoiceSend').addEventListener('click', () => stopVoiceRecording(true));

    // PC File Browser modal
    $('btnOpenFiles').addEventListener('click', () => openFilesModal('mobile'));
    $('btnCloseFiles').addEventListener('click', () => $('filesModal').classList.add('hidden'));
    $('filesTabs').addEventListener('click', (e) => {
      const b = e.target.closest('[data-fdir]');
      if (!b) return;
      qsa('#filesTabs [data-fdir]').forEach((x) => x.classList.toggle('active', x === b));
      loadPcFiles(b.dataset.fdir);
    });
  }

  async function uploadAttachment(file) {
    toast(`Enviando "${file.name}" pro PC…`);
    try {
      const buf = await file.arrayBuffer();
      const res = await apiFetch(`/api/mobile/upload?name=${encodeURIComponent(file.name)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream', 'X-Filename': encodeURIComponent(file.name) },
        body: buf,
        timeoutMs: 60000,
      });
      const data = await res.json();
      if (data && data.ok) {
        pendingAttachments.push({ name: data.name, path: data.path, size: data.size });
        renderAttachments();
        toast(`"${data.name}" salvo no PC ✓`);
        haptic(12);
      } else {
        toast(data.error || 'Erro ao enviar arquivo.');
      }
    } catch (e) {
      toast('Falha no upload: ' + e.message);
    }
  }

  function renderAttachments() {
    const el = $('attachPreview');
    if (!pendingAttachments.length) {
      el.classList.add('hidden');
      el.innerHTML = '';
      return;
    }
    el.classList.remove('hidden');
    el.innerHTML = pendingAttachments.map((a, i) => `
      <span class="att-chip">📎 ${esc(a.name)} <button data-rm-att="${i}" type="button">✕</button></span>
    `).join('');
  }

  async function sendMessage() {
    const inp = $('chatInput');
    const text = inp.value.trim();
    if (!text && !pendingAttachments.length) return;
    const atts = pendingAttachments.slice();
    inp.value = '';
    inp.style.height = 'auto';
    pendingAttachments = [];
    renderAttachments();
    haptic(10);

    // Optimistic local bubble
    const feed = $('chatFeed');
    const empty = $('emptyChat');
    if (empty) empty.classList.add('hidden');
    const optDiv = document.createElement('div');
    optDiv.className = 'msg-row user';
    optDiv.innerHTML = `<div class="bubble user">${renderMarkdown(text || `📎 ${atts.map((a) => a.name).join(', ')}`)}</div><div class="msg-time">enviando…</div>`;
    feed.appendChild(optDiv);
    feed.scrollTop = feed.scrollHeight;

    try {
      const data = await apiJson('/api/mobile/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, botId: selectedBotId, attachments: atts }),
        timeoutMs: 25000,
      });
      if (!data.ok) {
        toast(data.error || 'Erro ao enviar mensagem.');
        return;
      }
      if (data.queued) {
        $('busyText').textContent = `${data.botName || 'Furana'} pensando…`;
        $('busyBanner').classList.remove('hidden');
        setTimeout(() => pollMessages(true), 600);
      } else if (data.reply) {
        const botDiv = document.createElement('div');
        botDiv.className = 'msg-row bot';
        botDiv.innerHTML = `<div class="bubble bot">${renderMarkdown(data.reply)}</div>`;
        feed.appendChild(botDiv);
        feed.scrollTop = feed.scrollHeight;
      }
    } catch (e) {
      toast('Falha ao enviar: ' + e.message);
    }
  }

  /* Voice Messages -> Groq Whisper API on PC */
  async function startVoiceRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      voiceChunks = [];
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm';
      mediaRecorder = new MediaRecorder(stream, { mimeType: mime });
      mediaRecorder.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) voiceChunks.push(ev.data); };
      mediaRecorder.start();
      voiceStartAt = Date.now();
      $('composerBar').classList.add('hidden');
      $('voiceBar').classList.remove('hidden');
      $('voiceTimer').textContent = '00:00';
      voiceTickTimer = setInterval(() => {
        const sec = Math.floor((Date.now() - voiceStartAt) / 1000);
        $('voiceTimer').textContent = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
      }, 250);
      haptic(15);
    } catch {
      toast('Permita acesso ao microfone para gravar áudio.');
    }
  }

  async function stopVoiceRecording(shouldSend) {
    clearInterval(voiceTickTimer);
    $('voiceBar').classList.add('hidden');
    $('composerBar').classList.remove('hidden');
    if (!mediaRecorder) return;
    const rec = mediaRecorder;
    mediaRecorder = null;

    await new Promise((resolve) => {
      rec.onstop = resolve;
      try { rec.stop(); } catch { resolve(); }
      try { rec.stream.getTracks().forEach((t) => t.stop()); } catch { /* */ }
    });

    if (!shouldSend || !voiceChunks.length) return;
    const blob = new Blob(voiceChunks, { type: rec.mimeType || 'audio/webm' });
    toast('Transcrevendo com Groq Whisper… 🎙️');
    try {
      const buf = await blob.arrayBuffer();
      const res = await apiFetch(`/api/mobile/voice?botId=${encodeURIComponent(selectedBotId)}&autoSend=1`, {
        method: 'POST',
        headers: { 'Content-Type': blob.type || 'audio/webm' },
        body: buf,
        timeoutMs: 30000,
      });
      const data = await res.json();
      if (data && data.ok) {
        toast(`🎙️ "${data.text.slice(0, 60)}"`);
        setTimeout(() => pollMessages(true), 500);
      } else {
        toast(data.error || 'Não entendi o áudio.');
      }
    } catch (e) {
      toast('Erro ao enviar voz: ' + e.message);
    }
  }

  /* PC File Browser Modal */
  async function openFilesModal(dir) {
    $('filesModal').classList.remove('hidden');
    await loadPcFiles(dir);
  }

  async function loadPcFiles(dir) {
    const list = $('filesList');
    list.innerHTML = '<div class="muted small center" style="padding:20px">Carregando arquivos do PC…</div>';
    try {
      const data = await apiJson(`/api/mobile/files?dir=${encodeURIComponent(dir)}`);
      if (!data || !data.ok) {
        list.innerHTML = `<div class="muted small center">${esc((data && data.error) || 'Erro ao listar arquivos')}</div>`;
        return;
      }
      $('filesPath').textContent = data.dir || '';
      if (!data.entries || !data.entries.length) {
        list.innerHTML = '<div class="muted small center" style="padding:24px">Pasta vazia.</div>';
        return;
      }
      list.innerHTML = data.entries.map((it) => `
        <div class="file-row">
          <div class="file-info">
            <div class="file-name">${it.isDir ? '📁' : '📄'} ${esc(it.name)}</div>
            <div class="file-meta">${it.isDir ? 'Pasta' : formatBytes(it.size)}</div>
          </div>
          ${it.isDir
            ? `<button class="pill-btn" data-open-dir="${esc(it.path)}" type="button">Abrir</button>`
            : `<button class="btn-primary sm" data-dl-path="${esc(it.path)}" data-dl-name="${esc(it.name)}" type="button">⬇ Baixar</button>`}
        </div>
      `).join('');
      list.onclick = (e) => {
        const od = e.target.closest('[data-open-dir]');
        if (od) { loadPcFiles(od.dataset.openDir); return; }
        const dl = e.target.closest('[data-dl-path]');
        if (dl) downloadFromPc(dl.dataset.dlPath, dl.dataset.dlName);
      };
    } catch (e) {
      list.innerHTML = `<div class="muted small center">Erro: ${esc(e.message)}</div>`;
    }
  }

  async function downloadFromPc(filePath, fileName) {
    const base = await resolveBestRoute(false);
    const url = `${base}/api/mobile/download?path=${encodeURIComponent(filePath)}&token=${encodeURIComponent(conn.token)}`;
    if (Android && Android.downloadFile) {
      try {
        Android.downloadFile(url, fileName || 'arquivo', conn.token || '');
        toast(`Baixando "${fileName}" em Downloads ✓`);
        return;
      } catch { /* fallback */ }
    }
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName || 'arquivo';
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast(`Download iniciado: ${fileName}`);
  }

  /* ==================== 6. MEU PC (REMOTE DESKTOP) ==================== */
  let screenRunning = false;
  let screenAbort = null;
  let screenNatW = 1920;
  let screenNatH = 1080;
  let pcMode = 'touch'; // touch | trackpad
  let pcScale = 1;
  let pcPanX = 0;
  let pcPanY = 0;
  let pcFullscreen = false;
  let pcLandscape = false;
  let pcKbOpen = false;
  let activeMods = new Set();
  let curNormX = 0.5;
  let curNormY = 0.5;
  let pcStatusTimer = null;

  function startScreenStream() {
    if (screenRunning || !conn.token) return;
    screenRunning = true;
    $('pcOverlayMsg').classList.remove('hidden');
    $('pcOverlayMsg').textContent = 'Conectando à tela do PC…';
    streamLoop();
    if (!pcStatusTimer) {
      pcStatusTimer = setInterval(() => {
        if (currentTab === 'pc' && !document.hidden) loadPcStatus();
      }, 4000);
    }
  }

  function stopScreenStream() {
    screenRunning = false;
    if (screenAbort) { try { screenAbort.abort(); } catch { /* */ } screenAbort = null; }
    if (pcStatusTimer) { clearInterval(pcStatusTimer); pcStatusTimer = null; }
  }

  async function streamLoop() {
    let lastObjUrl = '';
    while (screenRunning) {
      if (document.hidden || currentTab !== 'pc') {
        await sleep(350);
        continue;
      }
      const t0 = performance.now();
      try {
        const base = await resolveBestRoute(false);
        if (!base) { await sleep(800); continue; }
        const q = activeRoute === 'lan' ? 68 : 48;
        const w = activeRoute === 'lan' ? 1280 : 960;
        screenAbort = new AbortController();
        const timer = setTimeout(() => screenAbort && screenAbort.abort(), 7000);
        const res = await fetch(`${base}/api/mobile/screen?q=${q}&w=${w}&t=${Date.now()}`, {
          headers: { 'X-Furana-Mobile-Token': conn.token },
          signal: screenAbort.signal,
          cache: 'no-store',
        });
        clearTimeout(timer);
        if (res.status === 401) { handleSessionRevoked(); break; }
        if (res.ok) {
          const sw = Number(res.headers.get('X-Screen-Width')) || 0;
          const sh = Number(res.headers.get('X-Screen-Height')) || 0;
          if (sw > 0 && sh > 0) { screenNatW = sw; screenNatH = sh; }
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const img = $('pcScreenImg');
          img.onload = () => {
            if (lastObjUrl) URL.revokeObjectURL(lastObjUrl);
            lastObjUrl = url;
          };
          img.src = url;
          $('pcOverlayMsg').classList.add('hidden');
          const dt = Math.round(performance.now() - t0);
          $('pcTelemetry').textContent = `${dt} ms`;
        }
      } catch {
        $('pcTelemetry').textContent = 'reconect…';
        await sleep(500);
      }
      await sleep(activeRoute === 'lan' ? 85 : 180);
    }
  }

  function applyPcTransform() {
    pcScale = Math.max(1, Math.min(5, pcScale));
    if (pcScale <= 1.02) { pcScale = 1; pcPanX = 0; pcPanY = 0; }
    const vp = $('pcViewport');
    const maxX = ((pcScale - 1) * vp.clientWidth) / 2;
    const maxY = ((pcScale - 1) * vp.clientHeight) / 2;
    pcPanX = Math.max(-maxX, Math.min(maxX, pcPanX));
    pcPanY = Math.max(-maxY, Math.min(maxY, pcPanY));
    $('pcStage').style.transform = `translate3d(${pcPanX}px, ${pcPanY}px, 0) scale(${pcScale})`;
    const label = `${pcScale.toFixed(1)}×`;
    $('btnPcZoomReset').textContent = `🔍 ${label}`;
    $('fsBtnZoom').textContent = label;
  }

  function clientPointToScreenNorm(clientX, clientY) {
    const img = $('pcScreenImg');
    const rect = img.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const nx = (clientX - rect.left) / rect.width;
    const ny = (clientY - rect.top) / rect.height;
    if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return null;
    return { nx, ny };
  }

  function showTapRipple(nx, ny) {
    const img = $('pcScreenImg');
    const stage = $('pcStage');
    const ir = img.getBoundingClientRect();
    const sr = stage.getBoundingClientRect();
    const px = ((ir.left - sr.left) + nx * ir.width) / pcScale;
    const py = ((ir.top - sr.top) + ny * ir.height) / pcScale;
    const rip = $('pcRipple');
    rip.classList.add('hidden');
    rip.style.left = `${px}px`;
    rip.style.top = `${py}px`;
    void rip.offsetWidth;
    rip.classList.remove('hidden');
  }

  function updateVirtualCursorVisual() {
    const cur = $('pcCursor');
    if (pcMode !== 'trackpad') { cur.classList.add('hidden'); return; }
    const img = $('pcScreenImg');
    const stage = $('pcStage');
    const ir = img.getBoundingClientRect();
    const sr = stage.getBoundingClientRect();
    if (!ir.width) return;
    cur.style.left = `${((ir.left - sr.left) + curNormX * ir.width) / pcScale}px`;
    cur.style.top = `${((ir.top - sr.top) + curNormY * ir.height) / pcScale}px`;
    cur.classList.remove('hidden');
  }

  async function sendPcInput(payload) {
    try {
      await apiJson('/api/mobile/pc/input', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        timeoutMs: 6000,
      });
    } catch { /* silent */ }
  }

  function setPcMode(mode) {
    pcMode = mode;
    const txt = mode === 'touch' ? '👆 Toque' : '🖱️ Trackpad';
    $('btnPcMode').textContent = txt;
    $('fsBtnMode').textContent = txt;
    $('trackpadBar').classList.toggle('hidden', mode !== 'trackpad');
    updateVirtualCursorVisual();
    haptic(10);
  }

  function setPcFullscreen(on, landscape = pcLandscape) {
    pcFullscreen = on;
    pcLandscape = on ? landscape : false;
    document.body.classList.toggle('pc-fullscreen', on);
    const hud = $('fsHud');
    if (hud) hud.classList.toggle('hidden', !on);
    if (Android && Android.setFullscreen) {
      try { Android.setFullscreen(on, pcLandscape); } catch { /* */ }
    } else if (on && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else if (!on && document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    setTimeout(applyPcTransform, 180);
  }

  function togglePcKb(force) {
    pcKbOpen = typeof force === 'boolean' ? force : !pcKbOpen;
    $('pcKbDrawer').classList.toggle('hidden', !pcKbOpen);
    if (pcKbOpen) {
      setTimeout(() => $('pcKbInput').focus(), 60);
    } else {
      $('pcKbInput').blur();
    }
  }

  function initPcRemoteUI() {
    // Mode, Zoom, Keyboard, Rotate, Fullscreen
    const toggleMode = () => setPcMode(pcMode === 'touch' ? 'trackpad' : 'touch');
    const resetZoom = () => { pcScale = 1; pcPanX = 0; pcPanY = 0; applyPcTransform(); haptic(8); };
    const toggleRotate = () => {
      pcLandscape = !pcLandscape;
      if (!pcFullscreen) setPcFullscreen(true, pcLandscape);
      else setPcFullscreen(true, pcLandscape);
      toast(pcLandscape ? 'Modo Paisagem 🔄' : 'Modo Retrato 📱');
    };

    $('btnPcMode').addEventListener('click', toggleMode);
    $('fsBtnMode').addEventListener('click', toggleMode);
    $('btnPcZoomReset').addEventListener('click', resetZoom);
    $('fsBtnZoom').addEventListener('click', resetZoom);
    $('btnPcKb').addEventListener('click', () => togglePcKb());
    $('fsBtnKb').addEventListener('click', () => togglePcKb());
    $('btnPcRotate').addEventListener('click', toggleRotate);
    $('fsBtnRotate').addEventListener('click', toggleRotate);
    $('btnPcFullscreen').addEventListener('click', () => setPcFullscreen(!pcFullscreen, pcLandscape));
    $('fsBtnExit').addEventListener('click', () => setPcFullscreen(false));

    // Trackpad dedicated buttons
    $('tpLeft').addEventListener('click', () => { sendPcInput({ action: 'click', nx: curNormX, ny: curNormY, button: 'left' }); haptic(10); });
    $('tpRight').addEventListener('click', () => { sendPcInput({ action: 'click', nx: curNormX, ny: curNormY, button: 'right' }); haptic(15); });
    $('tpScrollUp').addEventListener('click', () => sendPcInput({ action: 'scroll', delta: 4 }));
    $('tpScrollDown').addEventListener('click', () => sendPcInput({ action: 'scroll', delta: -4 }));

    // Touch Gestures on Remote Viewport (Pinch-Zoom + 2-Finger Pan + Direct Touch / Trackpad)
    const vp = $('pcViewport');
    let pinchStartDist = 0, pinchStartScale = 1;
    let panLastMidX = 0, panLastMidY = 0;
    let singleStartX = 0, singleStartY = 0, singleLastX = 0, singleLastY = 0, singleMoved = false;
    let longPressTimer = null, longPressFired = false;
    let lastTapAt = 0, lastTapX = 0, lastTapY = 0;
    let tpMovePending = null, tpAccumX = 0, tpAccumY = 0;

    vp.addEventListener('touchstart', (e) => {
      if (e.target.closest('#fsHud')) return;
      clearTimeout(longPressTimer);
      longPressFired = false;
      if (e.touches.length === 2) {
        const [a, b] = e.touches;
        pinchStartDist = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
        pinchStartScale = pcScale;
        panLastMidX = (a.clientX + b.clientX) / 2;
        panLastMidY = (a.clientY + b.clientY) / 2;
        return;
      }
      if (e.touches.length === 1) {
        const t = e.touches[0];
        singleStartX = singleLastX = t.clientX;
        singleStartY = singleLastY = t.clientY;
        singleMoved = false;

        if (pcMode === 'touch') {
          longPressTimer = setTimeout(() => {
            if (!singleMoved) {
              longPressFired = true;
              const pt = clientPointToScreenNorm(t.clientX, t.clientY);
              if (pt) {
                showTapRipple(pt.nx, pt.ny);
                haptic(25);
                sendPcInput({ action: 'click', nx: pt.nx, ny: pt.ny, button: 'right' });
                toast('Clique direito', 900);
              }
            }
          }, 480);
        }
      }
    }, { passive: true });

    vp.addEventListener('touchmove', (e) => {
      if (e.target.closest('#fsHud')) return;
      if (e.touches.length === 2) {
        e.preventDefault();
        clearTimeout(longPressTimer);
        const [a, b] = e.touches;
        const dist = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
        if (pinchStartDist > 10) {
          pcScale = pinchStartScale * (dist / pinchStartDist);
        }
        const midX = (a.clientX + b.clientX) / 2;
        const midY = (a.clientY + b.clientY) / 2;
        pcPanX += midX - panLastMidX;
        pcPanY += midY - panLastMidY;
        panLastMidX = midX;
        panLastMidY = midY;
        applyPcTransform();
        return;
      }
      if (e.touches.length === 1) {
        const t = e.touches[0];
        const dx = t.clientX - singleLastX;
        const dy = t.clientY - singleLastY;
        const total = Math.hypot(t.clientX - singleStartX, t.clientY - singleStartY);
        if (total > 8) {
          singleMoved = true;
          clearTimeout(longPressTimer);
        }
        if (pcMode === 'trackpad') {
          e.preventDefault();
          const gain = 2.0;
          curNormX = Math.max(0, Math.min(1, curNormX + (dx * gain) / Math.max(300, vp.clientWidth)));
          curNormY = Math.max(0, Math.min(1, curNormY + (dy * gain) / Math.max(200, vp.clientHeight)));
          updateVirtualCursorVisual();
          tpAccumX += Math.round(dx * gain);
          tpAccumY += Math.round(dy * gain);
          if (!tpMovePending) {
            tpMovePending = setTimeout(() => {
              const mx = tpAccumX, my = tpAccumY;
              tpAccumX = 0; tpAccumY = 0; tpMovePending = null;
              if (mx || my) sendPcInput({ action: 'move', nx: curNormX, ny: curNormY });
            }, 55);
          }
        } else if (pcScale > 1.05 && singleMoved) {
          // 1-finger pan when zoomed in
          e.preventDefault();
          pcPanX += dx;
          pcPanY += dy;
          applyPcTransform();
        }
        singleLastX = t.clientX;
        singleLastY = t.clientY;
      }
    }, { passive: false });

    vp.addEventListener('touchend', (e) => {
      if (e.target.closest('#fsHud')) return;
      clearTimeout(longPressTimer);
      if (e.touches.length > 0 || longPressFired) return;
      if (!singleMoved) {
        const now = Date.now();
        const isDouble = now - lastTapAt < 310 && Math.hypot(singleStartX - lastTapX, singleStartY - lastTapY) < 36;
        lastTapAt = now;
        lastTapX = singleStartX;
        lastTapY = singleStartY;

        if (pcMode === 'trackpad') {
          haptic(8);
          sendPcInput({ action: isDouble ? 'double_click' : 'click', nx: curNormX, ny: curNormY, button: 'left' });
          return;
        }
        const pt = clientPointToScreenNorm(singleStartX, singleStartY);
        if (pt) {
          curNormX = pt.nx;
          curNormY = pt.ny;
          showTapRipple(pt.nx, pt.ny);
          haptic(8);
          sendPcInput({ action: isDouble ? 'double_click' : 'click', nx: pt.nx, ny: pt.ny, button: 'left' });
        }
      }
    });

    // Desktop mouse click support when previewing in browser
    vp.addEventListener('click', (e) => {
      if (e.target.closest('#fsHud') || 'ontouchstart' in window) return;
      const pt = clientPointToScreenNorm(e.clientX, e.clientY);
      if (pt) {
        showTapRipple(pt.nx, pt.ny);
        sendPcInput({ action: 'click', nx: pt.nx, ny: pt.ny, button: 'left' });
      }
    });

    // Keyboard Input & Special Keys
    const sendKbText = () => {
      const inp = $('pcKbInput');
      const text = inp.value;
      if (!text) return;
      inp.value = '';
      if (activeMods.size && text.length === 1) {
        const combo = [...activeMods, text.toLowerCase()].join('+');
        activeMods.clear();
        qsa('.keycap.mod').forEach((k) => k.classList.remove('active'));
        sendPcInput({ action: 'key', key: combo });
        toast(`Atalho: ${combo.toUpperCase()}`, 800);
        return;
      }
      sendPcInput({ action: 'type', text });
      haptic(8);
    };
    $('btnPcKbSend').addEventListener('click', sendKbText);
    $('pcKbInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if ($('pcKbInput').value) sendKbText();
        else sendPcInput({ action: 'key', key: 'enter' });
      } else if (e.key === 'Backspace' && !$('pcKbInput').value) {
        sendPcInput({ action: 'key', key: 'backspace' });
      }
    });
    $('btnPcKbEnter').addEventListener('click', () => { sendPcInput({ action: 'key', key: 'enter' }); haptic(8); });

    $('specialKeys').addEventListener('click', (e) => {
      const btn = e.target.closest('.keycap');
      if (!btn) return;
      haptic(8);
      if (btn.dataset.mod) {
        const m = btn.dataset.mod;
        if (activeMods.has(m)) activeMods.delete(m);
        else activeMods.add(m);
        btn.classList.toggle('active', activeMods.has(m));
        return;
      }
      let key = btn.dataset.key;
      if (activeMods.size && !key.includes('+')) {
        key = [...activeMods, key].join('+');
        activeMods.clear();
        qsa('.keycap.mod').forEach((k) => k.classList.remove('active'));
      }
      sendPcInput({ action: 'key', key });
    });

    // Quick PC Deck Actions
    qsa('[data-media]').forEach((b) => {
      b.addEventListener('click', () => {
        apiJson('/api/mobile/pc/action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'media', cmd: b.dataset.media }),
        }).catch(() => {});
        haptic(8);
      });
    });

    let volDebounce = null;
    $('rngPcVol').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      $('lblPcVol').textContent = `${v}%`;
      clearTimeout(volDebounce);
      volDebounce = setTimeout(() => {
        apiJson('/api/mobile/pc/action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'volume', value: v }),
        }).catch(() => {});
      }, 120);
    });
    $('btnPcMute').addEventListener('click', () => {
      apiJson('/api/mobile/pc/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'volume', mute: true }),
      }).catch(() => {});
      haptic(10);
      toast('Mudo alternado 🔇');
    });

    $('btnPcAppsRefresh').addEventListener('click', () => { loadPcApps(); toast('Apps atualizados ✓'); });
    $('btnPcShotHd').addEventListener('click', async () => {
      toast('Capturando Print HD do PC…');
      try {
        const r = await apiJson('/api/mobile/pc/action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'screenshot_hd' }),
        });
        if (r && r.ok && r.path) downloadFromPc(r.path, r.name || 'print-pc.png');
        else toast('Erro ao capturar print HD.');
      } catch { toast('Falha ao capturar print HD.'); }
    });

    let lockConfirm = false;
    $('btnPcLock').addEventListener('click', async () => {
      if (!lockConfirm) {
        lockConfirm = true;
        $('btnPcLock').textContent = '🔒 Confirmar bloqueio?';
        setTimeout(() => { lockConfirm = false; $('btnPcLock').textContent = '🔒 Bloquear PC'; }, 3500);
        return;
      }
      lockConfirm = false;
      $('btnPcLock').textContent = '🔒 Bloquear PC';
      await apiJson('/api/mobile/pc/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'lock' }),
      }).catch(() => {});
      toast('PC bloqueado 🔒');
    });
  }

  async function loadPcStatus() {
    if (!conn.token) return;
    try {
      const s = await apiJson('/api/mobile/pc/status');
      if (!s || !s.ok) return;
      if (typeof s.cpuPct === 'number') $('statCpu').textContent = `${s.cpuPct}%`;
      if (typeof s.ramPct === 'number') $('statRam').textContent = `${s.ramPct}%`;
      if (typeof s.volume === 'number' && s.volume >= 0) {
        $('rngPcVol').value = s.volume;
        $('lblPcVol').textContent = `${s.volume}%`;
      }
    } catch { /* */ }
  }

  async function loadPcApps() {
    if (!conn.token) return;
    try {
      const r = await apiJson('/api/mobile/pc/apps');
      const apps = (r && r.apps) || [];
      $('appsCount').textContent = String(apps.length);
      const box = $('pcAppsList');
      if (!apps.length) {
        box.innerHTML = '<span class="muted small">Nenhum app de janela detectado agora.</span>';
        return;
      }
      box.innerHTML = apps.slice(0, 20).map((a) => `
        <button class="app-chip" data-focus-app="${esc(a.name)}" type="button" title="${esc(a.title || a.name)}">
          ${a.kind === 'appimage' ? '📦 ' : ''}${esc(a.name)}
        </button>
      `).join('');
      box.onclick = async (e) => {
        const b = e.target.closest('[data-focus-app]');
        if (!b) return;
        haptic(10);
        const appName = b.dataset.focusApp;
        toast(`Focando ${appName}…`);
        await apiJson('/api/mobile/pc/action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'focus_app', app: appName }),
        }).catch(() => {});
      };
    } catch { /* */ }
  }

  /* ==================== 7. HELPERS & ANDROID BACK ==================== */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function renderMarkdown(raw) {
    let text = String(raw || '');
    const blocks = [];
    text = text.replace(/```(\w*)\n?([\s\S]*?)```/g, (_m, _lang, code) => {
      const idx = blocks.length;
      blocks.push(`<pre><button class="copy-code-btn" type="button">Copiar</button><code>${esc(code.trimEnd())}</code></pre>`);
      return `@@CODEBLOCK_${idx}@@`;
    });
    text = esc(text)
      .replace(/`([^`\n]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .replace(/\*([^*\n]+)\*/g, '<i>$1</i>')
      .replace(/(https?:\/\/[^\s<>"')]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>')
      .replace(/\n/g, '<br>');
    text = text.replace(/@@CODEBLOCK_(\d+)@@/g, (_m, i) => blocks[Number(i)] || '');
    return text;
  }

  function formatBytes(b) {
    const n = Number(b) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  }

  function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

  function haptic(ms = 10) {
    if (Android && Android.vibrate) { try { Android.vibrate(ms); return; } catch { /* */ } }
    if (navigator.vibrate) { try { navigator.vibrate(ms); } catch { /* */ } }
  }

  function copyToClipboard(txt) {
    if (Android && Android.copyText) { try { Android.copyText(String(txt || '')); return; } catch { /* */ } }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(String(txt || '')).catch(() => {});
    }
  }

  let toastTimer = null;
  function toast(msg, dur = 2400) {
    const el = $('toast');
    el.textContent = String(msg || '');
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), dur);
  }

  function stopAllLoops() {
    stopChatPoll();
    stopScreenStream();
  }

  // Android Hardware Back Button hook called from MainActivity.java
  window.__furanaBack = function () {
    if (pcFullscreen) { setPcFullscreen(false); return true; }
    if (!$('qrModal').classList.contains('hidden')) { closeQrScanner(); return true; }
    if (!$('filesModal').classList.contains('hidden')) { $('filesModal').classList.add('hidden'); return true; }
    if (pcKbOpen) { togglePcKb(false); return true; }
    if (!conn.token && !$('appShell').classList.contains('hidden')) { showGate(); return true; }
    if (currentTab !== 'chat') { switchTab('chat'); return true; }
    return false; // allow Android to minimize/exit
  };

  /* ==================== 8. BOOTSTRAP ==================== */
  function boot() {
    initStudioUI();
    applyTheme(false);
    startBgCanvas();
    initGateUI();
    initNavUI();
    initChatUI();
    initPcRemoteUI();

    if (conn.token && (conn.lanUrl || conn.remoteUrl)) {
      enterApp();
    } else {
      showGate();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
