import { facts } from '../lib/guns.js';

export const GET = () => new Response(`${JSON.stringify(facts, null, 2)}\n`);
