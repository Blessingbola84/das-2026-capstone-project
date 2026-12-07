import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createClock } from '../src/lib/clock.js';
import { calculateRefund } from '../src/domain/refundPolicy.js';

describe('Build 8 refund policy boundaries', () => {
  const startsAt = '2026-12-20T12:00:00.000Z';
  const startMs = new Date(startsAt).getTime();
  const DAY = 24 * 60 * 60 * 1000;
  const HOUR = 60 * 60 * 1000;

  it('applies exact boundary tiers and throws EVENT_STARTED at or after start', () => {
    assert.equal(calculateRefund({ amountCents: 10000, startsAt, now: startMs - 7 * DAY }).refundCents, 10000);
    assert.equal(calculateRefund({ amountCents: 10000, startsAt, now: startMs - (6 * DAY + 23 * HOUR) }).refundCents, 5000);
    assert.equal(calculateRefund({ amountCents: 10000, startsAt, now: startMs - 2 * DAY }).refundCents, 5000);
    assert.equal(calculateRefund({ amountCents: 10000, startsAt, now: startMs - (1 * DAY + 23 * HOUR) }).refundCents, 0);
    assert.throws(() => calculateRefund({ amountCents: 10000, startsAt, now: startMs }), { code: 'EVENT_STARTED' });
  });

  it('advances a controllable clock cleanly', () => {
    const clock = createClock(startMs - 8 * DAY);
    clock.advanceBy(25 * HOUR);
    assert.equal(clock.nowMs(), startMs - (7 * DAY - HOUR));
  });
});
