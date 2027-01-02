// Small helpers for changing what the page shows.
import { text } from './texts.js';

export const $ = id => document.getElementById(id);

// The text is a key of texts.js, or a list with its values.
// A button without an action only tells what is happening. It keeps the focus, so it is not really disabled.
export function setButton(button, /** @type {any[]} */ [key, action] = ['stop']) {
  button.textContent = text(...[key].flat());
  button.onclick = action ?? null;
  button.setAttribute('aria-disabled', String(!action));
}

// For screen readers, because what changed may be far from the focus.
export const announce = message => { $('announcement').textContent = message; };

// They read out every change of a text like this, so change it only when there is something new.
export function setSpoken(element, message) {
  if (element.textContent !== message) element.textContent = message;
}
