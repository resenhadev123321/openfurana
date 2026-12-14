/* Sons de chamar o Furana (Configurações > Entalho > Som). Feitos na hora com o Web Audio, sem arquivos.
   Cada som tem um eco/reverberação suave para soar "de verdade" e não como bipe de computador. */
(function () {
  const LIST = [
    ['sino', 'Sino', 'O clássico do Furana'],
    ['cristal', 'Cristal', 'Taça de vidro brilhante'],
    ['gota', 'Gota d’água', 'Pingo caindo na água'],
    ['marimba', 'Marimba', 'Três notas de madeira'],
    ['kalimba', 'Kalimba', 'Dedilhado doce'],
    ['harpa', 'Harpa', 'Subida mágica'],
    ['aurora', 'Aurora', 'Acorde suave e aberto'],
    ['eco', 'Eco digital', 'Ping que ecoa'],
    ['nave', 'Nave', 'Abrindo a porta da nave'],
    ['pop', 'Pop', 'Bolhinha estourando'],
  ];
  function reverb(c, secs, decay) {
    const n = Math.floor(c.sampleRate * secs); const b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); }
    const cv = c.createConvolver(); cv.buffer = b; return cv;
  }
  function rig(wet) {
    const c = new AudioContext(); const t = c.currentTime + 0.02;
    const out = c.createGain(); out.gain.value = 0.9; const comp = c.createDynamicsCompressor(); out.connect(comp).connect(c.destination);
    const dry = c.createGain(); dry.gain.value = 1; dry.connect(out);
    const rv = reverb(c, 1.6, 3); const wg = c.createGain(); wg.gain.value = wet; rv.connect(wg).connect(out);
    const bus = c.createGain(); bus.connect(dry); bus.connect(rv);
    return { c, t, bus };
  }
  // nota com envelope: ataque rápido e queda exponencial
  function tone(R, f, at, dur, vol, type, f2, partials) {
    const { c, t, bus } = R; const g = c.createGain(); g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(vol, t + at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur); g.connect(bus);
    (partials || [[1, 1]]).forEach(([m, v]) => { const o = c.createOscillator(); o.type = type || 'sine'; o.frequency.setValueAtTime(f * m, t + at); if (f2) o.frequency.exponentialRampToValueAtTime(f2 * m, t + at + Math.min(dur, 0.25)); const pg = c.createGain(); pg.gain.value = v; o.connect(pg).connect(g); o.start(t + at); o.stop(t + at + dur + 0.05); });
  }
  // sino FM (o "plim" de vidro)
  function fmBell(R, f, at, dur, vol, ratio, index) {
    const { c, t, bus } = R; const car = c.createOscillator(); const mod = c.createOscillator(); const mg = c.createGain(); const g = c.createGain();
    car.frequency.value = f; mod.frequency.value = f * ratio; mg.gain.setValueAtTime(f * index, t + at); mg.gain.exponentialRampToValueAtTime(1, t + at + dur);
    mod.connect(mg).connect(car.frequency); g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(vol, t + at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur);
    car.connect(g).connect(bus); car.start(t + at); mod.start(t + at); car.stop(t + at + dur + 0.05); mod.stop(t + at + dur + 0.05);
  }
  function noise(R, at, dur, vol, f1, f2, q) {
    const { c, t, bus } = R; const n = Math.floor(c.sampleRate * dur); const b = c.createBuffer(1, n, c.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(); s.buffer = b; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q || 2; bp.frequency.setValueAtTime(f1, t + at); bp.frequency.exponentialRampToValueAtTime(f2, t + at + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(vol, t + at + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur);
    s.connect(bp).connect(g).connect(bus); s.start(t + at); s.stop(t + at + dur);
  }
  const SONS = {
    cristal(R) { fmBell(R, 1568, 0, 1.4, 0.16, 3.5, 2.2); fmBell(R, 2349, 0.09, 1.6, 0.12, 3.5, 1.8); },
    gota(R) { tone(R, 520, 0, 0.12, 0.35, 'sine', 1500); tone(R, 760, 0.16, 0.1, 0.18, 'sine', 1900); },
    marimba(R) { [[784, 0], [988, 0.09], [1175, 0.18]].forEach(([f, a]) => tone(R, f, a, 0.45, 0.22, 'sine', 0, [[1, 1], [3.98, 0.18], [9.2, 0.05]])); },
    kalimba(R) { [[1047, 0], [1319, 0.13]].forEach(([f, a]) => { tone(R, f, a, 0.9, 0.2, 'sine', 0, [[1, 1], [5.4, 0.12]]); noise(R, a, 0.02, 0.05, 3000, 2500, 1); }); },
    harpa(R) { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(R, f, i * 0.055, 0.8, 0.13, 'triangle')); },
    aurora(R) { [440, 554, 659, 880].forEach((f, i) => { tone(R, f * 0.998, 0.02 * i, 1.4, 0.06, 'sine'); tone(R, f * 1.004, 0.02 * i, 1.4, 0.05, 'triangle'); }); fmBell(R, 1760, 0.25, 1.2, 0.05, 2, 1); },
    eco(R) { [0, 0.16, 0.32, 0.48].forEach((a, i) => tone(R, 1760, a, 0.18, 0.2 * Math.pow(0.55, i), 'triangle')); },
    nave(R) { noise(R, 0, 0.45, 0.25, 300, 3200, 3); tone(R, 330, 0.3, 0.35, 0.12, 'sine', 990); fmBell(R, 1320, 0.42, 0.7, 0.08, 1.5, 1.2); },
    pop(R) { tone(R, 900, 0, 0.09, 0.4, 'sine', 240); noise(R, 0, 0.03, 0.12, 2000, 1500, 1); tone(R, 1400, 0.1, 0.07, 0.18, 'sine', 500); },
  };
  const WET = { cristal: 0.45, gota: 0.5, marimba: 0.3, kalimba: 0.35, harpa: 0.4, aurora: 0.55, eco: 0.25, nave: 0.4, pop: 0.2 };
  function play(id) {
    const fn = SONS[id]; if (!fn) return false;
    try { const R = rig(WET[id] || 0.35); fn(R); setTimeout(() => { try { R.c.close(); } catch { /* */ } }, 3500); return true; } catch { return false; }
  }
  window.KSONS = { LIST, play };
})();
