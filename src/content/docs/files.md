---
title: Files and addresses
label: Files and addresses
description: The addresses of the rilaq models, pictures, data files and previews, and which of them stay the same.
group: Start
order: 2
---

Each gun has a short name, the same one as in the address of its page. The page `/models/ak-47` belongs to the gun `ak-47`.

## Model files

These are the files to use. Replace `ak-47` with the name of any gun.

| Address | What it is |
| --- | --- |
| `/models/ak-47/v1.glb` | The full model, the same file as the Download button |
| `/models/ak-47/v1.jpg` | A picture of the gun |
| `/models/ak-47/v1.json` | Facts about the model |

`v1` is the version. **A published version never changes.** If a gun is improved, the new files get the next number, such as `v2`, and your project does not break.

The addresses work from any site or program, for example `https://rilaq.com/models/ak-47/v1.glb`. For a finished game, put a copy in your project, so it also runs offline.

### The JSON file

Useful for scripts and tools. Shortened, it looks like this:

```json
{
  "name": "ak-47",
  "title": "AK-47 Assault Rifle",
  "category": "rifle",
  "version": 1,
  "license": "rilaq license 1.0",
  "bytes": 24638964,
  "triangles": 79176,
  "texture_px": 4096,
  "animations": { "fire": 0.2, "reload": 2.2 },
  "sockets": ["socket_grip", "socket_muzzle"]
}
```

| Field | Meaning |
| --- | --- |
| `name`, `title`, `category` | Short name, full name, and `rifle`, `pistol`, `smg` or `shotgun` |
| `version` | The version number |
| `license` | The [license](/license) of the model |
| `bytes` | Size of the GLB in bytes |
| `triangles` | Number of triangles |
| `texture_px` | Longest side of the largest texture, in pixels |
| `animations` | Every animation with its length in seconds |
| `sockets` | Every socket of this gun |

### The list of all models

`/models.json` is a list with the same facts for every gun, always for the latest version:

```json
[
  { "name": "ak-47", "title": "AK-47 Assault Rifle", "category": "rifle", "version": 1 }
]
```

With the name and the version you have the address of each file: `/models/ak-47/v1.glb`.

## Preview files

The 3D view and the pictures on this site use lighter copies. We made them for our own pages, but they are open to everyone, so here is how they work in case you have a use for them:

| Address | What it is |
| --- | --- |
| `/previews/ak-47/v1.glb` | A smaller copy for the 3D view |
| `/previews/ak-47/v1.jpg` | The picture in the catalog, on the gray of this site |

**Previews are not stable.** Unlike the model files, they can change, move or disappear at any time without notice, even when the version number stays the same. Don't build anything on their addresses.

A preview has the same shape, parts and animations in a smaller file, but its textures lose a little detail, `idle` is a single pose and the file is compressed. Most engines, Godot and Unity included, can't open it as it is. In three.js, add the decoder:

```js
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
```

For a game, always take the file from `/models`.
