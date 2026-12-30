import { readFileSync } from 'node:fs';
import views from '../data/views.json';
import { modelFile } from './urls.js';

export const categories = { rifle: 'Rifles', pistol: 'Pistols', smg: 'SMGs', shotgun: 'Shotguns' };

// These open the catalogue, the others follow by name.
const first = ['ak-47', 'mp5', 'p90', 'spas-12', 'r4-c', 'famas', 'm9', 'vector'];

// What the files of the models do not hold. `light` sets the brightness of the 3D view.
const extras = {
  acr: {
    note: 'Not made, licensed or endorsed by the maker of the real rifle or any rights holder.',
  },
  'c1-smg': { short: 'C1', light: 0.92 },
  'desert-eagle': {
    note: 'Not made, licensed or endorsed by the maker of the real pistol or any rights holder.',
  },
  mk23: { short: 'Mk 23' },
  'model-29': { light: 0.86 },
  p90: { light: 0.89, note: 'Version with a long top rail instead of the built-in sight.' },
  'ppsh-41': { light: 0.92 },
};

const rank = ({ name }) => (first.includes(name) ? first.indexOf(name) : first.length);

// The v1.json of every gun, unchanged.
export const facts = Object.keys(views).map(name =>
  JSON.parse(readFileSync(`public${modelFile(name, 'json')}`)),
);

export const guns = facts
  .map(gun => ({
    ...gun,
    view: views[gun.name],
    short: gun.title.slice(0, gun.name.length),
    clips: Object.keys(gun.animations),
    size: megabytes(gun.bytes),
    ...extras[gun.name],
  }))
  .sort((a, b) => rank(a) - rank(b));

export function megabytes(bytes) {
  return `${(bytes / 1e6).toFixed(1)} MB`;
}

// The guns of the same type that are closest in length.
export function similar(gun) {
  const distance = other => Math.abs(Math.log(other.view.length_m / gun.view.length_m));
  return guns
    .filter(other => other !== gun && other.category === gun.category)
    .sort((a, b) => distance(a) - distance(b))
    .slice(0, 5);
}
