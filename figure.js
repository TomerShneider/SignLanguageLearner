// Draws the demo: a person seen from the front, moving like a real signer who was recorded.
//
// A recording is a list of frames. A frame is a list of [x, y] points: 25 of the body, then 21 of the right hand.
// The numbers follow MediaPipe: https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker
const NOSE = 0, EYES = [2, 5], MOUTH = [9, 10];
const LEFT_SHOULDER = 11, RIGHT_SHOULDER = 12, LEFT_ELBOW = 13, RIGHT_ELBOW = 14, LEFT_WRIST = 15;
const HAND = 25; // the hand's first point, which is the wrist

// Points within the hand.
const INDEX_BASE = 5, MIDDLE_BASE = 9, PINKY_BASE = 17;
const PALM = [0, 1, 5, 9, 13, 17];
const THUMB = [1, 2, 3, 4];
const FINGERS = [[17, 18, 19, 20], [13, 14, 15, 16], [9, 10, 11, 12], [5, 6, 7, 8]]; // pinky first, index on top

const INK = '#1d1830';
const SKIN = '#ffd02e';
const NECK = '#f2b705';
const SHIRT = '#4b4470';
const PALM_COLOUR = '#ff9dbd'; // these two are explained under the demo
const BACK_COLOUR = '#d81e5b';
const NAIL = '#ffe1ea';

const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const between = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const middle = (a, b) => between(a, b, 0.5);
const ease = t => t * t * (3 - 2 * t); // starts and ends gently

// ---------- Movement ----------

const RAISE = 5; // how many frames the arm takes to come up, and to go down again
const LINK = 2; // and to get back to the start when the sign is repeated

// The pose after a number of seconds. The demo loops: the arm comes up, signs, holds, goes down and rests.
export function poseAt(frames, seconds, fps, repeat = false) {
  const first = frames[0], last = frames.at(-1);
  const once = frames.length - 1;
  const signing = repeat ? once + LINK + once : once;
  const hold = fps * 0.35;
  const rest = fps * 0.5;

  let t = Math.max(0, seconds * fps) % (RAISE + signing + hold + RAISE + rest);
  if (t < RAISE) return lowerArm(first, 1 - ease(t / RAISE));
  t -= RAISE;
  if (t < signing) {
    const u = t % (once + LINK);
    if (u <= once) return smoothFrame(frames, u);
    return last.map((point, i) => between(point, first[i], ease((u - once) / LINK)));
  }
  t -= signing;
  if (t < hold) return last;
  return lowerArm(last, ease(Math.min(1, (t - hold) / RAISE)));
}

// The pose at a moment between recorded frames, on a smooth curve through them (a Catmull-Rom spline).
function smoothFrame(frames, position) {
  const i = Math.floor(position), t = position - i;
  const frameAt = k => frames[Math.max(0, Math.min(frames.length - 1, k))];
  const [before, from, to, after] = [frameAt(i - 1), frameAt(i), frameAt(i + 1), frameAt(i + 2)];
  const curve = (a, b, c, d) => 0.5 * (
    2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3
  );
  return from.map((_, p) => [0, 1].map(axis => curve(before[p][axis], from[p][axis], to[p][axis], after[p][axis])));
}

// The same pose with the signing arm lowered: 0 leaves it as it is, 1 lets it hang down.
function lowerArm(pose, amount) {
  const shoulder = pose[RIGHT_SHOULDER], wrist = pose[HAND];
  const width = distance(pose[LEFT_SHOULDER], shoulder);
  const outward = Math.sign(shoulder[0] - pose[LEFT_SHOULDER][0]);
  const hanging = (out, down) => [shoulder[0] + outward * width * out, shoulder[1] + width * down];

  const lowered = [...pose];
  lowered[RIGHT_ELBOW] = between(pose[RIGHT_ELBOW], hanging(0.2, 0.8), amount);
  const newWrist = between(wrist, hanging(0.22, 1.55), amount);

  // Turn the hand around the wrist, the shorter way, until the fingers point down.
  const knuckle = pose[HAND + MIDDLE_BASE];
  const toDown = Math.PI / 2 - Math.atan2(knuckle[1] - wrist[1], knuckle[0] - wrist[0]);
  const turn = Math.atan2(Math.sin(toDown), Math.cos(toDown)) * amount;
  for (let i = HAND; i < pose.length; i++) {
    const dx = pose[i][0] - wrist[0], dy = pose[i][1] - wrist[1];
    lowered[i] = [
      newWrist[0] + dx * Math.cos(turn) - dy * Math.sin(turn),
      newWrist[1] + dx * Math.sin(turn) + dy * Math.cos(turn),
    ];
  }
  return lowered;
}

