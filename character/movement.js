// How the character moves: like a real signer who was recorded.
//
// A recording is a list of frames. A frame is a list of [x, y] points: 25 of the body, then 21 of the right hand.
// The numbers follow MediaPipe: https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker
import { between, distance, middle } from './shapes.js';

export const NOSE = 0, EYES = [2, 5], MOUTH = [9, 10];
export const LEFT_SHOULDER = 11, RIGHT_SHOULDER = 12, LEFT_ELBOW = 13, RIGHT_ELBOW = 14, LEFT_WRIST = 15;
export const HAND = 25; // the hand's first point, which is the wrist

// Points within the hand.
const INDEX_BASE = 5, MIDDLE_BASE = 9, PINKY_BASE = 17;
const FINGERTIPS = [4, 8, 12, 16, 20];

const ease = t => t * t * (3 - 2 * t); // starts and ends gently

// Every frame the same size and in the same place: the middle of the shoulders is at x = 0 and the nose at y = 0, and the
// shoulders are 1 apart. Then a pose of one word can turn into a pose of another.
export function normalise(frames) {
  return frames.map(frame => {
    const width = distance(frame[LEFT_SHOULDER], frame[RIGHT_SHOULDER]);
    const centre = middle(frame[LEFT_SHOULDER], frame[RIGHT_SHOULDER])[0];
    return frame.map(([x, y]) => [(x - centre) / width, (y - frame[NOSE][1]) / width]);
  });
}

// On the way from one pose to another, with the traits of the figure. `part` runs from 0 to 1.
export function turnInto(from, to, part) {
  const t = ease(part);
  const mixed = trait => from.traits[trait] + (to.traits[trait] - from.traits[trait]) * t;
  return {
    pose: to.pose.map((point, i) => between(from.pose[i], point, t)),
    traits: { ...(part < 0.5 ? from : to).traits, headSize: mixed('headSize'), zoom: mixed('zoom') },
  };
}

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

// What stays the same through a recording.
// headSize       compared with an average person of the same shoulder width
// palmFacesUs    decided once per sign, because a hand seen from its edge would flicker between the two sides
// zoom           1, or less when the hand goes down so far that the figure has to be smaller to show it
// touching       the fingertip that touches the face, or null. The hand is drawn larger than life, and it grows around
//                this fingertip, so that it still touches the same spot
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

  return {
    headSize: Math.max(1, Math.min(1.25, headSize)),
    palmFacesUs: side < 0,
    zoom: LOWEST_SEEN / Math.max(LOWEST_SEEN, lowestHand(frames)),
    touching: fingertipOnFace(frames),
  };
}

// How far below the nose the middle of the hand goes, in shoulder widths.
const LOWEST_SEEN = 1.12;
function lowestHand(frames) {
  return Math.max(...frames.map(frame => {
    const width = distance(frame[LEFT_SHOULDER], frame[RIGHT_SHOULDER]);
    return (middle(frame[HAND], frame[HAND + MIDDLE_BASE])[1] - frame[NOSE][1]) / width;
  }));
}

function fingertipOnFace(frames) {
  let nearest = { distance: 0.42, tip: null }; // in shoulder widths. Further away is not a touch.
  for (const frame of frames) {
    const width = distance(frame[LEFT_SHOULDER], frame[RIGHT_SHOULDER]);
    const mouth = middle(frame[MOUTH[0]], frame[MOUTH[1]]);
    const forehead = [frame[NOSE][0], frame[NOSE][1] - width * 0.2];
    for (const tip of FINGERTIPS) {
      const point = frame[HAND + tip];
      const away = Math.min(distance(point, mouth), distance(point, forehead)) / width;
      if (away < nearest.distance) nearest = { distance: away, tip };
    }
  }
  return nearest.tip;
}
