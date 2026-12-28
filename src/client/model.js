import studio from '../assets/studio.bin?url';
import { isCatalogue, previewFile } from '../lib/urls.js';
import { coarse, compact, reduced } from './device.js';
import { onHomeClick } from './dom.js';
import './flight.js';

const stage = document.querySelector('.stage');
const picture = stage.querySelector('img');
const loadButton = stage.querySelector('.load');
const status = stage.querySelector('[role=status]');
const clipButtons = document.querySelectorAll('[data-clip]');

let viewer;
let session;
let selected;
let failed = false;
let timer;
let back;
let pending;

function watchDownload(share) {
  if (share !== undefined) stage.style.setProperty('--loaded', share);
  clearTimeout(timer);
  timer = setTimeout(fail, 30000);
}

function select(button) {
  selected?.removeAttribute('aria-pressed');
  selected = button;
  selected?.setAttribute('aria-pressed', 'true');
}

function say(text) {
  status.textContent = text;
  status.animate({ opacity: [0, 1] }, 300);
}

function closeViewer() {
  clearTimeout(timer);
  cancelAnimationFrame(pending);
  pending = null;
  session?.abort();
  session = null;
  viewer = null;
  stage.classList.remove('loading', 'live', 'used', 'moving');
  select(null);
}

function fail() {
  failed = true;
  const focused = document.activeElement.matches('canvas, [data-clip]');
  closeViewer();
  say('3D view unavailable. Showing the still image.');
  for (const button of clipButtons) button.disabled = true;
  if (focused) status.focus({ preventScroll: true });
}

async function load() {
  if (session || failed) return;
  session = new AbortController();
  const { signal } = session;
  const focused = document.activeElement === loadButton;
  loadButton.hidden = true;
  stage.style.removeProperty('--loaded');
  stage.classList.add('loading');
  say('Loading 3D view');
  if (focused) status.focus({ preventScroll: true });
  watchDownload();
  try {
    const { createViewer } = await import('./viewer.js');
    if (signal.aborted) return;
    watchDownload();
    viewer = await createViewer(stage, {
      model: previewFile(stage.dataset.name, 'glb'),
      studio,
      compact,
      reduced,
      signal,
      onProgress: watchDownload,
      onPause: () => clearTimeout(timer),
      onEnd: () => {
        if (!pending) select(null);
      },
      onLost: fail,
    });
  } catch {
    if (!signal.aborted) fail();
    return;
  }
  stage.classList.replace('loading', 'live');
  if (document.activeElement === status) viewer.canvas.focus({ preventScroll: true });
  say(coarse.matches ? 'Drag to rotate. Pinch to zoom.' : 'Drag to rotate. Scroll to zoom.');
  addEventListener('scroll', () => stage.classList.add('used'), { once: true, signal });
  if (selected) playInView();
}

// The canvas can already turn while its first draw is pending.
for (const type of ['gotpointercapture', 'keydown', 'wheel']) {
  stage.addEventListener(type, e => {
    if (e.target.matches('canvas') && (e.defaultPrevented || type === 'gotpointercapture')) {
      stage.classList.add('moving', 'used');
    }
  });
}

// A page in the back-forward cache can otherwise hold hundreds of megabytes of textures.
addEventListener('pagehide', event => {
  clearTimeout(back);
  if (!session && (compact || failed)) return;
  closeViewer();
  if (event.persisted) addEventListener('pageshow', load, { once: true });
});

function play() {
  const { clip, far, tall } = selected.dataset;
  stage.classList.add('moving');
  viewer.play(clip, far === 'true', tall === 'true');
}

const isAbove = () => stage.getBoundingClientRect().top < -80;

// A short clip would end before the page is back at the gun. A finger can stop the page on its way.
function playInView() {
  cancelAnimationFrame(pending);
  const latest = performance.now() + 1000;
  (function check() {
    const waits = isAbove() && performance.now() < latest;
    pending = waits ? requestAnimationFrame(check) : null;
    if (!waits) play();
  })();
}

for (const button of clipButtons) {
  button.addEventListener('click', () => {
    if (isAbove()) stage.scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth' });
    select(button);
    if (viewer) playInView();
    else load();
  });
}

// Going back keeps the filter and the place in the catalogue, also after a walk through several guns.
onHomeClick(e => {
  const { currentEntry } = window.navigation ?? {};
  if (!currentEntry) return;
  const before = navigation.entries().slice(0, currentEntry.index);
  const home = before.findLastIndex(entry => isCatalogue(new URL(entry.url).pathname));
  if (home < 0) return;
  e.preventDefault();
  if (e.detail > 1) return;
  // A turned gun swings back first, so that the picture in the catalogue takes over unseen.
  const turned = stage.matches('.live.moving') && !reduced.matches;
  if (turned) viewer.reset();
  clearTimeout(back);
  back = setTimeout(() => history.go(home - currentEntry.index), turned ? 300 : 0);
});

loadButton.addEventListener('click', load);
if (compact) {
  loadButton.hidden = false;
} else {
  // Give the picture a head start, even if its own download stalls.
  timer = setTimeout(load, 30000);
  picture
    .decode()
    .catch(() => {})
    .then(() => {
      if (session || failed) return;
      clearTimeout(timer);
      timer = setTimeout(load, 380);
    });
}
