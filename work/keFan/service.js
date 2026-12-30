'use strict';
importScripts('core.js','hexagon.js','timeline.js','vault.js');
const ses=chrome.storage.session, local=chrome.storage.local;
const tk=id=>'tab.'+id, ak=id=>'alarm.'+id, rk=id=>'run.'+id;
async function read(area,k){return (await area.get(k))[k];}
const write=(area,k,v)=>area.set({[k]:v});
const page=(id,doc,data)=>chrome.tabs.sendMessage(id,data,doc?{documentId:doc}:{frameId:0});
const badge=(id,text)=>chrome.action.setBadgeText({tabId:id,text}).catch(()=>{});
const mine=chrome.runtime.getURL('');
const holdKey=id=>'hold.'+id;
const isHeld=async id=>!!await read(ses,holdKey(id));
const tabKey=(id,site)=>tk(id)+'.'+site;
const courseKey=(id,site)=>'lastcourse.'+id+'.'+site;
const baseKey=(id,site)=>'minutes.'+id+'.'+site;
// Store events separately from timers and jobs. A fresh session gets new tab aliases.
const historyKey='activity.v1';
let historyQueue=Promise.resolve();
function historyOp(fn){
  const next=historyQueue.then(fn);
  historyQueue=next.catch(()=>{});
  return next;
}
async function historyTab(id){
  let salt=await read(ses,'activity.salt');
  if(!salt){salt=crypto.randomUUID();await write(ses,'activity.salt',salt);}
  return (await keyFor(salt+'|'+id)).slice(5,11).toUpperCase();
}
function audit(id,platform,kind,message,level='info'){
  const at=Date.now();
  return historyOp(async()=>{
    if(!Object.hasOwn(KF.names,platform)||!message)return;
    const tab=await historyTab(id);
    const rows=await read(local,historyKey)||[];
    const detail=String(message).replace(/https?:\/\/\S+|(?:Bearer |sk-)\S+/gi,'[已隐藏]').replace(/\s+/g,' ').slice(0,110);
    const prev=rows.find(row=>row.tab===tab&&row.platform===platform&&row.kind===kind);
    if(prev?.detail===detail&&at-prev.at<1800)return;
    rows.unshift({at,tab,platform,kind,detail,level});
    await write(local,historyKey,rows.slice(0,300));
  }).catch(()=>{});
}
function historyFor(platform,id,clear){
  return historyOp(async()=>{
    if(!Object.hasOwn(KF.names,platform))throw Error('未知平台');
    const tab=validTab(id)?await historyTab(id):null;
    const rows=await read(local,historyKey)||[];
    const match=r=>r.platform===platform&&(!tab||r.tab===tab);
    if(clear){await write(local,historyKey,rows.filter(r=>!match(r)));return [];}
    return rows.filter(match);
  });
}
async function tabConfig(id,site,reset=false){
  if(!Object.hasOwn(KF.names,site))throw Error('未知平台');
  const key=tabKey(id,site);
  if(!reset){
    const current=await read(ses,key);
    if(current)return current;
  }
  let config;
  try{config=KF.validate((await read(local,'preset.'+site))||KF.defaults);}
  catch{
    config={...KF.defaults,autoAnswer:false};
    audit(id,site,'设置','预设无法读取，已暂停自动开始，请重新保存设置','warn');
  }
  await ses.set({[key]:config,[baseKey(id,site)]:config.minutes});return config;
}
// Serialize time accounting, including pulses from different tabs of one course.
let serial=Promise.resolve();
function queued(fn){const result=serial.then(fn);serial=result.catch(()=>{});return result;}
async function keyFor(identity){
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(identity));
  return 'time.'+Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
}
function validTab(id){return Number.isInteger(id)&&id>=0;}
async function release(id){
  await Promise.all([ses.remove(rk(id)),chrome.alarms.clear(ak(id)),badge(id,'')]);
}
async function schedule(id,run,left){
  if(!run.config.minutes)return;
  const at=Date.now()+Math.max(left,1000);
  if(run.at && Math.abs(run.at-at)<4000 && run.at>Date.now())return;
  run.at=at;
  await chrome.alarms.create(ak(id),{when:at});
}
const navigating=new Set();
async function finish(id,run){
  const close=run.config.finish==='close';
  let ok=false;
  try{
    const r=await page(id,run.doc,{cmd:'expiry',token:run.token,close});
    ok=r?.allow===true && r.token===run.token;
  }catch{}
  let closed=false;
  if(ok&&close&&!navigating.has(id)&&!await isHeld(id)){
    try{
      const tab=await chrome.tabs.get(id);
      if (!tab.pendingUrl && !tab.discarded && (await page(id,run.doc,{cmd:'confirmClose',token:run.token}))?.allow){
        if(!navigating.has(id)){await chrome.tabs.remove(id);closed=true;}
      }
    }catch{}
  }
  await audit(id,run.platform,'视频','今日累计达到 '+run.config.minutes+' 分钟 · '+(closed?'已关闭标签页':close?'未确认页面状态，保留标签页':ok?'已暂停播放':'计时已结束'),close&&!closed?'warn':'ok');
  await release(id);
}
// A later player can flush first (for example, when paused). A single "until"
// timestamp would discard the earlier player's entire unreported prefix.
// Keep a bounded union of recent spans in session memory only.
async function mergePlay(key,ledger,from,to){
  if(!(to>from))return;
  const cache='spans.'+key,prior=await read(ses,cache);
  const shared=prior?.day===ledger.day&&prior.until===ledger.until;
  const spans=shared?prior.spans:[];
  const floor=shared?prior.floor:ledger.until;
  from=Math.max(from,floor);
  if(!(to>from))return;
  let extra=to-from;
  for(const [a,b] of spans)extra-=Math.max(0,Math.min(to,b)-Math.max(from,a));
  if(extra<=0)return;
  spans.push([from,to]);
  spans.sort((a,b)=>a[0]-b[0]);
  const until=Math.max(to,ledger.until),cutoff=Math.max(floor,until-120000);
  const merged=[];
  for(const [a,b] of spans){
    if(b<=cutoff)continue;
    const last=merged.at(-1);
    if(last&&last[1]>=a)last[1]=Math.max(last[1],b);
    else merged.push([Math.max(cutoff,a),b]);
  }
  ledger.used+=extra;ledger.until=until;
  await write(ses,cache,{day:ledger.day,until,floor:cutoff,spans:merged});
  await write(local,key,ledger);
}
// Serialized with time accounting. Restore only evidence for this exact
// course/point/resource/time range; never use the farthest seek position.
async function clipProgress(run,signature,updates=[]){
  if(!signature||typeof signature!=='string'||signature.length>1500||run.platform!=='zhs')return null;
  let spec;
  try{spec=JSON.parse(signature);}catch{return null;}
  if(!Array.isArray(spec)||spec.length!==6)return null;
  const from=spec[2]*1000,until=spec[3]*1000;
  if(!Number.isFinite(from)||!Number.isFinite(until)||from<0||until<=from||until>86400000)return null;
  const suffix=await keyFor(run.key+'|'+signature);
  const complete='seen.'+suffix,partial='clip.'+suffix;
  const records=await local.get([complete,partial]);
  if(records[complete])return {seen:true};
  const previous=records[partial]?.spans||[];
  if(!previous.length&&!updates.length)return {seen:false};
  const info=KFTimeline.coverage(from,until,[...previous,...updates.slice(0,128)]);
  if(!info)return null;
  if(updates.length){
    if(info.done){
      await write(local,complete,{day:KF.day()});
      if(records[partial])await local.remove(partial);
    }else if(info.covered>0){
      await write(local,partial,{at:Date.now(),spans:info.spans});
    }
  }
  return {seen:info.done,head:info.head/1000,covered:info.covered/1000};
}
async function record(msg,sender){
  const id=sender.tab.id, doc=sender.documentId, now=Date.now(), today=KF.day(now);
  const run=await read(ses,rk(id));
  const valid=run && doc===run.doc && run.token===msg.token;
  if(msg.kind==='begin'||msg.kind==='info'){
    const who=String(msg.course||'').trim().slice(0,300);
    const key=who?await keyFor(who):null;
    const old=key?await read(local,key):null;
    const used=old?.day===today?old.used:0;
    const platform=KF.identify(sender.url).platform;
    const config=await tabConfig(id,platform);
    const pin=key&&await read(local,'limit.'+key);
    const previous=await read(ses,courseKey(id,platform));
    if(key&&previous!==key){
      // Only the limit belongs to a course. Keep the rest of this tab's preferences.
      if(Number.isInteger(pin))config.minutes=pin;
      else if(previous)config.minutes=(await read(ses,baseKey(id,platform)))??KF.defaults.minutes;
      await ses.set({[courseKey(id,platform)]:key,[tabKey(id,platform)]:config});
    }
    if(msg.kind==='info'){
      if(run && doc!==run.doc && sender.documentLifecycle==='active') await release(id);
      return {used,config,day:today,pin,held:await isHeld(id)};
    }
    if(await isHeld(id))throw Error('这个标签页已暂停，请先解除暂停');
    if(!key || !msg.token) throw Error('无法区分课程，请填一个本地课程别名');
    if(config.minutes&&used>=config.minutes*60000) throw Error('今日已达本页设定时长');
    if(run) await release(id);
    const next={doc,token:msg.token,config,key,platform,last:now,day:today};
    await schedule(id,next,config.minutes*60000-used);
    await write(ses,rk(id),next);
    await badge(id,'计');
    return {config,used,day:today};
  }
  if(!valid) return {stale:true};
  const old=await read(local,run.key);
  const ledger=old?.day===today ? old:{day:today,used:0,until:0};
  if(run.day!==today){
    // The document was armed yesterday. Never charge stale playback to today.
    await release(id);
    audit(id,run.platform,'视频','日期已变更，上一日计时结束');
    return {stale:true,newDay:true,used:ledger.used};
  }
  const alreadyReached=run.config.minutes>0&&ledger.used>=run.config.minutes*60000;
  const boundary=new Date(now);boundary.setHours(0,0,0,0);
  const end=Math.max(run.last,Math.min(now,Number(msg.at)||now));
  const start=Math.max(end-Math.max(0,Number(msg.delta)||0),run.last,boundary.getTime());
  await mergePlay(run.key,ledger,start,end);
  run.last=end;
  if(msg.clip?.spans?.length&&Array.isArray(msg.clip.spans)){
    try{
      const info=await clipProgress(run,msg.clip.signature,msg.clip.spans);
      if(info?.seen&&info.covered){
        audit(id,run.platform,'视频','本机已连续覆盖讲解片段','ok');
      }
    }catch{audit(id,run.platform,'视频','未能保存片段断点，已保留本日计时','warn');}
  }
  const left=run.config.minutes*60000-ledger.used;
  if(msg.kind==='end'){
    await release(id);
    return {stale:true,used:ledger.used};
  }
  if(run.config.minutes&&left<=0){
    // Another tab may have reached the shared goal while this one was paused.
    if(msg.wait&&(alreadyReached||!(Number(msg.delta)>0))){
      audit(id,run.platform,'视频','同课已达标 · 保留暂停中的页面','ok');await release(id);
    }
    else await finish(id,run);
    return {expired:true,used:ledger.used};
  }
  await schedule(id,run,left);
  await write(ses,rk(id),run);
  await badge(id,msg.wait?'Ⅱ':run.config.minutes?String(Math.ceil(left/60000)):'▶');
  return {used:ledger.used,day:today};
}
chrome.alarms.onAlarm.addListener(a=>{
  if(!a.name.startsWith('alarm.'))return;
  const id=Number(a.name.slice(6));
  queued(async()=>{
    const run=await read(ses,rk(id));
    if(!run)return;
    // A wake-up requests a measurement. It never grants minutes by itself.
    try{
      await page(id,run.doc,{cmd:'sample',token:run.token});
      await chrome.alarms.create(ak(id),{when:Date.now()+30000});
      run.at=0;await write(ses,rk(id),run);
    }catch{await release(id);}
  });
});
chrome.tabs.onRemoved.addListener(id=>{
  navigating.delete(id);
  cancelAI(id);
  queued(async()=>{
    const run=await read(ses,rk(id));
    if(run)audit(id,run.platform,'视频','标签页已关闭，停止计时');
    const keys=Object.keys(KF.names).flatMap(s=>[tabKey(id,s),courseKey(id,s),baseKey(id,s)]);
    await ses.remove([...keys,rk(id),jobKey(id),holdKey(id),'frames.'+id]);
    await chrome.alarms.clear(ak(id));
  });
});
chrome.tabs.onUpdated.addListener((id,changes)=>{
  if(changes.status==='complete')navigating.delete(id);
  if(changes.status!=='loading'&&!changes.discarded)return;
  navigating.add(id);
  if(!changes.discarded&&jobs.get(id)?.publishing)return;
  cancelAI(id);ses.remove(jobKey(id));
  queued(async()=>{
    const run=await read(ses,rk(id));
    if(!run)return;
    if(!changes.discarded && await page(id,run.doc,{cmd:'owner',token:run.token}).catch(()=>false))return;
    await release(id);
  });
});
chrome.runtime.onInstalled.addListener(()=>chrome.action.setBadgeBackgroundColor({color:'#117564'}));
chrome.runtime.onStartup.addListener(async()=>{
  const cutoff=KF.day(Date.now()-7*86400000);
  const all=await local.get(null);
  await local.remove(Object.keys(all).filter(k=>k.startsWith('time.')&&all[k].day<cutoff||(k.startsWith('sent.')||k.startsWith('clip.'))&&all[k].at<Date.now()-30*86400000));
});
importScripts('answers.js','bank.js','ai.js','bridge.js','inquiry.js');
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  const job=async()=>{
    if(sender.id!==chrome.runtime.id) throw Error('来源无效');
    if(sender.url?.startsWith(mine)&&msg.kind==='activity')return historyFor(msg.platform,null,!!msg.clear);
    if(msg.kind==='claimAnswer'&&sender.frameId===0&&new URL(sender.url).hostname==='qah5.zhihuishu.com'){
      const owner=jobs.get(sender.tab?.openerTabId);
      if(!owner?.publishing||!owner.target||owner.signal.aborted||owner.target.expiry<Date.now())return false;
      if(owner.target.child&&owner.target.child!==sender.tab.id)return false;
      owner.target.child=sender.tab.id;
      return true;
    }
    if(msg.kind==='stageAnswer'&&sender.frameId===0&&new URL(sender.url).hostname==='qah5.zhihuishu.com'){
      const owner=jobs.get(sender.tab?.id);
      if(!owner?.publishing||owner.action!==msg.token)return false;
      owner.target={expiry:Date.now()+10000};return true;
    }
    if(msg.kind==='childAnswer'&&sender.frameId===0&&new URL(sender.url).hostname==='qah5.zhihuishu.com'){
      const owner=jobs.get(sender.tab?.id);
      if(!owner?.publishing||!owner.target||owner.action!==msg.token)return false;
      while(!owner.target.child&&!owner.signal.aborted&&Date.now()<owner.target.expiry)await new Promise(resolve=>setTimeout(resolve,200));
      const child=owner.target.child;
      if(!child||owner.signal.aborted||owner.action!==msg.token)return false;
      const result=await page(child,null,{cmd:'childPublish',token:msg.token,scope:msg.scope,answer:msg.answer,body:msg.body}).catch(()=>null);
      if(result==='accepted'){
        const status=await page(child,null,{cmd:'childDone',token:msg.token}).catch(()=>null);
        const tab=await chrome.tabs.get(child).catch(()=>null);
        if(tab?.openerTabId===sender.tab.id&&status===true&&!tab.pendingUrl&&!tab.pinned)await chrome.tabs.remove(child).catch(()=>{});
      }
      return result===null?'unknown':result===true||result==='accepted'?'accepted':false;
    }
    if(msg.kind==='actionCheck'&&validTab(sender.tab?.id)&&KF.identify(sender.url).supported){
      const parent=jobs.get(sender.tab.openerTabId);
      const job=parent?.target?.child===sender.tab.id?parent:jobs.get(sender.tab.id);
      return !!(msg.token&&job&&job.action===msg.token&&!job.signal.aborted)&&!await isHeld(sender.tab.id)&&!job.signal.aborted;
    }
    if(sender.url?.startsWith(mine)&&msg.kind==='bankTest'){
      const setup=await KFVault.get('bank.'+msg.platform);
      if(!setup)throw Error('请先保存本次会话的题库连接');
      let hits=0,correct=0;
      for(const [title,options,expected] of [['中国的首都是哪里？',['北京','广州'],'A'],['中华人民共和国成立于哪一年？',['1950年','1949年'],'B'],['中国最长的河流是？',['长江','黄河'],'A']]){
        const result=await KFBank.query({body:title+'\nA. '+options[0]+'\nB. '+options[1],type:'choice',count:2},setup);
        if(result){hits++;if(result.answer===expected)correct++;}
      }
      return '常识样例 3 题 · 精确命中 '+hits+' 题，核对正确 '+correct+' 题。不能据此推算课程准确率。';
    }
    const topCourse=validTab(sender.tab?.id)&&sender.frameId===0&&KF.identify(sender.url).supported;
    const fromPanel=topCourse&&msg.kind==='panel';
    if(fromPanel){
      const id=sender.tab.id,platform=KF.identify(sender.url).platform;
      if(msg.action==='hold'){
        const hold=msg.held===true;
        if(hold){
          cancelAI(id);
          await write(ses,holdKey(id),true);
          const j=await read(ses,jobKey(id));
          if(j?.busy){j.busy=false;j.error='该标签页已暂停';j.waitUntil=0;await write(ses,jobKey(id),j);}
        }else await ses.remove(holdKey(id));
        audit(id,platform,'设置',hold?'已暂停本标签页自动操作，刷新后继续保持':'已解除本标签页暂停');
        return hold;
      }
      if(msg.action==='isHeld')return isHeld(id);
      if(msg.action==='inquiry')return inquiry(msg,sender);
      if(msg.action==='assistant')return assistant(id,platform,msg);
      if(msg.action==='material'){
        const target=new URL(msg.href);
        if(target.origin!==new URL(sender.url).origin||target.protocol!=='https:'||target.username||target.password||
           !(await tabConfig(id,platform)).readLinks)throw Error('未启用或不是同站资料链接');
        await chrome.tabs.create({url:target.href,openerTabId:id,active:false});
        audit(id,platform,'资料','已打开所选同站学习资料');return true;
      }
      if(msg.action==='tag')return historyOp(()=>historyTab(id));
      if(msg.action==='activity')return historyFor(platform,id,!!msg.clear);
      if(msg.action==='event')return audit(id,platform,msg.section,msg.message,msg.level);
      if(msg.action==='clip'){
        const run=await read(ses,rk(id));
        if(!run||run.doc!==sender.documentId||run.token!==msg.token||platform!=='zhs'||!msg.signature)return false;
        return queued(async()=>{
          const current=await read(ses,rk(id));
          if(!current||current.token!==msg.token)return null;
          return clipProgress(current,msg.signature);
        });
      }
      if(msg.action==='options'){
        const task=['work','exam','qa','quiz'].includes(msg.task)?msg.task:'';
        const query=task?'?'+new URLSearchParams({tab:id,view:msg.view,task,site:platform}):'';
        await chrome.tabs.create({url:mine+'options.html'+query+'#'+platform});return true;
      }
      if(msg.action==='pin')return queued(async()=>{
        const key=await read(ses,courseKey(id,platform));
        if(!key||!msg.course||key!==await keyFor(msg.course))throw Error('请先确认课程编号');
        if(msg.remove){await local.remove('limit.'+key);return true;}
        const cfg=await tabConfig(id,platform);
        await write(local,'limit.'+key,cfg.minutes);return true;
      });
      if(msg.action==='verifiedFill')return queued(async()=>{
        const key=jobKey(id),record=await read(ses,key);
        if(!record||record.view!==msg.view||record.busy||jobs.has(id)||!msg.ref)return false;
        const match=record.results.find(q=>q.ref===msg.ref&&q.frame===msg.frame&&q.usable);
        if(!match)return false;
        match.filled=true;
        await write(ses,key,record);return true;
      });
      if(msg.action==='ready'){
        const cfg=await tabConfig(id,platform);
        const connected=!!(await KFVault.get(cfg.apiSlot))?.key;
        if(msg.task==='qa')return connected;
        return (cfg.sourceMode!=='bankOnly'&&connected)||(cfg.sourceMode!=='ai'&&!!(await KFVault.get('bank.'+platform))?.provider);
      }
      if(!['ask','job','cancel','settings','reset','clear','library'].includes(msg.action)) throw Error('操作不支持');
      msg={...msg,kind:msg.action,platform,tab:id};
    }
    if(sender.url?.startsWith(mine)||fromPanel){
      const id=msg.tab;
      if(!validTab(id))throw Error('没有选择标签页');
      if(msg.kind==='applyTaskDefaults'&&!fromPanel){
        if(await page(id,null,{cmd:'view'}).catch(()=>null)!==msg.view)return false;
        if(jobs.has(id))await handleAI({kind:'cancel',tab:id});
        return queued(async()=>{
          const c=await tabConfig(id,msg.platform),preset=KF.validate(await read(local,'preset.'+msg.platform));
          for(const k of Object.keys(KF.taskDefaults))c[k]=preset[k];
          await write(ses,tabKey(id,msg.platform),c);return true;
        });
      }
      if(msg.kind==='settings'||msg.kind==='reset')return queued(async()=>{
        if(!Object.hasOwn(KF.names,msg.platform))throw Error('未知平台');
        if(await read(ses,rk(id))) throw Error('请先停止本页任务');
        if(msg.kind==='reset'){audit(id,msg.platform,'设置','恢复平台预设');return tabConfig(id,msg.platform,true);}
        const cfg=KF.validate(msg.config);
        const previous=await tabConfig(id,msg.platform);
        const names={minutes:'每日时限',next:'自动连播',speed:'倍速',videoAuto:'自动开始',muted:'静音',skipDone:'跳过已完成',finish:'到点操作'};
        for(const [key,name] of Object.entries(names)){
          if(previous[key]===cfg[key])continue;
          const value=key==='finish'?(cfg.finish==='close'?'关闭本页':'暂停播放'):key==='minutes'?(cfg.minutes?cfg.minutes+' 分钟':'不限时'):key==='speed'?cfg.speed+' ×':cfg[key]?'开启':'关闭';
          audit(id,msg.platform,'设置',name+' · '+value);
        }
        await write(ses,tabKey(id,msg.platform),cfg);return cfg;
      });
      return handleAI(msg);
    }
    if(validTab(sender.tab?.id)&&KF.identify(sender.url).supported&&msg.kind==='bridge')return bridge(msg,sender);
    if(!validTab(sender.tab?.id)||sender.frameId!==0||!KF.identify(sender.url).supported ||
        !['begin','info','pulse','end'].includes(msg.kind)) throw Error('不支持的页面');
    // Stop immediately, but keep the final write ordered ahead of a new run.
    if(msg.kind==='end'&&msg.remote){
      const stopped=bridge({op:'stop',doc:msg.remote,token:msg.token},sender).catch(()=>null);
      return queued(async()=>{
        // A navigating or unresponsive frame must not hold up other tabs.
        const last=await Promise.race([stopped,new Promise(ok=>setTimeout(ok,600))]);
        const rest=last?.total-msg.received;
        if(Number.isFinite(rest)&&rest>0)msg.delta+=Math.min(rest,60000);
        return record(msg,sender);
      });
    }
    return queued(()=>record(msg,sender));
  };
  job().then(data=>reply({data}),e=>reply({error:e.message||'操作失败'}));
  return true;
});
