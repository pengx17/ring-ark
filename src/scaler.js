// how large the picture is drawn, chosen from how long frames take. A screen shows a frame only at its own beat (16.7 ms, 33.3 ms…), so a step that makes
// the work lighter may not show at all until the next beat is reached: the whole way down is tried, and only if even its end wins nothing is it all taken back
// (then it is not the pixels that are slow, or the browser itself holds the frames back).
// feed it the mean frame time of each stretch: it answers with the size to draw at and whether the contact shade and the mist stay
export const STEPS = [1, 0.85, 0.75, 0.67, 0.58];
// touch: what a phone's GPU is slow at is the land's shapes, not the pixels: a picture drawn much smaller was all blur and hardly faster (and each change of size
// rebuilds every buffer). One small step only, kept only if it wins a fifth
export function scaler(k0 = 1, touch = false) {
  const STEPS_ = touch ? [1, 0.85] : STEPS, WIN = touch ? 0.8 : 0.9; let q = STEPS_.reduce((m, v, k) => Math.abs(v - k0) < Math.abs(STEPS_[m] - k0) ? k : m, 0);
  const s = { k: STEPS_[q], ao: 1, mist: 1, hold: 0, skip: 0, from: null, stuck: -1e9, upAt: -1e9, failAt: -1e9, wait: 60 };
  s.feed = (ms, t) => { // returns true when something changed
    if (s.skip > 0) { s.skip--; return false; } // (the stretch in which the size changed itself is not judged)
    const set = () => { s.k = STEPS_[q]; s.hold = t; s.skip = 1; return true; };
    if (ms > 18.5) {
      if (t - s.upAt < 12) { s.failAt = t; s.wait = Math.min(960, s.wait * 2); s.upAt = -1e9; if (s.back) { s.back(); s.back = null; return set(); } } // (a step up that failed: back at once, and the next try waits twice as long)
      if (t < s.stuck) return false;
      if (!s.from) s.from = { q, ao: s.ao, mist: s.mist, ms };
      if (q < STEPS_.length - 1) { q = Math.min(STEPS_.length - 1, q + (ms > 30 ? 2 : 1)); return set(); }
      if (ms > 22 && s.ao && !touch) { s.ao = 0; return set(); }
      if (ms > 22 && s.mist && !touch) { s.mist = 0; return set(); }
      if (ms > s.from.ms * WIN) { q = s.from.q; s.ao = s.from.ao; s.mist = s.from.mist; s.from = null; s.stuck = t + 600; return set(); }
      s.from = null; s.stuck = t + 30; return false;
    }
    s.from = null;
    if (ms < 17.2 && t - s.hold > 15 && t - s.failAt > s.wait) {
      const was = { q, ao: s.ao, mist: s.mist };
      if (!s.mist) s.mist = 1; else if (!s.ao) s.ao = 1; else if (q > 0) q--; else return false;
      s.back = () => { q = was.q; s.ao = was.ao; s.mist = was.mist; }; s.upAt = t; return set();
    }
    return false;
  };
  return s;
}
