// Draws the demo: a person seen from the front, moving like a real signer who was recorded.
// A frame is 67 points: 25 of the body, 21 of the left hand, 21 of the right hand. A missing point is null.
const LEFT = 25, RIGHT = 46;
const INK = '#1d1830', SKIN = '#ffd02e', SHADE = '#f2b705', PALM = '#ff9dbd', BACK = '#d81e5b', SHIRT = '#4b4470';
const FINGERS = [[17, 18, 19, 20], [13, 14, 15, 16], [9, 10, 11, 12], [5, 6, 7, 8]], THUMB = [1, 2, 3, 4], PALM_EDGE = [0, 1, 5, 9, 13, 17];
// These are signed as a repeated movement, while the recording holds a single one.
const TWICE = new Set(['yes', 'water']);
const RAISE = 5; // how many frames it takes the hand to come up, and to go down again

const ease = t => t * t * (3 - 2 * t);
const mix = (p, q, t) => p && q ? [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t] : p || q;
const spline = (a, b, c, d, t) => {
  if (!b || !c) return b || c;
  a = a || b; d = d || c;
  return [0, 1].map(k => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t));
};
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);

// The pose at a moment between two recorded frames, on a smooth curve through them.
function between(F, pos) {
  const n = F.length, i = Math.max(0, Math.min(n - 1, Math.floor(pos))), at = k => F[Math.max(0, Math.min(n - 1, k))], t = Math.min(1, Math.max(0, pos - i));
  return at(i).map((_, p) => spline(at(i - 1)[p], at(i)[p], at(i + 1)[p], at(i + 2)[p], t));
}

// The same pose with the signing arm lowered: up = 1 is the pose itself, up = 0 is the arm hanging down.
function lowered(f, up) {
  if (up >= 1 || !f[RIGHT]) return f;
  const g = f.slice(), S = f[12], w = dist(f[11], f[12]), side = Math.sign(f[12][0] - f[11][0]), wrist = f[RIGHT];
  const rest = [S[0] + side * w * .22, S[1] + w * 1.55], W = mix(rest, wrist, up);
  const dir = Math.atan2(f[RIGHT + 9][1] - wrist[1], f[RIGHT + 9][0] - wrist[0]);
  let turn = Math.PI / 2 - dir; turn = Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - up);
  const c = Math.cos(turn), s = Math.sin(turn);
  for (let i = 0; i < 21; i++) { const p = f[RIGHT + i]; if (p) { const x = p[0] - wrist[0], y = p[1] - wrist[1]; g[RIGHT + i] = [W[0] + x * c - y * s, W[1] + x * s + y * c]; } }
  g[14] = mix([S[0] + side * w * .2, S[1] + w * .8], f[14], up); g[16] = W;
  return g;
}

// One full showing: the arm comes up, signs, and goes down. Returns the pose for a time in seconds.
export function poseAt(F, word, seconds, fps) {
  const n = F.length, times = TWICE.has(word) ? 2 : 1, link = 2, sign = (n - 1) * times + link * (times - 1), hold = fps * .35, rest = fps * .5;
  let t = (Math.max(0, seconds) * fps) % (RAISE + sign + hold + RAISE + rest);
  if (t < RAISE) return lowered(F[0], ease(t / RAISE));
  t -= RAISE;
  if (t < sign) {
    const lap = n - 1 + link, u = t % lap;
    return u <= n - 1 ? between(F, u) : F[n - 1].map((p, i) => mix(p, F[0][i], ease((u - n + 1) / link)));
  }
  t -= sign;
  if (t < hold) return F[n - 1];
  return lowered(F[n - 1], 1 - ease(Math.min(1, (t - hold) / RAISE)));
}

// What stays the same through a recording: how big the head is next to the shoulders, and which side of the hand faces us.
// The side is decided once per sign, because a hand seen edge-on would otherwise flicker between the two.
const known = new WeakMap();
export function traits(F) {
  if (known.has(F)) return known.get(F);
  const heads = F.map(f => ((f[9][1] + f[10][1]) - (f[2][1] + f[5][1])) / 2 / dist(f[11], f[12]) * 4.57).sort((a, b) => a - b);
  let side = 0;
  for (const f of F) if (f[RIGHT]) { const [w, a, b] = [0, 5, 17].map(i => f[RIGHT + i]); side += (a[0] - w[0]) * (b[1] - w[1]) - (a[1] - w[1]) * (b[0] - w[0]); }
  const t = { head: Math.max(1, Math.min(1.25, heads[heads.length >> 1])), palm: side < 0 };
  known.set(F, t); return t;
}

