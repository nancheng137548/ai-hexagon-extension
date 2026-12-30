/* 智慧树课程问答首页的独立提问工作区。 */
(() => {
  const html='<style>'+
    '#qaSwitch{display:flex;background:var(--fill);border-radius:9px;padding:3px;gap:4px;margin:10px 0}'+
    '#qaSwitch button{flex:1;padding:6px;color:var(--t3)}#qaSwitch .chosen{background:var(--sf);color:var(--ac);font-weight:600}'+
    '#ideaTopic{box-sizing:border-box;width:100%;max-width:100%;background:var(--sf);border:1px solid var(--ln);padding:8px 10px;color:var(--t1);font:inherit;border-radius:8px}'+
    '#ideaStatus{color:var(--ac)}#ideaCourse{color:var(--t2);overflow-wrap:anywhere}#ideaEntries small{display:block;color:var(--ok)}'+
    '#ideaBody .stats{margin:8px 0}#ideaBody .row{min-height:31px}#ideaBody button.link{padding-left:0}'+
    '.taskMode:has(#qaSwitch:not([hidden])) main{max-height:min(740px,calc(100vh - 136px))}'+
    '#ideaBody .entry{padding:10px 0}#ideaEntries button{padding-bottom:0;margin-right:8px}'+
    '</style><div id="qaSwitch" hidden><button id="showReplies" class="chosen">回答</button><button id="showIdeas">提问</button></div>'+
    '<section id="ideaBody" hidden><div class="stats" id="ideaStats"></div>'+
    '<div class="row"><b id="ideaCourse"></b><button class="link" id="showComposer">打开提问框</button></div>'+
    '<input type="text" id="ideaTopic" aria-label="提问主题" placeholder="想讨论的知识点（可选）" maxlength="160">'+
    '<p id="ideaStatus" role="status"></p><button class="action" id="createIdeas">生成提问草稿</button>'+
    '<p id="ideaHint"></p><div id="ideaEntries"></div></section>';
  function create({el,add,guard,handle,panel,refresh,repaint,options}){
    let state=null,qa=null,data=null,selected=false,ready=false,answerBusy=false,busy=false,halt=false;
    let message='',seen='',last='',signature='',since=0;
    const submit=(op,extra={})=>panel('inquiry',{op,view:state.view,scope:qa.scope,...extra});
    const visible=()=>!!(state?.task==='qa'&&qa&&!qa.detail&&!state.claimed);
    const running=()=>busy||!!(data?.busy&&!data.other);
    function reset(){
      state=qa=data=null;selected=busy=halt=false;message=seen=last=signature='';since=0;
      el('ideaTopic').value='';el('ideaEntries').replaceChildren();
      el('qaSwitch').hidden=el('ideaBody').hidden=true;el('replyBody').hidden=false;
    }
    function choose(ask){
      selected=ask;paint();repaint();
    }
    el('showReplies').onclick=()=>choose(false);
    el('showIdeas').onclick=()=>choose(true);
    el('ideaTopic').oninput=()=>{halt=true;message='';};
    el('showComposer').onclick=guard(async()=>{
      const result=await handle({cmd:'composeInquiry',action:'open',course:qa.course,scope:qa.scope,expectedView:state.view});
      if(result!=='opened')throw Error(({covered:'提问入口被遮挡，请移开浮窗或滚动到入口',missing:'没有找到唯一的提问入口',noField:'已点提问入口，未找到网站的问题输入框',blocked:'请先关闭已有弹窗，确认页面未切换'})[result]||'未能确认提问框，请使用网站的提问入口');
    });
    async function stop(){
      halt=true;
      if(running()&&qa)await submit('stop');
    }
    async function run(op,extra={}){
      if(busy||data?.busy||answerBusy||!visible())return;
      const owner=state.view;
      busy=true;message='';selected=true;paint();repaint();
      try{
        const result=await submit(op,extra);
        if(owner===state?.view)message=result;
      }catch(e){if(owner===state?.view){message=e.message;halt=true;}}
      finally{if(owner===state?.view){busy=false;refresh();}}
    }
    el('createIdeas').onclick=guard(async()=>{
      if(running()){await stop();return;}
      if(!ready)return options();
      halt=true;
      await run('start',{topic:el('ideaTopic').value.trim()});
    });
    function paint(){
      const allowed=visible();
      el('qaSwitch').hidden=!allowed;
      el('ideaBody').hidden=!allowed||!selected;
      el('replyBody').hidden=!!(allowed&&selected);
      if(!allowed||!data)return;
      const cfg=state.config,active=running(),drafts=data.drafts;
      const remaining=Math.max(0,cfg.askDaily-data.daily.attempts);
      el('showIdeas').textContent=active?'提问 · 进行中':'提问';
      el('showReplies').textContent=answerBusy?'回答 · 进行中':'回答';
      el('showReplies').classList.toggle('chosen',!selected);el('showIdeas').classList.toggle('chosen',selected);
      el('showReplies').disabled=active;el('showIdeas').disabled=answerBusy;
      if(!selected)return;
      el('badge').textContent=active?'提问中':'课程提问';
      el('taskName').textContent='课程提问';
      el('taskMode').textContent=(state.manual?'已解除暂停 · 手动开始':cfg.askAuto?'每日自动一次':'确认后开始')+' · 每批 '+cfg.askBatch+' 题';
      const stats=el('ideaStats');stats.replaceChildren();
      for(const [count,label] of [[qa.askCount,'我的提问'],[drafts.filter(x=>x.status==='draft').length,'提问草稿'],[data.daily.accepted,'今日已确认'],[remaining,'今日剩余']]){
        const col=add(stats,'span','');add(col,'b',String(count));col.append(label);
      }
      el('ideaCourse').textContent=qa.course||'等待课程名称';
      el('ideaTopic').disabled=active||data.busy;
      el('showComposer').disabled=!qa.canAsk||qa.dialogOpen||data.busy||answerBusy;
      const time=Math.max(0,Math.ceil((data.until-Date.now())/1000));
      const blocked=state.restriction||(!qa.course?'未识别课程名，暂不调用 AI':qa.dialogOpen?'请先处理网站中已有的输入框或验证':
        data.other?'另一标签页正在提问':answerBusy?'回答任务进行中':cfg.askPublish&&!remaining?'本课今日发布上限已到':cfg.askPublish&&!qa.canAsk?'未识别网站提问入口，已暂停自动发布':'');
      el('ideaStatus').textContent=active?(data.phase||'正在准备提问')+(time?' · '+time+' 秒':''):
        message||blocked||(!ready?'尚未连接本次会话的 API':data.daily.auto?'今天已执行过自动提问':'根据课程名和选填主题拟定问题');
      const button=el('createIdeas');
      button.disabled=!active&&!!blocked;
      button.classList.toggle('stop',active);
      button.textContent=active?'停止提问':!ready?'连接自己的 API':cfg.askPublish?'生成并公开发布提问':'生成提问草稿';
      el('ideaHint').textContent=cfg.askPublish?'使用你的账号发布，每条倒计时 '+cfg.submitDelay+' 秒。网站确认后仍需审核，计分以平台为准。':'默认只生成草稿。可复制或填入网站，审核通过后才可能计分。';
      const k=JSON.stringify([drafts,active,qa.dialogOpen,data.busy,answerBusy,qa.canAsk]);
      if(k===last)return;
      last=k;const wrap=el('ideaEntries');wrap.replaceChildren();
      for(const item of drafts){
        const row=add(wrap,'div','','entry');
        add(row,'small',({draft:'草稿',accepted:'网站已确认 · 计分待审核',unknown:'结果未知 · 请核对，勿重发'})[item.status]);
        add(row,'div',item.body);
        add(row,'button','复制问题','link').onclick=guard(async e=>{await navigator.clipboard.writeText(item.body);e.target.textContent='已复制';});
        if(item.status==='draft'&&!active&&!data.busy&&!answerBusy&&!qa.dialogOpen&&qa.canAsk){
          add(row,'button','填入提问框','link').onclick=guard(()=>{halt=true;return run('fill',{entry:item.id});});
        }
      }
    }
    async function sync(s,scan,connected,occupied,enabled){
      state=s;qa=scan;ready=connected;answerBusy=occupied;
      if(!visible()){selected=false;paint();return false;}
      const current=await submit('status');
      if(state?.view!==s.view)return false;
      data=current;
      if(data.busy&&!data.other)selected=true;
      if(occupied)selected=false;
      paint();
      if(data.busy||busy)return true;
      if(!s.config.askAuto||data.daily.auto||halt||s.restriction||!connected||!enabled()||document.hidden||occupied||
        !qa.course||qa.dialogOpen||!qa.canAsk||qa.askCount==='—'||s.config.askPublish&&data.daily.attempts>=s.config.askDaily)return false;
      const sig=JSON.stringify([s.view,qa.course,qa.scope,qa.askCount,qa.questions.length]);
      if(signature!==sig){signature=sig;since=Date.now();return true;}
      if(Date.now()-since<650)return true;
      if(seen===sig)return false;
      seen=sig;
      run('start',{automatic:true,topic:''}).catch(()=>{});
      return true;
    }
    function plan(){
      if(!selected||!visible()||!data)return null;
      const remain=Math.ceil((data.until-Date.now())/1000);
      if(running())return [data.phase||'正在拟定问题',remain>0?remain+' 秒后执行，可停止':state.config.askPublish?'核对问题与发布状态':'保存到本课提问草稿'];
      return ['我的提问 · '+qa.askCount+' 条',message||(!ready?'连接自己的 API':state.config.askPublish?'确认后生成并发布问题':'等待生成提问草稿')];
    }
    return {reset,sync,paint,stop,plan,running,freeze(){halt=true;signature='';},show(){if(visible()&&!answerBusy)choose(true);}};
  }
  globalThis.KFAskPanel={html,create};
})();
