/* 按知识点顺序选择待学资源。只通过网页显示的目录和播放器切换。 */
(() => {
  const wait=n=>new Promise(ok=>setTimeout(ok,n));
  const error=m=>{throw Error(m);};
  function newPlan(checkLocal,resume=true){
    const visited=new Set(),scanned=new Set(),clipsPlayed=new Set();
    let point=null,clip=null,selection=null,source='',signature='',count=0,resource=null;
    const resourceKey=(p,c)=>JSON.stringify([p.id,c.id]);
    function retire(p,c){
      if(c)clipsPlayed.add(resourceKey(p,c));
      else visited.add(p.id);
    }
    const snapshot=()=>KFLearn.snapshot();
    async function choose(allowed,video,skip,advance,report){
      const guard=()=>{if(!allowed())error('已退出当前学习任务');};
      const delay=async ms=>{await wait(ms);guard();};
      guard();
      if(advance&&point){
        retire(point,resource);
        await delay(650);
      }
      const start=Date.now();
      // A route or selection can change before the player and its time range do.
      async function switchTo(s,target,card){
        const prev=video(),prior=prev?.currentSrc;
        if(prev&&!prev.paused)prev.pause();
        report(card?'切换视频 · '+card.label:'进入 '+target.label);
        (card?.row||target.chip).click();
        let stamp='';
        for(let i=0;i<40;i++){
          await delay(200);
          const nw=snapshot(),v=video();
          if(v&&!v.paused)v.pause();
          const match=nw.current?.id===target.id&&(!card||nw.clips.some(c=>c.current&&c.id===card.id));
          const changed=v!==prev||v?.currentSrc!==prior||nw.clip?.label!==s.clip?.label;
          if(!match||!changed||!nw.clip||!v||v.readyState<1){stamp='';continue;}
          const key=JSON.stringify([nw.clip.label,v.currentSrc,KF.identify(location.href).pointId]);
          if(key===stamp)return;
          stamp=key;
        }
        error(card?'未能确认待学视频的讲解区间，已停止':'页面未确认切换到对应知识点，已停止');
      }
      for(let step=0;step<90 && Date.now()-start<44000;step++){
        guard();
        const s=snapshot();
        let current=s.current;
        if(new Set(s.rows.map(row=>row.id)).size!==s.rows.length)error('目录有同名知识点且缺少编号，已暂停，请手动核对');
        if(!s.rows.length&&!s.modules.length){
          if(Date.now()-start>9000)error('请展开左侧知识模块后重新开始');
          await delay(350);continue;
        }
        if(current){
          scanned.add(current.group);
          if(current.done&&skip)visited.add(current.id);
        }
        const open=p=>!visited.has(p.id)&&(!skip||!p.done);
        const target=current&&open(current)?current:s.rows.find(open);
        if(!target){
          const module=s.modules.find(h=>!scanned.has(h.label)&&!s.rows.some(p=>p.group===h.label));
          if(!module){
            if(!s.rows.length)error('未识别到必学条目，请展开左侧知识模块');
            error('没有更多可确认的待学视频');
          }
          scanned.add(module.label);
          report('检查 '+module.label);
          module.n.click();
          await delay(420);
          continue;
        }
        if(!current||target.id!==current.id){
          await switchTo(s,target);
          continue;
        }
        if(skip&&current.done){visited.add(current.id);continue;}
        const multiple=s.clips.length>1;
        const existing=s.clips.find(c=>c.current);
        const pending=c=>(!skip||!c.done)&&!clipsPlayed.has(resourceKey(current,c));
        const fresh=s.clips.find(pending);
        if(s.clips.length&&!fresh){visited.add(current.id);continue;}
        if(multiple&&(!existing||s.clips.filter(c=>c.current).length!==1||new Set(s.clips.map(c=>c.id)).size!==s.clips.length))
          error('无法区分本知识点的视频，请手动选择必学视频');
        if(existing&&!pending(existing)&&fresh){await switchTo(s,current,fresh);continue;}
        const v=video();
        if(!s.clip||!v||v.readyState<1){
          if(Date.now()-start>13000)error('未识别到讲解片段，请先选择一条视频资源');
          await delay(300);continue;
        }
        if(Number.isFinite(v.duration)&&s.clip.until>v.duration+1)error('片段超出视频长度，已停止');
        const topic=KF.identify(location.href).pointId;
        const sig=JSON.stringify([topic,current.id,s.clip.from,s.clip.until,Math.round(v.duration),existing?.id||'']);
        const saved=skip&&checkLocal?await checkLocal(sig):null;
        if(saved?.seen){
          guard();
          if(!v.paused)v.pause();
          retire(current,multiple?existing:null);
          report(current.label+' · 本机已完整播放，跳过此片段');
          continue;
        }
        guard();
        if(topic!==KF.identify(location.href).pointId||!v.isConnected)error('知识点已切换，停止上一节');
        signature=sig;resource=multiple?existing:null;
        point=current;clip=s.clip;source=v.currentSrc;selection=KF.identify(location.href).pointId;
        const canResume=resume&&saved?.head>clip.from+.75&&saved.head<clip.until-.2;
        const position=canResume?Math.max(clip.from,saved.head-.2):clip.from;
        if(v.currentTime<position-.2||v.currentTime>=clip.until-.2){
          if(canResume)report('已读取本机断点 · 从 '+KF.clock(position*1000)+' 继续');
          v.pause();
          v.currentTime=position;
          for(let i=0;i<32&&v.seeking;i++)await delay(150);
          if(v.seeking||Math.abs(v.currentTime-position)>1.3)error('无法定位到片段起点，请手动选择该片段');
        }
        guard();
        if(!KFLearn.sameSegment(clip))error('讲解区间发生变化，已暂停');
        report(point.label+' · '+clip.label);
        return v;
      }
      error('目录或资源加载超时，已停止');
    }
    return {choose,get clip(){return clip;},get point(){return point;},get signature(){return signature;},
      get count(){return count;},mark(){count++;},
      same(v){return !!clip&&KFLearn.sameSegment(clip)&&KF.identify(location.href).pointId===selection&&(!source||!v?.currentSrc||v.currentSrc===source)&&
        (!resource||resource.row.isConnected&&KFLearn.activeResource(resource.row));}};
  }
  globalThis.KFStudy={newPlan};
})();
