// Feeds every demo to the real model, so the demos, the words and the recognition cannot drift apart unnoticed.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { test } from 'node:test';
import { advise } from '../advice.js';
import { BIG_FILES } from '../download.js';
import { describe, poseAt, turnInto } from '../character/movement.js';
import { holdsOpenHandAtChin } from '../openhand.js';
import { NOSE, POINT_COUNT, RIGHT_HAND, toFrame } from '../points.js';
import { Recognizer, decide } from '../recognizer.js';
import { loadRecognizer, playFreely, practise, readJson } from '../tools/model.js';
import { DARK, brightnessOf, fillHands, lostHands } from '../tracker.js';
import { WORDS } from '../words.js';

const FRAME_TIME = 50;
const demos = readJson('demos.json');
const labels = readJson('labels.json');
const averageFace = readJson('tests/face.json');
const recognizer = await loadRecognizer();
const wordOf = id => WORDS.find(word => word.id === id);

// A demo frame, in the form the tracker would return it. The demos hold no face, so an average one is put around the nose.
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
const framesOf = id => demos[id].map(pose => toFrame(asTracked(pose)));

test('every word is complete, and uses signs that the model knows', () => {
  for (const word of WORDS) {
    for (const sign of [word.id, ...(word.alsoSeenAs ?? [])]) assert.ok(labels.includes(sign), sign);
    assert.ok(word.en && word.he && word.how.he && word.how.en, word.id);
    assert.match(word.fingers, /^[01-]{4}$/, word.id);
    assert.ok(word.palm[0] < word.palm[1], word.id);
    assert.ok(demos[word.id], word.id);
  }
});

test('the sizes and versions of the big files are right', async () => {
  for (const { path, size, version } of BIG_FILES) {
    const content = await fs.readFile(new URL(`../${path}`, import.meta.url));
    const hash = createHash('sha256').update(content).digest('hex').slice(0, 8);
    assert.deepEqual({ size, version }, { size: content.length, version: hash }, path);
  }
});

for (const word of WORDS) {
  test(`the ${word.en} demo is recognised, with nothing to fix`, async () => {
    const decision = await practise(recognizer, word, framesOf(word.id), FRAME_TIME);
    assert.equal(decision.word?.id, word.id);
    assert.equal(advise(decision.frames, word), null);
  });
}

test('the model gets a frame halfway between every two', async () => {
  let sent;
  const session = {
    inputNames: ['inputs'],
    outputNames: ['outputs'],
    run: async ({ inputs }) => {
      sent = inputs;
      return { outputs: { data: labels.map(() => 0) } };
    },
  };
  const frameAt = x => toFrame({ poseLandmarks: [{ x, y: 0, z: 0 }] });
  await new Recognizer(session, labels, WORDS).score([frameAt(0.25), frameAt(0.75)]);
  assert.deepEqual(sent.dims, [3, POINT_COUNT, 3]);
  const noses = [0, 1, 2].map(i => sent.data[(i * POINT_COUNT + NOSE) * 3]);
  assert.deepEqual(noses, [0.25, 0.5, 0.75]);
  assert.ok(Number.isNaN(sent.data[(POINT_COUNT + RIGHT_HAND) * 3])); // no hand is made up
});

test('free mode says a word again only after the hand went down', async () => {
  const frames = framesOf('dad');
  const held = Array(150).fill(frames.at(-1)); // 10 seconds
  const resting = Array(25).fill(toFrame({ ...asTracked(demos.dad[0]), rightHandLandmarks: undefined }));
  const said = await playFreely(recognizer, [...frames, ...held, ...resting, ...frames, ...held], 67);
  assert.deepEqual(said.map(word => word.id), ['dad', 'dad']);
});

test('a cancelled attempt ends without a decision', async () => {
  const attempt = recognizer.record(null, () => {});
  await recognizer.push(framesOf('mom')[0], 0);
  recognizer.cancel();
  assert.equal(await attempt, null);
  assert.equal(recognizer.recording, false);
});

test('without anyone in view there is no word', async () => {
  const decision = await practise(recognizer, null, [], FRAME_TIME);
  assert.equal(decision.noHand, true);
});

test('a hand that is held still is told to move', () => {
  for (const id of ['please', 'happy', 'sleep']) {
    const frames = framesOf(id);
    const held = Array(20).fill(frames[frames.length >> 1]);
    assert.equal(advise(held, wordOf(id)), 'handStill', id);
  }
});

