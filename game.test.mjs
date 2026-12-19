import { deepEqual, equal, notDeepEqual, strictEqual } from 'node:assert/strict';
import { test } from 'node:test';
import {
  MAX_MISTAKES, chooseEnd, deselect, newGame, remainingWords, restoreGame, result, shuffle, submit, toggleWord,
} from './game.mjs';
import { DEFAULT_PUZZLE } from './puzzles.mjs';

const { words: WORDS, groups: GROUPS } = DEFAULT_PUZZLE;
const oneAway = ['CAPTION', 'FILTER', 'STICKER', 'FISH'];
const misses = [
  oneAway,
  ['FISH', 'TAG', 'GREEN', 'LEG'],
  ['CAPTION', 'FISH', 'SQUARE', 'AQUARIUM'],
  ['FILTER', 'ROOT', 'QUAD', 'ARIEL'],
];

function guess(game, words) {
  return submit(words.reduce(toggleWord, deselect(game)));
}

function saved(game) {
  const { order, attempts, endChoice } = game;
  return JSON.parse(JSON.stringify({ order, attempts, endChoice }));
}

test('the initial board and answer groups contain the same 16 unique words', () => {
  deepEqual(remainingWords(newGame()), WORDS);
  equal(new Set(WORDS).size, 16);
  equal(GROUPS.length, 4);
  deepEqual(GROUPS.map(group => group.words.length), [4, 4, 4, 4]);
  deepEqual(GROUPS.flatMap(group => group.words).sort(), [...WORDS].sort());
});

test('selection can be toggled or cleared and cannot exceed four tiles', () => {
  const initial = newGame();
  const selected = WORDS.slice(0, 4).reduce(toggleWord, initial);
  deepEqual(selected.selected, WORDS.slice(0, 4));
  strictEqual(toggleWord(selected, WORDS[4]), selected);
  strictEqual(toggleWord(selected, 'MISSING'), selected);
  deepEqual(toggleWord(selected, WORDS[0]).selected, WORDS.slice(1, 4));
  deepEqual(deselect(selected), initial);
  deepEqual(submit(initial), { game: initial, feedback: 'incomplete' });
});

test('one-away and incorrect guesses cost a mistake, but a reordered repeat does not', () => {
  const first = guess(newGame(), oneAway);
  equal(first.feedback, 'one-away');
  equal(first.game.mistakes, MAX_MISTAKES - 1);
  deepEqual(first.game.selected, oneAway);

  const reordered = [...oneAway].reverse().reduce(toggleWord, deselect(first.game));
  deepEqual(submit(reordered), { game: reordered, feedback: 'duplicate' });
  const second = guess(reordered, misses[1]);
  equal(second.feedback, 'incorrect');
  equal(second.game.mistakes, MAX_MISTAKES - 2);
});

test('solved words leave the grid and completing all four groups wins', () => {
  const first = guess(newGame(), GROUPS[2].words);
  equal(first.feedback, 'correct');
  deepEqual(first.game.solved, [2]);
  deepEqual(first.game.selected, []);
  equal(first.game.mistakes, MAX_MISTAKES);
  deepEqual(remainingWords(first.game), WORDS.filter(word => !GROUPS[2].words.includes(word)));
  strictEqual(toggleWord(first.game, GROUPS[2].words[0]), first.game);

  const completed = [1, 3, 0].reduce((game, index) => guess(game, GROUPS[index].words).game, first.game);
  equal(result(completed), 'won');
  deepEqual(completed.solved, [2, 1, 3, 0]);
  deepEqual(remainingWords(completed), []);
  deepEqual(restoreGame(saved(completed)), completed);
});

test('using all four mistakes pauses the game without revealing answers', () => {
  const beforeLastGuess = misses.slice(1).reduce((game, words) => guess(game, words).game, newGame());
  const { game: paused, feedback } = guess(beforeLastGuess, oneAway);
  equal(feedback, 'one-away');
  equal(paused.lastFeedback, 'one-away');
  equal(paused.mistakes, 0);
  equal(result(paused), 'out-of-mistakes');
  deepEqual(remainingWords(paused), WORDS);
  strictEqual(toggleWord(paused, WORDS[0]), paused);
  strictEqual(shuffle(paused), paused);
  deepEqual(submit(paused), { game: paused, feedback: 'incomplete' });
  deepEqual(restoreGame({ order: paused.order, attempts: paused.attempts }), deselect(paused));
  strictEqual(chooseEnd(paused, 'invalid'), paused);

  const revealed = chooseEnd(paused, 'answers');
  equal(result(revealed), 'lost');
  deepEqual(restoreGame(saved(revealed)), deselect(revealed));
  strictEqual(chooseEnd(revealed, 'unlimited'), revealed);
});

