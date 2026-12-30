"""Offline Chaoxing retakes. Synthetic questions only, isolated extension and mock answers."""
from live_fixture import *
from tasks04 import ax

BASE='https://mooc1.chaoxing.com/exam-ans/exam/test/reVersionTestStartNew'

def paper(selected='B', *, mode='both', multi=False, explicit=False, cards=3, field=False, blocked=False):
    choices=[]
    for i,k in enumerate('ABCD'):
        checked=k in selected
        aria=' aria-checked="true"' if checked and mode!='class' else ''
        mark=' check_answer' if checked and mode!='aria' else ''
        role='checkbox' if multi else 'radio'
        choices.append(f'<div role="{role}" class="clearfix answerBg singleoption"{aria}>'
                       f'<span class="num_option{mark}">{k}</span><div class="answer_p">样本{i+1}</div></div>')
    controls='<textarea>原有练习文字</textarea>' if field else ''.join(choices)
    nav='<div class="nextDiv"><a class="jb_btn examQuestionNav" href="javascript:;">下一题</a></div>' if cards>1 else ''
    numbers=''.join(f'<li class="{"active" if n else "current"}">{n+1}</li>' for n in range(cards))
    title='模拟自测 · 重考' if explicit else '模拟自测'
    note='<div class="exam-notice">本场禁止使用人工智能</div>' if blocked else ''
    return f'''<!doctype html><meta charset="utf-8"><title>模拟考试</title>{note}
    <style>.nextDiv{{text-align:center}}</style>
    <div class="FullfanyaMarking TiMu"><h2 class="h2_subject">{title}</h2>
    <div class="mark_table"><div class="whiteDiv questionLi singleQuesId">
    <h2 class="type_tit">练习题组</h2><div class="noSplitBx"><div class="splitS-right"><form>
    <h3 class="mark_name colorDeep">第一个虚构问题</h3>
    <div class="stem_answer">{controls}</div></form></div></div>{nav}</div></div>
    <ul class="topicNumber_list">{numbers}</ul></div>
    <button type="button" onclick="submitted++">交卷</button>''' + '''
    <script>
    let clicks=0,moved=0,submitted=0;
    const controls=[...document.querySelectorAll('.answerBg')];
    function set(el,v){
      el.setAttribute('aria-checked',String(v));
      el.firstElementChild.classList.toggle('check_answer',v);
    }
    function checked(el){return el.getAttribute('aria-checked')==='true'||!!el.querySelector('.check_answer')}
    function answer(){return controls.filter(checked).map(x=>x.firstElementChild.textContent).join('')}
    for(const el of controls)el.onclick=()=>{
      clicks++;
      if(el.getAttribute('role')==='checkbox')set(el,!checked(el));
      else for(const x of controls)set(x,x===el);
    };
    const next=document.querySelector('.examQuestionNav');
    if(next)next.onclick=()=>{
      moved++;
      document.querySelector('li.current').className='active';
      document.querySelectorAll('li')[moved].className='current';
      document.querySelector('.mark_name').textContent='第'+(moved+1)+'个虚构问题';
      for(const x of controls)set(x,x===controls[2]);
      next.remove();
    };
    </script>'''

