// Practice: the character shows a word, the learner signs it, and every success becomes a sticker.
import { $ } from './elements.js';
import { Signing } from './signing.js';
import { text } from './texts.js';
import { WORDS } from './words.js';

export class Lesson extends Signing {
  view = 'practice'; // see data-view in index.html

  // `stickerPlace` returns the element that the character flies to after a success.
  constructor(parts, album, stickerPlace) {
    super(parts, WORDS.find(word => !album.has(word)) ?? WORDS[0]);
    this.album = album;
    this.stickerPlace = stickerPlace;
    Object.assign(this.steps, {
      ready: { main: ['ready', () => this.attempt()] },
      yes: { main: ['next', () => this.advance()], second: ['again', () => this.attempt()] },
      collecting: { main: ['next'] },
      miss: { main: ['again', () => this.attempt()], second: ['anotherWord', () => this.chooseWord(this.nextWord())] },
    });
  }

  enter() {
    this.chooseWord(this.wordToLearn());
  }

  get demonstrated() {
    return this.word;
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

  succeed() {
    this.album.add(this.word);
    this.celebrate(text('wellDone'));
  }

  // The character flies into the album as a sticker, and comes back with the next word.
  async advance() {
    this.setStep('collecting');
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) await flyTo(this.stickerPlace());
    if (this.step === 'collecting') this.chooseWord(this.nextWord()); // unless the learner pressed something meanwhile
  }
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
