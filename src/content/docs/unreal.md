---
title: Unreal Engine guide
label: Unreal Engine
description: Import a rilaq gun model into Unreal Engine 5 as a Skeletal Mesh with animations and sockets.
group: Engines
order: 6
---

Tested with Unreal 5.8 and 5.9. No plugin is needed.

1. Drag the GLB into the **Content Browser**.
2. Change these settings in the import window:
   - **Offset Rotation**: **Z** to **-90**. The muzzle then points along +X, the forward direction in Unreal. Without it, the muzzle points along +Y.
   - **Combine Skeletal Meshes**: **Combine All That Use Same Skeleton**. Otherwise the gun and its magazine become two meshes.
   - **Custom Bone Animation Sample Rate**: **120**. At the default of 0, parts move wrongly and the magazine shows the wrong number of rounds.
   - **Detect Normal Map Texture**: off. Otherwise dark metal turns light grey on some guns.
3. Click **Import**.

You get one Skeletal Mesh and an Animation Sequence for each animation. Their names start with the file name: `reload` from `ak-47.glb` becomes `ak-47reload`.

## Play an animation

In your Blueprint, call **Play Animation** on the gun's Skeletal Mesh component and choose a clip, such as `ak-47reload`. Turn on **Looping** for clips that repeat, such as `ak-47fire_auto`.

In C++:

```cpp
Gun->PlayAnimation(ReloadClip, false);
```

This replaces the gun's Animation Blueprint. If you use one, for example to show the number of rounds, play the clip inside it instead.

## Sockets

They arrive as bones. Unreal accepts a bone name wherever it asks for a socket, so attach directly to `socket_muzzle`. The barrel points along the socket's +Y axis: if your object points along +X, set its relative rotation to 90 degrees around Z.

## Show the number of rounds

In the Animation Blueprint, use a **Sequence Evaluator** with `ammo_count` and set its **Explicit Time** to rounds / 120.

To keep the number during other animations, add a **Layered blend per bone** node. Connect the other animation to **Base Pose** and the evaluator to **Blend Poses 0**, and list every `ammo_` bone and `follower` in its **Branch Filters**.
