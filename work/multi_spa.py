from run_tests import *
with sync_playwright() as p:
 ctx,w,load,send,pop=setup(p)
 def route(r):
    url=r.request.url
    if 'media.webm' in url:return r.fulfill(path=root/'long.webm',content_type='video/webm')
    if 'ananas/modules/video' in url: html='<video width=515 height=290 controls src="/media.webm"></video>'
    elif '/knowledge/cards' in url: html='<iframe src="https://video1.chaoxing.com/ananas/modules/video" width=570 height=360></iframe>'
    elif 'studentstudy' in url: html='<iframe width=640 height=470 src="https://mooc1.chaoxing.com/knowledge/cards"></iframe><button id=hw>作业</button>'
    else:return r.abort()
    return r.fulfill(body='<meta charset=utf-8>'+html,content_type='text/html')
 ctx.route('https://*.chaoxing.com/**',route)
 def fake_platform(r):
    if 'media.webm' in r.request.url:
        data=(root/'long.webm').read_bytes()
        hdr=r.request.headers.get('range','bytes=0-')
        start=int(hdr.split('=')[1].split('-')[0])
        return r.fulfill(status=206,body=data[start:],content_type='video/webm',headers={'Accept-Ranges':'bytes','Content-Range':f'bytes {start}-{len(data)-1}/{len(data)}'})
    html='''<!doctype html><meta charset="utf-8"><main><div class="leaf-detail"><span class="unit-tag">视频</span><span class=title>课程一</span></div><div class="leaf-detail"><span class="unit-tag">作业</span><span class=title>练习题</span></div><div class="leaf-detail"><span class="unit-tag">视频</span><span class=title>课程二</span></div></main><script>document.querySelectorAll('.leaf-detail').forEach((x,i)=>x.onclick=()=>{document.querySelector('video')?.remove();x.classList.add('is-active');const v=document.createElement('video');v.width=500;v.height=300;v.src='/media.webm';document.body.append(v);window.played=i;history.pushState({},'', '/pro/lms/course001/111/video/'+(i+1))});</script>'''
    return r.fulfill(body=html,content_type='text/html')
 ctx.route('https://www.yuketang.cn/**',fake_platform)
 opt=ctx.new_page();opt.goto(w.url.replace('service.js','options.html'));opt.set_default_timeout(3500)
 def config(site,minutes,speed,mute):
    opt.click('[data-site='+site+']')
    opt.wait_for_timeout(150)
    opt.fill('#minutes',str(minutes))
    opt.select_option('#speed',str(speed))
    opt.locator('#muted').set_checked(mute)
    opt.select_option('#apiSlot','api.'+site)
    opt.click('#savePreset')
    opt.wait_for_timeout(150)
 config('cx',40,1.5,True);config('ykt',12,1.25,False);config('zhs',25,1,False)
 opt.screenshot(path=root/'profiles.png')
 cxlink='https://mooc2-ans.chaoxing.com/mycourse/studentstudy?courseId=552&clazzid=111&chapterId=101'
 first,t=load(cxlink)
 second,s=load(cxlink)
 y,u=load('https://www.yuketang.cn/pro/lms/course001/111/studycontent')
 z,zt=load(SMART+'courseVideoShare'+P)
 a=send(t,'state');b=send(s,'state');c=send(u,'state');d=send(zt,'state')
 print(a,c,d)
 assert a['config']['minutes']==b['config']['minutes']==40 and c['config']['minutes']==12 and d['config']['minutes']==25
 assert a['config']['apiSlot']=='api.cx' and c['config']['apiSlot']=='api.ykt'
 assert a['hasVideo'] and not a['needsAlias'] and not a['running'] and len(c['rows'])==2
 panel=pop(t);panel.set_default_timeout(3000)
 panel.fill('#minutes','33');panel.press('#minutes','Tab');panel.select_option('#speed','2')
 panel.wait_for_timeout(250)
 assert send(t,'state')['config']['minutes']==33 and send(s,'state')['config']['minutes']==40
 config('cx',22,1,False)
 third,k=load(cxlink)
 assert send(k,'state')['config']['minutes']==22 and send(s,'state')['config']['minutes']==40
 panel.click('#reset');panel.wait_for_timeout(300)
 assert send(t,'state')['config']['minutes']==22
 print('PASS: per-site, duplicate-tab, preset snapshot, restore and defaults',flush=True)
 send(s,'start')
 send(u,'start',row=c['rows'][0]['id'])
 first.wait_for_timeout(2700)
 fr=second.frames[-1]
 print('live frames',send(s,'state'),send(u,'state'))
 assert fr.evaluate("document.querySelector('video').playbackRate")==1.5
 assert fr.evaluate("document.querySelector('video').muted")
 assert first.frames[-1].evaluate("document.querySelector('video').paused")
 assert send(s,'state')['used']>600 and send(u,'state')['used']>600
 assert not send(t,'state')['running']
 send(s,'stop');first.wait_for_timeout(300)
 assert fr.evaluate("document.querySelector('video').paused")
 assert send(u,'state')['running']
 print('PASS: nested CX video and YKT simultaneous playback, independent stops',flush=True)
 y.evaluate("document.querySelector('video').currentTime=179.5")
 for i in range(4):
    first.wait_for_timeout(770)
    print('YKT seek',y.evaluate("()=>{let v=document.querySelector('video');return [v.currentTime,v.duration,v.paused,v.ended,v.readyState,v.seekable.length?v.seekable.end(0):null]}"),send(u,'state'))
 print('YKT next:',y.evaluate('window.played'))
 assert y.evaluate('window.played')==2
 send(u,'stop')
 second.goto('https://www.yuketang.cn/pro/lms/course001/111/studycontent')
 first.wait_for_timeout(500)
 assert send(s,'state')['config']['minutes']==12
 print('PASS: YKT skipped assignment, new site in reused tab inherited YKT preset')
 second.goto(cxlink)
 first.wait_for_timeout(500)
 assert send(s,'state')['config']['minutes']==40
 print('PASS: switch back to old site, tab config restored')
 ctx.close()

