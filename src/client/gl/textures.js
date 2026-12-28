const bitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };

function pixels(image, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, width, height);
  return context.getImageData(0, 0, width, height).data;
}

export async function studioLight(gl, buffer, signal) {
  // The BRDF and diffuse cube are followed by five ranges and a WebP strip of the sharper levels.
  const table = new Uint16Array(buffer, 0, 16 * 16 * 2);
  const diffuse = new Uint16Array(buffer, table.byteLength, 6 * 8 * 8);
  const ranges = new Uint16Array(buffer, table.byteLength + diffuse.byteLength, 10);
  const bytes = new Uint8Array(buffer, ranges.byteOffset + ranges.byteLength);
  const blob = new Blob([bytes], { type: 'image/webp' });
  const image = await createImageBitmap(blob, bitmapOptions);
  let source;
  try {
    signal.throwIfAborted();
    if (image.width !== 1536 || image.height !== 496) throw new Error('Invalid studio light');
    source = pixels(image, image.width, image.height);
  } finally {
    image.close();
  }

  gl.activeTexture(gl.TEXTURE3);
  const cube = gl.TEXTURE_CUBE_MAP;
  gl.bindTexture(cube, gl.createTexture());
  gl.texStorage2D(cube, 6, gl.R16F, 256, 256);
  gl.texParameteri(cube, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const data = new Uint16Array(256 * 256);
  let top = 0;
  for (let level = 0; level < 5; level++) {
    const size = 256 >> level;
    const low = ranges[level * 2];
    const step = ranges[level * 2 + 1];
    for (let face = 0; face < 6; face++) {
      const side = gl.TEXTURE_CUBE_MAP_POSITIVE_X + face;
      let index = 0;
      for (let y = top; y < top + size; y++) {
        const start = y * 1536 + face * size;
        for (let x = 0; x < size; x++) data[index++] = low + step * source[(start + x) * 4];
      }
      gl.texSubImage2D(side, level, 0, 0, size, size, gl.RED, gl.HALF_FLOAT, data);
    }
    top += size;
  }
  for (let face = 0; face < 6; face++) {
    const side = gl.TEXTURE_CUBE_MAP_POSITIVE_X + face;
    gl.texSubImage2D(side, 5, 0, 0, 8, 8, gl.RED, gl.HALF_FLOAT, diffuse, face * 64);
  }

  const map = gl.TEXTURE_2D;
  gl.activeTexture(gl.TEXTURE4);
  gl.bindTexture(map, gl.createTexture());
  gl.texImage2D(map, 0, gl.RG16F, 16, 16, 0, gl.RG, gl.HALF_FLOAT, table);
  gl.texParameteri(map, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(map, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(map, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.activeTexture(gl.TEXTURE0);
}

export function createUploader(gl, size, nextFrame, signal) {
  const ext = gl.getExtension('EXT_texture_filter_anisotropic');
  const anisotropy = ext && Math.min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT));
  const map = gl.TEXTURE_2D;

  return async (image, color) => {
    await nextFrame();
    const format = color ? gl.SRGB8_ALPHA8 : gl.RGBA8;
    const texture = gl.createTexture();
    gl.bindTexture(map, texture);
    if (image.width !== image.height) throw new Error('Expected square material maps');
    // Some mobile browsers ignore the resize options on createImageBitmap.
    if (image.width > size) {
      const bytes = new Uint8Array(pixels(image, size, size).buffer);
      gl.texImage2D(map, 0, format, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    } else if (image.width > 2048 && 'userAgentData' in navigator && globalThis.scheduler?.postTask) {
      // In strips, so that input and painting can run in between. Only Chromium gains by it:
      // Firefox clears the whole map first and takes twice as long.
      const { width } = image;
      gl.texStorage2D(map, 1 + Math.floor(Math.log2(width)), format, width, width);
      const rows = 512;
      for (let y = 0; y < width; y += rows) {
        if (y) await scheduler.postTask(() => {}, { signal });
        gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y);
        gl.texSubImage2D(map, 0, 0, y, width, Math.min(rows, width - y), gl.RGBA, gl.UNSIGNED_BYTE, image);
        gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
      }
    } else gl.texImage2D(map, 0, format, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.texParameteri(map, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (ext) gl.texParameterf(map, ext.TEXTURE_MAX_ANISOTROPY_EXT, anisotropy);
    gl.generateMipmap(map);
    return texture;
  };
}
