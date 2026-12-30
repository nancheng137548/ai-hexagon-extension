"""Synthetic course pages, task overlays, and defaults. No access to the regular profile."""
from live_fixture import *

def ax(page,name=None):
    tree=page.context.new_cdp_session(page)
    try:
        nodes=tree.send('Accessibility.getFullAXTree')['nodes']
        if not name:return [n.get('name',{}).get('value','') for n in nodes]
        matches=[n for n in nodes if n.get('name',{}).get('value')==name and n['role']['value']=='button']
        assert len(matches)==1,(name,ax(page))
        box=tree.send('DOM.getBoxModel',{'backendNodeId':matches[0]['backendDOMNodeId']})['model']['border']
        page.mouse.click((box[0]+box[4])/2,(box[1]+box[5])/2)
    finally:tree.detach()

def run():
  with sync_playwright() as p:
    ctx,w,load,send,pop=setup(p)
    studypages(ctx)
    ctx.set_default_timeout(4200)
    templates={
    'loop':'<div class="question-area-content"><div class="flex-1">以下哪项是水果？</div><label class="user-select group"><input type="radio" name="q">苹果</label><label class="user-select group"><input type="radio" name="q">石头</label></div>',
    'credit':'<div class="ques-detail"><div class="questionName"><span class="centent-pre">以下哪项是动物？</span></div><ul class="radio-view"><li><span class="preStyle">海豚</span></li><li><span class="preStyle">月亮</span></li></ul></div>',
    'cx':'<div class="questionLi"><h3><div>以下哪项是颜色？</div></h3><div class="answerBg"><span class="answer_p">蓝色</span></div><div class="answerBg"><span class="answer_p">圆形</span></div></div>',
    'ykt':'<div class="exam-main--body"><div class="subject-item"><div class="item-body"><h4>以下哪项是季节？</h4><ul><li><label><input type="radio" name="r">夏天</label></li><li><label><input type="radio" name="r">台灯</label></li></ul></div></div></div>',
    'work':'<div class="questionContent"><div class="questionName"><span class="centent-pre">以下哪项是植物？</span></div><ul class="radio-view"><li>荷花</li><li>海豚</li></ul></div>',
    'frame':'<iframe src="https://examloop.zhihuishu.com/exam/loop" width=580 height=340></iframe>',
    }
    def serve(r):
        path=urlsplit(r.request.url).path.split('/')[-1]
        html=templates.get(path,templates['loop'])
        r.fulfill(body='<!doctype html><meta charset="utf-8">'+html+'<button onclick="window.submitted=true">交卷</button>',content_type='text/html; charset=utf-8')
    for host in ['examloop.zhihuishu.com','studentexambaseh5.zhihuishu.com','smartcourseexam.zhihuishu.com','mooc1.chaoxing.com','changjiang-exam.yuketang.cn','studyvideoh5.zhihuishu.com']:
        ctx.route('https://'+host+'/**',serve)
    def job(t):
        return w.evaluate("async id=>(await chrome.storage.session.get('qa.'+id))['qa.'+id]",t)
    def count():return len(w.evaluate('calls'))
    def preview(page,filename):
        page.locator('[data-kefan=panel]').screenshot(path=root/filename,omit_background=True,style='html,body{background:transparent!important}body{color:transparent!important}')
    try:
        creds(w)
        q,t=load(QA)
        q.wait_for_timeout(1700)
        assert count()==0 and '生成问答草稿' in ax(q)
        assert q.locator('[data-kefan=panel]').bounding_box()['height']>230
        preview(q,'qa04.png')
        ax(q,'题目管理')
        assert '收起题目' in ax(q)
        with ctx.expect_page() as new:
            ax(q,'修改默认设置 ›')
        opt=new.value;opt.wait_for_load_state()
        assert opt.locator('#qaAuto').input_value()=='false'
        opt.select_option('#qaAuto','true')
        opt.fill('#qaBatch','1')
        opt.select_option('#autoAnswer','false')
        opt.click('#savePreset')
        opt.wait_for_timeout(300)
        print('Saved',opt.locator('#feedback').inner_text())
        assert send(t,'state')['config']['qaAuto']
        opt.screenshot(path=root/'settings04.png',full_page=True)
        opt.close();q.bring_to_front();q.wait_for_timeout(3800)
        assert count()==1 and len(job(t)['results'])==1,w.evaluate('calls')
        print('PASS QA auto-open, confirm default, change defaults from overlay, one automatic batch, no posting')
        other,u=load(QA.replace('1234','9445'))
        other.wait_for_timeout(3200)
        assert count()==2 and send(u,'state')['config']['qaBatch']==1
        print('PASS subsequent tab receives QA defaults')
        a,k=load(HOMEWORK)
        a.wait_for_timeout(2800)
        assert count()==2 and '确认开始答题' in ax(a)
        ax(a,'确认开始答题')
        a.wait_for_timeout(850)
        assert count()==4 and not a.locator('input:checked').count()
        print('PASS work confirmation respects defaults and leaves answers untouched')
        loop='https://examloop.zhihuishu.com/exam/loop'
        e,j=load(loop)
        e.wait_for_timeout(2800)
        assert count()==4 and send(j,'state')['task']=='exam' and '确认开始答题' in ax(e)
        preview(e,'exam04.png')
        with ctx.expect_page() as new:
            ax(e,'修改默认设置 ›')
        opts=new.value;opts.wait_for_load_state()
        opts.select_option('#examAuto','true')
        opts.locator('#examFill').check()
        opts.click('#savePreset');opts.wait_for_timeout(400);opts.close()
        e.bring_to_front();e.wait_for_timeout(3800)
        assert count()==5 and e.locator('input:checked').count()==1 and not e.evaluate('window.submitted'),(w.evaluate('calls'),job(j))
        assert job(j)['results'][0]['filled']
        preview(e,'filled04.png')
        print('PASS examloop confirm / automatic answer, optional choice fill, never submits')
        h,m=load('https://studyvideoh5.zhihuishu.com/stuStudy/frame?courseId=111')
        h.wait_for_timeout(3300)
        assert count()==6 and send(m,'state')['task']=='exam' and h.frames[-1].locator('input:checked').count()==1,(job(m),send(m,'state'))
        print('PASS nested exam in same-platform frame')
        for url,kind,stem in [
            ('https://studentexambaseh5.zhihuishu.com/credit','exam','动物'),
            ('https://smartcourseexam.zhihuishu.com/ReviewExam/work','work','植物'),
            ('https://mooc1.chaoxing.com/mooc2/exam/preview/cx','exam','颜色'),
            ('https://changjiang-exam.yuketang.cn/exam/ykt','exam','季节')]:
            x,z=load(url);d=send(z,'state');qs=send(z,'questions',auto=True)
            assert d['task']==kind and len(qs)==1 and stem in qs[0]['body'] and 'B. ' in qs[0]['body'],(d,qs)
            print('PASS',kind,qs[0]['body'].replace('\n',' '))
            x.close()
        before=count()
        for path in ['result','examList','review','score','cover']:
            x,z=load('https://examloop.zhihuishu.com/exam/'+path)
            assert not send(z,'state')['task'] and not send(z,'questions',auto=True)
            x.close()
        assert before==count()
        print('PASS results, lists, review, score and exam cover excluded')
        assert w.evaluate("KF.identify('https://examloop.zhihuishu.com/exam/answer/123').task")=='exam'
        x,z=load('https://studentexambaseh5.zhihuishu.com/credit')
        x.evaluate("""()=>document.querySelectorAll('.radio-view li').forEach(el=>el.onclick=()=>el.classList.add('active'))""")
        x.wait_for_timeout(3100)
        assert x.locator('.radio-view li.active').count()==1 and job(z)['results'][0]['filled']
        print('PASS custom credit-exam choices checked after fill')
        x.close()
        baseline=count()
        qa4,tab4=load(QA.replace('1234','1267'))
        cfg(w,tab4,qaAuto=False,qaBatch=2,qaMin=5,qaMax=5)
        qa4.wait_for_timeout(1750)
        ax(qa4,'生成问答草稿')
        qa4.wait_for_timeout(1250)
        assert count()==baseline+1 and job(tab4)['busy'] and job(tab4)['waitUntil']>0
        ax(qa4,'停止后续请求')
        qa4.wait_for_timeout(5300)
        assert count()==baseline+1 and not job(tab4)['busy']
        print('PASS interrupt a QA batch during its configured interval, no further calls')
        home,id1=load(HOME)
        send(id1,'showPanel')
        assert '自动连播' in ax(home) and '作业自动解答' not in ax(home) and '题目管理' not in ax(home)
        print('PASS main panel focuses on video only')
        home.evaluate("""()=>{history.pushState({},'',location.pathname.replace('knowledgeStudy','homework'));document.body.innerHTML='<fieldset><legend>动态切换后的问题</legend><textarea></textarea></fieldset>'}""")
        home.wait_for_timeout(1700)
        assert '确认开始答题' in ax(home)
        home.evaluate("""()=>history.pushState({},'',location.pathname.replace('homework','knowledgeStudy'))""")
        home.wait_for_timeout(1700)
        assert home.locator('[data-kefan=panel]').bounding_box()['height']<60
        print('PASS same-document navigation opens task window, returns to folded video panel')
    finally:
        ctx.close()
if __name__=='__main__':run()
