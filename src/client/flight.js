import { gunPage } from '../lib/urls.js';
import { reduced } from './device.js';
import { centerOf, isOnScreen, isPlainClick } from './dom.js';
import { nameOf, preloadModel } from './preload.js';

// A clicked gun flies to its place before its page opens, and flies back on return.
// The preview can download during the flight, but the next page waits until it ends.
const easing = 'cubic-bezier(.3, .7, .15, 1)';
const stage = document.querySelector('main .stage');
const landing = document.querySelector('.landing .picture');

let animations = [];
let faded = [];
let restore;

// Storage can be blocked or full. Only the animation on the next page needs it.
function save(key, value) {
  try {
    sessionStorage.setItem(key, value);
  } catch {}
}

// The place of the picture on the page of its gun.
function placeOf(image) {
  const { style } = image.parentElement;
  landing.style.setProperty('--ratio', style.getPropertyValue('--ratio'));
  return landing.getBoundingClientRect();
}

// The transform that shows a picture of the catalogue in another place.
function moveTo(box, image) {
  const frame = image.parentElement.getBoundingClientRect();
  const from = centerOf(frame);
  const to = centerOf(box);
  return `translate(${to.x - from.x}px, ${to.y - from.y}px) scale(${box.width / frame.width})`;
}

function surroundings(gun) {
  const others = document.querySelectorAll(`
    header .side, .tools, .top:not(.landing), .similar h2, article > :not(.models), .line, time, .gun
  `);
  return [...others, gun.querySelector('.caption')].filter(
    element => element !== gun && isOnScreen(element.getBoundingClientRect()),
  );
}

const block = e => e.preventDefault();

function lockScroll() {
  // Also ends a glide that is under way.
  scrollTo({ top: scrollY, behavior: 'instant' });
  for (const type of ['wheel', 'touchmove']) addEventListener(type, block, { passive: false });
}

function unlockScroll() {
  for (const type of ['wheel', 'touchmove']) removeEventListener(type, block);
}

async function depart(gun) {
  preloadModel(gun);
  lockScroll();

  // A gun that is on the move takes off from where it is seen.
  const image = gun.querySelector('img');
  const seen = image.getBoundingClientRect();
  for (const animation of gun.getAnimations()) animation.finish();
  for (const element of [image, image.parentElement]) {
    for (const animation of element.getAnimations()) animation.cancel();
  }

  gun.classList.add('flying');
  const flight = image.parentElement.animate(
    { transform: [moveTo(seen, image), moveTo(placeOf(image), image)] },
    { duration: 460, easing, fill: 'forwards' },
  );
  faded = surroundings(gun);
  for (const element of faded) element.inert = true;
  animations = [
    flight,
    ...faded.map(element => element.animate({ opacity: 0 }, { duration: 180, easing, fill: 'forwards' })),
  ];

  await flight.finished.catch(() => {});
  if (animations[0] !== flight) return;
  // A visitor can stop the next page from loading, and not every browser tells.
  restore = setTimeout(reset, 5000);
  save('landed', nameOf(gun));
  location.href = gun.href;
}

function reset() {
  clearTimeout(restore);
  for (const animation of animations) animation.cancel();
  for (const element of faded) element.inert = false;
  animations = [];
  faded = [];
  document.querySelector('.flying')?.classList.remove('flying');
  unlockScroll();
}

function arrive(gun, shift) {
  const image = gun.querySelector('img');
  const from = placeOf(image);
  from.y += shift;
  gun.classList.add('flying');
  for (const element of surroundings(gun)) {
    element.animate({ opacity: [0, 1] }, { duration: 300, delay: 60, fill: 'backwards' });
  }
  const flight = image.parentElement.animate(
    { transform: [moveTo(from, image), 'none'] },
    { duration: 480, easing },
  );
  flight.onfinish = () => gun.classList.remove('flying');
}

// A gun page leaves its name for the page before, unless it is scrolled away from the gun.
// It cannot wait until it is left: the other page may be back on screen by then.
function remember() {
  if (!stage) return save('home', '');
  const header = document.querySelector('header');
  save('home', scrollY < stage.offsetHeight / 2 ? stage.dataset.name : '');
  save('shift', stage.getBoundingClientRect().y - header.getBoundingClientRect().height);
}

addEventListener('click', e => {
  if (!isPlainClick(e)) return;
  const gun = e.target.closest('.gun');
  if (!gun) {
    // Another link wins over a gun that is still on its way.
    if (animations.length && e.target.closest('a[href]')) reset();
    return;
  }
  if (reduced.matches) return;
  // On a slow connection the caption can be ready long before the picture.
  if (!animations.length && !gun.querySelector('img').naturalWidth) return;
  e.preventDefault();
  if (!animations.length) depart(gun);
});

window.navigation?.addEventListener('navigateerror', reset);
addEventListener('scrollend', remember);
addEventListener('pageshow', e => {
  if (!e.persisted) return;
  reset();
  let home, shift;
  try {
    ({ home, shift } = sessionStorage);
  } catch {
    return;
  }
  remember();
  const gun = home && document.querySelector(`main .gun[href="${gunPage(home)}"]`);
  if (!gun || gun.hidden) return;
  const visible = () => isOnScreen(gun.getBoundingClientRect());
  if (!stage && !visible()) gun.scrollIntoView({ block: 'center' });
  if (visible() && !reduced.matches) arrive(gun, Number(shift) || 0);
});
remember();
