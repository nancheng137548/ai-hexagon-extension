/* 仅接受已获准的答题任务；不自动重试，不读取课程网站凭据。 */
const jobs=new Map();
const intentions=new Map();
function jobIntent(id){
  if(!intentions.has(id))intentions.set(id,{});
  return intentions.get(id);
}
function changed(message='页面已切换，已停止后续请求'){
  return Object.assign(Error(message),{viewChanged:true});
}
const pendingQA=new Set();
const textKey=KF.questionKey;
const jobKey=id=>'qa.'+id;
function cancelAI(id){
  stopChat(id);
  intentions.delete(id);
  const job=jobs.get(id);
  if(job){
    jobs.delete(id);job.abort();
    audit(id,job.platform,job.label,'已取消任务 · 停止后续请求','warn');
  }
}
async function requestAnswer(settings,q,controller,discussion,config,images){
  const request=new AbortController();
  const cancel=()=>request.abort();
  const u=new URL(settings.url);
  if(u.protocol!=='https:'||u.password||u.username||u.search||u.hash) throw Error('请使用无参数的 HTTPS 接口地址');
  if(!await chrome.permissions.contains({origins:[u.origin+'/*']}))throw Error('请重新授权 API 域名');
  if(controller.signal.aborted)throw Error('已停止后续请求');
  controller.signal.addEventListener('abort',cancel,{once:true});
  const deadline=setTimeout(cancel,config.apiTimeout*1000);
  try{
    controller.aiCalls=(controller.aiCalls||0)+1;
    const res=await fetch(u.href,{method:'POST',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+settings.key},
      signal:request.signal,body:JSON.stringify({model:settings.model,stream:false,messages:[
        {role:'system',content:KFAnswers.prompt(q,discussion)},
        {role:'user',content:images?.length?[{type:'text',text:q.body},...images.map(url=>({type:'image_url',image_url:{url}}))]:q.body}
      ]})});
    if(!res.ok)throw Error('API 返回 HTTP '+res.status+'，请检查模型、密钥、额度或接口地址');
    const data=await res.json();
    const tokens=Number(data?.usage?.total_tokens);
    if(Number.isSafeInteger(tokens)&&tokens>0)controller.tokens=(controller.tokens||0)+tokens;
    else controller.unknown=(controller.unknown||0)+1;
    const raw=data?.choices?.[0]?.message?.content;
    if(typeof raw!=='string'||!raw.trim())throw Error('没有收到文本答案，请检查接口是否兼容 Chat Completions');
    if(q.type==='assistant'){
      const text=raw.replace(/<think\b[^>]*>[\s\S]*?<\/think>/ig,'').trim();
      if(!text||/<think\b/i.test(text))throw Error('未返回可显示的回复');
      return text.slice(0,12000);
    }
    return KFAnswers.parse(raw,q,discussion);
  }catch(e){
    if(request.signal.aborted)throw Error('请求已取消或超时');
    if(e instanceof TypeError|| e instanceof SyntaxError)throw Error('连接失败或返回格式不正确，请检查 API');
    throw e;
  }finally{clearTimeout(deadline);controller.signal.removeEventListener('abort',cancel);}
}
async function handleAI(msg){
  const id=msg.tab,k=jobKey(id),intent=msg.kind==='ask'?jobIntent(id):null;
  const scope=msg.scope||'';
  const cache=scope?'draft.'+await keyFor(scope):null;
  if(msg.kind==='library'&&cache)return await read(ses,cache)||[];
  if(msg.kind==='forget'&&cache){
    if([...pendingQA].some(v=>v.startsWith(cache+'|')))throw Error('请先停止本课草稿生成');
    await ses.remove(cache);return true;
  }
  if(msg.kind==='job'){
    const saved=await read(ses,k);
    if(saved && (saved.scope!==scope||saved.view!==msg.view))return null;
    if(saved?.busy&&!jobs.has(id)) {saved.busy=false;saved.error='后台已中断，未继续调用';}
    return saved||null;
  }
  if(msg.kind==='cancel'||msg.kind==='clear'){
    const asking=jobs.get(id)?.asking;
    cancelAI(id);
    if(asking)return true;
    if(msg.kind==='clear'){await ses.remove(k);return true;}
    const j=await read(ses,k);
    if(j){j.busy=false;j.error='已停止后续请求';await write(ses,k,j);}
    return true;
  }
  if(msg.kind!=='ask')throw Error('未知操作');
  if(await isHeld(id))throw Error('本标签页已暂停');
  if(jobs.has(id))throw Error('当前标签页已有答题任务');
  const questions=msg.questions;
  if(!Array.isArray(questions)||!questions.length||questions.length>50||
    questions.some(q=>typeof q.body!=='string'||!q.body.trim()||q.body.length>6000)) throw Error('每次 1 至 50 题，每题最多 6000 字');
  if(msg.task!=='quiz'&&await read(ses,rk(id)))throw Error('请先停止当前页视频');
  const state=await page(id,null,{cmd:'state'});
  if(!state?.site||state.running||!msg.view||msg.view!==state.view)throw Error('页面已变动，请重新读取');
  if(state.restriction)throw Error(state.restriction);
  const policy=KF.policy(state.config,state.task);
  const managed=!!(msg.managed||msg.automatic);
  if(managed&&(!state.task||state.task!==msg.task))throw Error('任务页面已变化，请重新识别');
  if(msg.automatic&&!policy.auto)throw Error('自动开始已关闭');
  const api=await KFVault.get(state.config.apiSlot);
  if(!api?.key&&(scope||state.config.sourceMode==='ai'||!await KFVault.get('bank.'+state.platform)))throw Error('请先连接 API 或选择已配置的题库');
  if(questions.length>policy.limit)throw Error('本页每批最多 '+policy.limit+' 题，请调整题数后再开始');
  if((state.qa?.scope||'')!==scope)throw Error('课程已切换，请重新读取问题');
  if(await isHeld(id)||intentions.get(id)!==intent)throw changed('任务已取消');
  if(jobs.has(id))throw Error('任务已启动');
  const job=new AbortController();
  job.platform=state.platform;job.label=policy.name;
  const event=(message,level)=>audit(id,state.platform,policy.name,message,level);
  const row={scope,view:state.view,task:state.task,busy:true,total:questions.length,results:[],error:'',waitUntil:0};
  row.size=questions.length;row.step=0;row.phase='核对题目';row.skipped=0;
  event((msg.automatic?'按默认设置开始':'手动开始')+' · 本批 '+questions.length+' 题');
  const present=(item,q)=>item.body===q.body&&item.frame===q.frame&&item.ref===q.ref&&item.type===q.type&&item.multi===q.multi&&item.strictMulti===q.strictMulti&&item.media===q.media&&item.ordinal===q.ordinal&&item.position===q.position;
  const checkPage=async()=>{
    if(await page(id,null,{cmd:'view'}).catch(()=>null)!==row.view)throw changed();
    if(jobs.get(id)!==job)throw Error('已停止后续请求');
  };
  async function currentQuestion(q){
    if(!managed)return true;
    if(cache){
      const now=await page(id,null,{cmd:'discussion'}).catch(()=>null);
      return now?.scope===scope&&!now.dialogOpen&&now.questions?.some(x=>present(x,q));
    }
    return await page(id,null,{cmd:'stillCurrent',expectedView:row.view,item:q}).catch(()=>false)===true;
  }
  async function countdown(label,seconds){
    row.phase=label;row.waitUntil=Date.now()+seconds*1000;
    await write(ses,k,row);
    while(Date.now()<row.waitUntil){
      await new Promise(ok=>setTimeout(ok,Math.min(350,row.waitUntil-Date.now())));
      await checkPage();
    }
    row.waitUntil=0;
  }
  async function deliver(kind,details,identity){
    const marker='sent.'+await keyFor(JSON.stringify([state.platform,state.reuseScope,kind,identity]));
    if(await read(local,marker))return 'duplicate';
    const title=kind==='qa'?'发布回答':kind==='quiz'?'提交随堂题':kind==='work'?'提交作业':'交卷';
    event('准备'+title+' · '+state.config.submitDelay+' 秒内可停止');
    await countdown('准备'+title,state.config.submitDelay);
    await checkPage();
    const current=await tabConfig(id,state.platform);
    if(!KF.policy(current,state.task).submit||await page(id,null,{cmd:'restriction'}))return false;
    const reserved=await queued(async()=>{
      if(await read(local,marker))return false;
      await write(local,marker,{at:Date.now(),sent:false});return true;
    });
    if(!reserved)return 'duplicate';
    if(jobs.get(id)!==job){await local.remove(marker);return false;}
    const token=job.action=crypto.randomUUID();
    job.publishing=kind==='qa';
    row.phase='等待网站确认'+title;
    await write(ses,k,row);
    let outcome='unknown';
    try{
      const result=await page(id,null,{...details,cmd:kind==='qa'?'publish':'commit',task:kind,token,expectedView:state.view});
      outcome=result?.error?'unknown':result;
    }catch{}finally{job.action=null;job.publishing=false;job.target=null;}
    if(outcome==='accepted')await write(local,marker,{at:Date.now(),sent:true});
    else if(kind==='qa'&&outcome===false&&jobs.get(id)===job)await local.remove(marker);
    event(outcome==='accepted'?title+'已确认':title+'未确认，未重复点击',outcome==='accepted'?'ok':'warn');
    return outcome;
  }
  jobs.set(id,job);
  try{
    // Filling one answer exposes a new question within the batch limit. Keep
    // the remaining answers attached to the same controls on the same page.
    if(managed&&!cache){
      const previous=await read(ses,k);
      if(previous?.view===row.view&&previous.task===row.task&&previous.results.length){
        const live=await page(id,null,{cmd:'questions',auto:true});
        if(Array.isArray(live)){
          row.results=previous.results.filter(q=>(policy.submit&&q.filled&&state.task!=='quiz'||live.some(x=>present(x,q)))&&!questions.some(x=>present(x,q)));
          row.total+=row.results.length;
        }
      }
    }
    await checkPage();
    await write(ses,k,row);
    let lastRequest=0;
    for(const q of questions){
      if(jobs.get(id)!==job)break;
      row.step++;
      const prefix='第 '+row.step+' / '+row.size+' 题 · ';
      const lock=cache+'|'+textKey(q.body);
      if(cache&&pendingQA.has(lock))throw Error('同一道题正在另一个标签页生成，请稍后查看草稿');
      if(cache)pendingQA.add(lock);
      try{
        if(cache&&managed){
          const own=await read(ses,await inquiryKey(scope))||[];
          const posted=await read(local,'sent.'+await keyFor(JSON.stringify(['ask',scope,textKey(q.body)])));
          if(posted||own.some(x=>similarQuestion(x.body,q.body))){
            row.total--;row.skipped++;event(prefix+'跳过自己拟定的问题');continue;
          }
        }
        const old=cache?(await read(ses,cache)||[]).find(x=>textKey(x.body)===textKey(q.body)):null;
        await checkPage();
        if(!old&&lastRequest&&policy.max>0){
          const seconds=policy.min+Math.floor(Math.random()*(policy.max-policy.min+1));
          row.waitUntil=lastRequest+seconds*1000;
          row.phase='等待下一题';
          if(seconds)event(prefix+'间隔 '+seconds+' 秒');
          await write(ses,k,row);
          while(Date.now()<row.waitUntil){
            await new Promise(resolve=>setTimeout(resolve,Math.min(600,row.waitUntil-Date.now())));
            await checkPage();
          }
          row.waitUntil=0;
        }
        const cfg=await tabConfig(id,state.platform);
        const connection=await KFVault.get(cfg.apiSlot);
        if(cfg.apiSlot!==state.config.apiSlot||connection?.key!==api?.key||connection?.url!==api?.url||connection?.model!==api?.model)
          throw Error('API 连接已更改，请重新开始');
        if(managed){
          if(msg.automatic&&!KF.policy(cfg,state.task).auto)throw Error('自动解答已关闭');
          if(!await currentQuestion(q)){
            row.total--;row.skipped++;event(prefix+'题目已变动或已有作答，跳过','warn');continue;
          }
        }
        await checkPage();
        const guard=await page(id,null,{cmd:'restriction'});
        if(guard)throw Error(typeof guard==='string'?guard:'无法核对页面限制');
        if(jobs.get(id)!==job)break;
        const type=cache?'回复草稿':q.type==='choice'?(q.multi?'多选题':'单选题'):q.type==='text'?'主观题':'题目';
        row.phase=old?'读取已有草稿':cfg.sourceMode!=='ai'&&!cache?'查询题库与缓存':'等待 AI 返回'+type+(cache?'':'答案');
        await write(ses,k,row);
        if(jobs.get(id)!==job)break;
        const began=Date.now();
        const validate=async()=>{
          await checkPage();
          const notice=await page(id,null,{cmd:'restriction'});
          if(notice)throw changed(typeof notice==='string'?notice:'无法核对页面限制');
          if(managed&&!await currentQuestion(q))throw changed('题目状态已变化，已撤销后续查询');
          if(jobs.get(id)!==job||job.signal.aborted)throw changed('已停止后续请求');
        };
        const model=async()=>{
          let images=[];
          if(q.media){
            if(!cfg.useVision){event(prefix+'图片识别未开启，交由手动核对','warn');return {usable:false,answer:'需核对',reason:'图片识别未开启'};}
            images=await page(id,null,{cmd:'media',expectedView:state.view,ref:q.ref,media:q.media,body:q.body,frame:q.frame});
            if(!Array.isArray(images)||!images.length)throw Error('图片不可读，未发送不完整题目');
          }
          for(let trial=0;;trial++){
            if(trial||images.length)await validate();
            event(prefix+(trial?'重试 '+trial:'请求 AI')+' · '+type);
            try{return await requestAnswer(api,q,job,!!cache,cfg,images);}
            catch(e){
              if(job.signal.aborted||trial>=cfg.retries||!/HTTP (429|5\d\d)|连接失败|超时/.test(e.message))throw e;
              await countdown('等待重试',2*(trial+1));
            }
          }
        };
        let result;
        try{
          result=old||await KFBank.lookup(q,cfg,state,api,job,model,(s,l)=>event(prefix+s,l),validate);
        }catch(e){
          if(e.viewChanged||job.signal.aborted||!cfg.failSkip||!/图片不可读|HTTP (429|5\d\d)|连接失败|超时/.test(e.message))throw e;
          event(prefix+'接口失败，跳过','warn');result={usable:false,answer:'需核对',reason:'接口超时或题图无法读取'};
        }
        if(!old)lastRequest=Date.now();
        await checkPage();
        if(managed&&!await currentQuestion(q)){
          row.total--;row.skipped++;event(prefix+'等待期间页面或选择已变化，丢弃迟到的结果','warn');continue;
        }
        if(jobs.get(id)!==job)break;
        const item={...q,answer:result.answer,parts:result.parts,source:old?'草稿':result.source||'AI',usable:result.usable===true,reason:result.reason||''};
        if(!item.usable&&!cfg.failSkip){
          row.results.push(item);throw Error('无可靠答案，已停止后续请求');
        }
        if(managed&&item.usable&&q.fillable!==false&&q.ref&&(q.type==='choice'&&policy.fill||q.type==='text'&&policy.textFill)){
          const filled=await page(id,null,{...item,cmd:'fill',automaticFill:true,expectedView:state.view}).catch(()=>false);
          item.filled=filled===true;
        }
        if(cache&&!old&&item.usable)await queued(async()=>{
          const drafts=await read(ses,cache)||[];
          await write(ses,cache,[item,...drafts].slice(0,100));
        });
        if(jobs.get(id)!==job)break;
        if(managed&&cache&&policy.submit&&item.usable&&!old){
          const outcome=await deliver('qa',{body:item.body,answer:item.answer,scope},[scope,textKey(item.body)]);
          item.published=outcome==='accepted';
          row.results.push(item);
          if(!item.published)throw Error(outcome==='duplicate'?'该问题已有发布或待核对记录':'未确认发布，草稿已保留，请手动核对');
          await write(ses,k,row);continue;
        }
        const outcome=!item.usable?'答案格式不明确，未填入':item.filled?'已填入并核对':
          item.filled===false?'未确认填入，请手动检查':cache?'草稿已就绪':'已返回答案，等待核对';
        event(prefix+outcome+' · '+((Date.now()-began)/1000).toFixed(1)+' 秒',item.usable&&item.filled!==false?'ok':'warn');
        row.results.push(item);await write(ses,k,row);
      }finally{if(cache)pendingQA.delete(lock);}
    }
    if(managed&&!cache&&state.config.advanceQuestion&&['work','exam'].includes(state.task)&&
        jobs.get(id)===job&&row.size===1&&row.results.at(-1)?.filled){
      const item=row.results.at(-1);
      const token=job.action=crypto.randomUUID();
      let advanced;
      try{advanced=await page(id,null,{cmd:'advance',token,expectedView:state.view,task:state.task,ref:item.ref,frame:item.frame});}
      finally{job.action=null;}
      if(advanced===true){event('已核对本题，进入下一题');return true;}
    }
    if(managed&&!cache&&policy.submit&&jobs.get(id)===job){
      if(row.results.some(q=>q.paged)){
        row.paged=true;event('分页试卷仅核对当前题，请自行检查整份试卷并交卷');return true;
      }
      const frames=new Set(row.results.map(q=>q.frame));
      const frame=row.results[0]?.frame;
      if(!row.results.length||row.skipped||row.results.some(q=>!q.filled)||frames.size!==1){
        // Failure-skip must not cancel the rest of the queue, but can never authorize submission.
        if(state.config.failSkip&&row.results.some(q=>!q.usable||q.filled===false)){
          event('存在未核对的题目，未自动提交','warn');return true;
        }
        throw Error('存在未核对的题目，未自动提交');
      }
      const pending=await page(id,null,{cmd:'questions',auto:true});
      if(!Array.isArray(pending))throw Error('无法核对待答题目，未提交');
      if(pending.length){
        row.more=true;event('仍有待处理题目 · 暂不提交');
        return true;
      }
      const signature=await page(id,null,{cmd:'review',expectedView:state.view,task:state.task,frame});
      if(typeof signature!=='string'||!signature||signature.split('.').length!==row.results.length)
        throw Error('未确认整份题目或提交入口，请手动核对');
      const paper=await page(id,null,{cmd:'paperKey'});
      if(typeof paper!=='string')throw Error('页面已变化，未提交');
      const identity=state.task==='quiz'?[state.view,signature]:[paper,row.results.map(q=>q.body).sort()];
      const outcome=await deliver(state.task,{signature,frame},identity);
      row.submitted=outcome==='accepted';
      if(!row.submitted)throw Error('未确认网站收到提交，已停止，未重复点击');
    }
  }catch(e){row.error=e.message;}
  finally{
    await queued(async()=>{
      const name='usage.'+state.platform,stats=await read(ses,name)||{requests:0,tokens:0,unknown:0,hits:0,cache:0,queries:0};
      stats.requests+=job.aiCalls||0;stats.tokens+=job.tokens||0;stats.unknown+=job.unknown||0;
      stats.hits+=job.hits||0;stats.cache+=job.cached||0;stats.queries+=job.queries||0;
      await write(ses,name,stats);
    }).catch(()=>{});
    if(jobs.get(id)===job){
      jobs.delete(id);row.busy=false;row.waitUntil=0;row.phase='';
      const issue=row.error.match(/HTTP \d{3}|页面已切换|未授权|请求已取消或超时|连接失败|API 连接已更改|无法核对页面限制|自动解答已关闭|没有收到文本答案|页面提示禁止复制粘贴或辅助答题/);
      event(row.error?'已停止 · '+(issue?.[0]||'请查看任务提示'):'本批处理结束 · 共 '+row.size+' 题，跳过 '+row.skipped+' 题',row.error?'warn':'ok');
      await write(ses,k,row);
    }
  }
  return true;
}

// 原面板的手动会话不经网站消息总线，也不与自动答题共享当前题或答案。
const chats=new Map();
function stopChat(id){chats.get(id)?.abort();chats.delete(id);}
async function assistant(id,platform,msg){
  if(typeof msg.body!=='string'||!msg.body.trim()||msg.body.length>6000)throw Error('请输入 1 至 6000 字');
  const s=await page(id,null,{cmd:'state'});
  if(!msg.view||s.view!==msg.view||s.held||s.restriction||await isHeld(id))throw Error('本页暂停或存在使用限制');
  const cfg=await tabConfig(id,platform),api=await KFVault.get(cfg.apiSlot);
  if(!api?.key)throw Error('请先配置本平台的 AI 连接');
  if(chats.has(id))throw Error('请等待上一次回复');
  const controller=new AbortController();chats.set(id,controller);
  try{
    if(await page(id,null,{cmd:'view'})!==s.view||await page(id,null,{cmd:'restriction'})||await isHeld(id))
      throw Error('页面已变化，未发送');
    const text=await requestAnswer(api,{body:msg.body,type:'assistant'},controller,false,cfg);
    audit(id,platform,'AI','手动提问已收到回复');
    return text;
  }finally{if(chats.get(id)===controller)chats.delete(id);}
}
