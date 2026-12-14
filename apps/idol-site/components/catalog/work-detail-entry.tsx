'use client';
import {useEffect, useSyncExternalStore, type ComponentProps} from 'react';
import {createDeferredModule} from '@/lib/idol/deferred-module';

// Cache only the executable module. Catalog, access and drafts stay in the page.
const importDetail = () => import('./work-detail');
const detail = createDeferredModule(importDetail);
const retry = createDeferredModule(importDetail);
export const loadWorkDetailModule = detail.load;

type DetailProps = ComponentProps<Awaited<ReturnType<typeof importDetail>>['WorkDetail']>;

export function WorkDetail({onReload, ...props}: DetailProps & {onReload: () => void}) {
  const first = useSyncExternalStore(detail.subscribe, detail.getSnapshot, detail.getServerSnapshot);
  const second = useSyncExternalStore(retry.subscribe, retry.getSnapshot, retry.getServerSnapshot);
  const failed = first.phase === 'error';
  useEffect(() => { (failed ? retry : detail).load(); }, [failed]);

  // A failed prefetch gets one retry when the detail is actually opened. A
  // browser may cache the failed URL, so leave a guarded reload on failure.
  const state = failed ? second : first;
  if (state.phase === 'error') return <section className="work-load-error" data-module-status aria-labelledby="work-load-title">
    <h2 id="work-load-title">作品页面未能加载</h2>
    <p role="status">请检查网络后重新加载页面。</p>
    <button type="button" className="work-load-retry" onClick={onReload}>重新加载页面</button>
    <button type="button" className="work-load-back" onClick={props.onBack}>{props.backLabel || '返回作品库'}</button>
  </section>;
  if (state.phase !== 'ready') return <p className="work-load-pending" role="status">正在打开页面…</p>;
  return <state.value.WorkDetail {...props}/>;
}
