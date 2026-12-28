import { getCollection } from 'astro:content';

// The legal pages have short addresses. The model files name the one of the license.
const paths = { index: '/docs', license: '/license', privacy: '/privacy' };

export async function getDocs() {
  const pages = await getCollection('docs');
  return pages
    .map(page => ({ ...page, path: paths[page.id] ?? `/docs/${page.id}` }))
    .sort((a, b) => a.data.order - b.data.order);
}
