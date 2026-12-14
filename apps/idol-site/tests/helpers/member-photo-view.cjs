// Real member-detail and photo paths, including the server's approval checks.
// No live catalog, image request or private record write is needed.
const path = require('node:path');
const Module = require('node:module');
const React = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
const esbuild = require('esbuild');
const root = path.resolve(__dirname, '../..');
const entry = [
  "export {MemberDetail} from './components/catalog/member-detail';",
  "export {PhotoView} from './components/catalog/presentation';",
  "export {CatalogPhotoImage} from './components/app-image-presentation';",
  "export {projectCatalog} from './lib/idol/catalog';",
  "export {projectBrowserCatalog} from './lib/idol/browser-catalog';",
  "export {photoDisplayFocus} from './lib/idol/photo-display-focus';",
  "export {F} from './lib/idol/fields';",
  "export {appendPhotoCandidates} from './lib/idol/photo-append-candidates';",
].join('\n');
const result = esbuild.buildSync({
  stdin:{contents:entry, resolveDir:root, loader:'tsx'}, bundle:true, write:false,
  platform:'node', format:'cjs', jsx:'automatic', loader:{'.css':'empty'},
  external:['react','react/*','react-dom','react-dom/*','cloudflare:workers','server-only'],
  logLevel:'silent',
});
const filename = path.resolve(__dirname,'member-photo-view.bundle.cjs');
const compiled = new Module(filename,module);
compiled.filename = filename;
compiled.paths = module.paths;
compiled.require = name => name === 'cloudflare:workers' ? {env:{}} : name === 'server-only' ? {} : require(name);
compiled._compile(result.outputFiles[0].text,filename);
const api = compiled.exports;
const render = (name,props) => renderToStaticMarkup(React.createElement(api[name],props));
module.exports = {...api,render};
