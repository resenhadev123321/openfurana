// Frases prontas do Furana: ~1.500 falas já gravadas na voz premium, guardadas em gavetas ("musica.tocar",
// "timer.criado:25", "saudacao.manha"...). Tocam na hora, sem internet e sem gastar crédito.
// Pacote: <userData>/jarvis-frases/{index.json, audio/*.mp3} (baixado só por quem comprou a voz).
const fs = require('fs'); const path = require('path');
let app = null; try { ({ app } = require('electron')); } catch { /* testes */ }
let IDX = null, IDX_AT = 0; const recent = [];
const dir = () => process.env.JV_DIR || path.join(app ? app.getPath('userData') : '.', 'jarvis-frases');
function load() {
  if (IDX && Date.now() - IDX_AT < 60e3) return IDX;
  try { IDX = JSON.parse(fs.readFileSync(path.join(dir(), 'index.json'), 'utf8')); } catch { IDX = null; }
  IDX_AT = Date.now(); return IDX;
}
const has = (f) => { try { return fs.statSync(path.join(dir(), 'audio', f)).size > 1000; } catch { return false; } };
// pega uma frase da primeira gaveta que existir (ex.: ['timer.criado:25', 'timer.criado']); humor = chance de usar a versão engraçada
function pick(keys, o = {}) {
  const I = load(); if (!I || !I.gavetas) return null;
  const humor = o.humor == null ? 0.2 : o.humor;
  for (const k of [].concat(keys).filter(Boolean)) {
    let L = I.gavetas[k]; const H = I.gavetas[k + '.humor'];
    if ((!L || !L.length) && H && H.length) L = H;
    if (!L || !L.length) continue;
    if (H && H.length && L !== H && Math.random() < humor) L = H;
    const ok = L.filter((x) => has(x.f)); if (!ok.length) continue;
    const fresh = ok.filter((x) => !recent.includes(x.f)); const pool = fresh.length ? fresh : ok;
    const x = pool[Math.floor(Math.random() * pool.length)];
    recent.push(x.f); if (recent.length > 60) recent.shift();
    return { t: x.t, file: path.join(dir(), 'audio', x.f), key: k };
  }
  return null;
}
const ready = () => !!load();
// a mesma frase já gravada? (as falas fixas da rotina do Furana saem do pacote, na hora)
const clean = (s) => nrm(s).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
let BYT = null, BYT_IDX = null;
function byText(text) { const I = load(); if (!I) return ''; if (BYT_IDX !== I) { BYT = new Map(); BYT_IDX = I; for (const L of Object.values(I.gavetas)) for (const x of L) BYT.set(clean(x.t), x.f); } const f = BYT.get(clean(text)); return f && has(f) ? path.join(dir(), 'audio', f) : ''; }
const count = () => { const I = load(); return I ? Object.values(I.gavetas).reduce((a, b) => a + b.length, 0) : 0; };

