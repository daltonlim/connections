import { deepEqual, equal, rejects, strictEqual } from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_PUZZLE, FIRST_PUZZLE_DATE, createPuzzleLoader, isPuzzleDate, localDate } from './puzzles.mjs';

test('playable dates are real calendar days from the first puzzle through today', () => {
  equal(localDate(new Date(2026, 0, 5)), '2026-01-05');
  const latest = '2026-12-19';
  for (const date of [FIRST_PUZZLE_DATE, '2024-02-29', latest]) {
    equal(isPuzzleDate(date, latest), true);
  }
  for (const date of [null, '2023-06-11', '2026-12-20', '2025-02-29', '2026-00-01', '2026-1-01']) {
    equal(isPuzzleDate(date, latest), false);
  }
  equal(isPuzzleDate(localDate()), true);
});

test('the starter puzzle works offline and other dates share one archive request', async () => {
  const puzzle = { date: FIRST_PUZZLE_DATE, words: ['sample'] };
  const urls = [];
  const load = createPuzzleLoader(async url => {
    urls.push(url);
    return { ok: true, json: async () => ({ [FIRST_PUZZLE_DATE]: puzzle }) };
  });
  strictEqual(await load(DEFAULT_PUZZLE.date), DEFAULT_PUZZLE);
  deepEqual(urls, []);
  const results = await Promise.all([load(FIRST_PUZZLE_DATE), load('2026-12-18')]);
  deepEqual(results, [puzzle, undefined]);
  deepEqual(urls, ['./puzzles.json']);
});

test('an archive request that fails can be retried', async () => {
  let calls = 0;
  const load = createPuzzleLoader(async () => ++calls === 1
    ? { ok: false }
    : { ok: true, json: async () => ({}) });
  await rejects(load(FIRST_PUZZLE_DATE), { message: 'Puzzle archive unavailable' });
  equal(await load(FIRST_PUZZLE_DATE), undefined);
  equal(calls, 2);
});
