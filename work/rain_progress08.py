"""Match completed video markers observed in the Rain Classroom learning space."""
from live_fixture import *

URL='https://www.yuketang.cn/ai-workspace/lms-graph/901/video/720?is_chapter=1'

def lesson(label,tag='视频',icon='icon-yuanquangou-mianzhuang',hidden=False,extra=''):
    active=' is-active' if label=='课程一' else ''
    return f'''<div class="nav-item-leaf-box"><div class="leaf-item{active}">
        <div class="leaf-item-left"><div class="leaf-item-tag">{tag}</div>
        <div class="leaf-item-title ellipsis">{label}</div></div>
        <div class="leaf-item-right"><div class="leaf-item-status">
        <i class="icon iconfont {icon}" {'hidden' if hidden else ''}>✓</i>{extra}
        </div></div></div></div>'''

def run():
    with sync_playwright() as p:
        ctx,w,load,send,pop=setup(p)
        ctx.set_default_timeout(4500)
        try:
            complete=lesson('课程一')+''.join(lesson('课程'+str(i)) for i in range(2,24))
            unrelated=lesson('课程回顾','课堂')+lesson('期末','考试')
            body=('<video muted width="500" height="280" src="/media.webm"></video>'
                  +'<main>'+complete+unrelated+'</main>')
            ctx.route(URL,lambda r:r.fulfill(body=body,content_type='text/html; charset=utf-8'))
            pg,tab=load(URL)
            cfg(w,tab,'ykt',next=False,skipDone=True)
            def count():
                s=send(tab,'state')
                print('Rain progress',s['done'],len(s['summary']))
                return s['done'],len(s['summary'])
            assert count()==(23,23)
            try:
                send(tab,'start')
            except ValueError as e:
                assert '均已完成' in str(e)
            else:
                raise AssertionError('all completed video rows were replayed')
            assert pg.evaluate("document.querySelector('video').paused")
            cfg(w,tab,'ykt',skipDone=False,next=False)
            assert send(tab,'start')
            pg.wait_for_function("!document.querySelector('video').paused")
            send(tab,'stop')
            extra=(lesson('未学一',hidden=True)+lesson('未学二',extra='未完成')
                   +lesson('未学三',icon='icon-yuanquangou-mianzhuang-other'))
            pg.evaluate("html=>document.querySelector('main').insertAdjacentHTML('beforeend',html)",extra)
            assert count()==(23,26)
            print('PASS only confirmed video rows count, review remains available')
        finally:
            ctx.close()

if __name__=='__main__':run()
