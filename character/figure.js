// Draws the character, from the head to the waist, in one pose of a recording.
import { drawHand } from './hand.js';
import { drawFace, drawHair } from './head.js';
import {
  EYES, HAND, LEFT_ELBOW, LEFT_SHOULDER, LEFT_WRIST, NOSE, RIGHT_ELBOW, RIGHT_SHOULDER,
} from './movement.js';
import { across, between, distance, drawLimb, drawSleeve, middle, moveBy, strokeLine } from './shapes.js';

const INK = '#221a33';
const SKIN = '#f9b384';
const NECK = '#e8935f';
const SHIRTS = [
  { colour: '#3f3bd0', seam: '#302cab' }, { colour: '#ff6a3d', seam: '#d9481d' }, { colour: '#0f6b55', seam: '#0a5040' },
  { colour: '#e0457b', seam: '#b82b5f' }, { colour: '#1f8fd6', seam: '#136ba5' },
];
const HAND_SCALE = 1.24; // the hand is drawn larger than life, because it is what there is to learn

// pose, traits         from poseAt() and describe() in movement.js
// mood                 the expression of the face: see head.js
// colourFingertips     gives each finger its own colour
// shirt                any number. Each has its own colour.
export function draw(context, width, height, pose, traits, { mood, colourFingertips, shirt = 0 }) {
  const clothes = SHIRTS[shirt % SHIRTS.length];
  // Everything is measured in shoulder widths. The nose stays at a fixed height.
  const unit = Math.min(height / 2.8, width / 2.3) * traits.zoom;
  const centre = middle(pose[LEFT_SHOULDER], pose[RIGHT_SHOULDER])[0];
  const shoulders = distance(pose[LEFT_SHOULDER], pose[RIGHT_SHOULDER]);
  const points = pose.map(([x, y]) => [
    width / 2 - unit * 0.09 - (x - centre) / shoulders * unit, // mirrored, so the learner copies it as in a mirror
    unit * 1.06 + (y - pose[NOSE][1]) / shoulders * unit,
  ]);
  const head = headPlace(points, unit, Math.min(1.1, traits.headSize) * unit * 1.2);
  const hand = enlarge(points.slice(HAND), traits.touching);

  context.clearRect(0, 0, width, height);
  context.lineCap = context.lineJoin = 'round';
  inside(context, head, () => drawHair(context, unit * 0.024 / head.size));
  drawNeck(context, points, unit, head.size);
  drawShirt(context, points, unit, height, clothes);
  drawArm(context, points, [points[LEFT_SHOULDER], points[LEFT_ELBOW], points[LEFT_WRIST]], unit, clothes);
  inside(context, head, () => drawFace(context, unit * 0.024 / head.size, mood));
  drawArm(context, points, [points[RIGHT_SHOULDER], points[RIGHT_ELBOW], hand[0]], unit, clothes);
  drawHand(context, hand, { unit, scale: HAND_SCALE, palmFacesUs: traits.palmFacesUs, colourFingertips });
}

// Grows the hand around the fingertip that touches the face, or around its own middle.
function enlarge(hand, touching) {
  const fixed = touching === null ? middle(hand[0], hand[9]) : hand[touching];
  return hand.map(point => between(fixed, point, HAND_SCALE));
}

function headPlace(points, unit, size) {
  const [left, right] = EYES.map(i => points[i]);
  const tilt = left[0] > right[0] ? Math.atan2(left[1] - right[1], left[0] - right[0]) : 0;
  return { x: points[NOSE][0], y: points[NOSE][1] - unit * 0.02, tilt: Math.max(-0.2, Math.min(0.2, tilt)), size };
}

// The head is drawn around the point (0, 0), and is about one unit high.
function inside(context, { x, y, tilt, size }, drawPart) {
  context.save();
  context.translate(x, y);
  context.rotate(tilt);
  context.scale(size, size);
  drawPart();
  context.restore();
}

function drawNeck(context, points, unit, headSize) {
  const [x, y] = middle(points[LEFT_SHOULDER], points[RIGHT_SHOULDER]);
  const neck = [[points[NOSE][0], points[NOSE][1] + headSize * 0.14], [x, y + unit * 0.04]];
  const widths = [unit * 0.2, unit * 0.25];
  drawLimb(context, neck, widths, INK, unit * 0.024);
  drawLimb(context, neck, widths, NECK);
}

