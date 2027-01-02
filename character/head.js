// Draws the head around the point (0, 0), where the nose is. The head is about one unit high.
const INK = '#221a33';
const SKIN = '#f9b384';
const SHADE = '#e8935f';
const HAIR = '#4a2b78';
const HAIR_LIGHT = '#6b44a6';
const CHEEK = '#ff8a6b';
const MOUTH = '#8c2448';
const WHITE = '#ffffff';

// eyes: open when not written. brows: the height of their inner and outer ends. mouth: smiling when not written.
const MOODS = {
  calm: { brows: [-0.112, -0.11] },
  joy: { brows: [-0.125, -0.118], eyes: 'laughing', smile: 0.1 },
  wish: { brows: [-0.128, -0.11] },
  firm: { brows: [-0.097, -0.108], mouth: 'straight' },
  sad: { brows: [-0.125, -0.098], mouth: 'sad' },
  asleep: { brows: [-0.108, -0.1], eyes: 'closed', mouth: 'small' },
};

// Curls behind the head and above the forehead, as circles: x, y, radius.
const CURLS = [
  [-0.245, -0.19, 0.115], [-0.17, -0.33, 0.125], [-0.02, -0.41, 0.14], [0.14, -0.37, 0.13],
  [0.25, -0.24, 0.12], [-0.285, -0.05, 0.085], [0.285, -0.07, 0.09], [0.03, -0.28, 0.16],
];
const FRINGE = [
  [-0.165, -0.235, 0.082], [-0.05, -0.265, 0.088], [0.07, -0.262, 0.085],
  [0.175, -0.21, 0.07], [-0.215, -0.14, 0.05], [0.222, -0.125, 0.045],
];
const SHINE = [ // arcs: x, y, radius, from, to
  [-0.17, -0.33, 0.08, 3.5, 4.9], [-0.02, -0.41, 0.095, 3.7, 5.1], [0.14, -0.37, 0.085, 4.1, 5.5],
  [-0.245, -0.19, 0.07, 3, 4.2], [0.25, -0.24, 0.078, 4.9, 6.2],
];
const SIDES = [-1, 1];

export function drawHair(context, outline) {
  for (const [x, y, radius] of CURLS) drawCircle(context, x, y, radius + outline, INK);
  for (const curl of CURLS) drawCircle(context, ...curl, HAIR);
  context.strokeStyle = HAIR_LIGHT;
  context.lineWidth = 0.02;
  for (const arc of SHINE) drawArc(context, ...arc);
}

export function drawFace(context, outline, mood = 'calm') {
  const { brows, eyes = 'open', mouth = 'smiling', smile = 0.062 } = MOODS[mood];
  const fillSkin = () => {
    context.strokeStyle = INK;
    context.lineWidth = outline * 2;
    context.stroke();
    context.fillStyle = SKIN;
    context.fill();
  };
  for (const side of SIDES) { // ears
    context.beginPath();
    context.ellipse(side * 0.228, -0.005, 0.042, 0.058, 0, 0, 2 * Math.PI);
    fillSkin();
  }
  context.beginPath();
  context.moveTo(-0.225, -0.08);
  context.bezierCurveTo(-0.225, -0.36, 0.225, -0.36, 0.225, -0.08);
  context.bezierCurveTo(0.225, 0.12, 0.14, 0.265, 0, 0.265);
  context.bezierCurveTo(-0.14, 0.265, -0.225, 0.12, -0.225, -0.08);
  context.closePath();
  fillSkin();
  for (const curl of FRINGE) drawCircle(context, ...curl, HAIR);

  drawEyes(context, eyes);
  drawBrows(context, brows);
  strokeCurve(context, [-0.014, 0.034], [0, 0.05], [0.016, 0.034], SHADE, 0.02); // nose
  drawMouth(context, mouth, smile);

  context.globalAlpha = 0.5;
  context.fillStyle = CHEEK;
  for (const side of SIDES) {
    context.beginPath();
    context.ellipse(side * 0.148, 0.052, 0.036, 0.025, 0, 0, 2 * Math.PI);
    context.fill();
  }
  context.globalAlpha = 1;
}

function drawEyes(context, eyes) {
  context.strokeStyle = INK;
  for (const side of SIDES) {
    const x = side * 0.094;
    if (eyes === 'closed') {
      context.lineWidth = 0.02;
      drawArc(context, x, -0.055, 0.036, 0.35, 2.8);
    } else if (eyes === 'laughing') {
      context.lineWidth = 0.022;
      drawArc(context, x, -0.022, 0.038, 3.5, 5.93);
    } else {
      context.beginPath();
      context.ellipse(x, -0.038, 0.029, 0.038, 0, 0, 2 * Math.PI);
      context.fillStyle = INK;
      context.fill();
      drawCircle(context, x + 0.01, -0.052, 0.0105, WHITE);
    }
  }
}

function drawBrows(context, [inner, outer]) {
  const top = Math.min(inner, outer) - 0.016;
  for (const side of SIDES) {
    strokeCurve(context, [side * 0.055, inner], [side * 0.095, top], [side * 0.137, outer], INK, 0.02);
  }
}

function drawMouth(context, mouth, smile) {
  const WIDTH = 0.021;
  if (mouth === 'sad') strokeCurve(context, [-0.052, 0.142], [0, 0.098], [0.052, 0.142], INK, WIDTH);
  else if (mouth === 'straight') strokeCurve(context, [-0.04, 0.118], [0, 0.118], [0.04, 0.118], INK, WIDTH);
  else if (mouth === 'small') strokeCurve(context, [-0.035, 0.112], [0, 0.13], [0.035, 0.112], INK, WIDTH);
  else drawSmile(context, smile, WIDTH);
}

function drawSmile(context, depth, lineWidth) {
  context.beginPath();
  context.moveTo(-0.07, 0.092);
  context.quadraticCurveTo(0, 0.108, 0.07, 0.092);
  context.quadraticCurveTo(0.045, 0.092 + depth, 0, 0.092 + depth);
  context.quadraticCurveTo(-0.045, 0.092 + depth, -0.07, 0.092);
  context.closePath();
  context.fillStyle = MOUTH;
  context.fill();
  context.strokeStyle = INK;
  context.lineWidth = lineWidth;
  context.stroke();

  context.beginPath(); // teeth
  context.moveTo(-0.055, 0.098);
  context.quadraticCurveTo(0, 0.112, 0.055, 0.098);
  context.lineTo(0.045, 0.116);
  context.quadraticCurveTo(0, 0.127, -0.045, 0.116);
  context.fillStyle = WHITE;
  context.fill();
}

// ---------- Shapes ----------

function drawCircle(context, x, y, radius, colour) {
  context.beginPath();
  context.arc(x, y, radius, 0, 2 * Math.PI);
  context.fillStyle = colour;
  context.fill();
}

function drawArc(context, ...arc) {
  context.beginPath();
  context.arc(...arc);
  context.stroke();
}

function strokeCurve(context, from, through, to, colour, width) {
  context.beginPath();
  context.moveTo(...from);
  context.quadraticCurveTo(...through, ...to);
  context.strokeStyle = colour;
  context.lineWidth = width;
  context.stroke();
}
