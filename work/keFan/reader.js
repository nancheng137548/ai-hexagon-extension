/* 只使用资料阅读器内可见的翻页控件。翻页结果以页码或内容变化核对。 */
(() => {
  if(globalThis.KFReader)return;
  const visible=KFView.visible;
  const enabled=e=>visible(e)&&!e.closest('[disabled],[aria-disabled=true],.disabled,.is-disabled');
  const readers='[data-course-reader],.ans-doc,.ans-book,.book-reader,.ppt-reader,.doc-reader,.pdfViewer,.pdf-viewer,.preview-ppt,.slide-viewer,.reader-container,.document-viewer,#viewerContainer,.m-learnunit-pdf,.ux-pdf-reader,.FilePreview';
  const forward='[data-next-page],.next-page,.page-next,.nextPage,#next,.swiper-button-next,[title="下一页"],[aria-label="下一页"],.nextBtn,.btn-next';
  const name=e=>(e.innerText||e.value||e.title||'').trim();
  const current=doc=>doc.querySelector('[data-current-page],#pageNumber,.current-page,.page-num,.pageNumber,.page-index,.page-current,.ux-pdf-reader-page,.page-box input,.swiper-slide-active');
  function find(){
    if(KFQuestions.kind()||KFQuestions.restriction()||[...document.querySelectorAll('video,[role=dialog],.yidun_modal,.el-dialog')].some(visible))return null;
    let roots=[...document.querySelectorAll(readers)].filter(visible);
    roots=roots.filter(x=>!roots.some(y=>y!==x&&y.contains(x)));
    if(!roots.length&&/\/(?:modules\/(?:book|pdf|document)|bookreader|pdfjs|pptviewer|readweb)\b/i.test(location.pathname))roots=[document.body];
    if(roots.length!==1)return null;
    const r=roots[0],container=r.matches('#viewerContainer,.pdfViewer')?document:r;
    const choices=[...container.querySelectorAll(forward+',button,[role=button]')].filter(e=>visible(e)&&(e.matches(forward)||/^(下一页|下页|下一张)$/.test(name(e)))&&!e.matches('a[target=_blank]'));
    if(choices.length!==1)return null;
    const page=current(container);
    const label=page&&(page.getAttribute('data-current-page')||page.value||page.dataset.swiperSlideIndex||name(page));
    if(!label)return null;
    const kind=/book|readweb/i.test(r.className+' '+r.dataset.courseReader+' '+location.pathname)?'book':'doc';
    return {kind,label:String(label).slice(0,26),enabled:enabled(choices[0]),next:choices[0]};
  }
  const info=()=>{const r=find();return r?{kind:r.kind,label:r.label,enabled:r.enabled}:null;};
  async function step(expected){
    const r=find();
    if(!r?.enabled||expected.label!==r.label||expected.kind!==r.kind)return false;
    r.next.click();
    for(let i=0;i<18;i++){
      await new Promise(ok=>setTimeout(ok,220));
      const now=info();if(now?.kind===r.kind&&now.label!==r.label)return now;
    }
    return false;
  }
  function create({panel,bridge,site,log,available}){
    let session=null;
    async function locate(cfg){
      if(!available()||site().blocked||site().smart)return null;
      let r=info();
      if(!r&&document.querySelector('iframe')){
        const list=await bridge('readers');
        if(list?.length===1)r=list[0];
      }
      if(!r||(r.kind==='book'?!cfg.readBooks:!cfg.readDocs))return null;
      return r;
    }
    let disarmed='';
    function stop(why='资料阅读已停止'){
      const run=session;if(!run)return;
      session=null;clearTimeout(run.timer);disarmed=location.href;log(why,'资料');
    }
    async function tick(run){
      if(session!==run)return;
      if(!available()||run.url!==location.href){stop('资料页面已切换，停止翻页');return;}
      if(document.hidden){run.until=Date.now()+run.cfg.pageSeconds*1000;}
      if(run.until>Date.now()){run.timer=setTimeout(()=>tick(run),450);return;}
      try{
        const now=await locate(run.cfg);
        if(session!==run)return;
        if(!now||now.doc!==run.reader.doc||now.label!==run.reader.label){stop('资料页已变化，交还手动控制');return;}
        if(!now.enabled){
          stop('已到阅读器末页');
          if(run.cfg.chapterNext){
            const next=[...document.querySelectorAll('button,a,[role=button]')].filter(e=>enabled(e)&&/^(下一节|下一章|下一份资料)$/.test(name(e))&&!e.closest('[role=dialog]'));
            if(next.length===1){log('进入下一节','资料');next[0].click();}
          }
          return;
        }
        const moved=now.doc?await bridge('readerStep',{doc:now.doc,reader:now}):await step(now);
        if(session!==run)return;
        if(!moved){stop('未确认资料页码改变，不重复点击');return;}
        run.reader={...moved,doc:now.doc};run.until=Date.now()+run.cfg.pageSeconds*1000;
        log('翻到第 '+moved.label+' 页','资料');tick(run);
      }catch{stop('资料阅读器已失去连接');}
    }
    function start(reader,cfg){
      if(!reader||session||!available())return false;
      const run=session={reader,cfg,url:location.href,until:Date.now()+cfg.pageSeconds*1000};
      log('开始阅读 · 每页 '+cfg.pageSeconds+' 秒','资料');tick(run);return true;
    }
    async function state(cfg){
      if(session&&(!available()||session.url!==location.href))stop();
      const r=session?.reader||await locate(cfg);
      if(!r)return null;
      if(!session&&cfg.readerAuto&&disarmed!==location.href&&!document.hidden)start(r,cfg);
      return {...r,running:!!session,seconds:session?Math.max(0,Math.ceil((session.until-Date.now())/1000)):cfg.pageSeconds};
    }
    return {start,stop,state,get active(){return !!session;}};
  }
  function links(){
    if(KFQuestions.kind())return [];
    return [...document.querySelectorAll('.ans-attach-ct a[href],.ans-job a[href],.learning-resource a[href],.resource-list a[href],.file-item a[href],a[data-course-material]')]
      .filter(e=>visible(e)&&name(e)&&e.origin===location.origin&&!e.download&&!e.target?.includes('top')&&
        !/删除|购买|提交|作业|考试|登录|退出|logout|delete|submit|exam|homework/i.test(e.pathname+name(e)))
      .slice(0,30);
  }
  globalThis.KFReader={create,info,step,links};
})();
