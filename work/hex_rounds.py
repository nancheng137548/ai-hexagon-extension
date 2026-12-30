"""Local original 六边形 selectors + modern worker, never sent to any real site."""
from hex_faults import *

def run():
    with sync_playwright() as p:
        ctx,w,load,send,pop=setup(p)
        try:
            checks=w.evaluate(r"""()=>{
              const q={type:'choice',count:2,body:'模拟判断\nA. 错误\nB. 正确'};
              const c={...q,body:'模拟选择\nA. 甲\nB. 乙'};
              const m={...c,multi:true,strictMulti:true};
              const parse=(s,r=c)=>KFAnswers.parse(s,r);
              return {
                truth:parse('正确',q).answer==='B'&&parse('否',q).answer==='A',
                labeled:parse('B. 乙').answer==='B'&&!parse('A. 乙').usable,
                exact:parse('乙').answer==='B',
                multi:parse('B、A',m).answer==='AB'&&!parse('A',m).usable,
                ambiguous:!parse('A 或 B').usable&&!parse('A\n最终答案 B').usable&&!parse('AB',{...m,body:'例\nA. AB\nB. CD'}).usable,
                types:KFHexagon.getQuestionType('1. 多项选择题')===1&&KFHexagon.getQuestionType('判断题')===3,
                original:KFAnswers.prompt(q).includes('判断题')&&KFAnswers.prompt(m).includes('至少 2'),
                unknown:!parse('无法作答').usable&&!parse('需核对').usable
              }
            }""")
            assert all(checks.values()),checks
            print('PASS typed original prompts, exact answers, reversed true/false, multi and ambiguity',flush=True)
            a,t=open_fixture(ctx,w,load,sample(1,'多选题',('苹果','梨','橘子')).replace('selected','onChecked'),workFill=True,examFill=True)
            w.evaluate("replies=['AC']")
            assert waitfor(a,lambda:count(w)==1 and not job(w,t).get('busy',True))
            assert a.locator('.onChecked').count()==2 and job(w,t)['results'][0]['filled'],job(w,t)
            assert not send(t,'questions',auto=True)
            a.close()
            print('PASS original .subject_type and .onChecked controls, verified once',flush=True)
            first=sample(1,'判断题',('错误','正确')).replace('selected','onChecked')
            html='<main class="examPaper"><ul class="answerCard_list"><li class="active">1</li><li>2</li></ul><section>'+first+'</section>'+r'''
            <button class="el-button" id="forward" type="button">下一题</button>
            <button onclick="posted++">提交</button></main>
            <script>let posted=0,nextCount=0;
            document.getElementById('forward').onclick=function(){
              nextCount++;
              document.querySelectorAll('li').forEach(el=>el.classList.toggle('active'));
              document.querySelector('section').innerHTML=REPLACE;
              this.remove()
            };</script>'''.replace('REPLACE',json.dumps(first))
            a,t=open_fixture(ctx,w,load,html,autoAnswer=False,examAuto=False)
            w.evaluate("replies=['对','错']")
            assert waitfor(a,lambda:'本页开启连续答题' in ax(a))
            clicks(a,'本页开启连续答题')
            mark_hidden(a)
            assert waitfor(a,lambda:count(w)==2 and a.locator('.onChecked').count()==1,10500),(count(w),job(w,t),send(t,'state')['config'])
            assert a.evaluate('nextCount===1&&posted===0')
            assert a.locator('.onChecked').inner_text()=='错误'
            a.wait_for_timeout(1800)
            assert count(w)==2
            assert send(t,'state')['config']['advanceQuestion'] and not send(t,'state')['config']['workSubmit']
            clicks(a,'进度')
            assert '答题记录' in ax(a) and '1' in ax(a) and '2' in ax(a)
            a.close()
            print('PASS one click, identical consecutive questions, hidden continuation, no submit and numbered records',flush=True)
            a,t=open_fixture(ctx,w,load,sample().replace("this.classList.toggle('selected')","window.attempts=(window.attempts||0)+1"),workFill=True,examFill=True)
            w.evaluate("replies=['A']")
            assert waitfor(a,lambda:'重试填入' in ax(a))
            a.wait_for_timeout(2900)
            assert a.evaluate('window.attempts')==1 and count(w)==1
            a.evaluate("()=>{window.attempts=0;document.querySelector('.nodeLab').onclick=function(){window.attempts++;this.classList.add('onChecked')}}")
            clicks(a,'重试填入')
            assert waitfor(a,lambda:a.locator('.onChecked').count()==1)
            assert count(w)==1 and a.evaluate('window.attempts')==1
            assert waitfor(a,lambda:job(w,t)['results'][0].get('filled') is True)
            assert waitfor(a,lambda:'重试填入' not in ax(a))
            a.close()
            print('PASS unconfirmed clicks kept separate, re-fill without paid request',flush=True)
            a,t=open_fixture(ctx,w,load,sample(),examAuto=False,autoAnswer=False)
            w.evaluate("replies=['仅虚构助手回复']")
            clicks(a,'AI')
            a.keyboard.type('local manual sample')
            a.keyboard.press('Enter')
            assert waitfor(a,lambda:'仅虚构助手回复' in ax(a)) and count(w)==1
            assert w.evaluate("calls[0]==='local manual sample'")
            assert not job(w,t)
            clicks(a,'总览');a.close()
            print('PASS manual AI isolated from auto work',flush=True)
            for html in [sample().replace('<div class="examPaper_subject">','<div hidden class="examPaper_subject">'),
                         sample()+'<div class="yidun_popup">身份验证</div>',sample().replace('class="node_detail"','class="node_detail onChecked"',1)]:
                a,t=open_fixture(ctx,w,load,html,workFill=True,examFill=True)
                mark_hidden(a)
                a.wait_for_timeout(2450)
                assert count(w)==0
                a.close()
            print('PASS hidden DOM, verification and existing answers block background requests')
        finally:ctx.close()
if __name__=='__main__':run()
