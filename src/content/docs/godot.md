---
title: Godot guide
label: Godot
description: Import a rilaq gun model into Godot 4, play its animations and use its sockets.
group: Engines
order: 4
---

Tested with Godot 4.8. Nothing to install.

1. Copy the GLB into your project folder.
2. Select it in the **FileSystem** dock. In the **Import** dock, set **Animation > FPS** to **120** and click **Reimport**. At the default of 30, the magazine shows the wrong number of rounds.
3. Drag the file into your scene.

On shotguns, Godot may show the error `Animation name "reload" already exists in library`. You can ignore it: every animation is there.

The muzzle points along +Z, but Godot cameras look along -Z. For a first-person gun, turn it 180 degrees around Y.

## Play an animation

Put this script on the gun:

```gdscript
extends Node3D

@onready var player: AnimationPlayer = $AnimationPlayer

func _ready():
	player.play("reload")
```

To repeat an animation such as `fire_auto`, set its loop mode before you play it:

```gdscript
player.get_animation("fire_auto").loop_mode = Animation.LOOP_LINEAR
player.play("fire_auto")
```

On shotguns, Godot already repeats `reload_loop` because of its name.

## Show the number of rounds

```gdscript
func show_rounds(count: int):
	player.play("ammo_count")
	player.seek(count / 120.0, true)
	player.pause()
```

To keep the number during other animations, use an `AnimationTree` with a `Blend2` node, filtered to the `ammo_` bones and `follower`.

## Sockets

Right-click the gun in the scene and turn on **Editable Children**. Add a `BoneAttachment3D` under its `Skeleton3D`, set **Bone Name** to a socket such as `socket_muzzle`, and put your object inside.
