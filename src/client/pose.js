import { dot, interpolate } from './gl/math.js';

// A hand's length or a half turn takes the full time.
const SHORT_GLIDE = 0.15;
const LONG_GLIDE = 0.65;
const FAR = 0.3;
const SAME = 1e-4;
const SAME_TURN = 1 - 1e-6;

const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const hidden = pose => Math.hypot(...pose.scale) < 0.01;
const paths = ['translation', 'rotation', 'scale'];

export function capturePose(nodes) {
  return nodes.map(node => ({
    node,
    translation: node.translation.slice(),
    rotation: node.rotation.slice(),
    scale: node.scale.slice(),
  }));
}

export function createGlide(from, to, limit) {
  const parts = [];
  let farthest = -1;
  for (const [i, end] of to.entries()) {
    const start = from[i];
    const length = distance(start.translation, end.translation);
    const cosine = Math.abs(dot(start.rotation, end.rotation));
    if (length < SAME && cosine > SAME_TURN && distance(start.scale, end.scale) < SAME) continue;

    // A round that comes or goes stays hidden until the others are in place.
    const jumps = hidden(start) || hidden(end);
    parts.push({ start, end, jumps });
    if (jumps || end.node.name === 'follower') continue;
    const turn = (2 * Math.acos(Math.min(1, cosine))) / Math.PI;
    farthest = Math.max(farthest, length / FAR, turn);
  }
  if (farthest < 0) return null;
  const seconds = Math.min(limit, SHORT_GLIDE + (LONG_GLIDE - SHORT_GLIDE) * Math.min(1, farthest));
  let time = 0;

  return dt => {
    time = Math.min(seconds, time + dt);
    const t = time / seconds;
    const eased = t * t * (3 - 2 * t);
    for (const { start, end, jumps } of parts) {
      for (const path of paths) {
        const target = end.node[path];
        if (jumps) target.set(time === seconds || hidden(end) ? end[path] : start[path]);
        else interpolate(target, start[path], end[path], eased);
      }
    }
    return time === seconds;
  };
}
