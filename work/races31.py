"""Use delayed local replies to check that navigating or typing wins over a pending batch."""
from live_fixture import *

with sync_playwright() as p:
    ctx,w,load,send,pop=setup(p)
    studypages(ctx)
    try:
        creds(w)
        w.evaluate("""()=>{
          const reply=globalThis.fetch;
          globalThis.fetch=async(...args)=>{
            const result=await reply(...args);
            await new Promise(ok=>setTimeout(ok,950));
            return result;
          };
        }""")
        q,t=load(QA)
        qa=pop(t)
        qa.click('#ask')
        qa.wait_for_timeout(250)
        assert len(w.evaluate('calls'))==1
        q.evaluate("""()=>{
          location.hash='#/web/questionDetail/1234/2?recruitId=456';
          document.body.innerHTML='<div class="questionDetail-div" data-question-id="1"><p class="question-content">前一题的内容是什么？</p></div>';
        }""")
        q.wait_for_timeout(1450)
        assert send(t,'discussion')['questions']==[]
        q.evaluate("""()=>{const e=document.querySelector('.questionDetail-div');e.dataset.questionId="2";e.querySelector("p").textContent="新详情里的问题是什么？"}""")
        assert len(w.evaluate('calls'))==1 and len(send(t,'discussion')['questions'])==1
        new=pop(t)
        assert '新详情里的问题' in new.locator('#preview').input_value()
        assert not new.locator('#results').inner_text()
        assert new.locator('#draftNum').inner_text()=='0'
        print('PASS Q&A list to detail, no late or cross-question drafts')
        h,j=load(HOMEWORK)
        for _ in range(24):
            if len(w.evaluate('calls'))==2:break
            h.wait_for_timeout(180)
        assert len(w.evaluate('calls'))==2
        h.locator('input[name=q2]').last.check()
        h.wait_for_timeout(2700)
        assert len(w.evaluate('calls'))==2
        assert h.locator('input[name=q2]').last.is_checked()
        assert not h.evaluate('window.submitted')
        print('PASS a manual choice during the first answer suppresses the queued second request')
        creds(w)
        batch,key=load(HOMEWORK+'?set=3')
        # Keep this request-count regression independent of the separate cache hit test.
        cfg(w,key,batch=2,reuseChoice=False)
        # The continuous queue now starts any visible third item independently
        # (covered in hex_faults). Reveal q3 only after a real manual choice
        # so this case keeps testing carry-over and exact request counts.
        batch.wait_for_timeout(3000)
        assert len(w.evaluate('calls'))==2
        batch.locator('input[name=q1]').first.check()
        batch.evaluate("""()=>{
          const field=document.createElement('fieldset');
          field.innerHTML='<legend>测试题三</legend><label><input type=radio name=q3>选项一</label><label><input type=radio name=q3>选项二</label>';
          document.body.append(field)
        }""")
        batch.wait_for_timeout(3600)
        results=w.evaluate("async id=>(await chrome.storage.session.get('qa.'+id))['qa.'+id].results.map(q=>q.body.split('\\n')[0])",key)
        assert results==['测试题二','测试题三'] and len(w.evaluate('calls'))==3,results
        print('PASS retains remaining answer when the next question enters the batch')
        a,tab=load(LEARN+'&timer=1')
        send(tab,'start')
        a.wait_for_timeout(370)
        a.evaluate("""()=>history.pushState({},'',location.href+'&view=homework')""")
        a.wait_for_timeout(1100)
        assert not send(tab,'state')['running'] and a.evaluate('v.paused')
        assert send(tab,'state')['task']=='work'
        try:
            send(tab,'start')
        except ValueError as e:
            assert '视频页' in str(e),e
        else:
            raise AssertionError('video controls accessible on a homework route')
        print('PASS query-only navigation stops playback and rejects restart on homework')
        a.evaluate("""()=>history.pushState({},'',location.href.replace('&view=homework',''))""")
        a.wait_for_timeout(450)
        assert not send(tab,'state')['task']
        send(tab,'start')
        a.wait_for_timeout(350)
        assert send(tab,'state')['running'] and not a.evaluate('v.paused')
        a.evaluate("""()=>{const e=document.createElement('textarea');document.body.append(e);e.focus()}""")
        a.keyboard.type('my own answer')
        a.wait_for_timeout(300)
        assert not send(tab,'state')['running'] and a.evaluate('v.paused')
        print('PASS typing without a mouse click returns manual control')
    finally:
        ctx.close()
