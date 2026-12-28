import { createCamera } from './gl/camera.js';
import { createDraw, linkProgram } from './gl/draw.js';
import { createUploader, studioLight } from './gl/textures.js';
import GunWorker from './gun-worker.js?worker&inline';
import { createOrbit } from './orbit.js';
import { createPlayer } from './player.js';

async function prepareGun(gl, size, { model, compact, signal, onProgress }, nextFrame) {
  const limit = Math.min(compact ? 1536 : 4096, gl.getParameter(gl.MAX_TEXTURE_SIZE));
  const upload = createUploader(gl, limit, nextFrame, signal);
  const url = new URL(model, location.href).href;
  const worker = new GunWorker();
  const textures = [];
  let queue = Promise.resolve();
  let abort;

  function enqueue({ i, image, color }) {
    queue = queue
      .then(async () => {
        textures[i] = await upload(image, color);
        worker.postMessage(null);
      })
      .finally(() => image.close());
    return queue;
  }

  try {
    return await new Promise((resolve, reject) => {
      abort = () => reject(signal.reason);
      signal.addEventListener('abort', abort);
      worker.onerror = event => {
        event.preventDefault();
        reject(new Error(event.message));
      };
      worker.onmessageerror = () => reject(new Error('Invalid model message'));
      worker.onmessage = ({ data }) => {
        if (typeof data === 'number') onProgress(data);
        else if (data.error) reject(new Error(data.error));
        else if (data.image) enqueue(data).catch(reject);
        else queue.then(() => resolve({ ...data, textures }), reject);
      };
      worker.postMessage({ url, size, limit, parallel: compact ? 2 : 4 });
    });
  } finally {
    worker.terminate();
    signal.removeEventListener('abort', abort);
  }
}

export async function createViewer(stage, options) {
  const { studio, compact, reduced, signal, onProgress, onPause, onEnd, onLost } = options;
  const { size, light, view } = stage.dataset;
  const maxPixels = compact ? 1.3e6 : 3e6;
  const camera = createCamera(JSON.parse(view));
  const picture = stage.querySelector('.picture');
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!gl) throw new Error('WebGL 2 is not available');
  const maxSide = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
  let observer, frame, pending, resume, last, lastBox, tall, folded;
  canvas.addEventListener('webglcontextlost', onLost);
  signal.addEventListener('abort', () => {
    observer?.disconnect();
    cancelAnimationFrame(frame);
    cancelAnimationFrame(pending);
    resume?.();
    canvas.removeEventListener('webglcontextlost', onLost);
    canvas.remove();
    if (!gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
  });

  // Give the driver the time spent loading the model to compile the shaders.
  const program = linkProgram(gl);
  let lit = false;
  const lightReady = fetch(studio, { signal }).then(async response => {
    if (!response.ok) throw new Error('Studio request failed ' + response.status);
    await studioLight(gl, await response.arrayBuffer(), signal);
    lit = true;
    if (pending) onPause();
  });

  // The worker can stop after the last byte. Pause its timer only while waiting for a frame.
  async function uploadFrame() {
    if (lit) onPause();
    await nextFrame();
    onProgress();
  }
  const [gun] = await Promise.all([prepareGun(gl, Number(size), options, uploadFrame), lightReady]);
  signal.throwIfAborted();
  onPause();
  const names = new Set(gun.animations.map(clip => clip.name));
  for (const button of document.querySelectorAll('[data-clip]')) {
    if (!names.has(button.dataset.clip)) throw new Error('Missing clip ' + button.dataset.clip);
  }
  const player = createPlayer(gun, onEnd);
  const render = createDraw(gl, program, gun, camera, Number(light));
  const orbit = createOrbit(canvas, camera.orbit, reduced, wake);
  picture.append(canvas);

  // Uploads and the fence wait one at a time. A cached page may never get another frame.
  async function nextFrame() {
    signal.throwIfAborted();
    await new Promise(resolve => {
      resume = resolve;
      pending = requestAnimationFrame(resolve);
    });
    pending = resume = null;
    if (signal.aborted || gl.isContextLost()) throw new Error('Viewer closed');
  }

  function wake(restart = false) {
    if (!frame || restart) last = performance.now();
    frame ??= requestAnimationFrame(draw);
  }

  function draw(time) {
    const dt = Math.max(0, time - last) / 1000;
    last = time;
    const playing = player.update(dt, orbit.swinging());
    // A folded stock stays up until the next clip swings it back.
    if (!playing && !folded) tall = false;
    if (!tall && !player.gliding()) orbit.makeRoom(false);
    const turning = orbit.update(dt);
    render();
    frame = playing || turning ? requestAnimationFrame(draw) : null;
  }

  function resize() {
    const box = canvas.getBoundingClientRect();
    const { width, height } = box;
    if (!width || !height) return;
    const density = Math.min(2, Math.max(1.5, devicePixelRatio));
    const sideLimit = maxSide / Math.max(width, height);
    const ratio = Math.min(density, Math.sqrt(maxPixels / (width * height)), sideLimit);
    const w = Math.round(width * ratio);
    const h = Math.round(height * ratio);
    const same = canvas.width === w && canvas.height === h;
    if (same && lastBox?.width === width && lastBox.height === height) return;
    lastBox = box;
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    gl.viewport(0, 0, w, h);
    camera.frame(box, picture.getBoundingClientRect());
    // Resizing clears the canvas. Waiting a frame would show it empty.
    render();
  }

  function play(clip, far, high) {
    player.play(clip, orbit.face(far));
    orbit.makeRoom(high || tall);
    tall = high;
    folded = clip.endsWith('_fold');
    // A pending frame can include a long pause before the button was pressed.
    wake(true);
  }

  function watchDensity() {
    const query = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
    query.addEventListener('change', watchDensity, { once: true, signal });
    resize();
  }

  function reset() {
    player.play('idle');
    orbit.reset();
  }

  resize();
  // Wait for the first draw without blocking on the driver.
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!fence) throw new Error('Could not start WebGL drawing');
  gl.flush();
  do {
    await nextFrame();
  } while (gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.UNSIGNALED);
  gl.deleteSync(fence);
  if (gl.getError()) throw new Error('WebGL failed to draw the model');
  observer = new ResizeObserver(resize);
  observer.observe(stage);
  watchDensity();
  return { canvas, play, reset };
}
