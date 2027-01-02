// The page: the home screen, the way from it to every activity and back, the album and the settings.
import { Album, drawResting, drawStill } from './album.js';
import { CAMERA_ERRORS, keepAwake } from './camera.js';
import { Demo } from './character/demo.js';
import { refreshAttempts } from './developer.js';
import { $, setButton, setSpoken } from './elements.js';
import { FreeMode } from './freemode.js';
import { Lesson } from './lesson.js';
import { Live } from './live.js';
import { Progress } from './progress.js';
import { Recall } from './recall.js';
import { MAX_SIGN } from './recognizer.js';
import { changeSetting, look, settings } from './settings.js';
import { nameOf, text, translatePage } from './texts.js';
import { WORDS } from './words.js';

const camera = /** @type {HTMLVideoElement} */ ($('camera'));
const page = id => /** @type {HTMLDialogElement} */ ($(id)); // a page that opens over the others

const GREETING = WORDS.find(word => word.id === 'bye'); // the character waves while the camera is turned on
const WIDE = matchMedia('(min-width: 900px) and (min-height: 600px)'); // the same as in style.css

const live = new Live(camera, $('hand-lines'), problem => setSpoken($('picture-quality'), problem ? text(problem) : ''));
const demo = new Demo($('demo'));
const progress = new Progress();
const album = new Album($('stickers'), WORDS, practise, word => progress.isGold(word));
const parts = { live, demo, onChange: refresh };
const lesson = new Lesson(parts, album, () => WIDE.matches ? album.stickerOf(lesson.word) : $('open-album'));
const recall = new Recall(parts, { album, progress, onGold: drawAlbum, goHome, greeting: GREETING });
const freeMode = new FreeMode(live, demo);

// --- From screen to screen ---

// What the learner can do, by the name that is kept in the browser's history. Every activity has:
// view          what style.css shows for it, once the camera is on
// enter, leave  when its screen opens and closes
// begin         when the camera is on
// refresh       shows its texts and drawings again, after a change in the settings
// demonstrated  the word that the character shows, or null to do without the character
// and for the recognition (see live.js):
// trackEvery    how long to wait before the next picture, in milliseconds
// isListening   whether the pictures should be recognised now
// hear          takes what was recognised
const ACTIVITIES = { practice: lesson, recall, free: freeMode };

let activity = null; // null on the home screen

// A game needs words that were learned. Until then it leads to the lesson.
const activityCalled = name => (name === 'recall' && !album.count ? lesson : ACTIVITIES[name] ?? null);

// Every activity is a step in the browser's history, so that the phone's way back leads home. The address stays the
// same: when it changes, a site on the home screen of an iPhone must ask for the camera again (WebKit bug 215884).
function open(name) {
  history.pushState({ activity: name }, '');
  show(name);
}

function show(name) {
  for (const dialog of /** @type {NodeListOf<HTMLDialogElement>} */ (document.querySelectorAll('dialog[open]'))) dialog.close();
  activity?.leave();
  activity = live.activity = activityCalled(name);
  activity?.enter();
  if (!activity) live.turnOff();
  else if (live.on) activity.begin();
  else if (!mustReload) turnOnCamera();
  refresh();
  // The button that had the focus is gone. An activity moves it again when the camera is on.
  if (!live.on) $(activity ? 'start' : 'learn').focus({ preventScroll: true });
}

// A word was chosen in the album.
function practise(word) {
  if (activity === lesson) page('album').close();
  else if (activity) {
    history.replaceState({ activity: 'practice' }, '');
    show('practice');
  } else open('practice');
  lesson.chooseWord(word);
}

let isGoingBack = false; // it takes the browser a moment, and a second tap would leave the site

// The home screen is always one step back.
function goHome() {
  if (!isGoingBack) history.back();
  isGoingBack = true;
}

addEventListener('popstate', event => {
  isGoingBack = false;
  show(event.state?.activity);
});
for (const button of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('[data-activity]'))) {
  button.onclick = () => open(button.dataset.activity);
}
$('go-home').onclick = $('cancel').onclick = goHome;

// Brings the page in line with where the learner is.
function refresh() {
  document.body.dataset.view = !activity ? 'home' : live.on ? activity.view : 'welcome';
  const shown = live.on ? activity?.demonstrated : GREETING;
  demo.hidden = !activity || !shown;
  if (!demo.hidden && demo.word !== shown) demo.show(shown);
  refreshWelcome();
  placeStickers();
  $('album-count').textContent = text('collected', album.count, WORDS.length);
  for (const id of ['open-album', 'home-album']) {
    $(id).textContent = album.count ? text('stickers', album.count) : text('album');
  }

  if (!activity) refreshHome();
}

