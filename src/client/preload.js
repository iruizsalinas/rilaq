import studioLight from '../assets/studio.bin?url';
import { previewFile } from '../lib/urls.js';
import { compact } from './device.js';

const REST_MS = 140;
const requested = new Set();

export const nameOf = link => new URL(link.href).pathname.split('/')[2];

function prefetch(href) {
  if (compact || requested.has(href)) return;
  requested.add(href);
  document.head.append(Object.assign(document.createElement('link'), { rel: 'prefetch', as: 'fetch', href }));
}

export function preloadModel(link) {
  prefetch(previewFile(nameOf(link), 'glb'));
}

// The model follows when the pointer rests: a sweep over the page must not load every gun.
let rest;
function cancelRest() {
  clearTimeout(rest);
}
addEventListener('pointerout', cancelRest);
addEventListener('pagehide', cancelRest);
addEventListener(
  'pointerover',
  e => {
    cancelRest();
    const link = e.target.closest('.gun, [rel=prev], [rel=next]');
    if (link) rest = setTimeout(preloadModel, REST_MS, link);
  },
  { passive: true },
);

// What every 3D view needs, once the page has nothing else to do.
export function preloadViewer() {
  if (compact) return;
  const idle = window.requestIdleCallback ?? setTimeout;
  addEventListener('load', () =>
    idle(() => {
      prefetch(studioLight);
      // The model page handles failures if the viewer is still unavailable there.
      import('./viewer.js').catch(() => {});
    }),
  );
}
