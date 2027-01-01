// The page: the words, practice mode and free mode.
import { advise } from './advice.js';
import { clearAttempts, countAttempts, downloadAttempts, saveAttempt } from './attempts.js';
import { CAMERA_ERRORS, closeCamera, judgePicture, openCamera, pictures, showPicture } from './camera.js';
import { Demo } from './demo.js';
import { download, fetchJson } from './download.js';
import { toFrame } from './points.js';
import { MAX_SIGN, Recognizer } from './recognizer.js';
import { Tracker } from './tracker.js';
import { WORDS } from './words.js';

const $ = id => document.getElementById(id);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

const POP_TIME = 1700;
const READ_TIME = 3200; // how long the learner gets to read what went wrong

let mode = 'practice'; // or 'free'
let current = WORDS[0];
let said = []; // the words recognised in free mode
let cameraOn = false;
let tracker = null; // these two are loaded when the camera is first turned on
let recognizer = null;

const learned = loadLearned(); // ids of words
const demo = new Demo($('demo'));

// --- Words ---

// The browser may block storage, or hold something damaged. The page then simply starts from zero.
function loadLearned() {
  try {
    return new Set(JSON.parse(localStorage.getItem('signs-done')));
  } catch {
    return new Set();
  }
}

function markLearned(word) {
  learned.add(word.id);
  try {
    localStorage.setItem('signs-done', JSON.stringify([...learned]));
  } catch {
    // Remembered until the page is closed.
  }
}

const wordButtons = new Map(WORDS.map(word => {
  const button = document.createElement('button');
  button.innerHTML = `<span dir="ltr" lang="en">${word.en}</span><small>${word.he}</small>
    <span class="learned" role="img" aria-label="נלמדה" hidden>✓</span>`;
  button.onclick = () => {
    chooseWord(word);
    if (!practiceRun) scrollTo({ top: 0, behavior: 'smooth' });
  };
  $('words').append(button);
  return [word, button];
}));

function showWord(word) {
  current = word;
  $('word-en').textContent = word.en;
  $('word-he').textContent = word.he;
  $('how').textContent = word.how;
  $('real-video').setAttribute('href', `https://www.signasl.org/sign/${word.dictionary ?? word.id}`);
  demo.show(word);
  refresh();
}

// The learner picked a word. A practice in progress starts again with it.
function chooseWord(word) {
  const practising = practiceRun !== null;
  if (practising) stopPractice();
  showWord(word);
  if (practising) practice();
}

// The next word in the list that was not learned yet, or simply the next one when all were.
function nextWord() {
  const start = WORDS.indexOf(current) + 1;
  const following = [...WORDS.slice(start), ...WORDS.slice(0, start)];
  return following.find(word => !learned.has(word.id)) ?? following[0];
}

// Brings the page in line with the state above.
function refresh() {
  for (const [word, button] of wordButtons) {
    button.querySelector('.learned').toggleAttribute('hidden', !learned.has(word.id));
    button.setAttribute('aria-current', String(word === current));
  }
  $('count').textContent = learned.size ? `הצלחת ${learned.size} מתוך ${WORDS.length} מילים` : `${WORDS.length} המילים הראשונות`;
  $('practice-mode').setAttribute('aria-pressed', String(mode === 'practice'));
  $('free-mode').setAttribute('aria-pressed', String(mode === 'free'));
  $('practice').hidden = !cameraOn || mode !== 'practice';
  $('said').hidden = mode !== 'free';
  $('said-words').textContent = said.map(word => word.en).join('  ');
}

// --- Messages over the camera ---

let tipTimer, popTimer;

// Without a time, the tip stays until the next one.
function showTip(text, time) {
  clearTimeout(tipTimer);
  $('tip').textContent = text;
  $('tip').hidden = false;
  if (time) tipTimer = setTimeout(hideTip, time);
}

function hideTip() {
  $('tip').hidden = true;
}

function popWord(word) {
  hideTip();
  $('pop-en').textContent = word.en;
  $('pop-he').textContent = word.he;
  $('pop').hidden = false;
  clearTimeout(popTimer);
  popTimer = setTimeout(() => { $('pop').hidden = true; }, POP_TIME);
}

// The three closest words, so a miss can be understood.
function showGuesses(guesses) {
  $('guesses').hidden = guesses.length === 0;
  $('guess-rows').innerHTML = guesses.slice(0, 3).map(({ word, share }) => {
    const percent = `${Math.round(share * 100)}%`;
    const isAsked = mode === 'practice' && word === current;
    return `<div class="${isAsked ? 'asked' : ''}">
      <span>${word.he} <bdi lang="en">${word.en}</bdi></span><i style="width:${percent}"></i><span>${percent}</span>
    </div>`;
  }).join('');
}

