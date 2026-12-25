// Biblioteca de abreviações e gírias brasileiras (pt-BR) para modelos de IA locais (Ollama).
// Fontes consolidadas em assets/ptbr-slang-dict.json:
//   - thalesbertaglia/enelvo (USP - internetês)
//   - mvfsillva/dialetus-service (20 dialetos regionais brasileiros)
//   - Pacote moderno pt-BR (WhatsApp/Telegram/Gamer/PC)
// REGRA: ativa AUTOMATICAMENTE e APENAS quando o modelo local (Ollama) está selecionado.
'use strict';

const fs = require('fs');
const path = require('path');

let dictCache = null;

function loadDict() {
  if (dictCache) return dictCache;
  try {
    const fp = path.join(__dirname, 'assets', 'ptbr-slang-dict.json');
    dictCache = JSON.parse(fs.readFileSync(fp, 'utf8'));
  } catch {
    dictCache = { version: '0', counts: { total: 0 }, abbreviations: {}, slang: {}, sources: [] };
  }
  return dictCache;
}

function normToken(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
}

/**
 * Retorna true SOMENTE quando o usuário está usando modelo local (Ollama).
 * Em modo API (Gemini, Groq, OpenRouter, OpenAI, Anthropic ou autoFree), retorna false.
 */
function isLocalMode(S) {
  const ai = (S && S.settings && S.settings.ai) || {};
  if (ai.autoFree) return false;
  return String(ai.provider || '').toLowerCase() === 'ollama';
}

function isProtectedToken(raw) {
  // Não altera URLs, caminhos de arquivo, flags CLI ou emails
  return /^(https?:\/\/|\/|~\/|[a-zA-Z]:\\|--?[a-zA-Z0-9]|[^\s@]+@[^\s@]+\.[^\s@]+$)/.test(raw);
}

/**
 * Analisa a mensagem do usuário.
 * Se o modo local NÃO estiver ativo, retorna active: false sem tocar em nada.
 */
function analyze(text, S, opts) {
  const o = opts || {};
  const active = o.forceLocal ? true : isLocalMode(S);
  const raw = String(text || '');
  if (!active || !raw.trim()) {
    return { active: false, matches: [], normalized: raw, promptBlock: '' };
  }

  const dict = loadDict();
  const abbr = dict.abbreviations || {};
  const slang = dict.slang || {};

  const tokens = raw.split(/(\s+)/); // preserva espaços originais
  const words = [];
  const matches = [];
  const seen = new Set();

  const outTokens = tokens.map((tok, idx) => {
    if (!tok || /^\s+$/.test(tok) || isProtectedToken(tok)) return tok;
    const key = normToken(tok);
    if (!key) return tok;
    words.push(key);

    // Não substitui "pa" quando faz parte da gíria composta "se pa" / "pode pa"
    const prevKey = words.length >= 2 ? words[words.length - 2] : '';
    if (key === 'pa' && (prevKey === 'se' || prevKey === 'pode' || prevKey === 'pd')) {
      return tok;
    }

    if (abbr[key]) {
      const meaning = abbr[key];
      if (!seen.has(key)) {
        seen.add(key);
        matches.push({ term: key, meaning, kind: 'abreviação' });
      }
      // Só expande na frase normalizada quando for abreviação limpa (sem parênteses explicativos)
      const firstOpt = String(meaning).replace(/\s*\([^)]*\)/g, '').split('/')[0].trim();
      if (!firstOpt || firstOpt.split(/\s+/).length > 3 || /express[aã]o/i.test(meaning)) {
        return tok;
      }
      const lead = (tok.match(/^[^a-zA-Z0-9À-ÿ]+/) || [''])[0];
      const trail = (tok.match(/[^a-zA-Z0-9À-ÿ]+$/) || [''])[0];
      return lead + firstOpt + trail;
    }

    if (slang[key] && !seen.has(key)) {
      seen.add(key);
      matches.push({ term: key, meaning: slang[key], kind: 'gíria' });
    }
    return tok;
  });

  // Checa expressões/gírias compostas de 2 ou 3 palavras (ex.: "se pa", "de boa", "papo reto", "deu ruim")
  for (let i = 0; i < words.length; i++) {
    for (const span of [3, 2]) {
      if (i + span > words.length) continue;
      const phrase = words.slice(i, i + span).join(' ');
      if (seen.has(phrase)) continue;
      const hit = slang[phrase] || abbr[phrase];
      if (hit) {
        seen.add(phrase);
        matches.push({ term: phrase, meaning: hit, kind: slang[phrase] ? 'gíria' : 'abreviação' });
      }
    }
  }

  const topMatches = matches.slice(0, 15);
  const normalized = outTokens.join('');

  let promptBlock = '';
  if (topMatches.length) {
    const glossary = topMatches.map((m) => `- "${m.term}" = ${m.meaning}`).join('\n');
    promptBlock =
      `COMPREENSÃO PT-BR INFORMAL (modo local ativo):\n` +
      `O usuário usou abreviações/gírias brasileiras nesta mensagem. Interprete o sentido real abaixo e responda naturalmente em português do Brasil:\n` +
      `${glossary}` +
      (normalized !== raw ? `\nFrase equivalente em português padrão: "${normalized}"` : '');
  } else {
    promptBlock = 'COMPREENSÃO PT-BR INFORMAL (modo local ativo): entenda gírias, regionalismos e abreviações brasileiras naturalmente.';
  }

  return {
    active: true,
    matches: topMatches,
    normalized,
    promptBlock,
  };
}

function status(S) {
  const d = loadDict();
  return {
    active: isLocalMode(S),
    version: d.version || '1.0.0',
    total: (d.counts && d.counts.total) || 0,
    abbreviations: (d.counts && d.counts.abbreviations) || 0,
    slang: (d.counts && d.counts.slang) || 0,
    sources: d.sources || [],
  };
}

module.exports = {
  loadDict,
  isLocalMode,
  analyze,
  status,
};
