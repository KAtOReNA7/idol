import {createRoot} from 'react-dom/client';
import '../../app/globals.css';
import PhotoImport from '../../app/manage/photos/page';

// The test controls are siblings of the real page. Neither fetch nor any
// React hook is replaced. Keep both PNGs in memory, including on the client.
const root = createRoot(document.getElementById('page'));
const button = id => document.getElementById(id);
const trace = async (release = false) => {
  const response = await fetch(release ? '/release' : '/trace', {
    method: release ? 'POST' : 'GET', credentials: 'omit', cache: 'no-store',
  });
  const {requests, held, aborted, rejected} = await response.json();
  button('trace').textContent = [
    requests.join(' → '), held ? '回执等待放行' : '没有等待中的回执',
    '中止 ' + aborted, '拒绝 ' + rejected,
  ].join(' · ');
};
button('inspect').onclick = () => trace();
button('release').onclick = () => trace(true);
if (location.pathname === '/manage/photos') {
  root.render(<PhotoImport/>);
  button('select').onclick = () => {
    const input = document.querySelector('input[type=file][multiple]');
    if (!input || input.disabled) return;
    const transfer = new DataTransfer();
    for (const [index, png] of document.body.dataset.png.split(',').entries()) {
      const bytes = Uint8Array.from(atob(png), ch => ch.charCodeAt(0));
      transfer.items.add(new File([bytes], (index ? 'B' : 'A') + '.png', {type:'image/png'}));
    }
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', {bubbles:true}));
  };
  button('leave').onclick = () => {
    root.unmount();
    button('page').textContent = '导入组件已卸载。';
    button('choose').remove();
    void trace();
  };
} else {
  button('choose').remove();
  button('page').textContent = '已离开导入页。';
  void trace();
}
