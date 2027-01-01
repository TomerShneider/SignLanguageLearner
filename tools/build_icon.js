// Draws icon.png, the character waving: node tools/build_icon.js
// It uses the same Chrome as the tests, so run `npm install` once before.
import fs from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { serve } from './serve.js';

const server = await serve(0);
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
await page.goto(`http://127.0.0.1:${server.address().port}/`);

const picture = await page.evaluate(async () => {
  const SIZE = 512;
  const WIDTH = 390, HEIGHT = 430; // of the whole figure, of which the icon shows a square
  const LEFT = 92, TOP = 14, SIDE = 238;
  const { draw } = await import(new URL('character/figure.js', location.href).href);
  const { describe } = await import(new URL('character/movement.js', location.href).href);
  const frames = (await (await fetch('demos.json')).json()).bye;

  const canvasOf = (width, height) => Object.assign(document.createElement('canvas'), { width, height });
  const scale = SIZE / SIDE;
  const figure = canvasOf(WIDTH * scale, HEIGHT * scale).getContext('2d');
  figure.scale(scale, scale);
  draw(figure, WIDTH, HEIGHT, frames[frames.length >> 1], describe(frames), { mood: 'calm', colourFingertips: true });

  const icon = canvasOf(SIZE, SIZE).getContext('2d');
  icon.fillStyle = '#ffc93c';
  icon.fillRect(0, 0, SIZE, SIZE);
  icon.drawImage(figure.canvas, -LEFT * scale, -TOP * scale);
  return icon.canvas.toDataURL('image/png').split(',')[1];
});
await fs.writeFile(new URL('../icon.png', import.meta.url), Buffer.from(picture, 'base64'));

await browser.close();
server.close();
