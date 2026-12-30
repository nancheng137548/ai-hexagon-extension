"""In-memory site and API. No external posts, accounts, or model calls."""
from live_fixture import *
from tasks04 import ax

def run():
  with sync_playwright() as p:
    ctx,w,load,send,pop=setup(p)
    creds(w)
    ctx.set_default_timeout(4800)
    def mock(r):
        return r.fulfill(content_type='text/html;charset=utf-8',body="""<!doctype html><meta charset=utf-8>
          <h2>英国文化在线学习 <span>共享课</span></h2>
          <ul><li>49<span>我的回答</span></li><li><b id="n">7</b>我的提问</li></ul>
          <ul class="qa-list-container"><li class="question-item"><div class="question-content"><span>英国的议会制度是如何形成的？</span></div></li></ul>
          <svg width="0" height="0"><symbol id="pencil" viewBox="0 0 48 48"><circle cx=24 cy=24 r=20 /></symbol></svg>
          <div class="ask-btn" style="position:fixed;right:90px;top:60px;width:48px;height:48px" title="提问">
           <svg class="tool-show" height="48" width="48" aria-hidden="true"><use href="#pencil" onclick="openIdea()"></use></svg></div>
          <div role="dialog" aria-label="提问" class="el-dialog" hidden><b>提问</b>
            <div class=dialog-question><textarea maxlength="1000" placeholder="写下你的问题，以问号结尾"></textarea></div>
            <div class=dialog-bottom><div class="up-btn set-btn" onclick="publishIdea()">立即发布</div></div></div>
          <div id=notices></div><script>
          const dlg=document.querySelector('[role=dialog]'),field=document.querySelector('textarea');
          window.posts=[];window.opens=0;
          function openIdea(){opens++;dlg.hidden=false;field.value=window.oldDraft||'';field.focus()}
          function publishIdea(){posts.push(field.value);dlg.hidden=true;if(window.noReceipt)return;
            document.querySelector('#n').textContent=7+posts.length;
            document.querySelector('#notices').insertAdjacentHTML('beforeend','<p class="el-message">发布成功</p>')}
          </script>""")
    ctx.route('https://qah5.zhihuishu.com/**',mock)
    w.evaluate(r"""()=>{
      globalThis.calls=[];
      globalThis.fetch=async (url,args)=>{
        const [s,u]=JSON.parse(args.body).messages;
        const inquiry=s.content.includes('课程讨论助手');
        calls.push({kind:inquiry?'ask':'reply',content:u.content});
        const text=inquiry?JSON.stringify({questions:['英国的议会制度是如何形成的？','工业革命如何改变了英国城市的社会结构？','工业革命如何改变了英国城市的社会结构?','现代英国的公共图书馆如何体现社区自治传统？','缺少问号','请点赞互赞拿分好吗？']}):'模拟回答';
        return {ok:true,json:async()=>({choices:[{message:{content:text}}],usage:{total_tokens:73}})};
      }
    }""")
    def course(id):return load(QA.replace('1234',str(id)))
    def poll(label):return w.evaluate('calls.filter(x=>x.kind==='+json.dumps(label)+').length')
    def preset(**values):
        w.evaluate("async v=>chrome.storage.local.set({'preset.zhs':KF.validate({...KF.defaults,...v})})",values)
    def screenshot(page,name):
        page.locator('[data-kefan=panel]').screenshot(path=root/name,omit_background=True,style='html,body{background:transparent!important}body{color:transparent!important}')
    try:
        preset(askBatch=2)
        a,t=course(1111)
        scan=send(t,'discussion')
        assert scan['course']=='英国文化在线学习' and scan['askCount']=='7' and scan['count']=='49' and scan['canAsk'],scan
        assert poll('ask')==0 and a.evaluate('opens')==0
        ax(a,'提问')
        ax(a,'生成提问草稿')
        a.wait_for_timeout(1500)
        assert poll('ask')==1 and a.evaluate('opens')==0
        assert '议会制度' not in w.evaluate('calls[0].content')
        tree=ctx.new_cdp_session(a)
        try:
            buttons=[x for x in tree.send('Accessibility.getFullAXTree')['nodes']
                if x.get('role',{}).get('value')=='button' and x.get('name',{}).get('value')=='填入提问框']
            assert len(buttons)==2,len(buttons)
        finally:tree.detach()
        screenshot(a,'inquiry07-drafts.png')
        print('PASS opening question tab, reading both counters, batch generation, filtering, privacy')
        preset(askAuto=True,askPublish=True,qaAuto=True,qaPublish=False,askBatch=2,askDaily=1,submitDelay=3,askInterval=0)
        b,u=course(1112)
        b.wait_for_timeout(3200)
        assert b.evaluate('posts.length')==0 and send(u,'monitor')['active']
        screenshot(b,'inquiry07-countdown.png')
        b.wait_for_timeout(5500)
        assert b.evaluate('posts')==['工业革命如何改变了英国城市的社会结构？'],ax(b)
        assert send(u,'discussion')['askCount']=='8' and poll('ask')==2
        b.wait_for_timeout(2400)
        assert poll('reply')==1,(w.evaluate('calls'),ax(b))
        print('PASS daily cap and both tasks serialize with separate publish switches')
        preset(askAuto=True,askPublish=True,submitDelay=3)
        c,v=course(1112)
        c.wait_for_timeout(2650)
        assert poll('ask')==2 and c.evaluate('opens')==0
        print('PASS second tab of same course skips repeated automatic generation')
        d,i=course(1113)
        d.wait_for_timeout(2350)
        ax(d,'停止提问')
        d.wait_for_timeout(3500)
        assert d.evaluate('opens===0&&posts.length===0')
        print('PASS cancel during countdown does not open site editor')
        e,j=course(1114)
        e.evaluate("window.oldDraft='本人原稿'")
        e.wait_for_timeout(6100)
        assert e.evaluate("posts.length===0&&field.value==='本人原稿'"),ax(e)
        print('PASS preserved user input in the site editor')
        f,k=course(1115)
        f.wait_for_timeout(2450)
        f.evaluate("location.hash='#/web/questionDetail/1115/7?recruitId=456'")
        f.wait_for_timeout(3800)
        assert f.evaluate('opens===0&&posts.length===0')
        print('PASS navigation cancels the previous course inquiry')
        g,n=course(1116)
        g.evaluate('window.noReceipt=true')
        g.wait_for_timeout(13800)
        assert g.evaluate('posts.length==1') and any('未确认' in x or '结果未知' in x for x in ax(g)),ax(g)
        print('PASS no repeat click when site receipt is missing')
    finally:ctx.close()
if __name__=='__main__':run()
