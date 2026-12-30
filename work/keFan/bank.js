/* 按顺序查题。外部题库只接收用户授权的文字选择题。 */
const KFBank=(()=>{
  const clean=s=>String(s??'').normalize('NFKC').replace(/\\[tnr]/g,' ').replace(/\s+/g,' ').trim();
  const topic=s=>clean(s).replace(/[?。!]+$/,'');
  const pending=new Map();
  function parse(q,data,provider){
    const [question,...lines]=q.body.split('\n');
    const opts=lines.map(x=>clean(x.replace(/^[A-J]\. /,'')));
    if(q.type!=='choice'||q.media||opts.length!==q.count||new Set(opts).size!==opts.length)return null;
    if(data?.success===false||data?.ok===false||data?.error||data?.code!=null&&![0,1,200].includes(Number(data.code)))return null;
    let values,allowLetters=false;
    if(provider==='icodef'){
      const hits=data?.[0]?.result?.filter?.(x=>topic(x.topic)===topic(question))||[];
      if(hits.length!==1||!Array.isArray(hits[0].correct))return null;
      values=hits[0].correct.map(x=>x.content);
    }else{
      if(provider==='n1t'&&Number(data?.code)!==1)return null;
      let d=data?.data??data;
      if(Array.isArray(d)&&typeof d[0]==='object'){
        if(d.length!==1)return null;
        d=d[0];
      }
      if(d?.question&&topic(d.question)!==topic(question))return null;
      if(d?.options&&(!Array.isArray(d.options)||JSON.stringify(d.options.map(clean))!==JSON.stringify(opts)))return null;
      values=d?.answer?.answerText??d?.answer??d?.answers??d?.result??d;
      allowLetters=provider==='n1t'||!!d?.options;
    }
    if(typeof values==='string'){
      const entire=clean(values);
      values=opts.includes(entire)?[entire]:values.split(/#+/);
    }
    if(!Array.isArray(values)||!values.length||values.some(x=>typeof x!=='string'||!clean(x)||/无答案|未找到|未知|需核对/.test(x)))return null;
    const selected=[];
    for(const v of values.map(clean)){
      const index=opts.indexOf(v);
      if(index>=0)selected.push(String.fromCharCode(65+index));
      else if(allowLetters&&/^[A-J](?:[,、 ]?[A-J])*$/i.test(v)&&!opts.some(x=>/^[A-J]+$/i.test(x)))selected.push(v);
      else return null;
    }
    const answer=KFAnswers.parse(selected.join('、'),q);
    return answer.usable?answer:null;
  }
  const endpoints={icodef:'https://cx.icodef.com/v2/answer',n1t:'https://tk.n1t.cn/api/search.php'};
  async function query(q,setup,signal){
    const provider=setup?.provider;
    if(!['icodef','n1t','custom'].includes(provider))throw Error('题库尚未配置');
    const url=new URL(endpoints[provider]||setup.url);
    if(url.protocol!=='https:'||url.username||url.password||url.hash||url.search)throw Error('题库地址无效');
    if(!await chrome.permissions.contains({origins:[url.origin+'/*']}))throw Error('未授权题库域名');
    const [question,...lines]=q.body.split('\n');
    const options=lines.map(x=>x.replace(/^[A-J]\. /,''));
    let body,headers={};
    if(provider==='icodef')body=new URLSearchParams({'topic[0]':question});
    if(provider==='n1t'){
      if(!setup.key)throw Error('N1 缺少密钥');
      body=new URLSearchParams({question,key:setup.key,type:q.multi?'多选题':'单选题',options:JSON.stringify(options)});
    }
    if(provider==='custom'){
      body=JSON.stringify({question,options:options.join('\n'),type:q.multi?1:0});
      headers['Content-Type']='application/json';
      if(setup.key)headers.Authorization='Bearer '+setup.key;
    }
    const abort=new AbortController(),stop=()=>abort.abort(),timer=setTimeout(stop,4500);
    if(signal?.aborted)stop();
    signal?.addEventListener('abort',stop,{once:true});
    try{
      const res=await fetch(url.href,{method:'POST',body,headers,signal:abort.signal,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
      if(!res.ok)throw Error('题库 HTTP '+res.status);
      const data=await res.json();
      if([401,403,429].includes(Number(data?.code)))throw Error('题库密钥或额度不可用');
      return parse(q,data,provider);
    }finally{clearTimeout(timer);signal?.removeEventListener('abort',stop);}
  }
  async function lookup(q,cfg,state,api,job,model,event,validate=async()=>{}){
    const choice=q.type==='choice'&&!q.media;
    const bank=choice&&cfg.sourceMode!=='ai'?await KFVault.get('bank.'+state.platform):null;
    const only=cfg.sourceMode==='bankOnly'&&state.task!=='qa';
    const useCache=choice&&cfg.reuseChoice&&state.reuseScope;
    const cacheKey=useCache?'choice.'+state.platform+'.'+await keyFor(JSON.stringify([state.platform,state.reuseScope,state.task,cfg.apiSlot,api?.model,api?.url,cfg.sourceMode,bank?.provider,bank?.url,q.body,q.multi,!!q.strictMulti])):null;
    if(cacheKey){
      const cached=await read(ses,cacheKey);
      if(cached){job.cached=(job.cached||0)+1;event('同课重复题 · 复用本次会话结果');return {...cached,source:'会话缓存'};}
    }
    if(!cacheKey)return resolve(q,cfg,api,job,model,event,validate,bank,choice,only);
    // Share pending work only under the same exact cache key. A cancelled
    // subscriber must not cancel another tab's request.
    for(;;){
      if(job.signal.aborted)throw Error('已停止后续请求');
      const other=pending.get(cacheKey);
      if(!other)break;
      let response;
      try{response=await waitFor(other,job.signal);}
      catch(error){if(other.owner.signal.aborted||error.viewChanged)continue;throw error;}
      if(job.signal.aborted)throw Error('已停止后续请求');
      if(!response?.usable)return response;
      job.cached=(job.cached||0)+1;event('复用同课标签页正在查询的结果');
      return {...response,source:'同课复用'};
    }
    const token={owner:job};
    pending.set(cacheKey,token);
    token.result=(async()=>{
      const result=await resolve(q,cfg,api,job,model,event,validate,bank,choice,only);
      if(result.usable&&!job.signal.aborted)await write(ses,cacheKey,result).catch(()=>{});
      return result;
    })();
    try{return await token.result;}
    finally{if(pending.get(cacheKey)===token)pending.delete(cacheKey);}
  }
  function waitFor(task,signal){
    return new Promise((resolve,reject)=>{
      const cancel=()=>reject(Error('已停止后续请求'));
      if(signal.aborted)return cancel();
      signal.addEventListener('abort',cancel,{once:true});
      task.result.then(resolve,reject).finally(()=>signal.removeEventListener('abort',cancel));
    });
  }
  async function resolve(q,cfg,api,job,model,event,validate,bank,choice,only){
    const sources=only?['bank']:cfg.sourceMode==='bankFirst'?['bank','ai']:cfg.sourceMode==='aiFirst'?['ai','bank']:['ai'];
    let lastError,reason;
    for(const source of sources){
      if(job.signal.aborted)throw Error('已停止后续请求');
      let result;
      await validate();
      try{
        if(source==='bank'){
          if(!choice)continue;
          if(!bank){event('未连接题库');continue;}
          event('查询 '+bank.provider);
          job.queries=(job.queries||0)+1;
          result=await query(q,bank,job.signal);
          if(!result){event('题库无精确匹配');continue;}
          job.hits=(job.hits||0)+1;result.source=bank.provider;
        }else{
          if(!api?.key){event('未连接 AI');continue;}
          result=await model();
          if(!result.usable){reason=result.reason||'AI 没有返回可确认的答案';continue;}
          result.source='AI';
        }
      }catch(e){
        if(job.signal.aborted||e.viewChanged)throw e;
        const safe=/^题库 |^题库密钥|^未授权题库|^N1 |^未连接/.test(e.message);
        lastError=source==='bank'&&!safe?Error('题库超时或响应异常'):e;
        event(lastError.message,'warn');continue;
      }
      return result;
    }
    if(lastError)throw lastError;
    return {usable:false,answer:'需核对',source:only?'未命中':'待核对',reason:reason||(only?'题库未命中':'未找到可用答案')};
  }
  return {query,lookup,parse};
})();
