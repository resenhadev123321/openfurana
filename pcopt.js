// Otimizar PC (Windows): diagnóstico completo + ações reais com confirmação.
// Segurança: só mexe em pastas de lixo conhecidas (temporários, caches, despejos de erro), nunca em arquivos pessoais;
// nunca fecha processos do sistema; tudo que precisa de administrador pede a permissão do Windows (UAC) na hora.
const { execFile } = require('child_process');
const fs = require('fs'); const path = require('path'); const os = require('os');
const pcscan = require('./pcscan');
const IS_WIN = process.platform === 'win32';

const run = (cmd, args, ms = 30000) => new Promise((res) => execFile(cmd, args, { windowsHide: true, timeout: ms, maxBuffer: 32e6 }, (e, out) => res(String(out || ''))));
const ps = (script, ms) => run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], ms);
const SYSTEM = /^(system|registry|idle|smss|csrss|wininit|winlogon|services|lsass|lsaiso|svchost|fontdrvhost|dwm|explorer|memory compression|msmpeng|nissrv|securityhealthservice|securityhealthsystray|audiodg|sihost|ctfmon|runtimebroker|searchhost|searchindexer|searchprotocolhost|searchfilterhost|startmenuexperiencehost|shellexperiencehost|shellhost|textinputhost|conhost|dllhost|taskhostw|taskmgr|spoolsv|wmiprvse|wudfhost|smartscreen|applicationframehost|lockapp|unsecapp|powershell|pwsh|kobi|electron|wlanext|igfx\w*|nvcontainer|nvdisplay\.container|amdrsserv|atiesrxx|atieclxx|rtkaud\w*|dashost|sgrmbroker|vmmem\w*|mpdefendercoreservice|msedgewebview2|widgets|widgetservice|phoneexperiencehost|crossdeviceservice|useroobebroker|lsm|wininit|secure system|vitra dock|claude|code|node|widgetboard|dataexchangehost|gamebar\w*|gamebarftserver|nvidia \w+|nvsphelper64|nvcplui|amdow|radeonsoftware|backgroundtaskhost|systemsettings|systemsettingsbroker|filecoauth|msedgewebview2|aggregatorhost|ngciso|wmiapsrv|presentationfontcache|searchapp|cortana|yourphone)$/i;
const NICE = { chrome: 'Google Chrome', msedge: 'Microsoft Edge', firefox: 'Firefox', opera: 'Opera', opera_gx: 'Opera GX', brave: 'Brave', discord: 'Discord', spotify: 'Spotify', steam: 'Steam', steamwebhelper: 'Steam', teams: 'Microsoft Teams', 'ms-teams': 'Microsoft Teams', whatsapp: 'WhatsApp', 'whatsapp.root': 'WhatsApp', onedrive: 'OneDrive', epicgameslauncher: 'Epic Games', epicwebhelper: 'Epic Games', obs64: 'OBS', winword: 'Word', excel: 'Excel', powerpnt: 'PowerPoint', outlook: 'Outlook', olk: 'Outlook', photoshop: 'Photoshop', slack: 'Slack', zoom: 'Zoom', telegram: 'Telegram', anydesk: 'AnyDesk', 'riotclientservices': 'Riot Client', 'leagueclient': 'League of Legends', 'battle.net': 'Battle.net', 'origin': 'Origin', 'eadesktop': 'EA App', 'msedgewebview2': 'WebView', 'ollama': 'Ollama', 'ollama app': 'Ollama', 'googledrivefs': 'Google Drive', 'dropbox': 'Dropbox', 'icloudservices': 'iCloud' };
const nice = (n) => NICE[String(n).toLowerCase()] || String(n).replace(/\.exe$/i, '').replace(/^\w/, (x) => x.toUpperCase());
const fmt = pcscan.fmt;

