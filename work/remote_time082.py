"""Verify the final fraction of playback in a nested course player, offline."""
from platform08 import CX,YKT,nested_pages
from live_fixture import *

def run():
    with sync_playwright() as p:
        ctx,w,load,send,pop=setup(p)
        ctx.set_default_timeout(9500)
        nested_pages(ctx)
        failures=[]
        try:
            for mode,seconds,rate in [('stop',.42,1),('quiz',1.18,1),('work',.45,2),('verification',4.24,1)]:
                course=YKT if mode in ('stop','quiz') else CX
                pg,tab=load(course)
                player,host=pg.frames[-1],pg.frames[1]
                cfg(w,tab,'ykt' if course==YKT else 'cx',muted=True,next=False,speed=rate,
                    videoAuto=course==CX,autoAnswer=False)
                before=send(tab,'state')['used']
                if course==CX:
                    pg.evaluate("dispatchEvent(new Event('popstate'))")
                else:
                    assert send(tab,'start')
                player.wait_for_function("t=>{const v=document.querySelector('video');return !v.paused&&v.currentTime>=t}",arg=seconds*rate,polling=40)
                assert player.evaluate("document.querySelector('video').playbackRate")==rate
                assert send(tab,'state')['running']
                if mode=='stop':
                    send(tab,'stop')
                elif mode=='verification':
                    host.evaluate("""document.body.insertAdjacentHTML('afterbegin','<div role="dialog" data-verification-active="true">请完成身份验证</div>')""")
                else:
                    path='/ai-workspace/lms-graph/601/quiz/213' if mode=='quiz' else '/work/doHomeWork'
                    host.evaluate("path=>history.pushState({},'',path)",path)
                player.wait_for_function("document.querySelector('video').paused",timeout=3200)
                expected=player.evaluate("document.querySelector('video').currentTime")*1000/rate
                pg.wait_for_timeout(450)
                state=send(tab,'state')
                used=state['used']-before
                print(mode,'played ms',round(expected),'saved ms',round(used),flush=True)
                assert not state['running']
                if abs(used-expected)>170:failures.append((mode,round(used),round(expected)))
                if mode!='stop':
                    assert state['blocked'] and not state['hasVideo']
                    if mode=='verification':
                        host.evaluate("document.querySelector('[data-verification-active]').remove()")
                    else:
                        host.evaluate("history.back()")
                    pg.wait_for_timeout(3900)
                    back=send(tab,'state')
                    assert back['hasVideo'] and not back['running'] and back['used']==state['used']
                    assert player.evaluate("document.querySelector('video').paused")
                pg.close()
            assert not failures,failures
            print('PASS partial seconds, long playback, double speed, nested quiz, work and verification')
            pg,tab=load(CX)
            player=pg.frames[-1]
            cfg(w,tab,'cx',muted=True,next=False,videoAuto=False,autoAnswer=False)
            state=send(tab,'state')
            before=state['used']
            player.evaluate("window.media=document.querySelector('video')")
            assert send(tab,'start')
            player.wait_for_function('media.currentTime>.35')
            send(tab,'stop')
            assert send(tab,'start')
            player.wait_for_function('media.currentTime>.80')
            first=player.evaluate('()=>{media.pause();return media.currentTime}')
            pg.wait_for_timeout(700)
            player.evaluate('media.currentTime=9.2')
            player.wait_for_function('!media.seeking&&Math.abs(media.currentTime-9.2)<.05')
            player.evaluate('media.play()')
            player.wait_for_function('media.currentTime>9.7')
            assert send(tab,'setHold',held=True,view=state['view'])['held']
            player.wait_for_function('media.paused')
            last=player.evaluate('media.currentTime')
            expected=(first+last-9.2)*1000
            after=send(tab,'state')
            used=after['used']-before
            print('restart and hold played ms',round(expected),'saved ms',round(used))
            assert after['held'] and not after['running'] and abs(used-expected)<170
            print('PASS immediate restart, paused seek and tab hold without double counting')
        finally:
            ctx.close()

if __name__=='__main__':run()
