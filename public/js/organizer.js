import {
  addTier,
  createEvent,
  listMyEvents,
  publishEvent,
  unpublishEvent,
} from '../api.js';
import { getCurrentUser, isAuthenticated } from '../session.js';

const statusEl = document.getElementById('status');
const createForm = document.getElementById('create-event-form');
const listEl = document.getElementById('my-events');

function setStatus(message, isError = false) {
  statusEl.textContent = message || '';
  statusEl.dataset.state = isError ? 'error' : 'info';
}

function renderEventCard(ev) {
  const card = document.createElement('article');
  card.className = 'card';

  const heading = document.createElement('h3');
  heading.textContent = `${ev.title} (${ev.status})`;

  const details = document.createElement('p');
  details.textContent = `${ev.city}${ev.venue ? ` · ${ev.venue}` : ''} · ${new Date(ev.startsAt).toLocaleString()}`;

  const tiersList = document.createElement('ul');
  for (const tier of ev.tiers || []) {
    const li = document.createElement('li');
    li.textContent = `${tier.name} — ₦${(tier.priceCents / 100).toLocaleString()} (${tier.sold}/${tier.capacity} sold, ${tier.seatsLeft} left)`;
    tiersList.append(li);
  }

  const tierForm = document.createElement('form');
  tierForm.className = 'form inline-form';
  tierForm.innerHTML = `
    <input name="name" type="text" placeholder="Tier name (e.g. VIP)" required>
    <input name="priceCents" type="number" min="0" step="1" placeholder="Price in kobo/cents" required>
    <input name="capacity" type="number" min="1" step="1" placeholder="Capacity" required>
    <button type="submit">Add tier</button>
  `;
  tierForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(tierForm);
    setStatus(`Adding tier to "${ev.title}"…`, false);
    try {
      await addTier(ev.id, {
        name: String(fd.get('name') || '').trim(),
        priceCents: Number(fd.get('priceCents')),
        capacity: Number(fd.get('capacity')),
      });
      await loadEvents(`Added tier to "${ev.title}".`);
    } catch (err) {
      setStatus(err.message || 'Failed to add tier.', true);
    }
  });

  const actions = document.createElement('div');
  actions.className = 'actions';

  const togglePublishBtn = document.createElement('button');
  togglePublishBtn.type = 'button';
  togglePublishBtn.className = 'primary';
  const isPublished = ev.status === 'published';
  togglePublishBtn.textContent = isPublished ? 'Unpublish' : 'Publish';
  togglePublishBtn.addEventListener('click', async () => {
    setStatus(`${isPublished ? 'Unpublishing' : 'Publishing'} "${ev.title}"…`, false);
    try {
      if (isPublished) {
        await unpublishEvent(ev.id);
      } else {
        await publishEvent(ev.id);
      }
      await loadEvents(`${isPublished ? 'Unpublished' : 'Published'} "${ev.title}".`);
    } catch (err) {
      setStatus(err.message || 'Could not update publish status.', true);
    }
  });

  actions.append(togglePublishBtn);
  card.append(heading, details, tiersList, tierForm, actions);
  return card;
}

createForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const fd = new FormData(createForm);
  const rawStartsAt = String(fd.get('startsAt') || '').trim();
  const isoStartsAt = rawStartsAt ? new Date(rawStartsAt).toISOString() : '';

  setStatus('Creating event…', false);
  try {
    const created = await createEvent({
      title: String(fd.get('title') || '').trim(),
      city: String(fd.get('city') || '').trim(),
      venue: String(fd.get('venue') || '').trim(),
      startsAt: isoStartsAt,
    });
    createForm.reset();
    await loadEvents(`Created draft event "${created.title}".`);
  } catch (err) {
    setStatus(err.message || 'Failed to create event.', true);
  }
});

async function loadEvents(notice = '') {
  if (!isAuthenticated()) {
    listEl.replaceChildren();
    setStatus('Please log in as an organizer first (/login.html).', true);
    return;
  }

  const user = getCurrentUser();
  if (user && user.role !== 'organizer') {
    listEl.replaceChildren();
    setStatus(`Signed in as ${user.role}. Only organizer accounts can manage events.`, true);
    return;
  }

  setStatus('Loading your events…', false);
  try {
    const { events = [] } = await listMyEvents();
    listEl.replaceChildren(...events.map(renderEventCard));
    setStatus(notice || `${events.length} event(s) in your dashboard.`, false);
  } catch (err) {
    listEl.replaceChildren();
    setStatus(err.message || 'Could not load events.', true);
  }
}

loadEvents();
