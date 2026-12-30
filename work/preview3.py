from live_fixture import *
with sync_playwright() as p:
    ctx,w,load,send,pop=setup(p)
    studypages(ctx)
    a,t=load(LEARN+'&timer=1')
    a.evaluate("""()=>{document.querySelectorAll('.point')[0].firstElementChild.innerText='英国的形成过程';document.querySelector('h2').innerText='英国的形成过程';document.querySelector('#stamp').innerText='00:00:22 - 00:02:53';}""")
    send(t,'showPanel')
    a.wait_for_timeout(450)
    dock=a.locator('[data-kefan=panel]')
    assert dock.count()==1
    box=dock.bounding_box()
    assert box['x']>=4 and box['y']>=4 and box['height']>300 and box['height']+box['y']<=850,box
    dock.screenshot(path=root/'panel-preview.png',omit_background=True,style='html,body{background:transparent!important}body{color:transparent!important}')
    a.mouse.move(box['x']+115,box['y']+20)
    a.mouse.down()
    a.mouse.move(box['x']+285,box['y']+96,steps=3)
    a.mouse.up()
    second=dock.bounding_box()
    assert second['x']>box['x']+120
    a.mouse.click(second['x']+317,second['y']+23)
    a.wait_for_timeout(350)
    assert dock.bounding_box()['height']<60
    send(t,'showPanel')
    assert dock.bounding_box()['height']>300
    print('PASS dock bounds, drag, minimize and reopen')
    b,u=load(LEARN+'&timer=1')
    cfg(w,u,next=False)
    b.evaluate("document.querySelector('#stamp').innerText='00:00:01 - 00:00:09'")
    send(u,'start')
    b.wait_for_timeout(1250)
    b.evaluate('v.currentTime=8.93')
    b.wait_for_timeout(1000)
    assert not send(u,'state')['running']
    assert not w.evaluate("async()=>Object.keys(await chrome.storage.local.get(null)).filter(x=>x.startsWith('seen.'))")
    print('PASS seek near end does not create local completion')
    c,k=load(HOME)
    c.evaluate("document.querySelectorAll('[id^=knowledgeId]')[1].querySelector('span').textContent='100'")
    state=send(k,'state')
    assert state['done']==2 and not state['showDirectory'] and not c.evaluate('window.bad')
    print('PASS all completed: no replay and no preview fallback')
    z,i=load(LEARN+'&timer=1')
    z.evaluate("document.querySelector('#stamp').innerText='00:00:03 - 00:00:05'")
    cfg(w,i,next=False)
    send(i,'start')
    z.wait_for_timeout(2950)
    assert z.evaluate('v.paused && v.currentTime>=5 && v.currentTime<5.55') and not send(i,'state')['running']
    print('PASS single clip mode ends with no next navigation')
    ctx.close()
