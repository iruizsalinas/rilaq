import { decode } from './mesh.js';

const extensions = [
  'KHR_mesh_quantization',
  'EXT_meshopt_compression',
  'KHR_texture_transform',
  'EXT_texture_webp',
];

export function check(ok, part) {
  if (!ok) throw new Error('Invalid or unsupported GLB ' + part);
}

function chunks(buffer) {
  const view = new DataView(buffer);
  const word = i => view.getUint32(i, true);
  check(buffer.byteLength >= 28 && word(0) === 0x46546c67 && word(4) === 2, 'header');
  check(word(8) === buffer.byteLength && word(16) === 0x4e4f534a, 'length or JSON chunk');
  const end = 20 + word(12);
  check(end % 4 === 0 && end + 8 <= buffer.byteLength && word(end + 4) === 0x004e4942, 'BIN chunk');
  check(end + 8 + word(end) === buffer.byteLength, 'BIN length');
  const json = new Uint8Array(buffer, 20, word(12));
  const doc = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(json));
  const size = doc?.buffers?.[0]?.byteLength;
  check(Number.isInteger(size) && size > 0 && size <= word(end) && word(end) - size < 4, 'BIN size');
  check(doc.asset?.version === '2.0', 'asset');
  const fields = [
    'extensionsUsed',
    'extensionsRequired',
    'bufferViews',
    'accessors',
    'samplers',
    'images',
    'textures',
    'materials',
    'meshes',
    'skins',
    'animations',
    'nodes',
    'scenes',
  ];
  for (const field of fields) check(Array.isArray(doc[field]) && doc[field].length, field);
  for (const name of [...doc.extensionsUsed, ...doc.extensionsRequired]) {
    check(extensions.includes(name), name);
  }
  for (const name of extensions) check(doc.extensionsUsed.includes(name), name);
  return { doc, bin: new Uint8Array(buffer, end + 8, size) };
}

function unpack(view, doc, bin) {
  const codec = view.extensions?.EXT_meshopt_compression;
  const { buffer, byteOffset = 0, byteLength } = codec ?? view;
  check(Number.isInteger(byteOffset) && Number.isInteger(byteLength), 'range');
  check(buffer === 0 && byteOffset >= 0 && byteLength > 0 && byteOffset + byteLength <= bin.length, 'range');
  const bytes = bin.subarray(byteOffset, byteOffset + byteLength);
  if (!codec) return bytes;
  const start = view.byteOffset ?? 0;
  check(Number.isInteger(start) && start >= 0, 'decoded offset');
  const size = doc.buffers[view.buffer]?.byteLength;
  check(Number.isInteger(size) && start + view.byteLength <= size, 'decoded range');
  check(codec.count * codec.byteStride === view.byteLength, 'decoded size');
  check(view.byteStride === undefined || view.byteStride === codec.byteStride, 'decoded stride');
  return decode(bytes, codec);
}

const types = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5126: Float32Array };
const sizes = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function accessor(info, views, buffers) {
  const { bufferView, count, componentType, type, byteOffset = 0, normalized = false } = info;
  const data = buffers[bufferView];
  const Type = types[componentType];
  const size = sizes[type];
  check(data && Type && size && !info.sparse && Number.isInteger(count) && count > 0, 'accessor');
  check(Number.isInteger(byteOffset) && byteOffset >= 0, 'accessor offset');
  const width = Type.BYTES_PER_ELEMENT;
  check(byteOffset % width === 0 && data.byteOffset % width === 0, 'accessor alignment');
  const packed = size * width;
  const stride = views[bufferView].byteStride ?? packed;
  check(Number.isInteger(stride) && stride <= 252 && stride % width === 0, 'stride');
  check(stride >= packed && byteOffset + (count - 1) * stride + packed <= data.length, 'accessor bounds');
  return { data, count, size, componentType, normalized, stride, byteOffset };
}

export function decodeGlb(buffer) {
  const { doc, bin } = chunks(buffer);
  const buffers = doc.bufferViews.map(view => unpack(view, doc, bin));
  const accessors = doc.accessors.map(a => accessor(a, doc.bufferViews, buffers));

  function values(index, size) {
    const a = accessors[index];
    const rotation = size === 4;
    check(a?.size === size && a.stride === size * (rotation ? 2 : 4), 'key or matrix');
    check(a.normalized === rotation && a.componentType === (rotation ? 5122 : 5126), 'key or matrix type');
    if (!a.values) {
      const Type = types[a.componentType];
      const raw = new Type(a.data.buffer, a.data.byteOffset + a.byteOffset, size * a.count);
      a.values = a.normalized ? Float32Array.from(raw, v => Math.max(-1, v / 32767)) : raw;
      check(a.values.every(Number.isFinite), 'nonfinite value');
    }
    return a.values;
  }

  return { doc, buffers, accessors, values };
}
