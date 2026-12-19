import { deepEqual, equal, rejects, strictEqual, throws } from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_PUZZLE, FIRST_PUZZLE_DATE, LAST_PUZZLE_DATE, createPuzzleLoader, isPuzzleDate, localDate, makePuzzle,
  normalizeOfficialPuzzle,
} from './puzzles.mjs';

const otherDate = '2026-12-18';

function officialFixture(date) {
  return {
    print_date: date,
    categories: DEFAULT_PUZZLE.groups.map(({ title, words }) => ({
      title,
      cards: words.map(content => ({ content, position: DEFAULT_PUZZLE.words.indexOf(content) })),
    })),
  };
}

function jsonResponse(contents) {
  return { ok: true, json: async () => contents };
}

function relayResponse(date) {
  return jsonResponse({ status: { http_code: 200 }, contents: JSON.stringify(officialFixture(date)) });
}

test('playable dates are real calendar days from the first puzzle, including future dates', () => {
  equal(localDate(new Date(2026, 0, 5)), '2026-01-05');
  for (const date of [FIRST_PUZZLE_DATE, '2024-02-29', '2090-01-01', LAST_PUZZLE_DATE]) {
    equal(isPuzzleDate(date), true);
  }
  for (const date of [null, '2023-06-11', '2025-02-29', '2026-00-01', '2026-1-01', '10000-01-01']) {
    equal(isPuzzleDate(date), false);
  }
  equal(isPuzzleDate(localDate()), true);
});

test('the starter puzzle works offline and other dates share one archive request', async () => {
  const puzzle = { date: FIRST_PUZZLE_DATE, words: ['sample'] };
  const second = { date: otherDate, words: ['another sample'] };
  const urls = [];
  const load = createPuzzleLoader(async url => {
    urls.push(url);
    return jsonResponse({ [FIRST_PUZZLE_DATE]: puzzle, [otherDate]: second });
  });
  strictEqual(await load(DEFAULT_PUZZLE.date), DEFAULT_PUZZLE);
  equal(await load('invalid'), undefined);
  deepEqual(urls, []);
  const results = await Promise.all([load(FIRST_PUZZLE_DATE), load(otherDate)]);
  deepEqual(results, [puzzle, second]);
  deepEqual(urls, ['./puzzles.json']);
});

test('a date missing from the archive uses and caches that exact official puzzle', async () => {
  const future = '2090-01-01';
  const urls = [];
  const load = createPuzzleLoader(async (url, options) => {
    urls.push(url);
    if (url === './puzzles.json') return jsonResponse({});
    const relay = new URL(url);
    equal(relay.searchParams.get('url'), 'https://www.nytimes.com/svc/connections/v2/2090-01-01.json');
    equal(relay.searchParams.get('disableCache'), 'true');
    equal(options.cache, 'no-store');
    equal(options.credentials, 'omit');
    equal(options.referrerPolicy, 'no-referrer');
    return relayResponse(future);
  });
  const [first, second] = await Promise.all([load(future), load(future)]);
  deepEqual(first, { ...DEFAULT_PUZZLE, date: future });
  strictEqual(second, first);
  strictEqual(await load(future), first);
  equal(urls.length, 2);
});

test('an archive outage still allows the official fallback, and the archive can retry', async () => {
  let archiveCalls = 0;
  const archived = { date: FIRST_PUZZLE_DATE, words: ['archive sample'] };
  const load = createPuzzleLoader(async url => {
    if (url !== './puzzles.json') return relayResponse(FIRST_PUZZLE_DATE);
    if (++archiveCalls === 1) return { ok: false };
    return jsonResponse({ [FIRST_PUZZLE_DATE]: archived });
  });
  deepEqual(await load(FIRST_PUZZLE_DATE), { ...DEFAULT_PUZZLE, date: FIRST_PUZZLE_DATE });
  strictEqual(await load(FIRST_PUZZLE_DATE), archived);
  equal(archiveCalls, 2);
});

test('unpublished dates and temporary relay failures can be retried', async () => {
  const responses = [
    jsonResponse({ status: { http_code: 404 } }),
    { ok: false, status: 503 },
    jsonResponse({ status: { http_code: 200 }, contents: null }),
    jsonResponse({}),
    relayResponse(otherDate),
  ];
  let calls = 0;
  const load = createPuzzleLoader(async url => url === './puzzles.json' ? jsonResponse({}) : responses[calls++]);
  equal(await load(otherDate), undefined);
  await rejects(load(otherDate), { message: 'Puzzle relay: HTTP 503' });
  await rejects(load(otherDate), { message: `Invalid puzzle relay response for ${otherDate}` });
  await rejects(load(otherDate), { message: `Invalid puzzle relay response for ${otherDate}` });
  deepEqual(await load(otherDate), { ...DEFAULT_PUZZLE, date: otherDate });
  equal(calls, responses.length);
});

test('official puzzle normalization keeps tile positions and image labels and rejects malformed data', () => {
  const fixture = officialFixture(otherDate);
  fixture.categories[0].cards[0] = {
    position: 2, image_alt_text: 'COMMON', image_url: 'https://example.com/common.svg',
  };
  deepEqual(normalizeOfficialPuzzle(otherDate, fixture), {
    ...DEFAULT_PUZZLE,
    date: otherDate,
    images: { COMMON: 'https://example.com/common.svg' },
  });
  equal(makePuzzle(otherDate, []), null);
  equal(makePuzzle(otherDate, DEFAULT_PUZZLE.groups.map(group => ({
    title: group.title, cards: group.words.map(word => ({ word })),
  }))).fixedOrder, false);
  equal(makePuzzle(otherDate, DEFAULT_PUZZLE.groups.map(() => ({
    title: 'Group', cards: [{ word: 'A' }, { word: 'B' }, { word: 'C' }, { word: 'D' }],
  }))), null);
  equal(makePuzzle(otherDate, DEFAULT_PUZZLE.groups.map(() => ({
    title: 'Group', cards: [{ word: ' ' }, { word: 'B' }, { word: 'C' }, { word: 'D' }],
  }))), null);
  throws(() => normalizeOfficialPuzzle(otherDate, officialFixture(FIRST_PUZZLE_DATE)), {
    message: `Unexpected puzzle date for ${otherDate}`,
  });
  throws(() => normalizeOfficialPuzzle(otherDate, { print_date: otherDate }), {
    message: `Invalid official puzzle for ${otherDate}`,
  });
  fixture.categories[0].cards = null;
  throws(() => normalizeOfficialPuzzle(otherDate, fixture), {
    message: `Invalid official puzzle for ${otherDate}`,
  });
});
