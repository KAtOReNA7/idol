import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {normalizePath} from 'vite';

// Research evidence stays in the authoritative JSON. Client renderers need the
// precise relationships, public labels, source links and image geometry only.
function fields(row, names) {
  return Object.fromEntries(names.filter(name => Object.hasOwn(row, name)).map(name => [name, row[name]]));
}
function credit(row) {
  return fields(row, ['workId', 'videoId', 'groupId', 'memberIds', 'kind', 'label', 'sourceUrl']);
}
function recognition(row) {
  return {
    ...fields(row, ['workId', 'videoId', 'groupId', 'groupName']),
    portraits: row.portraits.map(p => fields(p, [
      'memberId', 'src', 'originalSrc', 'width', 'height', 'objectPosition', 'sourceCrop', 'label', 'sourceUrl', 'photoKind',
    ])),
  };
}

const imported = 'imported-work-credits-and-portraits.json';
// These imports belong to portrait selectors. The artist pages that also
// import the same files still receive their full releases and other content.
const portraitInputs = [
  ...['cherrybullet', 'weeekly', 'rocketpunch', 'fromis9', 'everglow', 'izone'].map(slug => [
    slug + '-photos', slug + '-public.json', data => ({
      group: {id: data.group.id},
      members: data.members.map(member => fields(member, ['id', 'image', 'photoLabel', 'photoDate'])),
      sources: {profile: data.sources?.profile},
    }),
  ]),
  ...['tracer', 'witchx', 'spia', 'vvup'].map(slug => [
    slug + '-photos', slug + '-artist.json', data => ({
      groupId: data.groupId,
      portraits: Object.fromEntries(Object.entries(data.portraits).map(([id, row]) => [id, fields(row, ['image', 'stageName'])])),
    }),
  ]),
  ['vvup-photos', 'vvup-review-supplements.json', data => ({
    assets: data.assets.filter(row => row.kind === 'member').map(row => fields(row, ['kind', 'memberId', 'stageName', 'url'])),
  })],
  ['itzy-photos', 'itzy-artist.json', data => ({memberVisuals: data.memberVisuals, groupId: data.groupId})],
  ['idle-photos', 'runtime/idle-design-public.json', data => ({
    members: data.members.map(row => fields(row, ['id', 'profileListed', 'imageKey'])),
    assets: Object.fromEntries(data.members.filter(row => data.assets[row.imageKey])
      .map(({imageKey}) => [imageKey, {src: data.assets[imageKey].src}])),
  })],
  ...['ive', 'illit'].map(slug => [
    'components/seven-redesign/journal-portrait', slug + '-artist.json', data => ({memberVisuals: data.memberVisuals}),
  ]),
];
const inputs = [
  ...portraitInputs,
  ['public-work-credits', 'public-work-credits.json', data => ({records: data.records.map(credit)})],
  ['public-work-credits', imported, data => ({credits: data.credits.map(credit)})],
  ['public-work-recognition', 'public-work-recognition.json', data => ({records: data.records.map(recognition)})],
  ['public-work-recognition', imported, data => ({recognition: data.recognition.map(recognition)})],
  ['public-group-recognition', 'public-group-recognition.json', data => ({works: data.works, groups: data.groups.map(recognition)})],
];

export function workCreditDisplay() {
  const lookups = new Map();
  const projections = new Map();
  return {
    name: 'work-credit-display',
    apply: 'build',
    enforce: 'pre',
    applyToEnvironment: environment => environment.name === 'client',
    configResolved({root}) {
      for (const [model, name, project] of inputs) {
        const importer = normalizePath(path.resolve(root, model.includes('/') ? model : 'lib/idol/' + model) + '.ts');
        const file = normalizePath(path.resolve(root, 'data', name));
        const id = '\0idol:work-credit-display/' + model + '/' + name;
        for (const source of [file, '@/data/' + name]) lookups.set(importer + '\0' + source, id);
        projections.set(id, {file, project});
      }
    },
    resolveId(source, importer) {
      if (!importer || !source.endsWith('.json')) return;
      const file = source.startsWith('.') ? path.resolve(path.dirname(importer), source) : source;
      return lookups.get(normalizePath(importer) + '\0' + normalizePath(file));
    },
    async load(id) {
      const entry = projections.get(id);
      if (!entry) return;
      this.addWatchFile(entry.file);
      return JSON.stringify(entry.project(JSON.parse(await readFile(entry.file, 'utf8'))));
    },
  };
}
