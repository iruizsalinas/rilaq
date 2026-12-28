import { check, decodeGlb } from './gl/glb.js';

export async function loadGun(url, size, progress) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Model request failed ' + response.status);
  const reader = response.body.getReader();
  const data = new Uint8Array(size);
  let loaded = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (loaded + value.byteLength > size) throw new Error('Model exceeds advertised size');
    data.set(value, loaded);
    loaded += value.byteLength;
    progress(loaded / size);
  }
  if (loaded !== size) throw new Error('Incomplete model');
  return readGun(data.buffer);
}

// Clear plastic is darker in the rendered picture that the 3D view replaces.
const CLEAR_SHADE = 0.52;

function vector(v, length) {
  return Array.isArray(v) && v.length === length && v.every(Number.isFinite);
}

// All maps use one UV transform. Occlusion shares the red channel of the metalness map.
function material(m, doc) {
  const pbr = m.pbrMetallicRoughness;
  check(pbr?.baseColorTexture && pbr.metallicRoughnessTexture, 'PBR maps');
  check(m.normalTexture && m.occlusionTexture, 'normal and occlusion maps');
  const { baseColorTexture, metallicRoughnessTexture, baseColorFactor = [1, 1, 1, 1] } = pbr;
  const { normalTexture, occlusionTexture, alphaMode = 'OPAQUE' } = m;
  check(!m.doubleSided && !m.extensions && !m.emissiveTexture && !m.emissiveFactor, 'material');
  check((pbr.metallicFactor ?? 1) === 1 && (pbr.roughnessFactor ?? 1) === 1, 'PBR factors');
  check((normalTexture.scale ?? 1) === 1 && (occlusionTexture.strength ?? 1) === 1, 'map strength');
  check(alphaMode === 'BLEND' || alphaMode === 'OPAQUE', 'alpha mode');
  check(vector(baseColorFactor, 4) && baseColorFactor.every(v => v >= 0 && v <= 1), 'base color');
  const { offset, scale } = baseColorTexture.extensions?.KHR_texture_transform ?? {};
  check(vector(offset, 2) && vector(scale, 2), 'UVs');
  check(occlusionTexture.index === metallicRoughnessTexture.index, 'occlusion map');
  const maps = [baseColorTexture, normalTexture, metallicRoughnessTexture, occlusionTexture].map(info => {
    const uv = info.extensions?.KHR_texture_transform;
    check(uv && !info.texCoord && !uv.texCoord && !uv.rotation, 'texture coordinates');
    check(
      scale.every((v, i) => uv.scale?.[i] === v && uv.offset?.[i] === offset[i]),
      'texture transform',
    );
    const texture = doc.textures[info.index];
    const sampler = doc.samplers[texture?.sampler];
    check(sampler?.minFilter === 9987 && sampler.magFilter === 9729, 'texture filter');
    check((sampler.wrapS ?? 10497) === 10497 && (sampler.wrapT ?? 10497) === 10497, 'texture wrap');
    const image = texture.extensions?.EXT_texture_webp?.source;
    check(doc.images[image]?.mimeType === 'image/webp', 'WebP texture');
    return image;
  });
  const blend = alphaMode === 'BLEND';
  const factor = baseColorFactor.map((v, i) => (blend && i < 3 ? v * CLEAR_SHADE : v));
  return { maps: maps.slice(0, 3), uv: [...scale, ...offset], factor, blend };
}

const layout = [
  ['POSITION', 3, 5123, false],
  ['NORMAL', 3, 5120, true],
  ['TANGENT', 4, 5120, true],
  ['TEXCOORD_0', 2, 5123, true],
  ['JOINTS_0', 4, 5121, false],
  ['WEIGHTS_0', 4, 5121, true],
];

function primitive(p, accessors, materials, jointCount) {
  const indices = accessors[p.indices];
  check((p.mode ?? 4) === 4 && !p.targets && materials[p.material] && indices?.count % 3 === 0, 'triangles');
  check(indices.size === 1 && indices.componentType === 5123, 'indices');
  check(indices.stride === 2 && !indices.normalized, 'index layout');
  const count = accessors[p.attributes.POSITION]?.count;
  check(count, 'position');
  check(Object.keys(p.attributes).length === layout.length, 'attributes');
  const attributes = layout.map(([key, size, type, normalized]) => {
    const a = accessors[p.attributes[key]];
    check(a?.count === count && a.size === size, key);
    check(a.componentType === type && a.normalized === normalized, key);
    return a;
  });
  const { data, byteOffset } = indices;
  const elements = new Uint16Array(data.buffer, data.byteOffset + byteOffset, indices.count);
  for (let i = 0; i < elements.length; i++) {
    check(elements[i] < count && elements[i] !== 65535, 'vertex index');
  }
  const joints = attributes[4];
  const weights = attributes[5];
  for (let i = 0; i < count; i++) {
    const offset = joints.byteOffset + joints.stride * i;
    const start = weights.byteOffset + weights.stride * i;
    let total = 0;
    for (let j = 0; j < 4; j++) {
      check(joints.data[offset + j] < jointCount, 'joint index');
      total += weights.data[start + j];
    }
    check(total === 255, 'skin weights');
  }
  return { indices, attributes, material: materials[p.material] };
}

