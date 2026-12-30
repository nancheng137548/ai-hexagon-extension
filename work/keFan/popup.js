'use strict';
const $=id=>document.getElementById(id);
let tab, state, requestId=0, rows=[], busy=false, jobBusy=false, scanned=[], lastJob='',mode='video',drafts=[];
const warn=text=>{$('error').textContent=text||'';$('error').hidden=!text;};
const guard=fn=>async()=>{try{warn('');await fn();}catch(e){warn(e.message);}};
async function send(cmd,args={}){
  const response=await chrome.tabs.sendMessage(tab,{cmd,...args},{frameId:0});
  if(response?.error)throw Error(response.error);
  return response;
}
async function bg(kind,data={}){
  const r=await chrome.runtime.sendMessage({kind,tab,view:state?.view,platform:state?.platform,scope:state?.qa?.scope||'',...data});
  if(r.error)throw Error(r.error);
  return r.data;
}
function settings(){
  return KF.validate({...state.config,speed:$('speed').value,minutes:$('minutes').value,muted:$('muted').checked,next:$('next').checked,finish:$('finish').value,skipDone:$('skipDone').checked,videoAuto:$('videoAuto').checked});
}
const save=()=>bg('settings',{config:settings()});
function render(d){
  const init=!state||state.platform!==d.platform||state.view!==d.view;
  if(state&&state.view!==d.view)resetPreview();
  state=d;
  $('quick').hidden=false;
  $('hold').textContent=d.held?'解除本页暂停':'暂停本页自动操作';
  $('unsupported').hidden=true;
  $('video').hidden=mode!=='video';
  $('site').textContent=d.site;
  $('aiTab').textContent=d.qa?'课程问答':'AI 逐题答题';
  $('discussion').hidden=!d.qa;
  if(init){
    for(const k of Object.keys(KF.defaults)){
      const el=$(k);if(!el)continue;if(el.type==='checkbox')el.checked=d.config[k];else el.value=d.config[k];
    }
    $('alias').value=d.alias||'';
    if(d.task){$('aiTab').click();return;}
  }
  const cap=Number($('minutes').value)*60000;
  const done=cap>0&&d.used>=cap;
  const completed=d.summary?.length&&d.summary.length===d.done&&d.config.skipDone&&!d.learn;
  $('clockLabel').textContent=cap?'今日还需播放':'今日已播放';
  $('time').textContent=KF.clock(cap?cap-d.used:d.used);
  $('total').textContent=cap?'已播 '+KF.clock(d.used)+' / 目标 '+Math.round(cap/60000)+' 分钟':d.kind+' · 不限时';
  $('bar').style.width=(cap?Math.min(100,d.used/cap*100):0)+'%';
  $('bar').parentElement.style.visibility=cap?'visible':'hidden';
  $('finishRow').hidden=!cap;
  $('pin').hidden=!d.hasCourse;
  $('pin').disabled=d.running;
  $('pin').textContent=Number.isInteger(d.pin)&&d.pin===Number($('minutes').value)?'取消记忆':'记住本课时限';
  $('live').textContent=d.running?(d.switching?'切换中':d.playing?'计时中':'已暂停'):done?'已达标':'待开始';
  $('controls').disabled=d.running;
  $('reset').disabled=d.running;
  $('aliasWrap').hidden=!d.needsAlias||d.running||!d.hasVideo;
  const list=d.rows||[];
  if(JSON.stringify(rows)!==JSON.stringify(list)){
    rows=list;
    const current=$('chapter').value||d.knownRow;
    $('chapter').replaceChildren(...list.map(x=>new Option(x.label,x.id)));
    if(list.some(x=>x.id===current))$('chapter').value=current;
  }
  $('picker').hidden=d.running||!list.length;
  const open=d.showDirectory;
  $('notice').textContent=d.note||(d.running?'仅控制当前页，可随时停止。':
    d.learn?(d.clip?'讲解片段  '+d.clip:'等待识别讲解片段'):
    completed?'已识别的 '+d.done+' 项均已完成。':
    open?'知识点学习 · '+d.entryTitle:
    d.assignment?'进入可作答页面后按本页配置解答。':
    d.blocked?'当前页不播放视频。':
    d.hasVideo?(d.config.videoAuto?'已开启视频页自动开始。':'已识别播放器，点击开始后才接管。'):
    list.length?'可选 '+list.length+' 条视频。':'请在课程中打开具体知识点或视频。');
  $('primary').textContent=d.running?'停止本页任务':open?'进入知识点学习':done?'已达标':completed?'已完成':d.learn?'开始片段学习':'开始本页学习';
  $('primary').classList.toggle('stop',d.running);
  if(d.held){
    $('notice').textContent='本页自动操作已暂停，解除后可手动开始。';
    $('primary').disabled=true;$('primary').textContent='本页已暂停';$('live').textContent='已暂停';return;
  }
  if(d.reader){
    $('notice').textContent='资料第 '+d.reader.label+' 页 · 每页 '+d.config.pageSeconds+' 秒';
    $('primary').textContent=d.reader.running?'停止自动翻页':'开始阅读资料';
    $('primary').disabled=busy;return;
  }
  $('primary').disabled=busy||(!d.running&&!open&&(done||d.blocked||completed||(!list.length&&!d.hasVideo&&!d.learn)));
}
async function refresh(){
  if(!tab||busy||mode!=='video')return;
  const k=++requestId;try{const d=await send('state');if(k===requestId&&!busy&&mode==='video')render(d);}
  catch{if(k===requestId){$('quick').hidden=true;$('video').hidden=true;$('unsupported').hidden=false;state=null;}}
}
$('overview').onclick=()=>chrome.tabs.create({url:chrome.runtime.getURL('options.html')+'?section=monitor#'+(state?.platform||'zhs')});
$('hold').onclick=guard(async()=>{
  if(!state)return;
  $('hold').disabled=true;
  try{
    const response=await send('setHold',{held:!state.held,view:state.view});
    if(response.stale)throw Error('页面已切换，请重新核对');
    state.held=response.held;
    $('hold').textContent=state.held?'解除本页暂停':'暂停本页自动操作';
    if(mode==='video')await refresh();else await updateJob();
  }finally{$('hold').disabled=false;}
});
$('settings').title='平台预设和 API 设置';
$('settings').onclick=$('taskSettings').onclick=()=>{
  const query=state?.task?'?'+new URLSearchParams({tab,view:state.view,task:state.task,site:state.platform}):'';
  chrome.tabs.create({url:chrome.runtime.getURL('options.html')+query+'#'+(state?.platform||'zhs')});
};
$('openIdeas').onclick=guard(async()=>{await send('showPanel',{ideas:true});window.close();});
$('showPanel').onclick=guard(async()=>{await send('showPanel');window.close();});
$('pin').onclick=guard(async()=>{await save();await send('pin',{remove:state.pin===settings().minutes});await refresh();});
$('reset').onclick=guard(async()=>{await bg('reset');state=null;await refresh();});
for(const k of Object.keys(KF.defaults)) if($(k))$(k).onchange=guard(async()=>{
  if(!state||state.running)return;
  state.config=await save();if(mode==='video')render(state);else{await hint();count();}
});
$('primary').onclick=guard(async()=>{
  if(!state||busy)return;
  busy=true;$('primary').disabled=true;
  try{
    if(state.running)await send('stop');
    else{
      await save();
      if(state.showDirectory)await send('openVideos',{row:$('chapter').value});
      else{
        const task=await bg('job');if(task?.busy)throw Error('请先结束本页的 AI 任务');
        await send('start',{row:$('chapter').value,alias:$('alias').value});
      }
    }
  }finally{busy=false;await refresh();}
});
function resetPreview(){
  scanned=[];drafts=[];lastJob='';jobBusy=false;
  for(const id of ['results','saved','apiHint','jobStatus'])$(id).replaceChildren();
  $('saved').hidden=true;$('preview').value='';$('preview').disabled=false;$('ask').disabled=false;
  count();
}
function switchTo(next){
  mode=next;
  $('videoTab').classList.toggle('sel',mode==='video');$('aiTab').classList.toggle('sel',mode==='ai');
  $('video').hidden=mode!=='video';$('ai').hidden=mode!=='ai';$('unsupported').hidden=true;
}
$('videoTab').onclick=guard(async()=>{switchTo('video');await refresh();});
$('aiTab').onclick=guard(async()=>{
  if(!state)throw Error('请先进入支持的课程页面');
  if(state.running)throw Error('请先停止视频任务');
  switchTo('ai');
  await hint();
  await updateJob();
  if(!$('preview').value&&!jobBusy)await scan();
});
async function hint(){
  const slot=state.config.apiSlot,api=await KFVault.get(slot);
  $('apiHint').textContent=state.config.sourceMode!=='ai'&&!state.qa?'按平台设置查询题库或 AI。工具栏内手动答题不交卷。':api?.key?'题目将逐条发送至 '+new URL(api.url).hostname+'，调用可能产生费用。':'请点右上角设置连接所选 API。可先选中文本或粘贴题目。';
}
function inputRows(){
  return $('preview').value.split(/^\s*---\s*$/m).map(s=>s.trim()).filter(Boolean)
    .map(body=>scanned.find(q=>q.body===body)||{body});
}
function count(){$('amount').textContent='共 '+inputRows().length+' 题 · 用一行 --- 分隔';}
async function scan(){
  if(state.qa){
    const qa=await send('discussion');
    if(qa?.scope!==state.qa.scope)throw Error('课程已变，请重新打开扩展');
    $('myReplies').textContent=qa.count;$('myAsks').textContent=qa.askCount;$('skip').textContent=qa.duplicates;
    $('openIdeas').hidden=qa.detail||!!state.claimed;
    await loadDrafts();
    const done=new Set(drafts.map(x=>textKey(x.body)));
    scanned=qa.questions.filter(q=>!done.has(textKey(q.body))).slice(0,KF.policy(state.config,state.task).limit);
    $('preview').placeholder='没有识别到新问题，可切换列表后重新识别，或粘贴问题。';
  }else scanned=(await send('questions')).slice(0,KF.policy(state.config,state.task).limit);
  $('preview').value=scanned.map(q=>q.body).join('\n---\n');count();
}
const textKey=KF.questionKey;
async function loadDrafts(){
  drafts=await bg('library');$('draftNum').textContent=drafts.length;
  $('saved').replaceChildren();
  if(!drafts.length)$('saved').textContent='本课还没有草稿';
  for(const x of drafts){
    const item=document.createElement('details'), title=document.createElement('summary'),p=document.createElement('p');
    title.textContent=x.body;p.textContent=x.answer;
    const copy=document.createElement('button');copy.textContent='复制草稿';
    copy.onclick=guard(async()=>{await navigator.clipboard.writeText(x.answer);copy.textContent='已复制';});
    item.append(title,p,copy);$('saved').append(item);
  }
}
$('library').onclick=guard(async()=>{await loadDrafts();$('saved').hidden=!$('saved').hidden;});
$('forget').onclick=guard(async()=>{
  if(!confirm('清除本课程在当前浏览器会话中的所有草稿？'))return;
  await bg('forget');await bg('clear');await scan();await updateJob();
});
$('scan').onclick=guard(scan);$('preview').oninput=count;
$('erase').onclick=guard(async()=>{await bg('clear');scanned=[];$('preview').value='';count();await updateJob();});
function drawResults(job){
  const container=$('results');container.replaceChildren();
  (job?.results||[]).forEach((row,i)=>{
    const a=document.createElement('article');
    const add=(tag,value)=>{const el=document.createElement(tag);el.textContent=value;a.append(el);return el;};
    add('small',(i+1)+'. '+row.body.slice(0,130));
    add('strong',row.answer);
    if(!row.usable){
      add('small',row.reason||'未获得可靠答案，请在页面浮窗重试');
      container.append(a);return;
    }
    const copy=add('button',state.qa?'复制草稿':'复制答案');
    copy.onclick=guard(async()=>{await navigator.clipboard.writeText(row.answer);copy.textContent='已复制';});
    if(row.filled)add('small','已填入，请核对');else if(row.ref && row.fillable!==false){
      const fill=add('button',row.filled===false?'重试填入':'填入本题');
      fill.onclick=guard(async()=>{if(await send('fill',{...row,expectedView:job.view})!==true)throw Error('尚未核对填入状态');fill.disabled=true;fill.textContent='已填入，请核对';});
    }
    container.append(a);
  });
}
async function updateJob(){
  const current=await send('view');
  if(!state||current!==state.view){resetPreview();switchTo('video');state=null;await refresh();return;}
  const restriction=await send('restriction');
  state.held=await send('holdStatus');
  $('hold').textContent=state.held?'解除本页暂停':'暂停本页自动操作';
  $('results').hidden=!!restriction;
  if(restriction){
    $('ask').disabled=true;$('scan').disabled=true;$('preview').disabled=true;
    $('jobStatus').textContent=restriction;$('apiHint').textContent='';return;
  }
  const job=await bg('job');
  if(!state||current!==state.view)return;
  $('ask').disabled=false;
  jobBusy=!!job?.busy;

  $('ask').textContent=jobBusy?'停止后续请求':state.qa?'逐题生成草稿':'开始逐题答题';
  $('ask').classList.toggle('stop',jobBusy);$('preview').disabled=jobBusy;$('scan').disabled=jobBusy;
  const solved=job?.results.filter(q=>q.usable&&q.filled!==false).length||0;
  const retry=job?job.results.length-solved:0;
  $('jobStatus').textContent=job?((jobBusy?'处理中 ':'已解答 ')+solved+' / '+job.total+(retry?' · '+retry+' 题需核对':'')+'  '+(job.error||'')):'';
  const signature=JSON.stringify(job);
  if(lastJob!==signature){drawResults(job);lastJob=signature;if(state.qa)await loadDrafts();}
}
$('ask').onclick=guard(async()=>{
  if(jobBusy){await bg('cancel');await updateJob();return;}
  const questions=inputRows();
  if(!questions.length)throw Error('请先粘贴或识别题目');
  $('ask').disabled=true;
  bg('ask',{questions}).catch(e=>warn(e.message)).finally(()=>{$('ask').disabled=false;updateJob();});
  setTimeout(()=>{$('ask').disabled=false;updateJob();},250);
});
(async()=>{
  const [t]=await chrome.tabs.query({active:true,currentWindow:true});
  tab=t?.id;
  await refresh();
  setInterval(()=>{if(mode==='video')refresh();else updateJob().catch(()=>{});},900);
})();
