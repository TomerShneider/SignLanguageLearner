// Turns the character into a sticker: cut off below the chest, with a white or golden edge all around.
import { draw } from './figure.js';

// A sticker is this wide and high. Canvases of other sizes show it larger or smaller.
export const WIDTH = 290, HEIGHT = 320;
const EDGE = 8;
const FIGURE_WIDTH = 270, FIGURE_HEIGHT = 300;
const EDGE_COPIES = 14;

const layer = document.createElement('canvas').getContext('2d'); // the figure alone, before it gets its edge

export function drawSticker(context, pose, traits, look) {
  const { canvas } = context;
  const scale = canvas.width / WIDTH;
  const width = Math.round(FIGURE_WIDTH * scale), height = Math.round(FIGURE_HEIGHT * scale);
  if (layer.canvas.width !== width || layer.canvas.height !== height) Object.assign(layer.canvas, { width, height });

  layer.setTransform(scale, 0, 0, scale, 0, 0);
  layer.globalCompositeOperation = 'source-over';
  draw(layer, FIGURE_WIDTH, FIGURE_HEIGHT, pose, traits, look);
  layer.globalCompositeOperation = 'destination-in';
  layer.beginPath();
  layer.ellipse(FIGURE_WIDTH / 2, FIGURE_HEIGHT * 0.4, FIGURE_WIDTH / 2, FIGURE_HEIGHT * 0.43, 0, 0, 2 * Math.PI);
  layer.fill();

  // Copies of the figure, moved a little to every side and painted, make the edge.
  const left = (canvas.width - width) / 2, top = (canvas.height - height) / 2;
  context.globalCompositeOperation = 'source-over';
  context.clearRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < EDGE_COPIES; i++) {
    const angle = i / EDGE_COPIES * 2 * Math.PI;
    context.drawImage(layer.canvas, left + Math.cos(angle) * EDGE * scale, top + Math.sin(angle) * EDGE * scale);
  }
  context.globalCompositeOperation = 'source-in';
  context.fillStyle = look.golden ? '#ffc21a' : '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.globalCompositeOperation = 'source-over';
  context.drawImage(layer.canvas, left, top);
}
