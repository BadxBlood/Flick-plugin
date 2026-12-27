// Run from the repository root. See README for the offline fixtures.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(process.env.LAMPA_DIR);
const video = fs.readFileSync(process.env.TEST_VIDEO);
const servers = require('../servers.json').servers;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const source = (balanser, url, show = true) => ({balanser, name: balanser, url, show});
const item = (url, method = 'play', attr = '', voice = '') =>
  `<div class="videos__item" ${attr} data-json='${JSON.stringify({method, url, voice_name:voice})}'>Test</div>`;
const ok = 'https://media.test/video.webm';
const good = item(ok);
const wtchMenu = [['VideoHUB','cdnvideohub'], ['Filmix','fxapi'], ['Rezka','filmixrezka'],
  ['HDVB','hdvb'], ['Rutube','rutubemovie'], ['VK Видео','vkmovie'], ['Vibix','vibix']];
async function select(page, label, open=true) {
  await page.evaluate(({label,open})=>{
    if (open) $('.filter--sort').last().trigger('hover:enter');
    const row = $('.selectbox-item__title').filter(function(){return $(this).text()===label;}).last().closest('.selectbox-item');
    if (!row.length) throw Error('missing '+label+' in '+$('.selectbox-item__title').text());
    row.trigger('hover:enter');
  },{label,open});
}

