// Decides which word was signed, from a run of frames (see points.js).
import { holdsOpenHandAtChin } from './openhand.js';
import { LEFT_HAND, POINT_COUNT, RIGHT_HAND, isRaised, wasFound } from './points.js';

// How sure we must be to accept a word.
// p      the model's score for the word, out of all 250 signs it knows
// share  the word's part out of the scores of the taught words alone
// Chosen on recordings, with tools/evaluate.js. Stricter practice limits (0.1 and 0.7) would reject other signs better,
// but also miss more correct ones. That is worse here: we know which word was asked, and only that one counts.
export const PRACTICE_LIMITS = { p: 0.05, share: 0.5 }; // we know when the sign starts and ends
const FREE_LIMITS = { p: 0.2, share: 0.6 }; // we don't, so be stricter

// Practice mode, in milliseconds.
const WAIT_FOR_HAND = 3500;
const HAND_DOWN = 600; // the sign is over once the hand has been down this long
export const MAX_SIGN = 3500;

// Free mode, in milliseconds.
const WINDOW = 3000;
const CHECK_EVERY = 270;
const JUST_NOW = 700; // a hand that is checked directly must be there now, or it would hide the word after it
const HAND_LOST = 500;
const HAND_RESTED = 1200; // longer than the hand may dip within a sign

const handVisible = frame => wasFound(frame, LEFT_HAND) || wasFound(frame, RIGHT_HAND);
const handRaised = frame => isRaised(frame, LEFT_HAND) || isRaised(frame, RIGHT_HAND);

// Were both hands up for most of the sign?
function usesTwoHands(frames) {
  const signing = frames.filter(handRaised);
  const both = signing.filter(frame => isRaised(frame, LEFT_HAND) && isRaised(frame, RIGHT_HAND));
  return both.length > signing.length * 0.6;
}

// Picks a word from the scores ({ sign: p }), or null when unsure.
export function decide(scores, words, limits, frames) {
  const guesses = words.map(word => {
    const signs = [word.id, ...(word.alsoSeenAs ?? [])];
    return { word, p: signs.reduce((sum, sign) => sum + scores[sign], 0) };
  });
  const total = guesses.reduce((sum, guess) => sum + guess.p, 0);
  for (const guess of guesses) guess.share = guess.p / total;
  guesses.sort((a, b) => b.p - a.p);

  const best = guesses[0];
  // A two-handed sign outside our list must not pass for a one-handed word.
  const twoHands = usesTwoHands(frames) && !best.word.twoHands;
  const sure = best.p >= limits.p && best.share >= limits.share;
  return { word: sure && !twoHands ? best.word : null, guesses, twoHands };
}

// Phones manage only about 10 frames per second, which is too few for the model to follow a quick sign.
// Adds a frame halfway between every two. A point that is missing in one of the two is missing there as well.
function withFramesBetween(frames) {
  return frames.flatMap((frame, i) => i === 0 ? [frame] : [frame.map((v, j) => (v + frames[i - 1][j]) / 2), frame]);
}

export class Recognizer {
  constructor(session, labels, words) {
    this.session = session;
    this.labels = labels;
    this.words = words;
    this.attempt = null; // the practice attempt being recorded
    this.reset();
  }

  // Forgets what free mode has seen so far.
  reset() {
    this.recent = [];
    this.lastHand = 0;
    this.lastCheck = 0;
    this.candidate = null; // the word found by the previous check
    this.lastWord = null; // not said again until the hand goes down
    this.lastRaised = 0;
  }

  get recording() {
    return this.attempt !== null;
  }

  // Feed every frame here, with its time in milliseconds.
  // In free mode this returns a decision now and then, otherwise null.
  async push(frame, time) {
    if (!this.recording) return this.listen(frame, time);
    await this.recordFrame(frame, time);
    return null;
  }

  // Runs the model. Returns the probability of each of the 250 signs, as { sign: p }.
  async score(seen) {
    const frames = withFramesBetween(seen);
    const data = new Float32Array(frames.length * POINT_COUNT * 3);
    frames.forEach((frame, i) => data.set(frame, i * POINT_COUNT * 3));
    const input = new ort.Tensor('float32', data, [frames.length, POINT_COUNT, 3]);
    const output = await this.session.run({ [this.session.inputNames[0]]: input });
    const raw = Array.from(output[this.session.outputNames[0]].data);

    // Softmax: turns the raw scores into probabilities.
    const max = Math.max(...raw);
    const powers = raw.map(v => Math.exp(v - max));
    const total = powers.reduce((sum, v) => sum + v, 0);
    return Object.fromEntries(powers.map((v, i) => [this.labels[i], v / total]));
  }

