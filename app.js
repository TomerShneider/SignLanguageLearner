// The page: the words, practice mode and free mode.
import { advise } from './advice.js';
import { Album, drawStill } from './album.js';
import { clearAttempts, countAttempts, downloadAttempts, saveAttempt } from './attempts.js';
import { CAMERA_ERRORS, closeCamera, drawHandLines, judgePicture, keepAwake, letSleep, openCamera, pictures } from './camera.js';
import { Demo } from './character/demo.js';
import { fetchJson, loadBigFiles } from './download.js';
import { toFrame } from './points.js';
import { MAX_SIGN, Recognizer } from './recognizer.js';
import { changeSetting, settings } from './settings.js';
import { howTo, nameOf, text, translatePage } from './texts.js';
import { Tracker } from './tracker.js';
import { WORDS } from './words.js';

const $ = id => document.getElementById(id);
const camera = /** @type {HTMLVideoElement} */ ($('camera'));
const page = id => /** @type {HTMLDialogElement} */ ($(id)); // a page that opens over the lesson
const CELEBRATION = 2600; // milliseconds, when the page goes on by itself

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

const GREETING = WORDS.find(word => word.id === 'bye'); // the character waves on the first screen
const WIDE = matchMedia('(min-width: 900px) and (min-height: 600px)'); // the same as in style.css

let mode = 'practice'; // or 'free'
let current; // the word being practised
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
  ready: { main: ['ready', () => attempt()] },
  countdown: { main: ['getReady'], second: ['stop', () => stop()] },
  signing: { main: ['signNow'], second: ['stop', () => stop()] },
  yes: { main: ['next', () => collect()], second: ['again', () => attempt()] },
  collecting: { main: ['next'] },
  miss: { main: ['again', () => attempt()], second: ['anotherWord', () => chooseWord(nextWord())] },
};
let step = 'ready';

function setStep(newStep) {
  clearTimeout(goingOn);
  step = newStep;
  document.body.dataset.step = step;
  const { main, second } = STEPS[step];
  const hadFocus = [$('main'), $('second')].includes(/** @type {HTMLElement} */ (document.activeElement));
  setButton($('main'), main);
  setButton($('second'), second);
  $('second').hidden = !second;
  if (hadFocus) $(second && !main[1] ? 'second' : 'main').focus({ preventScroll: true }); // so Space starts, and then stops
  if (step === 'ready' || step === 'yes') $('how').textContent = howTo(current); // no longer what there was to fix
  demo.setDetail(step === 'yes' ? 2.5 : 2);
  demo.busy = step === 'signing';
}

// The text is a key of texts.js, or a list with its values.
// A button without an action only tells what is happening. It keeps the focus, so it is not really disabled.
function setButton(button, /** @type {any[]} */ [key, action] = ['stop']) {
  button.textContent = text(...[key].flat());
  button.onclick = action ?? null;
  button.setAttribute('aria-disabled', String(!action));
}

// For screen readers, because what changed may be far from the focus.
const announce = message => { $('announcement').textContent = message; };

// They read out every change of a text like this, so change it only when there is something new.
function setSpoken(element, message) {
  if (element.textContent !== message) element.textContent = message;
}

// Brings the page in line with the state above.
function refresh() {
  document.body.dataset.view = cameraOn ? mode : 'welcome';
  demo.hidden = cameraOn && mode === 'free';
  const shown = cameraOn ? current : GREETING;
  if (demo.word !== shown) demo.show(shown);
  setSpoken($('status'), text(status));
  setButton($('start'), [start.label, start.action]);
  $('mode').textContent = text(mode === 'practice' ? 'freeMode' : 'practice');
  showSaid();
  $('album-count').textContent = text('collected', album.count, WORDS.length);
  $('open-album').textContent = album.count ? text('stickers', album.count) : text('album');
}

// --- Words ---

// Shows a word and waits until the learner is ready.
function chooseWord(word) {
  current = word;
  stop();
  for (const place of ['word', 'success']) {
    $(`${place}-name`).textContent = nameOf(word);
    $(`${place}-en`).textContent = word.en;
  }
  $('success-name').append('!');
  const parts = nameOf(word).split(' ').map(part => part.length);
  document.body.style.setProperty('--letters', String(Math.max(...parts)));
  document.body.style.setProperty('--all-letters', String(nameOf(word).length));
  $('real-video').setAttribute('href', `https://www.signasl.org/sign/${word.dictionary ?? word.id}`);
  refresh();
}

