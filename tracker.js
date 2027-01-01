// Finds the body, face and hand points in a camera picture, with Google's MediaPipe.
import { LEFT_WRIST, RIGHT_WRIST, isRaised, toFrame } from './points.js';

// Below this brightness (0 to 255) the picture is too dark for the tracker as it is.
export const DARK = 45;
const GOOD_BRIGHTNESS = 115;

const SIDES = [
  { key: 'leftHandLandmarks', wrist: LEFT_WRIST, bodyIndex: 15 },
  { key: 'rightHandLandmarks', wrist: RIGHT_WRIST, bodyIndex: 16 },
];

// The sides where the wrist is raised but no hand was found.
export function lostHands(tracked) {
  const frame = toFrame(tracked);
  return SIDES.filter(side => !tracked[side.key] && isRaised(frame, side.wrist));
}

// Gives each found hand to its nearest wrist, if that wrist has no hand yet and is close enough.
export function fillHands(tracked, hands) {
  const body = tracked.poseLandmarks;
  const shoulderWidth = Math.abs(body[11].x - body[12].x);
  for (const hand of hands) {
    const distanceTo = side => Math.hypot(hand[0].x - body[side.bodyIndex].x, hand[0].y - body[side.bodyIndex].y);
    const nearest = distanceTo(SIDES[0]) < distanceTo(SIDES[1]) ? SIDES[0] : SIDES[1];
    if (!tracked[nearest.key] && distanceTo(nearest) < shoulderWidth * 0.45) tracked[nearest.key] = hand;
  }
}

export class Tracker {
  // locateFile tells MediaPipe where each of its files is.
  static async load(locateFile) {
    const tracker = new Tracker();

    tracker.holistic = new Holistic({ locateFile });
    tracker.holistic.setOptions({ modelComplexity: 1, smoothLandmarks: true, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
    tracker.holistic.onResults(result => { tracker.tracked = result; });
    await tracker.holistic.initialize();

    // A second opinion for frames where Holistic sees a raised wrist but no hand.
    tracker.handFinder = new Hands({ locateFile });
    tracker.handFinder.setOptions({ maxNumHands: 2, modelComplexity: 1, minDetectionConfidence: 0.4, minTrackingConfidence: 0.4 });
    tracker.handFinder.onResults(result => { tracker.foundHands = result.multiHandLandmarks; });
    await tracker.handFinder.initialize();

    return tracker;
  }

  constructor() {
    this.brightness = 255;
    this.framesSeen = 0;
    this.thumbnail = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    this.thumbnail.canvas.width = this.thumbnail.canvas.height = 16;
    this.brightened = document.createElement('canvas').getContext('2d');
  }

  // Returns MediaPipe's result for one picture, or null.
  async track(canvas) {
    if (this.framesSeen++ % 10 === 0) this.brightness = this.measureBrightness(canvas);
    const image = this.brightness < DARK ? this.brighten(canvas) : canvas;

    this.tracked = null;
    await this.holistic.send({ image });
    if (this.tracked && lostHands(this.tracked).length > 0) {
      this.foundHands = [];
      await this.handFinder.send({ image });
      fillHands(this.tracked, this.foundHands);
    }
    return this.tracked;
  }

  measureBrightness(canvas) {
    this.thumbnail.drawImage(canvas, 0, 0, 16, 16);
    const { data } = this.thumbnail.getImageData(0, 0, 16, 16);
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += data[i] + data[i + 1] + data[i + 2];
    return sum / (16 * 16 * 3);
  }

  // Brightening alone also lifts the noise, which confuses the tracker. The slight blur removes it.
  // Safari ignores `filter` and gets the picture as it is.
  brighten(canvas) {
    const factor = Math.min(5, GOOD_BRIGHTNESS / Math.max(1, this.brightness));
    this.brightened.canvas.width = canvas.width;
    this.brightened.canvas.height = canvas.height;
    this.brightened.filter = `brightness(${factor}) blur(1.1px)`;
    this.brightened.drawImage(canvas, 0, 0);
    return this.brightened.canvas;
  }
}
