// Column-major matrices. The right operand can also hold the result.
export function multiply(out, a, b) {
  for (let i = 0; i < 16; i += 4) {
    const x = b[i];
    const y = b[i + 1];
    const z = b[i + 2];
    const w = b[i + 3];
    for (let j = 0; j < 4; j++) {
      out[i + j] = a[j] * x + a[j + 4] * y + a[j + 8] * z + a[j + 12] * w;
    }
  }
}

// Mesh axes are orthogonal. Divide each transposed axis by its squared length to undo scale.
export function inverseMesh(out, world) {
  for (let i = 0; i < 3; i++) {
    const x = world[4 * i];
    const y = world[4 * i + 1];
    const z = world[4 * i + 2];
    const d = x * x + y * y + z * z;
    out[i] = x / d;
    out[i + 4] = y / d;
    out[i + 8] = z / d;
    out[i + 12] = -(x * world[12] + y * world[13] + z * world[14]) / d;
  }
  out[3] = out[7] = out[11] = 0;
  out[15] = 1;
}

export function compose(out, [tx, ty, tz], [x, y, z, w], [sx, sy, sz]) {
  out[0] = sx * (1 - 2 * (y * y + z * z));
  out[1] = sx * 2 * (x * y + w * z);
  out[2] = sx * 2 * (x * z - w * y);
  out[3] = 0;
  out[4] = sy * 2 * (x * y - w * z);
  out[5] = sy * (1 - 2 * (x * x + z * z));
  out[6] = sy * 2 * (y * z + w * x);
  out[7] = 0;
  out[8] = sz * 2 * (x * z + w * y);
  out[9] = sz * 2 * (y * z - w * x);
  out[10] = sz * (1 - 2 * (x * x + y * y));
  out[11] = 0;
  out[12] = tx;
  out[13] = ty;
  out[14] = tz;
  out[15] = 1;
}

export function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
}

export function interpolate(out, a, b, t) {
  let left = 1 - t;
  let right = t;
  let normalize = false;
  if (out.length === 4) {
    // q and -q describe the same rotation. Follow the shorter arc.
    const cosine = dot(a, b);
    if (cosine < 0) right = -t;
    if (Math.abs(cosine) < 0.9995) {
      const angle = Math.acos(Math.abs(cosine));
      const sine = Math.sin(angle);
      left = Math.sin(left * angle) / sine;
      right = Math.sin(right * angle) / sine;
    } else normalize = true;
  }
  for (let i = 0; i < out.length; i++) out[i] = left * a[i] + right * b[i];
  if (normalize) {
    const scale = 1 / Math.sqrt(dot(out, out));
    for (let i = 0; i < 4; i++) out[i] *= scale;
  }
}
