from live_fixture import *
with sync_playwright() as p:
    ctx,w,load,send,popup=setup(p)
    studypages(ctx)
    a,t=load(LEARN+'&timer=1')
    b,u=load(LEARN.replace('987654321','987654322')+'&timer=1')
    cfg(w,t,minutes=25);cfg(w,u,minutes=25)
    ui=popup(t)
    ui.select_option('#speed','2')
    ui.click('#muted')
    ui.close()
    def seed(cid,ms):
        w.evaluate("async ([cid,ms])=>chrome.storage.local.set({[await keyFor('smart:'+cid+':1250')]:{day:KF.day(),used:ms,until:0}})",[cid,ms])
    seed('987654321',1440000)
    seed('987654322',1494000)
    print('start',send(t,'state'))
    send(t,'start',row='0.1');send(u,'start',row='0.1')
    begin=time.monotonic()
    a.wait_for_timeout(2400)
    print('start2',send(u,'state'))
    b.click('#hw')
    a.evaluate('document.querySelector("video").pause()')
    a.wait_for_timeout(450);used=send(t,'state')['used'];print('paused',used)
    a.wait_for_timeout(3800);assert abs(send(t,'state')['used']-used)<100
    assert not b.is_closed() and not send(u,'state')['running']
    a.evaluate('document.querySelector("video").currentTime=35')
    a.wait_for_timeout(700)
    assert abs(send(t,'state')['used']-used)<120
    a.evaluate('document.querySelector("video").play()')
    b.bring_to_front()
    print('pause and seek do not count. No closure on navigating to homework.')
    while not a.is_closed() and time.monotonic()-begin<76:
        b.wait_for_timeout(3000)
        if not a.is_closed():
            try: print(round(time.monotonic()-begin,1),send(t,'state')['used'])
            except: pass
    elapsed=time.monotonic()-begin
    print('tab closed',a.is_closed(),elapsed, 'other tab open',not b.is_closed())
    assert a.is_closed() and not b.is_closed() and 63<elapsed<75
    c,v=load(LEARN+'&timer=1')
    assert send(v,'state')['used']>=1500000
    assert not send(v,'state')['running']
    print('OK: actual-play goal verified across tabs and reload.')
    ctx.close()
