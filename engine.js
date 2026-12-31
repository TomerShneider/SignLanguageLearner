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

// Reads one packed frame: x and y of point i.
const X = (f, i) => f[i * 3], Y = (f, i) => f[i * 3 + 1];
const shoulders = f => ({ y: (Y(f, 500) + Y(f, 501)) / 2, w: Math.abs(X(f, 500) - X(f, 501)) });
// Is this hand raised, rather than resting on the lap or the desk? Comparisons with NaN are false.
const raised = (f, hand) => { const s = shoulders(f); return Y(f, hand) < Math.min(.98, s.y + s.w * 1.15); };
const handUp = f => raised(f, LH) || raised(f, RH);
const median = a => { const b = [...a].sort((p, q) => p - q); return b[b.length >> 1]; };

// Share of the signing time in which both hands were raised.
export function twoHands(frames) {
  let both = 0, any = 0;
  for (const f of frames) { const l = raised(f, LH), r = raised(f, RH); both += l && r; any += l || r; }
  return any ? both / any : 0;
}
// Of the taught words only these may be signed with two hands. A two-handed HELP or BABY is thus never taken for one of the others.
const TWO_HANDED_OK = new Set(['happy', 'sad']);
// Signs outside the list that the model mixes up with a taught word, though the movement is the same for a learner.
const SAME_AS = { can: 'yes', sleepy: 'sleep', nap: 'sleep' };

export const DARK = 45;
const WAIT_MS = 3500, DOWN_MS = 600, MAX_MS = 3500;

// Picks the best word out of `words` (the ones being taught) and says how sure it is.
// p: score against all 250 signs. share: score against the taught words only.
// Thresholds were tuned on 125 clips of our words and 40 clips of other words, from many signers,
// also darkened, blurred, tilted, mirrored, zoomed and off-centre.
export function decide(ranked, words, minP, minShare, frames) {
  const two = twoHands(frames) > .6, score = new Map();
  for (const r of ranked) { const w = words.has(r.word) ? r.word : words.has(SAME_AS[r.word]) ? SAME_AS[r.word] : null; if (w) score.set(w, (score.get(w) || 0) + r.p); }
  const known = [...score].map(([word, p]) => ({ word, p })).sort((a, b) => b.p - a.p), sum = known.reduce((a, r) => a + r.p, 0) || 1;
  const top = known.map(r => ({ ...r, share: r.p / sum })), best = top[0], blocked = two && !TWO_HANDED_OK.has(best.word);
  return { top, two: blocked, word: !blocked && best.p >= minP && best.share >= minShare ? best.word : null };
}
// What correct signs look like, measured on the same clips: height of the palm below the nose (in shoulder widths, 10%-90%),
// and whether the four fingers are open (1), closed (0) or free (-).
const SHAPE = {
  hello: [-.25, .08, '1111'], thankyou: [.5, 1.2, '1111'], please: [.82, .97, '1111'], yes: [.35, .65, '0000'], no: [.31, .88, '--00'],
  mom: [.27, .49, '1111'], dad: [-.3, -.16, '1111'], bye: [.41, .71, '----'], drink: [.11, .37, '----'], water: [.39, .68, '111-'],
  hungry: [.76, 1.54, '----'], happy: [.66, 1.01, '1111'], sad: [.2, .6, '1111'], home: [.13, .35, '----'], sleep: [.13, .65, '----'],
};
const FINGERS = [[8, 6], [12, 10], [16, 14], [20, 18]], MARGIN = .25;

// Signs that travel. Among correct ones the hand always moved further than this, in shoulder widths, and a held hand stays below it.
const MOVES = new Set(['thankyou', 'please', 'hungry', 'happy', 'sad', 'sleep']), STILL = .17;
function travel(F, hand, w) {
  const mid = F.slice(Math.floor(F.length * .2), Math.max(Math.floor(F.length * .8), 3)); // leaves out raising and lowering the arm
  const spots = [[0, 5, 9, 13, 17], [8, 12], [4]].map(ids => mid.map(f => [X, Y].map((get, k) => ids.reduce((a, i) => a + get(f, hand + i), 0) / ids.length - get(f, POSE))));
  const range = a => { const b = [...a].sort((p, q) => p - q), at = q => b[Math.round((b.length - 1) * q)]; return at(.9) - at(.1); };
  return Math.max(...spots.map(t => Math.hypot(range(t.map(p => p[0])), range(t.map(p => p[1]))))) / w;
}

