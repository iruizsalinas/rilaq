import assert from 'node:assert/strict';
import test from 'node:test';
import { decode } from '../src/client/gl/mesh.js';

const zeros = n => Array(n).fill(0);

function attribute(bytes, filter) {
  const byteStride = bytes.length;
  const source = new Uint8Array([0xa0, ...zeros(32), ...bytes]);
  return decode(source, { mode: 'ATTRIBUTES', count: 1, byteStride, filter }).buffer;
}

test('each byte column has its own delta width and wraps at 256', () => {
  const source = new Uint8Array([
    0xa0,
    1,
    0x2c,
    0,
    0,
    0,
    7,
    2,
    0x0f,
    0x30,
    ...zeros(6),
    254,
    3,
    0,
    1,
    4,
    ...zeros(13),
    0,
    ...zeros(28),
    1,
    2,
    3,
    4,
  ]);
  const data = decode(source, { mode: 'ATTRIBUTES', count: 3, byteStride: 4 });
  assert.deepEqual([...data], [1, 2, 3, 4, 2, 129, 2, 4, 254, 127, 4, 4]);
});

test('a matrix block ends at 128 elements and carries its last value forward', () => {
  const source = new Uint8Array([0xa0, 3, 0, 0, 2, ...zeros(14), ...zeros(126 + 64 + 64)]);
  const data = decode(source, { mode: 'ATTRIBUTES', count: 129, byteStride: 64 });
  assert.equal(data[0], 0);
  assert.equal(data[64], 1);
  assert.equal(data[128 * 64], 1);
});

test('folded normals keep the tangent sign', () => {
  const data = attribute([96, 96, 127, 129], 'OCTAHEDRAL');
  assert.deepEqual([...new Int8Array(data)], [50, 50, -105, -127]);
});

test('rotations restore the largest component in place and round ties to even', () => {
  const data = attribute([149, 4, 0, 0, 0, 0, 253, 127], 'QUATERNION');
  assert.deepEqual([...new Int16Array(data)], [0, 32756, 829, 0]);
  const tilted = attribute([197, 97, 235, 104, 130, 255, 253, 127], 'QUATERNION');
  assert.deepEqual([...new Int16Array(tilted)], [-89, 19994, 17698, 18992]);
});

test('both mantissa and exponent are signed', () => {
  const data = attribute([3, 0, 0, 255, 255, 255, 255, 1, 1, 0, 0, 0], 'EXPONENTIAL');
  assert.deepEqual([...new Float32Array(data)], [1.5, -2, 1]);
});

function triangles(count, bytes) {
  const source = new Uint8Array([0xe1, ...bytes, ...zeros(16)]);
  const data = decode(source, { mode: 'TRIANGLES', count, byteStride: 2 });
  return [...new Uint16Array(data.buffer)];
}

test('triangles reuse edges and vertices and read variable-length deltas', () => {
  const indices = triangles(15, [0xf0, 0x10, 3, 0x40, 0xff, 0xff, 24, 6, 218, 10]);
  assert.deepEqual(indices, [0, 1, 2, 2, 1, 3, 2, 3, 0, 0, 2, 4, 12, 15, 700]);
});

test('invalid headers, lengths, filters and queue references fail', () => {
  const codec = { mode: 'ATTRIBUTES', count: 1, byteStride: 4 };
  assert.throws(() => decode(new Uint8Array(37), codec), /stream/);
  assert.throws(() => decode(new Uint8Array(37), { ...codec, count: 2 ** 32 }), /size/);
  assert.throws(() => decode(new Uint8Array([0xa0, 3, ...zeros(35)]), codec), /length/);
  assert.throws(() => attribute([0, 0, 0, 0], 'QUATERNION'), /stride/);
  assert.throws(() => attribute([0, 0, 0, 0], 'OCTAHEDRAL'), /normal/);
  assert.throws(() => attribute([2, 0, 0, 127, ...zeros(8)], 'EXPONENTIAL'), /exponent/);
  assert.throws(() => triangles(3, [0]), /edge/);
  assert.throws(() => triangles(3, [0xfe, 0x10]), /reference/);
  assert.throws(() => triangles(3, [0xff, 0xff, 128, 128, 128]), /delta/);
  assert.throws(() => triangles(3, [0xff, 0xff, 255, 255, 7]), /index/);
  assert.throws(() => triangles(3, [0xf0, 0]), /length/);
});
