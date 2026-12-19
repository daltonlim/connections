import { writeFile } from 'node:fs/promises';
import { COLORS, DEFAULT_PUZZLE, FIRST_PUZZLE_DATE, GROUP_SIZE } from '../puzzles.mjs';

const archiveUrl = 'https://raw.githubusercontent.com/Eyefyre/NYT-Connections-Answers/main/connections.json';
const officialUrl = 'https://www.nytimes.com/svc/connections/v2/';

async function fetchJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (response.status === 404 && url.startsWith(officialUrl)) return null;
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.json();
}

function makePuzzle(date, categories) {
  if (!Array.isArray(categories) || categories.length !== GROUP_SIZE) return null;
  const cards = categories.flatMap(category => category.cards);
  const words = cards.map(card => card.word);
  if (categories.some(category => !category.title || category.cards.length !== GROUP_SIZE)
      || words.some(word => typeof word !== 'string' || !word.trim())
      || new Set(words).size !== GROUP_SIZE ** 2) return null;

  const positions = cards.map(card => card.position);
  const fixedOrder = words.every((_, index) => positions.includes(index));
  const images = Object.fromEntries(cards
    .filter(card => card.image?.startsWith('https://'))
    .map(card => [card.word, card.image]));

  return {
    date,
    fixedOrder,
    words: fixedOrder ? cards.toSorted((a, b) => a.position - b.position).map(card => card.word) : words,
    groups: categories.map((category, index) => ({
      color: COLORS[index],
      title: category.title,
      words: category.cards.map(card => card.word),
    })),
    ...(Object.keys(images).length ? { images } : {}),
  };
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
    const official = await fetchJson(`${officialUrl}${date}.json`);
    if (!official) continue;
    if (official.print_date !== date) throw new Error(`Unexpected puzzle date for ${date}`);
    puzzle = makePuzzle(date, official.categories?.map(group => ({
      title: group.title,
      cards: group.cards.map(card => ({
        word: card.content ?? card.image_alt_text,
        position: card.position,
        image: card.image_url,
      })),
    })));
    if (!puzzle) throw new Error(`Invalid official puzzle for ${date}`);
  }
  puzzles[date] = puzzle;
}

const output = process.argv[2] ?? 'puzzles.json';
await writeFile(output, JSON.stringify(puzzles));
console.log(`Wrote ${Object.keys(puzzles).length} puzzles to ${output}`);
