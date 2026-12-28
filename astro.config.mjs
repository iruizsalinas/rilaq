import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://rilaq.com',
  build: { assets: 'assets' },
  // Scoped styles weigh as much as written.
  scopedStyleStrategy: 'where',
  devToolbar: { enabled: false },
  markdown: { shikiConfig: { theme: 'github-light-high-contrast' } },
  vite: {
    build: {
      // Keep min-width and max-width queries for older phones.
      cssTarget: 'safari15',
    },
  },
});