// ---------- Drawing ----------

// What stays the same through a recording.
// headSize       compared with an average person of the same shoulder width
// palmFacesUs    decided once per sign, because a hand seen from its edge would flicker between the two colours
export function describe(frames) {
  const faceHeights = frames.map(f => {
    const face = middle(f[MOUTH[0]], f[MOUTH[1]])[1] - middle(f[EYES[0]], f[EYES[1]])[1];
    return face / distance(f[LEFT_SHOULDER], f[RIGHT_SHOULDER]);
  }).sort((a, b) => a - b);
  const headSize = faceHeights[faceHeights.length >> 1] * 4.57;

  // The sign of this cross product tells on which side of the index finger the pinky is.
  const side = frames.reduce((sum, f) => {
    const [wrist, index, pinky] = [f[HAND], f[HAND + INDEX_BASE], f[HAND + PINKY_BASE]];
    return sum + (index[0] - wrist[0]) * (pinky[1] - wrist[1]) - (index[1] - wrist[1]) * (pinky[0] - wrist[0]);
  }, 0);

  return { headSize: Math.max(1, Math.min(1.25, headSize)), palmFacesUs: side < 0 };
}

export function draw(ctx, width, height, pose, { headSize, palmFacesUs }) {
  // Everything is measured in shoulder widths. The nose stays at a fixed height.
  const unit = Math.min(height / 2.7, width / 2.3);
  const centre = middle(pose[LEFT_SHOULDER], pose[RIGHT_SHOULDER])[0];
  const shoulders = distance(pose[LEFT_SHOULDER], pose[RIGHT_SHOULDER]);
  const points = pose.map(([x, y]) => [
    width / 2 - (x - centre) / shoulders * unit, // mirrored, so the learner copies it as in a mirror
    unit * 0.82 + (y - pose[NOSE][1]) / shoulders * unit,
  ]);

  ctx.clearRect(0, 0, width, height);
  ctx.lineCap = ctx.lineJoin = 'round';
  drawBody(ctx, points, unit, unit * headSize, height);
  drawArm(ctx, [points[LEFT_SHOULDER], points[LEFT_ELBOW], points[LEFT_WRIST]], unit);
  drawHead(ctx, points, unit * headSize);
  drawArm(ctx, [points[RIGHT_SHOULDER], points[RIGHT_ELBOW], points[HAND]], unit);
  drawHand(ctx, points.slice(HAND), unit, palmFacesUs);
}

function drawBody(ctx, points, unit, head, bottom) {
  const nose = points[NOSE], left = points[LEFT_SHOULDER], right = points[RIGHT_SHOULDER];
  const [x, shoulderY] = middle(left, right);
  const collarY = shoulderY - unit * 0.09;
  drawTube(ctx, [[nose[0], nose[1] + head * 0.2], [x, collarY]], unit * 0.2, NECK);

  const slope = (right[0] - left[0]) * 0.15, waist = (right[0] - left[0]) * 0.1, collar = unit * 0.14;
  ctx.beginPath();
  ctx.moveTo(...left);
  ctx.quadraticCurveTo(left[0] + slope, left[1] - unit * 0.03, x - collar, collarY);
  ctx.quadraticCurveTo(x, collarY + unit * 0.12, x + collar, collarY);
  ctx.quadraticCurveTo(right[0] - slope, right[1] - unit * 0.03, ...right);
  ctx.lineTo(right[0] - waist, bottom + 20);
  ctx.lineTo(left[0] + waist, bottom + 20);
  ctx.closePath();
  fillWithOutline(ctx, unit * 0.1, SHIRT);
}