// The clearest thing to fix, or null: 'low', 'high', 'open', 'close', 'ring' (fold ring finger and pinky), 'still' (the hand has to move).
export function advise(frames, word) {
  const [lo, hi, fingers] = SHAPE[word] || []; if (!fingers) return null;
  const count = h => frames.filter(f => raised(f, h)).length, hand = count(RH) >= count(LH) ? RH : LH, F = frames.filter(f => raised(f, hand));
  if (F.length < 4) return null;
  // Turned sideways, the shoulders look narrow, so the face height sets a floor for the scale.
  const face = f => Math.hypot(X(f, 10) - X(f, 152), Y(f, 10) - Y(f, 152)) || 0;
  const w = median(F.map(f => Math.max(shoulders(f).w, 1.7 * face(f)))), y = median(F.map(f => ([0, 5, 9, 13, 17].reduce((a, i) => a + Y(f, hand + i), 0) / 5 - Y(f, POSE)) / w));
  if (y > hi + MARGIN) return 'low';
  if (y < lo - MARGIN) return 'high';
  const d = (f, a) => Math.hypot(X(f, hand + a) - X(f, hand), Y(f, hand + a) - Y(f, hand));
  const open = FINGERS.map(([tip, mid]) => F.filter(f => d(f, tip) > d(f, mid) * 1.12).length / F.length);
  const wrong = open.map((o, i) => fingers[i] === '1' ? o < .3 : fingers[i] === '0' ? o > .6 : false);
  if (fingers === '--00' && wrong[2] && wrong[3]) return 'ring';
  if (fingers !== '--00' && wrong.filter(Boolean).length >= 2) return fingers[0] === '1' ? 'open' : 'close';
  return MOVES.has(word) && travel(F, hand, w) < STILL ? 'still' : null;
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

  // Practice mode: one attempt. Waits for a hand to come up, records, and ends when the hands come down.
  // Resolves to the verdict, or to null if cancel() was called.
  record(onPhase) {
    return new Promise(done => { this.rec = { done, onPhase, all: [], t0: null, up: null, lastUp: 0, hands: 0 }; });
  }
  cancel() { const c = this.rec; this.rec = null; if (c) c.done(null); }

  async attempt(r, t) {
    const c = this.rec; if (c.t0 === null) c.t0 = t;
    c.all.push({ t, f: pack(r) });
    if (hasHand(r)) c.hands++;
    if (handUp(c.all.at(-1).f)) { if (c.up === null) { c.up = t; c.onPhase('sign'); } c.lastUp = t; }
    const over = c.up === null ? t - c.t0 > WAIT_MS : t - c.lastUp > DOWN_MS || t - c.up > MAX_MS;
    if (!over) return;
    this.rec = null;
    // Some signs start low, so with no raised hand the whole recording is judged as long as a hand was seen.
    const from = c.up === null ? c.t0 : c.up - 150, whole = c.all.map(b => b.f), frames = c.all.filter(b => b.t >= from).map(b => b.f);
    const info = { frames, all: whole, fps: Math.round((c.all.length - 1) / Math.max(1, t - c.t0) * 1000) };
    if (c.hands < 3 || frames.length < 3) return c.done({ word: null, top: [], why: 'hand', ...info });
    // Two looks, with and without the pause before the sign, averaged.
    const a = await this.score(frames), b = new Map((await this.score(whole)).map(r => [r.word, r.p]));
    const mean = a.map(r => ({ word: r.word, p: (r.p + b.get(r.word)) / 2 }));
    c.done({ ...decide(mean, this.words, ...RECORDED, frames), ...info });
  }

  // Free mode: judge the last 3 seconds again and again. A word counts when two checks in a row agree.
  async live(r, t) {
    if (hasHand(r)) this.lastHand = t;
    if (t - this.lastHand > 500) { this.buf = []; this.streak = this.block = ''; return null; }
    this.buf.push({ t, f: pack(r) });
    while (t - this.buf[0].t > 3000) this.buf.shift();
    if (t - this.lastRun < 270 || this.buf.length < 8) return null;
    this.lastRun = t;
    const fr = this.buf.map(b => b.f), res = decide(await this.score(fr), this.words, ...LIVE, fr), hit = res.word && res.word === this.streak;
    this.streak = res.word || '';
    if (t - this.blockT > 2500) this.block = '';
    if (!hit || res.word === this.block) return { ...res, word: null };
    this.block = res.word; this.blockT = t; this.buf = []; this.streak = '';
    return res;
  }

  // Feed every camera frame here.
  async push(r, t) {
    if (this.rec) { await this.attempt(r, t); return null; }
    return this.live(r, t);
  }
}

