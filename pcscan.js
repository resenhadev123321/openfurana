// Verificação do PC: o que está pesando (processos, memória, CPU), programas que abrem com o sistema,
// arquivos temporários, lixeira e disco. E a limpeza dos temporários.
const { execFile, spawn } = require('child_process');
const fs = require('fs'); const path = require('path'); const os = require('os');
const IS_MAC = process.platform === 'darwin', IS_WIN = process.platform === 'win32'; // Linux usa o mesmo caminho do Mac (ps, /)

const run = (cmd, args, ms = 25000) => new Promise((res) => execFile(cmd, args, { windowsHide: true, timeout: ms, maxBuffer: 16e6 }, (e, out) => res(String(out || ''))));
const ps = (script, ms) => run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], ms);

// processos do sistema: nunca oferecer "fechar"
const SYSTEM = /^(system|registry|idle|smss|csrss|wininit|winlogon|services|lsass|lsaiso|svchost|fontdrvhost|dwm|explorer|memory compression|msmpeng|nissrv|securityhealthservice|audiodg|sihost|ctfmon|runtimebroker|searchhost|searchindexer|startmenuexperiencehost|shellexperiencehost|textinputhost|conhost|dllhost|taskhostw|spoolsv|wmiprvse|wudfhost|smartscreen|applicationframehost|lockapp|unsecapp|powershell|kobi|electron|kernel_task|launchd|windowserver|wlanext|igfx\w*|nvcontainer|nvdisplay\.container|amdrsserv|atiesrxx|atieclxx|rtkaudu\w*|dashost|sgrmbroker|vmmem\w*|mpdefendercoreservice|msedgewebview2|widgets|phoneexperiencehost|crossdeviceservice|useroobebroker)$/i;
const NICE = { chrome: 'Google Chrome', msedge: 'Microsoft Edge', firefox: 'Firefox', opera: 'Opera', brave: 'Brave', discord: 'Discord', spotify: 'Spotify', steam: 'Steam', steamwebhelper: 'Steam', teams: 'Microsoft Teams', 'ms-teams': 'Microsoft Teams', code: 'VS Code', whatsapp: 'WhatsApp', 'whatsapp.root': 'WhatsApp', onedrive: 'OneDrive', epicgameslauncher: 'Epic Games', obs64: 'OBS', winword: 'Word', excel: 'Excel', powerpnt: 'PowerPoint', outlook: 'Outlook', photoshop: 'Photoshop', claude: 'Claude', slack: 'Slack', zoom: 'Zoom', telegram: 'Telegram' };
const nice = (n) => NICE[n.toLowerCase()] || n.replace(/\.exe$/i, '').replace(/^\w/, (x) => x.toUpperCase());

function tempDirs() {
  const L = [os.tmpdir()];
  if (IS_WIN) {
    L.push(path.join(process.env.SystemRoot || 'C:\\Windows', 'Temp'));
    const la = process.env.LOCALAPPDATA; if (la) { L.push(path.join(la, 'CrashDumps')); L.push(path.join(la, 'D3DSCache')); L.push(path.join(la, 'Microsoft', 'Windows', 'INetCache', 'IE')); }
  } else { L.push(path.join(os.homedir(), 'Library', 'Caches', 'com.apple.Safari', 'fsCachedData')); }
  return [...new Set(L)].filter((d) => { try { return fs.statSync(d).isDirectory(); } catch { return false; } });
}
// percorre as pastas temporárias (sem seguir atalhos); onFile(caminho, stat)
function walk(dir, onFile, budget = { n: 0, max: 150000 }, depth = 0) {
  if (depth > 10 || budget.n > budget.max) return;
  let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of ents) {
    if (budget.n > budget.max) return; const p = path.join(dir, e.name);
    if (e.isSymbolicLink()) continue;
    /* nunca entra em pasta de projeto (.git / package.json), sessões do Claude nem no código do Furana */
    if (e.isDirectory()) { if (/^(claude|kobi-merge|\.git|node_modules)$/i.test(e.name)) continue; try { if (fs.existsSync(path.join(p, '.git')) || fs.existsSync(path.join(p, 'package.json'))) continue; } catch { continue; } walk(p, onFile, budget, depth + 1); }
    else if (e.isFile()) { budget.n++; let st; try { st = fs.statSync(p); } catch { continue; } onFile(p, st); }
  }
}
const OLD = 1 * 864e5; // só mexe em temporários com mais de 7 dias (igual à Limpeza de Disco do Windows): os mais novos podem estar em uso
function tempInfo(sampleMax = 60) {
  let bytes = 0, files = 0; const sample = []; const now = Date.now();
  for (const d of tempDirs()) walk(d, (p, st) => { if (now - st.mtimeMs < OLD) return; bytes += st.size; files++; if (sample.length < sampleMax && Math.random() < 0.3) sample.push(path.basename(p)); });
  return { bytes, files, sample };
}
// nomes de arquivos para a animação (rápido)
function sample() {
  const out = []; for (const d of tempDirs()) { let ents = []; try { ents = fs.readdirSync(d); } catch { continue; } out.push(...ents.slice(0, 40)); if (out.length > 80) break; }
  return out.sort(() => Math.random() - 0.5).slice(0, 60);
}

