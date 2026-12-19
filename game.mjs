export const GROUP_SIZE = 4;
export const MAX_MISTAKES = 4;

export const WORDS = Object.freeze([
  'GREEN', 'FISH', 'COMMON', 'AQUARIUM',
  'ARIEL', 'FILTER', 'QUAD', 'LEG',
  'FERRET', 'TAG', 'CANCEL', 'FUMBLE',
  'STICKER', 'SQUARE', 'ROOT', 'CAPTION',
]);

export const GROUPS = [
  { color: 'yellow', title: 'Social media post add-ons', words: ['CAPTION', 'FILTER', 'STICKER', 'TAG'] },
  { color: 'green', title: 'Open public spaces', words: ['COMMON', 'GREEN', 'QUAD', 'SQUARE'] },
  { color: 'blue', title: 'Search, with “around”', words: ['FERRET', 'FISH', 'FUMBLE', 'ROOT'] },
  { color: 'purple', title: 'Zodiac signs with the last letter changed', words: ['AQUARIUM', 'ARIEL', 'CANCEL', 'LEG'] },
];

export function newGame() {
  return { order: [...WORDS], selected: [], solved: [], attempts: [], mistakes: MAX_MISTAKES };
}

export function result(game) {
  if (game.solved.length === GROUPS.length) return 'won';
  return game.mistakes === 0 ? 'lost' : 'playing';
}

export function remainingWords(game) {
  const solvedWords = new Set(game.solved.flatMap(index => GROUPS[index].words));
  return game.order.filter(word => !solvedWords.has(word));
}

export function toggleWord(game, word) {
  if (result(game) !== 'playing' || !remainingWords(game).includes(word)) return game;
  if (game.selected.includes(word)) {
    return { ...game, selected: game.selected.filter(selected => selected !== word) };
  }
  if (game.selected.length === GROUP_SIZE) return game;
  return { ...game, selected: [...game.selected, word] };
}

export function deselect(game) {
  return { ...game, selected: [] };
}

export function submit(game) {
  const { selected, solved, attempts } = game;
  if (result(game) !== 'playing' || selected.length !== GROUP_SIZE) {
    return { game, feedback: 'incomplete' };
  }
  if (attempts.some(attempt => attempt.every(word => selected.includes(word)))) {
    return { game, feedback: 'duplicate' };
  }

  const next = { ...game, attempts: [...attempts, selected] };
  const matchCounts = GROUPS.map(group => group.words.filter(word => selected.includes(word)).length);
  const match = matchCounts.indexOf(GROUP_SIZE);
  if (match !== -1) {
    return { game: { ...next, solved: [...solved, match], selected: [] }, feedback: 'correct' };
  }

  return {
    game: { ...next, mistakes: game.mistakes - 1 },
    feedback: matchCounts.includes(GROUP_SIZE - 1) ? 'one-away' : 'incorrect',
  };
}

export function shuffle(game, random = Math.random) {
  if (result(game) !== 'playing') return game;

  const remaining = remainingWords(game);
  for (let index = remaining.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [remaining[index], remaining[swap]] = [remaining[swap], remaining[index]];
  }
  return { ...game, order: [...game.order.filter(word => !remaining.includes(word)), ...remaining] };
}

export function restoreGame(saved) {
  const initial = newGame();
  if (!Array.isArray(saved?.order) || saved.order.length !== WORDS.length
      || !WORDS.every(word => saved.order.includes(word))
      || !Array.isArray(saved.attempts) || saved.attempts.length > GROUPS.length + MAX_MISTAKES - 1) {
    return initial;
  }

  let game = { ...initial, order: saved.order };
  for (const attempt of saved.attempts) {
    if (!Array.isArray(attempt) || attempt.length !== GROUP_SIZE) return initial;
    game = attempt.reduce(toggleWord, deselect(game));
    const next = submit(game);
    if (next.game === game) return initial;
    game = next.game;
  }
  return deselect(game);
}
