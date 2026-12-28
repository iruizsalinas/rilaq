const delta = n => (n >>> 1) ^ -(n & 1);

function check(ok, part) {
  if (!ok) throw new Error('Invalid or unsupported mesh ' + part);
}

function attributes(source, count, stride) {
  // The tail holds the starting value of each byte column, padded on the left.
  const end = source.length - Math.max(32, stride);
  const block = Math.min(256, 8192 / stride);
  check(source[0] === 0xa0 && end >= 1 + stride * Math.ceil(count / 64), 'attribute stream');
  const previous = new Uint8Array(source.subarray(-stride));
  const data = new Uint8Array(count * stride);
  let at = 1;

  for (let first = 0; first < count; first += block) {
    const size = Math.min(count - first, block);
    const groups = Math.ceil(size / 16);
    for (let column = 0; column < stride; column++) {
      const header = at;
      at += Math.ceil(groups / 4);
      let value = previous[column];

      // A two-bit code per group selects zero, two, four or eight bits per delta.
      for (let group = 0; group < groups; group++) {
        check(at <= end, 'attribute length');
        const code = (source[header + (group >> 2)] >> (2 * (group & 3))) & 3;
        const start = group * 16;
        const length = Math.min(16, size - start);
        let out = (first + start) * stride + column;
        if (code === 0) {
          if (!value) continue;
          for (let i = 0; i < length; i++, out += stride) data[out] = value;
        } else if (code === 3) {
          for (let i = 0; i < length; i++, out += stride) {
            value += delta(source[at + i]);
            data[out] = value;
          }
          at += 16;
        } else {
          // An all-ones field takes a full byte after the group, even in the final padding.
          const bits = code * 2;
          const mask = (1 << bits) - 1;
          const packed = at;
          at += bits * 2;
          for (let i = 0; i < 16; i++) {
            const bit = i * bits;
            const shift = 8 - bits - (bit & 7);
            let d = (source[packed + (bit >> 3)] >> shift) & mask;
            if (d === mask) d = source[at++];
            if (i < length) {
              value += delta(d);
              data[out] = value;
              out += stride;
            }
          }
        }
      }
      previous[column] = value;
    }
  }
  check(at === end, 'attribute length');
  return data;
}

function triangles(source, count) {
  // One code per triangle, then extra bytes, then a table of common vertex pairs.
  let at = 1 + count / 3;
  const table = source.length - 16;
  check(source[0] === 0xe1 && at <= table, 'triangle stream');
  const data = new Uint16Array(count);
  const vertices = new Uint16Array(16);
  const edges = new Uint16Array(32);
  let vertex = 0;
  let edge = 0;
  let next = 0;
  let last = 0;

  function push(index) {
    check(index >= 0 && index < 65535, 'vertex index');
    vertices[vertex++ & 15] = index;
    return index;
  }

  function connect(a, b) {
    edges[edge++ & 31] = a;
    edges[edge++ & 31] = b;
  }

  // A delta between two unsigned 16-bit indices fits in three seven-bit groups.
  function explicit() {
    let n = 0;
    for (let shift = 0; shift <= 14; shift += 7) {
      check(at < table, 'index length');
      const byte = source[at++];
      n |= (byte & 127) << shift;
      if (byte < 128) {
        last += delta(n);
        return push(last);
      }
    }
    throw new Error('Invalid mesh index delta');
  }

  function recent(distance) {
    check(distance <= vertex, 'vertex reference');
    return vertices[(vertex - distance) & 15];
  }

  for (let i = 0; i < count; i += 3) {
    const code = source[1 + i / 3];
    const high = code >> 4;
    const low = code & 15;
    let a, b, c;
    if (high < 15) {
      const pair = edge - 2 * (high + 1);
      check(pair >= 0, 'edge reference');
      a = edges[pair & 31];
      b = edges[(pair + 1) & 31];
      if (low === 0) c = push(next++);
      else if (low < 13) c = recent(low + 1);
      else if (low === 15) c = explicit();
      else {
        last += low === 13 ? -1 : 1;
        c = push(last);
      }
    } else {
      check(low < 14 || at < table, 'vertex pair');
      const pair = low < 14 ? source[table + low] : source[at++];
      if (low >= 14 && pair === 0) next = 0;
      // Resolve both distances before adding any vertices to the queue.
      const second = pair >> 4;
      const third = pair & 15;
      const limit = low < 14 ? 15 : 14;
      if (second && second <= limit) b = recent(second);
      if (third && third <= limit) c = recent(third);
      a = low === 15 ? explicit() : push(next++);
      if (b === undefined) b = second ? explicit() : push(next++);
      if (c === undefined) c = third ? explicit() : push(next++);
      connect(b, a);
    }
    connect(c, b);
    connect(a, c);
    data[i] = a;
    data[i + 1] = b;
    data[i + 2] = c;
  }
  check(at === table, 'triangle length');
  return new Uint8Array(data.buffer);
}

