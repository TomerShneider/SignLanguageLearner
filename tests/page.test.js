// Uses the page in a real Chrome with a made-up camera: every button, and everything that can go wrong.
// Only the last test loads the real models. The others get the modules in fakes/, so they decide what was recognised.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';
import { BIG_FILES } from '../download.js';
import { TEXTS } from '../texts.js';
import { serve } from '../tools/serve.js';

let server, browser;

before(async () => {
  server = await serve(0);
  browser = await chromium.launch({
    channel: 'chrome',
    args: [
      '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', // a camera, and permission to use it
      '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', // WebGL without a graphics card
    ],
  });
});

after(async () => {
  await browser?.close();
  server?.close();
});

/** @typedef {import('playwright-core').Page} Page */

// Opens the page. `prepare` may change the page before it loads.
// The page must never throw an error that nobody handles, whatever the test does to it.
/**
 * @param {string} name
 * @param {{ prepare?: (page: Page) => Promise<any>, realModels?: boolean }} options
 * @param {(page: Page) => Promise<any>} check
 */
function pageTest(name, { prepare, realModels = false }, check) {
  test(name, { timeout: 120_000 }, async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
    const click = page.click.bind(page);
    page.click = async (selector, options) => { // like a person, who first sees that the two buttons have changed
      if (/^#(main|second)/.test(selector)) await page.waitForTimeout(400);
      return click(selector, options);
    };
    const unhandled = [];
    const outside = [];
    page.on('pageerror', error => unhandled.push(error.message));
    page.on('request', request => {
      if (/^http/.test(request.url()) && new URL(request.url()).hostname !== '127.0.0.1') outside.push(request.url());
    });
    if (!realModels) {
      await page.route('**/recognizer.js', route => route.fulfill({ path: 'tests/fakes/recognizer.js' }));
      await page.route('**/tracker.js', route => route.fulfill({ path: 'tests/fakes/tracker.js' }));
    }
    await prepare?.(page);
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await check(page);
    assert.deepEqual(unhandled, []);
    assert.deepEqual(outside, []); // nothing may leave the device
    await page.close();
  });
}

const fails = path => page => page.route(`**/${path}*`, route => route.fulfill({ status: 500 }));

const see = (page, selector, text) => page.locator(selector).filter({ hasText: text, visible: true }).waitFor();

// From the home screen, or from where the page was loaded again.
async function startCamera(page) {
  await page.click('#learn:visible, #start:visible');
  await page.locator('#camera').waitFor();
}

const learned = ids => page => page.addInitScript(words => {
  localStorage.setItem('signs-done', localStorage.getItem('signs-done') ?? JSON.stringify(words));
}, ids);

async function openRecall(page) {
  await page.click('#recall');
  await page.locator('#camera').waitFor();
}

async function openFreeMode(page) {
  if (await page.isVisible('#go-home')) await page.click('#go-home');
  await page.click('#free');
  await page.locator('#said').waitFor();
}

// After a failure, the button loads the page again.
const reload = page => Promise.all([page.waitForEvent('load'), page.click('#start:has-text("טעינה מחדש")')]);

// Presses the button that starts an attempt, and ends the attempt as the test wishes.
async function attempt(page, id, details = {}, button = '#main', signNow = 'עכשיו, תסמן') {
  await page.click(button);
  await see(page, '#main', signNow);
  await page.evaluate(([word, more]) => globalThis.finishAttempt(word, more), [id, details]);
}

const choose = async (page, word) => {
  if (!await page.isVisible('#strip')) await page.click('#open-album'); // a wide screen shows the album all the time
  await page.click(`#stickers button:has-text("${word}")`);
};

async function setSetting(page, name) {
  await page.click('#open-settings');
  await page.click(`[data-setting="${name}"]`);
  await page.click('#close-settings');
}

// --- Using the page ---

pageTest('a learned word is celebrated and remembered, and the next one follows', {}, async page => {
  await startCamera(page);
  await choose(page, 'אבא');
  await attempt(page, 'dad');
  await see(page, '#success', 'אבא!');
  await page.click('#main:has-text("הלאה")');
  await see(page, '#word-en', 'BYE');
  await see(page, '#main', 'אני מוכן');
  await see(page, '#open-album', 'מדבקה אחת');
  await page.reload();
  await startCamera(page);
  await page.click('#open-album');
  await see(page, '#album-count', '1 מתוך 15');
  assert.deepEqual(await page.locator('#stickers button:not(.missing)').allInnerTexts(), ['אבא']);
});

pageTest('after a success the same word can be tried again', {}, async page => {
  await startCamera(page);
  await attempt(page, 'hello');
  await see(page, '#success', 'שלום!');
  await attempt(page, 'hello', {}, '#second:has-text("עוד פעם")');
  await see(page, '#success', 'שלום!');
});

