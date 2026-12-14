import {LockKeyhole} from 'lucide-react';

const links=[
  ['/','我的放映室'],['/?view=works','作品库'],['/?view=members','成员档案'],['/?view=groups','团体索引'],
] as const;

// Keep document navigation so the batch's beforeunload guard can run.
export function ImportHeader(){
  return <header className="header manage-header">
    <a href={links[0][0]} className="brand">stage.</a>
    <nav>{links.map(([href,label])=><a key={href} href={href}>{label}</a>)}</nav>
    <span className="private-pill"><LockKeyhole size={13}/>管理页仅本人可见</span>
  </header>;
}
