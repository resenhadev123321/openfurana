// Atualizações: lê um arquivo latest.json publicado (ex.: GitHub Releases ou seu site) e instala a versão nova.
// Formato do latest.json: { "version": "2.1.0", "date": "2026-12-01", "url": "https://.../Kobi-Setup.exe", "notes": ["Novidade 1", "Novidade 2"] }
const { app, Notification, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

let pkg = {}; try { pkg = require('./package.json'); } catch { /* */ }
const FEED = (pkg.kobi && pkg.kobi.updateUrl) || '';
let st = { current: app.getVersion(), latest: null, available: false, checking: false, lastCheck: 0, error: '', downloading: false, pct: 0, feed: !!FEED, history: (pkg.kobi && pkg.kobi.changelog) || [] };
const emit = () => { for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send('upd', st); };
const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) > (y[i] || 0)) return true; if ((x[i] || 0) < (y[i] || 0)) return false; } return false; };

// canal de teste: só a licença do dono (comparada por um código embaralhado do e-mail, o e-mail não fica no app) lê o
// latest-teste.json; se ele não existir ou for mais velho, vale o latest.json normal. Os clientes nunca leem o de teste.
const TESTERS = ['fb3766711398e9373928d596fb95ec8d'];
let emailFn = () => '';
function isTester() { try { const e = String(emailFn() || '').trim().toLowerCase(); return !!e && TESTERS.includes(require('crypto').createHash('sha256').update('kobi-teste:' + e).digest('hex').slice(0, 32)); } catch { return false; } }
const verOf = (j) => (process.platform === 'darwin' && j.macVersion ? j.macVersion : process.platform === 'linux' ? (j.linuxVersion || '') : j.version);
// downloads pelo motor de rede do Chromium (aceita antivírus que inspeciona HTTPS e proxy do Windows; o fetch do Node recusava)
const netFetch = (u, o) => { try { const { net } = require('electron'); if (net && net.fetch) return net.fetch(u, o); } catch { /* */ } return fetch(u, o); };
async function getFeed(url) { const r = await netFetch(url + (url.includes('?') ? '&' : '?') + 't=' + Date.now(), { signal: AbortSignal.timeout(12000), cache: 'no-store', headers: { 'cache-control': 'no-cache' } }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }
async function check(manual) {
  if (!FEED) { st.error = manual ? 'Servidor de atualizações ainda não configurado.' : ''; emit(); return st; }
  st.checking = true; st.error = ''; emit();
  try {
    let j = await getFeed(FEED); st.tester = isTester();
    if (st.tester) { try { const t = await getFeed(FEED.replace(/latest\.json/, 'latest-teste.json')); if (verOf(t) && newer(verOf(t), verOf(j) || '0')) j = { ...t, teste: true }; } catch { /* sem versão de teste agora */ } }
    st.latest = j;
    // no Mac vale a versão do Mac (as versões novas podem sair só para Windows)
    const v = process.platform === 'darwin' && j.macVersion ? j.macVersion : process.platform === 'linux' ? (j.linuxVersion || '') : j.version; st.available = !!(v && newer(v, st.current));
    if (st.available && !manual && Notification.isSupported()) { const n = new Notification({ title: `Furana ${j.version} disponível! 🎉`, body: 'Abra o Furana → Ajustes → Atualizações para instalar.' }); n.show(); }
  } catch (e) { st.error = manual ? 'Não consegui verificar: ' + (e.message || e) : ''; }
  st.checking = false; st.lastCheck = Date.now(); emit(); return st;
}
async function install() {
  if (process.platform === 'darwin') return installMac();
  if (process.platform === 'linux') return installLinux();
  if (!st.available || !st.latest || !st.latest.url || st.downloading) return;
  if (!/^https:\/\//i.test(st.latest.url)) { st.error = 'Link de atualização inválido.'; emit(); return; }
  st.downloading = true; st.pct = 0; st.error = ''; emit();
  // internet que oscila no meio dos ~115 MB derrubava a atualização ("falhou"): agora continua de onde parou (até 4 tentativas),
  // confere o tamanho e, se mesmo assim não der, abre a página de download para instalar por cima
  const file = path.join(os.tmpdir(), `Furana-Setup-${st.latest.version}.exe`);
  let lastErr = '';
  for (let tent = 0; tent < 4; tent++) {
    try {
      let have = 0; try { have = tent ? fs.statSync(file).size : 0; } catch { have = 0; }
      const r = await netFetch(st.latest.url, { headers: have ? { Range: `bytes=${have}-` } : {}, signal: AbortSignal.timeout(15 * 60e3) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const resumed = have > 0 && r.status === 206; if (!resumed) have = 0;
      const total = (Number(r.headers.get('content-length')) || 0) + have; let got = have;
      const out = fs.createWriteStream(file, { flags: resumed ? 'a' : 'w' }); const reader = r.body.getReader();
      for (;;) { const { done, value } = await reader.read(); if (done) break; got += value.length; out.write(Buffer.from(value)); if (total) { const p = Math.round((got / total) * 100); if (p !== st.pct) { st.pct = p; emit(); } } }
      await new Promise((res) => out.end(res));
      if (total && fs.statSync(file).size < total) throw new Error('download incompleto');
      // instalação silenciosa (/S) e o Furana reabre sozinho no fim (--force-run). Antes abria o assistente com várias telas e o
      // Furana já tinha fechado: se a pessoa não terminava e reiniciava o PC, o Windows reabria o INSTALADOR no lugar do Furana
      const ch = spawn(file, ['/S', '--force-run', '--updated'], { detached: true, stdio: 'ignore' });
      await new Promise((ok, no) => { ch.once('error', no); setTimeout(ok, 600); }); // antivírus bloqueou o instalador? cai no plano B
      ch.unref(); setTimeout(() => { app.exit(0); }, 800); return;
    } catch (e) { lastErr = String((e && e.message) || e); st.error = ''; await new Promise((ok) => setTimeout(ok, 2000 * (tent + 1))); }
  }
  st.downloading = false; st.error = 'Não deu para atualizar sozinho (' + lastErr.slice(0, 60) + '). Abri a página para baixar a versão nova: é só instalar por cima.'; emit();
  try { require('electron').shell.openExternal((st.latest && st.latest.page) || 'https://hiagorzandonadi.github.io/kobi/'); } catch { /* */ }
}
async function installMac() {
  const L = st.latest || {}; const url = process.arch === 'arm64' ? L.urlMacArm64 : L.urlMacX64;
  if (!st.available || st.downloading) return;
  if (!url || !/^https:\/\//i.test(url)) { require('electron').shell.openExternal(L.page || 'https://hiagorzandonadi.github.io/kobi/'); return; }
  st.downloading = true; st.pct = 0; st.error = ''; emit();
  try {
    const r = await netFetch(url); if (!r.ok) throw new Error('HTTP ' + r.status);
    const total = Number(r.headers.get('content-length')) || 0; let got = 0;
    const file = path.join(os.tmpdir(), `Furana-${L.version}.dmg`); const out = fs.createWriteStream(file); const reader = r.body.getReader();
    for (;;) { const { done, value } = await reader.read(); if (done) break; got += value.length; out.write(Buffer.from(value)); if (total) { const p = Math.round((got / total) * 100); if (p !== st.pct) { st.pct = p; emit(); } } }
    await new Promise((res) => out.end(res));
    // caminho do app atual: .../Furana.app/Contents/MacOS/Furana
    const appPath = path.resolve(process.execPath, '..', '..', '..');
    const mnt = path.join(os.tmpdir(), 'kobi-upd-mnt');
    const sh = path.join(os.tmpdir(), 'kobi-update.sh');
    const q = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'";
    // Troca o app sozinho. Nos macOS novos, um app sem assinatura da Apple muitas vezes NÃO pode apagar/substituir
    // outro app em Aplicativos ("Operation not permitted"): antes isso falhava calado e o Furana reabria na versão velha.
    // Agora: se a troca falhar, abre o .dmg novo no Finder e explica para arrastar o Furana para Aplicativos (Substituir).
    const log = path.join(os.homedir(), 'Library', 'Logs', 'kobi-update.log');
    const msg = 'Para terminar a atualização do Furana: arraste o Furana para a pasta Aplicativos e escolha "Substituir". Depois é só abrir o Furana de novo.';
    fs.writeFileSync(sh, [
      '#!/bin/sh',
      `exec >>${q(log)} 2>&1; echo "--- $(date) atualizando para ${String(L.version || '').replace(/[^\w.]/g, '')}"`,
      `while kill -0 ${process.pid} 2>/dev/null; do sleep 0.3; done`,
      `hdiutil detach ${q(mnt)} -quiet 2>/dev/null; mkdir -p ${q(mnt)}`,
      `xattr -d com.apple.quarantine ${q(file)} 2>/dev/null`,
      `if ! hdiutil attach ${q(file)} -nobrowse -quiet -mountpoint ${q(mnt)}; then open ${q(file)}; osascript -e ${q('display dialog ' + JSON.stringify(msg) + ' buttons {"OK"} default button 1 with title "Furana"')}; exit 1; fi`,
      `NEW=$(ls -d ${q(mnt)}/*.app | head -n 1)`,
      `OK=0; TMP=${q(appPath + '.novo')}; OLD=${q(appPath + '.velho')}; rm -rf "$TMP" "$OLD" 2>/dev/null`,
      // copia a versão nova ao lado; troca só renomeando (nunca apaga a velha antes da nova estar no lugar).
      // Se o macOS barrar, devolve a velha para o lugar e cai no plano B (o app nunca fica quebrado).
      `if ditto "$NEW" "$TMP" && mv ${q(appPath)} "$OLD"; then if mv "$TMP" ${q(appPath)}; then OK=1; else mv "$OLD" ${q(appPath)}; fi; fi`,
      `rm -rf "$TMP" "$OLD" 2>/dev/null; hdiutil detach ${q(mnt)} -quiet`,
      `if [ "$OK" = 1 ]; then xattr -dr com.apple.quarantine ${q(appPath)} 2>/dev/null; rm -f ${q(file)}; open ${q(appPath)}; echo ok; exit 0; fi`,
      `echo "troca automatica falhou: abrindo o dmg"`,
      `open ${q(file)}`,
      `osascript -e ${q('display dialog ' + JSON.stringify(msg) + ' buttons {"OK"} default button 1 with title "Furana"')}`,
    ].join('\n'));
    spawn('/bin/sh', [sh], { detached: true, stdio: 'ignore' }).unref();
    setTimeout(() => app.exit(0), 600);
  } catch (e) { st.downloading = false; st.error = 'Falha ao baixar: ' + (e.message || e); emit(); }
}
// Linux: o AppImage se troca sozinho (baixa o novo do lado, troca o arquivo e abre de novo).
// Instalado pelo .deb (sem AppImage) não dá para trocar sem senha: abre a página de download.
async function installLinux() {
  const L = st.latest || {}; const url = L.urlLinux; const me = process.env.APPIMAGE;
  if (!st.available || st.downloading) return;
  if (!me || !url || !/^https:\/\//i.test(url)) { require('electron').shell.openExternal(L.page || 'https://hiagorzandonadi.github.io/kobi/'); return; }
  st.downloading = true; st.pct = 0; st.error = ''; emit();
  try {
    const r = await netFetch(url); if (!r.ok) throw new Error('HTTP ' + r.status);
    const total = Number(r.headers.get('content-length')) || 0; let got = 0;
    const tmp = me + '.novo'; const out = fs.createWriteStream(tmp); const reader = r.body.getReader();
    for (;;) { const { done, value } = await reader.read(); if (done) break; got += value.length; out.write(Buffer.from(value)); if (total) { const p = Math.round((got / total) * 100); if (p !== st.pct) { st.pct = p; emit(); } } }
    await new Promise((res) => out.end(res));
    fs.chmodSync(tmp, 0o755); fs.renameSync(tmp, me);
    spawn(me, [], { detached: true, stdio: 'ignore' }).unref();
    setTimeout(() => app.exit(0), 600);
  } catch (e) { st.downloading = false; st.error = 'Falha ao atualizar: ' + (e.message || e); emit(); }
}
module.exports = { check, install, status: () => st, setEmail: (fn) => { emailFn = fn; } };
