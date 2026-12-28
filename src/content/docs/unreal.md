---
title: Unreal Engine guide
label: Unreal Engine
description: Import a rilaq gun model into Unreal Engine 5 as a Skeletal Mesh with animations and sockets.
group: Engines
order: 6
---

**We have not tested the models in Unreal yet.** These steps follow [Epic's guide](https://dev.epicgames.com/documentation/en-us/unreal-engine/importing-gltf-files-into-unreal-engine), so check the result before you build on it. No plugin is needed.

1. Drag the GLB into the **Content Browser**.
2. In Unreal 5.8 or newer, set **Combine Skeletal Meshes** to **Combine All That Use Same Skeleton**. Otherwise the gun and its magazine become two meshes.
3. Leave **Recompute Normals** and **Recompute Tangents** off, and click **Import**.

You should get one Skeletal Mesh and an Animation Sequence for each animation. If the muzzle does not point along +X, the forward direction in Unreal, turn the mesh inside your Blueprint.

## Sockets

They arrive as bones. Unreal accepts a bone name wherever it asks for a socket, so attach directly to `socket_muzzle`.

## Show the number of rounds

In the Animation Blueprint, use a **Sequence Evaluator** with `ammo_count` and set its time to rounds / 120. If the number is wrong, import again with a bone sample rate of 120.