pageTest('a miss is explained, and the learner chooses how to go on', {}, async page => {
  await startCamera(page);
  await choose(page, 'אבא');
  await attempt(page, 'mom');
  await see(page, '#missed', 'זה יצא אמא');
  await attempt(page, null, { noHand: true, guesses: [] });
  await see(page, '#missed', 'לא ראיתי יד');
  await attempt(page, null, { twoHands: true });
  await see(page, '#missed', 'ראיתי שתי ידיים');
  await see(page, '#word-en', 'DAD');
  await page.click('#second:has-text("מילה אחרת")');
  await see(page, '#word-en', 'BYE');
  await attempt(page, null, { noHand: true, guesses: [] });
  await see(page, '#how', 'תתרחק');
  await page.click('#open-settings');
  await page.click('#close-settings');
  await see(page, '#how', 'האצבעות מתקפלות'); // not what there was to fix any more
});

pageTest('another word is never the same word', {
  prepare: page => page.addInitScript(() => {
    const ids = 'hello thankyou please no mom dad bye drink water hungry happy sad home sleep'.split(' '); // all but YES
    localStorage.setItem('signs-done', JSON.stringify(ids));
  }),
}, async page => {
  await startCamera(page);
  await see(page, '#word-name', 'כן');
  await attempt(page, 'mom');
  await page.click('#second:has-text("מילה אחרת")');
  await see(page, '#word-name', 'לא');
});

pageTest('an attempt can be stopped, and choosing another word stops it too', {}, async page => {
  await startCamera(page);
  await page.click('#main');
  await page.click('#second:has-text("לעצור")');
  await see(page, '#main', 'אני מוכן');
  await page.waitForTimeout(2500); // the countdown must not go on by itself
  await see(page, '#main', 'אני מוכן');

  await page.click('#main');
  await see(page, '#main', 'עכשיו, תסמן');
  await choose(page, 'אבא');
  await see(page, '#word-en', 'DAD');
  await attempt(page, 'dad');
  await see(page, '#success', 'אבא!');
});

pageTest('the album opens, closes, and leads from free mode back to practice', {}, async page => {
  await startCamera(page);
  await page.click('#open-album');
  await page.click('#close-album');
  await see(page, '#main', 'אני מוכן');
  await openFreeMode(page);
  await choose(page, 'אבא');
  await see(page, '#word-name', 'אבא');
  await see(page, '#main', 'אני מוכן');
});

pageTest('pressing something during the flight into the album does not skip a word', {}, async page => {
  await startCamera(page);
  await attempt(page, 'hello');
  await page.click('#main:has-text("הלאה")');
  await choose(page, 'מים');
  await page.waitForTimeout(1200);
  await see(page, '#word-name', 'מים');
});

pageTest('settings change the page, and are remembered', {}, async page => {
  await startCamera(page);
  assert.equal(await page.isVisible('#word-en'), true);
  await setSetting(page, 'english');
  assert.equal(await page.isVisible('#word-en'), false);
  const fingertips = () => page.evaluate(() => /** @type {any} */ (document.getElementById('finger-preview')).toDataURL());
  const coloured = await fingertips();
  await setSetting(page, 'fingerColours');
  assert.notEqual(await fingertips(), coloured);
  await page.reload();
  await startCamera(page);
  assert.equal(await page.isVisible('#word-en'), false);
});

const visibleText = page => page.evaluate(() => `${document.title} ${document.body.innerText}`);

pageTest('the page speaks English too, and the signs stay the same', {}, async page => {
  await page.click('#other-language');
  await see(page, '#learn', 'Next word');
  await startCamera(page);
  await see(page, '#word-name', 'Hello');
  await attempt(page, 'mom', {}, '#main', 'Now sign it');
  await see(page, '#missed', 'That looked like “Mom”');
  assert.doesNotMatch(await visibleText(page), /[א-ת]/);
  await page.click('#open-album');
  await see(page, '#stickers', 'Thank you');
  await page.click('#close-album');
  await page.reload();
  await see(page, '#start', 'Turn on the camera'); // remembered

  await startCamera(page);
  await page.click('#open-settings');
  await page.click('#language label:has-text("עברית")');
  await page.click('#close-settings');
  await see(page, '#word-name', 'שלום');
  assert.equal(await page.getAttribute('html', 'dir'), 'rtl');
});

test('both languages say the same things, and the page asks only for texts that exist', async () => {
  const kinds = texts => Object.entries(texts).map(([key, value]) => `${key}: ${typeof value}`);
  assert.deepEqual(kinds(TEXTS.en), kinds(TEXTS.he));
  const html = await fs.readFile('index.html', 'utf8');
  for (const [, key] of html.matchAll(/data-(?:text|label)="(\w+)"/g)) assert.ok(TEXTS.he[key], key);
});

pageTest('the page can go on by itself after a success', {}, async page => {
  await startCamera(page);
  await setSetting(page, 'autoNext');
  await attempt(page, 'hello');
  await see(page, '#success', 'שלום!');
  await see(page, '#word-name', 'תודה');
  await see(page, '#main', 'אני מוכן'); // the next attempt waits for the learner
  await attempt(page, 'thankyou');
  await attempt(page, 'thankyou', {}, '#second:has-text("עוד פעם")');
  await see(page, '#success', 'תודה!');
});

