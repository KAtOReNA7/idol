const {parse} = require('next/dist/compiled/node-html-parser');
const {registry, artistCatalog, renderArtist} = require('../fixtures/current-artist-pages.cjs');

// Preserve the actual roster and member routes. Only the works and ratings
// are invented, so the public recognition library cannot mask missing photos.
function memberLookScenario(slug) {
  const group = registry.find(g => g.slug === slug);
  const data = artistCatalog(group);
  const member = data.members.find(m => m.groupIds.includes(group.groupId));
  const query = {section:'members', member:member.id};
  const returnTo = group.path+'?'+new URLSearchParams(query);
  data.mode = 'live';
  data.works = [0,1,2].map(i => ({
    id:'recTestWork'+i, groupIds:[group.groupId], song:'Test MV '+i, videoType:'MV',
    url:'https://www.youtube.com/watch?v=TEST000000'+i,
  }));
  data.ratings = data.works.map((work,i) => ({
    id:'recTestRating'+i, memberIds:[member.id], workIds:[work.id],
    score:0, stylingScore:null, photo:null,
  }));
  const rating = data.ratings[0];
  rating.photo = {
    table:'ratings', recordId:rating.id, index:0, fieldId:'photos',
    sourceKind:'mv_still', kind:'本 MV 截图',
    nativeIdentity:{memberId:member.id,workId:data.works[0].id},
  };
  const page = async () => parse(await renderArtist(group,query,data,{canEdit:true}));
  return {data,member,rating,page,returnTo};
}

module.exports = {memberLookScenario};
