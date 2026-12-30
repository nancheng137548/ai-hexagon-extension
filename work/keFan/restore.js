/* 只在扩展设置页解析主动选择的 ScriptCat 备份。既不解压到磁盘，也不执行脚本。 */
(() => {
  const decoder=new TextDecoder('utf-8',{fatal:true});
  const limit=8*1024*1024;
  const wrong=()=>Error('找不到唯一的六边形配置，请检查备份或选择对应的 .storage.json');
  async function storage(file){
    if(!file||file.size>64*1024*1024)throw Error('请选择 64 MB 以内的 ScriptCat 备份');
    if(/\.json$/i.test(file.name)&&file.size<=limit)return file.text();
    const buf=await file.arrayBuffer(),view=new DataView(buf);
    const u16=p=>view.getUint16(p,true),u32=p=>view.getUint32(p,true);
    let e=buf.byteLength-22;
    for(;e>=Math.max(0,buf.byteLength-65557);e--){
      if(u32(e)===0x06054b50&&e+22+u16(e+20)===buf.byteLength)break;
    }
    if(e<0||u32(e)!==0x06054b50||u16(e+4)||u16(e+6)||u16(e+10)>4096)throw wrong();
    const entries=new Map();
    let cursor=u32(e+16);
    for(let i=0;i<u16(e+10);i++){
      if(u32(cursor)!==0x02014b50)throw wrong();
      const start=cursor+46,stop=start+u16(cursor+28);
      const name=decoder.decode(buf.slice(start,stop));
      if(entries.has(name))throw wrong();
      entries.set(name,cursor);
      cursor=stop+u16(cursor+30)+u16(cursor+32);
      if(cursor>e)throw wrong();
    }
    let remaining=24*1024*1024;
    async function read(name){
      const pos=entries.get(name),off=u32(pos+42),len=u32(pos+20),size=u32(pos+24),mode=u16(pos+10);
      if(u32(off)!==0x04034b50||(u16(pos+8)&1)||size>limit||size>remaining||![0,8].includes(mode))throw wrong();
      remaining-=size;
      const start=off+30+u16(off+26)+u16(off+28);
      if(start+len>e)throw wrong();
      let input=file.slice(start,start+len).stream();
      if(mode===8)input=input.pipeThrough(new DecompressionStream('deflate-raw'));
      let n=0;
      const bytes=new Uint8Array(size),reader=input.getReader();
      for(;;){
        const {done,value}=await reader.read();
        if(done)break;
        if(n+value.length>size){await reader.cancel();throw wrong();}
        bytes.set(value,n);n+=value.length;
      }
      if(n!==size)throw wrong();
      let crc=-1;
      for(const byte of bytes){
        crc^=byte;
        for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
      }
      if((~crc>>>0)!==u32(pos+16))throw wrong();
      return decoder.decode(bytes);
    }
    let found='';
    for(const name of entries.keys()){
      if(!name.endsWith('.storage.json'))continue;
      const script=name.slice(0,-13)+'.user.js';
      if(!entries.has(script))continue;
      const head=(await read(script)).slice(0,16384);
      if(!/^\/\/\s*@name\s+AI六边形/m.test(head)||!/^\/\/\s*@namespace\s+https:\/\/scriptcat\.org\/zh-CN\/script-show-page\/4748\s*$/m.test(head))continue;
      if(found)throw wrong();
      found=name;
    }
    if(!found)throw wrong();
    return read(found);
  }
  async function fromFile(file){
    let d;
    try{d=JSON.parse(await storage(file)).data;}
    catch{throw wrong();}
    const names=['ai_api_url','ai_model','ai_api_key'];
    if(!d||names.some(k=>typeof d[k]!=='string'))throw wrong();
    // ScriptCat 的字符串标记为 s。以地址判别编码，绝不删掉原密钥的首字母。
    const marked=d.ai_api_url.startsWith('shttps://');
    if(marked&&names.some(k=>!d[k].startsWith('s')))throw wrong();
    const [url,model,key]=names.map(k=>d[k].slice(marked?1:0).trim());
    if(!url.startsWith('https://')||!model||!key||model.length>150||key.length>8192||/[\r\n]/.test(key))throw wrong();
    return {url,model,key};
  }
  globalThis.KFRestore={fromFile};
})();
