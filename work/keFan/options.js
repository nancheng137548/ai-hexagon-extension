'use strict';
const $=id=>document.getElementById(id);
let previous='',presetEpoch=0,connectionEpoch=0,retained=null,importing=false;
let site=Object.hasOwn(KF.names,location.hash.slice(1))?location.hash.slice(1):'zhs';
const originPage=new URLSearchParams(location.search);
const slot=()=>$('connection').value;
async function showPreset(){
  const id=++presetEpoch,platform=site,key='preset.'+platform;
  $('savePreset').disabled=true;
  const raw=(await chrome.storage.local.get(key))[key];
  if(platform!==site||id!==presetEpoch)return;
  let values,warning='';
  try{values=KF.validate(raw||KF.defaults);}
  catch{values=KF.defaults;warning='预设数值不完整，已临时载入默认值。检查后可重新保存。';}
  $('savePreset').disabled=false;
  for(const name in KF.defaults){
    const el=$(name);
    if(el.type==='checkbox')el.checked=values[name];else el.value=values[name];
  }
  $('qaDefaults').hidden=site!=='zhs';$('resumeRow').hidden=site!=='zhs';
  loadHistory();
  $('feedback').textContent=warning;
  $('savePreset').textContent='保存'+KF.names[site]+'预设';
  for(const button of document.querySelectorAll('[data-site]'))button.classList.toggle('sel',button.dataset.site===site);
  $('connection').value=values.apiSlot;await load();
}
for(const button of document.querySelectorAll('[data-site]'))button.onclick=()=>{
  site=button.dataset.site;location.hash=site;showPreset();toolsRefresh();
};
$('preset').onsubmit=async e=>{
  e.preventDefault();
  const input={},targetSite=site;
  if($('savePreset').disabled)return;
  for(const name in KF.defaults){const el=$(name);input[name]=el.type==='checkbox'?el.checked:el.hasAttribute('data-mode')?el.value==='true':el.value;}
  try{
    await chrome.storage.local.set({['preset.'+targetSite]:KF.validate(input)});
    if(site!==targetSite)return;
    const fromTab=originPage.get('tab');
    let applied=false;
    if(fromTab&&originPage.get('site')===site){
      const reply=await chrome.runtime.sendMessage({kind:'applyTaskDefaults',tab:Number(fromTab),view:originPage.get('view'),platform:site});
      applied=reply?.data===true;
    }
    $('feedback').textContent=KF.names[site]+(applied?'默认设置已保存，已同步当前任务。':'默认设置已保存，新标签页将自动使用。');
  }catch(e){$('feedback').textContent=e.message;}
};
$('apiSlot').onchange=()=>{$('connection').value=$('apiSlot').value;load();};
$('connection').onchange=load;
async function load(){
  const k=slot(),rev=++connectionEpoch;
  previous='';retained=null;$('form').reset();$('status').textContent='';
  $('key').placeholder='保存在此浏览器中';
  const name='host.'+k,host=(await chrome.storage.local.get(name))[name];
  let api,warning='';
  try{api=await KFVault.get(k);}catch(e){warning=e.message;}
  if(slot()!==k||rev!==connectionEpoch)return;
  if(api||host){
    $('endpoint').value=(api||host).url;
    $('model').value=(api||host).model;
    previous=new URL((api||host).url).origin+'/*';
    if(api){
      retained=api;
      $('key').placeholder='已保存，留空沿用';
      $('status').textContent=host?.savedId?'已保存在此浏览器，重载后仍可用。':'本次会话已连接，请保存以便重启后继续使用。';
    }else $('status').textContent=warning||'仅保留了地址和模型。可以从六边形备份恢复密钥。';
  }
}
function address(value){
  let u;
  try{u=new URL(value.trim());}catch{throw Error('请检查 HTTPS 接口地址');}
  if(u.protocol!=='https:'||u.username||u.password||u.hash||u.search)
    throw Error('请输入不含账号、密钥和查询参数的 HTTPS 地址');
  u.pathname=u.pathname.replace(/\/+$/,'');
  if(/^\/$/.test(u.pathname))u.pathname='/v1/chat/completions';
  else if(/\/v\d+$/.test(u.pathname))u.pathname+='/chat/completions';
  return u;
}
$('importBackup').onclick=()=>$('backupFile').click();
$('backupFile').onchange=async()=>{
  const file=$('backupFile').files[0];if(!file||importing)return;
  const rev=++connectionEpoch,target=slot();importing=true;
  $('backupFile').value='';
  try{
    const data=await KFRestore.fromFile(file),u=address(data.url);
    if(target!==slot()||rev!==connectionEpoch)return;
    retained={...data,url:u.href};
    $('endpoint').value=u.href;$('model').value=data.model;$('key').value='';
    $('key').placeholder='已读取备份中的密钥';
    $('status').textContent='已读取备份，尚未保存。请核对 '+u.hostname+' 和模型，再点“授权并保存”。';
  }catch{
    if(rev===connectionEpoch)$('status').textContent='未能读取六边形配置，请检查备份和接口地址。原连接未改变。';
  }finally{importing=false;}
};
async function releaseOld(origin){
  if(!origin)return;
  const all=await chrome.storage.local.get(null);
  if(!Object.entries(all).some(([k,v])=>{
    if(!k.startsWith('host.')&&!k.startsWith('bank.'))return false;
    try{return new URL(v.url).origin+'/*'===origin;}catch{return false;}
  }))
    await chrome.permissions.remove({origins:[origin]}).catch(()=>{});
}
$('endpoint').addEventListener('input',()=>{connectionEpoch++;retained=null;$('key').value='';$('key').placeholder='地址更改后请重新输入密钥';$('status').textContent='';});
for(const id of ['key','model'])$(id).addEventListener('input',()=>{connectionEpoch++;});
$('form').onsubmit=async e=>{
  e.preventDefault();
  try{
    const rev=connectionEpoch,old=previous;
    const u=address($('endpoint').value);
    const origin=u.origin+'/*',model=$('model').value.trim(),target=slot();
    const key=$('key').value.trim()||(retained?.url===u.href?retained.key:'');
    if(!model||!key)throw Error('请填写模型和密钥');
    if(!await chrome.permissions.request({origins:[origin]}))throw Error('未授权该域名，原设置未改变');
    if(target!==slot()||rev!==connectionEpoch)throw Error('所选连接或输入已改变，请重新保存');
    await KFVault.update(target,{url:u.href,key,model});
    if(old&&old!==origin)await releaseOld(old);
    if(slot()!==target||rev!==connectionEpoch)return;
    previous=origin;$('endpoint').value=u.href;
    showTemporary().catch(()=>{});
    retained={url:u.href,key,model};$('key').value='';$('key').placeholder='已保存，留空沿用';
    $('status').textContent='已保存在此浏览器，重载后仍可用。';
  }catch(e){$('status').textContent=e.message;}
};
$('delete').onclick=async()=>{
  const target=slot(),old=previous,rev=++connectionEpoch;
  await KFVault.update(target,null);showTemporary().catch(()=>{});
  await releaseOld(old);
  if(slot()!==target||rev!==connectionEpoch)return;
  retained=null;previous='';$('form').reset();$('key').placeholder='保存在此浏览器中';$('status').textContent='连接已清除。';
};
let entries=[];
async function loadHistory(clear=false){
  const platform=site;
  const reply=await chrome.runtime.sendMessage({kind:'activity',platform,clear});
  if(site!==platform)return;
  const wrap=$('historyList');wrap.replaceChildren();
  entries=reply?.data||[];
  $('activityTitle').textContent=KF.names[platform]+' · 运行日志（'+entries.length+'）';
  $('historyExport').disabled=$('historyClear').disabled=!entries.length;
  if(!entries.length)wrap.textContent='暂无记录';
  for(const event of entries){
    const row=document.createElement('article'),info=document.createElement('small');
    const stamp=new Date(event.at).toLocaleString('zh-CN',{hour12:false});
    info.textContent=stamp+' · 标签 '+event.tab+' · '+event.kind;
    row.className=event.level;row.append(info,event.detail);wrap.append(row);
  }
}
$('historyExport').onclick=()=>KF.exportLog(entries);
$('historyClear').onclick=()=>{if(confirm('确认清空本机的'+KF.names[site]+'运行日志？'))loadHistory(true);};
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area==='local'&&changes['activity.v1']&&!document.hidden)loadHistory();
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)loadHistory();});
showPreset().then(()=>{
  if(originPage.get('section')==='monitor')$('monitor').scrollIntoView({block:'center'});
  if(originPage.has('task'))$(originPage.get('task')==='qa'?'qaDefaults':'tasksHeading').scrollIntoView({block:'center'});
});