async function scenario(browser, name, test) {
  const page = await browser.newPage({serviceWorkers:'block'});
  page.setDefaultTimeout(5800);
  const calls = [], errors = [], signatures = [];
  let sockets = 0, polls = 0;
  page.on('pageerror', e => errors.push(e.message));
  await page.routeWebSocket('**/*', ws => {
    if (!ws.url().startsWith('wss://z01.online/nws?')) return ws.close();
    const id = 'id' + ++sockets;
    ws.onMessage(() => ws.send(JSON.stringify({method:'RchRegistry', args:['local',id]})));
    ws.send(JSON.stringify({method:'Connected',args:[id]}));
  });
  await page.route('**/*', async r => {
    const u = new URL(r.request().url()), pathname = u.pathname;
    if (u.host === 'lampa.test') {
      if (pathname === '/plugin.js') return r.fulfill({path:'plugin.js'});
      const file = path.join(root, pathname === '/' ? 'index.html' : pathname);
      if (fs.existsSync(file) && /\.(js|html|css)$/.test(file)) return r.fulfill({path:file});
    }
    const headers = {'access-control-allow-origin':'*'};
    if (u.host === 'media.test') {
      calls.push(pathname);
      if (pathname !== '/video.webm') return r.fulfill({status:404,headers,body:'missing'});
      const start = Number(r.request().headers().range?.match(/\d+/)?.[0] || 0);
      return r.fulfill({status:206,body:video.subarray(start),contentType:'video/webm',
        headers:{...headers,'accept-ranges':'bytes','content-range':`bytes ${start}-${video.length-1}/${video.length}`}});
    }
    if (u.host === 'wtch.ch') {
      calls.push(u.host+pathname);
      if (pathname === '/externalids') {
        if (name==='jurassic') assert.equal(u.searchParams.get('imdb_id'),'tt0369610');
        return r.fulfill({headers,json:{imdb_id:'tt0369610',kinopoisk_id:'594554'}});
      }
      if (name === 'jurassic' || name === 'absent') {
        if (u.searchParams.get('kinopoisk_id') !== '594554' && !pathname.endsWith('/video')) errors.push('missing KP');
        if (pathname === '/lite/events') return r.fulfill({headers,json:wtchMenu.slice(name==='absent'?1:0)
          .map(([name,balanser])=>({name,balanser,url:'http://wtch.ch/lite/'+balanser}))});
        if (pathname.endsWith('/video')) return r.fulfill({headers,json:{url:ok}});
        return r.fulfill({headers,contentType:'text/html',body:item('http://wtch.ch'+pathname+'/video','call')});
      }
      if (pathname === '/lite/events') return r.fulfill({headers,json:[source('Vibix','http://wtch.ch/lite/vibix')]});
      if (pathname === '/lite/vibix') return r.fulfill({headers,body:good,contentType:'text/html'});
      throw new Error('unexpected wtch endpoint');
    }
    if (u.origin === 'http://z01.online') {
      calls.push(u.origin+pathname);
      if (name!=='zhttp') errors.push('unexpected HTTP');
      if (pathname==='/lite/events') return r.fulfill({headers,json:{life:true,memkey:'j'}});
      if (pathname==='/lifeevents') return r.fulfill({headers,json:{ready:true,online:[source('VideoHUB','/lite/cdnvideohub')]}});
      if (pathname==='/lite/cdnvideohub') return r.fulfill({headers,body:good,contentType:'text/html'});
      return r.abort();
    }
    if (!servers.includes(u.origin)) return r.abort();
    if (u.searchParams.has('account_email') || u.searchParams.has('cub_id')) errors.push('account disclosure');
    calls.push(u.host + pathname);
    signatures.push(u.href);
    const first = u.origin === servers[0];
    const json = data => r.fulfill({json:data, headers});
    const html = body => {
      // Recovery fixtures explicitly establish same content and audio; old unverified cross-route auto-play no longer allowed.
      if (['fatal','no-url','tv-exact','tv-fail','tv-stop','tv-voice'].includes(name)) body=body.replace(/data-json='([^']+)'/g,(_,raw)=>{
        const j=JSON.parse(raw); j.imdb_id='tt0000033'; j.audio_language='ru'; if(!j.voice_name) j.voice_name='Studio';
        return "data-json='"+JSON.stringify(j)+"'";
      });
      return r.fulfill({body,headers,contentType:'text/html'});
    };
    if (pathname === '/externalids') {
      if (['directory','promote','timeout','jurassic','absent'].includes(name)) return json({imdb_id:'tt0369610',kinopoisk_id:'594554'});
      return json({});
    }
    if (first && pathname==='/lite/events' && !u.searchParams.has('title')) {
      if (name==='timeout') return r.fulfill({status:504,headers});
      if (!['directory','promote'].includes(name)) return json([]);
      if (!u.searchParams.has('kinopoisk_id')) return json([]); // Stage 6.2: initial directory precedes enrichment
      if (u.searchParams.get('kinopoisk_id') !== '594554') errors.push('directory KP');
      return json([source('CDNVideoHub','/lite/cdnvideohub'),source('HDVB','/lite/hdvb'),
        source('Rutube','/lite/rutubemovie'),source('LordFilm','/lite/lordfilm'),
        source('Bad','https://other.invalid/lite/fake'),source('Hidden','/lite/hidden',false)]);
    }
    if (first && pathname==='/lite/cdnvideohub') {
      if (name==='absent') return html('');
      if (!u.searchParams.has('kinopoisk_id')) return html(''); // before late enrichment, fixture has no matching content
      if (u.searchParams.get('kinopoisk_id') !== '594554') errors.push('query KP');
      return html(good);
    }
    if (pathname === '/lite/events') {
      if (name==='zhttp') return json([]);
      if (['directory','timeout'].includes(name)) return json(first?[]:[source('Filmix','/b')]);
      if (name==='promote') {
        if (!first) return json([]);
        await wait(180);
        return json([source('VideoHUB','/lite/cdnvideohub')]);
      }
      if (['jurassic','absent'].includes(name)) return json(first?[]:[source('Filmix','/b'),source('VK Video','/vk')]);
      if (name==='aliases') return json(first ? [source('VideoHUB','http://z01.online/lite/a'),source('RuTube','/ru')] :
        [source('CDNVideoHub','/b'),source('rutubemovie','/rutube')]);
      if (name === 'metadata' && u.searchParams.get('imdb_id') !== 'tt1234567') errors.push('missing imdb');
      if (name === 'wtch') return json([]);
      if (name === 'offline' || (first && name === 'server')) return r.fulfill({status:503,headers});
      if (name === 'poll' && first) return json({life:true,memkey:'test'});
      if (!first && ['poll','empty','rch','cancel'].includes(name)) return json([]);
      if (!first && name !== 'server') await wait(180);
      if (page.isClosed()) return;
      if (first) return json([source('A','/a'),source('alias','/a'),source('Hidden','/hidden',false),
        source('Bad','http://z01.online/unsafe'),source('Offsite','https://other.invalid/query')]);
      return json([source(name === 'mirror' ? 'a' : 'B','/b')]);
    }
    if (pathname === '/lifeevents') return json({ready: ++polls === 2, online:[source('A','/a',polls === 2)]});
    if (pathname === '/lite/a') return html(good);
    if (pathname === '/a') {
      if(name==='late-metadata'&&u.searchParams.get('imdb_id')==='tt1234567')return html(item('https://media.test/video.webm').replace('>Test<','>1080p<'));
      if (name === 'mirror' || name === 'empty') return html('<html>nothing</html>');
      if (name === 'cancel') await wait(650);
      if (name === 'hd') return html(item('https://media.test/low.webm').replace('>Test<','>480p<'));
      if (name === 'blocked') return html(item('https://media.test/blocked.webm').replace('>Test<','>Заблокировано правообладателем!<'));
      if (name === 'quality') return html(`<div class="videos__item" data-json='${JSON.stringify({method:'play',url:'https://media.test/hi.webm',quality:{'720p':ok}})}'>Test</div>`);
      if (name === 'tv-fail' || name === 'tv-stop') return html(item('https://media.test/missing.webm','play','s="2" e="3"','Studio'));
      if (name === 'fatal') return html(item('https://media.test/missing.webm'));
      if (name === 'no-url') return html(item('/resolve','call'));
      if (name === 'rch' && !u.searchParams.has('nws_id')) return json({rch:true,nws:'wss://z01.online/nws'});
      if (name === 'rch') return html(item('/resolve','call'));
      if (name.startsWith('tv')) return html(item('/resolve','call','s="2" e="3"','Studio'));
      return html(good+good);
    }
    if (pathname === '/resolve') {
      if (name === 'rch') return json(u.searchParams.get('nws_id') === 'id2' ? {url:ok} : {rch:true,nws:'wss://z01.online/nws'});
      return json({});
    }
    if (pathname === '/b') {
      if (name === 'hd') return html(good.replace('>Test<','>1080p<'));
      if (name === 'manual' || name === 'tv-fail') return html('<div></div>');
      if (name === 'tv-stop') await wait(850);
      if (name.startsWith('tv')) return html(item('https://media.test/wrong.webm','play','s="2" e="2"','Studio') +
        item(ok,'play','s="2" e="3"',name === 'tv-voice' ? 'Other' : 'Studio'));
      return html(good);
    }
    return r.abort();
  });
  await page.addInitScript(() => { localStorage.language='ru';localStorage.account_email='test@example.invalid'; });
  try {
    await page.goto((['wtch','jurassic','absent','decline','zhttp','private'].includes(name) ? 'http' : 'https')+'://lampa.test/');
    await page.waitForFunction(()=>window.appready);
    await wait(1200);
    if (name==='mod' && process.env.MOD_FIXTURE) await page.addScriptTag({path:process.env.MOD_FIXTURE});
    if (name==='mod' && process.env.MOD_FIXTURE) assert.ok(await page.evaluate(()=>!!Lampa.Component.get('online_mod')));
    await page.evaluate(n=>{
      if(n==='zhttp') Lampa.Storage.set('flick_z01_http','true');
      if(n==='private') Lampa.Storage.set('flick_custom_server','https://rc.bwa.ad');
      if(n==='mod') Lampa.Storage.set('online_mod_balanser','filmix');
      if(n==='mod' && !Lampa.Component.get('online_mod')) {
        Lampa.Component.add('online_mod',function(){
          this.create=()=>{this.search();return $('<div/>');};
          this.changeBalanser=id=>{Lampa.Storage.set('online_mod_balanser',id);this.search();};
          this.search=()=>{window.searches=(window.searches||[]).concat(Lampa.Storage.get('online_mod_balanser','other'));};
          this.start=this.destroy=()=>{};
        });
        Lampa.Manifest.plugins={type:'video',component:'online_mod',version:'10.10.2026',name:'Online MOD',
          onContextLauch:movie=>Lampa.Activity.push({movie,component:'online_mod',title:'Online MOD'})};
      }
      if(n==='wtch') Lampa.Storage.set('flick_wtch','true');
      if(n==='metadata') Lampa.Api.sources.tmdb.external_imdb_id=(_,cb)=>cb('tt1234567');
      if(n==='late-metadata') Lampa.Api.sources.tmdb.external_imdb_id=(_,cb)=>setTimeout(()=>cb('tt1234567'),1500);
      if(n==='diagnostics') Lampa.Storage.set('flick_diagnostics','true');
      if(n==='history') Lampa.Storage.set('online_watched_last',{[Lampa.Utils.hash('Movie')]:{balanser_name:'VK',voice_name:'Movie'}});
      if(n==='external') for(const id of ['online_mod','online_mod','wtch','cinema']) {
        Lampa.Manifest.plugins={type:'video',component:id,name:id,onContextLauch:card=>window.openedCard=card.id};
      }
    },name);
    await page.addScriptTag({url:'/plugin.js'});
    await page.evaluate(name => {
      const serial = name.startsWith('tv');
      const card = serial ? {name:'Show',original_name:'Show',number_of_seasons:2,id:22,source:'local'}
        : {title:'Movie',original_title:'Movie',id:33,source:'tmdb',runtime:100};
      if (['fatal','no-url','tv-exact','tv-fail','tv-stop','tv-voice'].includes(name)) card.imdb_id='tt0000033';
      if (['jurassic','absent','directory','promote','timeout'].includes(name)) Object.assign(card,{id:135397,imdb_id:'tt0369610',
        title:'Мир юрского периода',original_title:'Jurassic World',release_date:'2015-06-11',original_language:'en'});
      const root = $('<div><div class="view--torrent"></div></div>').appendTo('body');
      const Filter = Lampa.Filter;
      Lampa.Filter = function(obj) { window.testFilter = new Filter(obj); return window.testFilter; };
      Lampa.Listener.send('full',{type:'complite',object:{activity:{render:()=>root}},data:{movie:card}});
      root.find('.flick--button').trigger('hover:enter');
    },name);
    const click = ()=>page.evaluate(()=>$('.flick-item').first().trigger('hover:enter').length);
    if (name !== 'offline' && name !== 'empty' && name !== 'cancel') {
      await page.waitForSelector('.flick-item',{state:'attached'});
    }
    await test({page,calls,signatures,click,sockets:()=>sockets});
    assert.deepEqual(errors,[]);
    console.log('PASS', name);
  } catch(e) {
    console.error(name, calls, errors, await page.evaluate(()=>document.body.innerText.slice(-250)));
    throw e;
  } finally { await page.close(); }
}

