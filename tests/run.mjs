// Run with: node tests/run.mjs   (Node 20 or later, nothing to install)
// Feeds every demo to the real model, so the demos, the word list and the recognition cannot drift apart unnoticed.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = new URL('..', import.meta.url), read = p => fs.readFileSync(new URL(p, root)), json = p => JSON.parse(read(p));
globalThis.require ??= createRequire(import.meta.url);
vm.runInThisContext(read('ort/ort.wasm.min.js').toString(), { importModuleDynamically: vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER });
ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = new URL('ort/', root).href; ort.env.wasm.wasmBinary = read('ort/ort-wasm-simd-threaded.wasm');
const { Recognizer, advise, decide, fillHands, lostHands, pack } = await import(new URL('engine.js', root));
const { poseAt, traits } = await import(new URL('figure.js', root));

const demos = json('demos.json'), face = json('tests/face.json'), words = [...read('index.html').toString().matchAll(/^ {2}\['(\w+)', '/gm)].map(m => m[1]);
const session = await ort.InferenceSession.create(Buffer.from(read('bin/signs.txt').toString(), 'base64'), { executionProviders: ['wasm'] });
const rec = new Recognizer(session, json('labels.json'), new Set(words));

// A demo frame as the body tracker would report it. The demos hold no face, so an average one is placed around the nose.
const S = .28;
function tracked(f) {
  const cx = (f[11][0] + f[12][0]) / 2, w = Math.hypot(f[11][0] - f[12][0], f[11][1] - f[12][1]), at = p => ({ x: .5 + (p[0] - cx) / w * S, y: .3 + (p[1] - f[0][1]) / w * S, z: 0 });
  const nose = at(f[0]), hand = i => f[i] ? f.slice(i, i + 21).map(at) : undefined;
  return { faceLandmarks: face.map(([x, y, z]) => ({ x: nose.x + x * S, y: nose.y + y * S, z: z * S })), poseLandmarks: Array.from({ length: 33 }, (_, i) => at(f[Math.min(i, 24)] || f[0])), leftHandLandmarks: hand(25), rightHandLandmarks: hand(46) };
}
async function practise(frames) {
  rec.reset(); let out, t = 0; rec.record(() => {}).then(r => out = r);
  for (const f of frames) { if (rec.rec) await rec.push(f, t); t += 50; }
  while (rec.rec) { await rec.push({ ...frames.at(-1), rightHandLandmarks: undefined, leftHandLandmarks: undefined }, t); t += 50; }
  await new Promise(r => setTimeout(r)); return out;
}

let failed = 0;
const test = async (name, fn) => { try { await fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message); } };

await test('every word has a demo', () => { assert.ok(words.length >= 15); for (const w of words) assert.ok(demos[w]?.length > 3, w); });
for (const w of words) await test(`the ${w} demo is recognised as ${w}`, async () => {
  const r = await practise(demos[w].map(tracked));
  assert.equal(r.word, w, `got ${r.word}, saw ${r.top.slice(0, 3).map(g => g.word + ' ' + g.p.toFixed(2))}`);
  assert.equal(advise(r.frames, w), null);
});
await test('a held hand is told to move', () => { for (const w of ['please', 'happy', 'sleep']) { const f = pack(tracked(demos[w][demos[w].length >> 1])); assert.equal(advise(Array(20).fill(f), w), 'still', w); } });
await test('a hand at the chin is told to go up for DAD', () => assert.equal(advise(demos.mom.map(f => pack(tracked(f))), 'dad'), 'low'));
await test('a two-handed sign is not taken for a one-handed word', () => {
  const both = demos.mom.map(f => { const r = tracked(f); r.leftHandLandmarks = r.rightHandLandmarks; return pack(r); });
  assert.equal(decide([{ word: 'mom', p: .9 }], new Set(words), .05, .5, both).word, null);
});
await test('a lost hand is put back only on a wrist nearby', () => {
  const r = tracked(demos.mom[5]), h = r.rightHandLandmarks; r.rightHandLandmarks = undefined; r.poseLandmarks[16] = { ...h[0] };
  assert.deepEqual(lostHands(r).map(s => s[0]), ['rightHandLandmarks']);
  fillHands(r, [h.map(p => ({ ...p, x: p.x + .4 }))]); assert.equal(r.rightHandLandmarks, undefined);
  fillHands(r, [h]); assert.equal(r.rightHandLandmarks, h);
});
await test('nothing in view gives no word', async () => { const none = { poseLandmarks: undefined }; assert.equal((await practise(Array(30).fill(none))).why, 'hand'); });
await test('the drawing always has a full pose', () => {
  for (const w of words) { traits(demos[w]); for (let t = 0; t < 8; t += .03) { const f = poseAt(demos[w], w, t, 11); assert.equal(f.length, 67); for (const p of f) if (p) assert.ok(p.every(Number.isFinite), w + ' ' + t); } }
});
console.log(failed ? `\n${failed} failed` : '\nall passed'); process.exit(failed ? 1 : 0);
