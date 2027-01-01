// Keeps every practice attempt in this browser (IndexedDB), so the learner can export them to help tune the recognition.
// Only body points are kept, never video.

const MISSING = -32768;
const KEEP = 100; // the newest attempts. Each takes up to half a megabyte.

const asPromise = request => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

async function openStore(mode) {
  const request = indexedDB.open('signs', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('tries', { autoIncrement: true });
  const database = await asPromise(request);
  return database.transaction('tries', mode).objectStore('tries');
}

export const countAttempts = async () => asPromise((await openStore('readonly')).count());
export const clearAttempts = async () => asPromise((await openStore('readwrite')).clear());

export async function saveAttempt(asked, decision, brightness) {
  const attempt = {
    asked: asked.id,
    got: decision.word?.id ?? null,
    two: Boolean(decision.twoHands),
    top: decision.guesses.slice(0, 3).map(guess => [guess.word.id, Number(guess.p.toFixed(3)), Number(guess.share.toFixed(3))]),
    fps: decision.fps,
    light: Math.round(brightness),
    frames: decision.allFrames.length,
    points: encodePoints(decision.allFrames),
  };
  const store = await openStore('readwrite');
  const newest = await asPromise(store.add(attempt)); // the keys count up
  await asPromise(store.delete(IDBKeyRange.upperBound(newest - KEEP)));
}

export async function downloadAttempts() {
  const tries = await asPromise((await openStore('readonly')).getAll());
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify({ format: 1, tries })], { type: 'application/json' }));
  link.download = 'sign-tries.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000); // once the browser has saved it
}

// All coordinates as 16-bit whole numbers (times 10000), in base64. Much smaller than JSON numbers.
function encodePoints(frames) {
  const values = frames.flatMap(frame => Array.from(frame, toInt16));
  const bytes = new Uint8Array(new Int16Array(values).buffer);
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
}

const toInt16 = value => Number.isNaN(value) ? MISSING : Math.max(-32767, Math.min(32767, Math.round(value * 10000)));
