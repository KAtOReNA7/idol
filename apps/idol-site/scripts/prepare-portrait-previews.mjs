// Run from apps/idol-site. Only missing previews are written, never originals.
import {readFile, mkdir, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {deliverySources} from './asset-delivery-sources.mjs';

const prefix = '/artist/portrait-previews/';

export async function readPortraitInputs() {
  const load = async file => JSON.parse(await readFile(new URL(file, import.meta.url), 'utf8'));
  const sources = new Map();
  for (const [name] of deliverySources) {
    const delivery = await load('../data/' + name + '-asset-delivery.json');
    for (const row of delivery.assets) sources.set(row.path, row);
  }
  return {
    root: fileURLToPath(new URL('../public/', import.meta.url)),
    plan: await load('../data/mv-portrait-previews.json'),
    restricted: (await load('./udtt-private-build-assets-manifest.json')).files,
    sources,
  };
}

function previewJobs({plan, sources, restricted}) {
  const denied = new Set(restricted.flatMap(row => [row.path, row.sha256]));
  const allowed = file => {
    const row = sources.get(file);
    return row?.delivery === 'remote' && !denied.has(file) && !denied.has(row.sha256)
      && /^\/artist\/(?:[\w.-]+\/)*[\w.-]+$/.test(file) && !/udtt|\.\./i.test(file);
  };
  const targets = new Map();
  const reuse = [];
  for (const [src, value] of Object.entries(plan)) {
    if (!allowed(src) || !/\.(?:jpg|png)$/i.test(src)) throw Error('Unexpected source ' + src);
    if (typeof value === 'string') {
      reuse.push([src, value]);
      continue;
    }
    if (!Array.isArray(value) || value.length !== 2 || value.some(n => !Number.isSafeInteger(n) || n < 1)) {
      throw Error('Invalid dimensions ' + src);
    }
    const file = prefix + path.posix.basename(src) + '.webp';
    if (targets.has(file)) throw Error('Duplicate target ' + file);
    targets.set(file, {file, src, width: value[0], height: value[1], aliases: [], generate: true});
  }
  for (const [src, file] of reuse) {
    const job = targets.get(file);
    if (job?.generate) {
      if (sources.get(job.src).sha256 !== sources.get(src).sha256) throw Error('Nonidentical originals ' + src);
      job.aliases.push(src);
    } else {
      if (!allowed(file) || !file.endsWith('.webp') || file.startsWith(prefix) || job) {
        throw Error('Unapproved existing preview ' + file);
      }
      targets.set(file, {file, src, width: 480, height: 640, aliases: [], generate: false});
    }
  }
  return {targets, reused: reuse.length};
}

// A matching width and height alone would also accept another member's photo.
// Compare entire frames in sRGB, suppressing invisible RGB beneath transparency.
async function compareFrames(raw, buffer, file) {
  const grid = image => sharp(image).toColourspace('srgb').resize(48, 48, {fit: 'fill'}).ensureAlpha().raw().toBuffer();
  const [a, b] = await Promise.all([grid(raw), grid(buffer)]);
  let rgb = 0, alpha = 0;
  for (let i = 0; i < a.length; i += 4) {
    const x = a[i + 3], y = b[i + 3];
    alpha += Math.abs(x - y);
    for (let k = i; k < i + 3; k++) rgb += Math.abs(a[k] * x - b[k] * y) / 255;
  }
  const rgbError = rgb / (a.length / 4 * 3), alphaError = alpha / (a.length / 4);
  // The approved sample peaks at 4.62 / 255. Leave headroom for codec rounding.
  if (rgbError > 8 || alphaError > 2) throw Error('Preview differs from original ' + file);
  return {rgbError, alphaError};
}

async function transparent(buffer, meta) {
  return Boolean(meta.hasAlpha) && !(await sharp(buffer).stats()).isOpaque;
}

export async function preparePortraitPreviews(inputs, {write = false} = {}) {
  const {root, sources} = inputs;
  const {targets, reused} = previewJobs(inputs);
  const totals = {created: 0, generated: 0, reused, bytes: 0, unique: targets.size, uniqueBytes: 0};
  const rows = [];
  const local = file => path.join(root, file);
  async function verifiedFile(file) {
    const raw = await readFile(local(file));
    const expected = sources.get(file);
    if (raw.length !== expected.bytes || createHash('sha256').update(raw).digest('hex') !== expected.sha256) {
      throw Error('File differs from the delivery manifest ' + file);
    }
    return raw;
  }
  async function check({file, src, width, height, aliases, generate}) {
    // Check every physical copy before trusting a shared preview.
    for (const alias of aliases) await verifiedFile(alias);
    const raw = await verifiedFile(src);
    const meta = await sharp(raw).metadata();
    if (!['png', 'jpeg'].includes(meta.format) || width > meta.width || height > meta.height ||
        (meta.orientation ?? 1) !== 1 || (meta.pages ?? 1) !== 1) {
      throw Error('Unexpected image geometry ' + src);
    }
    let buffer, missing = false;
    try {
      buffer = generate ? await readFile(local(file)) : await verifiedFile(file);
    } catch (e) {
      if (e.code !== 'ENOENT' || !write || !generate) throw e;
      missing = true;
      // Keep the entire frame. Existing source crops use original-pixel coordinates.
      buffer = await sharp(raw).resize({width, height, fit: 'outside', withoutEnlargement: true})
        .webp({quality: 90, alphaQuality: 100, smartSubsample: true, effort: 5}).toBuffer();
    }
    const card = await sharp(buffer).metadata();
    const ratioError = Math.abs(card.width * meta.height - card.height * meta.width) / Math.max(meta.width, meta.height);
    if (card.format !== 'webp' || (card.pages ?? 1) !== 1 || (card.orientation ?? 1) !== 1 ||
        card.width < width || card.height < height || card.width > meta.width || card.height > meta.height ||
        (generate && card.width !== width && card.height !== height) || ratioError > 1 ||
        buffer.length >= raw.length) throw Error('Invalid preview ' + file);
    const hasTransparency = await transparent(raw, meta);
    if (hasTransparency !== await transparent(buffer, card)) throw Error('Changed transparency ' + file);
    const errors = await compareFrames(raw, buffer, file);
    if (missing) {
      await writeFile(local(file), buffer, {flag: 'wx'});
      totals.created++;
    }
    if (generate) {
      totals.generated++;
      totals.bytes += buffer.length;
    }
    totals.uniqueBytes += buffer.length;
    rows.push({src, file, aliases, generate, bytes: buffer.length, width: card.width, height: card.height,
      ratioError, sourceAlpha: Boolean(meta.hasAlpha), hasTransparency, ...errors});
  }
  if (write) await mkdir(local(prefix), {recursive: true});
  const work = targets.values();
  await Promise.all([1, 2, 3].map(async () => {
    for (const job of work) await check(job);
  }));
  return {totals, rows: rows.sort((a, b) => a.file.localeCompare(b.file))};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  sharp.cache(false);
  sharp.concurrency(2);
  const result = await preparePortraitPreviews(await readPortraitInputs(), {write: process.argv.includes('--write-missing')});
  console.log(JSON.stringify(process.argv.includes('--details') ? result : result.totals));
}