function refreshHome() {
  $('introduction').hidden = album.count > 0;
  const next = lesson.wordToLearn();
  $('next-word').textContent = nameOf(next);
  const isOpen = activityCalled('recall') === recall;
  $('recall').classList.toggle('locked', !isOpen);
  $('recall-note').textContent = text(isOpen ? 'recallNote' : 'opensLater');
  $('recall-due').textContent = isOpen ? text('waiting', recall.due.length) : '';
  if (demo.recordings) {
    drawStill($('next-sign'), next, demo.recordings, look());
    drawResting($('recall-character'), demo.recordings.get(GREETING.id)); // not signing, because that would tell
  }
}

// A wide screen has room for the album next to the camera. Otherwise it is a page of its own.
function placeStickers() {
  const isBeside = WIDE.matches && activity !== null && live.on;
  const place = isBeside ? $('strip') : $('album-place');
  if ($('stickers').parentElement !== place) place.append($('stickers'));
  if (isBeside && page('album').open) page('album').close();
}

// --- Turning the camera on ---

let status = 'welcome'; // a key of texts.js
let start = { label: ['start'], action: () => turnOnCamera() }; // the button
let mustReload = false; // after a failure that only loading the page again can repair

function showWelcome(newStatus, label, action) {
  status = newStatus;
  start = { label, action };
  refreshWelcome();
}

function refreshWelcome() {
  setSpoken($('status'), text(status));
  setButton($('start'), [start.label, start.action]);
}

async function turnOnCamera() {
  if (!document.createElement('canvas').getContext('webgl2')) {
    showWelcome('noGraphics', ['startAgain'], turnOnCamera);
    return;
  }

  let wasOn = false;
  try {
    await live.turnOn({
      onOpening: () => showWelcome('waitingForCamera', ['oneMoment']),
      onLoading: part => {
        showWelcome('loading', part === null ? ['oneMoment'] : ['loaded', Math.floor(part * 100)]);
        $('start').style.setProperty('--part', String(part ?? 1));
      },
      onReady: () => {
        wasOn = true;
        refresh();
        activity.begin();
      },
    });
  } catch (error) {
    console.error(error);
    activity?.leave(); // stops what it was doing, and shows the same again when the camera is back
    if (CAMERA_ERRORS.includes(error.name)) {
      showWelcome(error.name, ['startAgain'], turnOnCamera);
    } else {
      // The libraries cannot recover from a failure. Loading the page again also frees their memory.
      mustReload = true;
      showWelcome(wasOn ? 'recognitionFailed' : 'loadingFailed', ['reload'], () => location.reload());
    }
    refresh();
    $('start').focus({ preventScroll: true });
  }
}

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
  activity?.refresh(); // the others do it when they open: they share the same elements
  refresh();
}

function drawAlbum() {
  album.refresh();
  if (demo.recordings) album.draw(demo.recordings, look());
}

function applySettings() {
  document.body.classList.toggle('no-english', !settings.english || settings.language === 'en');
  demo.setSlow(settings.slow);
  demo.colourFingertips = settings.fingerColours;
  if (demo.recordings) {
    drawAlbum();
    drawStill($('finger-preview'), WORDS.find(word => word.id === 'no'), demo.recordings, look());
    activity?.refresh();
    refresh();
  }
  refreshAttempts().catch(error => console.warn('Attempts cannot be kept here.', error));
}

// --- Start ---

// How large the character is when it is large: as much as the room above the words allows.
function fitToScreen() {
  const CHARACTER_HEIGHT = 255;
  const wordsHeight = WIDE.matches ? 490 : 410;
  const large = Math.min(1.6, innerWidth / 280, (innerHeight - wordsHeight) / CHARACTER_HEIGHT);
  document.body.style.setProperty('--large', String(Math.max(0.6, large)));
}
addEventListener('resize', () => {
  fitToScreen();
  placeStickers();
});
fitToScreen();

document.documentElement.style.setProperty('--max-sign', `${MAX_SIGN}ms`); // for the bar that shows the time left

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (!activity) refresh(); // it may be another day, with other words to ask for
  if (!live.on) return;
  keepAwake();
  camera.play().catch(console.warn); // the phone may have paused it while another app was open
});

// The album and the settings open over every screen.
for (const id of ['album', 'settings']) {
  $(`home-${id}`).onclick = $(`open-${id}`).onclick = () => {
    activity?.leave();
    page(id).showModal();
  };
}
$('close-album').onclick = () => page('album').close();
$('close-settings').onclick = () => page('settings').close();

// Space starts and stops an attempt, unless a button or link has the focus and uses it itself.
addEventListener('keydown', event => {
  const target = /** @type {Element} */ (event.target);
  const usedElsewhere = target.closest('button, a') || document.querySelector('dialog[open]');
  if (event.code !== 'Space' || usedElsewhere || !$('main').checkVisibility()) return;
  event.preventDefault();
  if (!event.repeat) activity.press();
});

applyLanguage();
applySettings();
demo.start().then(applySettings).catch(error => {
  console.error(error);
  $('demo-error').hidden = false;
});

// Loading the page again stays where the learner was, but the camera waits for a tap.
activity = live.activity = activityCalled(history.state?.activity);
activity?.enter();
refresh();
