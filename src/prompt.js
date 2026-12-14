const ICONS = {
  bell: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3a6 6 0 0 0-6 6v3.6L4.4 15.3A1 1 0 0 0 5.3 17h13.4a1 1 0 0 0 .9-1.7L18 12.6V9a6 6 0 0 0-6-6zm-2.4 15.5a2.5 2.5 0 0 0 4.8 0z"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="7" r="1.6"/><circle cx="5" cy="12" r="1.6"/><circle cx="5" cy="17" r="1.6"/><rect x="9" y="6" width="11" height="2" rx="1"/><rect x="9" y="11" width="11" height="2" rx="1"/><rect x="9" y="16" width="11" height="2" rx="1"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/></svg>',
};
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const form = document.getElementById('f');

(async function () {
  const [spec, S] = await Promise.all([api.promptSpec(), api.getState()]);
  const s = S.settings;
  const dark = s.theme === 'dark' || (s.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.style.setProperty('--accent', s.accent);
  form.innerHTML = `<div class="hd"><div class="ic">${ICONS[spec.icon] || ICONS.link}</div><h1>${esc(spec.title)}</h1></div>` +
    spec.fields.map((f, i) => {
      const id = 'f' + i;
      if (f.type === 'select') return `<div class="f"><label for="${id}">${esc(f.label)}</label><select id="${id}" name="${esc(f.key)}">${f.options.map(([v, l]) => `<option value="${esc(v)}"${v === f.value ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
      return `<div class="f"><label for="${id}">${esc(f.label)}</label><input id="${id}" name="${esc(f.key)}" type="${esc(f.type || 'text')}" value="${esc(f.value || '')}" placeholder="${esc(f.placeholder || '')}" autocomplete="off"></div>`;
    }).join('') +
    `<div class="bt"><button type="button" class="cancel" id="c">Cancelar</button><button type="submit" class="ok">${esc(spec.submit || 'OK')}</button></div>`;
  api.promptSize(document.body.scrollHeight);
  setTimeout(() => { const first = form.querySelector('input,select'); if (first) first.focus(); }, 60);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = {}; for (const f of spec.fields) v[f.key] = form.elements[f.key].value;
    api.promptDone(v);
  });
  document.getElementById('c').onclick = () => api.promptDone(null);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') api.promptDone(null); });
})();
