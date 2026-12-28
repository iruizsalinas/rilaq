import { reduced } from './device.js';
import { centerOf, isOnScreen } from './dom.js';

const running = new Map();

// Shows other cards of a grid: those that stay glide to their new place, the others fade.
// A new choice starts from what is on screen. `update` makes the other changes to the page.
export function regroup(grid, shown, update, animate) {
  const cards = [...grid.children];
  const before = new Map();
  for (const card of cards) {
    const box = card.getBoundingClientRect();
    if (isOnScreen(box)) before.set(card, snapshot(card, box));
  }
  for (const card of cards) {
    settle(card);
    card.hidden = !shown.has(card);
  }
  // Between the two measurements, so that a change in height does not push the cards that leave.
  update();
  if (!animate || reduced.matches) return;

  const origin = grid.getBoundingClientRect();
  const after = [...shown].map(card => [card, card.getBoundingClientRect()]);
  const leaving = [...before.keys()].filter(card => !shown.has(card));
  const pause = leaving.length ? 90 : 0;
  let entered = 0;
  for (const [card, box] of after) {
    if (before.has(card)) glide(card, before.get(card), box);
    else if (isOnScreen(box)) enter(card, pause + Math.min(entered++, 14) * 14);
  }
  for (const card of leaving) leave(card, before.get(card), origin);
}

function snapshot(card, box) {
  const { offsetWidth: width, offsetHeight: height } = card;
  return { box, width, height, opacity: getComputedStyle(card).opacity };
}

function settle(card) {
  running.get(card)?.cancel();
  running.delete(card);
  card.classList.remove('moving');
  card.style.cssText = '';
  card.inert = false;
}

function animate(card, keyframes, timing) {
  const animation = card.animate(keyframes, timing);
  running.set(card, animation);
  card.classList.add('moving');
  animation.addEventListener('finish', () => card.classList.remove('moving'));
  return animation;
}

function glide(card, old, box) {
  const from = centerOf(old.box);
  const to = centerOf(box);
  const x = from.x - to.x;
  const y = from.y - to.y;
  const scale = old.box.width / box.width;
  if (Math.abs(x) + Math.abs(y) < 0.5 && scale > 0.999 && old.opacity === '1') return;
  animate(
    card,
    {
      transform: [`translate(${x}px, ${y}px) scale(${scale})`, 'none'],
      opacity: [old.opacity, 1],
    },
    { duration: 520, easing: 'cubic-bezier(.3, .75, .15, 1)' },
  );
}

function enter(card, delay) {
  animate(
    card,
    {
      transform: ['translateY(18px) scale(.93)', 'none'],
      opacity: [0, 1],
    },
    { duration: 420, delay, easing: 'cubic-bezier(.2, .7, .2, 1)', fill: 'backwards' },
  );
}

function leave(card, { box, width, height, opacity }, origin) {
  const { x, y } = centerOf(box);
  card.hidden = false;
  card.inert = true;
  Object.assign(card.style, {
    position: 'absolute',
    width: `${width}px`,
    left: `${x - width / 2 - origin.x}px`,
    top: `${y - height / 2 - origin.y}px`,
  });
  const animation = animate(
    card,
    {
      transform: [`scale(${box.width / width})`, 'scale(.93)'],
      opacity: [opacity, 0],
    },
    { duration: 170, easing: 'ease-out', fill: 'forwards' },
  );
  animation.addEventListener('finish', () => {
    card.hidden = true;
    settle(card);
  });
}
