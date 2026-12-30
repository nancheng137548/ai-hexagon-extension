from run_tests import *
BASE="https://ai-smart-course-student-pro.zhihuishu.com/"
LEARN=BASE+"learnPage/987654321/10001/1250?catalogActiveTab=personal"
HOME=BASE+"singleCourse/knowledgeStudy/987654321/1250"
HOMEWORK=BASE+"singleCourse/homework/987654321/1250"
def studypages(ctx):
    def smart(r):
        url=r.request.url
        if 'media.webm' in url:
            data=(root/'long.webm').read_bytes()
            hdr=r.request.headers.get('range','bytes=0-')
            begin=int(hdr.split('=')[1].split('-')[0])
            return r.fulfill(status=206,body=data[begin:],content_type='video/webm',headers={'Content-Range':f'bytes {begin}-{len(data)-1}/{len(data)}','Accept-Ranges':'bytes'})
        if 'knowledgeStudy' in url:
            body="""<h1>知识学习</h1><button onclick="window.bad=true">课程视频</button>
            <div id="knowledgeId-10001" onclick="window.bad=true"><p>第一讲</p><progress value="97" max="100"></progress>掌握度 <b>学习进度</b><span>100</span>%</div>
            <div id="knowledgeId-10002" onclick="window.hit=true"><p>第二讲</p>掌握度 52% <b>学习进度</b><span>48</span>%</div>"""
        elif 'learnPage' in url:
            body=r"""<style>body{font:16px "Microsoft YaHei";display:flex;gap:24px;background:#f7f9ff;padding-top:80px}aside{width:330px;}aside div {padding:15px}aside b{float:right}.active {background:#ddeeff}video{display:block}h2{font-size:22px;margin:0 0 15px;}label{display:block;margin:15px 0}</style>
            <aside><div><span>知识模块</span><h3>绪论</h3></div>
            <div class="point active" onclick="go(1)"><span>第一讲</span><b>必学 <span>2/2</span></b></div>
            <div class=point onclick="go(2)"><span>第二讲</span><b>必学 0/1</b></div>
            <div class=point onclick="go(3)"><span>第三讲</span><b>必学 1/1</b></div>
            <div class=point onclick="go(4)"><span>第四讲</span><b>必学 0/2</b></div>
            <button id="hw" onclick="history.pushState({},'', '/singleCourse/homework/987654321/1250')">任务·作业·考试</button></aside>
            <main><h2>第一讲</h2><video width=640 height=360 controls muted src="/media.webm"></video>
            <label><span>相关知识点讲解片段：</span><span id="stamp">00:00:22 - 00:02:53</span></label>
            <div>知识点最高掌握度 <b>97%</b></div>
            <h3>切换学习资源</h3><h4>必学资源</h4><section id="other"></section>
            </main><script>window.starts=0;window.seen=[];
            const v=document.querySelector('video');
            v.onplay=()=>{starts++};
            function go(i) {
                seen.push(i);
                const rows=[...document.querySelectorAll('.point')];rows.forEach((row,k)=>row.classList.toggle('active',k+1===i));
                history.pushState({},'',location.pathname.replace(/\/1000\d\//,'/1000'+i+'/'));
                document.querySelector('h2').textContent=rows[i-1].querySelector('span').textContent;
                document.getElementById('stamp').textContent=i===2?'00:00:04 - 00:00:06':'00:00:09 - 00:00:11';
            }
            </script>"""
            if 'timer=1' in url:
                body=body.replace('2/2','0/2').replace('00:00:22 - 00:02:53','00:00:00 - 00:02:58')
            if 'done=1' in url:
                body=body.replace('0/1','1/1').replace('0/2','2/2')
        else:body=site_html(url)
        r.fulfill(body='<!doctype html><meta charset=utf-8>'+body,content_type='text/html; charset=utf-8')
    ctx.route(BASE+'**',smart)
