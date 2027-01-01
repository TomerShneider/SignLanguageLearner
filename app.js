// The page: the words, practice mode and free mode.
import { advise } from './advice.js';
import { Album, drawStill } from './album.js';
import { clearAttempts, countAttempts, downloadAttempts, saveAttempt } from './attempts.js';
import { CAMERA_ERRORS, closeCamera, judgePicture, openCamera, pictures, showPicture } from './camera.js';
import { Demo } from './character/demo.js';
import { fetchJson, loadBigFiles } from './download.js';
import { toFrame } from './points.js';
import { MAX_SIGN, Recognizer } from './recognizer.js';
import { changeSetting, settings } from './settings.js';
import { Tracker } from './tracker.js';
import { WORDS } from './words.js';

const $ = id => document.getElementById(id);
const page = id => /** @type {HTMLDialogElement} */ ($(id)); // a page that opens over the lesson
const CELEBRATION = 2600; // milliseconds, when the page goes on by itself

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

let mode = 'practice'; // or 'free'
let current;
let said = []; // the words recognised in free mode
let cameraOn = false;
let tracker = null; // these two are loaded when the camera is first turned on
let recognizer = null;

const demo = new Demo($('demo'));
const album = new Album($('stickers'), WORDS, word => {
  page('album').close();
  setMode('practice');
  chooseWord(word);
});

// --- What the page shows ---

// The step of an attempt decides what the two buttons at the bottom say and do. style.css moves the rest.
const STEPS = {
  ready: { main: ['אני מוכן', () => attempt()] },
  countdown: { main: ['מתכוננים…'], second: ['לעצור', () => stop()] },
  signing: { main: ['עכשיו, תסמן'], second: ['לעצור', () => stop()] },
  yes: { main: ['הלאה', () => collect()], second: ['עוד פעם', () => attempt()] },
  collecting: { main: ['הלאה'] },
  miss: { main: ['עוד פעם', () => attempt()], second: ['מילה אחרת', () => chooseWord(nextWord())] },
};
let step = 'ready';

function setStep(newStep) {
  clearTimeout(goingOn);
  step = newStep;
  document.body.dataset.step = step;
  const { main, second } = STEPS[step];
  setButton($('main'), main);
  setButton($('second'), second);
  $('second').hidden = !second;
  demo.setDetail(step === 'yes' ? 3 : 2);
  demo.busy = step === 'signing';
}

// A button without an action only tells what is happening. It keeps the focus, so it is not really disabled.
function setButton(button, [text, action] = ['', undefined]) {
  button.textContent = text;
  button.onclick = action ?? null;
  button.setAttribute('aria-disabled', String(!action));
}

// For screen readers, because what changed may be far from the focus.
const announce = text => { $('announcement').textContent = text; };

// Brings the page in line with the state above.
function refresh() {
  document.body.dataset.view = cameraOn ? mode : 'welcome';
  demo.hidden = !cameraOn || mode === 'free';
  $('mode').textContent = mode === 'practice' ? 'מצב חופשי' : 'תרגול';
  $('said-words').textContent = said.map(word => word.en).join('  ');
  $('album-count').textContent = `${album.count} מתוך ${WORDS.length}`;
  const names = { 0: 'האלבום שלי', 1: 'מדבקה אחת' };
  $('open-album').textContent = names[album.count] ?? `${album.count} מדבקות`;
}

// --- Words ---

// Shows a word and waits until the learner is ready.
function chooseWord(word) {
  stop();
  current = word;
  for (const place of ['word', 'success']) {
    $(`${place}-he`).textContent = word.he;
    $(`${place}-en`).textContent = word.en;
  }
  $('success-he').append('!');
  document.body.style.setProperty('--letters', String(Math.max(...word.he.split(' ').map(part => part.length))));
  $('how').textContent = word.how;
  $('real-video').setAttribute('href', `https://www.signasl.org/sign/${word.dictionary ?? word.id}`);
  demo.show(word);
  refresh();
}

// The next word in the list that was not learned yet, or simply the next one when all were.
function nextWord() {
  const start = WORDS.indexOf(current) + 1;
  const following = [...WORDS.slice(start), ...WORDS.slice(0, start)];
  return following.find(word => !album.has(word)) ?? following[0];
}