  // --- Practice mode: one attempt, from the hand coming up until it goes down ---

  // Resolves to a decision, or to null if cancel() was called. `asked` is the word that the learner should sign.
  // onStart is called when the hand comes up.
  record(asked, onStart) {
    return new Promise(finish => {
      this.attempt = { finish, asked, onStart, recorded: [], framesWithHand: 0, handUpAt: null, lastRaised: null };
    });
  }

  cancel() {
    this.attempt?.finish(null);
    this.attempt = null;
  }

  async recordFrame(frame, time) {
    const attempt = this.attempt;
    attempt.recorded.push({ time, frame });
    if (handVisible(frame)) attempt.framesWithHand++;
    if (handRaised(frame)) {
      if (attempt.handUpAt === null) {
        attempt.handUpAt = time;
        attempt.onStart();
      }
      attempt.lastRaised = time;
    }

    const startedAt = attempt.recorded[0].time;
    const isOver = attempt.handUpAt === null
      ? time - startedAt > WAIT_FOR_HAND
      : time - attempt.lastRaised > HAND_DOWN || time - attempt.handUpAt > MAX_SIGN;
    if (!isOver) return;

    this.attempt = null;
    attempt.finish(await this.judge(attempt));
  }

  async judge({ asked, recorded, framesWithHand, handUpAt }) {
    const allFrames = recorded.map(r => r.frame);
    // Some signs stay low. Without a raised hand, the whole recording counts as the sign.
    const signStart = handUpAt === null ? 0 : handUpAt - 150;
    const frames = recorded.filter(r => r.time >= signStart).map(r => r.frame);
    const duration = recorded.at(-1).time - recorded[0].time;
    const details = { frames, allFrames, fps: Math.round((recorded.length - 1) / duration * 1000) };
    if (framesWithHand < 3) return { word: null, guesses: [], noHand: true, ...details };

    // The model does slightly better when it sees the sign both with and without the pause before it.
    const [sign, everything] = [await this.score(frames), await this.score(allFrames)];
    const scores = Object.fromEntries(this.labels.map(label => [label, (sign[label] + everything[label]) / 2]));
    const decision = { ...decide(scores, this.words, PRACTICE_LIMITS, frames), ...details };
    if (asked?.openHandAtChin) this.checkOpenHand(decision, frames, duration / (recorded.length - 1));
    return decision;
  }

  // The one word that is also checked directly: see openhand.js.
  checkOpenHand(decision, frames, frameTime) {
    if (decision.twoHands || !holdsOpenHandAtChin(frames, frameTime)) return;
    const word = this.words.find(({ openHandAtChin }) => openHandAtChin);
    decision.correctedTo = word === decision.word ? null : word; // the guesses alone said something else
    decision.word = word;
  }

  // --- Free mode: keeps judging the last seconds ---

  async listen(frame, time) {
    if (handVisible(frame)) this.lastHand = time;
    if (time - this.lastHand > HAND_LOST) {
      this.recent = [];
      this.candidate = this.lastWord = null;
      return null;
    }
    if (handRaised(frame)) this.lastRaised = time;
    if (time - this.lastRaised > HAND_RESTED) this.lastWord = null;

    this.recent.push({ time, frame });
    this.recent = this.recent.filter(r => time - r.time <= WINDOW);
    if (time - this.lastCheck < CHECK_EVERY || this.recent.length < 8) return null;
    this.lastCheck = time;

    const decision = await this.judgeRecent();
    const { word } = decision;
    const confirmed = word !== null && word === this.candidate; // two checks in a row must agree
    this.candidate = word;
    if (!confirmed || word === this.lastWord) return null;

    this.lastWord = word;
    this.recent = []; // the next word starts clean
    this.candidate = null;
    return decision;
  }

  async judgeRecent() {
    const frames = this.recent.map(r => r.frame);
    const decision = decide(await this.score(frames), this.words, FREE_LIMITS, frames);
    const frameTime = (this.recent.at(-1).time - this.recent[0].time) / (frames.length - 1);
    this.checkOpenHand(decision, frames.slice(-Math.ceil(JUST_NOW / frameTime)), frameTime);
    // A sign that is still held must not become a part of the next one.
    if (decision.word === this.lastWord && decision.word?.openHandAtChin) this.recent = [];
    return decision;
  }
}
