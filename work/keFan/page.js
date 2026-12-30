/* 手动开始或按用户开启的视频预设启动。不改页面原型、网络或课程进度。 */
(() => {
  'use strict';
  const site=()=>KF.identify(location.href);
  const txt=e=>(e?.textContent||'').trim().replace(/\s+/gu,' ');
  const visible=KFView.visible;
  const smartList=()=>site().smart && !site().learn;
  function directory(){
    if(site().learn)return KFLearn.points();
    if(smartList())return site().blocked?[]:KFLearn.homeRows();
    return KFCatalog.rows();
  }
  function exact(text){
    return [...document.querySelectorAll('button,a,[role=button]')].filter(e=>visible(e)&&txt(e)===text);
  }
  function media(root=document,depth=0){
    const list=[...root.querySelectorAll('video')].filter(el=>visible(el)&&el.clientWidth>=160&&el.clientHeight>=85);
    if(depth<2)for(const frame of root.querySelectorAll('iframe')){
      try{if(visible(frame)&&frame.contentDocument)list.push(...media(frame.contentDocument,depth+1));}catch{}
    }
    return list.sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight)[0]||null;
  }
  const restricted=/作业|考试|测验|测评|答题|交卷|测试|习题|验证|签到|提交|讨论|问答/;
  function protectedPage(){
    const s=site();
    const quiz=KFQuestions.quiz();
    if(s.blocked||!s.supported||s.smart&&!s.learn||KFQA.context()||KFQuestions.kind()&&!quiz)return true;
    return [...document.querySelectorAll('[role=dialog],.el-dialog,.ant-modal-content,.el-message-box,.yidun_modal,[class*=quiz-dialog i]')]
      .some(e=>{
        if(!visible(e)||quiz&&(quiz.contains(e)||e.contains(quiz)))return false;
        if(e.matches('.el-message-box,.yidun_modal,[class*=quiz-dialog i]')||restricted.test(txt(e).slice(0,60)))return true;
        return !e.querySelector('video');
      });
  }
  const editing=()=>document.activeElement?.isContentEditable||
    !!document.querySelector('textarea:focus,input:focus:not([type=range]):not([type=button]),[role=textbox]:focus');
  async function call(message){
    const r=await chrome.runtime.sendMessage(message);
    if(r?.error) throw Error(r.error);
    return r?.data;
  }
  const bridge=(op,params={})=>call({kind:'bridge',op,...params});
  // A course shell can keep the player alive under a nested homework page.
  const embeddedBlock=()=>document.querySelector('iframe')?bridge('playbackBlocked').catch(()=>true):false;
  async function uncommitted(){
    if(editing()||KFView.hasDraft()||KFView.verification())return true;
    if(await embeddedBlock()||document.querySelector('iframe')&&await bridge('draft').catch(()=>true))return true;
    for(const frame of document.querySelectorAll('iframe')){
      try{
        const doc=frame.contentDocument;
        if(!doc||!visible(frame))continue;
        if([...doc.querySelectorAll('textarea,[contenteditable=true]')].some(el=>visible(el)&&(el===doc.activeElement||String(el.value??el.innerText??'').trim())))return true;
      }catch{}
    }
    return false;
  }
  async function restriction(){
    const local=KFQuestions.restriction();
    if(local||!document.querySelector('iframe'))return local;
    return await bridge('restriction')||'';
  }
  async function findRemote(){
    if(!document.querySelector('iframe')||protectedPage())return null;
    const candidates=await bridge('discover');
    return candidates?.length===1?candidates[0].doc:null;
  }
  async function attachRemote(r,doc){
    if(!safe(r))return;
    r.remote=doc;r.remoteReceived=0;r.seen=Date.now();r.switching=false;
    const ok=await bridge('play',{doc,token:r.token}).catch(()=>false);
    if(!safe(r))return;
    if(!ok)stop('内嵌播放器已变化，请重新开始');else{dock?.log('已连接内嵌播放器','视频');hud(r);}
  }
  let hold=false,manualView='',holdVersion=0,startLock=false,active=null, note='',lastIntent=0, receipt=null, alias='', knownRow=null;
  const courseKey=()=>site().course||(alias?'manual:'+location.host+':'+alias:'');
  const pageKind=()=>site().blocked?'作业或测验':site().learn?'知识点学习':smartList()?'知识学习':media()?'视频学习':'课程页面';
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  let dock=null,childToken='',childPath='',childTouched=false;
  const qaChild=location.hostname==='qah5.zhihuishu.com'?call({kind:'claimAnswer'}).catch(()=>false):Promise.resolve(false);
  for(const k of ['pointerdown','keydown','input'])document.addEventListener(k,e=>{if(e.isTrusted)childTouched=true;},true);
  let lastURL='',view='',lastQuiz=null;
  function pageId(){
    if(view&&KFQA.sameTrip())return view;
    const quiz=active?.remoteQuiz?active.remote:KFQuestions.quiz();
    const route=KFQA.route();
    if(lastURL!==route||lastQuiz!==quiz){lastURL=route;lastQuiz=quiz;view=crypto.randomUUID();}
    return view;
  }
  // An automatic launch is a single attempt for this page. A manual stop,
  // navigation, or user interaction during loading takes precedence.
  let launchView='',candidate='',since=0,consumed=false,starting=false;
  function launchContext(){
    const id=pageId();
    if(launchView!==id){launchView=id;candidate='';since=0;consumed=!!active;}
    return id;
  }
  function cancelLaunch(){
    launchContext();consumed=true;
    if(starting&&!active)lastIntent++;
  }
  for(const event of ['pointerdown','keydown','input'])document.addEventListener(event,e=>{
    if(e.isTrusted&&e.target!==dock?.host)cancelLaunch();
  },true);
  async function autoVideo(s){
    const id=launchContext();
    if(hold||s.held||s.manual||s.reader||s.view!==id||consumed||starting||active||!s.config.videoAuto||document.hidden)return;
    if(s.task||s.blocked||!s.hasCourse||s.running||editing()||s.config.minutes&&s.used>=s.config.minutes*60000||
        s.config.skipDone&&!s.learn&&s.done&&s.done===s.summary.length){
      candidate='';return;
    }
    const route=location.pathname+location.hash;
    const player=s.learn?s.hasVideo&&s.clip&&s.summary.some(x=>x.active):
      (s.hasVideo||s.rows.length)&&(/study|learn|video|chapter|courseware|coursecontent|leaf/i.test(route)||s.summary.length);
    if(!player||s.smart&&!s.learn){candidate='';return;}
    const next=JSON.stringify([id,s.clip,s.summary.find(x=>x.active)?.name,s.rows[0]?.id]);
    if(next!==candidate){candidate=next;since=Date.now();dock?.log('检测到视频 · 等待页面稳定后自动开始','视频');return;}
    if(Date.now()-since<650)return;
    consumed=true;starting=true;
    try{await start({automatic:true,view:id,intent:lastIntent});}
    catch(e){if(!active&&id===pageId())report(e.message);}
    finally{starting=false;}
  }
  const panel=(action,params={})=>call({kind:'panel',action,view:pageId(),...params});
  const report=t=>{note=t;dock?.log(t,'视频');};
  const hud=r=>dock?.meter(r);
  const reader=KFReader.create({bridge,site,panel,log:(...args)=>dock?.log(...args),available:()=>!hold&&!active&&!protectedPage()&&!media()});
  for(const event of ['pointerdown','keydown','input'])document.addEventListener(event,e=>{
    if(e.isTrusted&&reader.active&&e.target!==dock?.host)reader.stop('检测到手动操作，停止自动翻页');
  },true);
  function safe(r){
    if(hold||r!==active||r.course!==courseKey()||protectedPage()||KF.day()!==r.day)return false;
    if(r.path===location.href)return true;
    if(r.plan&&r.switching&&site().learn){r.path=location.href;return true;}
    // Only the video transition we started may move to a new SPA route.
    if(!r.switching||!site().course||!/(?:\/video\/|\/video-student\/|\/studentstudy\/?$|\/videostudy\/?$)/i.test(location.pathname))return false;
    r.path=location.href;return true;
  }
  function detach(r,pause){
    clearTimeout(r.timer);
    if(r.remote){
      bridge('stop',{doc:r.remote,token:r.token}).catch(()=>{});
      r.remote=null;r.playing=false;
    }
    r.events?.abort();const v=r.video;
    if(!v)return;
    if(pause)try{v.pause();}catch{}
    try{if(r.editedMute)v.muted=r.oldMute;if(r.editedSpeed)v.playbackRate=r.oldSpeed;}catch{}
    r.video=null;r.playing=false;
  }
  function clearRun(r,pause){
    active=null;clearInterval(r.interval);clearTimeout(r.timer);detach(r,pause);
    dock?.refresh();
  }
  function drainClip(r){
    if(!r.plan||!r.spans?.length||!r.plan.signature)return;
    const spans=KFTimeline.union(r.spans);r.spans=[];
    return {signature:r.plan.signature,spans};
  }
  function stop(reason='已停止',pause=false){
    cancelLaunch();
    lastIntent++;receipt=null;report(reason);
    const r=active;if(!r)return;
    if(!r.plan||r.video&&r.plan.same(r.video))measure(r);
    // The background stops this frame as part of saving the final sample.
    const remote=r.remote,received=r.remoteReceived;
    r.remote=null;
    const clip=drainClip(r);clearRun(r,pause);
    call({kind:'end',token:r.token,delta:r.pending,at:Date.now(),clip,remote,received}).catch(()=>{});
  }
  function measure(r){
    const v=r.video;if(!v)return;
    const now=performance.now(), pos=v.currentTime, elapsed=now-r.stamp;
    const progress=(pos-r.pos)*1000/(r.rate||1);
    if(r.playing && !v.seeking && progress>0 && progress<elapsed+1500){
      // Media time is evidence of playback, not the timer. Preserve fractions between frames.
      const amount=Math.min(progress,elapsed+Math.max(0,r.credit||0));
      r.pending+=amount;
      if(r.plan&&r.spans&&!r.switching){
        const a=Math.max(r.pos,r.plan.clip.from),b=Math.min(pos,r.plan.clip.until);
        if(b>a&&progress<=elapsed+300){
          KFTimeline.append(r.spans,a*1000,Math.min(b*1000,a*1000+amount*(r.rate||1)));
        }
      }
      r.credit=Math.min(300,Math.max(0,(r.credit||0)+elapsed-amount));
    }else if(r.playing && !v.seeking && progress===0)r.credit=Math.min(300,(r.credit||0)+elapsed);
    else r.credit=0;
    r.stamp=now;r.pos=pos;r.rate=v.playbackRate;
  }
  function push(r,force=false){
    if(active!==r||r.sending)return r.sending;
    const amount=r.pending;
    if(!force&&amount<3500&&amount+r.used<r.cap)return;
    r.pending=0;r.inflight=amount;
    r.sending=call({kind:'pulse',token:r.token,delta:amount,at:Date.now(),wait:!r.playing,clip:drainClip(r)})
      .then(d=>{
        if(r!==active)return;
        if(d?.stale||d?.expired){stop('计时已结束',true);return;}
        r.used=d.used;
      }).catch(()=>{if(r===active)stop('无法保存计时，已暂停',true);})
      .finally(()=>{r.sending=null;r.inflight=0;});
    return r.sending;
  }
  function interruptQuiz(r,box){
    if(box){
      if(!r.quiz){
        const recentlyPaused=performance.now()-(r.pauseAt??-Infinity)<500;
        r.resumeQuiz=r.remote?(r.remoteQuiz?r.remoteResume:r.playing):
          !!(r.video&&!r.video.ended&&(!r.video.paused||r.playing||r.pausedWithQuiz||recentlyPaused&&r.playedBeforePause));
        r.quiz=true;measure(r);r.playing=false;push(r,true);
        if(r.remote&&!r.remoteQuiz&&r.resumeQuiz)bridge('hold',{doc:r.remote,token:r.token}).catch(()=>{});
        report('视频出现随堂题 · 暂停计时');
        dock?.refresh();
      }
      if(r.video&&!r.video.paused)r.video.pause();
      return true;
    }
    if(!r.quiz)return false;
    r.quiz=false;
    if(!safe(r)||r.switching)return false;
    r.pausedWithQuiz=false;
    if(r.ending||r.video?.ended){
      r.ending=false;next(r).catch(()=>{if(active===r)stop('请手动核对下一节');});return true;
    }
    if(r.plan&&r.video&&(!r.plan.same(r.video)||r.video.currentTime>=r.plan.clip.until))return false;
    if(!r.resumeQuiz){report('随堂题已关闭 · 保留原来的暂停状态');dock?.refresh();return false;}
    report('随堂题已关闭 · 继续原视频');
    if(r.remote)bridge('resume',{doc:r.remote,token:r.token}).catch(()=>{});
    else if(r.video?.paused&&!r.video.ended)r.video.play().catch(()=>report('请点播放继续'));
    dock?.refresh();return false;
  }
  function tick(r,force=false){
    if(r!==active)return;
    if(r.switching&&Date.now()-r.switchAt>(r.plan?48000:16500)){
      stop('播放器等待已超时。请手动打开视频后再次开始。',true);return;
    }
    if(KFView.verification()){
      stop('页面要求验证，已暂停，请本人处理',true);
      if(r.config.notifyVerify)dock?.reveal();
      return;
    }
    if(KF.day()!==r.day){stop('日期已变更，已停止上一日任务',true);return;}
    if(!safe(r)){stop('已退出视频页或出现待处理内容，计时停止',true);return;}
    if(interruptQuiz(r,KFQuestions.quiz()||r.remoteQuiz))return;
    if(!r.switching && !r.remote && (!visible(r.video)||r.video.error)){
      stop('播放器已关闭或发生错误',true);return;
    }
    if(r.remote&&Date.now()-r.seen>14000&&!document.hidden){
      bridge('sample',{doc:r.remote,token:r.token}).then(ok=>{
        if(!ok&&active===r&&!r.switching)stop('播放器已离开，计时停止');
      }).catch(()=>{});
    }
    if(!r.switching&&r.plan&&r.video){
      if(!r.plan.same(r.video)){stop('知识点、讲解区间或播放器已变化，请核对后继续',true);return;}
      if(r.video.currentTime>=r.plan.clip.until){
        next(r).catch(e=>{if(r===active)stop(e.message,true);});return;
      }
    }
    measure(r);
    // The background ledger removes overlaps and may credit less than this estimate.
    // Only a confirmed expiry pauses the player. A provisional pause could strand
    // the last fraction of a second forever.
    push(r,force);hud(r);
  }
  function attach(r,v){
    if(!safe(r)||!v) return;
    if(r.plan){r.spans=[];r.justEnded=false;}
    r.pausedWithQuiz=false;r.playedBeforePause=false;r.pauseAt=null;
    r.video=v;r.events=new AbortController();r.switching=false;
    r.oldMute=v.muted;r.oldSpeed=v.playbackRate;r.editedMute=r.config.muted;r.editedSpeed=r.config.speed!==v.playbackRate;
    r.pos=v.currentTime;r.stamp=performance.now();r.playing=!v.paused&&!v.seeking&&v.readyState>=3;
    r.credit=0;r.rate=v.playbackRate;
    const on=(k,fn)=>v.addEventListener(k,fn,{signal:r.events.signal});
    on('playing',()=>{measure(r);r.playing=true;note='';dock?.log('开始播放 · '+v.playbackRate+' × · '+KF.clock(v.currentTime*1000),'视频');tick(r);});
    for(const k of ['pause','waiting','seeking','emptied'])on(k,()=>{
      if(k==='pause'){
        r.pauseAt=performance.now();r.playedBeforePause=r.playing;
        r.pausedWithQuiz=!!KFQuestions.quiz()&&r.playing;
      }
      if(k==='seeking')r.playing=false;
      if(!r.switching&&r.playing)dock?.log(({pause:'已暂停',waiting:'视频缓冲',seeking:'调整播放位置',emptied:'播放器重新加载'})[k]+' · 暂停计时','视频');
      measure(r);r.playing=false;r.credit=0;push(r,true);
    });
    on('seeked',()=>{r.stamp=performance.now();r.pos=v.currentTime;r.playing=!v.paused&&v.readyState>=3;});
    on('ratechange',()=>measure(r));
    on('timeupdate',()=>{measure(r);if(!v.paused && !v.seeking && v.readyState>=3)r.playing=true;
      if(performance.now()-r.check>700||r.pending+r.used>=r.cap){r.check=performance.now();tick(r);}});
    if(r.plan){
      const boundary=()=>{
        clearTimeout(r.timer);
        if(r.switching||active!==r||v!==r.video||v.seeking)return;
        const remaining=r.plan.clip.until-v.currentTime;
        if(remaining<=0){tick(r);return;}
        if(v.paused||v.readyState<2)return;
        r.timer=setTimeout(boundary,Math.max(16,Math.min(1200,Math.ceil(remaining*1000/(v.playbackRate||1)))));
      };
      for(const event of ['timeupdate','ratechange','playing','seeked'])on(event,boundary);
      boundary();
    }
    on('ended',()=>next(r).catch(()=>{if(r===active)stop('请手动选择下一节');}));
    try{if(r.editedMute)v.muted=true;if(r.editedSpeed)v.playbackRate=r.config.speed;}catch{}
    if(v.paused&&!v.ended)v.play()?.catch(()=>{if(r===active)note='请手动点一下视频的播放按钮';});
    hud(r);
  }
  async function waitVideo(r,old){
    for(let i=0;i<65;i++){
      if(!safe(r)){
        if(r===active)stop('页面已变化，请核对播放器后重新开始',true);
        return null;
      }
      const v=media();
      if(v&&!v.ended&&(!old||v!==old.v||v.currentSrc!==old.src||v.currentTime<1))return v;
      if(!v&&i%3===0){
        const doc=await findRemote();
        if(doc&&doc!==old?.remote)return {doc};
      }
      await sleep(200);
    }
    return null;
  }
  async function launchPoint(r,advance){
    if(!safe(r))return;
    r.switching=true;r.switchAt=Date.now();
    try{
      const v=await r.plan.choose(()=>safe(r),media,r.config.skipDone,advance,report);
      if(!safe(r))return;
      r.row=r.plan.point.id;
      r.path=location.href;
      attach(r,v);
      if(r===active)dock?.refresh();
    }catch(e){if(r===active)stop(e.message||'未能确认知识点，请手动核对',true);}
  }
  async function next(r){
    if(!safe(r)||r.switching)return;
    if(r.quiz||r.remoteQuiz||KFQuestions.quiz()){r.ending=true;interruptQuiz(r,true);return;}
    if(r.plan&&r.video&&!r.plan.same(r.video)){stop('已切换学习资源，请核对后重新开始',true);return;}
    measure(r);r.playing=false;r.switching=true;r.switchAt=Date.now();
    if(r.plan&&r.video){
      r.justEnded=true;
      r.video.pause();
      r.plan.mark();
      if(!safe(r))return;
      report(r.plan.point.label+' · 片段播放结束');
    }
    await r.sending;await push(r,true);
    if(!safe(r))return;
    if(!r.config.next){stop('本节已结束',true);return;}
    if(r.plan){detach(r,true);return launchPoint(r,true);}
    const v=r.video,old={v,src:v?.currentSrc,remote:r.remote};
    await sleep(1200);
    if(await embeddedBlock()){if(r===active)stop('内嵌页面需要处理，已停止播放',true);return;}
    if(!safe(r))return;
    if(v&&!v.ended && !v.paused){r.switching=false;r.playing=true;return;}
    {
      const playing=media();
      if(!playing||playing.ended){
        const target=KFCatalog.next(r.row,r.config.skipDone);
        const buttons=['下一视频','下一个视频','下一节视频'].flatMap(t=>exact(t));
        if(!target&&(buttons.length!==1||r.config.skipDone&&directory().length>0)){stop('本节已结束，请手动选择下一节');return;}
        r.row=knownRow=target?.id;
        (target?.chip||buttons[0]).click();
      }
      detach(r,false);
    }
    const fresh=await waitVideo(r,old);
    if(!safe(r))return;
    if(!fresh){stop('下一节未加载，请手动选择');return;}
    if(fresh.doc)await attachRemote(r,fresh.doc);else attach(r,fresh);
  }
  function override(){
    if(reader.active)reader.stop();
    if(active)stop('已交还手动控制',true);
    lastIntent++;receipt=null;
  }
  document.addEventListener('input',e=>{
    if(!e.isTrusted||dock?.host===e.target||KFQuestions.quiz()?.contains(e.target)||(!active&&!receipt))return;
    if(e.target.isContentEditable||e.target.matches?.('textarea,[role=textbox],input:not([type=range])'))override();
  },true);
  document.addEventListener('click',e=>{
    if(!e.isTrusted)return;
    const t=e.target, name=txt(t).slice(0,50);
    if(dock?.host===t||KFQuestions.quiz()?.contains(t))return;
    if(!active&&!receipt)return;

    const v=active?.video;
    if(v&& (t===v||t.closest?.('.video-js,.vjs-control-bar,[class*="controls" i]')))return;
    if(active?.plan&&t.closest?.('a,li,button,[class*="knowledge" i],[class*="catalog" i]')&&!t.closest?.('[class*="player" i]')){override();return;}
    if(active?.switching||receipt||t.closest?.('a,button,[role=tab],input,textarea,[contenteditable=true]')||
      restricted.test(name)||/^(视频|课程视频|知识学习|课件资料|知识图谱|课后复习|×)$/.test(name)) override();
  },true);
  for(const k of ['pagehide','popstate','hashchange'])window.addEventListener(k,e=>{
    if(e.type!=='pagehide'&&active?.switching&&safe(active)&&(site().learn||/video|studentstudy/i.test(location.pathname+location.hash)))return;
    override();
  });
  document.addEventListener('visibilitychange',()=>{if(active)tick(active,true);});
  async function start(msg){
    if(hold)throw Error('本页已暂停，请先解除暂停');
    if(startLock)throw Error('本页正在启动，请稍候');
    startLock=true;
    const intention=lastIntent;
    try{return await startVideo(msg,intention);}
    finally{startLock=false;}
  }
  async function startVideo(msg,intention){
    if(!msg.automatic)cancelLaunch();
    if(active)throw Error('本页已开始');
    if(protectedPage()||await embeddedBlock())throw Error('请先进入知识点学习页或视频页');
    if((await panel('job'))?.busy)throw Error('请先停止答题任务');
    if(!site().course)alias=String(msg.alias||'').trim().slice(0,80);
    const course=courseKey(), path=location.href;
    if(!course)throw Error('请先填写本地课程别名');
    const v=media(),rows=directory(),remote=v?null:await findRemote();
    const config=(await call({kind:'info',course})).config;
    if(lastIntent!==intention||active||msg.automatic&&(!config.videoAuto||msg.view!==pageId()||msg.intent!==lastIntent||document.hidden||editing()))
      throw Error('页面状态已改变，已取消自动开始');
    const current=rows.find(x=>x.current)||rows.find(x=>x.id===knownRow);
    const target=rows.find(x=>x.id===msg.row&&(!config.skipDone||!x.done))||rows.find(x=>!config.skipDone||!x.done);
    const changeVideo=!site().learn&&config.skipDone&&current?.done;
    let row=(v||remote)&&!changeVideo?current:target;
    if(!site().learn&&config.skipDone&&rows.length&&!target)throw Error('已识别的视频均已完成');
    if(!site().learn&&!v&&!row&&!remote)throw Error('请先打开一节视频');
    if(!site().learn&&v?.ended&&!changeVideo)throw Error('本节已结束，请选择另一节');
    const serial=++lastIntent,token=crypto.randomUUID();
    const data=await call({kind:'begin',token,course});
    if(lastIntent!==serial||courseKey()!==course||path!==location.href||protectedPage()||msg.automatic&&(!data.config.videoAuto||document.hidden||editing())){
      await call({kind:'end',token,delta:0});throw Error('页面已切换，未启动');
    }
    note='';receipt=null;
    const r=active={token,course,path,row:row?.id,config:data.config,used:data.used,day:data.day,
      plan:site().learn?KFStudy.newPlan(signature=>panel('clip',{signature,token}),data.config.resumeClips):null,
      cap:data.config.minutes*60000||Infinity,pending:0,inflight:0,switching:!v||!!changeVideo||site().learn,switchAt:Date.now(),check:0};
    r.interval=setInterval(async()=>{
      if(r.checkingFrames)return;
      r.checkingFrames=true;
      const blocked=await embeddedBlock();
      r.checkingFrames=false;
      if(active!==r)return;
      if(blocked)stop('内嵌页面需要处理，已停止播放',true);
      else tick(r);
    },750);
    report((msg.automatic?'自动开始':'手动开始')+' · '+data.config.speed+' × · '+(data.config.minutes?'每日 '+data.config.minutes+' 分钟':'不限时'));
    if(r.plan){if(v&&!v.paused)v.pause();launchPoint(r,false);}
    else if(v&&!changeVideo) attach(r,v);
    else if(remote&&!changeVideo)await attachRemote(r,remote);
    else{
      if(v&&!v.paused)v.pause();
      knownRow=row.id;hud(r);row.chip.click();
      waitVideo(r,v||remote?{v,src:v?.currentSrc,remote}:null).then(player=>{
        if(active!==r)return;
        if(!safe(r)){stop('请核对当前页面，计时已停止');return;}
        if(!player){stop('播放器未加载或在跨域窗口，请在视频页启动');return;}
        if(player.doc)return attachRemote(r,player.doc);
        attach(r,player);
      }).catch(()=>{if(active===r)stop('未能连接播放器，请重新启动',true);});
    }
    return true;
  }
  async function status(){
    const s=site(),v=media(),r=active,id=pageId(),rev=holdVersion;
    if(r)cancelLaunch();
    const qa=KFQA.context();
    const claimed=qa&&await qaChild;
    let task=qa?'qa':r?.remoteQuiz?'quiz':KFQuestions.kind();
    if(r&&task==='quiz'&&!r.quiz)interruptQuiz(r,true);
    if(!task&&!s.excluded&&!s.learn&&!r&&!v&&document.querySelector('iframe')){
      task=await bridge('task').catch(()=>'')||'';
    }
    const data=r?{config:r.config,used:r.used+r.pending+r.inflight}:await call({kind:'info',course:courseKey()});
    if(!r&&rev===holdVersion)hold=!!data.held;
    if(hold)manualView=id;
    if(r&&!r.playing&&!r.switching&&!r.sending){
      const shared=await call({kind:'info',course:r.course});
      if(shared.day===r.day){r.used=Math.max(r.used,shared.used);data.used=r.used+r.pending;hud(r);}
    }
    const blockedFrame=await embeddedBlock();
    const hasRemote=!!r?.remote||(!blockedFrame&&!v&&!r&&!!await findRemote());
    const materials=data.config.readLinks&&!task?KFReader.links().map(el=>el.innerText.trim().slice(0,90)):[];
    const reading=!blockedFrame&&!task&&!r&&!v&&!hasRemote&&!s.smart&&!s.blocked?await reader.state(manualView===id?{...data.config,readerAuto:false}:data.config):null;
    const all=directory(),done=all.filter(x=>x.done).length;
    const rows=!task&&!s.learn&&!r&&!v&&!hasRemote?all.filter(x=>!data.config.skipDone||!x.done).map(x=>({id:x.id,label:x.label})):[];
    const entry=!task&&smartList()&&!s.blocked?KFLearn.entry(data.config.skipDone):null;
    const info=all.map(x=>({name:x.label,done:!!x.done,active:!!x.current,progress:x.progress||''}));
    if(id!==pageId())throw Error('页面正在切换，请稍后再试');
    const section=r?.plan?.point?.label||all.find(x=>x.current||x.id===r?.row)?.label;
    const after=all.findIndex(x=>x.id===r?.row||x.current);
    const nextSection=r?.config.next&&after>=0&&!r.plan?all.slice(after+1).find(x=>!r.config.skipDone||!x.done)?.label:'';
    const autoPending=data.config.videoAuto&&!consumed&&!r;
    const left=r?.video&&r.plan?.clip?Math.max(0,r.plan.clip.until-r.video.currentTime):null;
    return {...data,manual:manualView===id,held:hold,materials,claimed:!!claimed,reader:reading,reuseScope:s.course||'',videoRunning:!!r,section,nextSection,left,autoPending,view:id,site:s.site,platform:s.platform,smart:s.smart,kind:pageKind(),qa,task,restriction:task?await restriction():'',needsAlias:!s.course,alias,rows,
      hasCourse:!!courseKey(),summary:info,done,learn:s.learn,assignment:!!task&&!qa,clip:s.learn?KFLearn.segment()?.label??null:null,
      entryTitle:entry?.label,knownRow,blocked:!!task||blockedFrame||protectedPage(),hasVideo:!blockedFrame&&(!!v||hasRemote),showDirectory:!!entry,
      running:(!!r&&task!=='quiz')||!!reading?.running,playing:r?.playing,switching:r?.switching,note};
  }
  // Snapshot the platform preset on first visit, even before the popup opens.
  call({kind:'info',course:courseKey()}).then(data=>{if(!holdVersion)hold=!!data.held;}).catch(()=>{});
  async function holdTab(value){
    const rev=++holdVersion;
    manualView=pageId();
    if(value){
      hold=true;cancelLaunch();lastIntent++;receipt=null;
      if(reader.active)reader.stop('暂停资料阅读');
      if(active)stop('本标签页已暂停',true);
      dock?.pauseTasks();
    }
    const saved=await panel('hold',{held:value});
    if(rev===holdVersion){
      hold=saved;
      if(!hold){cancelLaunch();note='已解除暂停，可手动开始本页任务';}
      dock?.refresh();
    }
    return hold;
  }
  async function manualReceipt(m){
    if(m.expectedView!==pageId())return;
    dock?.log(m.frame?'手动填入 · 已核对内嵌题目':'手动填入 · 已核对页面','答题','ok');
    if(m.ref)await panel('verifiedFill',{ref:m.ref,frame:m.frame}).catch(()=>{});
  }
  const handle=async(m)=>{
      if(m.cmd==='setHold'||m.cmd==='stopAll'){
        if(!m.view||m.view!==pageId())return {stale:true};
        return {held:await holdTab(m.cmd==='stopAll'||m.held===true)};
      }
      if(hold&&['start','composeInquiry','childPublish','media','review','advance','commit','publish','fill','openVideos','material','stillCurrent'].includes(m.cmd))
        throw Error('本标签页已暂停');
      if(m.cmd==='owner')return !!(active?.token===m.token&&safe(active));
      if(m.cmd==='remotePulse'){
        const r=active;
        if(!r||r.token!==m.token||r.remote!==m.doc||r.switching)return false;
        if(m.verification){
          stop('内嵌播放页要求验证，请本人处理',true);
          if(r.config.notifyVerify)dock?.reveal();return false;
        }
        r.remoteQuiz=!!m.quiz;r.remoteResume=!!m.canResume;
        if(!!m.playing!==!!r.playing)dock?.log(m.playing?'内嵌视频正在播放':'内嵌视频暂停计时','视频');
        const delta=Math.max(0,m.delta||0);
        r.remoteReceived+=delta;r.pending+=delta;r.seen=Date.now();r.playing=!!m.playing;
        if(m.ended&&!r.remoteQuiz)next(r).catch(()=>{if(active===r)stop('请手动选择下一节');});
        else if(m.exit)stop('播放窗口已关闭');
        else tick(r,!r.playing&&r.pending>0);
        return true;
      }
      if(m.cmd==='childPublish'){
        if(!await qaChild||childTouched||!await KFActions.valid(m.token))return false;
        for(let i=0;i<35;i++){
          const scan=KFQA.scan();
          if(scan?.detail&&scan.scope===m.scope&&scan.questions.length===1&&KFQA.key(scan.questions[0].body)===KFQA.key(m.body)){
            if(childTouched)return false;
            childToken=m.token;childPath=location.href;
            return KFQA.publish(m);
          }
          await sleep(180);
        }
        return false;
      }
      if(m.cmd==='childDone')return childToken===m.token&&location.href===childPath&&!childTouched;
      if(m.cmd==='material'){
        const target=KFReader.links()[m.index];
        if(!target||target.innerText.trim().slice(0,90)!==m.label||m.view!==pageId())throw Error('资料链接已变化');
        return panel('material',{href:target.href});
      }
      if(m.cmd==='monitor'){
        if(!dock?.host)return null;
        if(hold)return {platform:site().platform,tag:await panel('tag'),active:false,held:true,view:pageId(),label:'本页已暂停'};
        const task=active?.quiz?'quiz':KFQA.context()?'qa':KFQuestions.kind();
        const job=task?await panel('job',{scope:KFQA.context()?.scope||''}):null;
        const qa=KFQA.context();
        if(qa&&!qa.detail){
          const idea=await panel('inquiry',{scope:qa.scope,op:'status'});
          if(idea.busy&&!idea.other)return {platform:site().platform,tag:await panel('tag'),active:true,view:pageId(),label:'课程提问 · '+idea.phase};
        }
        const label=job?.busy?job.label||job.phase||'答题中':active?(active.playing?'播放中':'已暂停')+' · '+KF.clock(active.used+active.pending):reader.active?'阅读资料中':task?KF.policy(KF.defaults,task).name+' · 待命':pageKind();
        return {platform:site().platform,tag:await panel('tag'),active:!!active||reader.active||!!job?.busy,view:pageId(),label};
      }
      if(m.cmd==='holdStatus')return hold;
      if(m.cmd==='state')return status();
      if(m.cmd==='view')return pageId();
      if(m.cmd==='paperKey'){
        const params=new URLSearchParams(location.search+'&'+(location.hash.split('?')[1]||''));
        const known=[...params].filter(([k])=>/^(exam|paper|homework|work|attempt|task|test)?_?id$/i.test(k)).sort();
        return JSON.stringify([location.origin,location.pathname,location.hash.split('?')[0],known]);
      }
      if(m.cmd==='restriction')return hold?'本标签页已暂停，请先解除暂停':restriction();
      if(m.cmd==='stillCurrent'){
        if(m.expectedView!==pageId()||await restriction()||m.expectedView!==pageId())return false;
        if(m.item.frame)return bridge('stillCurrent',{doc:m.item.frame,item:m.item});
        return KFQuestions.stillCurrent(m.item);
      }
      if(m.cmd==='media'||m.cmd==='review'||m.cmd==='advance'||m.cmd==='commit'||m.cmd==='publish'){
        if(m.expectedView!==pageId()||await restriction())return false;
        if(m.cmd==='publish')return KFQA.publish(m);
        if(m.frame)return bridge(m.cmd,{doc:m.frame,item:m});
        if(m.cmd==='media')return KFQuestions.media(m);
        if(m.cmd==='advance')return KFActions.advance(m);
        if(m.cmd==='review')return KFActions.locate(m.task)?.signature||null;
        return KFActions.commit(m);
      }
      if(m.cmd==='showPanel'){dock?.reveal(!!m.ideas);return true;}
      if(m.cmd==='start'){
        const state=await status();
        if(state.reader)return reader.start(state.reader,state.config);
        return start(m);
      }
      if(m.cmd==='stop'&&reader.active){reader.stop();return true;}
      if(m.cmd==='stop'){stop('已停止，今日时长已保留',true);return true;}
      if(m.cmd==='openVideos'){
        if(active||!smartList()||site().blocked)throw Error('请在知识学习首页选择知识点');
        const cfg=(await call({kind:'info',course:courseKey()})).config;
        const options=directory();
        const choice=options.find(x=>x.id===m.row&&(!cfg.skipDone||!x.done));
        const go=choice?.chip||KFLearn.entry(cfg.skipDone)?.el;
        if(!go)throw Error('没有待学的知识点');
        go.click();return true;
      }
      if(m.cmd==='pin')return panel('pin',{course:courseKey(),remove:!!m.remove});
      if(m.cmd==='sample'){if(active?.token===m.token)tick(active,true);return true;}
      if(m.cmd==='expiry'){
        const r=active;
        if(!r||r.token!==m.token)return {allow:false};
        const present=r.remote?await bridge('check',{doc:r.remote,token:r.token}):visible(r.video);
        if(active!==r)return {allow:false};
        const keep=!!m.close&&await uncommitted();
        if(active!==r)return {allow:false};
        const allow=!keep&&!r.quiz&&safe(r)&&!!present&&(!r.switching||r.justEnded&&r.plan?.same(r.video))&&!editing();
        receipt=allow?{token:r.token,url:location.href,time:Date.now()}:null;
        clearRun(r,true);
        report(keep?'今日已达标，页面有待处理内容，已暂停并保留标签页':'今日目标已达，已停止播放');
        return {allow,token:r.token};
      }
      if(m.cmd==='confirmClose'){
        const keep=await uncommitted();
        const allow=!keep&&receipt?.token===m.token && receipt.url===location.href && !editing() && !protectedPage() && Date.now()-receipt.time<2500;
        receipt=null;return {allow};
      }
      if(m.cmd==='fill'){
        const notice=await restriction();if(notice)throw Error(notice);
        if(m.expectedView&&m.expectedView!==pageId())throw Error('答题页面已更改');
        if(active&&!active.quiz)throw Error('请先停止视频任务');
        if(m.frame){
          const ok=await bridge('fill',{doc:m.frame,item:{ref:m.ref,body:m.body,answer:m.answer,parts:m.parts,media:m.media,type:m.type,usable:m.usable}});
          if(!ok)throw Error('内嵌题目已变化或已有选择，请手动核对');
          if(!m.automaticFill)await manualReceipt(m);
          return true;
        }
        const filled=await KFQuestions.fill(m);
        if(filled&&!m.automaticFill)await manualReceipt(m);
        return filled;
      }
      if(m.cmd==='inquiryContext'){
        const scan=KFQA.scan();
        if(!scan)return null;
        return {...scan,view:pageId(),claimed:await qaChild};
      }
      if(m.cmd==='composeInquiry'){
        if(pageId()!==m.expectedView||document.hidden||await qaChild||await restriction())return 'blocked';
        return KFQA.compose(m);
      }
      if(m.cmd==='discussion')return KFQA.scan();
      if(m.cmd==='questions'){
        if(hold&&m.auto)return [];
        if(active&&!active.quiz)throw Error('请先停止视频任务');
        if(await restriction())return [];
        const local=KFQuestions.read(m.auto);
        if(local.length||!document.querySelector('iframe'))return local;
        const remote=await bridge('read',{auto:!!m.auto});
        return remote;
      }
    };
  dock=KFPanel.create({status,handle,panel,site,autoVideo,cancelLaunch});
  chrome.runtime.onMessage.addListener((m,sender,reply)=>{
    if(sender.id!==chrome.runtime.id)return;
    handle(m).then(data=>reply(data),e=>reply({error:e.message}));return true;
  });
})();
