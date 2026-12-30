from boot import *
from urllib.parse import urlsplit
import traceback
SMART='https://ai-smart-course-student-pro.zhihuishu.com/singleCourse/'
P='/987654321/1250'
QA='https://qah5.zhihuishu.com/qa.html#/web/home/1234?recruitId=456'
def site_html(path):
    if 'qa.html' in path:
        return '''<meta charset=utf-8><ul class=qa-list-container>
        <li class=question-item>课程问答小助手<div title="公告内容">请先查看课程公告。</div></li>
        <li class=question-item>作者1<div title="如何规划一个学期？">如何规划一个学期？</div></li>
        <li class=question-item>作者2<div title="如何规划一个学期?">如何规划一个学期?</div></li>
        <li class=question-item><div>作者3</div><div>03月01日</div><p>复习的时候需要注意什么？</p><div>3回答</div></li></ul>
        <ul><li>19<span>我的回答</span></li></ul>'''
    if 'homework' in path:
        return '''<meta charset=utf-8><fieldset><legend>测试题一</legend><label><input type=radio name=q1>苹果</label><label><input type=radio name=q1>梨子</label></fieldset>
        <fieldset><legend>测试题二</legend><label><input type=radio name=q2>绿色</label><label><input type=radio name=q2>蓝色</label></fieldset>
        <button onclick="window.submitted=true">交卷</button>'''
    return '''<!doctype html><meta charset=utf-8><style>body{font:16px sans-serif}article{max-width:850px;background:#eee;margin:20px;}article span{margin:0 20px}.el-dialog {position:absolute;left:160px;top:200px;padding:20px;background:white}.close{float:right;width:25px;height:25px}video{display:block;width:640px;height:360px;margin-top:26px}</style>
    <div><button id=home onclick="history.pushState({},'',location.href.replace('knowledgeStudy','courseVideoShare'))">课程视频</button><button id=hw onclick="history.pushState({},'',location.href.replace('courseVideoShare','homework'))">任务·作业·考试</button></div>
    <article><span>0.1</span><span>绪论</span><span>课程老师</span><span>3 个知识点</span><button onclick="openVid(1)"><span>视频</span></button></article>
    <article><span>1.1</span><span>第二节</span><span>课程老师</span><span>2 个知识点</span><button onclick="openVid(2)"><span>视频</span></button></article>
    <script>
    window.starts=0;
    function openVid(n){
      starts++;const box=document.createElement('div');box.className='el-dialog';document.body.appendChild(box);
      box.innerHTML='<button class=close onclick="this.parentElement.remove()">×</button><strong>'+(n===1?'绪论':'第二节')+'</strong><video controls></video>';
      const v=box.querySelector('video');
      v.src='/media.webm';
    }
    </script>'''
def generate(ctx):
    page=ctx.new_page()
    data=page.evaluate('''async()=>{
      const c=document.createElement('canvas');c.width=160;c.height=90;const g=c.getContext('2d');
      const stream=c.captureStream(15),m=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8'});
      const chunks=[];m.ondataavailable=e=>chunks.push(e.data);
      const done=new Promise(r=>m.onstop=r);m.start();
      const start=performance.now();
      while(performance.now()-start<3850){g.fillStyle='blue';g.fillRect(0,0,160,90);g.fillStyle='white';g.fillText(String(performance.now()),12,34);await new Promise(r=>setTimeout(r,66));}
      m.stop();await done;
      return await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result.split(',')[1]);f.readAsDataURL(new Blob(chunks))});
    }''')
    (root/'demo.webm').write_bytes(base64.b64decode(data));page.close()