export function draw(d, W, H, f, { head, palm }) {
  d.clearRect(0, 0, W, H);
  if (!f[11] || !f[12] || !f[0]) return;
  const cx = (f[11][0] + f[12][0]) / 2, w = dist(f[11], f[12]), S = Math.min(H / 2.7, W / 2.3), top = S * .82, K = S * head;
  // Mirrored, so the learner copies it as in a mirror. The nose sits at a fixed height; one unit is a shoulder width.
  const P = p => [W / 2 - (p[0] - cx) / w * S, top + (p[1] - f[0][1]) / w * S];
  d.lineCap = d.lineJoin = 'round';
  const path = pts => { d.beginPath(); pts.forEach((p, i) => i ? d.lineTo(...p) : d.moveTo(...p)); };
  const tube = (pts, width, color, edge = 3) => { path(pts); d.lineWidth = width + edge * 2; d.strokeStyle = INK; d.stroke(); d.lineWidth = width; d.strokeStyle = color; d.stroke(); };
  const nose = P(f[0]), L = P(f[11]), R = P(f[12]);

  // neck and shirt
  const collar = [(L[0] + R[0]) / 2, (L[1] + R[1]) / 2 - S * .09], in1 = (R[0] - L[0]) * .1;
  tube([[nose[0], nose[1] + K * .2], collar], S * .2, SHADE);
  d.beginPath(); d.moveTo(...L); d.quadraticCurveTo(L[0] + in1 * 1.5, L[1] - S * .03, collar[0] - S * .14, collar[1]); d.quadraticCurveTo(collar[0], collar[1] + S * .12, collar[0] + S * .14, collar[1]);
  d.quadraticCurveTo(R[0] - in1 * 1.5, R[1] - S * .03, ...R); d.lineTo(R[0] - in1, H + 20); d.lineTo(L[0] + in1, H + 20); d.closePath();
  d.lineWidth = S * .1 + 6; d.strokeStyle = INK; d.stroke(); d.lineWidth = S * .1; d.strokeStyle = d.fillStyle = SHIRT; d.fill(); d.stroke();

  // the resting arm, then the head, then the signing arm in front
  const arm = (s, e, h) => { if (!f[s] || !f[e] || !h) return; tube([P(f[s]), P(f[e]), P(h)], S * .13, SHIRT, 2.5); };
  arm(11, 13, f[LEFT] || f[15]);
  const [x, y] = nose, eyes = [f[2], f[5]].filter(Boolean).map(P), mouth = [f[9], f[10]].filter(Boolean).map(P);
  d.fillStyle = SKIN; d.strokeStyle = INK; d.lineWidth = 3;
  for (const s of [-1, 1]) { d.beginPath(); d.ellipse(x + s * K * .215, y - K * .03, K * .04, K * .065, 0, 0, 7); d.fill(); d.stroke(); }
  d.beginPath(); d.ellipse(x, y - K * .015, K * .215, K * .3, 0, 0, 7); d.fill(); d.stroke();
  d.fillStyle = INK; d.beginPath(); d.ellipse(x, y - K * .015, K * .222, K * .307, 0, Math.PI * 1.08, Math.PI * 1.92); d.quadraticCurveTo(x, y - K * .27, x - K * .215, y - K * .09); d.fill();
  for (const e of eyes) { d.beginPath(); d.arc(...e, K * .02, 0, 7); d.fill(); }
  d.lineWidth = 2.5; path([[x, y - K * .03], [x - K * .02, y + K * .02], [x + K * .01, y + K * .025]]); d.stroke();
  if (mouth.length === 2) { const m = [(mouth[0][0] + mouth[1][0]) / 2, (mouth[0][1] + mouth[1][1]) / 2]; d.beginPath(); d.moveTo(...mouth[0]); d.quadraticCurveTo(m[0], m[1] + K * .025, ...mouth[1]); d.stroke(); }
  arm(12, 14, f[RIGHT] || f[16]);
  for (const at of [LEFT, RIGHT]) if (f[at]) hand(f.slice(at, at + 21));

  function hand(h) {
    if (h.some(p => !p)) return;
    const q = h.map(P), color = palm ? PALM : BACK, th = S * .062;
    const middle = () => { path(PALM_EDGE.map(i => q[i])); d.closePath(); d.lineWidth = S * .05 + 6; d.strokeStyle = INK; d.stroke(); d.lineWidth = S * .05; d.strokeStyle = d.fillStyle = color; d.fill(); d.stroke(); };
    const finger = c => { tube(c.map(i => q[i]), th, color); if (!palm && dist(q[c[3]], q[0]) > dist(q[c[1]], q[0])) { d.fillStyle = '#ffe1ea'; d.beginPath(); d.arc(...q[c[3]], th * .3, 0, 7); d.fill(); } };
    const root = i => { d.lineWidth = th; d.strokeStyle = color; const c = [(q[0][0] + q[9][0]) / 2, (q[0][1] + q[9][1]) / 2]; path([q[i], mix(q[i], c, .3)]); d.stroke(); };
    // Seen from the palm, curled fingers and the thumb lie in front of the palm. Seen from the back, they are hidden behind it.
    if (palm) { middle(); FINGERS.forEach(c => { finger(c); root(c[0]); }); finger(THUMB); root(1); }
    else { finger(THUMB); FINGERS.forEach(finger); middle(); }
  }
}