def run():
    with sync_playwright() as p:
        ctx,w,load,send,_=setup(p)
        ctx.set_default_timeout(5200)
        creds(w)
        pages={}
        ctx.route('https://mooc1.chaoxing.com/**',lambda r:r.fulfill(
            body=pages[r.request.url],content_type='text/html; charset=utf-8') if r.request.url in pages else r.abort())
        def visit(body,url=BASE):
            key=url+'?id='+str(len(pages)+1)
            pages[key]=body
            return load(key)
        def scan(t):
            return send(t,'questions',auto=True)
        def fill(t,q,answer):
            return send(t,'fill',**q,answer=answer,usable=True,expectedView=send(t,'view'))
        def refused(t,q,answer):
            try:
                assert fill(t,q,answer) is not True
            except ValueError:
                pass
        try:
            for kind,old,new in [('both','B','A'),('aria','A','A'),('class','CD','AC'),('both','','B')]:
                a,t=visit(paper(old,mode=kind,multi=len(old)>1,cards=50))
                before=scan(t)
                preview=send(t,'questions')
                assert len(before)==len(preview)==1 and preview[0]['body'].startswith('第一个虚构问题\n'),(
                    kind,'pending',len(before),'heading',preview[0]['body'].splitlines()[0] if preview else 'none')
                q=before[0]
                assert q['count']==4 and bool(q.get('retake'))==bool(old) and scan(t)[0]['ref']==q['ref']
                assert a.evaluate('answer()')==old and a.evaluate('clicks')==0
                assert send(t,'stillCurrent',item=q,expectedView=send(t,'view'))
                assert fill(t,q,new) is True
                assert a.evaluate('answer()')==new and not scan(t)
                assert a.evaluate('clicks')==(0 if old==new else 2 if len(old)>1 else 1)
                assert a.evaluate('submitted')==0
                a.close()
            print('PASS authentic layout, stable references, unchanged radio, changed radio, multiple selection, first attempt')
            a,t=visit(paper())
            q=scan(t)[0]
            a.locator('.answerBg').nth(3).click()
            assert not scan(t) and not send(t,'stillCurrent',item=q,expectedView=send(t,'view'))
            refused(t,q,'A')
            assert a.evaluate('answer()')=='D'
            a.locator('.answerBg').nth(1).click()
            assert not scan(t)
            a.close()
            a,t=visit(paper(''))
            assert scan(t)
            a.locator('.answerBg').nth(2).click()
            assert not scan(t)
            a.close()
            a,t=visit(paper(explicit=True,field=True))
            q=scan(t)[0]
            assert '原有练习文字' not in json.dumps(q,ensure_ascii=False)
            assert fill(t,q,'新的练习文字') is True and not scan(t)
            assert a.locator('textarea').input_value()=='新的练习文字'
            a.close()
            a,t=visit(paper(explicit=True,field=True))
            q=scan(t)[0]
            a.locator('textarea').fill('本轮手动编辑')
            refused(t,q,'忽略的结果')
            assert not scan(t) and a.locator('textarea').input_value()=='本轮手动编辑'
            a.close()
            print('PASS in-flight edits, fresh manual answers, previous written answers stay local')
            for body,url in [(paper(blocked=True),BASE),(paper(),BASE.replace('reVersionTestStartNew','reVersionPaperMarkContentNew')),
                             (paper('',explicit=True),BASE.replace('reVersionTestStartNew','reVersionPaperMarkContentNew')),
                             (paper(),BASE.replace('exam-ans/exam/test/reVersionTestStartNew','work/doWork')),
                             (paper().replace('class="stem_answer"','aria-disabled="true" class="stem_answer"'),BASE),
                             (paper().replace('class="stem_answer"','class="stem_answer answer-analysis"'),BASE)]:
                a,t=visit(body,url)
                assert not scan(t) and a.evaluate('clicks+submitted')==0,url
                a.close()
            print('PASS restrictions, archive, homework, disabled controls and answer analysis')
            a,t=visit(paper(explicit=True))
            q=scan(t)[0]
            assert q['retake']=='explicit'
            refused(t,q,'AB')
            assert a.evaluate('answer()')=='B' and a.evaluate('clicks')==0
            a.locator('.examQuestionNav').click()
            refused(t,q,'A')
            assert a.evaluate('answer()')=='C' and a.evaluate('clicks')==0
            assert scan(t)[0]['ref']!=q['ref']
            a.close()
            a,t=visit(paper(explicit=True))
            q=scan(t)[0]
            a.evaluate("document.querySelector('.stem_answer').setAttribute('aria-disabled','true')")
            refused(t,q,'A')
            assert a.evaluate('answer()')=='B' and not scan(t)
            a.close()
            print('PASS unreliable answers, late results after navigation, newly locked choices')
            a,t=visit(paper(cards=2))
            cfg(w,t,'cx',examAuto=True,examFill=True,advanceQuestion=True,examSubmit=True,submitDelay=3)
            a.wait_for_timeout(3160)
            assert '按重考开始' in ax(a) and not w.evaluate('calls.length') and a.evaluate('clicks')==0
            ax(a,'按重考开始')
            a.wait_for_function("moved===1 && answer()==='A'",timeout=13000)
            a.wait_for_timeout(4100)
            assert a.evaluate('[moved,clicks,submitted]')==[1,2,0] and not scan(t)
            messages=w.evaluate('calls')
            assert len(messages)==2 and '第一个虚构问题' in messages[0] and '第2个虚构问题' in messages[1]
            assert not any('模拟自测' in s or '练习题组' in s for s in messages)
            print('PASS same start button, mock API, two questions on reused DOM, no repeated or partial submission')
            a.close()
            a,t=visit(paper(explicit=True,cards=1).replace('第一个虚构问题','明确重考的练习问题'))
            cfg(w,t,'cx',examAuto=True,examFill=True,examSubmit=False,reuseChoice=False)
            a.wait_for_function("answer()==='A'",timeout=8500)
            assert a.evaluate('[clicks,submitted]')==[1,0] and not scan(t)
            a.close()
            a,t=visit(paper(cards=1).replace('第一个虚构问题','需确认的练习问题'))
            cfg(w,t,'cx',examAuto=False,examFill=True,examSubmit=False,reuseChoice=False)
            a.wait_for_timeout(1620)
            assert '按重考开始' in ax(a) and a.evaluate('answer()')=='B'
            ax(a,'按重考开始')
            a.wait_for_function("answer()==='A'",timeout=6500)
            assert a.evaluate('[clicks,submitted]')==[1,0] and not scan(t)
            print('PASS automatic explicit retake and manual confirmation on a resumed exam')
        finally:
            ctx.close()

if __name__=='__main__':run()
