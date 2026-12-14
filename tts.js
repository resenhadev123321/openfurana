// Voz neural gratuita e offline (Piper, código aberto). Baixa sob demanda e sintetiza WAV.
const { app } = require('electron');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn, execFile } = require('child_process');

const PIPER_ZIP = 'https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_windows_amd64.zip';
const HF = 'https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/pt/pt_BR/';
const HF_PT = 'https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/pt/';
const VOICES = {
  cadu: { name: 'Cadu', file: 'cadu/medium/pt_BR-cadu-medium', desc: 'Jovem e simpático' },
  faber: { name: 'Faber', file: 'faber/medium/pt_BR-faber-medium', desc: 'Claro e calmo' },
  jeff: { name: 'Jeff', file: 'jeff/medium/pt_BR-jeff-medium', desc: 'Animado' },
  edresson: { name: 'Edresson', file: 'edresson/low/pt_BR-edresson-low', desc: 'Leve e rápido' },
  // voz de Portugal (o nome do arquivo tem "ã": no PC salvamos com um nome simples, sem acento)
  tuga: { name: 'Tuga', file: 'tugao/medium/pt_PT-tugao-medium', url: HF_PT + 'pt_PT/tug%C3%A3o/medium/pt_PT-tug%C3%A3o-medium', desc: 'Sotaque de Portugal' },
  // 4.9.30: voz Microsoft Antonio (serviço "Ler em voz alta" do Edge, uso não oficial). Não baixa nada, precisa de internet,
  // funciona também no Mac/Linux. Se a Microsoft bloquear, synth() falha e o voice.js fala com a voz padrão.
  antonio: { name: 'Antonio', online: true, edge: 'pt-BR-AntonioNeural', desc: 'Estilo Furana (precisa de internet)' },
};
const EDGE_RATE = 25; // o Antonio normal fala devagar: +25% por padrão (pedido do dono)
const xmlEsc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
let edgeLib = null;
function synthEdge(text, v, lengthScale) {
  return new Promise((resolve, reject) => {
    let tts = null, done = false; const bufs = [];
    const fin = (err) => { if (done) return; done = true; clearTimeout(to); try { tts && tts.close(); } catch { /* */ } if (err) reject(err); else { const b = Buffer.concat(bufs); if (b.length < 500) reject(new Error('a voz online não respondeu')); else resolve(b); } };
    const to = setTimeout(() => fin(new Error('a voz online demorou demais (sem internet?)')), 8000);
    (async () => {
      edgeLib = edgeLib || require('msedge-tts');
      const pct = Math.max(-50, Math.min(100, Math.round((1 / (lengthScale || 1) - 1) * 100) + EDGE_RATE));
      tts = new edgeLib.MsEdgeTTS();
      await tts.setMetadata(v.edge, edgeLib.OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
      const { audioStream } = tts.toStream(xmlEsc(String(text || '').replace(/\s+/g, ' ').trim()), { rate: (pct >= 0 ? '+' : '') + pct + '%' });
      audioStream.on('data', (d) => bufs.push(Buffer.from(d)));
      audioStream.on('end', () => fin());
      audioStream.on('close', () => fin());
      audioStream.on('error', (e) => fin(new Error('voz online: ' + ((e && e.message) || e))));
    })().catch((e) => fin(new Error('voz online: ' + ((e && e.message) || e))));
  });
}
const remote = (v) => v.url || HF + v.file;
// O Piper (e o espeak dentro dele) não funciona em pastas com acento/ç (ex.: C:\Users\João\...): a voz falhava calada e o Furana
// falava com a voz do Windows. Nesses PCs as vozes ficam numa pasta sem acento (C:\ProgramData\Furana\voices).
const ascii = (p) => !/[^\x00-\x7F]/.test(p);
let DIR = '';
const dir = () => {
  if (DIR) return DIR;
  const d = path.join(app.getPath('userData'), 'voices');
  if (process.platform !== 'win32' || ascii(d)) return (DIR = d);
  let alt = '';
  for (const c of [path.join(process.env.ProgramData || 'C:\\ProgramData', 'Furana', 'voices'), path.join(process.env.PUBLIC || 'C:\\Users\\Public', 'Furana', 'voices')]) {
    try { if (!ascii(c)) continue; fs.mkdirSync(c, { recursive: true }); fs.accessSync(c, fs.constants.W_OK); alt = c; break; } catch { /* tenta a próxima */ }
  }
  if (!alt) return (DIR = d);
  // quem já tinha baixado vozes na pasta com acento: copia para a pasta nova (uma vez), para não precisar baixar de novo
  try { if (fs.existsSync(d) && !fs.readdirSync(alt).length) fs.cpSync(d, alt, { recursive: true }); } catch { /* */ }
  return (DIR = alt);
};
const tmpDir = () => (ascii(os.tmpdir()) ? os.tmpdir() : dir());
const exePath = () => {
  const base = path.join(dir(), 'piper');
  const cands = [path.join(base, 'piper', 'piper.exe'), path.join(base, 'piper.exe')];
  return cands.find((p) => fs.existsSync(p)) || cands[0];
};
const modelPath = (id) => path.join(dir(), (VOICES[id] || VOICES.cadu).file.split('/').pop() + '.onnx');
let job = { busy: false, status: '', pct: 0, error: '' };

function status() {
  return {
    engineReady: fs.existsSync(exePath()),
    voices: Object.fromEntries(Object.entries(VOICES).map(([id, v]) => [id, { ...v, ready: v.online ? true : fs.existsSync(modelPath(id)) && fs.existsSync(modelPath(id) + '.json') }])),
    job,
  };
}
async function download(url, file, onPct) {
  const r = await fetch(url); if (!r.ok) throw new Error('download falhou (' + r.status + ')');
  const total = Number(r.headers.get('content-length')) || 0; let got = 0;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.part'; const out = fs.createWriteStream(tmp); const reader = r.body.getReader();
  for (;;) { const { done, value } = await reader.read(); if (done) break; got += value.length; out.write(Buffer.from(value)); if (total && onPct) onPct(got / total); }
  await new Promise((res) => out.end(res)); fs.renameSync(tmp, file);
}
async function install(voiceId, onProgress) {
  if (VOICES[voiceId] && VOICES[voiceId].online) { job = { busy: false, status: 'Voz pronta ✅', pct: 100, error: '' }; onProgress(); return; } // não baixa nada
  if (process.platform !== 'win32') { job = { busy: false, status: '', pct: 0, error: process.platform === 'darwin' ? 'A voz neural ainda é só para Windows. No Mac, o Furana usa as vozes do macOS (escolha em Voz).' : 'A voz neural ainda é só para Windows. No Linux, o Furana usa as vozes do sistema.' }; onProgress(); return; }
  if (job.busy) return; const v = VOICES[voiceId] || VOICES.cadu;
  job = { busy: true, status: 'Preparando…', pct: 0, error: '' }; onProgress();
  try {
    if (!fs.existsSync(exePath())) {
      job.status = 'Baixando o motor de voz (21 MB)…'; onProgress();
      const zip = path.join(os.tmpdir(), 'kobi-piper.zip');
      await download(PIPER_ZIP, zip, (p) => { job.pct = Math.round(p * 30); onProgress(); });
      job.status = 'Instalando o motor de voz…'; onProgress();
      const dest = path.join(dir(), 'piper'); fs.mkdirSync(dest, { recursive: true });
      await new Promise((res, rej) => execFile('powershell.exe', ['-NoProfile', '-Command', `Expand-Archive -LiteralPath '${zip.replace(/'/g, "''")}' -DestinationPath '${dest.replace(/'/g, "''")}' -Force`], { windowsHide: true }, (e) => (e ? rej(e) : res())));
    }
    job.status = `Baixando a voz ${v.name} (60 MB)…`; onProgress();
    await download(remote(v) + '.onnx.json', modelPath(voiceId) + '.json');
    await download(remote(v) + '.onnx', modelPath(voiceId), (p) => { job.pct = 30 + Math.round(p * 70); onProgress(); });
    job = { busy: false, status: 'Voz pronta ✅', pct: 100, error: '' };
  } catch (e) { job = { busy: false, status: '', pct: 0, error: 'Não deu certo: ' + (e.message || e) }; }
  onProgress();
}
// sintetiza e devolve o WAV (Buffer). lengthScale > 1 = mais devagar (compensado depois ao subir o tom)
function synth(text, voiceId, lengthScale) {
  // o serviço às vezes fecha a conexão no meio ("no turn.end"): tenta mais uma vez antes de desistir
  if (VOICES[voiceId] && VOICES[voiceId].online) { const v = VOICES[voiceId]; const t0 = Date.now(); return synthEdge(text, v, lengthScale).catch((e) => (Date.now() - t0 < 6000 ? synthEdge(text, v, lengthScale) : Promise.reject(e))); }
  return new Promise((resolve, reject) => {
    const exe = exePath(); const model = modelPath(voiceId);
    if (!fs.existsSync(exe) || !fs.existsSync(model)) { reject(new Error('voz não instalada')); return; }
    const out = path.join(tmpDir(), `kobi-tts-${Date.now()}.wav`);
    const p = spawn(exe, ['--model', model, '--output_file', out, '--length_scale', String(lengthScale || 1), '--sentence_silence', '0.15'], { windowsHide: true, cwd: path.dirname(exe) });
    let err = ''; p.stderr.on('data', (d) => { err += d; });
    p.on('error', (e) => reject(new Error(/EPERM|EACCES|blocked|bloque/i.test(String(e && e.message)) ? 'o antivírus bloqueou o motor de voz (piper.exe).' : 'não consegui abrir o motor de voz: ' + (e && e.message))));
    p.on('close', (code) => {
      try {
        if (code !== 0 || !fs.existsSync(out)) {
          // motivos comuns no Windows, em português: falta o "Visual C++" (DLL não encontrada), antivírus bloqueou etc.
          const c = code >>> 0;
          if (c === 0xC0000135 || c === 0xC000007B || /dll|vcruntime|msvcp/i.test(err)) throw new Error('falta um componente do Windows (Visual C++). Instale em aka.ms/vs/17/release/vc_redist.x64.exe e tente de novo.');
          if (c === 0xC000001D) throw new Error('o processador deste PC não é compatível com as vozes neurais (falta AVX).');
          if (c === 0xC0000005 || c === 0xC0000409) throw new Error('o motor de voz travou neste PC (código ' + c.toString(16) + ').');
          throw new Error((err.split('\n').filter(Boolean).pop() || 'o motor de voz não respondeu (código ' + code + ')').slice(0, 160));
        }
        const b = fs.readFileSync(out); fs.unlinkSync(out); resolve(b);
      } catch (e) { reject(e); }
    });
    p.stdin.write(String(text || '').replace(/\s+/g, ' ').trim() + '\n', 'utf8'); p.stdin.end();
    setTimeout(() => { try { p.kill(); } catch { /* */ } }, 30000);
  });
}
module.exports = { VOICES, status, install, synth };
