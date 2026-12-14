// The index already holds the filters, scroll position and selected card in
// its own history entry. Install before the first server-rendered link. This
// script is constant: no URLs, search terms or user data are interpolated.
export const artistIndexReturnScript = String.raw`(() => {
  const path = location.pathname;
  const index = location.origin + '/?view=groups';
  const id = Symbol.for('stage.artistIndexReturn');
  if (!/^\/artists\/[a-z0-9-]+$/.test(path) || document[id]) return;
  Object.defineProperty(document, id, {value:true});

  function previousIndex(nav) {
    const current = nav?.currentEntry;
    const activation = nav?.activation;
    const entry = activation?.entry;
    const from = activation?.from;
    const home = location.origin + path;
    if (!nav?.canGoBack || !current?.key || current.index < 1 ||
        !entry?.key || !from?.key || entry.url !== home ||
        current.url !== home + location.search + location.hash) return;

    // An artist can push several sections or members in the same document.
    // Replacing an entry can invalidate its original index but keeps its key.
    const entries = nav.entries();
    const first = entries.findIndex(item => item?.key === entry.key);
    if (first < 1 || first > current.index || entries[current.index]?.key !== current.key) return;
    for (let i = first; i <= current.index; i++) {
      const row = entries[i];
      if (!row?.sameDocument || row.index !== i || !row.url ||
          !(row.url === home || row.url.startsWith(home + '?') || row.url.startsWith(home + '#'))) return;
    }
    const adjacent = entries[first - 1];
    if (!adjacent?.key || adjacent.index !== first - 1 || adjacent.url !== index) return;
    if (activation.navigationType === 'push' && from.key === adjacent.key &&
        from.index === adjacent.index && from.url === index) return adjacent;
    // A trip to a work and Back can reactivate the artist document.
    if (activation.navigationType === 'traverse' &&
        (from.index > current.index || from.key === adjacent.key)) return adjacent;
  }

  let pending = false;
  function handle(event) {
    if (event.defaultPrevented || !event.cancelable || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
        location.pathname !== path) return;

    // The izna wordmark lives inside an open shadow root.
    const link = event.composedPath().find(n => n instanceof HTMLAnchorElement);
    if (!link || link.getAttribute('href') !== '/?view=groups' || link.href !== index ||
        link.matches('[target],[download],[aria-disabled="true"]') ||
        link.closest('[inert],[hidden],dialog,[role="dialog"]')) return;

    const root = link.getRootNode();
    const has = query => document.querySelector(query) || (root !== document && root.querySelector(query));
    if (pending || has('[aria-modal="true"],dialog[open]')) {
      event.preventDefault();
      return;
    }
    if (has('[data-navigation-blocked="true"]')) {
      event.preventDefault();
      window.alert('本次保存还未确认，请留在当前作品等待或核对保存结果。');
      return;
    }
    if (has('[data-dirty="true"]') && !window.confirm('还有未保存的评分或备注。确定离开吗？')) {
      event.preventDefault();
      return;
    }
    if (document.referrer !== index) return;

    try {
      const nav = window.navigation;
      const target = previousIndex(nav);
      if (!target) return;
      const {key, url} = nav.currentEntry;
      const result = nav.traverseTo(target.key);
      event.preventDefault();
      pending = true;
      result.finished.catch(() => {});
      result.committed.then(() => { pending = false; }, error => {
        pending = false;
        // Do not override a cancelled departure or a newer navigation.
        if (error?.name === 'InvalidStateError' && nav.currentEntry?.key === key &&
            location.origin + location.pathname + location.search + location.hash === url &&
            link.isConnected && link.href === index && !document.hidden &&
            !has('[aria-modal="true"],dialog[open],[data-navigation-blocked="true"],[data-dirty="true"]')) {
          location.assign(index);
        }
      });
    } catch {
      // An unavailable history API leaves the normal link in charge.
    }
  }
  // load can precede hydration. A click can still stop at the React root,
  // even when readyState is complete. Keep capture for this exact link,
  // leaving propagation, modified clicks and unrelated links untouched.
  document.addEventListener('click', handle, true);
  window.addEventListener('pageshow', () => { pending = false; });
})();`;