test('unlimited retries retain solved groups and allow continued play after more misses', () => {
  const initial = newGame();
  strictEqual(chooseEnd(initial, 'unlimited'), initial);
  const solved = guess(initial, GROUPS[0].words).game;
  const wrongGuesses = [
    oneAway,
    ['FISH', 'TAG', 'CANCEL', 'LEG'],
    ['CAPTION', 'FISH', 'ROOT', 'AQUARIUM'],
    ['FILTER', 'ROOT', 'FERRET', 'ARIEL'],
    ['TAG', 'FUMBLE', 'AQUARIUM', 'LEG'],
    ['STICKER', 'FISH', 'ARIEL', 'LEG'],
    ['CAPTION', 'ROOT', 'CANCEL', 'ARIEL'],
    ['FILTER', 'FUMBLE', 'CANCEL', 'AQUARIUM'],
  ];
  const paused = wrongGuesses.slice(0, MAX_MISTAKES).reduce((game, words) => guess(game, words).game, solved);
  const continued = chooseEnd(paused, 'unlimited');
  equal(result(continued), 'playing');
  deepEqual(continued.solved, [0]);
  deepEqual(restoreGame(saved(continued)), deselect(continued));
  const later = wrongGuesses.slice(MAX_MISTAKES).reduce((game, words) => guess(game, words).game, continued);
  equal(later.mistakes, 0);
  equal(later.attempts.length, 9);
  equal(result(later), 'playing');
  deepEqual(restoreGame(saved(later)), deselect(later));

  const won = GROUPS.slice(1).reduce((game, group) => guess(game, group.words).game, later);
  equal(result(won), 'won');
  deepEqual(restoreGame(saved(won)), won);
});

test('shuffle preserves selected words, solved groups, and the set of remaining words', () => {
  const solved = guess(newGame(), GROUPS[0].words).game;
  const selected = toggleWord(solved, 'FISH');
  const shuffled = shuffle(selected, () => 0);
  deepEqual(shuffled.selected, ['FISH']);
  deepEqual(shuffled.solved, [0]);
  deepEqual(remainingWords(shuffled).sort(), remainingWords(selected).sort());
  notDeepEqual(remainingWords(shuffled), remainingWords(selected));
  deepEqual(restoreGame(saved(shuffled)), deselect(shuffled));
});

test('invalid saved data starts a fresh game', () => {
  const valid = saved(newGame());
  const invalid = [
    null,
    { ...valid, order: null },
    { ...valid, order: WORDS.slice(1) },
    { ...valid, order: [...WORDS.slice(1), WORDS[1]] },
    { ...valid, attempts: null },
    { ...valid, attempts: Array(8).fill(oneAway) },
    { ...valid, attempts: [null] },
    { ...valid, attempts: [['FISH']] },
    { ...valid, attempts: [...misses, GROUPS[0].words] },
    { ...valid, attempts: [oneAway, oneAway] },
    { ...valid, endChoice: 'unlimited' },
    { ...valid, endChoice: 'answers' },
    { ...valid, endChoice: 'invalid' },
  ];
  for (const progress of invalid) {
    deepEqual(restoreGame(progress), newGame());
  }
});

test('a different date uses its own tiles, solutions, and saved attempts', () => {
  const groups = GROUPS.map(group => ({ ...group, words: group.words.map(word => `${word}!`) }));
  const puzzle = { date: '2023-06-12', fixedOrder: false, words: groups.flatMap(group => group.words), groups };
  const initial = newGame(puzzle);
  deepEqual([...initial.order].sort(), [...puzzle.words].sort());
  strictEqual(toggleWord(initial, WORDS[0]), initial);
  const dateGame = guess(initial, groups[0].words).game;
  deepEqual(dateGame.solved, [0]);
  deepEqual(restoreGame(saved(dateGame), puzzle), dateGame);
  deepEqual(restoreGame(saved(dateGame)), newGame());
  deepEqual(restoreGame(saved(newGame()), puzzle).solved, []);
});
