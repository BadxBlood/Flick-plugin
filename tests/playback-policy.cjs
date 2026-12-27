'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const frag=n=>fs.readFileSync(path.resolve(__dirname,'../src/parts/'+n+'.jsfrag'),'utf8');
const P=vm.runInNewContext(frag('search-policy')+frag('playback-policy')+'\nPlaybackPolicy');
let count=0;const test=(name,fn)=>{fn();console.log('PASS',name);count++};
test('level L4 requires advancing samples; seek, pause and canplay alone are not progress',()=>{
 const s={level:2}; P.sample(s,0,0,true);P.sample(s,0,100,true);assert.equal(s.level,2);
 P.sample(s,20,200,true);assert.equal(s.level,2);P.sample(s,20.2,400,false);assert.equal(s.level,2);
 P.sample(s,20.2,500,true);P.sample(s,20.4,700,true);assert.equal(s.level,4);
 for(let i=1;i<=16;i++)P.sample(s,20.4+i*.2,700+i*200,true);
 assert.equal(s.level,5);
});
test('exact recovery refuses unknown identity, wrong episode, voice or version',()=>{
 const w={identity:2,season:0,episode:2,voice:'Studio',language:'ru',version:'cut'};
 const i={identityEvidence:2,season:0,episode:2,rawVoice:'Studio',audioLanguage:'ru',version:'cut'};
 assert.ok(P.exact(i,{},w,true));
 for(const patch of [{identityEvidence:0},{season:1},{episode:1},{rawVoice:'Other'},{version:'other'},{version:''}])assert.equal(P.exact({...i,...patch},{},w,true),false);
 assert.equal(P.exact(i,{}, {...w,identity:0},true),false);
 assert.equal(P.exact(i,{}, {...w,voice:''},true),false);
});
test('six attempts, time budget, stable reserve order and dedup',()=>{
 const p=P.plan(0);for(let i=0;i<6;i++)assert.ok(P.take(p,i));assert.equal(P.take(p,7),false);
 assert.equal(P.take(P.plan(0),45000),false);
 assert.deepEqual(Array.from(P.alternatives('a','b',{'1080p':'b or c','720p':'d'},'e')),['b','e','c','d']);
});
test('bounded health, cooldown expires, absence and cancellation do not penalize',()=>{
 let h=P.record([], 'a','not_found',0);h=P.record(h,'a','cancelled',1);assert.equal(P.cooling(h,'a',1),false);
 h=P.record(h,'a','stream_error',2);assert.equal(P.cooling(h,'a',2),true);assert.equal(P.cooling(h,'a',60003),false);
 h=P.record(h,'a','started',3);assert.equal(P.cooling(h,'a',3),false);assert.equal(P.recent(h,'a',4),true);assert.equal(P.recent(h,'a',600004),false);
 for(let i=0;i<120;i++)h=P.record(h,'r'+i,'timeout',i+4);
 assert.equal(h.length,100);assert.equal(P.clean(h,8*86400000).length,0);
});
console.log('PLAYBACK POLICY',count,'PASS');
