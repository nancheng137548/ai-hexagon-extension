"""One offline course, two tabs, an interrupted first resource and a second clip."""
from regression31 import resource_fixture
from live_fixture import *

def prepare(pg):
    resource_fixture(pg)
    pg.evaluate("document.querySelector('#stamp').textContent='00:00:02 - 00:00:06'")

def run():
    with sync_playwright() as p:
        ctx,w,load,send,pop=setup(p)
        studypages(ctx)
        ctx.set_default_timeout(6500)
        try:
            url=LEARN+'&timer=1'
            a,t=load(url)
            b,u=load(url)
            for pg,tab in [(a,t),(b,u)]:
                prepare(pg)
                cfg(w,tab,muted=True,next=True,resumeClips=True,skipDone=True)
            a.bring_to_front()
            assert send(t,'start')
            a.wait_for_function('!v.paused&&v.currentTime>3.25',polling=50)
            send(t,'stop')
            end=a.evaluate('v.currentTime')
            assert a.evaluate('v.paused') and 3.25<=end<4,end
            a.reload()
            prepare(a)
            a.wait_for_timeout(400)
            assert a.evaluate('v.paused&&!starts') and not send(t,'state')['running']
            assert send(t,'start')
            a.wait_for_function('!v.paused',polling=50)
            resume=a.evaluate('v.currentTime')
            assert end-.4<resume<end+.2,(end,resume)
            b.bring_to_front()
            assert send(u,'start')
            b.wait_for_function('!v.paused',polling=50)
            other=b.evaluate('v.currentTime')
            assert abs(other-resume)<.35,(resume,other)
            b.wait_for_function('v.currentTime>4.45',polling=50)
            send(u,'stop')
            secondEnd=b.evaluate('v.currentTime')
            assert b.evaluate('v.paused') and not a.evaluate('v.paused')
            a.bring_to_front()
            a.wait_for_function('starts===2&&resources.length===1&&v.currentTime>=8&&v.paused',timeout=11000)
            a.wait_for_timeout(1100)
            assert a.evaluate('JSON.stringify(resources)==="[1]"')
            assert b.evaluate('starts===1&&resources.length===0&&v.paused')
            states=[send(tab,'state') for tab in (t,u)]
            assert not any(s['running'] for s in states)
            first,second=(s['used'] for s in states)
            expected=((end-2)+(6-resume)+2)*1000
            print('stop/resume/second tab',round(end,3),round(resume,3),round(other,3))
            print('course ms, expected ms, concurrent ms',round(first),round(second),round(expected),round((secondEnd-other)*1000))
            assert abs(first-second)<5 and abs(first-expected)<350 and secondEnd-other>1
            marks=w.evaluate(r"""async()=>Object.keys(await chrome.storage.local.get(null)).filter(k=>/^(clip|seen)\./.test(k)).map(k=>k.split('.')[0])""")
            assert marks==['seen','seen'],marks
            assert send(u,'start')
            b.wait_for_timeout(1800)
            assert b.evaluate('starts===1&&v.paused') and not send(u,'state')['running']
            assert send(u,'state')['used']==second
            print('PASS reload, resume, overlap, next clip and no duplicate playback')
        finally:
            ctx.close()

if __name__=='__main__':run()
