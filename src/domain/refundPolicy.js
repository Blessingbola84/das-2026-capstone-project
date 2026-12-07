import { DomainError } from './errors.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * DAY_MS;
const TWO_DAYS_MS = 2 * DAY_MS;

export function calculateRefund({ amountCents, startsAt, now }) {
  const startMs = typeof startsAt === 'number' ? startsAt : new Date(startsAt).getTime();
  const nowMs = typeof now === 'number' ? now : new Date(now).getTime();

  if (!Number.isInteger(amountCents) || amountCents < 0 || !Number.isFinite(startMs) || !Number.isFinite(nowMs)) {
    throw new DomainError('VALIDATION', 'Invalid refund calculation inputs');
  }

  if (nowMs >= startMs) {
    throw new DomainError('EVENT_STARTED', 'Event has already started');
  }

  const remainingMs = startMs - nowMs;
  let rate = 0;

  if (remainingMs >= SEVEN_DAYS_MS) {
    rate = 1;
  } else if (remainingMs >= TWO_DAYS_MS) {
    rate = 0.5;
  }

  const refundCents = Math.floor(amountCents * rate);
  return {
    rate,
    refundCents,
    retainedCents: amountCents - refundCents,
  };
}
