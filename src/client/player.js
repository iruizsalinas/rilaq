import { sample } from './gl/animation.js';
import { paceOf } from './playback.js';
import { capturePose, createGlide } from './pose.js';

// One shot of automatic fire is too short to see, so it repeats for this long.
const AUTO_SECONDS = 1;
// The trip back to the catalog starts 0.3 s after the call for idle.
const IDLE_SECONDS = 0.25;

export function createPlayer({ nodes, animations }, onEnd) {
  const clips = new Map(animations.map(clip => [clip.name, clip]));
  const rest = capturePose(nodes);
  let clip, moving, pace, time, repeats, glide, wait;
  let playing = false;

  function start(name) {
    clip = clips.get(name);
    if (!clip) throw new Error('Missing clip ' + name);
    // An interrupted glide can leave even parts without tracks between positions.
    for (const { node, translation, rotation, scale } of rest) {
      node.translation.set(translation);
      node.rotation.set(rotation);
      node.scale.set(scale);
    }
    const auto = name === 'fire_auto' && clip.duration > 0;
    repeats = auto ? Math.max(1, Math.round(AUTO_SECONDS / clip.duration)) : 1;
    pace = paceOf(name);
    time = 0;
    sample(clip.tracks, time);
    moving = clip.tracks.filter(track => track.times.length > 1);
  }

  function play(name, delay = 0) {
    const rapid = playing && name === clip.name && name.startsWith('fire');
    wait = delay;
    // The first shot still waits for its parts to come into place.
    if (rapid && glide) return;
    const before = rapid ? null : capturePose(nodes);
    start(name);
    const limit = name === 'idle' ? IDLE_SECONDS : Infinity;
    glide = rapid ? null : createGlide(before, capturePose(nodes), limit);
    playing = true;
  }

  // Automatic fire leaves the trigger pulled, so its release follows.
  function release() {
    if (clip.name !== 'fire_auto') return false;
    start('trigger_release');
    return true;
  }

  function update(dt, turning = true) {
    if (!playing) return false;
    if (!turning) wait = 0;
    const pause = Math.min(wait, dt);
    wait -= pause;
    if (glide) {
      if (glide(dt)) glide = null;
      return true;
    }
    if (wait > 0) return true;
    time += (dt - pause) * pace;
    const done = time >= clip.duration * repeats;
    sample(moving, done ? clip.duration : time % clip.duration);
    if (clip.name === 'idle' || (done && !release())) {
      playing = false;
      onEnd();
    }
    return playing;
  }

  start('idle');
  return { play, update, gliding: () => Boolean(glide) };
}
