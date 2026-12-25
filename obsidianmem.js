// Integra o OpenMausBot com:
//   1) O Mapa de Memória do Furana (state.memories — grafo estilo Obsidian)
//   2) O cofre real do Obsidian (~/Documentos/Obsidian Vault ou ~/Documents/Obsidian Vault)
// Sincroniza MEMORY.md e memory/obsidian-*.md em TODOS os workspaces do OpenMausBot
// para que a Furana e todos os especialistas tenham contexto completo automaticamente.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const OMB_WORKSPACES = path.join(os.homedir(), '.openmausbot', 'workspaces');
const SYNC_MARKER = '<!-- FURANA-OBSIDIAN-SYNC -->';

function norm(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function findVaultDir(getState) {
  try {
    const S = typeof getState === 'function' ? getState() : null;
    const custom = S && S.settings && S.settings.obsidianVault;
    if (custom && fs.existsSync(custom)) return custom;
  } catch { /* ignore */ }
  const candidates = [
    path.join(os.homedir(), 'Documentos', 'Obsidian Vault'),
    path.join(os.homedir(), 'Documents', 'Obsidian Vault'),
    path.join(os.homedir(), 'Obsidian Vault'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return candidates[0];
}

// Categorização simples alinhada às categorias visuais do Mapa de Memória do Furana
function categorize(text) {
  const t = norm(text);
  if (/\b(aniversario|natal|data|dia \d|dezembro|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|faleceu|nasceu|feriado|prazo)\b/.test(t)) return '🎂 Datas';
  if (/\b(rotina|todo dia|toda semana|acordo|durmo|manha|noite|tarde|horario|alarme|timer|lembrete|habito)\b/.test(t)) return '⏰ Rotina';
  if (/\b(moro|mora|cidade|bairro|pais|estado|endereco|rua|casa|trabalho em|estudo em|escola|faculdade|lugar|viagem)\b/.test(t)) return '📍 Lugares';
  if (/\b(gosto|gosta|amo|ama|adoro|adora|prefiro|prefere|favorit|musica|jogo|filme|serie|anime|comida|cor|esporte|time|banda|playlist)\b/.test(t)) return '🤍 Gostos';
  if (/\b(trabalho|projeto|cliente|empresa|app|site|html|pdf|codigo|code|dev|rpg|rlx|repositorio|github|api|servidor|localhost|banco|sql|deploy|design)\b/.test(t)) return '💼 Trabalho';
  if (/\b(linux|windows|pc|computador|python|node|js|javascript|electron|gemini|ollama|qwen|ia|modelo|telegram|discord|whatsapp|obsidian|youtube|chrome|brave|hydra|steam|anydesk|wayland|appimage|hacker|cyber|seguranca|rede|firewall|docker|git)\b/.test(t)) return '💻 Tecnologia';
  if (/\b(aprender|estudo|historia|ciencia|biologia|fisica|quimica|politica|livro|curso|resumo|aula|prova|significa|definicao|conceito)\b/.test(t)) return '📚 Conhecimento';
  return '💡 Outras coisas';
}

function listVaultNotes(vaultDir) {
  const notes = [];
  if (!vaultDir || !fs.existsSync(vaultDir)) return notes;

  function walk(dir, depth) {
    if (depth > 5) return;
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const ent of entries) {
      if (ent.name.startsWith('.')) continue;
      const full = path.join(dir, ent.name);
      const rel = path.relative(vaultDir, full);
      if (ent.isDirectory()) {
        // Ignora lixeira / excluídas e pastas vazias internas do Obsidian
        if (/^(Exclu[ií]das|Trash|\.trash)$/i.test(ent.name)) continue;
        if (/(^|[\\/])Exclu[ií]das([\\/]|$)/i.test(rel)) continue;
        walk(full, depth + 1);
      } else if (ent.isFile() && /\.md$/i.test(ent.name)) {
        try {
          const st = fs.statSync(full);
          notes.push({
            rel: rel.replace(/\\/g, '/'),
            name: ent.name.replace(/\.md$/i, ''),
            full,
            size: st.size,
            mtimeMs: st.mtimeMs,
          });
        } catch { /* ignore */ }
      }
    }
  }

  walk(vaultDir, 0);
  notes.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return notes;
}

function safeReadText(filePath, maxChars = 6000) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return raw.length > maxChars ? raw.slice(0, maxChars) + '\n… [truncado]' : raw;
  } catch {
    return '';
  }
}

