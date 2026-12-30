"""Visible 智慧树 paper structure; generated text and artwork, no data from the user's paper."""
from hex_faults import *
import base64

def icon(size=16):
    blob=f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}"><circle cx="8" cy="8" r="7" fill="#ddd"/></svg>'
    return 'data:image/svg+xml;base64,'+base64.b64encode(blob.encode('ascii')).decode('ascii')

STEM='模拟判断：两只小船能否同时靠岸？'
def paper(stem, labels=('错','对'), native=True, kind='判断题', detail=''):
    controls=''
    for i,val in enumerate(labels):
        field='<input style="display:none" type="radio" name="test">' if native else ''
        controls+=f'''<div class="nodeLab"><div class="label clearfix">
        <div class="fl">{field}<img class="flagChecked" src="{icon()}" width="16" height="16"><span class="mr10">{chr(65+i)}.</span></div>
        <div class="node_detail examquestions-answer fl dynamic-fonts">{val}</div></div></div>'''
    return f'''<div class="examPaper_subject mt20">
      <div class="subject_stem clearfix"><div class="subject_type_describe fl"><div class="subject_num fl"><span>1</span></div>
        <div class="subject_type_annex"><span class="subject_type"><span>【{kind}】</span><span>(2分)</span></span></div>
        <div class="subject_describe dynamic-fonts"><div><div class="rendered">{stem}</div></div></div>
        {detail}</div></div>
      <div class="subject_node">{controls}</div></div>'''

STYLE='''<style>.rendered:empty,.node_detail{min-height:20px}.nodeLab{height:50px}
.fl{display:inline-block;min-width:30px}.flagChecked{width:16px;height:16px}
.label{display:flex;align-items:center}.node_detail{min-width:240px}</style>'''
def dynamic(mode,content=STEM):
    return '''<script>{
      const e=document.querySelector('.rendered');
      const host=e.attachShadow({mode:MODE});
      host.innerHTML='<style>span{color:black}</style><span hidden>绝不读到此处</span><span>'+CONTENT+'</span>';
      window.updatePrompt=t=>{host.querySelector('span:last-of-type').textContent=t;};
    }</script>'''.replace('MODE',json.dumps(mode)).replace('CONTENT',json.dumps(content))

def init(ctx,w,load,html,**config):
    mods=dict(workFill=False,examFill=False,workSubmit=False,examSubmit=False,useVision=False,autoAnswer=False,examAuto=False)
    mods.update(config)
    return open_fixture(ctx,w,load,STYLE+html,**mods)

