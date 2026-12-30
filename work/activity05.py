"""Event timestamps, per-tab visibility, closing, review, export and clearing."""
from live_fixture import *
from tasks04 import ax

def run():
    with sync_playwright() as p:
        ctx,w,load,send,pop=setup(p)
        studypages(ctx);ctx.set_default_timeout(5000)
        def capture(page,name):
            page.locator('[data-kefan=panel]').screenshot(path=root/name,omit_background=True,style='html,body{background:transparent!important}body{color:transparent!important}')
        def history(id_=None):
            return w.evaluate("async id=>historyFor('zhs',id,false)",id_)
        try:
            a,t=load(LEARN+'&timer=1')
            send(t,'showPanel')
            ax(a,'开始片段学习')
            a.wait_for_timeout(1500)
            assert send(t,'state')['running']
            a.evaluate('v.pause()')
            a.wait_for_timeout(300)
            a.evaluate('v.play()')
            ax(a,'日志')
            a.wait_for_timeout(1500)
            lines=ax(a)
            assert '当前' in lines and '下一步' in lines and any('开始播放' in s for s in lines)
            capture(a,'video-history05.png')
            assert any('暂停' in r['detail'] for r in history(t))
            send(t,'stop')
            print('PASS timestamped video activity and live next step')
            creds(w)
            q,tid=load(QA)
            cfg(w,tid,qaMin=6,qaMax=6)
            q.wait_for_timeout(1350)
            ax(q,'生成问答草稿')
            q.wait_for_timeout(1600)
            ax(q,'运行日志')
            q.wait_for_timeout(850)
            lines=ax(q)
            assert any('秒后处理' in s for s in lines),lines
            capture(q,'qa-history05.png')
            ax(q,'返回任务')
            ax(q,'停止后续请求')
            q.wait_for_timeout(600)
            ax(q,'运行日志')
            q.wait_for_timeout(550)
            own=history(tid)
            assert all(r['tab']!=history(t)[0]['tab'] for r in own)
            assert all(r['at']>0 for r in own)
            assert any('已取消任务' in r['detail'] for r in own)
            assert not any(term in str(own) for term in ['mock.invalid','fake','如何规划','复习的时候','模拟回答','http','recruitId'])
            print('PASS QA waiting, cancellation, isolated logs, no question or key')
            with q.expect_download() as download:
                ax(q,'导出')
            exported=download.value.path().read_text(encoding='utf-8-sig')
            assert '智慧树' in exported and '已取消任务' in exported and '开始播放' not in exported
            ax(q,'清空本页')
            q.wait_for_timeout(300)
            assert not history(tid) and history(t)
            print('PASS export and per-tab clear')
            late,k=load(LEARN.replace('321','981')+'&timer=1')
            cfg(w,k,minutes=1)
            w.evaluate("""async()=>chrome.storage.local.set({[await keyFor('smart:987654981:1250')]:{day:KF.day(),used:58000,until:0}})""")
            send(k,'start')
            q.wait_for_timeout(3600)
            assert late.is_closed() and any('已关闭标签页' in r['detail'] for r in history(k))
            opt=ctx.new_page();opt.goto(w.url.replace('service.js','options.html#zhs'))
            opt.wait_for_timeout(500)
            assert '已关闭标签页' in opt.locator('#historyList').inner_text()
            opt.click('[data-site=ykt]');opt.wait_for_timeout(350)
            assert '已关闭标签页' not in opt.locator('#historyList').inner_text()
            print('PASS automatic close retained in the correct platform history')
        finally:ctx.close()

if __name__=='__main__':run()
