const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const jsx=(type,props)=>({type,props:props??{}}),runtime={jsx,jsxs:jsx,Fragment:'fragment'};
function compile(file,stubs,globals={}){const exports={};const source=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;vm.runInNewContext('(function(require,exports){'+source+'})',globals)(name=>{if(name==='react/jsx-runtime')return runtime;if(name in stubs)return stubs[name];throw Error('Unexpected dependency '+name)},exports);return exports;}
function linkHarness(){
 let hydrated=false;
 const location={pathname:'/',search:'?view=works&work=synthetic',hash:'#stage'};
 const react={useSyncExternalStore(_subscribe,snapshot,server){return hydrated?snapshot():server();}};
 const api=compile('components/site-sign-in-link.tsx',{react},{window:{location}});
 return {location,render(props={children:'登录'}){return api.SiteSignInLink(props);},hydrate(){hydrated=true;}};
}
test('login server fallback accepts only local return destinations',()=>{
 const h=linkHarness();
 for(const [returnTo,expected] of [['/manage','/manage'],['//outside.invalid','/'],['https://outside.invalid','/']]){
  const link=h.render({returnTo,children:'登录'});
  assert.equal(new URL(link.props.href,'https://example.test').searchParams.get('return_to'),expected);
 }
});
test('login is a top-level native anchor and preserves the exact current browse location',()=>{const h=linkHarness();h.render();h.hydrate();const node=h.render();assert.equal(node.type,'a');assert.equal(node.props.target,'_top');assert.equal(new URL(node.props.href,'https://example.test').searchParams.get('return_to'),'/?view=works&work=synthetic#stage');assert.equal(node.props.onClick({currentTarget:{href:''}}),undefined);});
test('SPA changes and management subroutes are captured without a stale return destination',()=>{const h=linkHarness();h.render({children:'管理登录',returnTo:'/manage'});h.hydrate();h.location.pathname='/manage/photos';h.location.search='?candidate=synthetic';h.location.hash='';const target={href:''};h.render().props.onClick({currentTarget:target});assert.equal(new URL(target.href,'https://example.test').searchParams.get('return_to'),'/manage/photos?candidate=synthetic');h.hydrate();assert.equal(h.render().props.href,target.href);});
test('read-only navigation offers login while owner navigation keeps its existing label',()=>{const stubs={react:{useState:v=>[v,()=>{}],useRef:value=>({current:value}),useEffect(){}},'lucide-react':new Proxy({},{get:(_,name)=>name}),'./site-sign-in-link':{SiteSignInLink:'sign-in-link'}};const {MusicNavigation}=compile('components/music-shell.tsx',stubs);function all(node){if(!node||typeof node!=='object')return[];return[node,...[node.props?.children].flat(Infinity).flatMap(all)]}for(const canEdit of [false,true]){const nodes=all(MusicNavigation({canEdit,active:'works',onNavigate(){},onSearch(){}}));assert.equal(nodes.filter(n=>n.type==='sign-in-link').length,canEdit?0:1);}});
test('manage gate uses the same top-level login link and still denies nonowners',async()=>{let owner=false;const {default:ManageLayout}=compile('app/manage/layout.tsx',{'@/lib/idol/public-access':{ownerForRequest:async()=>owner?{}:null},'@/components/site-sign-in-link':{SiteSignInLink:'sign-in-link'}});const blocked=await ManageLayout({children:'private'});assert.equal(blocked.type,'main');assert.equal(blocked.props.children[1].type,'sign-in-link');assert.equal(blocked.props.children[1].props.returnTo,'/manage');owner=true;assert.equal(await ManageLayout({children:'private'}),'private');});
