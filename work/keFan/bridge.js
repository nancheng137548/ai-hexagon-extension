/* Limit nested-player commands to registered course documents in this tab. */
async function bridge(m,s){
  const id=s.tab.id,key='frames.'+id,platform=KF.identify(s.url).platform;
  if(s.frameId!==0){
    if(m.op==='hello')return queued(async()=>{
      const docs=(await read(ses,key)||[]).filter(x=>x.frame!==s.frameId);
      docs.push({frame:s.frameId,doc:s.documentId,platform});
      await write(ses,key,docs.slice(-48));return true;
    });
    if(m.op==='meter'){
      return page(id,null,{cmd:'remotePulse',doc:s.documentId,token:m.token,
        verification:!!m.verification,quiz:!!m.quiz,canResume:!!m.canResume,delta:Math.min(Number(m.delta)||0,60000),playing:!!m.playing,ended:!!m.ended,exit:!!m.exit}).catch(()=>false);
    }
    return false;
  }
  const docs=(await read(ses,key)||[]).filter(x=>x.platform===platform);
  const send=(d,op,args={})=>page(id,d.doc,{frameOp:op,...args}).catch(()=>null);
  if(m.op==='draft'||m.op==='playbackBlocked'){
    const states=await Promise.all(docs.map(d=>send(d,m.op)));
    return states.some(x=>x===true);
  }
  if(m.op==='restriction'){
    const warnings=await Promise.all(docs.map(d=>send(d,'restriction')));
    return warnings.find(x=>typeof x==='string'&&x)||'';
  }
  if(m.op==='task'){
    const kinds=(await Promise.all(docs.map(d=>send(d,'task')))).filter(Boolean);
    return kinds.length===1?kinds[0]:'';
  }
  if(m.op==='readers'){
    const info=await Promise.all(docs.map(async d=>{
      const reader=await send(d,'reader');return reader?{...reader,doc:d.doc}:null;
    }));
    return info.filter(Boolean);
  }
  if(m.op==='discover'){
    const arr=await Promise.all(docs.map(async d=>{
      const info=await send(d,'look');
      return info?.area>0?{doc:d.doc,area:info.area}:null;
    }));
    return arr.filter(Boolean).sort((a,b)=>b.area-a.area);
  }
  if(m.op==='read'){
    const batches=await Promise.all(docs.map(async d=>{
      const questions=await send(d,'read',{auto:!!m.auto});
      return Array.isArray(questions)?questions.map(q=>({...q,frame:d.doc})):[];
    }));
    return batches.flat().slice(0,50);
  }
  const d=docs.find(x=>x.doc===m.doc);
  if(!d)return null;
  if(['fill','media','quiz','review','advance','commit','stillCurrent'].includes(m.op))return send(d,m.op,{item:m.item});
  if(m.op==='readerStep')return send(d,'readerStep',{reader:m.reader});
  if(m.op==='play'){
    const run=await read(ses,rk(id));
    if(!run||m.token!==run.token||run.doc!==s.documentId)return false;
    return send(d,'play',{token:m.token,config:run.config});
  }
  if(['stop','check','sample','resume','hold'].includes(m.op))return send(d,m.op,{token:m.token});
  return false;
}
