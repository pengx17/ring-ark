// Sound of the habitat. Composed music (an arrival cue, two day pieces, a night piece) is played as whole pieces with silences
// between them, over ambience layers mixed from where the camera is: water by kind (calm river, brook, rapids, falls, lake, the
// boat's hull), birds by day, insects and frogs by night, wind up high and in the snow, bamboo in the grove.
// Files come from gen_audio4.sh (ElevenLabs) through audio/mix_audio4.mjs, which also makes every loop file periodic: it holds a
// loop of P whole seconds followed by its own first TAIL s again, so playing [HEAD, HEAD + P) repeats with no seam even where a
// decoder keeps the mp3's start delay (P is rounded to whole mp3 frames, see loopLen). Loops are mono; each plays twice at different
// offsets, panned apart, for a wide field.
import river from '../audio/n/v4/river.mp3';
import rapids from '../audio/n/v4/rapids.mp3';
import falls from '../audio/n/v4/falls.mp3';
import lake from '../audio/n/v4/lake.mp3';
import brook from '../audio/n/v4/brook.mp3';
import boat from '../audio/n/v4/boat.mp3';
import day from '../audio/n/v4/day.mp3';
import night from '../audio/n/v4/night.mp3';
import frogs from '../audio/n/v4/frogs.mp3';
import wind from '../audio/n/v4/wind.mp3';
import bamboo from '../audio/n/v4/bamboo.mp3';
import hum from '../audio/n/v4/hum.mp3';
import arrival from '../audio/n/v4/arrival.mp3';
import bgmDay from '../audio/n/v4/bgm_day.mp3';
import bgmDay2 from '../audio/n/v4/bgm_day2.mp3';
import bgmNight from '../audio/n/v4/bgm_night.mp3';
import oriole from '../audio/n/v4/oriole.mp3';
import cuckoo from '../audio/n/v4/cuckoo.mp3';
import bird1 from '../audio/n/v4/bird1.mp3';
import bird2 from '../audio/n/v4/bird2.mp3';
import splash from '../audio/n/v4/splash.mp3';
import bell from '../audio/n/v4/bell.mp3';
import chime from '../audio/n/v4/chime.mp3';
import owl from '../audio/n/v4/owl.mp3';
import titleM from '../audio/n/v7/title.mp3';
import swing from '../audio/n/v7/swing.mp3';
import fly from '../audio/n/v7/fly.mp3';

const LOOPS = { river, rapids, falls, lake, brook, boat, day, night, frogs, wind, bamboo, hum };
const SHOTS = { oriole, cuckoo, bird1, bird2, splash, bell, chime, owl };
const MUSIC = { arrival, day1: bgmDay, day2: bgmDay2, night: bgmNight };
const HEAD = 0.5, TAIL = 1, loopLen = dur => Math.round(Math.round(dur - TAIL) * 44100 / 1152) * 1152 / 44100;
const SPREAD = { boat: 0.35, falls: 0.5, rapids: 0.5, hum: 0.8 }; // how far apart the two copies of a loop are panned (default 0.65)
// mix levels. Files are loudness-normalised (music -18.4 LUFS, loops and shots -20, except lake -24, bamboo -24 and boat -27, whose
// transients would not take more gain); the gains below aim at roughly: falls -20, rapids -22, calm river / brook / boat / lake -26..-28,
// birds, insects, frogs -30, music -27 (a typical ambience bed sums to about -24.5, so the music sits just under it), arrival cue
// -21 in space rising to -19 once inside. Master gain on top of all that.
const MUS = 0.37, ARRIVAL = 0.9, MASTER = 1.2; // a typical scene then plays at about -21 LUFS with peaks under -3 dBTP
const sm = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };

