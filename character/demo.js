// Plays the demo of a word on a canvas, over and over.
import { fetchJson } from '../download.js';
import { describe, poseAt } from './movement.js';
import { HEIGHT, WIDTH, drawSticker } from './sticker.js';

// In recorded frames per second.
const NORMAL_SPEED = 11;
const SLOW_SPEED = 5;

// In milliseconds. Drawing takes time from the recognition, so there is less of it while the learner signs.
const DRAW_EVERY = 30;
const DRAW_EVERY_WHEN_BUSY = 100;

export class Demo {
  constructor(canvas) {
    this.canvas = canvas;
    this.context = canvas.getContext('2d');
    this.recordings = null; // word id -> its frames, and what describe() found in them
    this.word = null;
    this.slow = false;
    this.colourFingertips = true;
    this.busy = false; // the recognition is working
    this.hidden = false;
    this.startTime = 0;
    this.lastDrawn = 0;
    this.setDetail(2);
  }

  async start() {
    const demos = await fetchJson('demos.json');
    this.recordings = new Map(Object.entries(demos).map(([id, frames]) => [id, { frames, traits: describe(frames) }]));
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

  // How many pixels the drawing has. It needs more when it is shown large.
  setDetail(detail) {
    const width = Math.round(WIDTH * detail);
    if (this.canvas.width !== width) Object.assign(this.canvas, { width, height: Math.round(HEIGHT * detail) });
  }

  drawFrame(now) {
    requestAnimationFrame(next => this.drawFrame(next));
    if (this.hidden || now - this.lastDrawn < (this.busy ? DRAW_EVERY_WHEN_BUSY : DRAW_EVERY)) return;
    this.lastDrawn = now;
    const { frames, traits } = this.recordings.get(this.word.id);
    const seconds = (now - this.startTime) / 1000;
    const pose = poseAt(frames, seconds, this.slow ? SLOW_SPEED : NORMAL_SPEED, this.word.repeat);
    drawSticker(this.context, pose, traits, { mood: this.word.mood, colourFingertips: this.colourFingertips });
  }
}
