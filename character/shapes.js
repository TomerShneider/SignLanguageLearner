// Points, and the shape that arms and fingers are made of.
export const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const between = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
export const middle = (a, b) => between(a, b, 0.5);

// The direction across the line from a to b, one pixel long.
export function across(a, b) {
  const length = distance(a, b) || 1;
  return [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
}

export function moveBy(point, direction, amount) {
  return [point[0] + direction[0] * amount, point[1] + direction[1] * amount];
}

// A rounded line through the points, which may get wider or narrower on the way: each point has its own width.
// `grow` adds to all sides, for an outline.
export function drawLimb(context, points, widths, colour, grow = 0) {
  context.fillStyle = colour;
  points.forEach((point, i) => {
    const radius = widths[i] / 2 + grow;
    context.beginPath();
    context.arc(...point, radius, 0, 2 * Math.PI);
    context.fill();
    if (i > 0) drawSegment(context, points[i - 1], point, widths[i - 1] / 2 + grow, radius);
  });
}

// The same with a straight end, like the end of a sleeve.
export function drawSleeve(context, points, widths, colour, grow = 0) {
  const last = points.length - 1;
  const length = distance(points[last - 1], points[last]) || 1;
  const end = between(points[last - 1], points[last], 1 + grow / length);
  const longer = [...points.slice(0, last), end];

  context.fillStyle = colour;
  longer.forEach((point, i) => {
    const radius = widths[i] / 2 + grow;
    if (distance(point, end) >= radius) { // a circle nearer than this would stick out of the end
      context.beginPath();
      context.arc(...point, radius, 0, 2 * Math.PI);
      context.fill();
    }
    if (i > 0) drawSegment(context, longer[i - 1], point, widths[i - 1] / 2 + grow, radius);
  });
}

function drawSegment(context, from, to, fromRadius, toRadius) {
  const side = across(from, to);
  context.beginPath();
  context.moveTo(...moveBy(from, side, fromRadius));
  context.lineTo(...moveBy(to, side, toRadius));
  context.lineTo(...moveBy(to, side, -toRadius));
  context.lineTo(...moveBy(from, side, -fromRadius));
  context.fill();
}

export function strokeLine(context, points, colour, width) {
  context.beginPath();
  for (const point of points) context.lineTo(...point);
  context.strokeStyle = colour;
  context.lineWidth = width;
  context.stroke();
}
