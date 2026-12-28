import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const changelog = defineCollection({
  loader: glob({ base: './src/content/changelog', pattern: '*.md' }),
  schema: z.object({
    date: z.coerce.date(),
    title: z.string(),
    guns: z.array(z.string()).default([]),
  }),
});

const docs = defineCollection({
  loader: glob({ base: './src/content/docs', pattern: '*.md' }),
  schema: z.object({
    title: z.string(),
    label: z.string(),
    description: z.string(),
    group: z.string(),
    order: z.number(),
  }),
});

export const collections = { changelog, docs };
