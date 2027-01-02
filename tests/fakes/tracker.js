// Stands in for tracker.js in the page tests: always sees a well-lit person.
export const DARK = 70;

export class Tracker {
  static async load() {
    return new Tracker();
  }

  brightness = 200;

  async track() {
    globalThis.picturesTracked = (globalThis.picturesTracked ?? 0) + 1;
    if (globalThis.trackerCrashes) throw new Error('The tracker crashed');
    const poseLandmarks = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
    poseLandmarks[11].x = 0.7;
    poseLandmarks[12].x = 0.3;
    return { poseLandmarks };
  }
}
