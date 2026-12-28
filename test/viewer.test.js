import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { sample, skinMatrices } from '../src/client/gl/animation.js';
import { createCamera } from '../src/client/gl/camera.js';
import { compose, interpolate, inverseMesh, multiply } from '../src/client/gl/math.js';
import { readGun } from '../src/client/gun-loader.js';
import { createOrbit } from '../src/client/orbit.js';
import { createPlayer } from '../src/client/player.js';

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} differs from ${expected}`);
}

test('a child translates along the rotated, scaled axes of its parent', () => {
  const parent = new Float64Array(16);
  const child = new Float64Array(16);
  const q = Math.SQRT1_2;
  compose(parent, [2, 0, 0], [0, 0, q, q], [2, 3, 1]);
  compose(child, [2, 1, 0], [0, 0, 0, 1], [1, 1, 1]);
  multiply(child, parent, child);
  close(child[12], -1);
  close(child[13], 4);
  close(child[15], 1);
  const inverse = new Float64Array(16);
  inverseMesh(inverse, parent);
  multiply(child, inverse, child);
  close(child[12], 2);
  close(child[13], 1);
});

test('spherical interpolation takes the short arc across opposite quaternion signs', () => {
  const q = new Float64Array(4);
  const start = [0, 0, 0, 1];
  interpolate(q, start, [0, 0, -Math.SQRT1_2, -Math.SQRT1_2], 0.5);
  close(q[2], Math.sin(Math.PI / 8));
  close(q[3], Math.cos(Math.PI / 8));
  interpolate(q, start, [0, 0, 0, -1], 0.5);
  close(q[3], 1);
});

test('the picture stays centered when the canvas is wider and has an offset', () => {
  const camera = createCamera({
    camera: [2, 0, 0],
    center: [0, 0, 0],
    turn: 0,
    fov_x: 90,
    middle: [0.5, 0.5],
  });
  camera.frame({ x: 0, y: 0, width: 800, height: 400 }, { x: 150, y: 50, width: 400, height: 200 });
  camera.update();
  close(camera.projection[0], 0.5);
  close(camera.projection[5], 1);
  close(camera.projection[8], 0.125);
  close(camera.projection[9], -0.25);
});

test('zooming down the C1 barrel keeps its centerline in the frame', async () => {
  const views = JSON.parse(await readFile(new URL('../src/data/views.json', import.meta.url)));
  const view = views['c1-smg'];
  const camera = createCamera(view);
  const box = { x: 0, y: 0, width: 900, height: 640 };
  camera.frame(box, box);
  camera.orbit.yaw += 1;
  camera.orbit.pitch = -1.45;
  camera.orbit.zoom = 3.5;
  camera.update();
  const mv = new Float64Array(16);
  multiply(mv, camera.view, camera.model);
  const [, y, z] = view.center;
  const at = i => mv[i + 4] * y + mv[i + 8] * z + mv[i + 12];
  assert.ok(Math.abs(at(0) * camera.projection[0]) < -at(2));
  assert.ok(Math.abs(at(1) * camera.projection[5]) < -at(2));
});

test('STEP changes on the key and LINEAR clamps to the first and last keys', () => {
  const track = {
    times: new Float32Array([1, 3, 4]),
    values: new Float32Array([1, 0, 0, 5, 0, 0, 12, 0, 0]),
    target: new Float64Array(3),
  };
  function at(time) {
    sample([track], time);
    return track.target[0];
  }
  assert.deepEqual([0, 2, 3.5, 8].map(at), [1, 3, 8.5, 12]);
  track.step = true;
  assert.deepEqual([2.99, 3, 4, 0].map(at), [1, 5, 12, 1]);
});

test('automatic fire repeats for one second, releases and comes to rest', () => {
  const target = new Float64Array(3);
  const rotation = new Float64Array([0, 0, 0, 1]);
  const nodes = [{ translation: target, rotation, scale: new Float64Array([1, 1, 1]) }];
  function clip(name, duration, distance) {
    const times = new Float32Array([0, duration]);
    const values = new Float32Array([0, 0, 0, distance, 0, 0]);
    const track = { name: 'part.translation', target, times, values };
    return { name, duration, tracks: [track] };
  }
  const animations = [clip('idle', 0, 0), clip('fire_auto', 0.25, 1), clip('trigger_release', 1, 2)];
  let ends = 0;
  const player = createPlayer({ nodes, animations }, () => ends++);
  player.play('fire_auto');
  player.update(0.875);
  close(target[0], 0.5);
  player.update(0.125);
  close(target[0], 0);
  // The release plays at a quarter of its speed.
  player.update(4);
  close(target[0], 2);
  assert.equal(ends, 1);
  assert.equal(player.update(1), false);
});

test('a frame spanning the end of a turn only advances the clip by the time left', () => {
  const target = new Float64Array(3);
  const rotation = new Float64Array([0, 0, 0, 1]);
  const node = { translation: target, rotation, scale: new Float64Array([1, 1, 1]) };
  const track = { target, times: [0, 0.5], values: new Float32Array([0, 0, 0, 1, 0, 0]) };
  const animations = [
    { name: 'idle', duration: 0, tracks: [] },
    { name: 'charge', duration: 0.5, tracks: [track] },
  ];
  const player = createPlayer({ nodes: [node], animations }, () => {});
  player.play('charge', 0.8);
  player.update(0.1);
  assert.equal(player.update(0.75), true);
  close(target[0], 0.1);
  player.play('charge', 0.8);
  player.update(0.5);
  player.update(0.1, false);
  close(target[0], 0.2);
});

const preview = new URL('../public/previews/p90/v1.glb', import.meta.url);

test('pressing Fire twice lets the magazine finish sliding into place', async () => {
  const gun = readGun((await readFile(preview)).buffer);
  const magazine = gun.nodes.find(node => node.name === 'magazine');
  const player = createPlayer(gun, () => {});
  const seated = magazine.translation.slice();
  player.play('magazine_out');
  while (player.update(0.1));
  player.play('fire');
  player.update(0.3);
  const halfway = magazine.translation.slice();
  assert.notDeepEqual(halfway, seated);
  player.play('fire');
  player.update(0);
  assert.deepEqual(magazine.translation, halfway);
  player.update(0.4);
  assert.deepEqual(magazine.translation, seated);
});

test('restarting the round count during a glide seats the magazine', async () => {
  const gun = readGun((await readFile(preview)).buffer);
  const magazine = gun.nodes.find(node => node.name === 'magazine');
  const rest = magazine.translation.slice();
  const player = createPlayer(gun, () => {});
  player.play('magazine_in');
  for (let i = 0; i < 5; i++) player.update(0.175);
  player.play('ammo_count');
  player.update(0.09);
  player.play('ammo_count');
  player.update(1);
  assert.deepEqual(magazine.translation, rest);
});

function controls() {
  const canvas = Object.assign(new EventTarget(), {
    clientWidth: 1000,
    setAttribute() {},
    setPointerCapture() {},
    releasePointerCapture() {},
  });
  const view = { yaw: 0, pitch: 0, zoom: 1, room: 0 };
  const reduced = { matches: false };
  let wakes = 0;
  const orbit = createOrbit(canvas, view, reduced, () => wakes++);
  function point(type, x, buttons) {
    const data = { button: 0, buttons, pointerId: 1, clientX: x, clientY: 0 };
    canvas.dispatchEvent(Object.assign(new Event(type), data));
  }
  return { orbit, view, reduced, point, canvas, wakes: () => wakes };
}

test('a tap and further zoom at the limit leave a resting view asleep', () => {
  const { orbit, point, canvas, wakes } = controls();
  point('pointerdown', 100, 1);
  point('lostpointercapture', 100, 0);
  assert.equal(wakes(), 0);
  const zoom = () => canvas.dispatchEvent(Object.assign(new Event('keydown'), { key: '+' }));
  for (let i = 0; i < 8; i++) zoom();
  orbit.update(3);
  assert.equal(orbit.update(0.1), false);
  const count = wakes();
  zoom();
  assert.equal(wakes(), count);
});

test('a change to reduced motion finishes a turn immediately', () => {
  const { orbit, view, reduced } = controls();
  orbit.face(true);
  orbit.update(0.2);
  assert.ok(view.yaw > 0 && view.yaw < Math.PI);
  reduced.matches = true;
  orbit.update(0.01);
  close(view.yaw, Math.PI);
  assert.equal(orbit.update(0.01), false);
});

test('a canceled drag or a remaining secondary button ends the turn without a fling', () => {
  for (const cancel of [true, false]) {
    const { orbit, view, point } = controls();
    point('pointerdown', 100, 1);
    point('pointermove', 160, 1);
    if (cancel) point('pointercancel', 160, 0);
    else {
      point('pointermove', 160, 3);
      point('pointermove', 160, 2);
      point('pointermove', 300, 2);
    }
    point('lostpointercapture', 300, 0);
    orbit.update(1);
    close(view.yaw, 0.3);
    assert.equal(orbit.update(1), false);
  }
});

test('a skinned preview shares images and draws the blended material last', async () => {
  const gun = readGun((await readFile(preview)).buffer);
  assert.equal(gun.parts.at(-1).material.blend, true);
  assert.ok(gun.images.length < gun.parts.length * 3);
  const idle = gun.animations.find(clip => clip.name === 'idle');
  sample(idle.tracks, 0);
  const model = new Float64Array(16);
  compose(model, [0, 0, 0], [0, 0, 0, 1], [1, 1, 1]);
  skinMatrices(gun, model);
  assert.ok(gun.palette.every(Number.isFinite));
  for (const { matrix } of gun.joints) close(matrix[15], 1);
});

test('truncated files and unsupported extensions fail before drawing', async () => {
  const data = await readFile(preview);
  assert.throws(() => readGun(data.buffer.slice(0, 32)), /length/);
  data.write('BAD', data.indexOf('KHR_mesh_quantization'));
  assert.throws(() => readGun(data.buffer), /BAD_mesh_quantization/);
});

test('unsupported interpolation cannot silently change the motion', async () => {
  const data = await readFile(preview);
  const step = data.indexOf('"STEP"');
  assert.ok(step > 0);
  data.write('"CUBE"', step);
  assert.throws(() => readGun(data.buffer), /interpolation/);
});

test('the gun makes room for a clip and comes back after it', () => {
  const { orbit, view } = controls();
  orbit.makeRoom(true);
  for (let i = 0; i < 100; i++) orbit.update(0.02);
  assert.equal(view.room, 1);
  orbit.makeRoom(false);
  assert.equal(orbit.update(0.02), true);
  for (let i = 0; i < 100; i++) orbit.update(0.02);
  assert.equal(view.room, 0);
});
