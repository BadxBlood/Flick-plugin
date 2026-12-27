'use strict';
// Exercise the production scheduler with fake time, discovery, transport and DOM.
// No network or browser; requests here mean one enumeration task, not HTTP packets.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),frag=n=>fs.readFileSync(path.join(root,'src/parts/'+n+'.jsfrag'),'utf8');
const policy=frag('search-policy'),models=frag('domain-contracts');
function simulate(source, specs, options={}){
  const legacy=!source.includes('function applicable(');
  const routes=specs.map((s,i)=>({id:s.id||String.fromCharCode(97+i),url:'https://'+i+'.test/list',server:'https://'+i+'.test',manual:!!s.manual,advertised:!!s.advertised}));
  let time=0, seq=0, tasks=[], calls=[], displayed=[], summary=null, ended, peak=0, outcomes=[];
  const setTimeout=(fn,ms)=>{const t={fn,at:time+ms,id:seq++};tasks.push(t);return t.id};
  const clearTimeout=id=>{tasks=tasks.filter(t=>t.id!==id)};
  const box={Date:{now:()=>time},setTimeout,clearTimeout,console, pool:{routes},searchSummary:null, destroyed:false, pending:0,
    discoveryIncomplete:false, resolving:false, wtchPending:false, WTCH_CHOICES:{}, tried:Object.create(null),statusByRoute:Object.create(null),
    current:null,previousList:false,menuFrame:null,object:{movie:{}},Lampa:{Storage:{get:()=>''}},tr:k=>k,
    filter:{render:()=>({find:()=>({attr:(key,value)=>{if(key==='data-flick-search')summary=JSON.parse(value);return {attr(){}}}})})},
    updateSources:()=>{},self:{getChoice:()=>({}),requestParams:u=>u},
    Scope:function(){this.closed=false;this.close=()=>{this.closed=true}},
    getBestQuality:q=>Object.keys(q||{})[0]||'',
    commitProbe:job=>{box.current=job.route;box.previousList=true;displayed.push({id:job.route.id,height:Number(Object.keys(job.videos[0].quality)[0]?.replace('p','')||0),time})},
    finishProbe:reason=>{if(legacy&&box.search.low){box.accept(box.search,box.search.low);return}box.stopSearch(null,reason||'exhausted');ended=time},
    adapter:{enumeration:job=>({then(ok,fail){
      const i=routes.indexOf(job.route),s=specs[i];calls.push({id:job.route.id,time});peak=Math.max(peak,box.search.jobs.length);
      setTimeout(()=>{
        if(s.error){outcomes.push(s.error);fail({status:s.error});return}
        job.videos=[{url:'https://media.test/'+i,quality:s.height?{[s.height+'p']:'https://media.test/'+i}:{},identityEvidence:0}];
        outcomes.push('available');ok(job);
      },s.delay);
    }})}
  };
  vm.createContext(box);
  // Only UI commit/exhausted are replaced: the actual launch, accept, stopSearch and pump are loaded byte-for-byte.
  const part=source.slice(source.indexOf('    function stopSearch('),source.indexOf('    function exhausted('));
  const applicable=legacy?'':source.slice(source.indexOf('    function applicable('),source.indexOf('    function stopSearch('));
  const launch=source.slice(source.indexOf('    function attemptKey(')>=0?source.indexOf('    function attemptKey('):source.indexOf('    function launch('),source.indexOf('    function begin('));
  vm.runInContext(models+policy+applicable+part+launch+'\nfunction commit(j){commitProbe(j)} function exhausted(r){finishProbe(r)}',box);
  box.search={wanted:{},jobs:[],only:undefined,prefer:'',results:Object.create(null),candidates:Object.create(null),rejected:0,started:0,history:''};
  box.search.timer=setTimeout(()=>box.exhausted('budget'),options.budget||24000);
  box.pump();
  if(options.cancelAt!=null)setTimeout(()=>{box.stopSearch(null,'cancelled');ended=time},options.cancelAt);
  while(tasks.length){tasks.sort((a,b)=>a.at-b.at||a.id-b.id);const t=tasks.shift();time=t.at;t.fn();if(!box.search&&ended===undefined)ended=time;}
  return {calls,displayed,summary,peak,ended,outcomes};
}
const source=frag('search-execution');
const race=[{height:720,delay:30},{height:1080,delay:500},{height:2160,delay:750}];
const result=simulate(source,race);
assert.deepEqual(result.displayed.map(x=>x.height),[720,1080,2160]);
assert.equal(result.calls.length,3);assert.equal(result.calls[2].time,30);assert.equal(result.summary.unique,3);
assert.equal(result.summary.state,'complete');assert.equal(result.peak,2);assert.equal(result.ended,780);
const errors=simulate(source,[{error:'timeout',delay:10},{height:720,delay:50},{error:'invalid_response',delay:30}]);
assert.equal(errors.summary.state,'partial');assert.equal(errors.summary.statuses.timeout,1);assert.equal(errors.summary.statuses.invalid_response,1);
assert.equal(errors.summary.statuses.not_found,undefined);
const dirs=simulate(source,[{height:1080,delay:30,manual:true,advertised:true},{height:2160,delay:30,manual:true}]);
assert.equal(dirs.calls.length,1);assert.equal(dirs.summary.routes,1);
const stopped=simulate(source,race,{budget:100});assert.equal(stopped.summary.state,'partial');assert.equal(stopped.summary.statuses.cancelled,2);assert.equal(stopped.displayed.length,1);
const cancelled=simulate(source,race,{cancelAt:15});assert.equal(cancelled.displayed.length,0);assert.equal(cancelled.summary.state,'partial');
const perm1=simulate(source,[{height:1080,delay:50},{height:1080,delay:10}]);
const perm2=simulate(source,[{height:1080,delay:10},{height:1080,delay:50}]);assert.equal(perm1.summary.selected.provider,perm2.summary.selected.provider);
console.log('SCHEDULER 6 deterministic scenarios PASS');
console.log('STAGE5_RACE',JSON.stringify(result));
if(process.env.BASELINE_FRAGMENT)console.log('STAGE4_RACE',JSON.stringify(simulate(fs.readFileSync(process.env.BASELINE_FRAGMENT,'utf8'),race)));
const workload=Array.from({length:20},(_,i)=>({height:i===19?2160:720,delay:i%5===0?5500:3000}));
for(const parallel of [2,3,4]){
 const caseSource=source.replace('run.jobs.length < 2','run.jobs.length < '+parallel);
 const d=simulate(caseSource,workload);
 console.log('SCHEDULER_BUDGET_SIM',JSON.stringify({parallel,budget:24000,first:d.summary.firstMs,elapsed:d.summary.elapsedMs,checked:d.summary.checked,unprocessed:d.summary.routes-d.summary.checked,calls:d.calls.length,unique:d.summary.unique,peak:d.peak,selected:d.summary.selected}));
}
