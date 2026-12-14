'use strict';
// node tests/browser/score-recovery-server.cjs
// No preview, database or account. All routes are read-only.
const fs = require('node:fs');
const path = require('node:path');
const {build, transformSync} = require('esbuild');
const {compileFunction} = require('node:vm');
const {start} = require('./qa-host.cjs');
const root = path.resolve(__dirname, '../..');
const registry = require('../../data/artist-timeline-registry.json');
// Run the production selectors on one synthetic work per public group. There
// are no return routes, so leave navigation and all route catalogs unloaded.
function themeMap() {
  function load(name) {
    const src = fs.readFileSync(path.join(root,'lib/idol',name+'.ts'),'utf8');
    const js = transformSync(src,{loader:'ts',format:'cjs',target:'es2022'}).code;
    const mod = {exports:{}};
    compileFunction(js,['module','require'])(mod, spec => {
      if (spec === '../../data/artist-timeline-registry.json') return registry;
      if (spec === './artist-navigation') return {safeArtistReturn:()=>undefined};
      if (spec === './candidate/experience-styles') return load('candidate/experience-styles');
      if (/^@\/app\/[\w-]+\.css\?url$/.test(spec)) return spec.slice(5,-4);
      throw Error('未允许的主题依赖 '+spec);
    });
    return mod.exports;
  }
  const {workExperience} = load('work-experience');
  const {workExperienceStylesheet} = load('work-experience-styles');
  return registry.map(({slug,groupId})=>{
    const theme=workExperience({works:[{id:'synthetic',groupIds:[groupId]}]}, {work:'synthetic'});
    const css=workExperienceStylesheet(theme?.className);
    if (theme?.slug!==slug || !css || !/^[a-z0-9-]+$/.test(slug) || !/^[a-z0-9 -]+$/.test(theme.className)) {
      throw Error('作品主题或样式表不完整 '+slug);
    }
    return {slug,className:theme.className,css};
  });
}
const head = '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><title>本机合成评分恢复验收</title>';

async function buildFixture() {
  const files = new Map();
  const result = await build({
    absWorkingDir:root, entryPoints:['tests/browser/score-recovery-app.jsx'], write:false,
    outdir:'score-recovery', platform:'browser', format:'esm', jsx:'automatic', bundle:true, minify:true,
    define:{'process.env.NODE_ENV':'"production"'}, external:['/fonts/*','/artist/*'], metafile:true,
    plugins:[{name:'editor-only',setup(builder) {
      // readResponse shares a module with two unrelated photo components.
      // The fixture has no media and must not read or bundle poster catalogs.
      builder.onLoad({filter:/[\\/]components[\\/](?:mv-photo-reference|app-image-presentation)\.tsx$/},
        () => ({contents:'export function MvPhotoReference(){throw Error("No media")} export const CatalogPhotoImage=MvPhotoReference;'}));
      builder.onLoad({filter:/[\\/]data[\\/]ui[\\/]alternative-notes\.json$/},()=>({contents:'{}',loader:'json'}));
      builder.onLoad({filter:/[\\/](?:app[\\/]api|data|private)[\\/]/},()=>{throw Error('不允许读取站点数据');});
    }}],
  });
  for (const output of Object.values(result.metafile.outputs)) {
    if (Object.keys(output.inputs).some(file => /^(?:app\/api\/|data\/|private\/|lib\/idol\/(?:native-storage|feishu)\.)/.test(file))) {
      throw Error('本机评分验收不应打包目录或数据库');
    }
  }
  for (const file of result.outputFiles) files.set('/' + path.basename(file.path), file.contents);
  const themes = themeMap();
  for (const {slug,className,css} of themes) {
    if (!files.has(css)) files.set(css, fs.readFileSync(path.join(root,'app',css)));
    files.set('/' + slug, head + '<link rel="stylesheet" href="/score-recovery-app.css"><link rel="stylesheet" href="' + css +
      '"><div id="root" data-class="'+className+'"></div><script type="module" src="/score-recovery-app.js"></script></html>');
  }
  for (const [url, bytes] of files) {
    if (!url.endsWith('.css')) continue;
    for (const [,src] of Buffer.from(bytes).toString().matchAll(/url\(["']?(\/(?:fonts|artist)\/[\w/-]+\.(?:woff2?|ttf|otf))["']?\)/g)) {
      const file = path.join(root,'public',src);
      if (fs.existsSync(file)) files.set(src, fs.readFileSync(file));
    }
  }
  files.set('/score-recovery-runner.js', fs.readFileSync(path.join(__dirname,'score-recovery-runner.js')));
  files.set('/', head + '<style>body{font:15px system-ui;margin:8px}iframe{display:block;border:0}pre{white-space:pre-wrap;overflow-wrap:anywhere}</style>' +
    '<output data-themes="'+themes.map(t=>t.slug).join(',')+'">准备中</output><section></section><pre id="results">running</pre><script type="module" src="/score-recovery-runner.js"></script></html>');
  return files;
}

async function startRecovery() {
  const files = await buildFixture();
  const types = {js:'text/javascript; charset=utf-8', css:'text/css; charset=utf-8', woff2:'font/woff2', woff:'font/woff', ttf:'font/ttf', otf:'font/otf'};
  return start({route({url, reply}) {
    if (!files.has(url.pathname)) return reply('仅限本机评分验收',undefined,404);
    return reply(files.get(url.pathname), types[path.extname(url.pathname).slice(1)] || 'text/html; charset=utf-8');
  }});
}
if (require.main === module) startRecovery().catch(error => {console.error(error); process.exitCode=1;});
module.exports = {startRecovery,themeMap};
