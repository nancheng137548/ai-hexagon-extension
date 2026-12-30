/* 只读取用户要求预览的可见题目。引用不跨文档，回填前重新核对。 */
(() => {
  if(globalThis.KFQuestions)return;
  const visible=KFView.visible;
  const trim=x=>String(x||'').replace(/\s+/g,' ').trim();
  const text=e=>trim(e?.innerText||e?.textContent);
  const refs=new Map(),idsByNode=new WeakMap();
  const confirmed=new WeakMap();
  // A Chaoxing retake can open with the previous answers still selected.
  // Keep those values in this document only. Never include them in a request.
  const attempts=new Map(),observed=new WeakMap();
  const cxHost=/(?:^|\.)(?:chaoxing\.com|xueyinonline\.com)$/i.test(location.hostname);
  let attemptURL='';
  function cxPaper(){
    return cxHost&&/\/exam\/test\/reVersionTestStart(?:New)?\/?$/i.test(location.pathname)&&kind()==='exam';
  }
  function attemptContext(){
    if(attemptURL!==location.href){attemptURL=location.href;attempts.clear();}
    if(/(^|\.)zhihuishu\.com$/i.test(location.hostname)&&/\/stuExamWeb\.html$/i.test(location.pathname)){
      const card=[...document.querySelectorAll('.answerCard_list li,.answerCard_list1 li')].filter(visible);
      const current=card.filter(e=>e.matches('.current,.active,.on,[aria-current=true]'));
      if(card.length>1)return {explicit:false,position:current.length===1?card.indexOf(current[0])+1:0,total:card.length};
    }
    if(!cxPaper())return null;
    const card=[...document.querySelectorAll('.topicNumber_list li')].filter(visible);
    const current=card.find(e=>e.classList.contains('current'));
    const explicit=[...document.querySelectorAll('.h2_subject,.exam-notice,.exam-info,.mark_info,.exam-title')]
      .some(e=>visible(e)&&/(?:^|[\s·（(【\[])(?:重考|重新考试|重新作答|第[二三四五六七八九十2-9]次考试)(?:$|[\s）)】\]：:])/.test(text(e)));
    return {explicit,position:current?card.indexOf(current)+1:0,total:card.length};
  }
  // A real interaction wins even if the user later switches back to the old option.
  function touched(e){
    if(!e.isTrusted||!e.target?.closest?.('.answerBg,[role=radio],[role=checkbox],label,input,textarea,[contenteditable]'))return;
    const root=e.target.closest('.questionLi');
    if(!root||!cxPaper())return;
    confirmed.delete(root);
    const row=observed.get(root);
    if(row)row.changed=true;
    observed.set(root,{touched:text(root.querySelector('.mark_name')),position:attemptContext()?.position});
  }
  if(cxHost){
    for(const event of ['pointerdown','keydown','beforeinput'])document.addEventListener(event,touched,true);
  }
  const quizSelector='#playTopic-dialog,.ai-class-exercise-dialog,.ans-videoquiz,.video-quiz,.video-question-dialog,.video-quiz-dialog,.xt_video_player_question,[data-video-quiz]';
  const quiz=()=>[...document.querySelectorAll(quizSelector)].find(visible)||null;
  const platform=KF.identify(location.href).platform;
  const workers=KFHexagon.forSite(platform);
  const examRoots='.question-area-content,.ques-detail,.exam-item,.examPaper_subject,.exam-question,.questionLi,.exam-main--body .subject-item';
  const roots='.ai-class-exercise-dialog .ques-list .item,.ans-videoquiz,.video-quiz-question,.topic-item,.playTopic-item,'+examRoots+',.questionContent,.TiMu,.mark_item,.question-item-box,.subject-item,.examPaper_subjectItem,.question-item,.questionItem,.question-box,.questionBox,.question-wrap,.questionWrap,.answer-question,.subjectBox,.question-block,.question-detail,[data-question-id],fieldset,[role=radiogroup]'+(workers.roots?','+workers.roots:'');
  const titles='.question-info,.ans-videoquiz-title,.topic-title,.topic-name,.video-quiz-title,.Cy_TItle,.Zy_TItle,.mark_name,.font-cxsecret,.stem_title,.problem-body,.subject_describe,.smallStem_describe,.questionName .centent-pre,.questionName .content-pre,.quest-title .option-name,.question-stem,.question-title,.questionTitle,.subject-title,.stem,.tigan,.question-content,.title,legend,h2,h3,h4';
  const custom='.ai-class-exercise-dialog .option,.topic-option,.ans-videoquiz-opt label,.radioText,.checkboxText,.node_detail,.option-content,.option-text,.option-item,.answerBg .answer_p,.radio-view li,.checkbox-views label,.user-select.group,.Cy_ulTop li,.el-radio__label,.el-checkbox__label,.ant-radio-wrapper,.ant-checkbox-wrapper,[role=radio],[role=checkbox]';
  const labels=custom+',label';
  function kind(){
    const site=KF.identify(location.href);
    if(!site.excluded&&quiz())return 'quiz';
    if(site.excluded||location.hostname==='qah5.zhihuishu.com')return '';
    if(site.task)return site.task;
    if(site.learn)return '';
    if([...document.querySelectorAll(examRoots)].some(visible))return 'exam';
    if([...document.querySelectorAll('.TiMu .Zy_TItle,.questionContent .questionName,.questionBox .optionUl')].some(visible))return 'work';
    return '';
  }
  const controlLabel=n=>n.labels?.[0]||n.closest('label,li,.answerBg,.option-item')||n.parentElement;
  const checked='.onChecked,[aria-checked=true],[aria-selected=true],.selected,.is-checked,.checked,.check_answer,.check_answer_dx,.num_option.check,.radio-view li.active';
  const selected=e=>{
    const row=platform==='zhs'&&e.closest('.examPaper_subject .subject_node .nodeLab');
    if(row)return row.matches(checked)||!!row.querySelector(checked+',input:checked');
    return e.checked===true||e.matches(checked)||!!e.querySelector(checked);
  };
  const unavailable=e=>!e?.isConnected||e.matches(':disabled')||!!e.closest('[aria-disabled=true],[inert],.is-disabled,[disabled]');
  // Read explicit notices only. Never try a paste or suppress an exam event.
  function restriction(){
    const verification=KFView.verification();
    if(verification)return verification;
    const blocked=/(?:禁止|不得|严禁|不允许|不能|不支持|禁用|不可|不准|请勿)(?:考生|学生|在考试中|使用|进行|从外部|直接|借助|任何|通过|使用外部|使用第三方){0,5}(?:复制|粘贴|剪贴板|拷贝|AI(?:工具|助手|服务|答题|辅助)?|人工智能|生成式人工智能|答题插件|浏览器插件|第三方辅助工具)|(?:复制粘贴|粘贴答案|粘贴功能|复制功能|剪贴板)(?:已被|已|被)?(?:禁用|关闭|禁止)|(?:paste|copying|clipboard|ai tools?)\s+(?:is |are )?(?:disabled|prohibited|forbidden|not allowed)/iu;
    const targets=document.querySelectorAll('[role=alert],[role=dialog],.exam-notice,.exam-tips,.exam-rule,.notice,.warning,header,.instructions');
    const notices=[...targets].filter(visible).map(text);
    if(kind()||/exam|quiz|testpaper/i.test(location.pathname+location.hash))notices.push(document.body?.innerText||'');
    for(const t of notices){
      if(blocked.test(t)||blocked.test(t.replace(/[\s、，和及或\/]+/g,'')))return '页面提示禁止复制粘贴或辅助答题，AI六边形已暂停。请按考试规则自行作答。';
    }
    return '';
  }
  const editorsOf=KFEditors.nodes;
  const editorAllowed=KFEditors.allowed;
  function richText(e){
    const tex=[...e.querySelectorAll('annotation[encoding="application/x-tex"],[data-latex]')].map(n=>n.dataset.latex||n.textContent);
    return [text(e),...tex].filter(Boolean).join(' ').trim();
  }
  // On the Wisdom Tree paper, the input and the letter sit beside the answer.
  // Read the displayed .node_detail, never the input's icon-only parent.
  function zhsPaper(root,fields,images){
    const rows=[...root.querySelectorAll('.subject_node .nodeLab')].filter(visible);
    const owners=new Map();
    const contains=(e,img)=>e.contains(owners.get(img)||img);
    const marker=img=>img.matches('img.flagChecked')&&!!img.closest('.subject_node .nodeLab');
    images=images.filter(img=>!marker(img));
    if(fields.length&&(fields.length!==rows.length||rows.some((row,i)=>!row.contains(fields[i]))))return null;
    if(rows.some(row=>unavailable(row)||row.querySelector('input:disabled,[aria-disabled=true],textarea,[contenteditable],button,a[href]')))return null;

    // Only traverse the visible prompt and option labels. Dynamic text may be
    // rendered inside a component even when the host has no light-DOM text.
    function displayed(el){
      if(!el||!visible(el))return '';
      const parts=[];
      const content=(e,pseudo)=>{
        const s=getComputedStyle(e,pseudo);
        if(s.display==='none'||s.visibility==='hidden'||s.opacity==='0'||!s.content?.startsWith('"'))return;
        try{const value=JSON.parse(s.content);if(typeof value==='string')parts.push(value);}catch{}
      };
      function visit(e){
        if(e.nodeType===Node.TEXT_NODE){parts.push(e.nodeValue);return;}
        if(e.nodeType!==Node.ELEMENT_NODE||e.matches('script,style,template,noscript,button,input,textarea,select,iframe,canvas,img,svg,[hidden],[aria-hidden=true]'))return;
        if(e.tagName==='BR'){parts.push(' ');return;}
        if(!visible(e)&&getComputedStyle(e).display!=='contents')return;
        let tree=e.shadowRoot;
        if(!tree&&e.matches('div,span,p')&&e.closest('.dynamic-fonts'))tree=chrome.dom?.openOrClosedShadowRoot?.(e);
        if(tree){
          for(const image of KFEditors.images(tree)){
            if(!images.includes(image)){images.push(image);owners.set(image,el);}
          }
        }
        const block=e.matches('p,div,li,tr');
        if(block)parts.push(' ');
        content(e,'::before');
        const children=e.localName==='slot'?e.assignedNodes({flatten:true}):[];
        for(const child of children.length?children:(tree||e).childNodes)visit(child);
        content(e,'::after');
        if(block)parts.push(' ');
      }
      visit(el);
      return trim(parts.join('').replace(/[\u200b\ufeff]/g,''));
    }
    const stems=[...root.querySelectorAll('.subject_describe,.smallStem_describe')].filter(visible);
    if(!stems.length){
      const standalone=[...root.children].filter(e=>visible(e)&&!e.matches('.subject_type,.subject_num,.subject_node,.subject_type_annex,.subject_stem')&&
        !e.querySelector('.nodeLab,.subject_type,button,input,textarea,label')&&text(e).length>=3);
      if(standalone.length===1)stems.push(standalone[0]);
    }
    const prompt=stems.map(displayed).filter(Boolean).join(' ');
    if(!prompt&&!images.some(img=>stems.some(e=>contains(e,img))))return null;

    const values=[],letters=[],targets=[];
    for(const row of rows){
      const detail=[...row.querySelectorAll('.node_detail')].find(visible);
      const adjacent=row.querySelector('.response-label');
      const letter=row.querySelector('.fl .mr10');
      let value=displayed(detail);
      // Older label layout: a dedicated marker followed by a separate text label.
      if(!value&&detail&&visible(adjacent)&&detail.nextElementSibling===adjacent){
        value=displayed(adjacent);
        if(value)images=images.filter(img=>!(img.parentElement===detail&&img.tagName==='IMG'&&!img.alt&&
          img.width<=24&&img.height<=24&&rows.every(r=>r.querySelector('.node_detail > img:only-child')?.src===img.src)));
      }
      if(!detail||!value&&!images.some(img=>contains(row,img)))return null;
      const prefix=visible(letter)?text(letter):value;
      letters.push(prefix.normalize('NFKC').match(/^([A-J])\s*[.、:)]/i)?.[1].toUpperCase());
      values.push(visible(letter)?value:value.replace(/^[A-J]\s*[.．、：:）)]\s*/i,''));
      targets.push(detail);
    }
    return {rows,targets,values,letters,prompt,images,contains};
  }
  function extract(root){
    const native=workers.match(root);
    const controls=[...root.querySelectorAll('input[type="radio"],input[type="checkbox"]')].filter(n=>KFView.renderedField(n,controlLabel(n)));
    const editors=editorsOf(root),allImages=KFEditors.images(root);
    const isPaper=platform==='zhs'&&root.matches('.examPaper_subject')&&root.querySelector('.subject_node .nodeLab');
    const paper=isPaper?zhsPaper(root,controls,allImages):null;
    if(isPaper&&!paper)return null;
    const images=paper?.images||allImages,media=KFEditors.fingerprint(images);
    let items=paper?paper.rows:controls.length?controls.map(controlLabel):
      [...root.querySelectorAll(labels)].filter(e=>visible(e)&&!e.querySelector(labels+',textarea,[contenteditable]'));
    if(!items.length&&native&&!editors.length){
      items=[...root.querySelectorAll(native.options)].filter(visible);
    }
    const contains=paper?.contains||((e,img)=>e.contains(img));
    const imageHint=e=>images.map((img,i)=>contains(e,img)?'[图'+(i+1)+']':'').join('');
    let options=paper?paper.values.map((value,i)=>value+imageHint(items[i])):items.map(e=>(richText(e.querySelector('.preStyle,.node_detail,.answer_p,.after,.el-radio__label,.el-checkbox__label,.answer')||e)+imageHint(e)).replace(/^[A-J]\s*[.、：:）)]\s*/i,''));
    // Partial option lists must never be turned into a plain-text request.
    if(items.length&&(items.length<2||items.length>10||options.some(x=>!x||x.length>1200)||
       new Set(options.map(o=>o.normalize('NFKC'))).size!==options.length))return null;
    if(items.length&&editors.length)return null;
    if(images.some(i=>i.tagName==='IMG'&&(!i.complete||!i.naturalWidth)))return null;
    const primary=(root.matches('.questionLi')&&root.querySelector('.mark_name'))||
      root.querySelector('.questionName .centent-pre,.questionName .content-pre,.subject_describe,.quest-title .option-name,.item-body h4,.Cy_TItle,.Zy_TItle,.question-title,.questionTitle');
    const header=[primary,native?.title,...root.querySelectorAll(titles+',.questionBox .questionContent,.question-area-content div.flex-1,.item-body>span')]
      .find(e=>visible(e)&&text(e)&&!e.closest('label,.option-item,.answerBg,.radio-view,.checkbox-views')&&!e.querySelector('input,textarea,label'));
    let q=paper?paper.prompt:header?richText(header):images.length?'':trim(root.innerText?.split('\n').find(s=>trim(s).length>3));
    if(!header&&!images.length&&editors.length)q=trim(root.firstChild?.nodeValue);
    if(images.length)q+=images.map((img,i)=>!items.some(e=>contains(e,img))?'[图'+(i+1)+']':'').join('');
    if(!q&&images.length)q='图片题';
    if(!q||q.length>4000||q.length<3||/^(提交|确认交卷|保存|课程视频|上一题|下一题)$/.test(q))return null;
    let targets=paper?paper.targets:controls;
    if(!paper&&!controls.length){
      const choices=items.map(item=>item.closest('[role=radio],[role=checkbox],.answerBg,.radio-view li,.checkbox-views label,.question-area-content label.user-select.group,.subject_node .nodeLab,.ai-class-exercise-dialog .option,.topic-option'));
      if(choices.every(el=>el&&root.contains(el)&&visible(el)&&!el.closest('a,button')&&!el.querySelector('button,a,input,textarea,[contenteditable]'))&&new Set(choices).size===items.length)
        targets=choices;
    }
    // Map explicit option letters back to their controls even when DOM order differs.
    const letters=paper?paper.letters:items.map(e=>text(e).normalize('NFKC').match(/^([A-J])\s*[.、:)]/i)?.[1].toUpperCase());
    if(letters.some(Boolean)&&!letters.every(Boolean))return null;
    if(options.length&&letters.every(Boolean)){
      const order=letters.map(x=>x.charCodeAt(0)-65);
      if(new Set(order).size!==order.length||order.some(i=>i>=order.length))return null;
      else{
        const indices=options.map((_,i)=>order.indexOf(i));
        options=indices.map(i=>options[i]);
        if(targets.length)targets=indices.map(i=>targets[i]);
      }
    }
    const lines=[q,...options.map((o,i)=>String.fromCharCode(65+i)+'. '+o)];
    const type=options.length>=2?'choice':editors.length?'text':'general';
    const multi=type==='choice'&&(targets.some(o=>o.matches('input[type=checkbox],[role=checkbox],.checkbox-views label'))||native?.type===1||/多选题|多项选择/.test(q));
    if(native?.type===1&&targets.some(o=>o.matches('input[type=radio],[role=radio]')))return null;
    if(type==='general'&&[0,1,3].includes(native?.type))return null;
    const strictMulti=native?.strictMulti===true;
    const writable=type==='text'&&editors.length>0&&editors.length<=12&&!items.length&&editors.every(editorAllowed);
    return {body:lines.join('\n'),controls:targets,options,type,multi,strictMulti,editor:writable?editors[0]:null,editors,media,images};
  }
  function unanswered(root){
    const editors=editorsOf(root);
    if(editors.some(e=>KFEditors.value(e).replace(/[\u200b-\u200f]/g,'')))return false;
    if(root.closest('[inert],[aria-disabled=true],fieldset:disabled')||
        root.querySelector('input:checked,[aria-checked=true],[aria-selected=true],.correct-answer,.answer-analysis,.is-checked,.ant-radio-wrapper-checked,.ant-checkbox-wrapper-checked,.check_answer,.check_answer_dx,.radio-view .selected,.radio-view .active,.user-select.selected,.num_option.check,.answerBg.selected,.answerBg.checked,.nodeLab.selected,.subject_node .onChecked'))return false;
    const choices=[...root.querySelectorAll('input[type=radio],input[type=checkbox]')];
    if(choices.length)return choices.filter(e=>KFView.renderedField(e,controlLabel(e))).some(e=>!unavailable(e));
    const extra=workers.match(root)?.options;
    return editors.some(e=>!e.readOnly&&!e.matches(':disabled'))||
      [...root.querySelectorAll(extra?custom+','+extra:custom)]
        .some(e=>visible(e)&&!e.closest('[aria-disabled=true],.is-disabled,[disabled]'));
  }
  function editable(root,q){
    if(root.closest('[inert],[aria-disabled=true],fieldset:disabled,.answer-analysis,.correct-answer')||
       root.querySelector('.correct-answer,.answer-analysis,[aria-readonly=true]'))return false;
    if(q.type==='text')return !!q.editor&&q.editors.every(editorAllowed);
    return q.type==='choice'&&q.options.length===q.controls.length&&q.controls.every(o=>!unavailable(o));
  }
  function initialAnswer(root,q,context,ordinal){
    if(!context||!cxPaper()||!root.matches('.questionLi'))return null;
    const stem=root.querySelector('.mark_name');
    if(!visible(stem)||!text(stem))return null;
    const key=JSON.stringify([context.position,ordinal,q.body]);
    if(!attempts.has(key)){
      const previous=observed.get(root);
      const initial=q.type==='text'?q.editors.map(KFEditors.value):q.controls.map(selected);
      // A blank question seen on this attempt must never become a retake on rescan.
      const known=context.explicit||context.position&&document.querySelectorAll('.questionLi').length===1;
      const edited=previous?.position===context.position&&previous.touched===text(stem);
      const accept=known&&!edited&&initial.some(Boolean)&&editable(root,q);
      attempts.set(key,accept?{key,initial,mode:context.explicit?'explicit':'confirm',changed:false}:null);
    }
    const record=attempts.get(key);
    if(record)observed.set(root,record);
    else observed.set(root,{key});
    return record;
  }
  function eligible(root,q,prior){
    if(!prior)return unanswered(root);
    if(prior.changed||observed.get(root)!==prior||!cxPaper()||attemptURL!==location.href||!editable(root,q))return false;
    const values=q.type==='text'?q.editors.map(KFEditors.value):q.controls.map(selected);
    if(values.length!==prior.initial.length||values.some((v,i)=>v!==prior.initial[i]))prior.changed=true;
    return !prior.changed;
  }
  function visibleRoots(){
    const box=quiz();
    const all=[...(box||document).querySelectorAll(roots)].filter(e=>visible(e)&&(!e.matches('.questionContent')||e.querySelector('.questionName,.radio-view,.checkbox-views,textarea')));
    if(box&&!all.length)all.push(box);
    // A layout wrapper can contain many real question cards. Consider only
    // roots with controls of their own and prefer a titled outer card to
    // a nested radio group, never a wrapper spanning several cards.
    const candidates=all.filter(e=>!(e.matches('.TiMu')&&e.querySelector('.questionLi .mark_name'))&&
      e.querySelectorAll('.questionLi,.examPaper_subject,.question-area-content,.ques-list .item,.ques-detail,fieldset,[data-question-id]').length<=1);
    const set=new Set(candidates);
    return candidates.filter(root=>{
      for(let parent=root.parentElement;parent&&parent!==document.body;parent=parent.parentElement){
        if(!set.has(parent)||parent.matches('fieldset:has(fieldset)'))continue;
        if(parent.querySelector(titles))return false;
      }
      return true;
    });
  }
  function read(auto=false){
    if(restriction())return [];
    if(auto&&(KF.identify(location.href).excluded||[...document.querySelectorAll('.yidun_modal,.abnormal-dialog,.bannedOv-dialog,[role=dialog]')].some(e=>visible(e)&&/验证|身份核验|人脸识别/.test(text(e)))))return [];
    for(const [k,r] of refs)if(!r.root.isConnected)refs.delete(k);
    const selected=String(window.getSelection()||'').trim();
    if(selected&&!auto) return [{body:selected.slice(0,6000)}];
    const questions=[],counts=new Map(),context=attemptContext(),cards=visibleRoots();
    for(const root of cards){
      const e=extract(root);
      if(!e)continue;
      const signature=JSON.stringify([e.body,e.multi,e.media,e.editors.length]);
      const ordinal=counts.get(signature)||0;counts.set(signature,ordinal+1);
      const prior=initialAnswer(root,e,context,ordinal);
      if(auto&&!eligible(root,e,prior))continue;
      let ref=idsByNode.get(root);
      const old=refs.get(ref);
      if(!old||old.prior!==prior||old.position!==context?.position||old.body!==e.body||old.type!==e.type||old.editor!==e.editor||old.media!==e.media||old.multi!==e.multi||old.strictMulti!==e.strictMulti||old.editors.length!==e.editors.length||old.editors.some((f,i)=>f!==e.editors[i])){
        if(ref)refs.delete(ref);
        ref=crypto.randomUUID();idsByNode.set(root,ref);
      }
      const canFill=e.type==='choice'&&e.options.length===e.controls.length||!!e.editor;
      if((canFill||e.media)&&!refs.has(ref))refs.set(ref,{root,body:e.body,type:e.type,editor:e.editor,editors:e.editors,media:e.media,multi:e.multi,strictMulti:e.strictMulti,prior,position:context?.position});
      const item={ordinal,ref:canFill||e.media?ref:null,fillable:canFill,body:e.body,type:e.type,multi:e.multi,count:e.options.length,blanks:e.editors.length,media:e.media};
      if(e.strictMulti)item.strictMulti=true;
      if(prior)item.retake=prior.mode;
      if(context?.total>cards.length){item.paged=true;item.position=context.position;}
      questions.push(item);
      if(questions.length>=50)break;
    }
    return questions;
  }
  async function unchangedMedia(row,images){
    if(!row.mediaTag)return true;
    try{return row.mediaTag===await KFEditors.contentTag(KFEditors.encode(images));}
    catch{return false;}
  }
  async function stillCurrent(q){
    if(restriction()||KF.identify(location.href).excluded)return false;
    const row=q.ref&&refs.get(q.ref);
    if(!row)return !q.ref&&read(true).some(x=>x.body===q.body&&x.multi===q.multi&&x.type===q.type&&x.ordinal===q.ordinal);
    if(!visible(row.root)||row.body!==q.body||!visibleRoots().includes(row.root))return false;
    const now=extract(row.root);
    return !!now&&now.type===q.type&&now.multi===q.multi&&now.body===q.body&&now.media===q.media&&eligible(row.root,now,row.prior)&&
      (row.position===undefined||row.position===attemptContext()?.position)&&
      now.editors.length===row.editors.length&&now.editors.every((f,i)=>f===row.editors[i])&&await unchangedMedia(row,now.images);
  }
  async function fill(m){
    const notice=restriction();if(notice)throw Error(notice);
    const row=refs.get(m.ref);
    const q=row&&visible(row.root)?extract(row.root):null;
    if(!m.usable||!q||q.media!==row.media||q.media!==(m.media||'')||q.type!==m.type||q.type!==row.type||q.multi!==row.multi||q.strictMulti!==row.strictMulti||q.body!==row.body||q.body!==m.body||q.controls.length!==q.options.length||
       row.position!==undefined&&row.position!==attemptContext()?.position||!eligible(row.root,q,row.prior))
      throw Error('原题或选项已改变，请手动核对');
    if(q.media&&(!row.mediaTag||!await unchangedMedia(row,q.images)||!eligible(row.root,q,row.prior)||restriction()))
      throw Error('题图已更新或无法核对，请手动处理');
    if(q.type==='text'){
      const answers=m.parts||[m.answer];
      if(!q.editor||q.editors.length!==row.editors.length||q.editors.some((e,i)=>e!==row.editors[i]))throw Error('答题框已变更');
      await KFEditors.write(q.editors,answers,()=>!restriction()&&!row.prior?.changed&&extract(row.root)?.body===q.body,false,row.prior?.initial);
      if(row.prior)row.prior.changed=true;
      confirmed.set(row.root,{body:q.body,media:q.media,mediaTag:row.mediaTag,answers});
      refs.delete(m.ref);return true;
    }
    const ids=Array.from(new Set(String(m.answer).toUpperCase().replace(/[\s,、，]/g,'')));
    if(!ids.length||ids.some(c=>!/^[A-J]$/.test(c)||c.charCodeAt(0)-65>=q.controls.length))
      throw Error('答案不是明确选项，请手动填写');
    const options=ids.map(i=>q.controls[i.charCodeAt(0)-65]);
    if(options.some(unavailable)||!row.prior&&q.controls.some(selected)||
      (q.strictMulti&&options.length<2)||(options.length>1&&(!q.multi||options.some(o=>!o.matches('input[type=checkbox],[role=checkbox],.checkbox-views label,.examPaper_subject .subject_node .nodeLab,.examPaper_subject .subject_node .nodeLab .node_detail')))))
      throw Error('已有其他选择或题型不符，请手动核对');
    // A radio group replaces its old choice on click. Checkboxes must be
    // toggled only where the previous and the new sets actually differ.
    const remove=row.prior&&q.multi?q.controls.filter(o=>selected(o)&&!options.includes(o)):[];
    if(remove.some(o=>!o.matches('input[type=checkbox],[role=checkbox],.checkbox-views label')))throw Error('多选控件无法核对');
    for(const el of [...options,...remove]){
      if(unavailable(el)||row.prior?.changed||restriction()||extract(row.root)?.body!==m.body)throw Error('选项已刷新，请手动核对');
      if(selected(el)!==options.includes(el))el.click();
    }
    if(q.controls.some(o=>selected(o)!==options.includes(o)))await new Promise(ok=>setTimeout(ok,180));
    if(row.prior?.changed||!options.every(e=>e.isConnected&&selected(e))||q.controls.some(e=>!options.includes(e)&&selected(e)))
      throw Error('未确认页面选中状态，请手动核对');
    if(row.prior)row.prior.changed=true;
    confirmed.set(row.root,{body:q.body,media:q.media,mediaTag:row.mediaTag,options});
    refs.delete(m.ref);return true;
  }
  async function media(m){
    const row=refs.get(m.ref),q=row&&extract(row.root);
    if(!q||q.body!==m.body||!q.media||q.media!==m.media||!visible(row.root)||restriction())throw Error('图片题已变化');
    const images=KFEditors.encode(q.images);
    row.mediaTag=await KFEditors.contentTag(images);
    return images;
  }
  async function reviewImages(){
    for(const root of visibleRoots()){
      const proof=confirmed.get(root);
      if(proof?.media){
        const q=extract(root);
        if(!q||q.media!==proof.media||!proof.mediaTag||!await unchangedMedia(proof,q.images))return false;
      }
    }
    return true;
  }
  function unresolved(){
    const active=visibleRoots(),container=quiz()||document;
    // A hidden question is not evidence that it was completed. Ignore purely
    // decorative templates, but do not submit with unaccounted controls.
    const controls='input[type=radio],input[type=checkbox],textarea,input[type=text],input:not([type]),select,[contenteditable=true],[role=radio],[role=checkbox],.answerBg,.option-item,.radio-view li,.checkbox-views label';
    for(const root of container.querySelectorAll(roots)){
      if(!visible(root)&&root.querySelector(controls)&&!active.some(p=>p.contains(root)))return true;
    }
    for(const node of container.querySelectorAll(controls)){
      if(!visible(node)||node.closest('[role=toolbar]'))continue;
      if(!active.some(p=>p.contains(node)))return true;
      if(node.matches('select'))return true;
    }
    return false;
  }
  function review(){
    const all=visibleRoots();
    if(!all.length||restriction())return null;
    const signature=[];
    for(const root of all){
      const proof=confirmed.get(root),q=extract(root);
      if(!q||!proof||q.body!==proof.body||proof.media!==q.media)return null;
      if(proof.options){
        if(proof.options.some(o=>!q.controls.includes(o))||q.controls.some(c=>selected(c)!==proof.options.includes(c)))return null;
      }else if(q.editors.length!==proof.answers.length||q.editors.some((e,i)=>KFEditors.value(e)!==proof.answers[i]))return null;
      signature.push(idsByNode.get(root));
    }
    return signature.join('.');
  }
  const hasRows=()=>[...document.querySelectorAll(roots)].some(visible);
  globalThis.KFQuestions={read,fill,kind,hasRows,restriction,media,review,reviewImages,unresolved,quiz,stillCurrent,cxPaper};
})();