function buildMemorySnapshot(getState) {
  const S = typeof getState === 'function' ? (getState() || {}) : {};
  const mems = Array.isArray(S.memories) ? S.memories : [];
  const vaultDir = findVaultDir(getState);
  const notes = listVaultNotes(vaultDir);

  const starred = mems.filter((m) => m && m.star && m.text);
  const regular = mems.filter((m) => m && !m.star && m.text);

  // Agrupar memórias por categoria do Mapa
  const grouped = new Map();
  for (const m of mems) {
    if (!m || !m.text) continue;
    const cat = categorize(m.text);
    if (!grouped.has(cat)) grouped.set(cat, []);
    grouped.get(cat).push(m);
  }

  // Perfil do usuário
  const prof = (S.settings && S.settings.profile) || {};
  const userName = prof.name || prof.nick || os.userInfo().username || 'Usuário';

  // ---- MEMORY.md (curto, <= 185 linhas para caber inteiro nas 200 linhas carregadas pelo OpenMausBot) ----
  const lines = [
    '# Memória',
    '',
    SYNC_MARKER,
    `Contexto sincronizado automaticamente do **Mapa de Memória do Furana** e do **Obsidian Vault** (${new Date().toLocaleString('pt-BR')}).`,
    `Usuário: **${userName}** | Memórias no mapa: **${mems.length}** | Notas no Obsidian: **${notes.length}**`,
    '',
  ];

  if (starred.length) {
    lines.push('## ⭐ Memórias importantes (fixadas)');
    for (const m of starred.slice(-20)) {
      lines.push(`- ${String(m.text).replace(/\s+/g, ' ').trim()}`);
    }
    lines.push('');
  }

  if (regular.length) {
    lines.push('## 🧠 Mapa de Memória (categorias)');
    const catOrder = ['💻 Tecnologia', '💼 Trabalho', '🤍 Gostos', '📍 Lugares', '⏰ Rotina', '🎂 Datas', '📚 Conhecimento', '💡 Outras coisas'];
    let budget = 80;
    for (const cat of catOrder) {
      const list = (grouped.get(cat) || []).filter((x) => !x.star);
      if (!list.length || budget <= 0) continue;
      lines.push(`### ${cat} (${list.length})`);
      for (const m of list.slice(-Math.min(12, budget))) {
        lines.push(`- ${String(m.text).replace(/\s+/g, ' ').trim().slice(0, 180)}`);
        budget--;
      }
    }
    lines.push('');
  }

  if (notes.length) {
    lines.push(`## 📓 Obsidian Vault (\`${vaultDir}\`)`);
    for (const n of notes.slice(0, 20)) {
      lines.push(`- \`${n.rel}\``);
    }
    const agenda = notes.find((n) => /(^|\/)Agenda\.md$/i.test(n.rel));
    if (agenda) {
      const preview = safeReadText(agenda.full, 500).replace(/\n{3,}/g, '\n\n').trim();
      if (preview) {
        lines.push('', '### Resumo da Agenda (Obsidian)');
        lines.push(...preview.split('\n').slice(0, 12));
      }
    }
    const tarefas = notes.find((n) => /(^|\/)Tarefas\.md$/i.test(n.rel));
    if (tarefas) {
      const preview = safeReadText(tarefas.full, 500).replace(/\n{3,}/g, '\n\n').trim();
      if (preview) {
        lines.push('', '### Resumo das Tarefas (Obsidian)');
        lines.push(...preview.split('\n').slice(0, 12));
      }
    }
    lines.push('');
  }

  lines.push('## 🔧 Ferramentas de Memória & Obsidian');
  lines.push('- Use `furana_buscar_memoria` para pesquisar detalhes em todas as memórias do mapa e em todas as notas do Obsidian.');
  lines.push('- Use `furana_memorizar` sempre que o usuário contar algo novo/importante para salvar no mapa e no Obsidian.');
  lines.push('- Use `furana_listar_obsidian` / `furana_ler_nota_obsidian` para ler o conteúdo completo de qualquer nota do Obsidian.');

  // Mantém no máximo 190 linhas para o OpenMausBot carregar 100% no início de cada sessão
  const memoryMd = lines.slice(0, 190).join('\n') + '\n';

  // ---- memory/obsidian-mapa.md (espelho completo de todas as memórias) ----
  const mapLines = ['# Mapa de Memória Completo (Furana)', ''];
  for (const [cat, list] of grouped.entries()) {
    mapLines.push(`## ${cat} (${list.length})`);
    for (const m of list) {
      const dateStr = m.at ? new Date(m.at).toLocaleDateString('pt-BR') : '';
      mapLines.push(`- ${m.star ? '⭐ ' : ''}${String(m.text).replace(/\s+/g, ' ').trim()}${dateStr ? ` *(${dateStr})*` : ''}`);
    }
    mapLines.push('');
  }
  const mapMd = mapLines.join('\n');

  // ---- memory/obsidian-vault-index.md (índice + prévia de todas as notas do Obsidian) ----
  const vaultLines = [`# Índice do Obsidian Vault`, `Pasta: \`${vaultDir}\``, ''];
  for (const n of notes) {
    const snippet = safeReadText(n.full, 280).replace(/\s+/g, ' ').trim();
    vaultLines.push(`- **${n.name}** (\`${n.rel}\`)${snippet ? `: ${snippet}` : ''}`);
  }
  const vaultMd = vaultLines.join('\n') + '\n';

  return { memoryMd, mapMd, vaultMd, memCount: mems.length, noteCount: notes.length, vaultDir };
}

