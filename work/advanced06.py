from live_fixture import *
def run():
 with sync_playwright() as p:
    ctx,w,load,send,pop=setup(p)
    studypages(ctx);ctx.set_default_timeout(5000)
    creds(w)
    try:
        def remote(r):
            url=r.request.url
            if 'media.webm' in url:return r.fulfill(path=root/'long.webm',content_type='video/webm')
            html='<iframe width="600" height="440" src="https://video1.chaoxing.com/ananas/modules/video"></iframe>' if 'studentstudy' in url else '<video width="520" height="270" src="/media.webm" muted controls></video>'
            r.fulfill(content_type='text/html; charset=utf-8',body=html)
        ctx.route('https://*.chaoxing.com/**',remote)
        c,i=load('https://mooc1.chaoxing.com/mycourse/studentstudy?courseId=107&clazzid=5')
        cfg(w,i,'cx',videoQuiz='auto',submitDelay=3)
        send(i,'start')
        c.wait_for_timeout(1000)
        fr=c.frames[-1]
        fr.evaluate("""()=>{
            window.count=0;
            document.querySelector('video').pause();
            const quiz=document.createElement('div');quiz.className='ans-videoquiz';
            quiz.innerHTML='<div class="ans-videoquiz-title">选择一个字母</div><div class=ans-videoquiz-opt><label><input type=radio name=qa>A. 甲</label><label><input type=radio name=qa>B. 乙</label></div><button id="videoquiz-submit">提交</button>';
            quiz.querySelector('button').onclick=()=>{if(quiz.querySelector('input').checked){window.count++;quiz.remove()}};
            document.body.append(quiz)
        }""")
        c.wait_for_timeout(2600)
        assert send(i,'state')['task']=='quiz'
        c.wait_for_timeout(5500)
        print('nested',fr.evaluate('[count,document.querySelector("video").paused]'),send(i,'state')['note'],w.evaluate("async id=>(await chrome.storage.session.get('qa.'+id))['qa.'+id]",i),flush=True)
        assert fr.evaluate('count==1&&!document.querySelector("video").paused')
        print('PASS nested learning video quiz')
        opt=ctx.new_page();opt.goto(w.url.replace('service.js','options.html'))
        opt.wait_for_timeout(600)
        assert opt.locator('#liveTabs').get_by_text('停止本页').count()==1
        opt.locator('#liveTabs').get_by_text('停止本页').click()
        c.wait_for_timeout(550)
        assert not send(i,'state')['running'] and fr.evaluate('document.querySelector("video").paused')
        print('PASS control existing job from task center')
        doc,t=load('https://studyvideoh5.zhihuishu.com/stuStudy?courseId=235')
        doc.evaluate("""()=>document.body.innerHTML='<div class="resource-list"><a href="/chapter/reading">课程资料</a><a href="https://example.com/file">外部站点</a><a href="/delete">移除</a></div>'""")
        cfg(w,t,readLinks=True)
        assert send(t,'state')['materials']==['课程资料']
        print('PASS only same-site course materials')
        s=send(t,'state')
        # chrome.tabs.create may start loading before the new target attaches to
        # Playwright. Keep DNS offline and capture the exact requested destination.
        w.evaluate("""()=>{globalThis.createReal=chrome.tabs.create;
          chrome.tabs.create=async spec=>{globalThis.openedByPlugin=spec;return createReal({...spec,url:'about:blank'})}}""")
        try:
            with ctx.expect_page() as opened:
                send(t,'material',view=s['view'],index=0,label=s['materials'][0])
            spec=w.evaluate("openedByPlugin")
            assert spec==dict(url='https://studyvideoh5.zhihuishu.com/chapter/reading',openerTabId=t,active=False),spec
            assert opened.value.goto(spec['url']).status==200
            assert opened.value.url==spec['url']
            opened.value.close()
        finally:
            w.evaluate("()=>{chrome.tabs.create=globalThis.createReal}")
        print('PASS exact material target, opener, background tab and mocked navigation')
        creds(w)
        w.evaluate("""()=>{const original=fetch;globalThis.failed=0;globalThis.fetch=async(url,o)=>++failed===1?{ok:false,status:503}:original(url,o)}""")
        h,j=load(HOMEWORK)
        h.evaluate("document.querySelector('fieldset:last-of-type').remove();document.querySelector('button').innerText='提交作业'")
        cfg(w,j,retries=1,workFill=True,workSubmit=True,submitDelay=4)
        h.wait_for_timeout(5400)
        assert w.evaluate('failed')==2 and h.locator('input:checked').count()==1
        print('PASS transient API failure retried once')
        h.locator('input').last.check()
        h.wait_for_timeout(5300)
        assert not h.evaluate('window.submitted')
        print('PASS manual selection change cancels pending submission')
        assert w.evaluate("KF.identify('https://www.icourse163.org/learn/lesson?tid=44').course")=='mooc:44'
        assert w.evaluate("KF.identify('https://www.icve.com.cn/study?id=22&courseOpenId=26').course")=='icve:26'
        print('PASS optional platform course identities')
    finally:ctx.close()
if __name__=='__main__':run()
