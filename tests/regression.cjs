/* Stage 2: target-contract probes against untouched plugin.js and pinned Lampa.
 * All network is intercepted; no real providers or external scripts.
 * Baseline mode records target failures; STRICT=1 also fails on target failures.
 * Harness errors always fail. Run from repo root with LAMPA_DIR/TEST_VIDEO.
 */
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(process.env.LAMPA_DIR);
const video=fs.readFileSync(process.env.TEST_VIDEO);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const base='https://media.test/';
const hosts=['a.test','b.test','c.test'];
const card=(id=33,serial=false)=>serial?{id,name:'Fixture Show',original_name:'Fixture Show',number_of_seasons:2,source:'local',imdb_id:'tt0000033'}:{id,title:'Fixture '+id,original_title:'Fixture '+id,release_date:'2020-01-01',source:'local',runtime:100,imdb_id:'tt0000033'};
const item=(name,quality='',extra={})=>{
  const url=base+name+'.webm';
  const data={method:'play',url,title:name,...(quality?{quality:{[quality]:url}}:{}),...extra};
  return '<div class="videos__item" data-json=\''+JSON.stringify(data)+'\'>'+name+'</div>';
};
const recItem=(name,quality='',extra={})=>item(name,quality,{imdb_id:'tt0000033',voice_name:'Studio',audio_language:'ru',...extra});
const source=(name,url='/list')=>({name,balanser:name,url,show:true});
const html=body=>({body,contentType:'text/html'});
const response=(body,delay=0)=>({...html(body),delay});
const defaultRoutes=[source('A'),source('B'),source('C')];
const config=(routes,lists,extra={})=>({routes,lists,...extra});
const cases={
  'race-720-1080-2160':config(defaultRoutes,[response(item('A720','720p'),30),response(item('B1080','1080p'),500),response(item('C2160','2160p'),750)]),
  'race-480-720':config(defaultRoutes.slice(0,2),[response(item('A480','480p'),30),response(item('B720','720p'),230)]),
  'unknown-quality':config(defaultRoutes.slice(0,2),[response(item('Aunknown'),30),response(item('B1080','1080p'),500)]),
  'declared-vs-decoded':config(defaultRoutes.slice(0,1),[response(item('claimed2160','2160p'))]),
  'wrong-title':config(defaultRoutes.slice(0,2),[response(item('Wrong title','1080p',{year:'1999'}),20),response(item('Fixture 33','720p',{year:'2020'}),500)]),
  'same-provider-mirrors':config([source('A'),source('A'),source('B')],[response('',20),response(item('Mirror A','720p'),50),response('',100)]),
  'duplicate-variant':config(defaultRoutes.slice(0,1),[response(item('Alias one','720p',{url:base+'same.webm',voice_name:'Studio'})+item('Alias two','720p',{url:base+'same.webm',voice_name:'Studio'}))]),
  'empty-vs-timeout':config(defaultRoutes,[response('',20),{delay:6000,status:504},response(item('C valid','720p'),5700)]),
  'changed-format':config(defaultRoutes.slice(0,2),[{delay:20,json:{schema:2,entries:[{id:33}]}},response(item('B valid','720p'),280)]),
  'one-error':config(defaultRoutes.slice(0,2),[{status:503,delay:20},response(item('B valid','720p'),250)]),
  'all-offline':config(defaultRoutes.slice(0,2),[],{offline:true}),
  'empty':config(defaultRoutes.slice(0,2),[response(''),response('')]),
  'source-ui':config(defaultRoutes.slice(0,2),[response(item('A result','720p'),20),response(item('B result','720p'),250)]),
  'switch-card':config(defaultRoutes.slice(0,1),[response(item('initial','720p'))],{byId:true}),
  'reload':config(defaultRoutes.slice(0,1),[response(item('A result','720p'))]),
  'playback-return':config(defaultRoutes.slice(0,1),[response(item('A result','720p'))]),
  'stage63-return-resume':config(defaultRoutes.slice(0,2),[response(item('A result','720p')),response(item('B result','2160p'))]),
  'stage63-audio-order':config(defaultRoutes.slice(0,1),[response(
    recItem('Foreign','2160p',{audio_language:'ka',voice_name:'Dub Label'})+
    recItem('Russian','720p',{voice_name:'Different Studio'})+
    recItem('Unknown','1080p',{audio_language:null,voice_name:'Unverified Studio'}))]),
  'stage63-stream-retry':config(defaultRoutes.slice(0,1),[response(item('Retry same stream','2160p'))]),
  'startup-failure':config(defaultRoutes.slice(0,2),[response(recItem('missing','720p'),20),response(recItem('B valid','720p'),300)]),
  'after-start-failure':config(defaultRoutes.slice(0,2),[response(recItem('A result','720p'),20),response(recItem('B valid','720p'),300)]),
  'episode-voice-fallback':config(defaultRoutes.slice(0,2),[response(recItem('missing','720p',{season:2,episode:3,voice_name:'Studio'}),20),response(recItem('Other episode','2160p',{season:2,episode:2,voice_name:'Studio'})+recItem('Other voice','2160p',{season:2,episode:3,voice_name:'Other'})+recItem('Exact','720p',{season:2,episode:3,voice_name:'Studio'}),300)],{serial:true}),
  's6-stable':config(defaultRoutes.slice(0,1),[response(recItem('stable','720p'))]),
  's6-reserve':config(defaultRoutes.slice(0,1),[response(recItem('missing','720p',{url:base+'missing.webm or '+base+'backup.webm',quality:{'720p':base+'missing.webm'}}))]),
  's6-unknown':config(defaultRoutes.slice(0,2),[response(item('missing','720p'),20),response(item('B valid','720p'),650)]),
  's6-mirror':config([source('A'),source('A'),source('C')],[response(recItem('missing','720p'),20),response(recItem('Mirror valid','720p'),500),response(recItem('C valid','720p'),80)]),
  's6-expired':config(defaultRoutes.slice(0,2),[response(recItem('expired','720p'),20),response(recItem('B valid','720p'),300)]),
  's6-chain':config(defaultRoutes,[response(recItem('missing','720p'),20),response(recItem('missing2','720p'),250),response(recItem('C valid','720p'),700)]),
  'series-controls':config(defaultRoutes.slice(0,1),[],{serial:true,series:true}),
  'directory-target':config([source('A','/lite/a'),source('B')],[response(item('A result','1080p'),40),response(item('B result','720p'),200)],{directory:true}),
  'external-target':config([source('A')],[response(item('A result','720p'))],{external:true}),
  'ui-empty-discovery':config(defaultRoutes.slice(0,1),[response(item('A result','720p'))],{ui:true,holdDiscovery:true}),
  'ui-independent-absent':config([source('A')],[response(item('A result','720p'))]),
  'ui-retry':config(defaultRoutes.slice(0,1),[response('')],{retry:true}),
  'ui-stress':config(defaultRoutes.slice(0,2),[response(item('A result','720p'),20),response(item('B result','720p'),250)],{ui:true}),
  'ui-during-response':config(defaultRoutes.slice(0,2),[response(item('A result','720p')),response(item('B result','720p'))],{ui:true,hold:true}),
  'ui-rapid-switch':config(defaultRoutes,[response(item('A result','720p'),20),response(item('B result','720p'),750),response(item('C result','720p'),300)],{ui:true}),
  'ui-exit-resources':config(defaultRoutes.slice(0,1),[response(item('A result','720p'))],{ui:true,hold:true}),
  'ui-playback-return':config(defaultRoutes.slice(0,1),[response(item('A result','720p'))],{ui:true}),
  'benchmark':config(defaultRoutes.slice(0,1),[response(item('Fixture 33','720p',{year:'2020'}),100)])
};
function seriesPage(u){
  const button=(name,url,active)=>'<div class="videos__button '+(active?'active':'')+'" data-json=\''+JSON.stringify({method:'link',url})+'\'>'+name+'</div>';
  if(u.pathname==='/list')return html(item('Season 1','',{method:'link',url:'/season1',season:1})+item('Season 2','',{method:'link',url:'/season2',season:2}));
  const season=u.pathname.includes('2')?2:1,voice=u.pathname.includes('other')?'Other':'Studio';
  return html(button('Studio','/season'+season,voice==='Studio')+button('Other','/season'+season+'other',voice==='Other')+
    item('Episode 1 '+voice,'720p',{season,episode:1,voice_name:voice})+item('Episode 2 '+voice,'720p',{season,episode:2,voice_name:voice}));
}
async function run(browser,name,cfg,iteration=0){
  const page=await browser.newPage({serviceWorkers:'block'});page.setDefaultTimeout(8500);
  const calls=[],errors=[],checks=[],routeErrors=[]; let start=0, first=null, playback=null;
  let releaseRoute;const routeGate=new Promise(r=>{releaseRoute=r;});
  const awaitCall=async predicate=>{for(let i=0;i<100&&!calls.some(predicate);i++)await wait(20);assert.ok(calls.some(predicate),'expected intercepted request');};
  const cdp=name==='benchmark'?await page.context().newCDPSession(page):null;
  if(cdp)await cdp.send('Performance.enable');
  const heap=async()=>{if(!cdp)return null;const m=(await cdp.send('Performance.getMetrics')).metrics;return Object.fromEntries(m.filter(x=>['JSHeapUsedSize','JSHeapTotalSize'].includes(x.name)).map(x=>[x.name,x.value]));};
  const now=()=>Math.round(performance.now()-start);
  page.on('pageerror',e=>errors.push(e.message));
  await page.routeWebSocket('**/*',ws=>ws.close());
  await page.route('**/*',async r=>{
    try{
      const u=new URL(r.request().url()),i=(cfg.directory?['z01.online','rc.bwa.ad']:hosts).indexOf(u.host);
      if(u.host==='lampa.test'){
        if(u.pathname==='/plugin.js')return await r.fulfill({path:'plugin.js'});
        const file=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
        if(file.startsWith(root+path.sep)&&fs.existsSync(file)&&/\.(js|html|css)$/.test(file))return await r.fulfill({path:file});
        return await r.abort();
      }
      const headers={'access-control-allow-origin':'*'};
      if(u.host==='media.test'){
        calls.push({type:'media',path:u.pathname,t:now()});
       if(['/missing.webm','/missing2.webm'].includes(u.pathname))return await r.fulfill({status:404,headers});
       if(name==='stage63-stream-retry'&&calls.filter(x=>x.type==='media').length<=2&&!cfg.retryReady)
         return await r.fulfill({status:404,headers});
        if(u.pathname==='/expired.webm')return await r.fulfill({status:403,headers});
        const from=Number(r.request().headers().range?.match(/\d+/)?.[0]||0);
        return await r.fulfill({status:206,body:video.subarray(from),contentType:'video/webm',headers:{...headers,'accept-ranges':'bytes','content-range':`bytes ${from}-${video.length-1}/${video.length}`}});
      }
      if(i<0||i>=cfg.routes.length)return await r.abort();
      const entry={type:u.pathname==='/lite/events'?'discovery':'route',host:u.host,path:u.pathname,id:u.searchParams.get('id'),t:now()};calls.push(entry);
      let spec;
      if(u.pathname==='/externalids')spec={json:{}};
      else if(u.pathname==='/lite/events')spec=cfg.offline?{status:503}:{delay:i*20,json:cfg.directory&&i===0&&u.searchParams.has('title')?[]:[cfg.routes[i]]};
      else if(cfg.series)spec=seriesPage(u);
      else if(cfg.byId)spec=response(item('Card '+entry.id,'720p'),entry.id==='33'?950:40);
      else if(cfg.retry&&calls.filter(x=>x.type==='route').length>1)spec=response(item('Retry result','720p'));
      else spec=cfg.lists[i]||{status:404};
       if((cfg.hold&&entry.type==='route'&&u.pathname==='/list')||(cfg.holdDiscovery&&entry.type==='discovery')||
         (name==='stage63-return-resume'&&entry.type==='route'&&i===1))await routeGate;
      await wait(spec.delay||0);entry.responseT=now();entry.status=spec.status||200;
      if(!page.isClosed())await r.fulfill({...spec,delay:undefined,headers});
    }catch(e){if(!page.isClosed()&&!/Target closed|intercept|already handled|cancelled/i.test(e.message))routeErrors.push(e.message);}
  });
  await page.addInitScript(()=>{localStorage.language='ru';});
  const capture=()=>page.evaluate(()=>({
    items:Array.from(document.querySelectorAll('.flick-item')).map(el=>({title:el.querySelector('.flick-item__title')?.textContent,quality:el.querySelector('.flick-item__quality')?.textContent,qualityEvidence:el.querySelector('.flick-item__quality')?.getAttribute('data-quality-evidence'),info:el.querySelector('.flick-item__info')?.textContent})),
    search:JSON.parse(document.querySelector('.filter--sort')?.getAttribute('data-flick-search')||'null'),
    sources:Lampa.Activity.active()?.component==='flick'?window.testFilter?.get('sort').map(x=>({id:x.source,title:x.title,subtitle:x.subtitle,selected:!!x.selected,launch:!!x.launch})):[],
    controller:Lampa.Controller.enabled()?.name,active:Lampa.Activity.active()?.component,card:Lampa.Activity.active()?.movie?.id,
    menu:Array.from(document.querySelectorAll('.selectbox-item__title')).map(x=>x.textContent),
    empty:document.querySelector('.flick-empty__title')?.textContent||null,
    focus:document.querySelectorAll('.flick-item.focus').length
  }));
  function check(id,ok,detail){checks.push({id,status:ok?'PASS':'TARGET_FAIL',detail});}
  const open=async c=>page.evaluate(c=>{
    const root=$('<div><div class="view--torrent"></div></div>').appendTo('body');
    Lampa.Listener.send('full',{type:'complite',object:{activity:{render:()=>root}},data:{movie:c}});
    root.find('.flick--button').trigger('hover:enter');
    window.lastFlickButton=root.find('.flick--button')[0];
    return root.find('.flick--button').length;
  },c);
  const itemReady=()=>page.waitForSelector('.flick-item',{state:'attached'});
  const settled=()=>page.waitForSelector('.flick-item,.flick-empty',{state:'attached'});
  const choose=async label=>page.evaluate(label=>{
    const row=$('.selectbox-item__title').filter(function(){return $(this).text()===label;}).last().closest('.selectbox-item');
    if(!row.length)return false;row.trigger('hover:enter');return true;
  },label);
  const openSources=async()=>page.evaluate(()=>$('.filter--sort').last().trigger('hover:enter').length);
  async function play(index=0,fresh=false){
    const t=performance.now();
    const click=await page.evaluate(({index,fresh})=>{
      const activity=Lampa.Activity.active();
      const items=activity.activity.render().find(fresh?'.flick-item:not([data-regression-old])':'.flick-item');
      const el=items.eq(index);
      const detail={active:activity.component,card:activity.movie?.id,count:items.length,matched:el.length,old:!!el.attr('data-regression-old'),title:el.find('.flick-item__title').text()};
      el.trigger('hover:enter');return detail;
    },{index,fresh});
    assert.equal(click.matched,1,'active component playback target not found');
    try{await page.waitForFunction(()=>Array.from(document.querySelectorAll('video')).some(v=>v.currentTime>0.15&&v.videoWidth>0),{},{timeout:6500});
      playback={ms:Math.round(performance.now()-t),click,...await page.evaluate(()=>{const v=Array.from(document.querySelectorAll('video')).find(v=>v.currentTime>0.15&&v.videoWidth>0);return {width:v.videoWidth,height:v.videoHeight,time:v.currentTime,url:Lampa.Player.playdata()?.url,episode:Lampa.Player.playdata()?.episode,voice:Lampa.Player.playdata()?.voice_name};})};return true;
    }catch(e){playback={error:e.message,click,state:await page.evaluate(()=>({opened:Lampa.Player.opened(),url:Lampa.Player.playdata()?.url,controller:Lampa.Controller.enabled()?.name,videos:Array.from(document.querySelectorAll('video')).map(v=>({time:v.currentTime,paused:v.paused,src:v.currentSrc,ready:v.readyState,error:v.error?.code}))}))};return false;}
  }
  let outcome={};
  try{
    await page.goto('https://lampa.test/');await page.waitForFunction(()=>window.appready);await wait(1200);
    await page.evaluate(h=>{Lampa.Storage.set('flick_custom_server',h.map(x=>'https://'+x).join(', '));const F=Lampa.Filter;Lampa.Filter=function(obj){window.testFilter=new F(obj);return window.testFilter;};},cfg.directory?[]:hosts.slice(0,cfg.routes.length));
    if(name.startsWith('s6-'))await page.evaluate(()=>{window.s6Starts=[];Lampa.Player.listener.follow('start',data=>window.s6Starts.push(data.url));});
    if(name==='ui-independent-absent')await page.evaluate(()=>{window.externalCalls=0;});
    if(cfg.external)await page.evaluate(()=>{window.externalCalls=0;for(const id of ['online_mod','cinema'])Lampa.Manifest.plugins={type:'video',name:id,component:id,onContextLauch:()=>{window.externalCalls++;}};});
    if(cfg.ui)await page.evaluate(()=>{
      const stats=window.uiAudit={filters:0,destroyed:0,requests:0,openRequests:0,playerListeners:0,timers:0};
      const F=Lampa.Filter;Lampa.Filter=function(obj){
        const f=new F(obj),destroy=f.destroy;stats.filters++;
        f.destroy=function(){stats.destroyed++;return destroy.apply(f,arguments);};return f;
      };
      const R=Lampa.Reguest;Lampa.Reguest=function(){
        const r=new R(),clear=r.clear,native=r.native;let owned=false;
        r.native=function(){if(!owned&&new Error().stack.split('\n')[2]?.includes('/plugin.js')){owned=true;stats.requests++;stats.openRequests++;}return native.apply(r,arguments);};
        r.clear=function(){if(owned){owned=false;stats.openRequests--;}return clear.apply(r,arguments);};return r;
      };
      for(const listener of [Lampa.Player.listener,Lampa.PlayerVideo.listener]){
        const follow=listener.follow,remove=listener.remove,owned=new Set();
        listener.follow=function(event,fn){if(new Error().stack.split('\n')[2]?.includes('/plugin.js')){owned.add(fn);stats.playerListeners++;}return follow.apply(listener,arguments);};
        listener.remove=function(event,fn){if(owned.delete(fn))stats.playerListeners--;return remove.apply(listener,arguments);};
      }
      const set=window.setTimeout,clear=window.clearTimeout,ids=new Set();
      window.setTimeout=function(fn,ms,...args){
        if(!new Error().stack.split('\n')[2]?.includes('/plugin.js'))return set(fn,ms,...args);
        let id=set(function(){if(ids.delete(id))stats.timers--;fn.apply(this,arguments);},ms,...args);
        ids.add(id);stats.timers++;return id;
      };
      window.clearTimeout=function(id){if(ids.delete(id))stats.timers--;return clear(id);};
    });
    await page.addScriptTag({url:'/plugin.js'});
    start=performance.now();assert.equal(await open(card(33,cfg.serial)),1);
    if(name==='ui-empty-discovery'){
      const state=await page.evaluate(()=>{
        const root=Lampa.Activity.active().activity.render(),button=root.find('.filter--sort');
        const before=Lampa.Activity.all().length;$(window.lastFlickButton).trigger('hover:enter');$(window.lastFlickButton).trigger('hover:enter');
        button.trigger('hover:enter');return {button:button.hasClass('selector')&&!button.hasClass('hide'),catalogue:testFilter.get('sort').length,open:Lampa.Select.opened(),controller:Lampa.Controller.enabled().name,before,after:Lampa.Activity.all().length,stats:{...uiAudit}};
      });
      check('button-before-discovery',state.button&&state.catalogue===0&&state.open&&state.controller==='select',state);
      check('duplicate-card-entry-prevented',state.before===state.after&&state.stats.filters===1,state);
      await page.evaluate(()=>Lampa.Controller.trigger('back'));
      releaseRoute();await itemReady();
      const resolved=await capture();check('empty-menu-does-not-block-search',resolved.items.length===1&&resolved.controller==='content',resolved);
    }else if(name==='ui-during-response'||name==='ui-exit-resources'){
      await page.waitForFunction(()=>testFilter.get('sort').some(x=>x.source==='a'));
      const before=await page.evaluate(()=>{const root=Lampa.Activity.active().activity.render();const button=root.find('.filter--sort');Navigator.focus(button[0]);button.trigger('hover:enter');
        return {opened:Lampa.Select.opened(),controller:Lampa.Controller.enabled().name,button:button.hasClass('selector')&&!button.hasClass('hide'),rows:Lampa.Select.render().find('.selectbox-item__title').toArray().map(x=>x.textContent),stats:{...uiAudit}};});
      check('source-during-loading',before.opened&&before.controller==='select'&&before.button&&before.stats.playerListeners===3&&before.stats.timers>0,before);
      if(name==='ui-during-response'){
        await page.evaluate(()=>{window.menuNode=Lampa.Select.render().find('.selectbox-item.selector')[0];Navigator.focus(window.menuNode);});
        releaseRoute();await itemReady();
        const during=await page.evaluate(()=>({open:Lampa.Select.opened(),controller:Lampa.Controller.enabled().name,sameNode:Lampa.Select.render().find('.selectbox-item.selector')[0]===window.menuNode,focus:Navigator.getFocusedElement()===window.menuNode,playing:Lampa.Player.opened()}));
        check('response-preserves-menu-and-focus',during.open&&during.controller==='select'&&during.sameNode&&during.focus&&!during.playing,during);
        await page.evaluate(()=>Lampa.Controller.trigger('back'));
        const after=await page.evaluate(()=>({open:Lampa.Select.opened(),controller:Lampa.Controller.enabled().name,sourceFocus:Navigator.getFocusedElement()===Lampa.Activity.active().activity.render().find('.filter--sort')[0]}));
        check('response-return-focus',!after.open&&after.controller==='content'&&after.sourceFocus,after);
      }else{
        await page.evaluate(()=>Lampa.Controller.trigger('back'));
        await page.evaluate(()=>Lampa.Activity.backward());
        await page.waitForFunction(()=>uiAudit.destroyed===1);
        releaseRoute();await wait(300);
        const ended=await page.evaluate(()=>({stats:{...uiAudit},component:Lampa.Activity.active().component,items:$('.flick-item').length,open:Lampa.Select.opened(),playing:Lampa.Player.opened()}));
        check('exit-cleans-owned-resources',ended.stats.filters===1&&ended.stats.destroyed===1&&ended.stats.requests>0&&ended.stats.openRequests===0&&ended.stats.playerListeners===0&&ended.stats.timers===0&&!ended.open&&!ended.playing&&ended.items===0&&ended.component!=='flick',ended);
        await open(card(34));await itemReady();
        const reopened=await capture();check('reopen-after-cancel',reopened.card===34&&reopened.items.length===1,reopened);
      }
    }else if(name==='switch-card'){
      await wait(150);await page.evaluate(()=>Lampa.Activity.backward());await open(card(34));
      await itemReady();await wait(1100);const s=await capture();
      check('late-response-isolation',s.card===34&&s.items.length===1&&s.items[0].title==='Card 34',s);
      await page.evaluate(()=>Lampa.Activity.backward());await wait(200);const closed=await capture();
      check('exit-clears-view',closed.active!=='flick'&&closed.items.length===0,closed);
      await open(card(35));await itemReady();const reopened=await capture();
      check('reopen-new-card',reopened.card===35&&reopened.items[0].title==='Card 35',reopened);
    }else{
      await settled();first=now();const initial=await capture();
      if(name==='race-720-1080-2160'||name==='unknown-quality'||name==='race-480-720'){
        await wait(1100);const s=await capture();const target=name==='race-720-1080-2160'?'2160p':name==='unknown-quality'?'1080p':'720p';
        check('best-known-quality',s.items.some(x=>x.quality===target),s.items);
        const reached=new Set(calls.filter(x=>x.type==='route').map(x=>x.host));
        check('all-eligible-probed',reached.size===cfg.routes.length,[...reached]);
        // Each labeled route is one distinct fixture result; displayed distinct fixture titles only.
        const expected=name==='race-720-1080-2160'?['A720','B1080','C2160']:name==='unknown-quality'?['Aunknown','B1080']:['A480','B720'];
        const seen=new Set(s.items.map(x=>x.title).filter(x=>expected.includes(x)));
        outcome.recall={found:s.search?.unique,expected:expected.length,scope:'distinct fixture candidates accumulated by search at final observation'};
      }else if(name==='wrong-title'){
        await wait(650);const s=await capture();const accepted=s.items.filter(x=>x.title==='Fixture 33').length;
        check('reject-explicit-wrong-title-year',accepted===s.items.length&&accepted>0,s.items);outcome.precision={exact:accepted,total:s.items.length};
      }else if(name==='declared-vs-decoded'){
        const ok=await play();check('real-fixture-plays',ok,playback);
        if(ok)check('quality-label-is-claim',initial.items[0].qualityEvidence==='declared'&&initial.items[0].quality!==playback.height+'p',{label:initial.items[0].quality,decoded:playback.height});
      }else if(name==='directory-target'){
        await wait(650);const s=await capture();
        check('applicable-directory-route-auto-probed',calls.some(x=>x.host==='z01.online'&&x.path==='/lite/a'),{sources:s.sources,calls:calls.map(x=>[x.host,x.path])});
      }else if(name==='external-target'||name==='ui-independent-absent'){
        check('no-third-party-launch-entries',!initial.sources.some(x=>x.launch)&&await page.evaluate(()=>window.externalCalls===0),initial.sources);
        check(name==='ui-independent-absent'?'own-playback-without-external-plugin':'own-playback-with-external-plugin-present',await play(),playback);
      }else if(name==='duplicate-variant'){
        check('deduplicate-same-url-voice',initial.items.length===1,initial.items);
      }else if(name==='same-provider-mirrors'){
        check('one-logical-provider',initial.sources.filter(x=>x.id==='a').length===1,initial.sources);
        check('mirror-after-empty',initial.items.some(x=>x.title==='Mirror A'),initial.items);
      }else if(name==='empty-vs-timeout'){
        const statuses=initial.sources;
        check('empty-distinct-from-timeout',statuses.find(x=>x.id==='a')?.subtitle!==statuses.find(x=>x.id==='b')?.subtitle,statuses);
        check('unverified-empty-retained',statuses.some(x=>x.id==='a'&&/Непроверенный ответ/i.test(x.subtitle))&&initial.search?.state==='partial',statuses);
      }else if(name==='changed-format'||name==='one-error'){
        check('other-source-survives',initial.items.some(x=>x.title==='B valid'),initial);
        check('not-misclassified-as-empty',initial.sources.find(x=>x.id==='a')?.subtitle!==undefined&&!/нет|недоступ/i.test(initial.sources.find(x=>x.id==='a').subtitle||''),initial.sources);
      }else if(name==='empty'||name==='all-offline'){
        check('empty-screen',!!initial.empty&&initial.items.length===0,initial);
      }else if(name==='ui-retry'){
        check('empty-before-retry',!!initial.empty,initial);
        await page.evaluate(()=>Lampa.Activity.active().activity.render().find('.flick-empty__btn').first().trigger('hover:enter'));
        await itemReady();const retried=await capture();
        check('retry-recovers',retried.card===33&&retried.items.some(x=>x.title==='Retry result')&&retried.controller==='content',retried);
      }else if(name==='ui-stress'){
        await page.waitForFunction(()=>testFilter.get('sort').some(x=>x.source==='b'));
        const stress=await page.evaluate(async()=>{
          const root=Lampa.Activity.active().activity.render(),button=root.find('.filter--sort'),node=root.find('.flick-item')[0];
          Navigator.focus(node);let success=0,failures=[];
          for(let i=0;i<100;i++){
            button.trigger('hover:enter');const menu=Lampa.Select.render().find('.selectbox-item.selector')[0];
            button.trigger('hover:enter');
            const valid=Lampa.Select.opened()&&Lampa.Controller.enabled().name==='select'&&menu===Lampa.Select.render().find('.selectbox-item.selector')[0];
            Lampa.Controller.trigger('back');
            const returned=!Lampa.Select.opened()&&Lampa.Controller.enabled().name==='content'&&Navigator.getFocusedElement()===node;
            if(valid&&returned)success++;else failures.push({i,valid,returned});
            await new Promise(r=>setTimeout(r,0));
          }
          return {success,failures,stats:{...uiAudit}};
        });
        check('100-open-close-with-focus',stress.success===100&&stress.stats.playerListeners===3,stress);
        const before=calls.length;await openSources();check('reselect-A',await choose('A'),await capture());await wait(300);
        check('same-source-no-new-operation',calls.slice(before).filter(x=>x.type==='route').length===0, calls.slice(before));
        await page.evaluate(()=>Lampa.Activity.backward());await page.waitForFunction(()=>uiAudit.destroyed===1);
        const end=await page.evaluate(()=>({...uiAudit,open:Lampa.Select.opened()}));
        check('stress-no-owned-resource-leak',end.filters===1&&end.destroyed===1&&end.requests>0&&end.openRequests===0&&end.playerListeners===0&&end.timers===0&&!end.open,end);
      }else if(name==='ui-rapid-switch'){
        await page.waitForFunction(()=>testFilter.get('sort').some(x=>x.source==='c'));
        const offset=calls.length;
        await openSources();check('choose-B',await choose('B'),await capture());
        await page.waitForFunction(()=>testFilter.get('sort').some(x=>x.source==='b'&&x.selected));
        await awaitCall(x=>calls.indexOf(x)>=offset&&x.type==='route'&&x.host==='b.test');
        await openSources();check('choose-C',await choose('C'),await capture());
        await openSources();check('choose-C-again',await choose('C'),await capture());
        await itemReady();await wait(950);
        const state=await capture(),recent=calls.slice(offset).filter(x=>x.type==='route');
        check('latest-manual-selection-wins',state.items.length===1&&state.items[0].title==='C result'&&state.sources.find(x=>x.selected)?.id==='c'&&state.controller==='content',state);
        check('no-duplicate-manual-request',recent.filter(x=>x.host==='c.test').length===1&&recent.filter(x=>x.host==='b.test').length===1,recent);
        check('no-unrequested-playback',!calls.some(x=>x.type==='media'),calls);
      }else if(name==='ui-playback-return'){
        await page.evaluate(()=>{const item=Lampa.Activity.active().activity.render().find('.flick-item')[0];window.returnItem=item;Navigator.focus(item);});
        const ok=await play();check('advancing-video',ok,playback);
        if(ok)await page.evaluate(()=>Lampa.Player.close());
        const returned=await page.evaluate(()=>({active:Lampa.Activity.active().component,controller:Lampa.Controller.enabled().name,focus:Navigator.getFocusedElement()===window.returnItem,attached:document.contains(window.returnItem),playing:Lampa.Player.opened()}));
        check('player-return-focus-and-state',returned.active==='flick'&&returned.controller==='content'&&returned.focus&&returned.attached&&!returned.playing,returned);
      }else if(name==='source-ui'){
        await wait(350);
        for(let i=0;i<3;i++){await openSources();await wait(100);const s=await capture();check('open-'+i,s.menu.includes('A')&&s.menu.includes('B'),s);await page.evaluate(()=>Lampa.Select.close());await wait(100);const closed=await capture();check('back-'+i,closed.controller==='content',closed);}
        await openSources();check('select-B',await choose('B'),await capture());await itemReady();await wait(350);
        const b=await capture();check('switch-B',b.items.some(x=>x.title==='B result')&&b.controller==='content',b);
        await openSources();await openSources();await wait(100);const rapid=await capture();check('rapid-reopen',rapid.menu.includes('A'),rapid);
        check('select-A',await choose('A'),await capture());await itemReady();await wait(200);const a=await capture();check('switch-A',a.items.some(x=>x.title==='A result')&&a.controller==='content',a);
      }else if(name==='reload'){
        await page.addScriptTag({url:'/plugin.js'});const count=await page.evaluate(()=>{const el=$('<div><div class="view--torrent"></div></div>').appendTo('body');Lampa.Listener.send('full',{type:'complite',object:{activity:{render:()=>el}},data:{movie:{id:99,title:'Reload',original_title:'Reload'}}});return el.find('.flick--button').length;});
        check('no-duplicate-button',count===1,count);
      }else if(name==='s6-stable'){
        const ok=await play();check('s6-advancing',ok,playback);
        await page.waitForFunction(()=>Lampa.Player.playdata()?.flickPlayback?.level===5,{},{timeout:6500});
        const proof=await page.evaluate(()=>{const e=Lampa.Player.playdata().flickPlayback;return {level:e.level,run:e.run,wall:e.wall,height:e.height,confirmation:e.confirmation}});
        check('s6-stable-interval',proof.run>=3&&proof.wall>=3&&proof.height===180&&proof.confirmation==='STABLE',proof);
      }else if(name==='s6-reserve'||name==='s6-chain'){
        const ok=await play();check('s6-recovered',ok,playback);
        const media=calls.filter(x=>x.type==='media').map(x=>x.path);
        check('s6-bounded-media',media.includes('/missing.webm')&&media.includes(name==='s6-reserve'?'/backup.webm':'/C%20valid.webm')&&media.length<=6&&(name!=='s6-chain'||media.includes('/missing2.webm')),media);
      }else if(name==='s6-mirror'){
        await page.waitForFunction(()=>JSON.parse(document.querySelector('.filter--sort')?.getAttribute('data-flick-search')||'{}').state==='complete');
        const ok=await play();check('s6-mirror-recovered',ok,playback);
        const media=calls.filter(x=>x.type==='media').map(x=>x.path);
        check('s6-mirror-before-other-provider',media.includes('/missing.webm')&&media.includes('/Mirror%20valid.webm')&&!media.includes('/C%20valid.webm'),media);
      }else if(name==='s6-expired'){
        const ok=await play();check('s6-expired-recovered',ok,playback);
        const media=calls.filter(x=>x.type==='media').map(x=>x.path);
        const starts=await page.evaluate(()=>window.s6Starts);check('s6-expired-not-retried',starts.filter(x=>x.endsWith('/expired.webm')).length===1&&media.includes('/B%20valid.webm')&&media.filter(x=>x==='/expired.webm').length<=2,{starts,media});
      }else if(name==='s6-unknown'){
        await page.evaluate(()=>$('.flick-item').first().trigger('hover:enter'));
        await page.waitForSelector('.flick-recovery');await wait(850);
        check('s6-no-unverified-autoplay',!calls.some(x=>x.type==='media'&&x.path.includes('B%20valid'))&&!await page.evaluate(()=>Lampa.Player.opened()),calls);
       }else if(name==='stage63-audio-order'){
         check('local-audio-order-and-per-row-labels',initial.items[0]?.title==='Russian'&&
           initial.items.find(x=>x.title==='Foreign')?.info.includes('Dub Label · ka')&&
           initial.items.find(x=>x.title==='Unknown')?.info.includes('Unverified Studio'),initial);
         check('unknown-is-manually-playable',await play(initial.items.findIndex(x=>x.title==='Unknown')),playback);
       }else if(name==='stage63-stream-retry'){
         await page.evaluate(()=>$('.flick-item').first().trigger('hover:enter'));
         await page.waitForSelector('.flick-recovery',{state:'attached'});
         check('source-button-stays-visible-and-route-available',await page.locator('.filter--sort').isVisible()&&
           (await capture()).sources[0]?.subtitle==='',await capture());
         cfg.retryReady=true;
         check('retry-same-stream-decodes',await play(),playback);
         await page.waitForFunction(()=>JSON.parse(document.querySelector('.filter--sort')?.getAttribute('data-flick-playback')||'null')?.level===5,{},{timeout:6500});
         const evidence=await page.evaluate(()=>JSON.parse(document.querySelector('.filter--sort').getAttribute('data-flick-playback')));
         check('l5-does-not-confirm-title-language-or-claimed-quality',evidence.identity===0&&evidence.language==='UNKNOWN'&&
           evidence.claimedHeight===2160&&evidence.width===320&&evidence.height===180,evidence);
       }else if(name==='stage63-return-resume'){
         await awaitCall(x=>x.type==='route'&&x.host==='b.test');
         const before=await capture();
         check('local-fixture-plays',await play(),playback);
         check('no-resume-while-playing',calls.filter(x=>x.type==='route'&&x.host==='b.test').length===1,await capture());
         await page.evaluate(()=>Lampa.Player.close());
         releaseRoute();
         try {
           await page.waitForFunction(()=>JSON.parse(document.querySelector('.filter--sort')?.getAttribute('data-flick-search')||'null')?.checked===2,{},{timeout:2500});
         } catch {}
         const after=await capture();
         check('resume-only-outstanding-and-preserve-view',after.search?.checked===2&&after.search.unique===2&&
           calls.filter(x=>x.type==='route'&&x.host==='a.test').length===1&&after.items[0]?.title===before.items[0]?.title&&after.controller==='content',after);
       }else if(name==='playback-return'||name==='startup-failure'||name==='after-start-failure'||name==='episode-voice-fallback'||name==='benchmark'){
        const ok=await play();check('advancing-video',ok,playback);
        if(ok&&name==='episode-voice-fallback')check('same-episode-voice-reserve',playback.episode===3&&playback.voice==='Studio'&&playback.url===base+'Exact.webm',playback);
        if(ok&&name==='after-start-failure'){
          // Inject the documented fatal callback boundary only, not a real corrupted media event.
          const injected=await page.evaluate(()=>{const work=Lampa.Player.playdata();if(typeof work?.error!=='function')return false;work.error(work,()=>{});return true;});
          check('fatal-boundary-injected',injected,injected);if(injected){await wait(1500);check('after-start-reserve',await page.evaluate(()=>Lampa.Player.playdata()?.url==='https://media.test/B%20valid.webm'||Lampa.Player.playdata()?.url==='https://media.test/B valid.webm'),await page.evaluate(()=>Lampa.Player.playdata()?.url));}
        }
        if(ok&&name==='playback-return'){await page.evaluate(()=>Lampa.Player.close());await wait(250);const s=await capture();check('return-state',s.active==='flick'&&s.items.length===initial.items.length&&s.controller==='content',s);}
        if(name==='benchmark'){
          outcome.cold={firstMs:first,playback,ok,calls:calls.slice(),heap:await heap()};
          if(ok)await page.evaluate(()=>Lampa.Player.close());
          await page.evaluate(()=>{document.querySelectorAll('.flick-item').forEach(el=>el.setAttribute('data-regression-old','yes'));Lampa.Activity.backward();});
          await page.waitForFunction(()=>Lampa.Activity.active()?.component!=='flick');
          const startWarm=performance.now(), callOffset=calls.length;
          await open(card());
          // Do not observe a stale attached element left during an activity transition.
          await page.waitForFunction(()=>Lampa.Activity.active()?.component==='flick'&&document.querySelector('.flick-item:not([data-regression-old])')&&!document.querySelector('.flick-loading'));
          assert.ok(calls.slice(callOffset).some(x=>x.type==='route'&&x.responseT!==undefined),'new fixture response required');
          const warmFirst=Math.round(performance.now()-startWarm);
          const warmOk=await play(0,true);outcome.warm={firstMs:warmFirst,playback,ok:warmOk,calls:calls.slice(callOffset),heap:await heap()};
          check('warm-advancing-video',warmOk,playback);
        }
      }else if(name==='series-controls'){
        // Real nested Select filter contract. Select by subtitles/labels discovered from current Filter data.
        const filter=async type=>page.evaluate(type=>{
          const f=window.testFilter;const arr=f.get('filter');const row=arr.find(x=>x.stype===type);if(!row)return null;
          Lampa.Activity.active().activity.render().find('.filter--filter').trigger('hover:enter');return {title:row.title,items:row.items.map(x=>x.title)};
        },type);
        const selectFilter=async(type,label)=>{const f=await filter(type);if(!f)return false;await wait(100);if(!await choose(f.title))return false;await wait(100);return choose(label);};
        check('choose-season2',await selectFilter('season','Season 2'),await capture());await wait(400);
        const s=await capture();check('season2-request',calls.some(x=>x.path==='/season2'),s);
        check('choose-other-voice',await selectFilter('voice','Other'),await capture());await wait(400);
        check('voice-request',calls.some(x=>x.path==='/season2other'),await capture());
        const ok=await play(1);check('episode2-other',ok&&playback.episode===2&&playback.voice==='Other',playback);
      }
    }
    outcome.final=await capture();
  }catch(e){outcome.harnessError=e.stack||e.message;try{outcome.final=await capture();}catch{}}
  finally{
    releaseRoute();
    outcome={name,iteration,...outcome,firstMs:first,playback,checks,calls,errors,routeErrors};
    // Save cold playback before overwriting for warm: check detail retains cold playback.
    console.log('REGRESSION '+JSON.stringify(outcome));await page.close();
  }
  return outcome;
}
async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--disable-gpu','--autoplay-policy=no-user-gesture-required']});
  const results=[];
  try{
    const names=Object.keys(cases).filter(n=>!process.env.ONLY||process.env.ONLY.split(',').includes(n));
    const regular=names.filter(n=>n!=='benchmark');
    for(let i=0;i<regular.length;i+=3)results.push(...await Promise.all(regular.slice(i,i+3).map(n=>run(browser,n,cases[n]))));
    if(names.includes('benchmark'))for(let i=0;i<Number(process.env.BENCH_N||5);i++)results.push(await run(browser,'benchmark',cases.benchmark,i));
  }finally{await browser.close();}
  const summary={scenarios:results.length,checks:results.flatMap(x=>x.checks).length,targetFailures:results.flatMap(x=>x.checks).filter(x=>x.status==='TARGET_FAIL').length,harnessErrors:results.filter(x=>x.harnessError||x.routeErrors.length).length,uncaught:results.reduce((a,x)=>a+x.errors.length,0)};
  console.log('REGRESSION_SUMMARY '+JSON.stringify(summary));
  if(summary.harnessErrors||summary.uncaught||(process.env.STRICT==='1'&&summary.targetFailures))process.exitCode=1;
}
main().catch(e=>{console.error(e);process.exitCode=1;});
