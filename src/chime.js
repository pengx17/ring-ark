// the sounds of the drawing, a fire that is lit, burns and goes out (audio/v6raw), and of the hub's door, struck jade and bronze (audio/v5raw); all from ElevenLabs, cut in audio/n
import press from '../audio/n/v5/press.mp3';
import jade from '../audio/n/v5/jade.mp3';
import done from '../audio/n/v5/done.mp3';
import air from '../audio/n/v5/air.mp3';
import ratchet from '../audio/n/v5/ratchet.mp3';
import burn from '../audio/n/v6/burn.mp3';
import ignite from '../audio/n/v6/ignite.mp3';
import out from '../audio/n/v6/out.mp3';
import flare from '../audio/n/v6/flare.mp3';
const FILES = { press, jade, done, air, ratchet, burn, ignite, out, flare }, MAJ = [0, 2, 4, 5, 7, 9, 11], rate = k => 0.4 * 2 ** ((MAJ[((k % 7) + 7) % 7] + 12 * Math.floor(k / 7)) / 12); // (the jade's own note is high: 0.4 of it is the lowest used)
export function chime(ctx) {
  let ac = ctx || null, bus = null; const raw = {}, buf = {};
  const got = Promise.all(Object.entries(FILES).map(([k, u]) => fetch(u).then(r => r.arrayBuffer()).then(b => { raw[k] = b; }).catch(() => {})));
  const ready = () => { if (!ac) try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return false; }
    if (!bus) { bus = ac.createGain(); bus.gain.value = 0.8; const lim = ac.createDynamicsCompressor(); lim.threshold.value = -9; bus.connect(lim).connect(ac.destination);
      const n = ac.sampleRate * 1.3 | 0, ir = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-6 * i / n) * Math.min(1, i / 900) * 0.5; }
      const cv = ac.createConvolver(), wet = ac.createGain(), hp = ac.createBiquadFilter(); cv.buffer = ir; wet.gain.value = 0.14; hp.type = 'highpass'; hp.frequency.value = 900; bus.connect(hp).connect(cv).connect(wet).connect(lim); }
    for (const k in raw) { const b = raw[k]; delete raw[k]; buf[k] = null; ac.decodeAudioData(b).then(d => { buf[k] = d; }).catch(() => {}); } return true; };
  const play = (k, at, v, r = 1, pan = 0) => { if (!buf[k]) return; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf[k]; s.playbackRate.value = r; g.gain.value = v; let o = s.connect(g); if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; o = o.connect(p); } o.connect(bus); s.start(at); };
  const thud = (at, v) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(150, at); o.frequency.exponentialRampToValueAtTime(52, at + 0.16); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + 0.004); g.gain.exponentialRampToValueAtTime(1e-4, at + 0.4); o.connect(g).connect(bus); o.start(at); o.stop(at + 0.45); };
  let fl = null, looped = null; const kill = (tc, after = 0, now = ac?.currentTime) => { if (!fl) return; const f = fl, t = now + after; fl = null; f.g.gain.setTargetAtTime(0, t, tc); f.s.stop(t + tc * 6); };
  const seamless = b => { const x = Math.floor(0.3 * b.sampleRate), a = Math.floor(0.06 * b.sampleRate), n = b.length - 2 * a - x, o = ac.createBuffer(b.numberOfChannels, n, b.sampleRate); for (let c = 0; c < b.numberOfChannels; c++) { const s = b.getChannelData(c), d = o.getChannelData(c); for (let i = 0; i < n; i++) { const q = i / x; d[i] = i < x ? s[a + i] * Math.sqrt(q) + s[a + n + i] * Math.sqrt(1 - q) : s[a + i]; } } return o; }; // (its end faded over its beginning, so the round is not heard)
  const on = f => t => { if (ready()) f(t ?? ac.currentTime + 0.005); };
  return {
    loaded: () => got.then(() => { ready(); return new Promise(r => { const w = () => Object.keys(FILES).every(k => buf[k]) ? r() : setTimeout(w, 20); w(); }); }),
    wake() { if (ready()) ac.resume?.(); },
    // lit with a whoosh, it burns as long as it is held, higher and louder the further it has come; let go, it goes out; closed, it flares up and dies away
    light: on(t => { kill(0.05, 0, t); play('ignite', t, 0.65); if (!buf.burn) return; fl = { s: ac.createBufferSource(), g: ac.createGain(), f: ac.createBiquadFilter() }; fl.s.buffer = looped ||= seamless(buf.burn); fl.s.loop = true; fl.f.type = 'lowpass'; fl.f.frequency.value = 1800; fl.g.gain.setValueAtTime(0, t); fl.g.gain.linearRampToValueAtTime(1.0, t + 0.3); fl.s.connect(fl.f).connect(fl.g).connect(bus); fl.s.start(t, Math.random() * 4); }),
    burn(v, at) { if (!fl) return; const t = at ?? ac.currentTime; fl.g.gain.setTargetAtTime(1.0 + 1.1 * v, t, 0.15); fl.f.frequency.setTargetAtTime(1800 + 9000 * v, t, 0.2); fl.s.playbackRate.setTargetAtTime(0.94 + 0.22 * v, t, 0.2); },
    out: on(t => { kill(0.12, 0, t); play('out', t, 0.45); }),
    flare: on(t => { if (fl) { fl.g.gain.setTargetAtTime(2.0, t, 0.06); fl.f.frequency.setTargetAtTime(14000, t, 0.05); } kill(1.0, 0.35, t); play('flare', t, 0.6); }),
    stop: on(t => play('press', t, 0.18, 0.6)),
    done: on(t => play('done', t + 0.12, 0.4)),
    lock: on(t => { play('ratchet', t, 0.8); thud(t + 0.36, 0.55); play('press', t + 0.36, 0.6, 0.5); play('jade', t + 0.38, 0.35, rate(4)); }),
    door: on(t => { play('air', t, 0.5); for (let i = 0; i < 8; i++) { play('press', t + 0.12 + i * 0.13, 0.3, 0.8 + i * 0.08, Math.sin(i * 0.785) * 0.4); play('jade', t + 0.13 + i * 0.13, 0.16, rate(i), Math.sin(i * 0.785) * 0.4); } play('jade', t + 1.3, 0.4, rate(7)); play('jade', t + 1.33, 0.28, rate(11)); }),
  };
}