def run():
    with sync_playwright() as p:
        ctx,w,load,send,pop=setup(p)
        try:
            for name,html in [
                ('light text',paper(STEM)),
                ('dynamic closed',paper('')+dynamic('closed')),
                ('dynamic open',paper('',native=False)+dynamic('open')),
                ('CSS text',paper('')+'<style>.rendered::before{content:"'+STEM+'"}</style>'),
                ('short stem',paper(STEM).replace('subject_describe','smallStem_describe').replace('<div class="rendered">','<div class="rendered"><p>').replace(STEM,STEM+'</p>')),
            ]:
                a,t=init(ctx,w,load,html)
                qs=send(t,'questions',auto=True)
                assert len(qs)==1,(name,len(qs))
                q=qs[0]
                assert q['body']==STEM+'\nA. 错\nB. 对' and q['fillable'] and not q.get('media'),(name,q['body'],q['fillable'],bool(q.get('media')))
                if name=='dynamic closed':
                    a.evaluate("()=>{updatePrompt('另一道模拟题的题干')}")
                    assert not send(t,'stillCurrent',item=q)
                    changed=send(t,'questions',auto=True)[0]
                    assert changed['body'].startswith('另一道模拟题的题干') and changed['ref']!=q['ref']
                a.close()
            print('PASS rendered stems, native hidden controls, separate detail, changed stem invalidates old ref')
            # The original screen had no visible radio input. The first compact reproducer
            # also used a control-only child and an adjacent text label.
            fixture=sample(kind='判断题',opts=('错','对')).replace('subject_describe','standalone-prompt')
            for val in ('错','对'):
                fixture=fixture.replace('<span class="node_detail">'+val+'</span>',f'<span class="node_detail"><img width=16 height=16 src="{icon()}"></span><span class="response-label">{val}</span>')
            a,t=init(ctx,w,load,fixture)
            q=send(t,'questions',auto=True)[0]
            assert q['body']=='模拟测试第1题选哪项？\nA. 错\nB. 对' and not q.get('media'),q['body']
            a.close()
            for html in (paper(''),paper(STEM,('错','')),paper('',native=False,labels=('','')),paper(STEM).replace('type="radio"','disabled type="radio"')):
                a,t=init(ctx,w,load,html)
                assert not send(t,'questions',auto=True),'empty prompt/choice or disabled control was accepted'
                a.close()
            print('PASS adjacent text fallback, no partial or disabled questions')
            reversed_rows=paper(STEM,('乙选项','甲选项'),kind='单选题')
            reversed_rows=reversed_rows.replace('>B.</span>','>T.</span>').replace('>A.</span>','>B.</span>').replace('>T.</span>','>A.</span>')
            a,t=init(ctx,w,load,reversed_rows)
            qs=send(t,'questions',auto=True)
            assert len(qs)==1 and qs[0]['body']==STEM+'\nA. 甲选项\nB. 乙选项' and not qs[0].get('media')
            a.evaluate("document.querySelector('.nodeLab img').classList.add('onChecked')")
            assert not send(t,'questions',auto=True) and count(w)==0
            a.close()
            html=paper(STEM,('一项','二项','三项'),kind='多选题').replace('type="radio"','type="checkbox"')
            a,t=init(ctx,w,load,html)
            qs=send(t,'questions',auto=True)
            assert len(qs)==1 and qs[0]['multi'] and qs[0]['body'].endswith('A. 一项\nB. 二项\nC. 三项') and not qs[0].get('media')
            a.evaluate("document.querySelectorAll('.mr10')[2].innerText='B.'")
            assert not send(t,'questions',auto=True) and not send(t,'stillCurrent',item=qs[0]) and count(w)==0
            a.close()
            print('PASS reordered letters, checked marker, native checkboxes and duplicate-letter guard')
            art='<img width=16 height=16 alt="示意图" src="'+icon()+'">'
            for html,num in [(paper(STEM+art),1),(paper(STEM,(art+'第一种',art+'第二种'),kind='单选题'),2),
                             (paper('',native=False)+dynamic('closed',STEM+art),1)]:
                a,t=init(ctx,w,load,html)
                q=send(t,'questions',auto=True)[0]
                assert len(q['media'].split('.'))==num and q['body'].count('[图')==num,(q['body'],num)
                assert count(w)==0
                a.close()
            print('PASS real stem/option images retained including same-sized and nested diagrams')
            # A shuffled five-page paper. Clicking the icon or the radio is not
            # equivalent to the site's .node_detail action.
            records=[]
            for i in range(5):
                labels=('错','对') if i%2==0 else ('对','错')
                records.append(paper('',labels,native=True))
            html='''<main class="examPaper"><ul class="answerCard_list"><li class="active">1</li>
                <li>2</li><li>3</li><li>4</li><li>5</li></ul><section></section>
                <button type="button" id="next">下一题</button>
                <button type="button" onclick="submissions++">提交作业</button></main>
              <script>
                const templates=PAPERS, forward=document.querySelector('#next');
                let step=0,submissions=0,answers=[],forbidden=0;
                function draw(){
                  document.querySelector('section').innerHTML=templates[step];
                  document.querySelectorAll('li').forEach((el,i)=>el.classList.toggle('active',i===step));
                  const caption=document.querySelector('.rendered').attachShadow({mode:'closed'});
                  const prompt=document.createElement('p');
                  caption.append(prompt);
                  setTimeout(()=>{prompt.innerText='模拟判断第'+(step+1)+'题：文本完整吗？'},200);
                  for(const row of document.querySelectorAll('.nodeLab')){
                    const opt=row.querySelector('.node_detail'),input=row.querySelector('input');
                    input.onclick=row.querySelector('img').onclick=()=>forbidden++;
                    opt.onclick=()=>{
                      answers.push([step,opt.innerText.trim()]);
                      opt.classList.add('onChecked');input.checked=true;
                    };
                  }
                  if(step===4)forward.disabled=true;
                }
                forward.onclick=()=>{if(step<4){step++;draw();}};
                draw();
              </script>'''.replace('PAPERS',json.dumps(records))
            a,t=init(ctx,w,load,html,autoAnswer=True,examAuto=True,workFill=True,examFill=True,advanceQuestion=True)
            w.evaluate("replies=Array(5).fill('正确')")
            mark_hidden(a)
            assert waitfor(a,lambda:a.evaluate('answers.length===5') and not job(w,t).get('busy'),20500),(
                count(w),a.evaluate('[step,answers,submissions,forbidden]'),job(w,t).get('error'))
            a.wait_for_timeout(1400)
            assert a.evaluate('[step,answers,submissions,forbidden]')==[4,[[i,'对'] for i in range(5)],0,0]
            outgoing=w.evaluate('calls')
            assert len(outgoing)==5 and all('模拟判断第'+str(i+1)+'题' in s and '[图' not in s and 'A. ' in s and 'B. ' in s for i,s in enumerate(outgoing)),outgoing
            assert not send(t,'questions',auto=True)
            a.close()
            print('PASS hidden five-question sequence, 5 mock requests and checked choices, 4 advances, 0 submits')
            # A diagram really is part of the problem. It must not be dropped
            # or sent when the user has not enabled vision.
            a,t=init(ctx,w,load,paper(STEM+art),autoAnswer=True,examAuto=True,workFill=True,examFill=True)
            assert waitfor(a,lambda:job(w,t).get('results') and not job(w,t).get('busy'))
            assert job(w,t)['results'][0]['reason']=='图片识别未开启' and count(w)==0
            assert not a.locator('.onChecked,input:checked').count()
            a.close()
            print('PASS real diagrams keep vision opt-in and no incomplete model requests')
        finally:ctx.close()
if __name__=='__main__':run()
