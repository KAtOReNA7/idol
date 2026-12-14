// Used only by --import in the three archived review CLI child processes.
// Keep the real catalog builder, private-field sanitizer and browser build.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { v186StageCatalog } from './v186-stage-catalog.cjs';
import currentStages from '../../data/stage-videos.json' with { type: 'json' };

const script = pathToFileURL(process.argv[1]).href;
const slug = script.match(/\/scripts\/build-(hearts2hearts|saymyname|youngposse)-review\.mjs$/)?.[1];
assert.ok(slug, 'Only the archived single-artist review CLI may use this fixture');
const model = new URL(`../../review/${slug}/catalog.mjs`, import.meta.url);
const [createCatalog] = Object.values(await import(model.href));
const drift = {
  hearts2hearts: 'Review stage video identity mismatch: rec28ldfRTrI8S',
  saymyname: 'Review stage video identity mismatch: rec28ldfRTrNcl',
  youngposse: 'Review alternative identity mismatch: rec28ldfRTrGj0',
};

function archivedCatalog(design, actual) {
  assert.equal(design.group.slug, slug);
  // Approved later stage additions and concert filtering must still cause
  // the unmodified v186 reviewer to reject a mixed-date catalog.
  assert.throws(() => createCatalog(design, actual), { message: drift[slug] });
  const { stages, statuses, supplements } = v186StageCatalog();
  const works = actual.works.map(work => {
    assert.deepEqual(work.stage, currentStages[work.id] ?? null, work.id);
    return {
      ...work,
      stage: stages[work.id] ?? null,
      stageResearch: statuses.works[work.id],
      stageSupplement: supplements.works[work.id] ?? null,
    };
  });
  const catalog = createCatalog(design, { ...actual, works });
  for (const work of catalog.works) {
    assert.equal(work.score, null);
    assert.equal(work.stageScore, null);
    for (const option of work.stageSupplement?.alternatives ?? []) {
      assert.equal(option.scorePolicy, 'view_only');
      assert.equal('scoreBinding' in option, false);
    }
  }
  return catalog;
}

// Only substitute this CLI's catalog import. Other modules, including the
// current catalog projection and the bundled UI, resolve as in production.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL === script && specifier === `../review/${slug}/catalog.mjs`) {
      return { url: import.meta.url, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
export {
  archivedCatalog as createHearts2HeartsReviewCatalog,
  archivedCatalog as createSaymynameReviewCatalog,
  archivedCatalog as createYoungposseReviewCatalog,
};