pageTest('the tracker rests between attempts, so that everything moves smoothly', {}, async page => {
  await startCamera(page);
  const trackedIn = async milliseconds => {
    await page.evaluate(() => { globalThis.picturesTracked = 0; });
    await page.waitForTimeout(milliseconds);
    return page.evaluate(() => globalThis.picturesTracked);
  };
  assert.ok(await trackedIn(2000) <= 3);
  await page.click('#main');
  assert.ok(await trackedIn(1000) > 5);
  await page.click('#open-settings');
  assert.ok(await trackedIn(2000) <= 3);
});

pageTest('the character goes on from where it was when the word changes', {}, async page => {
  const moved = await page.evaluate(async () => {
    const { Demo } = await import(new URL('character/demo.js', location.href).href);
    const { WORDS } = await import(new URL('words.js', location.href).href);
    const demo = new Demo(document.createElement('canvas'));
    demo.hidden = true; // it is drawn only here
    demo.word = WORDS.find(word => word.id === 'hungry');
    await demo.start();
    demo.startTime = 0;
    demo.draw(1500);
    const old = demo.shown.pose;
    demo.show(WORDS.find(word => word.id === 'dad'));
    demo.draw(demo.startTime + 10);
    return Math.max(...demo.shown.pose.map((point, i) => Math.hypot(point[0] - old[i][0], point[1] - old[i][1])));
  });
  assert.ok(moved < 0.05, `${moved} shoulder widths`);
});

pageTest('the screen stays on while the camera is on', {
  prepare: page => page.addInitScript(() => {
    Object.defineProperty(navigator, 'wakeLock', { value: {
      request: async () => {
        globalThis.screenKeptOn = true;
        const lock = { released: false, release: () => { lock.released = true; globalThis.screenKeptOn = false; } };
        return lock;
      },
    } });
  }),
}, async page => {
  await startCamera(page);
  assert.equal(await page.evaluate(() => globalThis.screenKeptOn), true);
  await page.click('#main');
  await page.evaluate(() => { globalThis.trackerCrashes = true; });
  await see(page, '#status', 'הזיהוי נעצר');
  assert.equal(await page.evaluate(() => globalThis.screenKeptOn), false);
});

pageTest('a word that may be signed with two hands is not blamed for it', {}, async page => {
  await startCamera(page);
  await choose(page, 'שמח');
  await attempt(page, null, { twoHands: true });
  await see(page, '#missed', 'כמעט');
});

pageTest('a word from free mode does not show up in practice', {}, async page => {
  await startCamera(page);
  await openFreeMode(page);
  await page.evaluate(() => {
    globalThis.pushTakes = 500;
    globalThis.sayNext('mom');
  });
  await page.waitForTimeout(200);
  await page.click('#go-home');
  await startCamera(page);
  await page.waitForTimeout(600);
  await see(page, '#main', 'אני מוכן');
  assert.equal(await page.textContent('#announcement'), '');
});

pageTest('the table says so when the check of the hand decided', {}, async page => {
  await startCamera(page);
  await setSetting(page, 'developer');
  await attempt(page, 'mom', { correctedTo: { he: 'אמא', en: 'MOM' } });
  await see(page, '#correction', 'לכן אמא');
});

pageTest('free mode in English does not write the word twice', {}, async page => {
  await page.click('#other-language');
  await startCamera(page);
  await openFreeMode(page);
  await page.evaluate(() => globalThis.sayNext('mom'));
  await see(page, '#said-words', 'Mom');
  assert.equal(await page.isVisible('#said-words .english'), false);
});

pageTest('free mode does not listen behind another page', {}, async page => {
  await startCamera(page);
  await openFreeMode(page);
  await page.click('#open-settings');
  await page.evaluate(() => globalThis.sayNext('mom'));
  await page.waitForTimeout(500);
  assert.equal(await page.locator('#said-words b').count(), 0);
});

pageTest('free mode collects the words', {}, async page => {
  await startCamera(page);
  await openFreeMode(page);
  assert.equal(await page.isVisible('#main'), false);
  for (const id of ['mom', 'hello']) {
    await page.evaluate(word => globalThis.sayNext(word), id);
    await see(page, '#said-words', id.toUpperCase());
  }
  assert.deepEqual(await page.locator('#said-words b').allInnerTexts(), ['אמא', 'שלום']);
  await page.click('#clear-said');
  assert.equal(await page.textContent('#said-words'), '');
  assert.equal(await page.isVisible('#how-to-speak'), true);
  await page.click('#go-home');
  await startCamera(page);
  assert.equal(await page.isVisible('#main'), true);
});

