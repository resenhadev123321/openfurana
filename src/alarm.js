const q = new URLSearchParams(location.search);
const kind = q.get('kind'), id = q.get('id');
document.getElementById('kind').textContent = kind === 'task' ? 'Tarefa' : kind === 'timer' ? 'Timer terminou' : 'Lembrete';
if (kind === 'timer') document.getElementById('done').textContent = 'OK';
document.getElementById('title').textContent = q.get('title') || '';
const w = q.get('when');
if (w) { const d = new Date(w); document.getElementById('when').textContent = `Agora · ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }

// som de alarme gerado (sem arquivos): bipes em sequência, repetindo
let ctx = null, timer = null, stopAt = Date.now() + 5 * 60e3;
function beepPattern() {
  if (!ctx) return; const t0 = ctx.currentTime;
  [0, 0.18, 0.36, 0.72, 0.9, 1.08].forEach((dt, i) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = i % 3 === 2 ? 1320 : 990;
    g.gain.setValueAtTime(0, t0 + dt); g.gain.linearRampToValueAtTime(0.35, t0 + dt + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t0 + dt + 0.16);
    o.connect(g).connect(ctx.destination); o.start(t0 + dt); o.stop(t0 + dt + 0.18);
  });
}
function start() {
  try { ctx = new AudioContext(); } catch { return; }
  beepPattern();
  timer = setInterval(() => { if (Date.now() > stopAt) return stop(); beepPattern(); }, 2000);
}
function stop() { clearInterval(timer); timer = null; if (ctx) { ctx.close(); ctx = null; } }
function close() { stop(); api.closeAlarm(); }

document.getElementById('stop').onclick = close;
document.getElementById('snooze').onclick = () => { api.action(kind === 'task' ? 'task.snooze' : kind === 'timer' ? 'timer.snooze' : 'reminder.snooze', { id, minutes: 5 }); close(); };
document.getElementById('done').onclick = () => { api.action(kind === 'task' ? 'task.toggle' : kind === 'timer' ? 'timer.remove' : 'reminder.complete', { id }); close(); };
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
start();
