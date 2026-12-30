"""Offline Chrome regression for single-question work, background work and durable settings."""
from live_fixture import *
from tasks04 import ax
from pathlib import Path
import io, zipfile
URL='https://onlineexamh5new.zhihuishu.com/stuExamWeb.html#/homework'
def sample(i=1, kind='单选题', opts=('红色','蓝色')):
    return '<div class="examPaper_subject"><div class="subject_type"><span>'+kind+'</span></div><div class="subject_describe"><div>模拟测试第'+str(i)+'题选哪项？</div></div><div class="subject_node">'+''.join(
        f'<label class="nodeLab" onclick="this.classList.toggle(\'selected\')"><span class="node_detail">{x}</span></label>' for x in opts)+'</div></div>'
def open_fixture(ctx,w,load,html,**changes):
    ctx.route('https://onlineexamh5new.zhihuishu.com/**',lambda r:r.fulfill(body='<!DOCTYPE html><meta charset=utf-8><style>body{margin-left:540px}label{display:block;padding:8px}</style>'+html,content_type='text/html'))
    creds(w)
    w.evaluate("""async x=>{
        await chrome.storage.local.set({'preset.zhs':KF.validate({...KF.defaults,autoAnswer:true,examAuto:true,answerGap:0,reuseChoice:false,...x})});
        globalThis.replies=['需核对','A','B'];
        globalThis.fetch=async (url,opts)=>{calls.push(JSON.parse(opts.body).messages[1].content);
          return {ok:true,json:async()=>({choices:[{message:{content:replies.shift()||'A'}}]})}};
    }""",changes)
    return load(URL)
def job(w,t):
    return w.evaluate("async id=>(await chrome.storage.session.get('qa.'+id))['qa.'+id]||{}",t)
def count(w):return w.evaluate('calls.length')
def mark_hidden(a):
    # Exercise the extension's isolated world in a disposable browser, never a live course.
    c=a.context.new_cdp_session(a);worlds=[]
    c.on('Runtime.executionContextCreated',lambda e:worlds.append(e['context']))
    c.send('Runtime.enable')
    found=False
    for item in worlds:
        if item['auxData'].get('isDefault'):continue
        r=c.send('Runtime.evaluate',dict(contextId=item['id'],expression="typeof KFTasks !== 'undefined'"))
        if r['result'].get('value'):
            c.send('Runtime.evaluate',dict(contextId=item['id'],expression="Object.defineProperty(document,'hidden',{value:true,configurable:true})"))
            found=True
    c.detach()
    assert found
def waitfor(a,fn,timeout=7400):
    until=time.monotonic()+timeout/1000
    while time.monotonic()<until:
        if fn():return True
        a.wait_for_timeout(330)
    return False
def clicks(a,label):
    # Target exact AX name, and scroll buttons below the fold into the fixture viewport.
    c=a.context.new_cdp_session(a)
    try:
        n=[x for x in c.send('Accessibility.getFullAXTree')['nodes'] if x['role']['value']=='button' and x.get('name',{}).get('value')==label]
        assert len(n)==1,label
        assert not any(z['name']=='disabled' and z['value']['value'] for z in n[0]['properties']),label+' disabled'
        c.send('DOM.scrollIntoViewIfNeeded',dict(backendNodeId=n[0]['backendDOMNodeId']))
    finally:c.detach()
    ax(a,label)
def run():
    results={}
    with sync_playwright() as p:
        ctx,w,load,send,pop=setup(p)
        try:
            a,t=open_fixture(ctx,w,load,sample())
            assert send(t,'state')['task'] in ('exam','work')
            assert waitfor(a,lambda:count(w)==1 and not job(w,t).get('busy',True))
            a.wait_for_timeout(2900)
            names=ax(a)
            results['retry_button']='重试未成功题目' in names and '当前题目已处理' not in names and '本批已处理完毕' not in names and count(w)==1
            if results['retry_button']:
                clicks(a,'重试未成功题目')
                assert waitfor(a,lambda:count(w)==2 and '填入本题' in ax(a))
                a.wait_for_timeout(2100)
                results['retry_once']=count(w)==2 and len(job(w,t)['results'])==1 and not a.locator('.selected').count()
            a.close()
            a,t=open_fixture(ctx,w,load,sample())
            w.evaluate("replies=['A']")
            mark_hidden(a)
            results['hidden_start']=waitfor(a,lambda:count(w)==1,5200)
            a.close()
            a,t=open_fixture(ctx,w,load,sample(1)+sample(2)+sample(3),batch=1)
            a.wait_for_timeout(7800)
            results['next_batch']=count(w)==3
            a.close()
            opt=ctx.new_page()
            opt.add_init_script("if(location.protocol==='chrome-extension:') chrome.permissions.request=async()=>true")
            opt.goto(w.url.rsplit('/',1)[0]+'/options.html')
            opt.wait_for_timeout(350)
            opt.fill('#endpoint','https://fake.invalid/v1')
            opt.fill('#model','fixture-model')
            opt.fill('#key','fixture-secret')
            opt.click('#form [type=submit]')
            opt.wait_for_timeout(350)
            w.evaluate("chrome.storage.session.clear()")
            opt.reload()
            opt.wait_for_timeout(500)
            results['durable']=('已保存' in opt.inner_text('#status') and not opt.input_value('#key') and
               w.evaluate("async()=>!JSON.stringify(await chrome.storage.local.get(null)).includes('fixture-secret')"))
        finally:ctx.close()
    print(results,flush=True)
    assert all(results.values()),[k for k,v in results.items() if not v]
if __name__=='__main__':run()
