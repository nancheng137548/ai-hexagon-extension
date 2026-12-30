/* 提问与回答共享同一个标签页运行锁，但不共用草稿、额度或发布状态。 */
const inquiries=new Map();
const inquiryKey=async scope=>'inquiry.'+await keyFor(scope);
const todayLedger=async key=>{
  const old=await read(local,key),day=KF.day();
  return old?.day===day?old:{day,attempts:0,accepted:0,auto:false};
};
const similarQuestion=(a,b)=>{
  const compact=s=>textKey(s).replace(/[，,、。！!?？“”‘’·：:]/g,'').toLowerCase();
  const left=compact(a),right=compact(b);
  if(left===right)return true;
  if(Math.min(left.length,right.length)<10)return false;
  const pairs=s=>new Set(Array.from(s.slice(1),(_,i)=>s.slice(i,i+2)));
  const x=pairs(left),y=pairs(right);
  return 2*[...x].filter(k=>y.has(k)).length/(x.size+y.size)>.86;
};
async function inquiry(msg,sender){
  const id=sender.tab.id,scope=msg.scope,intent=['start','fill'].includes(msg.op)?jobIntent(id):null;
  if(new URL(sender.url).hostname!=='qah5.zhihuishu.com'||!scope||scope.length>200)throw Error('请在智慧树课程问答首页使用');
  if(msg.op==='stop'){
    if(!jobs.has(id)||jobs.get(id).asking)cancelAI(id);
    return true;
  }
  const key=await inquiryKey(scope);
  const context=await page(id,sender.documentId,{cmd:'inquiryContext'});
  if(context?.view!==msg.view||context.scope!==scope||context.detail)throw Error('问答页面已变化');
  const items=()=>read(ses,key).then(rows=>rows||[]);
  if(msg.op==='status'){
    const daily=await todayLedger(key);
    const live=inquiries.get(key);
    const drafts=await items();
    return {daily,drafts,busy:!!live,other:!!live&&live.id!==id,phase:live?.phase||'',until:live?.until||0};
  }
  if(inquiries.has(key)||jobs.has(id))throw Error('本课提问或本页任务正在运行');
  const cfg=await tabConfig(id,'zhs'),api=await KFVault.get(cfg.apiSlot);
  if(msg.op!=='start'&&msg.op!=='fill')throw Error('提问操作无效');
  if(msg.op==='start'&&!api?.key)throw Error('请先连接提问所用的 AI');
  if(msg.automatic&&!cfg.askAuto)throw Error('自动提问已关闭');
  if(!context.course||context.dialogOpen||context.claimed)throw Error('请确认课程名并关闭未处理的弹窗');
  if(jobs.has(id)||inquiries.has(key))throw Error('已有提问或回答任务');
  if(await isHeld(id)||intentions.get(id)!==intent)throw Error('提问已取消');
  const job=new AbortController();
  Object.assign(job,{platform:'zhs',label:'课程提问',asking:true,action:crypto.randomUUID()});
  const live={id,phase:'核对课程',until:0};
  inquiries.set(key,live);jobs.set(id,job);
  const event=(message,level)=>audit(id,'zhs','课程提问',message,level);
  const running=()=>!job.signal.aborted&&jobs.get(id)===job;
  function assertLive(){if(!running())throw Error('已停止提问');}
  async function check(){
    assertLive();
    const now=await page(id,sender.documentId,{cmd:'inquiryContext'}).catch(()=>null);
    if(!now||now.view!==msg.view||now.scope!==scope||now.course!==context.course||now.detail||now.dialogOpen||now.claimed)
      throw Error('页面或输入状态已改变，提问已停止');
    const current=await tabConfig(id,'zhs');
    if(msg.automatic&&!current.askAuto||current.apiSlot!==cfg.apiSlot||cfg.askPublish&&!current.askPublish)
      throw Error('设置已修改，提问已停止');
    assertLive();return now;
  }
  async function waitFor(phase,seconds){
    live.phase=phase;live.until=Date.now()+seconds*1000;
    while(live.until>Date.now()){
      await new Promise(ok=>setTimeout(ok,Math.min(450,live.until-Date.now())));
      await check();
    }
    live.until=0;
  }
  const act=(body,action)=>page(id,sender.documentId,{cmd:'composeInquiry',token:job.action,course:context.course,scope,expectedView:msg.view,body,action});
  try{
    const drafts=await items();
    if(msg.op==='fill'){
      const entry=drafts.find(d=>d.id===msg.entry&&d.status==='draft'&&d.course===context.course);
      if(!entry)throw Error('未找到这门课程的提问草稿');
      await check();
      if(await act(entry.body,'fill')!=='filled')throw Error('未能确认提问输入框，草稿仍可复制');
      event('提问已填入网页，等待本人核对');return '已填入网页，请自行核对发布';
    }
    const daily=await todayLedger(key);
    if(msg.automatic&&daily.auto)return '本课今天已执行过自动提问';
    const limit=cfg.askPublish?Math.min(cfg.askBatch,cfg.askDaily-daily.attempts):cfg.askBatch;
    if(limit<1)throw Error('本课今天已达提问发布上限');
    const first=await check();
    if(msg.automatic){daily.auto=true;await write(local,key,daily);}
    const topic=String(msg.topic||'').trim().slice(0,160);
    const input={type:'inquiry',count:limit,body:JSON.stringify({course:context.course,topic:topic||'围绕课程的具体知识点提问'})};
    live.phase='正在拟定 '+limit+' 个问题';
    event((msg.automatic?'自动':'手动')+'生成提问 · 本批 '+limit+' 个');
    const raw=await requestAnswer(api,input,job,false,cfg);
    const fresh=await check();
    const selected=[],known=[...first.questions,...fresh.questions,...drafts].map(x=>x.body);
    for(const body of raw.questions||[]){
      if(known.some(x=>similarQuestion(body,x)))continue;
      const hash=await keyFor(JSON.stringify(['ask',scope,textKey(body)]));
      if(await read(local,'sent.'+hash))continue;
      selected.push({id:crypto.randomUUID(),course:context.course,body,hash,status:'draft',at:Date.now()});
      known.push(body);
      if(selected.length===limit)break;
    }
    assertLive();
    if(!selected.length)throw Error('没有符合格式且不重复的问题，请换个知识点');
    const next=[...selected,...drafts].slice(0,100);
    await write(ses,key,next);
    event('保留 '+selected.length+' 条新提问草稿','ok');
    if(!cfg.askPublish)return '已生成 '+selected.length+' 条提问草稿';
    let accepted=0;
    for(const item of selected){
      if(accepted&&cfg.askInterval)await waitFor('等待下一条提问',cfg.askInterval);
      await waitFor('准备公开发布第 '+(accepted+1)+' 条提问',cfg.submitDelay);
      const latest=await check();
      if(!latest.canAsk||latest.questions.some(x=>similarQuestion(x.body,item.body)))throw Error('未找到唯一提问入口或本题已出现，保留草稿');
      if(KF.day()!==daily.day||daily.attempts>=cfg.askDaily)throw Error('到达当日上限或日期已改变，已停止');
      const marker='sent.'+item.hash;
      if(await read(local,marker))throw Error('已有发布记录，请核对网站');
      assertLive();
      daily.attempts++;item.status='unknown';
      await local.set({[marker]:{at:Date.now(),sent:false},[key]:daily});
      await write(ses,key,next);
      live.phase='等待网站确认提问';
      let result='unknown';
      try{if(running())result=await act(item.body,'post');else result='blocked';}catch{}
      if(result==='accepted'){
        item.status='accepted';daily.accepted++;accepted++;
        await local.set({[marker]:{at:Date.now(),sent:true},[key]:daily});
        event('第 '+accepted+' 条提问已收到网站确认，等待审核','ok');
      }else if(['missing','covered','noField','blocked','duplicate'].includes(result)){
        daily.attempts--;item.status='draft';
        await local.remove(marker);await write(local,key,daily);
      }
      await write(ses,key,next);
      if(result!=='accepted')throw Error(item.status==='unknown'?'网站未确认提问，请核对，不会重发':'提问框状态变化，未发布，草稿已保留');
    }
    return '网站已确认 '+accepted+' 条，计分以审核结果为准';
  }catch(e){
    event('提问停止 · '+(job.signal.aborted?'用户中止':'请查看提问面板'),'warn');
    throw e;
  }finally{
    if(inquiries.get(key)===live)inquiries.delete(key);
    if(jobs.get(id)===job)jobs.delete(id);
    if(job.aiCalls)await queued(async()=>{
      const usage=await read(ses,'usage.zhs')||{requests:0,tokens:0,unknown:0,hits:0,cache:0,queries:0};
      usage.requests+=job.aiCalls;usage.tokens+=job.tokens||0;usage.unknown+=job.unknown||0;
      await write(ses,'usage.zhs',usage);
    });
  }
}
