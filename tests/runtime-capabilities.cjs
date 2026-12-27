'use strict';
// Runtime API availability on real pinned Lampa/Chromium, separate from ES5 grammar.
// No provider calls; block every request other than local distribution and plugin.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(process.env.LAMPA_DIR);
async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--disable-gpu']});
  try{
    const page=await browser.newPage({serviceWorkers:'block'});const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.routeWebSocket('**/*',ws=>ws.close());
    await page.route('**/*',async r=>{
      const u=new URL(r.request().url());if(u.host!=='lampa.test')return r.abort();
      if(u.pathname==='/plugin.js')return r.fulfill({path:'plugin.js'});
      const f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
      if(f.startsWith(root+path.sep)&&fs.existsSync(f)&&/\.(js|html|css)$/.test(f))return r.fulfill({path:f});
      return r.abort();
    });
    // Same deterministic initial language used by the passing Lampa E2E fixtures.
    await page.addInitScript(()=>{localStorage.language='ru';});
    await page.goto('https://lampa.test/');await page.waitForFunction(()=>window.appready);
    await new Promise(resolve=>setTimeout(resolve,1200));
    const probe=()=>page.evaluate(function(){
      var report={required:{},conditional:{},hints:{},ua:navigator.userAgent};
      function check(group,key,fn){try{report[group][key]=!!fn();}catch(e){report[group][key]=false;}}
      check('required','Promise',function(){return typeof Promise==='function'&&typeof Promise.resolve==='function'&&typeof Promise.reject==='function';});
      check('required','URL',function(){var u=new URL('/probe','https://fixture.invalid');return u.href==='https://fixture.invalid/probe'&&u.origin==='https://fixture.invalid';});
      check('required','Object.create',function(){return !('toString' in Object.create(null));});
      check('required','Object.keys',function(){return Object.keys({a:1})[0]==='a';});
      check('conditional','Object.assign (legacy extension selection)',function(){return Object.assign({},{a:1}).a===1;});
      check('required','Array.find + findIndex',function(){return [1,2].find(function(x){return x===2;})===2&&[1,2].findIndex(function(x){return x===2;})===1;});
      check('required','template.content',function(){var t=document.createElement('template');t.innerHTML='<i>ok</i>';return t.content.querySelectorAll('i').length===1;});
      check('required','classList',function(){var d=document.createElement('div');d.classList.add('probe');return d.classList.contains('probe');});
      check('required','jQuery/Navigator',function(){return typeof $==='function'&&typeof Navigator.move==='function'&&typeof Navigator.canmove==='function';});
      check('conditional','WebSocket (RCH)',function(){return typeof WebSocket==='function';});
      check('conditional','XMLHttpRequest (platform transport)',function(){return typeof XMLHttpRequest==='function';});
      check('conditional','MediaSource (streaming capability)',function(){return typeof MediaSource==='function';});
      var apis={Activity:['push','active','backward','replace'],Controller:['add','toggle','enable','enabled','collectionFocus','collectionSet'],Select:['show','close','opened'],Player:['play','playlist','playdata','opened','close'],Storage:['get','set','field','cache'],Listener:['follow'],Component:['add','get'],Platform:['is'],Utils:['uid','hash','addUrlComponent'],Lang:['translate'],Template:['get','add']};
      Object.keys(apis).forEach(function(k){check('required','Lampa.'+k,function(){return apis[k].every(function(n){return typeof Lampa[k][n]==='function';});});});
      ['Reguest','Filter','Explorer','Scroll'].forEach(function(k){check('required','Lampa.'+k,function(){return typeof Lampa[k]==='function';});});
      check('required','Lampa.PlayerVideo.listener',function(){return typeof Lampa.PlayerVideo.listener.follow==='function'&&typeof Lampa.PlayerVideo.listener.remove==='function';});
      check('required','Lampa.Player.listener',function(){return typeof Lampa.Player.listener.follow==='function'&&typeof Lampa.Player.listener.remove==='function';});
      check('required','Lampa.Manifest.plugins',function(){return Array.isArray(Lampa.Manifest.plugins);});
      check('required','Lampa.Api.sources',function(){return !!Lampa.Api.sources;});
      check('conditional','TMDB external ID',function(){return typeof Lampa.Api.sources.tmdb.external_imdb_id==='function';});
      var v=document.createElement('video');report.hints.vp8=v.canPlayType('video/webm; codecs="vp8"');report.hints.avc=v.canPlayType('video/mp4; codecs="avc1.42E01E"');
      return report;
    });
    const before=await probe();
    await page.addScriptTag({url:'/plugin.js'});
    const after=await probe();
    console.log('RUNTIME '+JSON.stringify({before,after,errors}));
    assert.deepEqual(errors,[]);
    assert.deepEqual(Object.keys(after.required).filter(k=>!after.required[k]),[]);
    assert.ok(await page.evaluate(()=>window.flick_plugin===true&&!!Lampa.Component.get('flick')));
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
