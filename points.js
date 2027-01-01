// The shared format for body points.
//
// The recognition model reads 543 points per camera frame: face, left hand, body, right hand.
// A "frame" in this project is a flat array of x, y, z for each of them, in that order.
// Points that were not found are NaN, and every comparison with NaN is false.
export const POINT_COUNT = 543;
export const LEFT_HAND = 468;
export const BODY = 489;
export const RIGHT_HAND = 522;

export const NOSE = BODY;
export const LEFT_SHOULDER = BODY + 11;
export const RIGHT_SHOULDER = BODY + 12;
export const LEFT_WRIST = BODY + 15;
export const RIGHT_WRIST = BODY + 16;

export const x = (frame, point) => frame[point * 3];
export const y = (frame, point) => frame[point * 3 + 1];

export const wasFound = (frame, point) => !Number.isNaN(x(frame, point));

export const distance = (frame, a, b) => Math.hypot(x(frame, a) - x(frame, b), y(frame, a) - y(frame, b));

// Turns the tracker's result into a frame.
export function toFrame(tracked) {
  const frame = new Float32Array(POINT_COUNT * 3).fill(NaN);
  const write = (points, start, count) => {
    points?.slice(0, count).forEach((p, i) => frame.set([p.x, p.y, p.z], (start + i) * 3));
  };
  write(tracked.faceLandmarks, 0, 468);
  write(tracked.leftHandLandmarks, LEFT_HAND, 21);
  write(tracked.poseLandmarks, BODY, 33);
  write(tracked.rightHandLandmarks, RIGHT_HAND, 21);
  return frame;
}

export const shoulderWidth = frame => Math.abs(x(frame, LEFT_SHOULDER) - x(frame, RIGHT_SHOULDER));

// Is this hand or wrist raised, rather than resting on the lap or the desk?
// Raised means above the belly, and inside the picture (y runs from 0 at the top to 1 at the bottom).
export function isRaised(frame, point) {
  const shoulderHeight = (y(frame, LEFT_SHOULDER) + y(frame, RIGHT_SHOULDER)) / 2;
  const belly = shoulderHeight + shoulderWidth(frame) * 1.15;
  return y(frame, point) < Math.min(0.98, belly);
}

// The direction of the palm in degrees: 90 when the fingers point straight up, 0 when they point sideways.
export function steepness(frame, hand) {
  const knuckle = hand + 9; // of the middle finger. The hand's first point is the wrist.
  return Math.atan2(y(frame, hand) - y(frame, knuckle), Math.abs(x(frame, knuckle) - x(frame, hand))) * 180 / Math.PI;
}