// The next word in the list that was not learned yet, or simply the next one when all the others were.
function nextWord() {
  const start = WORDS.indexOf(current) + 1;
  const following = [...WORDS.slice(start), ...WORDS.slice(0, start)].filter(word => word !== current);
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
  keepAwake();
  hideGuesses();

  setStep('countdown');
  announce(`${nameOf(word)}. ${text('getReady')}`);
  for (const number of [3, 2, 1]) {
    $('countdown').textContent = String(number);
    await wait(700);
    if (stopped()) return;
  }

  setStep('signing');
  announce(text('signNow'));
  const decision = await recognizer.record(word, () => $('time-left').classList.add('running'));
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
  announce(`${nameOf(word)}! ${text('wellDone')}`);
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

// Where an element is on the screen of the lesson when nothing is moving, even if it is moving now.
function placeOf(element) {
  const place = { left: 0, top: 0 };
  for (let part = element; part !== $('demo').offsetParent; part = part.offsetParent) {
    place.left += part.offsetLeft;
    place.top += part.offsetTop;
  }
  return place;
}

async function flyToAlbum() {
  const SIZE = 0.2; // at the end of the flight
  const target = WIDE.matches ? album.stickerOf(current) : $('open-album');
  const goal = placeOf(target);
  const right = goal.left + target.offsetWidth / 2 - $('demo').offsetWidth / 2;
  const down = goal.top + target.offsetHeight - $('demo').offsetParent.clientHeight; // it is placed by its feet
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
  if (decision.noHand) return { seen: text('noHand'), fix: text('noHandFix') };
  if (decision.fps < 6) return { seen: text('tooSlow'), fix: text('tooSlowFix') };
  if (decision.twoHands && !word.twoHands) return { seen: text('twoHands'), fix: text('twoHandsFix') };
  const seen = decision.word ? text('lookedLike', nameOf(decision.word)) : text('almost');
  const advice = advise(decision.frames, word);
  return { seen, fix: advice ? text(advice) : howTo(word) };
}

// The three closest words, for developers.
function showGuesses({ guesses, fps, correctedTo }) {
  $('guesses').hidden = guesses.length === 0;
  $('speed').textContent = fps ? text('speed', fps) : '';
  $('correction').textContent = correctedTo ? text('handCheck', nameOf(correctedTo)) : '';
  $('guess-rows').innerHTML = guesses.slice(0, 3).map(({ word, share }) => {
    const percent = `${Math.round(share * 100)}%`;
    const isAsked = mode === 'practice' && word === current;
    return `<div class="${isAsked ? 'asked' : ''}">
      <span>${nameOf(word)}</span><i style="width:${percent}"></i><span dir="ltr">${percent}</span>
    </div>`;
  }).join('');
}

function hideGuesses() {
  $('guesses').hidden = true;
}

// --- Free mode ---

function showSaid() {
  $('how-to-speak').hidden = said.length > 0;
  $('clear-said').hidden = said.length === 0;
  $('said-words').replaceChildren(...said.map(word => {
    const item = document.createElement('div');
    item.innerHTML = `<canvas width="290" height="320"></canvas>
      <b>${nameOf(word)}</b><span class="english" lang="en">${word.en}</span>`;
    if (demo.recordings) drawStill(item.querySelector('canvas'), word, demo.recordings, look());
    return item;
  }));
  $('said-words').lastElementChild?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function sayWord(decision) {
  const { word } = decision;
  said.push(word);
  announce(nameOf(word));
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
  $('attempts').hidden = count === 0; // also after developer mode was turned off, so that they can be deleted
  $('attempts-count').textContent = text('attempts', count);
}

function reportAttempts(error) {
  console.error(error);
  $('attempts-count').textContent = text('attemptsFailed');
}

// --- Turning the camera on ---

let status = 'welcome'; // a key of texts.js
let start = { label: ['start'], action: () => startCamera() }; // the button

function showWelcome(newStatus, label, action) {
  status = newStatus;
  start = { label, action };
  refresh();
}

async function startCamera() {
  if (!document.createElement('canvas').getContext('webgl2')) {
    showWelcome('noGraphics', ['startAgain'], startCamera);
    return;
  }

  try {
    keepAwake();
    showWelcome('waitingForCamera', ['oneMoment']);
    await openCamera(camera);
    if (!recognizer) await loadRecognition();
    cameraOn = true;
    refresh();
    $(mode === 'practice' ? 'main' : 'mode').focus({ preventScroll: true }); // the button that had it is gone
    await watch();
  } catch (error) {
    console.error(error);
    closeCamera(camera);
    letSleep();
    const wasOn = cameraOn;
    cameraOn = false;
    stop();
    showQuality(null);
    if (CAMERA_ERRORS.includes(error.name)) {
      showWelcome(error.name, ['startAgain'], startCamera);
    } else {
      // The libraries cannot recover from a failure. Loading the page again also frees their memory.
      showWelcome(wasOn ? 'recognitionFailed' : 'loadingFailed', ['reload'], () => location.reload());
    }
    $('start').focus({ preventScroll: true });
  }
}

async function loadRecognition() {
  const files = await loadBigFiles(part => {
    showWelcome('loading', ['loaded', Math.floor(part * 100)]);
    $('start').style.setProperty('--part', String(part));
  });
  showWelcome('loading', ['oneMoment']);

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

// How long to wait before tracking another picture, in milliseconds. Tracking blocks the page for a moment, and everything
// that moves with it. So it follows the learner only while signing, and looks now and then whether they can be seen well.
function trackEvery() {
  if (document.querySelector('dialog[open]')) return Infinity;
  if (mode === 'free' || step === 'countdown' || step === 'signing') return 0;
  return step === 'ready' || step === 'miss' ? 1000 : Infinity; // nothing to see during the celebration
}
const isFollowing = () => trackEvery() === 0;

// Tracks the learner for as long as the camera is on.
async function watch() {
  let lastTracked = -Infinity;
  for await (const picture of pictures(camera)) {
    if (!isFollowing()) $('hand-lines').hidden = true; // the video goes on without them
    const time = performance.now();
    if (time - lastTracked < trackEvery()) continue;
    const tracked = await tracker.track(picture);
    lastTracked = performance.now();
    if (isFollowing()) drawHandLines($('hand-lines'), tracked);
    if (!tracked) continue;

    const frame = toFrame(tracked);
    showQuality(judgePicture(frame, tracker.brightness));
    if (!isFollowing() || (mode === 'practice' && !recognizer.recording)) continue;
    const decision = await recognizer.push(frame, time);
    if (decision && mode === 'free') sayWord(decision); // the mode may have changed while the model was running
  }
}

const showQuality = key => setSpoken($('picture-quality'), key ? text(key) : '');

// --- Settings ---

for (const input of /** @type {NodeListOf<HTMLInputElement>} */ (document.querySelectorAll('[data-setting]'))) {
  input.checked = settings[input.dataset.setting];
  input.onchange = () => {
    changeSetting(input.dataset.setting, input.checked);
    applySettings();
  };
}

for (const input of /** @type {NodeListOf<HTMLInputElement>} */ (document.querySelectorAll('[name=language]'))) {
  input.onchange = () => changeLanguage(input.value);
}
$('other-language').onclick = () => changeLanguage(settings.language === 'he' ? 'en' : 'he');

function changeLanguage(language) {
  changeSetting('language', language);
  applyLanguage();
  applySettings();
}

function applyLanguage() {
  translatePage();
  const chosen = /** @type {HTMLInputElement} */ (document.querySelector(`[name=language][value=${settings.language}]`));
  chosen.checked = true;
  $('english-setting').hidden = settings.language === 'en';
  album.refresh();
  chooseWord(current); // shows it, with everything around it
}

const look = () => ({ colourFingertips: settings.fingerColours });

function applySettings() {
  document.body.classList.toggle('no-english', !settings.english || settings.language === 'en');
  demo.setSlow(settings.slow);
  demo.colourFingertips = settings.fingerColours;
  if (demo.recordings) {
    album.draw(demo.recordings, look());
    drawStill($('finger-preview'), WORDS.find(word => word.id === 'no'), demo.recordings, look());
  }
  refreshAttempts().catch(error => console.warn('Attempts cannot be kept here.', error));
}

// --- Start ---

// How large the character is when it is large: as much as the room above the words allows.
// A wide screen has room for the album next to the lesson. Otherwise it is a page of its own.
function fitToScreen() {
  const CHARACTER_HEIGHT = 255;
  const wordsHeight = WIDE.matches ? 490 : 410;
  const large = Math.min(1.6, innerWidth / 280, (innerHeight - wordsHeight) / CHARACTER_HEIGHT);
  document.body.style.setProperty('--large', String(Math.max(0.6, large)));

  const place = WIDE.matches ? $('strip') : $('album-place');
  if ($('stickers').parentElement !== place) place.append($('stickers'));
  if (WIDE.matches && page('album').open) page('album').close();
}
addEventListener('resize', fitToScreen);
fitToScreen();

document.documentElement.style.setProperty('--max-sign', `${MAX_SIGN}ms`); // for the bar that shows the time left

document.addEventListener('visibilitychange', () => {
  if (!cameraOn || document.visibilityState !== 'visible') return;
  keepAwake();
  camera.play().catch(console.warn); // the phone may have paused it while another app was open
});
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
  if (confirm(text('confirmDelete'))) clearAttempts().then(refreshAttempts).catch(reportAttempts);
};

// Space starts and stops an attempt, unless a button or link has the focus and uses it itself.
addEventListener('keydown', event => {
  const target = /** @type {Element} */ (event.target);
  const usedElsewhere = target.closest('button, a') || document.querySelector('dialog[open]');
  if (event.code !== 'Space' || usedElsewhere || !$('main').checkVisibility()) return;
  event.preventDefault();
  if (!event.repeat) $(running ? 'second' : 'main').click();
});

current = nextWord();
applyLanguage();
applySettings();
demo.start().then(applySettings).catch(error => {
  console.error(error);
  $('demo-error').hidden = false;
});
