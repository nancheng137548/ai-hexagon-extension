"""Extension-only local settings, answer standards and storage recovery."""
from live_fixture import *
def run():
 with sync_playwright() as p:
    ctx,w,load,send,pop=setup(p);studypages(ctx)
    ctx.set_default_timeout(4000)
    try:
        checks=w.evaluate(r"""()=>{
          const q={type:'choice',count:4,multi:false};
          const bad=['A\n更正：正确答案是 B','A\n正确答案是 C','A\n选项说明，改选 D','A\nB','AA','AC','需核对','答案:Z'];
          const bankQ={...q,body:'选择颜色\nA. 红色\nB. 白色\nC. 蓝色\nD. 黑色'};
          const errs=[{code:500,answer:'红色'},{success:false,answer:'红色'},{error:'未授权',answer:'白色'},{ok:false,answer:'黑色'}];
          return {ambiguous:bad.every(s=>!KFAnswers.parse(s,q).usable),
           multiple:KFAnswers.parse('C、A',{...q,multi:true}).answer==='AC',
           error:errs.every(d=>!KFBank.parse(bankQ,d,'custom')),
           language:KFBank.parse({...q,count:2,body:'请选择语言\nA. C#\nB. Go'}, {answer:'C#'},'custom')?.answer==='A',
           old:KFAnswers.parse('答案：Ａ\n解析：参考资料',q).answer==='A',
           partial:KFTimeline.coverage(0,6000,[[0,2012],[2070,5120],[5500,6000]]).done===false};
        }""")
        assert all(checks.values()),checks
        print('PASS reject conflicting choices and explicit bank errors, retain exact C# and valid choices')
        w.evaluate("""async()=>{
         await chrome.storage.local.set({'preset.zhs':{minutes:-5},'preset.ykt':{...KF.defaults,minutes:32},'preset.cx':{...KF.defaults,minutes:11}});
        }""")
        home,t=load(HOMEWORK)
        c=send(t,'state')['config']
        assert c['minutes']==0 and not c['autoAnswer'] and not c['examSubmit']
        opt=ctx.new_page()
        errors=[]
        opt.on('pageerror',lambda e:errors.append(str(e)))
        opt.goto(w.url.replace('service.js','options.html'))
        opt.wait_for_timeout(450)
        assert '预设数值不完整' in opt.locator('#feedback').text_content()
        # The second platform finishes first. The initial result must not overwrite it.
        opt.evaluate("""()=>{
          const get=chrome.storage.local.get.bind(chrome.storage.local);
          chrome.storage.local.get=async arg=>{const data=await get(arg);if(arg==='preset.ykt')await new Promise(f=>setTimeout(f,350));return data};
          document.querySelector('[data-site=ykt]').click();
          document.querySelector('[data-site=cx]').click();
        }""")
        opt.wait_for_timeout(640)
        assert opt.locator('#minutes').input_value()=='11' and '学习通' in opt.locator('#savePreset').inner_text()
        assert not errors,errors
        print('PASS invalid preset recovers with automation off, quick platform switching never mixes defaults')
        awaitx=opt.evaluate("""async()=>{
          await chrome.storage.local.set({'host.api':{url:'https://shared.invalid/v1'},'bank.cx':{url:'https://shared.invalid/questions'}});
          const actions=[];
          chrome.permissions.remove=async p=>actions.push(p.origins[0]);
          await chrome.storage.local.remove('host.api');
          await releaseOld('https://shared.invalid/*');
          const kept=actions.length===0;
          await chrome.storage.local.remove('bank.cx');
          await releaseOld('https://shared.invalid/*');
          return [kept,actions];
        }""")
        assert awaitx==[True,['https://shared.invalid/*']],awaitx
        print('PASS removal respects a domain shared between answer bank and model')
        # A deterministic independent millisecond oracle checks merged coverage.
        cases=w.evaluate("""()=>{
          let seed=314159,failures=0;
          const random=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n);
          for(let j=0;j<1000;j++){
            const obs=[],mask=new Uint8Array(1000);
            for(let k=0;k<20;k++){
              const a=random(1250)-100,b=a+random(190);
              obs.push([a,b]);
              for(let i=Math.max(a,0);i<Math.min(1000,b);i++)mask[i]=1;
            }
            const got=KFTimeline.coverage(0,1000,[...obs,...obs].reverse());
            const exact=mask.reduce((a,b)=>a+b,0);
            if(got.covered!==exact||got.done&&exact<970)failures++;
          }
          return failures;
        }""")
        assert cases==0,cases
        print('PASS 1000 randomized coverage vectors vs independent millisecond oracle')
    finally:ctx.close()
if __name__=='__main__':run()
