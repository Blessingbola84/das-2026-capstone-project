import { renderQrCode } from '../qr.js';

const TOKEN_STORAGE_KEY = 'ticketing_auth_token';

const statusEl = document.getElementById('status');
const bookingsEl = document.getElementById('bookings');

function getAuthToken() {
  return window.localStorage?.getItem(TOKEN_STORAGE_KEY) || '';
}

function formatMoney(cents = 0) {
  return `₦${(Number(cents) / 100).toLocaleString('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}

function setStatus(message) {
  if (statusEl) statusEl.textContent = message;
}

function renderBookingCard(booking) {
  const card = document.createElement('article');
  card.className = 'booking-card';

  const title = document.createElement('h2');
  title.textContent = booking.event?.title || 'Event booking';

  const meta = document.createElement('p');
  meta.className = 'booking-meta';
  const parts = [
    `Reference: ${booking.reference}`,
    `Status: ${booking.status}`,
    `Quantity: ${booking.quantity}`,
    `Total: ${formatMoney(booking.amountCents)}`,
  ];
  if (booking.tierName) parts.splice(2, 0, `Tier: ${booking.tierName}`);
  if (booking.event?.startsAt) parts.push(`Starts: ${formatDate(booking.event.startsAt)}`);
  meta.textContent = parts.join(' · ');

  card.append(title, meta);

  // Only render a QR code for paid bookings that include a signed ticket token.
  // The QR payload holds only the signed ticket token (ref + iat), never personal data.
  if (booking.status === 'paid' && booking.ticketToken) {
    const qrWrap = document.createElement('div');
    qrWrap.className = 'ticket-qr';

    const qrBox = document.createElement('div');
    qrBox.className = 'ticket-qr-code';
    renderQrCode(qrBox, booking.ticketToken, { size: 25, cellPx: 5, quietZone: 2 });

    const tokenLabel = document.createElement('code');
    tokenLabel.className = 'ticket-token-text';
    tokenLabel.textContent = booking.ticketToken;

    qrWrap.append(qrBox, tokenLabel);
    card.appendChild(qrWrap);
  }

  return card;
}

async function loadTickets() {
  const token = getAuthToken();
  if (!token) {
    setStatus('Please log in on the Account page to view your tickets.');
    return;
  }

  try {
    const response = await fetch('/api/bookings', {
      headers: {
        authorization: `Bearer ${token}`,
      },
    });
    const data = await response.json();

    if (!response.ok) {
      setStatus(data?.error?.message || 'Could not load your bookings.');
      return;
    }

    const bookings = Array.isArray(data.bookings) ? data.bookings : [];
    bookingsEl.replaceChildren();

    if (bookings.length === 0) {
      setStatus('You do not have any bookings yet.');
      return;
    }

    setStatus(`Showing ${bookings.length} booking(s).`);
    for (const booking of bookings) {
      bookingsEl.appendChild(renderBookingCard(booking));
    }
  } catch {
    setStatus('Network error while loading your tickets.');
  }
}

loadTickets();
