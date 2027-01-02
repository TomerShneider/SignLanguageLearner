// The game "from memory": the learner sees only a word, and signs it without the character.
// Without a hint its sticker turns to gold, and the word comes back after some days: see progress.js.
import { hideGuesses } from './developer.js';
import { $, announce } from './elements.js';
import { Signing } from './signing.js';
import { howTo, text } from './texts.js';
import { WORDS } from './words.js';

const ROUND = 8; // words
const TELLING = ['openFingers', 'closeHand', 'foldRing']; // advice that gives the sign away: what the hand looks like

function shuffled(list) {
  return list.map(item => ({ item, place: Math.random() })).sort((a, b) => a.place - b.place).map(({ item }) => item);
}

export class Recall extends Signing {
  view = 'recall'; // see data-view in index.html

  // onGold is called when a sticker turned to gold. `greeting` is the word that the character shows at the end.
  constructor(parts, { album, progress, onGold, goHome, greeting }) {
    super(parts, WORDS[0]);
    this.album = album;
    this.progress = progress;
    this.onGold = onGold;
    this.greeting = greeting;
    this.round = [this.word]; // the words of this round
    this.at = 0; // and the place in it
    this.hinted = false; // the character helped with this word
    this.alone = new Set(); // those that were signed without a hint
    Object.assign(this.steps, {
      ready: { main: ['ready', () => this.attempt()], second: ['hint', () => this.hint()] },
      yes: { main: ['next', () => this.advance()], second: ['home', goHome] },
      miss: { main: ['again', () => this.attempt()], second: ['hint', () => this.hint()] },
      finished: { look: 'yes', main: ['anotherRound', () => this.enter()], second: ['home', goHome] },
    });
  }

  // The words that wait to be asked for.
  get due() {
    return WORDS.filter(word => this.album.has(word) && this.progress.isDue(word));
  }

  // Starts a round. When no word is due, any learned word is good practice.
  enter() {
    const { due } = this;
    const words = due.length ? due : WORDS.filter(word => this.album.has(word));
    this.round = shuffled(words.length ? words : [WORDS[0]]).slice(0, ROUND);
    this.at = 0;
    this.alone.clear();
    this.ask();
  }

  // A word that was signed is not asked for again when the learner only looks at the settings.
  leave() {
    const wasSigned = this.step === 'yes';
    if (this.step === 'finished') return;
    super.leave();
    if (wasSigned) this.goOn();
  }

  ask() {
    this.hinted = false;
    this.chooseWord(this.round[this.at]);
  }

  setStep(step) {
    super.setStep(step);
    if (this.hinted && (step === 'ready' || step === 'miss')) $('second').hidden = true; // the hint is there already
    this.demo.golden = step === 'yes' && !this.hinted;
    document.body.toggleAttribute('data-golden', this.demo.golden);
    document.body.toggleAttribute('data-hinted', this.hinted);
  }

  get demonstrated() {
    if (this.step === 'finished') return this.greeting;
    return this.hinted || this.step === 'yes' ? this.word : null;
  }

  get instructions() {
    return this.hinted ? howTo(this.word) : text('withoutCharacter');
  }

  adviseOn(advice) {
    if (!this.hinted && (!advice || TELLING.includes(advice))) return text('againOrHint');
    return super.adviseOn(advice);
  }

  refresh() {
    super.refresh();
    $('round').textContent = text('collected', this.at + 1, this.round.length);
  }

  hint() {
    this.hinted = true;
    this.progress.forget(this.word);
    this.setStep('ready');
    this.onChange();
  }

  succeed() {
    const { word } = this;
    if (this.hinted) {
      const comesBack = !this.round.slice(this.at + 1).includes(word) && this.round.indexOf(word) === this.at;
      if (comesBack) this.round.push(word); // once more at the end, and not without end
      this.celebrate(text('withHint'), text(comesBack ? 'backSoon' : 'backNextRound'));
    } else {
      const wasGold = this.progress.isGold(word);
      const days = this.progress.remember(word);
      this.alone.add(word);
      this.onGold();
      this.celebrate(text(wasGold ? 'rememberedAgain' : 'turnedToGold'), days ? text('backIn', days) : '');
    }
    this.onChange();
  }

  advance() {
    this.goOn();
    if (this.step === 'finished') announce(`${$('success-name').textContent} ${$('praise').textContent}`);
  }

  goOn() {
    if (this.at < this.round.length - 1) {
      this.at++;
      this.ask();
    } else this.finish();
  }

  finish() {
    hideGuesses();
    this.hinted = false;
    this.showSuccess(text('roundFinished'), '', text('rememberedAlone', this.alone.size, new Set(this.round).size));
    this.setStep('finished');
    this.onChange();
  }
}