/* ---------- pastas de lixo (só estas) ---------- */
const L = () => process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
const R = () => process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
const WIN = () => process.env.SystemRoot || 'C:\\Windows';
function profiles(base) { const out = []; try { for (const d of fs.readdirSync(base)) if (/^(Default|Profile \d+|Guest Profile)$/.test(d)) out.push(path.join(base, d)); } catch { /* */ } return out; }
const BROWSERS = [
  { id: 'chrome', name: 'Google Chrome', proc: 'chrome', dirs: () => profiles(path.join(L(), 'Google', 'Chrome', 'User Data')).flatMap((p) => ['Cache', 'Code Cache', 'GPUCache', path.join('Service Worker', 'CacheStorage')].map((c) => path.join(p, c))) },
  { id: 'edge', name: 'Microsoft Edge', proc: 'msedge', dirs: () => profiles(path.join(L(), 'Microsoft', 'Edge', 'User Data')).flatMap((p) => ['Cache', 'Code Cache', 'GPUCache', path.join('Service Worker', 'CacheStorage')].map((c) => path.join(p, c))) },
  { id: 'brave', name: 'Brave', proc: 'brave', dirs: () => profiles(path.join(L(), 'BraveSoftware', 'Brave-Browser', 'User Data')).flatMap((p) => ['Cache', 'Code Cache', 'GPUCache'].map((c) => path.join(p, c))) },
  { id: 'opera', name: 'Opera', proc: 'opera', dirs: () => [path.join(L(), 'Opera Software', 'Opera Stable', 'Cache'), path.join(L(), 'Opera Software', 'Opera GX Stable', 'Cache')] },
  { id: 'firefox', name: 'Firefox', proc: 'firefox', dirs: () => { const b = path.join(L(), 'Mozilla', 'Firefox', 'Profiles'); try { return fs.readdirSync(b).map((p) => path.join(b, p, 'cache2')); } catch { return []; } } },
];
// categorias de limpeza. admin = precisa da permissão do Windows; minAge = só arquivos mais velhos que isso (os novos podem estar em uso)
const HOUR = 36e5;
function cats() {
  return [
    { id: 'usertemp', icon: '🗑️', name: 'Temporários do usuário (%TEMP%)', desc: 'Arquivos que os programas deixaram para trás (com mais de 1 dia; pastas de projeto ficam).', dirs: [os.tmpdir()], minAge: 24 * HOUR, on: true },
    { id: 'wintemp', icon: '🪟', name: 'Temporários do Windows (C:\\Windows\\Temp)', desc: 'Sobras de instalações e atualizações.', dirs: [path.join(WIN(), 'Temp')], minAge: HOUR, admin: true, on: true },
    { id: 'prefetch', icon: '⚡', name: 'Prefetch', desc: 'Atalhos de inicialização dos programas. O Windows recria sozinho (o 1º início de cada app fica um pouco mais lento).', dirs: [path.join(WIN(), 'Prefetch')], minAge: 0, admin: true, on: false },
    { id: 'browsers', icon: '🌐', name: 'Cache dos navegadores', desc: 'Imagens e páginas guardadas. Não apaga senhas, histórico nem logins.', dirs: [], minAge: 0, on: true, browsers: true },
    { id: 'dumps', icon: '💥', name: 'Relatórios e despejos de erro', desc: 'Arquivos gerados quando algum programa travou.', dirs: [path.join(L(), 'CrashDumps'), path.join(L(), 'Microsoft', 'Windows', 'WER'), path.join(WIN(), 'Minidump'), path.join(process.env.ProgramData || 'C:\\ProgramData', 'Microsoft', 'Windows', 'WER', 'ReportArchive'), path.join(process.env.ProgramData || 'C:\\ProgramData', 'Microsoft', 'Windows', 'WER', 'ReportQueue')], minAge: 0, admin: true, on: true },
    { id: 'caches', icon: '🎮', name: 'Caches de gráficos e da internet', desc: 'Cache de shaders (jogos) e da internet do Windows. São recriados quando precisar.', dirs: [path.join(L(), 'D3DSCache'), path.join(L(), 'NVIDIA', 'DXCache'), path.join(L(), 'NVIDIA', 'GLCache'), path.join(L(), 'AMD', 'DxCache'), path.join(L(), 'Microsoft', 'Windows', 'INetCache')], minAge: HOUR, on: true },
    { id: 'logs', icon: '📜', name: 'Registros antigos do Windows', desc: 'Logs de manutenção do Windows (CBS) com mais de 7 dias.', dirs: [path.join(WIN(), 'Logs', 'CBS')], minAge: 7 * 24 * HOUR, admin: true, on: true, ext: /\.(log|cab)$/i },
    { id: 'recycle', icon: '♻️', name: 'Lixeira', desc: 'Some de vez com o que está na lixeira.', dirs: [], on: false, recycle: true },
  ];
}
/* pastas que NUNCA são lixo, mesmo dentro do %TEMP%: projetos (têm .git / package.json), sessões do Claude, o próprio Furana */
const KEEP_NAMES = /^(claude|kobi-merge|\.git|node_modules)$/i;
function isProject(dir) { try { return fs.existsSync(path.join(dir, '.git')) || fs.existsSync(path.join(dir, 'package.json')); } catch { return false; } }
function walk(dir, onFile, budget = { n: 0, max: 200000 }, depth = 0) {
  if (depth > 12 || budget.n > budget.max) return;
  let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { if (depth === 0) budget.denied = true; return; }
  for (const e of ents) {
    if (budget.n > budget.max) return; const p = path.join(dir, e.name);
    if (e.isSymbolicLink()) continue;
    if (e.isDirectory()) { if (KEEP_NAMES.test(e.name) || isProject(p)) continue; walk(p, onFile, budget, depth + 1); }
    else if (e.isFile()) { budget.n++; let st; try { st = fs.statSync(p); } catch { continue; } onFile(p, st); }
  }
}
function catDirs(c) { if (c.browsers) return BROWSERS.flatMap((b) => b.dirs()); return c.dirs; }
function measure(c) {
  let bytes = 0, files = 0, denied = false; const now = Date.now();
  for (const d of catDirs(c)) { if (!fs.existsSync(d)) continue; const b = { n: 0, max: 200000 }; walk(d, (p, st) => { if (c.minAge && now - st.mtimeMs < c.minAge) return; if (c.ext && !c.ext.test(p)) return; bytes += st.size; files++; }, b); if (b.denied) denied = true; }
  return { bytes, files, denied };
}
function removeEmpty(dir, root) {
  let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of ents) { if (!e.isDirectory() || e.isSymbolicLink() || KEEP_NAMES.test(e.name)) continue; const p = path.join(dir, e.name); if (isProject(p)) continue; removeEmpty(p, false); }
  if (!root) { try { if (!fs.readdirSync(dir).length) fs.rmdirSync(dir); } catch { /* */ } }
}
function cleanDirs(c, dirs) {
  let bytes = 0, files = 0, skipped = 0; const now = Date.now();
  for (const d of dirs) {
    if (!fs.existsSync(d)) continue;
    walk(d, (p, st) => { if (c.minAge && now - st.mtimeMs < c.minAge) return; if (c.ext && !c.ext.test(p)) return; try { fs.rmSync(p, { force: true }); bytes += st.size; files++; } catch { skipped++; } });
    removeEmpty(d, true);
  }
  return { bytes, files, skipped };
}

/* ---------- PowerShell como administrador (o Windows pergunta) ---------- */
async function elevated(body, ms = 300000) {
  const out = path.join(os.tmpdir(), 'kobi-elev-' + Date.now() + '.json');
  const full = `$ErrorActionPreference='SilentlyContinue'; $r=@{}; ${body}; $r | ConvertTo-Json -Compress -Depth 4 | Out-File -Encoding utf8 -LiteralPath '${out.replace(/'/g, "''")}'`;
  const enc = Buffer.from(full, 'utf16le').toString('base64');
  await ps(`try { Start-Process powershell.exe -Verb RunAs -WindowStyle Hidden -Wait -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-EncodedCommand','${enc}' -ErrorAction Stop } catch { 'cancel' }`, ms);
  try { const t = fs.readFileSync(out, 'utf8').replace(/^\uFEFF/, ''); fs.rmSync(out, { force: true }); return JSON.parse(t) || {}; } catch { return null; } // null = a pessoa não deu a permissão
}
const psq = (s) => "'" + String(s).replace(/'/g, "''") + "'";

/* ---------- diagnóstico ---------- */
async function snapshot() {
  const out = await ps(`$ErrorActionPreference='SilentlyContinue'
$a=@{}; Get-Process | % { $a[$_.Id]=$_.CPU }
Start-Sleep -Milliseconds 1200
$p = Get-Process | % { $c=0; if($a.ContainsKey($_.Id) -and $_.CPU -ne $null){$c=($_.CPU-$a[$_.Id])/1.2*100}; [pscustomobject]@{n=$_.ProcessName; c=[math]::Round($c,1); m=$_.WorkingSet64; x=$_.Path; w=[bool]($_.MainWindowHandle -ne 0)} }
function Approved($hive,$sub,$name){ $k="$hive\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\$sub"; $v=(Get-ItemProperty -LiteralPath $k -Name $name).$name; if($v -and ($v[0] -band 1)){ return $false }; return $true }
$s=@()
foreach($src in @(@('HKCU:','Run','HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'),@('HKLM:','Run','HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'),@('HKLM:','Run32','HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Run'))){
  $k=Get-Item -LiteralPath $src[2]; if(!$k){continue}
  foreach($n in $k.GetValueNames()){ if(!$n){continue}; $s += [pscustomobject]@{name=$n; cmd=[string]$k.GetValue($n); hive=$src[0].TrimEnd(':'); sub=$src[1]; on=(Approved $src[0] $src[1] $n)} }
}
$sh = New-Object -ComObject WScript.Shell
foreach($src in @(@('HKCU:',[Environment]::GetFolderPath('Startup')),@('HKLM:',[Environment]::GetFolderPath('CommonStartup')))){
  Get-ChildItem -LiteralPath $src[1] -File | ? { $_.Name -ne 'desktop.ini' } | % { $t=$_.FullName; if($_.Extension -eq '.lnk'){ $t=$sh.CreateShortcut($_.FullName).TargetPath }; $s += [pscustomobject]@{name=$_.Name; cmd=$t; hive=$src[0].TrimEnd(':'); sub='StartupFolder'; on=(Approved $src[0] 'StartupFolder' $_.Name)} }
}
$o = Get-CimInstance Win32_OperatingSystem
$cpu = (Get-CimInstance Win32_Processor | Measure-Object LoadPercentage -Average).Average
$rb = 0; try { $sa = New-Object -ComObject Shell.Application; foreach ($i in $sa.Namespace(10).Items()) { $rb += [double]$i.Size } } catch {}
$reboot = (Test-Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\WindowsUpdate\\Auto Update\\RebootRequired') -or (Test-Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Component Based Servicing\\RebootPending')
$temp = $null; try { $z = Get-CimInstance -Namespace root/wmi -ClassName MSAcpi_ThermalZoneTemperature -ErrorAction Stop | Select-Object -First 1; if ($z) { $temp = [math]::Round($z.CurrentTemperature / 10 - 273.15) } } catch {}
$pw = (powercfg /getactivescheme) -join ' '
$j = [pscustomobject]@{ p=$p; s=$s; up=((Get-Date) - $o.LastBootUpTime).TotalHours; cpu=$cpu; rb=$rb; reboot=$reboot; temp=$temp; pw=$pw; cores=[Environment]::ProcessorCount } | ConvertTo-Json -Depth 3 -Compress
# acentos (Desempenho Máximo, nomes de programas): sai tudo em ASCII (\\u00e1) e o Furana lê certo em qualquer página de código do Windows
[regex]::Replace($j, '[^\\x00-\\x7F]', { param($m) '\\u{0:x4}' -f [int][char]$m.Value })`, 60000);
  try { return JSON.parse(out.trim()); } catch { return null; }
}
const exeOf = (cmd) => { const s = String(cmd || '').trim(); const m = s.match(/^"([^"]+)"/) || s.match(/^(.+?\.exe)\b/i); return m ? m[1] : s; };
function power(pw) { const m = String(pw || '').match(/([0-9a-f]{8}-[0-9a-f-]{27})\s*\(([^)]*)\)/i); return m ? { guid: m[1].toLowerCase(), name: m[2] } : null; }

