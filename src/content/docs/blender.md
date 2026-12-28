---
title: Blender guide
label: Blender
description: Open a rilaq gun model in Blender with the right animation speed.
group: Engines
order: 7
---

Tested with Blender 5.2. Nothing to install.

1. Set **Output > Frame Rate** to **Custom** and **120**, so that every key of the animations falls on a whole frame.
2. Choose **File > Import > glTF 2.0** and open the GLB.

Blender may add an object called `Icosphere`. It only draws the bones and is not part of the gun.

## Animations

Each animation is an action. Select the armature, open the **Action Editor** and pick one. In `ammo_count`, frame 10 stands for ten rounds.

## Sockets

They are bones. To attach an object, give it a **Child Of** constraint with the armature as target and the socket as bone.
