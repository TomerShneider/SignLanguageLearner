// Stands in for recognizer.js in the page tests. The test decides what was recognised:
// finishAttempt(id) ends an attempt in practice mode, and sayNext(id) makes free mode see a word.
import { WORDS } from '../../words.js';

export const MAX_SIGN = 3500;

const wordOf = id => WORDS.find(word => word.id === id) ?? null;
const emptyFrames = Array.from({ length: 10 }, () => new Float32Array(543 * 3).fill(NaN));

const decisionFor = (id, details) => ({
  word: wordOf(id),
  guesses: ['dad', 'hello', 'mom'].map((guess, i) => ({ word: wordOf(guess), p: 0.5 / (i + 1), share: 0.6 / (i + 1) })),
  twoHands: false,
  frames: emptyFrames,
  allFrames: emptyFrames,
  fps: 20,
  ...details,
});

export class Recognizer {
  finish = null;
  next = null;

  constructor() {
    Object.assign(globalThis, {
      finishAttempt: (id, details) => this.end(decisionFor(id, details)),
      sayNext: id => { this.next = decisionFor(id); },
    });
  }

  get recording() {
    return this.finish !== null;
  }

  record(asked, onStart) {
    onStart();
    return new Promise(finish => { this.finish = finish; });
  }

  end(decision) {
    this.finish?.(decision);
    this.finish = null;
  }

  cancel() {
    this.end(null);
  }

  reset() {}

  async score() {}

  async push() {
    const decision = this.recording ? null : this.next;
    this.next = null;
    if (decision) await new Promise(resolve => setTimeout(resolve, globalThis.pushTakes ?? 0)); // like a slow phone
    return decision;
  }
}
