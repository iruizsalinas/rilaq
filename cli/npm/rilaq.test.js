import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';

const cli = join(import.meta.dirname, 'rilaq.js');
const exec = promisify(execFile);
const { version } = JSON.parse(fs.readFileSync(join(import.meta.dirname, 'package.json')));
const models = [
  { name: 'ak-47', title: 'AK-47 Assault Rifle', category: 'rifle', version: 1, bytes: 24638964 },
  {
    name: 'model-870',
    title: 'Model 870 Pump Shotgun',
    category: 'shotgun',
    version: 2,
    bytes: 4,
    sockets: ['grip'],
  },
];

async function setup(t, respond) {
  const cwd = fs.mkdtempSync(join(process.cwd(), '.rilaq-'));
  const requests = [];
  const server = createServer((request, response) => {
    const url = request.url.slice(1);
    requests.push(url);
    if (url === 'https://rilaq.com/models.json') response.end(JSON.stringify(models));
    else if (respond) respond(response, url);
    else response.writeHead(404).end();
  });
  t.after(() => {
    server.close();
    fs.rmSync(cwd, { recursive: true, force: true });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}/`;
  const mock = `const send = fetch; globalThis.fetch = (url, init) => send('${origin}' + url, init);`;
  const run = (...args) =>
    exec(process.execPath, ['--import', `data:text/javascript,${encodeURIComponent(mock)}`, cli, ...args], {
      cwd,
      timeout: 5000,
    });
  return { cwd, requests, run };
}

test('help, version and invalid arguments never need the site', async t => {
  const { run, requests } = await setup(t);
  assert.equal((await run()).stdout, (await run('--help')).stdout);
  assert.equal((await run('--version')).stdout, `${version}\n`);
  for (const args of [['list', '--all'], ['delete'], ['download'], ['download', 'ak-47', '--out']]) {
    await assert.rejects(run(...args), { code: 1, stdout: '', stderr: /^[^\n]+\n$/ });
  }
  assert.deepEqual(requests, []);
});

test('list aligns the columns and preserves all fields in JSON', async t => {
  const { run } = await setup(t);
  const { stdout, stderr } = await run('list');
  assert.equal(stderr, '');
  assert.equal(
    stdout,
    'ak-47      AK-47 Assault Rifle     rifle    24.6 MB\n' +
      'model-870  Model 870 Pump Shotgun  shotgun  0.0 MB\n',
  );
  assert.deepEqual(JSON.parse((await run('list', 'PUMP', '--json')).stdout), [models[1]]);
});

test('a misspelling stops the whole download before it starts', async t => {
  const { cwd, run, requests } = await setup(t);
  await assert.rejects(run('download', 'model-870', 'ak47'), {
    code: 1,
    stdout: '',
    stderr: 'No model called "ak47". Did you mean ak-47?\n',
  });
  assert.deepEqual(requests, ['https://rilaq.com/models.json']);
  assert.deepEqual(fs.readdirSync(cwd), []);
});

test('download skips existing files and saves the latest version in the chosen folder', async t => {
  const { cwd, run, requests } = await setup(t, response => response.end('data'));
  const folder = join(cwd, 'my models');
  fs.mkdirSync(folder);
  fs.writeFileSync(join(folder, 'ak-47.glb'), 'mine');
  const { stdout, stderr } = await run('download', 'ak-47', 'AK-47', 'model-870', '--out', folder);
  assert.equal(stderr, '');
  assert.equal(stdout.match(/ak-47\.glb is already there/g).length, 1);
  assert.match(stdout, /https:\/\/rilaq\.com\/license/);
  assert.equal(fs.readFileSync(join(folder, 'ak-47.glb'), 'utf8'), 'mine');
  assert.equal(fs.readFileSync(join(folder, 'model-870.glb'), 'utf8'), 'data');
  assert.deepEqual(fs.readdirSync(folder).sort(), ['ak-47.glb', 'model-870.glb']);
  assert.deepEqual(requests, ['https://rilaq.com/models.json', 'https://rilaq.com/models/model-870/v2.glb']);
});

test('--image saves the picture instead of the model', async t => {
  const { cwd, run, requests } = await setup(t, response => response.end('picture'));
  await run('download', 'model-870', '--image');
  assert.equal(fs.readFileSync(join(cwd, 'model-870.jpg'), 'utf8'), 'picture');
  assert.deepEqual(fs.readdirSync(cwd), ['model-870.jpg']);
  assert.equal(requests.at(-1), 'https://rilaq.com/models/model-870/v2.jpg');
});

test('a broken connection or a short response leaves no files', async t => {
  const { cwd, run } = await setup(t, (response, url) => {
    if (url.includes('ak-47')) response.write('ab', () => response.destroy());
    else response.end('ab');
  });
  await assert.rejects(run('download', 'ak-47'), { code: 1, stdout: '', stderr: /^[^\n]+\n$/ });
  assert.deepEqual(fs.readdirSync(cwd), []);
  await assert.rejects(run('download', 'model-870', '--out', 'models'), {
    code: 1,
    stdout: '',
    stderr: /incomplete/,
  });
  assert.deepEqual(fs.readdirSync(join(cwd, 'models')), []);
});
