---
title: Using the models
label: Overview
description: What is inside a rilaq gun model and how to load it into a game engine, Blender or a web page.
group: Start
order: 1
---

Every gun is one GLB file with its textures, moving parts and animations inside. It is plain glTF 2.0 without extensions, so anything that reads glTF can open it. The models are free to use under the [rilaq license](/license).

| Where | Setup |
| --- | --- |
| [Godot](/docs/godot) | Built in |
| [Unity](/docs/unity) | Needs the free glTFast package |
| [Unreal Engine](/docs/unreal) | Built in |
| [Blender](/docs/blender) | Built in |
| [Web pages](/docs/web) | three.js, Babylon.js or model-viewer |
| [Other engines](/docs/other) | Bevy and anything else with glTF |

## From the command line

With [Node.js](https://nodejs.org) 22 or later you can also find and download models from a terminal:

```sh
npx rilaq list
npx rilaq download ak-47
```

Or with [Python](https://www.python.org) 3.10 or later:

```sh
pip install rilaq
rilaq list
rilaq download ak-47
```

See all options on [npm](https://www.npmjs.com/package/rilaq) or [PyPI](https://pypi.org/project/rilaq/).

## For AI agents

Give your agent [rilaq.com/llms.txt](/llms.txt). It is one text file with the list of models and all of these docs.

## What is inside

- **The gun in real size.** One unit is one meter, and the origin is at the grip.
- **Moving parts.** The trigger, bolt or slide, magazine and other parts each have their own bone.
- **Animations.** Firing, reloading, safety and more. [See how they work](/docs/animations).
- **Sockets.** Named points for the hands, muzzle flash, ejected cases and accessories.
- **Textures up to 4096 x 4096.** Base color, normal, and one map for occlusion, roughness and metal.

There are no arms, sounds, collision shapes or lower levels of detail in the file.

## Which way it points

The muzzle points along **+Z** and up is **+Y**, also after importing into Godot, Unity and three.js. In Blender, the muzzle points along **-Y** and up is **+Z**.

## Good to know

- **Keep the normals and tangents from the file.** If an importer offers to calculate new ones, leave that off.
- **4K textures need a lot of graphics memory**, about 90 MB each before compression. For guns that are small on screen, or for phones, limit them to 1024 or 2048 in your engine.
- **Clear magazines** (AUG A3, G36C and P90) use a transparent material.
