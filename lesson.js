// Practice: the character shows a word, the learner signs it, and every success becomes a sticker.
import { advise } from './advice.js';
import { keepAwake } from './camera.js';
import { hideGuesses, keepAttempt, showGuesses } from './developer.js';
import { $, announce, setButton } from './elements.js';
import { settings } from './settings.js';
import { howTo, nameOf, text } from './texts.js';
import { WORDS } from './words.js';

const CELEBRATION = 2600; // milliseconds, when the page goes on by itself

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

export class Lesson {
  view = 'practice'; // see data-view in index.html

  // The step of an attempt decides what the two buttons at the bottom say and do. style.css moves the rest.
  steps = {
    ready: { main: ['ready', () => this.attempt()] },
    countdown: { main: ['getReady'], second: ['stop', () => this.stop()] },
    signing: { main: ['signNow'], second: ['stop', () => this.stop()] },
    yes: { main: ['next', () => this.collect()], second: ['again', () => this.attempt()] },
    collecting: { main: ['next'] },
    miss: { main: ['again', () => this.attempt()], second: ['anotherWord', () => this.chooseWord(this.nextWord())] },
  };

  // onWord is called when there is another word to show. `stickerPlace` returns the element that the character
  // flies to after a success.
  constructor({ live, demo, album, onWord, stickerPlace }) {
    this.onWord = onWord;
    this.live = live;
    this.demo = demo;
    this.album = album;
    this.stickerPlace = stickerPlace;
    this.step = 'ready';
    this.running = null; // the attempt in progress. Stopping sets it to null, and attempt() then ends by itself.
    this.goingOn = undefined; // the timer that goes on by itself after a success
    this.word = this.nextWord(); // the one being practised
  }

  enter() {
    this.chooseWord(this.wordToLearn());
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
    document.body.dataset.step = step;
    const { main, second } = this.steps[step];
    const hadFocus = [$('main'), $('second')].includes(/** @type {HTMLElement} */ (document.activeElement));
    setButton($('main'), main);
    setButton($('second'), second);
    $('second').hidden = !second;
    if (hadFocus) $(second && !main[1] ? 'second' : 'main').focus({ preventScroll: true }); // so Space starts, and then stops
    if (step === 'ready' || step === 'yes') $('how').textContent = howTo(this.word); // no longer what there was to fix
    this.demo.setDetail(step === 'yes' ? 2.5 : 2);
    this.demo.busy = step === 'signing';
  }

  trackEvery() {
    if (this.step === 'countdown' || this.step === 'signing') return 0;
    return this.step === 'ready' || this.step === 'miss' ? 1000 : Infinity; // nothing to see during the celebration
  }

  isListening() {
    return this.live.recognizer.recording;
  }

  // --- Words ---

  // Shows a word and waits until the learner is ready.
  chooseWord(word) {
    this.word = word;
    this.stop();
    this.refresh();
    this.onWord();
  }

  get demonstrated() {
    return this.word;
  }

  refresh() {
    if (this.step === 'ready') this.setStep('ready'); // the other steps only last a moment
    const name = nameOf(this.word);
    for (const place of ['word', 'success']) {
      $(`${place}-name`).textContent = name;
      $(`${place}-en`).textContent = this.word.en;
    }
    $('success-name').append('!');
    const parts = name.split(' ').map(part => part.length);
    document.body.style.setProperty('--letters', String(Math.max(...parts)));
    document.body.style.setProperty('--all-letters', String(name.length));
    $('real-video').setAttribute('href', `https://www.signasl.org/sign/${this.word.dictionary ?? this.word.id}`);
  }

  // The next word in the list that was not learned yet, or simply the next one when all the others were.
  nextWord() {
    const start = WORDS.indexOf(this.word) + 1;
    const following = [...WORDS.slice(start), ...WORDS.slice(0, start)].filter(word => word !== this.word);
    return following.find(word => !this.album.has(word)) ?? following[0];
  }

  // What to begin with after a break.
  wordToLearn() {
    return this.album.has(this.word) ? this.nextWord() : this.word;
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
    else this.miss(explainMiss(decision, word));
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

  succeed() {
    this.album.add(this.word);
    this.setStep('yes');
    if (settings.autoNext) this.goingOn = setTimeout(() => this.collect(), CELEBRATION);
    announce(`${nameOf(this.word)}! ${text('wellDone')}`);
  }

  miss({ seen, fix }) {
    $('missed').textContent = seen;
    $('how').textContent = fix;
    this.setStep('miss');
    announce(`${seen} ${fix}`);
  }

  // The character flies into the album as a sticker, and comes back with the next word.
  async collect() {
    this.setStep('collecting');
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) await flyTo(this.stickerPlace());
    if (this.step === 'collecting') this.chooseWord(this.nextWord()); // unless the learner pressed something meanwhile
  }
}

// What went wrong, and what to do about it.
function explainMiss(decision, word) {
  if (decision.noHand) return { seen: text('noHand'), fix: text('noHandFix') };
  if (decision.fps < 6) return { seen: text('tooSlow'), fix: text('tooSlowFix') };
  if (decision.twoHands && !word.twoHands) return { seen: text('twoHands'), fix: text('twoHandsFix') };
  const seen = decision.word ? text('lookedLike', nameOf(decision.word)) : text('almost');
  const advice = advise(decision.frames, word);
  return { seen, fix: advice ? text(advice) : howTo(word) };
}

// --- The flight into the album ---

// Where an element is on the screen of the lesson when nothing is moving, even if it is moving now.
function placeOf(element) {
  const place = { left: 0, top: 0 };
  for (let part = element; part !== $('demo').offsetParent; part = part.offsetParent) {
    place.left += part.offsetLeft;
    place.top += part.offsetTop;
  }
  return place;
}

async function flyTo(target) {
  const SIZE = 0.2; // at the end of the flight
  const goal = placeOf(target);
  const right = goal.left + target.offsetWidth / 2 - $('demo').offsetWidth / 2;
  const down = goal.top + target.offsetHeight - $('demo').offsetParent.clientHeight; // it is placed by its feet
  const flight = $('demo').animate([
    { transform: getComputedStyle($('demo')).transform },
    { transform: `translate(${right}px, ${down}px) scale(${SIZE})`, opacity: 1, offset: 0.85 },
    { transform: `translate(${right}px, ${down}px) scale(${SIZE})`, opacity: 0 },
  ], { duration: 800, easing: 'cubic-bezier(.5, 0, .2, 1)' });
  await flight.finished;
  $('demo').animate([{ opacity: 0 }, { opacity: 1 }], 400);
}
