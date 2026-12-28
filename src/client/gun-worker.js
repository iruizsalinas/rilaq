import { loadGun } from './gun-loader.js';

const fail = error => postMessage({ error: error.message || 'Model loading failed' });

async function start({ url, size, limit, parallel }) {
  const { images, ...gun } = await loadGun(url, size, share => postMessage(share));
  const color = new Set(gun.parts.map(part => part.material.maps[0]));
  const options = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  if (limit < 4096) {
    Object.assign(options, { resizeWidth: limit, resizeHeight: limit, resizeQuality: 'high' });
  }

  let next = 0;
  let remaining = images.length;

  async function decode(i) {
    const blob = new Blob([images[i]], { type: 'image/webp' });
    const image = await createImageBitmap(blob, options);
    postMessage({ i, image, color: color.has(i) }, [image]);
    if (--remaining === 0) send(gun);
  }

  // Each completed upload makes room for one more bitmap.
  function more() {
    if (next < images.length) decode(next++).catch(fail);
  }
  self.onmessage = more;
  for (let i = 0; i < parallel; i++) more();
}

function send(gun) {
  const buffers = new Set();
  for (const { indices, attributes } of gun.parts) {
    buffers.add(indices.data.buffer);
    for (const a of attributes) buffers.add(a.data.buffer);
  }
  postMessage(gun, [...buffers]);
}

self.onmessage = event => start(event.data).catch(fail);