async function winSnapshot() {
  // CPU de cada programa: mede o tempo de processador em 1 segundo (rápido, sem os contadores lentos do Windows)
  const out = await ps(`$ErrorActionPreference='SilentlyContinue'
$a = @{}; Get-Process | ForEach-Object { $a[$_.Id] = $_.CPU }
Start-Sleep -Milliseconds 1000
$p = Get-Process | ForEach-Object { $c = 0; if ($a.ContainsKey($_.Id) -and $_.CPU -ne $null) { $c = ($_.CPU - $a[$_.Id]) * 100 }; [pscustomobject]@{ Name = $_.ProcessName; PercentProcessorTime = [math]::Round($c, 1); WorkingSetPrivate = $_.WorkingSet64 } }
$s = Get-CimInstance Win32_StartupCommand | Select-Object Name,Command
$o = Get-CimInstance Win32_OperatingSystem
$cpu = (Get-CimInstance Win32_Processor | Measure-Object LoadPercentage -Average).Average
$rb = 0; try { $sh = New-Object -ComObject Shell.Application; foreach ($i in $sh.Namespace(10).Items()) { $rb += [double]$i.Size } } catch {}
[pscustomobject]@{ p = $p; s = $s; up = ((Get-Date) - $o.LastBootUpTime).TotalHours; cpu = $cpu; rb = $rb; cores = [Environment]::ProcessorCount } | ConvertTo-Json -Depth 3 -Compress`, 40000);
  try { return JSON.parse(out.trim()); } catch { return null; }
}
async function macSnapshot() {
  const out = await run('ps', ['-Ao', 'comm=,%cpu=,rss=']);
  const p = out.split('\n').map((l) => l.trim().match(/^(.*?)\s+([\d.]+)\s+(\d+)$/)).filter(Boolean).map((m) => ({ Name: path.basename(m[1]), PercentProcessorTime: Number(m[2]), WorkingSetPrivate: Number(m[3]) * 1024 }));
  return { p, s: [], up: os.uptime() / 3600, cpu: null, rb: 0, cores: 1 };
}

