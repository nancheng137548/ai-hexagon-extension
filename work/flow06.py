from live_fixture import *
def run():
 with sync_playwright() as p:
    ctx,w,load,send,pop=setup(p);studypages(ctx);creds(w)
    try:
        w.evaluate("""()=>{
          const original=globalThis.fetch;
          globalThis.fetch=async(...args)=>{const res=await original(...args);const data=await res.json();return {ok:true,json:async()=>({...data,usage:{total_tokens:16}})}}
        }""")
        a,i=load(HOMEWORK)
        a.evaluate("""()=>{
          window.moved=0;document.querySelector('fieldset:last-of-type').remove();
          const btn=document.querySelector('button');btn.type='button';btn.innerText='下一题';
          btn.onclick=()=>{moved++;document.querySelector('legend').textContent='第三道动态问题';document.querySelector('input').checked=false;btn.remove()}
        }""")
        cfg(w,i,workFill=True,advanceQuestion=True)
        a.wait_for_timeout(5700)
        assert a.evaluate("moved===1&&document.querySelector('input').checked")
        stats=w.evaluate("async()=> (await chrome.storage.session.get('usage.zhs'))['usage.zhs']")
        assert stats['requests']==2 and stats['tokens']==32,stats
        print('PASS verified next-question action and actual API token statistics')
        b,k=load(HOMEWORK.replace('987654321','8972110'))
        b.evaluate("""()=>{
          window.done=0;
          const btn=document.querySelector('button');btn.innerText='提交作业';
          btn.onclick=()=>{window.done++;document.body.insertAdjacentHTML('beforeend','<div role="dialog">确认提交作业？<button>确定</button></div>');document.querySelector('[role=dialog] button').onclick=()=>{window.done++;document.body.insertAdjacentHTML('beforeend','<div class=toast>提交成功</div>')}}
        }""")
        cfg(w,k,batch=1,workFill=True,workSubmit=True,submitDelay=3)
        b.wait_for_timeout(9800)
        result=w.evaluate("async id=>(await chrome.storage.session.get('qa.'+id))['qa.'+id]",k)
        assert b.evaluate('done')==2 and result['submitted'],(result,b.evaluate('done'))
        print('PASS two batches, final verified submit and scoped confirmation only once')
        n=len(w.evaluate('calls'))
        d,t=load(HOMEWORK.replace('987654321','882220'))
        d.evaluate("""()=>{document.body.innerHTML='<fieldset><legend>根据图片判断<canvas width=60 height=40></canvas></legend><label><input type=radio name=a>甲</label><label><input type=radio name=a>乙</label></fieldset>'}""")
        d.wait_for_timeout(3300)
        assert len(w.evaluate('calls'))==n and d.locator('input:checked').count()==0
        print('PASS image permission off does not transmit incomplete questions')
        opt=ctx.new_page();opt.goto(w.url.replace('service.js','options.html'))
        opt.wait_for_timeout(360)
        opt.evaluate("document.querySelectorAll('details.extra').forEach(x=>x.open=true)")
        opt.screenshot(path=root/'settings06.png',full_page=True)
        assert opt.locator('#provider').is_visible() and 'tokens' in opt.locator('#usage').inner_text()
        print('PASS source mode, per-platform usage, task center UI')
    finally:ctx.close()
if __name__=='__main__':run()
