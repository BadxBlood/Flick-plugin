'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const frag=n=>fs.readFileSync(path.join(__dirname,'../src/parts/'+n+'.jsfrag'),'utf8');
const box={URL,Date,JSON,console,location:{protocol:'https:'},navigator:{},Lampa:{Storage:{get:()=> 'true'},Platform:{is:()=>false,version:()=> '3.5.5'}},PLUGIN_VERSION:'0.3.1',DEFAULT_SERVERS:['https://z01.online','https://rc.bwa.ad'],plainServer:()=>false};
vm.createContext(box);vm.runInContext(frag('metadata-enrichment')+frag('diagnostics'),box);
const M=box.FlickMetadata, card=M.card({source:'tmdb',id:135397,imdb_id:'tt0369610'});
assert.equal(card.tmdb,'135397');assert.equal(M.card({source:'kinopoisk',id:'KP_594554'}).kp,'594554');assert.equal(M.card({source:'local',id:135397}).tmdb,'');
assert.equal(M.merge(card,{imdb_id:'tt0062759',kinopoisk_id:'46225'}),null);
assert.equal(M.merge(card,{kinopoisk_id:'594554'}),null);
const enriched=M.merge(card,{imdb_id:'tt0369610',kinopoisk_id:'594554',tmdb_id:'135397'});
assert.equal(enriched.kp,'594554');M.remember(card,enriched,1000);assert.equal(M.recall(card,2000).kp,'594554');assert.equal(M.recall(card,1801001),null);
const mk=(q,kp,film='135397')=>({item:{value:'http://www.wikidata.org/entity/'+q},imdb:{value:'tt0369610'},kp:{value:kp},film:{value:film}});
assert.equal(M.wikidata(card,{results:{bindings:[mk('Q3512046','594554')]}}).kinopoisk_id,'594554');
assert.equal(M.wikidata(card,{results:{bindings:[mk('Q3512046','594554'),mk('Q999','111')]}}),null);
assert.equal(M.wikidata(card,{results:{bindings:[mk('Q3512046','594554','111')]}}),null);
assert.ok(M.wikidataUrl(card).startsWith('https://query.wikidata.org/sparql?'));
console.log('METADATA namespace, exact anchor, conflict, ambiguity, positive TTL PASS');
// Real fragment callback lifecycle, controlled clock and no network.
function lifecycle(destroyLate){
 let callback,timer,events=[];const b={...box,object:{movie:{id:135397,source:'tmdb',title:'Jurassic World'}},meta:M.card({id:135397,source:'tmdb'}),imdb:'',kp:'',destroyed:false,custom:'x',DEFAULT_SERVERS:['https://z01.online'],WTCH_CHOICES:{},hosts:['https://z01.online'],pending:0,metadataStarted:false,manualIntent:false,pool:{add(){}},discovery:{closed:false,keep(){},release(){}},Lampa:{Api:{sources:{tmdb:{external_imdb_id:(obj,cb)=>callback=cb}}}},setTimeout:fn=>(timer=fn,1),clearTimeout:()=>{},begin:()=>events.push('begin'),discover:()=>events.push('discover:'+b.imdb),resolveMissing:()=>events.push('resolve'),enrich:n=>{b.meta=n;b.imdb=n.imdb;events.push('enrich:'+n.imdb)},pump:()=>events.push('pump')};
 vm.createContext(b);const s=frag('search-execution');vm.runInContext(s.slice(s.indexOf('    function startDiscovery()')),b);
 b.startDiscovery();assert.ok(events.includes('begin'));assert.equal(b.imdb,'');assert.equal(b.pending,1);
 if(destroyLate)b.destroyed=true;
 callback('tt0369610');callback('tt0062759');
 if(destroyLate)assert.equal(b.imdb,'');else{assert.equal(b.imdb,'tt0369610');assert.equal(b.pending,0);assert.equal(events.filter(x=>x.startsWith('enrich')).length,1);}
}
lifecycle(false);lifecycle(true);console.log('METADATA immediate search, late merge, duplicate and destroyed-card callback PASS');
const diag=box.FlickDiagnostics, d=diag.start({title:'SECRET_TITLE'},card,['https://private.example/path?token=SECRET']);
const route={id:'cdnvideohub',url:'https://private.example/SECRET'};
for(let i=0;i<260;i++)d.event('request',{route:d.route(route),provider:route.id,status:'ok',duration:i,url:'https://private.example/SECRET',token:'SECRET'});
d.event('enumeration',{route:d.route(route),provider:route.id,level:1,voiceIds:[d.voice('SECRET_VOICE')],height:1080});
d.event('playback',{route:d.route(route),provider:route.id,level:5,height:720});
d.event('resolution_detail',{primaryMedia:['http_external','http_external','https://private.example/SECRET'],qualityMedia:['type','SECRET']});
let output=diag.exportText(),o=JSON.parse(output);
assert.ok(!/SECRET|private\.example|tt0369610|135397/.test(output));
assert.equal(o.reports[0].events.length,240);assert.equal(o.reports[0].routeSummary[0].level,5);
assert.deepEqual(o.reports[0].events.at(-1).primaryMedia,['http_external']);
assert.deepEqual(o.reports[0].events.at(-1).qualityMedia,['type']);
assert.equal(o.reports[0].routeSummary[0].claimedHeight,1080);assert.equal(o.reports[0].routeSummary[0].confirmedHeight,720);
diag.clear();d.event('request',{status:'ok'});assert.equal(JSON.parse(diag.exportText()).reports.length,0);
box.Lampa.Storage.get=()=>false;assert.equal(diag.start({},card,[]),null);
console.log('DIAGNOSTICS opt-in, bounded reports, sanitized export, claimed vs measured, clear PASS');
