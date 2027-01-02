// When a word is asked for again, with a clock that the test moves.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Progress } from '../progress.js';

const MOM = { id: 'mom' };

const startClock = (context, time = '2027-01-02T12:00:00') => context.mock.timers.enable({ apis: ['Date'], now: new Date(time) });
const daysLater = (context, days) => context.mock.timers.setTime(Date.now() + days * 86_400_000);

test('a word that is remembered comes back after more and more days, on exactly that day', context => {
  startClock(context);
  const progress = new Progress();
  assert.equal(progress.isDue(MOM), true);
  for (const days of [1, 3, 7, 14, 30, 30]) {
    assert.equal(progress.remember(MOM), days);
    daysLater(context, days - 1);
    assert.equal(progress.isDue(MOM), false, `a day before ${days}`);
    daysLater(context, 1);
    assert.equal(progress.isDue(MOM), true, `after ${days}`);
  }
});

test('a new day begins at midnight where the learner is', context => {
  startClock(context, '2027-01-02T23:50:00');
  const progress = new Progress();
  progress.remember(MOM);
  context.mock.timers.setTime(new Date('2027-01-03T00:10:00').getTime());
  assert.equal(progress.isDue(MOM), true);
});

test('a hint starts again from one day, and keeps the gold', context => {
  startClock(context);
  const progress = new Progress();
  progress.remember(MOM);
  daysLater(context, 1);
  progress.remember(MOM);
  daysLater(context, 3);
  progress.forget(MOM);
  assert.equal(progress.isDue(MOM), true);
  assert.equal(progress.isGold(MOM), true);
  assert.equal(progress.remember(MOM), 1);
});

test('practising before the time changes no date', context => {
  startClock(context);
  const progress = new Progress();
  progress.remember(MOM);
  assert.equal(progress.remember(MOM), null);
  progress.forget(MOM);
  assert.equal(progress.isDue(MOM), false);
  daysLater(context, 1);
  assert.equal(progress.remember(MOM), 3);
});

test('a hint alone never gives gold', context => {
  startClock(context);
  const progress = new Progress();
  progress.forget(MOM);
  assert.equal(progress.isGold(MOM), false);
});

test('a word is not lost when the clock was wrong', context => {
  startClock(context, '2030-01-01T12:00:00');
  const progress = new Progress();
  progress.remember(MOM);
  context.mock.timers.setTime(new Date('2027-01-02T12:00:00').getTime());
  assert.equal(progress.isDue(MOM), true);
});
