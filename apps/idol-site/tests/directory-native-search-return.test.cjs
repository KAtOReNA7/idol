const assert=require('node:assert/strict');
const test=require('node:test');
const vm=require('node:vm');
const {parse}=require('next/dist/compiled/node-html-parser');
const {registry,renderArtist}=require('./fixtures/current-artist-pages.cjs');
const origin='https://library.example';

for (const [slug,query] of [['xg','NEW DANCE'],['aespa','Armageddon'],['kissoflife','SWEAT']]) {
  test(slug+' remembers a first native stage click when the GET form serializes filters before the search term',async()=>{
    const group=registry.find(g=>g.slug===slug);
    const fields={section:'works',format:'stage',q:query};
    const html=parse(await renderArtist(group,fields,null,{serverRoute:undefined,loading:true}));
    const form=html.querySelector('form[role=search]'),region=html.querySelector('[data-directory-record-links]');
    const native=new URL(form.getAttribute('action'),origin);
    for(const input of form.querySelectorAll('input[name]'))native.searchParams.append(input.getAttribute('name'),input.getAttribute('value'));
    const route=region.getAttribute('data-directory-record-links');
    assert.notEqual(native.pathname+native.search,route);
    const a=region.querySelector('a[id][data-member-work-trigger]'),id=a.id;
    const regionNode={dataset:{directoryRecordLinks:route}},listeners=new Map();let focused=0;
    const link={id,href:new URL(a.getAttribute('href'),origin).href,referrerPolicy:'no-referrer',
      dataset:{memberWorkTrigger:a.getAttribute('data-member-work-trigger'),directoryRecordId:a.getAttribute('data-directory-record-id')},
      closest:selector=>selector.startsWith('a[')?link:selector==='[data-directory-record-links]'?regionNode:null,
      hasAttribute:()=>true,focus(){focused++;},scrollIntoView(){}};
    const location=new URL(native);
    const history={state:{},replaceState(state,_,url){this.state=state;location.href=new URL(url,origin);}};
    const document={getElementById:key=>key===id?link:null,addEventListener:(key,cb)=>listeners.set(key,cb)};
    const window={addEventListener:(key,cb)=>listeners.set(key,cb),scrollY:211};
    vm.runInNewContext(region.querySelector('script').rawText,{window,document,history,location,URL,URLSearchParams,Symbol});
    // A different search must not claim the original entry.
    location.searchParams.set('q',query+'X');listeners.get('click')({button:0,target:link});
    assert.equal(location.hash,'');assert.equal(link.referrerPolicy,'no-referrer');
    location.href=native.href;listeners.get('click')({button:0,target:link});
    assert.equal(location.pathname+location.search+location.hash,route+'#'+id);
    assert.equal(history.state.memberWorkFocus.path,route);assert.equal(history.state.artistScroll.y,211);
    assert.equal(link.referrerPolicy,'same-origin');listeners.get('pageshow')({persisted:true});assert.equal(focused,1);
  });
}
