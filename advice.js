// After a miss: what is the clearest thing the learner should fix?
// The measurements are compared with those of people who sign correctly (palm and fingers in words.js).
import { LEFT_HAND, NOSE, RIGHT_HAND, distance, isRaised, shoulderWidth, x, y } from './points.js';

// Points within a hand.
const WRIST = 0;
const THUMB_TIP = 4;
const PALM = [0, 5, 9, 13, 17];
const FINGERS = [
  { joint: 6, tip: 8 },
  { joint: 10, tip: 12 },
  { joint: 14, tip: 16 },
  { joint: 18, tip: 20 },
];

// In shoulder widths.
const HEIGHT_MARGIN = 0.25; // how far outside the usual range the palm may be
const STILL = 0.17; // a hand that travels less than this was held in place

const LEANING = 45; // degrees. Correct signers hold an upright hand steeper than this.

const average = values => values.reduce((sum, v) => sum + v, 0) / values.length;
const sorted = values => [...values].sort((a, b) => a - b);
const median = values => sorted(values)[values.length >> 1];

// Returns a key of texts.js, or null when nothing stands out.
export function advise(frames, word) {
  const raisedFrames = hand => frames.filter(frame => isRaised(frame, hand));
  const hand = raisedFrames(RIGHT_HAND).length >= raisedFrames(LEFT_HAND).length ? RIGHT_HAND : LEFT_HAND;
  const signing = raisedFrames(hand);
  if (signing.length < 4) return null;

  const scale = median(signing.map(bodyScale));
  const belowNose = frame => average(PALM.map(i => y(frame, hand + i))) - y(frame, NOSE);
  const palmHeight = median(signing.map(belowNose)) / scale;
  const [highest, lowest] = word.palm;
  if (palmHeight > lowest + HEIGHT_MARGIN) return 'handLow';
  if (palmHeight < highest - HEIGHT_MARGIN) return 'handHigh';

  if (word.upright && median(signing.map(frame => steepness(frame, hand))) < LEANING) return 'fingersUp';

  if (wrongFingers(signing, hand, word.fingers) >= 2) {
    if (word.fingers === '0000') return 'closeHand';
    return word.fingers === '--00' ? 'foldRing' : 'openFingers';
  }

  if (word.needsMovement && travel(signing, hand) / scale < STILL) return 'handStill';
  return null;
}

// One shoulder width. When the learner turns sideways the shoulders look narrow, so the face sets a minimum.
function bodyScale(frame) {
  const FOREHEAD = 10, CHIN = 152;
  const faceHeight = distance(frame, FOREHEAD, CHIN) || 0;
  return Math.max(shoulderWidth(frame), faceHeight * 1.7);
}

// The direction of the palm in degrees: 90 when the fingers point straight up, 0 when they point sideways.
function steepness(frame, hand) {
  const MIDDLE_BASE = hand + 9;
  const up = y(frame, hand + WRIST) - y(frame, MIDDLE_BASE);
  return Math.atan2(up, Math.abs(x(frame, MIDDLE_BASE) - x(frame, hand + WRIST))) * 180 / Math.PI;
}

// How many fingers were clearly open when they should be closed, or the other way round.
function wrongFingers(signing, hand, expected) {
  return FINGERS.filter(({ joint, tip }, i) => {
    const isOpen = frame => distance(frame, hand + tip, hand + WRIST) > distance(frame, hand + joint, hand + WRIST) * 1.12;
    const openShare = signing.filter(isOpen).length / signing.length;
    return (expected[i] === '1' && openShare < 0.3) || (expected[i] === '0' && openShare > 0.6);
  }).length;
}

// How far the hand moved while signing: the furthest of the palm, the fingertips and the thumb, relative to the nose.
function travel(signing, hand) {
  const n = signing.length;
  const middle = signing.slice(Math.floor(n * 0.2), Math.max(Math.floor(n * 0.8), 3)); // without raising and lowering the arm
  const range = values => {
    const s = sorted(values), at = share => s[Math.round((s.length - 1) * share)];
    return at(0.9) - at(0.1); // ignores single jumps of the tracker
  };
  const fromNose = (frame, axis, points) => average(points.map(i => axis(frame, hand + i))) - axis(frame, NOSE);
  const spotRange = (axis, points) => range(middle.map(frame => fromNose(frame, axis, points)));
  const spots = [PALM, [8, 12], [THUMB_TIP]];
  return Math.max(...spots.map(points => Math.hypot(spotRange(x, points), spotRange(y, points))));
}
