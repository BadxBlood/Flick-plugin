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

async function scenario(browser, name, test) {
  const page = await browser.newPage({serviceWorkers:'block'});
  page.setDefaultTimeout(5800);
  const calls = [], errors = [];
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
      if (pathname === '/lite/events') return r.fulfill({headers,json:[source('Vibix','http://wtch.ch/lite/vibix')]});
      if (pathname === '/lite/vibix') return r.fulfill({headers,body:good,contentType:'text/html'});
      throw new Error('unexpected wtch endpoint');
    }
    if (!servers.includes(u.origin)) return r.abort();
    if (u.searchParams.has('account_email') || u.searchParams.has('cub_id')) errors.push('account disclosure');
    calls.push(u.host + pathname);
    const first = u.origin === servers[0];
    const json = data => r.fulfill({json:data, headers});
    const html = body => r.fulfill({body,headers,contentType:'text/html'});
    if (pathname === '/lite/events') {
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
    if (pathname === '/a') {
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
    await page.goto((name === 'wtch' ? 'http' : 'https')+'://lampa.test/');
    await page.waitForFunction(()=>window.appready);
    await wait(1200);
    await page.evaluate(n=>{
      if(n==='wtch') Lampa.Storage.set('flick_wtch','true');
      if(n==='metadata') Lampa.Api.sources.tmdb.external_imdb_id=(_,cb)=>cb('tt1234567');
      if(n==='history') Lampa.Storage.set('online_watched_last',{[Lampa.Utils.hash('Movie')]:{balanser_name:'VK',voice_name:'Movie'}});
      if(n==='external') for(const id of ['online_mod','online_mod','wtch','cinema']) {
        Lampa.Manifest.plugins={type:'video',component:id,name:id,onContextLauch:card=>window.openedCard=card.id};
      }
    },name);
    await page.addScriptTag({url:'/plugin.js'});
    await page.evaluate(serial => {
      const card = serial ? {name:'Show',original_name:'Show',number_of_seasons:2,id:22,source:'local'}
        : {title:'Movie',original_title:'Movie',id:33,source:'tmdb',runtime:100};
      const root = $('<div><div class="view--torrent"></div></div>').appendTo('body');
      const Filter = Lampa.Filter;
      Lampa.Filter = function(obj) { window.testFilter = new Filter(obj); return window.testFilter; };
      Lampa.Listener.send('full',{type:'complite',object:{activity:{render:()=>root}},data:{movie:card}});
      root.find('.flick--button').trigger('hover:enter');
    },name.startsWith('tv'));
    const click = ()=>page.evaluate(()=>$('.flick-item').first().trigger('hover:enter').length);
    if (name !== 'offline' && name !== 'empty' && name !== 'cancel') {
      await page.waitForSelector('.flick-item',{state:'attached'});
    }
    await test({page,calls,click,sockets:()=>sockets});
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
  assert.ok(await page.evaluate(()=>localStorage.flick_active_server));
}

async function suite() {
  const browser = await chromium.launch({executablePath:process.env.CHROME,
    args:['--disable-gpu','--autoplay-policy=no-user-gesture-required']});
  const tests = {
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
    external:async ({page})=>{
      assert.equal(await page.evaluate(()=>testFilter.get('sort').filter(x=>x.launch).length),3);
      await page.evaluate(()=>{
        $('.filter--sort').last().trigger('hover:enter');
        $('.selectbox-item__title').filter(function(){return $(this).text()==='Открыть в online_mod';}).last().closest('.selectbox-item').trigger('hover:enter');
      });
      assert.equal(await page.evaluate(()=>window.openedCard),33);
    },
    hd:async ctx=>{
      assert.equal(await ctx.page.locator('.flick-item__quality').innerText(),'1080p');
      await play(ctx);
      assert.ok(!ctx.calls.includes('/low.webm'));
    },
    metadata:play,
    wtch:async ctx=>{await play(ctx); assert.ok(ctx.calls.includes('wtch.ch/lite/vibix'));},
    quality:async ctx=>{await play(ctx);assert.ok(ctx.calls.includes('/hi.webm')); assert.ok(!ctx.calls.includes('rc.bwa.ad/b'));},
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
      assert.deepEqual(await ctx.page.evaluate(()=>testFilter.get('sort').map(x=>x.source)),['a']);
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
