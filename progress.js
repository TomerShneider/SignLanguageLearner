// What the learner remembers: which words were signed without a hint, and when to ask for each again.
// The browser remembers it. A word that is remembered comes back after more and more days.
const DAYS = [1, 3, 7, 14, 30];

// A number for the current day, where the learner is.
function today() {
  const now = new Date();
  return Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / 86_400_000);
}

export class Progress {
  constructor() {
    this.words = load(); // id -> { gold, times: how often in a row it was remembered, due: a day }
  }

  // Was it ever signed from memory?
  isGold(word) {
    return this.words[word.id]?.gold === true;
  }

  // Is it time to ask for it? A word that was never asked for is always due.
  // So is one with a day too far away: the clock was wrong when it was set.
  isDue(word) {
    const due = this.words[word.id]?.due ?? 0;
    return due <= today() || due > today() + DAYS.at(-1);
  }

  // Signed without a hint. Returns in how many days it comes back, or null when it was asked for before its time:
  // that is good practice, but it says nothing about remembering for long.
  remember(word) {
    const { times = 0, due = 0 } = this.words[word.id] ?? {};
    const wasDue = this.isDue(word);
    const days = DAYS[Math.min(times, DAYS.length - 1)];
    this.words[word.id] = wasDue ? { gold: true, times: times + 1, due: today() + days } : { gold: true, times, due };
    save(this.words);
    return wasDue ? days : null;
  }

  // Needed a hint, so it starts again from the shortest time. The gold stays.
  forget(word) {
    if (!this.isDue(word)) return;
    this.words[word.id] = { gold: this.isGold(word), times: 0, due: today() };
    save(this.words);
  }
}

// The browser may block storage, or hold something damaged. Every word is then simply asked for again.
function load() {
  try {
    const words = JSON.parse(localStorage.getItem('remembered'));
    const isSound = word => Number.isInteger(word?.times) && word.times >= 0 && Number.isInteger(word.due);
    return Object.fromEntries(Object.entries(words ?? {}).filter(([, word]) => isSound(word)));
  } catch {
    return {};
  }
}

function save(words) {
  try {
    localStorage.setItem('remembered', JSON.stringify(words));
  } catch {
    // Remembered until the page is closed.
  }
}