async function scan() {
  const t0 = Date.now();
  const [snap, temp] = await Promise.all([!IS_WIN ? macSnapshot() : winSnapshot(), new Promise((r) => setImmediate(() => r(tempInfo())))]);
  const memTotal = os.totalmem(), memFree = os.freemem(); const memPct = Math.round((1 - memFree / memTotal) * 100);
  let disk = null; try { const st = fs.statfsSync(!IS_WIN ? '/' : (process.env.SystemDrive || 'C:') + '\\'); disk = { free: st.bavail * st.bsize, total: st.blocks * st.bsize }; } catch { /* */ }
  const cores = (snap && snap.cores) || os.cpus().length || 1;
  // junta "chrome", "chrome#1", "chrome#2"… num app só
  const by = {};
  for (const x of [].concat((snap && snap.p) || [])) {
    const n = String(x.Name || '').replace(/#\d+$/, ''); if (!n) continue;
    const k = n.toLowerCase(); const g = by[k] || (by[k] = { name: n, label: nice(n), mem: 0, cpu: 0, count: 0 });
    g.mem += Number(x.WorkingSetPrivate) || 0; g.cpu += (Number(x.PercentProcessorTime) || 0) / (!IS_WIN ? 1 : cores); g.count++;
  }
  const all = Object.values(by).map((g) => ({ ...g, cpu: Math.round(g.cpu), closable: !SYSTEM.test(g.name) }));
  const heavy = all.filter((g) => g.closable).sort((a, b) => b.mem - a.mem).slice(0, 6);
  const hot = all.filter((g) => g.closable && g.cpu >= 15).sort((a, b) => b.cpu - a.cpu).slice(0, 3);
  const startup = [].concat((snap && snap.s) || []).map((x) => x && x.Name).filter((n) => n && !/^desktop\.ini$/i.test(n));
  const cpu = snap && snap.cpu != null ? Math.round(snap.cpu) : null;
  const up = snap ? Math.round(snap.up) : Math.round(os.uptime() / 3600);
  const rb = snap ? Math.round(snap.rb || 0) : 0;

  // problemas + nota de 0 a 100
  let score = 100; const issues = [];
  const add = (sev, minus, icon, title, text, action) => { score -= minus; issues.push({ sev, icon, title, text, action }); };
  if (memPct >= 85) add('bad', 20, '🧠', `Memória quase cheia (${memPct}%)`, `O que mais está usando: ${heavy.slice(0, 3).map((h) => h.label).join(', ')}. Fechar o que você não está usando deixa o PC mais leve.`, null);
  else if (memPct >= 70) add('warn', 8, '🧠', `Memória bem usada (${memPct}%)`, `Quem mais usa: ${heavy.slice(0, 3).map((h) => h.label).join(', ')}.`, null);
  if (hot.length) add(cpu >= 80 ? 'bad' : 'warn', cpu >= 80 ? 15 : 6, '🔥', `${hot[0].label} está puxando o processador (${hot[0].cpu}%)`, 'Se ele não precisa estar aberto agora, feche para o PC ficar mais rápido.', { kind: 'kill', name: hot[0].name, label: hot[0].label });
  if (temp.bytes >= 1e9) add('bad', 10, '🗑️', `${fmt(temp.bytes)} de arquivos temporários`, 'Arquivos que os programas deixaram para trás. Dá para apagar sem medo.', { kind: 'clean' });
  else if (temp.bytes >= 2e8) add('warn', 5, '🗑️', `${fmt(temp.bytes)} de arquivos temporários`, 'Dá para apagar sem medo e liberar espaço.', { kind: 'clean' });
  if (rb >= 1e9) add('warn', 5, '♻️', `Lixeira com ${fmt(rb)}`, 'Se não precisa de nada lá, esvaziar libera espaço.', { kind: 'recycle' });
  if (startup.length >= 10) add('bad', 10, '🚀', `${startup.length} programas abrem junto com o PC`, 'Isso deixa o PC lento para ligar. Desative os que você não usa sempre.', { kind: 'startup' });
  else if (startup.length >= 6) add('warn', 5, '🚀', `${startup.length} programas abrem junto com o PC`, 'Desativar alguns deixa o PC ligar mais rápido.', { kind: 'startup' });
  if (disk && disk.free / disk.total < 0.1) add('bad', 20, '💽', `Disco quase cheio (${fmt(disk.free)} livres)`, 'Com o disco cheio o PC fica muito lento. Limpe arquivos e desinstale o que não usa.', { kind: 'storage' });
  else if (disk && disk.free / disk.total < 0.2) add('warn', 8, '💽', `Disco ficando cheio (${fmt(disk.free)} livres)`, 'Vale liberar espaço.', { kind: 'storage' });
  if (up >= 72) add('warn', 5, '🔄', `Ligado há ${up >= 48 ? Math.round(up / 24) + ' dias' : up + ' horas'} sem reiniciar`, 'Reiniciar de vez em quando deixa o PC mais esperto.', null);
  score = Math.max(5, Math.min(100, score));
  return { ms: Date.now() - t0, score, memPct, memUsed: memTotal - memFree, memTotal, cpu, disk, up, heavy, startup, temp: { bytes: temp.bytes, files: temp.files, sample: temp.sample.slice(0, 40) }, recycle: rb, issues };
}
function fmt(b) { return b >= 1e9 ? (b / 1e9).toFixed(1).replace('.', ',') + ' GB' : b >= 1e6 ? Math.round(b / 1e6) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB'; }

// limpa os temporários (arquivos com mais de 2 h; os que estão em uso ficam)
async function clean({ dryRun = false, recycle = false } = {}) {
  let bytes = 0, files = 0, skipped = 0; const now = Date.now();
  for (const d of tempDirs()) {
    walk(d, (p, st) => {
      if (now - st.mtimeMs < OLD) return;
      if (dryRun) { bytes += st.size; files++; return; }
      try { fs.rmSync(p, { force: true }); bytes += st.size; files++; } catch { skipped++; }
    });
    if (!dryRun) removeEmpty(d, true);
  }
  let rb = 0; if (recycle && !dryRun && IS_WIN) { await ps('Clear-RecycleBin -Force -ErrorAction SilentlyContinue'); rb = 1; }
  return { bytes, files, skipped, recycle: !!rb };
}
function removeEmpty(dir, root) {
  let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of ents) { if (!e.isDirectory() || e.isSymbolicLink() || /^(claude|kobi-merge|\.git|node_modules)$/i.test(e.name)) continue; const p = path.join(dir, e.name); try { if (fs.existsSync(path.join(p, '.git')) || fs.existsSync(path.join(p, 'package.json'))) continue; } catch { continue; } removeEmpty(p, false); }
  if (!root) { try { if (!fs.readdirSync(dir).length && Date.now() - fs.statSync(dir).mtimeMs > OLD) fs.rmdirSync(dir); } catch { /* */ } }
}
// fecha um programa pelo nome (pede para ele fechar, sem forçar: se tiver algo sem salvar, o próprio programa pergunta)
// sem forçar, programas que ficam só na bandeja ou em segundo plano ignoram o pedido: aí devolve ok:false e a tela oferece "Forçar"
function runOut(cmd, args) {
  return new Promise((res) => {
    let out = ''; let ch; try { ch = spawn(cmd, args, { windowsHide: true }); } catch { return res(''); }
    ch.stdout && ch.stdout.on('data', (d) => { out += d; });
    const t = setTimeout(() => { try { ch.kill(); } catch { /* */ } }, 8000);
    ch.on('close', () => { clearTimeout(t); res(out); }); ch.on('error', () => { clearTimeout(t); res(''); });
  });
}
async function running(name) {
  if (IS_WIN) { const o = await runOut('tasklist.exe', ['/FI', `IMAGENAME eq ${name}.exe`, '/NH', '/FO', 'CSV']); return o.toLowerCase().includes(`"${name.toLowerCase()}.exe"`); }
  const o = await runOut('pgrep', ['-x', name]); return !!o.trim();
}
async function closeApp(name, force = false) {
  if (!name || SYSTEM.test(name)) return { ok: false };
  const n = IS_WIN ? name.replace(/\.exe$/i, '') : name;
  if (IS_MAC && !force) await runOut('osascript', ['-e', `tell application "${n.replace(/"/g, '')}" to quit`]);
  else if (!IS_WIN) await runOut('pkill', [...(force ? ['-9'] : []), '-x', n.replace(/[^\w .-]/g, '')]);
  else {
    // o taskkill sem /F é ignorado por vários apps (o Bloco de Notas novo, por ex.); fechar a janela principal funciona como clicar no X
    if (!force) await runOut('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `Get-Process -Name '${n.replace(/'/g, '')}' -ErrorAction SilentlyContinue | ForEach-Object { [void]$_.CloseMainWindow() }`]);
    await runOut('taskkill.exe', ['/IM', n + '.exe', '/T', ...(force ? ['/F'] : [])]);
  }
  for (let i = 0; i < (force ? 4 : 8); i++) { await new Promise((r) => setTimeout(r, 500)); if (!(await running(n))) return { ok: true }; }
  return { ok: false, still: true };
}
// roda a verificação/limpeza num processo separado (percorrer milhares de arquivos não trava o Furana)
function inChild(cmd, arg) {
  return new Promise((res) => {
    const env = { ...process.env, ELECTRON_RUN_AS_NODE: '1' };
    const ch = spawn(process.execPath, [__filename, cmd, JSON.stringify(arg || {})], { env, windowsHide: true });
    let out = ''; ch.stdout.on('data', (d) => { out += d; });
    const t = setTimeout(() => { try { ch.kill(); } catch { /* */ } }, 120000);
    ch.on('close', () => { clearTimeout(t); try { res(JSON.parse(out.slice(out.indexOf('{')))); } catch { res(null); } });
    ch.on('error', () => { clearTimeout(t); res(null); });
  });
}
module.exports = { scan: () => inChild('scan'), clean: (o) => inChild('clean', o), sample, closeApp, fmt };
if (require.main === module) {
  const [cmd, arg] = process.argv.slice(2);
  (cmd === 'clean' ? clean(JSON.parse(arg || '{}')) : scan()).then((r) => { process.stdout.write(JSON.stringify(r)); process.exit(0); }, () => { process.stdout.write('{}'); process.exit(1); });
}
