// Developer mode: what the recognition saw, and the attempts that are kept for tuning it.
import { clearAttempts, countAttempts, downloadAttempts, saveAttempt } from './attempts.js';
import { $ } from './elements.js';
import { nameOf, text } from './texts.js';

// The three closest words. `asked` is the word that the learner was asked for, if any.
export function showGuesses({ guesses, fps, correctedTo }, asked) {
  $('guesses').hidden = guesses.length === 0;
  $('speed').textContent = fps ? text('speed', fps) : '';
  $('correction').textContent = correctedTo ? text('handCheck', nameOf(correctedTo)) : '';
  $('guess-rows').innerHTML = guesses.slice(0, 3).map(({ word, share }) => {
    const percent = `${Math.round(share * 100)}%`;
    return `<div class="${word === asked ? 'asked' : ''}">
      <span>${nameOf(word)}</span><i style="width:${percent}"></i><span dir="ltr">${percent}</span>
    </div>`;
  }).join('');
}

export function hideGuesses() {
  $('guesses').hidden = true;
}

// Attempts only help to tune the recognition, so failing to keep them must not disturb the lesson.
export async function keepAttempt(word, decision, brightness) {
  try {
    await saveAttempt(word, decision, brightness);
    await refreshAttempts();
  } catch (error) {
    console.warn('The attempt was not saved.', error);
  }
}

export async function refreshAttempts() {
  const count = await countAttempts();
  $('attempts').hidden = count === 0; // also after developer mode was turned off, so that they can be deleted
  $('attempts-count').textContent = text('attempts', count);
}

function reportAttempts(error) {
  console.error(error);
  $('attempts-count').textContent = text('attemptsFailed');
}

$('export-attempts').onclick = () => downloadAttempts().catch(reportAttempts);
$('clear-attempts').onclick = () => {
  if (confirm(text('confirmDelete'))) clearAttempts().then(refreshAttempts).catch(reportAttempts);
};
