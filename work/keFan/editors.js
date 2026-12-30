/* 只对当前题目中的可编辑区域操作。富文本一律写入纯文本。 */
(() => {
  if(globalThis.KFEditors)return;
  const visible=KFView.visible;
  const fields='textarea,[contenteditable="true"],[contenteditable=""],[contenteditable="plaintext-only"],input.blank,input.fillAnswer,.fillAnswer input[type=text],.blank-item input[type=text],input[data-blank],.fill-blank input[type=text],.Cy_ulTk input[type=text]';
  const nodes=root=>{
    const list=[];
    for(const el of root.querySelectorAll(fields+',iframe')){
      if(!visible(el)||el.parentElement?.closest('[contenteditable=true]'))continue;
      if(el.tagName!=='IFRAME'){list.push(el);continue;}
      try{
        const d=el.contentDocument;
        if(d?.body&&(d.body.isContentEditable||d.designMode==='on'))list.push(d.body);
      }catch{}
    }
    return list;
  };
  const native=e=>e.matches('input,textarea');
  function value(e){
    return (native(e)?e.value:e.innerText||e.textContent||'').replace(/[\u200b-\u200f\ufeff]/g,'').replace(/\r/g,'').trim();
  }
  function allowed(e){
    if(!visible(e)||e.matches(':disabled,[readonly],[aria-readonly=true]')||e.closest('[inert],[aria-disabled=true],[oncopy],[onpaste],[onbeforepaste],[data-no-paste],[data-disable-paste]')||e.onpaste||e.oncopy)return false;
    if(e.ownerDocument!==document&&!visible(e.ownerDocument.defaultView.frameElement))return false;
    if(native(e))return e.type==='text'||e.tagName==='TEXTAREA';
    return e.isContentEditable&&!e.querySelector('img,video,iframe,table,canvas,svg,math,[contenteditable=false]');
  }
  async function write(fields,answers,guard,allowAutoFocus=false,initial=null){
    if(!fields.length||fields.length!==answers.length)throw Error('答案与答题框数量不一致');
    const ready=(f,i)=>allowed(f)&&value(f)===(initial?.[i]??'')&&(allowAutoFocus||f.ownerDocument.activeElement!==f||f.ownerDocument!==document&&document.activeElement!==f.ownerDocument.defaultView.frameElement)&&typeof answers[i]==='string'&&answers[i].trim()&&
      !(f.tagName==='INPUT'&&answers[i].includes('\n'))&&!(f.maxLength>=0&&answers[i].length>f.maxLength);
    if(!guard()||!fields.every(ready))throw Error('输入框已有内容或不可写，请核对');
    const emit=(f,i,type)=>f.dispatchEvent(new f.ownerDocument.defaultView.InputEvent(type,{bubbles:true,cancelable:type==='beforeinput',data:answers[i],inputType:'insertText'}));
    for(let i=0;i<fields.length;i++)if(!emit(fields[i],i,'beforeinput'))throw Error('页面未允许输入');
    if(!fields.every(ready)||!guard())throw Error('答题框已变化');
    for(const [i,f] of fields.entries()){
      if(!ready(f,i)||!guard())throw Error('页面已变化，停止填写');
      const body=answers[i];
      if(native(f))f.value=body;
      else{
        const d=f.ownerDocument,content=d.createDocumentFragment();
        for(const [j,line] of body.split('\n').entries()){
          if(j)content.append(d.createElement('br'));
          content.append(d.createTextNode(line));
        }
        f.replaceChildren(content);
      }
      emit(f,i,'input');
      f.dispatchEvent(new f.ownerDocument.defaultView.Event('change',{bubbles:true}));
    }
    await new Promise(ok=>setTimeout(ok,180));
    if(!fields.every((f,i)=>visible(f)&&value(f)===answers[i].trim()))throw Error('未确认页面保存了完整正文');
    return true;
  }
  const ids=new WeakMap();
  function images(root){
    return [...root.querySelectorAll('img,canvas')].filter(e=>visible(e)&&e.width>=16&&e.height>=12&&
      !e.closest('[contenteditable],.avatar,.toolbar,.edui-toolbar,.answer-analysis,[role=toolbar],button,.icon,.user-info')&&!/avatar|emoji|loading\.gif/i.test(e.getAttribute('class')||''));
  }
  function fingerprint(list){
    return list.map(e=>{
      const signature=[e.currentSrc||e.src||'',e.naturalWidth||e.width,e.naturalHeight||e.height].join('|');
      const old=ids.get(e);
      if(old?.signature!==signature)ids.set(e,{signature,id:crypto.randomUUID()});
      return ids.get(e).id;
    }).join('.');
  }
  function encode(list){
    if(!list.length||list.length>6)throw Error('图片未就绪或超过每题 6 张的限制');
    let size=0;
    return list.map(el=>{
      const w=el.naturalWidth??el.width,h=el.naturalHeight??el.height;
      if(!w||!h)throw Error('图片尚未就绪');
      const scale=Math.min(1,1152/Math.max(w,h)),c=document.createElement('canvas');
      c.width=Math.max(1,Math.round(w*scale));c.height=Math.max(1,Math.round(h*scale));
      const ctx=c.getContext('2d');
      ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(el,0,0,c.width,c.height);
      let data;try{data=c.toDataURL('image/png');}catch{throw Error('图片跨域不可读，请手动核对');}
      size+=data.length;
      if(size>3500000)throw Error('图片体积过大，请手动核对');
      return data;
    });
  }
  async function contentTag(data){
    if(!data.length)return '';
    const tags=await Promise.all(data.map(async url=>{
      const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(url));
      return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
    }));
    return tags.join('.');
  }
  globalThis.KFEditors={nodes,value,allowed,write,images,fingerprint,encode,contentTag};
})();
