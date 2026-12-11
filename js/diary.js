// SceneNote · diary.js — owner: Çağrı. Draws My Diary from #entry-card-template.
// Selectors and states are a contract: see docs/ui.md.
//
// Day 3: entries come from SAMPLE_ENTRIES. Day 4 swaps loadEntries() for
// listEntries() from ./entries.js (Cihad). Until then, ?preview=loading,
// ?preview=empty and ?preview=error show each state on its own.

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
  card.dataset.genre = entry.genre;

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

export function renderEntries(entries) {
  const template = document.getElementById('entry-card-template');
  const cards = entries.map((entry) => buildCard(template, entry));
  document.getElementById('diary-list').replaceChildren(...cards);
  document.getElementById('diary-count').textContent = countLabel(entries.length);
  showState(entries.length > 0 ? 'list' : 'empty');
}

function loadEntries() {
  const preview = new URLSearchParams(window.location.search).get('preview');
  if (preview === 'loading') return new Promise(() => {});
  if (preview === 'error') return Promise.reject(new Error('Preview: diary failed to load'));
  if (preview === 'empty') return Promise.resolve([]);
  return Promise.resolve(SAMPLE_ENTRIES);
}

async function loadDiary() {
  showState('loading');
  try {
    renderEntries(await loadEntries());
  } catch (error) {
    console.error('SceneNote: diary failed to load', error);
    showState('error');
  }
}

// Guarded so the helpers above can be imported outside a browser.
if (typeof document !== 'undefined') {
  document.getElementById('diary-retry').addEventListener('click', loadDiary);
  loadDiary();
}
