from live_fixture import *
with sync_playwright() as p:
    ctx,w,load,send,popup=setup(p)
    studypages(ctx)
    ctx.set_default_timeout(3500)
    creds(w)
    q,tid=load(QA)
    q.wait_for_timeout(1500)
    assert len(send(tid,'discussion')['questions'])==2
    assert not w.evaluate('calls')
    qa=popup(tid)
    qa.locator('body').screenshot(path=root/'qa3.png')
    qa.click('#ask');qa.wait_for_timeout(800)
    print('QA',qa.locator('#jobStatus').text_content(),w.evaluate('calls'))
    assert len(w.evaluate('calls'))==2
    qa.fill('#preview','如何规划一个学期？');qa.click('#ask');qa.wait_for_timeout(600)
    assert len(w.evaluate('calls'))==2
    print('PASS: QA draft only, duplicate skip')
    h,i=load(HOMEWORK);h.wait_for_timeout(3300)
    print('AutoAI',w.evaluate('calls'))
    h.screenshot(path=root/'ai-dock.png',clip={'x':0,'y':90,'width':430,'height':700})
    assert len(w.evaluate('calls'))==4
    assert not h.evaluate('window.submitted') and h.locator('input:checked').count()==0
    a=popup(i);a.click('#aiTab');a.wait_for_timeout(850)
    print('job',a.locator('#jobStatus').text_content())
    a.get_by_text('填入本题').first.click(timeout=2000)
    assert h.locator('input:checked').count()==1 and not h.evaluate('window.submitted')
    h.bring_to_front();h.wait_for_timeout(3300)
    assert len(w.evaluate('calls'))==4,w.evaluate('calls')
    print('PASS: auth, no submit, no duplicate remaining calls')
    h.evaluate("document.querySelectorAll('legend')[1].innerText='新题目三'")
    h.wait_for_timeout(3200)
    print('After SPA',w.evaluate('calls'))
    assert len(w.evaluate('calls'))==5
    off,z=load(HOMEWORK+'?off=true');cfg(w,z,autoAnswer=False)
    off.wait_for_timeout(3000)
    assert len(w.evaluate('calls'))==5
    print('PASS: on-page change and per-tab opt-out')
    x,k=load(HOMEWORK.replace('homework','homeworkList'));x.wait_for_timeout(2700)
    assert len(w.evaluate('calls'))==5
    print('PASS: task list no invocation')
    ctx.close()
