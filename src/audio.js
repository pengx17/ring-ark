import forest from '../audio/n/forest.mp3';
import stream from '../audio/n/stream.mp3';
import night from '../audio/n/night.mp3';
import hum from '../audio/n/hum.mp3';
import arrival from '../audio/n/arrival.mp3';

export function makeAudio() {
  let ac = null, master, on = true, g = null, arr = null;
  const decode = url => { const b = atob(url.slice(url.indexOf(',') + 1)), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return ac.decodeAudioData(a.buffer); };
  const loop = buf => { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = 0.65; s.loopEnd = Math.max(2, buf.duration - 0.85); const gn = ac.createGain(); gn.gain.value = 0; s.connect(gn).connect(master); s.start(); return gn; };
  return {
    start(playArrival) {
      if (ac) return; try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
      master = ac.createGain(); master.gain.value = 0.72; master.connect(ac.destination);
      Promise.all([forest, stream, night, hum, arrival].map(decode)).then(([f, s, n, h, a]) => {
        g = { forest: loop(f), stream: loop(s), night: loop(n), hum: loop(h) };
        if (playArrival) { const src = ac.createBufferSource(); src.buffer = a; const gn = ac.createGain(); gn.gain.value = 0.72; src.connect(gn).connect(master); src.start(); }
      }).catch(() => {});
    },
    toggle() { on = !on; if (master) master.gain.setTargetAtTime(on ? 0.72 : 0, ac.currentTime, 0.15); },
    update(inside, day, water) {
      if (!g) return; const t = ac.currentTime, set = (n, v) => n.gain.setTargetAtTime(v, t, 1.1);
      // Restrained, profound ambient balance (never intrusive)
      set(g.hum, inside ? 0.16 : 0.42);
      set(g.forest, inside ? 0.36 * (0.25 + 0.75 * day) : 0);
      set(g.night, inside ? 0.44 * (1 - day) : 0);
      set(g.stream, inside ? water * 0.46 : 0);
    },
  };
}
