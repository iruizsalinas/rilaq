import { getDocs } from '../lib/docs.js';
import { guns } from '../lib/guns.js';
import { modelFile } from '../lib/urls.js';

export async function GET({ site }) {
  const absolute = path => new URL(path, site).href;

  function listItem({ name, title, category, clips, size }) {
    return `- [${title}](${absolute(modelFile(name, 'glb'))}): ${category}, ${clips.length} animations, ${size}`;
  }

  // The headings move down a level, and the links work outside the site.
  function section({ data, path, body }) {
    const text = body
      .trim()
      .replace(/^##/gm, '###')
      .replaceAll('](/', `](${absolute('/')}`);
    return `## ${data.title}\n\nPage: ${absolute(path)}\n\n${text}`;
  }

  const docs = await getDocs();
  return new Response(`# rilaq

> Free animated 3D gun models in GLB with 4K textures, for personal and commercial games. The models themselves may not be shared or sold.

This file holds the list of models and all the docs. The files of a model are at ${absolute('/models/')}<name>/:

- v1.glb: the model with its textures, animations and sockets, as plain glTF 2.0
- v1.json: facts about it, with the names of all its animations and sockets
- v1.jpg: a picture

The facts about all models in one file: ${absolute('/models.json')}

Not every gun has every animation and socket. Read its v1.json before you use a name in code.

## Models

${guns.map(listItem).join('\n')}

${docs.map(section).join('\n\n')}
`);
}
