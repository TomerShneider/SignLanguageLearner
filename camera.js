// The camera: opening it, reading its pictures, and showing them with the hands marked.
import { LEFT_SHOULDER, NOSE, RIGHT_SHOULDER, wasFound, x, y } from './points.js';
import { DARK } from './tracker.js';

const SIZE = 480; // pictures are squares of this many pixels

// What to tell the learner, by the name of the error.
export const CAMERA_ERRORS = {
  NoCameraAccess: 'הדפדפן לא מאפשר מצלמה בכתובת הזאת. פתח את האתר בכתובת שמתחילה ב-https.',
  NotAllowedError: 'אין גישה למצלמה. אשר אותה בהגדרות הדפדפן, או פתח את האתר ב-Safari או בכרום ולא מתוך אפליקציה.',
  NotFoundError: 'לא נמצאה מצלמה מחוברת.',
  NotReadableError: 'המצלמה תפוסה בתוכנה אחרת. סגור אותה ונסה שוב.',
  CameraStopped: 'המצלמה נותקה.',
};

const cameraError = name => Object.assign(new Error(name), { name });

// Returns a playing video of the learner.
export async function openCamera() {
  if (!navigator.mediaDevices) throw cameraError('NoCameraAccess'); // browsers hide it on plain http
  const video = document.createElement('video');
  video.muted = video.playsInline = true; // without these, phones refuse to play it inside the page
  video.srcObject = await navigator.mediaDevices.getUserMedia({
    video: { width: { ideal: 960 }, height: { ideal: 720 }, facingMode: 'user' },
  });
  try {
    await video.play();
  } catch (error) {
    closeCamera(video);
    throw error;
  }
  return video;
}

export function closeCamera(video) {
  for (const track of video.srcObject.getTracks()) track.stop();
}

// Goes through the camera's pictures as they come, each as a canvas with the centre square.
// Ends with an error when the camera is unplugged or taken away.
export async function* pictures(video) {
  const context = document.createElement('canvas').getContext('2d');
  context.canvas.width = context.canvas.height = SIZE;
  const [track] = video.srcObject.getVideoTracks();
  let lastTime = -1;

  for (;;) {
    await new Promise(requestAnimationFrame);
    if (track.readyState === 'ended') throw cameraError('CameraStopped');
    if (video.currentTime === lastTime) continue; // no new picture yet
    lastTime = video.currentTime;

    const { videoWidth, videoHeight } = video;
    const side = Math.min(videoWidth, videoHeight);
    context.drawImage(video, (videoWidth - side) / 2, (videoHeight - side) / 2, side, side, 0, 0, SIZE, SIZE);
    yield context.canvas;
  }
}

// The lines drawn on the learner's hand, as pairs of points.
const HAND_LINES = [
  [0, 1], [1, 2], [2, 3], [3, 4], // thumb
  [0, 5], [5, 6], [6, 7], [7, 8], // index
  [5, 9], [9, 10], [10, 11], [11, 12], // middle
  [9, 13], [13, 14], [14, 15], [15, 16], // ring
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17], // pinky
];

export function showPicture(canvas, picture, tracked) {
  if (canvas.width !== SIZE) canvas.width = canvas.height = SIZE;
  const context = canvas.getContext('2d');
  context.drawImage(picture, 0, 0);
  context.strokeStyle = '#ffd02e';
  context.lineWidth = 4;
  context.lineCap = 'round';
  for (const hand of [tracked?.leftHandLandmarks, tracked?.rightHandLandmarks]) {
    if (!hand) continue;
    context.beginPath();
    for (const [from, to] of HAND_LINES) {
      context.moveTo(hand[from].x * SIZE, hand[from].y * SIZE);
      context.lineTo(hand[to].x * SIZE, hand[to].y * SIZE);
    }
    context.stroke();
  }
}

// Is the picture good enough to recognise signs in? Returns what to tell the learner, or '' when all is well.
export function judgePicture(frame, brightness) {
  if (!wasFound(frame, NOSE)) return 'לא רואים אותך. היכנס לתמונה.';
  const sides = [x(frame, LEFT_SHOULDER), x(frame, RIGHT_SHOULDER)]; // from 0 to 1 across the picture
  const shoulderHeight = (y(frame, LEFT_SHOULDER) + y(frame, RIGHT_SHOULDER)) / 2;
  const tooClose = Math.min(...sides) < 0.02 || Math.max(...sides) > 0.98 || shoulderHeight > 0.8;
  if (tooClose) return 'קרוב מדי. התרחק עד שרואים את הכתפיים והחזה.';
  if (brightness < DARK) return 'חשוך. הבהרתי את התמונה, אבל עוד אור יעזור לזיהוי.';
  return '';
}