pageTest('developer mode shows what was seen, and keeps attempts that can be exported and deleted', {}, async page => {
  await startCamera(page);
  await attempt(page, 'mom'); // not kept, and not explained
  assert.equal(await page.isVisible('#guesses'), false);
  await setSetting(page, 'developer');
  await attempt(page, 'mom');
  await see(page, '#guesses', 'אבא');
  await see(page, '#speed', '20');
  assert.equal(await page.isVisible('#correction'), false);
  await page.click('#open-settings');
  await see(page, '#attempts-count', 'ניסיון אחד');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#export-attempts')]);
  const { format, tries } = JSON.parse(await fs.readFile(await download.path(), 'utf8'));
  assert.equal(format, 1);
  assert.equal(tries.length, 1);
  assert.equal(tries[0].got, 'mom');
  assert.equal(Buffer.from(tries[0].points, 'base64').length, tries[0].frames * 543 * 3 * 2);
  page.once('dialog', dialog => dialog.dismiss());
  await page.click('#clear-attempts');
  assert.equal(await page.isVisible('#attempts'), true);
  page.once('dialog', dialog => dialog.accept());
  await page.click('#clear-attempts');
  await page.locator('#attempts').waitFor({ state: 'hidden' });
});

pageTest('space starts and stops an attempt, except on a button', {}, async page => {
  await startCamera(page);
  const leaveButtons = () => page.evaluate(() => /** @type {HTMLElement} */ (document.activeElement).blur());
  await leaveButtons();
  await page.keyboard.down('Space');
  await page.keyboard.down('Space'); // a key that is held down repeats
  await page.keyboard.up('Space');
  await see(page, '#second', 'לעצור');
  await page.keyboard.press('Space');
  await see(page, '#main', 'אני מוכן');

  await page.waitForTimeout(400);
  await page.focus('#main'); // from the keyboard, the same key starts and stops
  await page.keyboard.press('Space');
  await see(page, '#second', 'לעצור');
  await page.keyboard.press('Space');
  await see(page, '#main', 'אני מוכן');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'main');

  await page.click('#open-settings');
  await page.focus('[data-setting="slow"]');
  await page.keyboard.press('Space');
  assert.equal(await page.isChecked('[data-setting="slow"]'), true);
  await leaveButtons();
  await page.keyboard.press('Space'); // nothing starts behind the open page
  await page.keyboard.press('Escape');
  await see(page, '#main', 'אני מוכן');
});

pageTest('the page fits a phone and a computer', {}, async page => {
  await startCamera(page);
  const width = () => page.evaluate(() => document.documentElement.scrollWidth);
  assert.equal(await width(), 390);
  assert.equal(await page.isVisible('#strip'), false);

  await page.click('#open-album');
  await page.setViewportSize({ width: 1280, height: 800 });
  assert.equal(await width(), 1280);
  await choose(page, 'אבא');
  await attempt(page, 'dad');
  await see(page, '#success', 'אבא!');
  await page.click('#main');
  await see(page, '#word-name', 'ביי');
});

const isBig = request => BIG_FILES.some(file => request.url().endsWith(`${file.path}?${file.version}`));

pageTest('the big files are downloaded only on the first visit', {}, async page => {
  const downloaded = [];
  page.on('request', request => { if (isBig(request)) downloaded.push(request.url()); });
  await page.evaluate(async () => (await caches.open('big-files')).put('signs.onnx?old', new Response('old')));
  await startCamera(page);
  assert.equal(downloaded.length, BIG_FILES.length);
  await page.reload();
  await startCamera(page);
  assert.equal(downloaded.length, BIG_FILES.length);
  const kept = await page.evaluate(async () => (await (await caches.open('big-files')).keys()).length);
  assert.equal(kept, BIG_FILES.length); // the old version is gone
});

// --- From screen to screen ---

// Remembers every camera stream that was opened.
const watchStreams = page => page.addInitScript(() => {
  const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  globalThis.streams = [];
  navigator.mediaDevices.getUserMedia = async options => {
    await globalThis.beforeCamera;
    const stream = await open(options);
    globalThis.streams.push(stream);
    return stream;
  };
});
const camerasOn = page => page.evaluate(() => (
  globalThis.streams.filter(stream => stream.getTracks().some(track => track.readyState === 'live')).length));

pageTest('the home screen asks for nothing, and shows the next word', { prepare: watchStreams }, async page => {
  const downloaded = [];
  page.on('request', request => { if (isBig(request)) downloaded.push(request.url()); });
  await see(page, '#next-word', 'שלום');
  await see(page, '#introduction', 'אני מראה לך סימן');
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => globalThis.streams.length), 0);
  assert.equal(downloaded.length, 0);

  await startCamera(page);
  await attempt(page, 'hello');
  await see(page, '#success', 'שלום!');
  await page.goBack();
  await see(page, '#next-word', 'תודה');
  await see(page, '#home-album', 'מדבקה אחת');
  assert.equal(await page.isVisible('#introduction'), false);
  await startCamera(page);
  await see(page, '#word-name', 'תודה');
  await see(page, '#main', 'אני מוכן');
});

