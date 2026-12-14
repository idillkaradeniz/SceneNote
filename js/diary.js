// SceneNote · diary.js — owner: Çağrı. Draws My Diary from #entry-card-template.
// Selectors, states and session signals are a contract: see docs/ui.md.
//
// Entries come from listEntries() in ./entries.js (Cihad), once auth.js has
// confirmed the session. While auth.js is not on the page and entries.js does
// not exist yet, the board shows SAMPLE_ENTRIES; ?preview=loading,
// ?preview=empty and ?preview=error then show each state on its own.

import {
  attachDiaryFilters, clearFilters, filterEntries, isFiltering, noResultsText, readFilters,
} from './search.js';

// İdil's sample entry from docs/features.md, plus one entry without a note.
const SAMPLE_ENTRIES = [
  {
    id: 'sample-arrival', title: 'Arrival', release_year: 2016, genre: 'Sci-Fi',
    watched_on: '2026-10-14', rating: 9, note: 'Thoughtful sci-fi, memorable ending.',
  },
  {
    id: 'sample-whiplash', title: 'Whiplash', release_year: 2014, genre: 'Drama',
    watched_on: '2026-11-02', rating: 8, note: '',
  },
];

// One state is visible at a time. 'list' means the cards themselves.
const STATE_IDS = {
  loading: 'diary-loading',
  error: 'diary-error',
  empty: 'diary-empty',
  'no-results': 'diary-no-results',
  list: 'diary-list',
};

// The search toolbar only makes sense when there are entries to search.
const STATES_WITH_FILTERS = new Set(['list', 'no-results']);

const MESSAGE_TONES = new Set(['success', 'error', 'info']);

// Long enough for the delete dialog to close and the focus to move, so neither cuts the announcement off.
const ANNOUNCE_DELAY_MS = 800;
const PIN_MS = 6000;

// UTC so "2026-10-14" never shifts a day with the viewer's time zone.
const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});

/** "2026-10-14" → "14 Oct 2026". Anything unparseable is shown as given. */
export function formatWatchedOn(isoDate) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? String(isoDate ?? '') : dateFormat.format(date);
}

/** Text for #diary-count. */
export function countLabel(count) {
  return count === 1 ? '1 film logged' : `${count} films logged`;
}

/** Latest watch first; on the same day, the latest added first. ISO strings sort as text. */
export function sortNewestFirst(entries) {
  const text = (value) => String(value ?? '');
  return [...entries].sort((a, b) =>
    text(b.watched_on).localeCompare(text(a.watched_on))
    || text(b.created_at).localeCompare(text(a.created_at)));
}

export function showState(name) {
  for (const [state, id] of Object.entries(STATE_IDS)) {
    document.getElementById(id).hidden = state !== name;
  }
  document.getElementById('diary-filters').hidden = !STATES_WITH_FILTERS.has(name);
}

/** Clones the card template and fills it. Text only, never HTML. */
function buildCard(template, entry) {
  const item = template.content.firstElementChild.cloneNode(true);
  const card = item.querySelector('.ticket');
  card.dataset.entryId = entry.id;
  card.dataset.genre = entry.genre ?? '';

  // A field can appear more than once (the title is repeated for screen readers).
  for (const field of ['rating', 'genre', 'title', 'release_year', 'note']) {
    for (const el of item.querySelectorAll(`[data-field="${field}"]`)) {
      el.textContent = entry[field] ?? '';
    }
  }

  const watched = item.querySelector('time[data-field="watched_on"]');
  watched.dateTime = entry.watched_on ?? '';
  watched.textContent = formatWatchedOn(entry.watched_on);

  item.querySelector('a[data-action="edit"]')
    .setAttribute('href', `movie.html?id=${encodeURIComponent(entry.id)}`);
  return item;
}

// The whole diary, newest first. The filters only change which of these are drawn.
let diaryEntries = [];

const cardCount = () => document.getElementById('diary-list').children.length;

/** Every change the board itself makes to the list goes through here, so listObserver sees only other modules'. */
function replaceCards(cards) {
  document.getElementById('diary-list').replaceChildren(...cards);
  listObserver.takeRecords();
}

/** The count is the whole diary's. The state also depends on what the filters leave. */
function updateStatus() {
  document.getElementById('diary-count').textContent = countLabel(diaryEntries.length);
  if (diaryEntries.length === 0) {
    showState('empty');
  } else if (cardCount() === 0) {
    document.getElementById('no-results-text').textContent = noResultsText(readFilters(document));
    showState('no-results');
  } else {
    showState('list');
  }
}

/** Draws the entries that match the search and the genre. */
function drawDiary() {
  const template = document.getElementById('entry-card-template');
  const visible = filterEntries(diaryEntries, readFilters(document));
  replaceCards(visible.map((entry) => buildCard(template, entry)));
  updateStatus();
}

/**
 * diary-actions.js (İdil) removes a deleted card itself. Its entry has to go too, or the card would
 * come back with the next search, and a filtered list left without cards would look like an empty diary.
 */
function dropRemovedEntries(mutations) {
  const removedIds = new Set(mutations
    .flatMap((mutation) => [...mutation.removedNodes])
    .map((node) => node.querySelector?.('.ticket')?.dataset.entryId));
  diaryEntries = diaryEntries.filter((entry) => !removedIds.has(String(entry.id)));
  updateStatus();
}

const listObserver = typeof MutationObserver === 'undefined' ? null : new MutationObserver(dropRemovedEntries);

// ---------- Session and data ----------

const authOnPage = () => document.querySelector('script[src$="auth.js"]') !== null;

/** Resolves once auth.js has confirmed the session. The attribute covers a signal sent before we listened. */
function sessionReady() {
  if (!authOnPage() || document.body.dataset.session === 'ready') return Promise.resolve();
  return new Promise((resolve) => {
    document.addEventListener('sn:session-ready', () => resolve(), { once: true });
  });
}

