/* Voz do Furana — escuta 2.0 (conversa fluida).
   1) Microfone → detector de fala com pré-gravação: o começo da frase nunca se perde.
   2) Chamado "Ei, <nome>": um detector offline que só procura o nome, com nota de confiança, e só aceita o nome no COMEÇO da frase.
      Com Whisper (Groq/ChatGPT): o detector propõe e o Whisper confirma. Sem Whisper: o detector leva junto palavras comuns ("iscas") e decide sozinho.
      (Medido em bancada com 848 falas: acorda em ~95% dos chamados em ambiente limpo; antes era 19% a 63%, conforme o nome.)
   3) Pedido: a frase inteira (do nome até você parar) vai para o Whisper. Só encerra quando o texto volta e você continua em silêncio,
      então uma pausa curta no meio da frase não corta mais.
   4) Sem chave (Groq/ChatGPT) ou sem internet: usa o reconhecedor offline.
   A fala do Furana (TTS) fica na segunda metade do arquivo. */
(function () {
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  // chave fonética simples para comparar nomes parecidos (kobi ≈ cobi ≈ kobe ≈ clube…) — para o texto do reconhecedor offline, que erra bastante
  function phon(s) {
    return norm(s).replace(/ /g, '').replace(/x(?=[^aeiou]|$)/g, 's').replace(/qu/g, 'k').replace(/ch/g, 'x').replace(/ph/g, 'f').replace(/c(?=[ei])/g, 's')
      .replace(/[ckqg]/g, 'k').replace(/[bpv]/g, 'b').replace(/[dt]/g, 't').replace(/[sz]/g, 's').replace(/[uw]/g, 'o').replace(/[ey]/g, 'i')
      .replace(/h/g, '').replace(/l(?=[aeiou])/g, '').replace(/(.)\1+/g, '$1');
  }
  // chave "de escrita" para o texto do Whisper (que escreve certo): só junta o que é o mesmo nome escrito de outro jeito
  // (Furana = Cobi = Kobe = Coby = Kobby), sem misturar com palavras diferentes (clube, copie, cobre)
  function skey(s) {
    return norm(s).replace(/ /g, '').replace(/ph/g, 'f').replace(/qu(?=[ei])/g, 'k').replace(/c(?=[ei])/g, 's').replace(/[cq]/g, 'k').replace(/x/g, 'ks').replace(/y/g, 'i').replace(/w/g, 'u')
      .replace(/h/g, '').replace(/e$/, 'i').replace(/(.)\1+/g, '$1');
  }
  function lev(a, b) {
    const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]); for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n];
  }
  const FILLERS = new Set(['ei', 'hei', 'hey', 'oi', 'e', 'a', 'o', 'ai', 'eh', 'ow', 'ola', 'opa', 'oh', 'ae', 'eai', 'alo']);
  // jeito aprendido só vale se parece mesmo o nome (lixo antigo tipo "e", "já", "economia" faria ele acordar com qualquer frase)
  function goodVariant(nv, name) {
    const toks = norm(nv).split(' ').filter(Boolean); if (!toks.length || toks.length > 3) return false;
    const core = toks.filter((w, i) => !(FILLERS.has(w) && i < toks.length - 1)); if (core.every((w) => FILLERS.has(w))) return false;
    const ph = phon(core.join('')); return ph.length >= 3 && lev(ph, phon(name)) <= 2;
  }
  // (texto do reconhecedor offline) começa com o nome? comparação por som, com tolerância conforme a sensibilidade
  function wakeMatch(text, name, variants) {
    const t = norm(text); if (!t) return null;
    for (const v of variants || []) { const nv = norm(v); if (!goodVariant(nv, name)) continue; if (nv && (t === nv || t.startsWith(nv + ' '))) return { rest: t.slice(nv.length).trim() }; }
    const toks = t.split(' '); const key = phon(name);
    const sens = (typeof wakeMatch.sens === 'string' ? wakeMatch.sens : 'normal');
    const tol = sens === 'strict' ? (key.length >= 7 ? 1 : 0) : sens === 'flex' ? (key.length >= 4 ? 2 : 1) : (key.length >= 4 ? 1 : 0);
    for (let i = 0; i < Math.min(3, toks.length); i++) {
      if (i > 0 && !toks.slice(0, i).every((w) => FILLERS.has(w))) break;
      for (let len = 1; len <= 2 && i + len <= toks.length; len++) {
        const cand = phon(toks.slice(i, i + len).join(''));
        const tries = [cand, cand.replace(/^i+/, ''), cand.replace(/^(i|a|o)/, '')];
        if (tries.some((c) => c.length >= 2 && lev(c, key) <= tol)) return { rest: toks.slice(i + len).join(' ') };
      }
    }
    return null;
  }
  // tira o nome (e o "ei", "oi"…) do começo de um texto com pontuação: "Ei, Sexta feira, toca música." → "toca música."
  // funciona com nome de uma ou mais palavras.
  // sure = já sabemos que a frase começou com o nome (compara pelo som, aceita grafia distante); senão compara pela escrita (rigoroso)
  function stripName(text, name, sure) {
    const raw = String(text || '').trim().split(/\s+/).filter(Boolean); if (!raw.length) return { hit: false, rest: '' };
    const key = sure ? phon(name) : skey(name); if (!key) return { hit: false, rest: raw.join(' ') };
    const K = sure ? phon : skey;
    const tol = sure ? (key.length >= 8 ? 3 : key.length >= 4 ? 2 : 1) : (key.length >= 9 ? 2 : key.length >= 6 ? 1 : 0);
    let best = null;
    for (let skip = 0; skip <= 2 && skip < raw.length; skip++) {
      if (skip > 0) { const w = norm(raw[skip - 1]).split(' ').filter(Boolean); if (!w.length || !w.every((x) => FILLERS.has(x))) break; }
      for (let len = 1; len <= 3 && skip + len <= raw.length; len++) {
        const cand = K(raw.slice(skip, skip + len).join(' ')); if (cand.length < 2) continue;
        const dist = sure ? Math.min(lev(cand, key), lev(cand.replace(/^i+/, ''), key)) : lev(cand, key);
        if (dist <= tol && (!best || dist < best.dist)) best = { dist, end: skip + len };
      }
    }
    if (!best) return { hit: false, rest: raw.join(' ') };
    return { hit: true, rest: raw.slice(best.end).join(' ').replace(/^[\s,.!?:;…-]+/, '').trim() };
  }

  // registro (últimos 400 eventos): KVoice.log
  const LOG = []; const dbg = (ev, d) => { LOG.push({ t: Math.round(performance.now()), ev, d: d == null ? '' : String(d).slice(0, 110) }); if (LOG.length > 400) LOG.shift(); };
  let model = null, rec = null, kws = null, ctx = null, stream = null, proc = null, loading = null;
  let clap = false, clapDet = null, clapCb = null; // "bater palma 2 vezes inicia a rotina": mantém o microfone ligado (src/clap.js)
  let mode = 'off'; // off | wake (esperando o chamado) | talk (ouvindo o pedido) | barge (ouvindo enquanto fala) | listen (ensinar/testar)
  let wakeOn = false, speaking = false, talkTimer = null, opts = {}, followMode = false;
  let level = 0, micLabel = '', paused = false, noise = 0.01, lastVoiceAt = 0;
  const cfg = () => (opts.getSettings ? opts.getSettings() : {});
  const nameOf = () => cfg().name || 'Furana';
  // outros nomes que também chamam (ex.: "Furana" para quem tem a voz do Furana)
  const altNames = () => (cfg().alt || []).filter((a) => a && norm(a) !== norm(nameOf()));
  // o detector offline (vocabulário do modelo em português) não tem a palavra "Furana": ele ouve "Jarbas" ou "já vis".
  // Essas formas só ACORDAM o Furana; quem confirma que foi "Furana" é o reconhecimento na nuvem (então "Jarbas" na TV não dispara)
  const ALT_HEARD = { jarvis: ['jarbas', 'jave', 'ja vis', 'javis', 'jarves', 'jarvis'] }; // poucas formas: muitas palavras na lista atrapalham o "Furana"
  const altHeard = (a) => [...(ALT_HEARD[norm(a)] || []), ...(cfg().altHeard || [])]; // + o que a pessoa ensinou gravando ("Ensinar o Furana")
  // como o Whisper escreve "Furana" quando a pessoa chama (registro do dono, 06/12: "Javis", "Jarrs?", "Beijarras!", "JARVIS."):
  // valem como o nome no começo da frase, além da comparação por escrita do stripName
  const ALT_TXT = { jarvis: ['jarvis', 'javis', 'jarvas', 'jarves', 'jarvez', 'jarviz', 'jarvi', 'jarvys', 'jarviss', 'jervis', 'djarvis', 'dejarvis', 'jarbas', 'jarbis', 'jabis', 'javiz', 'jarrs', 'jars', 'jarr', 'jarras', 'charvis', 'chavis', 'xarvis', 'garvis', 'harvis', 'iarvis', 'yarvis', 'darvis', 'jacques', 'jaques', 'ja vis', 'jar vis', 'beijarras', 'beijarvis', 'eijarvis', 'heijarvis', 'eijarbas'] };
  function stripForms(t, forms) {
    const raw = String(t || '').trim().split(/\s+/).filter(Boolean);
    for (let skip = 0; skip <= 2 && skip < raw.length; skip++) {
      if (skip > 0) { const w = norm(raw[skip - 1]).split(' ').filter(Boolean); if (!w.length || !w.every((x) => FILLERS.has(x))) break; }
      for (const f of forms) { const n = f.split(' ').length; if (norm(raw.slice(skip, skip + n).join(' ')) === f) return { hit: true, rest: raw.slice(skip + n).join(' ').replace(/^[\s,.!?:;…-]+/, '').trim() }; }
    }
    return { hit: false, rest: raw.join(' ') };
  }
  function stripAny(t, sure) {
    const st = stripName(t, nameOf(), sure); if (st.hit) return st;
    for (const a of altNames()) { const s2 = stripName(t, a, sure); if (s2.hit) return { ...s2, alt: true, altName: a }; const f = ALT_TXT[norm(a)]; if (f) { const s3 = stripForms(t, f); if (s3.hit) return { ...s3, alt: true, altName: a }; } }
    return st;
  }
  // qual nome acordou o Furana por último (o principal ou um alternativo, ex.: "Furana") — usado pelos comandos de voz → atalho
  let lastWake = null; const kwsOwner = new Map(); // som da frase do detector → nome alternativo dono dela
  const rate = () => (ctx ? ctx.sampleRate : 48000);

  // Limpeza: até a 3.5.7 o reconhecedor offline guardava no navegador (IndexedDB) uma cópia do modelo de voz (54 MB) A CADA abertura
  // do app, e ao abrir carregava todas na memória (gigas, com o tempo). Agora nada é guardado (ver vosk.js); isto apaga o que ficou.
  try { indexedDB.deleteDatabase('/vosk'); } catch { /* */ }
  async function loadModel() {
    if (model) return model; if (loading) return loading;
    loading = (async () => {
      const port = await api.voicePort();
      model = await Vosk.createModel(`http://127.0.0.1:${port}/model.tar.gz`);
      return model;
    })();
    loading.catch(() => { loading = null; }); // falhou ao carregar: a próxima tentativa começa de novo (antes ficava travado até reabrir o app)
    return loading;
  }

  /* ---- detector do chamado: um reconhecedor offline que só conhece o nome ---- */
  // palavras que o modelo offline conhece; carregado só quando precisa
  let VOC = null, VOCX = null, vocLoading = null; // VOC: sem acento → palavra do modelo · VOCX: as palavras do modelo, como estão
  function loadVocab() {
    if (VOC) return Promise.resolve(VOC); if (vocLoading) return vocLoading;
    vocLoading = new Promise((res) => {
      const done = () => {
        const m = new Map(), x = new Set();
        try { for (const w of String(window.VOSK_WORDS || '').split(' ')) { if (!w) continue; x.add(w); const n = norm(w); if (n && !n.includes(' ') && !m.has(n)) m.set(n, w); } } catch { /* */ }
        VOC = m; VOCX = x; res(m);
      };
      if (window.VOSK_WORDS) { done(); return; }
      const s = document.createElement('script'); s.src = 'vosk-words.js'; s.onload = done; s.onerror = done; document.head.appendChild(s);
    });
    return vocLoading;
  }
  // palavra do modelo para um pedaço de texto (com ou sem acento)
  const vocWord = (t) => (VOCX.has(t) ? t : VOC.get(norm(t)) || null);
  // "kobi" não existe no modelo: usa a palavra conhecida que soa igual e se escreve mais parecido ("cobi")
  const pxCache = new Map();
  function proxy(tok) {
    if (VOC.has(tok)) return VOC.get(tok);
    if (pxCache.has(tok)) return pxCache.get(tok);
    const key = phon(tok); let best = null, bd = 99;
    for (const [n, w] of VOC) { if (Math.abs(n.length - tok.length) > 2) continue; const d = lev(n, tok); if (d >= bd || d > 2) continue; if (phon(n) === key) { best = w; bd = d; } }
    pxCache.set(tok, best); return best;
  }
  let kwsPhr = [], kwsSig = '', kwsFed = 0, kwsDec = false, kwsCheckAt = 0;
  function wakePhrases() {
    const s = cfg(); const name = norm(s.name || 'Furana'); const out = [];
    const add = (ws) => { const k = ws.join(' '); if (ws.length && ws.length <= 4 && !out.some((x) => x.join(' ') === k)) out.push(ws); };
    const px = name.split(' ').filter(Boolean).map(proxy); if (px.length && px.every(Boolean)) add(px);
    kwsOwner.clear();
    for (const a of altNames()) {
      const own = (ws) => { add(ws); kwsOwner.set(phon(ws.join(' ')), a); };
      const pa = norm(a).split(' ').filter(Boolean).map(proxy); if (pa.length && pa.every(Boolean)) own(pa);
      for (const h of altHeard(a)) { const ws = h.split(' ').map(vocWord); if (ws.length && ws.every(Boolean)) own(ws); }
    }
    // jeitos aprendidos: o que o reconhecedor offline costuma ouvir quando você chama (ensinado na tela de Voz ou aprendido com o Whisper)
    for (const v of s.variants || []) {
      if (!goodVariant(v, name)) continue;
      const ws = String(v).toLowerCase().split(/\s+/).filter(Boolean).filter((w, i, a) => !(FILLERS.has(norm(w)) && i < a.length - 1)).map(vocWord);
      if (ws.length && ws.every(Boolean)) add(ws);
    }
    return out.slice(0, 16);
  }
  // palavras comuns ("iscas"): sem o Whisper para confirmar, dão ao detector outra saída quando a fala é outra coisa
  const DECOYS = ('a o e é de do da dos das em no na nos nas um uma uns umas que se por para pra pro com sem como mas mais muito pouco bem mal bom boa não sim já só também ainda agora depois antes hoje ontem amanhã sempre nunca aqui ali lá onde quando quem qual quanto porque então tipo assim isso isto esse essa este esta aquele aquela ele ela eles elas eu você vocês nós gente meu minha seu sua nosso nossa tem ter tenho tinha vai vou vamos foi fui era ser sou está estou estava estar fazer faz fez fiz pode posso quer quero queria ver vi olha fala falar falou disse dizer sabe sei acho acha vem veio dar deu dá pegar pega coloca toca abre fecha liga desliga manda passa deixa preciso precisa gosto gosta casa carro coisa coisas dia dias noite tarde manhã hora horas ano anos vez vezes tempo pessoa cara pai mãe filho filha amigo trabalho dinheiro água comida música filme jogo celular computador porta mesa conta contra comigo começa comprar corpo copo código conversa certo certa tudo nada todo toda cada outro outra mesmo mesma novo nova grande pequeno primeiro último dois três quatro cinco seis sete oito nove dez obrigado obrigada desculpa beleza tá né pois aí').split(' ');
  const NEAR_NAME = ['desculpe', 'desculpa', 'culpa', 'culpe', 'cobre', 'cubo', 'copo', 'clube', 'coube', 'copie', 'cuba', 'combinado', 'cobrar', 'cobra', 'cobertura'];
  // palavras reais que o Whisper escreve quando a pessoa NÃO chamou (usadas para recusar o chamado na confirmação)
  // ("coube"/"e coube" fica de fora: é como o Whisper escreve um "Ei, Furana" de verdade dito rápido)
  const REAL_NEAR = new Set(NEAR_NAME.filter((w) => w !== 'coube').concat(['cobri', 'cobriu', 'cubos', 'copos', 'clubes', 'cupom', 'combi', 'cubano', 'cupido', 'copiei', 'nobre', 'pobre', 'sobre', 'cabe', 'coisa', 'come', 'cole', 'colher', 'curti', 'curtir']));
  function decoysFor(phr) {
    const keys = []; for (const p of phr) for (const w of p) keys.push(phon(w));
    const out = []; const seen = new Set(['ei', 'oi']);
    for (const w of DECOYS) { if (seen.has(w) || !VOCX.has(w)) continue; seen.add(w); const k = phon(w); if (keys.some((key) => lev(k, key) <= 1)) continue; out.push(w); } // as que soam parecidas com o nome ficam de fora
    return out;
  }
  function makeKws() {
    if (!VOC || !model || !ctx) return;
    const ph = wakePhrases(); const dec = !cloudOn;
    const sig = ph.map((p) => p.join(' ')).join('|') + '@' + ctx.sampleRate + (dec ? '+iscas' : '');
    if (sig === kwsSig && kws) return; kwsSig = sig; kwsPhr = ph; kwsDec = dec;
    try { kws && kws.remove(); } catch { /* */ } kws = null; kwsFed = 0;
    if (!ph.length) return;
    // com iscas, o nome entra repetido para não perder a vez para as palavras comuns (medido: 12 repetições no total)
    const gram = []; const rep = dec ? Math.max(3, Math.round(12 / ph.length)) : 1;
    for (let r = 0; r < rep; r++) for (const p of ph) { const t = p.join(' '); gram.push(t); for (const f of ['ei', 'oi']) if (VOCX.has(f)) gram.push(f + ' ' + t); }
    if (dec) gram.push(...decoysFor(ph));
    // mesmo com a nuvem: palavras do dia a dia que o detector confundia com o nome (cliente: "desculpe" acordava o Furana)
    else { const keys = []; for (const p of ph) for (const w of p) keys.push(phon(w)); for (const w of NEAR_NAME) if (VOCX.has(w) && !gram.includes(w) && !keys.some((key) => lev(phon(w), key) <= 1)) gram.push(w); }
    gram.push('[unk]');
    try {
      const k = new model.KaldiRecognizer(ctx.sampleRate, JSON.stringify(gram)); k.setWords(true); kws = k; kwsSent = 0; kwsGot = 0; kwsAsk = 0;
      const got = () => { if (k !== kws) return false; kwsGot++; return true; }; // conta as respostas (e ignora as de um detector já trocado)
      k.on('result', (m) => { if (got()) onKwsFinal((m.result && m.result.result) || []); });
      k.on('partialresult', (m) => { if (got()) onKwsPartial((m.result && m.result.partial) || ''); });
      k.on('error', () => { got(); });
      dbg('detector', ph.map((p) => p.join(' ')).join(' | ') + (dec ? ' (+iscas)' : ''));
    } catch { kws = null; }
  }
  // o rascunho do detector começa com o nome?
  function kwsTextHit(p) {
    const ws = String(p || '').split(' ').filter(Boolean); let i = 0; while (i < ws.length && i < 2 && (ws[i] === '[unk]' || FILLERS.has(norm(ws[i])))) i++;
    return kwsPhr.some((ph) => ph.every((w, k) => ws[i + k] === w));
  }
  // procura o nome no resultado do detector: [{word, conf, start, end}] → { conf, tail, first, start, dur }
  // (os tempos são do relógio do detector: segundos de som que ele já recebeu)
  function kwsFind(words) {
    for (let i = 0; i < words.length; i++) {
      for (const ph of kwsPhr) {
        if (i + ph.length > words.length) continue;
        let ok = true; for (let k = 0; k < ph.length; k++) if (words[i + k].word !== ph[k]) { ok = false; break; }
        if (!ok) continue;
        let conf = 1; for (let k = 0; k < ph.length; k++) conf = Math.min(conf, words[i + k].conf);
        const start = words[i].start, end = words[i + ph.length - 1].end;
        // "ei"/"oi" colado antes do nome faz parte do chamado
        let first = start; if (i > 0 && (words[i - 1].word === 'ei' || words[i - 1].word === 'oi') && start - words[i - 1].end < 0.35) first = words[i - 1].start;
        return { conf, tail: words.length > i + ph.length, first, start, dur: end - start, key: phon(ph.join(' ')) };
      }
    }
    return null;
  }
  // o nome abriu a frase? No meio segundo antes dele não pode ter fala tão alta quanto ele (senão era o meio de uma conversa).
  // Um "ei"/"ô" curtinho que o detector não escreveu, estalo ou TV baixa ao fundo passam.
  let vlog = []; // [fim do pedaço (s, relógio do detector), duração (s), volume] dos pedaços desta frase
  // volume médio da fala durante o nome (0 = esse trecho não é desta frase)
  function nameLevel(h) { let sum = 0, n = 0; for (const [t, d, l] of vlog) if (t > h.start && t - d < h.start + h.dur) { sum += l; n++; } return n ? sum / n : 0; }
  function hitOk(h) {
    if (h.dur < Math.max(0.18, 0.05 * h.key.length)) return false; // rápido demais para ser o nome inteiro
    const lv = nameLevel(h); if (!lv) return false; // resultado atrasado de outra frase
    const ref = lv * 0.5; let busy = 0; const from = h.first - 0.6;
    for (const [t, d, l] of vlog) { if (t <= from || t - d >= h.first) continue; if (l >= ref) busy += Math.min(t, h.first) - Math.max(t - d, from); }
    return busy <= 0.3;
  }
  // quanto de fala já veio DEPOIS do nome (segundos): diz se a pessoa só chamou ou se já emendou o pedido
  function voicedAfter(h) {
    const ref = (nameLevel(h) || 0.05) * 0.4; const end = h.start + h.dur + 0.05; let v = 0;
    for (const [t, d, l] of vlog) if (t - d >= end && l >= ref) v += d;
    return v;
  }

  /* ---- microfone (com detecção e troca automática) ---- */
  let autoMicId = '', curMicId = '', curDefaultLabel = '', knownMics = null, devChangeT = null, switchingMic = false;
  const isVirtualMic = (lbl) => /\b(monitor of|monitor|null|dummy|droidcam|virtual|loopback)\b/i.test(String(lbl || ''));
  async function listRealMics() {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return [];
      const l = await navigator.mediaDevices.enumerateDevices();
      return l.filter((d) => d.kind === 'audioinput' && d.deviceId !== 'communications');
    } catch { return []; }
  }
  async function syncMicSnapshot() {
    const list = await listRealMics();
    const def = list.find((d) => d.deviceId === 'default');
    if (def) curDefaultLabel = def.label || '';
    knownMics = new Set(list.filter((d) => d.deviceId && d.deviceId !== 'default').map((d) => d.deviceId));
    return list;
  }
  async function switchMicTo(targetId, reason) {
    if (switchingMic || paused) return;
    const want = wakeOn || warm || clap || mode !== 'off';
    if (!want || (stream && stream.phone)) return;
    switchingMic = true;
    const was = micLabel;
    const w = wakeOn, m = mode;
    try {
      if (targetId === 'default') autoMicId = '';
      else if (typeof targetId === 'string') autoMicId = targetId;
      stopMic();
      await new Promise((r) => setTimeout(r, 250));
      if (w || warm || clap || m !== 'off') {
        await startMic();
        if (w && mode === 'off') setMode('wake');
      }
      if (micLabel && micLabel !== was) {
        dbg('micAuto', (reason || 'auto') + ': ' + micLabel);
        opts.onMicSwitch && opts.onMicSwitch(was, micLabel, reason || 'auto');
      }
    } catch { /* */ }
    finally { switchingMic = false; }
  }
  async function handleDeviceChange() {
    if (switchingMic || !stream || stream.phone || paused) return;
    const s = cfg();
    if (s.micId === 'phone') return;
    const prevKnown = knownMics;
    const prevDef = curDefaultLabel;
    const list = await syncMicSnapshot();
    const real = list.filter((d) => d.deviceId && d.deviceId !== 'default');
    const ids = new Set(real.map((d) => d.deviceId));
    const def = list.find((d) => d.deviceId === 'default');
    const newDef = def ? (def.label || '') : '';
    const tr = stream.getAudioTracks && stream.getAudioTracks()[0];
    const trackEnded = !tr || tr.readyState === 'ended';

    // 1) Microfone escolhido pelo usuário voltou a conectar
    if (s.micId && ids.has(s.micId) && (deadMic === s.micId || curMicId !== s.micId)) {
      deadMic = '';
      await switchMicTo('default', 'back');
      return;
    }
    // 2) Microfone atual foi desconectado ou parou
    if (trackEnded || (curMicId && curMicId !== 'default' && !ids.has(curMicId))) {
      if (autoMicId && !ids.has(autoMicId)) autoMicId = '';
      const alt = real.find((d) => d.deviceId !== deadMic && !isVirtualMic(d.label));
      await switchMicTo(def ? 'default' : (alt ? alt.deviceId : 'default'), 'fallback');
      return;
    }
    // 3) Novo microfone físico conectado (no modo automático ou quando o escolhido sumiu)
    if (!s.micId || deadMic === s.micId) {
      if (prevKnown) {
        const added = real.find((d) => !prevKnown.has(d.deviceId) && !isVirtualMic(d.label));
        if (added && added.deviceId !== curMicId) {
          deadMic = '';
          await switchMicTo(added.deviceId, 'plug');
          return;
        }
      }
      // 4) Microfone padrão do sistema foi alterado (ex.: ajustes de som do Linux/PipeWire)
      if (!s.micId && newDef && prevDef && newDef !== prevDef) {
        deadMic = '';
        await switchMicTo('default', 'default');
      }
    }
  }
  if (typeof navigator !== 'undefined' && navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
    navigator.mediaDevices.addEventListener('devicechange', () => {
      clearTimeout(devChangeT);
      devChangeT = setTimeout(() => { handleDeviceChange().catch(() => {}); }, 600);
    });
  }
  async function startMic() {
    if (stream) return true;
    try {
      await refreshCloud();
      if (!localOn()) await loadModel();
      const s = cfg();
      if (s.micId === 'phone') return await startPhoneMic();
      const ac = { echoCancellation: s.echo !== false, noiseSuppression: s.noise !== false, autoGainControl: s.agc !== false, channelCount: 1 };
      const wantId = (s.micId && s.micId !== deadMic) ? s.micId : (autoMicId && autoMicId !== deadMic ? autoMicId : '');
      if (wantId) ac.deviceId = { exact: wantId };
      usingChosen = !!ac.deviceId; deadMs = 0; chosenAlive = false;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: ac }); }
      catch (err) {
        if (err && err.name === 'NotAllowedError') throw err;
        if (wantId) {
          autoMicId = '';
          delete ac.deviceId;
          try { stream = await navigator.mediaDevices.getUserMedia({ audio: ac }); } catch { /* retry sem restrições */ }
        }
        if (!stream) {
          await new Promise((r) => setTimeout(r, 350));
          try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
          catch (err2) {
            if (!err2 || err2.name !== 'NotFoundError') throw err2;
            await new Promise((r) => setTimeout(r, 450));
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          }
        }
      }
      const tr = stream.getAudioTracks()[0];
      micLabel = (tr && tr.label) || '';
      curMicId = (tr && tr.getSettings && tr.getSettings().deviceId) || wantId || '';
      if (tr) tr.addEventListener('ended', () => { if (stream && stream.getAudioTracks()[0] === tr) { clearTimeout(devChangeT); devChangeT = setTimeout(() => { handleDeviceChange().catch(() => {}); }, 300); } });
      syncMicSnapshot().catch(() => {});
      // taxa do próprio aparelho de som (como sempre foi): forçar 16 kHz aqui deu problema em alguns microfones
      ctx = new AudioContext();
      try { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); } catch { /* */ } // (sem esperar: num PC sem saída de som isso nunca termina)
      const src = ctx.createMediaStreamSource(stream);
      if (model) {
        rec = new model.KaldiRecognizer(ctx.sampleRate); wireRec();
        loadVocab().then(() => { if (ctx && !ua) makeKws(); });
      } else {
        // com motor local moderno (Parakeet TDT v3), carrega Vosk só em segundo plano (reserva/interromper) sem travar a abertura do microfone
        loadModel().then((m) => { if (ctx && !rec && m) { try { rec = new m.KaldiRecognizer(ctx.sampleRate); wireRec(); } catch { /* */ } } }).catch(() => {});
      }
      await tapMic(src);
      return true;
    } catch (e) { dbg('erro-microfone', ((e && e.name) || '') + ': ' + ((e && e.message) || e)); opts.onError && opts.onError(e && e.name === 'NotAllowedError' ? 'O sistema bloqueou o microfone. Libere a permissão de microfone.' : 'Não consegui acessar o microfone.'); stopMic(); return false; }
  }
  // Captura do microfone numa linha própria do sistema de som (AudioWorklet). Do jeito antigo (ScriptProcessor), cada vez que a página
  // engasgava (desenhando a tela, PC ocupado) o som daquele instante se perdia — medido: página ocupada 0,18 s a cada 0,7 s = 23% da fala
  // perdida, e aí nenhum reconhecedor entende. Assim os pedaços esperam na fila e chegam inteiros. Se não der para carregar, vale o jeito antigo.
  // (junta o som em pedaços de ~85 ms e manda para a página)
  const MIC_CODE = 'class KobiMic extends AudioWorkletProcessor { constructor(o) { super(); this.size = (o && o.processorOptions && o.processorOptions.size) || 4096; this.b = new Float32Array(this.size); this.n = 0; } '
    + 'process(inputs) { const ch = inputs[0] && inputs[0][0]; if (!ch) return true; const len = ch.length; let i = 0; while (i < len) { const k = Math.min(len - i, this.size - this.n); '
    + 'if (k === len) this.b.set(ch, this.n); else this.b.set(ch.subarray(i, i + k), this.n); this.n += k; i += k; '
    + 'if (this.n === this.size) { this.port.postMessage(this.b, [this.b.buffer]); this.b = new Float32Array(this.size); this.n = 0; } } '
    + 'return true; } } registerProcessor("kobi-mic", KobiMic);';
  let micUrl = null, micPath = '';
  async function tapMic(src) {
    const c = ctx;
    try {
      if (!c.audioWorklet || typeof AudioWorkletNode === 'undefined') throw new Error('sem AudioWorklet');
      if (!micUrl) micUrl = URL.createObjectURL(new Blob([MIC_CODE], { type: 'application/javascript' }));
      // no máximo 3 s para carregar: se ficar pendurado, cai no jeito antigo (senão travava o microfone E a fala, que espera o microfone abrir)
      await Promise.race([c.audioWorklet.addModule(micUrl), new Promise((_, rej) => setTimeout(() => rej(new Error('demorou para carregar')), 3000))]);
      if (ctx !== c) return; // fecharam o microfone enquanto carregava
      const node = new AudioWorkletNode(c, 'kobi-mic', { numberOfInputs: 1, numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit', processorOptions: { size: Math.round(c.sampleRate * 0.085) } });
      let got = 0;
      node.port.onmessage = (e) => { got++; if (ctx === c && proc === node) frame(e.data, c.sampleRate); };
      src.connect(node); proc = node; micPath = 'worklet';
      // segurança: se em 2,5 s não chegou som nenhum por este caminho, volta para o jeito antigo (que sempre funcionou)
      setTimeout(() => { if (ctx === c && proc === node && !got) { try { node.port.onmessage = null; src.disconnect(node); } catch { /* */ } oldTap(c, src, 'sem som pelo caminho novo'); } }, 2500);
    } catch (err) {
      if (ctx !== c) return;
      oldTap(c, src, String((err && err.message) || err));
    }
  }
  function oldTap(c, src, why) {
    const sp = c.createScriptProcessor(c.sampleRate <= 24000 ? 1024 : 4096, 1, 1);
    sp.onaudioprocess = (e) => { if (ctx === c) frame(e.inputBuffer.getChannelData(0), e.inputBuffer.sampleRate); };
    src.connect(sp); sp.connect(c.destination); proc = sp; micPath = 'antigo'; dbg('captura', 'jeito antigo: ' + String(why).slice(0, 70));
  }
  // celular como microfone: o som chega pelo Wi-Fi (16 kHz) e passa pelo mesmo caminho do microfone do PC
  let phoneLast = 0;
  function phonePcm(b) {
    phoneLast = Date.now();
    if (!stream || !stream.phone || !ctx) return;
    const u8 = b instanceof Uint8Array ? b : new Uint8Array(b); const n = u8.byteLength >> 1; if (!n) return;
    const dv = new DataView(u8.buffer, u8.byteOffset, n * 2); const f = new Float32Array(n);
    for (let i = 0; i < n; i++) f[i] = dv.getInt16(i * 2, true) / 32768;
    frame(f, 16000);
  }
  if (window.api && api.onPhoneAudio) api.onPhoneAudio(phonePcm);
  async function startPhoneMic() {
    ctx = new AudioContext({ sampleRate: 16000 });
    if (model) { rec = new model.KaldiRecognizer(16000); wireRec(); loadVocab().then(() => { if (ctx && !ua && !localOn()) makeKws(); }); }
    stream = { phone: true, getTracks: () => [] }; micLabel = '📱 Celular';
    if (Date.now() - phoneLast > 5000) opts.onError && opts.onError('📱 O celular não está mandando som. Abra a aba Microfone no celular e escolha "Só microfone".');
    return true;
  }
  function stopMic() {
    try { if (proc && proc.port) proc.port.onmessage = null; } catch { /* */ }
    try { proc && proc.disconnect(); } catch { /* */ } try { stream && stream.getTracks().forEach((t) => t.stop()); } catch { /* */ } try { ctx && ctx.close(); } catch { /* */ }
    try { rec && rec.remove(); } catch { /* */ } try { kws && kws.remove(); } catch { /* */ }
    proc = null; stream = null; ctx = null; rec = null; kws = null; kwsSig = ''; kwsFed = 0; level = 0; ua = false; ring = []; ringLv = []; ringLen = 0; vlog = [];
    recSent = 0; recGot = 0; recFlush = 0; recT = 0; recMap = null; recCut = -1; recTent = false; kwsSent = 0; kwsGot = 0; kwsAsk = 0; releasing = false; stretch = 0; gapMs = 0; micPath = '';
  }
  // O reconhecedor livre (offline) é o mais pesado: só trabalha quando o texto dele vai ser usado.
  //  - esperando o chamado: quem ouve é só o detector (bem mais leve). O livre só entra se não existir detector para o nome;
  //  - ouvindo o pedido: só sem Whisper (com Whisper ele é reserva: se a nuvem falhar, a gravação passa por ele na hora);
  //  - "interromper" e ensinar/testar: sempre.
  // Sem Whisper, ele entra assim que o detector vê o nome abrindo a frase (firstHear): ouve o trecho desde o começo e segue ao vivo,
  // então quando você termina de falar o texto já está pronto. O que veio antes do fim do nome sai do texto pelo horário das palavras.
  // (No teste do chamado da tela de Voz, sem Whisper, ele também ouve: é o texto que aparece em "ouvi…".)
  let recTent = false; // o reconhecedor livre está ouvindo este trecho por causa de um possível chamado
  // tela do Furana (draftOn): mesmo com o Whisper, o livre ouve enquanto você FALA, só para mostrar as palavras ao vivo
  // (o texto que vale continua sendo o do Whisper). Em silêncio ele não trabalha — não pesa no PC.
  const liveFree = () => localOn()
    ? (mode === 'barge' || (draftOn && mode === 'talk' && (loudMs > 0 || Date.now() - lastVoiceAt < 1500)))
    : (mode === 'barge' || mode === 'listen' || (mode === 'wake' ? (!kws || recTent || (!!probe && !cloudOn)) : !cloudOn || (draftOn && mode === 'talk' && (loudMs > 0 || Date.now() - lastVoiceAt < 1500))));
  // Cada mensagem enviada a um reconhecedor (pedaço de som ou pedido de resultado) volta como exatamente um evento, na ordem.
  // Contando os dois lados dá para saber se ele já processou tudo e o que é resto de uma frase anterior.
  let recSent = 0, recGot = 0, recFlush = 0, recLast = 0; // livre: enviadas · recebidas · até qual é resto antigo · hora do último evento
  let kwsSent = 0, kwsGot = 0, kwsAsk = 0;                // detector: enviadas · recebidas · número do último pedido de resultado
  // Relógio do reconhecedor livre: ele marca o horário de cada palavra em segundos de som que já recebeu desde que foi criado.
  let recT = 0;       // amostras de som já enviadas a ele
  let recMap = null;  // { rec0, det0 }: o mesmo instante no relógio dele e no do detector (para achar nele o fim do nome)
  let recCut = -1;    // depois de acordar: só valem as palavras ditas depois deste horário (fim do nome); -1 = vale tudo
  function recFeed(d, sr) { try { rec.acceptWaveformFloat(d, sr); recSent++; recT += d.length; } catch { /* */ } }
  // manda o som para os reconhecedores offline (o detector do chamado só ouve enquanto espera o chamado)
  function feed(d, sr, both, lv) {
    if (rec && liveFree()) recFeed(d, sr);
    if (both && kws) { try { kws.acceptWaveformFloat(d, sr); kwsSent++; kwsFed += d.length; vlog.push([kwsFed / sr, d.length / sr, lv]); if (vlog.length > 400) vlog.shift(); } catch { /* */ } }
  }
  // espera o reconhecedor livre terminar o que já recebeu (no máximo max ms; desiste também se ele ficar 0,6 s mudo)
  function recIdle(max) {
    return new Promise((res) => {
      const t0 = performance.now();
      const tick = () => { const now = performance.now(); if (!rec || recGot >= recSent || now - t0 >= max || now - Math.max(recLast, t0) > 600) res(); else setTimeout(tick, 20); };
      tick();
    });
  }
  // (sem Whisper) o detector viu o nome abrindo este trecho: o reconhecedor livre, que estava parado, recebe o trecho desde o
  // começo (com o nome: ele precisa do contexto) e passa a ouvir ao vivo. Se no fim não era o chamado, o que ele ouviu é descartado.
  function firstHear() {
    if (cloudOn || !rec || !kws || recTent || probe || mode !== 'wake' || !ua) return;
    resetFree(); const sr = rate();
    const pad = new Float32Array(Math.round(sr * 0.25)); for (let i = 0; i < pad.length; i++) pad[i] = (Math.random() * 2 - 1) * 0.0003;
    recFeed(pad, sr); // um respiro de quase silêncio antes
    const from = Math.max(0, Math.min(segIdx, utt.length)); let before = 0; for (let i = 0; i < from; i++) before += utt[i].length;
    recMap = { rec0: recT / sr, det0: uttT0 + before / sr };
    for (let i = from; i < utt.length; i++) recFeed(utt[i], sr);
    recTent = true;
  }
  // (reserva) passa uma gravação pronta pelo reconhecedor offline → texto
  function offlineDecode(audio) {
    return new Promise((res) => {
      let r = null, done = false, last = performance.now(), finals = 0, asked = false, iv = null; const parts = []; let partial = '';
      const fin = () => { if (done) return; done = true; clearInterval(iv); try { r && r.remove(); } catch { /* */ } res((parts.join(' ') || partial).replace(/\s+/g, ' ').trim()); };
      try {
        r = new model.KaldiRecognizer(audio.sr);
        r.on('result', (m) => { last = performance.now(); if (asked) finals++; const t = ((m.result && m.result.text) || '').trim(); if (t) parts.push(t); partial = ''; });
        r.on('partialresult', (m) => { last = performance.now(); partial = (m.result && m.result.partial) || partial; });
        for (const c of audio.chunks) r.acceptWaveformFloat(c, audio.sr);
        r.retrieveFinalResult(); asked = true;
        const t0 = performance.now();
        iv = setInterval(() => { const now = performance.now(); if ((finals > 0 && now - last > 250) || now - t0 > 12000) fin(); }, 60);
      } catch { fin(); }
    });
  }
  const rms = (d) => { let s = 0; for (let i = 0; i < d.length; i += 16) s += d[i] * d[i]; return Math.sqrt(s / (d.length / 16)); };
  // Som "sustentado": quantos ms seguidos (em passos de ~10 ms, tolerando buraquinhos de até 20 ms) o som ficou acima do limite.
  // Fala tem trechos de 60 ms ou mais (qualquer vogal); clique de mouse, tecla e bipe são mais curtos. O trecho continua de um pedaço para o outro.
  let stretch = 0, gapMs = 0;
  function sustained(d, sr, th) {
    const n = Math.max(8, Math.round(sr * 0.01)); const ms = (n / sr) * 1000; const t2 = th * th; let best = stretch; const step = sr > 24000 ? 4 : 2;
    for (let i = 0; i + n <= d.length; i += n) {
      let s = 0, k = 0; for (let j = i; j < i + n; j += step) { s += d[j] * d[j]; k++; }
      if (s / k > t2) { stretch += ms + (stretch > 0 ? gapMs : 0); gapMs = 0; if (stretch > best) best = stretch; }
      else { gapMs += ms; if (gapMs > 20) { stretch = 0; gapMs = 0; } }
    }
    return best;
  }

  /* ---- cada pedacinho de som (do PC ou do celular) ---- */
  let loudMs = 0, voiceSeenAt = 0, burstAt = 0, lvlEma = 0, talkBase = 0, uttPeak = 0;
  let warm = false, pre = [], preLen = 0;
  // microfone escolhido mudo (fone desligado, sem bateria, longe do PC): chega silêncio absoluto, zero.
  // Em vez de "fale mais perto" para sempre, troca sozinho para o microfone padrão do Windows e avisa.
  let deadMic = '', deadMs = 0, usingChosen = false, chosenAlive = false;
  // Vigia do microfone: em alguns PCs a captura "morre" sem avisar (ex.: depois de abrir e fechar as Configurações) e o
  // "Ei, Furana" para de responder até reabrir o app. Se o microfone deveria estar ouvindo e parou de chegar som, reinicia ele sozinho.
  let lastFrameAt = 0, micWatchT = null, micFixing = false, micRestarts = 0;
  async function micCheck(force) {
    if (micFixing || !stream || stream.phone || paused) return;
    const want = wakeOn || warm || clap || mode !== 'off'; if (!want) return;
    const tr = stream.getAudioTracks && stream.getAudioTracks()[0];
    const dead = !tr || tr.readyState === 'ended' || (ctx && ctx.state === 'closed') || Date.now() - lastFrameAt > 5000;
    if (ctx && ctx.state === 'suspended') { try { await ctx.resume(); } catch { /* */ } }
    if (!dead && !force) return;
    if (!dead && force && Date.now() - lastFrameAt < 1500) return; // está chegando som: tudo certo
    micFixing = true; micRestarts++; dbg('captura', 'microfone parou: reiniciando');
    const w = wakeOn, m = mode;
    try { stopMic(); await new Promise((r) => setTimeout(r, 300)); if (w || warm || clap || m !== 'off') { await startMic(); if (w && mode === 'off') setMode('wake'); } } catch { /* */ }
    lastFrameAt = Date.now(); micFixing = false;
  }
  micWatchT = setInterval(() => { micCheck(false); }, 3000);
  // ---- chamado pela VOZ GRAVADA (src/voicematch.js): compara o som ao vivo com as gravações da pessoa ----
  let VM = null, VMsig = '', CAP = null;
  function vmSync() {
    if (typeof KMatch === 'undefined') return null; const p = cfg().voiceprints; const sig = p && p.models ? p.models.length + ':' + p.thr : '';
    if (sig !== VMsig) { VMsig = sig; VM = null; if (sig) { try { VM = KMatch.Detector(); VM.set(p.models.map(KMatch.unpack), p.thr); } catch { VM = null; } } }
    return VM;
  }
  function frame(d, sr) {
    lastFrameAt = Date.now();
    level = rms(d);
    if (CAP) capFrame(d, sr);
    if (mode === 'wake' && !confirming) { const vm = vmSync(); if (vm && vm.ready) { const h = vm.push(d, sr); if (h) { dbg('voz-gravada', 'bateu ' + h.d.toFixed(2) + ' / ' + h.thr.toFixed(2)); wake(true, null, null); return; } } }
    if (!stream.phone) {
      if (level < 1e-7) deadMs += (d.length / sr) * 1000; else { deadMs = 0; chosenAlive = true; }
      // fone Bluetooth leva alguns segundos para ligar o microfone (vem silêncio total no começo): espera um pouco antes de trocar
      if (deadMs > (chosenAlive ? 3500 : 12000)) {
        const s = cfg(), was = micLabel, badId = curMicId || s.micId || autoMicId;
        deadMic = badId; usingChosen = false; deadMs = 0; dbg('micMudo', was);
        setTimeout(async () => {
          const real = (await listRealMics()).filter((x) => x.deviceId && x.deviceId !== 'default' && x.deviceId !== badId && !isVirtualMic(x.label));
          if (usingChosen || s.micId) await switchMicTo(real[0] ? real[0].deviceId : 'default', 'fallback');
          else if (real[0]) await switchMicTo(real[0].deviceId, 'fallback');
        }, 0);
        return;
      }
    }
    // nível de ruído do ambiente (sobe devagar, desce rápido)
    noise = level < noise ? noise * 0.9 + level * 0.1 : noise * 0.995 + level * 0.005;
    const now = Date.now(); const mus = musicOn(); const fdur = (d.length / sr) * 1000;
    // som de fundo logo que começou a ouvir (música abaixada): sua voz tem que ficar bem acima dele
    lvlEma = lvlEma * 0.8 + level * 0.2;
    if (mode === 'talk' && !holdOn && !talkBase && now - talkStartedAt >= 150) talkBase = Math.max(0.005, lvlEma);
    // som de fundo forte quando começou a ouvir (TV, novela, música de outro app): sua voz tem que ficar bem acima dele, como com a música do Furana
    const bgLoud = mode === 'talk' && talkBase > 0.01;
    const loud = level > Math.max(mus ? 0.03 : 0.012, noise * (mus ? 3.5 : 2.6), (mus || bgLoud) && mode === 'talk' ? talkBase * 2.5 : 0);
    // fala (mesmo baixa) liga os reconhecedores; estalos curtos (teclado, mouse, bipes) não
    const susMs = sustained(d, sr, Math.max(0.006, noise * 1.8) * 0.85);
    // "voz de verdade" = alto e sustentado (sílabas), não uma batida de bateria
    loudMs = loud ? loudMs + fdur : Math.max(0, loudMs - fdur * 0.5);
    // volume da sua voz nesta frase (cai devagar): TV e conversa ao fundo, bem mais baixas, não seguram a escuta aberta
    uttPeak = Math.max(uttPeak * 0.985, loudMs >= 170 ? lvlEma : 0);
    // depois que você já falou, só som com pelo menos 30% do volume da sua voz segura a escuta aberta (antes 15%: a TV segurava)
    // (com música tocando, 50%: a música no fundo segurava a escuta aberta e ele demorava muito para responder)
    if (loud && level >= uttPeak * (mode === 'talk' && uttVoiced ? (mus ? 0.5 : 0.3) : 0.15)) lastVoiceAt = now;
    if (loudMs >= 250) { voiceSeenAt = now; burstAt = now; }
    // microfone "aquecido" (segurar para falar): guarda o último ~0,8 s, para não perder o começo da frase
    if (warm && (mode === 'off' || mode === 'wake') && !paused && !speaking) { pre.push(new Float32Array(d)); preLen += d.length; while (preLen > sr * 0.8 && pre.length > 1) preLen -= pre.shift().length; }
    // palmas: só quando o Furana está quieto (sem falar, sem estar ouvindo um pedido)
    if (clap && clapDet) { if (speaking || paused || (mode !== 'off' && mode !== 'wake')) clapDet.reset(); else clapDet.push(d, sr); }
    if (paused || releasing || mode === 'off' || (speaking && mode !== 'barge')) return;
    if (mode === 'wake') { wakeFrame(d, sr, now, susMs); return; }
    pushAudio(d); feed(d, sr, false, level);
    if (mode === 'talk') talkFrame(now, mus, sr);
  }

  /* ---- esperando o chamado: só liga os reconhecedores quando alguém fala (PC parado = quase zero de processador) ---- */
  let ua = false, uaStart = 0, uaSoftAt = 0, uaAsked = false, uaAskedAt = 0, softRun = 0, ring = [], ringLv = [], ringLen = 0;
  let segIdx = 0, segStartAt = 0, heldHit = null; // trecho de fala atual (entre pausas): onde começa na gravação, quando começou, e o nome achado nele
  let freeFinals = [], freePartial = '', kwsPartial = ''; // freeFinals: trechos já fechados pelo reconhecedor livre, { t: texto, w: palavras com horário }
  // Texto do reconhecedor livre até agora. Depois de acordar (recCut), só valem as palavras ditas depois do fim do nome:
  // as dos trechos fechados vêm com horário (corte exato); o rascunho ainda aberto não tem, então o nome sai dele pelo som.
  // o trecho que tem o nome ainda está no rascunho (sem horário)?
  const cutPending = () => recCut >= 0 && !freeFinals.some((f) => f.w && f.w.length && f.w[f.w.length - 1].end >= recCut - 0.05);
  function offlineText() {
    const parts = [];
    for (const f of freeFinals) {
      if (recCut >= 0 && f.w) { const ws = []; for (const x of f.w) if ((x.start + x.end) / 2 > recCut) ws.push(x.word); if (ws.length) parts.push(ws.join(' ')); }
      else if (f.t) parts.push(f.t);
    }
    if (freePartial) { let p = freePartial; if (cutPending()) { const st = stripAny(p, true); if (st.hit) p = st.rest; } if (p) parts.push(p); }
    return parts.join(' ').replace(/\s+/g, ' ').trim();
  }
  // zera o reconhecedor livre: o que ele ainda devolver do som antigo é ignorado (não entra na frase seguinte)
  function resetFree() { freeFinals = []; freePartial = ''; recCut = -1; if (rec) { try { rec.retrieveFinalResult(); recSent++; } catch { /* */ } recFlush = recSent; } }
  // pede o texto final do que ele já ouviu e espera chegar (o rascunho vem atrasado e sem os horários das palavras)
  function freeFinal(max) { if (!rec) return Promise.resolve(); try { rec.retrieveFinalResult(); recSent++; } catch { /* */ } return recIdle(max); }
  function wakeFrame(d, sr, now, susMs) {
    const loc = localOn();
    const sus = susMs >= (loc ? 55 : 60);
    if (!ua) {
      ring.push(new Float32Array(d)); ringLv.push(level); ringLen += d.length; while (ringLen > sr * (loc ? 0.7 : 0.6) && ring.length > 1) { ringLen -= ring.shift().length; ringLv.shift(); }
      // de tempos em tempos (em silêncio), confere se o nome ou os jeitos de chamar mudaram e deixa o detector pronto
      if (!loc && !sus && now - kwsCheckAt > 3000) { kwsCheckAt = now; makeKws(); }
      if (!sus) return;
      // começou uma frase: guarda o ~0,6–0,7 s de antes (não perde a primeira sílaba)
      ua = true; uaStart = now; uaSoftAt = now; uaAsked = false; freeFinals = []; freePartial = ''; kwsPartial = ''; heldHit = null; partHit = 0; segIdx = 0; segStartAt = now - Math.min(susMs, 500); softRun = 0; uttPeak = 0;
      if (earlyWake && now - earlyWake > 8000) earlyWake = 0;
      if (!loc) makeKws();
      vlog = []; utt = ring; uttLen = ringLen; ring = []; ringLen = 0; uttT0 = kwsFed / sr;
      if (!loc) {
        if (rec && liveFree()) resetFree();
        for (let i = 0; i < utt.length; i++) feed(utt[i], sr, true, ringLv[i]);
      }
      ringLv = [];
      return;
    }
    pushAudio(d);
    if (!loc) feed(d, sr, true, level);
    if (sus) {
      uaSoftAt = now;
      if (uaAsked && (!loc || !confirming)) {
        // voltou a falar depois de uma pausa: começa um trecho novo (o nome pode abrir este trecho)
        if (now - uaAskedAt > 250) { heldHit = null; partHit = 0; freeFinals = []; freePartial = ''; recTent = false; segIdx = Math.max(0, utt.length - 6); segStartAt = now; }
        uaAsked = false; // a próxima pausa pede o resultado de novo
      }
    }
    const sil = now - uaSoftAt;
    if (loc) {
      if (!uaAsked && !confirming && (sil >= 300 || (now - segStartAt >= 2400 && uttLen >= sr * 1.0))) { uaAsked = true; uaAskedAt = now; askWake(); }
      if (uaAsked && !confirming && sil >= 450) { endUa(true); return; }
      if ((sil >= 1200 && !confirming) || sil >= 4000 || now - uaStart > 20000) endUa(true);
      return;
    }
    if (!uaAsked && sil >= 280) { uaAsked = true; uaAskedAt = now; askWake(); }
    // O detector já respondeu a esta pausa e não era o chamado (nada pendente): fecha a fala e volta a esperar, guardando o
    // finalzinho como pré-gravação da próxima. (Antes os reconhecedores ficavam ligados mais ~1 s de silêncio depois de cada frase.)
    if (uaAsked && kws && kwsGot >= kwsAsk && !confirming && !heldHit && sil >= 400) { endUa(true); return; }
    if ((sil >= 1200 && !confirming) || sil >= 4000 || now - uaStart > 20000) endUa();
  }
  // checa se uma transcrição começa com o chamado do assistente (nome principal, variantes ou nome alternativo)
  function matchWakeText(txt) {
    const rawTxt = String(txt || '').trim();
    if (!rawTxt) return { hit: false, rest: '' };
    const s = cfg(); const name = nameOf(); const sens = s.music ? 'strict' : (s.sens || 'normal');
    let st = stripAny(rawTxt, false);
    if (st.hit) {
      if (!st.alt && norm(name) === 'kobi' && !/^k[oó]b/i.test(norm(rawTxt).replace(/^((ei|hei|hey|oi|e|a|o|ai|eh|ow|ola|opa) )+/, ''))) {
        const first = norm(rawTxt).split(' ').filter((w) => w && !FILLERS.has(w))[0] || '';
        if (REAL_NEAR.has(first) && first !== norm(name)) st = { hit: false, rest: rawTxt };
      }
      if (st.hit) return st;
    }
    const tn = norm(rawTxt);
    const nv = (s.variants || []).map(norm).find((v) => v && goodVariant(v, name) && (tn === v || tn.startsWith(v + ' ')));
    if (nv) return { hit: true, rest: rawTxt.split(/\s+/).slice(nv.split(' ').length).join(' ').replace(/^[\s,.!?:;…-]+/, '').trim() };
    if (sens !== 'strict') {
      const sp = stripAny(rawTxt, true);
      if (sp.hit && (sens === 'flex' || phon(name).length >= 5)) return sp;
      const raw = rawTxt.split(/\s+/).filter(Boolean);
      if (raw.length >= 2 && /^(ola|fala|salve|eae|eai|oi|ei|hey|hei|alo|bom|boa|escuta|ouve)$/i.test(norm(raw[0]))) {
        const s2 = stripAny(raw.slice(1).join(' '), true);
        if (s2.hit) return s2;
      }
      if (sens === 'flex') {
        const wm = wakeMatch(rawTxt, name, s.variants || []) || altNames().map((a) => wakeMatch(rawTxt, a, altHeard(a))).find(Boolean);
        if (wm) {
          const restWords = wm.rest ? wm.rest.split(' ').length : 0;
          const restOrig = restWords ? raw.slice(Math.max(0, raw.length - restWords)).join(' ').replace(/^[\s,.!?:;…-]+/, '').trim() : '';
          return { hit: true, rest: restOrig };
        }
      }
    }
    return { hit: false, rest: rawTxt };
  }
  function confirmWakeLocal() {
    if (mode !== 'wake' || !ua || confirming) return;
    const chunks = utt.slice(Math.max(0, segIdx));
    if (!chunks.length || peakOf(chunks) < Math.max(0.01, noise * 2.0)) return;
    confirming = true;
    const voiceAt = lastVoiceAt;
    const snapLen = snapNow();
    const audio = { chunks, sr: rate() };
    dbg('local-wake', 'verificando');
    whisper(audio, 'wake').then((r) => {
      confirming = false;
      if (mode !== 'wake') return;
      const txt = String((r && r.text) || '').trim();
      if (!txt) { if (ua && Date.now() - uaSoftAt >= 400) endUa(true); return; }
      if (probe && opts.onAnyPartial) opts.onAnyPartial(txt);
      const st = matchWakeText(txt);
      if (!st.hit) {
        dbg('nao-era', txt);
        if (earlyWake) { earlyWake = 0; opts.onWakeMiss && opts.onWakeMiss(); }
        if (ua && Date.now() - uaSoftAt >= 400) endUa(true);
        return;
      }
      opts.onHeard && opts.onHeard(txt, true);
      const gone = !ua;
      if (gone) { utt = []; uttLen = 0; }
      wake(!st.rest, { text: txt, voiceAt: gone ? lastVoiceAt : voiceAt, snapLen: gone ? 0 : snapLen }, null);
    }).catch(() => { confirming = false; });
  }
  // pausa na fala: pede o resultado (com Parakeet local, verifica direto; senão usa o detector offline)
  function askWake() {
    if (localOn()) { confirmWakeLocal(); return; }
    if (kws) { try { kws.retrieveFinalResult(); kwsSent++; kwsAsk = kwsSent; } catch { /* */ } } else setTimeout(() => judge(null), 200);
    if (rec && liveFree()) { try { rec.retrieveFinalResult(); recSent++; } catch { /* */ } }
  }
  // fim desta fala. keep = guarda o finalzinho (até 0,6 s) como pré-gravação: a próxima fala pode começar logo em seguida
  function endUa(keep) {
    const r = [], rl = []; let n = 0;
    if (keep) { const max = rate() * 0.6; for (let i = utt.length - 1, j = vlog.length - 1; i >= 0 && n + utt[i].length <= max; i--, j--) { r.unshift(utt[i]); rl.unshift(j >= 0 ? vlog[j][2] : 0); n += utt[i].length; } }
    ua = false; utt = []; uttLen = 0; ring = r; ringLv = rl; ringLen = n; softRun = 0; freeFinals = []; freePartial = ''; kwsPartial = ''; heldHit = null; recTent = false;
  }

  let earlyWake = 0, confirming = false, confirmTimes = [], partHit = 0;
  function onKwsPartial(p) {
    kwsPartial = p; if (mode !== 'wake' || !ua || !p) return;
    if (!(Date.now() - segStartAt < 1500 && kwsTextHit(p))) return;
    partHit = Date.now(); warmCloud(); // o rascunho do detector tem o nome abrindo este trecho
    firstHear(); // (sem Whisper) o reconhecedor livre já começa a ouvir o pedido
    // acende assim que ouve o nome abrindo a frase (a confirmação vem na pausa)
    if (!earlyWake) { earlyWake = Date.now(); dbg('wakeEarly', p); opts.onWakeEarly && opts.onWakeEarly(); }
  }
  function onKwsFinal(words) {
    if (mode !== 'wake' || !ua) { if (words.length) dbg('detector atrasado', words.map((w) => w.word).join(' ')); return; }
    const hit = kwsFind(words); kwsPartial = '';
    if (words.length) dbg('detector?', words.map((w) => w.word + ':' + (Math.round(w.conf * 100) / 100)).join(' ')); else if (uaAsked) dbg('detector?', '(nada)');
    if (hit) { const ok = hitOk(hit); dbg('nome', `nota ${hit.conf.toFixed(2)} · ${hit.dur.toFixed(2)} s · ${ok ? 'abriu a frase' : 'no meio da fala (ignorado)'}`); if (ok && (!heldHit || hit.conf > heldHit.conf)) { heldHit = hit; firstHear(); } }
    // certeza total (medido: nenhum acordar falso em frases comuns): acorda na hora, mesmo no meio da frase
    if (heldHit && !kwsDec && !confirming && !cfg().music && heldHit.conf >= (phon(nameOf()).length <= 5 ? 0.99 : 0.9)) { const h = heldHit; heldHit = null; wake(!h.tail, null, h); return; }
    // o detector às vezes responde sozinho no meio da fala: guarda e decide na pausa
    if (uaAsked) { const h = heldHit; heldHit = null; judge(h); }
  }
  // decide se foi o chamado
  function judge(hit) {
    if (mode !== 'wake' || !ua || confirming) return;
    const s = cfg(); const name = nameOf(); const strict = !!s.music; // música tocando: mais rigoroso
    const short = phon(name).length <= 5; const sens = s.sens || 'normal';
    if (!kws) {
      // sem detector para este nome (não achei no modelo offline um jeito de escrever): compara o texto do reconhecedor livre, como antes
      const free = offlineText(); if (!free) return;
      wakeMatch.sens = strict ? 'strict' : sens; const fz = wakeMatch(free, name, s.variants || []) || altNames().map((a) => wakeMatch(free, a, altHeard(a))).find(Boolean); wakeMatch.sens = sens;
      if (!fz) return; opts.onHeard && opts.onHeard(free, true);
      if (cloudOn && canConfirm()) confirmWake(null); else if (!strict || !cloudOn) wake(!fz.rest);
      return;
    }
    if (!hit) {
      // chamado curtinho ("Furana."): às vezes o detector escreve o nome no rascunho e desiste na hora de fechar. Com Whisper, vale conferir.
      if (!kwsDec && !strict && partHit >= segStartAt && Date.now() - segStartAt < 2500 && canConfirm()) { partHit = 0; confirmWake(null); }
      return;
    }
    const free = offlineText(); if (free) opts.onHeard && opts.onHeard(free, true);
    if (kwsDec) {
      // sem Whisper: o detector (com as iscas) decide sozinho
      const need = strict ? 0.9 : sens === 'strict' ? (short ? 0.8 : 0.6) : sens === 'flex' ? (short ? 0.3 : 0) : (short ? 0.6 : 0.3);
      if (hit.conf >= need) wake(!hit.tail, null, hit);
      return;
    }
    // com Whisper: o detector só propõe; quem confirma é o Whisper
    if (hit.conf < (strict ? 0.6 : 0.3)) return;
    if (strict && !(burstAt && Date.now() - burstAt < 6000)) return;
    if (canConfirm()) confirmWake(hit);
    else if (hit.conf >= (short ? 0.99 : 0.9)) wake(!hit.tail, null, hit); // muitas confirmações seguidas (ou no limite da hora): só com certeza
  }
  function canConfirm() { const now = Date.now(); confirmTimes = confirmTimes.filter((t) => now - t < 3600e3); return !confirming && confirmTimes.filter((t) => now - t < 60000).length < 8 && confirmTimes.length < 90; }
  // o Whisper escreve o que ouviu; se a frase começa com o nome, era o chamado
  function confirmWake(hit) {
    confirming = true; confirmTimes.push(Date.now());
    cutFront(Math.max(0, segIdx)); segIdx = 0; // só o trecho que começa no nome
    const voiceAt = lastVoiceAt; const snapLen = snapNow(); const audio = { chunks: utt.slice(), sr: rate() };
    dbg('confirma', hit ? 'nota ' + hit.conf.toFixed(2) : 'pelo rascunho');
    const fallback = () => { // a nuvem falhou: decide pelo detector, só com bastante certeza
      if (mode !== 'wake' || !hit) return; const short = phon(nameOf()).length <= 5;
      if (hit.conf >= (short ? 0.99 : 0.9)) wake(!hit.tail, null, hit);
    };
    whisper(audio).then((r) => {
      confirming = false; if (mode !== 'wake') return;
      if (!r.ok) { fallback(); return; }
      let st = stripAny(r.text, false); const altHit = !!st.alt;
      if (!st.hit && hit && hit.conf >= 0.9) {
        // o detector tinha certeza e o Whisper escreveu uma palavrinha parecida ("Corêa.", "Cobe"): era o nome
        const w = norm(r.text).split(' ').filter(Boolean); if (w.length && w.length <= 2 && lev(phon(w.join('')), phon(nameOf())) <= 2) st = { hit: true, rest: '' };
      }
      if (!st.hit && hit && hit.conf >= 0.8) {
        // o detector ouviu o nome com boa nota e a nuvem escreveu a primeira palavra de outro jeito ou grudada ("Eikobi", "Kuby"): era o nome
        const raw = String(r.text || '').trim().split(/\s+/); const c = phon(raw[0] || ''); const k = phon(nameOf()); const tol = k.length >= 4 ? 1 : 0;
        const rest = (n) => raw.slice(n).join(' ').replace(/^[\s,.!?:;…-]+/, '').trim();
        // ("Encore, abre o YouTube": o "ei" virou "en" grudado no nome)
        if (c && [c, c.replace(/^i+/, ''), c.replace(/^oi/, ''), c.replace(/^(in|im|i)+/, '')].some((x) => x.length >= 2 && lev(x, k) <= tol)) st = { hit: true, rest: rest(1) };
        // ("E com…": a nuvem separou o "ei" e escreveu só o começo do nome) — só com nota alta do detector
        else if (hit.conf >= 0.9 && raw.length >= 2 && FILLERS.has(norm(raw[0])) && k.length >= 3) { const c2 = phon(raw[1]); if (c2.length >= 2 && c2.length < k.length && c2.slice(0, 2) === k.slice(0, 2) && lev(c2, k) <= 2) st = { hit: true, rest: rest(2) }; }
      }
      // nome alternativo ("Furana"): o detector ouviu "jarbas" com certeza e o Whisper escreveu só o começo do nome
      // ("E já, nós, contra a previsão do tempo…" no registro do dono, 06/12): era o chamado
      if (!st.hit && hit && hit.conf >= 0.9 && kwsOwner.get(hit.key)) {
        const dono = kwsOwner.get(hit.key); const k = phon(dono); const raw = String(r.text || '').trim().split(/\s+/).filter(Boolean);
        let i = 0; while (i < 2 && i < raw.length - 1 && FILLERS.has(norm(raw[i]))) i++;
        const c1 = phon(raw[i] || ''), c2 = phon((raw[i] || '') + (raw[i + 1] || ''));
        const SEG = new Set(['vis', 'vi', 'viz', 'ves', 'vas', 'bis', 'nos', 'is', 'fis', 'vez']);
        if (k.length >= 4 && c1.length >= 2 && c1.slice(0, 2) === k.slice(0, 2) && (lev(c1, k) <= 3 || lev(c2, k) <= 2 || norm(hit.word || hit.key || '').startsWith('jarb'))) {
          const pula = i + 1 + (raw[i + 1] && SEG.has(norm(raw[i + 1])) ? 1 : 0);
          st = { hit: true, rest: raw.slice(pula).join(' ').replace(/^[\s,.!?:;…-]+/, '').trim(), alt: true, altName: dono }; dbg('alt-perto', r.text);
        }
      }
      // jeitos que a pessoa ensinou em "Ensinar meu chamado" (antes só valiam no modo offline): se o Whisper escreveu um deles, é o chamado
      if (!st.hit) {
        const t = norm(r.text); const nv = (cfg().variants || []).map(norm).find((v) => v && goodVariant(v, nameOf()) && (t === v || t.startsWith(v + ' ')));
        if (nv) { dbg('ensinado', r.text); st = { hit: true, rest: String(r.text || '').trim().split(/\s+/).slice(nv.split(' ').length).join(' ').replace(/^[\s,.!?:;…-]+/, '').trim() }; }
      }
      // o Whisper escreve certo: se a primeira palavra (tirando "ei", "e"…) é uma palavra de verdade parecida com o nome
      // ("coube", "desculpe", "cobre", "jardins"), a pessoa disse essa palavra, não chamou o Furana
      if (st.hit && !altHit && norm(nameOf()) === 'kobi' && !/^k[oó]b/i.test(norm(r.text).replace(/^((ei|hei|hey|oi|e|a|o|ai|eh|ow|ola|opa) )+/, ''))) {
        const first = norm(r.text).split(' ').filter((w) => w && !FILLERS.has(w))[0] || '';
        if (REAL_NEAR.has(first) && first !== norm(nameOf())) { dbg('palavra-real', r.text); st = { hit: false }; }
      }
      if (!st.hit) { dbg('nao-era', r.text); if (earlyWake) { earlyWake = 0; opts.onWakeMiss && opts.onWakeMiss(); } return; }
      const gone = !ua; if (gone) { utt = []; uttLen = 0; }
      wake(false, { text: r.text, voiceAt: gone ? lastVoiceAt : voiceAt, snapLen: gone ? 0 : snapLen }, gone ? null : hit);
    }).catch(() => { confirming = false; fallback(); });
  }
  let wakeUtt = false; // a gravação atual ainda começa com o nome (tira do texto depois, comparando pelo som)
  let probe = null;    // teste do chamado (tela de Voz): só avisa que acordou, sem ouvir pedido
  let uttT0 = 0;       // em que segundo do relógio do detector começa a gravação atual
  let uttBase = 0;     // quantos pedaços já saíram do começo da gravação (para marcar "até aqui já foi transcrito" sem errar a conta)
  const snapNow = () => uttBase + utt.length;
  // tira pedaços do começo da gravação (e acerta o relógio)
  function cutFront(n) { if (n <= 0) return; const c = utt.splice(0, n); let s = 0; for (const x of c) s += x.length; uttLen -= s; uttT0 += s / rate(); uttBase += c.length; }
  // tira tudo que veio antes de uma marca (snapNow) da gravação
  function cutTo(mark) { cutFront(Math.max(0, Math.min(utt.length, mark - uttBase))); }
  // tira da gravação o trecho do nome: o pedido vai para o Whisper sem o "Furana" na frente (o nome mal entendido não suja mais o texto)
  function cutName(hit) {
    if (!hit) return false; const sr = rate(); let left = Math.round((hit.start + hit.dur + 0.03 - uttT0) * sr); if (!(left > 0)) return false;
    let n = 0; while (n < utt.length && utt[n].length <= left) { left -= utt[n].length; n++; }
    cutFront(n);
    if (left > 0 && utt.length) { utt[0] = utt[0].subarray(left); uttLen -= left; uttT0 += left / sr; } // corta no meio do pedaço, exatamente no fim do nome
    return true;
  }
  // acordou. onlyName = só chamou (espera o pedido); known = texto que o Whisper já escreveu dessa frase; hit = onde o detector achou o nome
  function wake(onlyName, known, hit) {
    dbg('wake', known ? 'confirmado: ' + known.text : onlyName ? 'só o nome' : 'com pedido'); chime(); warmCloud(); earlyWake = 0; heldHit = null;
    { let who = null; if (known) { const st = stripAny(known.text, false); if (st.hit) who = st.altName || nameOf(); } if (!who && hit) who = kwsOwner.get(hit.key) || nameOf(); lastWake = { name: who || nameOf(), text: known ? known.text : '', at: Date.now() }; }
    if (probe) { const p = probe; probe = null; p(true); return; }
    const quiet = Date.now() - uaSoftAt >= 200;
    // já falou alguma coisa depois do nome? (o detector não conta: ele pode responder só "nome" com o pedido já em andamento)
    const said = hit ? voicedAfter(hit) >= 0.15 : !onlyName;
    // (sem Whisper, nome com detector) o reconhecedor livre entra neste trecho, se ainda não tinha entrado,
    // e o texto passa a valer só do fim do nome em diante (pelo horário das palavras)
    let timed = false;
    if (!known && !cloudOn && hit && kws && rec) { firstHear(); if (recTent && recMap) { recCut = Math.max(0, recMap.rec0 + (hit.start + hit.dur - recMap.det0)); timed = true; } }
    recTent = false;
    ua = false; ring = []; ringLv = []; ringLen = 0; softRun = 0;
    followMode = false; holdOn = false; talkStartedAt = Date.now(); talkBase = Math.max(0.005, noise);
    quietLoop = false; nameHit = true; draftOn = !!cfg().patient; uttStartAt = Date.now(); // acordou pelo nome (detector)
    spec = null; specSeq++; specN = 0; emptyN = 0; pending = null; specDoneAt = 0; done = [];
    mode = 'talk'; dbg('mode', 'talk'); wakeUtt = true; uttVoiced = true;
    if (!known) {
      if (timed) { wakeUtt = false; uttVoiced = said; if (!said) loudMs = 0; } // sem Whisper: o nome sai do texto pelo horário
      else if (cloudOn && hit && cutName(hit)) { wakeUtt = false; uttVoiced = said; if (!said) loudMs = 0; } // com Whisper: o trecho do nome sai da gravação
      else if (!said && quiet) { dropUtt(snapNow()); wakeUtt = false; uttVoiced = false; loudMs = 0; } // só chamou: joga fora o nome e espera o pedido
    }
    opts.onWake && opts.onWake(said || (!!known && !onlyName)); opts.onState && opts.onState('talk');
    resetTalkTimer();
    if (known) {
      handleTranscript(known.text, known.voiceAt, known.snapLen, false);
      // a frase continua (ou ficou esperando o resto): daqui em diante a gravação vai sem o nome
      if (mode === 'talk' && cloudOn && cutName(hit)) wakeUtt = false;
    }
  }

  /* ---- ouvindo o pedido: decide que você terminou pelo silêncio + pelo texto ---- */
  let utt = [], uttLen = 0;
  let uttVoiced = false, spec = null, specSeq = 0, specDoneAt = 0, specN = 0, emptyN = 0, pending = null, talkStartedAt = 0;
  let holdOn = false, lastEngine = 'offline', cloudOn = false, sttEngine = null, listenRaw = false, lastListenAudio = null;
  const localOn = () => sttEngine === 'local';
  // frase que ainda pede continuação: termina em "e", "de", "para"… ou é só um verbo que precisa de complemento
  const CONNECT = new Set('e de do da dos das que pra para pro o a os as um uma com porque mas entao tipo ai no na nos nas em sobre quando se meu minha como qual quais quanto onde mais tambem ou seu sua isso esse essa ate por pelo pela ao aos'.split(' '));
  const NEEDS_MORE = new Set('toca tocar abre abrir coloca colocar bota botar poe liga ligar manda mandar pesquisa pesquisar procura procurar cria criar traduz traduzir calcula anota lembra quero queria preciso gostaria pode poderia'.split(' '));
  function incomplete(cmd) {
    const raw = String(cmd || '').trim(); if (/(,|…|\.\.\.|-)$/.test(raw)) return true;
    const w = norm(raw).split(' ').filter(Boolean); if (!w.length) return false;
    if (CONNECT.has(w[w.length - 1])) return true;
    return w.length === 1 && NEEDS_MORE.has(w[0]);
  }
  // P1: silêncio para já mandar transcrever (sem parar de ouvir) · END: silêncio para dar a frase por terminada ·
  // P2: quanto esperar quando a frase parece incompleta. Pergunta (termina em "?") encerra assim que o texto chega.
  const P1 = () => { const s = cfg(); const base = s.dictation ? 800 : s.perf ? 450 : 650; return (cloudOn ? base : Math.max(base, 900)) + (specN >= 3 ? 600 : 0); };
  // tela do Furana (patient): conversa com calma — uma pausa para pensar não corta a frase.
  // 06/12: 2,1 s era demais ("fica me ouvindo um tempão antes de responder") → 1,3 s (frase pela metade continua com 2,3 s)
  const END = () => { const s = cfg(); return s.patient ? 1300 : s.dictation ? 1600 : s.perf ? 850 : 1150; };
  const P2 = () => (cfg().patient ? 2300 : cfg().dictation ? 2400 : 1900);
  // nome ouvido nesta escuta ("Furana…"): a tela do Furana sem "ouvindo sempre" só aceita o pedido com ele
  let nameHit = false, draftOn = false, quietLoop = false, uttStartAt = 0;
  // Trechos já escritos desta frase. Cada pausa fecha um trecho: o que vem depois é transcrito sozinho e emendado no fim
  // (o Whisper não precisa reescrever tudo a cada pausa — mais rápido, e o começo da frase não muda nem some).
  let done = [];
  function commit(seg, mark) { if (seg) done.push(seg); cutTo(mark); wakeUtt = false; }
  function talkFrame(now, mus, sr) {
    if (holdOn) return;
    if (loudMs >= 250) { if (!uttVoiced) uttStartAt = now; uttVoiced = true; }
    // voltou a falar enquanto o texto esperava: o trecho escrito fica guardado e a frase continua
    if (pending && lastVoiceAt > pending.voiceAt + 60) { if (cloudOn) commit(pending.seg, pending.snapLen); pending = null; }
    if (pending && now >= pending.until) { const t = pending.text; pending = null; finalize(t); return; }
    // limite: 40 s de frase, ou 9 s com música tocando (aí pode ser a letra da música)
    // (com som de fundo forte desde o começo, 15 s: um pedido não passa disso e a TV não segura a escuta por 40 s)
    // (na escuta contínua da tela do Furana conta do começo da SUA fala, não de quando o microfone abriu — senão cortava
    // o pedido de quem começou a falar no fim da janela; e lá são 7,5 s: a música não segura a escuta tanto tempo)
    const musCap = quietLoop ? (uttVoiced && now - uttStartAt > 7500) : now - talkStartedAt > 9000;
    if ((uttLen > sr * (talkBase > 0.01 ? 15 : 40) || (mus && musCap)) && !spec && !pending) { if (uttVoiced) speculate(true); else noVoiceEnd(); return; }
    if (uttVoiced && !spec && !pending && now - lastVoiceAt >= P1() && lastVoiceAt !== specDoneAt && now - talkStartedAt > 400) speculate(false);
  }
  // pausa: manda o que já foi dito para transcrever, sem parar de ouvir
  function speculate(force) {
    const seq = ++specSeq; const voiceAt = lastVoiceAt; const snapLen = snapNow(); spec = { seq }; specN++;
    const audio = { chunks: utt.slice(), sr: rate() };
    // sem Whisper: espera o reconhecedor livre terminar de ouvir o que já recebeu. Só pede o texto final (que fecha o trecho) se o nome
    // ainda estiver no rascunho: fechar o trecho bem na hora em que você volta a falar come o começo da palavra seguinte.
    (cloudOn ? Promise.resolve() : cutPending() ? freeFinal(2500) : recIdle(2500)).then(() => { const off = offlineText(); dbg('pausa', off); return transcribe(audio, off); }).then((text) => {
      if (spec && spec.seq === seq) spec = null;
      if (mode !== 'talk' || seq !== specSeq) return;
      specDoneAt = voiceAt; handleTranscript(text, voiceAt, snapLen, force);
    }).catch(() => { if (spec && spec.seq === seq) spec = null; });
  }
  function handleTranscript(text, voiceAt, snapLen, force) {
    const resumed = lastVoiceAt > voiceAt + 60; // você voltou a falar enquanto ele transcrevia
    let seg = String(text || '').trim(); let onlyName = false; let heardName = '';
    if (!done.length) { const st = wakeUtt ? matchWakeText(seg) : stripAny(seg, false); if (st.hit) { seg = st.rest; onlyName = !seg; nameHit = true; heardName = st.alt ? st.altName : nameOf(); } } // o nome só pode estar no começo da frase
    dbg('texto', (text || '(nada)') + (resumed ? ' [continua]' : ''));
    // só chamou ("Furana") e parou: continua ouvindo NESTA mesma escuta, com tempo para você falar o pedido
    // (06/12: o dono chamava "E Furana?" na escuta contínua e não acontecia nada audível — ele achava que não tinha sido ouvido) → sino
    if (onlyName && opts.onNameOnly) { if (Date.now() - lastChimeAt > 2500) chime(); opts.onNameOnly(heardName); }
    if (!seg) {
      // só o nome (ou nada que dê para entender) neste trecho: joga fora esse pedaço
      dropUtt(snapLen); wakeUtt = false;
      if (resumed) return;
      if (done.length) { // o resto da frase já estava escrito: era só barulho depois dela
        const t = done.join(' '); const until = voiceAt + END(); if (!force && until > Date.now() + 30) { pending = { text: t, seg: '', snapLen: 0, voiceAt, until }; return; }
        finalize(t); return;
      }
      uttVoiced = false; loudMs = 0; if (!onlyName && ++emptyN >= 3) { noVoiceEnd(); return; } resetTalkTimer();
      return;
    }
    const cmd = done.concat(seg).join(' ');
    opts.onPartial && opts.onPartial(cmd, false, true, { named: nameHit }); // mostra o que entendeu até aqui
    if (resumed && !force) { if (cloudOn) commit(seg, snapLen); return; } // a frase continua: este trecho fica guardado
    if (!force) {
      // o texto chegou antes do silêncio mínimo: guarda e só entrega se você continuar calado (uma pausa de 1 s para pensar não corta a frase)
      const until = voiceAt + (incomplete(cmd) ? P2() : /\?\s*$/.test(cmd) ? (cfg().patient ? 400 : 0) : END());
      if (until > Date.now() + 30) { pending = { text: cmd, seg, snapLen, voiceAt, until }; return; }
    }
    finalize(cmd);
  }
  function dropUtt(mark) { cutTo(mark); resetFree(); }
  function finalize(cmd) {
    const named = nameHit; nameHit = false;
    clearTimeout(talkTimer); pending = null; spec = null; specSeq++; wakeUtt = false; followMode = false; uttVoiced = false; done = [];
    takeAudio(); resetFree(); // (o reconhecedor livre é zerado: o texto deste pedido não pode aparecer no próximo)
    setMode(wakeOn ? 'wake' : 'off'); deliver(cmd, named);
  }
  // entrega o pedido: aplica o vocabulário já aprendido (na hora) e manda a IA estudar a frase em segundo plano (para aprender)
  // named: a frase começou com o nome (que já saiu do texto) — a tela do Furana precisa saber que você chamou
  async function deliver(cmd, named) {
    let t = cmd; const cloud = lastEngine !== 'offline'; const s = cfg(); const learn = s.learnOn !== false && window.api && api.sttFix;
    try { if (learn) t = (await api.sttFix(cmd, nameOf(), 'apply')) || cmd; } catch { t = cmd; }
    dbg('command', t + (named ? ' [chamou]' : '')); opts.onCommand && opts.onCommand(t, { named: !!named });
    try { if (learn && cloud) api.sttFix(cmd, nameOf(), 'learn').catch(() => {}); } catch { /* */ }
  }
  // ninguém falou de verdade (só barulho ou música): fecha quieto, sem mandar nada
  function noVoiceEnd() {
    if (done.length) { finalize(done.join(' ')); return; } // já tinha frase escrita: entrega o que foi dito
    clearTimeout(talkTimer); pending = null; spec = null; specSeq++; wakeUtt = false; uttVoiced = false; nameHit = false; takeAudio(); resetFree();
    const wasFollow = followMode; followMode = false; opts.onPartial && opts.onPartial(''); setMode(wakeOn ? 'wake' : 'off'); opts.onTimeout && opts.onTimeout(wasFollow);
  }
  function resetTalkTimer() {
    clearTimeout(talkTimer);
    if (holdOn) { talkTimer = setTimeout(releaseHold, 60000); return; }
    talkTimer = setTimeout(() => {
      if (mode !== 'talk') return;
      if (uttVoiced || spec || pending) { resetTalkTimer(); return; } // está falando ou conferindo: quem encerra é o silêncio
      noVoiceEnd();
    }, 15000); // espera 15 segundos de silêncio antes de encerrar a escuta
  }
  // "segurar para falar": manda tudo que foi dito enquanto a tecla estava apertada
  let releasing = false; // soltou a tecla e está esperando o texto final do reconhecedor livre (o som novo não entra mais nesta frase)
  function releaseHold() {
    if (!holdOn) return; holdOn = false; clearTimeout(talkTimer);
    if (mode !== 'talk') return;
    const seq = specSeq;
    const fin = (off) => {
      releasing = false; if (mode !== 'talk' || specSeq !== seq) return; // cancelaram (ou começaram outra fala) enquanto esperava
      const au = takeAudio(); followMode = false; wakeUtt = false; uttVoiced = false; spec = null; specSeq++; pending = null; done = []; resetFree();
      setMode(wakeOn ? 'wake' : 'off');
      if (peakOf(au.chunks) < 0.03 && !off) { opts.onPartial && opts.onPartial(''); opts.onTimeout && opts.onTimeout(false); return; }
      opts.onRefining && opts.onRefining(true);
      transcribe(au, off).then((t) => {
        opts.onRefining && opts.onRefining(false);
        const st = matchWakeText(t); const cmd = st.hit && st.rest ? st.rest : String(t || '').trim();
        if (!cmd) { opts.onPartial && opts.onPartial(''); opts.onTimeout && opts.onTimeout(false); return; }
        deliver(cmd);
      }).catch(() => { opts.onRefining && opts.onRefining(false); });
    };
    if (cloudOn || !rec) { fin(offlineText()); return; }
    // sem Whisper: pede o texto final ao reconhecedor livre e espera ele terminar de ouvir
    // (o rascunho chega atrasado: numa frase curta ainda estaria vazio, e a frase se perdia)
    releasing = true; freeFinal(2500).then(() => fin(offlineText()));
  }

  /* ---- reconhecedor livre (offline): reserva quando não tem Whisper, rascunho na tela e "interromper" ---- */
  function wireRec() {
    recSent = 0; recGot = 0; recFlush = 0; recT = 0; recMap = null; recCut = -1; recTent = false; const r = rec;
    try { r.setWords(true); } catch { /* */ } // cada palavra vem com o horário (para tirar do texto o que veio antes do fim do nome)
    // conta cada resposta; false = é de som já descartado (resetFree) ou de um reconhecedor que já foi trocado
    const got = () => { recLast = performance.now(); return r === rec && ++recGot > recFlush; };
    r.on('result', (m) => { if (!got()) { if (r === rec) freePartial = ''; return; } const t = ((m.result && m.result.text) || '').trim(); if (t) dbg('final', t); onFree(t, (m.result && m.result.result) || null); });
    r.on('partialresult', (m) => { if (got()) onFreePartial((m.result && m.result.partial) || ''); });
    r.on('error', () => { got(); });
  }
  function onFreePartial(p) {
    if (p && opts.onAnyPartial) opts.onAnyPartial(p);
    if (mode === 'barge') { if (p) maybeBarge(p); return; }
    if (mode === 'listen') return;
    freePartial = p;
    // sem Whisper: mostra o rascunho enquanto você fala (com Whisper, o texto certo aparece nas pausas)
    if (mode === 'talk' && p && !cloudOn) opts.onPartial && opts.onPartial(offlineText(), false);
    // com Whisper na tela do Furana: o rascunho aparece ao vivo (apagado) até o texto do Whisper chegar
    else if (mode === 'talk' && p && draftOn && opts.onDraft) opts.onDraft(offlineText());
    // sem detector para este nome: acende pelo rascunho, como antes
    if (mode === 'wake' && ua && p && !kws && !earlyWake) {
      const s = cfg(); const nw = norm(p).split(' ').filter(Boolean).length;
      if (nw <= (s.music ? 3 : 4)) { wakeMatch.sens = s.music ? 'strict' : (s.sens || 'normal'); const h = wakeMatch(p, s.name || 'Furana', s.variants || []) || altNames().map((a) => wakeMatch(p, a, altHeard(a))).find(Boolean); wakeMatch.sens = s.sens || 'normal'; if (h) { earlyWake = Date.now(); dbg('wakeEarly', p); opts.onWakeEarly && opts.onWakeEarly(); } }
    }
  }
  function onFree(t, w) {
    if (mode === 'barge') { if (t) maybeBarge(t); return; }
    if (mode === 'listen') { const au = takeAudio(); lastListenAudio = au; if (t) { if (listenRaw) opts.onCommand && opts.onCommand(t); else finish(t, au); } return; }
    if (t) freeFinals.push({ t, w }); freePartial = '';
    if (mode === 'wake' && ua && t && uaAsked && !kws) judge(null); // sem detector: o texto livre chegou, confere por ele
  }

  /* ---- gravação da frase e transcrição na nuvem (Whisper) ---- */
  function peakOf(chunks) { let p = 0; for (const ch of chunks) for (let i = 0; i < ch.length; i += 32) { const v = Math.abs(ch[i]); if (v > p) p = v; } return p; }
  function pushAudio(d) { utt.push(new Float32Array(d)); uttLen += d.length; while (uttLen > rate() * 45 && utt.length > 1) { cutFront(1); if (segIdx > 0) segIdx--; } }
  function takeAudio() { const a = utt, sr = rate(); utt = []; uttLen = 0; return { chunks: a, sr }; }
  // corta o silêncio do começo e do fim (áudio menor = resposta mais rápida e menos chance de "inventar" texto)
  function trimAudio({ chunks, sr }) {
    const th = Math.max(0.012, noise * 2.2); let a = 0, b = chunks.length - 1;
    const pk = (c) => { let p = 0; for (let i = 0; i < c.length; i += 16) { const v = Math.abs(c[i]); if (v > p) p = v; } return p; };
    while (a < b && pk(chunks[a]) < th) a++; while (b > a && pk(chunks[b]) < th) b--;
    const pad = Math.max(2, Math.round((sr * 0.3) / Math.max(1, chunks[0] ? chunks[0].length : 4096)));
    return { chunks: chunks.slice(Math.max(0, a - pad), Math.min(chunks.length, b + pad + 1)), sr };
  }
  function toWav({ chunks, sr }) {
    let n = 0; for (const c of chunks) n += c.length; if (n < sr * 0.3) return null;
    const all = new Float32Array(n); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
    const ratio = sr / 16000, len = Math.floor(n / ratio), pcm = new Int16Array(len);
    for (let i = 0; i < len; i++) { const a = Math.floor(i * ratio), b = Math.min(n, Math.max(a + 1, Math.floor((i + 1) * ratio))); let s = 0; for (let j = a; j < b; j++) s += all[j]; const v = Math.max(-1, Math.min(1, s / Math.max(1, b - a))); pcm[i] = v < 0 ? v * 0x8000 : v * 0x7fff; }
    const buf = new ArrayBuffer(44 + pcm.byteLength), dv = new DataView(buf), w = (p, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(p + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); dv.setUint32(4, 36 + pcm.byteLength, true); w(8, 'WAVE'); w(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, 16000, true); dv.setUint32(28, 32000, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, pcm.byteLength, true);
    new Uint8Array(buf, 44).set(new Uint8Array(pcm.buffer)); return new Uint8Array(buf);
  }
  // Transcrição moderna (Parakeet TDT v3 local ou nuvem Groq/ChatGPT/Furana) → { text, ok }.
  async function whisper(audio, reqMode) {
    if (!window.api || !api.sttCloud) return { text: '', ok: false };
    let wav = null; try { wav = toWav(trimAudio(audio)); } catch { wav = null; } if (!wav) return { text: '', ok: true };
    try { const r = await api.sttCloud(wav, [nameOf(), ...altNames()].join(', '), reqMode || 'talk'); if (r && r.engine && r.engine !== 'offline') { lastEngine = r.engine; return { text: String(r.text || '').trim(), ok: true }; } return { text: '', ok: false }; }
    catch { return { text: '', ok: false }; }
  }
  async function transcribe(audio, off) {
    if (!cloudOn) { lastEngine = 'offline'; return off; }
    const r = await whisper(audio, 'talk'); if (r.ok) return r.text;
    // falhou: tenta reserva offline (Vosk) se disponível
    lastEngine = 'offline'; dbg('reserva', 'offline');
    try { return (await offlineDecode(trimAudio(audio))) || off; } catch { return off; }
  }
  // (ensinar/testar o chamado) troca o texto offline pelo reconhecedor principal
  async function better(voskText, audio, silent) {
    if ((cfg().stt === 'offline' && !localOn()) || !cloudOn) return voskText;
    if (!silent) opts.onRefining && opts.onRefining(true);
    try { const r = await whisper(audio, 'talk'); return r.ok && r.text ? r.text : voskText; } finally { if (!silent) opts.onRefining && opts.onRefining(false); }
  }
  const finish = async (voskText, audio) => { const t = await better(voskText, audio); dbg('command', t); opts.onCommand && opts.onCommand(t); };
  async function refreshCloud() {
    try {
      const w = window.api && api.sttWhich ? await api.sttWhich() : null;
      sttEngine = w || null;
      cloudOn = !!w && (cfg().stt !== 'offline' || w === 'local');
    } catch { sttEngine = null; cloudOn = false; }
    if (ctx && VOC && !ua && !localOn()) makeKws(); // mudou motor: atualiza detector offline se não estiver usando Parakeet local
  }
  // abre a conexão com o serviço de voz um pouco antes de precisar (o primeiro pedido depois de um tempo parado sai mais rápido)
  let warmAt = 0;
  function warmCloud() { const now = Date.now(); if (!cloudOn || now - warmAt < 3000) return; warmAt = now; try { window.api && api.sttWarm && api.sttWarm(); } catch { /* */ } }
  function setMode(m, keep) {
    if (m !== mode) { dbg('mode', m); if (!keep) { utt = []; uttLen = 0; } }
    mode = m; if (m === 'wake') { ua = false; ring = []; ringLv = []; ringLen = 0; softRun = 0; heldHit = null; recTent = false; }
    opts.onState && opts.onState(m); if (m === 'off' && !wakeOn && !warm && !clap) stopMic();
  }

  /* ================= fala do Furana (TTS) ================= */
  // sino de vidro: fundamental + parciais suaves, ataque rápido e cauda longa, com um eco curtinho (soa "limpo", não bipe)
  // notas = [[frequência, atraso em s, volume]]; sopro = um "fuuu" bem baixinho subindo junto (sensação de abrir o microfone)
  function sino(notas, sopro) {
    try {
      const c = new AudioContext(); const t0 = c.currentTime + 0.01; const out = c.createGain(); out.gain.value = 1;
      const dl = c.createDelay(); dl.delayTime.value = 0.12; const fb = c.createGain(); fb.gain.value = 0.22; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
      out.connect(c.destination); out.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(c.destination);
      for (const [f, d, v] of notas) {
        const g = c.createGain(); g.gain.setValueAtTime(0.0001, t0 + d); g.gain.exponentialRampToValueAtTime(v, t0 + d + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.75); g.connect(out);
        for (const [m, a] of [[1, 1], [2, 0.18], [3.01, 0.05]]) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f * m; const og = c.createGain(); og.gain.value = a; o.connect(og).connect(g); o.start(t0 + d); o.stop(t0 + d + 0.8); }
      }
      if (sopro) {
        const n = c.createBuffer(1, c.sampleRate * 0.35, c.sampleRate); const ch = n.getChannelData(0); for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
        const s = c.createBufferSource(); s.buffer = n; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.4; bp.frequency.setValueAtTime(500, t0); bp.frequency.exponentialRampToValueAtTime(3200, t0 + 0.3);
        const sg = c.createGain(); sg.gain.setValueAtTime(0.0001, t0); sg.gain.exponentialRampToValueAtTime(0.035, t0 + 0.12); sg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34); s.connect(bp).connect(sg).connect(c.destination); s.start(t0); s.stop(t0 + 0.36);
      }
      setTimeout(() => c.close(), 1800);
    } catch { /* sem áudio */ }
  }
  let lastChimeAt = 0;
  function chime() {
    const s = opts.getSettings ? opts.getSettings() : {}; if (s.chime === false) return;
    lastChimeAt = Date.now();
    const st = s.chimeStyle || 'sino';
    if (st === 'sino' || !chimeSom(st)) sino([[784, 0, 0.16], [1175, 0.085, 0.13]], true);
  }
  // outros sons de chamado (Configurações > Voz > Som ao chamar). [frequência, atraso, duração, volume, tipo, frequência final]
  const CHIMES = {
    bolha: [[300, 0, 0.18, 0.25, 'sine', 1100]],
    jarvis: [[220, 0, 0.35, 0.08, 'sawtooth', 440], [880, 0.12, 0.3, 0.1], [1320, 0.2, 0.4, 0.08]],
    moeda: [[988, 0, 0.08, 0.12, 'square'], [1319, 0.08, 0.35, 0.1, 'square']],
    suave: [[523, 0, 0.9, 0.1], [659, 0.12, 0.9, 0.08], [784, 0.24, 1, 0.07]],
    robo: [[600, 0, 0.09, 0.12, 'square'], [400, 0.12, 0.09, 0.12, 'square'], [900, 0.24, 0.12, 0.12, 'square']],
  };
  function chimeSom(st) {
    try { if (window.KSONS && KSONS.play(st)) return true; } catch { /* */ } // sons novos (kobi-sons.js)
    const L = CHIMES[st]; if (!L) return false;
    try {
      const c = new AudioContext(); const t0 = c.currentTime + 0.01;
      for (const [f, d, dur, v, type, f2] of L) {
        const g = c.createGain(); const o = c.createOscillator(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0 + d); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + d + dur);
        g.gain.setValueAtTime(0.0001, t0 + d); g.gain.exponentialRampToValueAtTime(v, t0 + d + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + dur);
        o.connect(g).connect(c.destination); o.start(t0 + d); o.stop(t0 + d + dur + 0.05);
      }
      setTimeout(() => c.close(), 1800); return true;
    } catch { return false; }
  }
  function softChime() {
    const s = opts.getSettings ? opts.getSettings() : {}; if (s.chime === false) return;
    sino([[1047, 0, 0.07]], false);
  }
  function voices() { return (speechSynthesis.getVoices() || []).filter((v) => /^pt/i.test(v.lang)).concat((speechSynthesis.getVoices() || []).filter((v) => !/^pt/i.test(v.lang))); }
  // estilos da voz neural: lengthScale deixa a fala mais lenta e o playbackRate sobe o tom de volta à velocidade normal
  // mordomo: grave, calmo e pausado, com um leve brilho "de IA" (eco curtinho metálico + ambiente)
  // novos (3.4.2): locutor (voz de rádio encorpada), robotico (robô clássico), esquilo (bem fininha), gigante (bem grossa), radinho (rádio/telefone antigo)
  const STYLES = { robo: { ls: 1.32, rate: 1.32, ring: 0.16 }, fofo: { ls: 1.2, rate: 1.2, ring: 0 }, natural: { ls: 1, rate: 1, ring: 0 }, grave: { ls: 0.9, rate: 0.9, ring: 0 }, mordomo: { ls: 1.02, rate: 0.92, ring: 0, fx: 'assist' },
    locutor: { ls: 0.97, rate: 0.95, ring: 0, fx: 'host' }, robotico: { ls: 1.05, rate: 1.0, ring: 0.5, fx: 'metal' }, esquilo: { ls: 1.5, rate: 1.55, ring: 0 }, gigante: { ls: 0.8, rate: 0.78, ring: 0, fx: 'host' }, radinho: { ls: 1, rate: 1, ring: 0, fx: 'phone' } };
  function voiceChain(ctx, src, st, out) {
    const dry = ctx.createGain(); dry.gain.value = 1 - st.ring;
    if (st.fx === 'host') {
      // locutor: graves encorpados, presença e um compressor para soar "de rádio"
      const body = ctx.createBiquadFilter(); body.type = 'lowshelf'; body.frequency.value = 180; body.gain.value = 5;
      const pres = ctx.createBiquadFilter(); pres.type = 'peaking'; pres.frequency.value = 2800; pres.Q.value = 0.8; pres.gain.value = 3;
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -24; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
      src.connect(body).connect(pres).connect(comp).connect(dry).connect(out);
    } else if (st.fx === 'phone') {
      // radinho: só a faixa de voz de telefone + um leve chiado de saturação
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 380;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
      const sh = ctx.createWaveShaper(); const n = 1024, curve = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; curve[i] = Math.tanh(2.2 * x) / Math.tanh(2.2); } sh.curve = curve;
      src.connect(hp).connect(lp).connect(sh).connect(dry).connect(out);
    } else if (st.fx === 'metal') {
      // robô clássico: eco metálico bem curto e realimentado (efeito "lata")
      src.connect(dry).connect(out);
      const d = ctx.createDelay(0.05); d.delayTime.value = 0.006; const fb = ctx.createGain(); fb.gain.value = 0.55; const w = ctx.createGain(); w.gain.value = 0.35;
      src.connect(d); d.connect(fb).connect(d); d.connect(w).connect(out);
    } else if (st.fx === 'assist') {
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 95;
      const body = ctx.createBiquadFilter(); body.type = 'lowshelf'; body.frequency.value = 220; body.gain.value = 3;
      const pres = ctx.createBiquadFilter(); pres.type = 'peaking'; pres.frequency.value = 3200; pres.Q.value = 0.9; pres.gain.value = 3.5;
      src.connect(hp).connect(body).connect(pres).connect(dry).connect(out);
      // eco metálico curtinho (som de "voz de sistema")
      const d1 = ctx.createDelay(0.1); d1.delayTime.value = 0.011; const fb = ctx.createGain(); fb.gain.value = 0.32; const w1 = ctx.createGain(); w1.gain.value = 0.2;
      pres.connect(d1); d1.connect(fb).connect(d1); d1.connect(w1).connect(out);
      // ambiente leve (sala grande)
      [[0.067, 0.11], [0.113, 0.07], [0.171, 0.045]].forEach(([t, g]) => { const d = ctx.createDelay(0.3); d.delayTime.value = t; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; const gg = ctx.createGain(); gg.gain.value = g; pres.connect(d).connect(lp).connect(gg).connect(out); });
    } else src.connect(dry).connect(out);
    if (st.ring) { const wet = ctx.createGain(); wet.gain.value = 0; const osc = ctx.createOscillator(); osc.frequency.value = 55; const depth = ctx.createGain(); depth.gain.value = st.ring * 1.6; osc.connect(depth).connect(wet.gain); src.connect(wet).connect(out); osc.start(); }
  }
  let cur = null, curDone = null, speakActive = false;
  function stop() {
    speakActive = false; pre = []; preLen = 0;
    try { speechSynthesis.cancel(); } catch { /* */ }
    try { if (window.api && api.isMac) api.macSayStop(); } catch { /* */ }
    try { if (window.api && api.sysSayStop) api.sysSayStop(); } catch { /* */ }
    if (cur) { try { cur.src.stop(); } catch { /* */ } try { cur.ctx.close(); } catch { /* */ } cur = null; }
    if (curDone) { const d = curDone; curDone = null; d(); }
    speaking = false; stoppedAt = performance.now(); dbg('stop'); opts.onSpeaking && opts.onSpeaking(false);
  }
  let stoppedAt = 0;
  async function playNeuralBuf(u8, o) {
    const st = STYLES[o.style] || STYLES.robo;
    const ctx = new AudioContext(); const ab = await ctx.decodeAudioData(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength));
    const src = ctx.createBufferSource(); src.buffer = ab; src.playbackRate.value = st.rate * Math.max(0.7, Math.min(1.4, o.pitch || 1));
    const vol = o.volume == null ? 1 : Math.max(0, Math.min(1, o.volume)); const out = ctx.createGain(); out.gain.value = vol; out.connect(ctx.destination);
    voiceChain(ctx, src, st, out);
    speaking = true; cur = { src, ctx };
    await new Promise((res) => { curDone = res; src.onended = () => { if (curDone === res) { curDone = null; res(); } }; src.start(); });
    setTimeout(() => { if (!cur) speaking = false; }, 250); try { ctx.close(); } catch { /* */ } cur = null; return true;
  }
  async function playNeural(clean, o) {
    const st = STYLES[o.style] || STYLES.robo;
    const u8 = await api.ttsSynth(clean, o.neural, st.ls * (1 / Math.max(0.6, o.rate || 1)));
    if (!u8 || !u8.byteLength) return false;
    const ctx = new AudioContext(); const ab = await ctx.decodeAudioData(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength));
    const src = ctx.createBufferSource(); src.buffer = ab; src.playbackRate.value = st.rate * Math.max(0.7, Math.min(1.4, o.pitch || 1));
    const vol = o.volume == null ? 1 : Math.max(0, Math.min(1, o.volume)); const out = ctx.createGain(); out.gain.value = vol; out.connect(ctx.destination);
    voiceChain(ctx, src, st, out);
    speaking = true; cur = { src, ctx };
    await new Promise((res) => { curDone = res; src.onended = () => { if (curDone === res) { curDone = null; res(); } }; src.start(); });
    setTimeout(() => { speaking = false; }, 250); try { ctx.close(); } catch { /* */ } cur = null; return true;
  }
  /* ---- voz premium (Fish Audio): o áudio chega em pedaços (mp3) e já começa a tocar ---- */
  const PREM = new Map(); let premWired = false;
  const PREMIUM_DEFAULT = '82d13948027e4be69892dd3d0104e681'; // voz escolhida pelo dono (fish.audio/m/82d1…)
  function wirePremium() { if (premWired || !window.api || !api.onPremium) return; premWired = true; api.onPremium((m) => { const h = PREM.get(m.id); if (h) h(m); }); }
  // Não corta mais a resposta nem acrescenta "O resto está na tela." — fala a resposta completa
  function fitSpeech(t) {
    return String(t || '').trim();
  }
  function splitSpeechChunks(t, max = 480) {
    const clean = String(t || '').trim();
    if (!clean) return [];
    if (clean.length <= max) return [clean];
    const parts = clean.match(/[^.!?…]+[.!?…]*\s*/g) || [clean];
    const chunks = [];
    let acc = '';
    for (const p of parts) {
      if ((acc + p).trim().length > max) {
        if (acc.trim()) { chunks.push(acc.trim()); acc = ''; }
        if (p.trim().length > max) {
          let rest = p.trim();
          while (rest.length > max) {
            let cut = rest.lastIndexOf(' ', max);
            if (cut < Math.floor(max * 0.5)) cut = max;
            chunks.push(rest.slice(0, cut).trim());
            rest = rest.slice(cut).trim();
          }
          if (rest) acc = rest + ' ';
        } else {
          acc = p;
        }
      } else {
        acc += p;
      }
    }
    if (acc.trim()) chunks.push(acc.trim());
    return chunks;
  }
  // true = tocou (inteiro ou parte); false = não saiu nenhum áudio (aí usa a voz padrão). err = motivo
  function playPremium(text, o) {
    wirePremium();
    if (!window.api || !api.premiumSpeak || typeof MediaSource === 'undefined' || !MediaSource.isTypeSupported('audio/mpeg')) return Promise.resolve({ ok: false, error: 'sem suporte' });
    const id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    return new Promise((resolve) => {
      const audio = new Audio(); audio.volume = o.volume == null ? 1 : Math.max(0, Math.min(1, o.volume));
      const ms = new MediaSource(); const url = URL.createObjectURL(ms); audio.src = url;
      let sb = null, endReq = false, got = false, playing = false, fin = false, err = '', code = 0; const q = [];
      const finish = (ok) => {
        if (fin) return; fin = true; PREM.delete(id); clearTimeout(wd);
        try { audio.pause(); } catch { /* */ } try { URL.revokeObjectURL(url); } catch { /* */ }
        if (cur && cur.prem === id) cur = null; if (curDone === stopMe) curDone = null;
        setTimeout(() => { if (!cur) speaking = false; }, 250);
        resolve({ ok, error: err, code });
      };
      const stopMe = () => { try { api.premiumStop(id); } catch { /* */ } finish(true); };
      const pump = () => {
        if (!sb || sb.updating || fin) return;
        if (q.length) { try { sb.appendBuffer(q.shift()); } catch (e) { err = 'áudio inválido'; finish(got && playing); } return; }
        if (endReq && ms.readyState === 'open') { try { ms.endOfStream(); } catch { /* */ } }
      };
      ms.addEventListener('sourceopen', () => { try { sb = ms.addSourceBuffer('audio/mpeg'); sb.addEventListener('updateend', () => { if (!playing && got && !fin) { playing = true; speaking = true; audio.play().catch(() => { err = 'não tocou'; finish(false); }); } pump(); }); pump(); } catch { err = 'sem suporte a mp3'; finish(false); } }, { once: true });
      audio.onended = () => finish(true);
      audio.onerror = () => { err = err || 'erro ao tocar'; finish(playing); };
      // segurança: sem nenhum áudio em 7,5 s → voz padrão (o processo principal também desiste). Na ElevenLabs a
      // primeira fala pode demorar mais (modelo/tamanho): espera até 25 s antes de cair na voz padrão.
      const waitMs = o.premiumProvider === 'elevenlabs' ? 25000 : 7500;
      let wd = setTimeout(() => { if (!got) { err = 'demorou mais de ' + Math.round(waitMs / 1000) + ' s'; try { api.premiumStop(id); } catch { /* */ } finish(false); } }, waitMs);
      PREM.set(id, (m) => {
        if (fin) return;
        if (m.type === 'chunk') { got = true; q.push(m.data); pump(); }
        else if (m.type === 'end') { endReq = true; pump(); clearTimeout(wd); wd = setTimeout(() => finish(true), 120000); }
        else if (m.type === 'error') { err = m.error || 'falhou'; code = m.code || 0; if (!got) finish(false); else { endReq = true; pump(); } }
      });
      cur = { prem: id, audio, src: { stop: stopMe }, ctx: { close() {} } }; curDone = stopMe;
      api.premiumSpeak(id, text, o.premiumVoice, o.premiumSpeed || 1).catch(() => { err = 'falhou'; finish(false); });
    });
  }
  // frase pronta do Furana (arquivo já gravado no PC): toca na hora, sem internet e sem gastar crédito
  function playClip(url, o) {
    return new Promise((resolve) => {
      let audio; try { audio = new Audio(url); } catch { resolve(false); return; }
      audio.volume = o.volume == null ? 1 : Math.max(0, Math.min(1, o.volume));
      let fin = false;
      const finish = (ok) => { if (fin) return; fin = true; try { audio.pause(); } catch { /* */ } if (cur && cur.audio === audio) cur = null; if (curDone === stopMe) curDone = null; setTimeout(() => { if (!cur) speaking = false; }, 250); resolve(ok); };
      const stopMe = () => finish(true);
      audio.onended = () => finish(true); audio.onerror = () => finish(false);
      cur = { clip: true, audio, src: { stop: stopMe }, ctx: { close() {} } }; curDone = stopMe;
      audio.play().then(() => { speaking = true; }).catch(() => finish(false));
    });
  }  let speakSeq = 0;
  async function speak(text, o = {}) {
    stop();
    const clean0 = String(text || '').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '').replace(/[*_#`>]/g, '').trim();
    if (!clean0) return;
    const seq = ++speakSeq; const startedAt = performance.now(); speakActive = true; dbg('speak', clean0); opts.onSpeaking && opts.onSpeaking(true); // o botão Parar aparece já, mesmo antes do áudio sair
    bargeStrict = !!(o.premium || o.clip);
    await startBarge(clean0);
    try {
      if (o.clip) { const ok = await playClip(o.clip, o); if (ok || seq !== speakSeq || stoppedAt > startedAt) return; }
      // voz premium ligada: fala todos os trechos da resposta completa sem cortar nem dizer "O resto está na tela."
      if (o.premium) {
        const premChunks = splitSpeechChunks(clean0, 480);
        let okAny = false;
        let lastRes = { ok: false, error: 'sem texto', code: 0 };
        for (const ch of premChunks) {
          if (seq !== speakSeq || stoppedAt > startedAt) return;
          lastRes = await playPremium(ch, { ...o, premiumVoice: o.premiumVoice || PREMIUM_DEFAULT });
          if (lastRes.ok) okAny = true;
          else break;
        }
        if (okAny || seq !== speakSeq || stoppedAt > startedAt) return;
        const r = lastRes;
        dbg('premium', r.error);
        const msg = r.code === 402 || /esgotad/i.test(r.error) ? 'Créditos de voz esgotados. Por enquanto falo com a voz padrão.' : 'A voz premium não respondeu (' + r.error + '). Falei com a voz padrão.';
        if (msg !== speak.premMsg || Date.now() - (speak.premAt || 0) > 10 * 60000) { speak.premMsg = msg; speak.premAt = Date.now(); opts.onError && opts.onError(msg); }
      }
      if (o.neural) {
        try {
          const parts = clean0.match(/[^.!?…]+[.!?…]*\s*/g) || [clean0]; const chunks = []; let acc = '';
          for (const p of parts) { acc += p; if (acc.length > 40) { chunks.push(acc.trim()); acc = ''; } } if (acc.trim()) chunks.push(acc.trim());
          const st = STYLES[o.style] || STYLES.robo; const ls = st.ls * (1 / Math.max(0.6, o.rate || 1));
          const synth = (t) => api.ttsSynth(t, o.neural, ls);
          let next = synth(chunks[0]); let okAny = false;
          for (let i = 0; i < chunks.length; i++) {
            const u8 = await next; if (i + 1 < chunks.length) next = synth(chunks[i + 1]);
            if (seq !== speakSeq || stoppedAt > startedAt) break;
            if (!u8 || !u8.byteLength) { if (!okAny) throw new Error((u8 && u8.error) || 'sem áudio'); break; }
            okAny = true; await playNeuralBuf(u8, o);
            if (seq !== speakSeq || stoppedAt > startedAt) break;
          }
          if (okAny) return;
        } catch (e) {
          // volta para a voz do Windows, mas AVISA (antes trocava calado e parecia que a escolha da voz não funcionava)
          const why = String((e && e.message) || e); dbg('neural', why);
          if (Date.now() - (speak.warnAt || 0) > 10 * 60000) { speak.warnAt = Date.now(); opts.onError && opts.onError('A voz escolhida não funcionou neste PC (' + why + '). Por enquanto falo com a voz do Windows.'); }
        }
      }
      return await speakWindows(clean0, o);
    } finally { endBarge(); dbg('speakEnd'); if (seq === speakSeq) { speakActive = false; opts.onSpeaking && opts.onSpeaking(false); } }
  }
  /* ---- interromper: se a pessoa começa a falar enquanto o Furana fala, ele para e escuta ---- */
  // bargeStrict: falando com a voz premium (Furana), o microfone ouvia a própria voz grave/sotaque, transcrevia
  // errado (não batia com o texto) e achava que era a pessoa interrompendo: a voz parava em 1–2 palavras. Nesse caso
  // só interrompe se chamar pelo nome ou disser "para/chega/valeu…"
  let bargePrev = 'off', sayingWords = new Set(), bargeStrict = false;
  async function startBarge(text) {
    const s = cfg(); if (!s.bargeIn || mode === 'talk') return;
    if (!(await startMic())) return;
    sayingWords = new Set(norm(text).split(' ').filter((w) => w.length > 2));
    bargePrev = mode; mode = 'barge'; utt = []; uttLen = 0; ua = false; resetFree();
  }
  function endBarge() { if (mode === 'barge') setMode(bargePrev); }
  function musicOn() { try { return !!cfg().music; } catch { return false; } }
  function maybeBarge(p) {
    const w = norm(p).split(' ').filter(Boolean);
    if (musicOn() || !cfg().bargeFull || bargeStrict) { const s = cfg(); wakeMatch.sens = 'strict'; const named = wakeMatch(p, s.name || 'Furana', s.variants || []) || altNames().map((a) => wakeMatch(p, a, altHeard(a))).find(Boolean); wakeMatch.sens = s.sens || 'normal'; if (!named && !/^(para|pare|chega|valeu|obrigad|brigad|silencio|cala)/.test(w[0] || '')) return; }
    if (w.length < 2 && !/^(valeu|obrigad|brigad|beleza|chega|para|pare|tchau|ok|show|silencio)/.test(w[0] || '')) return;
    const long = w.filter((x) => x.length > 2); const echo = long.length && long.filter((x) => sayingWords.has(x)).length / long.length >= 0.4;
    if (echo) return; // é a própria voz do Furana voltando pelo microfone
    dbg('barge', p); stop();
    // fica só com o finalzinho da gravação (a sua voz), sem a fala do Furana
    const sr = rate(); while (uttLen > sr * 2.5 && utt.length > 1) cutFront(1);
    freeFinals = []; freePartial = p; done = [];
    mode = 'talk'; followMode = true; wakeUtt = false; uttVoiced = true; talkStartedAt = Date.now(); talkBase = 0; uttPeak = 0; spec = null; specSeq++; pending = null; specN = 0; emptyN = 0; specDoneAt = 0; lastVoiceAt = Date.now();
    quietLoop = false; nameHit = false; draftOn = !!cfg().patient; uttStartAt = Date.now();
    opts.onBarge && opts.onBarge(); opts.onState && opts.onState('talk'); opts.onPartial && opts.onPartial(cloudOn ? '' : p, cloudOn); resetTalkTimer();
  }
  // Mac: fala com a voz do próprio macOS (comando "say")
  async function speakMac(text, o = {}) {
    speaking = true; let done; const p = new Promise((r) => { done = r; }); curDone = done;
    api.macSay(text, o.rate || 1.05, o.voiceName || undefined).then(() => { if (curDone === done) { curDone = null; done(); } });
    await p; setTimeout(() => { speaking = false; }, 250);
  }
  function speakWindows(text, o = {}) {
    if (window.api && api.isMac) return speakMac(text, o);
    const all = voices();
    // Linux sem vozes no Chromium (comum): fala pelo sistema (speech-dispatcher/espeak) em vez de ficar mudo
    if (window.api && api.sysSay && !all.length) {
      speaking = true;
      return api.sysSay(text, { rate: o.rate || 1.05, pitch: o.pitch || 1.1, volume: o.volume == null ? 0.8 : o.volume }).then(() => { speaking = false; }).catch(() => { speaking = false; });
    }
    return new Promise((res) => {
      try {
        speechSynthesis.cancel();
        const clean = text;
        if (!clean) { res(); return; }
        curDone = res;
        const u = new SpeechSynthesisUtterance(clean);
        const vs = all;
        u.voice = vs.find((v) => v.name === o.voiceName) || vs.find((v) => /^pt-BR/i.test(v.lang)) || null;
        u.lang = (u.voice && u.voice.lang) || 'pt-BR'; u.rate = o.rate || 1.05; u.pitch = o.pitch || 1.1; u.volume = o.volume == null ? 1 : Math.max(0, Math.min(1, o.volume));
        speaking = true; u.onend = u.onerror = () => { setTimeout(() => { speaking = false; }, 250); if (curDone === res) curDone = null; res(); };
        speechSynthesis.speak(u);
      } catch { speaking = false; res(); }
    });
  }
  // grava um trecho (até a pessoa parar de falar) para virar modelo do chamado por voz gravada
  function capFrame(d, sr) {
    const c = CAP; c.sr = sr; c.chunks.push(Float32Array.from(d)); const ms = (d.length / sr) * 1000; c.ms += ms;
    const lv = rms(d); c.noise = c.noise == null ? lv : Math.min(c.noise, lv * 0.5 + c.noise * 0.5);
    const loud = lv > Math.max(0.008, (c.noise || 0.002) * 3);
    if (loud) { c.voiced += ms; c.quiet = 0; } else if (c.voiced > 0) c.quiet += ms;
    if ((!c.manual && c.voiced > 200 && c.quiet > 600) || c.ms > c.max) { const done = c.done; CAP = null; done(); }
  }
  // gravação na mão (botão ⏺ / ⏹): grava até a pessoa apertar parar e devolve o texto transcrito
  let MAN = null;
  async function recStart(maxMs = 15000) {
    if (MAN || !(await startMic())) return false; await refreshCloud();
    const c = { chunks: [], sr: 16000, ms: 0, voiced: 0, quiet: 0, noise: null, max: maxMs, manual: true };
    MAN = { c, p: new Promise((ok) => { c.done = ok; }) }; CAP = c; return true;
  }
  async function recStop(cancel) {
    if (!MAN) return null; const { c, p } = MAN; MAN = null;
    if (CAP === c) { CAP = null; c.done(); } await p;
    if (!wakeOn && !warm && !clap && mode === 'off') stopMic();
    if (cancel || c.voiced < 150) return '';
    const r = await whisper({ chunks: c.chunks, sr: c.sr }); return r.ok ? r.text : '';
  }
  async function recordClip(maxMs = 4000) {
    if (!(await startMic())) return null;
    const c = { chunks: [], sr: 16000, ms: 0, voiced: 0, quiet: 0, noise: null, max: maxMs }; await new Promise((ok) => { c.done = ok; CAP = c; });
    const n = c.chunks.reduce((a, b) => a + b.length, 0); const x = new Float32Array(n); let o = 0; for (const b of c.chunks) { x.set(b, o); o += b.length; }
    if (!wakeOn && !warm && !clap && mode === 'off') stopMic();
    return { x, sr: c.sr, voiced: c.voiced };
  }
  // teste: fica ouvindo até 'ms' e diz se o som bateu com as gravações (sem acordar de verdade)
  async function vmProbe(models, thr, ms = 7000) {
    if (typeof KMatch === 'undefined' || !(await startMic())) return { ok: false };
    const det = KMatch.Detector(); det.set(models, thr); let res = null;
    const c = { chunks: [], sr: 16000, ms: 0, voiced: 0, quiet: 0, noise: null, max: ms };
    await new Promise((ok) => { c.done = ok; CAP = c; const orig = c.chunks.push.bind(c.chunks); c.chunks.push = (b) => { const h = det.push(b, c.sr); if (h && !res) { res = h; c.ms = c.max + 1; } return orig(b); }; });
    if (!wakeOn && !warm && !clap && mode === 'off') stopMic();
    return res ? { ok: true, d: res.d, thr: res.thr, best: res.d } : { ok: false, best: det.best, thr: det.limit };
  }
  window.KVoice = {
    init(o) { opts = o || {}; },
    recordClip, vmProbe, recStart, recStop, get recording() { return !!MAN; },
    beep() { softChime(); }, // comando silencioso com a voz premium: só um bipe local (não gasta crédito)
    fitSpeech,
    // quanto da fala premium já saiu (0–1) — o cartão do clima anima no ritmo; null = sem como saber
    progress() { const a = cur && cur.audio; if (!a || !(a.duration > 0) || !isFinite(a.duration)) return null; return Math.min(1, a.currentTime / a.duration); },
    async setWake(on) { wakeOn = !!on; if (on) refreshCloud(); if (on) { if (await startMic()) { if (mode === 'off') setMode('wake'); } else wakeOn = false; } else if (mode === 'wake') setMode('off'); else if (mode === 'off' && !warm && !clap) stopMic(); return wakeOn; },
    // o = { followUp: true } -> continuação da conversa: som mais discreto e espera menos; { hold: true } -> segurar para falar
    async talk(o = {}) {
      await refreshCloud();
      if (!model && !localOn()) opts.onState && opts.onState('loading');
      warmCloud();
      if (!(await startMic())) { opts.onState && opts.onState('off'); return false; }
      followMode = !!o.followUp; holdOn = !!o.hold; talkBase = 0; loudMs = 0; uttPeak = 0; talkStartedAt = Date.now();
      wakeUtt = false; uttVoiced = false; spec = null; specSeq++; pending = null; done = []; specN = 0; emptyN = 0; specDoneAt = 0; heldHit = null; earlyWake = 0;
      nameHit = false; quietLoop = !!o.quiet; draftOn = !!cfg().patient; uttStartAt = 0;
      setMode('talk'); utt = []; uttLen = 0; resetFree();
      // segurando: começa com o pedacinho de antes de apertar (o começo da frase não se perde)
      if (holdOn && warm && pre.length) { utt = pre; uttLen = preLen; for (const c of pre) feed(c, rate(), false); }
      pre = []; preLen = 0; resetTalkTimer(); if (o.quiet) { /* escuta contínua: sem som */ } else if (followMode) softChime(); else chime(); return true;
    },
    release() { releaseHold(); },
    // foi só um toque no atalho: continua ouvindo normal e termina sozinho quando você parar de falar
    unhold() { if (mode !== 'talk' || !holdOn) return; holdOn = false; resetTalkTimer(); },
    // segurar para falar: deixa o microfone pronto (só fica no PC; nada é enviado enquanto você não aperta)
    async setWarm(on) { on = !!on; if (on === warm) return; warm = on; pre = []; preLen = 0; if (on) { if (!(await startMic())) warm = false; } else if (mode === 'off' && !wakeOn && !clap) stopMic(); },
    // duas palmas → cb(). Liga o microfone (mesmo com o "Ei, Furana" desligado); 30 s de descanso entre um disparo e outro
    async setClap(on, cb) {
      on = !!on && typeof window.KobiClap !== 'undefined'; if (cb) clapCb = cb;
      if (on === clap) return clap; clap = on;
      if (on) { clapDet = window.KobiClap.create({ cooldownMs: 30000, onClap: (h) => { dbg('palmas', 'duas palmas (' + h.gap.toFixed(2) + ' s)'); try { clapCb && clapCb(h); } catch { /* */ } } }); if (!(await startMic())) { clap = false; clapDet = null; } }
      else { clapDet = null; if (mode === 'off' && !wakeOn && !warm) stopMic(); }
      return clap;
    },
    // frase que chegou de fora (microfone do celular): segue o mesmo caminho de uma frase falada aqui
    inject(t) { if (mode === 'talk') { clearTimeout(talkTimer); holdOn = false; followMode = false; pending = null; done = []; spec = null; specSeq++; wakeUtt = false; uttVoiced = false; setMode(wakeOn ? 'wake' : 'off'); } opts.onCommand && opts.onCommand(t); },
    get holding() { return holdOn && mode === 'talk'; },
    cancel() { clearTimeout(talkTimer); followMode = false; holdOn = false; pending = null; done = []; spec = null; specSeq++; wakeUtt = false; uttVoiced = false; nameHit = false; quietLoop = false; setMode(wakeOn ? 'wake' : 'off'); },
    // pula para um ponto da fala que está tocando (0–1): botão "Próxima" das notícias corta a manchete e vai para a seguinte
    seek(f) { const a = cur && cur.audio; if (!a || !(a.duration > 0) || !isFinite(a.duration)) return false; try { a.currentTime = Math.max(0, Math.min(a.duration - 0.3, f * a.duration)); return true; } catch { return false; } },
    get following() { return followMode && mode === 'talk'; },
    // ouve uma frase (para ensinar o chamado / testar)
    // onPart(texto parcial) mostra o que está ouvindo enquanto a pessoa fala
    // raw = true: devolve o texto do reconhecimento offline (usado para ensinar/testar o chamado)
    async listenOnce(ms = 6000, onPart, raw) {
      if (!(await startMic())) return null;
      listenRaw = !!raw; await refreshCloud();
      return new Promise((res) => {
        const prevMode = mode; const prevCb = opts.onCommand, prevPart = opts.onAnyPartial; let finished = false, last = '', iv = null;
        const fin = (t) => { if (finished) return; finished = true; clearInterval(iv); clearTimeout(tm); clearTimeout(talkTimer); opts.onCommand = prevCb; opts.onAnyPartial = prevPart; mode = prevMode === 'talk' ? 'off' : prevMode; ua = false; utt = []; uttLen = 0; if (mode === 'off' && !wakeOn && !clap) stopMic(); res(t || last); };
        opts.onCommand = (t) => fin(t); opts.onAnyPartial = (p) => { last = p; onPart && onPart(cloudOn && !raw ? '🎙️ Ouvindo… (escrevo quando você parar de falar)' : p); };
        ua = false; utt = []; uttLen = 0; pending = null; done = []; spec = null; specSeq++; resetFree(); mode = 'listen';
        let spoke = false, started = Date.now(), transcribing = false;
        const decodeLocal = () => {
          if (finished || transcribing) return;
          transcribing = true;
          const au = takeAudio(); lastListenAudio = au;
          if (!au.chunks.length) { fin(''); return; }
          whisper(au, 'talk').then((r) => fin((r && r.text) || '')).catch(() => fin(''));
        };
        if (localOn() && !raw) {
          onPart && onPart('🎙️ Ouvindo… (Parakeet local)');
          iv = setInterval(() => {
            if (finished || transcribing) return;
            if (loudMs >= 150) spoke = true;
            if (spoke && Date.now() - lastVoiceAt >= 700 && Date.now() - started >= 600) decodeLocal();
          }, 120);
        }
        const tm = setTimeout(() => { if (localOn() && !raw && utt.length) decodeLocal(); else fin(''); }, ms);
      });
    },
    // teste de verdade do chamado (tela de Voz): liga o mesmo detector que fica ouvindo no dia a dia e diz se acordou
    // → { ok, heard } · null se o microfone não abriu
    async wakeProbe(ms = 8000, onPart) {
      if (!(await startMic())) return null;
      await refreshCloud(); await loadVocab();
      return new Promise((res) => {
        const prevMode = mode; const prevHeard = opts.onHeard, prevPart = opts.onAnyPartial, prevEarly = opts.onWakeEarly; let done = false, heard = '';
        const fin = (ok) => {
          if (done) return; done = true; clearTimeout(tm); probe = null; opts.onHeard = prevHeard; opts.onAnyPartial = prevPart; opts.onWakeEarly = prevEarly;
          ua = false; utt = []; uttLen = 0; heldHit = null; earlyWake = 0; mode = prevMode === 'talk' || prevMode === 'listen' ? 'off' : prevMode;
          if (mode === 'off' && !wakeOn && !warm && !clap) stopMic(); res({ ok, heard });
        };
        opts.onHeard = (t) => { heard = t; }; opts.onAnyPartial = (p) => { heard = p; onPart && onPart(p); }; opts.onWakeEarly = () => {};
        probe = fin; ua = false; ring = []; ringLv = []; ringLen = 0; softRun = 0; utt = []; uttLen = 0; heldHit = null; mode = 'wake';
        const tm = setTimeout(() => fin(false), ms);
      });
    },
    // reinicia o microfone (depois de trocar de microfone ou filtros)
    // trocou o microfone na tela: dá outra chance a ele (antes, um microfone marcado como "mudo" nunca mais era usado até reabrir o Furana)
    restart() { const w = wakeOn, m = mode; deadMic = ''; autoMicId = ''; stopMic(); if (w || warm || clap || m !== 'off') startMic(); },
    micCheck(force) { return micCheck(!!force); },
    get micRestarts() { return micRestarts; },
    _testKill() { try { stream && stream.getTracks && stream.getTracks().forEach((t) => t.stop()); } catch { /* */ } }, // só para testes
    async devices() {
      try { const l = await navigator.mediaDevices.enumerateDevices(); return l.filter((d) => d.kind === 'audioinput' && d.deviceId !== 'communications').map((d) => ({ id: d.deviceId === 'default' ? '' : d.deviceId, label: d.deviceId === 'default' ? '✨ Automático (' + d.label.replace(/^Default - |^Padrão - /i, '') + ')' : d.label || 'Microfone' })).concat([{ id: 'phone', label: '📱 Celular (pelo Wi-Fi)' + (Date.now() - phoneLast < 5000 ? ' — conectado' : '') }]); } catch { return [{ id: 'phone', label: '📱 Celular (pelo Wi-Fi)' }]; }
    },
    get micLabel() { return micLabel; },
    get engine() { return lastEngine; },
    get log() { return LOG; },
    // texto certinho (Whisper) do que acabou de ser ouvido no listenOnce; '' se não tiver Whisper
    async transcribeLast() { if (!cloudOn || !lastListenAudio) return ''; const r = await better('', lastListenAudio, true); return r || ''; },
    resetEarly() { earlyWake = 0; },
    // pausa a escuta deste ouvido (ex.: o painel está ensinando o chamado)
    setPaused(on) { paused = !!on; if (on) { clearTimeout(talkTimer); pending = null; done = []; spec = null; specSeq++; wakeUtt = false; uttVoiced = false; if (mode === 'talk') setMode(wakeOn ? 'wake' : 'off'); utt = []; uttLen = 0; ua = false; } },
    get cloud() { return cloudOn; },
    toWav,
    speak, stop, voices, chime, wakeMatch, phon, loadModel, stripName,
    // (testes e microfone do celular) som em PCM 16 bits, 16 kHz, como se viesse do microfone
    feedPcm: phonePcm,
    get speaking() { return speaking || speakActive; },
    // está no meio de uma frase que pode ser o chamado (ouvindo ou confirmando)
    get hearing() { return mode === 'wake' && (ua || confirming); },
    // (testes) retrato do estado interno
    state() { return { mode, ua, confirming, cloudOn, localStt: localOn(), sttEngine, kws: !!kws, iscas: kwsDec, phrases: kwsPhr.map((p) => p.join(' ')), wakeUtt, uttVoiced, pending: !!pending, spec: !!spec, noise: Math.round(noise * 1e4) / 1e4, engine: lastEngine, confirms: confirmTimes.length, captura: stream && stream.phone ? 'celular' : micPath, livre: !!rec && liveFree(), wakeOn, paused, microfone: micLabel, semSomHa: lastFrameAt ? Date.now() - lastFrameAt : -1, modelo: !!model, vozGravada: VM ? { pronta: VM.ready, regua: Math.round(VM.limit * 100) / 100, melhor: isFinite(VM.best) ? Math.round(VM.best * 100) / 100 : null } : null }; },
    refreshCloud,
    // sino de "ouvi você" (não repete se já tocou agora há pouco)
    chime() { if (Date.now() - lastChimeAt > 2500) chime(); },
    get mode() { return mode; }, get level() { return level; }, get wakeOn() { return wakeOn; }, get lastWake() { return lastWake; },
  };
})();