function hierarchy(doc) {
  const nodes = [];
  const byIndex = [];
  const meshes = new Map();
  function visit(index, parent) {
    const info = doc.nodes[index];
    check(info && !info.matrix && !byIndex[index], 'node tree');
    const { name, translation = [0, 0, 0], rotation = [0, 0, 0, 1], scale = [1, 1, 1] } = info;
    check(vector(translation, 3) && vector(rotation, 4) && vector(scale, 3), 'transform');
    check(Math.abs(Math.hypot(...rotation) - 1) < 0.001, 'node rotation');
    const node = {
      name,
      parent,
      world: new Float64Array(16),
      translation: new Float64Array(translation),
      rotation: new Float64Array(rotation),
      scale: new Float64Array(scale),
    };
    if (info.mesh != null) {
      check(info.skin === 0 && doc.meshes[info.mesh] && !meshes.has(info.mesh), 'skinned mesh');
      check(
        scale.every(s => s > 0),
        'mesh scale',
      );
      meshes.set(info.mesh, node.world);
    }
    byIndex[index] = node;
    nodes.push(node);
    for (const child of info.children ?? []) visit(child, node);
  }
  const scene = doc.scenes[doc.scene];
  check(scene?.nodes?.length, 'scene roots');
  for (const index of scene.nodes) visit(index, null);
  check(nodes.length === doc.nodes.length && meshes.size === doc.meshes.length, 'scene');
  return { nodes, byIndex, meshes };
}

function clips(animations, byIndex, values) {
  const names = new Set();
  return animations.map(({ name, channels, samplers }) => {
    check(typeof name === 'string' && name.trim() && !names.has(name) && channels?.length, 'clip');
    names.add(name);
    const targets = new Set();
    let duration = 0;
    const tracks = channels.map(channel => {
      check(channel.target && samplers?.[channel.sampler], 'animation channel');
      const { input, output, interpolation = 'LINEAR' } = samplers[channel.sampler];
      const { node, path } = channel.target;
      check(['translation', 'rotation', 'scale'].includes(path) && byIndex[node], 'animation target');
      check(interpolation === 'LINEAR' || interpolation === 'STEP', 'interpolation');
      const target = byIndex[node][path];
      check(!targets.has(target), 'duplicate track');
      targets.add(target);
      const times = values(input, 1);
      const keys = values(output, target.length);
      check(times[0] >= 0 && times.length * target.length === keys.length, 'keys');
      for (let i = 1; i < times.length; i++) check(times[i] > times[i - 1], 'key order');
      duration = Math.max(duration, times.at(-1));
      return {
        target,
        times,
        values: keys,
        step: interpolation === 'STEP',
      };
    });
    return { name, duration, tracks };
  });
}

export function readGun(buffer) {
  const { doc, buffers, accessors, values } = decodeGlb(buffer);
  const { nodes, byIndex, meshes } = hierarchy(doc);
  const [skin] = doc.skins;
  check(doc.skins.length === 1 && skin.joints?.length > 0 && skin.joints.length <= 256, 'skin');
  const inverse = values(skin.inverseBindMatrices, 16);
  const palette = new Float32Array(16 * skin.joints.length);
  check(inverse.length === palette.length, 'bind matrices');
  const joints = skin.joints.map((index, i) => {
    check(byIndex[index], 'joint');
    const start = i * 16;
    const matrix = palette.subarray(start, start + 16);
    return { node: byIndex[index], matrix, inverse: inverse.subarray(start, start + 16) };
  });

  const animations = clips(doc.animations, byIndex, values);
  const materials = doc.materials.map(m => material(m, doc));
  const images = doc.images.map(image => buffers[image.bufferView]);
  const parts = [];
  for (const [index, world] of meshes) {
    check(doc.meshes[index].primitives?.length, 'primitives');
    for (const p of doc.meshes[index].primitives) {
      parts.push({ world, ...primitive(p, accessors, materials, joints.length) });
    }
  }
  check(parts.length && images.every(Boolean), 'mesh or image');
  parts.sort((a, b) => a.material.blend - b.material.blend);
  return { parts, images, nodes, joints, palette, animations };
}