pageTest('the camera is on only where it is needed, and comes back', { prepare: watchStreams }, async page => {
  await startCamera(page);
  assert.equal(await camerasOn(page), 1);
  await page.click('#main'); // leaving stops the attempt too
  await page.goBack();
  await see(page, '#next-word', 'שלום');
  assert.equal(await camerasOn(page), 0);
  await page.goForward();
  await see(page, '#main', 'אני מוכן');
  assert.equal(await camerasOn(page), 1);
  await attempt(page, 'hello');
  await see(page, '#success', 'שלום!');
});

pageTest('leaving while the camera opens turns it off, and the next time works', { prepare: watchStreams }, async page => {
  await page.evaluate(() => {
    globalThis.beforeCamera = new Promise(resolve => { globalThis.allowCamera = resolve; });
  });
  await page.click('#learn');
  await see(page, '#status', 'ממתין');
  await page.click('#cancel');
  await page.click('#free'); // and another activity waits for the same permission
  await see(page, '#status', 'ממתין');
  await page.evaluate(() => globalThis.allowCamera());
  await page.locator('#said').waitFor();
  assert.equal(await camerasOn(page), 1);
  await page.click('#go-home');
  await see(page, '#learn', 'ללמוד');
  await page.waitForTimeout(300);
  assert.equal(await camerasOn(page), 0);
});

pageTest('a double tap on the way home does not leave the site', {}, async page => {
  await startCamera(page);
  await page.evaluate(() => {
    document.getElementById('go-home').click();
    document.getElementById('go-home').click();
  });
  await see(page, '#learn', 'ללמוד');
  await page.waitForTimeout(300);
  assert.match(page.url(), /^http/);
  await startCamera(page); // and the button works again
  await page.click('#go-home');
  await see(page, '#learn', 'ללמוד');
});

pageTest('the screen may turn off at home, even when the browser was slow to keep it on', {
  prepare: page => page.addInitScript(() => {
    globalThis.locks = [];
    Object.defineProperty(navigator, 'wakeLock', { value: {
      request: async () => {
        await new Promise(resolve => setTimeout(resolve, 300));
        const lock = { released: false, release: () => { lock.released = true; } };
        globalThis.locks.push(lock);
        return lock;
      },
    } });
  }),
}, async page => {
  const held = () => page.evaluate(() => globalThis.locks.filter(lock => !lock.released).length);
  for (const id of ['learn', 'cancel', 'learn']) {
    await page.evaluate(button => document.getElementById(button).click(), id);
    await page.waitForTimeout(50);
  }
  await page.locator('#camera').waitFor();
  await page.waitForTimeout(500);
  assert.equal(await held(), 1);
  await page.click('#go-home');
  await page.waitForTimeout(500);
  assert.equal(await held(), 0);
});

pageTest('from the keyboard, the focus follows from screen to screen', { prepare: watchStreams }, async page => {
  const focused = () => page.evaluate(() => document.activeElement.id);
  await page.evaluate(() => {
    globalThis.beforeCamera = new Promise(resolve => { globalThis.allowCamera = resolve; });
  });
  await page.focus('#learn');
  await page.keyboard.press('Enter');
  assert.equal(await focused(), 'start');
  await page.evaluate(() => globalThis.allowCamera());
  await page.locator('#camera').waitFor();
  assert.equal(await focused(), 'main');
  await page.goBack();
  await see(page, '#learn', 'ללמוד');
  assert.equal(await focused(), 'learn');
});

pageTest('coming back while the files load goes on with the loading', {
  prepare: page => page.route('**/labels.json', async route => {
    await new Promise(resolve => setTimeout(resolve, 2500)); // the last thing to load
    await route.continue();
  }),
}, async page => {
  await page.click('#learn');
  await see(page, '#status', 'בפעם הראשונה');
  await page.click('#cancel');
  await page.click('#learn');
  await see(page, '#status', 'בפעם הראשונה');
  await page.locator('#camera').waitFor();
  await see(page, '#main', 'אני מוכן');
});

pageTest('going from free mode to practice keeps the camera, drops the last word, and home is one step back', {
  prepare: watchStreams,
}, async page => {
  await openFreeMode(page);
  await page.evaluate(() => {
    globalThis.pushTakes = 2500; // longer than opening the album
    globalThis.sayNext('mom');
  });
  await page.waitForTimeout(200);
  await choose(page, 'אבא');
  await page.waitForTimeout(2800);
  await see(page, '#word-name', 'אבא');
  assert.equal(await page.textContent('#announcement'), '');
  assert.equal(await page.evaluate(() => globalThis.streams.length), 1);
  await page.click('#go-home');
  await see(page, '#next-word', 'אבא');
});

pageTest('leaving in the middle of an attempt ends it', {}, async page => {
  await startCamera(page);
  await page.click('#main');
  await see(page, '#main', 'עכשיו, תסמן');
  await page.goBack();
  await see(page, '#learn', 'ללמוד');
  assert.equal(await page.getAttribute('body', 'data-step'), 'ready');
  await page.evaluate(() => globalThis.finishAttempt('hello', {})); // too late
  await page.waitForTimeout(200);
  await see(page, '#home-album', 'האלבום שלי');
});