async function scan() {
  const t0 = Date.now();
  const snap = await snapshot();
  const C = cats().map((c) => ({ ...c, ...(c.recycle ? { bytes: Math.round((snap && snap.rb) || 0), files: 0 } : measure(c)) }));
  const memTotal = os.totalmem(), memFree = os.freemem(); const memPct = Math.round((1 - memFree / memTotal) * 100);
  let disk = null; try { const st = fs.statfsSync((process.env.SystemDrive || 'C:') + '\\'); disk = { free: st.bavail * st.bsize, total: st.blocks * st.bsize }; } catch { /* */ }
  const cores = (snap && snap.cores) || os.cpus().length || 1;
  const by = {}; const byPath = {};
  for (const x of [].concat((snap && snap.p) || [])) {
    const n = String(x.n || ''); if (!n) continue; const k = n.toLowerCase();
    const g = by[k] || (by[k] = { name: n, label: nice(n), mem: 0, cpu: 0, count: 0, exe: '', win: false });
    g.mem += Number(x.m) || 0; g.cpu += (Number(x.c) || 0) / cores; g.count++; if (!g.exe && x.x) g.exe = x.x; if (x.w) g.win = true;
    if (x.x) { const kp = String(x.x).toLowerCase(); byPath[kp] = (byPath[kp] || 0) + (Number(x.m) || 0); }
  }
  const procs = Object.values(by).map((g) => ({ ...g, cpu: Math.round(g.cpu * 10) / 10, closable: !SYSTEM.test(g.name) }));
  const heavy = procs.filter((g) => g.closable).sort((a, b) => b.mem - a.mem).slice(0, 12);
  const hot = procs.filter((g) => g.closable).sort((a, b) => b.cpu - a.cpu).filter((g) => g.cpu >= 3).slice(0, 5);
  const bg = heavy.filter((g) => !g.win && g.mem > 300e6).slice(0, 5); // pesados SEM janela aberta (rodando escondidos)
  const startup = [].concat((snap && snap.s) || []).filter((x) => x && x.name && !/^(SecurityHealth\w*|WindowsDefender|RtkAudUService|Windows Security)$/i.test(x.name)).map((x) => { const exe = exeOf(x.cmd); return { name: x.name, label: nice(path.basename(exe || x.name).replace(/\.(exe|lnk)$/i, '')) , cmd: x.cmd, exe, hive: x.hive, sub: x.sub, on: !!x.on, mem: byPath[String(exe).toLowerCase()] || 0, kobi: /^kobi\.exe$/i.test(path.basename(exe || '')) }; });
  const up = snap ? Math.round(snap.up) : Math.round(os.uptime() / 3600);
  const pw = power(snap && snap.pw);
  const junk = C.reduce((a, c) => a + (c.id !== 'recycle' && c.on ? c.bytes : 0), 0);

  let score = 100; const issues = [];
  const add = (sev, minus, icon, title, text, go) => { score -= minus; issues.push({ sev, icon, title, text, go }); };
  if (memPct >= 85) add('bad', 20, '🧠', `Memória quase cheia (${memPct}%)`, `Quem mais usa: ${heavy.slice(0, 3).map((h) => h.label).join(', ')}.`, 'procs');
  else if (memPct >= 70) add('warn', 8, '🧠', `Memória bem usada (${memPct}%)`, `Quem mais usa: ${heavy.slice(0, 3).map((h) => h.label).join(', ')}.`, 'procs');
  if (hot[0] && hot[0].cpu >= 15) add('warn', 8, '🔥', `${hot[0].label} está puxando o processador (${Math.round(hot[0].cpu)}%)`, 'Se não precisa dele agora, feche.', 'procs');
  if (bg.length) add('warn', 4, '👻', `${bg.length} programa(s) pesado(s) rodando escondido(s)`, bg.map((b) => `${b.label} (${fmt(b.mem)})`).join(', '), 'procs');
  if (junk >= 1e9) add('bad', 10, '🗑️', `${fmt(junk)} de lixo no PC`, 'Temporários, caches e relatórios de erro. Dá para apagar sem medo.', 'clean');
  else if (junk >= 2e8) add('warn', 5, '🗑️', `${fmt(junk)} de lixo no PC`, 'Dá para apagar sem medo.', 'clean');
  const son = startup.filter((s) => s.on).length;
  if (son >= 10) add('bad', 10, '🚀', `${son} programas abrem junto com o PC`, 'Isso deixa o PC lento para ligar. Desative os que você não usa sempre.', 'startup');
  else if (son >= 6) add('warn', 5, '🚀', `${son} programas abrem junto com o PC`, 'Desativar alguns deixa o PC ligar mais rápido.', 'startup');
  if (disk && disk.free / disk.total < 0.1) add('bad', 20, '💽', `Disco quase cheio (${fmt(disk.free)} livres)`, 'Com o disco cheio o PC fica muito lento.', 'clean');
  else if (disk && disk.free / disk.total < 0.2) add('warn', 8, '💽', `Disco ficando cheio (${fmt(disk.free)} livres)`, 'Vale liberar espaço.', 'clean');
  if (snap && snap.reboot) add('warn', 6, '🔄', 'O Windows está esperando reiniciar', 'Tem atualização instalada que só termina reiniciando.', 'perf');
  else if (up >= 72) add('warn', 5, '🔄', `Ligado há ${Math.round(up / 24)} dias sem reiniciar`, 'Reiniciar de vez em quando deixa o PC mais esperto.', 'perf');
  if (snap && snap.temp && snap.temp >= 85) add('bad', 10, '🌡️', `Esquentando (${snap.temp} °C)`, 'Veja se as saídas de ar estão livres.', null);
  score = Math.max(5, Math.min(100, score));
  return { ms: Date.now() - t0, score, issues, memPct, memUsed: memTotal - memFree, memTotal, cpu: snap && snap.cpu != null ? Math.round(snap.cpu) : null, disk, up, reboot: !!(snap && snap.reboot), temp: snap ? snap.temp : null, power: pw, heavy, hot, startup, cats: C.map(({ dirs, ...c }) => ({ ...c, ext: undefined })), recycle: Math.round((snap && snap.rb) || 0) };
}

