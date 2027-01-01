// The page: practice mode, free mode, the demo and the camera loop.
import { advise } from './advice.js';
import { clearAttempts, countAttempts, downloadAttempts, saveAttempt } from './attempts.js';
import { download } from './download.js';
import { describe, draw, poseAt } from './figure.js';
import { toFrame } from './points.js';
import { MAX_SIGN, Recognizer } from './recognizer.js';
import { DARK, Tracker } from './tracker.js';
import { WORDS } from './words.js';

const $ = id => document.getElementById(id);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

const POP_TIME = 1700;
const READ_TIME = 3200; // how long the learner gets to read what went wrong
const CAMERA_SIZE = 480;

let mode = 'practice'; // or 'free'
let current = WORDS[0];
let learned = loadLearned();
let said = []; // the words recognised in free mode
let tracker = null; // these two are set once the camera is on
let recognizer = null;

// --- Words ---

function loadLearned() {
  return new Set(JSON.parse(localStorage.getItem('signs-done') || '[]'));
}

function markLearned(word) {
  learned.add(word.id);
  localStorage.setItem('signs-done', JSON.stringify([...learned]));
}

const wordButtons = new Map(WORDS.map(word => {
  const button = document.createElement('button');
  button.innerHTML = `<span dir="ltr">${word.en}</span><small>${word.he}</small>`;
  button.onclick = () => {
    showWord(word);
    scrollTo({ top: 0, behavior: 'smooth' });
  };
  $('words').append(button);
  return [word, button];
}));

function showWord(word) {
  current = word;
  $('word-en').textContent = word.en;
  $('word-he').textContent = word.he;
  $('how').textContent = word.how;
  $('real-video').href = 'https://www.signasl.org/sign/' + (word.dictionary ?? word.id);
  restartDemo();
  refresh();
}

// The next word in the list that was not learned yet, or simply the next one when all were.
function nextWord() {
  const start = WORDS.indexOf(current) + 1;
  const following = [...WORDS.slice(start), ...WORDS.slice(0, start)];
  showWord(following.find(word => !learned.has(word.id)) ?? following[0]);
}

