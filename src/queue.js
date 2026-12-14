const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const list = document.getElementById('list');
const close = () => api.closeQueue();
document.getElementById('x').onclick = close;
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

// fecha sozinho quando o mouse sai (ou se nunca entrar)
let inside = false, leaveT = setTimeout(() => { if (!inside) close(); }, 4000);
document.addEventListener('mouseenter', () => { inside = true; clearTimeout(leaveT); });
document.addEventListener('mouseleave', () => { inside = false; clearTimeout(leaveT); leaveT = setTimeout(close, 700); });
window.addEventListener('blur', () => { if (!inside) close(); });

const img = (t) => (t && t.art ? `<img src="${esc(t.art)}" draggable="false">` : '<span class="ph"></span>');
(async function () {
  const q = await api.queueData();
  if (!q.connected) {
    list.innerHTML = `<div class="msg"><div class="big">🎧</div>Para ver a <b>fila</b> e a <b>capa do álbum</b>, conecte sua conta do Spotify.<br><button class="btn" id="cn">Conectar Spotify</button></div>`;
    document.getElementById('cn').onclick = () => { api.openSettings('music'); close(); };
    return;
  }
  if (q.error && !q.items.length) { list.innerHTML = `<div class="msg"><div class="big">🎵</div>${esc(q.error)}</div>`; return; }
  let h = '';
  if (q.current) h += `<div class="sec">Tocando agora</div><div class="it cur">${img(q.current)}<div class="tx"><div class="t">${esc(q.current.name)}</div><div class="a">${esc(q.current.artist)}</div></div></div>`;
  h += `<div class="sec">A seguir · clique para tocar</div>`;
  h += q.items.length ? q.items.map((t, i) => `<button class="it" data-i="${i}"><span class="n">${i + 1}</span>${img(t)}<div class="tx"><div class="t">${esc(t.name)}</div><div class="a">${esc(t.artist)}</div></div><span class="go">TOCAR</span></button>`).join('')
    : '<div class="msg">A fila está vazia.</div>';
  list.innerHTML = h;
  list.addEventListener('click', (e) => {
    const b = e.target.closest('[data-i]'); if (!b) return;
    api.skipTo(Number(b.dataset.i));
    b.querySelector('.go').textContent = '▶'; setTimeout(close, 400);
  });
})();
