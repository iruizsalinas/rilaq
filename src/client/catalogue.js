import { reduced } from './device.js';
import { onHomeClick } from './dom.js';
import './flight.js';
import { preloadViewer } from './preload.js';
import { regroup } from './regroup.js';

const filters = document.querySelector('.filters');
const search = document.querySelector('.search');
const input = search.querySelector('input');
const grid = document.querySelector('.guns');
const status = document.querySelector('[role=status]');

// Spaces and hyphens do not count, but a match starts where a word or number does:
// "mp" is not in "mm pistol".
const wordsIn = text =>
  text
    .toLowerCase()
    .normalize('NFD')
    .match(/[a-z]+|\d+/g) ?? [];
const endings = new Map(
  [...grid.children].map(gun => {
    // Both the singular caption and the plural filter match the start of the plural.
    const words = wordsIn(`${gun.id} ${gun.dataset.title} ${gun.dataset.category}s`);
    return [gun, words.map((_, i) => words.slice(i).join(''))];
  }),
);

const pressed = () => filters.querySelector('[aria-pressed=true]');

function update(animate = true) {
  const { type } = pressed().dataset;
  const query = wordsIn(input.value).join('');
  const shown = new Set();
  for (const [gun, texts] of endings) {
    const fits = type === 'all' || type === gun.dataset.category;
    if (fits && texts.some(text => text.startsWith(query))) shown.add(gun);
  }
  const message = () => {
    status.textContent = shown.size ? '' : 'No matches. Try another name or choose All.';
  };
  regroup(grid, shown, message, animate);
}

function slideLine(from, to) {
  const [old, now] = [from, to].map(button => button.firstElementChild.getBoundingClientRect());
  to.firstElementChild.animate(
    { transform: [`translateX(${old.x - now.x}px) scaleX(${old.width / now.width})`, 'none'] },
    { duration: 420, easing: 'cubic-bezier(.3, .75, .15, 1)', pseudoElement: '::after' },
  );
}

filters.addEventListener('click', e => {
  const button = e.target.closest('button');
  const old = pressed();
  if (!button || button === old) return;
  old.setAttribute('aria-pressed', 'false');
  button.setAttribute('aria-pressed', 'true');
  if (!reduced.matches) slideLine(old, button);
  update();
  save();
});
input.addEventListener('input', () => update());
input.addEventListener('change', save);

// Back can rebuild the page instead of bringing the old one back.
// Saving on pagehide is too late: WebKit can then change the entry of the next page.
function save() {
  history.replaceState({ type: pressed().dataset.type, search: input.value }, '');
}
const saved = history.state;
const button = [...filters.children].find(button => button.dataset.type === saved?.type);
if (button) {
  pressed().setAttribute('aria-pressed', 'false');
  button.setAttribute('aria-pressed', 'true');
  input.value = saved.search;
}
// The field also takes text before this script is ready.
if (button || input.value) update(false);
document.documentElement.classList.remove('filtering');

// The page is already here: loading it again would cut off a gun on its way back.
onHomeClick(e => {
  e.preventDefault();
  if (e.detail > 1 || document.querySelector('.flying')) return;
  scrollTo({ top: 0, behavior: reduced.matches ? 'auto' : 'smooth' });
});

// Later rows load once the page is ready, so that no filter shows an empty place.
addEventListener('load', () => {
  for (const image of grid.querySelectorAll('[loading=lazy]')) image.loading = 'eager';
});

preloadViewer();
