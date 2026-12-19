export const GROUP_SIZE = 4;
export const FIRST_PUZZLE_DATE = '2023-06-12';
export const COLORS = ['yellow', 'green', 'blue', 'purple'];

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

export function isPuzzleDate(value, latest = localDate()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < FIRST_PUZZLE_DATE || value > latest) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().startsWith(value);
}

export function createPuzzleLoader(fetchArchive = fetch) {
  let archive;
  return async date => {
    if (date === DEFAULT_PUZZLE.date) return DEFAULT_PUZZLE;
    archive ??= fetchArchive('./puzzles.json')
      .then(response => {
        if (!response.ok) throw new Error('Puzzle archive unavailable');
        return response.json();
      })
      .catch(error => {
        archive = undefined;
        throw error;
      });
    const puzzles = await archive;
    return Object.hasOwn(puzzles, date) ? puzzles[date] : undefined;
  };
}
