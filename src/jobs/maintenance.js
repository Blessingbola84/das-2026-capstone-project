// src/jobs/maintenance.js
export function createMaintenanceJob({
  repository,
  seatService,
  waitlistService,
  holdDurationMs = 10 * 60 * 1000,
  now = () => Date.now(),
}) {
  const currentMs = () => {
    const value = typeof now === 'function' ? now() : now;
    return value instanceof Date ? value.getTime() : new Date(value).getTime();
  };

  async function runOnce() {
    const ms = currentMs();
    const cutoffIso = new Date(ms - holdDurationMs).toISOString();
    const expiredBookings = (await repository.listExpiredPendingBookings?.(cutoffIso)) ?? [];

    let expiredCount = 0;
    for (const booking of expiredBookings) {
      const updated = await repository.transitionBookingStatus?.(booking.reference, 'pending', 'cancelled', {
        cancelledAt: new Date(ms).toISOString(),
        expired: true,
      });
      if (updated) {
        expiredCount += 1;
        await seatService?.releaseAndOffer({ tierId: booking.tierId, quantity: booking.quantity });
      }
    }

    await waitlistService?.expireOffers?.();
    return { expiredCount };
  }

  function start(intervalMs = 30_000) {
    const timer = setInterval(() => {
      runOnce().catch(() => {});
    }, intervalMs);
    if (typeof timer.unref === 'function') timer.unref();
    return () => clearInterval(timer);
  }

  return { runOnce, start };
}