// --- Practice mode ---

// The attempt in progress, or null. Stopping sets it to null, and attempt() then ends by itself.
let running = null;
let goingOn; // the timer that goes on by itself after a success

async function attempt() {
  const run = running = {};
  const stopped = () => running !== run;
  const word = current;
  hideGuesses();

  setStep('countdown');
  announce(`מתכוננים: ${word.he}`);
  for (const number of [3, 2, 1]) {
    $('countdown').textContent = String(number);
    await wait(700);
    if (stopped()) return;
  }

  setStep('signing');
  announce(`עכשיו! ${word.he}`);
  const decision = await recognizer.record(() => $('time-left').classList.add('running'));
  $('time-left').classList.remove('running');
  if (stopped()) return;
  running = null;
  if (settings.developer) {
    showGuesses(decision);
    keepAttempt(word, decision);
  }
  if (decision.word === word) succeed(word);
  else miss(explainMiss(decision, word));
}

function stop() {
  hideGuesses();
  running = null;
  recognizer?.cancel();
  setStep('ready');
}

function succeed(word) {
  album.add(word);
  setStep('yes');
  if (settings.autoNext) goingOn = setTimeout(collect, CELEBRATION);
  announce(`${word.he}! בדיוק ככה.`);
}

function miss({ seen, fix }) {
  $('missed').textContent = seen;
  $('how').textContent = fix;
  setStep('miss');
  announce(`${seen} ${fix}`);
}

// The character flies into the album as a sticker, and comes back with the next word.
async function collect() {
  setStep('collecting');
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) await flyToAlbum();
  if (step === 'collecting') chooseWord(nextWord()); // unless the learner pressed something meanwhile
}

async function flyToAlbum() {
  const SIZE = 0.2; // at the end of the flight
  const screen = $('demo').offsetParent.getBoundingClientRect();
  const goal = $('open-album').getBoundingClientRect();
  const right = goal.left + goal.width / 2 - screen.left - $('demo').offsetWidth / 2;
  const down = goal.bottom - screen.bottom; // the character is placed by its feet
  const flight = $('demo').animate([
    { transform: getComputedStyle($('demo')).transform },
    { transform: `translate(${right}px, ${down}px) scale(${SIZE})`, opacity: 1, offset: 0.85 },
    { transform: `translate(${right}px, ${down}px) scale(${SIZE})`, opacity: 0 },
  ], { duration: 800, easing: 'cubic-bezier(.5, 0, .2, 1)' });
  await flight.finished;
  $('demo').animate([{ opacity: 0 }, { opacity: 1 }], 400);
}

// What went wrong, and what to do about it.
function explainMiss(decision, word) {
  if (decision.noHand) return { seen: 'לא ראיתי יד.', fix: 'תתרחק קצת, כך שהידיים בתוך התמונה.' };
  if (decision.fps < 6) return { seen: 'התמונה איטית מדי.', fix: 'תסגור תוכנות כבדות ותנסה שוב.' };
  if (decision.twoHands && !word.twoHands) return { seen: 'ראיתי שתי ידיים למעלה.', fix: 'הסימן הזה ביד אחת.' };
  const seen = decision.word ? `כמעט. זה יצא ${decision.word.he}.` : 'כמעט.';
  return { seen, fix: advise(decision.frames, word) ?? word.how };
}

// The three closest words, for developers.
function showGuesses({ guesses, fps }) {
  $('guesses').hidden = guesses.length === 0;
  $('speed').textContent = fps ? `${fps} תמונות בשנייה` : '';
  $('guess-rows').innerHTML = guesses.slice(0, 3).map(({ word, share }) => {
    const percent = `${Math.round(share * 100)}%`;
    const isAsked = mode === 'practice' && word === current;
    return `<div class="${isAsked ? 'asked' : ''}">
      <span>${word.he}</span><i style="width:${percent}"></i><span dir="ltr">${percent}</span>
    </div>`;
  }).join('');
}

function hideGuesses() {
  $('guesses').hidden = true;
}

// --- Free mode ---

