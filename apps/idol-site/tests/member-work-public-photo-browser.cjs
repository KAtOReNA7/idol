'use strict';
// Read-only member page QA. Only public tuples and measured local originals are
// exported to the Codex driver. A supplied fixture never grants editing access.
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const sharp=require('sharp');
const {loopback,start,appResponse,showScriptErrors,requireAnonymous,save}=require('./browser/qa-host.cjs');
const load=require('./helpers/public-artist-loader.cjs');
const {memberWorkPhoto,memberWorks}=require('./helpers/image-dependency-loader.cjs').imageDependency('@/lib/idol/member-work-photo');
const {artistRecognitionEditions}=load('lib/idol/artist-recognition-editions.ts');
const {createRecognitionSelector}=load('lib/idol/recognition-edition-lookup.ts');
const registry=require('../data/artist-timeline-registry.json');
const groups=['xg','aespa','babymonster','hearts2hearts','itzy','katseye','kiiikiii','kissoflife','saymyname','stayc','illit','ive','madein','purplekiss','qwer','rescene','triples','loona','meovv','newjeans','adya','geenius','oddyouth','bewave','candyshop','youngposse'];
const publicRoot=path.resolve(__dirname,'../public');

async function targetsFor(slug,data){
  const entry=registry.find(row=>row.slug===slug);
  assert.ok(entry&&entry.path==='/artists/'+slug,slug);
  const member=data.members.find(m=>(m.groupIds.includes(entry.groupId)||m.formerGroupIds?.includes(entry.groupId))&&
    data.ratings.some(r=>r.memberIds.includes(m.id)));
  assert.ok(member,slug+' 缺少关联成员');
  const select=createRecognitionSelector(artistRecognitionEditions(slug));
  const expected=[];
  for(const {work} of memberWorks(data,member.id)){
    const photo=memberWorkPhoto(work,member.id,null,false,select);
    if(!photo?.publicImage)continue;
    const {original,label,src,publicImage}=photo;
    const local=original.startsWith('/artist/');
    const item={workId:work.id,videoId:publicImage.videoId,song:work.song,label,src,local};
    if(local){
      const file=path.resolve(publicRoot,'.'+original);
      assert.ok(file.startsWith(publicRoot+path.sep),'原图必须在已公开的素材目录内');
      const {width,height}=await sharp(file).metadata();
      if(original===publicImage.src)assert.deepEqual({width,height},{width:publicImage.width,height:publicImage.height});
      Object.assign(item,{original,width,height});
    }
    expected.push(item);
  }
  assert.ok(expected.some(item=>item.local),slug+' 没有本机原图可核对');
  return {slug,memberId:member.id,path:entry.path+'?section=members&member='+encodeURIComponent(member.id),expected};
}

async function main(){
  const base=loopback(process.argv[2]||process.env.IDOL_BASE_URL||'http://127.0.0.1:8873');
  const directory=process.argv[3]||process.env.QA_OUTPUT;
  const out=directory?path.resolve(directory):fs.mkdtempSync(path.join(os.tmpdir(),'idol-member-images-'));
  const anonymous=await requireAnonymous(base);
  const specified=process.env.PUBLIC_CATALOG_FIXTURE;
  const data=specified?load('lib/idol/public-catalog.ts').projectPublicCatalog(JSON.parse(fs.readFileSync(specified,'utf8'))):anonymous;
  if(specified){
    // A fixture is only used to provide the public relationships and images.
    for(const row of [...data.groups,...data.members,...data.works,...data.ratings]){
      for(const key of ['note','memory','watched'])if(key in row)row[key]='';
      for(const key of ['score','stageScore','stylingScore','favorite','average'])if(key in row)row[key]=null;
      if('ratedCount' in row)row.ratedCount=0;
    }
    data.counts.ratedWorks=0;data.counts.scoreSum=0;
  }
  const selected=process.env.QA_GROUPS?process.env.QA_GROUPS.split(','):groups;
  const targets=[];
  for(const slug of selected)targets.push(await targetsFor(slug,data));
  if(process.argv.includes('--prepare-only')){
    save(path.join(out,'targets.json'),{origin:base,targets});
    console.log('本机原图核验目标已准备，页面未打开。',targets.length);
    return;
  }
  const resourceFailures=[];
  const {origin}=await start({
    async route(context){
      const {url,reply}=context;
      const {type,body,status}=await appResponse(base,context,{
        catalog:specified?()=>data:undefined,
        observer:showScriptErrors,
      });
      if(status>=400){
        resourceFailures.push({path:url.pathname,status});
        save(path.join(out,'resource-failures.json'),resourceFailures);
      }
      reply(body,type,status);
    },
  });
  save(path.join(out,'targets.json'),{origin,targets});
  save(path.join(out,'resource-failures.json'),resourceFailures);
  const driver=pathToFileURL(path.join(__dirname,'browser/member-photo-controls.mjs')).href;
  console.log('nodeRepl.write(await (await import('+JSON.stringify(driver)+')).run(iab,'+JSON.stringify(out)+'))');
}
if(require.main===module)main().catch(error=>{console.error(error);process.exitCode=1;});
