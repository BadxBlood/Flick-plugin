/*
 * Stage 1: isolated offline diagnostic. Does not edit or load plugin.js in Lampa.
 * The only HTTP server binds loopback and serves fixed synthetic metadata/video.
 * Run: node tests/feasibility.cjs (Node 24, FFmpeg/ffprobe; Acorn optional).
 */
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const http = require('node:http');
const assert = require('node:assert/strict');
const {spawn, execFileSync} = require('node:child_process');
const {performance} = require('node:perf_hooks');
const code = fs.readFileSync(path.join(__dirname, '../plugin.js'), 'utf8');
const tail = '  if (!window.flick_plugin) startPlugin();';
assert.equal(code.split(tail).length, 2);
const exported = code.replace(tail, '  globalThis.audit = {catalog, apiUrl, readItems, getBestQuality, request, Scope};');
let rows = [];
function node(data, text, attrs = {}) {
  return {textContent:text, getAttribute:k=>k==='data-json'?JSON.stringify(data):attrs[k]||null,
    classList:{contains:()=>false}};
}
// Deliberately a DOM contract stub, NOT an HTML parser.
function context(overrides={}) {
  const box = {URL, Promise, setTimeout, clearTimeout, location:{protocol:'https:'},
    Lampa:{Platform:{is:()=>false}},
    document:{createElement:()=>({content:{querySelectorAll:s=>s==='.videos__item'?rows:[]}})},
    ...overrides};
  vm.createContext(box);
  vm.runInContext(exported, box);
  return box.audit;
}
const results = [];
function check(name, fn) {
  try { const detail=fn(); results.push({name,status:'VERIFIED',detail}); }
  catch(e) {results.push({name,status:'FAILED',detail:String(e.message)});}
}
function acornParser() {
  try { return require('acorn'); } catch {}
  // Node's bundled Acorn is used only for the diagnostic, not shipped in Flick.
  const source = process.binding('natives')['internal/deps/acorn/acorn/dist/acorn'];
  if (!source) throw Error('Acorn missing; install acorn@8 for this diagnostic');
  const box = {module:{exports:{}}}; box.exports=box.module.exports;
  vm.runInNewContext(source,box);
  return box.module.exports;
}
async function asyncCheck(name,fn) {
  try {results.push({name,status:'VERIFIED',detail:await fn()});}
  catch(e){results.push({name,status:'FAILED',detail:String(e.message)});}
}
function cmd(program,args) {
  return new Promise(resolve=>{
    const child=spawn(program,args,{stdio:['ignore','pipe','pipe']});
    let stdout='',stderr='';
    child.stdout.on('data',d=>stdout+=d);
    child.stderr.on('data',d=>stderr+=d);
    child.on('error',e=>resolve({code:-1,stdout,stderr:e.message}));
    child.on('close',code=>resolve({code,stdout,stderr}));
  });
}
async function main(){
  check('ES5 grammar (unmodified plugin.js)',()=>{
    const parser=acornParser();parser.parse(code,{ecmaVersion:5});return {acorn:parser.version};
  });
  const a=context();
  const host='https://fixture.invalid';
  const pool=a.catalog();
  check('manual catalogue versus per-title promotion and deduplication',()=>{
    pool.add(host,[{name:'Provider A',url:'/lite/a'}],true);
    assert.equal(pool.routes.length,1);assert.equal(pool.routes[0].manual,true);
    pool.add(host,[{name:'Provider A',url:'/lite/a'}],false);
    assert.equal(pool.routes.length,1);assert.equal(pool.routes[0].manual,false);
    return 'manual flag cleared only on matching URL';
  });
  check('route origin validation',()=>{
    assert.equal(a.apiUrl('https://outside.invalid/x',host),'');
    assert.equal(a.apiUrl('/a',host),host+'/a');return 'same origin accepted; external rejected';
  });
  check('rank quality labels',()=>{
    assert.equal(a.getBestQuality({'720p':'a','4K':'b','1080p':'c'}),'4K');
    return 'label ordering only; codec and video resolution not checked';
  });
  const route={server:host};
  check('item parsing: synthetic element season episode voice quality',()=>{
    rows=[node({method:'play',url:host+'/own.webm',season:2,episode:3,voice_name:'Studio',quality:{'720p':host+'/own.webm'}},'Episode 3')];
    const v=a.readItems('fixture',route,{name:'Fixture Series'}).items[0];
    assert.equal(v.season,2);assert.equal(v.episode,3);assert.equal(v.voice_name,'Studio');
    assert.equal(v.quality['720p'],host+'/own.webm');return 'DOM contract stub only';
  });
  check('counterexample: wrong-title record not rejected by readItems',()=>{
    rows=[node({method:'play',title:'Unrelated film',year:'1999',url:host+'/own.webm'},'Unrelated film')];
    const v=a.readItems('fixture',route,{title:'Expected film',release_date:'2026-01-01'}).items[0];
    assert.equal(v.title,'Unrelated film');assert.equal(v.similar,false);
    return 'confirmed counterexample at parser boundary; not an end-to-end search test';
  });
  check('runtime: missing URL silently rejects valid relative route',()=>{
    assert.equal(context({URL:undefined}).apiUrl('/a',host),'');return 'capability missing';
  });
  check('runtime: missing Promise breaks request',()=>{
    assert.throws(()=>context({Promise:undefined}).request(new a.Scope(),host,100));return 'capability missing';
  });
  check('runtime: missing HTMLTemplateElement.content breaks readItems',()=>{
    assert.throws(()=>context({document:{createElement:()=>({})}}).readItems('fixture',route,{}));return 'capability missing';
  });
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'flick-feasibility-'));
  const video=path.join(temp,'own.webm');
  let server, slowFinished=0;
  try {
    execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=320x180:rate=15','-t','3','-an','-c:v','libvpx',video]);
    const bytes=fs.readFileSync(video);
    const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_name,width,height:format=duration','-of','json',video],{encoding:'utf8'}));
    server=http.createServer((req,res)=>{
      const u=new URL(req.url,'http://127.0.0.1');
      if(u.pathname==='/metadata' && u.searchParams.get('id')==='fixture-1'){
        res.setHeader('content-type','application/json');return res.end(JSON.stringify({id:'fixture-1',title:'Own test',seasons:[{number:2,episodes:[{number:3,voices:['Studio'],quality:'180p'}]}]}));
      }
      if(u.pathname==='/own.webm'){res.setHeader('content-type','video/webm');return res.end(bytes);}
      if(u.pathname==='/slow'){return setTimeout(()=>{slowFinished++;res.end('late');},150);}
      if(u.pathname==='/empty'){return res.end('');}
      res.statusCode=404;res.end('not found');
    });
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
    const base='http://127.0.0.1:'+server.address().port;
    // Actual loopback HTTP, with a stub only for the Lampa.Reguest transport.
    function Request(){
      let active=true;
      this.timeout=()=>{};
      this.native=(url,good,bad)=>{fetch(url).then(r=>r.ok?r.text():Promise.reject(Error('HTTP '+r.status))).then(v=>{if(active)good(v);},e=>{if(active)bad(e);});};
      this.clear=()=>{active=false;};
    }
    const test=context({Lampa:{Reguest:Request,Platform:{is:()=>false}}});
    await asyncCheck('loopback metadata by ID and synthetic TV identity',async()=>{
      const data=JSON.parse(await test.request(new test.Scope(),base+'/metadata?id=fixture-1',1000));
      assert.equal(data.id,'fixture-1');assert.equal(data.seasons[0].episodes[0].number,3);
      assert.equal(data.seasons[0].episodes[0].voices[0],'Studio');return {data,transport:'stubbed Lampa.Reguest'};
    });
    await asyncCheck('error classification: HTTP failure, zero bytes and timeout stay distinct',async()=>{
      const observations=[];
      for(const [suffix,timeout] of [['/missing',1000],['/empty',1000],['/slow',15]]){
        let caught=false;try{await test.request(new test.Scope(),base+suffix,timeout);}catch(e){caught=true;observations.push(e===undefined?'undefined':String(e));}
        assert.equal(caught,true);
      }
      assert.deepEqual(observations,['Error: network_error','Error: invalid_response','Error: timeout']);
      return observations;
    });
    await asyncCheck('scope close rejects callback; underlying request completes',async()=>{
      await new Promise(r=>setTimeout(r,180));
      const before=slowFinished;
      const scope=new test.Scope();const pending=test.request(scope,base+'/slow',1000);
      await new Promise(r=>setTimeout(r,30));scope.close();
      await assert.rejects(pending);await new Promise(r=>setTimeout(r,180));
      assert.equal(slowFinished,before+1);return {closed:scope.closed,underlyingRequestCompleted:true,transport:'stub emulates clear invalidating callbacks'};
    });
    await asyncCheck('actual local video decode and reserve on 404 (FFmpeg, not Lampa)',async()=>{
      const times=[];let decodedFrames=0;
      for(let i=0;i<5;i++){
        const start=performance.now();
        const fail=await cmd('ffmpeg',['-v','error','-i',base+'/missing.webm','-f','null','-']);
        assert.notEqual(fail.code,0);assert.match(fail.stderr,/404/);
        const ok=await cmd('ffmpeg',['-v','error','-progress','pipe:1','-i',base+'/own.webm','-f','null','-']);
        assert.equal(ok.code,0,ok.stderr);
        const frames=[...ok.stdout.matchAll(/^frame=(\d+)$/gm)].map(x=>Number(x[1]));
        assert.equal(frames.at(-1),45);decodedFrames+=frames.at(-1);
        times.push(Math.round(performance.now()-start));
      }
      return {iterations:5,decodedFrames,sequenceMs:times,probe:info,scope:'FFmpeg loopback only'};
    });
  } finally {if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}fs.rmSync(temp,{recursive:true,force:true});}
  console.log(JSON.stringify({node:process.version,results},null,2));
  if(results.some(r=>r.status==='FAILED'))process.exitCode=1;
}
main().catch(e=>{console.error(e);process.exitCode=1;});
