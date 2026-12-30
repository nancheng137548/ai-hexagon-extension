/* 只识别页面公开显示的、有明确视频标识的目录行。 */
(() => {
  const visible=KFView.visible;
  const words=el=>(el?.innerText||el?.textContent||'').trim().replace(/\s+/g,' ');
  const selectors={
    mooc:'.unitslist li,.j-unitslist li',
    icve:'.items .fIteml,.items .iChild',
    cx:'.posCatalog_select,.posCatalog_name,.catalog_points_sa,.chapter_item,.chapter-item,.ans-job-icon + .ans-attach-ct',
    ykt:'.leaf-detail,.leaf-item,.project-nav-leaf',
    zhs:'.clearfix.video,.child-main,.child-info,.chapter-content-second,.chapter-content .chapter-item'
  };
  function rows(){
    const {platform,smart,blocked}=KF.identify(location.href);
    if(smart||blocked||!platform)return [];
    const result=[];
    const matched=Array.from(document.querySelectorAll(selectors[platform])).filter(visible);
    for(const el of matched){
      if(matched.some(x=>x!==el&&el.contains(x)))continue;
      const container=platform==='cx'?el.closest('.posCatalog_select,.catalog_points_sa,.chapter_item,.chapter-item')||el:el;
      const text=words(container);
      const marker='[data-type="video"],[data-leaf-type="0"],[title="视频"],[aria-label="视频"],.icon--shipin,.icon-shipin,.video-icon,.icon-video,.catalog_video,.video,.videoType,.posCatalog_video,.child-time,[class*=u-icon-video]';
      if(!text||text.length>240||/讨论|签到|作业|测验|考试|自测|问答|习题|未开放|已锁定|章节测试|直播|课件|随堂练习/.test(text))continue;
      if(container.matches('.is-locked,.is-disabled,.leaf-detail-disable,[aria-disabled=true]')||container.querySelector('.icon-suoding,.icon-lock'))continue;
      let video=/视频/.test(text)||container.matches(marker)||container.querySelector(marker);
      if(!video && platform==='zhs' && el.matches('.child-main'))video=el.parentElement.querySelector('.child-time');
      if(!video)continue;
      const heading=el.querySelector('.leaf-item-title,.title,.catalogue_title,.item-name,.posCatalog_name,.file-name,.unit-name');
      const label=(words(heading)||text).slice(0,75);
      const current=!!(container.closest('.posCatalog_active,.current,.is-active,.active,.playing,.current_play,[aria-current="true"]')||container.querySelector('.current,.playing,.current_play,.is-active,.play-icon'));
      const id=platform+'.'+result.length+'.'+label;
      const done=KFLearn.done(container)||(el.matches('.child-main')&&!!el.parentElement.querySelector('.finish-icon,.time_icofinish'))||
        (platform==='cx'&&!!container.querySelector('.icon_Completed,.icon-complete,.catalog_task_complete,.jobFinished'))||
        /(?:^|\s)100\s*%(?:\s|$)/.test(text);
      result.push({id,chip:el,row:container,label,current,title:label,done});
    }
    return result;
  }
  function next(id,skip=true){
    const rs=rows();
    let at=rs.findIndex(x=>x.id===id);
    if(at<0&&rs.filter(x=>x.current).length===1)at=rs.findIndex(x=>x.current);
    if(at>=0)return rs.slice(at+1).find(x=>!skip||!x.done)||null;
    return null;
  }
  globalThis.KFCatalog={rows,next};
})();