def creds(w):
    w.evaluate("""async()=>{
       await chrome.storage.session.set({api:{url:'https://mock.invalid/v1/chat/completions',model:'fake',key:'fake'}});
       globalThis.calls=[];chrome.permissions.contains=async()=>true;globalThis.fetch=async(u,args)=>{calls.push(JSON.parse(args.body).messages[1].content);return {ok:true,json:async()=>({choices:[{message:{content:'A\\n模拟回答'}}]})}}
    }""")
def cfg(w,id,site='zhs',**changes):
    return w.evaluate("""async ([id,s,x])=>{let n=tabKey(id,s),b=await tabConfig(id,s);await chrome.storage.session.set({[n]:KF.validate({...b,...x})})}""",[id,site,changes])
def run():
    with sync_playwright() as p:
        ctx,w,load,send,pop=setup(p)
        studypages(ctx)
        ctx.set_default_timeout(5000)
        home,tab=load(HOME);d=send(tab,'state')
        print('Home',d,flush=True)
        assert d['entryTitle']=='第二讲' and d['done']==1 and len(d['rows'])==1 and d['config']['minutes']==0
        send(tab,'openVideos');assert home.evaluate('window.hit&&!window.bad')
        print('PASS home knowledge cards, 97% mastery does not trigger replay, preview not used')
        a,t=load(LEARN)
        d=send(t,'state');print(d)
        assert d['clip']=='00:00:22 – 00:02:53' and d['done']==2 and len(d['summary'])==4
        assert a.evaluate('starts')==0
        send(t,'showPanel');a.wait_for_timeout(550)
        a.screenshot(path=root/'dock.png',clip={'x':0,'y':75,'width':425,'height':670})
        ui=pop(t);ui.locator('body').screenshot(path=root/'pop3.png')
        ui.click('#primary')
        a.wait_for_timeout(1220)
        print('Started',send(t,'state'),a.evaluate('seen'))
        assert a.evaluate('seen')==[2]
        assert 4<=a.evaluate('v.currentTime')<6.5
        a.wait_for_timeout(6500)
        d=send(t,'state')
        print('Ended',d,a.evaluate('[seen,v.currentTime,v.paused]'))
        assert not d['running'] and a.evaluate('seen')==[2,4]
        assert 11<=a.evaluate('v.currentTime')<11.6 and a.evaluate('v.paused') and 3300<d['used']<4900
        print('PASS segment endpoints, skipped done rows, switched SPA, counted played seconds only')
        records=w.evaluate("async()=>Object.keys(await chrome.storage.local.get(null)).filter(x=>x.startsWith('seen.'))")
        print('local records',len(records))
        assert len(records)==2
        dup,dt=load(LEARN)
        send(dt,'start')
        dup.wait_for_timeout(2700)
        print('Local skip',send(dt,'state')['note'],dup.evaluate('starts'))
        assert dup.evaluate('starts')==0 and not send(dt,'state')['running']
        print('PASS confirmed segments do not replay when page progress is stale')
        a2,t2=load(LEARN+'&done=1')
        send(t2,'start');a2.wait_for_timeout(500)
        assert not send(t2,'state')['running'] and a2.evaluate('starts===0&&seen.length===0')
        print('PASS completed module cannot replay automatically')
        ui2=pop(t2);ui2.fill('#minutes','13');ui2.press('#minutes','Tab');ui2.wait_for_timeout(200);ui2.click('#pin')
        b,k=load(HOME)
        assert send(k,'state')['config']['minutes']==13
        assert send(t,'state')['config']['minutes']==0
        c,m=load(HOME.replace('321','322'))
        assert send(m,'state')['config']['minutes']==0
        print('PASS course-only pin and tab isolation')
        d,kt=load('https://studyvideoh5.zhihuishu.com/stuStudy?courseId=222')
        d.evaluate("""()=>{document.body.innerHTML='<li class="clearfix video"><span>第一视频</span><b class="time_icofinish">✓</b></li><li class="clearfix video"><span>第二视频</span></li>'}""")
        assert send(kt,'state')['done']==1 and len(send(kt,'state')['rows'])==1
        print('PASS prior shared-course completion marker')
        ctx.close()
if __name__=='__main__': run()