/* ---------- ações ---------- */
async function running(proc) { const o = await run('tasklist.exe', ['/FI', `IMAGENAME eq ${proc}.exe`, '/NH', '/FO', 'CSV'], 8000); return o.toLowerCase().includes(`"${proc}.exe"`); }
async function clean(ids) {
  const want = new Set(ids || []); const all = cats().filter((c) => want.has(c.id));
  let bytes = 0, files = 0, skipped = 0; const notes = []; let adminDenied = false;
  for (const c of all.filter((c) => !c.admin && !c.recycle)) {
    if (c.browsers) {
      for (const b of BROWSERS) {
        const dirs = b.dirs().filter((d) => fs.existsSync(d)); if (!dirs.length) continue;
        if (await running(b.proc)) { notes.push(`Feche o ${b.name} para limpar o cache dele`); continue; }
        const r = cleanDirs(c, dirs); bytes += r.bytes; files += r.files; skipped += r.skipped;
      }
    } else { const r = cleanDirs(c, c.dirs); bytes += r.bytes; files += r.files; skipped += r.skipped; }
  }
  const adm = all.filter((c) => c.admin);
  if (adm.length) {
    const jobs = adm.flatMap((c) => c.dirs.map((d) => `$J+=,@(${psq(d)},${Math.round((c.minAge || 0) / 1000)},${psq(c.ext ? 'log|cab' : '')})`)).join('; ');
    const r = await elevated(`$r.freed=0; $r.files=0; $now=Get-Date; $J=@(); ${jobs}
foreach($j in $J){ $p=$j[0]; if(!(Test-Path -LiteralPath $p)){continue}
  Get-ChildItem -LiteralPath $p -Recurse -Force -File | ? { ($now - $_.LastWriteTime).TotalSeconds -ge $j[1] -and (-not $j[2] -or $_.Extension -match ('^\\.(' + $j[2] + ')$')) } | % { $l=$_.Length; try { Remove-Item -LiteralPath $_.FullName -Force -ErrorAction Stop; $r.freed+=$l; $r.files++ } catch {} }
  Get-ChildItem -LiteralPath $p -Recurse -Force -Directory | Sort-Object { $_.FullName.Length } -Descending | % { if(-not (Get-ChildItem -LiteralPath $_.FullName -Force)){ try { Remove-Item -LiteralPath $_.FullName -Force -ErrorAction Stop } catch {} } } }`);
    if (!r) { adminDenied = true; notes.push('Sem a permissão do Windows: pulei os temporários do Windows, Prefetch e relatórios de erro'); }
    else { bytes += Number(r.freed) || 0; files += Number(r.files) || 0; }
  }
  let recycled = 0;
  if (want.has('recycle')) { const before = Number((await ps(`$s=0; try { $sa = New-Object -ComObject Shell.Application; foreach ($i in $sa.Namespace(10).Items()) { $s += [double]$i.Size } } catch {}; $s`)).trim()) || 0; await ps('Clear-RecycleBin -Force -ErrorAction SilentlyContinue'); recycled = before; bytes += before; }
  return { bytes, files, skipped, notes, adminDenied, recycled };
}
async function setStartup(item, on) {
  if (!item || !item.name || !/^(HKCU|HKLM)$/.test(item.hive) || !/^(Run|Run32|StartupFolder)$/.test(item.sub)) return { ok: false };
  const key = `${item.hive}\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\${item.sub}`;
  const data = (on ? '02' : '03') + '0000000000000000000000';
  if (item.hive === 'HKCU') { await run('reg.exe', ['add', key, '/v', item.name, '/t', 'REG_BINARY', '/d', data, '/f'], 10000); }
  else { const r = await elevated(`& reg.exe add ${psq(key)} /v ${psq(item.name)} /t REG_BINARY /d ${data} /f | Out-Null; $r.ok=$true`, 120000); if (!r) return { ok: false, denied: true }; }
  const chk = await ps(`$o=Get-ItemProperty -LiteralPath ${psq(key.replace(/^(HK..)/, '$1:'))} -ErrorAction SilentlyContinue; $v=$o.${psq(item.name)}; if($v){$v[0]}else{2}`);
  const b = Number(String(chk).trim()); return { ok: on ? !(b & 1) : !!(b & 1) };
}
const HIGH = '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c';
async function powerSet(target) {
  const cur = power(await run('powercfg.exe', ['/getactivescheme']));
  let guid = target;
  if (target === 'high') {
    const list = await run('powercfg.exe', ['/list']);
    const m = list.match(/([0-9a-f]{8}-[0-9a-f-]{27})\s*\((Alto desempenho|High performance|Desempenho máximo|Ultimate Performance)\)/i);
    guid = m ? m[1] : null;
    if (!guid) { const d = await run('powercfg.exe', ['-duplicatescheme', HIGH]); const g = d.match(/[0-9a-f]{8}-[0-9a-f-]{27}/i); guid = g ? g[0] : null; }
    if (!guid) return { ok: false, msg: 'Este PC não tem o plano "Alto desempenho".' };
  } else if (target === 'ultimate') { // "Desempenho máximo": escondido no Windows, a gente cria uma cópia
    const list = await run('powercfg.exe', ['/list']);
    const m = list.match(/([0-9a-f]{8}-[0-9a-f-]{27})\s*\((Desempenho m.{1,2}ximo|Ultimate Performance)\)/i);
    guid = m ? m[1] : null;
    if (!guid) { const d = await run('powercfg.exe', ['-duplicatescheme', 'e9a42b02-d5df-448d-aa00-03f14749eb61']); const g = d.match(/[0-9a-f]{8}-[0-9a-f-]{27}/i); guid = g ? g[0] : null; }
    if (!guid) return { ok: false };
  }
  if (!/^[0-9a-f-]{36}$/i.test(String(guid))) return { ok: false };
  await run('powercfg.exe', ['/setactive', guid]);
  const now = power(await run('powercfg.exe', ['/getactivescheme']));
  return { ok: !!now && now.guid === guid.toLowerCase(), prev: cur, now };
}
async function trimMemory() {
  const before = 1 - os.freemem() / os.totalmem();
  await ps(`Add-Type -Namespace K -Name W -MemberDefinition '[DllImport("psapi.dll")] public static extern bool EmptyWorkingSet(IntPtr h);'
Get-Process | ? { $_.Id -ne $PID } | % { try { [void][K.W]::EmptyWorkingSet($_.Handle) } catch {} }`, 60000);
  await new Promise((r) => setTimeout(r, 1500));
  const after = 1 - os.freemem() / os.totalmem();
  return { before: Math.round(before * 100), after: Math.round(after * 100), freed: Math.max(0, Math.round((before - after) * os.totalmem())) };
}
/* ---------- atualizar programas (winget, que já vem no Windows 10/11) ---------- */
const runCode = (cmd, args, ms) => new Promise((res) => execFile(cmd, args, { windowsHide: true, timeout: ms, maxBuffer: 32e6 }, (e, out) => res({ code: e ? (typeof e.code === 'number' ? e.code : -1) : 0, out: String(out || '') })));
const WG_OK = /^[\w.+-]{2,120}$/;
async function upgradesList() {
  const r = await runCode('winget.exe', ['upgrade', '--accept-source-agreements', '--disable-interactivity'], 120000);
  if (r.code === -1 && !r.out) return null; // sem winget
  const L = r.out.split(/\r?\n/).map((l) => l.replace(/^.*\r/, ''));
  const dash = L.findIndex((l) => /^-{10,}/.test(l.trim())); if (dash < 1) return [];
  const head = L[dash - 1]; const cols = []; head.replace(/\S+/g, (m, i) => { cols.push(i); return m; });
  if (cols.length < 4) return [];
  const out = [];
  for (const l of L.slice(dash + 1)) {
    if (!l.trim() || /^\d+\s/.test(l.trim()) && !l.includes('  ')) break;
    const cut = (a, b) => l.slice(cols[a], b == null ? undefined : cols[b]).trim();
    const it = { name: cut(0, 1), id: cut(1, 2), cur: cut(2, 3), avail: cut(3, 4) };
    if (!WG_OK.test(it.id) || !it.avail || /kobi|^Microsoft\.AppInstaller$/i.test(it.id)) continue; // o AppInstaller é o próprio winget
    out.push(it);
  }
  return out;
}
async function upgradeOne(id) {
  if (!WG_OK.test(String(id))) return { ok: false };
  const r = await runCode('winget.exe', ['upgrade', '--id', id, '-e', '--silent', '--accept-package-agreements', '--accept-source-agreements', '--disable-interactivity'], 900000);
  return { ok: r.code === 0 };
}
/* ---------- Pro Max: ajustes do Windows para desempenho. Guarda o valor antigo de tudo para dar para desfazer ---------- */
const psEnc = (script, ms) => run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], ms);
const b64 = (o) => Buffer.from(JSON.stringify(o), 'utf8').toString('base64');
const MM = 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile';
const PM_USER = [ // [chave, nome, tipo, valor]
  ['HKCU:\\Control Panel\\Desktop', 'MenuShowDelay', 'String', '0'],
  ['HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize', 'EnableTransparency', 'DWord', 0],
  ['HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced', 'TaskbarAnimations', 'DWord', 0],
  ['HKCU:\\Software\\Microsoft\\Windows\\DWM', 'EnableAeroPeek', 'DWord', 0],
  ['HKCU:\\Software\\Microsoft\\GameBar', 'AutoGameModeEnabled', 'DWord', 1],
  ['HKCU:\\Software\\Microsoft\\GameBar', 'AllowAutoGameMode', 'DWord', 1],
  ['HKCU:\\System\\GameConfigStore', 'GameDVR_Enabled', 'DWord', 0],
  ['HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\GameDVR', 'AppCaptureEnabled', 'DWord', 0],
  ['HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Serialize', 'StartupDelayInMSec', 'DWord', 0],
  ['HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager', 'SubscribedContent-338389Enabled', 'DWord', 0],
  ['HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager', 'SystemPaneSuggestionsEnabled', 'DWord', 0],
  ['HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager', 'SoftLandingEnabled', 'DWord', 0],
].map(([p, n, t, v]) => ({ p, n, t, v }));
const PM_ADMIN = [
  [MM, 'NetworkThrottlingIndex', 'DWord', -1],
  [MM, 'SystemResponsiveness', 'DWord', 10],
  [MM + '\\Tasks\\Games', 'GPU Priority', 'DWord', 8],
  [MM + '\\Tasks\\Games', 'Priority', 'DWord', 6],
  [MM + '\\Tasks\\Games', 'Scheduling Category', 'String', 'High'],
  [MM + '\\Tasks\\Games', 'SFIO Priority', 'String', 'High'],
  ['HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers', 'HwSchMode', 'DWord', 2],
  ['HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power\\PowerThrottling', 'PowerThrottlingOff', 'DWord', 1],
].map(([p, n, t, v]) => ({ p, n, t, v }));
// animações do Windows: [ler, mudar] (SystemParametersInfo). 72/73 = minimizar/maximizar janelas
const PM_SPI = [[0x1042, 0x1043], [0x1002, 0x1003], [0x1004, 0x1005], [0x1006, 0x1007], [0x1012, 0x1013], [0x1014, 0x1015], [0x1016, 0x1017], [0x101A, 0x101B], [0x1024, 0x1025], [72, 73]].map(([g, s]) => ({ g, s, v: 0 }));
const REG_PS = (list) => `$L=@((ConvertFrom-Json ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${b64(list)}')))) | % { $_ }); $old=@()
foreach($i in $L){ $o=$null; try{ $o=(Get-ItemProperty -LiteralPath $i.p -Name $i.n -ErrorAction Stop).($i.n) }catch{}
  $old += [pscustomobject]@{p=$i.p;n=$i.n;t=$i.t;v=$o}
  try{ if($i.v -eq $null){ Remove-ItemProperty -LiteralPath $i.p -Name $i.n -ErrorAction Stop } else { if(-not (Test-Path -LiteralPath $i.p)){ New-Item -Path $i.p -Force | Out-Null }; $v=$i.v; if($i.t -eq 'DWord' -and [double]$v -gt 2147483647){ $v=[int]([double]$v-4294967296) }; New-ItemProperty -LiteralPath $i.p -Name $i.n -PropertyType $i.t -Value $v -Force -ErrorAction Stop | Out-Null } }catch{} }`;
