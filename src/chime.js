// the sounds of the drawing, a fire that is lit, burns and goes out (audio/v6raw), and of the hub's door, heavy old bronze (audio/v8raw); all from ElevenLabs, cut in audio/n
import bell from '../audio/n/v8/bell.mp3';
import bolt from '../audio/n/v8/bolt.mp3';
import gate from '../audio/n/v8/gate.mp3';
import burn from '../audio/n/v6/burn.mp3';
import ignite from '../audio/n/v6/ignite.mp3';
import out from '../audio/n/v6/out.mp3';
import flare from '../audio/n/v6/flare.mp3';
import boomS from '../audio/n/v9/boom.mp3';
const FILES = { bell, bolt, gate, burn, ignite, out, flare, boom: boomS };
export function chime(ctx, out) { // (out: where it is heard, with the rest of the sound)
  let ac = ctx || null, bus = null; const raw = {}, buf = {};
  const got = Promise.all(Object.entries(FILES).map(([k, u]) => fetch(u).then(r => r.arrayBuffer()).then(b => { raw[k] = b; }).catch(() => {})));
  const ready = () => { if (!ac) try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return false; }
    if (!bus) { bus = ac.createGain(); bus.gain.value = 0.55; const lim = ac.createDynamicsCompressor(); lim.threshold.value = -9; bus.connect(lim).connect(out || ac.destination);
      const n = ac.sampleRate * 1.3 | 0, ir = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-6 * i / n) * Math.min(1, i / 900) * 0.5; }
      const cv = ac.createConvolver(), wet = ac.createGain(), hp = ac.createBiquadFilter(); cv.buffer = ir; wet.gain.value = 0.14; hp.type = 'highpass'; hp.frequency.value = 900; bus.connect(hp).connect(cv).connect(wet).connect(lim); }
    for (const k in raw) { const b = raw[k]; delete raw[k]; buf[k] = null; ac.decodeAudioData(b).then(d => { buf[k] = d; }).catch(() => {}); } return true; };
  const play = (k, at, v, r = 1, pan = 0) => { if (!buf[k]) return; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf[k]; s.playbackRate.value = r; g.gain.value = v; let o = s.connect(g); if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; o = o.connect(p); } o.connect(bus); s.start(at); };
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
    stop: on(t => play('bolt', t, 0.16, 1.5)),
    done: on(t => play('bell', t + 0.25, 0.85, 0.82)), // (one low bronze bell as the fire flares)
    // the figure in the land, drawn: the fire bursts. The flare as it is and an octave down, and a low thump of noise under them; then the embers die away
    boom: on(t => { kill(0.04, 0, t); play('boom', t, 1.0); play('flare', t + 0.03, 0.35); // (the burst: a sound of its own, ElevenLabs)
      if (buf.burn) { const e = ac.createBufferSource(), eg = ac.createGain(), ef = ac.createBiquadFilter(); e.buffer = looped ||= seamless(buf.burn); e.loop = true; ef.type = 'lowpass'; ef.frequency.value = 2400; eg.gain.setValueAtTime(0, t); eg.gain.linearRampToValueAtTime(0.7, t + 0.4); eg.gain.setTargetAtTime(0, t + 0.9, 1.1); e.connect(ef).connect(eg).connect(bus); e.start(t, Math.random() * 4); e.stop(t + 7); } }),
    // the world turning red: one low breath of air
    bloom: on(t => { play('flare', t, 0.32, 0.45); }),
    lock: on(t => play('bolt', t, 1.0)),
    door: on(t => { play('gate', t, 1.0); play('bolt', t + 2.35, 0.35, 0.8); }),
  };
}
