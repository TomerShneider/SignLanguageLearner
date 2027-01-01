// MOM, checked directly: an open hand with the fingers up and spread, and the thumb on the chin.
//
// The model learned from people who turn the palm sideways. When a beginner turns it to the camera, the model takes the
// same hand for DRINK, whose fingers are closed together. Everything that makes the sign is there to be measured, though.
import { LEFT_HAND, RIGHT_HAND, distance, steepness } from './points.js';

const FOREHEAD = 10, CHIN = 152;
const ON_CHIN = 0.25; // how far the thumb may be from the chin, in face heights
const UP = 45; // degrees
const STRAIGHT = 1.1; // the tip of a finger is this much further from the wrist than its middle joint
const SPREAD = 1.3; // the fingertips are this much wider apart than the knuckles. In DRINK it is about 1.
const LONG_ENOUGH = 450; // milliseconds without a break

// Points within a hand.
const WRIST = 0, THUMB_TIP = 4, INDEX_BASE = 5, INDEX_TIP = 8, PINKY_BASE = 17, PINKY_TIP = 20;
const FINGERS = [[6, 8], [10, 12], [14, 16], [18, 20]]; // the middle joint and the tip of each

export function holdsOpenHandAtChin(frames, frameTime) {
  return [LEFT_HAND, RIGHT_HAND].some(hand => {
    let held = 0, missed = 0;
    return frames.some(frame => {
      if (isOpenHandAtChin(frame, hand)) {
        held++;
        missed = 0;
      } else if (++missed > 1) { // the tracker may lose a single frame
        held = 0;
      }
      return held * frameTime >= LONG_ENOUGH;
    });
  });
}

function isOpenHandAtChin(frame, hand) {
  const between = (a, b) => distance(frame, hand + a, hand + b);
  return distance(frame, hand + THUMB_TIP, CHIN) < distance(frame, FOREHEAD, CHIN) * ON_CHIN
    && steepness(frame, hand) > UP
    && FINGERS.every(([joint, tip]) => between(tip, WRIST) > between(joint, WRIST) * STRAIGHT)
    && between(INDEX_TIP, PINKY_TIP) > between(INDEX_BASE, PINKY_BASE) * SPREAD;
}
