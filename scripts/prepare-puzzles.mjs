import { writeFile } from 'node:fs/promises';
import {
  DEFAULT_PUZZLE, FIRST_PUZZLE_DATE, makePuzzle, normalizeOfficialPuzzle, officialPuzzleUrl,
} from '../puzzles.mjs';

const archiveUrl = 'https://raw.githubusercontent.com/Eyefyre/NYT-Connections-Answers/main/connections.json';

async function fetchJson(url, allowNotFound = false) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (response.status === 404 && allowNotFound) return null;
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.json();
}

const archive = await fetchJson(archiveUrl);
if (!Array.isArray(archive) || archive[0]?.date !== FIRST_PUZZLE_DATE) {
  throw new Error('Unexpected Connections archive format');
}
const archived = new Map(archive.map(entry => [entry.date, entry]));
const puzzles = {};
const today = new Date().toISOString().slice(0, 10);
for (const day = new Date(FIRST_PUZZLE_DATE); day.toISOString().slice(0, 10) <= today; day.setUTCDate(day.getUTCDate() + 1)) {
  const date = day.toISOString().slice(0, 10);
  const entry = archived.get(date);
  let puzzle = date === DEFAULT_PUZZLE.date ? DEFAULT_PUZZLE : makePuzzle(date, entry?.answers?.map(group => ({
    title: group.group,
    cards: group.members.map(word => ({ word })),
  })));
  if (!puzzle) {
    const official = await fetchJson(officialPuzzleUrl(date), true);
    if (!official) continue;
    puzzle = normalizeOfficialPuzzle(date, official);
  }
  puzzles[date] = puzzle;
}

const output = process.argv[2] ?? 'puzzles.json';
await writeFile(output, JSON.stringify(puzzles));
console.log(`Wrote ${Object.keys(puzzles).length} puzzles to ${output}`);