// --- Practice mode ---

// The practice in progress, or null. Stopping sets it to null, and the loop in practice() then ends by itself.
let practiceRun = null;

async function practice() {
  const run = practiceRun = {};
  const stopped = () => practiceRun !== run;
  $('practice').textContent = 'עצור';
  if (innerWidth <= 700) $('camera').scrollIntoView({ block: 'center' });

  while (!stopped()) {
    const word = current;
    showTip(`מתכוננים: ${word.he} (${word.en})`);
    $('countdown').hidden = false;
    for (const number of [3, 2, 1]) {
      $('countdown').textContent = String(number);
      await wait(700);
      if (stopped()) return;
    }
    $('countdown').hidden = true;

    const decision = await recordSign(word);
    if (stopped()) return;
    showGuesses(decision.guesses);
    keepAttempt(word, decision);

    if (decision.word === word) {
      markLearned(word);
      popWord(word);
      refresh();
      await wait(POP_TIME);
      if (stopped()) return;
      showWord(nextWord());
      $('guesses').hidden = true;
    } else {
      showTip(explainMiss(decision, word));
      await wait(READ_TIME);
    }
  }
}

function stopPractice() {
  practiceRun = null;
  recognizer?.cancel();
  hideTip();
  $('countdown').hidden = true;
  $('time-left').hidden = true;
  $('practice').textContent = 'התחל תרגול';
}

async function recordSign(word) {
  const bar = $('time-left');
  showTip(`עכשיו! ${word.he}`);
  bar.hidden = false;
  const decision = await recognizer.record(() => bar.classList.add('running'));
  bar.hidden = true;
  bar.classList.remove('running');
  return decision;
}

function explainMiss(decision, word) {
  if (decision.noHand) return 'לא ראיתי יד. התרחק קצת, כך שהידיים בתוך התמונה.';
  if (decision.fps < 6) return 'התמונה איטית מדי. סגור תוכנות כבדות ונסה שוב.';
  if (decision.twoHands && !word.twoHands) return 'ראיתי שתי ידיים למעלה. הסימן הזה ביד אחת.';
  const seen = decision.word ? `זה נראה לי כמו ${decision.word.he} (${decision.word.en}).` : 'כמעט.';
  const fix = advise(decision.frames, word) ?? 'הסתכל בהדגמה, עוד רגע מנסים שוב.';
  return `${seen} ${fix}`;
}

// --- Free mode ---

function sayWord({ word, guesses }) {
  said.push(word);
  popWord(word);
  showGuesses(guesses);
  refresh();
}

function setMode(newMode) {
  mode = newMode;
  stopPractice();
  $('guesses').hidden = true;
  recognizer?.reset();
  if (cameraOn && mode === 'free') showTip('סמן מילה אחת בכל פעם, עם הפסקה קצרה ביניהן.', 4000);
  refresh();
}

// --- Saved attempts ---

// They only help to tune the recognition, so failing to keep them must not disturb the lesson.
async function keepAttempt(word, decision) {
  try {
    await saveAttempt(word, decision, tracker.brightness);
    await refreshAttempts();
  } catch (error) {
    console.warn('The attempt was not saved.', error);
  }
}

async function refreshAttempts() {
  const count = await countAttempts();
  $('attempts').hidden = count === 0;
  $('attempts-count').textContent = count === 1 ? 'ניסיון אחד שמור בדפדפן הזה' : `${count} ניסיונות שמורים בדפדפן הזה`;
}

function reportAttempts(error) {
  console.error(error);
  $('attempts-count').textContent = 'הדפדפן לא נתן גישה לניסיונות השמורים. רענן את הדף ונסה שוב.';
}

// --- Turning the camera on ---

// The recognition model, and everything MediaPipe needs that is too big to load unnoticed.
const BIG_FILES = [
  'signs.onnx',
  'ort/ort-wasm-simd-threaded.wasm',
  'mp/holistic_solution_simd_wasm_bin.wasm',
  'mp/holistic_solution_packed_assets.data',
  'mp/pose_landmark_full.tflite',
  'mp/hands_solution_simd_wasm_bin.wasm',
  'mp/hands_solution_packed_assets.data',
  'mp/hand_landmark_full.tflite',
];

const showStatus = text => { $('status').textContent = text; };

