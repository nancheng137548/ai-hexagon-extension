/* 提交时核对整个可见题组。只允许一次点击，等待网站给出结果。 */
(() => {
  if(globalThis.KFActions)return;
  const visible=KFView.visible;
  const text=e=>(e?.innerText||e?.textContent||e?.value||'').replace(/\s/g,'');
  const enabled=e=>visible(e)&&!e.closest('a[href^="http"],[disabled],[aria-disabled=true],.is-disabled,.disabled,[inert]');
  const match=(root,sel,re)=>[...root.querySelectorAll(sel)].filter(x=>enabled(x)&&re.test(text(x)));
  const buttons='button,a.completeBtn,a.submitBtn,a.jb_btn,.submit-btn,.submitBtn,.el-button,[role=button],input[type=submit],input[type=button],#videoquiz-submit,.btn';
  const forms='[role=dialog],[role=alertdialog],dialog[open],.el-message-box,.el-dialog,.ant-modal-content,.layui-layer';
  const alerts='.el-message,.ant-message-notice,[role=status],[role=alert],.layui-layer-content,.toast,.submit-success';
  const wait=ms=>new Promise(ok=>setTimeout(ok,ms));
  const used=new Set();
  function incomplete(scope,signature){
    if(KFQuestions.unresolved())return true;
    const nav='[rel=next],[data-next-page],[data-page-count],.pagination,.el-pagination,.ant-pagination,.pagination-next,.next-page,.next-question,[aria-label],[title]';
    const size=signature.split('.').length;
    if(KFQuestions.cxPaper()&&[...scope.querySelectorAll('.topicNumber_list li')].filter(visible).length>size)return true;
    for(const e of scope.querySelectorAll(nav)){
      if(!visible(e))continue;
      if(Number(e.dataset.pageCount)>1||e.matches('.pagination,.el-pagination,.ant-pagination'))return true;
      if(enabled(e)&&(e.matches('[rel=next],[data-next-page],.pagination-next,.next-page,.next-question')||
        /下一页|下一题|下一部分|下一大题|next (page|question)/i.test([e.title,e.getAttribute('aria-label')].join(' '))))return true;
    }
    const summary='[data-question-total],.question-total,.paper-total,.answer-sheet-title,.exam-total,.answer-sheet,.answer-card,.exam-summary,.paper-summary,[data-unanswered]';
    for(const e of scope.querySelectorAll(summary)){
      if(!visible(e))continue;
      const summaryText=text(e);
      const total=Number(e.dataset.questionTotal||summaryText.match(/(?:共|总计|合计)?(\d+)(?:道|个)?题/)?.[1]);
      if(total&&total!==size||Number(e.dataset.unanswered)>0)return true;
      if(/(?:未作答|尚未答|未答|未完成|漏答|剩余)(?:题数|数量)?[：:]?[1-9]\d*|[1-9]\d*(?:道|个)?题(?:尚未作答|未答|未完成|未作答)/.test(summaryText))return true;
    }
    return false;
  }
  function locate(task){
    const box=task==='quiz'?KFQuestions.quiz():document;
    if(!box||task!==KFQuestions.kind()||KFQuestions.restriction())return null;
    const signature=KFQuestions.review();
    if(!signature||used.has(signature)||incomplete(box,signature))return null;
    if(task!=='quiz'){
      if([...document.querySelectorAll(forms+',.unanswered,[data-answered=false],.question-unfinished,.answer-sheet .unfinish')].some(visible))return null;
      if(match(box,buttons,/^(下一页|下一题|下一部分|下一大题)$/).length)return null;
    }
    const re=task==='quiz'?/^(提交|提交答案|提交作答|确定|确认提交|完成作答)$/:task==='exam'?/^(交卷|提交试卷|确认交卷|提交考试|结束考试并交卷)$/:/^(提交作业|提交答案|提交本次作业|交作业|提交试卷|交卷)$/;
    const choices=match(box,buttons,re);
    if(choices.length!==1)return null;
    return {button:choices[0],signature,box};
  }
  async function commit({task,signature,token}){
    const check=locate(task);
    if(!check||signature!==check.signature||!await KFQuestions.reviewImages()||!await valid(token))return false;
    const now=locate(task);
    if(!now||now.signature!==signature||now.button!==check.button)return false;
    const before=new Set([...document.querySelectorAll(alerts)].filter(visible));
    const dialogs=new Set([...document.querySelectorAll(forms)].filter(visible));
    used.add(signature);
    now.button.click();
    let confirmed=false;
    for(let i=0;i<35;i++){
      await wait(140);
      if(KFQuestions.restriction())return false;
      const messages=[...document.querySelectorAll(alerts)].filter(e=>visible(e)&&!before.has(e)).map(text);
      if(messages.some(t=>/失败|未完成|异常|错误|验证/.test(t)))return false;
      if(task==='quiz'&&!visible(now.box))return 'accepted';
      if(messages.some(t=>/提交成功|交卷成功|成功提交|已成功交卷/.test(t)))return 'accepted';
      if(task==='quiz'){
        const finish=match(now.box,'.is-finish,.close-btn,.btn',/^(完成|关闭|继续学习|继续播放|知道了)$/);
        if(finish.length===1&&now.box.querySelector('.is-finish,.answer-result,.quiz-result')&&!confirmed&&await valid(token)){
          confirmed=true;finish[0].click();
        }
        continue;
      }
      const open=[...document.querySelectorAll(forms)].filter(e=>visible(e)&&!dialogs.has(e));
      if(!confirmed&&open.length){
        const inner=open.filter(e=>!open.some(x=>x!==e&&e.contains(x)));
        if(inner.length!==1)return false;
        const dlg=inner[0];
        if(!dlg||!/交卷|提交试卷|提交作业|提交答案|确认提交/.test(text(dlg))||/未作答|未答|未完成|空题|漏答|验证|警告/.test(text(dlg)))return false;
        const yes=match(dlg,buttons,/^(确定|确认|确认交卷|确认提交|提交|交卷)$/);
        if(yes.length!==1||!await KFQuestions.reviewImages()||!await valid(token)||!enabled(yes[0])||
           KFQuestions.kind()!==task||KFQuestions.review()!==signature||KFQuestions.restriction())return false;
        confirmed=true;yes[0].click();
      }
    }
    return 'unknown';
  }
  async function advance({task,ref,token}){
    if(!['work','exam'].includes(task)||task!==KFQuestions.kind()||KFQuestions.review()!==ref||used.has(ref))return false;
    const cx=task==='exam'&&KFQuestions.cxPaper();
    const nav='.questionLi .nextDiv a.jb_btn.examQuestionNav';
    const next=match(document,'button,[role=button],.examPaper .el-button,.next-topic.next-t,.next-question,a.nextBtn'+(cx?','+nav:''),/^下一题$/);
    if(next.length!==1)return false;
    const allowed=()=>!next[0].matches('button[type=submit],.submitBtn')&&!next[0].closest('[role=dialog],form')&&
      (!next[0].matches('a[href]')||cx&&next[0].matches(nav)&&/^javascript:(?:;|void\(0\);?)$/i.test(next[0].getAttribute('href')));
    if(!allowed()||
       !await KFQuestions.reviewImages()||!await valid(token)||!enabled(next[0])||KFQuestions.review()!==ref)return false;
    if(!allowed()||text(next[0])!=='下一题'||KFQuestions.restriction())return false;
    used.add(ref);next[0].click();return true;
  }
  async function valid(token){
    if(!token||!KFView.frameActive())return false;
    try{return (await chrome.runtime.sendMessage({kind:'actionCheck',token}))?.data===true;}catch{return false;}
  }
  globalThis.KFActions={locate,commit,advance,valid,visible,enabled};
})();
