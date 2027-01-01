// Plays the demo of a word on a canvas, over and over.
import { fetchJson } from '../download.js';
import { draw } from './figure.js';
import { describe, poseAt } from './movement.js';

// In recorded frames per second.
const NORMAL_SPEED = 11;
const SLOW_SPEED = 5;

export class Demo {
  constructor(canvas) {
    this.canvas = canvas;
    this.context = canvas.getContext('2d');
    this.recordings = null; // word id -> its frames, and what describe() found in them
    this.word = null;
    this.slow = false;
    this.startTime = 0;
  }

  async start() {
    const demos = await fetchJson('demos.json');
    this.recordings = new Map(Object.entries(demos).map(([id, frames]) => [id, { frames, traits: describe(frames) }]));
    new ResizeObserver(() => this.fitToScreen()).observe(this.canvas);
    requestAnimationFrame(now => this.drawFrame(now));
  }

  show(word) {
    this.word = word;
    this.restart();
  }

  setSlow(slow) {
    this.slow = slow;
    this.restart();
  }

  restart() {
    this.startTime = performance.now();
  }

  // Keeps the drawing sharp at any size and on any screen.
  fitToScreen() {
    const { canvas, context } = this;
    canvas.width = Math.round(canvas.clientWidth * devicePixelRatio);
    canvas.height = Math.round(canvas.clientHeight * devicePixelRatio);
    context.scale(devicePixelRatio, devicePixelRatio); // setting the size has reset the scale
  }

  drawFrame(now) {
    const { frames, traits } = this.recordings.get(this.word.id);
    const seconds = (now - this.startTime) / 1000;
    const pose = poseAt(frames, seconds, this.slow ? SLOW_SPEED : NORMAL_SPEED, this.word.repeat);
    draw(this.context, this.canvas.clientWidth, this.canvas.clientHeight, pose, traits, {
      mood: this.word.mood,
      colourFingertips: true,
    });
    requestAnimationFrame(next => this.drawFrame(next));
  }
}
