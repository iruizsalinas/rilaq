---
title: Web guide
label: Web pages
description: Show a rilaq gun model in the browser with model-viewer, three.js or Babylon.js.
group: Engines
order: 8
---

You don't have to download anything: a page can load a model straight from its address. Save one of these examples as `index.html` and open it.

## model-viewer

The simplest way. Visitors can turn and zoom the gun.

```html
<!doctype html>
<script type="module" src="https://cdn.jsdelivr.net/npm/@google/model-viewer@4/dist/model-viewer.min.js"></script>

<model-viewer src="https://rilaq.com/models/ak-47/v1.glb" alt="AK-47" camera-controls
  camera-orbit="90deg 80deg auto" autoplay animation-name="reload"
  style="width: 100%; height: 90vh"></model-viewer>
```

## three.js

```html
<!doctype html>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>body { margin: 0 }</style>
<script type="importmap">
  { "imports": {
    "three": "https://cdn.jsdelivr.net/npm/three@0.188/build/three.module.js",
    "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.188/examples/jsm/"
  } }
</script>
<script type="module">
  import * as THREE from 'three';
  import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
  import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  document.body.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('white');
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment()).texture;

  const camera = new THREE.PerspectiveCamera(35, 1, .01, 10);
  camera.position.set(1.6, .2, .15);
  camera.lookAt(0, .05, .15);

  function resize() {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.zoom = Math.min(1, camera.aspect);
    camera.updateProjectionMatrix();
  }
  resize();
  addEventListener('resize', resize);

  const gun = await new GLTFLoader().loadAsync('https://rilaq.com/models/ak-47/v1.glb');
  scene.add(gun.scene);

  const mixer = new THREE.AnimationMixer(gun.scene);
  mixer.clipAction(THREE.AnimationClip.findByName(gun.animations, 'reload')).play();

  const timer = new THREE.Timer();
  renderer.setAnimationLoop(time => {
    timer.update(time);
    mixer.update(timer.getDelta());
    renderer.render(scene, camera);
  });
</script>
```

Metal needs something to reflect. Without `scene.environment` it looks black.

A socket is an ordinary object, so you can add things to it, for example a muzzle flash:

```js
gun.scene.getObjectByName('socket_muzzle').add(flash);
```

## Babylon.js

```html
<!doctype html>
<style>html, body, canvas { width: 100%; height: 100%; margin: 0; display: block }</style>
<canvas></canvas>
<script src="https://cdn.babylonjs.com/babylon.js"></script>
<script src="https://cdn.babylonjs.com/loaders/babylonjs.loaders.min.js"></script>
<script type="module">
  const engine = new BABYLON.Engine(document.querySelector('canvas'), true);
  const scene = new BABYLON.Scene(engine);

  await BABYLON.AppendSceneAsync('https://rilaq.com/models/ak-47/v1.glb', scene, {
    pluginOptions: { gltf: { animationStartMode: BABYLON.GLTFLoaderAnimationStartMode.NONE } },
  });
  scene.getAnimationGroupByName('reload').play(true);

  scene.createDefaultCamera(true, true, true);
  scene.activeCamera.alpha -= Math.PI / 2;
  scene.createDefaultEnvironment();
  engine.runRenderLoop(() => scene.render());
</script>
```

## Smaller files

The full models are 15.9 to 25.9 MB. For a public page, make a copy with smaller textures and put it on your own site. With [Node.js](https://nodejs.org) installed:

```sh
npx @gltf-transform/cli resize ak-47.glb small.glb --width 1024 --height 1024
```

The AK-47 goes from 24.6 to 5.5 MB and keeps all animations and sockets.
