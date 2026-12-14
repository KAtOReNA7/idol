const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const React = require('react');
const {parse} = require('next/dist/compiled/node-html-parser');
const sharp = require('sharp');
const {renderToStaticMarkup} = require('react-dom/server');
const {MvIdentityPhoto, mvRecognitionEdition} = require('./helpers/image-dependency-loader.cjs').imageDependency('@/components/mv-identity-photo');
const editions = require('../data/mv-recognition-editions.json');
const media = require('../data/mv-public-media.json');

// The review sheets name exact publisher posts and image IDs. The fixture freezes
// pre-change relationships and approved card sizes, so no expectation is read
// from the new edition registry or from files copied into public/.
const december = require('./fixtures/mv-editions-20261214.json');
function reviewSheet(file) {
  const raw = fs.readFileSync(path.join(__dirname, '../../../docs/codex/evidence/20261214-portraits', file), 'utf8');
  // These fixed sheets contain no quoted fields. Reject changed delimiters.
  assert.doesNotMatch(raw, /"/);
  const [header, ...rows] = raw.trim().split(/\r?\n/).map(line => line.split(','));
  return rows.map(values => {
    assert.equal(values.length, header.length, file);
    return Object.fromEntries(header.map((key, index) => [key, values[index]]));
  });
}
const originals = reviewSheet('portrait-review.csv');
const additions = reviewSheet('outside-baseline.csv');
const hannSecondSet = reviewSheet('hann-concept-2.csv');
const promisePhotos = reviewSheet('promise-photos.csv');
const reviewed = [...originals.filter(row => !['HANN (Alone)', 'Promise'].includes(row['作品'])), ...additions, ...hannSecondSet, ...promisePhotos];
const releaseKey = row => [row.workId, row.videoId, row.memberId].join('/');
const byIdentity = new Map(reviewed.map(row => [releaseKey(row), row]));
const retainedOriginals = {
  'rec28ldfRTrCnq/rec28ldbniBg3b': {
    name: 'JiYeon', original: '/artist/mv-identity-batch-s-20261027/identities/triples-67ad85556f959a.jpg',
    sourceUrl: 'https://x.com/triplescosmos/status/1846476176241328189', dimensions: [3000, 2021],
  },
  'rec28ldfRTrCnq/rec28ldbniBeQA': {
    name: 'Xinyu', original: '/artist/mv-identity-batch-s-20261027/identities/triples-3d39fd1cc3e7b1.jpg',
    sourceUrl: 'https://x.com/triplescosmos/status/1846204391533302142', dimensions: [3000, 2021],
  },
  'recvxyOz5XGYPC/recvxyICzHdvGf': {
    name: 'SOOJIN', original: '/artist/mv-identity-batch-q-20261027/identities/i-dle-6a45c6877617dd.jpg',
    sourceUrl: 'https://dbkpop.com/2020/06/29/gi-dle-2nd-japanese-mini-album-oh-my-god-teaser-photos-hq-hd/',
    dimensions: [1440, 2048], label: '2020 日版《Oh my god》· 跨期认人照',
  },
};
function approvedCards(work) {
  return work.ratings.flatMap(({member, memberId, cardBytes: bytes}) => {
    if (!bytes) return [];
    const key = releaseKey({...work, memberId});
    const row = byIdentity.get(key);
    const retained = retainedOriginals[work.workId + '/' + memberId];
    const name = retained?.name ?? row?.['成员'];
    assert.equal(name, member, key);
    const base = '/artist/recognition-editions/' + work.slug + '/' + work.prefix + '-';
    return [{
      memberId, name, bytes, row, retained,
      preview: base + name.toLowerCase().replace(/[ :]/g, '-') + '.card.webp',
      label: retained?.label ?? work.label,
      original: retained?.original ?? row['官方原图URL'] ?? row['原图URL'],
      sourceUrl: retained?.sourceUrl ?? row['官帖与图序'] ?? row['官帖与图序或核查入口'],
    }];
  });
}

const genieOriginal = (issue, file) =>
  `https://image.genie.co.kr/Y/IMAGE/IMG_MUZICAT/IV2/Genie_Magazine/${issue}/Mgz_Sub_IMG_${file}.jpg/dims/resize/Q_80,0`;
const invincibleMembers = [
  {memberId: 'rec28ldbniBdrJ', name: 'chaeyeon', number: 4, post: '1705597936263217510', mediaId: 'F6t95iLakAAd0G5'},
  {memberId: 'rec28ldbniBdjB', name: 'jiwoo', number: 3, post: '1704873196632301721', mediaId: 'F6jj1iGa4AAqonR'},
  {memberId: 'rec28ldbniBejo', name: 'kotone', number: 11, post: '1704511267590041844', mediaId: 'F6ej5ozWsAAp3we'},
  {memberId: 'rec28ldbniBf3d', name: 'mayu', number: 16, post: '1703785971790270782', mediaId: 'F6UI48jbcAAWAyl'},
  {memberId: 'rec28ldbniBdNB', name: 'nakyoung', number: 7, post: '1703423613171614119', mediaId: 'F6PGthaacAAa-wx'},
  {memberId: 'rec28ldbniBdG4', name: 'soomin', number: 6, post: '1704148366903693491', mediaId: 'F6ZX1KYboAAXq5-'},
  {memberId: 'rec28ldbniBerZ', name: 'yeonji', number: 12, post: '1705235543154659352', mediaId: 'F6os556aQAA0vP6'},
  {memberId: 'rec28ldbniBdyR', name: 'yooyeon', number: 5, post: '1705960310119813391', mediaId: 'F6zHdqsaEAAfzcs'},
];
const publisherSeries = {
  ...Object.fromEntries(december.works.map(work => [work.series, {
    label: work.label,
    files: Object.fromEntries(approvedCards(work).map(card => [card.memberId, card.original])),
    original: url => url,
  }])),
  'triples-invincible-mujuk-202310': {
    label: 'MUJUK · 本次发行概念照',
    original: mediaId => `https://pbs.twimg.com/media/${mediaId}.jpg?name=orig`,
    files: Object.fromEntries(invincibleMembers.map(({memberId, mediaId}) => [memberId, mediaId])),
  },
  'vvup-debut-introductions-202402': {
    label: '2024 出道同期 · 官方成员介绍照',
    original: url => url,
    files: {
      recvxAPQCFN2Tn: 'https://images.khan.co.kr/article/2024/02/26/news-p.v1.20240226.be75d7f2840d4874b794de3e85d9cb8e_P1.jpg',
      recvxAPQCFDPha: 'https://images.khan.co.kr/article/2024/02/27/news-p.v1.20240227.30ef6107086142fe8967c7b01aea7286_P1.jpg',
      recvxAPQCFQR2I: 'https://image.starnewskorea.com/21/2024/02/2024022809061718275_1.jpg',
      recvxAPQCFtTIC: 'https://cgeimage.commutil.kr/phpwas/restmb_allidxmake.php?pp=002&idx=999&simg=2024022909410108995d3244b4fed58141237106.jpg&nmt=29',
    },
  },
  'wooah-blush-2024': {
    label: 'BLUSH · 本曲概念照',
    source: 'https://www.etnews.com/20240406000018',
    original: mediaId => 'https://pbs.twimg.com/media/' + mediaId + '?format=jpg&name=orig',
    files: {
      recvxyICzHGJek: 'GKSu6IUa8AA_RvV',
      recvxyICzHzhWr: 'GKSvANUaUAAvz2p',
      recvxyICzHu6mX: 'GKSvEw3a4AAz1tr',
      recvxyICzH84mF: 'GKSvJL_aIAA89C0',
      recvxyICzHi2X6: 'GKSvOf4aEAAemBy',
    },
  },
  'rescene-scenedrome-202408': {
    label: 'SCENEDROME · 本次发行概念照',
    source: 'https://www.hellokpop.com/kpop/rescene-makes-a-splash-with-first-scenedrome-concept-images/',
    original: mediaId => 'https://pbs.twimg.com/media/' + mediaId + '?format=jpg&name=orig',
    files: {
      recvxAPQCFEoKg: 'GVBQYEaa4AElI99',
      recvxAPQCFHERK: 'GU2cD49bUAAUTIp',
      recvxAPQCF0JXd: 'GU2b8gOaMAAU5eG',
      recvxAPQCFmsPH: 'GU2b0cFbcAAtmh4',
      recvxAPQCFbn3I: 'GVBQgW8boAEHPJ1',
    },
  },
  'hearts2hearts-the-chase-2025': {
    label: 'The Chase · 本曲概念照',
    original: mediaId => 'https://pbs.twimg.com/media/' + mediaId + '?format=jpg&name=orig',
    files: {
      rec28ldbniB6s5: 'GjwYDazacAMS27W',
      rec28ldbniB6Jp: 'GjwZdatacAEmLl7',
      rec28ldbniB6Rt: 'GjwZG1qacAAdbkI',
      rec28ldbniB70B: 'GjwZBzHaYAAE3uk',
      rec28ldbniB7cX: 'GjwZiH3acAEedQ2',
      rec28ldbniB7m2: 'GjwZM3fbMAA9Zyt',
      rec28ldbniB7vO: 'GjwZZemacAIGhBO',
      rec28ldbniB7F7: 'GjwZUoLacAI-cTM',
    },
  },
  'all-my-girls-2023': {
    label: 'ALL MY GIRLS · 本次发行概念照',
    original: file => 'https://0.soompi.io/wp-content/uploads/2023/07/' + file,
    files: {
      recvxyICzH3DKT: '31091644/yiren-2.jpeg',
      recvxyICzHDN27: '31091717/eu-2.jpeg',
      recvxyICzHl9XF: '30085311/Onda-1.jpeg',
      recvxyICzHtX1e: '31091611/mia-.jpeg',
      recvxyICzHxIn2: '30085410/Sihyeon-1.jpeg',
      recvxyICzHyLkP: '30085341/Aisha-1.jpeg',
    },
  },
  'wish-2021': {
    label: 'WISH · 本次发行概念照',
    source: 'https://www.genie.co.kr/magazine/subMain?mgz_seq=10231',
    original: file => genieOriginal(10231, file),
    files: {
      recvxyICzHGJek: '20210526110851',
      recvxyICzHzhWr: '20210526110905',
      recvxyICzHu6mX: '20210526110924',
      recvxyICzH84mF: '20210526110939',
      recvxyICzHi2X6: '20210526110954',
    },
  },
  'qurious-2020': {
    label: 'QURIOUS · 本次发行概念照',
    source: 'https://www.genie.co.kr/magazine/subMain?ctid=1&mgz_seq=9397',
    original: file => genieOriginal(9397, file),
    files: {
      recvxyICzHzhWr: '20201124103751',
      recvxyICzHi2X6: '20201124103757',
      recvxyICzH84mF: '20201124103804',
      recvxyICzHu6mX: '20201124103811',
      recvxyICzHGJek: '20201124103837',
    },
  },
};

test('every display selection belongs to one existing work, video and member and retains its reviewed original', () => {
  const key = row => [row.workId, row.videoId, row.memberId].join('/');
  const old = new Set(media.portraits.map(key));
  const selected = new Set();
  const workIds = new Set();
  for (const [series, edition] of Object.entries(editions)) {
    const used = new Set();
    for (const binding of edition.works) {
      assert(!workIds.has(binding.workId), binding.workId);
      workIds.add(binding.workId);
      for (const memberId of binding.memberIds) {
        const id = key({...binding, memberId});
        assert(old.has(id) && !selected.has(id), id);
        assert(edition.portraits[memberId], id);
        selected.add(id);
        used.add(memberId);
      }
    }
    assert.deepEqual([...used].sort(), Object.keys(edition.portraits).sort());
    for (const [memberId, p] of Object.entries(edition.portraits)) {
      assert.match(p.sourceUrl, /^https?:\/\//);
      assert.notEqual(p.original, p.preview);
      const local = [p.preview];
      const publisher = publisherSeries[series];
      if (publisher) {
        assert.ok(publisher.files[memberId], memberId);
        assert.equal(p.original, publisher.original(publisher.files[memberId]));
        if (publisher.source) assert.equal(p.sourceUrl, publisher.source);
        if (p.original.startsWith('/')) local.push(p.original);
      } else {
        local.push(p.original);
      }
      for (const url of local) {
        assert.match(url, /^\/artist\//);
        assert(fs.existsSync(path.join(__dirname, '../public', url)), url);
      }
    }
  }
});

test('MV cards show the reviewed series and retain the old work image only for the bound recording and member', () => {
  const edition = editions['love-dive-academy'];
  const {workId, videoId, memberIds} = edition.works[0];
  const member = memberIds[0];
  const work = {id: workId, url: 'https://www.youtube.com/watch?v=' + videoId};
  const draw = (item, id) => renderToStaticMarkup(React.createElement(MvIdentityPhoto, {work: item, memberId: id, label: 'IVE', selectEdition: mvRecognitionEdition}));
  const image = draw(work, member);
  assert(image.includes(edition.portraits[member].preview));
  assert(image.includes(edition.label));
  assert(image.includes('查看原作品图'));
  for (const wrong of [draw({...work, id: 'other'}, member), draw({...work, url: 'https://youtu.be/abcdefghijk'}, member), draw(work, 'other')]) {
    assert(!wrong.includes(edition.portraits[member].preview));
    assert(!wrong.includes('查看原作品图'));
  }
});

test('Per shows the five credited Genie set photos and keeps each member’s earlier jersey portrait and named MV still', async () => {
  const workId = 'rec28ldfRTrH9V';
  const videoId = 'v08zVNXb4is';
  const work = {id: workId, url: 'https://www.youtube.com/watch?v=' + videoId};
  const cast = [
    ['recvxAPKXChZPr', 'yeonsu', '872c5dc1f3ce54'],
    ['recvxAPQCFEeoQ', 'seowon', '237ad03eeeca91'],
    ['recvxAPQCF1pq2', 'sena', '50368b8e3517f1'],
    ['recvxAPQCFdy35', 'chaeeun', '6b3bef1157474f'],
    ['recvxAPQCFRLvq', 'seungchae', 'bd4eb0ea3c4306'],
  ];
  const old = media.portraits.filter(item => item.workId === workId && item.videoId === videoId);
  assert.deepEqual(new Set(old.map(item => item.memberId)), new Set(cast.map(([memberId]) => memberId)));
  for (const [memberId, name, jersey] of cast) {
    const photo = mvRecognitionEdition({workId, videoId, memberId});
    const still = old.find(item => item.memberId === memberId);
    assert.equal(photo.preview, '/artist/recognition-editions/adya/per-' + name + '.card.webp');
    assert.equal(photo.sourceUrl, 'https://genie.co.kr/magazine/subMain?ctid=1&mgz_seq=13145');
    assert.equal(photo.previousEdition.original, '/artist/mv-identity-batch-w-20261027/identities/adya-' + jersey + '.jpg');
    assert.equal(photo.previousEdition.sourceUrl, 'https://kprofiles.com/adya-members-profile/');
    const images = await Promise.all([photo.preview, photo.original, photo.previousEdition.original].map(src => sharp(path.join(__dirname, '../public', src)).metadata()));
    assert.deepEqual(images.slice(0, 2).map(({format, width, height}) => [format, width, height]), [['webp', 480, 640], ['jpeg', 840, 1260]]);
    assert.ok(images[2].width > 0 && images[2].height > 0, name);
    const html = renderToStaticMarkup(React.createElement(MvIdentityPhoto, {work, memberId, label: name, selectEdition: mvRecognitionEdition}));
    assert.ok(html.includes('src="' + photo.preview + '"') && html.includes('本 MV 拍摄现场照'));
    assert.ok(html.includes('查看红色球衣写真') && html.includes('href="' + photo.previousEdition.sourceUrl + '"'));
    assert.ok(html.includes('查看原作品图') && html.includes('href="' + still.sourceUrl + '"'));
    assert.equal(mvRecognitionEdition({workId, videoId: 'MTGRTklCseU', memberId}), null);
  }
});

test('the same portrait is captioned for each release and historical members retain their own provenance', () => {
  // Replay the old shared reference with the frozen pre-change bindings.
  // Both songs now have separate campaigns in the active registry.
  const before = december.former['everglow-pirate'];
  const prior = components().createRecognitionSelector([{...editions['everglow-pirate'],works:before.retained}]);
  const release = before.retained.find(work => work.label.includes('本次发行'));
  const reference = before.retained.find(work => work.label.includes('跨期'));
  const memberId = release.memberIds.find(id => reference.memberIds.includes(id));
  const photoFor = work => prior({...work, memberId});
  assert.equal(photoFor(release).original, photoFor(reference).original);
  assert.equal(photoFor(release).label, release.label);
  assert.equal(photoFor(reference).label, reference.label);
  assert.notEqual(mvRecognitionEdition({...reference,memberId}).original, photoFor(reference).original);
  const debut = editions['wooah-exclamation-202005'].works.find(work => work.memberIds.includes('recvxyICzHxcEJ'));
  const historical = mvRecognitionEdition({...debut, memberId: 'recvxyICzHxcEJ'});
  assert.match(historical.label, /EXCLAMATION/);
  assert.match(historical.sourceUrl, /kstationtv/);
  assert.equal(mvRecognitionEdition({...debut, videoId: 'other-video', memberId: 'recvxyICzHxcEJ'}), null);
});

test('Attention shows each member’s 2022 debut portrait, with the credited full image and original work photo', async () => {
  const workId = 'recvxyOz5X2J0A';
  const videoId = 'js1CtxSY38I';
  const work = {id: workId, url: 'https://www.youtube.com/watch?v=' + videoId};
  const members = [
    ['recvxyICzHGklh', 'MINJI', 2],
    ['recvxyICzHhlFz', 'HANNI', 16],
    ['recvxyICzHLSfX', 'DANIELLE', 12],
    ['recvxyICzHpQud', 'HAERIN', 18],
    ['recvxyICzHLR6M', 'HYEIN', 11],
  ];
  const previous = media.portraits.filter(row => row.workId === workId && row.videoId === videoId);
  assert.deepEqual(new Set(previous.map(row => row.memberId)), new Set(members.map(([id]) => id)));
  for (const [memberId, name, officialNumber] of members) {
    const photo = mvRecognitionEdition({workId, videoId, memberId});
    assert.ok(photo, name);
    assert.equal(photo.preview, '/artist/recognition-editions/newjeans/new-jeans-2022-' + name.toLowerCase() + '.card.webp');
    assert.equal(photo.label, 'New Jeans · 本次发行概念照');
    const archived = new URL(photo.sourceUrl);
    assert.equal(archived.host, 'web.archive.org');
    assert.ok(archived.pathname.includes('/https://newjeans.kr/imgs/boost-a/'));
    assert.ok(archived.pathname.endsWith('/0722_0_' + officialNumber + '.jpg'), name);
    const preview = await sharp(path.join(__dirname, '../public', photo.preview)).metadata();
    assert.deepEqual([preview.format, preview.width, preview.height], ['webp', 480, 640]);
    const original = await sharp(path.join(__dirname, '../public', photo.original)).metadata();
    assert.ok(original.width > preview.width && original.height > preview.height, name);

    const html = renderToStaticMarkup(React.createElement(MvIdentityPhoto, {work, memberId, label: name, selectEdition: mvRecognitionEdition}));
    assert.ok(html.includes('src="' + photo.preview + '"') && html.includes('href="' + photo.sourceUrl + '"'), name);
    assert.ok(html.includes('查看' + name + '的' + photo.label + '原图'), name);
    const old = previous.find(row => row.memberId === memberId);
    assert.equal(html.includes('查看原作品图'), old.src !== photo.original, name);
    if (old.src !== photo.original) assert.ok(html.includes('href="' + old.sourceUrl + '"'), name);
    assert.equal(mvRecognitionEdition({workId, videoId: 'CHp0Kaidr14', memberId}), null);
    assert.equal(mvRecognitionEdition({workId: 'another-work', videoId, memberId}), null);
  }
  assert.equal(mvRecognitionEdition({workId, videoId, memberId: 'another-member'}), null);
});

test('COCOCO credits each member’s own official photo and keeps the following day’s performance separate', () => {
  const members = [
    ['recvxAPQCFaXuH', 'ayako', '1829085664148894033'],
    ['recvxAPQCFvZsO', 'ayeon', '1829085797242622002'],
    ['recvxAPQCFSVcE', 'lili', '1829085464877510785'],
    ['recvxAPQCFWGjX', 'nico', '1829085372992700479'],
    ['recvxAPQCFknfS', 'xxin', '1829085562839674942'],
    ['recvxAPQCFlVPw', 'yuan', '1829085897939095954'],
  ];
  const workId = 'rec28ldfRTrCU6';
  for (const [memberId, name, post] of members) {
    const portrait = mvRecognitionEdition({workId, videoId: 'Ke5jk7Ngpqs', memberId});
    const base = '/artist/recognition-editions/genblue/cococo-' + name;
    assert.equal(portrait.preview, base + '.card.webp');
    assert.equal(portrait.original, base + '.original.jpg');
    assert.equal(portrait.sourceUrl, 'https://x.com/GENBLUE_ten/status/' + post);
    assert.equal(mvRecognitionEdition({workId, videoId: 'b7G7_EePN9s', memberId}), null);
  }
});

const reviewedReleases = [
  ['Invincible', 'triples-invincible-mujuk-202310', 'rec28ldfRTrCaw', 'KMythzAnNK0', 8],
  ['LOVE BOMB', 'fromis-from9-201810', 'recvxyOz5XR2zO', '-SK6cvkK4c0', 9],
  ['To Heart', 'fromis-to-heart-201801', 'recvxyOz5X4q4h', 'iFUHS1Ei7qw', 9],
  ['DKDK', 'fromis-to-day-201806', 'recvxyOz5X3fM9', 'B3KuJqe3Epg', 8],
  ['woo!ah!', 'wooah-exclamation-202005', 'recvxyH5pzlG0W', 'X2FB37r4Oyw', 6],
  ['Forever (약속)', 'aespa-forever-202102', 'recvxyHuKM4HSw', 'wog1R1d4zls', 4],
  ['Danger', 'wooah-joy-danger-202206', 'recvxyH5pz4vBM', '_X9720wjipE', 5],
  ['Catch the Stars', 'wooah-catch-the-stars-202201', 'recvxyH5pzzH06', 'g5B6zCSMrcc', 5],
  ['COCOCO', 'genblue-cococo-202408', 'rec28ldfRTrCU6', 'Ke5jk7Ngpqs', 6],
  ['Doo Doom Chit', 'vvup-debut-introductions-202402', 'rec28ldfRTrFb6', 'dYWGeQ4HFD8', 4],
  ['BLUSH', 'wooah-blush-2024', 'recvxyH5pz0vNt', 'yh5W41ANcjo', 5],
  ['LOVE ATTACK', 'rescene-scenedrome-202408', 'rec28ldfRTrDat', '9XttLI0oH0I', 5],
  ['The Chase', 'hearts2hearts-the-chase-2025', 'rec28ldfRTrzDX', 'kxUA2wwYiME', 8],
  ['SO BAD', 'star-to-a-young-culture-2020', 'recvxyH5pzZo3m', 'gMe1c4UegBY', 6],
  ['Buenos Aires', 'buenos-aires-2019', 'recvxyH5pzEDfw', 'M46FRJsB0Qw', 12],
  ['La Vie en Rose', 'color-iz-2018', 'recvxyGO7qIB31', 'WZwr2a_lFWY', 12],
  ['Suki to Iwasetai', 'suki-to-iwasetai-2019', 'recvxyH5pzydzY', 'dLymsYC7Kmo', 12],
  ['Roller Coaster', 'roller-coaster-2023', 'recvxyOz5XxC5D', 'fqBAzCH4-9g', 6],
  ['DALLA DALLA', 'itz-different-2019', 'recvxyOz5XEqgh', 'pNfTK39k55U', 5],
  ['In the morning', 'guess-who-night-2021', 'recvxyOz5XJljg', '_ysomCGaZLw', 5],
  ['Zig Zag', 'we-can-2020', 'recvxyH5pziABU', '1FqAoADnId4', 7],
  ['Nobody Knows', 'born-to-be-xx-2023', 'rec28ldfRTrBgQ', 'unLuba-TQiE', 4],
  ['SLAY', 'all-my-girls-2023', 'recvxyH5pzPiQ3', 'jI5p2ePoVcc', 6],
  ['Purple', 'wish-2021', 'recvxyH5pzTgrL', 'UE--H12gl2I', 5],
  ['Bad Girl', 'qurious-2020', 'recvxyH5pzV8fK', 'xwDmGC2fTfU', 5],
  ["I Don't Miss U", 'qurious-2020', 'recvxyH5pz4VGa', 'hPzz4cRxtco', 5],
  ['I DO ME', 'kiiikiii-uncut-gem-2025', 'rec28ldfRTrAb0', 'hAEfi_SKTEU', 5],
];

test('Forever keeps the Black Mamba originals and credits the SM release portraits for the right members', async () => {
  const work = {id: 'recvxyHuKM4HSw', url: 'https://www.youtube.com/watch?v=wog1R1d4zls'};
  const februaryFirst = 'https://www.spotvnews.co.kr/news/articleView.html?idxno=402713';
  const februarySecond = 'https://enter.etoday.co.kr/news/view/196755';
  const members = [
    ['recvxyICzHaPe7', 'giselle', februarySecond],
    ['recvxyICzH9h49', 'karina', februaryFirst],
    ['recvxyICzHE7ST', 'ningning', februaryFirst],
    ['recvxyICzHT9Ft', 'winter', februarySecond],
  ];
  for (const [memberId, name, sourceUrl] of members) {
    const photo = mvRecognitionEdition({workId: work.id, videoId: 'wog1R1d4zls', memberId});
    const earlier = mvRecognitionEdition({workId: 'recvxyHrxVovnG', videoId: 'ZeerrnuLi5E', memberId});
    const prefix = '/artist/recognition-editions/aespa/forever-' + name;
    assert.equal(photo.preview, prefix + '.card.webp');
    assert.equal(photo.original, prefix + '.original.jpg');
    assert.equal(photo.sourceUrl, sourceUrl);
    assert.equal(earlier.label, 'Black Mamba · 本次发行概念照');
    assert.deepEqual(photo.previousEdition, {
      original: earlier.original, sourceUrl: earlier.sourceUrl, label: '《Black Mamba》概念照',
    });
    const html = renderToStaticMarkup(React.createElement(MvIdentityPhoto, {work, memberId, label: name, selectEdition: mvRecognitionEdition}));
    assert.ok(html.includes('查看《Black Mamba》概念照') && html.includes('查看原作品图'), name);
    const preview = await sharp(path.join(__dirname, '../public', photo.preview)).metadata();
    const full = await sharp(path.join(__dirname, '../public', photo.original)).metadata();
    assert.deepEqual([preview.width, preview.height, full.width, full.height], [480, 640, 2000, 2997], name);
  }
});

test('woo!ah! retains its six debut members and each member’s own original MV still', () => {
  const series = editions['wooah-exclamation-202005'];
  const work = {id: 'recvxyH5pzlG0W', url: 'https://www.youtube.com/watch?v=X2FB37r4Oyw'};
  const roster = [
    ['recvxyICzH84mF', 'LUCY', '1255874555471491073', '2024 年 Singles 写真'],
    ['recvxyICzHi2X6', 'MINSEO', '1255149777370546184', '2024 年 Singles 写真'],
    ['recvxyICzHGJek', 'NANA', '1258411267095556096', '日本官网档案照'],
    ['recvxyICzHxcEJ', 'SONGYEE', null, null],
    ['recvxyICzHu6mX', 'SORA', '1257686490018189313', '2024 年 Singles 写真'],
    ['recvxyICzHzhWr', 'WOOYEON', '1254424997847658499', null],
  ];
  assert.deepEqual(series.works[0].memberIds, roster.map(([id]) => id));
  for (const [memberId, name, officialPost, previousLabel] of roster) {
    const still = media.portraits.find(row => row.workId === work.id && row.videoId === 'X2FB37r4Oyw' && row.memberId === memberId);
    const portrait = mvRecognitionEdition(still);
    assert.equal(portrait.label, 'EXCLAMATION · 出道发行预告照', name);
    if (officialPost) {
      const prefix = '/artist/recognition-editions/wooah/exclamation-' + name.toLowerCase();
      assert.equal(portrait.sourceUrl, 'https://x.com/WOOAH_HM/status/' + officialPost, name);
      assert.equal(portrait.preview, prefix + '.card.webp');
      assert.equal(portrait.original, prefix + '.original.jpg');
    } else {
      assert.equal(portrait.preview, '/artist/mv-release-portraits/cards/d2cfda4a4678b66f897b1120.webp', name);
      assert.match(portrait.sourceUrl, /2020\/05\/04\/wooah-a-4th-young-and-talented-member/);
    }
    assert.equal(portrait.previousEdition?.label ?? null, previousLabel, name);
    const html = renderToStaticMarkup(React.createElement(MvIdentityPhoto, {work, memberId, label: name, selectEdition: mvRecognitionEdition}));
    assert.ok(html.includes('查看原作品图') && html.includes('href="' + still.sourceUrl + '"'), name);
    assert.equal((html.match(/class="mv-identity-previous"/g) ?? []).length, previousLabel ? 2 : 1, name);
    if (previousLabel) {
      assert.ok(html.includes('查看' + previousLabel) && html.includes('href="' + portrait.previousEdition.sourceUrl + '"'), name);
      assert.ok(fs.existsSync(path.join(__dirname, '../public', portrait.previousEdition.original)), name);
    }
  }
});

test('Invincible keeps each EVOLution member’s Japanese profile and original MV still under the corresponding release photo', () => {
  const work = {id: 'rec28ldfRTrCaw', url: 'https://www.youtube.com/watch?v=KMythzAnNK0'};
  const previousProfileSource = 'https://www.triples-official.jp/profile/';
  const edition = editions['triples-invincible-mujuk-202310'];
  assert.deepEqual(edition.works[0].memberIds, invincibleMembers.map(({memberId}) => memberId));
  for (const {memberId, name, number, post} of invincibleMembers) {
    const old = media.portraits.find(row => row.workId === work.id && row.videoId === 'KMythzAnNK0' && row.memberId === memberId);
    assert.ok(old, memberId);
    const photo = mvRecognitionEdition(old);
    assert.equal(photo.preview, '/artist/recognition-editions/triples/invincible-' + name + '.card.webp');
    assert.equal(photo.sourceUrl, 'https://x.com/triplescosmos/status/' + post + '/photo/1');
    assert.deepEqual(photo.previousEdition, {
      label: '日本官网成员资料照',
      original: `/artist/triples/batch-b-20261016/s${number}-${name}-original.jpg`,
      sourceUrl: previousProfileSource,
    });
    assert.notEqual(old.src, photo.previousEdition.original);
    assert.ok(fs.existsSync(path.join(__dirname, '../public', photo.previousEdition.original)));
    assert.ok(fs.existsSync(path.join(__dirname, '../public', old.src)));
    const tree = parse(renderToStaticMarkup(React.createElement(MvIdentityPhoto, {work, memberId, label: name, selectEdition: mvRecognitionEdition})));
    assert.equal(tree.querySelector('figcaption a').getAttribute('href'), photo.sourceUrl);
    const history = tree.querySelectorAll('.mv-identity-history');
    assert.deepEqual(history.map(row => row.querySelector('button').text), ['查看日本官网成员资料照', '查看原作品图']);
    assert.deepEqual(history.map(row => row.querySelector('a').getAttribute('href')), [previousProfileSource, old.sourceUrl]);
  }
});

const sugarRushPublisherPhotos = [
  ['recvxyICzHSB1r', 'yujin', '1571061540706476032/photo/1', 2250],
  ['recvxyICzHvcNv', 'xiaoting', '1571061540706476032/photo/2', 1000],
  ['rec28ldbniBgam', 'mashiro', '1571061540706476032/photo/3', 2250],
  ['recvxyICzHCOwh', 'chaehyun', '1571061655546511362/photo/1', 1000],
  ['recvxyICzHkiWq', 'dayeon', '1571061655546511362/photo/2', 2250],
  ['recvxyICzHOon2', 'hikaru', '1571061655546511362/photo/3', 1000],
  ['recvxyICzHvPnL', 'huening-bahiyyih', '1571061905074028548/photo/1', 2250],
  ['recvxyICzHHBnl', 'youngeun', '1571061905074028548/photo/2', 1000],
  ['rec28ldbniBgvC', 'yeseo', '1571061905074028548/photo/3', 1000],
];

test('Sugar Rush binds all nine 2022 publisher photos and retains seventeen distinct historical photos', async () => {
  const workId = 'recvxyOz5Xvsk1';
  const videoId = 'w8N3nZ7reZk';
  const work = {id: workId, url: 'https://www.youtube.com/watch?v=' + videoId};
  const edition = editions['kep1er-sugar-rush-universe-202209'];
  const daydream = editions['kep1er-daydream'];
  assert.equal(edition.label, 'Sugar Rush · 本次发行概念照');
  assert.deepEqual(new Set(edition.works[0].memberIds), new Set(sugarRushPublisherPhotos.map(([id]) => id)));
  assert.ok(daydream.works.every(item => item.workId !== workId));
  const otherDaydreamWork = daydream.works.find(item => item.workId === 'recvxyOz5XkgLA');
  assert.ok(otherDaydreamWork);
  let historyCount = 0;
  for (const [memberId, name, attachment, originalHeight] of sugarRushPublisherPhotos) {
    const binding = {workId, videoId, memberId};
    const photo = mvRecognitionEdition(binding);
    const pathPrefix = '/artist/recognition-editions/kep1er/sugar-rush-' + name;
    assert.deepEqual([photo.preview, photo.original], [pathPrefix + '.card.webp', pathPrefix + '.original.jpg']);
    assert.equal(photo.sourceUrl, 'https://x.com/into__universe/status/' + attachment);
    assert.equal(mvRecognitionEdition({...binding, videoId: otherDaydreamWork.videoId}), null);
    const native = media.portraits.find(item => item.workId === workId && item.videoId === videoId && item.memberId === memberId);
    const hasSeparateMvStill = name !== 'mashiro';
    const earlier = hasSeparateMvStill ? daydream.portraits[memberId] : native;
    assert.deepEqual(photo.previousEdition, {
      label: '2022《TROUBLESHOOTER》Daydream 照',
      original: earlier.original ?? earlier.src,
      sourceUrl: earlier.sourceUrl,
    });
    const tree = parse(renderToStaticMarkup(React.createElement(MvIdentityPhoto, {work, memberId, label: name, selectEdition: mvRecognitionEdition})));
    assert.equal(tree.querySelector('.mv-identity-frame img').getAttribute('src'), photo.preview);
    assert.equal(tree.querySelector('figcaption').firstChild.text, edition.label);
    assert.equal(tree.querySelector('figcaption a').getAttribute('href'), photo.sourceUrl);
    const history = tree.querySelectorAll('.mv-identity-history');
    assert.deepEqual(history.map(node => node.querySelector('button').text), hasSeparateMvStill
      ? ['查看2022《TROUBLESHOOTER》Daydream 照', '查看原作品图'] : ['查看2022《TROUBLESHOOTER》Daydream 照']);
    assert.deepEqual(history.map(node => node.querySelector('a').getAttribute('href')), hasSeparateMvStill
      ? [earlier.sourceUrl, native.sourceUrl] : [earlier.sourceUrl]);
    historyCount += history.length;
    const images = await Promise.all([photo.preview, photo.original].map(file => sharp(path.join(__dirname, '../public', file)).metadata()));
    assert.deepEqual(images.map(({format, width, height}) => [format, width, height]), [['webp', 480, 640], ['jpeg', 1500, originalHeight]]);
  }
  assert.equal(historyCount, 17);
});

const glassShoesForestProfiles = {
  JIHEON: ['933720556385443840', '2025《White Memories》认人照'],
  GYURI: ['933721822356373504', '2021《Talk & Talk》认人照'],
  CHAEYOUNG: ['933715527641567233', '2025《White Memories》认人照'],
  NAGYUNG: ['933716782308720642', '2019《FUN FACTORY》概念照'],
  SAEROM: ['933714268729384962', '2021《Talk & Talk》认人照'],
  SEOYEON: ['933719301005000704', '2021《Talk & Talk》认人照'],
  JIWON: ['933718041459810304', '2019《FUN FACTORY》概念照'],
  JISUN: ['933711748556664835', '2021《Talk & Talk》认人照'],
  HAYOUNG: ['933713008609566727', '2025《White Memories》认人照'],
};

test('Glass Shoes uses the nine named 2017 Forest profiles and keeps each dated earlier photo on its original recording', async () => {
  const workId = 'recvxyOz5XpBWP';
  const videoId = 'n2TtQYuFfWw';
  const fromis = require('../data/fromis9-public.json');
  const ids = Object.fromEntries(fromis.members.map(member => [member.stageName.split(' ').at(-1), member.id]));
  const work = {id: workId, url: 'https://www.youtube.com/watch?v=' + videoId};
  const campaign = editions['fromis-glass-shoes-forest-201711'];
  assert.equal(campaign.label, '2017 预出道 · 官方成员照');
  assert.deepEqual(new Set(campaign.works[0].memberIds), new Set(Object.keys(glassShoesForestProfiles).map(name => ids[name])));
  for (const [name, [post, priorLabel]] of Object.entries(glassShoesForestProfiles)) {
    const memberId = ids[name];
    const key = {workId, videoId, memberId};
    const selected = mvRecognitionEdition(key);
    const base = '/artist/recognition-editions/fromis9/glass-shoes-' + name.toLowerCase();
    assert.deepEqual([selected.preview, selected.original], [base + '.card.webp', base + '.original.jpg']);
    assert.equal(selected.sourceUrl, 'https://x.com/realfromis_9/status/' + post);
    const native = media.portraits.find(row => row.workId === workId && row.videoId === videoId && row.memberId === memberId);
    const hasSingleHistory = !['JIWON', 'NAGYUNG'].includes(name);
    const prior = hasSingleHistory ? native : editions['fromis-fun'].portraits[memberId];
    assert.deepEqual(selected.previousEdition, {label: priorLabel, original: prior.original ?? prior.src, sourceUrl: prior.sourceUrl});
    const tree = parse(renderToStaticMarkup(React.createElement(MvIdentityPhoto, {work, memberId, label: name, selectEdition: mvRecognitionEdition})));
    assert.equal(tree.querySelector('.mv-identity-frame img').getAttribute('src'), selected.preview);
    assert.equal(tree.querySelector('figcaption').firstChild.text, campaign.label);
    assert.equal(tree.querySelector('figcaption a').getAttribute('href'), selected.sourceUrl);
    const history = tree.querySelectorAll('.mv-identity-history');
    assert.deepEqual(history.map(item => item.querySelector('button').text), hasSingleHistory ? ['查看' + priorLabel] : ['查看' + priorLabel, '查看原作品图']);
    assert.deepEqual(history.map(item => item.querySelector('a').getAttribute('href')), hasSingleHistory ? [prior.sourceUrl] : [prior.sourceUrl, native.sourceUrl]);
    const images = await Promise.all([selected.preview, selected.original].map(file => sharp(path.join(__dirname, '../public', file)).metadata()));
    assert.deepEqual(images.map(({format, width, height}) => [format, width, height]), [['webp', 480, 640], ['jpeg', 1500, 2250]]);
    assert.equal(mvRecognitionEdition({...key, videoId: 'KPFhzAtjbUo'}), null);
  }
});

const fromis2018Campaigns = [
  {series: 'fromis-from9-201810', prefix: 'love-bomb', posts: {
    JIHEON: '1047095373452328961', GYURI: '1047094444208484353', CHAEYOUNG: '1047095084515123200',
    NAGYUNG: '1047095228052566016', SAEROM: '1047093881156718592', SEOYEON: '1047094909499392001',
    JIWON: '1047094594985283585', JISUN: '1047094757057429504', HAYOUNG: '1047094065282473985',
  }},
  {series: 'fromis-to-heart-201801', prefix: 'to-heart', posts: {
    JIHEON: '952878037636272128', GYURI: '952884327901220864', CHAEYOUNG: '952876781823918080',
    NAGYUNG: '952880552784248832', SAEROM: '952875542344228864', SEOYEON: '952879295436746754',
    JIWON: '952883083295932416', JISUN: '952874267623931904', HAYOUNG: '952881826737020928',
  }},
  {series: 'fromis-to-day-201806', prefix: 'dkdk', posts: {
    JIHEON: '999621044972339200', CHAEYOUNG: '999983685532246016', NAGYUNG: '999983727605202944',
    SAEROM: '999983427486081024', SEOYEON: '999621145480462338', JIWON: '999621342587600896',
    JISUN: '999621559819030528', HAYOUNG: '999983553101287429',
  }},
];

for (const {series, prefix, posts} of fromis2018Campaigns) {
  test(prefix + ' uses the original 2018 campaign, retaining each member’s earlier source once', () => {
    const ids = Object.fromEntries(require('../data/fromis9-public.json').members.map(person => [person.stageName.split(' ').at(-1), person.id]));
    const campaign = editions[series];
    const binding = campaign.works[0];
    assert.deepEqual(new Set(binding.memberIds), new Set(Object.keys(posts).map(name => ids[name])));
    const work = {id: binding.workId, url: 'https://www.youtube.com/watch?v=' + binding.videoId};
    for (const [name, id] of Object.entries(posts)) {
      const memberId = ids[name];
      const photo = mvRecognitionEdition({...binding, memberId});
      const base = '/artist/recognition-editions/fromis9/' + prefix + '-' + name.toLowerCase();
      assert.equal(photo.preview, base + '.card.webp');
      assert.equal(photo.original, base + '.original.jpg');
      assert.equal(photo.sourceUrl, 'https://x.com/realfromis_9/status/' + id);
      const original = media.portraits.find(p => p.workId === work.id && p.videoId === binding.videoId && p.memberId === memberId);
      const html = renderToStaticMarkup(React.createElement(MvIdentityPhoto, {work, memberId, label: name, selectEdition: mvRecognitionEdition}));
      const oldLabel = (prefix === 'dkdk' && name === 'SEOYEON') ? '2021《Talk & Talk》认人照' : '《FUN FACTORY》概念照';
      const earlier = oldLabel.startsWith('2021') ? original : editions['fromis-fun'].portraits[memberId];
      assert.deepEqual(photo.previousEdition, {label: oldLabel, original: earlier.original ?? earlier.src, sourceUrl: earlier.sourceUrl});
      const history = parse(html).querySelectorAll('.mv-identity-history');
      assert.deepEqual(history.map(item => item.querySelector('button').text),
        earlier === original ? ['查看' + oldLabel] : ['查看' + oldLabel, '查看原作品图']);
      assert.deepEqual(history.map(item => item.querySelector('a').getAttribute('href')),
        earlier === original ? [original.sourceUrl] : [earlier.sourceUrl, original.sourceUrl]);
      if (earlier === original) {
        assert.equal(original.label, '同系列概念照 · 认人参考');
        assert.equal(history[0].querySelector('button').getAttribute('aria-label'), '查看' + name + '的' + oldLabel);
      }
    }
    if (prefix === 'dkdk') assert.equal(mvRecognitionEdition({...binding, memberId: ids.GYURI}), null);
  });
}

const wooahPostSets = [
  {
    title: 'Catch the Stars', series: 'wooah-catch-the-stars-202201', assetPrefix: 'catch-the-stars',
    posts: {
      LUCY: '1476206624096194561', MINSEO: '1476206381862731777', NANA: '1476207378802495490',
      SORA: '1476206875423170570', WOOYEON: '1476207127131611146',
    },
  },
  {
    title: 'Danger', series: 'wooah-joy-danger-202206', assetPrefix: 'joy-danger',
    posts: {
      LUCY: '1530202195336962050', MINSEO: '1530202175124606976', NANA: '1530202259543314433',
      SORA: '1530202210964938753', WOOYEON: '1530202239066730496',
    },
  },
];

for (const {title, series, assetPrefix, posts} of wooahPostSets) {
  test(title + ' uses the individual publisher posts and keeps the previous portrait for each of the five members', () => {
    const roster = require('../data/wooah-editorial.json').members;
    const selection = editions[series];
    assert.equal(Object.keys(selection.portraits).length, Object.keys(posts).length);
    for (const [name, post] of Object.entries(posts)) {
      const member = roster.find(person => person.name === name);
      const photo = selection.portraits[member.id];
      const prefix = '/artist/recognition-editions/wooah/' + assetPrefix + '-' + name.toLowerCase();
      assert.equal(photo.preview, prefix + '.card.webp');
      assert.equal(photo.original, prefix + '.original.jpg');
      assert.equal(photo.sourceUrl, 'https://x.com/WOOAH_HM/status/' + post);
      assert.equal(photo.previousEdition.original, member.image.runtime);
      assert.equal(photo.previousEdition.sourceUrl, member.image.sourcePage);
    }
  });
}

test('MACARONI CHEESE reuses its two shooting stills and keeps the earlier images accessible for the other three members', async () => {
  const work = {id: 'rec28ldfRTrFPR', url: 'https://www.youtube.com/watch?v=-6HWMkyTAaA'};
  const retained = new Set(['recvxAPQCFWkr2', 'recvxAPQCFgfgo']);
  const members = media.portraits.filter(row => row.workId === work.id);
  assert.equal(members.length, 5);
  for (const member of members) {
    const photo = mvRecognitionEdition(member);
    assert.equal(photo.label, '本 MV 拍摄现场照');
    assert.equal(photo.sourceUrl, 'https://www.melon.com/musicstory/inform.htm?mstorySeq=14254');
    assert.equal(photo.original === member.src, retained.has(member.memberId));
    const [preview, full] = await Promise.all([photo.preview, photo.original].map(src => sharp(path.join(__dirname, '../public', src)).metadata()));
    assert.deepEqual([preview.format, preview.width, preview.height], ['webp', 480, 640]);
    assert.deepEqual([full.format, full.width, full.height], ['jpeg', 736, 1104]);
    const html = renderToStaticMarkup(React.createElement(MvIdentityPhoto, {work, memberId: member.memberId, label: member.memberId, selectEdition: mvRecognitionEdition}));
    assert.ok(html.includes('src="' + photo.preview + '"'));
    assert.equal(html.includes('查看原作品图'), !retained.has(member.memberId));
    assert.equal(mvRecognitionEdition({...member, videoId: '_Scn9pIxLqU'}), null);
  }
});

for (const [title, series, workId, videoId, memberCount] of reviewedReleases) {
  test(title + ' shows the full contemporary roster on its original MV and preserves the earlier work images', async () => {
    const selected = editions[series];
    const existing = media.portraits.filter(row => row.workId === workId && row.videoId === videoId);
    assert.equal(existing.length, memberCount);
    const recording = selected.works.find(binding => binding.workId === workId && binding.videoId === videoId);
    assert.ok(recording, title);
    assert.deepEqual(new Set(recording.memberIds), new Set(existing.map(row => row.memberId)));
    const work = {id: workId, url: 'https://www.youtube.com/watch?v=' + videoId};
    for (const old of existing) {
      const photo = mvRecognitionEdition(old);
      assert.ok(photo, old.memberId);
      const html = renderToStaticMarkup(React.createElement(MvIdentityPhoto, {work, memberId: old.memberId, label: title, selectEdition: mvRecognitionEdition}));
      assert.ok(html.includes('src="' + photo.preview + '"') && html.includes('href="' + photo.sourceUrl.replaceAll('&', '&amp;') + '"'), old.memberId);
      assert.equal(html.includes('查看原作品图'), old.src !== photo.original && old.src !== photo.previousEdition?.original, old.memberId);
      const preview = await sharp(path.join(__dirname, '../public', photo.preview)).metadata();
      assert.equal(preview.format, 'webp');
      assert.equal(preview.width * 4, preview.height * 3);
      assert.ok(!html.includes('src="' + photo.original + '"'), 'Full image should load on demand for ' + old.memberId);
      if (publisherSeries[series]) {
        assert.deepEqual([preview.width, preview.height], [480, 640]);
        assert.equal(photo.label, publisherSeries[series].label);
      } else {
        assert.match(photo.label, /本曲概念照|本次发行|出道发行预告照/);
        const original = await sharp(path.join(__dirname, '../public', photo.original)).metadata();
        assert.ok(original.width >= preview.width && original.height >= preview.height, old.memberId);
      }
      assert.equal(mvRecognitionEdition({...old, videoId: 'differentMV'}), null);
    }
  });
}

const localFile = src => path.join(__dirname, '../public', src);
const currentWork = entry => ({id: entry.workId, url: 'https://www.youtube.com/watch?v=' + entry.videoId});
function renderedPhoto(work, memberId, label) {
  return parse(renderToStaticMarkup(React.createElement(MvIdentityPhoto, {
    work, memberId, label, profilePortrait: true, selectEdition: mvRecognitionEdition,
  })));
}

test('December review covers 61 new sources, two existing Performante originals and one historical portrait', () => {
  assert.equal(december.works.length, 11);
  const cards = december.works.flatMap(work => approvedCards(work).map(card => ({...card, workId: work.workId, videoId: work.videoId})));
  assert.equal(cards.length, 64);
  for (const select of [releaseKey, card => card.preview, card => card.sourceUrl, card => card.original]) {
    assert.equal(new Set(cards.map(select)).size, 64);
  }
  const publishers = cards.filter(card => !card.retained);
  assert.equal(publishers.length, 61);
  assert.deepEqual(new Set(publishers.map(releaseKey)), new Set(reviewed.filter(row => row['官方原图URL'] || row['原图URL']).map(releaseKey)));
  assert.equal(byIdentity.size, reviewed.length);
  for (const card of publishers) {
    assert.match(card.original, /^https:\/\/pbs\.twimg\.com\/media\/[\w-]+\.jpg\?name=orig$/);
    assert.match(card.sourceUrl, /^https:\/\/x\.com\/[\w]+\/status\/\d+\/photo\/[1-4]$/);
    if (card.row['原底图路径']) {
      const old = media.portraits.find(row => releaseKey(row) === releaseKey(card));
      assert.equal(old.src, card.row['原底图路径']);
      assert.equal(old.sourceUrl, card.row['原底图出处']);
    }
  }
  const hann = publishers.filter(card => card.videoId === 'OKNXn2qCEws');
  assert.equal(hann.length, 6);
  for (const card of hann) {
    const first = originals.find(row => releaseKey(row) === releaseKey(card));
    assert.equal(first['成员'], card.name);
    assert.notEqual(card.original, first['原图URL']);
    assert.notEqual(card.sourceUrl, first['官帖与图序或核查入口']);
    assert.ok(hannSecondSet.includes(card.row));
    assert.equal(card.label, 'HANN · 第二套发行概念照');
  }
  const soojin = cards.find(card => card.videoId === 'U6DG3TBcV6s' && card.name === 'SOOJIN');
  assert.equal(soojin.original, soojin.row['原底图路径']);
  assert.equal(soojin.sourceUrl, soojin.row['原底图出处']);
  assert.match(soojin.label, /2020 日版《Oh my god》.*跨期/);
});

function earlierPhoto(work, card, original) {
  if (card.retained) return undefined;
  if (additions.includes(card.row)) {
    // Door / Kaede and Patbingsu / Haruna already had an older campaign image.
    // Hit the Floor / Kaede had only the original frame.
    if (work.videoId === 'aKyt6Ahxwss') return undefined;
    return {
      label: work.videoId === 'PqKZctzEW1o' ? '《ASSEMBLE24》概念照' : '2022 年 2 月概念照',
      original: original.src, sourceUrl: original.sourceUrl,
    };
  }
  const former = december.former[work.former];
  return {label: work.previousLabel, original: former.portraits[card.memberId][1], sourceUrl: former.sourceUrl};
}

for (const work of december.works) {
  test(work.title + ' uses the reviewed member, recording, post, full image, 480×640 card and original history', async () => {
    const cards = approvedCards(work);
    const edition = editions[work.series];
    assert.ok(edition, work.series);
    assert.equal(edition.label, work.label);
    assert.equal(edition.works.length, 1);
    const [binding] = edition.works;
    assert.deepEqual([binding.workId, binding.videoId], [work.workId, work.videoId]);
    const ids = cards.map(card => card.memberId).sort();
    assert.deepEqual([...binding.memberIds].sort(), ids);
    assert.deepEqual(Object.keys(edition.portraits).sort(), ids);
    const other = december.works.find(entry => entry.workId !== work.workId);
    const outsider = december.works.flatMap(entry => entry.ratings).find(row => !work.ratings.some(own => own.memberId === row.memberId));
    for (const card of cards) {
      const {memberId, name, preview, original, sourceUrl, label} = card;
      const key = {workId: work.workId, videoId: work.videoId, memberId};
      const native = media.portraits.find(row => releaseKey(row) === releaseKey(key));
      const previousEdition = earlierPhoto(work, card, native);
      const selected = mvRecognitionEdition(key);
      assert.deepEqual(selected, {preview, original, sourceUrl, label, ...(previousEdition ? {previousEdition} : {})}, releaseKey(key));
      for (const wrong of [{workId: other.workId}, {videoId: other.videoId}, {memberId: outsider.memberId}]) {
        assert.equal(mvRecognitionEdition({...key, ...wrong}), null, name);
      }
      const teammate = cards.find(person => person.memberId !== memberId);
      assert.equal(mvRecognitionEdition({...key, memberId: teammate.memberId}).original, teammate.original);
      const bytes = fs.readFileSync(localFile(preview));
      assert.equal(bytes.length, card.bytes, preview);
      const image = await sharp(bytes).metadata();
      assert.deepEqual([image.format, image.width, image.height], ['webp', 480, 640], preview);
      if (card.retained) {
        assert.deepEqual([original, sourceUrl], [native.src, native.sourceUrl], name);
        const local = await sharp(localFile(original)).metadata();
        assert.deepEqual([local.width, local.height], card.retained.dimensions);
      }
      const tree = renderedPhoto(currentWork(work), memberId, name);
      assert.equal(tree.querySelector('.mv-identity-frame img').getAttribute('src'), preview);
      assert.equal(tree.querySelector('a[data-original-photo]').getAttribute('href'), original);
      assert.equal(tree.querySelector('figcaption').firstChild.text, label);
      assert.equal(tree.querySelector('figcaption a').getAttribute('href'), sourceUrl);
      assert.equal(tree.querySelectorAll('img').length, 1, 'Only the approved card loads initially');
      const history = previousEdition ? [previousEdition] : [];
      if (native.src !== original && native.src !== previousEdition?.original) {
        history.push({label: '原作品图', original: native.src, sourceUrl: native.sourceUrl});
      }
      for (const entry of history) assert.ok(fs.existsSync(localFile(entry.original)), entry.original);
      const links = tree.querySelectorAll('.mv-identity-history');
      assert.deepEqual(links.map(item => item.querySelector('button').text), history.map(entry => '查看' + entry.label), name);
      assert.deepEqual(links.map(item => item.querySelector('a').getAttribute('href')), history.map(entry => entry.sourceUrl), name);
    }
  });
}

test('shared editions retain the other 20 recordings plus Pirate and the six prior Promise references', () => {
  let retained = 0;
  for (const [series, before] of Object.entries(december.former)) {
    if (series === 'triples-official-profile') {
      assert.equal(editions[series], undefined);
      continue;
    }
    const current = editions[series];
    assert.equal(current.label, before.label);
    const kept = before.retained.filter(item => item.workId !== 'recvxyH5pz6LHw');
    assert.deepEqual(current.works, kept, series);
    for (const [memberId, [preview, original]] of Object.entries(before.portraits)) {
      assert.deepEqual(current.portraits[memberId], {preview, original, sourceUrl: before.sourceUrl}, series + '/' + memberId);
    }
    for (const binding of kept) {
      retained++;
      for (const memberId of binding.memberIds) {
        const [preview, original] = before.portraits[memberId];
        assert.deepEqual(mvRecognitionEdition({...binding, memberId}), {
          preview, original, sourceUrl: before.sourceUrl, label: binding.label ?? before.label,
        });
      }
    }
  }
  assert.equal(retained, 21);
  const promise = originals.filter(row => row['作品'] === 'Promise');
  assert.equal(promise.length, 6);
  assert.equal(promisePhotos.length,6);
  for (const row of promise) {
    const photo=mvRecognitionEdition(row);
    const archive=december.former['everglow-pirate'];
    const member=promisePhotos.find(r=>r.memberId===row.memberId);
    assert.equal(photo.label,'Promise · 同期认人照');
    assert.equal(photo.original,member['官方原图URL']);
    assert.equal(photo.sourceUrl,member['官帖与图序']);
    assert.equal(photo.previousEdition.original,archive.portraits[row.memberId][1]);
    assert.equal(photo.previousEdition.sourceUrl,archive.sourceUrl);
  }
});

// Use the same React context in both the artist wrapper and the public photo.
let renderer;
function components() {
  if (renderer) return renderer;
  const build = require('esbuild').buildSync({
    stdin: {contents: [
      "export {WorkDetail} from './components/catalog/work-detail';",
      "export {MemberDetail} from './components/catalog/member-detail';",
      "export {PublicAccessProvider} from './components/public-access';",
      "export {ArtistRecognition} from './components/artist-recognition';",
      "export {MemberWorkIdentityPhoto} from './components/member-work-identity-photo';",
      "export {artistRecognitionEditions} from './lib/idol/artist-recognition-editions';",
      "export {createRecognitionSelector} from './lib/idol/recognition-edition-lookup';",
    ].join('\n'), resolveDir: path.resolve(__dirname, '..')},
    write: false, bundle: true, platform: 'node', format: 'cjs', jsx: 'automatic',
    external: ['react', 'react/*', 'react-dom', 'react-dom/*'], loader: {'.css': 'empty'},
  });
  const bundle = {exports: {}};
  require('node:vm').compileFunction(build.outputFiles[0].text, ['module', 'exports', 'require'])(bundle, bundle.exports, require);
  renderer = bundle.exports;
  return renderer;
}

test('all 91 rating links stay on their original cards, including 27 members outside the 64 updates', () => {
  const {tables} = require('../data/snapshot.json');
  const load = require('./helpers/public-artist-loader.cjs');
  const {F} = load('lib/idol/fields.ts');
  const {asIds, asUrl, videoId} = load('lib/idol/values.ts');
  // Only IDs, public names and relationships are read from the repository
  // fixture. Every owner control and visitor page uses empty synthetic scores.
  const {WorkDetail, PublicAccessProvider, MemberDetail} = components();
  let total = 0, unchanged = 0;
  for (const item of december.works) {
    const [source] = tables.works.records.filter(record => record.recordId === item.workId);
    assert.equal(videoId(asUrl(source.fields[F.works.url])), item.videoId);
    const linked = tables.ratings.records.filter(row => asIds(row.fields[F.ratings.works]).includes(item.workId));
    assert.deepEqual(linked.map(row => row.recordId), item.ratings.map(row => row.ratingId));
    assert.deepEqual(asIds(source.fields[F.works.ratings]), linked.map(row => row.recordId));
    const work = {...currentWork(item), song: item.title, name: item.title, groupIds: asIds(source.fields[F.works.groups]), score: null, stageScore: null};
    const cards = approvedCards(item);
    const ratings = linked.map((row, index) => {
      const memberIds = asIds(row.fields[F.ratings.members]), workIds = asIds(row.fields[F.ratings.works]);
      assert.deepEqual(memberIds, [item.ratings[index].memberId]);
      assert.deepEqual(workIds, [work.id]);
      return {id: row.recordId, memberIds, workIds, photo: null, score: null, stylingScore: null, note: '', memory: ''};
    });
    const members = item.ratings.map(({memberId: id, member: name}) => {
      const record = tables.members.records.find(row => row.recordId === id);
      assert.equal(record.fields[F.members.stageName], name);
      return {id, name, stageName: name, groupIds: asIds(record.fields[F.members.groups]), photo: null};
    });
    const data = {mode: 'live', members, groups: [], works: [work], ratings};
    const page = React.createElement(PublicAccessProvider, {canEdit: true}, React.createElement(WorkDetail, {work, data}));
    const cast = parse(renderToStaticMarkup(page)).querySelectorAll('.cast-card');
    assert.equal(cast.length, item.ratings.length, item.title);
    for (const [index, node] of cast.entries()) {
      const {ratingId: id, memberId} = item.ratings[index];
      assert.equal(node.getAttribute('data-native-score-record'), id);
      assert.equal(node.getAttribute('data-photo-member'), memberId);
      const editor = node.querySelector('.mv-photo-score .editor-open, .mv-photo-score [data-score-record]');
      assert.ok(editor, id);
      if (editor.hasAttribute('data-score-record')) assert.equal(editor.getAttribute('data-score-record'), id);
      const key = {workId: item.workId, videoId: item.videoId, memberId};
      const original = media.portraits.find(row => releaseKey(row) === releaseKey(key));
      const card = cards.find(row => row.memberId === memberId);
      const expected = card?.preview ?? require('./helpers/image-dependency-loader.cjs').expectedPublicPortrait(original).src;
      assert.equal(node.querySelector('.mv-identity-frame img').getAttribute('src'), expected, id);
      assert.equal(node.querySelector('figcaption a').getAttribute('href'), card?.sourceUrl ?? original.sourceUrl);
      const detail = React.createElement(PublicAccessProvider, {canEdit: false},
        React.createElement(MemberDetail, {member: members[index], data}));
      const profile = parse(renderToStaticMarkup(detail)).querySelector('.member-work-card');
      assert.equal(profile.querySelector('[data-member-work-trigger]').getAttribute('data-member-work-trigger'), work.id);
      assert.equal(profile.querySelector('.mv-identity-frame img').getAttribute('src'), expected, id);
      assert.equal(profile.querySelector('figcaption a').getAttribute('href'), card?.sourceUrl ?? original.sourceUrl);
      assert.equal(profile.querySelector('.editor-open'), null);
      if (!card) {
        assert.equal(mvRecognitionEdition(key), null, id);
        assert.equal(node.querySelector('figcaption a').getAttribute('href'), original.sourceUrl);
        unchanged++;
      }
      total++;
    }
  }
  assert.deepEqual([total, unchanged], [91, 27]);
});

for (const slug of ['triples', 'purplekiss', 'idle', 'aespa', 'billlie', 'everglow']) {
  test(slug + ' independently projects the reviewed series to public member portraits without other groups', () => {
    const {ArtistRecognition, MemberWorkIdentityPhoto, artistRecognitionEditions, createRecognitionSelector} = components();
    const select = createRecognitionSelector(artistRecognitionEditions(slug));
    const unrelated = createRecognitionSelector(artistRecognitionEditions(slug==='everglow'?'aespa':'everglow'));
    const group = december.works.filter(work => work.slug === slug);
    for (const work of group) {
      for (const card of approvedCards(work)) {
        const {name, memberId, preview, original, sourceUrl, label} = card;
        const key = {workId: work.workId, videoId: work.videoId, memberId};
        const selected = select(key);
        assert.deepEqual(selected, mvRecognitionEdition(key), releaseKey(key));
        assert.equal(selected.original, original, name);
        assert.equal(select({...key, videoId: 'zzzzzzzzzzz'}), null);
        assert.equal(unrelated(key), null);
        const frame = React.createElement(MemberWorkIdentityPhoto, {
          work: currentWork(work), memberId, label: name, live: false, className: 'portrait',
        });
        const page = React.createElement(ArtistRecognition, {slug}, frame);
        const tree = parse(renderToStaticMarkup(page));
        const button = tree.querySelector('[data-member-work-identity]');
        assert.equal(button.getAttribute('data-identity-source'), 'named-series');
        assert.equal(button.getAttribute('aria-label'), '查看' + name + '的' + label + '原图');
        assert.equal(button.querySelector('img').getAttribute('src'), preview);
        assert.equal(tree.querySelector('[data-identity-caption] a').getAttribute('href'), sourceUrl);
        const prior = media.portraits.find(row => releaseKey(row) === releaseKey(key));
        const old = tree.querySelector('.member-work-photo-history');
        if (card.retained) assert.equal(old, null);
        else assert.equal(old.querySelector('a').getAttribute('href'), prior.sourceUrl);
      }
    }
  });
}
