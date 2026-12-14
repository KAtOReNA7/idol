// Run from apps/idol-site. This dated batch owns only its reviewed QWER and UNIS displays.
async function prepare(){
  const {default:fs}=await import('node:fs');
  const path=await import('node:path');
  const {createHash,randomUUID}=await import('node:crypto');
  const {default:sharp}=await import('sharp');
  const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
  const readJSON=file=>JSON.parse(fs.readFileSync(file,'utf8'));
  const manifest=readJSON('docs/portrait-sources-20261016.json');
  if(!Array.isArray(manifest)||manifest.length!==12)throw Error('Expected all 12 reviewed portraits');
  const groups=new Map(['qwer','unis'].map(slug=>[slug,readJSON('data/'+slug+'-artist.json')]));
  const members=new Set(),targets=new Set();
  const batch=manifest.map(row=>{
    const {memberId,group,groupId,snapshotStageName,originalAsset,displayAsset}=row;
    const artist=groups.get(group),person=artist?.portraits?.[memberId];
    if(!person||artist.groupId!==groupId||person.stageName!==snapshotStageName||person.image!==displayAsset)
      throw Error('Unrecognized portrait binding: '+memberId);
    const folder='/artist/'+group+'/verified-20261016/';
    if(!displayAsset.startsWith(folder)||!/^[a-z0-9-]+\.webp$/.test(displayAsset.slice(folder.length))||
       originalAsset!==displayAsset.slice(0,-5)+(group==='qwer'?'.jpg':'.png'))
      throw Error('Unexpected portrait path: '+memberId);
    if(members.has(memberId)||targets.has(displayAsset))throw Error('Repeated portrait: '+memberId);
    members.add(memberId);targets.add(displayAsset);
    const source=path.resolve('public'+originalAsset),output=path.resolve('public'+displayAsset);
    const directory=path.dirname(output);
    if(path.relative(directory,fs.realpathSync(directory))||!fs.lstatSync(source).isFile())
      throw Error('Unexpected portrait location: '+memberId);
    const info=fs.lstatSync(output,{throwIfNoEntry:false});
    if(info&&!info.isFile())throw Error('Unexpected display destination: '+memberId);
    return {row,source,output,previous:info?fs.readFileSync(output):null};
  });

  // Verify every candidate before replacing even the first file. A different
  // encoder may produce a valid image which is not the reviewed derivative.
  const changes=[];
  for(const item of batch){
    const {source,row,previous}=item;
    const original=fs.readFileSync(source);
    if(hash(original)!==row.sha256)throw Error('Original source mismatch: '+row.memberId);
    const bytes=await sharp(original).rotate().resize({width:1000,withoutEnlargement:true})
      .webp({quality:86,effort:5}).toBuffer();
    if(hash(bytes)!==row.displaySha256)throw Error('Display derivative mismatch: '+row.memberId);
    if(!previous?.equals(bytes))changes.push({...item,bytes,staged:item.output+'.tmp.'+randomUUID()});
  }

  const pending=new Set(),replaced=[];
  function stage(file,bytes){
    const fd=fs.openSync(file,'wx');
    pending.add(file);
    try{fs.writeFileSync(fd,bytes);}finally{fs.closeSync(fd);}
    if(!fs.readFileSync(file).equals(bytes))throw Error('Incomplete staged display: '+file);
  }
  function replace({staged,output}){
    fs.renameSync(staged,output);
    pending.delete(staged);
  }
  try{
    for(const item of changes)stage(item.staged,item.bytes);
    for(const item of changes){
      const {previous,output}=item;
      const info=fs.lstatSync(output,{throwIfNoEntry:false});
      if(previous?(!info?.isFile()||!fs.readFileSync(output).equals(previous)):info)
        throw Error('Display changed during preparation: '+output);
      replace(item);replaced.push(item);
    }
  }catch(error){
    const failures=[];
    for(const item of replaced.reverse()){
      try{
        if(!fs.readFileSync(item.output).equals(item.bytes))throw Error('Display changed during recovery: '+item.output);
        if(item.previous){stage(item.staged,item.previous);replace(item);}
        else fs.unlinkSync(item.output);
      }catch(failure){failures.push(failure);}
    }
    if(failures.length)throw new AggregateError([error,...failures],'Some displays could not be restored');
    throw error;
  }finally{
    for(const file of pending)fs.rmSync(file,{force:true});
  }
  console.log('12 reviewed originals retained; display derivatives verified. Updated '+changes.length+'.');
}
prepare().catch(error=>{console.error(error);process.exitCode=1;});
