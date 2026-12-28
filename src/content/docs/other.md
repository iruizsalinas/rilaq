---
title: Other engines
label: Other engines
description: Load a rilaq gun model in Bevy or any other engine that reads glTF 2.0.
group: Engines
order: 9
---

Any engine that reads **glTF 2.0** with skinned meshes and animations can load the models. They use no extensions.

## Bevy

Put the GLB into your `assets` folder and load its first scene, `ak-47.glb#Scene0`. The animations are in `named_animations` of the `Gltf` asset. Bevy's [animated mesh example](https://bevy.org/examples/animation/animated-mesh/) shows the code for the current version. We have not tested the models in Bevy yet.

## Engines without glTF

Open the model in [Blender](/docs/blender) and export it in a format your engine reads, such as FBX. Check the size, direction and animations afterwards.
