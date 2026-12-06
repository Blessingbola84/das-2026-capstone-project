import { clearSession, getToken, setCurrentUser } from './session.js';

function createApiError(status, code, message) {
  const err = new Error(message || 'Request failed');
  err.status = status;
  err.code = code || 'REQUEST_FAILED';
  return err;
}

async function request(method, path, { body, auth = true, query } = {}) {
  const url = new URL(path, window.location.origin);
  if (query && typeof query === 'object') {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    }
  }

  const headers = {
    Accept: 'application/json',
  };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (auth) {
    const token = getToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  let response;
  try {
    response = await fetch(url.toString(), {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw createApiError(0, 'NETWORK_ERROR', 'Network error while contacting the server');
  }

  let payload = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const code = payload?.error?.code || 'HTTP_ERROR';
    const message = payload?.error?.message || response.statusText || 'Request failed';
    if (code === 'UNAUTHENTICATED' && auth) {
      clearSession();
    }
    throw createApiError(response.status, code, message);
  }

  return payload;
}

// --- Auth ---
export function signup({ name, email, password, role }) {
  return request('POST', '/api/auth/signup', {
    body: { name, email, password, role },
    auth: false,
  });
}

export function login({ email, password }) {
  return request('POST', '/api/auth/login', {
    body: { email, password },
    auth: false,
  });
}

export async function getMe() {
  const me = await request('GET', '/api/auth/me');
  if (me) {
    setCurrentUser(me);
  }
  return me;
}

// --- Public & Event Discovery ---
export function listEvents({ q = '', city = '', maxPriceCents, onlyAvailable = false, sort = 'date', limit, offset } = {}) {
  return request('GET', '/api/events', {
    auth: false,
    query: {
      q,
      city,
      maxPriceCents,
      onlyAvailable: onlyAvailable ? 'true' : undefined,
      sort,
      limit,
      offset,
    },
  });
}

export function getEvent(id) {
  return request('GET', `/api/events/${encodeURIComponent(id)}`, { auth: true });
}

// --- Organizer (S02, S03, S04) ---
export function listMyEvents() {
  return request('GET', '/api/my/events');
}

export function createEvent({ title, city, venue, startsAt }) {
  return request('POST', '/api/events', {
    body: { title, city, venue, startsAt },
  });
}

export function addTier(eventId, { name, priceCents, capacity }) {
  return request('POST', `/api/events/${encodeURIComponent(eventId)}/tiers`, {
    body: { name, priceCents, capacity },
  });
}

export function publishEvent(eventId) {
  return request('POST', `/api/events/${encodeURIComponent(eventId)}/publish`);
}

export function unpublishEvent(eventId) {
  return request('POST', `/api/events/${encodeURIComponent(eventId)}/unpublish`);
}

// --- Attendee Bookings (S06, S07, S13) ---
export function createBooking({ tierId, quantity }) {
  return request('POST', '/api/bookings', {
    body: { tierId, quantity },
  });
}

export function listMyBookings() {
  return request('GET', '/api/bookings');
}

export function getBooking(reference) {
  return request('GET', `/api/bookings/${encodeURIComponent(reference)}`);
}

export function pay(reference, paymentToken) {
  return request('POST', `/api/bookings/${encodeURIComponent(reference)}/pay`, {
    body: { paymentToken },
  });
}

export function cancelBooking(reference) {
  return request('POST', `/api/bookings/${encodeURIComponent(reference)}/cancel`);
}
