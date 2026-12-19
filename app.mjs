import {
  MAX_MISTAKES, deselect, newGame, remainingWords, restoreGame, result, shuffle, submit, toggleWord,
} from './game.mjs';
import { DEFAULT_PUZZLE, FIRST_PUZZLE_DATE, GROUP_SIZE, createPuzzleLoader, isPuzzleDate, localDate } from './puzzles.mjs';

const board = document.querySelector('#board');
const dots = document.querySelector('#mistake-dots');
const mistakeCount = document.querySelector('#mistake-count');
const status = document.querySelector('#status');
const shuffleButton = document.querySelector('#shuffle');
const deselectButton = document.querySelector('#deselect');
const submitButton = document.querySelector('#submit');
const restartButton = document.querySelector('#restart');
const archiveForm = document.querySelector('#archive');
const dateInput = document.querySelector('#puzzle-date');
const archiveStatus = document.querySelector('#archive-status');
const loadPuzzle = createPuzzleLoader();
const arrowOffsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -GROUP_SIZE, ArrowDown: GROUP_SIZE };
const messages = {
  correct: 'Nice match!',
  duplicate: 'Already guessed!',
  'one-away': 'One away! Three words in your last guess belong together.',
  incorrect: 'Not quite!',
  lost: 'Out of mistakes. Here are the answers.',
  won: 'You found all four groups!',
};

let game = loadProgress(DEFAULT_PUZZLE);
let tiles = [];
let currentRequest = 0;

function storageKey(puzzle) {
  return puzzle.date === DEFAULT_PUZZLE.date ? 'connections-screenshot-v1' : `connections-${puzzle.date}-v1`;
}

function loadProgress(puzzle) {
  try {
    return restoreGame(JSON.parse(localStorage.getItem(storageKey(puzzle))), puzzle);
  } catch {
    return newGame(puzzle);
  }
}

function save() {
  try {
    localStorage.setItem(storageKey(game.puzzle), JSON.stringify({ order: game.order, attempts: game.attempts }));
  } catch {
    // The puzzle still works if browser storage is unavailable.
  }
}

function groupRow(index) {
  const { color, title, words } = game.puzzle.groups[index];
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
  button.classList.toggle('tile--long', word.length > 10);
  button.dataset.word = word;
  const image = game.puzzle.images && Object.hasOwn(game.puzzle.images, word) && game.puzzle.images[word];
  if (image) {
    const img = document.createElement('img');
    img.src = image;
    img.alt = word;
    img.addEventListener('error', () => { button.textContent = word; }, { once: true });
    button.append(img);
  } else {
    button.textContent = word;
  }
  return button;
}

function renderBoard() {
  const outcome = result(game);
  const groups = [...game.solved];
  if (outcome === 'lost') {
    groups.push(...game.puzzle.groups.map((_, index) => index).filter(index => !groups.includes(index)));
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

async function showDate(date) {
  const request = ++currentRequest;
  if (!isPuzzleDate(date)) {
    archiveStatus.textContent = `Choose a date between ${FIRST_PUZZLE_DATE} and today.`;
    return;
  }
  dateInput.value = date;
  archiveStatus.textContent = `Loading ${date}…`;
  try {
    const puzzle = await loadPuzzle(date);
    if (request !== currentRequest) return;
    if (!puzzle) {
      archiveStatus.textContent = `No puzzle available for ${date}. Still showing ${game.puzzle.date}.`;
      return;
    }
    if (date !== game.puzzle.date) {
      game = loadProgress(puzzle);
      save();
      renderBoard();
      renderState();
      status.textContent = messages[result(game)] ?? '';
    }
    const url = new URL(location.href);
    url.searchParams.set('date', date);
    history.replaceState(null, '', url);
    archiveStatus.textContent = `Showing ${date}.`;
  } catch {
    if (request === currentRequest) {
      archiveStatus.textContent = `Could not load the archive. Try again. Still showing ${game.puzzle.date}.`;
    }
  }
}

archiveForm.addEventListener('submit', event => {
  event.preventDefault();
  showDate(dateInput.value);
});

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
  game = newGame(game.puzzle);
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
dateInput.min = FIRST_PUZZLE_DATE;
dateInput.max = localDate();
dateInput.value = game.puzzle.date;
const requestedDate = new URLSearchParams(location.search).get('date');
if (requestedDate !== null) showDate(requestedDate);
