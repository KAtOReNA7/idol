import {createRoot} from 'react-dom/client';
import '@/app/globals.css';
import {PublicAccessProvider} from '@/components/public-access';
import {ImageRecoveryProvider} from '@/components/reliable-image';
import {WorkDetail} from '@/components/catalog/work-detail';
import {workExperience} from '@/lib/idol/work-experience';
import '@/app/music-experience.css';
import '@/app/candidate-experience.css';
import '@/app/work-experience.css';
import '@/app/work-theme-tokens.css';
import 'score-theme';

if (location.protocol !== 'http:' || location.hostname !== '127.0.0.1') throw Error('仅供本机验收');
const root = createRoot(document.querySelector('#root'));
const roster = document.documentElement.dataset.fixture === 'witchx';
const fixtureWork = roster ? 'recNativeMvDYigxyW8Oiw' : 'recNativeMvb6bSGu1YdRM';
const allowed = new Set(['GET /score/state', 'GET /api/records?table=works&id=' + fixtureWork,
  'POST /api/personal-mv-ratings']);
const localFetch = window.fetch.bind(window);
const notify = message => window.parent.postMessage({fixture:'score', message}, location.origin);
window.fetch = async (input, init = {}) => {
  if (!allowed.has((init.method ?? 'GET') + ' ' + input)) throw Error('仅支持本机成员评分');
  const response = await localFetch(input, {...init, credentials:'omit', mode:'same-origin', redirect:'error'});
  if (init.method === 'POST') notify('attempt');
  return response;
};

// Retain production markup and the real editor. Prevent external navigation,
// playback and unrelated work edits even when a tester clicks outside a card.
for (const event of ['click','auxclick','submit']) {
  document.addEventListener(event, e => {
    if (e.target.closest?.('[data-score-kind="personal"]')) return;
    if (!e.target.closest?.('a,button,form,video')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    notify('unavailable');
  }, true);
}
const noop = () => {};
let generation = 0;
async function refresh() {
  const request = ++generation;
  try {
    const response = await fetch('/score/state');
    if (!response.ok) throw Error();
    const {catalog:data} = await response.json();
    if (request !== generation) return;
    const [work] = data.works;
    if (work.id !== fixtureWork || data.members.length !== (roster ? 5 : 7) || data.ratings.length) throw Error();
    const theme = workExperience(data, {work:work.id});
    root.render(<PublicAccessProvider canEdit><ImageRecoveryProvider>
      <div className={'work-experience ' + theme.className} data-work-theme={theme.slug}><main>
        <div data-browse-content=""><WorkDetail key={work.id} work={work} data={data}
          onSaved={refresh} onBack={noop} onMember={noop} onVersion={noop} onGroup={noop}/></div>
      </main></div>
    </ImageRecoveryProvider></PublicAccessProvider>);
    notify(request === 1 ? 'ready' : 'saved');
  } catch {
    if (request === 1) root.render(<p role="alert">本机数据不可用，请重启测试服务。</p>);
    notify('error');
  }
}
void refresh();
