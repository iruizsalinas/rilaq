// The camera is on the X-Y plane and looks at the origin. Pitch is a rotation about world Z.
export function createCamera({ camera, turn, center, middle, fov_x }) {
  const distance = Math.hypot(...camera);
  const c = camera[0] / distance;
  const s = camera[1] / distance;
  const view = new Float64Array([0, -s, c, 0, 0, c, s, 0, -1, 0, 0, 0, 0, 0, -distance, 1]);
  // Preserve 16-bit depth precision. Allow half the distance plus 30 cm for moving parts.
  const near = Math.max(0.01, distance / 2 - 0.3);
  const far = 12;
  const projection = new Float32Array(16);
  projection[10] = (near + far) / (near - far);
  projection[11] = -1;
  projection[14] = (2 * near * far) / (near - far);

  const slope = Math.tan((fov_x * Math.PI) / 360);
  const start = (turn * Math.PI) / 180;
  const orbit = { yaw: start, pitch: 0, zoom: 1, room: 0 };
  let width, height, drop;

  // Extend the picture to fill the canvas without moving the gun.
  function frame(box, picture) {
    width = picture.width / (slope * box.width);
    height = picture.width / (slope * box.height);
    projection[8] = (2 * (box.x - picture.x) + box.width - picture.width) / box.width;
    drop = (2 * (picture.y - box.y) + picture.height - box.height) / box.height;
  }

  // The end nearer the camera looks longer. Keep the visible middle in place as the gun turns.
  const drift = ((middle[0] - 0.5) * 2 * distance * slope) / Math.cos(start);
  // A side magazine can put the pivot well outside the body. Limit its offset to a sixth of the view.
  const offset = (3 * Math.abs(center[0])) / (distance * slope);
  const model = new Float64Array(16);
  model[15] = 1;

  function update() {
    const { yaw, pitch, zoom, room } = orbit;
    const eased = room * room * (3 - 2 * room);
    const size = zoom * (1 - 0.22 * eased);
    projection[0] = width * size;
    projection[5] = height * size;
    projection[9] = drop + 0.48 * eased;
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    model[0] = cp * cy;
    model[1] = sp * cy;
    model[2] = -sy;
    model[4] = -sp;
    model[5] = cp;
    model[8] = cp * sy;
    model[9] = sp * sy;
    model[10] = cy;
    const scale = Math.max(1, offset * zoom);
    for (let i = 0; i < 3; i++) {
      model[12 + i] = -model[i] * (center[0] / scale) - model[4 + i] * center[1] - model[8 + i] * center[2];
    }
    model[14] += (drift * (cy - Math.cos(start))) / scale;
  }

  return { view, projection, orbit, model, frame, update };
}
