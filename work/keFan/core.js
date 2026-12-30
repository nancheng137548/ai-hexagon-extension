/* AI六边形 · 页面判别、课时计算 */
(() => {
  if(globalThis.KF)return;
  const names={zhs:'智慧树',ykt:'雨课堂',cx:'学习通',mooc:'中国大学 MOOC',icve:'职教云'};
  const day = (ms=Date.now())=>{
    const d=new Date(ms);
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  };
  function identify(url){
    const u=new URL(url), h=u.hostname.toLowerCase();
    const smart=h==='ai-smart-course-student-pro.zhihuishu.com'||h.startsWith('ai-smart-course-student.');
    const zhs=h==='zhihuishu.com'||h.endsWith('.zhihuishu.com');
    const ykt=h==='yuketang.cn'||h.endsWith('.yuketang.cn');
    const cx=/(^|\.)(chaoxing\.com|xueyinonline\.com)$/i.test(h);
    const mooc=/(^|\.)icourse163\.org$/i.test(h),icve=/(^|\.)icve\.com\.cn$/i.test(h);
    const platform=mooc?'mooc':icve?'icve':zhs?'zhs':ykt?'ykt':cx?'cx':'';
    const hashRoute=/^#!?\//.test(u.hash)?u.hash.replace(/^#!/,'#').slice(1).split('?')[0]:'';
    const parts=u.pathname+hashRoute;
    const qs=new URLSearchParams(u.search+'&'+(u.hash.split('?')[1]||''));
    let course='';
    const m=parts.match(/\/singleCourse\/[^/]+\/([\w-]{3,})\/([\w-]{2,})/i);
    const lesson=smart&&parts.match(/^\/learnPage\/([\w-]+)\/([\w-]+)\/([\w-]+)/i);
    if(lesson) course='smart:'+lesson[1]+':'+lesson[3];
    if(m && smart) course='smart:'+m[1]+':'+m[2];
    if(!course && zhs){
      for(const key of ['recruitAndCourseId','recruitId','courseId','courseid','course_id']){
        if(qs.get(key)){course='zhs:'+key+':'+qs.get(key).slice(0,200);break;}
      }
    }
    if(ykt) {
      const k=parts.match(/\/(?:pro\/lms\/[^/]+|v2\/web\/(?:studentLog|xcloud\/video-student)|ai-workspace\/lms-graph)\/([^/]+)/i);
      if(k) course='ykt:'+k[1];
      if(!course)course=['classroom_id','classroomId','courseId','course_id'].map(k=>qs.get(k)).find(Boolean)||'';
      if(course&&!course.startsWith('ykt:'))course='ykt:'+course;
    }
    if(mooc||icve){
      const id=qs.get('courseId')||qs.get('courseid')||qs.get('courseOpenId')||qs.get('course_id')||qs.get('tid')||(mooc&&u.pathname.match(/\/learn\/([\w-]+)/)?.[1]);
      if(id)course=platform+':'+id;
    }
    if(cx){
      const params=new Map([...qs.entries()].map(([k,v])=>[k.toLowerCase(),v]));
      const cid=params.get('courseid')||params.get('course_id');
      const cls=params.get('clazzid')||params.get('classid');
      if(cid||cls) course='cx:'+(cid||'')+':'+(cls||'');
    }
    const routes=[...qs].filter(([key])=>/^(?:view|tab|route|page|mode|scene|action|section|module|status|screen|type)$/i.test(key)).map(([,v])=>v);
    const flags=[...qs].filter(([key,value])=>/^(?:is)?(?:readonly|review|result|report|analysis|submitted|finished|ended|history)$/i.test(key)&&/^(?:1|yes|true)$/i.test(value));
    const archived=flags.length>0||routes.some(value=>/^(?:(?:homework|work|quiz|exam|task|test|paper)[_-]?)?(?:result|report|score|review|history|list|submitted|finished|closed|check|analysis|readonly|detailresult|cover|overview)(?:s|page)?(?:$|[/?#])/i.test(value));
    const subtask=routes.find(value=>/^(?:homework|exam|quiz|exercise|assignment|doexam|doWork|testpaper|workanswer|task)(?:$|[/?#])/i.test(value));
    const blocked=archived||!!subtask||/(?:^|[./_-])(?:task|homework|worklist|work(?:\/|$)|assignment|exam|test|exercise|quiz|paper|score|answer|review|assessment)|(?:homework|exam|exercise|quiz|taskcenter|tasklist|taskstudy|coursetask|abilitytest)/i.test(h+parts);
    const smartWork=(h==='smartcourseexam.zhihuishu.com'&&/\/ReviewExam/i.test(parts))||
      (h==='studentexamcomh5.zhihuishu.com'&&/\/studentReviewTestOrExam/i.test(parts));
    let route=parts.replace(/\/webExamList\/(doexamination|dohomework)/i,'/$1').replace(/\/atHomeworkExam\//i,'/');
    if(smartWork)route=route.replace(/\/(studentReviewTestOrExam|ReviewExam)/i,'/homework');
    const excluded=archived||cx&&/\/exam\/test\/reVersionPaperMarkContent/i.test(route)||
      /result|checkhomework|history|[\/-]list(?:[\/.]|$)|report|overview|homeworklist|worklist|examlist|score|analysis|\/cover(?:\/|$)|\/(?:review|examreview|viewanswer|checkexam)|\/(?:homework|exam|quiz|work)\/(?:index|record|finish|summary)/i.test(route);
    const homework=/^(?:homework|workanswer|dowork|quiz|exercise|assignment)/i.test(subtask||'')||smartWork||/homework|\/work(?:\/|$)|\/workanswer|\/doWork|assignment|studentwork|\/exercise|\/quiz|\/answer(?:\/|$)/i.test(route)||/^(work|homework)[.-]/i.test(h);
    const exam=/^(?:exam|testpaper|doexam)/i.test(subtask||'')||/\/(?:stuExamWeb|exam|doexam|testpaper|paper|test\/|reVersionTestStart)|\/examQ\//i.test(route)||
      /^(?:examloop|studentexambaseh5|changjiang-exam|exam|examination)[.-]/i.test(h);
    const explicitWork=smartWork||/homework|\/doWork|assignment|studentwork/i.test(route);
    const task=excluded?'':explicitWork?'work':exam?'exam':homework?'work':'';
    return {supported:!!platform&&u.protocol==='https:',platform,smart,learn:!!lesson,pointId:lesson?.[2]||'',assignment:!!task,task,excluded,course,blocked:blocked||!!task||excluded,site:smart?'智慧树 · 新形态课程':names[platform]||'其他页面'};
  }
  const taskDefaults=Object.freeze({batch:5,apiSlot:'api',autoAnswer:true,examAuto:false,qaAuto:false,
    advanceQuestion:false,workFill:false,examFill:false,workText:false,examText:false,qaBatch:0,qaMin:0,qaMax:0,answerGap:0,
    videoQuiz:'pause',workSubmit:false,examSubmit:false,qaPublish:false,submitDelay:8,
    askAuto:false,askPublish:false,askBatch:1,askDaily:1,askInterval:20,
    useVision:false,sourceMode:'ai',reuseChoice:true,apiTimeout:27,retries:0,failSkip:true,randomGap:0});
  const defaults=Object.freeze({minutes:0,speed:1,next:true,resumeClips:true,videoAuto:false,readerAuto:false,readDocs:true,readBooks:true,readLinks:false,notifyVerify:true,pageSeconds:20,chapterNext:false,muted:false,finish:'close',...taskDefaults,skipDone:true});
  const taskNames={work:'作业答题',exam:'考试答题',qa:'课程问答',quiz:'随堂弹题'};
  function policy(c,kind){
    const qa=kind==='qa',exam=kind==='exam',quiz=kind==='quiz';
    return {name:taskNames[kind]||'逐题解答',auto:quiz?c.videoQuiz==='auto':qa?c.qaAuto:exam?c.examAuto:kind==='work'&&c.autoAnswer,
      submit:quiz?c.videoQuiz==='auto':qa?c.qaPublish:exam?c.examSubmit:kind==='work'&&c.workSubmit,
      fill:quiz||!qa&&(exam?c.examFill:kind==='work'&&c.workFill),limit:qa&&c.qaBatch?c.qaBatch:c.batch,
      textFill:quiz||!qa&&(exam?c.examText:kind==='work'&&c.workText),
      min:qa?c.qaMin:c.answerGap,max:qa?c.qaMax:c.answerGap+c.randomGap};
  }
  function validate(raw={}){
    const minutes=Number(raw.minutes),speed=Number(raw.speed);
    if(!Number.isInteger(minutes)||minutes<0||minutes>480) throw Error('时长需为 0 至 480 分钟的整数');
    if(![0.75,1,1.25,1.5,1.75,2].includes(speed)) throw Error('不支持的播放速度');
    const batch=Number(raw.batch??5);
    if(!Number.isInteger(batch)||batch<1||batch>50)throw Error('每批题数需为 1 至 50 的整数');
    const apiSlot=['api','api.cx','api.ykt','api.zhs','api.mooc','api.icve'].includes(raw.apiSlot)?raw.apiSlot:'api';
    const extra={};
    for(const [field,max] of Object.entries({qaBatch:50,qaMin:120,qaMax:120,answerGap:60})){
      const value=Number(raw[field]??0);
      if(!Number.isInteger(value)||value<0||value>max)throw Error('请核对题数和间隔的取值');
      extra[field]=value;
    }
    if(extra.qaMin>extra.qaMax)throw Error('问答间隔下限不能超过上限');
    for(const [key,min,max] of [['askBatch',1,5],['askDaily',1,20],['askInterval',0,600],['submitDelay',3,60],['pageSeconds',3,600],['apiTimeout',5,120],['retries',0,2],['randomGap',0,30]]){
      const num=Number(raw[key]??defaults[key]);
      if(!Number.isInteger(num)||num<min||num>max)throw Error('请检查时间或重试次数');
      extra[key]=num;
    }
    for(const [key,value] of Object.entries(defaults))if(typeof value==='boolean')extra[key]=typeof raw[key]==='boolean'?raw[key]:value;
    extra.videoQuiz=['auto','confirm','pause'].includes(raw.videoQuiz)?raw.videoQuiz:'pause';
    extra.sourceMode=['bankFirst','bankOnly','aiFirst'].includes(raw.sourceMode)?raw.sourceMode:'ai';
    return {minutes,speed,next:raw.next===true,muted:raw.muted===true,finish:raw.finish==='close'?'close':'pause',batch,apiSlot,autoAnswer:raw.autoAnswer!==false,skipDone:raw.skipDone!==false,
      videoAuto:raw.videoAuto===true,workText:raw.workText===true,examText:raw.examText===true,
      examAuto:raw.examAuto===true,qaAuto:raw.qaAuto===true,workFill:raw.workFill===true,examFill:raw.examFill===true,...extra};
  }
  function clock(ms){
    const s=Math.max(0,Math.ceil(ms/1000));
    return [Math.floor(s/60),s%60].map(n=>String(n).padStart(2,'0')).join(':');
  }
  const questionKey=s=>s.normalize('NFKC').trim().replace(/[?。!]+$/gu,'').replace(/\s+/g,'');
  function exportLog(rows){
    if(!rows?.length)throw Error('没有可导出的日志');
    const lines=rows.map(r=>[new Date(r.at).toLocaleString('zh-CN',{hour12:false}),names[r.platform],'标签 '+r.tab,r.kind,r.detail].join('  '));
    const url=URL.createObjectURL(new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/plain;charset=utf-8'}));
    const a=globalThis.document.createElement('a');a.href=url;a.download='AI六边形-运行日志-'+day()+'.txt';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),15000);
  }
  globalThis.KF={identify,day,defaults,validate,clock,names,questionKey,taskDefaults,policy,exportLog};
})();
