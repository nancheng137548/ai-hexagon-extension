from live_fixture import *
from tasks04 import ax
import json
def run():
 with sync_playwright() as p:
    ctx,w,load,send,pop=setup(p);studypages(ctx)
    ctx.set_default_timeout(5000)
    credentials=creds(w)
    w.evaluate(r"""()=>{
      globalThis.calls=[];globalThis.fetch=async (url,args)=>{
        if(url.includes('icodef.com')){calls.push('bank');return {ok:true,json:async()=>[{result:[{topic:'请选择正确的水果',correct:[{content:'香蕉'}]}]}]};}
        const value=JSON.parse(args.body).messages[1].content;
        const body=typeof value=='string'?value:value[0].text;
        const vision=Array.isArray(value)&&value[1].image_url.url.startsWith('data:image/png;base64,');
        calls.push(vision?'image':body);
        const content=body.includes('两空')?'{"answers":["甲","乙"]}':
          body.includes('简述')?'{"answer":"正文第一段。\\n正文第二段。"}':body.includes('问题')?'这是一段用于模拟页面的回复。':'A';
        return {ok:true,json:async()=>({choices:[{message:{content}}]})}
      }
    }""")
    def job(t):return w.evaluate("async id=> (await chrome.storage.session.get('qa.'+id))['qa.'+id]",t)
    def calls():return w.evaluate('calls')
    def fixture(a,html):
        a.evaluate("html=>{document.body.innerHTML=html;window.sent=0}",html)
    def jobdump(t):print('job',job(t),'calls',calls(),flush=True)
    try:
        loop="https://examloop.zhihuishu.com/exam/test"
        ctx.route('https://examloop.zhihuishu.com/**',lambda r:r.fulfill(body='<meta charset="utf-8"><div>模拟考试</div>',content_type='text/html'))
        a,t=load(loop)
        fixture(a,"""<fieldset><legend>请简述原理</legend><div role="textbox" class="ProseMirror" contenteditable="true"><p><br></p></div></fieldset>
        <fieldset><legend>请填写两空</legend><input type=text class=blank><input type=text class=blank></fieldset>
        <fieldset><legend>请简述示例</legend><iframe srcdoc="<body contenteditable=true></body>"></iframe></fieldset>
        <fieldset><legend>根据下图选择答案<canvas width=160 height=110></canvas></legend><label><input type=radio name=pic>图一</label><label><input type=radio name=pic>图二</label></fieldset>
        <button onclick="window.sent++;this.insertAdjacentHTML('afterend','<div class=toast>交卷成功</div>')">交卷</button>""")
        cfg(w,t,examAuto=True,examFill=True,examText=True,useVision=True,examSubmit=True,submitDelay=3)
        a.wait_for_timeout(7800)
        jobdump(t)
        assert a.locator('.ProseMirror').inner_text()=='正文第一段。\n正文第二段。'
        assert a.locator('.blank').evaluate_all('els=>els.map(e=>e.value)')==['甲','乙']
        assert '正文第二段' in a.frames[-1].locator('body').inner_text()
        assert 'image' in calls() and a.evaluate('sent')==1 and job(t)['submitted']
        print('PASS rich, same origin editor iframe, multiblank, vision image, verified submit')
        a.close()
        simple="""<fieldset><legend>请选择正确的水果</legend><label><input type=radio name=fruit>白云</label><label><input type=radio name=fruit>香蕉</label></fieldset>"""
        b,u=load(HOMEWORK)
        fixture(b,simple+"""<button onclick='window.sent++'>提交作业</button>""")
        w.evaluate("chrome.storage.session.set({'bank.zhs':{provider:'icodef'}})")
        cfg(w,u,sourceMode='bankFirst',workFill=True,workSubmit=True,submitDelay=5)
        b.wait_for_timeout(3400)
        jobdump(u)
        assert b.locator('input').last.is_checked() and calls()[-1]=='bank'
        ax(b,'停止后续请求')
        b.wait_for_timeout(5400)
        assert b.evaluate('sent')==0
        print('PASS bank lookup before AI and cancel during submit delay')
        n=len(calls())
        c,v=load(HOMEWORK)
        fixture(c,simple)
        cfg(w,v,sourceMode='bankFirst',workFill=True)
        c.wait_for_timeout(3100)
        assert len(calls())==n and c.locator('input').last.is_checked() and job(v)['results'][0]['source']=='会话缓存'
        print('PASS repeat question no model or bank call')
        d,x=load(HOMEWORK)
        fixture(d,simple.replace('正确的水果','合适的食物')+'<button onclick="window.sent++">提交作业</button><button>下一题</button>')
        cfg(w,x,sourceMode='bankFirst',workFill=True,workSubmit=True,submitDelay=3)
        d.wait_for_timeout(5000)
        assert len(calls())==n+2 and d.locator('input').first.is_checked() and d.evaluate('sent')==0
        print('PASS missed bank then AI, no submission on incomplete/paginated paper')
        q,qt=load(QA.replace('/home/1234','/questionDetail/1234/108'))
        fixture(q,"""<section class="questionDetail-div" data-question-id="108"><div class=question-content>第一个测试问题是什么？</div>
        <button class="my-answer-btn" onclick="document.querySelector('.answer-dialog').hidden=false">我来回答</button></section>
        <div class="answer-dialog" hidden><div class=dialog-question><textarea></textarea></div>
        <div class=dialog-bottom><button class='up-btn set-btn' onclick="window.sent++;this.closest('.answer-dialog').hidden=true;document.querySelector('.flag').innerHTML='<div class=el-message>发布成功</div>'">发布</button></div></div><div class=flag></div>""")
        cfg(w,qt,qaAuto=True,qaPublish=True,submitDelay=3)
        q.wait_for_timeout(6800)
        jobdump(qt)
        assert q.evaluate('sent')==1 and job(qt)['results'][0]['published']
        assert q.locator('textarea').input_value()=='这是一段用于模拟页面的回复。'
        print('PASS confirmed QA answer posted only in mock page')
        v1,t1=load(LEARN+'&timer=1')
        cfg(w,t1,videoQuiz='auto',submitDelay=3)
        send(t1,'start')
        v1.wait_for_timeout(450)
        v1.evaluate("""()=>{
          window.sent=0;const quiz=document.createElement('div');quiz.className='ai-class-exercise-dialog el-dialog';
          quiz.innerHTML='<div class="ques-list"><div class=item><h3 class=question-info>视频中的测试选择题</h3><label class=option><input type=radio name=quiz>甲</label><label class=option><input type=radio name=quiz>乙</label></div></div><button>提交</button>';
          quiz.querySelector('button').onclick=()=>{if(quiz.querySelector('input:checked')){sent++;quiz.remove()}};document.body.append(quiz);v.pause()
        }""")
        v1.wait_for_timeout(1750)
        assert v1.evaluate('v.paused') and send(t1,'state')['task']=='quiz'
        v1.wait_for_timeout(6100)
        jobdump(t1)
        assert v1.evaluate('sent===1&&!v.paused') and send(t1,'state')['running']
        print('PASS in-video quiz interrupts actual playback and resumes after confirmation')
        send(t1,'stop')
        doc,dt=load('https://studyvideoh5.zhihuishu.com/stuStudy?courseId=228')
        fixture(doc,"""<div class=doc-reader><span class=page-num>1</span><button onclick="document.querySelector('.page-num').textContent=2;this.disabled=true">下一页</button></div>""")
        cfg(w,dt,pageSeconds=3)
        assert send(dt,'state')['reader']['label']=='1'
        assert send(dt,'start')
        doc.wait_for_timeout(3900)
        assert doc.locator('.page-num').inner_text()=='2' and not send(dt,'state')['used']
        print('PASS document reader page change without adding watch time')
    finally:ctx.close()
if __name__=='__main__':run()
