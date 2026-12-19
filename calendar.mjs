import { isPuzzleDate, localDate } from './puzzles.mjs';

const utc = { timeZone: 'UTC' };
const longDate = new Intl.DateTimeFormat(undefined, { ...utc, dateStyle: 'full' });
const shortDate = new Intl.DateTimeFormat(undefined, { ...utc, dateStyle: 'medium' });
const monthName = new Intl.DateTimeFormat(undefined, { ...utc, month: 'long' });
const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

function parse(date) {
  return new Date(`${date}T00:00:00Z`);
}

function iso(date) {
  return date.toISOString().slice(0, 10);
}

export function stepDay(date, offset) {
  const day = parse(date);
  day.setUTCDate(day.getUTCDate() + offset);
  return iso(day);
}

export function adjacentPuzzleDate(date, offset) {
  if (!isPuzzleDate(date)) return undefined;
  const adjacent = stepDay(date, offset);
  return isPuzzleDate(adjacent) ? adjacent : undefined;
}

export function formatPuzzleDate(date) {
  return longDate.format(parse(date));
}

export function stepMonth(month, offset) {
  const day = parse(`${month}-01`);
  day.setUTCMonth(day.getUTCMonth() + offset);
  return iso(day).slice(0, 7);
}

export function calendarDays(month, min, max) {
  const first = `${month}-01`;
  const last = parse(first);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  const blanks = (parse(first).getUTCDay() + 6) % 7;
  return [
    ...Array(blanks).fill(null),
    ...Array.from({ length: last.getUTCDate() }, (_, index) => {
      const date = stepDay(first, index);
      return { date, day: index + 1, disabled: date < min || date > max };
    }),
  ];
}

export function setupCalendar(input) {
  const dialog = document.querySelector('#calendar-dialog');
  if (typeof dialog.showModal !== 'function') return () => {};

  const trigger = document.querySelector('#calendar-trigger');
  const value = document.querySelector('#calendar-value');
  const prev = document.querySelector('#calendar-prev');
  const next = document.querySelector('#calendar-next');
  const monthSelect = document.querySelector('#calendar-month');
  const yearSelect = document.querySelector('#calendar-year');
  const days = document.querySelector('#calendar-days');
  const todayButton = document.querySelector('#calendar-today');
  let month;
  let today;
  let dateButtons;

  function sync() {
    value.textContent = shortDate.format(parse(input.value));
    trigger.setAttribute('aria-label', `Puzzle date: ${formatPuzzleDate(input.value)}`);
  }

  function clampMonth(target) {
    const min = input.min.slice(0, 7);
    const max = input.max.slice(0, 7);
    return target < min ? min : target > max ? max : target;
  }

  function focusDay(date, focus) {
    const target = dateButtons.get(date) ?? dateButtons.values().next().value;
    for (const button of dateButtons.values()) button.tabIndex = button === target ? 0 : -1;
    if (focus) target?.focus();
  }

  function render(target, date, focus = false) {
    month = clampMonth(target);
    const [year] = month.split('-');
    prev.disabled = month === input.min.slice(0, 7);
    next.disabled = month === input.max.slice(0, 7);
    const firstYear = Math.max(Number(input.min.slice(0, 4)), Number(year) - 20);
    const lastYear = Math.min(Number(input.max.slice(0, 4)), Math.max(Number(year), Number(today.slice(0, 4))) + 5);
    yearSelect.replaceChildren(...Array.from({ length: lastYear - firstYear + 1 }, (_, index) =>
      new Option(String(lastYear - index))));
    yearSelect.value = year;
    monthSelect.replaceChildren(...Array.from({ length: 12 }, (_, index) => {
      const optionMonth = stepMonth(`${year}-01`, index);
      const option = new Option(monthName.format(parse(`${optionMonth}-01`)), optionMonth.slice(5));
      option.disabled = clampMonth(optionMonth) !== optionMonth;
      return option;
    }));
    monthSelect.value = month.slice(5);

    dateButtons = new Map();
    days.replaceChildren(...calendarDays(month, input.min, input.max).map(entry => {
      if (!entry) {
        const blank = document.createElement('span');
        blank.setAttribute('aria-hidden', 'true');
        return blank;
      }
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = entry.day;
      button.dataset.date = entry.date;
      button.disabled = entry.disabled;
      button.setAttribute('aria-label', formatPuzzleDate(entry.date));
      button.setAttribute('aria-pressed', String(entry.date === input.value));
      if (entry.date === today) button.setAttribute('aria-current', 'date');
      if (!entry.disabled) dateButtons.set(entry.date, button);
      return button;
    }));
    focusDay(date ?? input.value, focus);
  }

  function changeMonth(offset, control) {
    render(stepMonth(month, offset));
    if (control.disabled) (offset < 0 ? next : prev).focus();
  }

  function pick(date) {
    input.value = date;
    sync();
    dialog.close();
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  prev.addEventListener('click', () => changeMonth(-1, prev));
  next.addEventListener('click', () => changeMonth(1, next));
  monthSelect.addEventListener('change', () => render(`${yearSelect.value}-${monthSelect.value}`));
  yearSelect.addEventListener('change', () => render(`${yearSelect.value}-${monthSelect.value}`));
  days.addEventListener('click', event => {
    const date = event.target.closest('button')?.dataset.date;
    if (dateButtons.has(date)) pick(date);
  });
  days.addEventListener('keydown', event => {
    const date = event.target.dataset.date;
    if (!date || !Object.hasOwn(moves, event.key)) return;
    event.preventDefault();
    const target = stepDay(date, moves[event.key]);
    if (target < input.min || target > input.max) return;
    if (target.slice(0, 7) === month) focusDay(target, true);
    else render(target.slice(0, 7), target, true);
  });
  document.querySelector('#calendar-close').addEventListener('click', () => dialog.close());
  todayButton.addEventListener('click', () => pick(today));
  trigger.addEventListener('click', () => {
    today = localDate();
    render(input.value.slice(0, 7));
    dialog.showModal();
    focusDay(input.value, true);
  });

  document.querySelector(`label[for="${input.id}"]`).htmlFor = trigger.id;
  input.hidden = true;
  trigger.hidden = false;
  sync();
  return sync;
}
