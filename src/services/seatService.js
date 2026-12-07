// src/services/seatService.js
export function createSeatService({ repository, waitlistService, offerDurationMs = 15 * 60 * 1000 }) {
  return {
    async releaseAndOffer({ tierId, quantity }) {
      const released = await repository.releaseSeats(tierId, quantity);
      if (!released) return { released: false, offer: null };

      const offer = waitlistService
        ? await waitlistService.offerNextForTier({ tierId, quantity, offerDurationMs })
        : null;

      return { released: true, offer };
    },
  };
}
