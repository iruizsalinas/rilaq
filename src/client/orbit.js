const MAX_PITCH = 1.45;
const MIN_ZOOM = 0.65;
const MAX_ZOOM = 3.5;
const KEY_TURN = 0.2;
const KEY_ZOOM = 1.2;
// How fast a value closes in on its target, per second.
const FOLLOW_HELD = 32;
const FOLLOW_FREE = 16;
const FRICTION = 7;
// The turn that the gun makes by itself to show its other side.
const SWING_SECONDS = 0.8;
const ROOM_SECONDS = 0.5;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// Turns and zooms a gun by pointer, wheel and keys, and lets it roll out after a push.
export function createOrbit(canvas, view, reduced, wake) {
  const start = view.yaw;
  const pointers = new Map();
  const speed = { x: 0, y: 0 };
  let yaw = start;
  let pitch = 0;
  let zoom = 1;
  let room = 0;
  let roomSeconds = ROOM_SECONDS;
  let lastMove;
  let untouched = true;
  let swing = null;
  let swung = false;

  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', '3D model. Arrow keys rotate, plus and minus zoom, Home resets.');

  function stop() {
    speed.x = speed.y = 0;
  }
  // The visitor's hand wins over a turn that the gun makes by itself.
  function take() {
    if (swing) yaw = view.yaw;
    swing = null;
    swung = false;
  }
  function turn(dx, dy) {
    take();
    const old = pitch;
    yaw += dx;
    pitch = clamp(pitch - dy, -MAX_PITCH, MAX_PITCH);
    if (dx || pitch !== old) wake();
  }
  function magnify(factor) {
    const old = zoom;
    zoom = clamp(zoom * factor, MIN_ZOOM, MAX_ZOOM);
    if (zoom !== old) wake();
  }
  // Shows the far side of the gun, or the near one again unless the visitor has turned it since.
  // Returns the seconds until it is there.
  function face(far) {
    const isThere = far ? Math.cos(yaw) < -0.3 : !swung;
    if (!isThere) {
      const goal = far ? Math.PI - start : start;
      yaw = goal + Math.round((yaw - goal) / 2 / Math.PI) * 2 * Math.PI;
      swing = reduced.matches ? null : { from: view.yaw, time: 0 };
      swung = far;
      stop();
      wake();
    }
    return swing ? SWING_SECONDS - swing.time : 0;
  }
  // Moves the gun down and back while a part swings far above it.
  function makeRoom(tall) {
    room = tall ? 1 : 0;
    if (tall) roomSeconds = ROOM_SECONDS;
  }
  function reset() {
    swing = null;
    swung = false;
    // Whole turns do not show, so they are not turned back.
    view.yaw -= Math.round((view.yaw - start) / 2 / Math.PI) * 2 * Math.PI;
    yaw = start;
    pitch = 0;
    zoom = 1;
    room = 0;
    // The trip back to the catalog starts 0.3 s later.
    roomSeconds = 0.25;
    stop();
    wake();
  }

  function hold(e) {
    if (e.button > 0) return;
    untouched = false;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, e);
    lastMove = e.timeStamp;
    take();
    stop();
  }
  function release(e) {
    if (!pointers.delete(e.pointerId)) return;
    if (e.type === 'pointercancel' || e.timeStamp - lastMove > 70 || reduced.matches) stop();
    if (speed.x || speed.y) wake();
  }
  function move(e) {
    const old = pointers.get(e.pointerId);
    if (!old) {
      // The button was pressed on the picture, before the model was ready.
      if (untouched && e.buttons & 1) hold(e);
      untouched = false;
      return;
    }
    // Releasing the primary button while another stays down sends a move instead of an up.
    if (!(e.buttons & 1)) {
      stop();
      canvas.releasePointerCapture(e.pointerId);
      release(e);
      return;
    }
    const spread = distance();
    pointers.set(e.pointerId, e);
    if (spread) magnify(distance() / spread);
    else drag(old, e);
  }
  function drag(from, to) {
    const scale = 5 / Math.max(440, canvas.clientWidth);
    const dx = (to.clientX - from.clientX) * scale;
    const dy = (to.clientY - from.clientY) * scale;
    const dt = Math.max(1, to.timeStamp - lastMove) / 1000;
    const gain = 1 - Math.exp(-dt * FOLLOW_HELD);
    speed.x += (dx / dt - speed.x) * gain;
    speed.y += (dy / dt - speed.y) * gain;
    lastMove = to.timeStamp;
    turn(dx, dy);
  }
  // Between two fingers, or 0 with one.
  function distance() {
    if (pointers.size < 2) return 0;
    const [a, b] = pointers.values();
    return Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY));
  }

  const keys = {
    ArrowLeft: () => turn(-KEY_TURN, 0),
    ArrowRight: () => turn(KEY_TURN, 0),
    ArrowUp: () => turn(0, -KEY_TURN),
    ArrowDown: () => turn(0, KEY_TURN),
    '+': () => magnify(KEY_ZOOM),
    '=': () => magnify(KEY_ZOOM),
    '-': () => magnify(1 / KEY_ZOOM),
    Home: reset,
  };

  canvas.addEventListener('pointerdown', hold);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('lostpointercapture', release);
  canvas.addEventListener('dblclick', reset);
  canvas.addEventListener(
    'wheel',
    e => {
      // With Ctrl the browser zooms the page.
      if (e.ctrlKey) return;
      e.preventDefault();
      magnify(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015)));
    },
    { passive: false },
  );
  canvas.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || !Object.hasOwn(keys, e.key)) return;
    e.preventDefault();
    keys[e.key]();
  });

  function roll(dt) {
    const decay = Math.exp(-dt * FRICTION);
    const step = (1 - decay) / FRICTION;
    yaw += speed.x * step;
    pitch = clamp(pitch - speed.y * step, -MAX_PITCH, MAX_PITCH);
    speed.x *= decay;
    speed.y *= decay;
  }

  function swingOn(dt) {
    swing.time = Math.min(SWING_SECONDS, swing.time + dt);
    const share = swing.time / SWING_SECONDS;
    const eased = share ** 3 * (share * (6 * share - 15) + 10);
    view.yaw = swing.from + (yaw - swing.from) * eased;
    if (share === 1) swing = null;
  }

  // Tells whether something still moves.
  function update(dt) {
    const held = pointers.size > 0;
    if (reduced.matches) {
      swing = null;
      stop();
    } else if (!held && Math.abs(speed.x) + Math.abs(speed.y) > 0.003) roll(dt);
    const gain = reduced.matches ? 1 : 1 - Math.exp(-dt * (held ? FOLLOW_HELD : FOLLOW_FREE));
    let moving = false;
    function follow(from, to) {
      if (Math.abs(to - from) < 0.00004) return to;
      moving = gain < 1;
      return from + (to - from) * gain;
    }
    if (swing) swingOn(dt);
    else view.yaw = follow(view.yaw, yaw);
    view.pitch = follow(view.pitch, pitch);
    view.zoom = follow(view.zoom, zoom);
    const step = reduced.matches ? 1 : dt / roomSeconds;
    view.room += clamp(room - view.room, -step, step);
    return moving || Boolean(swing) || view.room !== room;
  }

  return { face, makeRoom, reset, update, swinging: () => swing !== null && !reduced.matches };
}
