(() => {
  if(window===top)return;
  let run=null;
  const bridge=async args=>(await chrome.runtime.sendMessage({kind:'bridge',...args}))?.data;
  const getVideo=()=>KF.identify(location.href).blocked||KFView.verification()?null:[...document.querySelectorAll('video')]
    .filter(v=>KFView.visible(v)&&v.clientWidth>=160&&v.clientHeight>=85&&!v.error)
    .sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight)[0];
  function measure(r,now){
    const v=r.v;
    if(r.play && !v.seeking){
      const dt=now-r.last,delta=(v.currentTime-r.pos)*1000/r.rate;
      if(delta>0&&delta<=dt+1000)r.delta+=Math.min(dt+Math.min(240,r.carry),delta);
      r.carry=delta>=0?Math.max(0,Math.min(240,r.carry+dt-delta)):0;
    }
    r.pos=v.currentTime;r.last=now;r.rate=v.playbackRate||1;
    r.play=!v.paused&&!v.ended&&!v.seeking&&v.readyState>=3;
  }
  function sample(force=false,exit=false){
    if(!run)return;
    const r=run,v=r.v,now=performance.now(),prior=r.play;
    measure(r,now);
    if(!force&&now-r.sent<900)return;
    r.sent=now;
    const delta=r.delta;r.total+=delta;r.delta=0;
    const quiz=!!KFQuestions.quiz(),verification=!!KFView.verification();
    if(quiz&&!r.quiz)r.canResume=prior||(!v.paused&&!v.ended)||now-(r.pausedAt??-Infinity)<450;
    if(prior&&v.paused)r.pausedAt=now;
    r.quiz=quiz;
    if((quiz||verification)&&!v.paused)v.pause();
    bridge({op:'meter',token:r.token,delta,quiz,canResume:r.canResume,verification,playing:r.play,ended:v.ended,exit:exit||!v.isConnected||!!v.error})
      .then(ok=>{if(!ok&&run===r)stop();}).catch(()=>{if(run===r)stop();});
  }
  function stop(){
    const r=run;if(!r)return;
    run=null;r.ctrl.abort();clearInterval(r.interval);
    try{r.v.pause();r.v.muted=r.muted;r.v.playbackRate=r.rate0;}catch{}
  }
  function start(v,m){
    if(run||!v||v.ended)return false;
    const r=run={v,token:m.token,ctrl:new AbortController(),muted:v.muted,rate0:v.playbackRate,
      last:performance.now(),pos:v.currentTime,play:false,delta:0,total:0,sent:0,carry:0,rate:v.playbackRate};
    for(const event of ['playing','timeupdate','pause','ended','seeking','seeked','waiting','ratechange','error']){
      v.addEventListener(event,()=>{sample(event!=='timeupdate');if(event==='waiting')r.play=false;},{signal:r.ctrl.signal});
    }
    r.interval=setInterval(()=>sample(),700);
    try{if(m.config.muted)v.muted=true;v.playbackRate=m.config.speed;}catch{}
    if(v.paused)v.play()?.catch(()=>{});
    sample(true);return true;
  }
  chrome.runtime.onMessage.addListener((m,s,reply)=>{
    if(!m.frameOp ||s.id!==chrome.runtime.id)return;
    try{
      if(m.frameOp==='draft'){reply(KFView.hasDraft()||!!KFView.verification());return;}
      if(!['stop','check','sample','resume','hold'].includes(m.frameOp)&&!KFView.frameActive()){
        reply(false);return;
      }
      if(m.frameOp==='playbackBlocked'){
        const kind=KFQuestions.kind();
        reply(KF.identify(location.href).blocked||kind==='work'||kind==='exam'||!!KFView.verification());
      }
      else if(m.frameOp==='reader')reply(innerWidth&&innerHeight?KFReader.info():null);
      else if(m.frameOp==='readerStep'){KFReader.step(m.reader).then(reply,()=>reply(false));return true;}
      else if(m.frameOp==='look'){const v=getVideo();reply(v?{area:v.clientWidth*v.clientHeight}:null);}
      else if(m.frameOp==='restriction')reply(innerWidth&&innerHeight?KFQuestions.restriction():'');
      else if(m.frameOp==='task')reply(innerWidth&&innerHeight&&KFQuestions.hasRows()?KFQuestions.kind():'');
      else if(m.frameOp==='read')reply(m.auto&&(!innerWidth||!innerHeight)?[]:KFQuestions.read(m.auto));
      else if(m.frameOp==='stillCurrent'){KFQuestions.stillCurrent(m.item).then(reply,()=>reply(false));return true;}
      else if(m.frameOp==='media'){KFQuestions.media(m.item).then(reply,()=>reply(false));return true;}
      else if(m.frameOp==='quiz')reply(!!KFQuestions.quiz());
      else if(m.frameOp==='review')reply(KFActions.locate(m.item.task)?.signature||null);
      else if(m.frameOp==='advance'){KFActions.advance(m.item).then(reply,()=>reply(false));return true;}
      else if(m.frameOp==='commit'){KFActions.commit(m.item).then(reply,()=>reply(false));return true;}
      else if(m.frameOp==='fill'){KFQuestions.fill(m.item).then(reply,()=>reply(false));return true;}
      else if(m.frameOp==='play')reply(start(getVideo(),m));
      else if(run?.token!==m.token)reply(false);
      else if(m.frameOp==='hold'){run.v.pause();sample(true);reply(true);}
      else if(m.frameOp==='resume'){
        if(KFQuestions.quiz()||KFQuestions.restriction()||!run.v.isConnected)return reply(false);
        run.v.play().then(()=>reply(true),()=>reply(false));return true;
      }
      else if(m.frameOp==='stop'){
        measure(run,performance.now());
        const total=run.total+run.delta;
        stop();reply({total});
      }
      else if(m.frameOp==='check')reply(run.v.isConnected&&KFView.frameActive()&&run.v===getVideo());
      else if(m.frameOp==='sample'){sample(true);reply(true);}
    }catch{reply(false);}
  });
  window.addEventListener('pagehide',()=>{sample(true,true);stop();});
  bridge({op:'hello'}).catch(()=>{});
})();
