"""Do not spend API tokens on ambiguous, hidden or obsolete tasks."""
from live_fixture import *
from tasks04 import ax
def choice(stem='请选择一种颜色',name='sample',attrs=''):
    return f'<fieldset {attrs}><legend>{stem}</legend><label><input type=radio name="{name}">红色</label><label><input type=radio name="{name}">黄色</label></fieldset>'
def replace(p,body):
    p.evaluate('(html)=>document.body.innerHTML=html',body)
def slow(w,delay=1100):
    creds(w)
    w.evaluate("""delay=>{const original=fetch;globalThis.fetch=async(...args)=>{
      const res=await original(...args);await new Promise(done=>setTimeout(done,delay));return res;
    }}""",delay)
def until(page,probe,timeout=5):
    begin=time.monotonic()
    while time.monotonic()-begin<timeout:
        if probe():return
        page.wait_for_timeout(65)
    raise AssertionError('condition not met')
def run():
  with sync_playwright() as p:
    ctx,w,load,send,pop=setup(p);ctx.set_default_timeout(4000);studypages(ctx)
    try:
        x,t=load(HOMEWORK)
        for attrs in ['style="opacity:0"','hidden','style="visibility:hidden"','inert','aria-hidden="true"','style="display:none"']:
            replace(x,f'<section {attrs}>'+choice()+'</section>')
            assert not send(t,'questions',auto=True),attrs
        for broken in [
           choice().replace('红色',''),choice().replace("黄色","红色"),
           choice().replace('红色','A. 红色').replace('黄色','C. 黄色'),
           choice().replace('红色','B. 红色'),choice().replace('红色','A. 红色').replace('黄色','A. 黄色'),
           '<fieldset><legend>题目还在加载</legend><label><input type="radio">红色</label></fieldset>',
           choice().replace('红色','<img width="70" height="80" src="/notake.png">')]:
            replace(x,broken)
            assert not send(t,'questions',auto=True),broken
        replace(x,'<div class=question-box><span class=title>总标题</span>'+choice(name='one')+choice(name='two')+'</div>')
        qs=send(t,'questions',auto=True)
        assert len(qs)==2 and all(q['body'].startswith('请选择一种颜色') for q in qs)
        print('PASS hidden, incomplete, duplicated, nested, and invalid option detection')
        for query in ['view=result','mode=review','isSubmitted=true','type=examList','page=cover','action=analysis','tab=history']:
            info=w.evaluate("q=>KF.identify('https://examloop.zhihuishu.com/exam/sample?'+q)",query)
            assert info['excluded'] and not info['task'],query
        assert w.evaluate("KF.identify('https://www.yuketang.cn/course?view=homework').task")=='work'
        assert w.evaluate("KF.identify('https://www.yuketang.cn/course#!/exercise/chapter').task")=='work'
        print('PASS query-mode and hash routes, archive and review excluded')
        replace(x,choice('验证中不得启动')+'<div class=yidun_popup>正在检测</div>')
        assert send(t,'state')['restriction'] and not send(t,'questions',auto=True)
        x.close()
        def status(t):
            return w.evaluate("async id=>(await chrome.storage.session.get('qa.'+id))['qa.'+id]||null",t)
        def started():
            return bool(w.evaluate("calls.length"))
        for n,action in enumerate([
            "document.body.insertAdjacentHTML('beforeend','<div class=yidun_popup>验证</div>')",
            "document.querySelector('legend').innerText='新页面题目改变'",
            "document.querySelector('fieldset').style.opacity='0'",
            "document.querySelectorAll('input')[1].checked=true",
            "document.body.insertAdjacentHTML('beforeend','<section class=notice>不允许使用 AI 工具</section>')"
        ]):
            slow(w)
            p1,tid=load(HOMEWORK.replace('987654321',str(8001000+n)))
            replace(p1,choice('等待过程中换题'+str(n)))
            cfg(w,tid,workFill=True,batch=1)
            until(p1,started)
            p1.evaluate(action)
            p1.wait_for_timeout(1450)
            assert not p1.locator('input').first.is_checked()
            row=status(tid)
            assert not row or not any(r['body'].startswith('等待过程中') for r in row['results']),row
            p1.close()
        print('PASS late model responses do not survive a verification gate, a new question, hidden controls or a user answer')
        # Two visible pages from the same course. Ensure enough overlap to test
        # shared in-flight results, not just the cache after the first response.
        slow(w,3100)
        a,k=load(HOMEWORK+'?panel=one')
        replace(a,choice('同一门课并发复用测试'))
        cfg(w,k,workFill=True)
        until(a,started)
        b,u=load(HOMEWORK+'?panel=two')
        replace(b,choice('同一门课并发复用测试'))
        cfg(w,u,workFill=True)
        until(b,lambda:bool(status(u) and status(u)['busy']),3.0)
        until(b,lambda:b.locator('input:checked').count()==1,6)
        assert a.locator('input:checked').count()==1 and w.evaluate('calls.length')==1
        assert status(u)['results'][0]['source']=='同课复用',status(u)
        print('PASS concurrent same-course tabs share exactly one identical model request and fill independent controls')
        a.close();b.close()
        creds(w)
        page,key=load(HOMEWORK.replace('987654321','882210'))
        replace(page,choice('同一题在两处出现','one')+choice('同一题在两处出现','two'))
        cfg(w,key,workFill=True)
        until(page,lambda:page.locator('input:checked').count()==2)
        assert w.evaluate('calls.length')==1 and page.locator('input[name=two]').first.is_checked()
        print('PASS same prompt twice on a single page has two controls but one request')
        page.close()
    finally:ctx.close()
if __name__=='__main__':run()
