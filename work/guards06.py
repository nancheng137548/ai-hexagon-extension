from live_fixture import *
from tasks04 import ax
def run():
 with sync_playwright() as p:
    ctx,w,load,send,pop=setup(p)
    studypages(ctx);ctx.set_default_timeout(4000);creds(w)
    try:
        w.evaluate(r"""()=>{
          globalThis.published=[];globalThis.fetch=async(url,args)=>{
            const q=JSON.parse(args.body).messages[1].content;calls.push(q);
            return {ok:true,json:async()=>({choices:[{message:{content:'针对该问题的测试回复。'}}]})};
          };
        }""")
        def route(r):
            body="""<meta charset="UTF-8"><div id=body></div><script>
            const target=document.querySelector('#body');
            window.sent=0;
            function render(){
              if(location.hash.includes('questionDetail')){
                target.innerHTML='<section class="questionDetail-div" data-question-id="5678"><div class="question-content">如何有效整理资料？</div><button class="my-answer-btn">我来回答</button></section><div class="answer-dialog" hidden><div class=dialog-question><textarea></textarea></div><div class=dialog-bottom><button class="up-btn set-btn">发布</button></div></div>';
                const dlg=document.querySelector('.answer-dialog');
                document.querySelector('.my-answer-btn').onclick=()=>dlg.hidden=false;
                document.querySelector('.up-btn').onclick=()=>{dlg.hidden=true;sent++;target.insertAdjacentHTML('beforeend','<div class=el-message>发布成功</div>')};
              }else{
                target.innerHTML='<ul class=qa-list-container><li class=question-item><div class=question-content><span>如何有效整理资料？</span></div></li></ul>';
                if(location.hash.includes('2111'))document.querySelector('li').dataset.questionId='5678';
                document.querySelector('.question-content span').onclick=()=>window.open(location.href.replace('/home/2112','/questionDetail/2112/5678'),'_blank');
              }
            }render();window.onhashchange=render;
            </script>"""
            r.fulfill(body=body,content_type='text/html; charset=utf-8')
        ctx.route('https://qah5.zhihuishu.com/**',route)
        for cid in ['2111','2112']:
            q,t=load(QA.replace('1234',cid))
            cfg(w,t,qaAuto=True,qaPublish=True,submitDelay=3)
            q.wait_for_timeout(8750)
            j=w.evaluate("async id=>(await chrome.storage.session.get('qa.'+id))['qa.'+id]",t)
            print('Test list',cid,j,q.url,len(ctx.pages))
            assert j and not j['error'] and j['results'][0]['published']
            assert '/web/home/' in q.url
            if cid=='2111':assert q.evaluate('sent')==1
            print('PASS QA from list with '+('same-page routing' if cid=='2111' else 'new tab with matched opener'))
        assert len(w.evaluate('calls'))==2
        print('PASS no duplicate QA request on detail pages')
        oldview=send(t,'state')['view']
        q.evaluate("history.replaceState({},'',location.href+'&VNK=refresh')")
        q.wait_for_timeout(1700)
        assert send(t,'state')['view']==oldview and len(w.evaluate('calls'))==2
        assert sum(r['detail'].startswith('进入课程问答') for r in w.evaluate("async id=>historyFor('zhs',id,false)",t))==1
        print('PASS same-list VNK refresh preserves job identity and entry log')
        checks=w.evaluate(r"""()=>{
            const q={type:'choice',count:4,body:'选出相符项\nA. AB\nB. CD\nC. EF\nD. GH',multi:true};
            return [KFBank.parse(q,{code:1,data:[{answer:'AB#CD'}]},'n1t'),
              KFBank.parse(q,{answer:['AB','CD']},'custom'),KFBank.parse(q,{answer:['ABC']},'custom'),
              KFBank.parse(q,[{result:[{topic:'另一题',correct:[{content:'AB'}]}]}],'icodef')];
        }""")
        assert [x and x['answer'] for x in checks]==['AB','AB',None,None],checks
        print('PASS exact option text beats indices, mismatched questions rejected')
        print('PASS latest packaged config',w.evaluate("chrome.runtime.getManifest().version"))
    finally:ctx.close()
if __name__=='__main__':run()