function sampleEntries() {
  const preview = new URLSearchParams(window.location.search).get('preview');
  if (preview === 'loading') return new Promise(() => {});
  if (preview === 'error') return Promise.reject(new Error('Preview: diary failed to load'));
  if (preview === 'empty') return Promise.resolve([]);
  return Promise.resolve(SAMPLE_ENTRIES);
}

/** Cihad's listEntries, or the sample loader while entries.js does not exist yet. */
async function getListEntries() {
  try {
    const { listEntries } = await import('./entries.js');
    if (typeof listEntries !== 'function') throw new TypeError('js/entries.js has no listEntries export');
    return listEntries;
  } catch (error) {
    if (authOnPage()) throw error; // with real sign-in, a missing data module is a load error
    console.info('SceneNote: js/entries.js is not ready, showing sample entries.');
    return sampleEntries;
  }
}

// Bumped by every load and by sign-out, so a late answer never draws over a newer state.
let currentLoad = 0;

async function loadDiary() {
  const load = ++currentLoad;
  showState('loading');
  try {
    await sessionReady();
    const listEntries = await getListEntries();
    const entries = await listEntries();
    if (load !== currentLoad) return;
    if (!Array.isArray(entries)) throw new TypeError('listEntries() must return an array');
    diaryEntries = sortNewestFirst(entries);
    drawDiary();
  } catch (error) {
    if (load !== currentLoad) return;
    console.error('SceneNote: diary failed to load', error);
    showState('error');
  }
}

/** Removes the previous user's cards, count and message. */
function clearDiary() {
  currentLoad += 1;
  diaryEntries = [];
  replaceCards([]);
  document.getElementById('diary-count').textContent = '';
  document.getElementById('diary-message').hidden = true;
  showState('loading');
}

/** Shows, once, the message form.js leaves before sending the user back here. */
function showFlash() {
  let flash;
  try {
    const raw = sessionStorage.getItem('sn:flash');
    sessionStorage.removeItem('sn:flash');
    flash = JSON.parse(raw);
  } catch {
    return;
  }
  if (typeof flash?.text !== 'string' || flash.text.trim() === '') return;
  const message = document.getElementById('diary-message');
  message.textContent = flash.text;
  message.dataset.tone = MESSAGE_TONES.has(flash.tone) ? flash.tone : 'info';
  message.hidden = false;
}

let announceTimer;
let pinTimer;

/** Has screen readers read the text. Clearing first means the same text twice in a row is read twice. */
function announce(text) {
  const live = document.getElementById('diary-live');
  clearTimeout(announceTimer);
  live.textContent = '';
  if (text) announceTimer = setTimeout(() => { live.textContent = text; }, ANNOUNCE_DELAY_MS);
}

/** Runs after any module changes #diary-message: keeps it in view and has screen readers read it. */
function presentMessage() {
  const message = document.getElementById('diary-message');
  clearTimeout(pinTimer);
  announce(message.hidden ? '' : message.textContent);
  message.classList.toggle('sn-message--pinned', !message.hidden);
  // An error stays pinned until the next action; anything else lets go of the screen.
  if (!message.hidden && message.dataset.tone !== 'error') {
    pinTimer = setTimeout(() => message.classList.remove('sn-message--pinned'), PIN_MS);
  }
}

// ---------- Search and genre filter (İdil · search.js) ----------

function onFiltersChange(criteria) {
  drawDiary();
  const found = cardCount();
  if (found === 0) announce(noResultsText(criteria));
  else if (isFiltering(criteria)) announce(found === 1 ? '1 film found' : `${found} films found`);
  else announce(countLabel(found));
}

// ---------- Focus around the delete dialog ----------
// diary-actions.js (İdil) opens #delete-modal and deletes; the board only puts the focus back.

let deleteOrigin = null;

function rememberDeleteOrigin(event) {
  const button = event.target.closest('[data-action="delete"]');
  if (!button) return;
  const list = document.getElementById('diary-list');
  deleteOrigin = { button, index: [...list.children].indexOf(button.closest('li')) };
}

/** Kept or failed: back to the same Delete button. Deleted: on to the card that took its place. */
function restoreFocus() {
  if (!deleteOrigin) return;
  const { button, index } = deleteOrigin;
  deleteOrigin = null;
  if (button.isConnected) {
    button.focus();
    return;
  }
  const items = document.getElementById('diary-list').children;
  const neighbour = items[Math.min(index, items.length - 1)];
  const target = neighbour?.querySelector('[data-action="edit"]')
    ?? document.querySelector('.sn-state:not([hidden]) :is(a, button)'); // Add movie or Clear filters
  target?.focus();
}

// Guarded so the helpers above can be imported outside a browser.
if (typeof document !== 'undefined') {
  new MutationObserver(presentMessage).observe(document.getElementById('diary-message'), {
    attributes: true, attributeFilter: ['hidden', 'data-tone'], childList: true,
  });
  listObserver.observe(document.getElementById('diary-list'), { childList: true });
  attachDiaryFilters(document, onFiltersChange);
  document.getElementById('diary-list').addEventListener('click', rememberDeleteOrigin);
  document.getElementById('delete-modal').addEventListener('hidden.bs.modal', restoreFocus);
  document.getElementById('diary-retry').addEventListener('click', loadDiary);
  document.addEventListener('sn:signed-out', () => {
    clearFilters(document); // the search text belongs to the previous user too
    clearDiary();
  });
  // Back/forward cache: never show cards kept from an earlier visit; ask again.
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) { clearDiary(); loadDiary(); }
  });
  showFlash();
  loadDiary();
}
