// Free mode: the learner signs anything, and the words that were recognised are collected.
import { drawStill } from './album.js';
import { hideGuesses, showGuesses } from './developer.js';
import { $, announce } from './elements.js';
import { look, settings } from './settings.js';
import { nameOf } from './texts.js';

export class FreeMode {
  view = 'free'; // see data-view in index.html
  demonstrated = null; // the learner signs without an example

  constructor(live, demo) {
    this.live = live;
    this.demo = demo;
    this.said = []; // words
    $('clear-said').onclick = () => {
      this.said = [];
      this.refresh();
    };
  }

  enter() {
    this.refresh();
  }

  // The camera is on, and the learner can begin.
  begin() {
    this.live.recognizer.reset();
    $('go-home').focus({ preventScroll: true }); // the button that had it is gone
  }

  leave() {
    hideGuesses();
  }

  trackEvery() {
    return 0;
  }

  isListening() {
    return true;
  }

  hear(decision) {
    this.said.push(decision.word);
    announce(nameOf(decision.word));
    if (settings.developer) showGuesses(decision);
    this.refresh();
  }

  refresh() {
    $('how-to-speak').hidden = this.said.length > 0;
    $('clear-said').hidden = this.said.length === 0;
    $('said-words').replaceChildren(...this.said.map(word => {
      const item = document.createElement('div');
      item.innerHTML = `<canvas width="290" height="320"></canvas>
        <b>${nameOf(word)}</b><span class="english" lang="en">${word.en}</span>`;
      if (this.demo.recordings) drawStill(item.querySelector('canvas'), word, this.demo.recordings, look());
      return item;
    }));
    $('said-words').lastElementChild?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}
