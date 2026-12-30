/* 共享课问答：按正文、课程和问题编号核验后处理。 */
(() => {
  const context=()=>{
    if(location.hostname!=='qah5.zhihuishu.com'||!location.pathname.endsWith('/qa.html'))return null;
    const match=location.hash.match(/^#\/web\/(home|questionDetail)\/([^/?#]+)(?:\/([^/?#]+))?\/?(?:\?[^#]*)?$/);
    if(!match||(match[1]==='questionDetail')!==!!match[3])return null;
    const recruit=new URLSearchParams(location.hash.split('?')[1]||'').get('recruitId')||'';
    return {scope:match[2]+'/'+recruit,detail:match[1]==='questionDetail',qid:match[3]||''};
  };
  const tidy=s=>String(s||'').replace(/\s+/g,' ').trim();
  const text=e=>tidy(e?.innerText||e?.textContent);
  const key=KF.questionKey;
  // The Q&A site can refresh its VNK parameter after rendering the same list.
  // Keep task identity stable, but never merge two courses or two detail pages.
  function route(){
    if(!context())return location.href;
    const url=new URL(location.href);
    const [path,params='']=url.hash.split('?');
    const query=new URLSearchParams(params);
    query.delete('VNK');url.searchParams.delete('VNK');
    url.hash=path+(query.size?'?'+query:'');
    return url.href;
  }
  const visible=KFView.visible;
  function title(row,detail){
    if(!visible(row)||/课程问答小助手|智慧树官方服务/.test(text(row).slice(0,60)))return '';
    const skip=/^(章节讨论|[0-9.万wW+]+\s*(回答|围观|评论)|\d{1,2}月\d{1,2}日|[+ ]*围观|我来回答|写回答|发布回答)/;
    const valid=t=>t.length>=4 && t.length<=1500&&!skip.test(t)&&!/([\d+]回答|章节讨论|我的回答)/.test(t);
    const body='.question-title,.questionTitle,.question-name,.question-content,.question-text,[class*="questionTitle"]';
    const metadata='.author,.user-name,.user-info,.school,.answer-item,.answer-content,.comment-item';
    // Prefer the question itself. Author and school names often have tooltips too.
    const bodies=[...row.querySelectorAll(body)].filter(e=>visible(e)&&!e.closest(metadata));
    for(const el of bodies){
      const t=text(el);
      if(/(?:…|\.{3})$/.test(t)){
        const prefix=tidy(t.replace(/[.…]+$/,''));
        for(const node of [el,...el.querySelectorAll('[title],[data-original-title]')]){
          const full=tidy(node.title||node.dataset.originalTitle);
          if(prefix.length>=3&&full.startsWith(prefix)&&full.length>prefix.length&&valid(full))return full;
        }
        continue;
      }
      if(valid(t))return t;
    }
    if(bodies.length)return '';
    for(const el of row.querySelectorAll('h2,h3,[title],[data-original-title]')){
      if(!visible(el)||el.closest(metadata))continue;
      const t=text(el);
      if(valid(t)&&(el.matches('h2,h3')||(/[?？]$/.test(t)&&t===tidy(el.title||el.dataset.originalTitle))))return t;
    }
    if(detail)return '';
    const lines=(row.innerText||'').split(/\n+/).map(tidy).filter(Boolean);
    const date=lines.findIndex(t=>/\d+月\d+日|分钟前|小时前|昨天|今天|\d+天前/.test(t));
    if(date<0)return '';
    return lines.slice(date+1).find(valid)||'';
  }
  let trip=null;
  const delay=ms=>new Promise(ok=>setTimeout(ok,ms));
  function sameTrip(){
    return trip&&trip.scope===context()?.scope&&(location.hash===trip.origin||location.hash===trip.detail);
  }
  function locate(body){
    const ctx=context();if(!ctx)return null;
    const rows=ctx.detail?document.querySelectorAll('.questionDetail-div,.question-detail'):document.querySelectorAll('.qa-list-container .question-item,li.question-item');
    const candidates=[...rows].filter(row=>visible(row)&&key(title(row,ctx.detail))===key(body));
    if(candidates.length!==1)return null;
    const row=candidates[0];
    if(row.matches('[data-answered=true],[data-own=true],.is-answered')||row.querySelector('.is-my-answer,.my-answer-content,.answer-already,[data-my-answer=true]'))return null;
    if(ctx.detail&&row.dataset.questionId&&row.dataset.questionId!==ctx.qid)return null;
    return row;
  }
  async function publish({body,answer,scope,token}){
    const ctx=context(),guard=async()=>context()?.scope===scope&&!KFQuestions.restriction()&&
      ![...document.querySelectorAll('.yidun_modal,.yidun_popup,.bannedOv-dialog,.abnormal-dialog')].some(visible)&&await KFActions.valid(token);
    if(!ctx||ctx.scope!==scope||trip||!await guard())return false;
    let row=locate(body);
    if(!row)return false;
    let clicked=false,accepted=false;
    try{
      if(!ctx.detail&&!row.querySelector('.my-answer-btn')){
        const link=row.querySelector('a[href*="/web/questionDetail/"]');
        let detail=link&&link.origin===location.origin?link.hash:'';
        const id=row.dataset.questionId||row.dataset.qid;
        if(!detail&&id&&/^[\w-]+$/.test(id))detail='#/web/questionDetail/'+ctx.scope.split('/')[0]+'/'+id+'?'+(location.hash.split('?')[1]||'');
        if(!detail){
          const trigger=row.querySelector('.question-content span')||row.querySelector('.question-content,.question-title');
          if(!visible(trigger)||!await guard()||locate(body)!==row)return false;
          const ready=await chrome.runtime.sendMessage({kind:'stageAnswer',token});
          if(!ready?.data||!await guard())return false;
          trigger.click();
          return (await chrome.runtime.sendMessage({kind:'childAnswer',token,scope,body,answer}))?.data||false;
        }
        if(!detail.startsWith('#/web/questionDetail/'+ctx.scope.split('/')[0]+'/'))return false;
        trip={scope,origin:location.hash,detail};
        location.hash=detail;
        for(let i=0;i<35;i++){await delay(160);if(!sameTrip())return false;row=locate(body);if(row&&context()?.detail)break;}
        if(!row||!context()?.detail||!await guard())return false;
      }
      const buttons=root=>[...root.querySelectorAll('.my-answer-btn')].filter(e=>KFActions.enabled(e)&&text(e)==='我来回答');
      const buttonsHere=buttons(row);
      const candidates=buttonsHere.length?buttonsHere:context()?.detail?buttons(document):[];
      const inputs=()=>[...document.querySelectorAll('.dialog-question textarea,.answer-dialog textarea')].filter(visible);
      if(candidates.length!==1||inputs().length||locate(body)!==row)return false;
      candidates[0].click();
      for(let i=0;i<30&&!inputs().length;i++)await delay(150);
      if(inputs().length!==1||!await guard())return false;
      const input=inputs()[0],dlg=input.closest('.el-dialog,[role=dialog],.answer-dialog')||input.closest('.dialog-question')?.parentElement||input.parentElement;
      const qid=context()?.qid||row.dataset.questionId;
      if(input.value.trim()||!KFEditors.allowed(input)||dlg.dataset.questionId&&dlg.dataset.questionId!==qid)return false;
      const same=()=>inputs()[0]===input&&locate(body)===row&&context()?.scope===scope&&!KFQuestions.restriction();
      await KFEditors.write([input],[answer],same,true);
      const send=[...dlg.querySelectorAll('.dialog-bottom .up-btn.set-btn,.answer-publish,button,[role=button]')].filter(e=>KFActions.enabled(e)&&/^(发布|发布回答|确认发布|提交回答)$/.test(text(e)));
      if(send.length!==1||!await guard()||!same()||input.value.trim()!==answer)return false;
      const notices=()=>[...document.querySelectorAll('.el-message,.toast,[role=status],.ant-message-notice')].filter(visible);
      const before=new Set(notices());
      clicked=true;send[0].click();
      for(let i=0;i<50;i++){
        await delay(150);
        if(context()?.scope!==scope)break;
        const news=notices().filter(x=>!before.has(x)).map(text);
        if(news.some(t=>/失败|异常|重复|违规/.test(t)))break;
        if(news.some(t=>/发布成功|回答成功|成功发布/.test(t))&&!visible(input)||
          [...row.querySelectorAll('.my-answer-content,[data-my-answer=true]')].some(e=>text(e)===tidy(answer))){
          accepted=true;return 'accepted';
        }
      }
      return 'unknown';
    }catch{return clicked?'unknown':false;}
    finally{
      if(trip&&accepted&&location.hash===trip.detail&&await guard()){
        location.hash=trip.origin;
        for(let i=0;i<20&&!locate(body);i++)await delay(100);
      }
      trip=null;
    }
  }
  function courseName(){
    const selector='[data-course-name],.course-name,.courseName,.course-title,.courseTitle,.course-info h1,.course-info h2,.course-info h3,h1,h2,h3,h4,h5,h6';
    for(const node of document.querySelectorAll(selector)){
      if(!visible(node)||node.closest('.question-item,.qa-list-container,.question-detail,.questionDetail-div,[role=dialog],.el-dialog'))continue;
      const name=tidy(node.dataset.courseName||text(node)).replace(/\s*(共享课|翻转课|校内课|智慧课程)$/,'').trim();
      if(name.length>1&&name.length<=90&&!/课程问答|我参与的|我的提问|我的回答|问答助手|提问$|热门|^登录|[?？]|http|@/.test(name))return name;
    }
    return '';
  }
  function askEntry(){
    if(!context()||context().detail)return null;
    const nodes=[...document.querySelectorAll('[aria-describedby],[aria-label],[title],[data-original-title],button,[role=button],.ask-btn,.question-btn,.ask-question-btn,.el-tooltip')];
    const candidates=nodes.filter(e=>{
      if(!visible(e)||!KFActions.enabled(e)||e.closest('.question-item,.el-dialog,[role=dialog],.answer-item'))return false;
      const desc=(e.getAttribute('aria-describedby')||'').split(/\s+/).map(id=>text(document.getElementById(id)));
      return [e.title,e.getAttribute('aria-label'),e.dataset.originalTitle,e.getAttribute('aria-description'),text(e),...desc]
        .some(s=>/^(提问|我要提问|发起提问|写问题)$/.test(tidy(s)));
    });
    const distinct=candidates.filter(e=>!candidates.some(n=>n!==e&&e.contains(n)));
    return distinct.length===1?distinct[0]:null;
  }
  const dialogs=()=>[...document.querySelectorAll('[role=dialog],.el-dialog,.ask-dialog')].filter(visible);
  function questionField(){
    const fields=[...document.querySelectorAll('textarea')].filter(e=>visible(e)&&/写下你的问题|请输入你的问题|请填写问题|以问号结尾/.test(e.placeholder||''));
    if(fields.length!==1||!fields[0].closest('[role=dialog],.el-dialog,.ask-dialog'))return null;
    return fields[0];
  }
  const blocked=()=>KFQuestions.restriction()||[...document.querySelectorAll('.yidun_modal,.yidun_popup,.bannedOv-dialog,.abnormal-dialog')].some(visible);
  function countLabel(label){
    for(const el of document.querySelectorAll('li,.participate-item,.my-count')){
      if(!visible(el))continue;
      const value=text(el).replace(/\s/g,'');
      if(value.endsWith(label)&&/^\d+$/.test(value.slice(0,-label.length)))return value.slice(0,-label.length);
    }
    return '—';
  }
  async function compose({body,scope,course,token,action}){
    const current=()=>!document.hidden&&context()?.scope===scope&&!context()?.detail&&courseName()===course&&!blocked();
    const allowed=async()=>current()&&(action==='open'||await KFActions.valid(token))&&current();
    if(!await allowed()||dialogs().length||questionField())return 'blocked';
    const entry=askEntry();
    if(!entry)return 'missing';
    // Element UI can put the tooltip on the outer circle and bind the
    // click handler only on its inner pencil icon. Use the actual hit target.
    const rect=entry.getBoundingClientRect();
    const hit=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);
    if(!hit||!entry.contains(hit)||hit.closest('a,[type=submit],form'))return 'covered';
    const icon=entry.querySelector('svg.tool-show use');
    if(entry.matches('.ask-btn')&&entry.querySelector('svg.tool')&&!icon)return 'blocked';
    const target=icon||hit;
    target.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,composed:true,view:window}));
    for(let i=0;i<30&&!questionField();i++){await delay(120);if(!current())return 'blocked';}
    const field=questionField();
    if(!field)return 'noField';
    if(!await allowed())return 'blocked';
    if(action==='open')return 'opened';
    if(typeof body!=='string'||!body.endsWith('？')||body.length>1000||field.value.trim()||!KFEditors.allowed(field))return 'blocked';
    const dialog=field.closest('[role=dialog],.el-dialog,.ask-dialog');
    const same=()=>current()&&field===questionField()&&visible(dialog);
    if(scan()?.questions.some(x=>key(x.body)===key(body)))return 'duplicate';
    await KFEditors.write([field],[body],same,true);
    if(!await allowed()||!same()||field.value.trim()!==body)return 'blocked';
    if(action==='fill')return 'filled';
    if(action!=='post')return 'blocked';
    const buttons=[...dialog.querySelectorAll('button,[role=button],.up-btn,.set-btn,.dialog-bottom span,.dialog-bottom div,span')].filter(e=>
      KFActions.enabled(e)&&/^(立即发布|发布问题|发布提问)$/.test(text(e)));
    const send=buttons.filter(e=>!buttons.some(x=>e!==x&&x.contains(e))&&(!e.matches('.up-btn')||e.matches('.set-btn')));
    if(send.length!==1)return 'blocked';
    const notices=()=>[...document.querySelectorAll('.el-message,.toast,[role=status],.ant-message-notice')].filter(visible);
    const before=new Set(notices()),baseline=countLabel('我的提问');
    if(!await allowed()||!same()||field.value.trim()!==body||!KFActions.enabled(send[0]))return 'blocked';
    send[0].click();
    for(let i=0;i<50;i++){
      await delay(160);
      if(!current())break;
      const news=notices().filter(e=>!before.has(e)).map(text);
      if(news.some(x=>/失败|重复|违规|异常|过于频繁|未通过|禁止/.test(x)))break;
      if(!visible(field)&&(news.some(x=>/发布成功|提问成功|成功发布|提交成功|已提交审核/.test(x))||
        baseline!=='—'&&Number(countLabel('我的提问'))>Number(baseline)&&scan()?.questions.some(x=>key(x.body)===key(body))))return 'accepted';
    }
    return 'unknown';
  }
  function scan(){
    const ctx=context();if(!ctx)return null;
    const seen=new Set(),questions=[];
    let duplicates=0;
    const items=document.querySelectorAll('.qa-list-container .question-item,li.question-item');
    const rows=ctx.detail ? document.querySelectorAll('.questionDetail-div,.question-detail'):
      items.length?items:document.querySelectorAll('.qa-list-container li');
    for(const row of rows){
      if(ctx.detail&&row.dataset.questionId&&row.dataset.questionId!==ctx.qid)continue;
      const body=title(row,ctx.detail);
      if(!body||row.matches('[data-answered=true],[data-own=true],.is-answered')||row.querySelector('.is-my-answer,.my-answer-content,.answer-already,[data-my-answer=true]'))continue;
      const k=key(body);
      if(seen.has(k)){duplicates++;continue;}
      seen.add(k);questions.push({body});if(ctx.detail||questions.length>=150)break;
    }
    return {...ctx,questions,duplicates,count:countLabel('我的回答'),askCount:countLabel('我的提问'),
      course:courseName(),canAsk:!!askEntry(),dialogOpen:!!dialogs().length||!!blocked()};
  }
  globalThis.KFQA={context,scan,key,publish,sameTrip,route,compose};
})();
