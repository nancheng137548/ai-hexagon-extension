"""Check shared accounting when a later player is the first one to flush."""
from live_fixture import *
with sync_playwright() as p:
    ctx,w,load,send,pop=setup(p)
    studypages(ctx)
    try:
        a,t=load(LEARN+'&timer=1')
        b,u=load(LEARN+'&timer=1')
        cfg(w,t,minutes=25,speed=2,muted=True)
        cfg(w,u,minutes=0,speed=1)
        send(t,'start')
        a.wait_for_function('!v.paused&&v.currentTime>3.5',timeout=4500)
        send(u,'start')
        b.wait_for_function('!v.paused&&v.currentTime>0.4',timeout=2500)
        b.evaluate('v.pause()')
        b.wait_for_timeout(300)
        a.evaluate('v.pause()')
        a.wait_for_timeout(450)
        expected=a.evaluate('v.currentTime')*500
        first=send(t,'state')['used']
        other=send(u,'state')['used']
        print('overlap millis: actual vs stored vs second',expected,first,other)
        assert abs(expected-first)<150 and abs(other-first)<150
        print('PASS same course overlap only counts once, including the early interval')
        send(u,'stop')
        send(t,'stop')
        a.wait_for_timeout(300)
        w.evaluate("""async()=>chrome.storage.local.set({[await keyFor('smart:987654321:1250')]:{day:KF.day(),used:1496000,until:0}})""")
        cfg(w,u,minutes=25,finish='pause')
        send(t,'start')
        a.wait_for_timeout(450)
        a.evaluate('v.pause()')
        a.wait_for_timeout(300)
        send(u,'start')
        b.wait_for_timeout(5400)
        assert not b.is_closed() and b.evaluate('v.paused') and not send(u,'state')['running']
        # Emulate the alarm for the other tab after the common goal has been reached.
        w.evaluate("""async id=>{let r=(await chrome.storage.session.get('run.'+id))['run.'+id];
        if(r)await chrome.tabs.sendMessage(id,{cmd:'sample',token:r.token},{frameId:0})}""",t)
        b.wait_for_timeout(350)
        assert not a.is_closed() and not send(t,'state')['running']
        print('PASS paused tab retained, running tab used its own pause-only preference')
    finally:
        ctx.close()
