const STORAGE_KEY = 'ticketing.session.v1';

function readStore() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.token !== 'string' || !parsed.token) return null;
    return {
      token: parsed.token,
      user: parsed.user && typeof parsed.user === 'object' ? parsed.user : null,
    };
  } catch {
    return null;
  }
}

function writeStore(session) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

export function getSession() {
  return readStore();
}

export function getToken() {
  return readStore()?.token ?? null;
}

export function getCurrentUser() {
  return readStore()?.user ?? null;
}

export function setSession({ token, user = null }) {
  if (!token) {
    clearSession();
    return null;
  }
  const normalized = { token, user };
  writeStore(normalized);
  return normalized;
}

export function setCurrentUser(user) {
  const current = readStore();
  if (!current) return null;
  const updated = { ...current, user };
  writeStore(updated);
  return updated;
}

export function clearSession() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export function isAuthenticated() {
  return Boolean(getToken());
}

export function hasRole(...roles) {
  const role = getCurrentUser()?.role;
  return Boolean(role && roles.includes(role));
}
