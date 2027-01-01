// Finds the body, face and hand points in a camera picture, with Google's MediaPipe.
import { LEFT_WRIST, RIGHT_WRIST, isRaised, shoulderWidth, toFrame, x, y } from './points.js';

// Brightness runs from 0 to 255, and is that of the brightest part of the picture. The average would not do:
// it is low for a well-lit person in front of a black wall, and brightening that picture ruins it.
export const DARK = 70; // below this the tracker loses the hands
const WELL_LIT = 150; // what dark pictures are brightened to
const MEASURE_EVERY = 500; // milliseconds
const THUMBNAIL_SIZE = 16; // enough to measure the brightness

const SIDES = [
  { key: 'leftHandLandmarks', wrist: LEFT_WRIST },
  { key: 'rightHandLandmarks', wrist: RIGHT_WRIST },
];

// The sides where the wrist is raised but no hand was found.
export function lostHands(tracked) {
  const frame = toFrame(tracked);
  return SIDES.filter(side => !tracked[side.key] && isRaised(frame, side.wrist));
}

// Gives each found hand to its nearest wrist, if that wrist has no hand yet and is close enough.
export function fillHands(tracked, hands) {
  const frame = toFrame(tracked);
  for (const hand of hands) {
    const distanceTo = side => Math.hypot(hand[0].x - x(frame, side.wrist), hand[0].y - y(frame, side.wrist));
    const nearest = distanceTo(SIDES[0]) < distanceTo(SIDES[1]) ? SIDES[0] : SIDES[1];
    if (!tracked[nearest.key] && distanceTo(nearest) < shoulderWidth(frame) * 0.45) tracked[nearest.key] = hand;
  }
}

// Takes the red, green, blue and alpha of each pixel in turn. Returns what 99% of the pixels stay below.
export function brightnessOf(data) {
  const pixels = [];
  for (let i = 0; i < data.length; i += 4) pixels.push((data[i] + data[i + 1] + data[i + 2]) / 3);
  return pixels.sort((a, b) => a - b)[Math.floor(pixels.length * 0.99)];
}

export class Tracker {
  // locateFile tells MediaPipe where each of its files is.
  static async load(locateFile) {
    const tracker = new Tracker(locateFile);
    await tracker.holistic.initialize();
    await tracker.handFinder.initialize();
    return tracker;
  }

  constructor(locateFile) {
    this.tracked = null; // the latest results of the two below
    this.foundHands = [];

    this.holistic = new Holistic({ locateFile });
    this.holistic.setOptions({
      modelComplexity: 1,
      smoothLandmarks: true,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    this.holistic.onResults(result => { this.tracked = result; });

    // A second opinion for frames where Holistic sees a raised wrist but no hand.
    this.handFinder = new Hands({ locateFile });
    this.handFinder.setOptions({
      modelComplexity: 1,
      maxNumHands: 2,
      minDetectionConfidence: 0.4,
      minTrackingConfidence: 0.4,
    });
    this.handFinder.onResults(result => { this.foundHands = result.multiHandLandmarks; });

    this.brightness = 255;
    this.brightnessMeasured = -Infinity; // the time
    this.thumbnail = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    this.thumbnail.canvas.width = this.thumbnail.canvas.height = THUMBNAIL_SIZE;
    this.small = document.createElement('canvas').getContext('2d');
    this.brightened = document.createElement('canvas').getContext('2d');
  }

  // Returns MediaPipe's result for one picture, or null.
  async track(canvas) {
    if (performance.now() - this.brightnessMeasured > MEASURE_EVERY) {
      this.brightness = this.measureBrightness(canvas);
      this.brightnessMeasured = performance.now();
    }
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
    this.thumbnail.drawImage(canvas, 0, 0, THUMBNAIL_SIZE, THUMBNAIL_SIZE);
    const { data } = this.thumbnail.getImageData(0, 0, THUMBNAIL_SIZE, THUMBNAIL_SIZE);
    return brightnessOf(data);
  }

  // Brightening alone also lifts the noise, which confuses the tracker. Halving the size first averages it out.
  // A canvas `filter` would be simpler, but Safari ignores it.
  brighten(canvas) {
    const { small, brightened } = this;
    const width = small.canvas.width = canvas.width / 2;
    const height = small.canvas.height = canvas.height / 2;
    small.drawImage(canvas, 0, 0, width, height);

    brightened.canvas.width = canvas.width;
    brightened.canvas.height = canvas.height;
    brightened.globalCompositeOperation = 'lighter'; // adds to what was already drawn
    for (let left = Math.min(5, WELL_LIT / Math.max(1, this.brightness)); left > 0; left--) {
      brightened.globalAlpha = Math.min(1, left);
      brightened.drawImage(small.canvas, 0, 0, canvas.width, canvas.height);
    }
    return this.brightened.canvas;
  }
}