test('a hand at the chin is told to go up for DAD', () => {
  assert.equal(advise(framesOf('mom'), wordOf('dad')), 'handLow');
});

test('only MOM is an open hand at the chin', () => {
  for (const word of WORDS) {
    const held = Array(20).fill(framesOf(word.id).at(-1));
    assert.equal(holdsOpenHandAtChin([...framesOf(word.id), ...held], FRAME_TIME), word.id === 'mom', word.id);
  }
});

test('MOM is accepted even when the model is not sure, but only when the learner was asked for it', async () => {
  const unsure = new Recognizer(null, labels, WORDS);
  unsure.score = async () => Object.fromEntries(labels.map(label => [label, label === 'drink' ? 0.9 : 0.0001]));
  const signAgain = asked => practise(unsure, wordOf(asked), framesOf('mom'), FRAME_TIME);
  const decision = await signAgain('mom');
  assert.equal(decision.word.id, 'mom');
  assert.equal(decision.correctedTo.id, 'mom');
  assert.equal((await signAgain('drink')).word.id, 'drink');
});

test('free mode hears the word after MOM, even when the hand does not go down between them', async () => {
  const held = Array(15).fill(framesOf('mom').at(-1));
  for (const next of ['dad', 'bye', 'no']) {
    const nextHeld = Array(25).fill(framesOf(next).at(-1));
    const frames = [...framesOf('mom'), ...held, ...framesOf(next), ...nextHeld];
    const said = await playFreely(recognizer, frames, FRAME_TIME);
    assert.deepEqual(said.map(word => word.id), ['mom', next]);
  }
});

test('a hand lying on its side is told to point up for MOM', () => {
  const lying = demos.mom.map(pose => {
    const [thumbX, thumbY] = pose[25 + 4]; // the thumb stays at the chin, and the hand turns around it
    return pose.map(([x, y], i) => i < 25 ? [x, y] : [thumbX + (y - thumbY), thumbY - (x - thumbX)]);
  });
  assert.equal(advise(lying.map(pose => toFrame(asTracked(pose))), wordOf('mom')), 'fingersUp');
});

test('a two-handed sign does not pass for a one-handed word', () => {
  const frames = demos.mom.map(pose => {
    const tracked = asTracked(pose);
    return toFrame({ ...tracked, leftHandLandmarks: tracked.rightHandLandmarks });
  });
  const scores = Object.fromEntries(labels.map(label => [label, label === 'mom' ? 1 : 0]));
  const decision = decide(scores, WORDS, { p: 0.05, share: 0.5 }, frames);
  assert.equal(decision.twoHands, true);
  assert.equal(decision.word, null);
});

test('a hand that was found again goes only to a wrist nearby', () => {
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

test('a person lit in front of a black wall is not taken for a dark room', () => {
  const grey = level => [level, level, level, 255];
  const picture = (share, level) => Array.from({ length: 256 }, (_, i) => grey(i < 256 * share ? level : 0)).flat();
  assert.ok(brightnessOf(picture(0.05, 100)) > DARK);
  assert.ok(brightnessOf(picture(1, 30)) < DARK);
});

test('the character turns from one word into another without a jump', () => {
  const shownAt = (id, seconds) => {
    return { pose: poseAt(demos[id], seconds, 11), traits: describe(demos[id]) };
  };
  const from = shownAt('hungry', 1), to = shownAt('dad', 0.4);
  const close = (a, b) => a.pose.flat().every((value, i) => Math.abs(value - b.pose.flat()[i]) < 1e-9);
  assert.ok(close(turnInto(from, to, 0), from));
  assert.ok(close(turnInto(from, to, 1), to));
  assert.equal(turnInto(from, to, 1).traits.zoom, to.traits.zoom);
});

test('the drawing has a complete pose at every moment', () => {
  for (const word of WORDS) {
    const frames = demos[word.id];
    const { headSize, zoom } = describe(frames);
    assert.ok(zoom > 0.5 && zoom <= 1, word.id);
    assert.ok(headSize >= 1 && headSize <= 1.25, word.id);
    for (let seconds = 0; seconds < 8; seconds += 0.03) {
      const pose = poseAt(frames, seconds, 11, word.repeat);
      assert.equal(pose.length, 46);
      assert.ok(pose.flat().every(Number.isFinite), `${word.id} after ${seconds} seconds`);
    }
  }
});
