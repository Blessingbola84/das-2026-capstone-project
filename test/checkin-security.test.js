import { after, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { createCheckinService } from '../src/services/checkinService.js';
import { signTicketToken } from '../src/lib/ticketToken.js';
import { createRateLimiter } from '../src/lib/rateLimit.js';
import { SECURITY_HEADERS, applySecurityHeaders } from '../src/http/securityHeaders.js';

const TICKET_SECRET = 'ticket-test-secret-key-2026';

function makeRepoWithBookings() {
  const bookings = new Map();
  const repo = createMemoryRepository();

  const seeded = {
    async findBookingByReference(reference) {
      const b = bookings.get(String(reference).toUpperCase());
      return b ? { ...b } : null;
    },
    async checkInBooking(reference, checkedInAt) {
      const key = String(reference).toUpperCase();
      const b = bookings.get(key);
      if (!b || b.status !== 'paid' || b.checkedInAt) return null;
      const updated = { ...b, status: 'checked_in', checkedInAt };
      bookings.set(key, updated);
      return { ...updated };
    },
  };

  return {
    repo: { ...repo, ...seeded },
    putBooking(booking) {
      bookings.set(booking.reference.toUpperCase(), { ...booking });
    },
  };
}

describe('Build 9 ticket tokens, check-in, rate limiting, and security headers', () => {
  let store;
  let clockMs;
  let checkinService;

  beforeEach(() => {
    store = makeRepoWithBookings();
    clockMs = Date.parse('2026-12-10T10:00:00.000Z');
    checkinService = createCheckinService({
      repository: store.repo,
      ticketSecret: TICKET_SECRET,
      now: () => new Date(clockMs),
    });
    store.putBooking({
      id: 'b-1',
      reference: 'ABCD2345',
      userId: 'user-ada',
      eventId: 'evt-1',
      tierId: 'tier-1',
      quantity: 2,
      amountCents: 10000,
      status: 'paid',
      createdAt: '2026-12-01T09:00:00.000Z',
      paidAt: '2026-12-01T09:05:00.000Z',
    });
  });

  after(() => {});

  it('signs a token with only ref and iat and admits a paid booking once', async () => {
    const token = signTicketToken('ABCD2345', { secret: TICKET_SECRET, now: () => clockMs });
    const [payloadB64] = token.split('.');
    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    assert.deepEqual(Object.keys(decoded).sort(), ['iat', 'ref']);
    assert.equal(decoded.ref, 'ABCD2345');

    const admitted = await checkinService.scan('staff-1', { token, eventId: 'evt-1' });
    assert.equal(admitted.status, 'checked_in');
    assert.equal(admitted.reference, 'ABCD2345');
    assert.equal(admitted.checkedInAt, '2026-12-10T10:00:00.000Z');
  });

  it('rejects a forged or tampered ticket token', async () => {
    const valid = signTicketToken('ABCD2345', { secret: TICKET_SECRET, now: () => clockMs });
    const [payloadB64] = valid.split('.');
    const forged = `${payloadB64}.invalidsignature`;

    await assert.rejects(
      () => checkinService.scan('staff-1', { token: forged }),
      (err) => err?.code === 'INVALID_TICKET',
    );
  });

  it('rejects a duplicate scan and reports when it was first used', async () => {
    const token = signTicketToken('ABCD2345', { secret: TICKET_SECRET, now: () => clockMs });
    await checkinService.scan('staff-1', { token });

    clockMs += 120_000;
    await assert.rejects(
      () => checkinService.scan('staff-2', { token }),
      (err) =>
        err?.code === 'DUPLICATE_SCAN' &&
        err?.details?.firstScannedAt === '2026-12-10T10:00:00.000Z',
    );
  });

  it('rejects a cancelled or refunded booking code', async () => {
    store.putBooking({
      id: 'b-2',
      reference: 'CANC2345',
      userId: 'user-ada',
      eventId: 'evt-1',
      tierId: 'tier-1',
      quantity: 1,
      amountCents: 5000,
      status: 'cancelled',
      createdAt: '2026-12-01T09:00:00.000Z',
    });
    const cancelledToken = signTicketToken('CANC2345', { secret: TICKET_SECRET, now: () => clockMs });
    await assert.rejects(
      () => checkinService.scan('staff-1', { token: cancelledToken }),
      (err) => err?.code === 'INVALID_STATE',
    );

    store.putBooking({
      id: 'b-3',
      reference: 'RFND2345',
      userId: 'user-ada',
      eventId: 'evt-1',
      tierId: 'tier-1',
      quantity: 1,
      amountCents: 5000,
      status: 'refunded',
      createdAt: '2026-12-01T09:00:00.000Z',
    });
    const refundedToken = signTicketToken('RFND2345', { secret: TICKET_SECRET, now: () => clockMs });
    await assert.rejects(
      () => checkinService.scan('staff-1', { token: refundedToken }),
      (err) => err?.code === 'INVALID_STATE',
    );
  });

  it('admits exactly one of two simultaneous scans', async () => {
    const token = signTicketToken('ABCD2345', { secret: TICKET_SECRET, now: () => clockMs });
    const outcomes = await Promise.allSettled([
      checkinService.scan('staff-1', { token }),
      checkinService.scan('staff-2', { token }),
    ]);

    const fulfilled = outcomes.filter((o) => o.status === 'fulfilled');
    const rejected = outcomes.filter((o) => o.status === 'rejected');
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    assert.equal(rejected[0].reason?.code, 'DUPLICATE_SCAN');
  });

  it('rejects non-staff caller ids in check-in service', async () => {
    const token = signTicketToken('ABCD2345', { secret: TICKET_SECRET, now: () => clockMs });
    await assert.rejects(
      () => checkinService.scan('', { token }),
      (err) => err?.code === 'UNAUTHENTICATED',
    );
  });

  it('enforces rate limiting and sets required security headers without inline scripts', () => {
    const limiter = createRateLimiter({ maxAttempts: 2, windowMs: 10_000, now: () => clockMs });
    limiter.consume('127.0.0.1');
    limiter.consume('127.0.0.1');
    assert.throws(
      () => limiter.consume('127.0.0.1'),
      (err) => err?.code === 'RATE_LIMITED',
    );

    const setHeaders = {};
    const fakeRes = {
      headersSent: false,
      writableEnded: false,
      setHeader(k, v) {
        setHeaders[k] = v;
      },
    };
    applySecurityHeaders(fakeRes);
    assert.equal(setHeaders['X-Content-Type-Options'], SECURITY_HEADERS['X-Content-Type-Options']);
    assert.equal(setHeaders['Referrer-Policy'], SECURITY_HEADERS['Referrer-Policy']);
    assert.match(setHeaders['Content-Security-Policy'], /script-src 'self'/);
    assert.doesNotMatch(setHeaders['Content-Security-Policy'], /unsafe-inline/);
  });
});
