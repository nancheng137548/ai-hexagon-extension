"""Real wall-clock tests with local media, no injected watch history or virtual time."""
from pathlib import Path
import sys,time,subprocess,os
import boot
root=boot.root
target=int(sys.argv[1]) if len(sys.argv)>1 else 25
assert 1<=target<=25
if len(sys.argv)>2:
    boot.ext=(root/sys.argv[2]).resolve()
    assert boot.ext.is_relative_to(root.parent) and (boot.ext/'manifest.json').is_file()
from live_fixture import *
mediafile=root/'endurance08.webm'
if not mediafile.exists():
    subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','color=color=0x152C45:s=240x136:r=5:d=3460','-an','-c:v','libvpx','-threads','1','-g','10','-deadline','realtime','-cpu-used','8',str(mediafile)],check=True)
content=mediafile.read_bytes()
course='https://studyvideoh5.zhihuishu.com/stuStudy?courseId=8801'
nested='https://mooc2-ans.chaoxing.com/mycourse/studentstudy?courseId=8802&clazzid=8&chapterId=1'
def serve(route):
    url=route.request.url
    if 'offline.webm' in url:
        start=int(route.request.headers.get('range','bytes=0-').split('=')[1].split('-')[0])
        return route.fulfill(status=206,body=content[start:],content_type='video/webm',headers={'Content-Range':f'bytes {start}-{len(content)-1}/{len(content)}','Accept-Ranges':'bytes'})
    if 'studentstudy' in url:
        body='<iframe src="https://video1.chaoxing.com/ananas/modules/video" width=580 height=340></iframe>'
    else:
        body='<video width="480" height="270" controls muted src="/offline.webm"></video><script>window.v=document.querySelector("video");window.acted=[];for(const evt of ["play","pause","waiting","playing","seeking","ratechange"])v.addEventListener(evt,()=>acted.push([evt,performance.now(),v.currentTime,v.playbackRate]))</script>'
    route.fulfill(body='<!DOCTYPE html><meta charset="utf-8">'+body,content_type='text/html; charset=utf-8')
def run():
  with sync_playwright() as p:
    ctx,w,load,send,pop=setup(p)
    try:
        ctx.route('https://studyvideoh5.zhihuishu.com/**',serve)
        ctx.route('https://*.chaoxing.com/**',serve)
        ctx.set_default_timeout(10000)
        a,t=load(course)
        b,u=load(nested)
        other,k=load(course)
        idle=ctx.new_page()
        idle.set_content('<p>Focus holder</p>')
        cfg(w,t,'zhs',minutes=target,speed=2,muted=True,finish='close',next=False)
        cfg(w,u,'cx',minutes=target,speed=1.25,muted=True,finish='pause',next=False)
        cfg(w,k,'zhs',minutes=0,speed=1.75,muted=True,finish='pause',next=False)
        assert all(send(x,'state')['used']==0 for x in [t,u,k])
        cap=target*60
        print('START REAL',target,'min',w.evaluate('chrome.runtime.getManifest().version'),time.strftime('%F %T'),flush=True)
        t0=time.monotonic()
        events={}
        a.on('close',lambda page:events.update(closed=time.monotonic()-t0))
        assert send(t,'start') and send(u,'start')
        fr=b.frames[-1]
        pause_start=resume=None
        alt=False;stopped=False;moved=False
        lastlog=-60;close_time=None;pause_end=None
        while time.monotonic()-t0<cap+40:
            elapsed=time.monotonic()-t0
            if pause_start is None and elapsed>cap*.16:
                a.evaluate('v.pause()');pause_start=time.monotonic()
                idle.wait_for_timeout(300)
                paused=send(t,'state')['used']
                a.evaluate('v.currentTime+=25')
            if pause_start and not resume and time.monotonic()-pause_start>=4:
                assert abs(send(t,'state')['used']-paused)<180
                a.evaluate('v.play()')
                resume=time.monotonic()
                print('PAUSE/SEEK',round(resume-pause_start,3),flush=True)
            if not alt and elapsed>cap*.35:
                assert send(k,'start');alt=True
            if alt and not stopped and elapsed>cap*.55:
                assert send(k,'stop');stopped=True
                assert not send(k,'state')['running']
                a.evaluate('v.playbackRate=1.5')
                print('SAME COURSE OVERLAP completed',round(elapsed,1),flush=True)
            if not moved and elapsed>cap*.73:
                moved=True
                other.evaluate("history.pushState({},'', '/homework?courseId=8801');document.body.innerHTML='<textarea>fixture unsaved</textarea>'")
            if b.is_closed():raise AssertionError('pause-only tab was closed')
            if pause_end is None and fr.evaluate('v.paused') and elapsed>4:
                pause_end=time.monotonic()-t0
                print('PAUSE_ONLY',round(pause_end,3),'real seconds',flush=True)
            if a.is_closed() and pause_end is not None:
                close_time=events.get('closed',time.monotonic()-t0)
                break
            if elapsed-lastlog>=min(cap*.2,60):
                lastlog=elapsed
                values=[None if pg.is_closed() else round(send(id,'state')['used']/1000,3) for pg,id in [(a,t),(b,u),(other,k)]]
                print('elapsed',round(elapsed,3),'tracked(s)',values,flush=True)
            idle.wait_for_timeout(300 if abs(cap-elapsed)<20 else 850)
        assert close_time and pause_end,(events,pause_end)
        assert not other.is_closed() and other.locator('textarea').input_value()=='fixture unsaved'
        assert not send(u,'state')['running']
        c,ct=load(course)
        totals=[send(ct,'state')['used']/1000,send(u,'state')['used']/1000]
        assert all(cap<=x<cap+4 for x in totals),totals
        measured=close_time-(resume-pause_start)
        print('REAL results: wall after pause',round(measured,3),'pause only',round(pause_end,3),'ledger',totals,'time',time.strftime('%F %T'),flush=True)
        assert cap-.65<=measured<cap+9 and cap-.65<=pause_end<cap+9,(measured,pause_end)
        print('PASS real daily goal, no seeded progress, 2x/1.5x, nested player, overlap, pause and seek, correct tab, homework preserved',flush=True)
    finally:ctx.close()
if __name__=='__main__':run()
