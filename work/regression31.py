"""Synthetic pages only. No real Chrome profile, credentials or network."""
from live_fixture import *

def resource_fixture(a):
    a.evaluate("""()=>{
      const cards=document.querySelector('#other');
      cards.innerHTML='<div class="item active"><span>视频</span><strong>导论（一）</strong></div><div class="item"><span>视频</span><strong>导论（二）</strong></div>';
      document.querySelector('#stamp').textContent='00:00:02 - 00:00:04';
      for(const row of document.querySelectorAll('.point:not(.active)'))row.remove();
      window.resources=[];
      [...cards.children].forEach((item,i)=>item.onclick=()=>{
        resources.push(i);
        for(const row of cards.children)row.classList.toggle('active',row===item);
        setTimeout(()=>document.querySelector('#stamp').textContent=i?'00:00:06 - 00:00:08':'00:00:02 - 00:00:04',300);
      });
    }""")

def run():
  with sync_playwright() as p:
    ctx,w,load,send,pop=setup(p)
    studypages(ctx)
    ctx.set_default_timeout(5500)
    failures=[]
    def check(match,name,*values):
        print('PASS' if match else 'FAIL',name,*values,flush=True)
        if not match:failures.append(name)
    try:
        a,t=load(LEARN+'&timer=1')
        resource_fixture(a)
        send(t,'start')
        a.wait_for_timeout(6600)
        stats=a.evaluate('[starts,resources,v.currentTime,v.paused]')
        check(stats[0:2]==[2,[1]] and 8<=stats[2]<8.5 and stats[3], 'two required clips on a single point',stats)
        b,u=load(LEARN+'&timer=1')
        resource_fixture(b)
        send(u,'start')
        b.wait_for_timeout(1750)
        check(b.evaluate('starts===0') and not send(u,'state')['running'], 'local logs cover both clips',b.evaluate('[starts,resources]'))
        c,k=load(LEARN.replace('321','987')+'&timer=1')
        cfg(w,k,minutes=11)
        send(k,'pin')
        cfg(w,k,minutes=13)
        send(k,'pin',remove=True)
        c.goto(LEARN.replace('321','111')+'&timer=1')
        c.wait_for_timeout(300)
        check(send(k,'state')['config']['minutes']==0,'forgetting course limit does not enable a different course timer',send(k,'state')['config']['minutes'])
        q,tid=load(QA)
        q.evaluate("""()=>{document.querySelector('.qa-list-container').innerHTML=`
            <li class="question-item"><span title="某某某大学">某某某大学</span><div class="question-content"><span title="第一个需要完整识别的问题是什么？">第一个需要完整…</span></div></li>
            <li class="question-item"><div class="question-content"><span>第一个需要完整识别的问题是什么?</span></div></li>
            <li class="question-item"><div class="question-content"><span>第二个需要回答的问题是什么？</span></div></li>
            <li class="question-item"><div class="question-content"><span>第三个需要回答的问题是什么？</span></div></li>`;}""")
        qa=send(tid,'discussion')
        check(qa['duplicates']==1 and len(qa['questions'])==3 and qa['questions'][0]['body'].startswith('第一个需要完整识别'), 'Q&A ignores author and expands ellipsis',qa)
        q.evaluate("""()=>{const rows=document.querySelectorAll('.question-item');rows[0].remove();}""")
        cfg(w,tid,batch=2)
        creds(w)
        # The panel polls for a newly connected API and the updated batch limit.
        q.wait_for_timeout(1500)
        # The floating panel is a closed shadow root. Select the button by its accessibility name.
        button=q.get_by_role('button',name='生成问答草稿')
        for i in range(2):
            await_button=button.count()
            if not await_button:
                tree=q.context.new_cdp_session(q)
                result=tree.send('Accessibility.getFullAXTree')
                node=next(n for n in result['nodes'] if n.get('name',{}).get('value')=='生成问答草稿' and n['role']['value']=='button')
                box=tree.send('DOM.getBoxModel',{'backendNodeId':node['backendDOMNodeId']})['model']['border']
                q.mouse.click((box[0]+box[4])/2,(box[1]+box[5])/2)
                tree.detach()
            else:button.click()
            q.wait_for_timeout(700)
        calls=w.evaluate('calls')
        check(len(calls)==3 and len(set(calls))==3,'panel advances past cached drafts',calls)
        h,j=load(HOMEWORK)
        h.evaluate("""()=>{document.body.innerHTML='<fieldset><legend>已写过的内容</legend><div contenteditable="true">草稿已存在</div></fieldset><fieldset><legend>已经锁定的题</legend><label><input disabled type=radio>甲</label><label><input disabled type=radio>乙</label></fieldset>'}""")
        h.wait_for_timeout(3200)
        check(w.evaluate('calls')==calls,'no automatic calls on existing rich text or locked questions',w.evaluate('calls'))
        assert not failures,failures
    finally:
        ctx.close()
if __name__=='__main__':run()
