/* 设置页的可选权限、题库自测和任务中心。 */
for(const button of document.querySelectorAll('[data-jump]'))button.onclick=()=>$(button.dataset.jump).scrollIntoView({block:'start'});
let bankEpoch=0;
const extraPlatforms={mooc:'https://*.icourse163.org/*',icve:'https://*.icve.com.cn/*'};
function bankFields(){
  $('bankURLBox').hidden=$('provider').value!=='custom';
  $('bankKeyBox').hidden=!['n1t','custom'].includes($('provider').value);
}
async function usage(){
  const platform=site,name='usage.'+platform;
  const summary=(await chrome.storage.session.get(name))[name];
  if(platform!==site)return;
  $('usage').textContent=summary?'本次会话 · 题库命中 '+summary.hits+' / '+summary.queries+' · 缓存复用 '+summary.cache+' 次 · AI 请求 '+summary.requests+' 次 · 已报告 '+summary.tokens+' tokens'+(summary.unknown?'（另有 '+summary.unknown+' 次未报告用量）':''):'本平台暂无本次会话的调用记录。';
}
$('forgetCache').onclick=async()=>{
  const target=site;
  const keys=Object.keys(await chrome.storage.session.get(null)).filter(k=>k.startsWith('choice.'+target+'.'));
  if(keys.length)await chrome.storage.session.remove(keys);
  $('bankStatus').textContent='已清除 '+keys.length+' 条选择题缓存。';
};
chrome.storage.onChanged.addListener((changes,area)=>{if(area==='session'&&changes['usage.'+site])usage();});
async function toolsRefresh(){
  usage();
  const target=site,extra=extraPlatforms[target],epoch=++bankEpoch;
  $('extraSite').hidden=!extra;$('extraStatus').textContent='';
  $('bankSite').textContent=KF.names[target];
  $('provider').value='';$('bankURL').value='';$('bankKey').value='';bankFields();
  const k='bank.'+target,data=await KFVault.get(k).catch(()=>null)||(await chrome.storage.local.get(k))[k];
  if(target!==site||epoch!==bankEpoch)return;
  if(data){
    $('provider').value=data.provider;$('bankURL').value=data.url||'';$('bankKey').value='';$('bankKey').placeholder=data.key?'已保存，留空沿用':'';
    $('bankStatus').textContent=data.provider==='n1t'&&!data.key?'请重新填写题库密钥。':'本平台已保存题库配置。';
  }else $('bankStatus').textContent='尚未连接题库。';
  bankFields();
  if(extra){
    const ok=await chrome.permissions.contains({permissions:['scripting'],origins:[extra]});
    const items=ok?await chrome.scripting.getRegisteredContentScripts({ids:['kf-'+target+'-top']}):[];
    if(site!==target)return;
    $('extraSite').textContent=(items.length?'停用':'授权启用')+KF.names[target];
    $('extraSite').dataset.active=items.length?'yes':'no';
    $('extraStatus').textContent='试验性适配。启用后请刷新此平台已有页面。';
  }
}
$('extraSite').onclick=async()=>{
  const target=site,origin=extraPlatforms[target],ids=['kf-'+target+'-top','kf-'+target+'-frame'];
  if(!origin)return;
  try{
    if($('extraSite').dataset.active==='yes'){
      await chrome.scripting.unregisterContentScripts({ids});
      await chrome.permissions.remove({origins:[origin]});
    }else{
      if(!await chrome.permissions.request({permissions:['scripting'],origins:[origin]}))throw Error('未授权');
      await chrome.scripting.registerContentScripts(chrome.runtime.getManifest().content_scripts.map((script,i)=>({
        id:ids[i],matches:[origin],allFrames:!!i,js:script.js,runAt:'document_idle',persistAcrossSessions:true
      })));
    }
    await toolsRefresh();
  }catch(e){$('extraStatus').textContent=e.message;}
};
$('provider').onchange=()=>{bankEpoch++;$('bankKey').value='';bankFields();};
$('bankURL').oninput=()=>{bankEpoch++;$('bankKey').value='';};
$('bankKey').oninput=()=>bankEpoch++;
$('saveBank').onclick=async()=>{
  const target=site,k='bank.'+target,provider=$('provider').value,epoch=bankEpoch;
  const saved=chrome.storage.local.get(k);
  try{
    if(!provider){
      const old=(await saved)[k];
      await KFVault.update(k,null);
      if(old?.url)await releaseOld(new URL(old.url).origin+'/*');
      if(target!==site||epoch!==bankEpoch)return;
      $('bankStatus').textContent='已清除本平台题库连接。';return;
    }
    let key=provider==='icodef'?'':$('bankKey').value.trim();
    const url=new URL(({icodef:'https://cx.icodef.com/v2/answer',n1t:'https://tk.n1t.cn/api/search.php'})[provider]||$('bankURL').value.trim());
    if(url.protocol!=='https:'||url.username||url.password||url.hash||url.search)throw Error('请填不带参数或凭据的 HTTPS 地址');
    if(!await chrome.permissions.request({origins:[url.origin+'/*']}))throw Error('未授权查询域名');
    if(target!==site||epoch!==bankEpoch||provider!==$('provider').value)throw Error('平台或题库已切换，请重新保存');
    const old=(await saved)[k];
    if(!key&&provider!=='icodef'){
      const prior=await KFVault.get(k);
      if(prior?.url===url.href&&prior.provider===provider)key=prior.key||'';
    }
    if(provider==='n1t'&&!key)throw Error('N1 需要独立的题库密钥。');
    if(target!==site||epoch!==bankEpoch)throw Error('平台或题库已切换，请重新保存');
    await KFVault.update(k,{provider,url:url.href,key});
    if(target===site&&epoch===bankEpoch){$('bankKey').value='';$('bankKey').placeholder=key?'已保存，留空沿用':'';}
    if(old?.url&&new URL(old.url).origin!==url.origin)await releaseOld(new URL(old.url).origin+'/*');
    if(target!==site||epoch!==bankEpoch)return;
    $('bankStatus').textContent='已连接。请在左侧设置查询顺序并保存预设。';
  }catch(e){$('bankStatus').textContent=e.message;}
};
$('testBank').onclick=async()=>{
  const platform=site;
  $('testBank').disabled=true;$('bankStatus').textContent='正在用自拟题检查接口…';
  try{
    const r=await chrome.runtime.sendMessage({kind:'bankTest',platform});
    if(site===platform)$('bankStatus').textContent=r.error||r.data;
  }finally{$('testBank').disabled=false;}
};
let currentTabs=[],monitorVersion=0;
async function setHold(tab,view,held){
  const result=await chrome.tabs.sendMessage(tab,{cmd:'setHold',held,view},{frameId:0}).catch(()=>null);
  return result?.held===held;
}
const getStates=async()=>{
  const rev=++monitorVersion;
  const nextTabs=[];
  const wrap=$('liveTabs');
  const tabs=await chrome.tabs.query({});
  const rows=await Promise.all(tabs.map(async t=>{
    try{
      const state=await chrome.tabs.sendMessage(t.id,{cmd:'monitor'},{frameId:0});
      if(!state?.platform)return;
      const line=document.createElement('article');
      const title=document.createElement('div');
      title.textContent=KF.names[state.platform]+' · '+state.label;
      const tag=document.createElement('small');tag.textContent='标签 '+state.tag;
      title.append(tag);
      line.append(title);
      const go=document.createElement('button');go.textContent='定位';
      go.onclick=async()=>{await chrome.tabs.update(t.id,{active:true});await chrome.windows.update(t.windowId,{focused:true});};
      line.append(go);
      if(!state.held)nextTabs.push([t.id,state.view]);
      {
        const stop=document.createElement('button');stop.textContent=state.held?'解除暂停':state.active?'停止本页':'暂停本页';
        stop.onclick=async()=>{
          stop.disabled=true;
          const ok=await setHold(t.id,state.view,!state.held);
          $('tabNotice').textContent=!ok?'页面已变化，未操作该标签':state.held?'已解除暂停，请在原标签手动继续。':'已停止并暂停该标签页。';
          await getStates();
        };line.append(stop);
      }
      return line;
    }catch{}
  }));
  if(rev!==monitorVersion)return;
  currentTabs=nextTabs;
  $('pauseTabs').disabled=!currentTabs.length;
  wrap.replaceChildren(...rows.filter(Boolean));
  if(!wrap.children.length)wrap.textContent='暂无已连接的课程页面';
};
$('pauseTabs').onclick=async()=>{
  const targets=currentTabs.slice();
  $('pauseTabs').disabled=true;
  const results=await Promise.all(targets.map(([t,view])=>setHold(t,view,true)));
  const count=results.filter(Boolean).length;
  $('tabNotice').textContent='已暂停 '+count+' 页'+(count<targets.length?'，页面已变化或未响应 '+(targets.length-count)+' 页':'')+'。不会关闭标签。';
  await getStates();
};
$('refreshTabs').onclick=getStates;
toolsRefresh();getStates();
document.addEventListener('visibilitychange',()=>{if(!document.hidden)getStates();});