function drawArm(ctx, joints, unit) {
  drawTube(ctx, joints, unit * 0.13, SHIRT, 2.5);
}

function drawHead(ctx, points, size) {
  const [x, y] = points[NOSE];
  ctx.fillStyle = SKIN;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  const shape = (...ellipse) => {
    ctx.beginPath();
    ctx.ellipse(...ellipse, 0, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
  };
  shape(x - size * 0.215, y - size * 0.03, size * 0.04, size * 0.065); // ears
  shape(x + size * 0.215, y - size * 0.03, size * 0.04, size * 0.065);
  shape(x, y - size * 0.015, size * 0.215, size * 0.3);

  ctx.fillStyle = INK;
  ctx.beginPath(); // hair
  ctx.ellipse(x, y - size * 0.015, size * 0.222, size * 0.307, 0, Math.PI * 1.08, Math.PI * 1.92);
  ctx.quadraticCurveTo(x, y - size * 0.27, x - size * 0.215, y - size * 0.09);
  ctx.fill();
  for (const eye of EYES) drawDot(ctx, points[eye], size * 0.02, INK);

  ctx.lineWidth = 2.5;
  tracePath(ctx, [[x, y - size * 0.03], [x - size * 0.02, y + size * 0.02], [x + size * 0.01, y + size * 0.025]]); // nose
  ctx.stroke();
  const [from, to] = MOUTH.map(i => points[i]);
  const [mouthX, mouthY] = middle(from, to);
  ctx.beginPath();
  ctx.moveTo(...from);
  ctx.quadraticCurveTo(mouthX, mouthY + size * 0.025, ...to);
  ctx.stroke();
}

function drawHand(ctx, hand, unit, palmFacesUs) {
  const colour = palmFacesUs ? PALM_COLOUR : BACK_COLOUR;
  const thickness = unit * 0.062;

  const drawPalm = () => {
    tracePath(ctx, PALM.map(i => hand[i]));
    ctx.closePath();
    fillWithOutline(ctx, unit * 0.05, colour);
  };
  const drawFinger = finger => drawTube(ctx, finger.map(i => hand[i]), thickness, colour);

  if (palmFacesUs) {
    // Curled fingers and the thumb lie in front of the palm.
    drawPalm();
    for (const finger of [...FINGERS, THUMB]) {
      drawFinger(finger);
      // Cover the outline where the finger grows out of the palm.
      const base = hand[finger[0]], palmCentre = middle(hand[0], hand[MIDDLE_BASE]);
      tracePath(ctx, [base, between(base, palmCentre, 0.3)]);
      ctx.lineWidth = thickness;
      ctx.strokeStyle = colour;
      ctx.stroke();
    }
  } else {
    // From the back, the palm hides them. Nails are seen only on fingers that are not curled.
    for (const finger of [THUMB, ...FINGERS]) {
      drawFinger(finger);
      const [, joint, , tip] = finger.map(i => hand[i]);
      if (distance(tip, hand[0]) > distance(joint, hand[0])) drawDot(ctx, tip, thickness * 0.3, NAIL);
    }
    drawPalm();
  }
}

// ---------- Shapes ----------

function tracePath(ctx, points) {
  ctx.beginPath();
  for (const point of points) ctx.lineTo(...point);
}

// A thick line with rounded ends and an outline.
function drawTube(ctx, points, thickness, colour, outline = 3) {
  tracePath(ctx, points);
  ctx.lineWidth = thickness + outline * 2;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.lineWidth = thickness;
  ctx.strokeStyle = colour;
  ctx.stroke();
}

// Fills the current path, with corners rounded by `roundness` and an outline.
function fillWithOutline(ctx, roundness, colour) {
  ctx.lineWidth = roundness + 6;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.lineWidth = roundness;
  ctx.strokeStyle = ctx.fillStyle = colour;
  ctx.fill();
  ctx.stroke();
}

function drawDot(ctx, point, radius, colour) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.arc(...point, radius, 0, 2 * Math.PI);
  ctx.fill();
}
