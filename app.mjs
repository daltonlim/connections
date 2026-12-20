import {
  MAX_MISTAKES, chooseEnd, deselect, newGame, remainingWords, restoreGame, result, shuffle, submit, toggleWord,
} from './game.mjs';
import { adjacentPuzzleDate, formatPuzzleDate, setupCalendar } from './calendar.mjs';
import {
  DEFAULT_PUZZLE, FIRST_PUZZLE_DATE, GROUP_SIZE, LAST_PUZZLE_DATE, createPuzzleLoader, isPuzzleDate, localDate,
} from './puzzles.mjs';

const board = document.querySelector('#board');
const dots = document.querySelector('#mistake-dots');
const mistakeLabel = document.querySelector('#mistake-label');
const mistakeCount = document.querySelector('#mistake-count');
const status = document.querySelector('#status');
const shuffleButton = document.querySelector('#shuffle');
const deselectButton = document.querySelector('#deselect');
const submitButton = document.querySelector('#submit');
const decideButton = document.querySelector('#decide');
const restartButton = document.querySelector('#restart');
const endDialog = document.querySelector('#end-dialog');
const finalHint = document.querySelector('#final-hint');
const keepPlayingButton = document.querySelector('#keep-playing');
const showAnswersButton = document.querySelector('#show-answers');
const archiveForm = document.querySelector('#archive');
const dateInput = document.querySelector('#puzzle-date');
const activeDate = document.querySelector('#active-puzzle-date');
const previousDay = document.querySelector('#previous-day');
const nextDay = document.querySelector('#next-day');
const archiveStatus = document.querySelector('#archive-status');
const controls = document.querySelector('.controls');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const loadPuzzle = createPuzzleLoader();
const arrowOffsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -GROUP_SIZE, ArrowDown: GROUP_SIZE };
const messages = {
  correct: 'Nice match!',
  duplicate: 'Already guessed!',
  'one-away': 'One away!',
  incorrect: 'Not quite!',
  'out-of-mistakes': 'Out of mistakes.',
  lost: 'Here are the answers.',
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
    const { order, attempts, endChoice } = game;
    localStorage.setItem(storageKey(game.puzzle), JSON.stringify({ order, attempts, endChoice }));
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
  tiles = outcome === 'lost' || outcome === 'won' ? [] : remainingWords(game).map(wordTile);
  board.replaceChildren(...groups.map(groupRow), ...tiles);
  board.inert = controls.inert = false;
}

async function animateMatch(solvedGame, matchedTiles) {
  const animate = !reducedMotion.matches && typeof board.animate === 'function';
  if (animate) {
    board.inert = controls.inert = true;
    await Promise.allSettled(matchedTiles.map(tile => tile.animate(
      { opacity: [1, 0] },
      { duration: 180, easing: 'ease-in', fill: 'forwards' },
    ).finished));
    if (game !== solvedGame) return;
  }

  renderBoard();
  if (animate) {
    board.children[solvedGame.solved.length - 1].animate(
      { opacity: [0, 1] },
      { duration: 240, easing: 'ease-out' },
    );
  }
}

function renderState() {
  const outcome = result(game);
  const waiting = outcome === 'out-of-mistakes';
  const finished = outcome !== 'playing' && !waiting;
  for (const tile of tiles) {
    tile.setAttribute('aria-pressed', String(game.selected.includes(tile.dataset.word)));
    tile.disabled = waiting;
  }
  shuffleButton.hidden = deselectButton.hidden = submitButton.hidden = outcome !== 'playing';
  decideButton.hidden = !waiting;
  restartButton.hidden = !finished;
  submitButton.disabled = game.selected.length !== GROUP_SIZE;
  deselectButton.disabled = !game.selected.length;
  for (const [index, dot] of [...dots.children].entries()) {
    dot.classList.toggle('dot--used', index >= game.mistakes);
  }
  const unlimited = game.endChoice === 'unlimited';
  dots.hidden = unlimited;
  mistakeLabel.textContent = unlimited ? 'Unlimited retries' : 'Mistakes Remaining:';
  mistakeCount.textContent = unlimited ? '' : String(game.mistakes);
}

function renderGame() {
  const { date } = game.puzzle;
  if (activeDate.dateTime !== date) {
    activeDate.dateTime = date;
    activeDate.textContent = formatPuzzleDate(date);
  }
  renderBoard();
  renderState();
  status.textContent = messages[result(game)] ?? '';
}

