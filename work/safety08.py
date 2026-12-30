"""No real submission. Intentional race and identity tests on local fixtures."""
from guard_inputs08 import *
def run():
  with sync_playwright() as p:
    ctx,w,load,send,pop=setup(p);studypages(ctx);ctx.set_default_timeout(6000)
    failed=[]
    def check(assertion,case,info=None):
        print('PASS' if assertion else 'FAILED',case,info if info is not None else '',flush=True)
        if not assertion:failed.append(case)
    def job(t):
        return w.evaluate("async id=>(await chrome.storage.session.get('qa.'+id))['qa.'+id]||null",t)
    def activate(page,t,**config):
        cfg(w,t,autoAnswer=False,workFill=True,**config)
        s=send(t,'state')
        qs=send(t,'questions',auto=True)
        assert qs,(s,qs)
        return w.evaluate("""([tab,view,questions])=>{
            globalThis.lastError='';
            handleAI({kind:'ask',task:'work',tab,view,questions,managed:true}).catch(e=>globalThis.lastError=e.message);
            return true;
        }""",[t,s['view'],qs])
    def start_early(seq,extra='',content=None):
        a,t=load(HOMEWORK.replace('987654321',str(770100001+seq)))
        replace(a,(content or choice())+extra+'<button onclick="window.presses++">提交作业</button>')
        a.evaluate('window.presses=0')
        activate(a,t,workSubmit=True,submitDelay=3)
        return a,t
    try:
        creds(w)
        for n,extra in enumerate([
            choice('下一页的试题','hidden1','hidden'),
            '<div data-question-total="12">共 12 道题</div>',
            '<div class="pagination"><button aria-label="下一页">›</button></div>',
            '<section><select name="q2"><option>还未作答</option></select></section>',
            '<div class=answer-sheet><span>剩余 2 题未作答</span></div>']):
            a,t=start_early(n,extra)
            a.wait_for_timeout(3700)
            check(a.evaluate('presses')==0,'incomplete form should not submit '+str(n),job(t).get('error') if job(t) else None)
            a.close()
        # A modal between the countdown and the click must veto the action.
        a,t=start_early(8)
        until(a,lambda:bool(job(t) and job(t)['waitUntil']))
        a.evaluate("document.body.insertAdjacentHTML('beforeend','<div role=alertdialog>网站提示，等待确认</div>')")
        a.wait_for_timeout(3550)
        check(not a.evaluate('presses'),'unrelated alert during countdown')
        a.close()
        # A stop issued before the asynchronous preflight can allocate its job.
        b,u=load(HOMEWORK+'?set=early')
        replace(b,choice('在网络请求前已经停止'))
        cfg(w,u,autoAnswer=False,workFill=True,reuseChoice=False)
        s=send(u,'state');qs=send(u,'questions',auto=True)
        creds(w)
        w.evaluate("""async ([tab,view,questions])=>{
          const started=handleAI({kind:'ask',task:'work',tab,view,questions,managed:true}).catch(e=>e.message);
          await handleAI({kind:'cancel',tab});await started;
        }""",[u,s['view'],qs])
        b.wait_for_timeout(600)
        check(not w.evaluate('calls.length') and not b.locator('input:checked').count(),'instant cancel before startup')
        b.close()
        # A canvas can be redrawn in place without changing src or dimensions.
        slow(w)
        c,k=load(HOMEWORK+'?set=image')
        replace(c,choice('识别画布上的颜色').replace('</legend>','<canvas height="45" width="70"></canvas></legend>'))
        c.evaluate("""()=>{window.draw=color=>{const g=document.querySelector('canvas').getContext('2d');g.fillStyle=color;g.fillRect(0,0,70,45)};draw('red')}""")
        activate(c,k,useVision=True)
        until(c,lambda:bool(w.evaluate('calls.length')))
        c.evaluate("draw('yellow')");c.wait_for_timeout(1800)
        check(c.locator('input:checked').count()==0 and not (job(k) or {}).get('results'),'redrawn canvas invalidates old result')
        c.close()
        # A second, unrelated choice changed by the user must invalidate a pending form.
        creds(w)
        d,j=start_early(10)
        until(d,lambda:bool(job(j) and job(j)['waitUntil']))
        d.evaluate("document.querySelector('legend').innerText='新的题干，完全不同的问题'")
        d.wait_for_timeout(3600)
        check(d.evaluate('presses')==0,'changed title before action')
        d.close()
        assert not failed,failed
    finally:ctx.close()
if __name__=='__main__':run()
