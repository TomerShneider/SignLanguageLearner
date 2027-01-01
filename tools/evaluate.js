// Measures how well signs are recognised, with the page's own code.
//
//   node tools/evaluate.js recordings.json [more.json ...]
//
// The recordings come from extract_points.py, or from the button on the page that exports the learner's attempts.
// It also answers whether the limits in recognizer.js only fit the recordings they were chosen on: it chooses them
// again on four fifths of the recordings, scores the remaining fifth, and does so for every fifth.
import fs from 'node:fs';
import { PRACTICE_LIMITS } from '../recognizer.js';
import { WORDS } from '../words.js';
import { loadRecognizer, playFreely, practise } from './model.js';

const MISSING = -32768;

// The reverse of encodePoints() in attempts.js.
function decodeFrames(attempt) {
  const bytes = Buffer.from(attempt.points, 'base64');
  const values = Array.from({ length: bytes.length / 2 }, (_, i) => bytes.readInt16LE(i * 2));
  const points = Float32Array.from(values, v => v === MISSING ? NaN : v / 10000);
  const size = points.length / attempt.frames;
  return Array.from({ length: attempt.frames }, (_, i) => points.subarray(i * size, (i + 1) * size));
}

const percent = (items, matches) => items.length ? `${(items.filter(matches).length / items.length * 100).toFixed(1)}%` : '-';
const describe = result => `${result.name}: ${result.practice?.id ?? 'nothing'}`;

async function evaluate(recognizer, attempts) {
  const results = [];
  for (const attempt of attempts) {
    const frames = decodeFrames(attempt);
    const frameTime = 1000 / attempt.fps;
    const asked = WORDS.find(word => word.id === attempt.asked) ?? null; // null: a sign that is not taught
    const decision = await practise(recognizer, asked, frames, frameTime);
    results.push({
      name: attempt.name ?? attempt.asked,
      asked,
      practice: decision.word,
      decision,
      free: await playFreely(recognizer, frames, frameTime),
    });
  }
  return results;
}

function report(results) {
  const taught = results.filter(r => r.asked);
  const others = results.filter(r => !r.asked);
  if (taught.length) {
    const wrongInPractice = taught.filter(r => r.practice !== r.asked);
    console.log(`  taught words (${taught.length} recordings)`);
    console.log(`    practice   right ${percent(taught, r => r.practice === r.asked)}`
      + `   another word ${percent(taught, r => r.practice && r.practice !== r.asked)}`);
    console.log(`    free mode  right ${percent(taught, r => r.free.length === 1 && r.free[0] === r.asked)}`
      + `   another word ${percent(taught, r => r.free.some(word => word !== r.asked))}`);
    console.log(`    missed in practice: ${wrongInPractice.map(describe).join(', ') || 'none'}`);
  }
  if (others.length) {
    const fooled = others.filter(r => r.practice);
    console.log(`  signs that are not taught (${others.length} recordings)`);
    console.log(`    taken for a taught word   practice ${percent(others, r => r.practice)}`
      + `   free mode ${percent(others, r => r.free.length > 0)}`);
    console.log(`    in practice: ${fooled.map(describe).join(', ') || 'none'}`);
  }
}

// --- Do the limits hold on recordings they were not chosen on? ---

const CHOICES = [0.02, 0.05, 0.1, 0.2, 0.3].flatMap(p => [0.3, 0.4, 0.5, 0.6, 0.7, 0.8].map(share => ({ p, share })));

function wordWithLimits({ guesses, twoHands }, limits) {
  const best = guesses[0];
  return best && !twoHands && best.p >= limits.p && best.share >= limits.share ? best.word : null;
}

// A wrong word costs twice as much as a missed one: it teaches a mistake.
function scoreLimits(results, limits) {
  return results.reduce((sum, r) => {
    const word = wordWithLimits(r.decision, limits);
    return sum + (word === r.asked ? 1 : word ? -2 : 0);
  }, 0);
}

function crossValidate(results) {
  const FOLDS = 5;
  const judged = [];
  for (let fold = 0; fold < FOLDS; fold++) {
    const rest = results.filter((_, i) => i % FOLDS !== fold);
    const limits = CHOICES.reduce((best, choice) => scoreLimits(rest, choice) > scoreLimits(rest, best) ? choice : best);
    const held = results.filter((_, i) => i % FOLDS === fold);
    judged.push(...held.map(r => ({ ...r, practice: wordWithLimits(r.decision, limits) })));
    console.log(`  fold ${fold + 1}: chose p ${limits.p}, share ${limits.share}`);
  }
  report(judged);
}

// --- Main ---

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error('Usage: node tools/evaluate.js recordings.json [more.json ...]');
  process.exit(1);
}
const recognizer = await loadRecognizer();
const everything = [];
for (const file of files) {
  const results = await evaluate(recognizer, JSON.parse(fs.readFileSync(file, 'utf8')).tries);
  everything.push(...results);
  console.log(`\n${file}`);
  report(results);
}
console.log('\nAll files together, with limits chosen on other recordings');
console.log(`  in use: p ${PRACTICE_LIMITS.p}, share ${PRACTICE_LIMITS.share}`);
crossValidate(everything);