function showDecision() {
  if (result(game) !== 'out-of-mistakes' || endDialog.open) return;
  finalHint.textContent = game.lastFeedback === 'one-away' ? messages['one-away'] : '';
  endDialog.showModal();
}

function applyDecision(choice) {
  const next = chooseEnd(game, choice);
  if (next === game) return;
  game = next;
  save();
  endDialog.close();
  if (choice === 'answers') {
    renderGame();
    restartButton.focus();
  } else {
    renderState();
    status.textContent = game.lastFeedback === 'one-away' ? messages['one-away'] : '';
    tiles[0]?.focus();
  }
}

function updateSelection(next) {
  if (next === game) return;
  if (next.selected.length < game.selected.length) status.textContent = '';
  game = next;
  renderState();
}

function dateToStep(offset) {
  const selected = dateInput.value;
  return adjacentPuzzleDate(isPuzzleDate(selected) ? selected : game.puzzle.date, offset);
}

function updateDayButtons() {
  previousDay.disabled = !dateToStep(-1);
  nextDay.disabled = !dateToStep(1);
}

function browseDay(offset) {
  const date = dateToStep(offset);
  if (date) showDate(date);
}

async function showDate(date, { updateUrl = true } = {}) {
  const request = ++currentRequest;
  try {
    if (!isPuzzleDate(date)) {
      archiveStatus.textContent = `Choose a valid date on or after ${FIRST_PUZZLE_DATE}.`;
      return;
    }
    dateInput.value = date;
    syncCalendar();
    updateDayButtons();
    archiveStatus.textContent = `Loading ${date}…`;
    const puzzle = await loadPuzzle(date);
    if (request !== currentRequest) return;
    if (!puzzle) {
      archiveStatus.textContent = `No puzzle available for ${formatPuzzleDate(date)}.`;
      return;
    }
    if (date !== game.puzzle.date) {
      game = loadProgress(puzzle);
      save();
      endDialog.close();
      renderGame();
      showDecision();
    }
    if (updateUrl) {
      const url = new URL(location.href);
      url.searchParams.set('date', date);
      history.replaceState(null, '', url);
    }
    archiveStatus.textContent = '';
  } catch {
    if (request === currentRequest) {
      archiveStatus.textContent = `Could not load the puzzle for ${formatPuzzleDate(date)}. Try again.`;
    }
  } finally {
    if (request === currentRequest && !activeDate.dateTime) {
      renderGame();
      showDecision();
    }
  }
}

archiveForm.addEventListener('submit', event => {
  event.preventDefault();
  showDate(dateInput.value);
});

dateInput.addEventListener('change', updateDayButtons);
previousDay.addEventListener('click', () => browseDay(-1));
nextDay.addEventListener('click', () => browseDay(1));

decideButton.addEventListener('click', showDecision);
keepPlayingButton.addEventListener('click', () => applyDecision('unlimited'));
showAnswersButton.addEventListener('click', () => applyDecision('answers'));
endDialog.addEventListener('close', () => {
  if (result(game) === 'out-of-mistakes' && !endDialog.open) decideButton.focus();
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

submitButton.addEventListener('click', async () => {
  const { selected } = game;
  const { game: next, feedback } = submit(game);
  const outcome = result(next);
  if (next !== game) {
    game = next;
    save();
  }

  status.textContent = messages[outcome] ?? messages[feedback] ?? '';
  if (feedback === 'correct') {
    await animateMatch(next, tiles.filter(tile => selected.includes(tile.dataset.word)));
    if (game !== next) return;
  }
  renderState();
  if (outcome === 'out-of-mistakes') showDecision();
  else if (outcome === 'won') restartButton.focus();
  else if (feedback === 'correct') tiles[0]?.focus();
});

restartButton.addEventListener('click', () => {
  game = newGame(game.puzzle);
  save();
  renderGame();
  tiles[0]?.focus();
});

for (let index = 0; index < MAX_MISTAKES; index++) {
  const dot = document.createElement('span');
  dot.className = 'dot';
  dots.append(dot);
}
const initialDate = new URLSearchParams(location.search).get('date') ?? localDate();
controls.inert = true;
dateInput.min = FIRST_PUZZLE_DATE;
dateInput.max = LAST_PUZZLE_DATE;
dateInput.value = isPuzzleDate(initialDate) ? initialDate : game.puzzle.date;
const syncCalendar = setupCalendar(dateInput);
updateDayButtons();
showDate(initialDate, { updateUrl: false });
