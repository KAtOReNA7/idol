const test=require('node:test'),assert=require('node:assert/strict');
const {applyReviewedWorkMetadata:apply}=require('./helpers/public-artist-loader.cjs')('lib/idol/reviewed-work-metadata.ts');
const evidence=require('../data/public-work-metadata-completion.json');
const {titleCorrections}=require('../../../docs/codex/evidence/20261213-playback/public-oembed.json');
const {withReviewedFilmTitle}=require('./helpers/public-artist-loader.cjs')('lib/idol/reviewed-video-title.ts');

test('two Rocket Punch URL placeholders change only when the original work, song, group, video and title still agree',()=>{
 const inventory=require('../data/stages/inventory.json').works;
 const archive=require('../data/rocketpunch-public.json');
 assert.deepEqual(inventory.filter(w=>w.mv.officialTitle?.startsWith('- YouTube (')).map(w=>w.recordId).sort(),
   titleCorrections.map(w=>w.workId).sort());
 for(const row of titleCorrections){
  const original=inventory.find(w=>w.recordId===row.workId);
  assert.equal(original.mv.officialTitle,row.oldTitle);
  assert.equal(original.mv.url,row.url);
  assert.equal(original.mv.videoId,row.videoId);
  assert.deepEqual(original.groupIds,[row.groupId]);
  const input={...original.mv,id:original.recordId,song:original.song,groupIds:original.groupIds,
   score:0,stageScore:0,watched:'已观看',note:'synthetic',ratingIds:['synthetic']};
  const before=structuredClone(input),output=apply(input);
  assert.deepEqual(input,before);
  assert.deepEqual(output,{...before,officialTitle:row.title});
  assert.strictEqual(apply(output),output);
  for(const patch of [{id:'other'},{groupIds:[]},{groupIds:['other']},{groupIds:[row.groupId,'other']},
   {song:'other'},{placeholder:true},{videoType:'歌词视频'},{officialTitle:'owner edit'},{officialTitle:''},
   {url:row.url+'&v=TestStage01'},{url:'https://www.youtube.com/watch?v=TestStage01'}]){
   const edited={...input,...patch};
   assert.strictEqual(apply(edited),edited);
  }
  const film=archive.media.find(m=>m.workId===row.workId&&m.kind==='mv');
  assert.equal(film.version,row.oldTitle);
  assert.deepEqual(withReviewedFilmTitle(archive.group.id,film),{...film,version:row.title});
  assert.strictEqual(withReviewedFilmTitle('other',film),film);
  for(const patch of [{id:'other'},{workId:'other'},{kind:'stage'},{version:'owner edit'},
   {title:'other'},{videoId:'TestStage01'},{url:row.url+'&v=TestStage01'}]){
   const edited={...film,...patch};
   assert.strictEqual(withReviewedFilmTitle(archive.group.id,edited),edited);
  }
 }
});

test('the live route component and work detail display the same title and keep the exact return search',async()=>{
 const {parse}=require('next/dist/compiled/node-html-parser');
 const {registry,artistCatalog,renderArtist}=require('./fixtures/current-artist-pages.cjs');
 const {currentDetail}=require('./helpers/current-work-detail.cjs');
 const group=registry.find(g=>g.slug==='rocketpunch'),catalog=artistCatalog(group);
 for(const row of titleCorrections){
  const work=catalog.works.find(w=>w.id===row.workId);
  assert.equal(work.officialTitle,row.title);
  const doc=parse(await renderArtist(group,{section:'works',format:'mv',q:row.title},catalog));
  assert.equal(doc.querySelectorAll('.rp-film').length,1);
  const film=doc.querySelector('[data-media-id="'+row.workId+'-mv"]');
  assert.equal(film.querySelector('.rp-version').text,row.title);
  const link=new URL(film.querySelector('a').getAttribute('href'),'https://test.invalid');
  assert.equal(link.searchParams.get('work'),row.workId);
  const back=new URL(link.searchParams.get('returnTo'),link);
  assert.equal(back.pathname,group.path);
  assert.equal(back.searchParams.get('q'),row.title);
  assert.equal(back.searchParams.get('format'),'mv');
  const detail=currentDetail(row.workId);
  detail.wp.work=apply(detail.wp.work);
  detail.wp.data.works=[detail.wp.work];
  const caption=detail.find(detail.renderWork(),node=>node.props.className==='video-caption');
  assert.equal(detail.txt(detail.find(caption,node=>node.type==='span')),row.title);
 }
});
test('reviewed metadata fills exact-video empty fields without carrying personal values or mutating input',()=>{
 assert.equal(evidence.records.length,26);
 assert.deepEqual(evidence.records.reduce((counts,r)=>{for(const key of Object.keys(r.values))counts[key]=(counts[key]||0)+1;return counts;},{}),{releaseDate:23,officialTitle:2,channel:5});
 for(const row of evidence.records){
  const input={id:row.workId,groupIds:[row.groupId],song:'test',url:`https://www.youtube.com/watch?v=${row.videoId}`,releaseDate:'',officialTitle:'',channel:'',score:0,note:'private-canary',watched:'已观看'};
  const frozen=structuredClone(input),result=apply(input);
  assert.deepEqual(input,frozen);assert.deepEqual(result,{...input,...row.values});
  for(const mismatch of [{id:'unrelated'},{groupIds:['other']},{url:'https://www.youtube.com/watch?v=abcdefghijk'},{placeholder:true}])assert.deepEqual(apply({...input,...mismatch}),{...input,...mismatch});
  const edited={...input,releaseDate:'2000-01-01',officialTitle:'owner-title',channel:'owner-channel'};assert.deepEqual(apply(edited),edited);
 }
});
test('publication timestamps are converted to Korea calendar days; uploader timezone is not assumed to be the release day',()=>{
 for(const row of evidence.records.filter(r=>r.values.releaseDate)){
  const source=row.sources.find(s=>s.kind==='exact_video_publish_timestamp');assert.ok(source);
  assert.equal(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(source.publishTimestamp)),row.values.releaseDate);
 }
 const yoyo=evidence.records.find(r=>r.videoId==='uDYy2UyO1X4');assert.equal(yoyo.values.releaseDate,'2024-02-29');
});
