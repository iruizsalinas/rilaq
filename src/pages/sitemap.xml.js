import { getDocs } from '../lib/docs.js';
import { guns } from '../lib/guns.js';
import { gunPage } from '../lib/urls.js';

export async function GET({ site }) {
  const docs = await getDocs();
  const paths = ['/', '/changelog', ...docs.map(page => page.path), ...guns.map(gun => gunPage(gun.name))];
  const urls = paths.map(path => `  <url><loc>${new URL(path, site)}</loc></url>`);
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`);
}