// Hands that Holistic lost: the wrist is raised, yet there are no finger points.
const SIDES = [['leftHandLandmarks', 15], ['rightHandLandmarks', 16]];
export function lostHands(r) {
  const p = r.poseLandmarks; if (!p) return [];
  const y = (p[11].y + p[12].y) / 2, w = Math.abs(p[11].x - p[12].x);
  return SIDES.filter(([key, wrist]) => !r[key] && p[wrist].y < Math.min(.98, y + w * 1.15));
}
// Puts each found hand on the nearest lost wrist, if it is close enough to belong to it.
export function fillHands(r, hands) {
  const p = r.poseLandmarks, w = Math.abs(p[11].x - p[12].x);
  for (const h of hands) {
    const d = k => Math.hypot(h[0].x - p[k].x, h[0].y - p[k].y), [key, wrist] = d(15) < d(16) ? SIDES[0] : SIDES[1];
    if (!r[key] && d(wrist) < w * .45) r[key] = h;
  }
}

// The model files are stored as base64 text in bin/, because the page's host does not serve their own file types to everyone.
const SIZES = {'signs': 15036920, 'graph': 2324, 'assets': 22503676, 'pose': 8587352, 'handsgraph': 736, 'handsassets': 5768976};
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
  // Second opinion for frames where Holistic sees a raised wrist but no hand. Its hand model is the one inside Holistic's own data.
  const handUrls = { 'hands.binarypb': blob(bin.handsgraph), 'hands_solution_packed_assets.data': blob(bin.handsassets), 'hand_landmark_full.tflite': blob(bin.assets.subarray(3986256, 9464944)) };
  const finder = new Hands({ locateFile: f => handUrls[f] || base + 'mp/' + f });
  finder.setOptions({ maxNumHands: 2, modelComplexity: 1, minDetectionConfidence: .4, minTrackingConfidence: .4 });
  let found; finder.onResults(r => { found = r.multiHandLandmarks || []; });
  await finder.initialize();
  await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', new Float32Array(20 * N * 3).fill(NaN), [20, N, 3]) }); // the first run is slow
  const tiny = document.createElement('canvas'), fix = document.createElement('canvas'); tiny.width = tiny.height = 16;
  const tg = tiny.getContext('2d', { willReadFrequently: true }), fg = fix.getContext('2d');
  let light = 128, n = 0;
  return {
    rec: new Recognizer(session, labels, new Set(words)), hol,
    get light() { return light; },
    async track(canvas) {
      if (n++ % 10 === 0) {
        tg.drawImage(canvas, 0, 0, 16, 16); const px = tg.getImageData(0, 0, 16, 16).data;
        let sum = 0; for (let i = 0; i < px.length; i += 4) sum += px[i] + px[i + 1] + px[i + 2]; light = sum / 768;
      }
      // In a dark room the tracker loses the hand. Brightening alone makes it worse, because it lifts the noise too; with a slight blur it helps.
      let img = canvas;
      if (light < DARK && 'filter' in fg) {
        fix.width = canvas.width; fix.height = canvas.height;
        fg.filter = `brightness(${Math.min(5, 115 / Math.max(1, light))}) blur(1.1px)`; fg.drawImage(canvas, 0, 0); img = fix;
      }
      got = null; await hol.send({ image: img });
      if (got && lostHands(got).length) { found = []; await finder.send({ image: img }); fillHands(got, found); }
      return got;
    },
  };
}
