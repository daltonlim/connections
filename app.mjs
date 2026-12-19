import {
  GROUP_SIZE, GROUPS, MAX_MISTAKES, deselect, newGame, remainingWords,
  restoreGame, result, shuffle, submit, toggleWord,
} from './game.mjs';

const STORAGE_KEY = 'connections-screenshot-v1';
const board = document.querySelector('#board');
const dots = document.querySelector('#mistake-dots');
const mistakeCount = document.querySelector('#mistake-count');
const status = document.querySelector('#status');
const shuffleButton = document.querySelector('#shuffle');
const deselectButton = document.querySelector('#deselect');
const submitButton = document.querySelector('#submit');
const restartButton = document.querySelector('#restart');
const arrowOffsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -GROUP_SIZE, ArrowDown: GROUP_SIZE };
const messages = {
  correct: 'Nice match!',
  duplicate: 'Already guessed!',
  'one-away': 'One away! Three words in your last guess belong together.',
  incorrect: 'Not quite!',
  lost: 'Out of mistakes. Here are the answers.',
  won: 'You found all four groups!',
};

let game = load();
let tiles = [];

function load() {
  try {
    return restoreGame(JSON.parse(localStorage.getItem(STORAGE_KEY)));
  } catch {
    return newGame();
  }
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ order: game.order, attempts: game.attempts }));
  } catch {
    // The puzzle still works if browser storage is unavailable.
  }
}

function groupRow(index) {
  const { color, title, words } = GROUPS[index];
  const row = document.createElement('section');
  row.className = `group group--${color}`;
  const heading = document.createElement('h2');
  heading.textContent = title;
  const list = document.createElement('p');
  list.textContent = words.join(', ');
  row.append(heading, list);
  return row;
}

function wordTile(word) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'tile';
  button.dataset.word = word;
  button.textContent = word;
  return button;
}

function renderBoard() {
  const outcome = result(game);
  const groups = [...game.solved];
  if (outcome === 'lost') {
    groups.push(...GROUPS.map((_, index) => index).filter(index => !groups.includes(index)));
  }
  tiles = outcome === 'playing' ? remainingWords(game).map(wordTile) : [];
  board.replaceChildren(...groups.map(groupRow), ...tiles);
}

function renderState() {
  for (const tile of tiles) {
    tile.setAttribute('aria-pressed', String(game.selected.includes(tile.dataset.word)));
  }
  const finished = result(game) !== 'playing';
  shuffleButton.hidden = deselectButton.hidden = submitButton.hidden = finished;
  restartButton.hidden = !finished;
  submitButton.disabled = game.selected.length !== GROUP_SIZE;
  deselectButton.disabled = !game.selected.length;
  for (const [index, dot] of [...dots.children].entries()) {
    dot.classList.toggle('dot--used', index >= game.mistakes);
  }
  mistakeCount.textContent = String(game.mistakes);
}

function updateSelection(next) {
  if (next === game) return;
  if (next.selected.length < game.selected.length) status.textContent = '';
  game = next;
  renderState();
}

board.addEventListener('click', event => {
  const tile = event.target.closest('.tile');
  if (tile) updateSelection(toggleWord(game, tile.dataset.word));
});

board.addEventListener('keydown', event => {
  if (event.key === 'Escape' && game.selected.length) {
    updateSelection(deselect(game));
    return;
  }
  if (!Object.hasOwn(arrowOffsets, event.key)) return;
  const index = tiles.indexOf(event.target);
  if (index < 0) return;
  const next = index + arrowOffsets[event.key];
  if ((event.key === 'ArrowLeft' && index % GROUP_SIZE === 0)
      || (event.key === 'ArrowRight' && next % GROUP_SIZE === 0)
      || !tiles[next]) return;
  event.preventDefault();
  tiles[next].focus();
});

shuffleButton.addEventListener('click', () => {
  game = shuffle(game);
  save();
  renderBoard();
  renderState();
});

deselectButton.addEventListener('click', () => {
  updateSelection(deselect(game));
  tiles[0]?.focus();
});

submitButton.addEventListener('click', () => {
  const { game: next, feedback } = submit(game);
  const outcome = result(next);
  if (next !== game) {
    game = next;
    save();
  }

  if (feedback === 'correct' || outcome === 'lost') renderBoard();
  renderState();
  status.textContent = outcome === 'lost' && feedback === 'one-away'
    ? `One away! ${messages.lost}`
    : messages[outcome] ?? messages[feedback] ?? '';
  if (outcome !== 'playing') restartButton.focus();
  else if (feedback === 'correct') tiles[0]?.focus();
});

restartButton.addEventListener('click', () => {
  game = newGame();
  save();
  renderBoard();
  renderState();
  status.textContent = '';
  tiles[0]?.focus();
});

for (let index = 0; index < MAX_MISTAKES; index++) {
  const dot = document.createElement('span');
  dot.className = 'dot';
  dots.append(dot);
}
renderBoard();
renderState();
status.textContent = messages[result(game)] ?? '';
