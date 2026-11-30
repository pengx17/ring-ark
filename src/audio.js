import forest from '../audio/n/forest.mp3';
import stream from '../audio/n/stream2.mp3';
import river from '../audio/n/river2.mp3';
import rapids from '../audio/n/rapids2.mp3';
import night from '../audio/n/night.mp3';
import hum from '../audio/n/hum.mp3';
import arrival from '../audio/n/arrival.mp3';
import falls from '../audio/n/falls2.mp3';
import bamboo from '../audio/n/bamboo.mp3';
import lake from '../audio/n/lake.mp3';
import frogs from '../audio/n/frogs.mp3';
import glass from '../audio/n/glass.mp3';
import bird1 from '../audio/n/bird1.mp3';
import bird2 from '../audio/n/bird2.mp3';
import bell from '../audio/n/bell.mp3';
import chime from '../audio/n/chime.mp3';
import owl from '../audio/n/owl.mp3';
import bgmDay from '../audio/n/bgm_day.mp3';
import bgmNight from '../audio/n/bgm_night.mp3';

const LOOPS = { forest, stream, river, rapids, night, hum, falls, bamboo, lake, frogs, glass, bgmDay, bgmNight }, SHOTS = { arrival, bird1, bird2, bell, chime, owl };

export function makeAudio() {
  let ac = null, master, on = true, g = null, buf = {}, nextShot = 0, st = { inside: false, day: 1 }, musicAt = 1e9;
  const decode = url => { const b = atob(url.slice(url.indexOf(',') + 1)), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return ac.decodeAudioData(a.buffer); };
  const loop = b => { const s = ac.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = 0.05; s.loopEnd = b.duration - 0.08; const gn = ac.createGain(); gn.gain.value = 0; s.connect(gn).connect(master); s.start(0, Math.random() * b.duration * 0.5); return gn; };
  const shot = (name, vol, pan) => { const s = ac.createBufferSource(); s.buffer = buf[name]; const gn = ac.createGain(); gn.gain.value = vol; let n = s.connect(gn); if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; n = n.connect(p); } n.connect(master); s.start(); };
  return {
    // decode everything while the page loads (the context stays suspended until the first click), so the click starts sound at once
    preload() {
      try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return Promise.resolve(); }
      master = ac.createGain(); master.gain.value = 1; master.connect(ac.destination);
      const names = [...Object.keys(LOOPS), ...Object.keys(SHOTS)], urls = [...Object.values(LOOPS), ...Object.values(SHOTS)];
      return Promise.all(urls.map(decode)).then(list => { list.forEach((b, i) => buf[names[i]] = b); }).catch(() => {});
    },
    start(playArrival) {
      if (!ac || g || !buf.hum) { if (ac) ac.resume(); return; }
      ac.resume();
      g = {}; for (const k in LOOPS) g[k] = loop(buf[k]);
      if (playArrival) shot('arrival', 0.85, 0);
      musicAt = ac.currentTime + (playArrival ? 22 : 4); nextShot = ac.currentTime + 6;
    },
    toggle() { on = !on; if (master) master.gain.setTargetAtTime(on ? 1 : 0, ac.currentTime, 0.1); },
    update(inside, day, water, fallNear, lakeNear, rapNear, brookNear) {
      if (!g) return; const t = ac.currentTime, set = (n, v, tc = 0.6) => n.gain.setTargetAtTime(v, t, tc), i = inside ? 1 : 0;
      set(g.hum, inside ? 0.06 : 0.4); set(g.glass, inside ? 0.16 : 0.1);
      set(g.forest, i * 0.42 * (0.15 + 0.85 * day)); set(g.bamboo, i * 0.2 * (0.4 + 0.6 * day) * (1 - fallNear));
      set(g.night, i * 0.45 * (1 - day)); set(g.frogs, i * 0.3 * (1 - day) * Math.max(water, lakeNear));
      const calm = water * (1 - rapNear) * (1 - lakeNear) * (1 - 0.7 * fallNear);
      set(g.river, i * calm * 0.5, 1.2); set(g.stream, i * Math.max(brookNear, calm * 0.25) * 0.5 * (1 - fallNear), 1.2); set(g.rapids, i * rapNear * 0.7, 1.2); set(g.falls, i * fallNear * 0.7, 1.2); set(g.lake, i * lakeNear * 0.5, 1.2);
      const m = t > musicAt ? 1 : 0; set(g.bgmDay, m * 0.3 * (inside ? day : 0.5), 2.5); set(g.bgmNight, m * 0.32 * (inside ? 1 - day : 0.5), 2.5);
      if (inside && t > nextShot) { // sparse one-shots so the ambience never repeats exactly
        const pool = day > 0.5 ? ['bird1', 'bird1', 'bird2', 'chime', 'bell'] : ['owl', 'owl', 'bell', 'chime'], n = pool[Math.floor(Math.random() * pool.length)];
        shot(n, n == 'bell' ? 0.22 : 0.3 + Math.random() * 0.25, Math.random() * 1.6 - 0.8); nextShot = t + 9 + Math.random() * 22;
      }
    },
  };
}