function drawShirt(context, points, unit, bottom, clothes) {
  const left = points[LEFT_SHOULDER], right = points[RIGHT_SHOULDER];
  const [x, y] = middle(left, right);
  const side = Math.sign(right[0] - left[0]);
  const collar = y - unit * 0.1;

  // One half of the outline, from the collar down to the waist or back up.
  const halves = [[left, -side], [right, side]].map(([shoulder, out]) => ({
    collar: [x + out * unit * 0.16, collar],
    neck: [x + out * unit * 0.28, collar + unit * 0.05],
    top: [shoulder[0], shoulder[1] - unit * 0.13],
    shoulder: [shoulder[0] + out * unit * 0.1, shoulder[1] + unit * 0.06],
    chest: [shoulder[0] + out * unit * 0.02, shoulder[1] + unit * 0.4],
    belly: [x + out * unit * 0.43, y + unit * 0.8],
    waist: [x + out * unit * 0.46, bottom + 30],
  }));
  const [down, up] = halves;
  context.beginPath();
  context.moveTo(...down.collar);
  context.bezierCurveTo(...down.neck, ...down.top, ...down.shoulder);
  context.bezierCurveTo(...down.chest, ...down.belly, ...down.waist);
  context.lineTo(...up.waist);
  context.bezierCurveTo(...up.belly, ...up.chest, ...up.shoulder);
  context.bezierCurveTo(...up.top, ...up.neck, ...up.collar);
  context.quadraticCurveTo(x, collar + unit * 0.26, ...down.collar);
  context.closePath();
  context.strokeStyle = INK;
  context.lineWidth = unit * 0.048;
  context.stroke();
  context.fillStyle = clothes.colour;
  context.fill();

  context.beginPath(); // the seam of the collar
  context.moveTo(x - unit * 0.2, collar + unit * 0.035);
  context.quadraticCurveTo(x, collar + unit * 0.37, x + unit * 0.2, collar + unit * 0.035);
  context.strokeStyle = clothes.seam;
  context.lineWidth = unit * 0.017;
  context.stroke();
}

const SLEEVE = 7; // how many of the arm's 17 points the sleeve covers

function drawArm(context, points, [shoulder, elbow, wrist], unit, clothes) {
  const inwards = Math.sign(middle(points[LEFT_SHOULDER], points[RIGHT_SHOULDER])[0] - shoulder[0]);
  const top = [shoulder[0] + inwards * unit * 0.03, shoulder[1] + unit * 0.07];
  const arm = bend(top, elbow, wrist);
  const widths = arm.map((_, i) => {
    const t = i / (arm.length - 1);
    return unit * (t < 0.5 ? 0.28 - 0.045 * t * 2 : 0.235 - 0.075 * (t * 2 - 1));
  });
  drawLimb(context, arm, widths, INK, unit * 0.024);
  drawLimb(context, arm, widths, SKIN);

  const sleeve = arm.slice(0, SLEEVE);
  const sleeveWidths = widths.slice(0, SLEEVE).map((width, i) => width * (1.03 + i * 0.035));
  drawSleeve(context, sleeve, sleeveWidths, INK, unit * 0.024);
  drawSleeve(context, sleeve, sleeveWidths, clothes.colour);
  const end = sleeve[SLEEVE - 1], before = sleeve[SLEEVE - 3];
  const seamCentre = between(before, end, 0.45), side = across(before, end), half = sleeveWidths[SLEEVE - 1] * 0.45;
  strokeLine(context, [moveBy(seamCentre, side, half), moveBy(seamCentre, side, -half)], clothes.seam, unit * 0.017);

  // Covers the outline between the sleeve and the shirt.
  const join = [[top[0] + inwards * unit * 0.01, top[1] - unit * 0.004], [top[0] + inwards * unit * 0.2, top[1] - unit * 0.005]];
  drawLimb(context, join, [unit * 0.27, unit * 0.25], clothes.colour);
}

// The arm as 17 points, with a softly rounded elbow.
function bend(shoulder, elbow, wrist) {
  return Array.from({ length: 17 }, (_, i) => {
    const t = i / 16;
    const sharp = t < 0.5 ? between(shoulder, elbow, t * 2) : between(elbow, wrist, t * 2 - 1);
    const round = between(between(shoulder, elbow, t), between(elbow, wrist, t), t);
    return between(sharp, round, Math.sin(Math.PI * t) ** 2 * 0.35);
  });
}
