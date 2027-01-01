// Loads the recognition model in Node, for the tests and for evaluate.js.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { POINT_COUNT } from '../points.js';
import { Recognizer } from '../recognizer.js';
import { WORDS } from '../words.js';

const root = new URL('..', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root));
export const readJson = path => JSON.parse(read(path).toString());

// ONNX Runtime is a browser script that defines a global `ort`, so it has to run as one.
export async function loadRecognizer() {
  globalThis.require = createRequire(import.meta.url);
  vm.runInThisContext(read('ort/ort.wasm.min.js').toString(), {
    importModuleDynamically: vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER,
  });
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = new URL('ort/', root).href;
  ort.env.wasm.wasmBinary = read('ort/ort-wasm-simd-threaded.wasm');
  const session = await ort.InferenceSession.create(read('signs.onnx'), { executionProviders: ['wasm'] });
  return new Recognizer(session, readJson('labels.json'), WORDS);
}

// Plays frames to practice mode as the camera would, then an empty picture until it decides.
export async function practise(recognizer, asked, frames, frameTime) {
  const empty = emptyFrame();
  const decision = recognizer.record(asked, () => {});
  for (let i = 0; recognizer.recording; i++) await recognizer.push(frames[i] ?? empty, i * frameTime);
  return decision;
}

// Plays frames to free mode. Returns the words it said.
export async function playFreely(recognizer, frames, frameTime) {
  recognizer.reset();
  const said = [];
  for (const [i, frame] of [...frames, ...Array(10).fill(emptyFrame())].entries()) {
    const decision = await recognizer.push(frame, 1000 + i * frameTime);
    if (decision) said.push(decision.word);
  }
  return said;
}

const emptyFrame = () => new Float32Array(POINT_COUNT * 3).fill(NaN);
