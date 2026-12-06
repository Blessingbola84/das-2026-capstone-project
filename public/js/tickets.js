import { cancelBooking, listMyBookings, pay } from '../api.js';
import { getCurrentUser, isAuthenticated } from '../session.js';

const statusEl = document.getElementById('status');
const bookingsEl = document.getElementById('bookings');

function setStatus(message, isError = false) {
  statusEl.textContent = message || '';
  statusEl.dataset.state = isError ? 'error' : 'info';
}

function formatAmount(cents) {
  return `₦${(Number(cents || 0) / 100).toLocaleString()}`;
}

function renderBookingCard(booking) {
  const card = document.createElement('article');
  card.className = 'card';

  const title = document.createElement('h2');
  title.textContent = booking.event?.title || `Booking ${booking.reference}`;

  const meta = document.createElement('p');
  const tierPart = booking.tierName ? ` · ${booking.tierName}` : '';
  meta.textContent = `Ref: ${booking.reference}${tierPart} · Qty: ${booking.quantity} · Total: ${formatAmount(booking.amountCents)} · Status: ${booking.status}`;

  const actions = document.createElement('div');
  actions.className = 'actions';

  if (booking.status === 'pending') {
    const paySuccessBtn = document.createElement('button');
    paySuccessBtn.type = 'button';
    paySuccessBtn.className = 'primary';
    paySuccessBtn.textContent = 'Pay now (tok_success)';
    paySuccessBtn.addEventListener('click', () => handlePay(booking.reference, 'tok_success'));

    const payDeclineBtn = document.createElement('button');
    payDeclineBtn.type = 'button';
    payDeclineBtn.textContent = 'Test declined card (tok_declined)';
    payDeclineBtn.addEventListener('click', () => handlePay(booking.reference, 'tok_declined'));

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.textContent = 'Cancel booking';
    cancelBtn.addEventListener('click', () => handleCancel(booking.reference));

    actions.append(paySuccessBtn, payDeclineBtn, cancelBtn);
  }

  card.append(title, meta);
  if (actions.childNodes.length > 0) card.append(actions);
  return card;
}

async function handlePay(reference, token) {
  setStatus(`Processing payment for ${reference}…`, false);
  try {
    await pay(reference, token);
    await loadBookings(`Updated ${reference}.`);
  } catch (err) {
    setStatus(err.message || 'Payment failed.', true);
  }
}

async function handleCancel(reference) {
  setStatus(`Cancelling ${reference}…`, false);
  try {
    await cancelBooking(reference);
    await loadBookings(`Cancelled ${reference}.`);
  } catch (err) {
    setStatus(err.message || 'Cancellation failed.', true);
  }
}

async function loadBookings(notice = '') {
  if (!isAuthenticated()) {
    bookingsEl.replaceChildren();
    setStatus('Please log in first to view your tickets (/login.html).', true);
    return;
  }

  const user = getCurrentUser();
  if (user && user.role !== 'attendee') {
    bookingsEl.replaceChildren();
    setStatus(`Signed in as ${user.role}. Only attendee accounts have bookings.`, true);
    return;
  }

  setStatus('Loading your bookings…', false);
  try {
    const { bookings = [] } = await listMyBookings();
    bookingsEl.replaceChildren(...bookings.map(renderBookingCard));
    if (bookings.length === 0) {
      setStatus(notice || 'No bookings yet.', false);
    } else {
      setStatus(notice || `${bookings.length} booking(s) found.`, false);
    }
  } catch (err) {
    bookingsEl.replaceChildren();
    setStatus(err.message || 'Could not load bookings.', true);
  }
}

loadBookings();