async function startCamera() {
  if (!document.createElement('canvas').getContext('webgl2')) {
    showStatus('הדפדפן רץ בלי האצה גרפית, והמעקב צריך אותה. הפעל "האצת חומרה" בהגדרות הדפדפן, או נסה בכרום.');
    return;
  }

  $('start').hidden = true;
  let video;
  try {
    showStatus('ממתין לאישור המצלמה…');
    video = await openCamera();
    if (!recognizer) await loadRecognition();
    cameraOn = true;
    $('welcome').hidden = true;
    refresh();
    $(mode === 'practice' ? 'practice' : 'free-mode').focus({ preventScroll: true }); // the button that had it is gone
    if (mode === 'practice') showTip('ודא שרואים אותך מהראש עד המותניים, ואז לחץ על התחל תרגול.');
    await watch(video);
  } catch (error) {
    console.error(error);
    if (video) closeCamera(video);
    showStatus(CAMERA_ERRORS[error.name] ?? (cameraOn ? 'הזיהוי נעצר בגלל תקלה.' : 'הטעינה נכשלה. בדוק את החיבור לאינטרנט.'));
    cameraOn = false;
    stopPractice();
    showQuality('');
    $('welcome').hidden = false;
    if (CAMERA_ERRORS[error.name]) {
      $('start').textContent = 'לנסות שוב';
    } else {
      // The libraries cannot recover from a failure. Loading the page again also frees their memory.
      $('start').textContent = 'טעינה מחדש';
      $('start').onclick = () => location.reload();
    }
    $('start').hidden = false;
    $('start').focus({ preventScroll: true });
    refresh();
  }
}

async function loadRecognition() {
  const files = await download(BIG_FILES, (done, total) => showStatus(`טוען קבצים… ${done} מתוך ${total}`));
  showStatus('מפעיל את הזיהוי…');

  ort.env.wasm.numThreads = 1; // more threads need HTTP headers that GitHub Pages cannot send
  ort.env.wasm.wasmPaths = { wasm: files['ort/ort-wasm-simd-threaded.wasm'] };
  const session = await ort.InferenceSession.create(files['signs.onnx'], { executionProviders: ['wasm'] });
  const labels = await fetchJson('labels.json');
  const newRecognizer = new Recognizer(session, labels, WORDS);
  await newRecognizer.score(Array(20).fill(toFrame({}))); // the first run is slow, so get it over with now

  tracker = await Tracker.load(name => files[`mp/${name}`] ?? `mp/${name}`);
  recognizer = newRecognizer;
  for (const url of Object.values(files)) URL.revokeObjectURL(url); // frees the memory
}

// Tracks the learner for as long as the camera is on.
async function watch(video) {
  for await (const picture of pictures(video)) {
    const time = performance.now();
    const tracked = await tracker.track(picture);
    showPicture($('camera'), picture, tracked);
    if (!tracked) continue;

    const frame = toFrame(tracked);
    showQuality(judgePicture(frame, tracker.brightness));
    if (mode === 'practice' && !recognizer.recording) continue;
    const decision = await recognizer.push(frame, time);
    if (decision && mode === 'free') sayWord(decision); // the mode may have changed while the model was running
  }
}

// Screen readers announce every change, so change it only when there is something new.
function showQuality(text) {
  if ($('picture-quality').textContent !== text) $('picture-quality').textContent = text;
}

// --- Start ---

document.documentElement.style.setProperty('--max-sign', `${MAX_SIGN}ms`); // for the bar that shows the time left

$('start').onclick = startCamera;
$('practice').onclick = () => practiceRun ? stopPractice() : practice();
$('practice-mode').onclick = () => setMode('practice');
$('free-mode').onclick = () => setMode('free');
$('next').onclick = () => chooseWord(nextWord());
$('slow').onclick = () => {
  demo.setSlow(!demo.slow);
  $('slow').setAttribute('aria-pressed', String(demo.slow));
};
$('clear-said').onclick = () => {
  said = [];
  refresh();
};
$('export-attempts').onclick = () => downloadAttempts().catch(reportAttempts);
$('clear-attempts').onclick = () => {
  if (confirm('למחוק את כל הניסיונות השמורים? אי אפשר לשחזר אותם.')) clearAttempts().then(refreshAttempts).catch(reportAttempts);
};

// Space starts and stops practice, unless a button or link has the focus and uses it itself.
addEventListener('keydown', event => {
  const target = /** @type {Element} */ (event.target);
  if (event.code !== 'Space' || target.closest('button, a') || $('practice').hidden) return;
  event.preventDefault();
  if (!event.repeat) $('practice').click();
});

showWord(current);
refreshAttempts().catch(error => console.warn('Attempts cannot be kept here.', error));
demo.start().catch(error => {
  console.error(error);
  $('demo-error').hidden = false;
});
