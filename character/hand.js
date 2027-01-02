// Draws the signing hand. What each finger does has to be clear at a glance, so the hand is large, every finger has
// its own outline, and every fingertip may have its own colour.
import { across, between, distance, drawLimb, middle, moveBy, strokeLine } from './shapes.js';

const INK = '#221a33';
const WHITE = '#ffffff';
const SHADOW = '#1a1030';
const NAIL = '#fff0e2';
const BACK = { skin: '#f9b384', shade: '#e8935f' }; // the back of the hand
const PALM = { skin: '#ffd6b0', shade: '#f2b183' };

// Each finger as four points of the hand, from its base to its tip.
const THUMB = { points: [1, 2, 3, 4], colour: '#ff5fa2', isThumb: true };
const INDEX = { points: [5, 6, 7, 8], colour: '#ffc400' };
const MIDDLE = { points: [9, 10, 11, 12], colour: '#2fb5ff' };
const RING = { points: [13, 14, 15, 16], colour: '#35c76f' };
const PINKY = { points: [17, 18, 19, 20], colour: '#a45bff' };
const FINGERS = [PINKY, RING, MIDDLE, INDEX]; // in this order, so that the index finger is on top
const PALM_EDGE = [0, 1, 5, 9, 13, 17];
const WRIST = 0, MIDDLE_BASE = 9;

const shadowLayer = document.createElement('canvas').getContext('2d');

// `points` are the 21 points on the canvas, `unit` is one shoulder width, and `scale` says how much larger than life they are.
export function drawHand(context, points, { unit, scale, palmFacesUs, colourFingertips }) {
  const length = Math.max(distance(points[WRIST], points[MIDDLE_BASE]), unit * 0.36 * scale * 0.8);
  const thickness = Math.min(unit * 0.112 * scale, Math.max(unit * 0.085 * scale, length * 0.27));
  const hand = {
    context, points, unit, thickness, colourFingertips, palmFacesUs,
    ...(palmFacesUs ? PALM : BACK),
  };
  const outline = unit * 0.033;

  dropShadow(hand, outline);
  drawSilhouette(context, hand, WHITE, outline + unit * 0.022); // separates the hand from a face behind it
  drawSilhouette(context, hand, INK, outline);
  if (palmFacesUs) drawFromPalmSide(hand);
  else drawFromBackSide(hand);
}

// Curled fingers and the thumb lie in front of the palm.
function drawFromPalmSide(hand) {
  const { context, points, shade, unit } = hand;
  const curled = FINGERS.filter(finger => isCurled(hand, finger));
  const straight = FINGERS.filter(finger => !curled.includes(finger));
  drawPalm(context, hand, hand.skin);
  for (const finger of straight) {
    drawStraightFinger(hand, finger);
    joinToPalm(hand, finger);
  }

  const from = between(points[5], points[WRIST], 0.18), to = between(points[17], points[WRIST], 0.3);
  context.beginPath(); // the line across the palm
  context.moveTo(...from);
  context.quadraticCurveTo(...between(middle(from, to), points[WRIST], 0.3), ...to);
  context.strokeStyle = shade;
  context.lineWidth = unit * 0.015;
  context.stroke();

  for (const finger of curled) drawCurledFinger(hand, finger);
  drawStraightFinger(hand, THUMB);
  joinToPalm(hand, THUMB);
}

// From the back, the palm hides the curled fingers, and nails are seen only on straight ones.
function drawFromBackSide(hand) {
  const { context, points, shade, unit } = hand;
  for (const finger of [THUMB, ...FINGERS]) {
    drawStraightFinger(hand, finger);
    if (finger.isThumb || !isCurled(hand, finger)) drawNail(hand, finger);
  }
  drawPalm(context, hand, hand.skin);
  for (const finger of [THUMB, ...FINGERS]) joinToPalm(hand, finger);
  for (const finger of FINGERS) { // tendons
    const knuckle = between(points[finger.points[0]], points[WRIST], 0.06);
    strokeLine(context, [knuckle, between(knuckle, points[WRIST], 0.3)], shade, unit * 0.014);
  }
}

// ---------- Fingers ----------

const pointsOf = (hand, finger) => finger.points.map(i => hand.points[i]);

// Fingers get narrower towards the tip. The thumb starts wider.
const widthsOf = (hand, finger) => [1, 0.97, 0.91, 0.82].map((part, i) => (
  hand.thickness * part * (finger.isThumb ? [1.25, 1.15, 1.05, 1][i] : 1)
));

function isCurled(hand, finger) {
  const [, joint, , tip] = pointsOf(hand, finger);
  const wrist = hand.points[WRIST];
  return distance(tip, wrist) < distance(joint, wrist) * 1.04;
}