async function play({page,click}) {
  await click();
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('video')).some(v=>v.currentTime>0.15));
  await page.waitForFunction(()=>Lampa.Player.playdata()?.flickPlayback?.level>=4&&localStorage.flick_active_server);
}

async function suite() {
  const browser = await chromium.launch({executablePath:process.env.CHROME,
    args:['--disable-gpu','--autoplay-policy=no-user-gesture-required']});
  const tests = {
    directory:async ctx=>{
      const {page,calls}=ctx;
      await page.waitForFunction(()=>testFilter.get('sort').some(x=>x.source==='lordfilm'));
      assert.deepEqual(await page.evaluate(()=>testFilter.get('sort').filter(x=>x.manual).map(x=>x.source).sort()),[]);
      await page.waitForFunction(()=>JSON.parse(document.querySelector('.filter--sort').getAttribute('data-flick-search')).state!=='pending');
      assert.ok(!calls.some(x=>x.startsWith('wtch.ch')));
      assert.ok(calls.includes('z01.online/lite/cdnvideohub'));
      await select(page,'VideoHUB');
      await page.waitForFunction(()=>testFilter.get('sort').some(x=>x.selected&&x.source==='cdnvideohub'&&!x.manual));
      await page.waitForSelector('.flick-item');
      await play(ctx);
    },
    timeout:async ({page,calls})=>{
      await page.waitForFunction(()=>testFilter.get('sort').some(x=>x.source==='cdnvideohub'));
      assert.equal(await page.evaluate(()=>testFilter.get('sort').filter(x=>x.manual).length),3);
      assert.ok(!calls.includes('z01.online/lite/cdnvideohub'));
    },
    promote:async ctx=>{
      assert.equal(await ctx.page.evaluate(()=>testFilter.get('sort').filter(x=>x.source==='cdnvideohub').length),1);
      const probes=ctx.signatures.filter(x=>new URL(x).pathname==='/lite/cdnvideohub');
      assert.equal(probes.length,new Set(probes).size,'no duplicate identical provider request');
      assert.ok(probes.some(x=>new URL(x).searchParams.get('kinopoisk_id')==='594554'));
      await play(ctx);
    },
    jurassic:async ctx=>{
      const {page,calls}=ctx;
      assert.ok(!calls.some(x=>x.startsWith('wtch.ch')));
      await select(page,'VideoHUB');
      assert.ok(!calls.some(x=>x.startsWith('wtch.ch')));
      await select(page,'Подключить и искать',false);
      await page.waitForFunction(()=>testFilter.get('sort').some(x=>x.source==='cdnvideohub'&&x.selected));
      await page.waitForSelector('.flick-item',{state:'attached'});
      assert.deepEqual(await page.evaluate(()=>testFilter.get('sort').map(x=>x.source).sort()),
        ['cdnvideohub','filmix','hdvb','rezka','rutubemovie','vibix','vkmovie']);
      assert.ok(calls.includes('wtch.ch/lite/cdnvideohub'));
      for(const title of ['HDVB','Rutube']) {
        await select(page,title);
        await page.waitForSelector('.flick-item',{state:'attached'});
        assert.equal(await page.locator('.filter--sort > div').last().textContent(),title);
      }
      assert.ok(calls.includes('wtch.ch/lite/hdvb'));
      await play(ctx);
      assert.ok(calls.includes('wtch.ch/lite/rutubemovie/video'));
    },
    absent:async ({page,calls})=>{
      await select(page,'VideoHUB');
      await select(page,'Подключить и искать',false);
      await page.waitForSelector('.flick-empty',{state:'attached'});
      assert.ok(!calls.includes('wtch.ch/lite/cdnvideohub'));
      assert.equal(await page.locator('.filter--sort > div').last().textContent(),'VideoHUB');
    },
    decline:async ({page,calls})=>{
      await select(page,'HDVB');
      await select(page,'Отменить',false);
      assert.ok(!calls.some(x=>x.startsWith('wtch.ch')));
      assert.equal(await page.locator('.filter--sort > div').last().textContent(),'A');
    },
    private:async ({page,calls})=>{
      assert.equal(await page.evaluate(()=>testFilter.get('sort').length),1);
      assert.deepEqual(calls,['rc.bwa.ad/lite/events','rc.bwa.ad/b']);
    },
    aliases:async ({page})=>{
      await wait(300);
      assert.deepEqual(await page.evaluate(()=>testFilter.get('sort').filter(x=>!x.manual).map(x=>x.source).sort()),['cdnvideohub','rutubemovie']);
    },
    zhttp:async ctx=>{await play(ctx);assert.ok(ctx.calls.includes('http://z01.online/lite/cdnvideohub'));},
    mod:async ctx=>{
      const {page}=ctx;
      const before=await page.evaluate(()=>({pref:localStorage.online_mod_balanser,
        entries:testFilter.get('sort').map(x=>({source:x.source,title:x.title,launch:!!x.launch,mod:!!x.mod})),
        active:Lampa.Activity.active().component}));
      assert.equal(before.active,'flick');
      assert.ok(before.entries.every(x=>!x.launch&&!x.mod));
      assert.ok(!before.entries.some(x=>x.title==='Lumex'));
      await select(page,'A');
      await page.waitForSelector('.flick-item',{state:'attached'});
      await play(ctx);
      assert.equal(await page.evaluate(()=>localStorage.online_mod_balanser),before.pref);
      assert.equal(await page.evaluate(()=>window.searches),undefined);
      assert.equal(await page.evaluate(()=>Lampa.Activity.active().component),'flick');
    },
    manual:async ({page})=>{
      await page.waitForFunction(()=>testFilter.get('sort').some(x=>x.source==='b'));
      await page.evaluate(()=>{
        $('.filter--sort').last().trigger('hover:enter');
        $('.selectbox-item__title').filter(function(){return $(this).text()==='B';}).last().closest('.selectbox-item').trigger('hover:enter');
      });
      await page.waitForSelector('.flick-empty',{state:'attached'});
      assert.equal(await page.locator('.filter--sort > div').last().textContent(),'B');
      assert.equal(await page.evaluate(()=>testFilter.get('sort').find(x=>x.selected).source),'b');
      assert.equal(await page.locator('.flick-item').count(),0);
      await page.evaluate(()=>{
        $('.filter--sort').last().trigger('hover:enter');
        $('.selectbox-item__title').filter(function(){return $(this).text()==='A';}).last().closest('.selectbox-item').trigger('hover:enter');
      });
      await page.waitForSelector('.flick-item',{state:'attached'});
      assert.equal(await page.locator('.filter--sort > div').last().textContent(),'A');
    },
    history:async ({page})=>{
      assert.match(await page.locator('.flick-watched').innerText(),/Последний просмотр.*VK/s);
      assert.equal(await page.locator('.filter--sort > div').last().textContent(),'A');
    },
    blocked:async ctx=>{
      assert.equal(await ctx.page.evaluate(()=>testFilter.get('sort').find(x=>x.selected).source),'b');
      assert.match(await ctx.page.evaluate(()=>testFilter.get('sort').find(x=>x.source==='a').subtitle),/правообладателем/);
      await play(ctx);
      assert.ok(!ctx.calls.includes('/blocked.webm'));
    },
    external:async ctx=>{
      const {page}=ctx;
      assert.equal(await page.evaluate(()=>testFilter.get('sort').filter(x=>x.launch||x.mod).length),0);
      await page.evaluate(()=>$('.filter--sort').last().trigger('hover:enter'));
      assert.ok(!await page.evaluate(()=>$('.selectbox-item__title').toArray().some(x=>/Открыть в|Online MOD/i.test(x.textContent))));
      await page.evaluate(()=>Lampa.Select.close());
      await play(ctx);
      assert.equal(await page.evaluate(()=>window.openedCard),undefined);
      assert.equal(await page.evaluate(()=>Lampa.Activity.active().component),'flick');
    },
    hd:async ctx=>{
      await ctx.page.waitForFunction(()=>document.querySelector('.flick-item__quality')?.textContent==='1080p');
      await play(ctx);
      assert.ok(!ctx.calls.includes('/low.webm'));
    },
    metadata:play,
    'late-metadata':async ctx=>{
      await ctx.page.waitForFunction(()=>JSON.parse(document.querySelector('.filter--sort').getAttribute('data-flick-search')).state!=='pending');
      assert.ok(ctx.calls.filter(x=>x==='z01.online/a').length>=2,'same route re-queried with late ID');
      await play(ctx);
    },
    diagnostics:async ctx=>{
      await play(ctx);
      await ctx.page.waitForFunction(()=>Lampa.Player.playdata()?.flickPlayback?.level===5);
      await ctx.page.evaluate(()=>Lampa.Player.close());
      const report=await ctx.page.evaluate(async()=>{
        Lampa.Settings.create('flick');
        let captured;
        const old=URL.createObjectURL,click=HTMLAnchorElement.prototype.click;
        URL.createObjectURL=b=>{captured=b;return 'blob:fixture';};HTMLAnchorElement.prototype.click=function(){};
        Lampa.Settings.render().find('[data-name="flick_diag_export"]').trigger('hover:enter');
        URL.createObjectURL=old;HTMLAnchorElement.prototype.click=click;
        return captured?await captured.text():null;
      });
      assert.ok(report,'JSON export');const data=JSON.parse(report);
      assert.ok(data.reports.some(r=>r.routeSummary.some(x=>x&&x.level===5)));
      assert.ok(!report.includes('media.test')&&!report.includes('tt0000033'));
    },
    wtch:async ctx=>{await play(ctx); assert.ok(ctx.calls.includes('wtch.ch/lite/vibix'));},
    quality:async ctx=>{await ctx.page.waitForFunction(()=>JSON.parse(document.querySelector('.filter--sort').getAttribute('data-flick-search')).state!=='pending'); assert.ok(ctx.calls.includes('rc.bwa.ad/b')); await play(ctx);assert.ok(ctx.calls.includes('/hi.webm'));},
    'tv-fail':async ({page,click})=>{
      await click();
      await page.waitForSelector('.flick-recovery',{state:'attached'});
      assert.equal(await page.locator('.flick-item').count(),1);
      assert.equal(await page.evaluate(()=>Lampa.Player.opened()),false);
    },
    'tv-stop':async ({page,click,calls})=>{
      await click();
      for(let i=0;i<60&&!calls.includes('rc.bwa.ad/b');i++) await wait(50);
      assert.ok(calls.includes('rc.bwa.ad/b'));
      assert.ok(await page.evaluate(()=>Lampa.Player.opened()));
      await page.evaluate(()=>Lampa.Player.close());
      await wait(1150);
      assert.ok(!calls.includes('/video.webm'));
    },
    mirror: async ctx => {
      assert.deepEqual(await ctx.page.evaluate(()=>testFilter.get('sort').filter(x=>!x.manual).map(x=>x.source)),['a']);
      assert.equal(ctx.calls.filter(x=>x.endsWith('/a')).length,1);
      assert.ok(ctx.calls.includes('rc.bwa.ad/b'));
      await play(ctx);
    },
    server: play, poll:play, 'no-url':play, fatal:play,
    'tv-exact':async ctx=>{await play(ctx);assert.ok(!ctx.calls.includes('/wrong.webm'));},
    'tv-voice':async ({page,click,calls})=>{
      await click();
      await page.waitForFunction(()=>$('.flick-item').length===2);
      await wait(300);
      assert.ok(!calls.some(x=>x.endsWith('.webm')));
    },
    rch:async ctx=>{await play(ctx);assert.equal(ctx.sockets(),2);},
    empty:async ({page,calls})=>{
      await page.waitForSelector('.flick-empty__btn',{state:'attached'});
      assert.equal(calls.filter(s=>s.endsWith('/a')).length,1);
      assert.ok(!calls.some(x=>x.endsWith('/hidden')));
    },
    offline:async ({page})=>{
      await page.waitForSelector('.flick-empty__btn',{state:'attached'});
      assert.match(await page.locator('.flick-empty__title').innerText(),/серверу/);
    },
    cancel:async ({page,calls})=>{
      await page.waitForSelector('.flick-loading',{state:'attached'});
      await page.evaluate(()=>Lampa.Activity.backward());
      await wait(900);
      assert.equal(await page.locator('.flick-item').count(),0);
      assert.ok(!calls.includes('/video.webm'));
    },
    settings:async ({page})=>{
      assert.equal(await page.locator('.flick-item').count(),1);
      await page.evaluate(()=>{
        Lampa.Settings.create('flick');
        Lampa.Input.edit=(_,done)=>done('one.test, https://two.test/, one.test');
        Lampa.Settings.render().find('[data-name="flick_custom_server"]').trigger('hover:enter');
      });
      assert.equal(await page.evaluate(()=>localStorage.flick_custom_server),'https://one.test, https://two.test');
    }
  };
  try {
    const entries = Object.entries(tests).filter(([key])=>!process.env.ONLY || process.env.ONLY.split(',').includes(key));
    let failures = 0;
    for (let i=0;i<entries.length;i+=3) {
      const results = await Promise.allSettled(entries.slice(i,i+3).map(([name,test])=>scenario(browser,name,test)));
      results.filter(r=>r.status==='rejected').forEach(r=>{failures++; console.error(r.reason);});
    }
    assert.equal(failures,0);
  } finally {await browser.close();}
}
suite().catch(e=>{console.error(e);process.exitCode=1;});
