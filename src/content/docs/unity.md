---
title: Unity guide
label: Unity
description: Import a rilaq gun model into Unity with glTFast, play its animations and use its sockets.
group: Engines
order: 5
---

Tested with Unity 6.3 and glTFast 6.15, Unity's own free package for GLB files.

1. Open **Window > Package Manager**, press **+**, choose **Add package by name** and enter `com.unity.cloud.gltfast`.
2. Copy the GLB into your **Assets** folder.
3. Drag it into your scene. The muzzle points forward, along +Z.

## Play an animation

Create an **Animator Controller**, drag the clips you need from the GLB into it, and set it as the controller of the gun's **Animator**. Then play a clip by its name:

```csharp
GetComponent<Animator>().Play("reload");
```

If the gun has no Animator, select the GLB, set **Animation** to **Mecanim** and click **Apply**.

Every clip repeats at first. To play one only once, duplicate it with **Ctrl+D**, turn off **Loop Time** on the copy, and use the copy.

## Show the number of rounds

Put this script on the gun and set **Ammo Count** to the clip `ammo_count`. It also works while other animations play.

```csharp
using UnityEngine;

public class Rounds : MonoBehaviour
{
    public AnimationClip ammoCount;
    public int rounds = 30;

    void LateUpdate() => ammoCount.SampleAnimation(gameObject, rounds / 120f);
}
```

## Sockets

Every socket is a normal object inside the gun. Find `socket_muzzle` in the **Hierarchy** and drag your object onto it.

## Load from an address

To load a gun while the game runs, add the component **GltfAsset** to an empty object and set its **Url** to `https://rilaq.com/models/ak-47/v1.glb`.
