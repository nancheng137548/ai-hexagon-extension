"""Offline tests for page ownership and expiry. No system time or real tabs touched."""
from live_fixture import *
def run():
 with sync_playwright() as p:
    ctx,w,load,send,pop=setup(p)
    studypages(ctx)
    ctx.set_default_timeout(4500)
    try:
        def setup_tab(part,mark):
            a,t=load(LEARN.replace('987654321',str(part))+'&timer=1')
            cfg(w,t,minutes=1,muted=True,next=False)
            w.evaluate("""async key=>chrome.storage.local.set({[await keyFor(key)]:{day:KF.day(),used:58500,until:0}})""",'smart:'+str(part)+':1250')
            a.evaluate("html=>document.body.insertAdjacentHTML('beforeend',html)",mark)
            return a,t
        notes=[]
        for n,html in enumerate(['<textarea>本课笔记尚未保存</textarea>',
             '<div contenteditable=true>保留这段文字</div>',
             '<iframe srcdoc="<textarea>iframe draft</textarea>"></iframe>']):
            a,t=setup_tab(890990001+n,html)
            notes.append((a,t))
        ok,o=setup_tab(890990011,'<input type="text" value="">')
        active=ctx.new_page()
        for a,t in notes:assert send(t,'start')
        assert send(o,'start')
        active.wait_for_timeout(3900)
        assert ok.is_closed()
        for a,t in notes:
            assert not a.is_closed()
            state=send(t,'state')
            assert not state['running'] and state['used']>=60000 and a.evaluate('v.paused'),state
        print('PASS existing top, rich and iframe drafts kept, empty form permits intended close')
        a,t=load(LEARN.replace('987654321','888000002')+'&timer=1')
        vals=w.evaluate("""async tab=>Promise.all([0,1,2].map(()=>chrome.tabs.sendMessage(tab,{cmd:'start'},{frameId:0})))""",t)
        assert vals.count(True)==1,vals
        a.wait_for_timeout(500)
        assert a.evaluate('starts')==1
        send(t,'stop')
        print('PASS racing start messages create only one task')
        result=w.evaluate("""async ()=>{
            const tab=998877, sid='day-edge', state={tab:{id:tab},frameId:0,documentId:'day-test',url:'https://www.yuketang.cn/video'};
            const key=await keyFor('day-edge');
            const fake={token:sid,doc:state.documentId,key,day:KF.day(Date.now()-86400000),last:Date.now()-2300,platform:'ykt',config:KF.defaults};
            await chrome.storage.local.set({[key]:{day:fake.day,used:348000,until:Date.now()-3000}});
            await chrome.storage.session.set({[rk(tab)]:fake});
            const hit=await record({kind:'pulse',token:sid,at:Date.now(),delta:2200},state);
            return [hit,(await chrome.storage.local.get(key))[key],(await chrome.storage.session.get(rk(tab)))[rk(tab)]||null];
        }""")
        assert result[0]['newDay'] and result[0]['used']==0 and result[1]['used']==348000 and not result[2],result
        print('PASS stale pulse from the previous day cannot use the new allowance')
        b,u=load(LEARN.replace('987654321','888000003')+'&timer=1')
        send(u,'start');b.wait_for_timeout(350)
        token=w.evaluate("async id=>(await read(ses,rk(id))).token",u)
        send(u,'stop');b.wait_for_timeout(350)
        send(u,'start');b.wait_for_timeout(350)
        stale=send(u,'expiry',token=token,close=True)
        assert stale['allow']==False and send(u,'state')['running'] and not b.is_closed()
        send(u,'stop')
        print('PASS old expiry ignored after restart')
    finally:ctx.close()
if __name__=='__main__':run()
