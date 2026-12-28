import { compose, interpolate, multiply } from './math.js';

const equal = (a, b) => a.every((value, i) => value === b[i]);

export function sample(tracks, time) {
  for (const track of tracks) {
    const { times, values, step, target } = track;
    let low = 0;
    let high = times.length;
    while (low + 1 < high) {
      const mid = (low + high) >> 1;
      if (times[mid] <= time) low = mid;
      else high = mid;
    }
    const size = target.length;
    const a = values.subarray(low * size, high * size);
    const b = values.subarray(high * size, high * size + size);
    if (step || high === times.length || time < times[low] || (size === 4 && equal(a, b))) {
      // Keep the normalized rotation at the end of a glide while the clip holds the same key.
      if (!time || !track.held || !equal(a, track.held)) target.set(a);
      track.held = a;
    } else {
      const t = (time - times[low]) / (times[high] - times[low]);
      interpolate(target, a, b, t);
      track.held = null;
    }
  }
}

export function skinMatrices({ nodes, joints }, model) {
  for (const { translation, rotation, scale, world, parent } of nodes) {
    compose(world, translation, rotation, scale);
    multiply(world, parent?.world ?? model, world);
  }
  for (const { matrix, node, inverse } of joints) multiply(matrix, node.world, inverse);
}
