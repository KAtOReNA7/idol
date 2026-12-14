// Actual public journal helpers. No record, image or permission behavior mocked.
const path=require('node:path'),Module=require('node:module'),esbuild=require('esbuild');
const allowed=new Set(['@/lib/idol/album-audio','@/lib/idol/catalog-shape','@/components/site-sign-in-link','@/components/catalog/alternative-viewing','@/components/seven-redesign/journal','@/components/seven-redesign/journal-portrait','@/components/public-work-credits','@/components/public-work-detail-credits','@/components/native-timeline-link-focus','@/lib/idol/public-work-credits','@/lib/idol/stage-public-research','@/lib/idol/work-catalog-request','@/lib/idol/bewave-film-version']);const cache=new Map();
module.exports.sharedJournalDependency=function(name){
 if(!allowed.has(name))return undefined;if(cache.has(name))return cache.get(name);
 const root=path.resolve(__dirname,'../..'),stem=path.join(root,name.slice(2));const fs=require('node:fs'),entry=fs.existsSync(stem+'.tsx')?stem+'.tsx':stem+'.ts';
 const result=esbuild.buildSync({entryPoints:[entry],bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',external:['react','react/*','react-dom','react-dom/*'],loader:{'.css':'empty'},logLevel:'silent'});
 const mod=new Module(entry,module);mod.filename=entry;mod.paths=module.paths;mod._compile(result.outputFiles[0].text,entry);
 // Legacy fixtures import both components through their former shared path.
 // Keep the exact same WorkDetail component instance in those VM assertions.
 const loaded=name==='@/components/public-work-credits'
  ? {...mod.exports,...module.exports.sharedJournalDependency('@/components/public-work-detail-credits')}
  : mod.exports;
 cache.set(name,loaded);return loaded;
};
