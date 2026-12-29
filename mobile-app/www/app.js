/* ==========================================================================
   FURANA MOBILE — OpenMausBot / Muse AI Modern Controller
   - Clean Light (Daylight) & Dark (Midnight) Theme Toggle ONLY
   - Verification Gate (6-digit OTP + Camera QR Scanner via jsQR)
   - LAN <-> Cloudflare Remote Tunnel Auto-Failover
   - Multi-Agent OpenMausBot Chat + Voice (Groq Whisper) + PC File Transfer
   - "Meu PC" Remote Desktop (Touch / Trackpad, Pinch Zoom 1x-5x, Keyboard, Fullscreen)
   ========================================================================== */
'use strict';

(function () {
  const $ = (id) => document.getElementById(id);
  const qs = (sel, root = document) => root.querySelector(sel);
  const qsa = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const Android = window.FuranaAndroid || null;
  const STORE_CONN = 'furana_mobile_conn_v1';
  const STORE_MODE = 'furana_mobile_mode_v2';

  /* ==================== 1. LIGHT / DARK THEME ONLY ==================== */
  let themeMode = loadThemeMode();

  function loadThemeMode() {
    try {
      const saved = localStorage.getItem(STORE_MODE);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch { /* ignore */ }
    return 'dark';
  }

  function applyThemeMode(mode, save = true) {
    themeMode = mode === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = themeMode;

    // Sync Sun/Moon icons on gate + header toggle buttons
    const isLight = themeMode === 'light';
    qsa('.theme-icon-sun').forEach((el) => el.classList.toggle('hidden', isLight));
    qsa('.theme-icon-moon').forEach((el) => el.classList.toggle('hidden', !isLight));
    qsa('[data-mode-pick]').forEach((b) => b.classList.toggle('active', b.dataset.modePick === themeMode));

    const meta = qs('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', isLight ? '#ffffff' : '#141414');
    if (Android && Android.setStatusBarLight) {
      try { Android.setStatusBarLight(isLight); } catch { /* */ }
    }
    if (save) {
      try { localStorage.setItem(STORE_MODE, themeMode); } catch { /* */ }
    }
  }

  function initThemeControls() {
    const toggle = () => {
      applyThemeMode(themeMode === 'dark' ? 'light' : 'dark', true);
      haptic(8);
    };
    $('btnGateThemeToggle').addEventListener('click', toggle);
    $('btnHeaderThemeToggle').addEventListener('click', toggle);
    $('segMode').addEventListener('click', (e) => {
      const b = e.target.closest('[data-mode-pick]');
      if (!b) return;
      applyThemeMode(b.dataset.modePick, true);
      haptic(8);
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
        return await fetch(`${b}${endpoint}`, { ...opts, headers, signal: ctrl.signal });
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
    else txt.textContent = 'Offline · reconectando';

    $('infoPc').textContent = conn.pcName || 'PC Furana';
    $('infoRoute').textContent = activeRoute === 'lan' ? 'Wi-Fi Local (LAN)' : activeRoute === 'remote' ? 'Cloudflare Tunnel' : 'Desconectado';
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

    if (/^https?:/i.test(location.protocol) && !conn.lanUrl) {
      $('inpHostUrl').value = location.origin;
    } else if (conn.lanUrl || conn.remoteUrl) {
      $('inpHostUrl').value = conn.lanUrl || conn.remoteUrl;
      $('inpRemoteUrl').value = conn.remoteUrl || '';
    }

    $('btnPair').addEventListener('click', doPair);
    $('btnScanQr').addEventListener('click', openQrScanner);
    $('btnCloseQr').addEventListener('click', closeQrScanner);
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
    $('btnPairTxt').textContent = 'Verificando…';

    const targets = [hostUrl, remoteUrl].filter(Boolean);
    let lastErr = 'Não consegui alcançar o PC. Confira se o App Mobile está ativo no PC.';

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
        } catch { /* next target */ }
      }
      errEl.textContent = lastErr;
      errEl.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      $('btnPairTxt').textContent = 'Conectar';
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
    } catch {
      $('qrStatus').textContent = 'Sem acesso à câmera. Permita a câmera ou digite o código manualmente.';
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
        toast('QR lido! Conectando…');
        haptic(20);
        setTimeout(doPair, 250);
        return;
      }
    } catch { /* plain URL */ }
    if (/^https?:\/\//i.test(raw)) {
      $('inpHostUrl').value = raw;
      toast('Endereço preenchido via QR. Digite o código de 6 dígitos.');
    } else {
      toast('QR Code não reconhecido.');
    }
  }

  /* ==================== 4. NAVIGATION & SHELL ==================== */
  let currentTab = 'chat';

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
        if (!conn.token) { showGate(); return; }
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
        toast('PC atualizado ✓');
      } else {
        await testConnection();
      }
    });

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
    } catch {
      toast('Não foi possível conectar agora.');
    }
  }

  /* ==================== 5. MULTI-AGENT CHAT + VOICE + FILES ==================== */
  let agents = [];
  let selectedBotId = '';
  let lastMsgSig = '';
  let pendingAttachments = [];
  let chatPollTimer = null;
  let mediaRecorder = null;
  let voiceChunks = [];
  let voiceStartAt = 0;
  let voiceTickTimer = null;

  const AGENT_COLORS = {
    purple: '#8057c8', blue: '#2573e4', red: '#d63f47', green: '#00884e',
    amber: '#b65f15', orange: '#b65f15', pink: '#d3397d', teal: '#018577',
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
      strip.innerHTML = `<button class="agent-pill active" type="button"><span class="agent-dot" style="background:#38d591"></span><span>${esc(conn.assistantName || 'Furana')}</span></button>`;
      return;
    }
    strip.innerHTML = agents.map((a) => {
      const active = a.id === selectedBotId ? 'active' : '';
      const dotCol = AGENT_COLORS[a.color] || '#1084fe';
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

  function activeBotName() {
    const a = agents.find((x) => x.id === selectedBotId);
    return (a && a.name) || conn.assistantName || 'Furana';
  }

  async function pollMessages(forceRender) {
    if (!conn.token) return;
    try {
      const q = selectedBotId ? `?botId=${encodeURIComponent(selectedBotId)}&limit=60` : '?limit=60';
      const data = await apiJson(`/api/mobile/messages${q}`);
      if (!data || !data.ok) return;

      const busy = !!data.busy;
      const banner = $('busyBanner');
      if (busy) {
        const bName = (data.bot && data.bot.name) || 'Furana';
        $('busyText').textContent = data.bot && data.bot.waitingForTeammates
          ? `${bName} delegando para a equipe…`
          : data.lastActivity
            ? `${bName}: ${data.lastActivity}`
            : `${bName} respondendo…`;
        banner.classList.remove('hidden');
      } else {
        banner.classList.add('hidden');
      }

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
    const bName = activeBotName();
    const html = msgs.map((m) => {
      const cls = m.role === 'user' ? 'user' : 'bot';
      const time = m.at ? new Date(m.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
      const head = cls === 'bot' ? `<div class="bot-meta"><img src="furana-icon.png" alt="" /><span>${esc(bName)}</span></div>` : '';
      return `<div class="msg-row ${cls}">
        ${head}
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

    $('btnAttach').addEventListener('click', () => $('fileInput').click());
    $('fileInput').addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      for (const f of files) await uploadAttachment(f);
    });
    $('attachPreview').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-rm-att]');
      if (!btn) return;
      pendingAttachments.splice(Number(btn.dataset.rmAtt), 1);
      renderAttachments();
    });

    $('btnMic').addEventListener('click', startVoiceRecording);
    $('btnVoiceCancel').addEventListener('click', () => stopVoiceRecording(false));
    $('btnVoiceSend').addEventListener('click', () => stopVoiceRecording(true));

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
    toast(`Enviando "${file.name}"…`);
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
        $('busyText').textContent = `${data.botName || 'Furana'} respondendo…`;
        $('busyBanner').classList.remove('hidden');
        setTimeout(() => pollMessages(true), 600);
      } else if (data.reply) {
        const botDiv = document.createElement('div');
        botDiv.className = 'msg-row bot';
        botDiv.innerHTML = `<div class="bot-meta"><img src="furana-icon.png" alt="" /><span>${esc(activeBotName())}</span></div><div class="bubble bot">${renderMarkdown(data.reply)}</div>`;
        feed.appendChild(botDiv);
        feed.scrollTop = feed.scrollHeight;
      }
    } catch (e) {
      toast('Falha ao enviar: ' + e.message);
    }
  }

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
    toast('Transcrevendo áudio…');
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
        toast(`"${data.text.slice(0, 60)}"`);
        setTimeout(() => pollMessages(true), 500);
      } else {
        toast(data.error || 'Não entendi o áudio.');
      }
    } catch (e) {
      toast('Erro ao enviar voz: ' + e.message);
    }
  }

  async function openFilesModal(dir) {
    $('filesModal').classList.remove('hidden');
    await loadPcFiles(dir);
  }

  async function loadPcFiles(dir) {
    const list = $('filesList');
    list.innerHTML = '<div class="muted small center" style="padding:20px">Carregando arquivos…</div>';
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
            : `<button class="btn-primary sm" data-dl-path="${esc(it.path)}" data-dl-name="${esc(it.name)}" type="button">Baixar</button>`}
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
        toast(`Baixando "${fileName}" ✓`);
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
  let pcMode = 'touch';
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
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const img = $('pcScreenImg');
          img.onload = () => {
            if (lastObjUrl) URL.revokeObjectURL(lastObjUrl);
            lastObjUrl = url;
          };
          img.src = url;
          $('pcOverlayMsg').classList.add('hidden');
          $('pcTelemetry').textContent = `${Math.round(performance.now() - t0)} ms`;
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
    $('btnPcZoomReset').textContent = label;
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
    const txt = mode === 'touch' ? 'Toque' : 'Trackpad';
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
    if (pcKbOpen) setTimeout(() => $('pcKbInput').focus(), 60);
    else $('pcKbInput').blur();
  }

  function initPcRemoteUI() {
    const toggleMode = () => setPcMode(pcMode === 'touch' ? 'trackpad' : 'touch');
    const resetZoom = () => { pcScale = 1; pcPanX = 0; pcPanY = 0; applyPcTransform(); haptic(8); };
    const toggleRotate = () => {
      pcLandscape = !pcLandscape;
      setPcFullscreen(true, pcLandscape);
      toast(pcLandscape ? 'Modo Paisagem' : 'Modo Retrato');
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

    $('tpLeft').addEventListener('click', () => { sendPcInput({ action: 'click', nx: curNormX, ny: curNormY, button: 'left' }); haptic(10); });
    $('tpRight').addEventListener('click', () => { sendPcInput({ action: 'click', nx: curNormX, ny: curNormY, button: 'right' }); haptic(15); });
    $('tpScrollUp').addEventListener('click', () => sendPcInput({ action: 'scroll', delta: 4 }));
    $('tpScrollDown').addEventListener('click', () => sendPcInput({ action: 'scroll', delta: -4 }));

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
        if (pinchStartDist > 10) pcScale = pinchStartScale * (dist / pinchStartDist);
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
        if (Math.hypot(t.clientX - singleStartX, t.clientY - singleStartY) > 8) {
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

    vp.addEventListener('click', (e) => {
      if (e.target.closest('#fsHud') || 'ontouchstart' in window) return;
      const pt = clientPointToScreenNorm(e.clientX, e.clientY);
      if (pt) {
        showTapRipple(pt.nx, pt.ny);
        sendPcInput({ action: 'click', nx: pt.nx, ny: pt.ny, button: 'left' });
      }
    });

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
      toast('Mudo alternado');
    });

    $('btnPcAppsRefresh').addEventListener('click', () => { loadPcApps(); toast('Apps atualizados ✓'); });
    $('btnPcShotHd').addEventListener('click', async () => {
      toast('Capturando Print HD…');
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
        $('btnPcLock').textContent = 'Confirmar bloqueio?';
        setTimeout(() => { lockConfirm = false; $('btnPcLock').textContent = 'Bloquear PC'; }, 3500);
        return;
      }
      lockConfirm = false;
      $('btnPcLock').textContent = 'Bloquear PC';
      await apiJson('/api/mobile/pc/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'lock' }),
      }).catch(() => {});
      toast('PC bloqueado');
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
        box.innerHTML = '<span class="muted small">Nenhum app aberto detectado.</span>';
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
  function toast(msg, dur = 2200) {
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

  window.__furanaBack = function () {
    if (pcFullscreen) { setPcFullscreen(false); return true; }
    if (!$('qrModal').classList.contains('hidden')) { closeQrScanner(); return true; }
    if (!$('filesModal').classList.contains('hidden')) { $('filesModal').classList.add('hidden'); return true; }
    if (pcKbOpen) { togglePcKb(false); return true; }
    if (currentTab !== 'chat') { switchTab('chat'); return true; }
    return false;
  };

  /* ==================== 8. BOOTSTRAP ==================== */
  function boot() {
    initThemeControls();
    applyThemeMode(themeMode, false);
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
