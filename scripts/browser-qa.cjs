'use strict';

// Local manual fixture for the built-in browser. The Lampa files and silent
// video are supplied separately; this server never proxies web requests.
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const base = path.resolve(__dirname, '..');
const assets = path.resolve(process.env.FLICK_QA_ASSETS || path.join(base, '.local-qa'));
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.webm': 'video/webm', '.json': 'application/json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2'
};
const fixtureOrigin = 'https://flick-fixture.invalid';
const worker = `
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin === self.location.origin) return;
  const headers = {'Content-Type': 'application/json'};
  if (url.origin !== ${JSON.stringify(fixtureOrigin)}) {
    event.respondWith(Promise.resolve(Response.error()));
  } else if (url.pathname === '/lite/events') {
    event.respondWith(Promise.resolve(new Response(JSON.stringify([
      {name:'Fixture',balanser:'Fixture',url:'/list',show:true}
    ]), {headers})));
  } else if (url.pathname === '/list') {
    const data = {method:'play',url:url.origin+'/video.webm',imdb_id:'tt0000033',
      voice_name:'Fixture Studio',audio_language:'ru',quality:{'2160p':url.origin+'/video.webm'}};
    event.respondWith(Promise.resolve(new Response(
      '<div class="videos__item" data-json=\\''+JSON.stringify(data)+'\\'>Fixture</div>',
      {headers:{'Content-Type':'text/html'}})));
  } else if (url.pathname === '/video.webm') {
    const range = event.request.headers.get('range');
    event.respondWith(fetch('/test.webm', range ? {headers:{range}} : {}));
  } else {
    event.respondWith(Promise.resolve(new Response('{}',{headers})));
  }
});`;

const page = `<!doctype html><meta charset="utf-8"><title>Flick — local browser QA</title>
<h1>Flick — локальная проверка</h1>
<p>Синтетическая карточка и немой ролик 320×180. Внешняя сеть отключена.</p>
<ul>${['3.3.1', '3.5.5'].flatMap(version => ['baseline', 'current'].map(build =>
  `<li><a href="/${version}/${build}/">Lampa ${version} · ${build}</a></li>`)).join('')}</ul>`;

const launcher = `
(async function () {
  await navigator.serviceWorker.register('/fixture-worker.js');
  await navigator.serviceWorker.ready;
  if (!navigator.serviceWorker.controller) await new Promise(resolve => {
    navigator.serviceWorker.addEventListener('controllerchange', resolve, {once:true});
  });
  while (!window.appready) await new Promise(resolve => setTimeout(resolve, 50));
  Lampa.Storage.set('flick_custom_server', ${JSON.stringify(fixtureOrigin)});
  Lampa.Storage.set('flick_diagnostics','true');
  Lampa.Storage.set('player','inner');
  const script = document.createElement('script');
  script.src = './flick.js';
  document.head.appendChild(script);
  await new Promise((resolve,reject) => { script.onload=resolve; script.onerror=reject; });
  const bar = $('<div>').css({position:'fixed',top:0,right:0,zIndex:10000});
  $('<button>').text('Открыть тестовую карточку Flick').appendTo(bar).on('click',function () {
    const card = $('<div><div class="view--torrent"></div></div>');
    Lampa.Listener.send('full',{type:'complite',object:{activity:{render:()=>card}},data:{
      movie:{id:33,title:'Fixture',original_title:'Fixture',source:'local',imdb_id:'tt0000033'}
    }});
    card.find('.flick--button').trigger('hover:enter');
    bar.remove();
  });
  bar.appendTo('body');
})().catch(error => document.body.append('Flick QA: '+error.message));`;

function send(res, status, type, body, headers = {}) {
  res.writeHead(status, {'Content-Type':type, 'Cache-Control':'no-store', ...headers});
  res.end(body);
}

http.createServer((req, res) => {
  const raw = new URL(req.url, 'http://localhost').pathname;
  const csp = "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self' " + fixtureOrigin + "; media-src 'self' blob: " + fixtureOrigin;
  if (raw === '/') return send(res, 200, mime['.html'], page, {'Content-Security-Policy':csp});
  if (raw === '/fixture-worker.js') return send(res, 200, mime['.js'], worker);
  if (raw === '/launcher.js') return send(res, 200, mime['.js'], launcher);
  if (raw === '/test.webm') {
    const video = fs.readFileSync(path.join(assets, 'test.webm'));
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
    if (!range) return send(res, 200, mime['.webm'], video, {'Accept-Ranges':'bytes'});
    const start = Number(range[1]);
    const end = range[2] ? Math.min(Number(range[2]), video.length - 1) : video.length - 1;
    if (start > end) return send(res, 416, mime['.webm'], '', {'Content-Range':`bytes */${video.length}`});
    return send(res, 206, mime['.webm'], video.subarray(start, end + 1), {
      'Accept-Ranges':'bytes', 'Content-Range':`bytes ${start}-${end}/${video.length}`
    });
  }
  const route = /^\/(3\.3\.1|3\.5\.5)\/(baseline|current)\/(.*)$/.exec(raw);
  if (route) {
    const [, version, build, relative] = route;
    const root = path.join(assets, `lampa-${version}`);
    const file = path.resolve(root, relative || 'index.html');
    if (relative === 'flick.js') {
      const bundle = build === 'baseline' ? path.join(assets, 'baseline.js') : path.join(base, 'plugin.js');
      return send(res, 200, mime['.js'], fs.readFileSync(bundle));
    }
    if (file.startsWith(root + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) {
      const type = mime[path.extname(file)] || 'application/octet-stream';
      if (file === path.join(root, 'index.html')) {
        return send(res, 200, type, fs.readFileSync(file, 'utf8').replace('</body>', '<script src="/launcher.js"></script></body>'),
          {'Content-Security-Policy':csp});
      }
      return send(res, 200, type, fs.readFileSync(file));
    }
  }
  send(res, 404, 'text/plain', 'Not found');
}).listen(Number(process.env.PORT || 8763), '127.0.0.1', () => {
  console.log('Flick browser QA: http://127.0.0.1:' + (process.env.PORT || 8763));
});
