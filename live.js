// The camera and the recognition together: turning them on and off, and following the learner in between.
import { closeCamera, drawHandLines, judgePicture, keepAwake, letSleep, openCamera, pictures } from './camera.js';
import { fetchJson, loadBigFiles } from './download.js';
import { toFrame } from './points.js';
import { Recognizer } from './recognizer.js';
import { Tracker } from './tracker.js';
import { WORDS } from './words.js';

export class Live {
  // onQuality is called with what is wrong with the picture: a key of texts.js, or null.
  constructor(video, handLines, onQuality) {
    this.video = video;
    this.handLines = handLines;
    this.onQuality = onQuality;
    this.on = false;
    this.activity = null; // what the learner is doing now: see Lesson and FreeMode
    this.tracker = null; // these two are loaded when the camera is first turned on
    this.recognizer = null;
    this.broken = null; // the error, when loading them failed. They cannot recover from it, only the whole page can.
    this.turn = null; // replaced whenever the camera is turned on or off, so that older work knows it is no longer wanted
    this.work = Promise.resolve(); // ends when the last turn has let go of the camera and the tracker
  }

  // Resolves when the camera was turned off, and fails when something went wrong.
  // onOpening is called when the browser is asked for the camera.
  // onLoading is called with the part of the big files that is here, or with null when only preparing them is left.
  turnOn({ onOpening, onLoading, onReady }) {
    const turn = this.turn = {};
    const isWanted = () => this.turn === turn;
    const before = this.work;
    keepAwake();

    const run = async () => {
      await before; // only one at a time may use the tracker
      if (!isWanted()) return;
      try {
        if (this.broken) throw this.broken;
        onOpening();
        await openCamera(this.video);
        if (!isWanted()) return;
        if (!this.recognizer) await this.load(onLoading); // goes on when the learner leaves, to be ready for the next time
        if (!isWanted()) return;
        this.on = true;
        onReady();
        await this.watch(isWanted);
      } catch (error) {
        if (isWanted() || error === this.broken) throw error; // otherwise the camera was only closed in the middle of opening
      } finally {
        closeCamera(this.video);
        if (isWanted()) this.turnOff();
      }
    };
    const work = run();
    this.work = work.catch(() => {}); // the caller hears about it
    return work;
  }

  turnOff() {
    this.turn = null;
    this.on = false;
    closeCamera(this.video);
    letSleep();
    this.handLines.hidden = true;
    this.onQuality(null);
  }

  async load(onLoading) {
    try {
      await this.loadFiles(onLoading);
    } catch (error) {
      this.broken = error;
      throw error;
    }
  }

  async loadFiles(onLoading) {
    const files = await loadBigFiles(onLoading);
    onLoading(null);

    ort.env.wasm.numThreads = 1; // more threads need HTTP headers that GitHub Pages cannot send
    ort.env.wasm.wasmPaths = { wasm: files['ort/ort-wasm-simd-threaded.wasm'] };
    const session = await ort.InferenceSession.create(files['signs.onnx'], { executionProviders: ['wasm'] });
    const labels = await fetchJson('labels.json');
    const recognizer = new Recognizer(session, labels, WORDS);
    await recognizer.score(Array(20).fill(toFrame({}))); // the first run is slow, so get it over with now

    this.tracker = await Tracker.load(name => files[`mp/${name}`] ?? `mp/${name}`);
    this.recognizer = recognizer;
    for (const url of Object.values(files)) URL.revokeObjectURL(url); // frees the memory
  }

  // How long to wait before tracking another picture, in milliseconds. Tracking blocks the page for a moment, and
  // everything that moves with it. So it follows the learner only while signing, and looks now and then otherwise.
  trackEvery() {
    return document.querySelector('dialog[open]') ? Infinity : this.activity.trackEvery();
  }

  isFollowing() {
    return this.trackEvery() === 0;
  }

  async watch(isWanted) {
    let lastTracked = -Infinity;
    for await (const picture of pictures(this.video)) {
      if (!this.isFollowing()) this.handLines.hidden = true; // the video goes on without them
      const time = performance.now();
      if (time - lastTracked < this.trackEvery()) continue;
      const tracked = await this.tracker.track(picture);
      if (!isWanted()) return;
      lastTracked = performance.now();
      if (this.isFollowing()) drawHandLines(this.handLines, tracked);
      if (!tracked) continue;

      const frame = toFrame(tracked);
      this.onQuality(judgePicture(frame, this.tracker.brightness));
      const { activity } = this;
      if (!this.isFollowing() || !activity.isListening()) continue;
      const decision = await this.recognizer.push(frame, time);
      if (decision && isWanted() && activity === this.activity) activity.hear(decision); // it may have changed meanwhile
    }
  }
}
