import { deepEqual, equal } from 'node:assert/strict';
import { test } from 'node:test';
import { adjacentPuzzleDate, calendarDays, stepDay, stepMonth } from './calendar.mjs';

test('calendar navigation crosses month and year boundaries in either direction', () => {
  equal(stepMonth('2026-12', 1), '2027-01');
  equal(stepMonth('2026-01', -1), '2025-12');
  equal(stepDay('2024-02-28', 1), '2024-02-29');
  equal(stepDay('2024-03-01', -1), '2024-02-29');
  equal(stepDay('2026-12-28', 7), '2027-01-04');
});

test('daily navigation allows future dates and stops at the supported date boundaries', () => {
  equal(adjacentPuzzleDate('2026-12-31', 1), '2027-01-01');
  equal(adjacentPuzzleDate('2027-01-01', -1), '2026-12-31');
  equal(adjacentPuzzleDate('2023-06-12', -1), undefined);
  equal(adjacentPuzzleDate('9999-12-31', 1), undefined);
  equal(adjacentPuzzleDate('', 1), undefined);
});

test('calendar rows start on Monday and include leap days', () => {
  const days = calendarDays('2024-02', '2023-06-12', '2026-12-19');
  deepEqual(days.slice(0, 4), [null, null, null, { date: '2024-02-01', day: 1, disabled: false }]);
  deepEqual(days.at(-1), { date: '2024-02-29', day: 29, disabled: false });
  equal(days.filter(Boolean).length, 29);
});

test('days before the first puzzle are disabled but future dates are selectable', () => {
  const min = '2023-06-12';
  const max = '9999-12-31';
  const first = calendarDays('2023-06', min, max).filter(entry => entry && !entry.disabled);
  const future = calendarDays('2027-01', min, max).filter(entry => entry && !entry.disabled);
  const last = calendarDays('9999-12', min, max).filter(entry => entry && !entry.disabled);
  equal(first[0].date, min);
  equal(first.length, 19);
  equal(future[0].date, '2027-01-01');
  equal(future.length, 31);
  equal(last.at(-1).date, max);
  equal(last.length, 31);
});
