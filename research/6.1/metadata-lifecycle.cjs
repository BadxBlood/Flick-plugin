// Isolated production startDiscovery and SearchPolicy, controlled clock and metadata.
// A regression investigation, NOT an external source trial.
const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert');
const root=path.resolve(__dirname,'../..');
const read=f=>fs.readFileSync(path.join(root,'src/parts',f+'.jsfrag'),'utf8');
const src=read('search-execution');
const start=src.slice(src.indexOf('    function startDiscovery()'),src.length);
function run(late) {
 let callback,timer,events=[];
 const c={object:{movie:{id:135397,source:'tmdb',title:'Jurassic World'}},imdb:'',destroyed:false,custom:'',DEFAULT_SERVERS:['https://example.invalid'],WTCH_CHOICES:{},resolving:false,hosts:['https://example.invalid'],
 pool:{add:()=>{}},adapter:{discovery:()=>events.push(c.imdb||null)},begin:()=>{},manualIntent:false,
 Lampa:{Api:{sources:{tmdb:{external_imdb_id:(obj,cb)=>callback=cb}}}},setTimeout:fn=>(timer=fn,1),clearTimeout:()=>{},discovery:{keep:()=>{},release:()=>{}}};
 vm.createContext(c);vm.runInContext(start,c);c.startDiscovery();
 if(late){timer();callback('tt0369610');}else callback('tt0369610');
 return {late,events,finalImdb:c.imdb||null};
}
const onTime=run(false),late=run(true);assert.deepStrictEqual(onTime.events,['tt0369610']);assert.deepStrictEqual(late.events,[null]);assert.strictEqual(late.finalImdb,null);
const ctx={};vm.createContext(ctx);vm.runInContext(read('search-policy'),ctx);
const card={imdb:'tt0369610',kp:'594554',tmdb:'135397',kind:'movie',year:'2015',titles:['jurassic world']};
const wrongYearSameId=ctx.SearchPolicy.evidence(card,{imdb:'tt0369610',year:'2014'});
const localizedAlias=ctx.SearchPolicy.evidence(card,{title:'different localization',year:'2015'});
const results={onTime,late,wrongYearSameId,localizedAlias,scope:'controlled production code; not network or proof of true false negatives'};
assert.strictEqual(wrongYearSameId,-1);assert.strictEqual(localizedAlias,-1);
fs.writeFileSync(path.join(__dirname,'metadata-lifecycle-results.json'),JSON.stringify(results,null,2)+'\n');console.log(results);
