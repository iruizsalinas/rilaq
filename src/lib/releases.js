import { getCollection } from 'astro:content';
import { guns } from './guns.js';

const byName = new Map(guns.map(gun => [gun.name, gun]));

export async function getReleases() {
  const entries = await getCollection('changelog');
  return entries
    .map(entry => ({ ...entry, guns: entry.data.guns.map(name => find(name, entry.id)) }))
    .sort((a, b) => b.data.date - a.data.date);
}

function find(name, release) {
  const gun = byName.get(name);
  if (!gun) throw new Error(`Unknown gun in ${release}: ${name}`);
  return gun;
}
