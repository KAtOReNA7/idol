'use client';

import {useEffect} from 'react';

const base = '/artists/udtt';
const current = () => location.pathname + location.search + location.hash;
const review = () => history.state?.sol15Review;
const details = '#/udtt/work/catalog%3Audtt%3A';
type Source = {
  shadow: ShadowRoot;
  path: string;
  index: number;
  href: string;
  count: number;
  position: number;
  action: string;
};

function links(shadow: ShadowRoot, href: string) {
  return [...shadow.querySelectorAll<HTMLAnchorElement>('a[href]')].filter(a => a.getAttribute('href') === href);
}

function action(link: HTMLAnchorElement) {
  if (!link.closest('article.ud-edition')) return '';
  if (link.matches('a.ud-text-link')) return 'details';
  return link.matches('h2 > a') ? 'title' : '';
}

// The native host restores scroll and focuses the first link with the saved href.
// A native Back link pushes a new entry. Repeated visits may use different
// controls for the same release, so keep each confirmed origin separately.
function install() {
  const sources = new Map<number, Source>();
  let frame = 0;
  const cancel = () => cancelAnimationFrame(frame);
  const at = (path: string, index: number) =>
    current() === path && review()?.path === path && review()?.index === index;
  const restore = (saved: Source) => {
    const {shadow, href, count, position, path, index} = saved;
    if (!at(path, index) || review()?.focus !== href || document.activeElement !== shadow.host ||
        shadow.querySelector('dialog[open],[aria-modal="true"]')) return;
    const matches = links(shadow, href);
    if (matches.length !== count || shadow.activeElement !== matches[0] || !matches[0].matches('a.ud-sleeve')) return;
    const target = matches[position];
    if (action(target) !== saved.action || !target.getClientRects().length || getComputedStyle(target).visibility !== 'visible' ||
        target.closest('[hidden],[inert],[aria-hidden="true"],[aria-disabled="true"],[download],[target]')) return;
    target.focus({preventScroll: true});
  };
  const click = (event: MouseEvent) => {
    cancel();
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const link = event.composedPath().find((node): node is HTMLAnchorElement => node instanceof HTMLAnchorElement);
    if (!link || link.matches('[target],[download]')) return;
    const shadow = link.getRootNode() as ShadowRoot;
    if (!shadow.host?.closest('[data-udtt-native-host]')) return;
    const href = link.getAttribute('href');
    const index = review()?.index;
    const path = current();
    if (!href?.startsWith('#/udtt') || !Number.isSafeInteger(index) || !at(path, index)) return;
    const source = sources.get(index - 1);
    const returning = source?.shadow === shadow && link.matches('.ud-back') && path === base + source.href;
    const selected = href.startsWith(details) ? action(link) : '';
    const matches = selected ? links(shadow, href) : [];
    const position = matches.indexOf(link);
    const saved = position > 0 && matches[0].matches('a.ud-sleeve')
      ? {shadow, href, path, index, count: matches.length, position, action: selected} : undefined;
    // Capture runs before the host's identity and navigation checks. Discard
    // a replaced branch only after a confirmed push. Match the host's bound.
    frame = requestAnimationFrame(() => {
      if (!at(base + href, index + 1)) return;
      for (const [key, item] of sources) {
        if (item.shadow !== shadow || key >= index || key <= index - 64) sources.delete(key);
      }
      if (saved) sources.set(index, saved);
      if (returning && review()?.focus === source.href) {
        const entry = {...source, path: base + href, index: index + 1};
        sources.set(entry.index, entry);
        restore(entry);
      }
    });
  };
  const pop = () => {
    cancel();
    const source = sources.get(review()?.index);
    if (source && at(source.path, source.index)) frame = requestAnimationFrame(() => restore(source));
  };
  const events = ['keydown', 'pointerdown', 'touchstart', 'wheel', 'pagehide'];
  window.addEventListener('click', click, true);
  window.addEventListener('popstate', pop);
  events.forEach(name => window.addEventListener(name, cancel, true));
  return () => {
    cancel();
    window.removeEventListener('click', click, true);
    window.removeEventListener('popstate', pop);
    events.forEach(name => window.removeEventListener(name, cancel, true));
  };
}

export default function UdttReleaseReturn() {
  useEffect(install, []);
  return null;
}
