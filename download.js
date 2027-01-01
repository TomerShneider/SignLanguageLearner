// Loads the files that the recognition needs. They are big, so the browser keeps them, and the next visit starts at once.

// The recognition model, and everything MediaPipe needs that is too big to load unnoticed.
// A file that changed gets a new version, so that nobody keeps the old one. `npm test` checks the sizes and versions.
export const BIG_FILES = [
  { path: 'signs.onnx', size: 11277689, version: '0be4b716' },
  { path: 'ort/ort-wasm-simd-threaded.wasm', size: 14848852, version: '4b884c20' },
  { path: 'mp/holistic_solution_simd_wasm_bin.wasm', size: 6511073, version: '8c38692b' },
  { path: 'mp/holistic_solution_packed_assets.data', size: 16877755, version: '743ef881' },
  { path: 'mp/pose_landmark_full.tflite', size: 6440512, version: 'e9a5c5cb' },
  { path: 'mp/hands_solution_simd_wasm_bin.wasm', size: 6026259, version: '78ef7eb8' },
  { path: 'mp/hands_solution_packed_assets.data', size: 4326731, version: 'bdce7b66' },
  { path: 'mp/hand_landmark_full.tflite', size: 5478688, version: '8c026882' },
];

const STUCK = 15_000; // give up on a connection that brought nothing for this many milliseconds
const TRIES = 3;

export async function fetchJson(path) {
  return (await fetchOrThrow(path)).json();
}

// Returns a map from the path of each big file to a local URL that the libraries can load from.
// Calls onProgress with the part that has arrived, from 0 to 1. A file that arrived is not loaded again in the next try.
export async function loadBigFiles(onProgress) {
  const kept = await openKept();
  const blobs = new Map();
  for (let tries = 1; blobs.size < BIG_FILES.length; tries++) {
    try {
      await loadMissing(blobs, kept, onProgress);
    } catch (error) {
      if (tries === TRIES) throw error;
      console.warn('Loading again', error);
    }
  }
  await forgetOldVersions(kept);
  return Object.fromEntries(BIG_FILES.map(({ path }) => [path, URL.createObjectURL(blobs.get(path))]));
}

const addressOf = ({ path, version }) => `${path}?${version}`;

async function loadMissing(blobs, kept, onProgress) {
  const total = BIG_FILES.reduce((sum, file) => sum + file.size, 0);
  let arrived = BIG_FILES.reduce((sum, file) => sum + (blobs.has(file.path) ? file.size : 0), 0);

  const connection = new AbortController();
  const giveUp = () => connection.abort(new Error('Nothing arrived for too long'));
  let timer = setTimeout(giveUp, STUCK);
  const onBytes = count => {
    clearTimeout(timer);
    timer = setTimeout(giveUp, STUCK);
    arrived += count;
    onProgress(Math.min(1, arrived / total));
  };

  try {
    await Promise.all(BIG_FILES.filter(file => !blobs.has(file.path)).map(async file => {
      blobs.set(file.path, await loadFile(file, kept, connection.signal, onBytes));
    }));
  } finally {
    clearTimeout(timer);
    connection.abort(); // after a failure, the other files start again too
  }
}

async function loadFile(file, kept, signal, onBytes) {
  const address = addressOf(file);
  const found = await kept?.match(address);
  if (found) {
    onBytes(file.size);
    return found.blob();
  }

  const response = await fetchOrThrow(address, { signal });
  const chunks = [];
  const reader = response.body.getReader();
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    chunks.push(part.value);
    onBytes(part.value.length);
  }
  const blob = new Blob(chunks);
  if (blob.size !== file.size) throw new Error(`${address}: ${blob.size} bytes instead of ${file.size}`);
  await kept?.put(address, new Response(blob)).catch(console.warn); // for example when the device is full
  return blob;
}

// --- The files that the browser keeps ---

// Without this storage (a private window, for example) the page still works, but loads everything on each visit.
async function openKept() {
  try {
    return await caches.open('big-files');
  } catch (error) {
    console.warn(error);
    return null;
  }
}

async function forgetOldVersions(kept) {
  const current = BIG_FILES.map(file => new URL(addressOf(file), location.href).href);
  for (const request of await kept?.keys() ?? []) {
    if (!current.includes(request.url)) await kept.delete(request);
  }
}

// fetch() by itself accepts an error page as a good answer.
async function fetchOrThrow(path, options) {
  const response = await fetch(path, options);
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response;
}