export function makeAudio() {
  let ac = null, master, lp, musicBus, ambBus, hushBus, on = true, g = null, buf = {}, nextShot = 0, lastShot = '';
  let cur = null, nextMusic = 1e9, pending = false, dayTurn = Math.random() < 0.5 ? 1 : 2, ready = false, startAsked = null, askedAt = 0;
  const mbuf = {}, decodeUrl = url => url.startsWith('data:') ? (() => { const b = atob(url.slice(url.indexOf(',') + 1)), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return ac.decodeAudioData(a.buffer); })() : fetch(url).then(r => { if (!r.ok) throw new Error(url); return r.arrayBuffer(); }).then(b => ac.decodeAudioData(b)); // shipped as separate files, fetched after the page is up
  const music = name => mbuf[name] || (mbuf[name] = decodeUrl(MUSIC[name]).catch(e => { delete mbuf[name]; throw e; })); // decoded on demand, dropped after playing (a decoded piece is tens of MB)
  const loop = (k, b) => {
    const P = loopLen(b.duration), gn = ac.createGain(), sp = SPREAD[k] ?? 0.65, o = Math.random() * P;
    gn.gain.value = 0; gn._v = 0; gn.connect(ambBus);
    for (const [pan, off] of [[-sp, o], [sp, (o + P / 2) % P]]) {
      const s = ac.createBufferSource(), c = ac.createGain(); s.buffer = b; s.loop = true; s.loopStart = HEAD; s.loopEnd = HEAD + P; c.gain.value = Math.SQRT1_2;
      let n = s.connect(c); if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; n = n.connect(p); } n.connect(gn); s.start(0, HEAD + off);
    }
    return gn;
  };
  const shot = (name, vol, pan, rate = 1) => { if (!buf[name]) return; const s = ac.createBufferSource(); s.buffer = buf[name]; s.playbackRate.value = rate; const gn = ac.createGain(); gn.gain.value = vol; let n = s.connect(gn); if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; n = n.connect(p); } n.connect(ambBus); s.start(); };
  const play = (name, b, vol) => { // one whole piece; when it ends the next one is chosen after a silence
    const s = ac.createBufferSource(), gn = ac.createGain(), t = ac.currentTime; s.buffer = b; gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(vol, t + 0.6);
    s.connect(gn).connect(musicBus); s.start(t);
    const me = { name, s, gn, fading: false }; cur = me;
    s.onended = () => { if (cur != me) return; cur = null; delete mbuf[name]; nextMusic = ac.currentTime + (name == 'arrival' ? 4 : 25 + Math.random() * 35); };
  };
  // before the station is entered: a quiet piece and the station's hum at the title, a slow pass as the eye swings round, the rush of the flight in
  let tg = null, ended = false; const pre = {}, once = (k, v) => { if (!ac || !pre[k]) return; pre[k].then(b => { const s = ac.createBufferSource(), gn = ac.createGain(); s.buffer = b; gn.gain.value = v; s.connect(gn).connect(master); s.start(); }).catch(() => {}); };
  const api = {
    get ctx() { return ac; }, get out() { return master; },
    title() { // (a browser lets no page sound before a press: it begins with the first one, or at once where it may)
      if (!ac || tg) return; for (const [k, u] of [['title', titleM], ['swing', swing], ['fly', fly]]) { pre[k] = decodeUrl(u); pre[k].catch(() => {}); }
      tg = ac.createGain(); tg.gain.value = 0; tg.connect(master); const rise = () => { if (!ended) tg.gain.setTargetAtTime(1, ac.currentTime, 1.4); };
      pre.title.then(b => { if (ended) return; const s = ac.createBufferSource(), gn = ac.createGain(); s.buffer = b; s.loop = true; gn.gain.value = 0.75; s.connect(gn).connect(tg); s.start(); tg._s = s; }).catch(() => {});
      decodeUrl(LOOPS.hum).then(b => { if (ended) return; const P = loopLen(b.duration); for (const [pan, off] of [[-0.6, 0], [0.6, P / 2]]) { const s = ac.createBufferSource(), gn = ac.createGain(); s.buffer = b; s.loop = true; s.loopStart = HEAD; s.loopEnd = HEAD + P; gn.gain.value = 0.28; let n = s.connect(gn); if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; n = n.connect(p); } n.connect(tg); s.start(0, HEAD + off); (tg._h ||= []).push(s); } }).catch(() => {});
      const go = () => { ac.resume().then(rise).catch(() => {}); }; go(); for (const e of ['pointerdown', 'pointerup', 'keydown', 'touchend']) addEventListener(e, go, { capture: true }); tg._off = () => { for (const e of ['pointerdown', 'pointerup', 'keydown', 'touchend']) removeEventListener(e, go, { capture: true }); };
    },
    hush(v) { if (hushBus && hushBus._v != v) { hushBus._v = v; hushBus.gain.setTargetAtTime(v, ac.currentTime, v < 1 ? 0.25 : 1.6); } }, // (the world's music and air drawn back, while a figure burns)
    duck(v) { if (tg && !ended && tg._v != v) { tg._v = v; tg.gain.setTargetAtTime(v, ac.currentTime, 0.5); } },
    swing() { once('swing', 0.8); }, fly() { once('fly', 0.9); },
    titleEnd() { if (!tg || ended) return; ended = true; tg._off(); const t = ac.currentTime; tg.gain.setTargetAtTime(0, t, 1.6); for (const s of [tg._s, ...(tg._h || [])]) s?.stop(t + 10); },
    // decode the ambience, one-shots and arrival cue while the page loads (the context stays suspended until the first click)
    preload(after) { // (after: on a phone, what to wait for before decoding, so that it does not fall together with the first frame, when the page's memory is at its height)
      try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return Promise.resolve(); }
      const lim = ac.createDynamicsCompressor(); // safety limiter on the sum
      lim.threshold.value = -3; lim.knee.value = 3; lim.ratio.value = 10; lim.attack.value = 0.004; lim.release.value = 0.3;
      lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = ac.sampleRate / 2 - 100; lp.Q.value = 0.6; lp._v = 1; // closes under water
      master = ac.createGain(); master.gain.value = MASTER; musicBus = ac.createGain(); ambBus = ac.createGain(); hushBus = ac.createGain(); musicBus._v = 1;
      musicBus.connect(hushBus); ambBus.connect(hushBus); hushBus.connect(master); master.connect(lp).connect(lim).connect(ac.destination);
      const all = { ...LOOPS, ...SHOTS }, names = Object.keys(all);
      // a file that fails to decode only loses its own layer; a late start skips the arrival cue once the flight is well under way
      return Promise.resolve(after).then(() => Promise.all([...names.map(k => decodeUrl(all[k]).catch(() => null)), music('arrival').catch(() => null)])).then(list => { names.forEach((k, i) => buf[k] = list[i]); ready = true; if (startAsked != null) api.start(startAsked && performance.now() - askedAt < 8000); });
    },
    start(playArrival) {
      if (!ac || g) return; ac.resume(); api.titleEnd();
      if (!ready) { startAsked = playArrival; askedAt = performance.now(); return; } // still decoding (main.js stops waiting after 8 s): start when done
      g = {}; for (const k in LOOPS) if (buf[k]) g[k] = loop(k, buf[k]); else { g[k] = ac.createGain(); g[k]._v = 0; }
      nextShot = ac.currentTime + 8;
      if (playArrival) { nextMusic = 1e9; music('arrival').then(b => play('arrival', b, ARRIVAL)).catch(() => { nextMusic = ac.currentTime + 4; }); }
      else nextMusic = ac.currentTime + 3;
    },
    wake() { if (ac) ac.resume(); }, // (called while a finger is down or just lifted: sound may begin only then)
    toggle() { on = !on; if (master) master.gain.setTargetAtTime(on ? MASTER : 0, ac.currentTime, 0.1); },
    // inside: in the drum; day 0 night..1 day; water: near the river; fallNear/lakeNear/rapNear/brookNear: near that kind of water (all 0..1)
    // o (optional): boat 0..1 riding the boat; alt metres above the ground; alpine, bamboo, marsh biome weights 0..1; under: camera under water
    update(inside, day, water, fallNear, lakeNear, rapNear, brookNear, o = {}) {
      if (!g) return; const t = ac.currentTime, i = inside ? 1 : 0, nt = 1 - day;
      const set = (n, v, tc = 0.6) => { if (Math.abs(n._v - v) < 0.002) return; n._v = v; n.gain.setTargetAtTime(v, t, tc); };
      const boatW = o.boat || 0, alt = o.alt ?? 2, alpine = o.alpine || 0, bam = o.bamboo ?? 0.3, marsh = o.marsh || 0, under = o.under ? 1 : 0;
      const low = sm(70, 12, alt), low2 = sm(140, 25, alt), roar = Math.max(fallNear, 0.8 * rapNear);
      // water: each kind its own sound; the calm river is what is left where no other kind is near
      const calm = water * (1 - rapNear) * (1 - lakeNear) * (1 - 0.8 * fallNear);
      set(g.river, i * low * calm * 0.42, 1.2); set(g.lake, i * low * lakeNear * 0.75, 1.2);
      set(g.brook, i * low * Math.max(brookNear, 0.25 * calm) * 0.5 * (1 - 0.7 * fallNear), 1.2);
      set(g.rapids, i * low2 * rapNear * 0.8, 1.2); set(g.falls, i * low2 * fallNear * 1.0, 1.2);
      set(g.boat, i * boatW * 0.9 * (1 - 0.5 * roar), 1.5);
      // land and air
      set(g.day, i * day * (0.22 + 0.13 * low) * (1 - 0.6 * roar) * (1 - 0.6 * alpine), 2);
      set(g.night, i * nt * (0.24 + 0.08 * low) * (1 - 0.5 * roar) * (1 - 0.5 * alpine), 2);
      set(g.frogs, i * low * nt * Math.max(water, lakeNear, marsh) * 0.3 * (1 - roar), 2);
      set(g.bamboo, i * low * bam * (0.5 + 0.5 * day) * 0.6 * (1 - 0.7 * roar), 2);
      set(g.wind, i * (0.05 + 0.35 * alpine + 0.25 * (1 - low)) * (1 - 0.5 * roar), 2);
      set(g.hum, inside ? 0.02 : 0.3, 2);
      if (Math.abs(lp._v - under) > 0.5) { lp._v = under; lp.frequency.setTargetAtTime(under ? 500 : ac.sampleRate / 2 - 100, t, 0.08); }
      // music: under the ambience, a little lower where the water roars
      set(musicBus, (inside ? 1 : 0.8) * (1 - 0.4 * roar) * (1 - 0.5 * under), 1.5);
      if (cur && !cur.fading && cur.name != 'arrival' && inside && (cur.name == 'night' ? day > 0.75 : day < 0.25)) { // day turned to night (or back) mid-piece
        cur.fading = true; cur.gn.gain.setTargetAtTime(0, t, 2.5); cur.s.stop(t + 12); nextMusic = Math.min(nextMusic, t + 18);
      }
      if (!cur && !pending && t > nextMusic) {
        const name = inside && day >= 0.5 ? 'day' + (dayTurn = 3 - dayTurn) : 'night';
        pending = true; music(name).then(b => { pending = false; if (!cur) play(name, b, MUS); }).catch(() => { pending = false; nextMusic = ac.currentTime + 30; });
      }
      // sparse one-shots so the ambience never repeats exactly
      if (inside && t > nextShot && !under) {
        const wet = Math.max(water, lakeNear) > 0.5 && roar < 0.3;
        const pool = day > 0.5 ? ['oriole', 'oriole', 'bird1', 'bird1', 'cuckoo', 'bird2', 'chime', ...(wet ? ['splash'] : []), ...(Math.random() < 0.3 ? ['bell'] : [])]
          : ['owl', 'owl', 'chime', ...(wet ? ['splash'] : []), ...(Math.random() < 0.4 ? ['bell'] : [])];
        let n = pool[Math.floor(Math.random() * pool.length)]; if (n == lastShot) n = pool[Math.floor(Math.random() * pool.length)];
        lastShot = n; const bird = n == 'oriole' || n == 'bird1' || n == 'cuckoo';
        const vol = (n == 'bell' ? 0.28 : n == 'splash' ? 0.45 : 0.3 + Math.random() * 0.25) * (1 - 0.7 * roar) * (bird ? low : 1);
        if (vol > 0.03) shot(n, vol, Math.random() * 1.6 - 0.8, bird ? 0.94 + Math.random() * 0.12 : 1);
        nextShot = t + (day > 0.5 ? 7 + Math.random() * 16 : 12 + Math.random() * 24);
      }
    },
  };
  return api;
}