function normals(data) {
  for (let i = 0; i < data.length; i += 4) {
    let x = data[i];
    let y = data[i + 1];
    const range = data[i + 2];
    check(range > 0 && Math.abs(x) <= range && Math.abs(y) <= range, 'normal');
    const z = range - Math.abs(x) - Math.abs(y);
    if (z < 0) {
      x += x < 0 ? -z : z;
      y += y < 0 ? -z : z;
    }
    const scale = 127 / Math.sqrt(x * x + y * y + z * z);
    data[i] = x * scale + (x < 0 ? -0.5 : 0.5);
    data[i + 1] = y * scale + (y < 0 ? -0.5 : 0.5);
    data[i + 2] = z * scale + (z < 0 ? -0.5 : 0.5);
  }
}

const f = Math.fround;
const square = x => f(x * x);

// Quantize in single precision, rounding halfway values to the even integer.
function quantize(x) {
  const value = f(x);
  const n = Math.round(value);
  return n % 2 && n - value === 0.5 ? n - 1 : n;
}

function rotations(data) {
  for (let i = 0; i < data.length; i += 4) {
    const x = data[i];
    const y = data[i + 1];
    const z = data[i + 2];
    const tag = data[i + 3];
    const range = tag | 3;
    check(range > 0 && Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) <= range, 'rotation range');
    const scale = f((f(Math.SQRT1_2) * 32767) / range);
    // The low two bits locate the omitted (largest) component of the unit quaternion.
    const sum = f(square(x) + f(square(y) + square(z)));
    const rest = f(2 * square(range) - sum);
    check(rest >= 0, 'rotation');
    const w = f(Math.sqrt(rest));
    data[i + (tag & 3)] = quantize(w * scale);
    data[i + ((tag + 1) & 3)] = quantize(x * scale);
    data[i + ((tag + 2) & 3)] = quantize(y * scale);
    data[i + ((tag + 3) & 3)] = quantize(z * scale);
  }
}

function exponents(buffer) {
  const words = new Int32Array(buffer);
  const values = new Float32Array(buffer);
  let exp, scale;
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    if (word >> 24 !== exp) {
      exp = word >> 24;
      scale = 2 ** exp;
    }
    values[i] = ((word << 8) >> 8) * scale;
    check(Number.isFinite(values[i]), 'exponent');
  }
}

export function decode(source, { mode, count, byteStride: stride, filter = 'NONE' }) {
  check(Number.isInteger(count) && count > 0 && Number.isInteger(stride), 'layout');
  check(count * stride <= 16 * 1024 * 1024, 'size');
  if (mode === 'TRIANGLES') {
    check(stride === 2 && count % 3 === 0 && filter === 'NONE', 'triangles');
    return triangles(source, count);
  }
  check(mode === 'ATTRIBUTES', 'mode');
  if (filter === 'NONE') check([4, 8, 64].includes(stride), 'stride');
  else if (filter === 'OCTAHEDRAL') check(stride === 4, 'normal stride');
  else if (filter === 'QUATERNION') check(stride === 8, 'rotation stride');
  else check(filter === 'EXPONENTIAL' && stride === 12, 'filter');
  const data = attributes(source, count, stride);
  if (filter === 'OCTAHEDRAL') normals(new Int8Array(data.buffer));
  if (filter === 'QUATERNION') rotations(new Int16Array(data.buffer));
  if (filter === 'EXPONENTIAL') exponents(data.buffer);
  return data;
}
