'use strict';
const fs=require('fs'),path=require('path'),{Linter}=require('eslint'),g=require('globals'),linter=new Linter();
const root=process.argv[2]||'keFan',read=f=>fs.readFileSync(path.join(root,f),'utf8');
const manifest=JSON.parse(read('manifest.json'));
const env=[['background', ['service.js',...Array.from(read('service.js').matchAll(/importScripts\(([^)]*)\)/g)).flatMap(x=>x[1].split(',').map(f=>f.trim().slice(1,-1)))]],
...manifest.content_scripts.map((item,i)=>['page'+i,item.js]),
...['popup','options'].map(name=>[name,Array.from(read(name+'.html').matchAll(/<script src="([^"]+)"/g),m=>m[1])])];
const rules=Object.fromEntries('no-undef no-const-assign no-class-assign no-func-assign no-dupe-keys no-dupe-args no-redeclare no-dupe-else-if no-duplicate-case no-self-compare no-self-assign no-unreachable no-cond-assign no-constant-condition no-constant-binary-expression no-unsafe-finally no-unsafe-optional-chaining no-async-promise-executor no-fallthrough no-setter-return no-sparse-arrays valid-typeof use-isnan no-misleading-character-class no-unexpected-multiline no-new-symbol no-obj-calls no-compare-neg-zero array-callback-return'.split(' ').map(name=>[name,2]));
let total=0;
for(const [name,files] of env){
  const boundaries=[];let code='';
  for(const file of files){boundaries.unshift([file,code.split('\n').length]);code+=read(file)+'\n';}
  const shared=Object.fromEntries(Array.from(code.matchAll(/globalThis\.(KF\w*)\s*=/g),m=>[m[1],'readonly']));
  const messages=linter.verify(code,{languageOptions:{sourceType:'script',ecmaVersion:'latest',globals:{...(name==='background'?g.serviceworker:g.browser),chrome:'readonly',...shared}},rules});
  total+=messages.length;
  for(const r of messages){
    const [file,line]=boundaries.find(([f,n])=>r.line>=n);
    console.log(name,file,r.line-line+1,r.ruleId,r.message);
  }
}
console.log('Checked',env.length,'script groups,',total,'issues');
if(total)process.exitCode=1;
