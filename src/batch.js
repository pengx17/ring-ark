// Safari sets aside room of its own for every small write to the GPU, and three writes each changed number of each thing drawn by itself: some 1800 writes a
// frame, for which Safari's drawing process kept some 900 MB (an iPhone then put an end to it: the whole page went black). Here the small writes are gathered and
// sent as one, then copied to their places just before the work that needs them
export function batchWrites(device, bindingUtils) {
  // one write for each block of uniforms, from its first changed number to its last
  if (bindingUtils) { const f = bindingUtils.updateBinding.bind(bindingUtils); bindingUtils.updateBinding = b => { const r = b.updateRanges; if (r.length > 1) { let s = 1e9, e = 0; for (const q of r) { s = Math.min(s, q.start); e = Math.max(e, q.start + q.count); } r.length = 0; r.push({ start: s, count: e - s }); } f(b); }; }
  const q = device.queue, write = q.writeBuffer.bind(q), submit = q.submit.bind(q), CAP = 1 << 19, data = new Uint8Array(CAP), SMALL = 16384; let used = 0, list = [], stage = null;
  const flush = () => { if (!list.length) return null; stage ||= device.createBuffer({ label: 'small writes', size: CAP, usage: GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST }); write(stage, 0, data, 0, used); const e = device.createCommandEncoder(); for (const [b, o, s, n] of list) e.copyBufferToBuffer(stage, s, b, o, n); used = 0; list = []; return e.finish(); };
  q.writeBuffer = (buf, off, src, so, sn) => {
    const v = ArrayBuffer.isView(src), el = v ? (src.BYTES_PER_ELEMENT || 1) : 1, start = (v ? src.byteOffset : 0) + (so || 0) * el, n = sn != null ? sn * el : src.byteLength - (so || 0) * el;
    if (n > SMALL || n & 3 || off & 3) { const c = flush(); if (c) submit([c]); return write(buf, off, src, so, sn); }
    if (used + n > CAP) { const c = flush(); if (c) submit([c]); }
    data.set(new Uint8Array(v ? src.buffer : src, start, n), used); list.push([buf, off, used, n]); used += n;
  };
  q.submit = cmds => { const c = flush(); submit(c ? [c, ...cmds] : cmds); };
}
