export const GROUP_SIZE = 4;
export const FIRST_PUZZLE_DATE = '2023-06-12';
export const LAST_PUZZLE_DATE = '9999-12-31';
const COLORS = ['yellow', 'green', 'blue', 'purple'];
const NYT_PUZZLES = 'https://www.nytimes.com/svc/connections/v2/';
const CORS_RELAY = 'https://allorigins.hexlet.app/get';

export const DEFAULT_PUZZLE = {
  date: '2026-12-19',
  fixedOrder: true,
  words: [
    'GREEN', 'FISH', 'COMMON', 'AQUARIUM',
    'ARIEL', 'FILTER', 'QUAD', 'LEG',
    'FERRET', 'TAG', 'CANCEL', 'FUMBLE',
    'STICKER', 'SQUARE', 'ROOT', 'CAPTION',
  ],
  groups: [
    { color: 'yellow', title: 'OPEN PUBLIC SPACES', words: ['COMMON', 'GREEN', 'QUAD', 'SQUARE'] },
    { color: 'green', title: 'SOCIAL MEDIA PIC ADD-ONS', words: ['CAPTION', 'FILTER', 'STICKER', 'TAG'] },
    { color: 'blue', title: 'RUMMAGE (AROUND)', words: ['FERRET', 'FISH', 'FUMBLE', 'ROOT'] },
    { color: 'purple', title: 'ZODIAC SIGNS WITH LAST LETTER CHANGED', words: ['AQUARIUM', 'ARIEL', 'CANCEL', 'LEG'] },
  ],
};

export function localDate(now = new Date()) {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

export function isPuzzleDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < FIRST_PUZZLE_DATE) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().startsWith(value);
}

export function officialPuzzleUrl(date) {
  return new URL(`${encodeURIComponent(date)}.json`, NYT_PUZZLES).href;
}

export function makePuzzle(date, categories) {
  if (!Array.isArray(categories) || categories.length !== GROUP_SIZE
      || categories.some(({ title, cards }) => typeof title !== 'string' || !title.trim() || cards.length !== GROUP_SIZE)) {
    return null;
  }
  const cards = categories.flatMap(category => category.cards);
  const words = cards.map(card => card.word);
  if (words.some(word => typeof word !== 'string' || !word.trim()) || new Set(words).size !== GROUP_SIZE ** 2) {
    return null;
  }
  const positions = cards.map(card => card.position);
  const fixedOrder = words.every((_, index) => positions.includes(index));
  const images = Object.fromEntries(cards
    .filter(card => typeof card.image === 'string' && card.image.startsWith('https://'))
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

export function normalizeOfficialPuzzle(date, payload) {
  if (payload?.print_date !== date) throw new Error(`Unexpected puzzle date for ${date}`);
  const categories = Array.isArray(payload.categories) ? payload.categories : [];
  const puzzle = makePuzzle(date, categories.map(category => ({
    title: category?.title,
    cards: Array.isArray(category?.cards) ? category.cards.map(card => ({
      word: card?.content ?? card?.image_alt_text,
      position: card?.position,
      image: card?.image_url,
    })) : [],
  })));
  if (!puzzle) throw new Error(`Invalid official puzzle for ${date}`);
  return puzzle;
}

export function createPuzzleLoader(fetchPuzzle = fetch) {
  let archive;
  const livePuzzles = new Map();

  async function fetchOfficial(date) {
    const url = new URL(CORS_RELAY);
    url.searchParams.set('url', officialPuzzleUrl(date));
    url.searchParams.set('disableCache', 'true');
    const response = await fetchPuzzle(url.href, {
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error(`Puzzle relay: HTTP ${response.status}`);
    const { status, contents } = await response.json();
    if (status?.http_code === 404) return undefined;
    if (status?.http_code !== 200 || typeof contents !== 'string') {
      throw new Error(`Invalid puzzle relay response for ${date}`);
    }
    return normalizeOfficialPuzzle(date, JSON.parse(contents));
  }

  return async date => {
    if (date === DEFAULT_PUZZLE.date) return DEFAULT_PUZZLE;
    if (!isPuzzleDate(date)) return undefined;
    archive ??= fetchPuzzle('./puzzles.json')
      .then(response => {
        if (!response.ok) throw new Error('Puzzle archive unavailable');
        return response.json();
      })
      .catch(() => {
        archive = undefined;
      });
    const puzzles = await archive;
    if (puzzles && Object.hasOwn(puzzles, date)) return puzzles[date];
    if (!livePuzzles.has(date)) {
      livePuzzles.set(date, fetchOfficial(date).then(puzzle => {
        if (!puzzle) livePuzzles.delete(date);
        return puzzle;
      }, error => {
        livePuzzles.delete(date);
        throw error;
      }));
    }
    return livePuzzles.get(date);
  };
}