// 旧版本将连接留在 storage.session。更新文件后、重载前可在原扩展的设置页保留这些连接。
async function temporarySlots(){
  const slots=['api',...Object.keys(KF.names).flatMap(site=>['api.'+site,'bank.'+site])];
  const data=await chrome.storage.session.get(slots);
  const result=[];
  for(const slot of slots){
    const item=data[slot],bank=slot.startsWith('bank.');
    if(!item?.url||typeof item.key!=='string'||!item.key.trim()||(!bank&&!item.model))continue;
    if(bank&&!['n1t','custom'].includes(item.provider))continue;
    const name=bank?slot:'host.'+slot;
    const saved=(await chrome.storage.local.get(name))[name];
    if(saved?.savedId||saved?.url&&saved.url!==item.url)continue;
    try{if(address(item.url).protocol!=='https:')continue;}catch{continue;}
    result.push({slot,entry:{url:item.url,key:item.key,...(bank?{provider:item.provider}:{model:item.model})}});
  }
  return result;
}
async function showTemporary(){
  const entries=await temporarySlots();
  $('temporary').hidden=!entries.length;
  $('temporaryInfo').textContent='检测到 '+entries.length+' 条仅在本次会话中保留的连接。重载前可加密保留在当前浏览器，无需重新输入。';
}
$('preserve').onclick=async()=>{
  const b=$('preserve');b.disabled=true;
  try{
    const entries=await temporarySlots();
    for(const {slot,entry} of entries){
      const check=(await chrome.storage.session.get(slot))[slot];
      if(!check||check.url!==entry.url||check.key!==entry.key||check.model!==entry.model||check.provider!==entry.provider)
        throw Error('连接已更改，请重新核对。');
      await KFVault.update(slot,entry,true);
      const read=await KFVault.get(slot);
      if(read?.key!==entry.key||read.url!==entry.url)throw Error('未确认连接已保存，暂勿重载。');
    }
    await showTemporary();await load();
    $('feedback').textContent='已在本机保存并核对 '+entries.length+' 条连接。没有发起 API 请求。';
  }catch{
    $('feedback').textContent='连接未全部保存，请保留当前会话并重试。';
  }finally{b.disabled=false;}
};
showTemporary().catch(()=>{});
