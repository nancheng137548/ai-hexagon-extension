"""Offline checks for a course shell that stays open while a child changes pages."""
from live_fixture import *

YKT='https://www.yuketang.cn/v2/web/studentLog/601'
CX='https://mooc2-ans.chaoxing.com/mycourse/studentstudy?courseId=702&clazzid=9'
PORTAL='https://mooc1.xueyinonline.com/nodedetailcontroller/visitnodedetail?courseId=703&knowledgeId=1'

def nested_pages(ctx):
    def serve(route):
        u=route.request.url
        if '/media.webm' in u:
            # A seek needs the same byte-range support as a real video server.
            data=(root/'long.webm').read_bytes()
            start=int(route.request.headers.get('range','bytes=0-').split('=')[1].split('-')[0])
            return route.fulfill(status=206,body=data[start:],content_type='video/webm',
                headers={'Content-Range':f'bytes {start}-{len(data)-1}/{len(data)}','Accept-Ranges':'bytes'})
        if '/visitnodedetail' in u:
            # Public portal layout, plus a simulated sibling homework tab.
            body="""<iframe class="ignoreRemove" width="900" height="100" src="https://www.xueyinonline.com/portal/new-header"></iframe>
                <iframe class="ans-attach-online ans-insertvideo-online" width="676" height="380" src="/ananas/modules/video/index.html"></iframe>
                <iframe hidden id="homework" width="676" height="380" src="https://mooc1.chaoxing.com/ananas/modules/work/index.html"></iframe>
                <iframe class="ans-attach-online insertdoc-online-ppt" width="676" height="600" src="/ananas/modules/pdf/index.html"></iframe>"""
        elif any(path in u for path in ['/portal/new-header','/modules/pdf/','/modules/work/']):
            body='<main>课程内容</main>'
        elif '/studentLog/' in u:
            body='<iframe class="tab-pane-content-iframe" width="740" height="480" src="/pro/lms/courseA/601/studycontent"></iframe>'
        elif 'studentstudy' in u:
            body='<iframe width="740" height="480" src="https://mooc1.chaoxing.com/knowledge/cards"></iframe>'
        elif '/knowledge/cards' in u:
            body='<iframe width="650" height="385" src="https://video1.chaoxing.com/ananas/modules/video"></iframe>'
        else:
            body='<video width="500" height="280" muted controls src="/media.webm"></video>'
        route.fulfill(body=body,content_type='text/html; charset=utf-8')
    for pattern in ['https://*.yuketang.cn/**','https://*.chaoxing.com/**','https://*.xueyinonline.com/**']:
        ctx.route(pattern,serve)

def sibling_transition(load,w,send):
    pg,tab=load(PORTAL)
    try:
        player=next(f for f in pg.frames if '/modules/video/' in f.url)
        cfg(w,tab,'cx',next=False,muted=True,autoAnswer=False)
        assert send(tab,'state')['hasVideo'] and send(tab,'start')
        player.wait_for_function("document.querySelector('video').currentTime>.45")
        def show_work(show):
            pg.evaluate("""open=>{
                document.querySelector('.ans-insertvideo-online').hidden=open;
                document.querySelector('#homework').hidden=!open;
            }""",show)
        show_work(True)
        player.wait_for_function("document.querySelector('video').paused",polling=60,timeout=3200)
        pg.wait_for_timeout(350)
        s=send(tab,'state')
        assert s['blocked'] and not s['running'] and not s['hasVideo']
        pos=player.evaluate("document.querySelector('video').currentTime")
        assert abs(s['used']-pos*1000)<170,(s['used'],pos)
        show_work(False)
        pg.wait_for_timeout(1950)
        back=send(tab,'state')
        assert back['hasVideo'] and not back['running'] and back['used']==s['used']
        assert player.evaluate("document.querySelector('video').paused")
        print('PASS portal video and document, hidden player stopped on sibling homework, saved ms',round(back['used']))
    finally:
        pg.close()

def transition(load,w,send,url,site,level):
    pg,tab=load(url)
    try:
        cfg(w,tab,site,next=False,muted=True,autoAnswer=False)
        player=pg.frames[-1]
        assert send(tab,'state')['hasVideo']
        if site=='ykt':
            pg.evaluate("""()=>{const f=document.createElement('iframe');f.hidden=true;
              f.src='/homework/hidden';document.body.append(f)}""")
            pg.wait_for_timeout(400)
        assert send(tab,'start')
        player.wait_for_function("()=>{const v=document.querySelector('video');return v&&!v.paused&&v.currentTime>1.05}")
        assert send(tab,'state')['running']
        # The platform can retain the video element while changing only a nested route.
        pg.frames[level].evaluate("history.pushState({},'', '/homework/answer')")
        pg.wait_for_timeout(1950)
        state=send(tab,'state')
        paused=player.evaluate("document.querySelector('video').paused")
        print(site,level,'paused',paused,'running',state['running'],'video offered',state['hasVideo'])
        assert paused and not state['running'] and not state['hasVideo'],(site,level,paused,state['running'],state['hasVideo'])
        try:
            send(tab,'start')
        except ValueError:
            pass
        else:
            raise AssertionError('restart accepted on homework')
        pg.wait_for_timeout(1000)
        assert send(tab,'state')['used']==state['used']
        assert player.evaluate("document.querySelector('video').paused")
        pg.frames[level].evaluate("history.back()")
        pg.wait_for_timeout(500)
        restored=send(tab,'state')
        assert restored['hasVideo'] and not restored['running'] and player.evaluate("document.querySelector('video').paused")
        assert send(tab,'start')
        player.wait_for_function("!document.querySelector('video').paused")
        send(tab,'stop')
    finally:
        pg.close()

def run():
    with sync_playwright() as p:
        ctx,w,load,send,pop=setup(p)
        ctx.set_default_timeout(5200)
        nested_pages(ctx)
        try:
            failed=[]
            for url,site,level in [(YKT,'ykt',1),(CX,'cx',2),(CX,'cx',1)]:
                try:
                    transition(load,w,send,url,site,level)
                except AssertionError as exc:
                    failed.append((site,level,str(exc)))
            assert not failed,failed
            print('PASS same-origin, cross-origin and intermediate homework transitions')
            sibling_transition(load,w,send)
        finally:
            ctx.close()

if __name__=='__main__':run()
