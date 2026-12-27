'use strict';
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const frag = name => fs.readFileSync(`${__dirname}/../src/parts/${name}.jsfrag`, 'utf8');
const box = {URL, Promise, DEFAULT_SERVERS:[], WTCH:'http://wtch.invalid', ZHTTP:'http://z.invalid', current:{server:'https://fixture.test'}, playback:{}, location:{protocol:'http:'},
  badMedia:{}, Lampa:{Platform:{is:()=>false}}, searchError:status=>Object.assign(new Error(status),{status})};
box.fetchPage = () => Promise.resolve(box.payload);
vm.createContext(box);
vm.runInContext(['adapter-catalog','search-policy','playback-policy','playback-resolution'].map(frag).join('\n'), box);
const policy = box.SearchPolicy;
const job = {route:{id:'fixture',url:'index'}};
const item = (language, height, extra={}) => ({audioLanguage:language,url:language,identityEvidence:2,
  quality:{[`${height}p`]:language}, ...extra});
const rank = (value, wanted={preferredLanguage:'ru'}) => policy.candidate(value,job,wanted,null,false);
const checks = [
  ['preferred Russian precedes higher foreign resolution', () =>
    assert.ok(policy.compare(rank(item('ru',720)),rank(item('uk',2160))) < 0)],
  ['explicit language is mandatory; unknown is manually available', () => {
    assert.equal(rank(item('ka',1080),{language:'ru'}),null);
    assert.equal(rank(item('UNKNOWN',1080),{language:'ru'}),null);
    assert.ok(rank(item('UNKNOWN',1080)));
  }],
  ['different audio variants on the same provider and URL have distinct keys', () => {
    assert.notEqual(rank(item('ru',720,{url:'same'})).dedup,rank(item('uk',720,{url:'same'})).dedup);
  }],
  ['language ignores title and subtitles and uses explicit audio over generic fields', () => {
    assert.equal(policy.audioLanguage({title:'Русский',subtitles:[{language:'ru'}],language:'ru'}),'UNKNOWN');
    assert.equal(policy.audioLanguage({audio_language:'uk-UA',language:'ru',voice_name:'Русский дубляж'}),'uk');
    assert.equal(policy.audioLanguage({audio_language:'ka',audio_lang:'ru'}),'UNKNOWN');
    assert.equal(policy.audioLanguage({audio_language:'original'}),'original');
    assert.equal(policy.audioLanguage({audio_language:'en-US'}),'en');
  }],
  ['recovery cannot switch language under the same studio', () =>
    assert.equal(box.PlaybackPolicy.exact(item('uk',1080,{rawVoice:'Studio'}),job,{identity:2,language:'ru',voice:'Studio'},false),false)],
  ['shared studio with unknown audio does not prove a recovery match', () =>
    assert.equal(box.PlaybackPolicy.exact(item('UNKNOWN',720,{rawVoice:'Studio'}),job,{identity:2,language:'UNKNOWN',voice:'Studio'},false),false)],
  ['explicit trailer is rejected even with matching IDs', () =>
    assert.equal(policy.evidence({imdb:'tt1',titles:[]},{imdb:'tt1',assetType:'trailer'}),-1)],
  ['malformed resolution response', async () => {
    box.payload = '<html>bad</html>';
    await assert.rejects(box.resolveFile({method:'call',url:'/call'}),{status:'parse_error'});
  }],
  ['resolved payload lacks media', async () => {
    box.payload = '{}';
    await assert.rejects(box.resolveFile({method:'call',url:'/call'}),{status:'missing_media'});
  }],
  ['unsafe primary cannot be replaced with otherwise safe quality', async () => {
    box.payload = {url:'javascript:bad()',quality:{'720p':'https://media.test/clip.webm'}};
    await assert.rejects(box.resolveFile({method:'call',url:'/call'}),{status:'disallowed_media'});
  }],
  ['explicit provider restriction stays restricted', async () => {
    box.payload = {accsdb:true,url:'https://media.test/clip.webm'};
    await assert.rejects(box.resolveFile({method:'call',url:'/call'}),{status:'restricted'});
  }],
  ['resolver audio contradiction does not launch a mislabelled dub', async () => {
    box.payload = {url:'https://media.test/clip.webm',audio_language:'ka'};
    await assert.rejects(box.resolveFile({method:'call',url:'/call',audioLanguage:'ru'}),{status:'language_mismatch'});
  }],
  ['structured quality-only payload resolves a validated URL', async () => {
    box.payload = {quality:{'480p':'https://media.test/a.webm','1080p':'https://media.test/b.webm'}};
    assert.equal((await box.resolveFile({method:'call',url:'/call'})).url,'https://media.test/b.webm');
  }],
  ['Lampac media responses can use the configured HTTP server proxy without making it an API route', async () => {
    const server = box.WTCH;
    const path = '/proxy/0123456789abcdef0123456789abcdef.m3u8';
    box.current = {server};
    box.payload = {url:server+path,quality:{'720p':path}};
    try {
      const result = await box.resolveFile({method:'call',url:'/lite/example'});
      assert.equal(result.url,server+path);
      assert.equal(result.quality['720p'],server+path);
      assert.equal(box.apiUrl(server+path,server),'');
      assert.equal(box.mediaUrl('http://other.invalid'+path,server),'');
      assert.equal(box.mediaUrl('http://user@wtch.invalid'+path,server),'');
      assert.equal(box.mediaUrl('/proxy/?url=http://other.invalid',server),'');
      box.location.protocol = 'https:';
      assert.equal(box.mediaUrl(server+path,server),'');
    } finally {
      box.location.protocol = 'http:';
      box.current = {server:'https://fixture.test'};
    }
  }],
  ['Lampac voice metadata can designate a language explicitly but cannot imply it from studio or mixed labels', () => {
    assert.equal(policy.audioLanguage({voice_name:'Studio',translate:'На русском языке'}),'ru');
    assert.equal(policy.audioLanguage({voice_name:'Українською'}),'uk');
    assert.equal(policy.audioLanguage({voice_name:'ქართული',translate:'Русский'}),'UNKNOWN');
    assert.equal(policy.audioLanguage({voice_name:'Русский / English'}),'UNKNOWN');
    assert.equal(policy.audioLanguage({voice_name:'Русский дубляж Studio',details:'Русский'}),'UNKNOWN');
    assert.equal(policy.audioLanguage({audio_language:'fr',translate:'Русский'}),'UNKNOWN');
  }],
  ['typed Filmix and HDVB voice labels keep language, studio and audio source separate', () => {
    const ru = policy.voiceMetadata({translate:'Дубляж [Rus, Bravo Records Georgia]'});
    assert.equal(ru.language,'ru');
    assert.equal(ru.studio,'Bravo Records Georgia');
    assert.equal(ru.type,'dub');
    const uk = policy.voiceMetadata({translate:'Дубляж [Ukr, LeDoyen, 4K, SDR]'});
    assert.equal(uk.language,'uk');
    assert.equal(uk.studio,'LeDoyen');
    assert.ok(policy.compare(rank(item(ru.language,720)),rank(item(uk.language,2160))) < 0);
    assert.equal(policy.voiceMetadata({translate:'Дубляж [Звук с TS]'}).source,'ts');
    assert.equal(policy.voiceMetadata({translate:'Дубляж [Лицензия]'}).source,'license');
    assert.equal(policy.audioLanguage({translate:'Oppenheimer [Rus, 4K]'}),'UNKNOWN');
    assert.equal(policy.audioLanguage({translate:'Дубляж [Rus, Ukr]'}),'UNKNOWN');
    assert.equal(policy.audioLanguage({voice_name:'Українська',translate:'Дубляж [Rus, Ukr]'}),'UNKNOWN');
    assert.equal(policy.audioLanguage({translate:'Дубляж [Bravo Records Georgia]'}),'UNKNOWN');
    assert.equal(policy.audioLanguage({translate:'Дубляж [Rus, Studio]',audio_language:'uk'}),'uk');
  }],
  ['rejected primary and quality values expose only fixed reason codes', async () => {
    const traces = [];
    box.playback.resolutionTrace = x => traces.push(x);
    box.current = {server:box.WTCH};
    box.payload = {url:'http://delivery.invalid/PRIVATE?id=SECRET',
      quality:{'720p':'/proxy/PRIVATE?auth=SECRET','1080p':['PRIVATE']}};
    try {
      await assert.rejects(box.resolveFile({method:'call',url:'/lite/example'}),{status:'disallowed_media'});
      assert.equal(traces[0].primaryMedia.join(','),'http_external');
      assert.equal(traces[0].qualityMedia.join(','),'http_proxy_format,type');
      assert.doesNotMatch(JSON.stringify(traces),/PRIVATE|SECRET|delivery\.invalid/);
    } finally {
      delete box.playback.resolutionTrace;
      box.current = {server:'https://fixture.test'};
    }
  }]
];

(async () => {
  let failures = 0;
  for (const [name, run] of checks) {
    try { await run(); console.log('PASS', name); }
    catch (error) { failures++; console.error('FAIL', name, error.message); }
  }
  if (failures) process.exitCode = 1;
})();
