const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),Module=require('node:module');
const {readFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const esbuild=require('esbuild'),root=path.resolve(__dirname,'..'),manifest=require('../data/production-asset-delivery.json');
const result=esbuild.buildSync({entryPoints:[path.join(root,'lib/public-asset-delivery.ts')],bundle:true,write:false,platform:'node',format:'cjs',logLevel:'silent'});
const m=new Module(__filename,module);m._compile(result.outputFiles[0].text,__filename);const {publishedPublicAsset}=m.exports;
const asset=manifest.assets.find(r=>r.delivery==='remote'),url='https://formal.example'+asset.path;
const request=(pathname,method='GET')=>new Request(pathname.startsWith('https:')?pathname:'https://formal.example'+pathname,{method});
test('Nobody Knows streams its four release originals and keeps its four matching card previews in the package',()=>{
 const edition=require('../data/mv-recognition-editions.json')['born-to-be-xx-2023'];
 const delivery=require('../data/kissoflife-portrait-asset-delivery.json');
 const portraits=Object.values(edition.portraits);
 assert.equal(portraits.length,4);
 const paths=kind=>delivery.assets.filter(row=>row.delivery===kind).map(row=>row.path).sort();
 assert.deepEqual(paths('remote'),portraits.map(photo=>photo.original).sort());
 assert.deepEqual(paths('local'),portraits.map(photo=>photo.preview).sort());
});
test('WOOAH and aespa keep nine named previews local and the sixth WOOAH member on her prior delivery',()=>{
 const editions=require('../data/mv-recognition-editions.json');
 const delivery=require('../data/wooah-aespa-portrait-asset-delivery.json');
 const wooah=Object.values(editions['wooah-exclamation-202005'].portraits);
 const aespa=Object.values(editions['aespa-forever-202102'].portraits);
 const debut=wooah.filter(row=>row.original.startsWith('/artist/recognition-editions/wooah/exclamation-'));
 assert.deepEqual([wooah.length,debut.length,aespa.length],[6,5,4]);
 const previous=wooah.find(row=>!debut.includes(row));
 const release=require('../data/mv-release-asset-delivery.json');
 assert(release.assets.some(row=>row.path===previous.original&&row.delivery==='remote'));
 const current=[...debut,...aespa];
 for(const [mode,field,mime,size] of [['remote','original','image/jpeg',36940256],['local','preview','image/webp',188848]]){
  const rows=delivery.assets.filter(row=>row.delivery===mode);
  assert.deepEqual(rows.map(r=>r.path).sort(),current.map(r=>r[field]).sort());
  assert(rows.every(r=>r.mime===mime));
  assert.equal(rows.reduce((sum,row)=>sum+row.bytes,0),size);
 }
 assert.equal(delivery.assets.length,18);
 assert.equal(delivery.publicRef,'61180b5b7c9710b6d4ae79fa86f5304d05e86fe5');
});

test('the nine original URLs stream exact public JPEGs without credentials or card requests',async()=>{
 const series=require('../data/wooah-aespa-portrait-asset-delivery.json');
 for(const row of series.assets){
  const bytes=readFileSync(path.join(root,'public',row.path));
  assert.equal(bytes.length,row.bytes);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),row.sha256);
  const req=new Request('https://formal.example'+row.path+'?ignored=1',{headers:{Authorization:'Bearer synthetic',Cookie:'synthetic=1'}});
  let calls=0;
  const response=await publishedPublicAsset(req,async(target,init)=>{
   calls++;
   assert.equal(target,series.baseUrl+row.path);
   assert.equal(init.method,'GET');
   assert.equal(init.redirect,'manual');
   assert.deepEqual(init.headers,{Accept:'image/jpeg','Accept-Encoding':'identity'});
   return new Response(bytes,{headers:{'Content-Type':'image/jpeg','Content-Length':String(bytes.length)}});
  });
  if(row.delivery==='local'){
   assert.equal(calls,0);
   assert.equal(response,null);
  }else{
   assert.equal(calls,1);
   assert.equal(response.status,200);
   assert.equal(response.headers.get('X-Idol-Original-Ref'),series.publicRef);
   assert.equal(response.headers.get('Content-Type'),row.mime);
   assert.equal(response.headers.get('Content-Length'),String(row.bytes));
   assert(Buffer.from(await response.arrayBuffer()).equals(bytes),row.path);
  }
 }
});

