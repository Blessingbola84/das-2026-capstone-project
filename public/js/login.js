import { getMe, login, signup } from '../api.js';
import { clearSession, getCurrentUser, getToken, setSession } from '../session.js';

const statusEl = document.getElementById('status');
const bannerEl = document.getElementById('session-banner');
const loginForm = document.getElementById('login-form');
const signupForm = document.getElementById('signup-form');

function setStatus(message, isError = false) {
  statusEl.textContent = message || '';
  statusEl.dataset.state = isError ? 'error' : 'info';
}

function setBusy(busy, label = 'Working…') {
  for (const btn of document.querySelectorAll('button[type="submit"]')) {
    btn.disabled = busy;
  }
  if (busy) setStatus(label, false);
}

function renderSession() {
  const user = getCurrentUser();
  if (!user && !getToken()) {
    bannerEl.hidden = true;
    bannerEl.replaceChildren();
    return;
  }

  bannerEl.hidden = false;
  const text = document.createElement('p');
  text.textContent = user
    ? `Signed in as ${user.name} (${user.email}) — role: ${user.role}`
    : 'Signed in with saved session token.';

  const logoutBtn = document.createElement('button');
  logoutBtn.type = 'button';
  logoutBtn.textContent = 'Log out';
  logoutBtn.addEventListener('click', () => {
    clearSession();
    renderSession();
    setStatus('Signed out.', false);
  });

  bannerEl.replaceChildren(text, logoutBtn);
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  setBusy(true, 'Logging in…');
  try {
    const formData = new FormData(loginForm);
    const data = await login({
      email: String(formData.get('email') || '').trim(),
      password: String(formData.get('password') || ''),
    });
    setSession({ token: data.token, user: data.user });
    renderSession();
    setStatus(`Welcome back, ${data.user.name}.`, false);
  } catch (err) {
    setStatus(err.message || 'Could not log in.', true);
  } finally {
    setBusy(false);
  }
});

signupForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  setBusy(true, 'Creating account…');
  try {
    const formData = new FormData(signupForm);
    const data = await signup({
      name: String(formData.get('name') || '').trim(),
      email: String(formData.get('email') || '').trim(),
      password: String(formData.get('password') || ''),
      role: String(formData.get('role') || 'attendee'),
    });
    setSession({ token: data.token, user: data.user });
    renderSession();
    setStatus(`Account created for ${data.user.name} (${data.user.role}).`, false);
  } catch (err) {
    setStatus(err.message || 'Could not sign up.', true);
  } finally {
    setBusy(false);
  }
});

(async function init() {
  renderSession();
  if (getToken()) {
    try {
      await getMe();
      renderSession();
    } catch {
      renderSession();
    }
  }
})();
