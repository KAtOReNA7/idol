// Build the local page only. Open the printed URL in the Codex browser.
import {buildCatalogFixtures} from './catalog-module-browser-build.mjs';
await buildCatalogFixtures('records-public');
