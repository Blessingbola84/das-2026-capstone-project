// src/services/waitlistService.js
import { DomainError } from '../domain/errors.js';
import { newId } from '../domain/ids.js';

export function createWaitlistService({
  repository,
  offerDurationMs = 15 * 60 * 1000,
  now = () => Date.now(),
}) {
  const currentMs = () => {
    const value = typeof now === 'function' ? now() : now;
    return value instanceof Date ? value.getTime() : new Date(value).getTime();
  };

  return {
    async join(userId, tierId, quantity = 1) {
      const tier = await repository.findTier(tierId);
      if (!tier) throw new DomainError('NOT_FOUND', 'Ticket tier not found');
      if (tier.sold < tier.capacity) {
        throw new DomainError('NOT_SOLD_OUT', 'Tier is not sold out');
      }
      if (await repository.hasActiveWaitlistEntry?.(tierId, userId)) {
        throw new DomainError('ALREADY_ON_WAITLIST', 'Already on the waitlist for this tier');
      }

      const entry = {
        id: newId(),
        tierId,
        userId,
        quantity,
        status: 'waiting',
        createdAt: new Date(currentMs()).toISOString(),
        offerExpiresAt: null,
      };
      return repository.insertWaitlistEntry ? repository.insertWaitlistEntry(entry) : entry;
    },

    async offerNextForTier({ tierId, quantity, offerDurationMs: ttl = offerDurationMs }) {
      const entries = (await repository.listWaitlistForTier?.(tierId)) ?? [];
      const next = entries.find((item) => item.status === 'waiting');
      if (!next) return null;

      const offerQty = Math.min(quantity, next.quantity ?? quantity);
      const reserved = await repository.reserveSeats(tierId, offerQty);
      if (!reserved) return null;

      const expiresAt = new Date(currentMs() + ttl).toISOString();
      return repository.updateWaitlistEntry({
        ...next,
        status: 'offered',
        offeredQuantity: offerQty,
        offerExpiresAt: expiresAt,
      });
    },

    async acceptOffer(userId, entryId) {
      const entry = await repository.findWaitlistEntry?.(entryId);
      if (!entry) throw new DomainError('NOT_FOUND', 'Waitlist offer not found');
      if (entry.userId !== userId) throw new DomainError('FORBIDDEN', 'Not your waitlist offer');
      if (entry.status !== 'offered') throw new DomainError('INVALID_STATE', 'Offer is not active');

      if (currentMs() > new Date(entry.offerExpiresAt).getTime()) {
        throw new DomainError('OFFER_EXPIRED', 'Waitlist offer has expired');
      }

      return repository.updateWaitlistEntry({
        ...entry,
        status: 'accepted',
        acceptedAt: new Date(currentMs()).toISOString(),
      });
    },

    async expireOffers() {
      const ms = currentMs();
      const expired = (await repository.listExpiredOffers?.(new Date(ms).toISOString())) ?? [];
      for (const offer of expired) {
        await repository.updateWaitlistEntry({ ...offer, status: 'expired' });
        if (offer.offeredQuantity) {
          await repository.releaseSeats(offer.tierId, offer.offeredQuantity);
          await this.offerNextForTier({ tierId: offer.tierId, quantity: offer.offeredQuantity });
        }
      }
      return expired;
    },
  };
}