def setup(p):
    ctx,w=launch(p)
    if not (root/'demo.webm').exists():generate(ctx)
    def serve(route):
        url=route.request.url
        if url.startswith('chrome-extension:'):return route.continue_()
        if 'media.webm' in url:
            return route.fulfill(path=root/'demo.webm',content_type='video/webm')
        if url.startswith(('https://qah5.zhihuishu.com','https://ai-smart-course-student-pro.zhihuishu.com','https://www.yuketang.cn','https://studyvideoh5.zhihuishu.com')):
            return route.fulfill(body=site_html(url),content_type='text/html; charset=utf-8')
        route.abort()
    ctx.route('**/*',serve)
    def load(url):
        page=ctx.new_page();page.goto(url);page.wait_for_timeout(350)
        id_=w.evaluate("async()=> (await chrome.tabs.query({active:true,currentWindow:true}))[0].id")
        return page,id_
    def send(t,c,**params):
        value=w.evaluate("async ([id,m])=>chrome.tabs.sendMessage(id,m,{frameId:0})",[t,dict(cmd=c,**params)])
        if value and isinstance(value,dict) and 'error' in value:raise ValueError(value['error'])
        return value
    def popup(tab):
        page=ctx.new_page();page.set_viewport_size({'width':388,'height':620})
        page.on("pageerror",lambda err:print('ERR',err,flush=True))
        page.add_init_script("if(location.protocol==='chrome-extension:'){chrome.tabs.query=async()=>[{id:"+str(tab)+"}]}")
        page.goto(w.url.rsplit('/',1)[0]+'/popup.html')
        page.wait_for_timeout(450);return page
    return ctx,w,load,send,popup
def test():
  with sync_playwright() as p:
    ctx,w,load,send,popup=setup(p)
    a,t=load(SMART+'knowledgeStudy'+P)
    print('state1',send(t,'state'),flush=True)
    ui=popup(t);ui.set_default_timeout(3500)
    ui.locator('body').screenshot(path=root/'home.png')
    ui.click('#primary');ui.wait_for_timeout(800)
    print('catalog',send(t,'state'),flush=True)
    ui.locator('body').screenshot(path=root/'picker.png')
    assert ui.locator('#chapter option').count()==2
    assert a.evaluate('starts')==0
    ui.select_option('#speed','1.5')
    ui.click('#muted')
    ui.click('#primary');a.wait_for_timeout(850)
    print('run',send(t,'state'),flush=True)
    ui.locator('body').screenshot(path=root/'video.png')
    b,u=load(SMART+'courseVideoShare'+P)
    assert send(u,'state')['config']['speed']==1 and not send(u,'state')['running'] and b.evaluate('starts')==0
    print('copy safe',flush=True)
    a.wait_for_timeout(4120)
    print('next',a.evaluate('starts'),send(t,'state'),flush=True)
    assert a.evaluate('starts')==2
    a.click('#hw');a.wait_for_timeout(450)
    assert not send(t,'state')['running']
    print('handoff',send(t,'state'),flush=True)
    q,tid=load(QA)
    print('QA',send(tid,'discussion'),flush=True)
    assert len(send(tid,'discussion')['questions'])==2
    qa=popup(tid);qa.locator('body').screenshot(path=root/'qa.png')
    print(qa.locator('body').inner_text(),flush=True)
    # A stub receives only synthetic prompts. Never use an external model here.
    w.evaluate("""async()=>{
       await chrome.storage.session.set({api:{url:'https://mock.invalid/v1/chat/completions',model:'fake',key:'fake'}});
       globalThis.calls=0;chrome.permissions.contains=async()=>true;globalThis.fetch=async(u,args)=>{calls++;return {ok:true,json:async()=>({choices:[{message:{content:'A\\n模拟回答'}}]})}}
    }""")
    qa.click('#ask');qa.wait_for_timeout(900)
    print('draft status',qa.locator('#jobStatus').text_content(),w.evaluate('calls'))
    assert w.evaluate('calls')==2
    qa.fill('#preview','如何规划一个学期？')
    qa.click('#ask');qa.wait_for_timeout(700)
    assert w.evaluate('calls')==2
    h,hid=load(SMART+'homework'+P);ask=popup(hid)
    ask.click('#aiTab');ask.wait_for_timeout(450);ask.click('#ask');ask.wait_for_timeout(1000)
    print('AI status',ask.locator('#jobStatus').text_content(),ask.locator('#error').text_content(),w.evaluate('calls'))
    assert w.evaluate('calls')==4
    ask.locator('body').screenshot(path=root/'ai.png')
    ask.get_by_text('填入本题').first.click(timeout=3000)
    assert h.locator('input:checked').count()==1 and not h.evaluate('window.submitted')
    print('OK',flush=True);ctx.close()
if __name__=='__main__':test()