function sayWord(decision) {
  const { word } = decision;
  said.push(word);
  announce(word.he);
  if (settings.developer) showGuesses(decision);
  refresh();
}

function setMode(newMode) {
  mode = newMode;
  stop();
  recognizer?.reset();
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
  $('attempts').hidden = count === 0 || !settings.developer;
  $('attempts-count').textContent = count === 1 ? 'ניסיון אחד, שמור רק במכשיר הזה.' : `${count} ניסיונות, שמורים רק במכשיר הזה.`;
}

function reportAttempts(error) {
  console.error(error);
  $('attempts-count').textContent = 'הדפדפן לא נתן גישה לניסיונות השמורים. רענן את הדף ונסה שוב.';
}

// --- Turning the camera on ---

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
    refresh();
    $(mode === 'practice' ? 'main' : 'mode').focus({ preventScroll: true }); // the button that had it is gone
    await watch(video);
  } catch (error) {
    console.error(error);
    if (video) closeCamera(video);
    showStatus(CAMERA_ERRORS[error.name] ?? (cameraOn ? 'הזיהוי נעצר בגלל תקלה.' : 'הטעינה נכשלה. בדוק את החיבור לאינטרנט.'));
    cameraOn = false;
    stop();
    showQuality('');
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
  const files = await loadBigFiles(part => {
    showStatus(`טוען את הזיהוי… ${Math.floor(part * 100)}%. בפעם הראשונה זה לוקח זמן, כדאי ב-Wi-Fi.`);
  });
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

// --- Settings ---

for (const input of /** @type {NodeListOf<HTMLInputElement>} */ (document.querySelectorAll('[data-setting]'))) {
  input.checked = settings[input.dataset.setting];
  input.onchange = () => {
    changeSetting(input.dataset.setting, input.checked);
    applySettings();
  };
}

function applySettings() {
  document.body.classList.toggle('no-english', !settings.english);
  demo.setSlow(settings.slow);
  demo.colourFingertips = settings.fingerColours;
  if (demo.recordings) {
    const look = { colourFingertips: settings.fingerColours };
    album.draw(demo.recordings, look);
    drawStill($('finger-preview'), WORDS.find(word => word.id === 'no'), demo.recordings, look);
  }
  refreshAttempts().catch(error => console.warn('Attempts cannot be kept here.', error));
}

// --- Start ---

// How much the character grows after a success: as much as the room above the words allows.
function fitToScreen() {
  const WORDS_HEIGHT = 410, CHARACTER_HEIGHT = 255;
  const grown = Math.min(1.6, innerWidth / 280, (innerHeight - WORDS_HEIGHT) / CHARACTER_HEIGHT);
  document.body.style.setProperty('--grown', String(Math.max(0.6, grown)));
}
addEventListener('resize', fitToScreen);
fitToScreen();

document.documentElement.style.setProperty('--max-sign', `${MAX_SIGN}ms`); // for the bar that shows the time left

$('start').onclick = startCamera;
$('mode').onclick = () => setMode(mode === 'practice' ? 'free' : 'practice');
$('open-album').onclick = () => {
  stop();
  page('album').showModal();
};
$('close-album').onclick = () => page('album').close();
$('open-settings').onclick = () => {
  stop();
  page('settings').showModal();
};
$('close-settings').onclick = () => page('settings').close();
$('clear-said').onclick = () => {
  said = [];
  refresh();
};
$('export-attempts').onclick = () => downloadAttempts().catch(reportAttempts);
$('clear-attempts').onclick = () => {
  if (confirm('למחוק את כל הניסיונות השמורים? אי אפשר לשחזר אותם.')) clearAttempts().then(refreshAttempts).catch(reportAttempts);
};

// Space starts and stops an attempt, unless a button or link has the focus and uses it itself.
addEventListener('keydown', event => {
  const target = /** @type {Element} */ (event.target);
  if (event.code !== 'Space' || target.closest('button, a, dialog') || !$('main').checkVisibility()) return;
  event.preventDefault();
  if (!event.repeat) $(running ? 'second' : 'main').click();
});

applySettings();
chooseWord(nextWord());
demo.start().then(applySettings).catch(error => {
  console.error(error);
  $('demo-error').hidden = false;
});
