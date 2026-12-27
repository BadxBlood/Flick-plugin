// Execute the actual isolated production catalog, never network or a third-party plugin.
const fs=require('fs'),vm=require('vm'),path=require('path');
const root=path.resolve(__dirname,'../..');
const read=f=>fs.readFileSync(path.join(root,'src/parts',f+'.jsfrag'),'utf8');
const ctx={URL,DEFAULT_SERVERS:['https://z01.online','https://rc.bwa.ad'],WTCH:'http://wtch.ch',ZHTTP:'http://z01.online',location:{protocol:'https:'},Lampa:{Platform:{is:()=>false}}};
vm.createContext(ctx);
vm.runInContext(read('domain-contracts')+'\n'+read('adapter-catalog'),ctx);
const raw=JSON.parse(fs.readFileSync(path.join(__dirname,'directory-results.json')));
const results=raw.results.filter(r=>r.status==='VERIFIED').map(r=>{
 const c=ctx.catalog();
 const eligible=r.routes.filter(x=>x.path).map(x=>({...x,url:x.path}));
 c.add(r.server,eligible,true,true);
 const names=c.routes.map(x=>x.id).sort();
 return {case:r.case,server:r.server,raw:r.rows,pathRejected:r.rows-eligible.length,accepted:c.routes.length,auto:c.routes.filter(x=>!x.manual||x.advertised).length,groupCount:Object.keys(c.groups).length,groups:names,excluded:r.routes.filter(x=>!x.path).map(x=>x.name),ms:r.ms};
});
const sample=ctx.catalog(), base='https://example.invalid';
sample.add(base,[{name:'VideoHUB',url:'/lite/a'},{name:'HDVB',url:'/lite/a'},{name:'VideoHUB',url:'/lite/b'}],true,true);
const collisions={input:3,retained:sample.routes.length,groups:Object.keys(sample.groups),synthetic:true};
fs.writeFileSync(path.join(__dirname,'catalog-results.json'),JSON.stringify({results,collisions},null,2)+'\n');
console.log(JSON.stringify({results,collisions},null,2));