// qual gaveta usar depois de um comando rápido (ferramenta + argumentos + resultado)
const nrm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
const meia = (d) => (d.getMinutes() === 0 || d.getMinutes() === 30) ? `${String(d.getHours()).padStart(2, '0')}:${d.getMinutes() ? '30' : '00'}` : '';
function keysFor(tool, a = {}, result = '') {
  const r = nrm(result); const fail = /^(nao (encontrei|achei|consegui)|erro|faltou)/.test(r);
  switch (tool) {
    case 'abrir': return fail ? ['app.nao_encontrado'] : ['app.abrir:' + nrm(a.app).replace(/^(o|a) /, ''), 'app.abrir'];
    case 'criar_timer': return fail ? null : a.cronometro ? ['timer.criado'] : ['timer.criado:' + Math.round(Number(a.minutos) || 0), 'timer.criado'];
    case 'cancelar_timer': return ['timer.cancelado'];
    case 'criar_tarefa': return fail ? null : ['tarefa.criada'];
    case 'concluir_tarefa': return fail ? null : ['tarefa.concluida'];
    case 'habito': return fail ? null : ['habito.feito'];
    case 'memorizar': return fail ? null : ['memoria.salvo'];
    case 'esquecer': return fail ? null : ['memoria.esquecer'];
    case 'criar_pasta': return fail ? null : ['pasta.criada'];
    case 'criar_lembrete': {
      if (fail) return null;
      if (a.minutos) return ['lembrete.daqui:' + Math.round(Number(a.minutos)), 'lembrete.criado'];
      const d = a.quando ? new Date(a.quando) : null; if (!d || isNaN(d)) return ['lembrete.criado'];
      const hoje = new Date(); const am = new Date(Date.now() + 864e5); const k = meia(d);
      if (k && d.toDateString() === hoje.toDateString()) return ['lembrete.hoje:' + k, 'lembrete.criado'];
      if (k && d.toDateString() === am.toDateString()) return ['lembrete.amanha:' + k, 'lembrete.criado'];
      return ['lembrete.criado'];
    }
    case 'musica': {
      if (fail) return null; const ac = nrm(a.acao);
      if (/aumentar_volume/.test(ac)) return ['volume.mais']; if (/diminuir_volume/.test(ac)) return ['volume.menos'];
      if (/pausa|parar|pause/.test(ac)) return ['musica.pausar'];
      if (/proxim|pular|next/.test(ac)) return ['musica.proxima'];
      if (/anterior|voltar|prev/.test(ac)) return ['musica.anterior'];
      if (/continu|retom|play|resume/.test(ac)) return ['musica.continuar'];
      if (/aleat|shuffle/.test(ac)) return ['musica.aleatorio'];
      if (/repet/.test(ac)) return ['musica.repetir'];
      if (/tocar|buscar|toca/.test(ac)) return ['musica.tocar'];
      return null;
    }
    case 'volume': {
      if (fail) return null;
      if (a.porcentagem != null) { const v = Math.round(Number(a.porcentagem) / 10) * 10; return v <= 0 ? ['volume.mudo'] : v >= 100 ? ['volume.max.humor', 'volume:100'] : ['volume:' + v, 'volume.ajustado']; }
      if (a.mutar) return ['volume.mudo'];
      if (a.mudar === 'mais') return ['volume.mais']; if (a.mudar === 'menos') return ['volume.menos'];
      return ['volume.ajustado'];
    }
    default: return null;
  }
}
// conversa curta que não precisa da IA ("obrigado", "tudo bem?", "quem é você?"): responde com frase pronta
function smallTalk(text) {
  const t = nrm(text).replace(/[?!.,]/g, '').replace(/^(ei |oi |o )?(kobi|jarvis)\s*/, '').trim();
  if (!t || t.split(' ').length > 7) return null;
  if (/^(obrigad[oa]|muito obrigad[oa]|valeu|brigad[oa]|obg|vlw)( (kobi|jarvis|senhor|mesmo|ai))*$/.test(t)) return ['obrigado'];
  if (/^(tchau|ate (mais|logo|amanha|depois|breve)|falou|fui|desligar|pode descansar)( (kobi|jarvis))?$/.test(t)) return ['despedida'];
  if (/^(tudo bem|tudo bom|como (voce|vc) (esta|ta)|como vai|e ai tudo bem|beleza|tudo certo)( com (voce|vc))?( (kobi|jarvis))?$/.test(t)) return ['eu.como_estou'];
  if (/^(quem (e|eh) (voce|vc)|qual (e )?(o )?seu nome|como (voce|vc) se chama)$/.test(t)) return ['eu.quem_sou'];
  if (/^((voce|vc) e (muito )?(bom|boa|incrivel|demais|inteligente|o melhor|brabo|foda)|mandou bem|muito bem|parabens|show de bola|top demais)( (kobi|jarvis))?$/.test(t)) return ['elogio'];
  if (/\b(burro|idiota|inutil|lixo|imbecil|estupido|retardado|merda|porcaria)\b/.test(t) && t.split(' ').length <= 5) return ['xingamento'];
  if (/^(bom dia|boa tarde)( (kobi|jarvis|senhor))?$/.test(t)) { const h = new Date().getHours(); return [h < 12 ? 'saudacao.manha' : h < 18 ? 'saudacao.tarde' : 'saudacao.noite']; }
  return null;
}
// 4.9.30: frases personalizadas (Funções › Frases personalizadas). A pessoa escolhe uma palavra ("abacate") e a frase que o
// Furana fala. O áudio é feito UMA vez (voz do Furana) ou é a gravação da própria pessoa, e fica em <userData>/frases-custom:
// quando a palavra aparece, toca o arquivo na hora, sem IA e sem gastar crédito de novo.
const cDir = () => path.join(app ? app.getPath('userData') : '.', 'frases-custom');
const sig = (x, v) => require('crypto').createHash('sha1').update([v.premiumVoice || '', v.premiumSpeed || 1, clean(x.texto)].join('|')).digest('hex').slice(0, 12);
const recFile = (x) => path.join(cDir(), String(x.id).replace(/[^\w-]/g, '') + '-rec.webm');
const genFile = (x, v) => path.join(cDir(), String(x.id).replace(/[^\w-]/g, '') + '-' + sig(x, v) + '.mp3');
const okFile = (f) => { try { return fs.statSync(f).size > 500; } catch { return false; } };
// arquivo pronto desta frase ('' = ainda não tem: fala com a voz normal)
function customFile(x, v) { if (!x) return ''; v = v || {}; if (x.voz === 'gravada') return okFile(recFile(x)) ? recFile(x) : ''; return v.premium && okFile(genFile(x, v)) ? genFile(x, v) : ''; }
// a frase dita bate com alguma palavra-gatilho? exata = só a palavra (com ou sem o nome do assistente); contem = em qualquer lugar da frase
function customMatch(text, list, nome) {
  const L = (list || []).filter((x) => x && x.on !== false && clean(x.gatilho) && (String(x.texto || '').trim() || (x.voz === 'gravada' && x.rec))); if (!L.length) return null;
  const nm = clean(nome || 'kobi'); let t = clean(text);
  const t2 = t.replace(new RegExp('^((ei|oi|o|e ai) )?(' + [nm, 'kobi', 'jarvis', 'sexta feira'].filter(Boolean).join('|') + ')( |$)'), '').trim();
  for (const x of L.slice().sort((a, b) => clean(b.gatilho).length - clean(a.gatilho).length)) {
    const g = clean(x.gatilho);
    if (x.modo === 'contem' ? (' ' + t + ' ').includes(' ' + g + ' ') : (t === g || t2 === g)) return x;
  }
  return null;
}
module.exports = { pick, ready, count, keysFor, smallTalk, byText, dir, customFile, customMatch, cDir, recFile, genFile };
