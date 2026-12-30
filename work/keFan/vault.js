/* 凭据只供扩展自己的设置页、工具栏和服务工作线程使用。不在课程页面加载。 */
(() => {
  const utf8=new TextEncoder(),decoder=new TextDecoder();
  const slotName=k=>/^api(?:\.(?:zhs|cx|ykt|icve|mooc))?$/.test(k)?'host.'+k:
    /^bank\.(?:zhs|cx|ykt|icve|mooc)$/.test(k)?k:null;
  const dbName='hexagon-connections';
  function open(){
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open(dbName,1);
      req.onupgradeneeded=()=>req.result.createObjectStore('secrets');
      req.onerror=()=>reject(Error('无法打开本机密钥库'));
      req.onsuccess=()=>resolve(req.result);
    });
  }
  async function access(mode,run){
    const db=await open();
    try{
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction('secrets',mode),req=run(tx.objectStore('secrets'));
        tx.oncomplete=()=>resolve(req.result);
        tx.onabort=()=>reject(Error('本机密钥库读写失败，检查磁盘空间和浏览器设置'));
      });
    }finally{db.close();}
  }
  const params=(id,iv)=>({name:'AES-GCM',iv,additionalData:utf8.encode(id)});
  async function encrypt(slot,entry,id){
    const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const data=await crypto.subtle.encrypt(params(slot+':'+id,iv),key,utf8.encode(JSON.stringify(entry)));
    await access('readwrite',s=>s.put({key,iv,data},id));
  }
  async function get(slot){
    const name=slotName(slot);
    if(!name)throw Error('连接名称无效');
    const meta=(await chrome.storage.local.get(name))[name];
    if(!meta?.savedId){
      const value=(await chrome.storage.session.get(slot))[slot];
      if(value)return value;
      return meta?.provider==='icodef'?meta:null;
    }
    try{
      const {key,iv,data}=await access('readonly',s=>s.get(meta.savedId));
      const raw=await crypto.subtle.decrypt(params(slot+':'+meta.savedId,iv),key,data);
      const item=JSON.parse(decoder.decode(raw));
      if(item.url!==meta.url||item.model!==meta.model||item.provider!==meta.provider)throw Error();
      return item;
    }catch{throw Error('无法读取原连接。可重新保存或从六边形备份导入');}
  }
  async function update(slot,entry,preserveSession=false){
    const name=slotName(slot);
    if(!name)throw Error('连接名称无效');
    // 先提交新记录再切换指针。未完成保存时，原连接仍可读。
    const local=chrome.storage.local,old=(await local.get(name))[name];
    const id=crypto.randomUUID();
    if(entry){
      const {url,model,provider}=entry;
      await encrypt(slot,entry,id);
      const meta=provider?{provider,url}:{url,model};
      try{
        await local.set({[name]:{...meta,savedId:id}});
      }catch(e){
        await access('readwrite',s=>s.delete(id)).catch(()=>{});
        throw e;
      }
      if(!preserveSession)await chrome.storage.session.remove(slot);
    }else{
      await chrome.storage.session.remove(slot);
      await local.remove(name);
    }
    if(old?.savedId)await access('readwrite',s=>s.delete(old.savedId));
  }
  globalThis.KFVault={get,update};
})();