pageTest('settings open from the home screen, and change it', {}, async page => {
  await page.click('#home-settings');
  await page.click('#language label:has-text("English")');
  await page.click('#close-settings');
  await see(page, '#next-word', 'Hello');
  await page.click('#free');
  await see(page, '#how-to-speak', 'Sign one word');
});

pageTest('a word can be chosen in the album from the home screen', {}, async page => {
  await page.click('#home-album');
  await page.click('#stickers button:has-text("אבא")');
  await page.locator('#camera').waitFor();
  await see(page, '#word-name', 'אבא');
  await page.goBack();
  await see(page, '#next-word', 'אבא');
});

pageTest('the way back closes a page that is open', {}, async page => {
  await startCamera(page);
  await page.click('#open-settings');
  await page.goBack();
  await see(page, '#learn', 'ללמוד');
  assert.equal(await page.locator('dialog[open]').count(), 0);
});

pageTest('after a failure the home screen still works, and the button to repair it stays', {
  prepare: fails('signs.onnx'),
}, async page => {
  await page.click('#learn');
  await see(page, '#status', 'הטעינה נכשלה');
  await page.click('#cancel');
  await page.click('#free');
  await see(page, '#start', 'טעינה מחדש');
});

// --- From memory ---

const characterIsSeen = page => page.evaluate(() => getComputedStyle(document.getElementById('demo')).visibility === 'visible');

pageTest('from memory opens after the first sticker, and until then leads to the lesson', {}, async page => {
  await see(page, '#recall', 'ייפתח אחרי המדבקה הראשונה');
  await page.click('#recall');
  await page.locator('#camera').waitFor();
  await see(page, '#word-name', 'שלום');
  assert.equal(await characterIsSeen(page), true);
  await attempt(page, 'hello');
  await see(page, '#success', 'שלום!');
  await page.goBack();
  await see(page, '#recall', 'מילה אחת מחכה');
});

pageTest('a word signed from memory turns to gold, and comes back tomorrow', { prepare: learned(['mom']) }, async page => {
  const sticker = () => page.evaluate(() => {
    const canvas = /** @type {HTMLCanvasElement} */ (document.querySelectorAll('#stickers canvas')[5]);
    return canvas.toDataURL();
  });
  const white = await sticker();
  await openRecall(page);
  await see(page, '#question', 'איך מסמנים');
  await see(page, '#word-name', 'אמא');
  await see(page, '#how', 'בלי לראות את הדמות');
  await page.waitForTimeout(1000); // the character must be gone by now
  assert.equal(await characterIsSeen(page), false);
  assert.equal(await page.isVisible('#real-video'), false);
  assert.equal(await page.isVisible('#open-album'), false);

  await attempt(page, null);
  await see(page, '#how', 'רמז'); // the advice does not tell how
  assert.equal(await characterIsSeen(page), false);
  await attempt(page, 'mom');
  await see(page, '#praise', 'הפכה לזהב');
  await see(page, '#later', 'מחר');
  assert.equal(await characterIsSeen(page), true);
  await page.click('#main');
  await see(page, '#success', 'סיימת!');
  await see(page, '#praise', '1 מתוך 1');
  await page.click('#second:has-text("בית")');
  await see(page, '#recall', 'הכול טרי');
  assert.notEqual(await sticker(), white);
  assert.equal(await page.getAttribute('#stickers button:nth-child(6)', 'aria-label'), 'אמא, יש מדבקת זהב');

  await page.reload();
  await see(page, '#recall', 'הכול טרי'); // remembered
  await openRecall(page); // and can be practised anyway, which does not change the date
  await attempt(page, 'mom');
  await see(page, '#praise', 'עוד פעם');
  assert.equal(await page.isVisible('#later'), false);
});

pageTest('with a hint there is no gold, and the word comes back once in the same round', {
  prepare: learned(['mom']),
}, async page => {
  await openRecall(page);
  await page.click('#second:has-text("רמז")');
  await see(page, '#how', 'האגודל נוגע בסנטר');
  await see(page, '#real-video', 'סרטון');
  assert.equal(await characterIsSeen(page), true);
  assert.equal(await page.isVisible('#second'), false);
  await attempt(page, 'mom');
  await see(page, '#praise', 'עם רמז');
  await see(page, '#later', 'תחזור עוד מעט');
  await page.click('#main');
  await see(page, '#round', '2 מתוך 2');
  await page.waitForTimeout(1000);
  assert.equal(await characterIsSeen(page), false);
  await page.click('#second:has-text("רמז")');
  await attempt(page, 'mom');
  await see(page, '#later', 'בסיבוב הבא');
  await page.click('#main');
  await see(page, '#praise', '0 מתוך 1');
  await page.click('#second:has-text("בית")');
  await see(page, '#recall', 'מילה אחת מחכה');
  assert.equal(await page.getAttribute('#stickers button:nth-child(6)', 'aria-label'), 'אמא, יש מדבקה');
});