// Brings the page in line with the state above.
function refresh() {
  for (const [word, button] of wordButtons) {
    button.classList.toggle('learned', learned.has(word.id));
    button.setAttribute('aria-current', word === current);
  }
  $('count').textContent = learned.size ? `הצלחת ${learned.size} מתוך ${WORDS.length} מילים` : `${WORDS.length} המילים הראשונות`;
  $('practice-mode').setAttribute('aria-pressed', mode === 'practice');
  $('free-mode').setAttribute('aria-pressed', mode === 'free');
  $('practice').hidden = !recognizer || mode !== 'practice';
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
    const percent = Math.round(share * 100);
    const isAsked = mode === 'practice' && word === current;
    return `<div class="${isAsked ? 'asked' : ''}">
      <span>${word.he} <bdi>${word.en}</bdi></span><i style="width:${percent}%"></i><span>${percent}%</span>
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
      $('countdown').textContent = number;
      await wait(700);
      if (stopped()) return;
    }
    $('countdown').hidden = true;

    const decision = await recordSign(word);
    if (stopped()) return;
    showGuesses(decision.guesses);
    saveAttempt(word, decision, tracker.brightness).then(refreshAttempts);

    if (decision.word === word) {
      markLearned(word);
      popWord(word);
      refresh();
      await wait(POP_TIME);
      if (stopped()) return;
      if (current === word) nextWord();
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
  if (decision.twoHands) return 'ראיתי שתי ידיים למעלה. הסימן הזה ביד אחת.';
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
  if (recognizer) {
    recognizer.reset();
    if (mode === 'free') showTip('סמן מילה אחת בכל פעם, עם הפסקה קצרה ביניהן.', 4000);
  }
  refresh();
}

// --- Saved attempts ---

async function refreshAttempts() {
  const count = await countAttempts();
  $('attempts').hidden = count === 0;
  $('attempts-count').textContent = `${count} ניסיונות שמורים בדפדפן הזה`;
}

// --- Camera ---

// The model file and everything MediaPipe needs that is too big to load unnoticed.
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
    showStatus('הדפדפן רץ בלי האצה גרפית, והמעקב צריך אותה. הפעל "האצת חומרה" בהגדרות הדפדפן, או נסה בכרום. ההדגמות עובדות גם בלי.');
    return;
  }

  $('start').hidden = true;
  let stream;
  try {
    showStatus('ממתין לאישור המצלמה…');
    stream = await openCamera();
    const video = await play(stream);
    await loadRecognition();
    $('welcome').hidden = true;
    refresh();
    if (mode === 'practice') showTip('ודא שרואים אותך מהראש עד המותניים, ואז לחץ על התחל תרגול.');
    watch(video);
  } catch (error) {
    console.error(error);
    stream?.getTracks().forEach(track => track.stop());
    showStatus(CAMERA_ERRORS[error.name] ?? `הטעינה נכשלה: ${error.message}`);
    $('start').textContent = 'לנסות שוב';
    $('start').hidden = false;
  }
}

const CAMERA_ERRORS = {
  NotAllowedError: 'אין גישה למצלמה. אשר אותה בהגדרות הדפדפן ונסה שוב. אם פתחת את הדף מתוך אפליקציה, פתח אותו ב-Safari או בכרום. ההדגמות עובדות גם בלי.',
  NotFoundError: 'לא נמצאה מצלמה מחוברת.',
  NotReadableError: 'המצלמה תפוסה בתוכנה אחרת. סגור אותה ונסה שוב.',
};

const openCamera = () => navigator.mediaDevices.getUserMedia({
  video: { width: { ideal: 960 }, height: { ideal: 720 }, facingMode: 'user' },
});

async function play(stream) {
  const video = document.createElement('video');
  video.muted = video.playsInline = true;
  video.srcObject = stream;
  await video.play();
  return video;
}

async function loadRecognition() {
  const files = await download(BIG_FILES, (done, total) => showStatus(`טוען קבצים… ${done} מתוך ${total}`));
  showStatus('מפעיל את הזיהוי…');

  ort.env.wasm.numThreads = 1; // more threads need HTTP headers that GitHub Pages cannot send
  ort.env.wasm.wasmPaths = { wasm: files['ort/ort-wasm-simd-threaded.wasm'] };
  const session = await ort.InferenceSession.create(files['signs.onnx'], { executionProviders: ['wasm'] });
  const labels = await (await fetch('labels.json')).json();

  tracker = await Tracker.load(name => files[`mp/${name}`] ?? `mp/${name}`);
  recognizer = new Recognizer(session, labels, WORDS);
  await recognizer.score(Array(20).fill(toFrame({}))); // the first run is slow, so get it over with now
}

// Tracks the learner in every new camera picture, for as long as the page is open.
async function watch(video) {
  const picture = document.createElement('canvas').getContext('2d');
  picture.canvas.width = picture.canvas.height = CAMERA_SIZE;
  let lastTime = -1;

  for (;;) {
    await new Promise(requestAnimationFrame);
    if (video.currentTime === lastTime) continue; // no new picture yet
    lastTime = video.currentTime;

    drawCentreSquare(picture, video);
    const time = performance.now();
    const tracked = await tracker.track(picture.canvas);
    showCamera(picture.canvas, tracked);
    if (!tracked) continue;

    showQuality(judgePicture(tracked));
    if (mode === 'practice' && !recognizer.recording) continue;
    const decision = await recognizer.push(tracked, time);
    if (decision) sayWord(decision);
  }
}

function drawCentreSquare(context, video) {
  const { videoWidth, videoHeight } = video;
  const side = Math.min(videoWidth, videoHeight);
  context.drawImage(video, (videoWidth - side) / 2, (videoHeight - side) / 2, side, side, 0, 0, CAMERA_SIZE, CAMERA_SIZE);
}

// The lines drawn on the learner's hand, as pairs of points.
const HAND_LINES = [
  [0, 1], [1, 2], [2, 3], [3, 4], // thumb
  [0, 5], [5, 6], [6, 7], [7, 8], // index
  [5, 9], [9, 10], [10, 11], [11, 12], // middle
  [9, 13], [13, 14], [14, 15], [15, 16], // ring
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17], // pinky
];
const cameraContext = $('camera').getContext('2d');

function showCamera(picture, tracked) {
  const context = cameraContext;
  context.drawImage(picture, 0, 0);
  context.strokeStyle = '#ffd02e';
  context.lineWidth = 4;
  context.lineCap = 'round';
  for (const hand of [tracked?.leftHandLandmarks, tracked?.rightHandLandmarks]) {
    if (!hand) continue;
    context.beginPath();
    for (const [from, to] of HAND_LINES) {
      context.moveTo(hand[from].x * CAMERA_SIZE, hand[from].y * CAMERA_SIZE);
      context.lineTo(hand[to].x * CAMERA_SIZE, hand[to].y * CAMERA_SIZE);
    }
    context.stroke();
  }
}

function showQuality(text) {
  if ($('picture-quality').textContent !== text) $('picture-quality').textContent = text;
}

// Is the picture good enough to recognise signs in?
function judgePicture(tracked) {
  const body = tracked.poseLandmarks;
  if (!body) return 'לא רואים אותך. היכנס לתמונה.';
  const [left, right] = [body[11], body[12]]; // shoulders, from 0 to 1 across the picture
  const cutOff = Math.min(left.x, right.x) < 0.02 || Math.max(left.x, right.x) > 0.98;
  const tooLow = (left.y + right.y) / 2 > 0.8;
  if (cutOff || tooLow) return 'קרוב מדי. התרחק עד שרואים את הכתפיים והחזה.';
  if (tracker.brightness < DARK) return 'חשוך. הבהרתי את התמונה, אבל עוד אור יעזור לזיהוי.';
  return 'רואים אותך טוב.';
}

// --- Demo ---

const demoContext = $('demo').getContext('2d');
let demos = null; // word id -> recorded frames
let demoStart = 0;
let slow = false;

function restartDemo() {
  demoStart = performance.now();
}

async function playDemo() {
  demos = await (await fetch('demos.json')).json();
  restartDemo();
  requestAnimationFrame(drawDemo);
}

function drawDemo(now) {
  const frames = demos[current.id];
  const pose = poseAt(frames, (now - demoStart) / 1000, slow ? 5 : 11, current.repeat);
  draw(demoContext, $('demo').clientWidth, $('demo').clientHeight, pose, describe(frames));
  requestAnimationFrame(drawDemo);
}

// Keeps the drawing sharp at any size and on any screen.
new ResizeObserver(() => {
  const canvas = $('demo');
  canvas.width = Math.round(canvas.clientWidth * devicePixelRatio);
  canvas.height = Math.round(canvas.clientHeight * devicePixelRatio);
  demoContext.scale(devicePixelRatio, devicePixelRatio); // setting the size has reset the scale
}).observe($('demo'));

// --- Start ---

$('camera').width = $('camera').height = CAMERA_SIZE;
document.documentElement.style.setProperty('--max-sign', `${MAX_SIGN}ms`); // for the bar that shows the time left

$('start').onclick = startCamera;
$('practice').onclick = () => practiceRun ? stopPractice() : practice();
$('practice-mode').onclick = () => setMode('practice');
$('free-mode').onclick = () => setMode('free');
$('next').onclick = nextWord;
$('slow').onclick = () => {
  slow = !slow;
  $('slow').setAttribute('aria-pressed', slow);
  restartDemo();
};
$('clear-said').onclick = () => {
  said = [];
  refresh();
};
$('export-attempts').onclick = downloadAttempts;
$('clear-attempts').onclick = () => clearAttempts().then(refreshAttempts);

// Space starts and stops practice, unless a button or link has the focus and uses it itself.
addEventListener('keydown', event => {
  if (event.code !== 'Space' || event.target.closest('button, a') || $('practice').hidden) return;
  event.preventDefault();
  $('practice').click();
});

showWord(current);
refreshAttempts();
playDemo();
