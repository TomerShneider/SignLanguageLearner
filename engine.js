// Turns camera frames into sign guesses.
// MediaPipe Holistic finds 543 body points per frame; signs.onnx scores a run of frames against 250 ASL signs.
const N = 543, LH = 468, POSE = 489, RH = 522;

// One frame in the layout the model was trained on: face, left hand, pose, right hand. Missing parts are NaN.
export function pack(r) {
  const f = new Float32Array(N * 3).fill(NaN);
  const put = (pts, at, n) => pts && pts.slice(0, n).forEach((p, i) => f.set([p.x, p.y, p.z], (at + i) * 3));
  put(r.faceLandmarks, 0, 468); put(r.leftHandLandmarks, LH, 21);
  put(r.poseLandmarks, POSE, 33); put(r.rightHandLandmarks, RH, 21);
  return f;
}

const hasHand = r => !!(r.leftHandLandmarks || r.rightHandLandmarks);

// Picks the best word out of `words` (the ones being taught) and says how sure it is.
// p: score against all 250 signs. share: score against the taught words only.
// Thresholds were tuned on 125 clips of our words and 40 clips of other words, from many signers.
export function decide(ranked, words, minP, minShare) {
  const known = ranked.filter(r => words.has(r.word)), sum = known.reduce((a, r) => a + r.p, 0) || 1;
  const top = known.map(r => ({ word: r.word, p: r.p, share: r.p / sum }));
  return { top, word: top[0].p >= minP && top[0].share >= minShare ? top[0].word : null };
}
export const RECORDED = [.05, .5], LIVE = [.2, .6];

export class Recognizer {
  constructor(session, labels, words) { this.s = session; this.labels = labels; this.words = words; this.rec = null; this.reset(); }
  reset() { this.buf = []; this.lastRun = 0; this.streak = ''; this.block = ''; this.blockT = 0; this.lastHand = 0; }

  async score(frames) {
    const x = new Float32Array(frames.length * N * 3);
    frames.forEach((f, i) => x.set(f, i * N * 3));
    const out = await this.s.run({ [this.s.inputNames[0]]: new ort.Tensor('float32', x, [frames.length, N, 3]) });
    const l = out[this.s.outputNames[0]].data, m = Math.max(...l), e = Array.from(l, v => Math.exp(v - m));
    const sum = e.reduce((a, b) => a + b, 0);
    return e.map((v, i) => ({ word: this.labels[i], p: v / sum })).sort((a, b) => b.p - a.p);
  }

  // Practice mode: collect everything between start() and stop(), then judge it once.
  start() { this.rec = { frames: [], hands: 0 }; }
  async stop() {
    const { frames, hands } = this.rec; this.rec = null;
    if (hands < 4) return { word: null, top: [], noHand: true, frames: frames.length };
    return { ...decide(await this.score(frames), this.words, ...RECORDED), frames: frames.length };
  }

  // Free mode: judge the last 3 seconds again and again. A word counts when two checks in a row agree.
  async live(r, t) {
    if (hasHand(r)) this.lastHand = t;
    if (t - this.lastHand > 500) { this.buf = []; this.streak = this.block = ''; return null; }
    this.buf.push({ t, f: pack(r) });
    while (t - this.buf[0].t > 3000) this.buf.shift();
    if (t - this.lastRun < 270 || this.buf.length < 8) return null;
    this.lastRun = t;
    const res = decide(await this.score(this.buf.map(b => b.f)), this.words, ...LIVE), hit = res.word && res.word === this.streak;
    this.streak = res.word || '';
    if (t - this.blockT > 2500) this.block = '';
    if (!hit || res.word === this.block) return { ...res, word: null };
    this.block = res.word; this.blockT = t; this.buf = []; this.streak = '';
    return res;
  }

  // Feed every camera frame here.
  async push(r, t) {
    if (this.rec) { this.rec.frames.push(pack(r)); if (hasHand(r)) this.rec.hands++; return null; }
    return this.live(r, t);
  }
}

// The model files are stored as base64 text in bin/, because the page's host does not serve their own file types to everyone.
const SIZES = {'signs': 15036920, 'graph': 2324, 'assets': 22503676, 'pose': 8587352};
async function getBinaries(onBytes) {
  const base = new URL('bin/', import.meta.url).href, total = Object.values(SIZES).reduce((a, b) => a + b, 0);
  let got = 0;
  const one = async name => {
    const res = await fetch(base + name + '.txt'); if (!res.ok) throw new Error(name + ' ' + res.status);
    const out = new Uint8Array(SIZES[name] / 4 * 3), rd = res.body.getReader(), dec = new TextDecoder(); let rest = '', at = 0;
    for (;;) {
      const { done, value } = await rd.read(); if (done) break;
      got += value.length; onBytes(Math.min(1, got / total));
      rest += dec.decode(value, { stream: true }); const n = rest.length - rest.length % 4;
      const bin = atob(rest.slice(0, n)); rest = rest.slice(n);
      for (let i = 0; i < bin.length; i++) out[at++] = bin.charCodeAt(i);
    }
    return out.slice(0, at);
  };
  const names = Object.keys(SIZES), all = await Promise.all(names.map(one));
  return Object.fromEntries(names.map((n, i) => [n, all[i]]));
}

// onStep('download', 0..1), then onStep('start')
export async function loadEngine(words, onStep) {
  const base = new URL('.', import.meta.url).href;
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = base + 'ort/';
  const [labels, bin] = await Promise.all([fetch(base + 'labels.json').then(r => r.json()), getBinaries(p => onStep('download', p))]);
  onStep('start');
  const session = await ort.InferenceSession.create(bin.signs, { executionProviders: ['wasm'] });
  const blob = b => URL.createObjectURL(new Blob([b]));
  const urls = { 'holistic.binarypb': blob(bin.graph), 'holistic_solution_packed_assets.data': blob(bin.assets), 'pose_landmark_full.tflite': blob(bin.pose) };
  const hol = new Holistic({ locateFile: f => urls[f] || base + 'mp/' + f });
  hol.setOptions({ modelComplexity: 1, smoothLandmarks: true, minDetectionConfidence: .5, minTrackingConfidence: .5 });
  let got; hol.onResults(r => { got = r; });
  await hol.initialize();
  return { rec: new Recognizer(session, labels, new Set(words)), hol, async track(canvas) { got = null; await hol.send({ image: canvas }); return got; } };
}
