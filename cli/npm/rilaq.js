#!/usr/bin/env node

import { createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { json } from 'node:stream/consumers';
import { pipeline } from 'node:stream/promises';
import { parseArgs } from 'node:util';

const help = `Free 3D gun models for games from rilaq.com

  rilaq list [word]          Show all models, or those that match a word
  rilaq download <name>...   Download one or more models

  --image          Download the picture of the model instead
  --out <folder>   Where to save, instead of the current folder
  --json           Print the list as JSON, with all details
  --help           Show this help
  --version        Show the version`;

const options = {
  image: { type: 'boolean' },
  out: { type: 'string', default: '.' },
  json: { type: 'boolean' },
  help: { type: 'boolean' },
  version: { type: 'boolean' },
};

const controller = new AbortController();
const stop = reason => controller.abort(new Error(reason));

async function* get(path) {
  const timer = setTimeout(stop, 30_000, 'The connection to rilaq.com timed out.');
  try {
    const response = await fetch(`https://rilaq.com/${path}`, { signal: controller.signal });
    if (!response.ok) throw new Error(`rilaq.com answered with status ${response.status} for ${path}.`);
    for await (const chunk of response.body) {
      timer.refresh();
      yield chunk;
    }
  } catch (error) {
    // What fetch throws when the network fails.
    if (error instanceof TypeError) throw new Error('The connection to rilaq.com failed.');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

const words = text => text.toLowerCase().match(/[a-z]+|\d+/g) ?? [];

// A match begins with a word, so "ump" does not find "pump", and "ak47" finds "AK-47".
function search(models, text) {
  const query = words(text).join('');
  return models.filter(({ name, title, category }) => {
    const parts = words(`${name} ${title} ${category}s`);
    return parts.some((_, i) => parts.slice(i).join('').startsWith(query));
  });
}

function table(models) {
  const rows = models.map(model => [
    model.name,
    model.title,
    model.category,
    `${(model.bytes / 1e6).toFixed(1)} MB`,
  ]);
  const widths = rows[0].map((_, i) => Math.max(...rows.map(row => row[i].length)));
  const line = row =>
    row
      .map((cell, i) => cell.padEnd(widths[i]))
      .join('  ')
      .trimEnd();
  return rows.map(line).join('\n');
}

function find(models, name) {
  const model = models.find(model => model.name === name.toLowerCase());
  if (model) return model;
  const similar = search(models, name).map(model => model.name);
  const hint = similar.length ? `Did you mean ${similar.join(', ')}?` : 'See all names with "rilaq list".';
  throw new Error(`No model called "${name}". ${hint}`);
}

async function download({ name, version, bytes }, type, folder) {
  const file = join(folder, `${name}.${type}`);
  if (existsSync(file)) return console.log(`${file} is already there.`);

  // Two downloads of the same model must not share a file.
  const part = `${file}.${process.pid}.part`;
  const output = createWriteStream(part);
  const progress =
    process.stderr.isTTY &&
    type === 'glb' &&
    setInterval(() => {
      const percent = Math.floor((output.bytesWritten / bytes) * 100);
      process.stderr.write(`\rDownloading ${name}.glb  ${percent}%`);
    }, 200);
  try {
    await pipeline(get(`models/${name}/v${version}.${type}`), output);
    if (type === 'glb' && output.bytesWritten !== bytes)
      throw new Error(`The download of ${name}.glb was incomplete.`);
    renameSync(part, file);
  } finally {
    clearInterval(progress);
    if (progress) process.stderr.write('\r\x1b[K');
    rmSync(part, { force: true });
  }
  console.log(`Saved ${file}.`);
}

async function main() {
  const { values, positionals } = parseArgs({ options, allowPositionals: true });
  const [command, ...names] = positionals;
  if (values.version) {
    const { version } = JSON.parse(readFileSync(join(import.meta.dirname, 'package.json')));
    return console.log(version);
  }
  if (values.help || !command) return console.log(help);
  if (command !== 'list' && command !== 'download') {
    throw new Error(`Unknown command "${command}". See "rilaq --help".`);
  }
  if (command === 'download' && !names.length) throw new Error('Which model? See "rilaq list".');

  const models = await json(get('models.json'));
  if (command === 'list') {
    const matches = search(models, names.join(' '));
    if (values.json) console.log(JSON.stringify(matches, null, 2));
    else console.log(matches.length ? table(matches) : 'No model matches.');
    return;
  }

  const selected = new Set(names.map(name => find(models, name)));
  mkdirSync(values.out, { recursive: true });
  for (const model of selected) await download(model, values.image ? 'jpg' : 'glb', values.out);
  console.log(
    "Free to use in your games. Don't share or sell the models themselves: https://rilaq.com/license",
  );
}

process.once('SIGINT', () => stop('Canceled.'));
try {
  await main();
} catch (error) {
  console.error(error.syscall ? `Could not save the file. ${error.message}` : error.message);
  controller.abort();
  process.exitCode = 1;
}
