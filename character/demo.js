// Plays the demo of a word on a canvas, over and over.
import { fetchJson } from '../download.js';
import { describe, normalise, poseAt, turnInto } from './movement.js';
import { HEIGHT, WIDTH, drawSticker } from './sticker.js';

// In recorded frames per second.
const NORMAL_SPEED = 11;
const SLOW_SPEED = 5;

const TURN = 0.45; // seconds, from one word to the next

// In milliseconds. Drawing takes time from the recognition, so there is less of it while the learner signs.
const DRAW_EVERY = 30;
const DRAW_EVERY_WHEN_BUSY = 100;
const REST = 3; // after a drawing, leave at least this many times as long for everything else. This matters on slow devices.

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
    this.shown = null; // the pose and traits that were drawn last
    this.before = null; // and those from which the character turns into the current word
    this.nextDrawing = 0; // the time
    this.setDetail(2);
  }

  async start() {
    const demos = await fetchJson('demos.json');
    this.recordings = new Map(Object.entries(demos).map(([id, recorded]) => {
      const frames = normalise(recorded);
      return [id, { frames, traits: describe(frames) }];
    }));
    requestAnimationFrame(now => this.keepDrawing(now));
  }

  // The character turns from what it is doing now into the new word.
  show(word) {
    this.word = word;
    this.restart();
  }

  setSlow(slow) {
    if (slow === this.slow) return;
    this.slow = slow;
    this.restart();
  }

  restart() {
    this.startTime = performance.now();
    this.before = this.shown;
  }

  // How many pixels the drawing has. It needs more when it is shown large.
  setDetail(detail) {
    const width = Math.round(WIDTH * detail);
    if (this.canvas.width === width) return;
    Object.assign(this.canvas, { width, height: Math.round(HEIGHT * detail) });
    if (this.recordings && !this.hidden) this.draw(performance.now()); // the new size has emptied it
  }

  keepDrawing(now) {
    requestAnimationFrame(next => this.keepDrawing(next));
    if (this.hidden || now < this.nextDrawing) return;
    this.draw(now);
    const took = performance.now() - now;
    this.nextDrawing = now + Math.max(this.busy ? DRAW_EVERY_WHEN_BUSY : DRAW_EVERY, took * REST);
  }

  draw(now) {
    const { frames, traits } = this.recordings.get(this.word.id);
    const seconds = Math.max(0, now - this.startTime) / 1000;
    this.shown = { pose: poseAt(frames, seconds, this.slow ? SLOW_SPEED : NORMAL_SPEED, this.word.repeat), traits };
    if (this.before && seconds < TURN) this.shown = turnInto(this.before, this.shown, seconds / TURN);
    drawSticker(this.context, this.shown.pose, this.shown.traits, {
      mood: this.word.mood,
      colourFingertips: this.colourFingertips,
    });
  }
}