pageTest('a round asks for every word once, and for no more than eight', {
  prepare: learned('hello thankyou please yes no mom dad bye drink water'.split(' ')),
}, async page => {
  await openRecall(page);
  await see(page, '#round', '1 מתוך 8');
  const asked = [];
  for (let i = 0; i < 8; i++) {
    const id = await page.textContent('#word-en');
    asked.push(id);
    await attempt(page, id.toLowerCase().replace(' ', ''));
    await see(page, '#success', '!');
    await page.click('#main');
  }
  assert.equal(new Set(asked).size, 8);
  await see(page, '#praise', '8 מתוך 8');
  await page.click('#main:has-text("עוד סיבוב")');
  await see(page, '#round', '1 מתוך 2');
});

const tapTwice = (page, selector) => page.evaluate(async button => {
  document.querySelector(button).click();
  await new Promise(resolve => setTimeout(resolve, 150));
  document.querySelector(button).click();
}, selector);

pageTest('a double tap does not press what appears under the finger', { prepare: learned(['mom']) }, async page => {
  await openRecall(page);
  await page.click('#main');
  await tapTwice(page, '#second'); // Stop, and then Hint is there
  await see(page, '#main', 'אני מוכן');
  assert.equal(await page.getAttribute('body', 'data-hinted'), null);
  await attempt(page, 'mom');
  await see(page, '#success', 'אמא!');
  await page.waitForTimeout(400);
  await tapTwice(page, '#main'); // Next, and then Another round is there
  await see(page, '#success', 'סיימת!');
  await see(page, '#main', 'עוד סיבוב');
});

pageTest('looking at the settings after a success goes on with the round', { prepare: learned(['mom', 'dad']) }, async page => {
  await page.setViewportSize({ width: 1280, height: 800 }); // where the settings can be reached at every moment
  await openRecall(page);
  for (const next of ['2 מתוך 2', null]) {
    await attempt(page, (await page.textContent('#word-en')).toLowerCase());
    await see(page, '#praise', 'לזהב');
    await page.click('#open-settings');
    await page.click('#close-settings');
    if (next) await see(page, '#round', next);
  }
  await see(page, '#success', 'סיימת!');
  await page.click('#open-settings');
  await page.click('#close-settings');
  await see(page, '#praise', '2 מתוך 2');
});

pageTest('the home screen notices that a day has passed', { prepare: learned(['mom']) }, async page => {
  await openRecall(page);
  await attempt(page, 'mom');
  await see(page, '#later', 'מחר');
  await page.goBack();
  await see(page, '#recall', 'הכול טרי');
  await page.evaluate(() => {
    const now = Date.now();
    const Original = Date;
    globalThis.Date = /** @type {any} */ (class extends Original {
      constructor() { super(now + 86_400_000); }
    });
    document.dispatchEvent(new Event('visibilitychange')); // back from another app
  });
  await see(page, '#recall', 'מילה אחת מחכה');
});

pageTest('advice from memory does not tell what the hand looks like, until there is a hint', {
  prepare: async page => {
    await learned(['yes'])(page);
    await page.route('**/advice.js', route => route.fulfill({
      contentType: 'text/javascript', body: 'export const advise = () => globalThis.advice;',
    }));
  },
}, async page => {
  await openRecall(page);
  await page.evaluate(() => { globalThis.advice = 'closeHand'; });
  await attempt(page, 'no');
  await see(page, '#how', 'תבקש רמז');
  await page.evaluate(() => { globalThis.advice = 'handLow'; });
  await attempt(page, 'no');
  await see(page, '#how', 'תרים אותה');
  await page.click('#second:has-text("רמז")');
  await page.evaluate(() => { globalThis.advice = 'closeHand'; });
  await attempt(page, 'no');
  await see(page, '#how', 'לאגרוף');
});

pageTest('settings changed in the middle of a game stay in the game', { prepare: learned(['mom']) }, async page => {
  await openRecall(page);
  await setSetting(page, 'fingerColours');
  await page.click('#open-settings');
  await page.click('#language label:has-text("English")');
  await page.click('#close-settings');
  await see(page, '#word-name', 'Mom');
  await see(page, '#second', 'Hint');
  await attempt(page, 'mom', {}, '#main', 'Now sign it');
  await see(page, '#praise', 'turned to gold');
});

pageTest('on a wide screen the album does not give the answer away', { prepare: learned(['mom']) }, async page => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openRecall(page);
  assert.equal(await page.isVisible('#stickers'), false);
  await page.click('#go-home');
  await startCamera(page);
  assert.equal(await page.isVisible('#stickers'), true);
});