function drawStraightFinger(hand, finger) {
  const { context, unit, skin, palmFacesUs } = hand;
  const points = pointsOf(hand, finger), widths = widthsOf(hand, finger);
  drawLimb(context, points, widths, INK, unit * 0.0155);
  drawLimb(context, points, widths, skin);
  drawFingertip(hand, finger);
  if (palmFacesUs) {
    drawCrease(hand, finger, 1, 0.3);
    if (!finger.isThumb) drawCrease(hand, finger, 2, 0.26);
  } else if (!finger.isThumb) {
    drawCrease(hand, finger, 1, 0.26);
  }
}

// A finger folded towards us: its near half lies on top, with the nail.
function drawCurledFinger(hand, finger) {
  const { context, unit, shade } = hand;
  const points = pointsOf(hand, finger), widths = widthsOf(hand, finger);
  const outline = unit * 0.0155;
  drawLimb(context, points.slice(0, 2), widths.slice(0, 2), INK, outline);
  drawLimb(context, points.slice(0, 2), widths.slice(0, 2), shade);
  joinToPalm(hand, finger);
  drawLimb(context, points.slice(1), widths.slice(1), INK, outline * 1.25);
  drawLimb(context, points.slice(1), widths.slice(1), BACK.skin);
  drawFingertip(hand, finger);
  drawNail(hand, finger);
}

function drawFingertip(hand, finger) {
  if (!hand.colourFingertips) return;
  const [, , joint, tip] = pointsOf(hand, finger);
  const [, , jointWidth, tipWidth] = widthsOf(hand, finger);
  drawLimb(hand.context, [between(joint, tip, 0.42), tip], [jointWidth * 0.99, tipWidth], finger.colour);
}

function drawNail(hand, finger) {
  const { context, unit, colourFingertips } = hand;
  const [, , joint, tip] = pointsOf(hand, finger);
  const width = widthsOf(hand, finger)[3];
  const angle = Math.atan2(tip[1] - joint[1], tip[0] - joint[0]);
  const centre = moveBy(tip, [Math.cos(angle), Math.sin(angle)], width * 0.06);
  context.beginPath();
  context.ellipse(...centre, width * 0.37, width * 0.3, angle, 0, 2 * Math.PI);
  context.fillStyle = colourFingertips ? '#ffffffcc' : NAIL;
  context.fill();
  context.strokeStyle = INK;
  context.lineWidth = unit * 0.009;
  context.stroke();
}

function drawCrease(hand, finger, joint, length) {
  const points = pointsOf(hand, finger);
  const side = across(points[joint - 1], points[joint + 1]);
  const half = widthsOf(hand, finger)[joint] * length;
  const ends = [half, -half].map(amount => moveBy(points[joint], side, amount));
  strokeLine(hand.context, ends, hand.shade, hand.unit * 0.013);
}

// ---------- Palm and outline ----------

function drawPalm(context, hand, colour, grow = 0) {
  context.beginPath();
  for (const i of PALM_EDGE) context.lineTo(...hand.points[i]);
  context.closePath();
  context.lineJoin = 'round';
  context.lineWidth = hand.thickness * 0.95 + grow * 2;
  context.strokeStyle = context.fillStyle = colour;
  context.stroke();
  context.fill();
}

// Covers the outline where a finger grows out of the palm.
function joinToPalm(hand, finger) {
  const [base, joint] = pointsOf(hand, finger);
  const palmCentre = middle(hand.points[WRIST], hand.points[MIDDLE_BASE]);
  const width = widthsOf(hand, finger)[0];
  drawLimb(hand.context, [between(base, joint, 0.1), between(base, palmCentre, 0.34)], [width * 0.97, width * 0.86], hand.skin);
}

function drawSilhouette(context, hand, colour, grow) {
  drawPalm(context, hand, colour, grow);
  for (const finger of [THUMB, ...FINGERS]) drawLimb(context, pointsOf(hand, finger), widthsOf(hand, finger), colour, grow);
}

// A shadow that falls only on what is already drawn, so that the hand comes forward from the body.
function dropShadow(hand, grow) {
  const { context, unit } = hand;
  const { width, height } = context.canvas;
  const transform = context.getTransform();
  if (shadowLayer.canvas.width !== width || shadowLayer.canvas.height !== height) {
    Object.assign(shadowLayer.canvas, { width, height });
  }
  shadowLayer.resetTransform();
  shadowLayer.clearRect(0, 0, width, height);
  shadowLayer.setTransform(transform);
  drawSilhouette(shadowLayer, hand, SHADOW, grow);

  context.save();
  context.globalCompositeOperation = 'source-atop';
  context.globalAlpha = 0.26;
  context.resetTransform();
  context.drawImage(shadowLayer.canvas, -unit * 0.035 * transform.a, unit * 0.06 * transform.a);
  context.restore();
}
