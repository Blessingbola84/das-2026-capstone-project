import test from 'node:test';
import assert from 'node:assert/strict';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { createBookingService } from '../src/services/bookingService.js';

async function setupLastSeatScenario(unsafeMode) {
  const repo = createSqliteRepository({ path: ':memory:' });
  const bookingService = createBookingService({ repository: repo, unsafeMode });

  await repo.createEvent({
    id: 'evt-1',
    organizerId: 'org-1',
    title: 'Concurrency Test Event',
    city: 'Lagos',
    venue: 'Tech Park',
    startsAt: '2026-12-25T12:00:00.000Z',
    status: 'published',
  });

  await repo.createTier({
    id: 'tier-1',
    eventId: 'evt-1',
    name: 'Single Seat Tier',
    priceCents: 10000,
    capacity: 1,
    sold: 0,
  });

  return { repo, bookingService };
}

test('50 simultaneous bookings for 1 seat yields 1 success and 49 SOLD_OUT with atomic fix', async () => {
  const { repo, bookingService } = await setupLastSeatScenario(false);
  try {
    const outcomes = await Promise.all(
      Array.from({ length: 50 }, (_, i) =>
        bookingService
          .bookTickets({ userId: `attendee-${i + 1}`, tierId: 'tier-1', quantity: 1 })
          .then(() => ({ status: 'ok' }))
          .catch((err) => ({ status: 'err', code: err.code }))
      )
    );

    const successes = outcomes.filter((o) => o.status === 'ok');
    const soldOutErrors = outcomes.filter((o) => o.status === 'err' && o.code === 'SOLD_OUT');
    const tier = await repo.getTierById('tier-1');

    assert.equal(successes.length, 1);
    assert.equal(soldOutErrors.length, 49);
    assert.equal(tier.sold, 1);
  } finally {
    repo.close();
  }
});

test('proves the test fails when the atomic database fix is removed', async () => {
  const { repo, bookingService } = await setupLastSeatScenario(true);
  try {
    const outcomes = await Promise.all(
      Array.from({ length: 50 }, (_, i) =>
        bookingService
          .bookTickets({ userId: `attendee-${i + 1}`, tierId: 'tier-1', quantity: 1 })
          .then(() => ({ status: 'ok' }))
          .catch((err) => ({ status: 'err', code: err.code }))
      )
    );

    const successes = outcomes.filter((o) => o.status === 'ok').length;
    const tier = await repo.getTierById('tier-1');

    // Without the atomic UPDATE fix, multiple bookings slip through and exceed capacity
    assert.notEqual(successes, 1, 'Expected race condition when atomic fix is removed');
    assert.ok(tier.sold > 1 || successes > 1);
  } finally {
    repo.close();
  }
});
