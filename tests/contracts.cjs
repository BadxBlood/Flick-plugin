'use strict';
// Run the exact ES5 domain source without Lampa or network.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../src/parts/domain-contracts.jsfrag'),'utf8');
const models=vm.runInNewContext(src+'\nFlickModels;');
const json=x=>JSON.parse(JSON.stringify(x));
let count=0;
function test(name,fn){fn();count++;console.log('PASS contract',name);}
test('ContentIdentity namespaces and kind distinct',()=>{
  const a=models.ContentIdentity('tmdb','33','movie'),b=models.ContentIdentity('tmdb','33','series'),c=models.ContentIdentity('imdb','33','movie');
  assert.notDeepEqual(json(a),json(b));assert.notDeepEqual(json(a),json(c));assert.throws(()=>models.ContentIdentity('tmdb','33','other'));
});
test('Provider, Server and Route distinct; two mirrors',()=>{
  const p=models.Provider('provider','Catalog'),a=models.Server('a','https://a.test'),b=models.Server('b','https://b.test');
  const r=models.Route('r1',p.id,a.id,'https://a.test/a',false,true),q=models.Route('r2',p.id,b.id,'https://b.test/a',true,false);
  assert.notEqual(r.id,q.id);assert.equal(r.providerId,q.providerId);assert.notEqual(r.serverId,q.serverId);
  assert.deepEqual(json(models.legacyProvider(p)),{name:'Catalog',routes:[]});
  assert.deepEqual(json(models.legacyRoute(r,a)),{id:'provider',url:'https://a.test/a',server:'https://a.test',rch:false,manual:true});
});
test('Episode and AudioTrack identity separate',()=>{
  const a=models.Episode('e1','series:33',0,1),b=models.Episode('e2','series:33',2,3);
  assert.notEqual(a.id,b.id);assert.throws(()=>models.Episode('e','series:33',2,0));
  const audio=models.AudioTrack('voice:1','provider','Studio','ru');assert.equal(audio.providerId,'provider');assert.equal(audio.language,'ru');
});
test('StreamCandidate keeps route, content, audio, episode and claims apart',()=>{
  const s=models.StreamCandidate('s','r','movie:33',{claimedHeight:2160,measuredHeight:180,url:'https://example.test/v'});
  assert.equal(s.claimedHeight,2160);assert.equal(s.measuredHeight,180);assert.equal(s.episodeId,null);assert.equal(s.audioTrackId,null);assert.equal(s.routeId,'r');
});
test('PlaybackSession generation and activity ownership',()=>{
  assert.notDeepEqual(json(models.PlaybackSession('p','activity1','s',0)),json(models.PlaybackSession('p','activity2','s',1)));
  assert.throws(()=>models.PlaybackSession('p','activity1','s',-1));
});
test('All result status codes distinct',()=>{
  const expected=['pending','available','not_found','timeout','network_error','access_denied','restricted','invalid_response','parse_error','identity_mismatch','unsupported','cancelled','playback_error'];
  assert.deepEqual(json(models.statuses()),expected);
  for(const status of expected){
    const value=models.SearchResult('r',status,status==='available'?[{id:'x'}]:[],status==='not_found'?'explicit_absence':null);
    assert.equal(value.status,status);
  }
  assert.throws(()=>models.SearchResult('r','unknown',[]));
});
test('Absence not inferred from empty/timeout',()=>{
  assert.throws(()=>models.SearchResult('r','not_found',[]));
  assert.throws(()=>models.SearchResult('r','available',[]));
  assert.throws(()=>models.SearchResult('r','timeout',[{id:'x'}]));
  assert.equal(models.SearchResult('r','timeout',[]).status,'timeout');
});
test('Adapter capabilities reflect bound functions and do not duplicate calls',()=>{
  let calls=0;const operation=()=>++calls;
  const adapter=models.bindAdapter('lampac',{discovery:operation,enumeration:operation,resolution:operation},'legacy-v0.3');
  assert.deepEqual(json(adapter.capabilities),{discovery:true,enumeration:true,resolution:true,validation:false});
  assert.equal(adapter.validation,undefined);assert.equal(calls,0);assert.equal(adapter.enumeration(),1);assert.equal(calls,1);
  assert.throws(()=>models.bindAdapter('bad',{validation:true},'legacy'));
});
console.log('CONTRACTS',count,'PASS');
