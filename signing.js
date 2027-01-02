// What practice and the camera games have in common: the learner gets a word, signs it, and hears how it went.
import { advise } from './advice.js';
import { keepAwake } from './camera.js';
import { hideGuesses, keepAttempt, showGuesses } from './developer.js';
import { $, announce, setButton } from './elements.js';
import { settings } from './settings.js';
import { howTo, nameOf, text } from './texts.js';

// In milliseconds.
const CELEBRATION = 2600; // when the page goes on by itself
const TAP = 350; // the second tap of two quick ones must not press what has just appeared under the finger

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

// An activity that extends this has:
// steps    for every step of an attempt, what the two buttons at the bottom say and do. style.css moves the rest.
//          "ready", "countdown", "signing", "yes" and "miss" must be there. Another step may look like one of them.
// succeed  is called when the word was signed right
// advance  goes on after a success
export class Signing {
  /** @type {Record<string, { main: any[], second?: any[], look?: string }>} */
  steps = {
    countdown: { main: ['getReady'], second: ['stop', () => this.stop()] },
    signing: { main: ['signNow'], second: ['stop', () => this.stop()] },
  };

  // onChange is called when there is something else to show: another word, or the character comes or goes.
  constructor({ live, demo, onChange }, word) {
    this.live = live;
    this.demo = demo;
    this.onChange = onChange;
    this.word = word; // the one to sign
    this.step = 'ready';
    this.running = null; // the attempt in progress. Stopping sets it to null, and attempt() then ends by itself.
    this.goingOn = undefined; // the timer that goes on by itself after a success
  }

  succeed() {}
  advance() {}

  // What is written under the word before an attempt.
  get instructions() {
    return howTo(this.word);
  }

  // The camera is on, and the learner can begin.
  begin() {
    $('main').focus({ preventScroll: true }); // the button that had it is gone
  }

  leave() {
    this.stop();
  }

  // --- The step ---

  setStep(step) {
    clearTimeout(this.goingOn);
    this.step = step;
    const { main, second, look = step } = this.steps[step];
    document.body.dataset.step = look;
    const hadFocus = [$('main'), $('second')].includes(/** @type {HTMLElement} */ (document.activeElement));
    setButton($('main'), this.unhurried(main));
    setButton($('second'), second && this.unhurried(second));
    $('second').hidden = !second;
    if (hadFocus) $(second && !main[1] ? 'second' : 'main').focus({ preventScroll: true }); // so Space starts, and then stops
    if (step === 'ready' || step === 'yes') $('how').textContent = this.instructions; // no longer what there was to fix
    this.demo.setDetail(look === 'yes' ? 2.5 : 2);
    this.demo.busy = step === 'signing';
  }

  // The same button, that does nothing in its first moment. Stopping is always possible.
  unhurried(/** @type {any[]} */ [label, action]) {
    if (!action || label === 'stop') return [label, action];
    const since = performance.now();
    return [label, () => { if (performance.now() - since > TAP) action(); }];
  }

  trackEvery() {
    if (this.step === 'countdown' || this.step === 'signing') return 0;
    return this.step === 'ready' || this.step === 'miss' ? 1000 : Infinity; // nothing to see during the celebration
  }

  isListening() {
    return this.live.recognizer.recording;
  }

  // --- The word ---

  // Shows a word and waits until the learner is ready.
  chooseWord(word) {
    this.word = word;
    this.stop();
    this.refresh();
    this.onChange();
  }

  refresh() {
    if (this.step === 'ready') this.setStep('ready'); // the other steps only last a moment
    const name = nameOf(this.word);
    $('word-name').textContent = name;
    $('word-en').textContent = this.word.en;
    const parts = name.split(' ').map(part => part.length);
    document.body.style.setProperty('--letters', String(Math.max(...parts)));
    $('real-video').setAttribute('href', `https://www.signasl.org/sign/${this.word.dictionary ?? this.word.id}`);
  }

  // --- An attempt ---

  async attempt() {
    const run = this.running = {};
    const stopped = () => this.running !== run;
    const { word, live } = this;
    keepAwake();
    hideGuesses();

    this.setStep('countdown');
    announce(`${nameOf(word)}. ${text('getReady')}`);
    for (const number of [3, 2, 1]) {
      $('countdown').textContent = String(number);
      await wait(700);
      if (stopped()) return;
    }

    this.setStep('signing');
    announce(text('signNow'));
    const decision = await live.recognizer.record(word, () => $('time-left').classList.add('running'));
    $('time-left').classList.remove('running');
    if (stopped()) return;
    this.running = null;
    if (settings.developer) {
      showGuesses(decision, word);
      keepAttempt(word, decision, live.tracker.brightness);
    }
    if (decision.word === word) this.succeed();
    else this.miss(this.explainMiss(decision));
  }

  stop() {
    hideGuesses();
    this.running = null;
    this.live.recognizer?.cancel();
    this.setStep('ready');
  }

  // Starts an attempt, stops it, or goes on: whatever comes next.
  press() {
    $(this.running ? 'second' : 'main').click();
  }

  // Shows that the word was right, and what there is to say about it.
  celebrate(praise, later = '') {
    this.showSuccess(nameOf(this.word), this.word.en, praise, later);
    this.setStep('yes');
    if (settings.autoNext) this.goingOn = setTimeout(() => this.advance(), CELEBRATION);
    announce(`${nameOf(this.word)}! ${praise} ${later}`.trim());
  }

  showSuccess(name, english, praise, later = '') {
    $('success-name').textContent = `${name}!`;
    $('success-en').textContent = english;
    $('praise').textContent = praise;
    $('later').textContent = later;
    document.body.style.setProperty('--all-letters', String(name.length));
  }

  miss({ seen, fix }) {
    $('missed').textContent = seen;
    $('how').textContent = fix;
    this.setStep('miss');
    announce(`${seen} ${fix}`);
  }

  // What to do about a mistake. `advice` is a key of texts.js, or null when there is nothing to point at.
  adviseOn(advice) {
    return advice ? text(advice) : howTo(this.word);
  }

  // What went wrong, and what to do about it.
  explainMiss(decision) {
    const { word } = this;
    if (decision.noHand) return { seen: text('noHand'), fix: text('noHandFix') };
    if (decision.fps < 6) return { seen: text('tooSlow'), fix: text('tooSlowFix') };
    if (decision.twoHands && !word.twoHands) return { seen: text('twoHands'), fix: text('twoHandsFix') };
    const seen = decision.word ? text('lookedLike', nameOf(decision.word)) : text('almost');
    return { seen, fix: this.adviseOn(advise(decision.frames, word)) };
  }
}
