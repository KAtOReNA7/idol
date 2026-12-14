// Run only on the loopback server with --fail-detail-always --reviewed-imports.
const frame = document.querySelector('iframe');
const runButton = document.querySelector('#run');
const status = document.querySelector('output');
const params = new URLSearchParams(location.search);
const width = Math.max(320, Math.min(2560, Number(params.get('width')) || 390));
const run = (params.get('run') || 'error-states').slice(0,64);
frame.style.width = width+'px';
const pause = ms => new Promise(resolve => setTimeout(resolve,ms));

function luminance(rgb) {
  const channels = rgb.match(/^rgb\((\d+), (\d+), (\d+)\)$/);
  if (!channels) throw Error('颜色不是不透明的 RGB');
  const [r,g,b] = channels.slice(1).map(value => {
    const n=Number(value)/255;
    return n<=0.04045 ? n/12.92 : ((n+0.055)/1.055)**2.4;
  });
  return 0.2126*r + 0.7152*g + 0.0722*b;
}
function contrast(a,b) {
  const x=luminance(a), y=luminance(b);
  return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);
}
async function inspect(group,work) {
  if (!work) throw Error('没有可检验作品，请使用 --reviewed-imports');
  const query = new URLSearchParams({view:'works',work:work.id,returnTo:group.path});
  frame.src='/?'+query;
  const deadline=performance.now()+9000;
  while (performance.now()<deadline) {
    const doc=frame.contentDocument;
    const el=doc?.querySelector('.work-load-error');
    if (doc?.location.search==='?'+query && doc.readyState==='complete' && el?.clientHeight &&
        el.closest('[data-work-theme]')?.dataset.workTheme===group.slug) {
      await doc.fonts.ready;
      await pause(60);
      const style=node=>frame.contentWindow.getComputedStyle(node);
      const bg=style(el).backgroundColor;
      const nodes=[el.querySelector('h2'),el.querySelector('p'),...el.querySelectorAll('button')];
      const colors=nodes.map((node,i)=>[style(node).color,i<2?bg:style(node).backgroundColor]);
      const ratios=colors.map(([ink,paper])=>contrast(ink,paper));
      const heights=nodes.slice(2).map(n=>n.getBoundingClientRect().height);
      const overflow=doc.documentElement.scrollWidth-doc.documentElement.clientWidth;
      const expected=[['rgb(37, 37, 43)','rgb(250, 250, 250)'],['rgb(115, 115, 119)','rgb(250, 250, 250)'],
        ['rgb(255, 255, 255)','rgb(219, 33, 66)'],['rgb(51, 51, 56)','rgb(255, 255, 255)']];
      const matchesDesign=colors.every(([ink,paper],i)=>ink===expected[i]?.[0] && paper===expected[i]?.[1]);
      const ok=matchesDesign && overflow===0 && heights.length===2 && heights.every(h=>h>=44) &&
        ratios.every((ratio,i)=>ratio>=(i===0?3:4.5)) && !doc.querySelector('iframe');
      return {ok,matchesDesign,colors,ratios:ratios.map(n=>Math.round(100*n)/100),heights,overflow};
    }
    await pause(24);
  }
  throw Error('没有取得对应团的错误页');
}

runButton.onclick=async()=>{
  runButton.disabled=true;
  delete status.dataset.complete;
  try {
    const groups=await (await fetch('/__qa/inventory?mode=library')).json();
    let seen=0,failed=0;
    for (const group of groups) {
      const work=group.works.find(w=>w.mv && w.id!=='rec28ldfRTrLku' && !/billionaire/i.test(w.title));
      const row={run,width,slug:group.slug,kind:'error-state',id:work?.id};
      try {Object.assign(row,await inspect(group,work));}
      catch (error) {Object.assign(row,{ok:false,error:error.message});}
      if (!row.ok) failed++;
      const response=await fetch('/__qa/report',{method:'POST',body:JSON.stringify([row])});
      if (!response.ok) throw Error('未能保存回执');
      status.textContent=(++seen)+' / '+groups.length+' 团，未通过 '+failed+' 团';
    }
    status.dataset.complete='1';
  } catch (error) {status.textContent=error.message;}
  finally {runButton.disabled=false;}
};
