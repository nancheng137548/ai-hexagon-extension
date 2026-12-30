"""Only isolated fixtures and a mock model. Nothing is uploaded to a course or provider."""
from live_fixture import *
from tasks04 import ax

def run():
    with sync_playwright() as p:
        ctx,w,load,send,pop=setup(p)
        studypages(ctx)
        ctx.set_default_timeout(4500)
        url='https://examloop.zhihuishu.com/exam/'
        form="""<meta charset=utf-8>
        <fieldset><legend>第一个单选题</legend><label><input type=radio name=s value=b>B. 黄</label><label><input type=radio name=s value=a>A. 红</label></fieldset>
        <fieldset><legend>第二个多选题</legend><label><input type=checkbox value=a>甲</label><label><input type=checkbox value=b>乙</label><label><input type=checkbox value=c>丙</label></fieldset>
        <fieldset><legend>第三个简答题</legend><textarea id=good></textarea></fieldset>
        <fieldset><legend>第四个不确定</legend><textarea id=bad></textarea></fieldset>
        <fieldset><legend>第五个保留草稿</legend><textarea id=own>原文</textarea></fieldset>
        <fieldset><legend>第六个超出字数</legend><textarea id=limit maxlength=2></textarea></fieldset>
        <fieldset><legend>第七个输入限制</legend><textarea id=cancel></textarea></fieldset>
        <script>document.querySelector('#cancel').onbeforeinput=e=>e.preventDefault()</script>
        <button onclick="window.submitted=true">交卷</button>"""
        def route(r):
            intro='<div class=exam-notice>考试中不允许复制、粘贴答案</div>' if 'forbidden' in r.request.url else ''
            return r.fulfill(body=intro+form,content_type='text/html;charset=utf-8')
        ctx.route(url+'**',route)
        try:
            opt=ctx.new_page()
            opt.goto(w.url.replace('service.js','options.html#zhs'))
            assert not opt.locator('#videoAuto').is_checked() and not opt.locator('#examText').is_checked()
            opt.locator('#videoAuto').check()
            opt.locator('#examAuto').select_option('true')
            opt.locator('#autoAnswer').select_option('false')
            opt.locator('#examText').check()
            opt.locator('#examFill').check()
            opt.fill('#batch','10')
            opt.click('#savePreset')
            opt.wait_for_timeout(250)
            opt.screenshot(path=root/'options05.png',full_page=True)
            a,t=load(LEARN+'&timer=1')
            a.wait_for_timeout(2450)
            s=send(t,'state')
            assert s['running'] and a.evaluate('starts===1') and not s['config']['autoAnswer'] and s['config']['examAuto']
            send(t,'stop')
            a.wait_for_timeout(3000)
            assert not send(t,'state')['running'] and a.evaluate('v.paused&&starts===1')
            print('PASS independent video auto-start and manual stop wins')
            b,u=load(LEARN+'&timer=1')
            b.mouse.click(1080,200)
            b.wait_for_timeout(2850)
            assert not send(u,'state')['running'] and b.evaluate('starts===0')
            h,k=load(HOME)
            h.wait_for_timeout(2400)
            assert h.evaluate('!window.bad&&!window.hit') and not send(k,'state')['running']
            print('PASS no takeover after interaction or on portal')
            manual,i=load(LEARN+'&timer=1')
            cfg(w,i,videoAuto=False)
            manual.wait_for_timeout(2900)
            assert not send(i,'state')['running'] and manual.evaluate('starts===0') and send(t,'state')['config']['videoAuto']
            print('PASS per-tab override')
            creds(w)
            w.evaluate(r"""()=>{
              globalThis.fetch=async (url,args)=>{
                const [sys,user]=JSON.parse(args.body).messages;
                calls.push([sys.content,user.content]);
                const out=['答案：Ａ\n解析：不应出现','C、A','{"answer":"第一段。\\n第二段。","analysis":"不应出现"}','答案：含糊不清','未请求','{"answer":"超过限制"}','{"answer":"页面拒绝"}'];
                const content=out['一二三四五六七'.indexOf(user.content[1])]||'需核对';
                return {ok:true,json:async()=>({choices:[{message:{content}}]})};
              }
            }""")
            blocked,blockedId=load(url+'forbidden')
            blocked.wait_for_timeout(3000)
            assert send(blockedId,'state')['restriction'] and not w.evaluate('calls') and not send(blockedId,'questions')
            assert '答题已暂停' in ax(blocked)
            print('PASS visible copy/paste restriction blocks scanning, requests and input')
            e,j=load(url+'sample')
            e.wait_for_timeout(3650)
            calls=w.evaluate('calls')
            assert len(calls)==6,calls
            assert calls[0][1].endswith('A. 红\nB. 黄') and '单选' in calls[0][0] and '多选' in calls[1][0] and 'JSON' in calls[2][0]
            assert e.locator('input[name=s]:checked').get_attribute('value')=='a'
            assert e.locator('input[type=checkbox]:checked').evaluate_all('els=>els.map(e=>e.value)')==['a','c']
            assert e.locator('#good').input_value()=='第一段。\n第二段。'
            for id_ in ['bad','limit','cancel']: assert e.locator('#'+id_).input_value()==''
            assert e.locator('#own').input_value()=='原文' and not e.evaluate('window.submitted')
            results=w.evaluate("async id=>(await chrome.storage.session.get('qa.'+id))['qa.'+id].results",j)
            assert [x['answer'] for x in results][:4]==['A','AC','第一段。\n第二段。','需核对'],results
            assert '不应出现' not in str(results) and all('explain' not in x for x in results)
            print('PASS single, multiple and reordered options; answer only, no unwanted model fields')
            print('PASS preserves paragraphs and draft, refuses unstructured, oversized and canceled text')
            e.locator('[data-kefan=panel]').screenshot(path=root/'answers05.png',omit_background=True,style='html,body{background:transparent!important}body{color:transparent!important}')
            assert w.evaluate("""()=>{
               const c={type:'choice',count:3,multi:false};
               return ['AC','D','A 或 B','需核对','A\\nB'].every(s=>!KFAnswers.parse(s,c).usable)&&
                 KFAnswers.parse('回复：三点建议。\\n解析：隐藏',{},true).answer==='三点建议。'&&
                 KFAnswers.parse('{"answer":"答：有效内容。\\\\n解析：不要输出"}',{type:'text'}).answer==='有效内容。';
            }""")
            print('PASS discussion cleanup and ambiguous choice rejection')
        finally:ctx.close()

if __name__=='__main__':run()