function syncToWorkspaces(getState) {
  try {
    const snap = buildMemorySnapshot(getState);
    if (!fs.existsSync(OMB_WORKSPACES)) {
      return { ok: true, synced: 0, memCount: snap.memCount, noteCount: snap.noteCount };
    }
    const entries = fs.readdirSync(OMB_WORKSPACES, { withFileTypes: true }).filter((e) => e.isDirectory());
    let synced = 0;
    for (const ent of entries) {
      const wsDir = path.join(OMB_WORKSPACES, ent.name);
      const memDir = path.join(wsDir, 'memory');
      try { fs.mkdirSync(memDir, { recursive: true }); } catch { /* ignore */ }
      try {
        const memFile = path.join(wsDir, 'MEMORY.md');
        let keepCustom = '';
        if (fs.existsSync(memFile)) {
          const old = fs.readFileSync(memFile, 'utf8');
          // Se o bot tiver notas próprias depois de um marcador manual, preserva
          const idx = old.indexOf('<!-- BOT-NOTES -->');
          if (idx !== -1) keepCustom = '\n' + old.slice(idx);
        }
        fs.writeFileSync(memFile, snap.memoryMd + keepCustom, 'utf8');
        fs.writeFileSync(path.join(memDir, 'obsidian-mapa.md'), snap.mapMd, 'utf8');
        fs.writeFileSync(path.join(memDir, 'obsidian-vault-index.md'), snap.vaultMd, 'utf8');
        synced++;
      } catch { /* ignore */ }
    }
    return { ok: true, synced, memCount: snap.memCount, noteCount: snap.noteCount, vaultDir: snap.vaultDir };
  } catch (e) {
    return { ok: false, error: e && e.message ? e.message : String(e) };
  }
}

function appendMemoryToVault(text, getState) {
  try {
    const vaultDir = findVaultDir(getState);
    const furanaDir = path.join(vaultDir, 'Furana');
    fs.mkdirSync(furanaDir, { recursive: true });
    const file = path.join(furanaDir, 'Memorias.md');
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return false;
    const cat = categorize(clean);
    const stamp = new Date().toLocaleDateString('pt-BR');
    if (!fs.existsSync(file)) {
      fs.writeFileSync(file, '# Memórias do Furana\n\nEspelho automático do Mapa de Memória.\n\n', 'utf8');
    }
    const existing = fs.readFileSync(file, 'utf8');
    if (norm(existing).includes(norm(clean))) return true;
    fs.appendFileSync(file, `- [${cat}] ${clean} *(${stamp})*\n`, 'utf8');
    return true;
  } catch {
    return false;
  }
}

