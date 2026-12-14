'use strict';

// Use the same public projection and approved imports for a live local walk
// and offline checks of its receipts. Loading the plan never starts a server.
const path = require('node:path');
const {buildSync} = require('esbuild');
const Module = require('node:module');
const registry = require('../../data/artist-timeline-registry.json');
const snapshot = require('../../data/snapshot.json');
const root = path.resolve(__dirname, '../..');

const built = buildSync({stdin:{contents:[
  "export {F} from './lib/idol/fields'",
  "export {projectCatalog} from './lib/idol/catalog'",
  "export {projectBrowserCatalog,withoutStageCandidates} from './lib/idol/browser-catalog'",
  "export {projectArtistCatalog} from './lib/idol/artist-catalog'",
  "export {findDetailWork,projectWorkCatalog} from './lib/idol/work-catalog'",
  "export {catalogAccessHeader,preferredDetailWork} from './lib/idol/work-catalog-request'",
  "export {projectPublicCatalog} from './lib/idol/public-catalog'",
].join('\n'),resolveDir:root}, platform:'node',format:'cjs',bundle:true,write:false,
  external:['cloudflare:workers','server-only'],logLevel:'silent'});
const mod = new Module(__filename);
mod.require = key => key === 'cloudflare:workers' ? {env:{}} : key === 'server-only' ? {} : require(key);
mod._compile(built.outputFiles[0].text, __filename);
const api = mod.exports;
// The original snapshot is still the default for before/after comparisons.
// Include the two approved later releases only in this process, never in D1.
function reviewedCatalogTables(tables) {
  const {works:f} = api.F;
  const records = [...tables.works.records];
  for (const item of require('../../data/reviewed-editorial-work-imports.json')) {
    if (records.some(r=>r.recordId===item.workId) || !registry.some(g=>g.groupId===item.groupId && g.name===item.group)) {
      throw Error('Check the reviewed import against the snapshot and group registry.');
    }
    records.push({recordId:item.workId,fields:{
      [f.name]:item.group+' · '+item.song, [f.song]:item.song, [f.groups]:[item.groupId],
      [f.url]:'https://www.youtube.com/watch?v='+item.videoId, [f.channel]:item.channel,
      [f.videoType]:item.videoType, [f.version]:item.version, [f.officialTitle]:item.officialTitle,
      [f.releaseDate]:item.releaseDate, [f.source]:item.source,
    }});
  }
  return {...tables, works:{...tables.works,records}};
}

function createJourneyCatalog(reviewedImports = false) {
  const tables=reviewedImports ? reviewedCatalogTables(snapshot.tables) : snapshot.tables;
  const data = api.projectCatalog(tables,'live',snapshot.capturedAt);
  // Only identities and public content are needed to navigate. Do not serve personal observations.
  for (const row of [...data.groups,...data.members,...data.works,...data.ratings]) {
    for (const field of ['note','memory','watched']) if (field in row) row[field]='';
    for (const field of ['score','stageScore','stylingScore','average']) if (field in row) row[field]=null;
    if ('favorite' in row) row.favorite=null;
    if ('ratedCount' in row) row.ratedCount=0;
  }
  data.counts.ratedWorks=0;
  data.counts.scoreSum=0;
  function inventory(libraryOnly) {
    const helpers = libraryOnly ? null : require('../fixtures/artist-journey-routes.cjs');
    return registry.map(g=>({...g, routes:helpers?[...helpers.artistJourneys(g.slug),...helpers.nativeMemberJourneys(g.slug)]:[],
      members:data.members.filter(m=>[...m.groupIds,...(m.formerGroupIds||[])].includes(g.groupId)).map(m=>m.id),
      works:data.works.filter(w=>w.groupIds.includes(g.groupId)).map(w=>({id:w.id,title:w.song||w.name,mv:!!w.url&&!w.placeholder,stage:!!w.stage}))}));
  }
  return {registry, api, data, inventory};
}

module.exports = {createJourneyCatalog};
