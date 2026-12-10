const TOKEN_STORAGE_KEY = 'ticketing_auth_token';

const form = document.getElementById('checkin-form');
const eventIdInput = document.getElementById('eventId');
const tokenInput = document.getElementById('token');
const statusEl = document.getElementById('status');
const resultEl = document.getElementById('result');

function setStatus(message, isError = false) {
  if (!statusEl) return;
  statusEl.textContent = message;
  statusEl.dataset.state = isError ? 'error' : 'ok';
}

function setResult(data) {
  if (!resultEl) return;
  resultEl.textContent = JSON.stringify(data, null, 2);
}

form?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const authToken = window.localStorage?.getItem(TOKEN_STORAGE_KEY) || '';
  if (!authToken) {
    setStatus('Log in as a staff account first on the Account page.', true);
    return;
  }

  const ticketToken = tokenInput?.value.trim() || '';
  const eventId = eventIdInput?.value.trim() || '';
  if (!ticketToken) {
    setStatus('Enter or paste a ticket token to check in.', true);
    return;
  }

  setStatus('Checking ticket...');
  try {
    const payload = eventId ? { token: ticketToken, eventId } : { token: ticketToken };
    const response = await fetch('/api/checkin', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(payload),
    });
    const body = await response.json();

    if (!response.ok) {
      const code = body?.error?.code || 'ERROR';
      const msg = body?.error?.message || 'Check-in rejected';
      setStatus(`${code}: ${msg}`, true);
      setResult(body);
      return;
    }

    setStatus(`Admitted ${body.reference} at ${body.checkedInAt}.`, false);
    setResult(body);
    if (tokenInput) tokenInput.value = '';
  } catch {
    setStatus('Network error while checking in ticket.', true);
  }
});
