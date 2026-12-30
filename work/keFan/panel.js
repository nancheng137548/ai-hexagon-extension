/* 页面浮窗仅在支持的课程页显示，所有设置按标签页管理。 */
(() => {
  const css=`
    :host{color-scheme:light dark} [hidden]{display:none!important}
    .box{width:min(370px,calc(100vw - 16px));max-height:calc(100vh - 12px);user-select:none}
    header{touch-action:none} .tabs .tab{flex:1;padding:5px 7px}
    .small .box{width:max-content;max-width:calc(100vw - 12px);border-radius:30px}
    .small header{padding:6px 9px;gap:7px;border-bottom:0}.small .brand .name,.small .stat .tp,.small nav,.small main,.small footer,.small .vis .ic:first-child{display:none}
    .small .brand b{border-radius:50%}.small .run-btn{height:23px;padding:0 8px}
    main{padding:11px 12px;background:var(--bg);overflow:auto;max-height:min(550px,calc(100vh - 134px));scrollbar-width:thin}
    .hero,#taskHead{background:var(--sf);border:1px solid var(--ln);padding:11px 13px;border-radius:11px;display:block}
    .hero strong,#taskHead strong{font-size:16px;display:block;white-space:nowrap;text-overflow:ellipsis;overflow:hidden;color:var(--t1);margin:2px 0}
    .time,#taskMode{font-weight:500;color:var(--ok);font-size:12px;font-variant-numeric:tabular-nums}
    #taskSite,#kind,#taskInfo{font-size:12px;color:var(--t3)}
    .card,.stats,#plan{border-radius:10px;padding:6px 12px;background:var(--sf);border:1px solid var(--ln);margin:9px 0}
    .stats{display:flex;gap:4px;padding:8px 0}.stats span{flex:1;text-align:center;font-size:11px;color:var(--t3)}.stats span+span{border-left:1px solid var(--ln)}
    .stats b{display:block;font-size:17px;line-height:1.3;color:var(--t1);font-variant-numeric:tabular-nums}
    label,.row,.title,footer,.item{display:flex;align-items:center;gap:7px}
    label,.row,.title,footer{justify-content:space-between}label,.row{min-height:36px}label+label{border-top:1px solid var(--ln2)}
    select,input[type=number],input[type=text]{background:var(--bg);border:1px solid var(--ln);border-radius:7px;padding:4px 8px;max-width:165px;font-size:12px}
    input[type=number]{width:82px;text-align:right}button:disabled,input:disabled,select:disabled{opacity:.55;cursor:default}
    input[type=checkbox]{appearance:none;width:34px;height:19px;border-radius:12px;background:var(--t4);margin:0;padding:3px;cursor:pointer}
    input[type=checkbox]:before{content:'';display:block;background:white;width:13px;height:13px;border-radius:50%;transition:transform .16s}
    input:checked{background:var(--ac)}input:checked:before{transform:translateX(15px)}
    .action{width:100%;background:var(--ac);color:var(--ink);font-weight:600;padding:9px;margin-top:8px;border-radius:9px}
    .action:hover{background:var(--ac-h)}.action.stop{background:var(--er)}
    .title{font-size:13px;font-weight:600;color:var(--t1);margin:0 0 6px}.link{font-size:12px;color:var(--ac);padding:3px 1px}
    .link:hover{text-decoration:underline}.item{padding:8px 0;align-items:flex-start;border-bottom:1px solid var(--ln);overflow-wrap:anywhere}
    .item span{flex:1}.item em{font-style:normal;font-size:12px;color:var(--t3)}.item.ok em{color:var(--ok)}.item.now{color:var(--ac)}
    .entry{padding:8px 0;white-space:pre-wrap;border-bottom:1px solid var(--ln);user-select:text;overflow-wrap:anywhere}
    .entry b{display:block;color:var(--ac);margin:4px 0}.entry small,small{color:var(--t3)}
    p{margin:6px 1px;color:var(--t3);font-size:12px;overflow-wrap:anywhere}
    footer{padding:5px 12px;border-top:1px solid var(--ln2);font-size:11px;color:var(--t3)}
    #msg:empty{display:none}#msg{color:var(--wr);margin:0 0 7px}#topic{width:100%;max-width:100%;margin-top:9px}
    #plan{display:grid;grid-template-columns:39px 1fr;gap:3px 7px;margin:0 0 9px;font-size:12px}
    #plan b{font-weight:500;color:var(--ok)}#plan b:nth-of-type(2){color:var(--ac)}#plan span{overflow-wrap:anywhere}
    #logs{user-select:text}#logs .item{font-size:12px}#logs em{font:12px/1.6 Consolas,monospace}
    #logs .warn span{color:var(--wr)}#logs .ok span{color:var(--ok)}#logs small{display:block}
    .taskMode [data-part="设置"] .card:has(#pin),.taskMode [data-part="设置"] .card:has(#videoAuto){display:none}
    .frozen #badge{color:var(--wr);background:var(--wr-s);border-color:var(--wr-b)}
    .frozen [data-part="任务"],.frozen [data-part="总览"]{display:none}
    .frozen #plan{display:grid!important;border-color:var(--wr-b);background:var(--wr-s)}
    #taskLog{margin-left:auto}#logHead b{margin-right:auto}#taskStatus{color:var(--ac);margin-bottom:0}
    #queue{max-height:178px;overflow:auto;scrollbar-width:thin}#queue p{white-space:pre-wrap;user-select:text}
    summary{cursor:pointer;font-size:12px}.entry .answerText{font-weight:500}
    .hex-grid{display:flex;flex-wrap:wrap;gap:6px}.hex-grid .qn{min-width:29px}
    [data-part="AI"] .scroll{min-height:110px;max-height:245px;overflow-y:auto;user-select:text}
    .msg .bb{white-space:pre-wrap;overflow-wrap:anywhere}.ai-in{border-radius:9px}
    #continuous{display:flex;gap:9px;align-items:center;padding:6px 9px;margin:8px 0 2px;background:var(--ac-s);border-radius:9px}
    #continuous .link{font-weight:600;white-space:nowrap}#continuous small{font-size:11px;line-height:1.45}
    @media(max-width:390px){.brand .name,.vis .ic:first-child{display:none}.tabs .tab{padding:5px}.head{gap:5px}}
  `;
  const toggle=(key,label)=>'<label>'+label+'<input role="switch" type="checkbox" id="'+key+'"></label>';
  const labelLog=t=>new Date(t).toLocaleTimeString('zh-CN',{hour12:false});
  function create({status,handle,panel,site,autoVideo,cancelLaunch}){
    let host,root,tab='总览',latest=null,logs=[],busy=false,open=false,closed=false,lastReport='',editing=false;
    let native;
    let currentRoute='',tick=0,taskUI,taskId='',logKey='',lastAt=0;
    const el=id=>root.getElementById(id);
    const add=(p,name,content,cls='')=>{const e=document.createElement(name);e.className=cls;e.textContent=content;p.append(e);return e;};
    const log=(message,section='页面',level='info')=>{
      if(!message||message===lastReport&&Date.now()-lastAt<1600)return;
      lastAt=Date.now();lastReport=message;
      if(/错误|无法|未确认|超时|未能|失败/.test(message))level='warn';
      panel('event',{message,section,level}).then(()=>{if(open&&tab==='日志')return loadLogs();}).catch(()=>{});
    };
    const guard=fn=>async ev=>{try{el('msg').textContent='';await fn(ev);}catch(e){el('msg').textContent=e.message;log('操作未完成，请查看浮窗提示','页面','warn');}};
    async function loadLogs(clear=false){
      logs=await panel('activity',{clear});
      const key=JSON.stringify([logs.length,logs[0]]);
      if(key===logKey)return;
      logKey=key;
      const wrap=el('logs');wrap.replaceChildren();
      el('logCount').textContent='运行日志 · '+logs.length;
      for(const r of logs){
        const line=add(wrap,'div','','item '+r.level);
        const time=add(line,'em',labelLog(r.at));time.title=new Date(r.at).toLocaleString('zh-CN');
        const detail=add(line,'span');add(detail,'small',r.kind);detail.append(r.detail);
      }
      if(!logs.length)add(wrap,'p','本标签页还没有操作记录。');
    }
    function describe(s){
      if(s.held)return ['已暂停本标签页','刷新后仍暂停。解除后可手动继续。'];
      if(s.task)return taskUI.plan();
      if(s.reader)return [s.reader.kind==='book'?'图书 · 第 '+s.reader.label+' 页':'文档 · 第 '+s.reader.label+' 页',
        s.reader.running?(s.reader.seconds+' 秒后'+(s.reader.enabled?'翻页':'结束本节')):'等待手动开始阅读'];
      const c=s.config,title=s.section||s.kind;
      if(s.running){
        if(s.switching)return [s.note||'正在切换视频','核对播放器和学习区间'];
        const end=c.minutes?' · 达标后'+(c.finish==='close'?'关页':'暂停'):'';
        if(!s.playing)return ['暂停计时 · '+title,'等待播放恢复'+end];
        if(c.minutes&&s.left!==null&&c.minutes*60000-s.used<=s.left*1000/c.speed)
          return ['播放中 · '+title,'剩余 '+KF.clock(c.minutes*60000-s.used)+'，达标后'+(c.finish==='close'?'关闭本页':'暂停视频')];
        const remaining=s.left===null?'本节结束后':'片段剩余 '+KF.clock(s.left*1000)+'，之后';
        const action=s.nextSection?'尝试播放《'+s.nextSection+'》':c.skipDone?'查找下一个未学视频':'查找下一节';
        return ['播放中 · '+title,remaining+(c.next?action:'停止播放')+end];
      }
      if(c.minutes&&s.used>=c.minutes*60000)return ['今日已达标','本页不再自动开始'];
      if(s.showDirectory)return ['已识别知识点目录','等待选择知识点进入学习'];
      if(s.blocked)return ['当前页面不播放视频','等待进入学习页'];
      if(c.skipDone&&!s.learn&&s.done&&s.done===s.summary.length)return ['已识别条目均完成','复习时可关闭“跳过已完成”'];
      if(s.note)return [s.note,'等待手动操作'];
      if(!s.hasVideo&&!s.rows.length)return ['尚未识别视频','等待课程内容加载'];
      return [title+' · 已就绪',s.autoPending?'确认播放器后尝试自动开始':'等待手动开始'];
    }
    const syncFields=['minutes','next','speed','finish','muted','skipDone','videoAuto','resumeClips'];
    const capable=()=>{
      const s=site();
      if(!s.supported||/^(passport|login|auth|sso|account)\./.test(location.host))return false;
      return !!(s.learn||s.smart||KFQuestions.kind()||s.assignment||s.course||KFQA.context()||/study|learn|student|course|video|knowledge|mooc|chapter|exercise|work|exam/i.test(location.pathname+location.hash)
        || document.querySelector('[data-course-reader],.pdfViewer,.ans-doc,.book-reader,.questionLi,.TiMu,.video-study,.leaf-detail,.posCatalog_select,.subject-item'));
    };
    const move=(x,y)=>{
      const w=host.offsetWidth,h=host.offsetHeight;
      host.style.setProperty('left',Math.max(4,Math.min(innerWidth-w-5,x))+'px','important');
      host.style.setProperty('top',Math.max(5,Math.min(innerHeight-h-5,y))+'px','important');
    };
    function toggleOpen(force){
      open=force;
      const b=host.getBoundingClientRect();
      el('shell').classList.toggle('small',!open);
      el('fold').textContent=open?'−':'▸';
      el('fold').title=open?'收起面板':'展开面板';
      if(open){paint();refresh();}
      move(b.left,b.top);
    }
    // Give a native Q&A editor room when it would be obscured. A manual
    // drag, fold or close always wins over automatic positioning.
    let parked=null,leaveInPlace=false,editorObserver=null,editorFrame=0;
    function takePosition(){
      if(parked){parked=null;leaveInPlace=true;}
    }
    function makeRoom(){
      editorFrame=0;
      if(!chrome.runtime?.id||!host||closed||!latest?.qa)return;
      const box=[...document.querySelectorAll('.el-dialog,.answer-dialog,.ask-dialog,[role=dialog]')]
        .find(d=>KFView.visible(d)&&[...d.querySelectorAll('textarea,[contenteditable=true]')].some(KFView.visible));
      if(!box){
        leaveInPlace=false;
        if(parked){
          const was=parked;parked=null;
          if(was.open!==open)toggleOpen(was.open);
          move(was.x,was.y);
        }
        return;
      }
      if(leaveInPlace)return;
      const obstacle=box.getBoundingClientRect();
      const area=(x,y,w,h)=>Math.max(0,Math.min(x+w,obstacle.right)-Math.max(x,obstacle.left))*
        Math.max(0,Math.min(y+h,obstacle.bottom)-Math.max(y,obstacle.top));
      const b=host.getBoundingClientRect();
      if(!area(b.left,b.top,b.width,b.height))return;
      if(!parked)parked={open,x:b.left,y:b.top};
      if(open)toggleOpen(false);
      const w=host.offsetWidth,h=host.offsetHeight;
      const positions=[[b.left,b.top],[7,7],[innerWidth-w-7,7],[7,innerHeight-h-7],[innerWidth-w-7,innerHeight-h-7]];
      const score=([x,y])=>area(x,y,w,h)*1000+Math.hypot(b.left-x,b.top-y);
      const [x,y]=positions.sort((a,b)=>score(a)-score(b))[0];move(x,y);
    }
    function watchEditor(){
      if(!latest?.qa||closed){
        editorObserver?.disconnect();editorObserver=null;
        parked=null;leaveInPlace=false;
        return;
      }
      if(!editorObserver){
        editorObserver=new MutationObserver(records=>{
          if(!chrome.runtime?.id){editorObserver?.disconnect();return;}
          if(!editorFrame&&records.some(r=>r.target!==host))editorFrame=requestAnimationFrame(makeRoom);
        });
        editorObserver.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','class','aria-hidden','style']});
      }
      if(!editorFrame)editorFrame=requestAnimationFrame(makeRoom);
    }
    function choose(name){
      tab=name;root.querySelector('main').scrollTop=0;
      for(const p of root.querySelectorAll('[data-part]'))p.hidden=p.dataset.part!==tab;
      if(tab==='AI')root.querySelector('.ai-in input')?.focus({preventScroll:true});
      paint();refresh();
    }
    function mount(){
      if(closed||!capable())return;
      host=document.createElement('div');
      host.setAttribute('data-kefan','panel');
      host.style.cssText='all:initial;position:fixed!important;display:block!important;z-index:2147483646!important;left:16px;top:130px;width:max-content!important;max-width:100vw!important;';
      root=host.attachShadow({mode:'closed'});
      root.innerHTML='<style>'+css+'</style><div id="shell" class="small"><div class="box">'+
        '<main><p id="msg" role="status"></p><div id="plan"><b>当前</b><span id="now"></span><b>下一步</b><span id="later"></span></div><div data-part="总览"><div id="hero" class="hero"><div id="kind"></div><strong id="headline"></strong><div class="time" id="counter"></div></div>'+
        '<p id="note"></p><select id="topic" aria-label="学习起点" hidden></select><input id="alias" type="text" placeholder="本地课程别名" hidden>'+
        '<div class="card">'+toggle('skipDone','跳过已完成')+toggle('next','自动连播')+
        '<label>播放速度<select id="speed">'+[0.75,1,1.25,1.5,1.75,2].map(n=>'<option value="'+n+'">'+n+' ×</option>').join('')+'</select></label>'+
        '<label>定时停止 · 分钟<input id="minutes" type="number" min="0" max="480" placeholder="不限"></label>'+
        '<label id="finishRow">到点后<select id="finish"><option value="close">关闭本标签页</option><option value="pause">暂停视频</option></select></label></div>'+
        '<button class="action" id="start">开始学习</button></div>'+
        '<div data-part="进度" hidden><div class="title" id="progress"></div><div id="items"></div></div>'+
        '<div data-part="日志" hidden><div class="title" id="logHead"><b id="logCount">运行日志</b><button class="link" id="exportLog">导出</button><button class="link" id="clear">清空本页</button></div><div id="logs"></div></div>'+
        KFTasks.html+
        '<div data-part="设置" hidden><div class="title">本页设置</div><div class="card">'+toggle('videoAuto','视频页自动开始')+toggle('muted','静音播放')+toggle('resumeClips','讲解片段断点续播')+'</div>'+
        '<div class="card"><div class="row"><span id="pinNote">本课时限</span><button class="link" id="pin">记住本课时限</button></div><div class="row">本页配置<button class="link" id="reset">恢复平台预设</button></div></div>'+
        '<button id="prefs" class="action">平台预设与 API 连接</button></div></main>'+
        '<footer><span id="scope"></span><button id="taskLog" class="link" hidden>运行日志</button><button class="link" id="see">本页设置 ›</button></footer></div></div>';
      taskUI=KFTasks.create({el,add,guard,handle,panel,refresh,log});
      native=KFHexPanel.buildPanel(root,{choose,panel,guard,state:()=>latest,options:()=>panel('options'),busy:taskUI.busy,
        save:async fields=>{
          if(!latest||latest.held||latest.restriction||taskUI.busy())throw Error('请先停止本页任务再更改设置');
          const s=latest,config=await panel('settings',{config:KF.validate({...s.config,...fields})});
          if(latest?.view===s.view)latest.config=config;
          paint();await refresh();
        }});
      document.documentElement.append(host);
      let drag=null;
      const header=root.querySelector('header');
      header.onpointerdown=e=>{
        if(e.target.closest('button'))return;
        takePosition();const b=host.getBoundingClientRect();drag={x:e.clientX,y:e.clientY,left:b.left,top:b.top,moved:false};
        header.setPointerCapture(e.pointerId);
      };
      header.onpointermove=e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>4)drag.moved=true;if(drag.moved)move(drag.left+dx,drag.top+dy);};
      header.onpointerup=()=>{if(drag&&!drag.moved&&!open)toggleOpen(true);drag=null;};
      header.onpointercancel=()=>drag=null;
      el('fold').onclick=()=>{takePosition();toggleOpen(!open);};
      el('holdTab').onclick=guard(async()=>{
        if(!latest)return;
        const target=el('holdTab');target.disabled=true;
        try{
          const d=await handle({cmd:'setHold',view:latest.view,held:!latest.held});
          if(d.stale)throw Error('页面已变化，请稍后重试');
          latest.held=d.held;
          paint();await refresh();
        }finally{target.disabled=false;}
      });
      el('dismiss').onclick=()=>{takePosition();cancelLaunch();if(taskId)Promise.resolve(taskUI.stop()).catch(()=>{});toggleOpen(false);closed=true;watchEditor();host.hidden=true;host.style.setProperty('display','none','important');};
      el('see').onclick=guard(()=>taskId?panel('options',{task:latest?.task,view:latest?.view}):choose('设置'));
      el('prefs').onclick=guard(()=>panel('options'));
      el('taskLog').onclick=()=>choose(tab==='日志'?'任务':'日志');
      el('clear').onclick=guard(async()=>{lastReport='';await loadLogs(true);});
      el('exportLog').onclick=guard(async()=>{await loadLogs();KF.exportLog(logs);});
      el('reset').onclick=guard(async()=>{latest.config=await panel('reset');await refresh();});
      el('pin').onclick=guard(async()=>{const remove=latest.pin===latest.config.minutes;await handle({cmd:'pin',remove});await refresh();});
      el('start').onclick=guard(async()=>{
        if(busy||!latest)return;
        if(latest.task)return;
        busy=true;
        try{
          await handle(latest.running?{cmd:'stop'}:latest.showDirectory?{cmd:'openVideos',row:el('topic').value}:{cmd:'start',row:el('topic').value,alias:el('alias').value});
        }finally{busy=false;await refresh();}
      });
      for(const k of syncFields){
        const field=el(k);
        field.onchange=guard(async()=>{
          const value=field.type==='checkbox'?field.checked:field.value;
          const config=KF.validate({...latest.config,[k]:value});
          editing=true;
          try{
            latest.config=await panel('settings',{config});
          }finally{editing=false;await refresh();}
        });
      }
      window.addEventListener('resize',()=>move(host.offsetLeft,host.offsetTop));
    }
    function meter(r){
      if(!root)return;
      const value=r.used+r.pending+r.inflight;
      const clock=KF.clock(Number.isFinite(r.cap)?r.cap-value:value);
      el('badge').textContent=r.switching?'切换中':(r.playing?(r.config.minutes?'剩余 ':'播放 '):'暂停 ')+clock;
      el('counter').textContent=(r.config.minutes?'还剩 ':'今日播放 ')+clock;
    }
    function paint(){
      const s=latest;if(!root||!s)return;
      const c=s.config,minutes=c.minutes;
      el('scope').textContent=s.site+' · 当前标签页';
      el('shell').classList.toggle('frozen',!!s.held);
      el('holdTab').textContent=s.held?'解除暂停':'暂停';
      el('holdTab').title=s.held?'解除暂停，手动继续当前任务':'暂停本标签页内的播放、答题与发布';
      el('holdTab').setAttribute('aria-label',s.held?'解除本页暂停':'暂停本页自动操作');
      el('taskLog').hidden=!s.task;
      el('taskLog').textContent=tab==='日志'?'返回任务':'运行日志';
      native.sync(s,tab,taskUI.records());
      el('plan').hidden=['设置','进度','AI'].includes(tab);
      if(open){
        const [now,next]=describe(s);
        el('now').textContent=now;el('later').textContent=next;
      }
      if(s.held){el('badge').textContent='已暂停';move(host.offsetLeft,host.offsetTop);return;}
      if(s.task){taskUI.paint();move(host.offsetLeft,host.offsetTop);return;}
      if(!s.running)el('badge').textContent='待开始';
      else if(s.reader)el('badge').textContent='翻页 '+s.reader.seconds+' 秒';
      if(!open)return;
      el('kind').textContent=s.site;
      const list=s.summary||[],complete=list.length>0&&list.length===s.done;
      const current=list.find(x=>x.active);
      el('headline').textContent=current?.name||s.entryTitle||s.kind;
      el('headline').title=el('headline').textContent;
      el('note').textContent=s.note||(s.learn?(s.clip?'讲解片段  '+s.clip:'等待视频片段信息'):
        list.length?'已完成 '+s.done+' / '+list.length+' · '+(s.smart?'知识点':'视频'):s.hasVideo?'当前视频已就绪':s.assignment?'已进入答题页':'等待课程内容');
      el('counter').textContent=minutes?'剩余 '+KF.clock(minutes*60000-s.used):'今日播放 '+KF.clock(s.used);
      const select=el('topic');
      if(select.dataset.key!==JSON.stringify(s.rows)){
        select.dataset.key=JSON.stringify(s.rows);const id=select.value;
        select.replaceChildren(...s.rows.map(o=>new Option(o.label,o.id)));
        if(s.rows.some(o=>o.id===id))select.value=id;
      }
      select.hidden=!s.rows.length||s.running||s.learn;
      el('alias').hidden=!s.needsAlias||s.running||(!s.hasVideo&&!s.rows.length);
      if(root.activeElement!==el('alias')&&s.alias)el('alias').value=s.alias;
      const done=minutes>0&&s.used>=minutes*60000;
      const start=el('start');
      start.textContent=s.running?'停止本页任务':s.showDirectory?'进入知识点学习':
        done?'今日已达标':complete&&c.skipDone&&!s.learn?'已识别条目均完成':s.learn?'开始片段学习':'开始学习';
      start.disabled=!s.running&&!s.assignment&&!s.qa&&!s.showDirectory&&
        (done||s.blocked||(!s.hasVideo&&!s.rows.length&&!s.learn)||(complete&&c.skipDone&&!s.learn));
      if(s.reader){
        start.disabled=false;start.textContent=s.reader.running?'停止自动翻页':'开始阅读资料';
        el('headline').textContent=s.reader.kind==='book'?'图书阅读':'文档与 PPT';
        el('note').textContent='仅在前台翻页，资料阅读不计入视频时长。';
        el('topic').hidden=true;
      }
      start.classList.toggle('stop',s.running);
      for(const k of syncFields){
        const f=el(k);if(f!==root.activeElement&&!editing){if(f.type==='checkbox')f.checked=c[k];else f.value=c[k];}
        f.disabled=s.running;
      }
      el('resumeClips').closest('label').hidden=!s.smart;
      el('finishRow').hidden=minutes===0;
      el('minutes').title='0 表示不限时';
      el('pin').disabled=!s.hasCourse||s.running;el('reset').disabled=s.running;
      el('pinNote').textContent=Number.isInteger(s.pin)?'已记住 '+(s.pin?s.pin+' 分钟':'不限时'):'本课时限';
      el('pin').textContent=s.pin===minutes?'取消记忆':'记住本课时限';
      if(tab==='进度'){
        el('progress').textContent='已完成 '+s.done+' / '+list.length+' · 当前目录';
        const wrap=el('items');wrap.replaceChildren();
        for(const row of list){
          const line=add(wrap,'div','','item '+(row.done?'ok':row.active?'now':''));
          add(line,'span',row.name);add(line,'em',row.done?'已完成':row.progress||'待核实');
        }
        if(!list.length&&!s.materials?.length)add(wrap,'p','当前页面没有可读取的学习目录。');
        if(s.materials?.length){
          add(wrap,'p','资料链接 · 点击后在新标签打开');
          s.materials.forEach((label,index)=>{add(wrap,'button',label,'link').onclick=guard(()=>handle({cmd:'material',index,label,view:s.view}));});
        }
      }
      move(host.offsetLeft,host.offsetTop);
    }
    let reading=false;
    async function refresh(){
      if(reading||editing||!chrome.runtime?.id)return;
      reading=true;
      try{
        const route=location.pathname+location.search+location.hash;
        if(!capable()){
          if(host)host.style.setProperty('display','none','important');
          if(taskId){taskId='';taskUI.reset();latest=null;}
          currentRoute=route;watchEditor();
          return;
        }
        if(!host)mount();
        if(!host)return;
        const state=await status();
        if(route!==location.pathname+location.search+location.hash)return;
        if(!latest||latest.view!==state.view||latest.task!==state.task){
          const p=KF.policy(state.config,state.task);
          log(state.task?'进入'+p.name+' · '+(p.auto?'直接开始':'等待确认'):'进入'+state.kind+' · '+(state.running?'继续当前任务':state.config.videoAuto?'已开启自动开始':'手动开始'));
        }
        latest=state;currentRoute=route;
        const nextId=state.task?state.view+'|'+state.task:'';
        if(nextId!==taskId||!nextId&&tab==='任务'){
          taskId=nextId;taskUI.reset();
          el('shell').classList.toggle('taskMode',!!taskId);
          el('see').textContent=taskId?'修改默认设置 ›':'本页设置 ›';
          if(taskId){
            closed=false;host.hidden=false;
            host.style.setProperty('display','block','important');
            choose('任务');toggleOpen(true);
          }else{choose('总览');toggleOpen(false);}
        }
        if(closed)return;
        host.style.setProperty('display','block','important');
        if(state.held){taskUI.freeze();}
        else if(taskId)await taskUI.sync(state,()=>!closed&&!state.held&&state===latest);
        else if(state.config.videoAuto&&!state.running)await autoVideo(state);
        if(open&&tab==='日志')await loadLogs();
        paint();watchEditor();
      }catch(e){if(root&&chrome.runtime?.id)el('msg').textContent=e.message;}
      finally{reading=false;}
    }
    window.addEventListener('hashchange',refresh);
    window.addEventListener('popstate',refresh);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
    refresh();
    const poll=setInterval(()=>{
      if(!chrome.runtime?.id){clearInterval(poll);editorObserver?.disconnect();host?.remove();return;}
      // 后台作业、考试仍要识别下一题。视频、问答和资料遵循各自的前台限制。
      if(document.hidden&&!['work','exam'].includes(latest?.task)&&!site().assignment&&
          !['work','exam'].includes(KFQuestions.kind())&&currentRoute===location.pathname+location.search+location.hash)return;
      if(!capable()&&!host)return;
      if(open||taskId||latest?.reader?.running||latest?.config.videoAuto&&!latest.running||site().assignment||currentRoute!==location.pathname+location.search+location.hash||++tick%6===0)refresh();
    },1300);
    function reveal(ideas=false){
      if(!host)mount();
      if(host){
        takePosition();closed=false;host.hidden=false;host.style.setProperty('display','block','important');toggleOpen(true);
        if(ideas&&taskId){choose('任务');taskUI.showIdeas();}
      }
    }
    return {refresh,log,meter,reveal,pauseTasks:()=>taskUI?.freeze(),get host(){return host;}};
  }
  globalThis.KFPanel={create};
})();
