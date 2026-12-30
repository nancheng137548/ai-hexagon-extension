"""A stop is sticky per tab; a resume must not repeat a pending operation."""
from guard_inputs08 import *
def run():
  with sync_playwright() as p:
    ctx,w,load,send,pop=setup(p)
    studypages(ctx);ctx.set_default_timeout(5500)
    creds(w)
    def paused(tab,value):
        d=send(tab,'state')
        assert send(tab,'setHold',view=d['view'],held=value)['held']==value
        assert send(tab,'state')['held']==value
    def calls():return w.evaluate("calls.length")
    try:
        a,t=load(LEARN+'&timer=1')
        b,u=load(LEARN+'&timer=1')
        send(t,'start');send(u,'start')
        a.wait_for_timeout(650)
        ax(a,'暂停本页自动操作')
        a.wait_for_timeout(450)
        assert send(t,'state')['held'] and a.evaluate('v.paused') and send(u,'state')['running']
        a.reload();a.wait_for_timeout(700)
        assert send(t,'state')['held'] and not send(u,'state')['held']
        assert send(t,'monitor')['held']
        initial=send(t,'state')['view']
        a.goto(HOMEWORK);a.wait_for_timeout(2400)
        assert send(t,'state')['held'] and not calls()
        assert send(t,'setHold',view=initial,held=False)['stale']
        paused(t,False);a.wait_for_timeout(3200)
        assert not calls(),('resumed page invoked the model before a manual start',calls())
        ax(a,'开始答题')
        until(a,lambda:calls()==2)
        print('PASS pause across navigation and reload, isolated same-course tab, deliberate restart')
        opt=ctx.new_page();opt.goto(w.url.replace('service.js','options.html'))
        opt.locator('#pauseTabs').click()
        until(opt,lambda:send(t,'state')['held'] and send(u,'state')['held'])
        assert b.evaluate('v.paused') and not b.is_closed()
        print('PASS task center pauses all connected pages without closing them')
        ui=pop(u)
        assert ui.locator('#hold').inner_text()=='解除本页暂停'
        ui.click('#hold')
        until(ui,lambda:not send(u,'state')['held'])
        assert send(t,'state')['held'] and not send(u,'state')['running']
        ui.click('#primary')
        until(ui,lambda:send(u,'state')['running'])
        ui.click('#hold')
        until(ui,lambda:send(u,'state')['held'] and not send(u,'state')['running'])
        print('PASS popup hold and restart do not affect the other tab')
        c,k=load(HOMEWORK.replace('987654321','75555210'))
        cfg(w,k,workFill=True,workSubmit=True,submitDelay=4)
        c.evaluate("document.querySelector('button').innerText='提交作业'")
        until(c,lambda:bool(w.evaluate("async id=>(await read(ses,jobKey(id)))?.waitUntil>0",k)))
        paused(k,True)
        c.wait_for_timeout(4900)
        assert not c.evaluate('window.submitted') and send(k,'state')['held']
        print('PASS pending submit is cancelled when tab is held')
        n=calls()
        z,idx=load(QA.replace('1234','456789'))
        paused(idx,True);cfg(w,idx,qaAuto=True)
        z.reload()
        z.wait_for_timeout(3000)
        paused(idx,False)
        z.wait_for_timeout(2900)
        assert calls()==n
        print('PASS no paid requests during hold or immediately after release on QA page')
    finally:ctx.close()
if __name__=='__main__':run()
