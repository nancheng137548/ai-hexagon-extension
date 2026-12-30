/* 题目、草稿和当前任务只在对应页面显示。关闭或切换页面会撤销本次启动。 */
(() => {
  const html='<div data-part="任务" hidden><div id="taskHead"><small id="taskSite"></small><strong id="taskName"></strong><div id="taskMode"></div></div>'+
    KFAskPanel.html+'<div id="replyBody"><div class="stats" id="taskStats"></div><div id="taskInfo"></div>'+
    '<div class="row" id="taskDetails"><button class="link" id="manage">题目管理</button><button class="link" id="drafts">本课草稿</button><button class="link" id="rescan">重新识别</button></div>'+
    '<div id="queue" hidden></div><p id="taskStatus" role="status"></p><button id="ask" class="action">开始答题</button>'+
    '<p id="taskHint"></p><div id="answers"></div></div></div>';
  function create({el,add,guard,handle,panel,refresh,log}){
    let token='',state,policy,job,questions=[],drafts=[],available=[],connected=false,qa=null;
    let pending=false,halted=false,autoDone=false,previous='',stableAt=0,problem='',list='',key='',queueKey='',scanKey='';
    const seen=new Set();
    let fresh=[],retry=[];
    const solved=q=>q.usable===true&&q.filled!==false;
    const manualQueue=()=>fresh.length?fresh:retry;
    const canBackground=s=>s.task==='work'||s.task==='exam';
    const identity=q=>JSON.stringify([q.body,q.media||'',q.frame||'',q.multi||false,q.strictMulti||false,q.blanks||0,q.ordinal||0,q.position||0]);
    let retakeStarted=false;
    // An unlabeled prefilled page can also be an ordinary resumed attempt.
    // Reuse the start button to confirm the first batch in this view.
    const confirmRetake=()=>!retakeStarted&&available.slice(0,policy.limit).some(q=>q.retake==='confirm');
    const apiName=slot=>slot==='api'?'通用 API':KF.names[slot.slice(4)]+' API';
    const options=()=>panel('options',{task:state.task,view:state.view});
    const ideas=KFAskPanel.create({el,add,guard,handle,panel,refresh,log,options,repaint:paint});
    function reset(){
      ideas.reset();
      token='';state=null;job=null;questions=[];drafts=[];available=[];qa=null;connected=false;scanKey='';
      fresh=[];retry=[];seen.clear();retakeStarted=false;pending=false;halted=false;autoDone=false;previous='';stableAt=0;problem='';list='';key='';queueKey='';
      for(const name of ['queue','answers','taskStats'])el(name).replaceChildren();
      el('msg').textContent='';el('queue').hidden=true;
    }
    function copy(line,body){
      add(line,'button','复制','link').onclick=guard(async e=>{
        await navigator.clipboard.writeText(body);e.target.textContent='已复制';
      });
    }
    function drawQueue(){
      const wrap=el('queue');wrap.hidden=!list;
      el('manage').textContent=list==='questions'?'收起题目':'题目管理';
      el('drafts').textContent=list==='drafts'?'收起草稿':'本课草稿';
      const rows=list==='questions'?questions:drafts;
      const signature=JSON.stringify([list,rows,available.map(q=>q.body)]);
      if(!list||queueKey===signature)return;
      queueKey=signature;wrap.replaceChildren();
      if(!rows.length)add(wrap,'p',list==='questions'?'等待识别页面题目。':'本次会话中还没有该课的草稿。');
      const candidates=new Set(available.map(q=>q.body));
      rows.forEach((q,i)=>{
        const line=add(wrap,'details','','entry');
        const tag=list==='questions'?(candidates.has(q.body)?'待处理':qa?'已有草稿':'已请求'):'草稿';
        add(line,'summary',(i+1)+' · '+tag+'  '+q.body.split('\n')[0].slice(0,38));
        add(line,'p',q.body);
        const answer=q.answer||drafts.find(x=>KFQA.key(x.body)===KFQA.key(q.body))?.answer;
        if(answer){add(line,'p',answer);copy(line,answer);}
      });
    }
    function paint(){paintReplies();ideas.paint();}
    function paintReplies(){
      if(!state)return;
      const p=policy,c=state.config,results=job?.results||[];
      const waiting=job?.busy?Math.max(0,Math.ceil((job.waitUntil-Date.now())/1000)):0;
      const working=pending||job?.busy;
      const confirm=confirmRetake(),retake=available.some(q=>q.retake);
      const auto=!state.manual&&p.auto&&!halted&&!confirm;
      el('badge').textContent=working?'处理中':halted?'已暂停':p.name;
      el('taskSite').textContent=state.site;
      el('taskName').textContent=p.name+(qa?.detail?' · 单题':'');
      el('taskMode').textContent=(confirm?'已有答案 · 确认重考':state.manual?'已解除暂停 · 手动开始':p.auto?'弹窗后直接开始':'弹窗后确认开始')+'  ·  每批 '+p.limit+' 题';
      const stats=qa?[[questions.length,'已识别'],[qa.duplicates,'已去重'],[drafts.length,'本课草稿'],[qa.count,'我的回答']]:
        [[questions.length,retake?'本轮识别':'当前未答'],[available.length,'待处理'],[results.filter(solved).length,'已解答'],[results.filter(q=>q.filled).length,'已填入']];
      const wrap=el('taskStats');wrap.replaceChildren();
      for(const [num,name] of stats){const item=add(wrap,'span','');add(item,'b',String(num));item.append(name);}
      const gap=p.min===p.max?p.min:p.min+'–'+p.max;
      const fill=[p.fill?'选择题':'',p.textFill?'主观题':''].filter(Boolean).join('和');
      el('taskInfo').textContent=(qa?apiName(c.apiSlot):({bankFirst:'题库优先',bankOnly:'只查题库',aiFirst:'AI 优先'})[c.sourceMode]||apiName(c.apiSlot))+' · 间隔 '+gap+' 秒 · '+(qa?'跳过已有草稿':fill?'自动填入'+fill:'手动核对填入');
      el('drafts').hidden=!qa;
      drawQueue();
      const retryOnly=!qa&&!fresh.length&&!!retry.length;
      const count=Math.min(manualQueue().length,p.limit);
      el('taskStatus').textContent=problem||job?.error||(job?.submitted?'网站已确认提交':job?.results?.some(q=>q.published)&&!working?'本批已确认发布 '+job.results.filter(q=>q.published).length+' 条回答':working?
        '本轮 '+results.length+' / '+(job?.total||count)+(waiting?' · '+job.phase+' '+waiting+' 秒':' · 正在处理'):
        !connected?'尚未连接所选 API 或题库':halted?'已暂停，可手动继续':
        retryOnly?retry.length+' 题未成功，可手动重试。未自动重复调用。':
        !questions.length?(job?.paged?'本题已处理 · 分页试卷请自行核对交卷':results.length?'本轮已完成 '+results.length+' 题':'等待页面加载可处理的题目'):
        !count?(qa?'当前已有草稿，可在题目管理中查看':'当前题目已处理'):
        confirm?'开始后重新答题。已开启的自动填入可能替换原答案。':
        '待处理 '+available.length+' 题 · '+(auto&&!(qa&&autoDone)?'等待题目稳定':'本轮将处理 '+count+' 题'));
      el('ask').textContent=working?'停止后续请求':!connected?'连接自己的 API':qa?'生成问答草稿':confirm?'按重考开始':retryOnly?'重试未成功题目':p.auto?'开始答题':'确认开始答题';
      el('ask').classList.toggle('stop',!!working);
      el('ask').disabled=!!(!working&&(ideas.running()||connected&&!count||qa?.dialogOpen));
      if(p.submit&&(job?.paged||questions.some(q=>q.paged))){
        el('taskHint').textContent='分页试卷仅核对当前题，请自行检查并交卷。';
      }else if(p.submit){
        el('taskHint').textContent=(qa?'自动发布已开启':state.task==='quiz'?'随堂题自动提交已开启':'自动提交已开启')+' · '+c.submitDelay+' 秒倒计时内可停止。';
        if(qa&&!working&&connected)el('ask').textContent='生成并发布回答';
      }else if(retryOnly)el('taskHint').textContent='重试会重新查询，可能计费。已有可用答案时也可单独重试填入。';
      else el('taskHint').textContent=qa?'只生成草稿，核对后自行发布。':state.task==='exam'?'仅限明确允许 AI 的考试，未见限制提示不代表获准。':'仅发送题干和选项给所选 API，不自动交卷。';
      el('answers').hidden=!!state.restriction;
      el('taskDetails').hidden=!!state.restriction;
      if(state.restriction){
        el('taskStatus').textContent=state.restriction;el('taskHint').textContent='';
        el('ask').disabled=true;el('ask').textContent='答题已暂停';el('queue').hidden=true;return;
      }
      const signature=JSON.stringify([working,results]);
      if(key===signature)return;
      key=signature;el('answers').replaceChildren();
      for(const q of results){
        const line=add(el('answers'),'div','','entry');
        add(line,'div',q.body.split('\n')[0]);add(line,'b',q.answer,'answerText');
        if(q.source)add(line,'small',q.source+' ');
        if(q.published)add(line,'span','发布已确认 ');
        if(!q.usable){add(line,'small',q.reason||'没有明确答案，请核对题型与选项。');continue;}
        copy(line,q.answer);
        if(q.filled)add(line,'span','已填入，请核对');
        if(q.filled===false)add(line,'span','未确认填入，请手动核对');
        if(!working&&!q.filled&&q.ref&&q.fillable!==false){
          const id=state.view;
          add(line,'button',q.filled===false?'重试填入':'填入本题','link').onclick=guard(async e=>{
            e.target.disabled=true;
            try{
              if(await handle({cmd:'fill',...q,expectedView:id})!==true)throw Error('未确认填入，请检查本题或重新识别');
              e.target.textContent='已填入';await refresh();
            }catch(err){e.target.disabled=false;throw err;}
          });
        }
      }
    }
    async function start(automatic){
      if(!state||pending||job?.busy||ideas.running()||qa?.dialogOpen||!available.length)return;
      if(confirmRetake()){
        if(automatic)return;
        retakeStarted=true;
      }
      const owner=token,take=(automatic?fresh:manualQueue()).slice(0,policy.limit);
      if(!take.length)return;
      pending=true;problem='';if(qa)autoDone=true;
      for(const q of take)seen.add(identity(q));
      paint();
      try{
        await panel('ask',{task:state.task,scope:qa?.scope||'',questions:take,managed:true,automatic,view:state.view});
      }catch(e){if(token===owner){problem=e.message;halted=true;log('任务未启动，请查看页面提示',policy.name,'warn');}}
      finally{if(token===owner){pending=false;refresh();}}
    }
    function stop(){
      halted=true;previous='';problem='';
      if(ideas.running())return ideas.stop();
      if(pending||job?.busy)return panel('cancel').then(()=>refresh());
    }
    el('ask').onclick=guard(async()=>{
      if(pending||job?.busy)return stop();
      if(!connected)return options();
      if(problem||job?.error){problem='';await refresh();}
      return start(false);
    });
    el('rescan').onclick=guard(async()=>{previous='';problem='';scanKey='';await refresh();});
    for(const [button,view] of [['manage','questions'],['drafts','drafts']]){
      el(button).onclick=()=>{list=list===view?'':view;drawQueue();};
    }
    async function sync(s,enabled){
      const id=s.view+'|'+s.task;
      if(id!==token){reset();token=id;}
      if(s.manual&&!state?.manual){previous='';halted=false;ideas.freeze();}
      state=s;policy=KF.policy(s.config,s.task);
      if(s.restriction){
        if(!halted){log('检测到页面限制 · 暂停答题',policy.name,'warn');await stop();}
        questions=[];available=[];fresh=[];retry=[];job=null;paint();return;
      }
      const scope=s.qa?.scope||'';
      const [data,saved,r,ready]=await Promise.all([
        handle(s.qa?{cmd:'discussion'}:{cmd:'questions',auto:true}),
        scope?panel('library',{scope}):[],panel('job',{scope,view:s.view}),panel('ready',{task:s.task})
      ]);
      if(id!==token||s.view!==await handle({cmd:'view'}))return;
      if(s.qa&&(!data||data.scope!==scope||data.qid!==s.qa.qid))return;
      qa=s.qa?data:null;job=r;drafts=saved;connected=ready;
      questions=qa?qa.questions:data;
      if(job?.error)halted=true;
      const cached=new Set(drafts.map(q=>KFQA.key(q.body)));
      // Only a usable result counts. Failed attempts stay available to the user
      // but never trigger another paid request in the polling loop.
      const returned=new Map((job?.results||[]).map(q=>[identity(q),q]));
      available=questions.filter(q=>qa?!cached.has(KFQA.key(q.body)):!solved(returned.get(identity(q))||{}));
      fresh=qa?available:available.filter(q=>!seen.has(identity(q))&&!returned.has(identity(q)));
      retry=qa?[]:available.filter(q=>seen.has(identity(q))||returned.has(identity(q)));
      available=[...fresh,...retry];
      const scanned=JSON.stringify([connected,questions.length,qa?.duplicates,available.length]);
      if(scanKey!==scanned&&!pending&&!job?.busy&&(questions.length||scanKey)){
        scanKey=scanned;
        log('识别 '+questions.length+' 题'+(qa?' · 去重 '+qa.duplicates+' 题':'')+' · 待处理 '+available.length+' 题'+(!connected?' · 未连接 API':''),policy.name);
      }
      const handling=await ideas.sync(s,qa,ready,!!(pending||job?.busy),()=>!s.manual&&enabled());
      if(id!==token)return;
      paint();
      if(handling||qa?.dialogOpen||document.prerendering){previous='';return;}
      if(s.manual||job?.submitted||s.claimed||!enabled()||!connected||pending||job?.busy||halted||s.running||(document.hidden&&!canBackground(s))||!policy.auto||confirmRetake()||
          (qa&&autoDone)||!fresh.length){previous='';return;}
      const signature=JSON.stringify(fresh.slice(0,policy.limit).map(q=>[q.body,q.ref,q.frame]));
      if(previous!==signature){previous=signature;stableAt=Date.now();return;}
      if(Date.now()-stableAt<550)return;
      previous='';
      start(true).catch(e=>{problem=e.message;});
    }
    function plan(){
      if(!state)return ['正在识别页面','读取任务设置'];
      const ideaPlan=ideas.plan();if(ideaPlan)return ideaPlan;
      if(state.task==='quiz'&&state.config.videoQuiz==='pause'&&!pending&&!job?.busy)return ['随堂弹题 · 视频计时暂停','请自行作答，弹窗关闭后继续'];
      if(state.claimed)return ['正在核对问答详情','本页由来源标签页管理'];
      if(state.restriction)return ['检测到页面限制','已暂停，请按页面规定作答'];
      if(problem||job?.error||halted)return [problem||job?.error||'已暂停','等待手动处理，不再自动请求'];
      if(job?.busy){
        const current='第 '+job.step+' / '+job.size+' 题';
        const seconds=Math.ceil((job.waitUntil-Date.now())/1000);
        if(seconds>0&&job.phase!=='等待下一题')return [job.phase,seconds+' 秒后执行，可点击停止'];
        if(seconds>0)return ['按设定间隔等待',seconds+' 秒后处理'+current];
        const next=job.step<job.size?'核对第 '+(job.step+1)+' 题':'结束本批，等待核对';
        return [current+' · '+job.phase,qa?'保存草稿，再'+next:next];
      }
      if(pending)return ['正在启动任务','核对题目与 API 连接'];
      if(!connected)return ['已识别 '+questions.length+' 题','连接自己的 API 后再开始'];
      if(job?.submitted)return ['网站已确认提交','任务结束'];
      if(confirmRetake())return ['已有答案 · 待确认重考','按重考开始后重新答题'];
      if(!available.length){
        if(!qa&&job?.results.some(q=>q.usable&&q.filled==null&&q.fillable!==false))return ['已解答，等待核对填入','点击“填入本题”，或手动选择'];
        if(!qa&&job?.results.some(q=>!solved(q)))return ['仍有结果待核对','重新识别当前题，检查页面已有选择'];
        if(job||questions.length)return ['本批已处理完毕',qa?'查看本课草稿或加载更多问题':'等待下一题或自行核对'];
        return ['正在识别题目','等待可作答内容'];
      }
      if(!fresh.length&&retry.length)return [retry.length+' 题需核对','可重试未成功题目，或手动核对后继续'];
      const canStart=!state.manual&&policy.auto&&(!qa||!autoDone);
      return ['待处理 '+available.length+' 题',canStart?'页面稳定后自动开始':'等待你确认本批任务'];
    }
    function freeze(){halted=true;previous='';ideas.freeze();}
    return {reset,paint,sync,options,stop,plan,freeze,showIdeas:ideas.show,
      busy:()=>!!(pending||job?.busy||ideas.running()),records:()=>job?.results||[]};
  }
  globalThis.KFTasks={html,create};
})();
