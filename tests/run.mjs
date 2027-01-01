// Run with: node tests/run.mjs   (Node 22 or later, nothing to install)
// Feeds every demo to the real model, so the demos, the words and the recognition cannot drift apart unnoticed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { ADVICE, advise } from '../advice.js';
import { describe, poseAt } from '../figure.js';
import { toFrame } from '../points.js';
import { Recognizer, decide } from '../recognizer.js';
import { fillHands, lostHands } from '../tracker.js';
import { WORDS } from '../words.js';

const root = new URL('..', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root));
const readJson = path => JSON.parse(read(path));
const wordOf = id => WORDS.find(word => word.id === id);

// ONNX Runtime is a browser script that defines a global `ort`, so run it as one.
globalThis.require = createRequire(import.meta.url);
vm.runInThisContext(read('ort/ort.wasm.min.js').toString(), {
  importModuleDynamically: vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER,
});
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = new URL('ort/', root).href;
ort.env.wasm.wasmBinary = read('ort/ort-wasm-simd-threaded.wasm');

const demos = readJson('demos.json');
const labels = readJson('labels.json');
const session = await ort.InferenceSession.create(read('signs.onnx'), { executionProviders: ['wasm'] });
const recognizer = new Recognizer(session, labels, WORDS);

// A demo frame, in the form the tracker would return it. The demos hold no face, so an average one is put around the nose.
const averageFace = readJson('tests/face.json');
function asTracked(pose) {
  const SCALE = 0.28; // the width of the shoulders in the picture
  const [nose, left, right] = [pose[0], pose[11], pose[12]];
  const centre = (left[0] + right[0]) / 2;
  const width = Math.hypot(left[0] - right[0], left[1] - right[1]);
  const place = ([x, y]) => ({ x: 0.5 + (x - centre) / width * SCALE, y: 0.3 + (y - nose[1]) / width * SCALE, z: 0 });
  const placedNose = place(nose);
  return {
    faceLandmarks: averageFace.map(([x, y, z]) => ({ x: placedNose.x + x * SCALE, y: placedNose.y + y * SCALE, z: z * SCALE })),
    poseLandmarks: Array.from({ length: 33 }, (_, i) => place(pose[Math.min(i, 24)])), // the demos have no legs
    rightHandLandmarks: pose.slice(25).map(place),
  };
}

// Plays the frames to practice mode, then lowers the hand until it decides.
async function practise(trackedFrames) {
  let decision, time = 0;
  recognizer.record(() => {}).then(result => { decision = result; });
  const handDown = { ...trackedFrames.at(-1), rightHandLandmarks: undefined };
  for (let i = 0; recognizer.recording; i++) {
    await recognizer.push(trackedFrames[i] ?? handDown, time);
    time += 50;
  }
  await null; // lets the promise above deliver
  return decision;
}

let failures = 0;
async function test(name, check) {
  try {
    await check();
    console.log(`ok    ${name}`);
  } catch (error) {
    failures++;
    console.log(`FAIL  ${name}\n      ${error.message}`);
  }
}

await test('every word is complete, and uses signs that the model knows', () => {
  for (const word of WORDS) {
    for (const sign of [word.id, ...(word.alsoSeenAs ?? [])]) assert.ok(labels.includes(sign), sign);
    assert.ok(word.en && word.he && word.how, word.id);
    assert.match(word.fingers, /^[01-]{4}$/, word.id);
    assert.ok(word.palm[0] < word.palm[1], word.id);
    assert.ok(demos[word.id], word.id);
  }
});

for (const word of WORDS) {
  await test(`the ${word.en} demo is recognised, with nothing to fix`, async () => {
    const decision = await practise(demos[word.id].map(asTracked));
    assert.equal(decision.word?.id, word.id);
    assert.equal(advise(decision.frames, word), null);
  });
}

await test('free mode says a word once, even while the hand stays up', async () => {
  const frames = demos.dad.map(asTracked);
  const heldAtTheEnd = Array(20).fill(frames.at(-1));
  const said = [];
  recognizer.reset();
  let time = 1000;
  for (const tracked of [...frames, ...heldAtTheEnd]) {
    const decision = await recognizer.push(tracked, time);
    if (decision) said.push(decision.word.id);
    time += 67;
  }
  assert.deepEqual(said, ['dad']);
});

await test('a cancelled attempt ends without a decision', async () => {
  const attempt = recognizer.record(() => {});
  await recognizer.push(asTracked(demos.mom[0]), 0);
  recognizer.cancel();
  assert.equal(await attempt, null);
  assert.equal(recognizer.recording, false);
});

await test('a hand that is held still is told to move', () => {
  for (const id of ['please', 'happy', 'sleep']) {
    const middle = demos[id][demos[id].length >> 1];
    const held = Array(20).fill(toFrame(asTracked(middle)));
    assert.equal(advise(held, wordOf(id)), ADVICE.still, id);
  }
});

await test('a hand at the chin is told to go up for DAD', () => {
  const frames = demos.mom.map(pose => toFrame(asTracked(pose)));
  assert.equal(advise(frames, wordOf('dad')), ADVICE.low);
});

await test('a two-handed sign does not pass for a one-handed word', () => {
  const frames = demos.mom.map(pose => {
    const tracked = asTracked(pose);
    return toFrame({ ...tracked, leftHandLandmarks: tracked.rightHandLandmarks });
  });
  const scores = Object.fromEntries(labels.map(label => [label, label === 'mom' ? 1 : 0]));
  const decision = decide(scores, WORDS, { p: 0.05, share: 0.5 }, frames);
  assert.equal(decision.twoHands, true);
  assert.equal(decision.word, null);
});

await test('a hand that was found again goes only to a wrist nearby', () => {
  const tracked = asTracked(demos.mom[5]);
  const hand = tracked.rightHandLandmarks;
  tracked.rightHandLandmarks = undefined;
  tracked.poseLandmarks[16] = hand[0];
  assert.deepEqual(lostHands(tracked).map(side => side.key), ['rightHandLandmarks']);

  fillHands(tracked, [hand.map(p => ({ ...p, x: p.x + 0.4 }))]);
  assert.equal(tracked.rightHandLandmarks, undefined);
  fillHands(tracked, [hand]);
  assert.equal(tracked.rightHandLandmarks, hand);
});

await test('without anyone in view there is no word', async () => {
  const decision = await practise([{}]);
  assert.equal(decision.noHand, true);
});

await test('the drawing has a complete pose at every moment', () => {
  for (const word of WORDS) {
    const frames = demos[word.id];
    describe(frames);
    for (let seconds = 0; seconds < 8; seconds += 0.03) {
      const pose = poseAt(frames, seconds, 11, word.repeat);
      assert.equal(pose.length, 46);
      assert.ok(pose.flat().every(Number.isFinite), `${word.id} after ${seconds} seconds`);
    }
  }
});

console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
