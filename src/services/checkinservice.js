import { DomainError } from '../domain/errors.js';
import { verifyTicketToken } from '../lib/ticketToken.js';
import { requireActor } from './eventService.js';

export function createCheckinService({ repository, ticketSecret, now = () => new Date() }) {
  return {
    async scan(staffId, input) {
      requireActor(staffId);
      if (input === null || typeof input !== 'object' || Array.isArray(input)) {
        throw new DomainError('VALIDATION', 'Request body must be a JSON object');
      }

      const rawToken = typeof input.token === 'string' ? input.token.trim() : '';
      if (!rawToken) {
        throw new DomainError('INVALID_TICKET', 'Ticket token is invalid');
      }

      const verified = verifyTicketToken(rawToken, { secret: ticketSecret });
      if (!verified) {
        throw new DomainError('INVALID_TICKET', 'Ticket code is invalid or forged');
      }

      const booking = await repository.findBookingByReference(verified.reference);
      if (!booking) {
        throw new DomainError('INVALID_TICKET', 'Ticket code is invalid');
      }

      if (typeof input.eventId === 'string' && input.eventId.trim() !== '' && booking.eventId !== input.eventId.trim()) {
        throw new DomainError('WRONG_EVENT', 'This ticket belongs to a different event');
      }

      if (booking.status === 'cancelled' || booking.status === 'refunded') {
        throw new DomainError('INVALID_STATE', `Ticket cannot be used because booking is ${booking.status}`);
      }

      if (booking.status === 'checked_in') {
        throw new DomainError(
          'DUPLICATE_SCAN',
          `Ticket already scanned at ${booking.checkedInAt || 'an earlier time'}`,
          { firstScannedAt: booking.checkedInAt ?? null, reference: booking.reference },
        );
      }

      if (booking.status !== 'paid') {
        throw new DomainError('INVALID_STATE', `Ticket cannot be checked in from status ${booking.status}`);
      }

      const checkedInAt = now().toISOString();
      const updated = await repository.checkInBooking(booking.reference, checkedInAt);

      if (!updated) {
        const latest = await repository.findBookingByReference(booking.reference);
        if (latest?.status === 'checked_in') {
          throw new DomainError(
            'DUPLICATE_SCAN',
            `Ticket already scanned at ${latest.checkedInAt || checkedInAt}`,
            { firstScannedAt: latest.checkedInAt ?? checkedInAt, reference: booking.reference },
          );
        }
        throw new DomainError('INVALID_TRANSITION', 'Could not check in ticket');
      }

      return {
        status: 'checked_in',
        reference: updated.reference,
        eventId: updated.eventId,
        quantity: updated.quantity,
        checkedInAt: updated.checkedInAt,
      };
    },
  };
}
