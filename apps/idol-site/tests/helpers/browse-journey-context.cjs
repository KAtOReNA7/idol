const vm = require('node:vm');

// Let the hook use real promises. Each deterministic harness drains its own
// microtask queue after effects and before running the next animation frame.
module.exports = function browseJourneyContext(code, requireFn, globals) {
  const context = vm.createContext({
    URL, URLSearchParams, crypto:require('node:crypto').webcrypto, ...globals,
  }, {microtaskMode:'afterEvaluate'});
  const api = {};
  vm.runInContext(`(function(require,exports){${code}})`, context)(requireFn, api);
  return {...api, flushMicrotasks:() => vm.runInContext('void 0', context)};
};