test('reviewed recognition photos use their own immutable sources and display images stay local', async () => {
 const {deliverySources}=await import('../scripts/asset-delivery-sources.mjs');
 const sources=deliverySources.filter(([name])=>name!=='production').map(([name])=>require('../data/'+name+'-asset-delivery.json'));
 const previous = new Set(manifest.assets.map(row => row.path));
 const restricted = new Set(require('../scripts/udtt-private-build-assets-manifest.json').files.map(row => row.sha256));
 for (const series of sources) for (const row of series.assets) {
  assert(!previous.has(row.path) && !restricted.has(row.sha256), row.path);
  previous.add(row.path);
  if (row.delivery === 'local') {
   assert.equal(await publishedPublicAsset(request(row.path), () => assert.fail(row.path)), null);
   continue;
  }
  const response = await publishedPublicAsset(request(row.path, 'HEAD'), async target => {
   assert.equal(target, series.baseUrl + encodeURI(row.path));
   return new Response(null, {headers: {'Content-Type': row.mime, 'Content-Length': String(row.bytes)}});
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('X-Idol-Original-Ref'), series.publicRef);
  assert.equal(response.headers.get('X-Idol-Expected-Sha256'), row.sha256);
 }
});
test('only fixed public originals are proxied; APIs, private paths, local originals and mutations retain app handling',async()=>{
 const forbidden=async()=>{throw Error('Unexpected external fetch')};
 for(const p of ['/api/save','/api/media?table=members','/api/editorial-assets','/signin-with-chatgpt','/unknown.jpg','/artist/udtt/batch-b-20261016/group.display.jpg',...require('../scripts/udtt-private-build-assets-manifest.json').files.map(r=>r.path),manifest.assets.find(r=>r.delivery==='local').path])assert.equal(await publishedPublicAsset(request(p),forbidden),null);
 for(const method of ['POST','PUT','DELETE','PATCH'])assert.equal(await publishedPublicAsset(request(url,method),forbidden),null);
});
test('forwards only the immutable path, streams unchanged bytes and does not forward caller credentials/query/headers',async()=>{
 const bytes=new Uint8Array([0,1,2,255]),req=new Request(url+'?token=private',{headers:{Authorization:'Bearer private',Cookie:'private=yes',Origin:'https://formal.example'}});
 let called;const response=await publishedPublicAsset(req,async(u,init)=>{called={u,init};return new Response(bytes,{headers:{'Content-Type':asset.mime}})});
 assert.equal(called.u,manifest.baseUrl+encodeURI(asset.path));assert.deepEqual(called.init.headers,{'Accept':asset.mime,'Accept-Encoding':'identity'});assert.equal(called.init.redirect,'manual');assert.deepEqual(new Uint8Array(await response.arrayBuffer()),bytes);assert.equal(response.headers.get('X-Idol-Expected-Sha256'),asset.sha256);assert.equal(response.status,200);
});
test('HTML, wrong length, redirects, HTTP errors and network errors do not replace originals',async()=>{
 for(const response of [new Response('error',{status:404}),new Response('html',{headers:{'Content-Type':'text/html'}}),new Response('compressed',{headers:{'Content-Type':asset.mime,'Content-Encoding':'gzip'}}),new Response('wrong',{headers:{'Content-Type':asset.mime,'Content-Length':'1'}}),new Response(null,{headers:{'Content-Type':asset.mime}}),new Response(null,{status:302,headers:{Location:'https://other.invalid'}})]){
  const actual=await publishedPublicAsset(request(url),async()=>response);assert.equal(actual.status,502);assert.equal(actual.headers.get('Cache-Control'),'no-store');
 }
 assert.equal((await publishedPublicAsset(request(url),async()=>{throw Error('offline')})).status,502);
});
test('a truncated original remains a failed stream instead of becoming a successful image body',async()=>{
 const body=new ReadableStream({start(controller){controller.enqueue(new Uint8Array([1,2,3]));controller.error(Error('original stream interrupted'));}});
 const response=await publishedPublicAsset(request(url),async()=>new Response(body,{headers:{'Content-Type':asset.mime,'Content-Length':String(asset.bytes)}}));
 await assert.rejects(response.arrayBuffer(),/original stream interrupted/);
});
test('the header deadline cannot abort an accepted original while its body is streaming',async(t)=>{
 t.mock.timers.enable({apis:['setTimeout']});let signal;
 const response=await publishedPublicAsset(request(url),async(u,init)=>{signal=init.signal;return new Response(new Uint8Array([1,2,3]),{headers:{'Content-Type':asset.mime}})});
 t.mock.timers.tick(31000);assert.equal(signal.aborted,false);
 assert.deepEqual(new Uint8Array(await response.arrayBuffer()),new Uint8Array([1,2,3]));
});
test('generic binary originals require the native raster signature and preserve every streamed byte',async()=>{
 const jpeg=manifest.assets.find(r=>r.delivery==='remote'&&r.mime==='image/jpeg');
 const bytes=new Uint8Array([255,216,255,235,0,1,2,3,4,5,6,7,8,9]);
 const response=await publishedPublicAsset(request(jpeg.path),async()=>new Response(bytes,{headers:{'Content-Type':'application/octet-stream'}}));
 assert.equal(response.status,200);assert.equal(response.headers.get('Content-Type'),'image/jpeg');assert.deepEqual(new Uint8Array(await response.arrayBuffer()),bytes);
 const bad=await publishedPublicAsset(request(jpeg.path),async()=>new Response('<html>error</html>',{headers:{'Content-Type':'application/octet-stream'}}));assert.equal(bad.status,502);
});
test('HEAD validates metadata with no response body and the private files are absent from the allowlist',async()=>{
 const response=await publishedPublicAsset(request(url,'HEAD'),async(u,init)=>{assert.equal(init.method,'HEAD');return new Response(null,{headers:{'Content-Type':asset.mime,'Content-Length':String(asset.bytes)}})});
 assert.equal(response.status,200);assert.equal(await response.text(),'');
 for(const row of require('../scripts/udtt-private-build-assets-manifest.json').files)assert(!manifest.assets.some(r=>r.path===row.path));
 const privateHashes=new Set(require('../scripts/udtt-private-build-assets-manifest.json').files.map(r=>r.sha256));assert(!manifest.assets.some(r=>privateHashes.has(r.sha256)));
});
