'use strict';

// Only approved public references. W!TCHX uses a group roster and profile
// photos, never a claim that a member appears in the lyric video.
const {randomInt} = require('node:crypto');
const {harness} = require('../helpers/personal-mv-ratings.cjs');
const releases = require('../../data/reviewed-editorial-work-imports.json');

function scoreTarget(slug = 'atheart') {
  if (!['atheart','witchx'].includes(slug)) throw Error('请选择已核对的测试作品');
  const roster = slug === 'witchx';
  const editorial = roster ? require('../../data/witchx-review-editorial.json') : require('../../data/atheart-review-editorial.json');
  const release = releases.find(r => r.workId === (roster ? 'recNativeMvDYigxyW8Oiw' : 'recNativeMvb6bSGu1YdRM'));
  const count = roster ? 5 : 7;
  if (release.groupId !== editorial.group.id || release.group !== editorial.group.name ||
      release.videoId !== (roster ? 'DYigxyW8Oiw' : 'b6bSGu1YdRM') || release.song !== (roster ? 'BLALA' : '3!4!')) {
    throw Error('作品版本或团体已变更，请先核对测试范围。');
  }
  let memberIds, photos;
  if (roster) {
    const source = require('../../data/witchx-artist.json');
    const video = require('../../data/witchx-native-design.json').works.find(row => row.key === 'blala-lyric');
    if (source.groupId !== release.groupId || video.videoId !== release.videoId || video.preview !== release.poster ||
        release.version !== 'Official Lyric Video' || release.videoType !== '歌词影像' || video.memberIds.length !== 0) {
      throw Error('W!TCHX 歌词影像或成员关系已变更，请先核对。');
    }
    memberIds = editorial.members.map(m => m.id);
    photos = Object.fromEntries(editorial.members.map(({id, stageName}) => {
      const portrait = source.portraits[id];
      if (portrait?.stageName !== stageName || portrait.sourceUrl !== 'https://kpopmedia.co.kr/') throw Error('成员档案卡不一致');
      return [id, portrait.image];
    }));
  } else {
    const sources = require('../../data/imported-work-credits-and-portraits.json');
    const matches = r => r.workId === release.workId && r.groupId === release.groupId && r.videoId === release.videoId;
    memberIds = sources.credits.find(matches).memberIds;
    const portraits = sources.recognition.find(matches).portraits;
    photos = Object.fromEntries(portraits.map(p => [p.memberId, p.src]));
    if (portraits.length !== count) throw Error('AtHeart 公开认人照数量有误');
  }
  if (memberIds.length !== count || new Set(memberIds).size !== count ||
      new Set(Object.values(photos)).size !== count || memberIds.some(id => !photos[id])) {
    throw Error('成员名单或照片已变更，请先核对测试范围。');
  }
  const members = memberIds.map(id => {
    const {stageName, cnName} = editorial.members.find(m => m.id === id);
    return {id, name:stageName, stageName, cnName, groupIds:[release.groupId], formerGroupIds:[],
      favorite:null, note:'', photo:null};
  });
  const work = {
    id:release.workId, groupIds:[release.groupId], name:release.song, song:release.song,
    url:'https://www.youtube.com/watch?v=' + release.videoId, officialTitle:release.officialTitle,
    channel:release.channel, version:release.version, videoType:release.videoType, releaseDate:release.releaseDate,
    ratingIds:[], score:null, stageScore:null, watched:'', note:'', verification:'', stage:null,
    stageSupplement:null, placeholder:null,
  };
  const catalog = {
    mode:'live', members, works:[work], ratings:[],
    groups:[{id:release.groupId, name:release.group, memberIds, workIds:[work.id], note:'', average:null, ratedCount:0}],
  };
  const assets = [release.poster, ...Object.values(photos)];
  if (assets.some(src => !src.startsWith('/artist/' + slug + '/') ||
      !/^\/artist\/(?:atheart|witchx)\/[a-zA-Z0-9-]+\/[a-zA-Z0-9-]+\.(jpg|webp)$/.test(src))) {
    throw Error('仅可载入已核对的本团公开展示图。');
  }
  return {slug, release, work, memberIds, catalog, photos, assets};
}

function scoreFixture(slug = 'atheart') {
  const {work, memberIds, catalog, release, photos} = scoreTarget(slug);
  const {api, sql, seed, model} = harness({scoreOnly:true});
  // A tab from a previous fixture cannot submit against the new SQLite scope.
  sql.prepare('UPDATE idol_storage_control SET epoch=? WHERE id=?').run(randomInt(1, 2 ** 44), 'main');
  const {F} = api;
  seed('works', work.id, {[F.works.url]:work.url, [F.works.groups]:work.groupIds, [F.works.song]:work.song});
  for (const member of catalog.members) seed('members', member.id, {[F.members.groups]:member.groupIds});
  let fault = null, attempts = 0, busy = false;

  async function read() {
    const control = await api.ownControl('owner');
    const personalMvRatings = await api.personalMvRatingsForOwner('owner', control, catalog, work.id);
    const writes = sql.prepare("SELECT count(*) AS n FROM idol_saves WHERE status='done'").get().n;
    return {catalog:{...catalog, personalMvRatings}, photos, writes, attempts, fault};
  }

  async function save(body) {
    if (busy) return [409, {error:'BUSY', message:'上一笔仍在保存，请稍后重试。'}];
    if (body?.workId !== work.id || body.videoId !== release.videoId || !memberIds.includes(body.memberId) ||
        Object.keys(body).sort().join(',') !== 'memberId,operationId,revision,scope,score,stylingScore,videoId,workId') {
      return [400, {error:'OUT_OF_SCOPE', message:'仅限本作品对应的测试成员。'}];
    }
    busy = true;
    const simulated = fault;
    fault = null;
    model.failSecond = simulated === 'fail';
    attempts++;
    try {
      // No login, owner identifier or credentials are ever supplied by the
      // browser. This is the test partition created by the existing harness.
      const receipt = await api.savePersonalMvRating('owner', body);
      if (simulated === 'lose') return [503, {error:'SAVE_UNRESOLVED', message:'模拟回执丢失。请核对上次保存。'}];
      return [200, receipt];
    } catch (error) {
      if (error.message === 'synthetic interruption') {
        return [503, {error:'SAVE_UNRESOLVED', message:'模拟写入失败，已回滚。请核对上次保存。'}];
      }
      if ([400,403,404,409].includes(error.status)) return [error.status, {error:error.code, message:error.message}];
      return [500, {error:'FIXTURE_ERROR', message:'本机测试保存未完成，请核对上次保存。'}];
    } finally {
      model.failSecond = false;
      busy = false;
    }
  }

  return {
    read, save, get busy() { return busy; },
    arm(action) {
      if (busy || !['fail', 'lose', 'cancel'].includes(action)) return false;
      fault = action === 'cancel' ? null : action;
      return true;
    },
    close() { sql.close(); },
  };
}

module.exports = {scoreFixture, scoreTarget};
