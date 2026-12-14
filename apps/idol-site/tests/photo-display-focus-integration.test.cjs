const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const React=require('react');
const {MemberDetail,render,projectCatalog,projectBrowserCatalog,F,photoDisplayFocus,appendPhotoCandidates:registry}=require('./helpers/member-photo-view.cjs');
const plain=x=>JSON.parse(JSON.stringify(x));
const nxde=registry.filter(c=>c.candidateVersion==='mv-look.20261019.soldelta4'&&c.song==='Nxde');
function raw(c){return {source_kind:c.kind,candidate_id:c.id,evidence_id:c.evidenceId,member_id:c.memberId,work_id:c.workId,exact_video_id:c.videoId,file_token:'native_photo_'+c.sha256,source_url:c.sourcePageUrl,source_image_url:c.sourceImageUrl,type:c.mime,size:c.byteLength,width:c.width,height:c.height};}
function tables(c,photos=[raw(c)]){return {groups:{records:[]},members:{records:[{recordId:c.memberId,fields:{}}]},works:{records:[{recordId:c.workId,fields:{[F.works.url]:'https://youtube.com/watch?v='+c.videoId,[F.works.song]:c.song,[F.works.note]:'preserved private work note',[F.works.score]:0,[F.works.watched]:'已看'}}]},ratings:{records:[{recordId:c.ratingId,fields:{[F.ratings.members]:[{recordId:c.memberId}],[F.ratings.works]:[{recordId:c.workId}],[F.ratings.photo]:photos,[F.ratings.score]:0,[F.ratings.stylingScore]:0,[F.ratings.recognition]:'本 MV 个人截图',[F.ratings.note]:'preserved private rating note'}}]}};}
const old={file_token:'old-reference'},project=(c,photos)=>projectCatalog(tables(c,photos),'live','now');
test('server computes focus only for all five exact approved originals and browser projection retains only display geometry',()=>{
 assert.equal(nxde.length,5);
 for(const c of nxde){const t=tables(c,[old,raw(c)]),before=JSON.stringify(t),catalog=projectCatalog(t,'live','now'),photo=catalog.ratings[0].photo;assert.equal(JSON.stringify(t),before);assert.equal(photo.index,1);assert.deepEqual(plain(photo.displayFocus),plain(photoDisplayFocus(c.id,c.sha256)));assert.equal(photo.kind,'本 MV 同造型照片');assert.doesNotMatch(photo.kind,/高清|HD|high.res/i);assert.equal(catalog.ratings[0].score,0);assert.equal(catalog.ratings[0].note,'preserved private rating note');assert.equal(catalog.works[0].watched,'已看');const browser=projectBrowserCatalog(catalog);assert.deepEqual(plain(browser.ratings[0].photo.displayFocus),plain(photo.displayFocus));assert.equal(browser.ratings[0].referencePhoto.index,0);for(const secret of [c.id,c.sha256,c.evidenceId,c.sourceImageUrl])assert.ok(!JSON.stringify(browser).includes(secret));}
});
test('wrong SHA, wrong candidate, wrong dimensions and raw focus claims cannot gain approved focus; legacy photos remain unchanged',()=>{
 const c=nxde[0],focus=photoDisplayFocus(c.id,c.sha256);
 for(const change of [{file_token:'native_photo_'+'0'.repeat(64)},{candidate_id:nxde[1].id},{width:350},{displayFocus:focus,evidence_id:'0'.repeat(64)}]){const r=project(c,[old,{...raw(c),...change}]).ratings[0];assert.equal(r.photo.index,0);assert.equal(r.photo.displayFocus,undefined);assert.notEqual(r.photo.sourceKind,'mv_look_photo');}
 const legacy=project(c,[{...old,displayFocus:focus}]).ratings[0].photo;assert.equal(legacy.displayFocus,undefined);
 const nonFocused=registry.find(x=>x.candidateVersion==='mv-look.20261019.soldelta4'&&x.song==='EUNOIA'),ordinary=project(nonFocused).ratings[0].photo;assert.equal(ordinary.sourceKind,'mv_look_photo');assert.equal(ordinary.displayFocus,undefined);assert.doesNotMatch(ordinary.kind,/高清|HD/);
});
test('SSR adapter clips only approved live-photo display and retains the same original media URL',()=>{
 for(const c of nxde){const photo=project(c,[old,raw(c)]).ratings[0].photo,url='/api/media?table=ratings&record='+c.ratingId+'&index=1',html=render('CatalogPhotoImage',{photo,label:c.memberName,fit:'contain'});assert.match(html,/class="mv-reviewed-focus" data-photo-focus="right-half"/);assert.match(html,new RegExp('src="'+url.replaceAll('&','&amp;').replace('?','\\?')+'"'));assert.equal((html.match(/<img\b/g)||[]).length,1);assert.doesNotMatch(html,/crop=|resize=|width=|高清|high.res|blob:/i);
 for(const p of [{...photo,sourceKind:'mv_still'},{...photo,displayFocus:undefined}])assert.doesNotMatch(render('CatalogPhotoImage',{photo:p,label:'legacy'}),/mv-reviewed-focus/);assert.doesNotMatch(render('CatalogPhotoImage',{photo,live:false,label:'snapshot'}),/mv-reviewed-focus|<img\b/);}
});
test('live card links to the complete original, and member galleries open public, reference and focused native originals',async()=>{
 const {parseHTML}=await import('linkedom');
 const {window:dom,document}=parseHTML('<html><body><main id="root"></main></body></html>');
 // LinkeDOM supplies the event and portal targets. It has no layout engine.
 const saved=Object.fromEntries(['window','document','getComputedStyle','IS_REACT_ACT_ENVIRONMENT'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
 const rects=Object.getOwnPropertyDescriptor(dom.HTMLElement.prototype,'getClientRects');
 Object.assign(globalThis,{window:dom,document,IS_REACT_ACT_ENVIRONMENT:true});
 dom.getComputedStyle=()=>({visibility:'visible',display:'block'});
 dom.HTMLElement.prototype.getClientRects=()=>[{}];
 document.body.style.getPropertyPriority=()=>'';
 const {createRoot}=require('react-dom/client');
 const root=createRoot(document.getElementById('root'));
 const click=selector=>React.act(()=>document.querySelector(selector).click());
 async function opensOriginal(selector,expected){
  await click(selector);
  const dialogs=document.querySelectorAll('.photo-lightbox[role="dialog"]');
  assert.equal(dialogs.length,1);
  const images=dialogs[0].querySelectorAll('img');
  assert.equal(images.length,1);
  assert.equal(images[0].getAttribute('src'),expected);
  assert.equal(images[0].getAttribute('loading'),'eager');
  assert.equal(images[0].hasAttribute('style'),false);
  assert.doesNotMatch(dialogs[0].outerHTML,/mv-reviewed-focus|data-photo-focus|crop=|resize=|高清|high.res/i);
  await click('.photo-lightbox-close');
  assert.equal(document.querySelector('[role="dialog"]'),null);
 }
 try{
  for(const c of nxde){
   const catalog=projectBrowserCatalog(project(c,[old,raw(c)]));
   const photo=catalog.ratings[0].photo,url='/api/media?table=ratings&record='+c.ratingId+'&index=1',escaped=url.replaceAll('&','&amp;');
   const cast=render('PhotoView',{photo,label:c.memberName,kind:'old 高清 label'});
   assert.match(cast,/mv-look-native/);
   assert.match(cast,/mv-reviewed-focus/);
   assert.ok(cast.includes('href="'+escaped+'"'));
   assert.ok(cast.includes('src="'+escaped+'"'));
   assert.doesNotMatch(cast,/高清|high.res/i);
   const member={...catalog.members[0],name:c.memberName,stageName:c.memberName};
   const draw=data=>React.act(()=>root.render(React.createElement(MemberDetail,{member,data,onBack(){},onWork(){},onSaved(){}})));
   await draw(catalog);
   const portrait=require('../data/mv-public-media.json').portraits.find(p=>p.workId===c.workId&&p.videoId===c.videoId&&p.memberId===c.memberId);
   const image=()=>document.querySelector('.member-work-card .mv-identity-frame img');
   assert.equal(image().getAttribute('src'),require('./helpers/image-dependency-loader.cjs').expectedPublicPortrait(portrait).src);
   assert.equal(document.querySelector('.mv-identity-photo figcaption a').getAttribute('href'),portrait.sourceUrl);
   await opensOriginal('.mv-identity-frame',portrait.originalSrc??portrait.src);
   await opensOriginal('.mv-photo-reference button','/api/media?table=ratings&record='+c.ratingId+'&index=0');
   // An isolated display case without a matching public video exercises the
   // identity frame's native fallback, preserving the already projected photo.
   await draw({...catalog,works:[{...catalog.works[0],url:''}]});
   assert.equal(image().getAttribute('src'),url);
   assert.equal(image().style.width,'200%');
   assert.equal(image().style.left,'-100%');
   assert.doesNotMatch(document.querySelector('.member-work-card').outerHTML,/高清|high.res/i);
   await opensOriginal('.mv-identity-frame',url);
  }
 }finally{
  await React.act(()=>root.unmount());
  if(rects)Object.defineProperty(dom.HTMLElement.prototype,'getClientRects',rects);
  else delete dom.HTMLElement.prototype.getClientRects;
  for(const [key,descriptor] of Object.entries(saved)){
   if(descriptor)Object.defineProperty(globalThis,key,descriptor);
   else delete globalThis[key];
  }
 }
});
test('CSS cropping preserves the full 700:612 image aspect and limits focused source width without scaling up',()=>{
 const css=fs.readFileSync('components/mv-photo-reference.css','utf8'),frame=css.match(/\.mv-reviewed-focus\{([^}]+)\}/)[1],img=css.match(/\.mv-look-native \.mv-reviewed-focus img\{([^}]+)\}/)[1];
 assert.match(frame,/overflow:hidden/);assert.match(frame,/width:min\(350px,38\.888svh\)/);assert.match(frame,/max-width:100%/);assert.match(frame,/aspect-ratio:350\/612/);assert.match(img,/left:-100%!important/);assert.match(img,/width:200%!important/);assert.match(img,/height:100%!important/);assert.match(img,/max-width:none!important/);assert.match(img,/max-height:none!important/);
 for(const [available,viewport]of [[180,640],[350,800],[900,1200]]){const w=Math.min(available,350,viewport*.38888),h=w*612/350,imageW=w*2,imageH=h;assert.ok(w<=350);assert.ok(Math.abs(imageW/imageH-700/612)<1e-12);assert.equal(imageW-w,w);assert.ok(imageW<=700);assert.ok(imageH<=612);}
 const lightbox=fs.readFileSync('components/photo-lightbox.tsx','utf8');assert.match(lightbox,/<ReliableImage original src=\{src\}/);assert.doesNotMatch(lightbox,/displayFocus|mv-reviewed-focus/);
});
test('focused card failure/retry preserves the original source and changing to a legacy photo removes focus',()=>{
 const {photoHarness}=require('./helpers/image-hooks-harness.cjs'),{find,all}=require('./helpers/read-recovery-harness.cjs'),c=nxde[0],photo=project(c,[old,raw(c)]).ratings[0].photo,h=photoHarness(),r=h.r;
 r.render({photo,label:'YUQI',live:true});assert.ok(find(r.tree,n=>n.props?.['data-photo-focus']==='right-half'));const first=find(r.tree,n=>n.type==='img'),url=first.props.src;first.props.onError();r.render();assert.ok(find(r.tree,n=>n.props?.className==='ri-retry'));const retry=find(r.tree,n=>n.props?.className==='ri-retry');retry.props.onClick();r.render();assert.equal(find(r.tree,n=>n.type==='img').props.src,url+'&retry=1');assert.ok(find(r.tree,n=>n.props?.['data-photo-focus']==='right-half'));assert.equal(all(r.tree,n=>n.type==='img').length,1);
 r.render({photo:{table:'ratings',recordId:c.ratingId,fieldId:F.ratings.photo,index:0,sourceKind:'mv_still'},label:'Original reference',live:true});first.props.onLoad();r.render();assert.equal(find(r.tree,n=>n.props?.['data-photo-focus']==='right-half'),undefined);assert.ok(find(r.tree,n=>n.type==='img').props.src.endsWith('index=0'));assert.equal(h.requests.length,0);h.unmount();
});