function searchAll(query, getState, max = 12) {
  const q = norm(query);
  const terms = q.split(/\s+/).filter((t) => t.length >= 2);
  const S = typeof getState === 'function' ? (getState() || {}) : {};
  const mems = Array.isArray(S.memories) ? S.memories : [];
  const vaultDir = findVaultDir(getState);
  const notes = listVaultNotes(vaultDir);

  const memHits = [];
  for (const m of mems) {
    if (!m || !m.text) continue;
    const t = norm(m.text);
    const score = !terms.length ? 1 : terms.reduce((acc, w) => acc + (t.includes(w) ? 1 : 0), 0);
    if (score > 0 || (q && t.includes(q))) {
      memHits.push({ score: score + (m.star ? 0.5 : 0), cat: categorize(m.text), star: !!m.star, text: m.text });
    }
  }
  memHits.sort((a, b) => b.score - a.score);

  const noteHits = [];
  for (const n of notes) {
    const content = safeReadText(n.full, 12000);
    const hay = norm(n.name + ' ' + n.rel + ' ' + content);
    const score = !terms.length ? 1 : terms.reduce((acc, w) => acc + (hay.includes(w) ? 1 : 0), 0);
    if (score > 0 || (q && hay.includes(q))) {
      const idx = terms.length ? Math.max(0, norm(content).indexOf(terms[0]) - 80) : 0;
      const snippet = content.slice(idx, idx + 240).replace(/\s+/g, ' ').trim();
      noteHits.push({ score, rel: n.rel, name: n.name, snippet });
    }
  }
  noteHits.sort((a, b) => b.score - a.score);

  const out = [];
  if (memHits.length) {
    out.push(`### Memórias no Mapa (${memHits.length})`);
    for (const h of memHits.slice(0, max)) {
      out.push(`- ${h.star ? '⭐ ' : ''}[${h.cat}] ${h.text}`);
    }
  }
  if (noteHits.length) {
    out.push('', `### Notas no Obsidian Vault (${noteHits.length})`);
    for (const h of noteHits.slice(0, max)) {
      out.push(`- **${h.name}** (\`${h.rel}\`): ${h.snippet}`);
    }
  }
  if (!out.length) return `Nada encontrado para "${query}" no Mapa de Memória nem no Obsidian Vault.`;
  return out.join('\n');
}

function listAllSummary(getState) {
  const S = typeof getState === 'function' ? (getState() || {}) : {};
  const mems = Array.isArray(S.memories) ? S.memories : [];
  const vaultDir = findVaultDir(getState);
  const notes = listVaultNotes(vaultDir);

  const grouped = new Map();
  for (const m of mems) {
    if (!m || !m.text) continue;
    const cat = categorize(m.text);
    if (!grouped.has(cat)) grouped.set(cat, []);
    grouped.get(cat).push(m);
  }

  const lines = [`**Mapa de Memória (${mems.length} itens):**`];
  for (const [cat, list] of grouped.entries()) {
    lines.push(`- ${cat}: ${list.length} item(s) — ex.: ${list.slice(-3).map((x) => x.text).join(' | ')}`);
  }
  lines.push('', `**Obsidian Vault (\`${vaultDir}\`, ${notes.length} notas):**`);
  for (const n of notes.slice(0, 30)) {
    lines.push(`- \`${n.rel}\``);
  }
  return lines.join('\n');
}

function readNote(query, getState) {
  const q = norm(query);
  if (!q) return 'Informe o nome ou caminho da nota do Obsidian.';
  const vaultDir = findVaultDir(getState);
  const notes = listVaultNotes(vaultDir);
  const exact = notes.find((n) => norm(n.rel) === q || norm(n.name) === q);
  const partial = exact || notes.find((n) => norm(n.rel).includes(q) || norm(n.name).includes(q));
  if (!partial) return `Nota "${query}" não encontrada no Obsidian Vault (${vaultDir}).`;
  const text = safeReadText(partial.full, 14000);
  return `# ${partial.name}\nArquivo: \`${partial.rel}\`\n\n${text}`;
}

module.exports = {
  findVaultDir,
  categorize,
  listVaultNotes,
  buildMemorySnapshot,
  syncToWorkspaces,
  appendMemoryToVault,
  searchAll,
  listAllSummary,
  readNote,
};
