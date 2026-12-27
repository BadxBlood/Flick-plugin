'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),frag=n=>fs.readFileSync(path.join(root,'src/parts/'+n+'.jsfrag'),'utf8');
const P=vm.runInNewContext(frag('search-policy')+'\nSearchPolicy');
const card=P.content({id:42,source:'tmdb',title:'Film',original_title:'Original',release_date:'2020-06-01'},'tt42','77');
let count=0;
const test=(name,fn)=>{fn();console.log('PASS',name);count++};
test('namespace identity and explicit contradiction',()=>{
  assert.equal(P.evidence(card,{imdb:'tt42'}),2);
  assert.equal(P.evidence(card,{imdb:'tt42',kp:'88'}),-1);
  assert.equal(P.evidence(card,{title:'Film',year:'1999'}),-1);
  assert.equal(P.evidence(card,{title:'Film'}),0);
  assert.equal(P.evidence(card,{title:'Original',year:'2020'}),1);
  assert.equal(P.evidence(card,{kind:'series'}),-1);
});
const job=(id,server=id)=>({route:{id,url:'https://'+server+'.test/list',server},voiceName:''});
const video=(height,extra={})=>({url:'https://media.test/'+height,quality:height?{[height+'p']:'https://media.test/'+height}:{},identityEvidence:0,...extra});
const c=(h,id,extra={},wanted={},history='',serial=false)=>P.candidate(video(h,extra),job(id),wanted,history,serial);
test('candidate quality independent of another variant',()=>{
 const a=c(720,'a',{sourceVoice:'Studio',season:2,episode:3},{voice:'Studio',season:2,episode:3},'',true);
 assert.equal(a.height,720);
 assert.equal(c(2160,'b',{sourceVoice:'Other',season:2,episode:3},{voice:'Studio',season:2,episode:3},'',true),null);
 assert.equal(c(2160,'b',{sourceVoice:'Studio',season:2,episode:2},{voice:'Studio',season:2,episode:3},'',true),null);
 assert.equal(c(2160,'b',{season:undefined,episode:3},{},'',true),null);
 assert.ok(c(480,'b',{season:0,episode:1},{season:0,episode:1},'',true));
});
test('unknown quality and mismatching identity',()=>{
 assert.equal(c(0,'a').height,0);
 assert.equal(c(2160,'a',{identityEvidence:-1}),null);
 assert.ok(P.compare(c(720,'b',{identityEvidence:2}),c(2160,'a'))<0);
});
test('stable tie, known success, deduplicated mirror and independent quality',()=>{
 const a=c(1080,'a'),b=c(1080,'b',{}, {},'b'),z=c(2160,'z');
 assert.ok(P.compare(b,a)<0);
 for(const rows of [[a,b,z],[z,a,b],[b,z,a],[z,b,a]])assert.equal(rows.sort(P.compare)[0].key,z.key);
 const mirror=P.candidate(video(1080),job('a','mirror'),{},'',false);
 assert.equal(a.dedup,mirror.dedup);assert.notEqual(a.key,mirror.key);
 assert.notEqual(a.dedup,c(2160,'a').dedup);
});
console.log('SEARCH POLICY',count,'PASS');
