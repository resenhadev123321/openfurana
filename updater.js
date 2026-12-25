// Atualizador automático via GitHub Releases (resenhadev123321/openfurana) com suporte a Windows (.exe), Linux (.AppImage) e macOS (.dmg).
// Também aceita fallback via latest.json (raw GitHub) ou comparação direta de package.json quando ainda não há release binária publicada.
const { app, Notification, BrowserWindow, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

let pkg = {}; try { pkg = require('./package.json'); } catch { /* */ }
const GITHUB_REPO = (pkg.kobi && pkg.kobi.githubRepo) || 'resenhadev123321/openfurana';
const GITHUB_RELEASES_API = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
const GITHUB_RELEASES_LIST_API = `https://api.github.com/repos/${GITHUB_REPO}/releases?per_page=5`;
const GITHUB_RAW_LATEST = `https://raw.githubusercontent.com/${GITHUB_REPO}/main/latest.json`;
const GITHUB_RELEASES_PAGE = `https://github.com/${GITHUB_REPO}/releases`;
const FEED = (pkg.kobi && pkg.kobi.updateUrl) || GITHUB_RELEASES_API;

let st = {
  current: app.getVersion(),
  latest: null,
  available: false,
  checking: false,
  lastCheck: 0,
  error: '',
  downloading: false,
  pct: 0,
  feed: true,
  repo: GITHUB_REPO,
  source: 'github',
  history: (pkg.kobi && pkg.kobi.changelog) || [],
};

const emit = () => {
  for (const w of BrowserWindow.getAllWindows()) {
    if (!w.isDestroyed()) w.webContents.send('upd', st);
  }
};

const cleanVer = (v) => String(v || '').trim().replace(/^v/i, '').split('-')[0];
const newer = (a, b) => {
  const x = cleanVer(a).split('.').map((n) => Number(n) || 0);
  const y = cleanVer(b).split('.').map((n) => Number(n) || 0);
  for (let i = 0; i < 3; i++) {
    if ((x[i] || 0) > (y[i] || 0)) return true;
    if ((x[i] || 0) < (y[i] || 0)) return false;
  }
  return false;
};

let emailFn = () => '';
const netFetch = (u, o) => {
  try {
    const { net } = require('electron');
    if (net && net.fetch) return net.fetch(u, o);
  } catch { /* */ }
  return fetch(u, o);
};

function parseReleaseNotes(body) {
  const lines = String(body || '')
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*[-*•#]+\s*/, '').trim())
    .filter((l) => l && !/^https?:\/\//i.test(l));
  return lines.slice(0, 12);
}

function normalizeGitHubRelease(rel) {
  if (!rel || !rel.tag_name) return null;
  const ver = cleanVer(rel.tag_name);
  const assets = Array.isArray(rel.assets) ? rel.assets : [];
  const pick = (re) => {
    const hit = assets.find((a) => a && a.browser_download_url && re.test(String(a.name || '')));
    return hit ? hit.browser_download_url : '';
  };
  const winUrl = pick(/furana.*setup.*\.exe$/i) || pick(/\.exe$/i);
  const linuxUrl = pick(/furana.*\.appimage$/i) || pick(/\.appimage$/i);
  const macArmUrl = pick(/(arm64|aarch64).*\.dmg$/i) || pick(/\.dmg$/i);
  const macX64Url = pick(/(x64|x86_64|intel).*\.dmg$/i) || pick(/\.dmg$/i);
  return {
    version: ver,
    linuxVersion: linuxUrl ? ver : ver,
    macVersion: (macArmUrl || macX64Url) ? ver : '',
    date: String(rel.published_at || rel.created_at || '').slice(0, 10),
    url: winUrl,
    urlLinux: linuxUrl,
    urlMacArm64: macArmUrl,
    urlMacX64: macX64Url,
    page: rel.html_url || GITHUB_RELEASES_PAGE,
    notes: parseReleaseNotes(rel.body),
    source: 'github-release',
  };
}

async function fetchJson(url) {
  const r = await netFetch(url + (url.includes('?') ? '&' : '?') + 't=' + Date.now(), {
    signal: AbortSignal.timeout(14000),
    cache: 'no-store',
    headers: {
      'Accept': 'application/vnd.github+json',
      'User-Agent': `Furana/${st.current}`,
      'cache-control': 'no-cache',
    },
  });
  if (!r.ok) {
    const e = new Error('HTTP ' + r.status);
    e.status = r.status;
    throw e;
  }
  return r.json();
}

async function fetchLatestFromGitHub() {
  // 1. Tenta GitHub Releases /latest
  try {
    const rel = await fetchJson(GITHUB_RELEASES_API);
    const norm = normalizeGitHubRelease(rel);
    if (norm && norm.version) return norm;
  } catch (e) {
    // 404 = ainda sem release marcada como latest; tenta lista de releases
    if (e && e.status === 404) {
      try {
        const list = await fetchJson(GITHUB_RELEASES_LIST_API);
        if (Array.isArray(list) && list.length) {
          const first = list.find((x) => x && !x.draft && x.tag_name) || list[0];
          const norm = normalizeGitHubRelease(first);
          if (norm && norm.version) return norm;
        }
      } catch { /* tenta raw latest.json */ }
    } else {
      // Rate limit ou erro de API: tenta raw latest.json antes de falhar
    }
  }

  // 2. Fallback: latest.json na branch main do repositório GitHub
  try {
    const j = await fetchJson(GITHUB_RAW_LATEST);
    if (j && j.version) {
      return {
        ...j,
        version: cleanVer(j.version),
        linuxVersion: cleanVer(j.linuxVersion || j.version),
        page: j.page || GITHUB_RELEASES_PAGE,
        source: 'github-raw',
      };
    }
  } catch { /* tenta package.json na branch main */ }

  // 3. Fallback final: package.json na branch main
  const rawPkg = await fetchJson(`https://raw.githubusercontent.com/${GITHUB_REPO}/main/package.json`);
  return {
    version: cleanVer(rawPkg.version || st.current),
    linuxVersion: cleanVer(rawPkg.version || st.current),
    date: new Date().toISOString().slice(0, 10),
    url: '',
    urlLinux: '',
    page: GITHUB_RELEASES_PAGE,
    notes: ((rawPkg.kobi && rawPkg.kobi.changelog && rawPkg.kobi.changelog[0] && rawPkg.kobi.changelog[0].notes) || []),
    source: 'github-main',
  };
}

async function check(manual) {
  st.checking = true;
  st.error = '';
  emit();
  try {
    const j = await fetchLatestFromGitHub();
    st.latest = j;
    const targetVer = process.platform === 'darwin'
      ? (j.macVersion || j.version)
      : process.platform === 'linux'
        ? (j.linuxVersion || j.version)
        : j.version;
    st.available = !!(targetVer && newer(targetVer, st.current));
    if (st.available && !manual && Notification.isSupported()) {
      const n = new Notification({
        title: `Furana ${j.version} disponível no GitHub! 🎉`,
        body: 'Abra Ajustes → Atualizações para baixar e instalar automaticamente.',
      });
      n.show();
    }
  } catch (e) {
    st.error = manual ? 'Não consegui verificar atualizações no GitHub: ' + (e.message || e) : '';
  }
  st.checking = false;
  st.lastCheck = Date.now();
  emit();
  return st;
}

async function downloadWithResume(url, destFile) {
  let lastErr = '';
  for (let tent = 0; tent < 4; tent++) {
    try {
      let have = 0;
      try { have = tent ? fs.statSync(destFile).size : 0; } catch { have = 0; }
      const r = await netFetch(url, {
        headers: {
          'User-Agent': `Furana/${st.current}`,
          ...(have ? { Range: `bytes=${have}-` } : {}),
        },
        signal: AbortSignal.timeout(15 * 60e3),
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const resumed = have > 0 && r.status === 206;
      if (!resumed) have = 0;
      const total = (Number(r.headers.get('content-length')) || 0) + have;
      let got = have;
      const out = fs.createWriteStream(destFile, { flags: resumed ? 'a' : 'w' });
      const reader = r.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        got += value.length;
        out.write(Buffer.from(value));
        if (total) {
          const p = Math.round((got / total) * 100);
          if (p !== st.pct) { st.pct = p; emit(); }
        }
      }
      await new Promise((res) => out.end(res));
      if (total && fs.statSync(destFile).size < total) throw new Error('download incompleto');
      return { ok: true };
    } catch (e) {
      lastErr = String((e && e.message) || e);
      await new Promise((ok) => setTimeout(ok, 2000 * (tent + 1)));
    }
  }
  return { ok: false, error: lastErr || 'falha no download' };
}

async function install() {
  if (process.platform === 'darwin') return installMac();
  if (process.platform === 'linux') return installLinux();
  if (!st.available || !st.latest || st.downloading) return;
  const pageUrl = (st.latest && st.latest.page) || GITHUB_RELEASES_PAGE;
  if (!st.latest.url || !/^https:\/\//i.test(st.latest.url)) {
    try { shell.openExternal(pageUrl); } catch { /* */ }
    st.error = 'Abri a página de releases do GitHub para baixar o instalador Windows.';
    emit();
    return;
  }
  st.downloading = true; st.pct = 0; st.error = ''; emit();
  const file = path.join(os.tmpdir(), `Furana-Setup-${st.latest.version}.exe`);
  const dl = await downloadWithResume(st.latest.url, file);
  if (dl.ok) {
    try {
      const ch = spawn(file, ['--force-run', '--updated', '/S'], { detached: true, stdio: 'ignore' });
      await new Promise((ok, no) => { ch.once('error', no); setTimeout(ok, 600); });
      ch.unref();
      setTimeout(() => { app.exit(0); }, 800);
      return;
    } catch (e) {
      dl.error = String((e && e.message) || e);
    }
  }
  st.downloading = false;
  st.error = 'Não deu para atualizar sozinho (' + String(dl.error || '').slice(0, 60) + '). Abri o GitHub Releases para baixar e instalar por cima.';
  emit();
  try { shell.openExternal(pageUrl); } catch { /* */ }
}

async function installMac() {
  const L = st.latest || {};
  const url = process.arch === 'arm64' ? L.urlMacArm64 : L.urlMacX64;
  if (!st.available || st.downloading) return;
  if (!url || !/^https:\/\//i.test(url)) {
    shell.openExternal(L.page || GITHUB_RELEASES_PAGE);
    return;
  }
  st.downloading = true; st.pct = 0; st.error = ''; emit();
  try {
    const file = path.join(os.tmpdir(), `Furana-${L.version}.dmg`);
    const dl = await downloadWithResume(url, file);
    if (!dl.ok) throw new Error(dl.error);
    const appPath = path.resolve(process.execPath, '..', '..', '..');
    const mnt = path.join(os.tmpdir(), 'kobi-upd-mnt');
    const sh = path.join(os.tmpdir(), 'kobi-update.sh');
    const q = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'";
    const log = path.join(os.homedir(), 'Library', 'Logs', 'furana-update.log');
    const msg = 'Para terminar a atualização do Furana: arraste o Furana para a pasta Aplicativos e escolha "Substituir". Depois abra o Furana novamente.';
    fs.writeFileSync(sh, [
      '#!/bin/sh',
      `exec >>${q(log)} 2>&1; echo "--- $(date) atualizando para ${String(L.version || '').replace(/[^\w.]/g, '')}"`,
      `while kill -0 ${process.pid} 2>/dev/null; do sleep 0.3; done`,
      `hdiutil detach ${q(mnt)} -quiet 2>/dev/null; mkdir -p ${q(mnt)}`,
      `xattr -d com.apple.quarantine ${q(file)} 2>/dev/null`,
      `if ! hdiutil attach ${q(file)} -nobrowse -quiet -mountpoint ${q(mnt)}; then open ${q(file)}; osascript -e ${q('display dialog ' + JSON.stringify(msg) + ' buttons {"OK"} default button 1 with title "Furana"')}; exit 1; fi`,
      `NEW=$(ls -d ${q(mnt)}/*.app | head -n 1)`,
      `OK=0; TMP=${q(appPath + '.novo')}; OLD=${q(appPath + '.velho')}; rm -rf "$TMP" "$OLD" 2>/dev/null`,
      `if ditto "$NEW" "$TMP" && mv ${q(appPath)} "$OLD"; then if mv "$TMP" ${q(appPath)}; then OK=1; else mv "$OLD" ${q(appPath)}; fi; fi`,
      `rm -rf "$TMP" "$OLD" 2>/dev/null; hdiutil detach ${q(mnt)} -quiet`,
      `if [ "$OK" = 1 ]; then xattr -dr com.apple.quarantine ${q(appPath)} 2>/dev/null; rm -f ${q(file)}; open ${q(appPath)}; echo ok; exit 0; fi`,
      `open ${q(file)}`,
      `osascript -e ${q('display dialog ' + JSON.stringify(msg) + ' buttons {"OK"} default button 1 with title "Furana"')}`,
    ].join('\n'));
    spawn('/bin/sh', [sh], { detached: true, stdio: 'ignore' }).unref();
    setTimeout(() => app.exit(0), 600);
  } catch (e) {
    st.downloading = false;
    st.error = 'Falha ao baixar: ' + (e.message || e);
    emit();
  }
}

async function installLinux() {
  const L = st.latest || {};
  const url = L.urlLinux;
  const me = process.env.APPIMAGE;
  if (!st.available || st.downloading) return;
  if (!me || !url || !/^https:\/\//i.test(url)) {
    shell.openExternal(L.page || GITHUB_RELEASES_PAGE);
    if (!me) {
      st.error = 'Abri o GitHub Releases (substituição automática só funciona rodando via AppImage).';
      emit();
    }
    return;
  }
  st.downloading = true; st.pct = 0; st.error = ''; emit();
  const tmp = me + '.novo';
  const bak = me + '.bak';
  try {
    const dl = await downloadWithResume(url, tmp);
    if (!dl.ok) throw new Error(dl.error);
    fs.chmodSync(tmp, 0o755);
    try { if (fs.existsSync(bak)) fs.unlinkSync(bak); } catch { /* */ }
    fs.renameSync(me, bak);
    try {
      fs.renameSync(tmp, me);
    } catch (swapErr) {
      try { fs.renameSync(bak, me); } catch { /* */ }
      throw swapErr;
    }
    try { fs.unlinkSync(bak); } catch { /* */ }
    spawn(me, [], { detached: true, stdio: 'ignore' }).unref();
    setTimeout(() => app.exit(0), 600);
  } catch (e) {
    try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch { /* */ }
    st.downloading = false;
    st.error = 'Falha ao atualizar: ' + (e.message || e);
    emit();
  }
}

module.exports = {
  check,
  install,
  status: () => st,
  setEmail: (fn) => { emailFn = fn; },
  GITHUB_REPO,
  GITHUB_RELEASES_PAGE,
};
