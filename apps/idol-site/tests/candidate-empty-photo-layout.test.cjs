const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),postcss=require('postcss');
function rule(file,selector){let found;postcss.parse(fs.readFileSync(file,'utf8')).walkRules(r=>{if(r.selector===selector)found=r;});assert.ok(found,selector);return found;}
const values=r=>Object.fromEntries(r.nodes.filter(n=>n.type==='decl').map(n=>[n.prop,n.value]));
test('i-dle mobile missing cast photo hides only the adjacent redundant label',()=>{
 const file='app/idle-experience.css',prefix='.candidate-idle-experience .cast-card .photo-empty';
 const label=rule(file,prefix+'+.image-label');assert.equal(label.parent.name,'media');assert.equal(label.parent.params,'(max-width:760px)');assert.equal(values(label).display,'none');
 assert.equal(values(rule(file,prefix)).padding,'8px');assert.equal(values(rule(file,prefix+'>svg')).display,'none');
 // The existing missing/error message remains; loaded img/a and its sibling label do not match.
 const source=require('./helpers/catalog-view-source.cjs')();assert.ok(source.includes('<div className="photo-empty">'));assert.ok(source.includes('<span className="image-label">{kind}</span>'));
 assert.ok(source.includes("'图片暂时无法加载'"));assert.ok(source.includes("'暂无 MV 截图'"));
 const hidden=[];postcss.parse(fs.readFileSync(file,'utf8')).walkRules(r=>{if(r.nodes.some(d=>d.prop==='display'&&d.value==='none')&&r.selector.includes('image-label'))hidden.push(r.selector)});assert.deepEqual(hidden,[prefix+'+.image-label']);
});
test('MEOVV keeps legacy disabled overrides and current square images in four or two columns',()=>{
 const file='app/artists/meovv/meovv-artist.css',prefix='.meovv-editorial .mv-look-photo:disabled';
 assert.deepEqual(values(rule(file,prefix)),{opacity:'1','aspect-ratio':'auto'});
 assert.deepEqual(values(rule(file,prefix+'>.mv-empty-image')),{height:'auto','min-height':'120px',color:'var(--mv-ink)'});
 const current='components/candidate/meovv-figma-design.css';
 assert.deepEqual(values(rule(current,'.mf-look-photo')),{width:'100%',padding:'0',display:'block','aspect-ratio':'1'});
 assert.deepEqual(values(rule(current,'.mf-look-photo img')),{width:'100%',height:'100%','object-fit':'contain'});
 const grids=[];
 postcss.parse(fs.readFileSync(current,'utf8')).walkRules('.mf-looks',r=>grids.push([r.parent.params,values(r)['grid-template-columns']]));
 assert.deepEqual(grids,[[undefined,'repeat(4,minmax(0,1fr))'],['(max-width:800px)','repeat(2,minmax(0,1fr))']]);
 const base=rule('components/candidate-artist-base.css',':where(.candidate-artist) .ca-look');assert.equal(values(base)['aspect-ratio'],'4/5');
});
