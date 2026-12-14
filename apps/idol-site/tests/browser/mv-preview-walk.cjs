'use strict';
// Runs inside the local test page in the Codex browser. The iframe is the
// actual anonymous production build, with no component or image mock.
module.exports=async function inspect({jobs},status,send){
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const check=(ok,why)=>{if(!ok)throw Error(why);};
  async function until(read,why,timeout=12000){
    const deadline=performance.now()+timeout;
    do{
      const value=read();
      if(value)return value;
      await delay(24);
    }while(performance.now()<deadline);
    throw Error(why);
  }
  function resources(win,path){
    const entries=win.performance.getEntriesByName?.(new URL(path,location.origin).href,'resource')??[];
    return entries.map(e=>({transferSize:e.transferSize??null,encodedBodySize:e.encodedBodySize??null,
      decodedBodySize:e.decodedBodySize??null,duration:Math.round(e.duration*10)/10}));
  }
  async function decode(root,src,width,height,loading){
    const img=await until(()=>{
      if(root.querySelector('[data-image-status],.photo-lightbox-retry'))throw Error('图片加载失败 '+src);
      const current=root.querySelector('img');
      if(current)check(current.getAttribute('src')===src,'地址不符 '+current.getAttribute('src'));
      return current?.complete&&current.naturalWidth>0&&current;
    },'图片加载超时 '+src,20000);
    let timer;
    try{
      await Promise.race([img.decode(),new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(Error('图片解码超时 '+src)),12000);
      })]);
    }finally{clearTimeout(timer);}
    check(img.isConnected&&img.currentSrc===new URL(src,location.origin).href,'实际显示地址不符 '+img.currentSrc);
    check(img.naturalWidth===width&&img.naturalHeight===height,'解码尺寸不符 '+img.naturalWidth+' × '+img.naturalHeight);
    check(img.loading===loading&&img.decoding==='async','加载策略不符');
    return img;
  }
  async function openOriginal(win,button,person){
    const doc=win.document;
    button.focus({preventScroll:true});
    check(doc.activeElement===button,'原图入口无法聚焦');
    button.click();
    const dialog=await until(()=>doc.querySelector('.photo-lightbox[role="dialog"]'),'未打开原图');
    const close=dialog.querySelector('.photo-lightbox-close');
    await until(()=>close&&doc.activeElement===close,'打开后未聚焦关闭按钮');
    const img=await decode(dialog,person.original,person.originalWidth,person.originalHeight,'eager');
    check(dialog.querySelector('figcaption')?.textContent.includes(person.name),'原图图注不符');
    const detail={src:img.getAttribute('src'),width:img.naturalWidth,height:img.naturalHeight,
      resources:resources(win,person.original),close:person.kind==='credit'?'button':'Escape'};
    if(detail.close==='button')close.click();
    else doc.dispatchEvent(new win.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
    await until(()=>!dialog.isConnected&&doc.activeElement===button,'关闭后未回到同一成员的原图入口');
    return {...detail,focusRestored:true};
  }
  async function inspectMember(win,person,slot){
    const doc=win.document;
    const cards=doc.querySelectorAll('[data-photo-member="'+person.memberId+'"]');
    check(cards.length===1,'缺少成员或重复出现');
    const button=cards[0].querySelector('button.mv-identity-frame');
    check(button&&!button.disabled&&button.clientHeight&&!button.closest('[inert],[hidden]'),'原图入口不可见');
    check(button.getAttribute('aria-label')?.includes(person.name),'入口姓名不符');
    check(button.closest('figure').querySelector('figcaption a')?.getAttribute('href')===person.sourceUrl,'来源链接不符');
    button.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
    const img=await decode(button,person.src,person.width,person.height,'lazy');
    const box=button.getBoundingClientRect(),image=img.getBoundingClientRect();
    const fit=win.getComputedStyle(img).objectFit;
    const ratioError=Math.abs(img.naturalWidth*person.originalHeight-img.naturalHeight*person.originalWidth)/
      Math.max(person.originalWidth,person.originalHeight);
    Object.assign(slot,{src:img.getAttribute('src'),width:img.naturalWidth,height:img.naturalHeight,
      loading:img.loading,decoding:img.decoding,box:[box.width,box.height],fit,ratioError,resources:resources(win,person.src)});
    check(box.top<win.innerHeight&&box.bottom>0&&box.left>=-1&&box.right<=win.innerWidth+1,'成员图未滚入视口');
    check(Math.abs(box.height*0.75-box.width)<=1&&ratioError<=1,'图框或预览比例改变');
    check(image.width>0&&image.height>0&&win.getComputedStyle(img).visibility==='visible','图片没有显示');
    if(person.crop){
      const {x,y,width,height}=person.crop;
      const scale=Math.max(box.width/width,box.height/height);
      const error=Math.max(Math.abs(image.width-scale*person.originalWidth),Math.abs(image.height-scale*person.originalHeight),
        Math.abs(image.left-box.left+x*scale-(box.width-width*scale)/2),
        Math.abs(image.top-box.top+y*scale-(box.height-height*scale)/2));
      slot.cropError=error;
      check(fit==='fill'&&error<1,'裁切位置或缩放不符 '+error.toFixed(2)+' px');
    }else check(fit==='cover','未沿用原有封面裁切');
    check(resources(win,person.original).length===0,'点开前已请求原图');
    return button;
  }
  for(const [index,{workId,slug,title,width,members}] of jobs.entries()){
    status.textContent=(index+1)+' / '+jobs.length+' · '+width+' · '+slug+' · '+title;
    const frame=document.createElement('iframe');
    frame.width=width;frame.height=900;frame.title=title;
    const row={workId,width,slots:[]};
    await send({begin:index});
    try{
      frame.src='/?view=works&video=mv&work='+encodeURIComponent(workId);
      document.querySelector('section').replaceChildren(frame);
      const doc=await until(()=>{
        const page=frame.contentDocument;
        const detail=page?.querySelector('.detail[data-work-id="'+workId+'"]');
        return detail?.clientWidth&&detail.querySelector('[data-photo-member] .mv-identity-frame')?.clientHeight&&
          [...page.querySelectorAll('link[rel="stylesheet"]')].every(link=>link.sheet)&&page;
      },'等待作品成员图超时',20000);
      await doc.fonts.ready;
      const win=doc.defaultView;
      check(win.innerWidth===width&&win.innerHeight===900,'内嵌页面宽高不符');
      let sample;
      for(const person of members){
        const slot={memberId:person.memberId};
        row.slots.push(slot);
        try{
          const button=await inspectMember(win,person,slot);
          if(person.lightbox)sample={button,person,slot};
        }catch(error){slot.error=String(error);}
      }
      if(sample){
        const {button,person,slot}=sample;
        button.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
        await send({open:index,memberId:person.memberId});
        try{slot.original=await openOriginal(win,button,person);}
        catch(error){slot.error=String(error);}
      }
      row.pageErrors=win.qaErrors;
      row.overflow=doc.documentElement.scrollWidth>win.innerWidth+1;
      check(row.pageErrors?.length===0,'页面脚本异常');
      check(!row.overflow,'作品页横向溢出');
    }catch(error){row.error=String(error);}
    finally{frame.remove();}
    await send({index,row});
  }
  return send({finish:true});
};
