/* 新形态课程的知识点页。读取页面显示的必学数和讲解片段，不使用掌握度作为完成条件。 */
(() => {
  const here=()=>KF.identify(location.href).learn;
  const clean=s=>String(s||'').replace(/[\u200b-\u200f]/g,'').replace(/\s+/g,' ').trim();
  const text=e=>clean(e?.textContent);
  const visible=KFView.visible;
  function texts(rx,root=document.body){
    if(!root)return [];
    const nodes=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),hits=[];
    for(let n=nodes.nextNode();n;n=nodes.nextNode()){
      if(rx.test(clean(n.nodeValue))&&visible(n.parentElement))hits.push(n.parentElement);
    }
    return hits;
  }
  function parents(node,test,levels=7){
    for(let i=0;node&&node!==document.body&&i<levels;i++,node=node.parentElement){
      if(test(node))return node;
    }
  }
  const asTime=s=>s.split(':').reduce((total,v)=>total*60+Number(v),0);
  const spanRE=/(?<!\d:)(?<!\d)((?:\d{1,3}:)?[0-5]?\d:[0-5]\d)\s*(?:-|~|–|—|至|～|－)\s*((?:\d{1,3}:)?[0-5]?\d:[0-5]\d)(?![:\d])/g;
  function range(box){
    if(!visible(box))return null;
    const t=clean(box.innerText||box.textContent).normalize('NFKC');
    if(t.length>220)return null;
    const matches=[...t.matchAll(spanRE)];
    if(matches.length!==1)return null;
    const m=matches[0],from=asTime(m[1]),until=asTime(m[2]);
    if(until<=from||until>86400)return null;
    return {from,until,label:m[1]+' – '+m[2],box};
  }
  function segment(){
    if(!here())return null;
    let result;
    for(const label of texts(/相关知识点讲解片段|知识点讲解片段|相关视频片段/)){
      const box=parents(label,e=>!!range(e),6);
      const value=box&&range(box);
      if(!value)continue;
      if(result&&(result.from!==value.from||result.until!==value.until))return null;
      result=value;
    }
    return result||null;
  }
  function sameSegment(clip){
    const now=range(clip.box)||segment();
    if(!now||now.from!==clip.from||now.until!==clip.until)return false;
    clip.box=now.box;
    return true;
  }
  const req=/必学\s*(\d+)\s*\/\s*(\d+)/;
  const doneSelector='.time_icofinish,.finish-icon,.finished-icon,.isFinish,.is-finished,.watch-done,.icon-yuanquangou,.completed,.is-completed,[data-completed="true"],[title="已完成"],[title="已学完"],[aria-label="已完成"]';
  function done(e){
    if(!e)return false;
    const t=text(e);
    if(/未完成|未学习|未学完|未观看|尚未看完/.test(t))return false;
    // 雨课堂学习空间在目录状态栏用实心圆勾表示完成。
    if(e.matches('.leaf-item')&&KF.identify(location.href).platform==='ykt'&&
      [...e.querySelectorAll('.leaf-item-status .icon-yuanquangou-mianzhuang')].some(visible))return true;
    return e.matches(doneSelector)||[...e.querySelectorAll(doneSelector)].some(visible)||
      /已学完|已看完|已完成|已观看完毕|已学习完毕|播放完成|(?:已看|学习进度|观看进度|已播放|看到)\s*[:：]?\s*100\s*%/.test(t);
  }
  function modules(){
    return texts(/^知识模块$/).map(n=>{
      const el=parents(n,e=>text(e).length>4&&text(e).length<150,6);
      if(!el||el.getBoundingClientRect().left>innerWidth*.53)return null;
      return {root:el, label:text(el).replace(/^知识模块\s*/,''),n};
    }).filter(Boolean);
  }
  function points(){
    if(!here())return [];
    const found=[],seen=new Set(),heads=modules(),v=document.querySelector('video');
    const videoBox=v?.getBoundingClientRect();
    const candidates=texts(/./,document.body);
    const titles=new Set();
    for(const leaf of candidates){
      const b=leaf.getBoundingClientRect();
      if(videoBox?b.left>=videoBox.left-35&&b.left<videoBox.right&&b.top<videoBox.top+15&&b.top>videoBox.top-180:
         leaf.matches('h1,h2,h3,[class*="title" i]'))titles.add(text(leaf).replace(/\s/g,''));
    }
    for(const leaf of candidates.filter(e=>/必学\s*(?:\d+\s*\/\s*\d+|\d*)$/.test(text(e))||/^必学$/.test(clean(e.firstChild?.nodeValue)))){
      const row=parents(leaf,e=>{
        const t=text(e);
        return t.length<210 && req.test(t) && t.replace(req,'').trim() && !/知识模块/.test(t) && t.split('必学').length===2;
      });
      if(!row||seen.has(row))continue;
      const box=row.getBoundingClientRect();
      if(box.left>innerWidth*.58)continue;
      const label=text(row).replace(req,'').trim(),m=text(row).match(req);
      if(!label||!m||!Number(m[2])||Number(m[1])>Number(m[2]))continue;
      seen.add(row);
      const group=heads.filter(h=>h.root.compareDocumentPosition(row)&Node.DOCUMENT_POSITION_FOLLOWING).at(-1);
      const folded=label.replace(/\s/g,'');
      const other=titles.has(folded);
      const selected=!!row.closest('.active,.is-active,.selected,.current,[aria-current=true],[aria-selected=true]');
      found.push({label,title:label,id:(group?.label||'')+'|'+label,row,chip:row,group:group?.label,
        done:+m[1]===+m[2],progress:m[1]+'/'+m[2],current:false,heading:other,selected,
        platformId:row.dataset.knowledgeId||row.closest('[data-knowledge-id]')?.dataset.knowledgeId||row.closest('[id^=knowledgeId-]')?.id.slice('knowledgeId-'.length)});
    }
    const topic=KF.identify(location.href).pointId;
    const matches=found.filter(p=>p.platformId===topic);
    const headings=found.filter(p=>p.heading),active=found.filter(p=>p.selected);
    const candidatesNow=[matches,headings.filter(p=>p.selected),headings,active].find(a=>a.length===1);
    if(candidatesNow)candidatesNow[0].current=true;
    const repeated=new Set(found.filter((p,i)=>found.findIndex(other=>other.id===p.id)!==i).map(p=>p.id));
    for(const p of found)if(repeated.has(p.id)&&p.platformId)p.id+='|'+p.platformId;
    return found;
  }
  const activeResource=row=>!!row.closest('.is-active,.active,.selected,.current,[aria-selected=true],[aria-current=true]');
  function resources(){
    if(!here())return [];
    const section=texts(/^必学资源$/)[0];
    if(!section)return [];
    const rows=[],seen=new Set();
    const end=texts(/^(?:选学资源|拓展资源|推荐资源|相关资源)$/).find(el=>section.compareDocumentPosition(el)&Node.DOCUMENT_POSITION_FOLLOWING);
    for(const n of texts(/^(?:视频|教学视频|课程视频|微视频|视频资源|\d\d?:\d\d:\d\d)$/)){
      if(!(section.compareDocumentPosition(n)&Node.DOCUMENT_POSITION_FOLLOWING)||(end&&end.compareDocumentPosition(n)&Node.DOCUMENT_POSITION_FOLLOWING))continue;
      const row=parents(n,e=>{
        const t=text(e);return t.length>text(n).length+1&&t.length<210&&!/必学资源|知识模块|作业|问答|考试|测试|讨论|讲解片段|掌握度/.test(t)
          &&(e.matches('li,[class*="card" i],[class*="item" i],[role=button]')||e.getBoundingClientRect().width>180);
      });
      if(!row||seen.has(row)||row.querySelector('video'))continue;
      seen.add(row);
      const label=text(row).replace(/(?:学习进度|观看进度|已播放|已看|看到)?\s*[:：]?\s*\d+(?:\.\d+)?\s*%|未完成|已完成|已看完|已学完|学习中|未学习/g,'').trim();
      const id=row.dataset.resourceId||row.dataset.videoId||row.dataset.id||label;
      rows.push({row,label,id,done:done(row),current:activeResource(row)});
    }
    return rows;
  }
  function snapshot(){
    const rows=points(),current=rows.find(x=>x.current),clip=segment(),clips=resources();
    return {rows,current,clip,clips,modules:modules()};
  }
  function homeRows(){
    if(!KF.identify(location.href).smart||here())return [];
    const rows=[];
    for(const card of document.querySelectorAll('[id^="knowledgeId-"]')){
      if(!visible(card))continue;
      const t=text(card),m=t.match(/学习进度\s*[:：]?\s*([0-9]+(?:\.[0-9]+)?)\s*%/);
      const label=clean((card.innerText||'').split(/\n/).find(line=>line.trim()&&!/掌握度|学习进度|^\d+%$/.test(line))|| t.split(/掌握度|学习进度/)[0]);
      if(!label||label.length>180)continue;
      const chip=[...card.querySelectorAll('span,p,b,div,a')].find(x=>visible(x)&&text(x)===label)||card;
      rows.push({label,title:label,row:card,chip,done:m?Number(m[1])>=100:done(card),progress:m?m[1]+'%':'待核实',id:card.id});
    }
    return rows;
  }
  function entry(skip=true){
    if(!KF.identify(location.href).smart||here())return null;
    const known=homeRows();
    if(known.length){
      const target=known.find(x=>!skip||!x.done);
      return target?{el:target.chip,label:target.label}:null;
    }
    if(/\/courseVideoShare\//i.test(location.pathname)){
      const go=texts(/^知识学习$/)[0];
      return go?{el:go,label:'知识学习'}:null;
    }
    const anchors=[...document.querySelectorAll('a[href*="/learnPage/"]')].filter(visible);
    const direct=texts(/^(?:继续学习|开始学习|进入学习|去学习|前往学习)$/).filter(e=>!e.closest('[role=dialog]'));
    if(direct.length===1)return {el:direct[0],label:text(direct[0])};
    if(anchors.length===1)return {el:anchors[0],label:'知识点学习'};
    const tab=texts(/^个性化学习路径$/)[0]||texts(/^知识学习$/)[0];
    return tab?{el:tab,label:text(tab)}:null;
  }
  globalThis.KFLearn={here,homeRows,points,segment,sameSegment,resources,snapshot,done,entry,visible,activeResource};
})();
