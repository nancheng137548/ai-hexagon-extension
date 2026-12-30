"""Exercise the clip ledger with real video, reloads, seeks, range changes and quizzes."""
from live_fixture import *
def run():
 with sync_playwright() as p:
    ctx,w,load,send,pop=setup(p)
    studypages(ctx);ctx.set_default_timeout(6000)
    try:
        # Millisecond rounding can split a played prefix without creating a seek.
        example=[[2001,2599],[2600,3050],[6800,8000]]
        result=w.evaluate('spans=>KFTimeline.coverage(2000,8000,spans)',example)
        assert result['head']==3050 and result['covered']==2248 and not result['done'],result
        def clip(course,stamp='00:00:02 - 00:00:08',**settings):
            url=LEARN.replace('987654321',str(course))+'&timer=1'
            pg,t=load(url)
            pg.evaluate("s=>{document.querySelector('#stamp').textContent=s;document.querySelectorAll('.point:not(.active)').forEach(row=>row.remove())}",stamp)
            cfg(w,t,next=False,**settings)
            return pg,t
        def marks():
            return w.evaluate("""async()=>Object.entries(await chrome.storage.local.get(null)).filter(([k])=>/^(seen|clip)\\./.test(k)).map(([key,data])=>[key.split('.')[0],data])""")
        a,t=clip(800000001)
        assert send(t,'start')
        a.wait_for_function('!v.paused&&v.currentTime>4.3')
        pos=a.evaluate('v.currentTime')
        send(t,'stop')
        a.wait_for_timeout(250)
        progress=marks()
        print('partial clip',progress)
        assert len(progress)==1 and progress[0][0]=='clip'
        b,k=clip(800000001)
        send(k,'start')
        b.wait_for_function('!v.paused')
        p1=b.evaluate('v.currentTime')
        print('resume position',pos,p1)
        assert pos-.48<=p1<=pos+.38
        b.wait_for_function('v.paused&&v.currentTime>=8',timeout=6000)
        b.wait_for_timeout(300)
        assert marks()==[['seen',{'day':w.evaluate('KF.day()')}]],marks()
        c,z=clip(800000001)
        send(z,'start');c.wait_for_timeout(700)
        assert not send(z,'state')['running'] and not c.evaluate('starts')
        print('PASS two sessions merge confirmed coverage, completed clip skipped across tabs')
        d,i=clip(800000002)
        send(i,'start');d.wait_for_function('!v.paused&&v.currentTime>3.25')
        d.evaluate('v.currentTime=6.8')
        d.wait_for_function('v.paused&&v.currentTime>=8')
        d.wait_for_timeout(300)
        saved=marks()
        print('seek gaps',saved)
        assert len([r for r in saved if r[0]=='seen'])==1
        gaps=next(x[1]['spans'] for x in saved if x[0]=='clip')
        # The 6 s clip tolerates up to 150 ms between samples, never the jump to 6.8 s.
        prefix=2000
        for start,end in gaps:
            if start-prefix>150:break
            prefix=end
        assert len(gaps)>=2 and 2750<prefix<4000 and gaps[-1][0]>=6700,gaps
        e,j=clip(800000002)
        send(j,'start');e.wait_for_function('!v.paused')
        resumed=e.evaluate('v.currentTime')
        assert abs(resumed-(prefix/1000-.2))<.22 and 2.4<resumed<3.8,(gaps,resumed)
        send(j,'stop')
        f,n=clip(800000002,resumeClips=False)
        send(n,'start');f.wait_for_function('!v.paused')
        assert 1.9<f.evaluate('v.currentTime')<2.35
        send(n,'stop')
        g,m=clip(800000002,'00:00:11 - 00:00:23')
        send(m,'start');g.wait_for_function('!v.paused')
        assert 10.9<g.evaluate('v.currentTime')<11.4
        g.evaluate("document.querySelector('#stamp').innerText='00:00:26 - 00:00:32'")
        g.wait_for_timeout(1100)
        assert g.evaluate('v.paused') and not send(m,'state')['running']
        print('PASS gap not mistaken for completion, resume off, changed time range stops same player')
        h,y=clip(800000003,'00：04 至 00：19')
        assert send(y,'state')['clip']=='00:04 – 00:19'
        h.evaluate("document.querySelector('#stamp').textContent='00:61:02 - 00:61:50'")
        assert not send(y,'state')['clip']
        h.evaluate("document.querySelector('#stamp').textContent='00:00:04 - 00:00:08 / 00:00:10 - 00:00:12'")
        assert not send(y,'state')['clip']
        h.evaluate("document.querySelector('#stamp').innerHTML='<span hidden>00:00:01 - 00:00:10</span>00:00:15 — 00:00:18'")
        assert send(y,'state')['clip']=='00:00:15 – 00:00:18'
        print('PASS minute and full-width timestamps, malformed, ambiguous, and stale hidden ranges')
        q,tid=clip(800000004,'00:00:00 - 00:00:36')
        send(tid,'start');q.wait_for_function('!v.paused&&v.currentTime>0.5')
        q.evaluate('v.pause()');q.wait_for_timeout(1400)
        q.evaluate("document.body.insertAdjacentHTML('beforeend','<div data-video-quiz>暂停后出现的题</div>')")
        q.wait_for_timeout(1300)
        assert send(tid,'state')['task']=='quiz'
        q.evaluate("document.querySelector('[data-video-quiz]').remove()")
        q.wait_for_timeout(1800)
        assert q.evaluate('v.paused') and send(tid,'state')['running']
        send(tid,'stop')
        print('PASS a previously paused video remains paused after dismissing quiz')
    finally:ctx.close()
if __name__=='__main__':run()