const SPI_PS = (list) => `Add-Type -Namespace K -Name P -MemberDefinition '[DllImport("user32.dll")] public static extern bool SystemParametersInfo(uint a, uint b, int[] c, uint d); [DllImport("user32.dll", EntryPoint="SystemParametersInfo")] public static extern bool S2(uint a, uint b, IntPtr c, uint d);'
$S=@((ConvertFrom-Json ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${b64(list)}')))) | % { $_ }); $sold=@()
foreach($x in $S){ if($x.g -eq 72){ $a=[int[]](8,0); [void][K.P]::SystemParametersInfo(72,8,$a,0); $sold += [pscustomobject]@{g=72;s=73;v=$a[1]}; $b=[int[]](8,[int]$x.v); [void][K.P]::SystemParametersInfo(73,8,$b,3) }
  else { $a=[int[]](0); [void][K.P]::SystemParametersInfo([uint32]$x.g,0,$a,0); $sold += [pscustomobject]@{g=$x.g;s=$x.s;v=$a[0]}; [void][K.P]::S2([uint32]$x.s,0,[IntPtr]([int]$x.v),3) } }`;
const arr = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);
async function applyUser(reg, spi) {
  const out = await psEnc(`$ErrorActionPreference='SilentlyContinue'\n${REG_PS(reg)}\n${SPI_PS(spi)}\n@{reg=@($old);spi=@($sold)} | ConvertTo-Json -Compress -Depth 4`, 60000);
  try { const j = JSON.parse(out.slice(out.indexOf('{'))); return { reg: arr(j.reg), spi: arr(j.spi) }; } catch { return null; }
}
async function applyAdmin(list) { const r = await elevated(`${REG_PS(list)}; $r.old=@($old)`, 120000); return r ? arr(r.old) : null; }
const PWR_TWEAKS = [ // só na tomada (AC), dentro do plano novo
  ['SUB_PROCESSOR', 'PROCTHROTTLEMIN', 100, 'ac'],
  ['2a737441-1930-4402-8d77-b2bebba308a3', '48e6b7a6-50f5-4782-a5d4-53bb8f07e226', 0, 'ac'], // suspensão seletiva USB
  ['501a4d13-42af-4429-9fd1-a8218c268e20', 'ee12f906-d277-404b-b6da-e5fa1a576df5', 0, 'ac'], // economia do PCI Express
  ['SUB_DISK', 'DISKIDLE', 0, 'ac'],
  ['SUB_ENERGYSAVER', 'ESBATTTHRESHOLD', 0, 'dc'], // economia de bateria não liga sozinha
];
async function proMax() {
  const user = await applyUser(PM_USER, PM_SPI);
  let pw = await powerSet('ultimate'); if (!pw.ok) pw = await powerSet('high');
  if (pw.ok) { for (const [s, k, v, m] of PWR_TWEAKS) await run('powercfg.exe', [m === 'ac' ? '/setacvalueindex' : '/setdcvalueindex', 'scheme_current', s, k, String(v)], 10000); await run('powercfg.exe', ['/setactive', 'scheme_current'], 10000); }
  const admin = await applyAdmin(PM_ADMIN);
  return { ok: !!user, user, admin, adminDenied: !admin, power: pw };
}
async function proMaxUndo(saved) {
  if (!saved) return { ok: false };
  const okUser = saved.user ? await applyUser(saved.user.reg || [], saved.user.spi || []) : true;
  const okAdm = saved.admin && saved.admin.length ? await applyAdmin(saved.admin) : true;
  return { ok: !!okUser, adminDenied: !okAdm };
}
// drivers pelo Windows Update (o mesmo que o Windows instalaria). Procurar não precisa de permissão; instalar pede uma vez
const WU_SEARCH = `$s=New-Object -ComObject Microsoft.Update.Session; $q=$s.CreateUpdateSearcher(); $res=$q.Search("IsInstalled=0 and Type='Driver' and IsHidden=0"); $lim=(Get-Date).AddYears(-2); $U=@($res.Updates | ? { $_.DriverVerDate -gt $lim })`; // driver velho pode trocar um mais novo por um antigo: fica de fora
async function driversList() {
  const out = await psEnc(`$ErrorActionPreference='SilentlyContinue'; ${WU_SEARCH}; ConvertTo-Json -Compress -InputObject @($U | % { $_.Title })`, 600000);
  const t = out.trim(); if (!t) return []; try { const j = JSON.parse(t.slice(t.search(/[[{"]/))); return arr(j).map(String); } catch { return null; }
}
async function driversInstall(ids) {
  // componentes (Visual C++, .NET…) e drivers juntos, com UMA permissão só: instalador de componente pedindo permissão sozinho fica escondido e trava
  // ids: [{id, name}] (ou só o id). O progresso vai para um arquivo que a tela lê (progress)
  const W = (Array.isArray(ids) ? ids : []).map((x) => (typeof x === 'string' ? { id: x, name: x } : x)).filter((x) => x && WG_OK.test(String(x.id))).slice(0, 20);
  for (const x of W) wgSize(x.id); // tamanho de cada instalador, para a porcentagem
  try { fs.rmSync(PROG, { force: true }); } catch { /* */ }
  const r = await elevated(`$P=${psq(PROG)}
  function Prog($k,$n,$name,$ph,$kind,$id,$size){ $o=@{k=$k;n=$n;name=[string]$name;ph=$ph;kind=$kind;id=$id;size=[int64]$size;t=[DateTimeOffset]::Now.ToUnixTimeMilliseconds()}; [IO.File]::WriteAllText($P, ($o | ConvertTo-Json -Compress)) }
  Prog 0 0 'Procurando drivers no Windows Update' 'procurando' 'wu' '' 0
  ${WU_SEARCH}
  $W=New-Object System.Collections.ArrayList; ${W.map((x) => `[void]$W.Add(@(${psq(x.id)},${psq(String(x.name || x.id).slice(0, 120))}));`).join(' ')} $n=$W.Count+$U.Count; $k=0; $r.wg=@(); $r.names=@(); $r.res=@()
  foreach($w in $W){ $k++; Prog $k $n $w[1] 'baixando' 'wg' $w[0] 0
    $p=Start-Process winget.exe -ArgumentList 'upgrade','--id',$w[0],'-e','--silent','--accept-package-agreements','--accept-source-agreements','--disable-interactivity' -WindowStyle Hidden -PassThru
    if(-not $p.WaitForExit(600000)){ try{ $p.Kill() }catch{}; $r.wg += -1 } else { $r.wg += [int]$p.ExitCode } }
  foreach($u in $U){ $k++; if(-not $u.EulaAccepted){ $u.AcceptEula() }; $c=New-Object -ComObject Microsoft.Update.UpdateColl; [void]$c.Add($u)
    Prog $k $n $u.Title 'baixando' 'wu' '' ([int64]$u.MaxDownloadSize); $d=$s.CreateUpdateDownloader(); $d.Updates=$c; [void]$d.Download()
    Prog $k $n $u.Title 'instalando' 'wu' '' ([int64]$u.MaxDownloadSize); $i=$s.CreateUpdateInstaller(); $i.Updates=$c; $ir=$i.Install()
    $r.names += $u.Title; $r.res += [int]$ir.ResultCode; if($ir.RebootRequired){ $r.reboot=$true } }
  Prog $k $n '' 'fim' '' '' 0; $r.ok=$true`, 2700000);
  try { fs.rmSync(PROG, { force: true }); } catch { /* */ }
  if (!r) return { ok: false, denied: true };
  const names = arr(r.names), res = arr(r.res), wgc = arr(r.wg);
  return { ok: true, reboot: !!r.reboot, items: names.map((n, k) => ({ name: n, ok: res[k] === 2 || res[k] === 3 })), comps: W.map((x, k) => ({ id: x.id, ok: wgc[k] === 0 })) }; // 2 = ok, 3 = ok com avisos
}
/* ---------- progresso ao vivo de driversInstall: item, fase e quanto já baixou ---------- */
const PROG = path.join(os.tmpdir(), 'kobi-pcopt-prog.json');
const SIZES = {}; // id do winget -> tamanho do instalador
async function wgSize(id) {
  if (id in SIZES) return SIZES[id]; SIZES[id] = 0;
  try {
    const o = (await runCode('winget.exe', ['show', '--id', id, '-e', '--accept-source-agreements', '--disable-interactivity'], 60000)).out;
    const u = (o.match(/https?:\/\/[^\s"'<>]+/g) || []).reverse().find((x) => /\.(exe|msi|msix|msixbundle|appx|zip|cab)(\?|$)/i.test(x));
    if (u) { const r = await fetch(u, { method: 'HEAD', redirect: 'follow' }); SIZES[id] = Number(r.headers.get('content-length')) || 0; }
  } catch { /* sem tamanho: a tela mostra só os MB baixados */ }
  return SIZES[id];
}
function bytesSince(dir, t0) {
  let b = 0;
  const w = (d, dep) => { if (dep > 5) return; let es = []; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of es) { const p = path.join(d, e.name); if (e.isDirectory()) w(p, dep + 1); else if (e.isFile()) { try { const st = fs.statSync(p); if (st.mtimeMs >= t0 - 3000) b += st.size; } catch { /* */ } } } };
  w(dir, 0); return b;
}
let LAST = { id: null, got: -1, t: 0 };
function progress() {
  let j; try { j = JSON.parse(fs.readFileSync(PROG, 'utf8').replace(/^﻿/, '')); } catch { return null; }
  const now = Date.now(), out = { k: j.k, n: j.n, name: j.name, ph: j.ph, t: j.t, size: j.size || 0 };
  if (j.kind === 'wg' && j.ph === 'baixando') {
    const size = SIZES[j.id] || 0, got = bytesSince(path.join(os.tmpdir(), 'WinGet'), j.t);
    if (LAST.id !== j.id || got > LAST.got) LAST = { id: j.id, got, t: now };
    out.got = got; out.size = size;
    // baixou tudo, ou o arquivo parou de crescer: agora é o instalador rodando
    if ((size && got >= size * 0.98) || (got > 0 && now - LAST.t > 4000) || (!got && now - j.t > 25000)) out.ph = 'instalando';
    else if (size) out.pct = Math.min(99, Math.round((got / size) * 100));
  }
  return out;
}
async function flushDns() { const r = await runCode('ipconfig.exe', ['/flushdns'], 15000); return { ok: r.code === 0 }; }
async function closeApp(name, force) { if (!name || SYSTEM.test(name)) return { ok: false }; return pcscan.closeApp(name, force); }

/* ---------- Otimização WinUtil (Chris Titus): os ajustes recomendados do WinUtil, rodando no Windows PowerShell ----------
   O WinUtil é grátis e de código aberto (licença MIT): https://github.com/ChrisTitusTech/winutil
   Segurança: o Furana baixa SEMPRE a mesma versão e confere a impressão digital (SHA-256) antes de rodar; se o arquivo vier
   diferente (site invadido, versão trocada), não roda nada.
   Ajustes = o "Standard" do WinUtil MENOS "apagar a pasta TEMP inteira" (em 06/12/2026 esse passo apagou pastas de trabalho
   no PC do dono). No lugar dele, o Furana faz a limpeza segura dele (temporários com mais de 1 dia; pastas de projeto ficam). */
const WINUTIL = { versao: '26.11.13', url: 'https://github.com/ChrisTitusTech/winutil/releases/download/26.11.13/winutil.ps1', sha256: 'e9d05a59d564b4fbb61fcfa1a594504a0f81e8d27c787119e72a99b57ddbe66d' };
const WINUTIL_AJUSTES = ['WPFTweaksRestorePoint', 'WPFTweaksActivity', 'WPFTweaksConsumerFeatures', 'WPFTweaksDisableExplorerAutoDiscovery', 'WPFTweaksWPBT', 'WPFTweaksLocation', 'WPFTweaksServices', 'WPFTweaksTelemetry', 'WPFTweaksDeliveryOptimization', 'WPFTweaksDiskCleanup', 'WPFTweaksEndTaskOnTaskbar'];
let WU = { fase: 'parado' }; // parado | baixando | permissao | rodando | limpando | fim
const WU_ATIVO = ['baixando', 'permissao', 'rodando', 'limpando'];
// o script que roda como administrador, numa janela do PowerShell que a pessoa vê; grava status.json para o Furana saber quando acabou
function winutilScript(nome) {
  return [
    '$ErrorActionPreference = "Continue"',
    '$dir = Split-Path -Parent $MyInvocation.MyCommand.Path',
    '$st = Join-Path $dir "status.json"',
    'function Fase([string]$f, $c) { [IO.File]::WriteAllText($st, (@{ fase = $f; code = $c; t = [DateTimeOffset]::Now.ToUnixTimeMilliseconds() } | ConvertTo-Json -Compress)) }',
    'try { $Host.UI.RawUI.WindowTitle = "Furana - Otimização WinUtil (não feche esta janela)" } catch {}',
    'Write-Host ""',
    'Write-Host "  KOBI  |  Otimização WinUtil (Chris Titus)" -ForegroundColor Green',
    'Write-Host "  Aplicando os ajustes recomendados. Não feche esta janela." -ForegroundColor Green',
    'Write-Host "  Ela fecha sozinha quando terminar (leva uns 5 a 10 minutos)." -ForegroundColor Green',
    'Write-Host ""',
    'Fase "rodando" $null',
    '$code = 1',
    'try {',
    '  $global:LASTEXITCODE = $null',
    '  $null = & (Join-Path $dir "' + nome + '") -Config (Join-Path $dir "kobi-ajustes.json")',
    '  $code = if ($global:LASTEXITCODE -is [int]) { $global:LASTEXITCODE } else { 0 }',
    '} catch { Write-Host ("  Erro: " + $_.Exception.Message) -ForegroundColor Red; $code = 1 }',
    'Fase "fim" $code',
    'Write-Host ""',
    'if ($code -eq 0) { Write-Host "  Pronto! Pode voltar para o Furana. Esta janela fecha em 10 segundos." -ForegroundColor Green; Start-Sleep -Seconds 10 }',
    'else { Write-Host ("  Terminou com avisos (código " + $code + "). Esta janela fecha em 30 segundos.") -ForegroundColor Yellow; Start-Sleep -Seconds 30 }',
    'exit $code',
  ].join('\r\n');
}
// o log desta rodada: o arquivo mais novo em %LOCALAPPDATA%\winutil\logs criado depois que a pessoa deu o "Sim"
function winutilLog() {
  try {
    const d = path.join(L(), 'winutil', 'logs');
    const f = fs.readdirSync(d).filter((n) => /^winutil_.*\.log$/i.test(n)).map((n) => ({ f: path.join(d, n), t: fs.statSync(path.join(d, n)).mtimeMs })).sort((a, b) => b.t - a.t)[0];
    return f && f.t >= (WU.t1 || WU.t0 || 0) - 5000 ? f.f : null;
  } catch { return null; }
}
// lê o log do WinUtil: quais ajustes já terminaram, qual está rodando e a última linha
function winutilFeitos() {
  const f = winutilLog(); if (!f) return { feitos: [] };
  try {
    const txt = fs.readFileSync(f, 'utf8');
    const feitos = [...new Set([...txt.matchAll(/Apply tweak completed: (WPFTweaks\w+)/g)].map((m) => m[1]))];
    const atual = [...txt.matchAll(/Apply tweak: (WPFTweaks\w+)/g)].map((m) => m[1]).pop() || null;
    const ult = (txt.trim().split(/\r?\n/).pop() || '').replace(/^\[[^\]]*\]\s*\[[A-Z]+\]\s*/, '').slice(0, 160);
    return { feitos, atual: atual && !feitos.includes(atual) ? atual : null, linha: ult };
  } catch { return { feitos: [] }; }
}
async function winutil(dir) {
  if (!IS_WIN) return { fase: 'fim', ok: false, erro: 'windows' };
  if (WU_ATIVO.includes(WU.fase)) return { fase: 'fim', ok: false, erro: 'rodando' };
  WU = { fase: 'baixando', t0: Date.now() };
  try {
    fs.mkdirSync(dir, { recursive: true });
    const nome = 'kobi-winutil-' + WINUTIL.versao + '.ps1', arq = path.join(dir, nome);
    const sha = (b) => require('crypto').createHash('sha256').update(b).digest('hex');
    let buf = null; try { buf = fs.readFileSync(arq); } catch { /* ainda não baixou */ }
    if (!buf || sha(buf) !== WINUTIL.sha256) {
      const r = await fetch(WINUTIL.url, { redirect: 'follow' }).catch(() => null);
      if (!r || !r.ok) return (WU = { fase: 'fim', ok: false, erro: 'download' });
      buf = Buffer.from(await r.arrayBuffer());
      if (sha(buf) !== WINUTIL.sha256) return (WU = { fase: 'fim', ok: false, erro: 'hash' });
      fs.writeFileSync(arq, buf);
    }
    fs.writeFileSync(path.join(dir, 'kobi-ajustes.json'), JSON.stringify(WINUTIL_AJUSTES)); // formato do WinUtil: lista simples, numa linha
    const st = path.join(dir, 'status.json'); fs.rmSync(st, { force: true });
    const wrap = path.join(dir, 'kobi-otimizar.ps1'); fs.writeFileSync(wrap, '﻿' + winutilScript(nome), 'utf8'); // com BOM: o PowerShell 5.1 lê os acentos certo
    WU = { ...WU, fase: 'permissao', t1: Date.now() };
    const out = await ps(`try { $p = Start-Process powershell.exe -Verb RunAs -Wait -PassThru -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-File',${psq('"' + wrap + '"')} -ErrorAction Stop; 'codigo:' + $p.ExitCode } catch { 'cancel' }`, 3 * 3600 * 1000);
    let s = {}; try { s = JSON.parse(fs.readFileSync(st, 'utf8').replace(/^﻿/, '')); } catch { /* o script nem começou */ }
    if (!s.fase) return (WU = { fase: 'fim', ok: false, erro: /cancel/.test(out) ? 'negado' : 'falha' });
    const code = s.fase === 'fim' ? Number(s.code) : Number((out.match(/codigo:(-?\d+)/) || [])[1]);
    const t0 = WU.t0, t1 = WU.t1; WU = { fase: 'limpando', t0, t1 };
    const feitos = winutilFeitos().feitos;
    const limpo = await inChild('clean', ['usertemp']).catch(() => null);
    return (WU = { fase: 'fim', ok: code === 0, code: Number.isFinite(code) ? code : null, t0, t1, ms: Date.now() - t0, limpo: (limpo && limpo.bytes) || 0, feitos });
  } catch (e) { return (WU = { fase: 'fim', ok: false, erro: 'falha', msg: String((e && e.message) || e).slice(0, 200) }); }
}
function winutilStatus(dir) {
  const r = { fase: WU.fase, ok: WU.ok, erro: WU.erro, code: WU.code, limpo: WU.limpo, ms: WU.t0 ? (WU.ms || Date.now() - WU.t0) : 0, total: WINUTIL_AJUSTES.length, versao: WINUTIL.versao };
  if (WU.fase === 'permissao') { try { const s = JSON.parse(fs.readFileSync(path.join(dir, 'status.json'), 'utf8').replace(/^﻿/, '')); if (s.fase) r.fase = 'rodando'; } catch { /* ainda esperando o "Sim" */ } }
  if (r.fase === 'rodando') Object.assign(r, winutilFeitos());
  if (r.fase === 'fim' || r.fase === 'limpando') r.feitos = WU.feitos || winutilFeitos().feitos;
  return r;
}

// varrer milhares de arquivos trava quem roda: faz num processo separado (o Furana continua leve)
function inChild(cmd, arg) {
  const { spawn } = require('child_process');
  return new Promise((res) => {
    const ch = spawn(process.execPath, [__filename, cmd, JSON.stringify(arg || null)], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, windowsHide: true });
    let out = ''; ch.stdout.on('data', (d) => { out += d; });
    const t = setTimeout(() => { try { ch.kill(); } catch { /* */ } }, 600000);
    ch.on('close', () => { clearTimeout(t); try { res(JSON.parse(out.slice(out.indexOf('{')))); } catch { res(null); } });
    ch.on('error', () => { clearTimeout(t); res(null); });
  });
}
module.exports = { scan: () => inChild('scan'), clean: (ids) => inChild('clean', ids), setStartup, powerSet, trimMemory, closeApp, upgradesList, upgradeOne, flushDns, driversList, driversInstall, progress, proMax, proMaxUndo, winutil, winutilStatus, IS_WIN };
if (require.main === module) {
  const [cmd, arg] = process.argv.slice(2);
  (cmd === 'clean' ? clean(JSON.parse(arg || '[]')) : scan()).then((r) => { process.stdout.write(JSON.stringify(r)); process.exit(0); }, (e) => { process.stdout.write(JSON.stringify({ error: String(e && e.message || e) })); process.exit(1); });
}
