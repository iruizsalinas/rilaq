import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const asset = name => new URL('../src/assets/' + name, import.meta.url);
const { PI, sin, cos, sqrt } = Math;

// Radiance RGBE scanlines contain four separately run-length encoded channels.
function panorama() {
  const file = readFileSync(asset('studio.hdr'));
  const dimensions = '-Y 512 +X 1024\n';
  let cursor = file.indexOf(dimensions);
  if (cursor < 0) throw new Error('Unexpected studio panorama');
  cursor += dimensions.length;
  const pixels = new Float32Array(512 * 1024);
  const row = new Uint8Array(4096);
  for (let y = 0; y < 512; y++) {
    cursor += 4;
    for (let i = 0; i < row.length;) {
      const code = file[cursor++];
      if (!code) throw new Error('Invalid RGBE run');
      if (code > 128) {
        row.fill(file[cursor++], i, i + code - 128);
        i += code - 128;
      } else {
        row.set(file.subarray(cursor, cursor + code), i);
        cursor += code;
        i += code;
      }
    }
    for (let x = 0; x < 1024; x++) {
      const scale = 2 ** (row[x + 3072] - 128) / 255;
      // The light is nearly white. Average out the noise in the color channels.
      pixels[y * 1024 + x] = ((row[x] + row[x + 1024] + row[x + 2048]) * scale) / 3;
    }
  }
  return pixels;
}

const studio = panorama();

function sample(x, y, z) {
  const u = 511.5 + (Math.atan2(z, x) * 512) / PI;
  const v = Math.max(0, Math.min(511, 255.5 - (Math.asin(y) * 512) / PI));
  const i = Math.floor(u);
  const j = Math.floor(v);
  let light = 0;
  for (let dy = 0; dy <= 1; dy++) {
    for (let dx = 0; dx <= 1; dx++) {
      const p = Math.min(j + dy, 511) * 1024 + ((i + dx) & 1023);
      light += studio[p] * (1 - Math.abs(u - i - dx)) * (1 - Math.abs(v - j - dy));
    }
  }
  return light;
}

function direction(face, u, v) {
  const axes = [
    [1, -v, -u],
    [-1, -v, u],
    [u, 1, v],
    [u, -1, -v],
    [u, -v, 1],
    [-u, -v, -1],
  ];
  const length = sqrt(1 + u * u + v * v);
  return axes[face].map(a => a / length);
}

function cube(size, shade) {
  const colors = [];
  for (let face = 0; face < 6; face++) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = (2 * x + 1) / size - 1;
        const v = (2 * y + 1) / size - 1;
        colors.push(shade(direction(face, u, v), face, u, v, x, y));
      }
    }
  }
  return colors;
}

// GGX importance sampling with a Hammersley point set.
function halfVectors(roughness, count) {
  return Array.from({ length: count }, (_, i) => {
    let angle = 0;
    for (let bit = 1; bit < count; bit *= 2) if (i & bit) angle += PI / bit;
    const theta = Math.atan(roughness ** 2 * sqrt(i / (count - i)));
    return [sin(theta) * cos(angle), sin(theta) * sin(angle), cos(theta)];
  });
}

// Split-sum BRDF integral with height-correlated Smith visibility and Schlick Fresnel.
function brdf(roughness, view) {
  const a = roughness ** 4;
  const smith = n => sqrt(a + (1 - a) * n * n);
  const samples = 4096;
  let scale = 0;
  let bias = 0;
  for (const [, y, z] of halfVectors(roughness, samples)) {
    const vh = view * z + sqrt(1 - view * view) * y;
    const light = 2 * vh * z - view;
    if (light <= 0) continue;
    const visibility = (2 * light) / (light * smith(view) + view * smith(light));
    const weight = (visibility * vh) / (z * samples);
    const fresnel = (1 - vh) ** 5;
    scale += weight * (1 - fresnel);
    bias += weight * fresnel;
  }
  return [scale, bias];
}

const mirror = cube(256, (_, face, u, v) => {
  let light = 0;
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) light += sample(...direction(face, u + x / 512, v + y / 512));
  }
  return light / 4;
});

// In the split sum the view and normal coincide, so the reflected angle is twice the half angle.
function glossy(roughness, size) {
  const rays = halfVectors(roughness, 512).map(([x, y, z]) => [2 * x * z, 2 * y * z, 2 * z * z - 1]);
  return cube(size, ([x, y, z]) => {
    let light = 0;
    const radius = sqrt(x * x + y * y);
    const c = x / radius;
    const s = y / radius;
    let sum = 0;
    for (const [a, b, w] of rays) {
      if (w <= 0) break;
      const h = radius * w - z * b;
      light += sample(h * c - s * a, h * s + c * a, z * w + radius * b) * w;
      sum += w;
    }
    return light / sum;
  });
}

// For broad lobes integrate over a downsampled cube. Each texel subtends area / distance cubed.
const sky = cube(16, (ray, face, u, v, column, row) => {
  let total = 0;
  const corner = (face * 256 + row * 16) * 256 + column * 16;
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) total += mirror[corner + y * 256 + x];
  }
  return { ray, light: total / 256, area: (1 + u * u + v * v) ** -1.5 };
});

function broad(roughness, size) {
  const a = roughness ** 4;
  return cube(size, ([x, y, z]) => {
    let total = 0;
    let sum = 0;
    for (const { ray, light, area } of sky) {
      const cosine = x * ray[0] + y * ray[1] + z * ray[2];
      if (cosine <= 0) continue;
      const halfSquared = (1 + cosine) / 2;
      const weight = (area * cosine) / (1 + (a - 1) * halfSquared) ** 2;
      total += light * weight;
      sum += weight;
    }
    return total / sum;
  });
}

const table = [];
for (let y = 0; y < 16; y++) {
  for (let x = 0; x < 16; x++) table.push(...brdf((x + 0.5) / 16, (y + 0.5) / 16));
}

const levels = [mirror];
for (let level = 1; level <= 5; level++) {
  const filter = level < 3 ? glossy : broad;
  levels.push(filter(1 - sqrt(1 - level / 5), 256 >> level));
}

// Keep the BRDF and diffuse light in half precision.
// In the sharper levels, quantize luminance in half-float space for relative precision.
const half = values => new Uint16Array(Float16Array.from(values).buffer);
const light = half(table.concat(levels.pop()));
const ranges = new Uint16Array(10);
const raw = { width: 1536, height: 496, channels: 1 };
const atlas = Buffer.alloc(raw.width * raw.height);
let top = 0;
for (const [level, samples] of levels.entries()) {
  const size = 256 >> level;
  const values = half(samples);
  const low = values.reduce((a, b) => Math.min(a, b));
  const high = values.reduce((a, b) => Math.max(a, b));
  const step = Math.ceil((high - low) / 255);
  ranges.set([low, step], 2 * level);
  for (let i = 0; i < values.length; i++) {
    const face = Math.floor(i / (size * size));
    const row = Math.floor(i / size) % size;
    atlas[(top + row) * raw.width + face * size + (i % size)] = Math.round((values[i] - low) / step);
  }
  top += size;
}

const image = await sharp(atlas, { raw }).webp({ quality: 98, effort: 6 }).toBuffer();
const file = Buffer.concat([Buffer.from(light.buffer), Buffer.from(ranges.buffer), image]);
writeFileSync(asset('studio.bin'), file);
