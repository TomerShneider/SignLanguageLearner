// The album: every word that was signed right becomes a sticker. The browser remembers them.
import { poseAt } from './character/movement.js';
import { drawSticker } from './character/sticker.js';
import { nameOf, text } from './texts.js';

const DETAIL = 0.8; // pixels for each point of the drawing. The stickers are small.

export class Album {
  // onChoose is called with the word whose sticker was pressed. isGold tells which words have a golden one.
  constructor(container, words, onChoose, isGold) {
    this.words = words;
    this.isGold = isGold;
    this.learned = load(); // ids of words
    this.stickers = new Map(words.map(word => {
      const button = document.createElement('button');
      button.innerHTML = `<canvas width="${290 * DETAIL}" height="${320 * DETAIL}"></canvas><span></span>`;
      button.onclick = () => onChoose(word);
      container.append(button);
      return [word, button];
    }));
    this.refresh();
  }

  stickerOf(word) {
    return this.stickers.get(word);
  }

  has(word) {
    return this.learned.has(word.id);
  }

  get count() {
    return this.words.filter(word => this.has(word)).length;
  }

  add(word) {
    this.learned.add(word.id);
    save(this.learned);
    this.refresh();
  }

  // Names the stickers, and shows only the shape of those that are still missing.
  refresh() {
    for (const [word, button] of this.stickers) {
      button.classList.toggle('missing', !this.has(word));
      button.querySelector('span').textContent = nameOf(word);
      const label = !this.has(word) ? null : this.isGold(word) ? 'hasGoldenSticker' : 'hasSticker';
      button.setAttribute('aria-label', label ? text(label, nameOf(word)) : nameOf(word));
    }
  }

  // `recordings` are those of the demo.
  draw(recordings, look) {
    this.words.forEach((word, i) => {
      drawStill(this.stickerOf(word).querySelector('canvas'), word, recordings, { ...look, shirt: i, golden: this.isGold(word) });
    });
  }
}

// The most telling moment of a word's demo.
export function drawStill(canvas, word, recordings, look) {
  const { frames, traits } = recordings.get(word.id);
  const pose = frames[Math.floor(frames.length * (word.still ?? 0.5))];
  drawSticker(canvas.getContext('2d'), pose, traits, { ...look, mood: word.mood });
}

// The character with its arms down.
export function drawResting(canvas, { frames, traits }) {
  drawSticker(canvas.getContext('2d'), poseAt(frames, 0, 1), traits, {});
}

// The browser may block storage, or hold something damaged. The album then simply starts empty.
function load() {
  try {
    return new Set(JSON.parse(localStorage.getItem('signs-done')));
  } catch {
    return new Set();
  }
}

function save(learned) {
  try {
    localStorage.setItem('signs-done', JSON.stringify([...learned]));
  } catch {
    // Remembered until the page is closed.
  }
}