for (const [name, kept] of [['damaged', '{"mom":'], ['strange', '{"mom":{"times":"x"},"dad":null}'], ['empty', 'null']]) {
  pageTest(`${name} progress asks for every word again`, {
    prepare: async page => {
      await learned(['mom', 'dad'])(page);
      await page.addInitScript(value => localStorage.setItem('remembered', value), kept);
    },
  }, page => see(page, '#recall', '2 מילים מחכות'));
}

// --- When something goes wrong ---

pageTest('a download that gets stuck starts again by itself', {
  prepare: page => page.route('**/signs.onnx*', () => {}, { times: 1 }), // never answers the first time
}, async page => {
  const downloaded = [];
  page.on('request', request => { if (isBig(request)) downloaded.push(request.url()); });
  await startCamera(page);
  assert.equal(downloaded.length, BIG_FILES.length + 1); // only the stuck file is downloaded again
});

const blocked = name => page => page.addInitScript(property => {
  Object.defineProperty(window, property, { get() { throw new DOMException('blocked', 'SecurityError'); } });
}, name);

for (const storage of ['localStorage', 'indexedDB', 'caches']) {
  pageTest(`practice works when the browser blocks ${storage}`, { prepare: blocked(storage) }, async page => {
    await startCamera(page);
    await attempt(page, 'hello');
    await see(page, '#success', 'שלום!');
    await page.click('#main');
    await see(page, '#open-album', 'מדבקה אחת');
  });
}

pageTest('damaged progress starts from zero', {
  prepare: page => page.addInitScript(() => localStorage.setItem('signs-done', '{oops')),
}, async page => {
  await startCamera(page);
  await see(page, '#open-album', 'האלבום שלי');
  assert.equal(await page.locator('#stickers .missing').count(), 15);
});

pageTest('a demo that does not load says so', { prepare: fails('demos.json') }, async page => {
  await startCamera(page);
  await see(page, '#demo-error', 'לא נטענה');
});

for (const file of ['signs.onnx', 'labels.json']) {
  pageTest(`a failed download of ${file} can be tried again`, { prepare: fails(file) }, async page => {
    await page.click('#learn');
    await see(page, '#status', 'הטעינה נכשלה');
    await page.unroute(`**/${file}*`);
    await reload(page);
    await startCamera(page);
  });
}

pageTest('without access to a camera the page explains why', {
  prepare: page => page.addInitScript(() => Object.defineProperty(navigator, 'mediaDevices', { value: undefined })),
}, async page => {
  await page.click('#learn');
  await see(page, '#status', 'https');
});

pageTest('a crash in the middle of practice stops it, and the camera can be restarted', {}, async page => {
  await startCamera(page);
  await page.click('#main');
  await page.evaluate(() => { globalThis.trackerCrashes = true; });
  await see(page, '#status', 'הזיהוי נעצר');
  assert.equal(await page.isVisible('#main'), false);
  await reload(page);
  await startCamera(page);
  await see(page, '#main', 'אני מוכן');
});

pageTest('after a crash the page must be loaded again, also by way of the home screen', {}, async page => {
  await startCamera(page);
  await page.click('#main');
  await page.evaluate(() => { globalThis.trackerCrashes = true; });
  await see(page, '#status', 'הזיהוי נעצר');
  await page.click('#cancel');
  await page.click('#learn');
  await see(page, '#status', 'הזיהוי נעצר');
  await reload(page);
});

pageTest('unplugging the camera is noticed', {
  prepare: page => page.addInitScript(() => {
    const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async options => {
      const stream = await open(options);
      Object.assign(globalThis, { unplug: () => stream.getTracks().forEach(track => track.stop()) });
      return stream;
    };
  }),
}, async page => {
  await startCamera(page);
  await page.evaluate(() => globalThis.unplug());
  await see(page, '#status', 'המצלמה נותקה');
});

pageTest('when the video does not play, the camera is turned off', {
  prepare: page => page.addInitScript(() => {
    HTMLMediaElement.prototype.play = function () {
      Object.assign(globalThis, { stream: this.srcObject });
      return Promise.reject(new DOMException('no', 'AbortError'));
    };
  }),
}, async page => {
  await page.click('#learn');
  await see(page, '#start', 'טעינה מחדש');
  assert.deepEqual(await page.evaluate(() => globalThis.stream.getTracks().map(track => track.readyState)), ['ended']);
});

pageTest('a library that failed to load works after loading the page again', {
  realModels: true,
  prepare: fails('ort/ort-wasm-simd-threaded.mjs'),
}, async page => {
  await page.click('#learn');
  await see(page, '#status', 'הטעינה נכשלה');
  await page.unroute('**/ort/ort-wasm-simd-threaded.mjs*');
  await reload(page);
  await startCamera(page);
});

// --- Everything together ---

pageTest('the real models load and look for a person', { realModels: true }, async page => {
  await startCamera(page);
  await see(page, '#picture-quality', 'לא רואים אותך'); // the made-up camera shows no one
  await page.click('#main');
  await see(page, '#missed', 'לא ראיתי יד');
});
