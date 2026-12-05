import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { createBookingService } from '../src/services/bookingService.js';

async function runRace({ unsafeMode, label }) {
  const repo = createSqliteRepository({ path: ':memory:' });
  const bookingService = createBookingService({ repository: repo, unsafeMode });

  await repo.createEvent({
    id: 'evt-race',
    organizerId: 'org-1',
    title: 'Last Seat Race',
    city: 'Lagos',
    venue: 'Civic Hub',
    startsAt: '2026-12-20T18:00:00.000Z',
    status: 'published',
  });

  // Capacity 10 with 9 already sold leaves exactly 1 seat remaining
  await repo.createTier({
    id: 'tier-last-seat',
    eventId: 'evt-race',
    name: 'VIP Seat',
    priceCents: 50000,
    capacity: 10,
    sold: 9,
  });

  const attempts = Array.from({ length: 50 }, (_, idx) =>
    bookingService
      .bookTickets({ userId: `user-${idx + 1}`, tierId: 'tier-last-seat', quantity: 1 })
      .then(() => ({ ok: true }))
      .catch((err) => ({ ok: false, code: err.code || 'ERROR' }))
  );

  const results = await Promise.all(attempts);
  const succeeded = results.filter((r) => r.ok).length;
  const soldOut = results.filter((r) => !r.ok && r.code === 'SOLD_OUT').length;
  const tier = await repo.getTierById('tier-last-seat');
  const bookingRowsQty = await repo.getBookedQuantityForTier('tier-last-seat');

  console.log(
    `[${label}] succeeded=${succeeded}, soldOut=${soldOut}, tier.sold=${tier.sold}/${tier.capacity}, bookedQty=${bookingRowsQty}`
  );
  repo.close();
}

await runRace({ unsafeMode: true, label: 'BEFORE (read-check-write)' });
await runRace({ unsafeMode: false, label: 'AFTER (atomic SQL UPDATE)' });
