/* Shared foreground and page guards for top documents and course frames. */
(() => {
  if (globalThis.KFView) return;
  function visible(el) {
    if (!el?.isConnected || !el.ownerDocument?.defaultView ||
        el.closest('[hidden],[inert],[aria-hidden="true"]') || !el.getClientRects().length) return false;
    if (typeof el.checkVisibility === 'function') {
      return el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true,opacityProperty:true,visibilityProperty:true});
    }
    const host=el.ownerDocument.defaultView;
    for(let node=el;node;node=node.parentElement){
      const style=host.getComputedStyle(node);
      if (style.visibility==='hidden'||style.visibility==='collapse'||style.display==='none'||style.opacity==='0')return false;
    }
    return true;
  }
  // Input elements hidden intentionally by label-based widgets have no box.
  // Use the associated label for those controls only, never a hidden row.
  function renderedField(input,label){
    return visible(input)||!!(input?.isConnected&&label&&label.contains(input)&&
      !input.closest('[hidden],[inert],[disabled][aria-hidden=true]')&&visible(label));
  }
  function verification(){
    if(document.prerendering)return '页面尚未激活，已暂停';
    const selectors='.yidun_popup,.yidun_modal,.face-recognition,.verify-dialog,.bannedOv-dialog,.abnormal-dialog,[data-verification-active="true"]';
    for(const el of document.querySelectorAll(selectors+',.el-message-box,[role=dialog],.ant-modal-content,.el-dialog')){
      if(visible(el)&&(el.matches(selectors)||/请完成(?:安全|身份|滑块|人脸)?验证|人脸识别|身份核验|扫码核验|请进行(?:人脸|身份)验证/.test(el.innerText||'')))
        return '页面正在验证身份或安全状态，请本人处理';
    }
    return '';
  }
  function blockedControls(){
    return verification()||([...document.querySelectorAll('dialog[open],[role=alertdialog],.el-message-box,.ant-modal-confirm')]
      .some(visible)?'请先处理页面弹窗':'');
  }
  // Avoid interpreting transparent preloaded frames as the user's current player or questionnaire.
  let inViewport=null;
  if(window!==top&&typeof IntersectionObserver!=='undefined'&&document.documentElement){
    const observer=new IntersectionObserver(([entry])=>{
      inViewport=!!entry?.isIntersecting&&entry.intersectionRect.width>0&&entry.intersectionRect.height>0;
    });
    observer.observe(document.documentElement);
  }
  function frameActive(){
    if(window===top)return true;
    if(!innerWidth||!innerHeight||document.prerendering)return false;
    const owner=window.frameElement;
    if(owner&&!visible(owner))return false;
    return inViewport!==false;
  }
  function hasDraft(){
    // Check for work locally; send only a yes/no answer, never draft text.
    const selectors='textarea,[contenteditable=true],[contenteditable=""],[contenteditable=plaintext-only],[role=textbox],input:not([type]),input[type=text]';
    for(const e of document.querySelectorAll(selectors)){
      if(!visible(e)||e.readOnly||e.disabled||e.closest('[role=search],[aria-readonly=true],.search-box'))continue;
      if(document.activeElement===e)return true;
      if(String(e.value??e.innerText??'').replace(/[\u200b-\u200f\ufeff]/g,'').trim())return true;
      if(e.querySelector('img,svg,video,canvas'))return true;
    }
    return false;
  }
  globalThis.KFView={visible,renderedField,verification,blockedControls,frameActive,hasDraft};
})();
