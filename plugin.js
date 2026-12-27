/**
 * Flick 0.3.0 — Lampa Online Plugin
 * Multi-server Lampac client
 */
(function () {
  'use strict';

  // ============================================================
  // POLYFILLS (for old Tizen/WebOS)
  // ============================================================
  if (!Array.prototype.find) {
    Array.prototype.find = function (cb) {
      for (var i = 0; i < this.length; i++) if (cb(this[i], i, this)) return this[i];
    };
  }
  if (!Array.prototype.findIndex) {
    Array.prototype.findIndex = function (cb) {
      for (var i = 0; i < this.length; i++) if (cb(this[i], i, this)) return i;
      return -1;
    };
  }

  // Internal domain records. No Lampa, DOM, transport, permission or matching policy.
  // Transitional legacy projections preserve v0.3.0's exact consumer record shapes.
  var FlickModels = (function () {
    var statuses = ['pending', 'available', 'not_found', 'timeout', 'network_error',
      'access_denied', 'restricted', 'invalid_response', 'parse_error',
      'identity_mismatch', 'unsupported', 'cancelled', 'playback_error'];

    function key(value, name) {
      if (typeof value !== 'string' || !value) throw new TypeError(name + ' must be a non-empty string');
      return value;
    }
    function optional(value) { return value === undefined || value === null ? null : value; }
    function integer(value, name, minimum) {
      if (typeof value !== 'number' || !isFinite(value) || Math.floor(value) !== value || value < minimum)
        throw new TypeError(name + ' must be an integer >= ' + minimum);
      return value;
    }

    function ContentIdentity(namespace, id, kind, details) {
      if (kind !== 'movie' && kind !== 'series') throw new TypeError('Unknown content kind');
      details = details || {};
      return { namespace: key(namespace, 'namespace'), id: key(id, 'content id'), kind: kind,
        imdbId: optional(details.imdbId), kinopoiskId: optional(details.kinopoiskId),
        title: optional(details.title), year: optional(details.year) };
    }
    function Provider(id, name) {
      // A catalog label is a logical identifier, not proof of ownership or authorization.
      return { id: key(id, 'provider id'), name: key(name, 'provider name') };
    }
    function Server(id, baseUrl) {
      return { id: key(id, 'server id'), baseUrl: key(baseUrl, 'server base URL') };
    }
    function Route(id, providerId, serverId, endpoint, rch, manual) {
      return { id: key(id, 'route id'), providerId: key(providerId, 'provider id'),
        serverId: key(serverId, 'server id'), endpoint: key(endpoint, 'route endpoint'), rch: !!rch, manual: !!manual };
    }
    function Episode(id, contentId, season, number) {
      return { id: key(id, 'episode id'), contentId: key(contentId, 'content id'),
        season: integer(season, 'season', 0), number: integer(number, 'episode', 1) };
    }
    function AudioTrack(id, providerId, name, language) {
      return { id: key(id, 'audio id'), providerId: key(providerId, 'provider id'),
        name: key(name, 'audio name'), language: optional(language) };
    }
    function StreamCandidate(id, routeId, contentId, details) {
      details = details || {};
      return { id: key(id, 'candidate id'), routeId: key(routeId, 'route id'), contentId: key(contentId, 'content id'),
        episodeId: optional(details.episodeId), audioTrackId: optional(details.audioTrackId),
        url: optional(details.url), claimedHeight: optional(details.claimedHeight),
        measuredHeight: optional(details.measuredHeight), codec: optional(details.codec),
        expiresAt: optional(details.expiresAt) };
    }
    function PlaybackSession(id, activityId, candidateId, generation) {
      return { id: key(id, 'playback id'), activityId: key(activityId, 'activity id'),
        candidateId: key(candidateId, 'candidate id'), generation: integer(generation, 'generation', 0) };
    }
    function SearchResult(routeId, status, items, evidence) {
      if (statuses.indexOf(status) < 0) throw new TypeError('Unknown result status');
      if (!Array.isArray(items)) throw new TypeError('Result items must be an array');
      if (status === 'available' ? !items.length : items.length) throw new TypeError('Items incompatible with result status');
      if (status === 'not_found' && evidence !== 'explicit_absence') throw new TypeError('Absence requires explicit evidence');
      return { routeId: key(routeId, 'route id'), status: status, items: items.slice(), evidence: optional(evidence) };
    }

    function legacyProvider(provider) { return { name: provider.name, routes: [] }; }
    function legacyRoute(route, server) {
      // Existing route.id means provider ID, and server is the base URL.
      // Keep that projection only at the legacy boundary; canonical fields are distinct.
      return { id: route.providerId, url: route.endpoint, server: server.baseUrl, rch: route.rch, manual: route.manual };
    }
    function bindAdapter(id, operations, resultContract) {
      var names = ['discovery', 'enumeration', 'resolution', 'validation'];
      var adapter = { id: key(id, 'adapter id'), resultContract: key(resultContract, 'result contract'), capabilities: {} };
      names.forEach(function (name) {
        var op = operations[name];
        if (op !== undefined && typeof op !== 'function') throw new TypeError('Invalid adapter operation: ' + name);
        adapter.capabilities[name] = typeof op === 'function';
        if (adapter.capabilities[name]) adapter[name] = op;
      });
      return adapter;
    }

    return { ContentIdentity: ContentIdentity, Provider: Provider, Server: Server, Route: Route,
      SearchResult: SearchResult, Episode: Episode, AudioTrack: AudioTrack,
      StreamCandidate: StreamCandidate, PlaybackSession: PlaybackSession,
      statuses: function () { return statuses.slice(); }, legacyProvider: legacyProvider,
      legacyRoute: legacyRoute, bindAdapter: bindAdapter };
  }());

  // ============================================================
  // CONFIG
  // ============================================================
  var PLUGIN_NAME    = 'Flick';
  var PLUGIN_VERSION = '0.3.4';
  var COMPONENT_ID   = 'flick';
  var STORAGE_CUSTOM = 'flick_custom_server';

  var DEFAULT_SERVERS = ['https://z01.online', 'https://rc.bwa.ad'];

  var WTCH = 'http://wtch.ch';
  var ZHTTP = 'http://z01.online';
  var WTCH_CHOICES = { cdnvideohub: 'VideoHUB', hdvb: 'HDVB', rutubemovie: 'Rutube', rezka: 'Rezka', vibix: 'Vibix' };

  function plainServer(server) {
    return server === WTCH || server === ZHTTP;
  }

  function canUseWtch() {
    return location.protocol === 'http:' || Lampa.Platform.is('android');
  }

  function unavailable(text) {
    return /заблокирован[аоы]?\s+(?:по требованию |правообладател)|удален[аоы]? по требованию|видео (?:удалено|недоступно)|blocked by (?:the )?(?:copyright|rights)|video (?:is )?(?:unavailable|removed)/i.test(String(text || '').replace(/ё/g, 'е'));
  }

  function parseJson(data) {
    try { return typeof data === 'string' ? JSON.parse(data) : data; }
    catch (e) { return null; }
  }

  function label(value) {
    return String(value || '').replace(/[<>{}]/g, '').trim().slice(0, 180);
  }

  function https(value, base) {
    if (typeof value !== 'string' || !value.trim()) return '';
    try {
      var u = new URL(value.trim(), base || undefined);
      if (u.protocol !== 'https:' || u.username || u.password) return '';
      u.hash = '';
      return u.href;
    } catch (e) { return ''; }
  }

  function servers(value) {
    var result = [];
    if (!value.trim()) return DEFAULT_SERVERS.slice();
    value.split(/[\s,;]+/).forEach(function (item) {
      if (!item) return;
      var url = https(item.indexOf('://') < 0 ? 'https://' + item : item);
      if (!url || /[?#]/.test(url)) return;
      url = url.replace(/\/+$/, '');
      if (result.indexOf(url) < 0 && result.length < 5) result.push(url);
    });
    return result;
  }

  function apiUrl(value, server) {
    if (plainServer(server) && canUseWtch() && typeof value === 'string') {
      try {
        var candidate = new URL(value, server + '/');
        if (candidate.origin === server && !candidate.username && !candidate.password &&
            /^\/lite\//.test(candidate.pathname)) return candidate.href;
      } catch (e) { return ''; }
    }
    if (server === DEFAULT_SERVERS[0] && typeof value === 'string') {
      value = value.replace(/^http:\/\/z01\.online\/lite\//i, server + '/lite/');
    }
    var url = https(value, server + '/');
    if (!url || new URL(url).origin !== new URL(server).origin) return '';
    return url;
  }

  function identity(item) {
    var id = label(item.balanser || item.balancer || item.name)
      .toLowerCase().replace(/\s*(?:[~|([]| - |\s+\d{3,4}p\b).*$/i, '')
      .replace(/[^a-z0-9а-яёіїє]+/gi, '');
    if (id === 'videohub' || id === 'videohub4k') id = 'cdnvideohub';
    if (id === 'rutube') id = 'rutubemovie';
    if (id === 'hdrezka' || id === 'rezka2') id = 'rezka';
    if (id === 'filmixrezka') id = 'rezka';
    if (id === 'fxapi') id = 'filmix';
    if (id === 'vkвидео' || id === 'vkvideo') id = 'vkmovie';
    return id;
  }

  // Group by provider, keep independent mirrors. A URL may appear under several labels.
  function catalog() {
    var groups = Object.create(null), routes = [], seen = Object.create(null);
    function add(server, rows, manual, advertised, rejected) {
      rows.forEach(function (row) {
        if (!row || row.show === false || row.show === 0 || row.show === 'false') {if(rejected)rejected('disabled');return;}
        var id = identity(row), url = apiUrl(row.url, server);
        if (!url || !id) {if(rejected)rejected('unsafe_route');return;}
        var known = seen[url];
        if (known) {
          if(known.id!==id){known.aliases=known.aliases||[];if(known.aliases.indexOf(id)<0&&known.aliases.length<8)known.aliases.push(id);}
          if(rejected)rejected('duplicate');
          if (known.id === id && advertised) known.advertised = true;
          if (known.id === id && known.manual && !manual) {
            known.manual = false;
            known.rch = !!row.rch;
          }
          return;
        }
        if (routes.length >= 60) { result.truncated = true; if(rejected)rejected('capacity');return; }
        if (!groups[id]) groups[id] = FlickModels.legacyProvider(FlickModels.Provider(id, label(row.name) || id));
        var host = FlickModels.Server(server, server);
        var route = FlickModels.legacyRoute(FlickModels.Route(url, id, host.id, url, row.rch, manual), host);
        route.advertised = !!advertised || !manual;
        seen[url] = route;
        groups[id].routes.push(route);
        routes.push(route);
      });
    }
    var result = { groups: groups, routes: routes, add: add, truncated: false };
    return result;
  }

  function qualityMap(map, server, reject) {
    var out = {};
    if (map && typeof map === 'object') Object.keys(map).forEach(function (key) {
      if (key in Object.prototype || !/^[a-z0-9 ._-]{1,30}$/i.test(key)) {
        if (reject) reject('quality_key');
        return;
      }
      var value = mediaUrl(map[key], server, reject);
      if (value) out[key] = value;
    });
    else if (map != null && reject) reject('type');
    return out;
  }

  function mediaUrl(raw, server, reject) {
    function rejected(reason) {
      if (reject) reject(reason);
      return '';
    }
    if (raw == null || raw === '') return rejected('missing');
    if (typeof raw !== 'string') return rejected('type');
    return raw.split(' or ').map(function (v) {
      v = v.trim();
      if (plainServer(server) && /^(http:\/\/|\/)/i.test(v)) {
        var lite = apiUrl(v, server);
        if (lite) return lite;
        try {
          var candidate = new URL(v, server + '/');
          if (candidate.username || candidate.password) return rejected('credentials');
          if (candidate.origin !== server) return rejected(candidate.protocol === 'http:' ? 'http_external' : 'origin');
          if (!canUseWtch()) return rejected('http_context');
          // Lampac returns an opaque media path, never a proxy URL assembled by Flick.
          if (/^\/proxy\/[a-z0-9_-]{32,}(?:\.(?:m3u8?|mpd|webm|ts|m4s|mp4|mov|mkv|aac))?$/i.test(candidate.pathname)) {
            candidate.hash = '';
            return candidate.href;
          }
          return rejected(/^\/proxy\//i.test(candidate.pathname) ? 'http_proxy_format' : 'http_path');
        } catch (e) { return rejected('invalid_url'); }
      }
      if (!/^(https?:\/\/|\/)/i.test(v)) return rejected(/^[a-z][a-z0-9+.-]*:/i.test(v) ? 'scheme' : v ? 'relative_format' : 'missing');
      var safe = https(v, server + '/');
      if (safe || !reject) return safe;
      try {
        var parsed = new URL(v, server + '/');
        return rejected(parsed.username || parsed.password ? 'credentials' : parsed.protocol === 'http:' ? 'http_not_opted_in' : 'scheme');
      } catch (e) { return rejected('invalid_url'); }
    }).filter(Boolean).join(' or ');
  }

  // One owner per search or playback attempt. Never let a late response change another card.
  function Scope() {
    var tasks = [];
    this.closed = false;
    this.keep = function (fn) { tasks.push(fn); };
    this.release = function (fn) {
      var i = tasks.indexOf(fn);
      if (i >= 0) tasks.splice(i, 1);
    };
    this.close = function () {
      this.closed = true;
      tasks.splice(0).forEach(function (cancel) { cancel(); });
    };
  }

  function searchError(status) { var error = new Error(status); error.status = status; return error; }
  function request(scope, url, timeout, phase) {
    return new Promise(function (resolve, reject) {
      if (!url || scope.closed) return reject(searchError(scope.closed ? 'cancelled' : 'invalid_response'));
      var net = new Lampa.Reguest(), done = false, started=scope.trace?Date.now():0;
      var requestId = scope.requestId && scope.requestId();
      function finish(data, status, httpStatus) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        scope.release(cancel);
        net.clear();
        if(scope.trace)scope.trace(phase||scope.phase||'other',scope.closed?'cancelled':status||(data==null||typeof data==='string'&&!data.trim()?'invalid_response':'ok'),Date.now()-started,httpStatus,requestId);
        if (scope.closed) reject(searchError('cancelled'));
        else if (status) reject(searchError(status));
        else if (typeof data === 'string' && !data.trim()) reject(searchError('invalid_response'));
        else if (data != null) resolve(data);
        else reject(searchError('invalid_response'));
      }
      function cancel() { finish(null, 'cancelled'); }
      function failure(error, exception) {
        var status = Number(error && error.status);
        finish(null, exception === 'timeout' || status === 408 || status === 504 ? 'timeout' :
          status === 401 || status === 403 ? 'access_denied' : 'network_error',status);
      }
      var timer = setTimeout(function () { finish(null, 'timeout'); }, timeout);
      scope.keep(cancel);
      if(scope.trace)scope.trace(phase||scope.phase||'other','pending',0,null,requestId);
      net.timeout(timeout);
      try { net['native'](url, function (data) { finish(data); }, failure, false, { dataType: 'text', timeout: timeout }); }
      catch (error) { failure(error); }
    });
  }
  function clientType() {
    return Lampa.Platform.is('android') ? 'apk' : Lampa.Platform.is('tizen') ? 'cors' : 'web';
  }

  // Scoped RCH handshake. No downloaded scripts, arbitrary device requests or remote code.
  function register(scope, route, address) {
    return new Promise(function (resolve, reject) {
      var base = route.server.replace(/^https:/, 'wss:');
      if (plainServer(route.server) || scope.closed || !address || address !== base + '/nws') return reject(searchError('unsupported'));
      var id = Lampa.Utils.uid(32).toLowerCase();
      var socket = new WebSocket(address + '?id=' + id + '&ver=1');
      var timer = setTimeout(close, 3500), ready = false;
      function close() {
        clearTimeout(timer);
        socket.onmessage = socket.onerror = socket.onclose = null;
        scope.release(close);
        try { socket.close(); } catch (e) {}
        if (route.socket === socket) { route.socket = null; route.connection = ''; }
        reject(searchError(scope.closed ? 'cancelled' : 'unsupported'));
      }
      scope.keep(close);
      socket.onclose = socket.onerror = close;
      socket.onmessage = function (event) {
        var msg = parseJson(event.data);
        if (!msg || scope.closed) return;
        if (msg.method === 'Connected') {
          id = (msg.args && msg.args[0]) || id;
          socket.send(JSON.stringify({ method: 'RchRegistry', args: [{
            version: 154, host: location.host, rchtype: clientType(), player: Lampa.Storage.field('player')
          }] }));
        } else if (msg.method === 'RchRegistry' && !ready) {
          ready = true;
          clearTimeout(timer);
          route.socket = socket;
          route.connection = id;
          resolve();
        } else if (msg.method === 'RchClient') {
          // A provider that needs a client-side proxy must be skipped.
          close();
        }
      };
    });
  }

  function fetchPage(scope, route, url, retried) {
    var target = apiUrl(url, route.server);
    if (!target || scope.closed) return Promise.reject(searchError(scope.closed ? 'cancelled' : 'invalid_response'));
    if (route.connection) target = Lampa.Utils.addUrlComponent(target, 'nws_id=' + encodeURIComponent(route.connection));
    return request(scope, target, 5500).then(function (body) {
      var data = parseJson(body);
      if (data && data.accsdb) throw searchError('restricted');
      if (!data || !data.rch) return body;
      if (retried) throw searchError('unsupported');
      if (route.socket) route.socket.close();
      return register(scope, route, data.nws).then(function () {
        return fetchPage(scope, route, url, true);
      });
    });
  }

  // Parse inert HTML. Never insert provider markup into the application.
  function readItems(body, route, movie) {
    var doc = document.createElement('template');
    doc.innerHTML = typeof body === 'string' ? body : '';
    var blocked = false, malformed = false, missing = 0, disallowed = 0;
    var operations={play:0,call:0,link:0};
    function list(selector) {
      var result = [], seen = Object.create(null);
      Array.prototype.forEach.call(doc.content.querySelectorAll(selector), function (node) {
        var data = parseJson(node.getAttribute('data-json'));
        if (!data || Array.isArray(data) || typeof data!=='object') { malformed = true; return; }
        if (Object.prototype.hasOwnProperty.call(operations,data.method)) operations[data.method]++;
        if (unavailable([node.textContent, data.title, data.translate, data.msg, data.voice_name].join(' '))) {
          blocked = true;
          return;
        }
        if (!data.url) { missing++; return; }
        var text = label(node.textContent || data.title);
        var voice = label(data.voice_name || data.translate);
        if (/^(\d+p|4k|по умолчанию|неизвестно)$/i.test(voice)) voice = '';
        var url = data.method === 'play' ? mediaUrl(data.url, route.server) : apiUrl(data.url, route.server);
        var seasonValue = node.getAttribute('s');
        if (seasonValue == null || seasonValue === '') seasonValue = data.season;
        var season = seasonValue == null || seasonValue === '' ? undefined : parseInt(seasonValue, 10);
        if (!isFinite(season) || season < 0) season = undefined;
        var episode = parseInt(node.getAttribute('e') || data.episode, 10) || undefined;
        var voiceMetadata = SearchPolicy.voiceMetadata(data);
        var audioLanguage = voiceMetadata.language;
        var key = JSON.stringify([url,season,episode,data.method,voice,audioLanguage,data.version]);
        if (!url) { disallowed++; return; }
        if (seen[key]) return;
        seen[key] = true;
        var quality = qualityMap(data.quality, route.server);
        if (!movie.name && data.method === 'play' && /^\d+p$/i.test(text) && !Object.keys(quality).length) {
          quality[text] = url;
          text = label(movie.title);
        }
        result.push({
          url: url, method: data.method, similar: !!data.similar, text: text,
          active: node.classList.contains('active'), season: season, episode: episode,
          identityData: { imdb: data.imdb_id, kp: data.kinopoisk_id || data.kp_id, tmdb: data.tmdb_id,
            year: data.year, title: data.movie_title || data.original_title || (data.year ? data.title : ''),
             kind: data.media_type === 'tv' ? 'series' : data.media_type === 'movie' ? 'movie' : '',
             assetType: data.asset_type || data.video_type || data.media_type },
          rawVoice: voice, version: typeof data.version === 'string' ? label(data.version) : '', audioLanguage: audioLanguage,
          studio: label(voiceMetadata.studio), translationType: voiceMetadata.type, audioSource: voiceMetadata.source,
          title: label(data.title || text), voice_name: voice, sourceVoice: voice,
          quality: quality, subtitles: data.subtitles, segments: data.segments, date: label(data.date),
          stream: mediaUrl(data.stream, route.server), year: label(data.year), details: label(data.details),
          img: https(data.img, route.server + '/')
        });
      });
      return result;
    }
    var items=list('.videos__item'), buttons=list('.videos__button');
    return {items:items,buttons:buttons,blocked:blocked,malformed:malformed,missing:missing,disallowed:disallowed,operations:operations};
  }

  function getBestQuality(quality) {
    if (!quality || typeof quality !== 'object') return '';
    var keys = Object.keys(quality);
    if (!keys.length) return '';
    // Сортируем по числу (4K > 1080 > 720 > 480)
    keys.sort(function (a, b) {
      return (/^4k$/i.test(b) ? 2160 : parseInt(b) || 0) - (/^4k$/i.test(a) ? 2160 : parseInt(a) || 0);
    });
    return keys[0];
  }

  function formatDate(dateStr) {
    if (!dateStr) return '';
    try {
      var d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
    } catch (e) { return dateStr; }
  }

  // Search policy is pure: labels are claims, never evidence of decoded media.
  var SearchPolicy = (function () {
    function norm(x) { return String(x == null ? '' : x).trim().toLowerCase().replace(/\s+/g, ' '); }
    function year(x) { var m = /^([12]\d{3})/.exec(String(x || '')); return m ? m[1] : ''; }
    function content(movie, imdb, kp, tmdb) {
      return { imdb: norm(imdb), kp: norm(kp), tmdb: norm(tmdb || movie.tmdb_id || (movie.source === 'tmdb' ? movie.id : '')),
        year: year(movie.release_date || movie.first_air_date), kind: movie.name ? 'series' : 'movie',
        titles: [norm(movie.original_title || movie.original_name), norm(movie.title || movie.name)].filter(Boolean) };
    }
    function evidence(card, data) {
      if (/^(trailer|teaser|clip|preview|snippet|sample)$/.test(norm(data.assetType))) return -1;
      var matched = false, conflict = false;
      ['imdb','kp','tmdb'].forEach(function (k) {
        if (card[k] && data[k]) { if (card[k] === norm(data[k])) matched = true; else conflict = true; }
      });
      if (conflict || (data.kind && card.kind !== data.kind) || (card.year && year(data.year) && card.year !== year(data.year))) return -1;
      if (matched) return 2;
      if (data.title && card.titles.indexOf(norm(data.title)) < 0) return -1;
      return data.title && card.year && year(data.year) === card.year ? 1 : 0;
    }
    function qualityHeight(value) {
      var match = /^(2160|1440|1080|720|576|540|480|360|240)p?$/i.exec(value);
      return /^4k$/i.test(value) ? 2160 : match ? Number(match[1]) : 0;
    }
    function height(item) {
      return Object.keys(item.quality || {}).reduce(function (best, q) { return Math.max(best,qualityHeight(q)); },0);
    }
    function language(value) {
      if (typeof value !== 'string') return 'UNKNOWN';
      var code = norm(value).replace(/_/g, '-');
      if (/^(ru|uk|ka|en)(-[a-z]{2})?$/.test(code)) return code.slice(0,2);
      var names = {'rus':'ru','russian':'ru','русский':'ru','ukr':'uk','ukrainian':'uk','українська':'uk',
        'kat':'ka','geo':'ka','georgian':'ka','ქართული':'ka','eng':'en','english':'en','original':'original'};
      return Object.prototype.hasOwnProperty.call(names,code) ? names[code] : 'UNKNOWN';
    }
    function voiceMetadata(data) {
      var first = language(data.audio_language), second = language(data.audio_lang);
      var voice = lampacVoice(data.voice_name), translation = lampacVoice(data.translate);
      if (!norm(data.audio_language) && !norm(data.audio_lang)) {
        if (voice.conflict || translation.conflict) first = second = 'UNKNOWN';
        else {
          first = voice.language;
          second = translation.language;
        }
      }
      return {
        language: first === second || second === 'UNKNOWN' ? first : first === 'UNKNOWN' ? second : 'UNKNOWN',
        type: voice.type || translation.type,
        studio: voice.studio || translation.studio,
        source: voice.source || translation.source
      };
    }
    function audioLanguage(data) { return voiceMetadata(data).language; }
    function lampacVoice(value) {
      var metadata = {language:lampacVoiceLanguage(value),type:'',studio:'',source:''};
      if (typeof value !== 'string' || value.length > 180) return metadata;
      var match = /^(дубляж|закадровый|многоголосый|двухголосый|одноголосый)\s*\[([^[\]]+)\]$/i.exec(value.trim());
      if (!match) return metadata;
      metadata.type = norm(match[1]) === 'дубляж' ? 'dub' : 'voiceover';
      var tags = match[2].split(',').map(function(tag){return tag.trim();});
      if (/^(ru|rus|uk|ukr|ka|kat|geo|en|eng)$/i.test(tags[0])) {
        var declared = language(tags.shift());
        metadata.conflict = tags.some(function(tag){
          var other = lampacVoiceLanguage(tag);
          if (/^(ru|rus|uk|ukr|ka|kat|geo|en|eng)$/i.test(tag)) other = language(tag);
          return other !== 'UNKNOWN' && other !== declared;
        });
        if (!metadata.conflict) metadata.language = declared;
      }
      tags.forEach(function(tag){
        if (/^лицензия$/i.test(tag)) metadata.source = 'license';
        else if (/^звук с ts$/i.test(tag)) metadata.source = 'ts';
        else if (metadata.language !== 'UNKNOWN' && !metadata.studio &&
          !/^(?:\d{3,4}p|[248]k|sd|hd|fhd|uhd|sdr|hdr10?\+?|dolby vision)$/i.test(tag) &&
          language(tag) === 'UNKNOWN' && lampacVoiceLanguage(tag) === 'UNKNOWN') metadata.studio = tag;
      });
      return metadata;
    }
    function lampacVoiceLanguage(value) {
      if (typeof value !== 'string') return 'UNKNOWN';
      var name = norm(value);
      if (/^(русский|русский язык|на русском|на русском языке|russian)$/.test(name)) return 'ru';
      if (/^(українська|українською|українська мова|украинский|ukrainian)$/.test(name)) return 'uk';
      if (/^(ქართული|ქართულად|грузинский|georgian)$/.test(name)) return 'ka';
      if (/^(english|английский|на английском|на английском языке)$/.test(name)) return 'en';
      return /^(original|оригинал)$/.test(name) ? 'original' : 'UNKNOWN';
    }
    function audio(item) { return norm(item.rawVoice || item.sourceVoice || item.voice_name); }
    function candidate(item, job, wanted, history, serial) {
      var audioCode = language(item.audioLanguage);
      if (item.identityEvidence < 0 || (wanted.voice && audio(item) !== norm(wanted.voice)) ||
          (wanted.language && audioCode !== wanted.language) ||
          (wanted.season != null && item.season !== wanted.season) || (wanted.episode != null && item.episode !== wanted.episode)) return null;
      if (serial && (item.season == null || item.episode == null)) return null;
      return { item: item, job: job, identity: item.identityEvidence || 0, height: height(item),
        season: serial ? item.season : 0, episode: serial ? item.episode : 0,
        language: audioCode, preferred: Number(audioCode !== 'UNKNOWN' && audioCode === wanted.preferredLanguage),
        success: (typeof history === 'function' ? history(job.route) : job.route.server === history) ? 1 : 0,
        dedup: JSON.stringify([job.route.id,item.url,audio(item),audioCode,item.season,item.episode,item.version,Object.keys(item.quality || {}).sort().map(function (q) { return [q,item.quality[q]]; })]),
        key: JSON.stringify([job.route.id,job.route.url,item.url,audio(item),audioCode,item.season,item.episode,item.version]) };
    }
    function compare(a,b) {
      return b.identity-a.identity || a.season-b.season || a.episode-b.episode ||
        b.preferred-a.preferred || b.height-a.height || b.success-a.success ||
        (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
    }
    return {content:content,evidence:evidence,height:height,qualityHeight:qualityHeight,audio:audio,audioLanguage:audioLanguage,voiceMetadata:voiceMetadata,language:language,candidate:candidate,compare:compare,norm:norm};
  }());
  // Pure bounded recovery, evidence and route-health policy. No media URLs persisted.
  var PlaybackPolicy = (function () {
    var MAX_ATTEMPTS = 6, MAX_MS = 45000, TTL = 7 * 86400000, MAX_ROUTES = 100;
    function plan(now) { return {started:now, attempts:0, routes:Object.create(null), failed:Object.create(null), recovering:false}; }
    function take(p, now) { if (!p || p.attempts >= MAX_ATTEMPTS || now-p.started >= MAX_MS) return false; p.attempts++; return true; }
    function alternatives(primary, reserve, quality, stream) {
      var rows = [reserve, stream].concat(Object.keys(quality || {}).sort(function(a,b) { return parseInt(b,10)-parseInt(a,10) || (a<b?-1:a>b?1:0); }).map(function(k){return quality[k];}));
      var result = [];
      rows.forEach(function(row){ if(typeof row==='string') row.split(' or ').forEach(function(url){ if(url && url!==primary && result.indexOf(url)<0) result.push(url); }); });
      return result;
    }
    function exact(item, job, wanted, serial) {
      if (!wanted || item.identityEvidence < 1 || wanted.identity < 1) return false;
      var voice = SearchPolicy.norm(item.rawVoice);
      if (!wanted.voice || !voice || voice !== SearchPolicy.norm(wanted.voice)) return false;
      if (!wanted.language || wanted.language === 'UNKNOWN' || SearchPolicy.language(item.audioLanguage) !== wanted.language) return false;
      if ((wanted.version || item.version) && SearchPolicy.norm(wanted.version) !== SearchPolicy.norm(item.version)) return false;
      return !serial || (wanted.season != null && wanted.episode != null && item.season===wanted.season && item.episode===wanted.episode);
    }
    function sample(s, position, now, valid) {
      if (!valid || !isFinite(position)) { s.last=null; s.run=0; s.wall=0; return s; }
      if (s.last != null) {
        var dt=(now-s.at)/1000, dp=position-s.last;
        if (dt>0 && dt<=2 && dp>0 && dp<=Math.max(0.5,dt*2.5)) {
          s.run=(s.run||0)+dp; s.wall=(s.wall||0)+dt;
          if (s.run>=0.1) s.level=Math.max(s.level,4);
          if (s.run>=3 && s.wall>=3) s.level=5;
        } else if (dp<0 || dp>0 || dt>2) { s.run=0; s.wall=0; }
      }
      s.last=position; s.at=now; return s;
    }
    function clean(input, now) {
      var rows = (Array.isArray(input)?input:[]).filter(function(r){return r && typeof r.key==='string' && typeof r.at==='number' && now-r.at<TTL && r.at<=now;});
      rows.sort(function(a,b){return b.at-a.at;});
      return rows.slice(0,MAX_ROUTES);
    }
    function record(input,key,kind,now) {
      var rows=clean(input,now), row=rows.find(function(r){return r.key===key;});
      if(!row){row={key:key,at:now,events:[],until:0};rows.unshift(row);}
      row.at=now; row.events=(Array.isArray(row.events)?row.events:[]).concat([{kind:kind,at:now}]).slice(-12);
      if(kind==='stable' || kind==='started') row.until=0;
      else if(['network_error','timeout','stream_error','resolution_error','unsupported'].indexOf(kind)>=0) row.until=now+60000;
      return clean(rows,now);
    }
    function cooling(input,key,now) {
      return clean(input,now).some(function(r){return r.key===key && r.until>now;});
    }
    function recent(input,key,now) {
      return clean(input,now).some(function(r){return r.key===key && (r.events||[]).some(function(e){return (e.kind==='started'||e.kind==='stable') && now-e.at<600000 && now>=e.at;}) && r.until<=now;});
    }
    return {recent:recent,plan:plan,take:take,alternatives:alternatives,exact:exact,sample:sample,record:record,cooling:cooling,clean:clean};
  }());
  // Positive-only, exact namespace anchors. Memory cache is bounded and expires.
  var FlickMetadata = (function () {
    var cache = [], ttl = 30 * 60 * 1000;
    function id(value, imdb) {
      var s = String(value == null ? '' : value);
      return (imdb ? /^tt\d{7,12}$/ : /^[1-9]\d{0,11}$/).test(s) ? s : '';
    }
    function card(movie) {
      var x = movie.external_ids || {}, source = movie.source || 'tmdb';
      var nativeKp = /^KP_(\d+)$/i.exec(String(movie.id));
      return {imdb:id(movie.imdb_id || x.imdb_id,true),kp:id(movie.kinopoisk_id || movie.kp_id || x.kinopoisk_id || (nativeKp && nativeKp[1])),
        tmdb:id(movie.tmdb_id || x.tmdb_id || (source==='tmdb' ? movie.id : '')),kind:movie.name?'tv':'movie'};
    }
    function key(a) { return [a.kind,a.tmdb,a.imdb,a.kp].join('|'); }
    function merge(a, response) {
      if (!response || response.accsdb) return null;
      var b = {imdb:id(response.imdb_id,true),kp:id(response.kinopoisk_id || response.kp_id),tmdb:id(response.tmdb_id)};
      var matched = false, conflict = false, changed = false, result = {kind:a.kind};
      ['imdb','kp','tmdb'].forEach(function(k) {
        if (a[k] && b[k]) { if(a[k]===b[k]) matched=true; else conflict=true; }
        result[k]=a[k]||b[k]||'';
        if(result[k]!==a[k]) changed=true;
      });
      return matched && !conflict && changed ? result : null;
    }
    function recall(a, now) {
      cache=cache.filter(function(x){return now-x.at<ttl && now>=x.at;});
      // Exact full original key only; no title guesses or negative caching.
      var row=cache.find(function(x){return x.key===key(a);});
      return row ? merge(a,row.value) : null;
    }
    function remember(a,b,now) {
      cache=cache.filter(function(x){return x.key!==key(a) && now-x.at<ttl && now>=x.at;});
      cache.push({key:key(a),at:now,value:{imdb_id:b.imdb,kinopoisk_id:b.kp,tmdb_id:b.tmdb}});
      if(cache.length>64)cache.shift();
    }
    function wikidataUrl(a) {
      var property=a.imdb?'P345':a.tmdb?a.kind==='tv'?'P4983':'P4947':a.kp?'P2603':'';
      var value=a.imdb||a.tmdb||a.kp;
      if(!property||!value)return '';
      var q='SELECT ?item ?imdb ?kp ?film ?tv WHERE { ?item wdt:'+property+' "'+value+'". OPTIONAL { ?item wdt:P345 ?imdb } OPTIONAL { ?item wdt:P2603 ?kp } OPTIONAL { ?item wdt:P4947 ?film } OPTIONAL { ?item wdt:P4983 ?tv } } LIMIT 12';
      return 'https://query.wikidata.org/sparql?query='+encodeURIComponent(q)+'&format=json';
    }
    function wikidata(a,data) {
      var rows=data&&data.results&&data.results.bindings;
      if(!Array.isArray(rows)||!rows.length||rows.length>=12)return null;
      var entity='', result={}, valid=true;
      rows.forEach(function(r){
        var entityValue=r.item&&r.item.value;
        if(!/^https?:\/\/www\.wikidata\.org\/entity\/Q[1-9]\d*$/.test(entityValue||'')||(entity&&entity!==entityValue))valid=false;
        entity=entityValue;
        // A contradictory or mixed series/movie type is not an exact mapping.
        if(a.kind==='tv'?(!r.tv||!!r.film):(!r.film||!!r.tv))valid=false;
        [['imdb_id','imdb',true],['kinopoisk_id','kp',false],['tmdb_id',a.kind==='tv'?'tv':'film',false]].forEach(function(pair){
          var v=id(r[pair[1]]&&r[pair[1]].value,pair[2]);
          if(v&&result[pair[0]]&&result[pair[0]]!==v)valid=false;
          if(v)result[pair[0]]=v;
        });
      });
      return valid&&merge(a,result)?result:null;
    }
    return {id:id,card:card,key:key,merge:merge,recall:recall,remember:remember,wikidataUrl:wikidataUrl,wikidata:wikidata};
  }());

  // Opt-in local diagnostics. No URL, titles, IDs, raw headers, responses, absolute timestamps or account data.
  var FlickDiagnostics = (function () {
    var ENABLE='flick_diagnostics', reports=[], generation=0, cards=0;
    var providers='cdnvideohub hdvb rutubemovie vkmovie veoveo vibix collaps videodb zetflix zetflixdb rudub ninepeso gencit fanserials filmix rezka kinofeed kinogram lordfilm vfilm animeua ashdi geosaitebi kinoukr lift remux uaflix nextembed'.split(' ');
    var statuses='pending available not_found timeout network_error access_denied restricted invalid_response parse_error identity_mismatch language_mismatch unsupported cancelled playback_error stream_error resolution_error missing_media disallowed_media failed_media format_unknown ok budget exhausted manual playback ready partial complete unknown'.split(' ');
    var mediaReasons='missing type quality_key credentials origin http_external http_context http_proxy_format http_path http_not_opted_in invalid_url scheme relative_format'.split(' ');
    function enabled(){ return String(Lampa.Storage.get(ENABLE,'false'))==='true'; }
    function number(x){return typeof x==='number' && isFinite(x) ? Math.min(10000000,Math.max(0,Math.round(x))) : null;}
    function status(x){return statuses.indexOf(x)>=0?x:'unknown';}
    function start(movie, ids, hosts){
      if(!enabled())return null;
      var vpn = Lampa.Storage.get('flick_diagnostics_vpn','unknown');
      var requestId=0;
      var token=generation, at=Date.now(), routeList=[], hostList=hosts.slice(), report={version:PLUGIN_VERSION,kind:movie.name?'tv':'movie',
        session:generation+1,card:++cards,vpn:vpn==='on'||vpn==='off'?vpn:'unknown',
        lampa:'unknown',platform:'web',network:location.protocol==='https:'?'https':'http',
        capabilities:{promise:typeof Promise==='function',url:typeof URL==='function',clipboard:typeof navigator!=='undefined'&&!!navigator.clipboard,blob:typeof Blob==='function'},
        ids:{tmdb:!!ids.tmdb,imdb:!!ids.imdb,kp:!!ids.kp},servers:hosts.map(function(h){return h===DEFAULT_SERVERS[0]?'default-1':h===DEFAULT_SERVERS[1]?'default-2':plainServer(h)?'opt-in-http':'custom-https';}),
        events:[],routeSummary:[],dropped:0,levels:[0,0,0,0,0,0]};
      try { var v=Lampa.Platform.version && Lampa.Platform.version('app'); if(/^\d+(\.\d+){1,3}$/.test(v))report.lampa=v; }catch(e){}
      ['android','tizen','webos','apple'].some(function(p){if(Lampa.Platform.is(p)){report.platform=p;return true;}return false;});
      reports.push(report); if(reports.length>8)reports.shift();
      var voiceNames=[];
      function voice(v){var key=String(v||'').trim().toLowerCase();if(!key)return null;var i=voiceNames.indexOf(key);if(i<0){if(voiceNames.length>=120)return null;voiceNames.push(key);i=voiceNames.length-1;}return i+1;}
      function route(r){if(!r)return null;var i=routeList.indexOf(r);if(i<0){if(routeList.length>=64)return null;routeList.push(r);i=routeList.length-1;}return i+1;}
      function event(kind, fields){
        if(!enabled()||token!==generation||reports.indexOf(report)<0)return;
        fields=fields||{};var e={event:kind,ms:number(Date.now()-at)};
        // Only bounded numbers, booleans and fixed enumerations; never copy input objects wholesale.
        ['count','rejected','height','width','claimedHeight','duration','level','identity','seasons','episodes','voices','checked','routes','unique','firstMs','bestMs','unchecked','attempt','request','attempts','server','route','admitted','excluded','play','call','link','missing','disallowed'].forEach(function(k){if(fields[k]!=null)e[k]=number(fields[k]);});
        ['tmdb','imdb','kp','automatic','manual','advertised','compatible','hasUrl','hasQuality','malformed','restricted'].forEach(function(k){if(typeof fields[k]==='boolean')e[k]=fields[k];});
        if(fields.httpStatus>=100&&fields.httpStatus<=599)e.httpStatus=number(fields.httpStatus);
        if(fields.operation)e.operation=['play','call','link'].indexOf(fields.operation)>=0?fields.operation:'other';
        if(fields.shape)e.shape=['item','object','array','html','other'].indexOf(fields.shape)>=0?fields.shape:'other';
        ['primaryMedia','qualityMedia'].forEach(function(k){
          if(!Array.isArray(fields[k]))return;
          var reasons=fields[k].filter(function(v,i,a){return mediaReasons.indexOf(v)>=0&&a.indexOf(v)===i;}).slice(0,8);
          if(reasons.length)e[k]=reasons;
        });
        if(fields.language)e.language=['ru','uk','ka','en','original'].indexOf(fields.language)>=0?fields.language:'UNKNOWN';
        if(fields.status)e.status=status(fields.status);
        if(fields.provider)e.provider=providers.indexOf(fields.provider)>=0?fields.provider:'other';
        if(fields.phase)e.phase=['directory','discovery','metadata','enumeration','resolution','other'].indexOf(fields.phase)>=0?fields.phase:'other';
        if(fields.origin)e.origin=['card','lampa','resolver','cache','wikidata'].indexOf(fields.origin)>=0?fields.origin:'unknown';
        if(fields.reason)e.reason=['unsafe_route','disabled','duplicate','capacity','identity','format','manual_only','ambiguous','conflict','depth','budget','accepted','external_stream','parse_error','restricted','language_mismatch','missing_media','disallowed_media','failed_media','other'].indexOf(fields.reason)>=0?fields.reason:'other';
        ['seasonNumbers','episodeNumbers','voiceIds'].forEach(function(k){if(Array.isArray(fields[k]))e[k]=fields[k].map(number).filter(function(v,i,a){return v!=null&&a.indexOf(v)===i;}).slice(0,120);});
        if(kind==='identifiers')report.ids={tmdb:!!e.tmdb,imdb:!!e.imdb,kp:!!e.kp};
        if(e.route&&e.route<=64){
          var r=report.routeSummary[e.route-1]||{route:e.route,level:0};
          ['provider','server','automatic','manual','advertised','height','count','rejected','seasons','episodes','voices','seasonNumbers','episodeNumbers','voiceIds'].forEach(function(k){if(e[k]!=null)r[k]=e[k];});
          if(e.level!=null)r.level=Math.max(r.level,e.level);
          if(e.height!=null&&kind==='enumeration')r.claimedHeight=e.height;
           if(kind==='playback'&&e.level>=4){if(e.height!=null)r.confirmedHeight=e.height;if(e.width!=null)r.confirmedWidth=e.width;}
          if(e.status&&kind==='enumeration')r.status=e.status;
          report.routeSummary[e.route-1]=r;
        }
        if(e.level!=null&&e.level<=5)report.levels[e.level]++;
        if(report.events.length>=240){report.events.shift();report.dropped++;}
        report.events.push(e);
      }
      event('card',{tmdb:!!ids.tmdb,imdb:!!ids.imdb,kp:!!ids.kp,origin:'card'});
      return {event:event,route:route,voice:voice,requestId:function(){return ++requestId;},host:function(h){var i=hostList.indexOf(h);if(i<0&&hostList.length<8){hostList.push(h);i=hostList.length-1;}return i+1;}};
    }
    function exportText(){return JSON.stringify({schema:2,reports:reports,summary:reports.map(function(r){return {kind:r.kind,levels:r.levels,events:r.events.length,dropped:r.dropped};})},null,2);}
    function clear(){generation++;reports=[];}
    function download(){
      if(typeof Blob!=='function'||typeof URL.createObjectURL!=='function')return false;
      var u=URL.createObjectURL(new Blob([exportText()],{type:'application/json'})), a=document.createElement('a');
      a.href=u;a.download='flick-diagnostics.json';document.body.appendChild(a);a.click();document.body.removeChild(a);setTimeout(function(){URL.revokeObjectURL(u);},1000);return true;
    }
    return {start:start,enabled:enabled,exportText:exportText,clear:clear,download:download};
  }());

  // ============================================================
  // COMPONENT — основной компонент
  // ============================================================
  function FlickComponent(object) {
    var scroll  = new Lampa.Scroll({ mask: true, over: true });
    var files   = new Lampa.Explorer(object);
    var filter  = new Lampa.Filter(object);
    // Each activity has its own discovery, current search and set of failed routes.
    var owner = Lampa.Utils.uid(12);
    var self = this, pool = catalog(), sources = pool.groups;
    var current, balanser, filter_sources = [];
    var discovery = new Scope(), search, playback, pending = 0, destroyed = false;
    var discoveredHosts = Object.create(null), discoveryIncomplete = false;
    var searchSummary = null, pausedSearch = null, renderFocusIndex = -1;
    var tried = Object.create(null), activeScope, last, initialized, images = [];
    var menuFrame = null, resolutionRequest = null, manualIntent = false, recoveryTimer = null;
    var filter_find = { season: [], voice: [] };
    var filter_translate = {
      season: Lampa.Lang.translate('torrent_serial_season'),
      voice: Lampa.Lang.translate('torrent_parser_voice')
    };
    var preferred = Lampa.Storage.cache('online_last_balanser', 3000, {})[object.movie.id];
    var custom = String(Lampa.Storage.get(STORAGE_CUSTOM, '') || '');
    var hosts = servers(custom);
    var allowHttp = !custom.trim() && canUseWtch();
    if (allowHttp && String(Lampa.Storage.get('flick_wtch', 'false')) === 'true') hosts.push(WTCH);
    if (allowHttp && String(Lampa.Storage.get('flick_z01_http', 'false')) === 'true') hosts.push(ZHTTP);
    var meta = FlickMetadata.card(object.movie), kp = meta.kp, imdb = meta.imdb;
    var resolving = false, wtchPending = false, serverIds = Object.create(null), requestedName = '';
    var metadataAttempts = Object.create(null), directoryAttempts = Object.create(null);
    var diag = FlickDiagnostics.start(object.movie, meta, hosts);
    var metadataStarted = false;
    if (diag) {
      discovery.requestId=diag.requestId;
      discovery.trace=function(phase,status,duration,httpStatus,requestId){
        diag.event('request',{phase:phase,status:status,duration:duration,httpStatus:httpStatus,request:requestId});
      };
    }
    var recovering = null, recoveryPlan = null, routeHistory = PlaybackPolicy.clean(Lampa.Storage.get('flick_route_health', []), Date.now()), previousList, statusByRoute = Object.create(null);
    function tr(key) { return Lampa.Lang.translate('flick_' + key); }
    // Bound operations retain their existing legacy result/signature; no extra requests.
    // Validation is intentionally not declared: quality labels are not measured evidence.
    var adapter = FlickModels.bindAdapter('lampac', {
      discovery: discover, enumeration: readRoute, resolution: resolveFile
    }, 'legacy-v0.3');

    function chooseRoute(id) {
      if (destroyed) return;
      var title = sources[id] ? sources[id].name : WTCH_CHOICES[id];
      var hasSecure = !!sources[id];
      function enable() {
        if (!active()) return;
        if (hosts.indexOf(WTCH) < 0) {
          Lampa.Storage.set('flick_wtch', 'true');
          hosts.push(WTCH);
          discover(WTCH);
        }
        requestedName = title;
        selectSource(id, true);
      }
      var choices = [];
      if (hasSecure) choices.push({ title: 'z01.online (HTTPS)', subtitle: tr('manual'), secure: true, selected: true });
      if (!hasSecure) choices.push({ title: Lampa.Lang.translate('cancel'), selected: true });
      if (allowHttp && WTCH_CHOICES[id] && hosts.indexOf(WTCH) < 0) {
        choices.push({ title: tr('connect'), subtitle: 'wtch.ch (HTTP) · ' + tr('wtch_info'), enable: true });
      }
      if (hasSecure) choices.push({ title: Lampa.Lang.translate('cancel') });
      showOwnedMenu(title, choices, function (item) {
        if (item.secure) selectSource(id);
        else if (item.enable) enable();
      });
    }

    // Optional connection offers are Flick-owned, not discovered content.
    function connectionOffers() {
      if (!allowHttp || hosts.indexOf(WTCH) >= 0) return [];
      return Object.keys(WTCH_CHOICES).filter(function (id) {
        return !sources[id];
      }).map(function (id) {
        return { title: WTCH_CHOICES[id], connectSource: id, subtitle: tr('connect_hint'), noselect: true };
      });
    }
    function manualOnly(id) {
      return sources[id].routes.every(function (route) { return route.manual && !route.advertised; });
    }

    function sourceStatus(id) {
      var routes = sources[id].routes;
      if (routes.some(function (r) { return statusByRoute[r.url] === 'available'; })) return '';
      if (routes.some(function (r) { return !statusByRoute[r.url] || statusByRoute[r.url] === 'pending'; })) return manualOnly(id) ? tr('manual') : '';
      var status = statusByRoute[routes[0].url];
      return tr(status === 'restricted' ? 'blocked' : 'status_' + status);
    }
    var didRespond = false, autoItem = null, playToken = 0;
    var badMedia = Object.create(null);
    var marked;

    function active() {
      var activity = Lampa.Activity.active();
      return !destroyed && activity && activity.activity === self.activity;
    }

    function updateSources() {
      var ids = Object.keys(sources);
      filter_sources = ids.filter(function (id) { return !manualOnly(id); }).concat(ids.filter(manualOnly));
      filter.set('sort', filter_sources.map(function (id) {
        return { title: sources[id].name, source: id, manual: manualOnly(id), subtitle: sourceStatus(id),
          selected: id === balanser };
      }).concat(connectionOffers()));
      var name = sources[balanser] ? sources[balanser].name : requestedName;
      filter.chosen('sort', name ? [name] : []);
      keepSourceButton();
      publishSearchSummary();
    }

    // Catalog queries are keyed by actual parameters, not just hostname.
    function addCatalog(server, rows, manual, advertised) {
      var before=pool.routes.length;
      pool.add(server, rows, manual, advertised, diag && function(reason){diag.event('catalog_reject',{reason:reason,server:diag.host(server)});});
      if(diag) {
        diag.event('catalog',{server:diag.host(server),count:rows.length,admitted:pool.routes.length-before});
        pool.routes.forEach(function(r){diag.event('route',{route:diag.route(r),server:diag.host(r.server),provider:r.id,manual:r.manual,advertised:r.advertised,automatic:!r.manual||r.advertised,level:0});});
      }
      updateSources();
    }

    function directory(server) {
      var serial = object.movie.name ? 1 : 0;
      var id = kp || serverIds[server];
      var path = server + '/lite/events?life=true&' + (id ? 'kinopoisk_id=' + id + '&' : '') + 'serial=' + serial;
      if(discovery.closed || directoryAttempts[path])return;
      directoryAttempts[path]=true;
      pending++;
      function finishDirectory() { pending--; pump(); }
      function list(body) {
        if (discovery.closed) return;
        var rows = parseJson(body);
        if (!Array.isArray(rows)) { discoveryIncomplete = true; return finishDirectory(); }
        var safe=rows.filter(function(r){
          var accepted=r && /^\/lite\/[a-z0-9_-]+$/i.test((apiUrl(r.url,server)||'').slice(server.length));
          if(!accepted&&diag)diag.event('catalog_reject',{reason:'unsafe_route',server:diag.host(server)});
          return accepted;
        });
        addCatalog(server,safe,true,true);
        finishDirectory();
      }
      request(discovery, path, 3800,'directory').then(list, function () { discoveryIncomplete = true; finishDirectory(); });
    }

    function discover(server) {
      if(discovery.closed)return;
      var initial=self.requestParams(server+'/lite/events?life=true',server);
      if(discoveredHosts[initial])return;
      discoveredHosts[initial]=true;
      var until=Date.now()+10500,polls=0,finished=false;
      pending++;
      if(server===WTCH)wtchPending=true;
      function done(failed) {
        if(finished)return;finished=true;
        if(failed)discoveryIncomplete=true;
        if(server===WTCH)wtchPending=false;
        pending--;pump();
      }
      function ask(key) {
        if(discovery.closed)return;
        // A poll belongs to the immutable initial query; never mix a new identity with its memkey.
        var path = key ? initial.replace('/lite/events?life=true','/lifeevents?memkey='+encodeURIComponent(key)) : initial;
        request(discovery,path,Math.min(5500,Math.max(100,until-Date.now())),'discovery').then(function(body){
          if(discovery.closed)return;
          var data=parseJson(body);
          if(!data||data.accsdb)return done(true);
          if(data.life&&data.memkey&&!key)return ask(data.memkey);
          var rows=Array.isArray(data)?data:data.online;
          if(!Array.isArray(rows))return done(true);
          didRespond=true;addCatalog(server,rows,false,false);
          if(key&&!data.ready&&++polls<9&&Date.now()<until){
            var timer=setTimeout(function(){discovery.release(cancelPoll);ask(key);},850);
            function cancelPoll(){clearTimeout(timer);}
            discovery.keep(cancelPoll);pump();
          }else done(key&&!data.ready);
        },function(){done(true);});
      }
      ask('');
      if(!custom.trim()&&server===DEFAULT_SERVERS[0]){resolving=false;directory(server);}
      // An explicitly opted-in plaintext host can only resolve its own metadata.
      if(plainServer(server)&&!kp&&!serverIds[server]&&imdb)resolveMetadata(server,true);
    }

    function enrich(next, origin) {
      if(!next||destroyed||discovery.closed)return false;
      var old=meta;
      meta=next;kp=meta.kp;imdb=meta.imdb;
      if(origin==='resolver'||origin==='wikidata'||origin==='lampa')FlickMetadata.remember(old,next,Date.now());
      if(diag)diag.event('identifiers',{origin:origin,tmdb:!!meta.tmdb,imdb:!!imdb,kp:!!kp});
      if(metadataStarted && search && !search.wanted.play && !resolutionRequest && !Lampa.Player.opened()){
        hosts.forEach(discover);pump();
      }
      return true;
    }

    function resolveMetadata(server, localOnly) {
      if(destroyed||discovery.closed||!server||(!meta.tmdb&&!imdb))return;
      var key=server+'|'+FlickMetadata.key(meta);
      if(metadataAttempts[key])return;
      metadataAttempts[key]=true;
      var anchor=meta, path=server+'/externalids?id='+encodeURIComponent(meta.tmdb||object.movie.id)+'&serial='+(object.movie.name?1:0);
      if(imdb)path+='&imdb_id='+encodeURIComponent(imdb);
      pending++;
      function settled(){pending--;pump();}
      function alternative(){
        if(!localOnly&&!kp&&server===DEFAULT_SERVERS[1]&&hosts.indexOf(DEFAULT_SERVERS[0])>=0)resolveMetadata(DEFAULT_SERVERS[0],false);
      }
      request(discovery,path,2300,'metadata').then(function(body){
        if(discovery.closed)return;
        var response=parseJson(body), verified=FlickMetadata.merge(anchor,response), next=verified&&FlickMetadata.merge(meta,response);
        if(localOnly){
          if(next&&next.kp&&!kp){serverIds[server]=next.kp; if(search&&!search.wanted.play)discover(server);}
        }else if(next)enrich(next,'resolver');
        if(!localOnly&&!kp)alternative();
        settled();
      },function(){if(!discovery.closed){alternative();settled();}});
    }

    function wikidataMetadata(){
      if(destroyed||discovery.closed||String(Lampa.Storage.get('flick_wikidata','false'))!=='true'||(kp&&imdb&&meta.tmdb))return;
      var anchor=meta,url=FlickMetadata.wikidataUrl(anchor);
      if(!url||metadataAttempts.wikidata)return;
      metadataAttempts.wikidata=true;pending++;
      request(discovery,url,6500,'metadata').then(function(body){
        if(discovery.closed)return;
        var response=FlickMetadata.wikidata(anchor,parseJson(body));
        if(response)enrich(FlickMetadata.merge(meta,response),'wikidata');
        pending--;pump();
      },function(){if(!discovery.closed){pending--;pump();}});
    }

    function resolveMissing() {
      wikidataMetadata();
      if(kp||custom.trim()||(!meta.tmdb&&!imdb))return;
      // Use only configured default HTTPS hosts, independently; no proxy or access bypass.
      resolveMetadata(DEFAULT_SERVERS[1],false);
    }

    function titleNumber(item) {
      var match = item.text.match(/\d+/);
      return item.season != null ? item.season : (match && Number(match[0]));
    }

    function readRoute(job, url, depth) {
      if (depth > 4 || !url || job.visited[url]) return Promise.reject(searchError('unsupported'));
      job.visited[url] = true;
      return fetchPage(job.scope, job.route, url).then(function (body) {
        if (job.scope.closed) throw searchError('cancelled');
        var page = readItems(body, job.route, object.movie);
        if (diag) diag.event('enumeration_detail',{route:diag.route(job.route),provider:job.route.id,
          shape:typeof body==='string'&&/^\s*</.test(body)?'html':'other',
          play:page.operations.play,call:page.operations.call,link:page.operations.link,
          missing:page.missing,disallowed:page.disallowed,malformed:page.malformed,restricted:page.blocked});
        if (page.blocked) job.blocked = true;
        var card = SearchPolicy.content(object.movie, imdb, kp || serverIds[job.route.server], meta.tmdb);
        page.items = page.items.filter(function (item) {
          item.identityEvidence = SearchPolicy.evidence(card, item.identityData || {});
          if (item.identityEvidence < 0) { job.rejected++; job.mismatch = true; return false; }
          return true;
        });
        var videos = page.items.filter(function (i) {
          return !i.similar && (i.method === 'play' || i.method === 'call');
        });
        if (!videos.length) {
          var links = page.items.filter(function (i) { return !i.similar && i.method === 'link'; });
          if (!links.length) {
            job.similar = page.items.filter(function (i) { return i.similar; });
            throw searchError(job.blocked ? 'restricted' : job.mismatch ? 'identity_mismatch' : page.malformed ? 'parse_error' : 'invalid_response');
          }
          job.seasons = links;
          var season = job.wanted.season;
          var index = season != null ? links.findIndex(function (i) { return titleNumber(i) === season; }) : job.choice.season;
          if (season != null && index < 0 && links.length > 1) throw searchError('identity_mismatch');
          job.season = links[index] ? index : 0;
          return readRoute(job, links[job.season].url, depth + 1);
        }
        var voices = page.buttons, wish = job.wanted.voice || job.choice.voice_name;
        var voice = voices.find(function (i) {
          return wish && i.text.toLowerCase()===wish.toLowerCase() && (!job.wanted.language||i.audioLanguage===job.wanted.language);
        });
        if (voice && !voice.active && !job.visited[voice.url]) return readRoute(job, voice.url, depth + 1);
        var selected = voices.find(function (i) { return i.active; }) || voice || voices[0];
        job.voice = selected ? voices.indexOf(selected) : 0;
        job.voiceName = selected ? selected.text : '';
        job.voices = voices;
        if (job.wanted.season != null) {
          videos = videos.filter(function (item) {
            return item.season === job.wanted.season ||
              (item.season == null && job.seasons[job.season] && titleNumber(job.seasons[job.season]) === job.wanted.season);
          });
        }
        if (!videos.length) throw searchError('identity_mismatch');
        if (job.wanted.language && !job.wanted.play) {
          videos=videos.filter(function(item){return item.audioLanguage===job.wanted.language;});
          if (!videos.length) throw searchError('language_mismatch');
        }
        videos.forEach(function (item) {
          if (item.season == null && item.episode && job.seasons[job.season]) item.season = titleNumber(job.seasons[job.season]);
        });
        job.videos = videos;
        if (job.wanted.play) {
          var candidates = videos.filter(function (item) {
            return PlaybackPolicy.exact(item, job, job.wanted, !!object.movie.name) && !badMedia[item.url];
          });
          if (!candidates.length) {
            job.manual = videos.some(function (item) { return !badMedia[item.url]; });
            throw searchError('identity_mismatch');
          }
          job.target = candidates[0];
        }
        return job;
      });
    }

    function commit(job) {
      if (activeScope && activeScope !== job.scope) activeScope.close();
      activeScope = job.scope;
      current = job.route;

      statusByRoute[current.url] = 'available';
      balanser = current.id;
      filter_find = { season: job.seasons, voice: job.voices };
      self.replaceChoice({ season: job.season, voice: job.voice, voice_name: job.voiceName });
      renderFocusIndex = last ? scroll.body().find('.flick-item').index(last) : -1;
      playToken++;
      last = headerFocus();
      self.clearImages();
      var targetIndex = job.videos.indexOf(job.target);
      var display = job.videos.map(function (item) {
        var copy = {};
        Object.keys(item).forEach(function (k) { copy[k] = item[k]; });
        return copy;
      });
      autoItem = display[targetIndex] || null;
      if (autoItem && job.wanted.play) autoItem.flickAutoRecovery = true;
      previousList = true;
      self.display(display);

    }

    function applicable(run, route) {
      return run.only ? route.id === run.only : (!route.manual || route.advertised);
    }

    function publishSearchSummary() {
      var run = search || searchSummary;
      if (!run || destroyed) return;
      var routes = pool.routes.filter(function (r) { return applicable(run, r); });
      var statuses = {}, checked = 0, definitive = 0;
      routes.forEach(function (r) {
        var status = run.results[r.url] ? run.results[r.url].status : 'pending';
        statuses[status] = (statuses[status] || 0) + 1;
        if (status !== 'pending' && status !== 'cancelled') checked++;
        if (status === 'available' || status === 'not_found' || status === 'identity_mismatch') definitive++;
      });
      var state = search ? 'pending' : run.reason === 'exhausted' && !run.incomplete && definitive === routes.length ? 'complete' : 'partial';
      var summary = { state: state, routes: routes.length, checked: checked, statuses: statuses,
        unique: Object.keys(run.candidates).length, rejected: run.rejected, selected: run.best ? { provider: run.best.job.route.id, height: run.best.height, identity: run.best.identity } : null,
        firstMs: run.firstMs == null ? null : run.firstMs, elapsedMs: run.ended ? run.ended-run.started : Date.now()-run.started };
      filter.render().find('.filter--sort').attr('data-flick-search', JSON.stringify(summary)).attr('title',tr('search_'+state)+' '+checked+'/'+routes.length);
    }

    function stopSearch(keep, reason) {
      if (!search) return;
      var run = search;
      search = null;
      clearTimeout(run.timer);
      run.jobs.forEach(function (job) {
        if (job !== keep) job.scope.close();
        statusByRoute[job.route.url] = 'cancelled';
        run.results[job.route.url] = FlickModels.SearchResult(job.route.url, 'cancelled', []);
        if (reason === 'playback' && !run.wanted.play) delete tried[job.key];
      });
      run.jobs = [];
      run.reason = reason || 'cancelled';
      run.ended = Date.now();
      run.incomplete = !!(pending || discoveryIncomplete || pool.truncated);
      searchSummary = run;
      if(typeof diag!=='undefined'&&diag) {
        var applicableRoutes=pool.routes.filter(function(r){return applicable(run,r);});
        var checked=applicableRoutes.filter(function(r){var v=run.results[r.url];return v&&v.status!=='pending'&&v.status!=='cancelled';}).length;
        diag.event('search_end',{status:reason||'cancelled',duration:run.ended-run.started,routes:applicableRoutes.length,checked:checked,unchecked:applicableRoutes.length-checked,unique:Object.keys(run.candidates).length,rejected:run.rejected,firstMs:run.firstMs,bestMs:run.bestMs});
      }
      publishSearchSummary();
    }

    function pauseSearchForPlayback() {
      if (search && !search.wanted.play) pausedSearch = {run:search, tried:tried, expires:Date.now()+120000};
      stopSearch(null,'playback');
      if (searchSummary && searchSummary.deferred) {
        searchSummary.deferred.scope.close();
        searchSummary.deferred = null;
      }
    }

    function resumeSearch() {
      var saved=pausedSearch;
      pausedSearch=null;
      if (!saved || saved.expires<Date.now() || !active() || search || Lampa.Player.opened()) return;
      var run=saved.run;
      search=run;
      tried=saved.tried;
      run.ended=null;
      run.preserveView=true;
      run.timer=setTimeout(function(){exhausted('budget');},24000);
      if(diag)diag.event('search_resume',{status:'pending',unique:Object.keys(run.candidates).length});
      publishSearchSummary();
      pump();
    }

    function accept(run, job) {
      if (search !== run || destroyed) return;
      statusByRoute[job.route.url] = 'available';
      run.results[job.route.url] = FlickModels.SearchResult(job.route.url, 'available', job.videos);
      var candidates = job.videos.map(function (item) {
        return run.wanted.play && !PlaybackPolicy.exact(item, job, run.wanted, !!object.movie.name) ? null : SearchPolicy.candidate(item, job, run.wanted, run.history, !!object.movie.name);
      }).filter(Boolean).sort(SearchPolicy.compare);
      run.rejected += job.rejected + job.videos.length - candidates.length;
      candidates.forEach(function (c) { if (!run.candidates[c.dedup] || SearchPolicy.compare(c,run.candidates[c.dedup]) < 0) run.candidates[c.dedup] = c; });
      if (run.firstMs == null) run.firstMs = Date.now()-run.started;
      if(typeof diag!=='undefined'&&diag)diag.event('enumeration',{route:diag.route(job.route),provider:job.route.id,status:'available',count:job.videos.length,rejected:job.rejected+job.videos.length-candidates.length,level:candidates.some(function(c){return c.identity===2;})?1:0,height:candidates[0]?candidates[0].height:0,seasons:(job.seasons||[]).length,episodes:job.videos.filter(function(v){return v.episode!=null;}).length,voices:(job.voices||[]).length,seasonNumbers:job.videos.map(function(v){return v.season;}).concat((job.seasons||[]).map(titleNumber)),episodeNumbers:job.videos.map(function(v){return v.episode;}),voiceIds:(job.voices||[]).map(function(v){return diag.voice(v.text);}).concat(job.videos.map(function(v){return diag.voice(v.rawVoice||v.voice_name);}))});
      if (run.wanted.play) {
        if (candidates.length) job.target = candidates[0].item;
        if (!job.target) { job.manual = true; run.manual = job; job.scope.close(); return pump(); }
        stopSearch(job, 'playback');
        return commit(job);
      }
      if(run.best && run.best.item.identityData && typeof meta!=='undefined'){
        var fresh=SearchPolicy.evidence(SearchPolicy.content(object.movie,imdb,kp||serverIds[run.best.job.route.server],meta.tmdb),run.best.item.identityData);
        if(fresh<0)run.best=null;
        else run.best.identity=fresh;
      }
      var better = candidates[0] && (!run.best || SearchPolicy.compare(candidates[0], run.best) < 0);
      if (better) {
        run.best = candidates[0];
        run.bestMs=Date.now()-run.started;
        if (!object.movie.name) job.videos.sort(function (a,b) {
          var ca = SearchPolicy.candidate(a, job, run.wanted, run.history, false);
          var cb = SearchPolicy.candidate(b, job, run.wanted, run.history, false);
          return ca && cb ? SearchPolicy.compare(ca,cb) : ca ? -1 : cb ? 1 : 0;
        });
      }
      if (run.preserveView) job.scope.close();
      else if (better && (!menuFrame || !current)) { if (run.deferred) { run.deferred.scope.close(); run.deferred = null; } commit(job); }
      else if (better) { if (run.deferred) run.deferred.scope.close(); run.deferred = job; }
      else if (!current && run.only) commit(job);
      else if (!current && !run.manual) run.manual = job;
      else job.scope.close();
      updateSources();
      pump();
    }

    function applyDeferred() {
      var run = search || searchSummary;
      if (run && run.deferred && !menuFrame && !run.wanted.play && !destroyed) {
        var job = run.deferred;
        run.deferred = null;
        commit(job);
      }
    }

    function exhausted(reason) {
      var run = search;
      if (!run) return;
      stopSearch(null, reason || 'exhausted');
      if (current && previousList && !run.wanted.play) { applyDeferred(); updateSources(); return; }
      if (destroyed) return;
      finishRecovery();
      if (run.manual) {
        autoItem = null;
        Lampa.Noty.show(Lampa.Lang.translate('flick_choose_version'));
        commit(run.manual);
      } else if (run.wanted.play && previousList) {
        // Keep the remaining episodes and the user's position even if all mirrors fail.
        Lampa.Noty.show(tr('no_spare'));
        scroll.body().find('.flick-loading').remove();
        scroll.body().prepend($('<div class="flick-recovery"></div>').text(tr('no_spare')));
        updateSources();
        refreshContent();
      } else if (run.similar && !run.wanted.play) {
        current = run.similar.route;
        balanser = current.id;
        self.similars(run.similar.similar);
      } else {
        var empty = Lampa.Template.get('flick_empty', {});
        var reason = run.blocked ? tr('blocked') : tr(didRespond ? 'no_results' : 'no_server');
        empty.find('.flick-empty__title').text(reason);
        if (run.only) empty.find('.flick-empty__time').text(sources[run.only] ? sources[run.only].name : requestedName);
        var retry = $('<div class="flick-empty__btn selector"></div>').text(Lampa.Lang.translate('flick_retry'));
        retry.on('hover:enter', function () {
          if (!active()) return;
          if (run.only && sources[run.only]) begin({}, run.only);
          else Lampa.Activity.replace();
        });
        empty.find('.flick-empty__buttons').append(retry);
        if (filter_sources.length || connectionOffers().length) {
          $('<div class="flick-empty__btn selector"></div>').text(tr('change_source'))
            .on('hover:enter', function () { showSources(); }).appendTo(empty.find('.flick-empty__buttons'));
        }
        scroll.clear();
        scroll.append(empty);
        updateSources();
        refreshContent();
      }
    }

    function attemptKey(run, route) {
      return run.wanted.play ? route.url : self.requestParams(route.url,route.server);
    }

    function launch(run, route, direct) {
      var key=direct || attemptKey(run,route);
      tried[key]=true;
      if(direct)tried[attemptKey(run,route)]=true;
      var job = {
        scope: new Scope(), route: route, key:key, wanted: run.wanted, visited: Object.create(null),
        rejected: 0, choice: self.getChoice(route.id), seasons: direct ? filter_find.season : [], season: direct ? self.getChoice(route.id).season : 0
      };
      if(typeof diag!=='undefined'&&diag) {
        job.scope.phase='enumeration';
        job.scope.requestId=diag.requestId;
        job.scope.trace=function(phase,status,duration,httpStatus,requestId){diag.event('request',{route:diag.route(route),provider:route.id,phase:phase,status:status,duration:duration,httpStatus:httpStatus,request:requestId});};
        diag.event('launch',{route:diag.route(route),provider:route.id});
      }
      run.jobs.push(job);
      statusByRoute[route.url] = 'pending';
      run.results[route.url] = FlickModels.SearchResult(route.url, 'pending', []);
      adapter.enumeration(job, direct || self.requestParams(route.url, route.server), 0).then(function () {
        if (search !== run || destroyed) return;
        run.jobs.splice(run.jobs.indexOf(job), 1);
        if (run.wanted.play && recoveryPlan) recoveryPlan.routes[route.url]=true;
        accept(run, job);
      }, function (error) {
        if (search !== run || destroyed) return;
        job.scope.close();
        if (run.wanted.play && recoveryPlan) recoveryPlan.routes[route.url]=true;
        if (job.blocked) run.blocked = true;
        var status = error && error.status || 'invalid_response';
        if (typeof recordHealth === 'function') recordHealth(route, status);
        statusByRoute[route.url] = status;
        if(typeof diag!=='undefined'&&diag)diag.event('enumeration',{route:diag.route(route),provider:route.id,status:status,rejected:job.rejected});
        run.results[route.url] = FlickModels.SearchResult(route.url, status, []);
        run.rejected += job.rejected;
        run.jobs.splice(run.jobs.indexOf(job), 1);
        if (job.manual && !run.manual) run.manual = job;
        if (job.similar && job.similar.length && !run.similar) run.similar = job;
        updateSources();
        pump();
      });
    }

    function pump() {
      if (!search || destroyed) return;
      var run = search;
      var available = pool.routes.filter(function (r) {
        if (r.manual && !r.advertised && (resolving || (wtchPending && WTCH_CHOICES[r.id]))) return false;
        return !tried[attemptKey(run,r)] && applicable(run,r);
      });
      // A known same-provider mirror gets its recovery chance before another provider.
      if (run.wanted.play) {
        var mirrors = available.filter(function (r) { return r.id === run.prefer; });
        if (mirrors.length || run.jobs.some(function (job) { return job.route.id === run.prefer; })) available=mirrors;
      }
      available.sort(function (a,b) {
        return (run.wanted.play ? Number(b.id===run.prefer)-Number(a.id===run.prefer) : 0) ||
          (typeof routeCooling === 'function' ? Number(routeCooling(a))-Number(routeCooling(b)) : 0) ||
          Number(b.id === run.prefer)-Number(a.id === run.prefer) ||
          Number(a.rch)-Number(b.rch) || Number(typeof run.history === 'function' ? run.history(b) : b.server===run.history)-Number(typeof run.history === 'function' ? run.history(a) : a.server===run.history) ||
          (a.url < b.url ? -1 : a.url > b.url ? 1 : 0);
      });
      while (run.jobs.length < 2 && available.length) {
        var i = available.findIndex(function (r) {
          return !run.jobs.some(function (job) { return job.route.id === r.id; });
        });
        if (i < 0) break;
        launch(run, available.splice(i, 1)[0]);
      }
      if (!run.jobs.length && !pending) exhausted();
    }

    function begin(wanted, only, direct) {
      clearTimeout(recoveryTimer);
      recoveryTimer = null;
      stopSearch();
      if (!wanted.play) {
        pausedSearch=null;
        var language=Lampa.Storage.get('flick_audio_language','auto');
        wanted.preferredLanguage = SearchPolicy.language(language==='auto' ? Lampa.Storage.get('language','ru') : language);
      }
      if (searchSummary && searchSummary.deferred) { searchSummary.deferred.scope.close(); searchSummary.deferred = null; }
      if (activeScope) activeScope.close();
      cancelResolution();
      playToken++;
      autoItem = null;
      tried = Object.create(null);
      if (!wanted.play) { badMedia = Object.create(null); if (typeof recoveryPlan !== 'undefined') recoveryPlan = null; }
      else if (current) {
        if (recoveryPlan) Object.keys(recoveryPlan.routes).forEach(function (key) { tried[key] = true; });
        tried[current.url] = true;
      }
      if (wanted.play) {
        scroll.body().find('.flick-recovery').remove();
      } else {
        previousList = null;
        if (!direct) {
          balanser = only || '';
          if (!only || sources[only]) requestedName = '';
          current = null;
          filter_find = { season: [], voice: [] };
          filter.set('filter', []);
          filter.chosen('filter', []);
        }
        self.reset();
        updateSources();
        refreshContent();
      }
      var healthSnapshot = JSON.parse(JSON.stringify(routeHistory)), healthTime=Date.now();
      search = { wanted: wanted, jobs: [], prefer: only || balanser || '', only: only,
        results: Object.create(null), candidates: Object.create(null), rejected: 0, started: Date.now(),
        history: function(route) { return PlaybackPolicy.recent(healthSnapshot,String(routeKey(route)),healthTime); } };
      search.timer = setTimeout(function () { exhausted('budget'); }, 24000);
      publishSearchSummary();
      if (direct) launch(search, current, direct);
      else pump();
    }

    function startDiscovery() {
      if (object.balanser && object.url) {
        var url = https(object.url.replace('rjson=', 'nojson='));
        if (url) {
          var host = new URL(url).origin;
          pool.add(host, [{ name: object.balanser, url: url }]);
          current = pool.routes[0];
          if (current) { didRespond = true; return begin({}, current.id, url); }
        }
      }
      var cached=FlickMetadata.recall(meta,Date.now());
      if(cached)enrich(cached,'cache');
      var tmdb=Lampa.Api.sources.tmdb;
      if(!imdb&&meta.tmdb&&tmdb&&tmdb.external_imdb_id){
        // No delay to first discovery; keep the run open for bounded late enrichment.
        pending++;
        var settled=false;
        function done(){if(settled)return;settled=true;clearTimeout(timer);discovery.release(cancelMetadata);pending--;pump();}
        function cancelMetadata(){clearTimeout(timer);settled=true;}
        var timer=setTimeout(done,4500);
        discovery.keep(cancelMetadata);
        tmdb.external_imdb_id({type:object.movie.name?'tv':'movie',id:meta.tmdb},function(id){
          if(settled||destroyed||discovery.closed)return;
          id=FlickMetadata.id(id,true);
          if(id&&!imdb){enrich({kind:meta.kind,tmdb:meta.tmdb,kp:meta.kp,imdb:id},'lampa');resolveMissing();}
          done();
        });
      }
      if(!custom.trim()&&!object.movie.name){
        pool.add(DEFAULT_SERVERS[0],['cdnvideohub','hdvb','rutubemovie'].map(function(key){
          return {name:WTCH_CHOICES[key],balanser:key,url:'/lite/'+key};
        }),true);
      }
      metadataStarted=true;
      hosts.forEach(discover);
      resolveMissing();
      if(manualIntent){updateSources();pump();}
      else begin({});
    }

    function fallback(item, reason, recorded) {
      if (!active() || search || !current) return;
      if (!recoveryPlan) recoveryPlan = PlaybackPolicy.plan(Date.now());
      if (!recoveryPlan.recovering) { recoveryPlan.started=Date.now(); recoveryPlan.recovering=true; }
      recoveryPlan.routes[current.url]=true;
      badMedia[item.url] = true;
      if (!recorded) recordHealth(current,reason || 'resolution_error');
      var voice = item.rawVoice || '';
      var wanted = {play:true, season:item.season, episode:item.episode, voice:voice, language:SearchPolicy.language(item.audioLanguage), identity:item.identityEvidence || 0, version:item.version};
      if (recoveryPlan.attempts >= 6 || Date.now()-recoveryPlan.started >= 45000 || !wanted.identity || !SearchPolicy.norm(voice) || wanted.language==='UNKNOWN') {
        finishRecovery();
        Lampa.Noty.show(tr('no_spare'));
        scroll.body().find('.flick-recovery').remove();
        scroll.body().prepend($('<div class="flick-recovery"></div>').text(tr('no_spare')));
        updateSources(); refreshContent();
        return;
      }
      Lampa.Noty.show(tr('next'));
      begin(wanted);
    }

    function resolveFile(file) {
      var route=current, scope=playback;
      var primaryMedia = [], qualityMedia = [];
      function record(target) {
        if (!scope.resolutionTrace) return undefined;
        return function(reason) {
          if (target.length < 8 && target.indexOf(reason) < 0) target.push(reason);
        };
      }
      function classify(data, shape, reason, quality) {
        if (scope.resolutionTrace) scope.resolutionTrace({operation:file.method,shape:shape,reason:reason,
          hasUrl:!!(data && Object.prototype.hasOwnProperty.call(data,'url')),
          hasQuality:!!(data && Object.prototype.hasOwnProperty.call(data,'quality')),
          primaryMedia:primaryMedia,qualityMedia:qualityMedia,
          count:Object.keys(quality || {}).length,height:SearchPolicy.height({quality:quality})});
      }
      if (file.method === 'play') {
        var safe=mediaUrl(file.url,route.server,record(primaryMedia));
        var directReason = safe ? 'accepted' : file.url ? 'disallowed_media' : 'missing_media';
        classify(file,'item',directReason,file.qualitys || file.quality);
        if (!safe) return Promise.reject(searchError(directReason));
        return Promise.resolve(file);
      }
      if (file.stream && Lampa.Platform.is('apple') && Lampa.Storage.field('player') !== 'inner') {
        classify(file,'item','external_stream');
        return Promise.resolve({ url: file.stream });
      }
      return fetchPage(scope, route, file.url).then(function (body) {
        var json = parseJson(body);
        var shape = Array.isArray(json) ? 'array' : json && typeof json === 'object' ? 'object' :
          typeof body === 'string' && /^\s*</.test(body) ? 'html' : 'other';
        var cause, url, quality;
        if (shape !== 'object') cause = 'parse_error';
        else if (json.accsdb || unavailable(json.title) || unavailable(json.msg)) cause = 'restricted';
        else {
          var resolvedLanguage=SearchPolicy.audioLanguage(json), listedLanguage=SearchPolicy.language(file.audioLanguage);
          if (resolvedLanguage!=='UNKNOWN' && listedLanguage!=='UNKNOWN' && resolvedLanguage!==listedLanguage) cause='language_mismatch';
          quality = qualityMap(json.quality, route.server, record(qualityMedia));
          url = mediaUrl(json.url, route.server, record(primaryMedia));
          if (!url && json.url != null && json.url !== '') cause = cause || 'disallowed_media';
          else if (!url) {
            var keys = Object.keys(quality).sort(function(a,b) {
              return SearchPolicy.qualityHeight(b) - SearchPolicy.qualityHeight(a) || (a < b ? -1 : 1);
            });
            url = keys.length ? quality[keys[0]] : '';
            if (!url) cause = cause || (json.quality && typeof json.quality==='object' && Object.keys(json.quality).length ? 'disallowed_media' : 'missing_media');
          }
          if (url && badMedia[url]) cause = cause || 'failed_media';
        }
        classify(json,shape,cause || 'accepted',quality);
        if (cause) throw searchError(cause);
        return { url: url, quality: quality, audioLanguage:resolvedLanguage==='UNKNOWN'?listedLanguage:resolvedLanguage, subtitles: json.subtitles,
          subtitles_call: apiUrl(json.subtitles_call, route.server), segments: json.segments, headers: json.headers };
      });
    }

    function cancelResolution() {
      if (playback) playback.close();
      playback = null;
      var request = resolutionRequest;
      resolutionRequest = null;
      if (request && request.loading) scroll.body().find('.flick-resolving').remove();
    }

    this.getFileUrl = function (file, callback) {
      if (!active() || (resolutionRequest && resolutionRequest.file === file)) return;
      cancelResolution();
      playback = new Scope();
      var token = ++playToken;
      if(diag){
        var route = current;
        playback.phase='resolution';
        playback.requestId=diag.requestId;
        playback.trace=function(phase,status,duration,httpStatus,requestId){
          diag.event('request',{phase:phase,status:status,duration:duration,httpStatus:httpStatus,request:requestId,attempt:token,operation:file.method,route:diag.route(route),provider:route&&route.id});
        };
        playback.resolutionTrace=function(fields){
          fields.route=diag.route(route); fields.provider=route&&route.id; fields.attempt=token;
          diag.event('resolution_detail',fields);
        };
      }
      var state = { file: file, loading: file.method !== 'play' };
      resolutionRequest = state;
      // The global Loading controller can close somebody else's window and
      // blocks source selection. A local non-selectable indicator is sufficient.
      if (state.loading) scroll.body().prepend($('<div class="flick-recovery flick-resolving"></div>').text(Lampa.Lang.translate('loading')));
      function finish(result, failure) {
        if (destroyed || token !== playToken || resolutionRequest !== state) return;
        resolutionRequest = null;
        if (state.loading) scroll.body().find('.flick-resolving').remove();
        if (!active() || Lampa.Select.opened()) return;
        if(diag)diag.event('resolution',{route:diag.route(current),provider:current&&current.id,status:result?'ok':failure||'resolution_error',level:result?2:0,attempt:token,operation:file.method,language:result&&result.audioLanguage||file.audioLanguage,identity:file.identityEvidence});
        callback(result, result && file.method !== 'play' ? result : {}, failure);
      }
      adapter.resolution(file).then(finish, function (error) { finish(false, error && error.status || 'resolution_error'); });
    };
    function clarificationId() {
      return Lampa.Utils.hash(object.movie.number_of_seasons ? object.movie.original_name : object.movie.original_title);
    }
    function clarificationAdd(value) {
      var all = parseJson(Lampa.Storage.get('clarification_search', '{}')) || {};
      all[clarificationId()] = value;
      Lampa.Storage.set('clarification_search', JSON.stringify(all));
    }
    function clarificationDelete() {
      var all = parseJson(Lampa.Storage.get('clarification_search', '{}')) || {};
      delete all[clarificationId()];
      Lampa.Storage.set('clarification_search', JSON.stringify(all));
    }

    // --- Request params ---
    this.requestParams = function (url, server) {
      var query = [];
      var card_source = object.movie.source || 'tmdb';
      query.push('id=' + encodeURIComponent(object.movie.id));
      if (imdb) query.push('imdb_id=' + encodeURIComponent(imdb));
      var kinopoisk = kp || serverIds[server];
      if (kinopoisk) query.push('kinopoisk_id=' + encodeURIComponent(kinopoisk));
      if (meta.tmdb) query.push('tmdb_id=' + encodeURIComponent(meta.tmdb));
      if (object.movie.keywords && object.movie.keywords.results) {
        for (var i = 0, a = object.movie.keywords.results; i < a.length; i++) {
          if (a[i].name === 'anime') { query.push('anime=1'); break; }
        }
      }
      query.push('title=' + encodeURIComponent(object.clarification ? object.search : (object.movie.title || object.movie.name)));
      query.push('original_title=' + encodeURIComponent(object.movie.original_title || object.movie.original_name || ''));
      query.push('serial=' + (object.movie.name ? 1 : 0));
      query.push('original_language=' + (object.movie.original_language || ''));
      query.push('year=' + ((object.movie.release_date || object.movie.first_air_date || '0000') + '').slice(0, 4));
      query.push('source=' + card_source);
      query.push('clarification=' + (object.clarification ? 1 : 0));
      query.push('similar=' + (object.similar ? 'true' : 'false'));
      query.push('rchtype=' + clientType());
      return url + (url.indexOf('?') >= 0 ? '&' : '?') + query.join('&');
    };


    // --- Balanser tracking ---
    this.updateBalanser = function (name) {
      var last_select = Lampa.Storage.cache('online_last_balanser', 3000, {});
      last_select[object.movie.id] = name;
      Lampa.Storage.set('online_last_balanser', last_select);
    };

    // --- Owned menu lifecycle ---
    function keepSourceButton() {
      filter.render().find('.filter--sort').removeClass('hide').addClass('selector');
    }

    function headerFocus() {
      return last && filter.render()[0].contains(last) ? last : false;
    }

    function refreshContent() {
      if (!active() || Lampa.Select.opened() || Lampa.Player.opened()) return;
      if (Lampa.Controller.enabled().name === 'content') Lampa.Controller.enable('content');
    }

    function restoreContent() {
      if (!active() || Lampa.Select.opened() || Lampa.Player.opened()) return;
      Lampa.Controller.toggle('content');
    }

    function showOwnedMenu(title, rows, choose, onBack) {
      if (!active() || Lampa.Select.opened() || Lampa.Player.opened()) return;
      // Select mutates its rows (title, selected); never give it live Filter data.
      var frame = {};
      menuFrame = frame;
      var snapshot = rows.map(function (row) {
        var copy = {};
        Object.keys(row).forEach(function (key) { copy[key] = row[key]; });
        return copy;
      });
      Lampa.Select.show({
        title: title, items: snapshot,
        onBack: function () {
          if (menuFrame !== frame) return;
          menuFrame = null;
          if (!active()) return;
          if (onBack) onBack(); else { applyDeferred(); restoreContent(); }
        },
        onSelect: function (row) {
          if (menuFrame !== frame) return;
          menuFrame = null;
          if (!active()) return;
          // Native Select.hide already ran; a second close would invoke stale onBack.
          restoreContent();
          choose(row);
        }
      });
    }

    function selectSource(id, force) {
      if (!active() || (!sources[id] && !force)) return;
      if (!force && search && search.only === id) return;
      if (!force && current && current.id === id && previousList) {
        manualIntent = true;
        stopSearch(null, 'manual');
        if (searchSummary && searchSummary.deferred) { searchSummary.deferred.scope.close(); searchSummary.deferred = null; }
        updateSources();
        return;
      }
      manualIntent = true;
      var old = self.getChoice();
      begin({ voice: old.voice_name }, id);
    }

    function showSources() {
      var rows = filter.get('sort');
      if (!rows.length) rows = [{ title: search || pending || resolving ? Lampa.Lang.translate('loading') : tr('no_results'), noenter: true }];
      showOwnedMenu(tr('source'), rows, function (row) {
        if (row.connectSource) return chooseRoute(row.connectSource);
        if (!sources[row.source]) return;
        if (manualOnly(row.source) && allowHttp && hosts.indexOf(WTCH) < 0 && WTCH_CHOICES[row.source]) return chooseRoute(row.source);
        selectSource(row.source);
      });
    }

    function showFilters() {
      var route = current, valuesAtOpen = filter_find;
      var rows = filter.get('filter');
      if (!rows.length) return;
      showOwnedMenu(Lampa.Lang.translate('title_filter'), rows, function (row) {
        if (row.reset) {
          clarificationDelete();
          self.replaceChoice({ season: 0, voice: 0, voice_url: '', voice_name: '' });
          Lampa.Activity.replace({ clarification: 0, similar: 0 });
        } else if (row.items && route === current && valuesAtOpen === filter_find) {
          var values = (filter_find[row.stype] || []).slice();
          showOwnedMenu(row.title, row.items, function (sub) {
            var chosen = values[sub.index];
            if (!chosen || route !== current || filter_find[row.stype][sub.index] !== chosen) return;
            var choice = self.getChoice();
            if (choice[row.stype] === sub.index) return;
            choice[row.stype] = sub.index;
            if (row.stype === 'voice') choice.voice_name = chosen.text;
            self.saveChoice(choice);
            manualIntent = true;
            var wanted={voice:choice.voice_name};
            if (row.stype==='voice' && chosen.audioLanguage!=='UNKNOWN') wanted.language=chosen.audioLanguage;
            begin(wanted, balanser, chosen.url);
          }, showFilters);
        }
      });
    }

    // --- Initialize ---
    this.initialize = function () {
      var _this = this;
      this.loading(true);

      filter.onSearch = function (value) {
        clarificationAdd(value);
        Lampa.Activity.replace({ search: value, clarification: true, similar: true });
      };
      filter.onBack = function () { restoreContent(); };
      filter.render().find('.filter--search').appendTo(filter.render().find('.torrent-filter'));

      // Own only the handlers on our Filter instance's DOM. Native Filter.show
      // automatically reopens parent menus; use native Select snapshots instead.
      filter.render().find('.filter--sort').off('hover:enter').on('hover:enter', function () {
        showSources();
      });
      filter.render().find('.filter--filter').off('hover:enter').on('hover:enter', function () {
        showFilters();
      });

      if (filter.addButtonBack) filter.addButtonBack();
      filter.render().find('.selector').on('hover:focus', function (e) { last = e.target; });
      filter.render().find('.filter--sort span').text(Lampa.Lang.translate('flick_source'));
      scroll.body().addClass('torrent-list');
      files.appendFiles(scroll.render());
      files.appendHead(filter.render());
      scroll.minus(files.render().find('.explorer__files-head'));
      scroll.body().append(Lampa.Template.get('flick_loading', {}));
      keepSourceButton();
      this.loading(false);

      startDiscovery();
    };

    function routeKey(route) { return Lampa.Utils.hash(route.server + '|' + route.id + '|' + route.url.split('?')[0]); }
    function recordHealth(route, kind) {
      if (!route || destroyed) return;
      if(diag)diag.event('health',{route:diag.route(route),provider:route.id,status:kind==='stable'||kind==='started'?'ok':kind});
      routeHistory = PlaybackPolicy.record(routeHistory, String(routeKey(route)), kind, Date.now());
      Lampa.Storage.set('flick_route_health', routeHistory);
    }
    function routeCooling(route) { return PlaybackPolicy.cooling(routeHistory, String(routeKey(route)), Date.now()); }
    function formatCompatible(url) {
      if (Lampa.Storage.field('player') !== 'inner') return null;
      var m = /\.(webm|mp4|m4v|ogv)(?:[?#]|$)/i.exec(url || '');
      if (!m) return null; // HLS/DASH/external support is not inferable from a filename.
      var video = document.createElement('video'), ext=m[1].toLowerCase();
      if (!video.canPlayType) return null;
      return !!video.canPlayType(ext==='webm'?'video/webm':ext==='ogv'?'video/ogg':'video/mp4');
    }
    function monitor(entry, item) {
      var route = current;
      var alternatives = PlaybackPolicy.alternatives(entry.url, entry.url_reserve, entry.flickRawQuality || entry.quality, (item.stream || ''));
      delete entry.flickRawQuality;
      delete entry.url_reserve;
      entry.flickOwner = owner;
      entry.flickPlayback = {level:typeof entry.url === 'string' && entry.url ? 2 : item.identityEvidence>0 ? 1 : 0, identity:item.identityEvidence || 0, compatible:formatCompatible(entry.url),
        language:SearchPolicy.language(item.audioLanguage), claimedHeight:Math.max(SearchPolicy.height(item),SearchPolicy.height({quality:entry.quality})),attempt:playToken,
        confirmation:Lampa.Storage.field('player')==='inner'?'PENDING':'UNKNOWN', last:null, run:0, wall:0};
      if (entry.flickPlayback.compatible===true) entry.flickPlayback.level=3;
      entry.flickRoute = String(routeKey(route));
      playbackEvidence('playback_prepare',route,entry.flickPlayback);
      entry.error = function (work, retry) {
        if (destroyed || route !== current || !active() || work !== Lampa.Player.playdata() || !Lampa.Player.opened()) return;
        if (!recoveryPlan) recoveryPlan = PlaybackPolicy.plan(Date.now());
        if (!recoveryPlan.recovering) { recoveryPlan.started = Date.now(); recoveryPlan.recovering = true; }
        badMedia[work.url] = true;
        recordHealth(route, 'stream_error');
        while (alternatives.length) {
          var url = alternatives.shift();
          if (url === work.url || badMedia[url] || formatCompatible(url) !== true) continue;
          if (!PlaybackPolicy.take(recoveryPlan, Date.now())) break;
          work.url = url;
          work.timeline = null; // No proof that the reserve has an identical time axis.
          var state=work.flickPlayback;
          state.level=3;state.compatible=true;state.confirmation='PENDING';state.last=null;state.run=0;state.wall=0;
          state.width=null;state.height=null;
          retry(url);
          return;
        }
        entry.error = null;
        badMedia[entry.url] = true;
        var token = playToken;
        clearTimeout(recoveryTimer);
        recoveryTimer = setTimeout(function () {
          recoveryTimer = null;
          if (token !== playToken || !active() || route !== current || work !== Lampa.Player.playdata() || !Lampa.Player.opened()) return;
          recovering = work;
          fallback(item, 'stream_error', true);
        }, 0);
      };
    }

    var replacingPlayback=false;
    function finishRecovery(replace) {
      var work = recovering;
      recovering = null;
      if (work && Lampa.Player.playdata() === work && Lampa.Player.opened()) {
        replacingPlayback=replace===true;
        try { Lampa.Player.close(); } finally { replacingPlayback=false; }
      }
    }

    function cancelRecovery() {
      clearTimeout(recoveryTimer);
      recoveryTimer = null;
      observedWork=observedVideo=observedUrl=null;
      if (!recovering) { if (!search || !search.wanted.play) { if (resolutionRequest) { playToken++; cancelResolution(); } return; } }
      recordHealth(current,'cancelled');
      recovering = null;
      recoveryPlan = null;
      stopSearch(null, 'cancelled');
      playToken++;
      autoItem = null;
      cancelResolution();
    }

    function rememberSource(data) {
      if (!current || destroyed || marked === data || data.flickRoute !== String(routeKey(current))) return;
      marked = data;
      if (data.flickMark) data.flickMark();
      Lampa.Storage.set('flick_active_server', current.server);
      self.updateBalanser(current.id);
    }

    var observedWork, observedVideo, observedUrl;
    function playbackEvidence(kind,route,state) {
      if(diag)diag.event(kind,{route:diag.route(route),provider:route.id,attempt:state.attempt,level:state.level,
        width:state.width,height:state.height,claimedHeight:state.claimedHeight,language:state.language,
        identity:state.identity,compatible:state.compatible});
    }
    function onPlayable(event) {
      var data = Lampa.Player.playdata();
      if (!data || !current || data.flickOwner !== owner || data.flickRoute !== String(routeKey(current)) || !active() || !Lampa.Player.opened()) return;
      var state = data.flickPlayback;
      var video = typeof Lampa.PlayerVideo.video === 'function' && Lampa.PlayerVideo.video();
      if (!state || !video || typeof video.currentTime !== 'number' || !event) return;
      if (observedWork !== data || observedUrl !== data.url || observedVideo !== video) {
        observedWork=data; observedUrl=data.url; observedVideo=video; state.last=null; state.run=0; state.wall=0;
        state.compatible=formatCompatible(data.url); state.confirmation='PENDING'; state.height=null; state.width=null;
        state.level=state.compatible===true ? 3 : 2;
      }
      var old = state.level;
      PlaybackPolicy.sample(state, video.currentTime, Date.now(), !video.paused && !video.seeking && video.readyState>=2 && Math.abs(event.current-video.currentTime)<0.2);
      if (state.level>=4) {
        state.width=video.videoWidth || null; state.height=video.videoHeight || null;
      }
      if (state.level>=4 && old<4) {
        state.confirmation='STARTED'; rememberSource(data); recordHealth(current,'started');
        playbackEvidence('playback',current,state);
      }
      if (state.level===5 && old<5) { state.confirmation='STABLE'; recordHealth(current,'stable'); playbackEvidence('playback',current,state); }
      // Diagnostics expose no stream URL or timestamps from personal playback.
      filter.render().find('.filter--sort').attr('data-flick-playback', JSON.stringify({level:state.level,identity:state.identity,
        compatible:state.compatible,confirmation:state.confirmation,language:state.language,claimedHeight:state.claimedHeight,
        width:state.width || null,height:state.height || null}));
    }

    // --- Play element ---
    this.toPlayElement = function (file) {
      return {
        title:      file.title,
        url:        file.url,
        quality:    file.qualitys,
        timeline:   file.timeline,
        subtitles:  file.subtitles,
        segments:   file.segments,
        flickMark:  file.mark,
        season:     file.season,
        episode:    file.episode,
        voice_name: file.voice_name,
        thumbnail:  file.thumbnail
      };
    };

    this.orUrlReserve = function (data) {
      if (data.url && typeof data.url === 'string' && data.url.indexOf(' or ') !== -1) {
        var parts = data.url.split(' or ');
        data.url = parts[0];
        data.url_reserve = parts[1];
      }
    };

    this.setDefaultQuality = function (data) {
      if (Lampa.Arrays.getKeys(data.quality || {}).length) {
        data.flickRawQuality = {};
        Object.keys(data.quality).forEach(function(q){data.flickRawQuality[q]=data.quality[q];});
        for (var q in data.quality) {
          if (formatCompatible(data.quality[q].split(' or ')[0]) === false) { delete data.quality[q]; continue; }
          if (parseInt(q) === Lampa.Storage.field('video_quality_default')) {
            data.url = data.quality[q];
            this.orUrlReserve(data);
          }
          if (data.quality[q].indexOf(' or ') !== -1) data.quality[q] = data.quality[q].split(' or ')[0];
        }
      }
    };

    // --- Display ---
    this.display = function (videos) {
      var _this = this;
      this.draw(videos, {
        onEnter: function (item, html) {
          var isRecovery = !!item.flickAutoRecovery;
          delete item.flickAutoRecovery;
          if (!isRecovery) { recoveryPlan = PlaybackPolicy.plan(Date.now()); badMedia = Object.create(null); }
          if (!recoveryPlan || !PlaybackPolicy.take(recoveryPlan, Date.now())) { finishRecovery(); Lampa.Noty.show(tr('no_spare')); return; }
          if (current) recoveryPlan.routes[current.url]=true;
          pauseSearchForPlayback();
          _this.getFileUrl(item, function (json, json_call, failure) {
            if (json && json.url) {
              var playlist = [];
              if (json.audioLanguage) item.audioLanguage=json.audioLanguage;
              var first = _this.toPlayElement(item);
              first.url      = json.url;
              first.headers  = json_call.headers || json.headers;
              first.quality  = Object.keys(json_call.quality || {}).length ? json_call.quality : item.qualitys;
              first.segments = json_call.segments || item.segments;
              first.subtitles = json.subtitles;
              first.subtitles_call = json_call.subtitles_call || json.subtitles_call;
              _this.orUrlReserve(first);
              _this.setDefaultQuality(first);
              if (isRecovery) first.timeline = null;
              var compatible = formatCompatible(first.url);
              if (compatible === false || (isRecovery && compatible !== true)) {
                var alt = PlaybackPolicy.alternatives(first.url, first.url_reserve, first.flickRawQuality || first.quality, item.stream).find(function (url) { return !badMedia[url] && formatCompatible(url)===true; });
                if (alt) { first.url=alt; first.timeline=null; delete first.quality; }
                else { fallback(item,compatible===false?'unsupported':'format_unknown'); return; }
              }

              if (item.season != null) {
                videos.forEach(function (elem) {
                  var cell = _this.toPlayElement(elem);
                  if (elem === item) {
                    cell.url = json.url;
                  } else if (elem.method === 'call') {
                    if (Lampa.Storage.field('player') !== 'inner') {
                      cell.url = elem.stream;
                      delete cell.quality;
                    } else {
                      cell.url = function (call) {
                        _this.getFileUrl(elem, function (stream, sj) {
                          if (stream && stream.url) {
                            if (stream.audioLanguage) elem.audioLanguage=stream.audioLanguage;
                            cell.url = stream.url;
                            cell.quality = sj.quality || elem.qualitys;
                            cell.segments = sj.segments || elem.segments;
                            cell.subtitles = stream.subtitles;
                            _this.orUrlReserve(cell);
                            _this.setDefaultQuality(cell);
                            monitor(cell, elem);
                          } else {
                            if (Lampa.Player.opened()) Lampa.Player.close();
                            fallback(elem);
                            return;
                          }
                          call();
                        });
                      };
                    }
                  } else {
                    cell.url = elem.url;
                  }
                  _this.orUrlReserve(cell);
                  _this.setDefaultQuality(cell);
                  if (elem === item) cell.url = first.url;
                  monitor(cell, elem);
                  playlist.push(cell);
                });
              } else {
                playlist.push(first);
              }

              if (playlist.length > 1) first.playlist = playlist;
              if (first.url) {
                first.isonline = true;
                monitor(first, item);
                finishRecovery(true);
                Lampa.Player.play(first);
                Lampa.Player.playlist(playlist);
                if (first.subtitles_call) _this.loadSubtitles(first.subtitles_call);
                if (!Lampa.Player.opened() && Lampa.Storage.field('player') !== 'inner') {
                  filter.render().find('.filter--sort').attr('data-flick-playback',JSON.stringify({level:first.flickPlayback.level,identity:first.flickPlayback.identity,confirmation:'UNKNOWN'}));
                }
              } else {
                fallback(item);
              }
            } else {
              fallback(item, failure || 'resolution_error');
            }
          });
        },
        onContextMenu: function (item, html, data, call) {
          _this.getFileUrl(item, function (stream) {
            call({ file: stream ? stream.url : '', quality: item.qualitys });
          });
        }
      });

      this.filter({
        season: filter_find.season.map(function (s) { return s.text; }),
        voice:  filter_find.voice.map(function (b) { return b.text; })
      }, this.getChoice());
    };


    this.loadSubtitles = function (link) {
      var safe = apiUrl(link, current.server);
      var scope = playback, token = playToken;
      if (safe && scope) request(scope, safe, 5000).then(function (body) {
        var subs = parseJson(body);
        if (subs && active() && scope === playback && token === playToken && Lampa.Player.opened()) Lampa.Player.subtitles(subs);
      }, function () {});
    };

    // --- Similars ---
    this.similars = function (json) {
      var _this = this;
      scroll.clear();
      json.forEach(function (elem) {
        var info = [];
        var year = ((elem.start_date || elem.year || object.movie.release_date || object.movie.first_air_date || '') + '').slice(0, 4);
        if (year) info.push(year);
        if (elem.details) info.push(elem.details);
        elem.title = elem.title || elem.text;
        elem.time  = elem.time || '';
        elem.info  = info.join('<span class="flick-split">●</span>');
        var item = Lampa.Template.get('flick_folder', { title: label(elem.title), info: elem.info, time: elem.time });
        if (elem.img) {
          var image = $('<img style="height:7em;width:7em;border-radius:0.3em;"/>');
          item.find('.flick-folder__icon').empty().append(image);
          Lampa.Utils.imgLoad(image, elem.img);
        }
        item.on('hover:enter', function () { begin({}, balanser, elem.url); })
            .on('hover:focus', function (e) { last = e.target; scroll.update($(e.target), true); });
        scroll.append(item);
      });
      this.filter({
        season: filter_find.season.map(function (s) { return s.text; }),
        voice:  filter_find.voice.map(function (b) { return b.text; })
      }, this.getChoice());
      refreshContent();
    };

    // --- Choice ---
    this.getChoice = function (for_balanser) {
      var data = Lampa.Storage.cache('online_choice_' + (for_balanser || balanser), 3000, {});
      var save = data[object.movie.id] || {};
      Lampa.Arrays.extend(save, { season: 0, voice: 0, voice_name: '', voice_id: 0, episodes_view: {}, movie_view: '' });
      return save;
    };

    this.saveChoice = function (choice, for_balanser) {
      var data = Lampa.Storage.cache('online_choice_' + (for_balanser || balanser), 3000, {});
      data[object.movie.id] = choice;
      Lampa.Storage.set('online_choice_' + (for_balanser || balanser), data);
    };

    this.replaceChoice = function (choice, for_balanser) {
      var to = this.getChoice(for_balanser);
      Lampa.Arrays.extend(to, choice, true);
      this.saveChoice(to, for_balanser);
    };

    // --- Images ---
    this.clearImages = function () {
      images.forEach(function (img) { img.onerror = function(){}; img.onload = function(){}; img.src = ''; });
      images = [];
    };

    // --- Reset ---
    this.reset = function () {
      last = headerFocus();
      this.clearImages();
      scroll.render().find('.empty').remove();
      scroll.clear();
      scroll.reset();
      scroll.body().append(Lampa.Template.get('flick_loading', {}));
    };

    // --- Loading ---
    this.loading = function (status) {
      if (status) this.activity.loader(true);
      else { this.activity.loader(false); this.activity.toggle(); }
    };

    // --- Filter ---
    this.filter = function (filter_items, choice) {
      var _this = this;
      var select = [];
      var addFilter = function (type, title) {
        var need = _this.getChoice();
        var items = filter_items[type];
        var value = need[type];
        var subitems = items.map(function (name, i) { return { title: name, selected: value === i, index: i }; });
        select.push({ title: title, subtitle: items[value], items: subitems, stype: type });
      };
      filter_items.source = filter_sources;
      select.push({ title: Lampa.Lang.translate('torrent_parser_reset'), reset: true });
      if (filter_items.voice  && filter_items.voice.length)  addFilter('voice',  Lampa.Lang.translate('torrent_parser_voice'));
      if (filter_items.season && filter_items.season.length) addFilter('season', Lampa.Lang.translate('torrent_serial_season'));
      filter.set('filter', select);
      keepSourceButton();
      updateSources();
      this.selected(filter_items);
    };

    this.selected = function (filter_items) {
      var need = this.getChoice();
      var select = [];
      for (var i in need) {
        if (filter_items[i] && filter_items[i].length) {
          if (i === 'voice') select.push(filter_translate[i] + ': ' + filter_items[i][need[i]]);
          else if (i !== 'source' && filter_items.season && filter_items.season.length >= 1) select.push(filter_translate.season + ': ' + filter_items[i][need[i]]);
        }
      }
      filter.chosen('filter', select);
      if (sources[balanser]) filter.chosen('sort', [sources[balanser].name]);
    };

    // --- Episodes ---
    this.getEpisodes = function (season, callback) {
      var tmdb_id = object.movie.id;
      if (['cub', 'tmdb'].indexOf(object.movie.source || 'tmdb') === -1) tmdb_id = object.movie.tmdb_id;
      if (typeof tmdb_id === 'number' && object.movie.name && season && !autoItem) {
        // Metadata is optional. A slow TMDB response must not block playback.
        var done = false;
        function finish(data) {
          if (done) return;
          done = true;
          clearTimeout(timer);
          if (scope) scope.release(cancel);
          callback(data && data.episodes || []);
        }
        var scope = activeScope;
        function cancel() { done = true; clearTimeout(timer); }
        var timer = setTimeout(finish, 1200);
        if (scope) scope.keep(cancel);
        Lampa.Api.sources.tmdb.get('tv/' + tmdb_id + '/season/' + season, {}, finish, function () { finish(); });
      } else { callback([]); }
    };

    // --- Watch history ---
    this.watched = function (set) {
      var file_id = Lampa.Utils.hash(object.movie.original_title || object.movie.original_name || object.movie.title || object.movie.name);
      var watched = Lampa.Storage.cache('online_watched_last', 5000, {});
      if (set) {
        if (!watched[file_id]) watched[file_id] = {};
        Lampa.Arrays.extend(watched[file_id], set, true);
        Lampa.Storage.set('online_watched_last', watched);
        this.updateWatched();
      } else { return watched[file_id]; }
    };

    this.updateWatched = function () {
      var watched = this.watched();
      var body = scroll.body().find('.flick-watched .flick-watched__body').empty();
      if (watched) {
        var line = [tr('history')];
        if (watched.balanser_name) line.push(watched.balanser_name);
        var voice = label(watched.voice_name);
        var title = label(object.movie.title || object.movie.name);
        if (voice && !unavailable(voice) && (!title || voice.indexOf(title.slice(0, 15)) !== 0)) line.push(voice);
        if (watched.season)  line.push(Lampa.Lang.translate('torrent_serial_season')  + ' ' + watched.season);
        if (watched.episode) line.push(Lampa.Lang.translate('torrent_serial_episode') + ' ' + watched.episode);
        line.forEach(function (n) { body.append($('<span>').text(n)); });
      } else {
        body.append('<span>' + Lampa.Lang.translate('flick_no_history') + '</span>');
      }
    };

    this.getLastEpisode = function (items) {
      var last_ep = 0;
      items.forEach(function (e) { if (typeof e.episode !== 'undefined') last_ep = Math.max(last_ep, parseInt(e.episode)); });
      return last_ep;
    };

    // --- Draw ---
    this.draw = function (items, params) {
      var _this = this;
      params = params || {};
      if (!items.length) return;

      scroll.clear();
      if (!object.balanser) scroll.append(Lampa.Template.get('flick_watched', {}));
      this.updateWatched();

      var rendered = playToken, focusIndex = renderFocusIndex;
      renderFocusIndex = -1;
      this.getEpisodes(items[0] && items[0].season, function (episodes) {
        if (destroyed || rendered !== playToken) return;
        var viewed = Lampa.Storage.cache('online_view', 5000, []);
        var serial = !!object.movie.name;
        var choice = _this.getChoice();
        var fully  = window.innerWidth > 480;
        var scroll_to_elem = false;
        var scroll_to_mark = false;

        items.forEach(function (element, index) {
          var episode = serial && episodes.length ? episodes.find(function (e) { return e.episode_number === element.episode; }) : false;
          var episode_num  = element.episode || index + 1;
          var episode_last = choice.episodes_view[element.season];
          var voice_name = element.voice_name || tr('audio_unknown');
          if (element.audioLanguage && element.audioLanguage !== 'UNKNOWN') voice_name += ' · ' + element.audioLanguage;

          // --- Flick: определяем качество и дату ---
          var best_quality = '';
          var file_date    = '';
          if (element.quality && typeof element.quality === 'object') {
            best_quality = getBestQuality(element.quality);
            element.qualitys = element.quality;
            element.quality  = best_quality;
          }
          if (element.date) file_date = formatDate(element.date);

          Lampa.Arrays.extend(element, {
            voice_name: voice_name,
            info:    voice_name.length > 60 ? voice_name.substr(0, 60) + '...' : voice_name,
            quality: best_quality,
            time:    Lampa.Utils.secondsToTime((episode ? episode.runtime : object.movie.runtime) * 60, true)
          });

          var hash_timeline = Lampa.Utils.hash(
            element.season
              ? [element.season, element.season > 10 ? ':' : '', element.episode, (object.movie.original_title || object.movie.original_name)].join('')
              : object.movie.original_title || object.movie.original_name || object.movie.title || object.movie.name
          );
          var hash_behold = Lampa.Utils.hash(
            element.season
              ? [element.season, element.season > 10 ? ':' : '', element.episode, object.movie.original_title || object.movie.original_name, element.voice_name].join('')
              : object.movie.original_title + element.voice_name
          );

          if (element.season) {
            element.translate_episode_end = _this.getLastEpisode(items);
            element.translate_voice = element.voice_name;
          }
          if (element.text && !episode) element.title = element.text;
          element.timeline = Lampa.Timeline.view(hash_timeline);

          var info = [];
          if (episode) {
            element.title = episode.name;
            if (element.info.length < 30 && episode.vote_average) info.push(Lampa.Template.get('flick_rate', { rate: parseFloat(episode.vote_average + '').toFixed(1) }, true));
            if (episode.air_date && fully) info.push(Lampa.Utils.parseTime(episode.air_date).full);
          } else if (object.movie.release_date && fully) {
            info.push(Lampa.Utils.parseTime(object.movie.release_date).full);
          }
          if (!serial && object.movie.tagline && element.info.length < 30) info.push(label(object.movie.tagline));
          if (element.info && element.info !== element.title) info.push(label(element.info));
          // Flick: добавляем дату файла если есть
          if (file_date) info.push('<span class="flick-file-date">📅 ' + file_date + '</span>');
          if (info.length) {
            element.info = info.map(function (i) { return '<span>' + i + '</span>'; }).join('<span class="flick-split">●</span>');
          }

          var html   = Lampa.Template.get('flick_item', { title: label(element.title), info: element.info, quality: best_quality, time: element.time });
          if (best_quality) html.find('.flick-item__quality').attr('data-quality-evidence','declared').attr('title',tr('quality_claim'));
          var loader = html.find('.flick-item__loader');
          var image  = html.find('.flick-item__img');

          if (object.balanser) image.hide();

          if (!serial) {
            if (choice.movie_view === hash_behold) scroll_to_elem = html;
          } else if (typeof episode_last !== 'undefined' && episode_last === episode_num) {
            scroll_to_elem = html;
          }

          if (serial && !episode) {
            image.append('<div class="flick-item__ep-num">' + (element.episode || index + 1) + '</div>');
            loader.remove();
          } else if (!serial && object.movie.backdrop_path === 'undefined') {
            loader.remove();
          } else {
            var img = html.find('img')[0];
            img.onerror = function () { img.onerror = null; img.src = './img/img_broken.svg'; };
            img.onload  = function () {
              image.addClass('flick-item__img--loaded');
              loader.remove();
              if (serial) image.append('<div class="flick-item__ep-num">' + (element.episode || index + 1) + '</div>');
            };
            img.src = Lampa.TMDB.image('t/p/w300' + (episode ? episode.still_path : object.movie.backdrop_path));
            images.push(img);
            element.thumbnail = img.src;
          }

          html.find('.flick-item__timeline').append(Lampa.Timeline.render(element.timeline));

          if (viewed.indexOf(hash_behold) !== -1) {
            scroll_to_mark = html;
            html.find('.flick-item__img').append('<div class="flick-item__viewed">' + Lampa.Template.get('icon_viewed', {}, true) + '</div>');
          }

          element.mark = function () {
            viewed = Lampa.Storage.cache('online_view', 5000, []);
            if (viewed.indexOf(hash_behold) === -1) {
              viewed.push(hash_behold);
              Lampa.Storage.set('online_view', viewed);
              if (!html.find('.flick-item__viewed').length) html.find('.flick-item__img').append('<div class="flick-item__viewed">' + Lampa.Template.get('icon_viewed', {}, true) + '</div>');
            }
            choice = _this.getChoice();
            if (!serial) choice.movie_view = hash_behold;
            else choice.episodes_view[element.season] = episode_num;
            _this.saveChoice(choice);
            var vn = element.voice_name || tr('audio_unknown');
            if (vn.length > 30) vn = vn.slice(0, 30) + '...';
            _this.watched({ balanser: balanser, balanser_name: Lampa.Utils.capitalizeFirstLetter(sources[balanser] ? sources[balanser].name : balanser), voice_id: choice.voice_id, voice_name: vn, episode: element.episode, season: element.season });
          };

          element.unmark = function () {
            viewed = Lampa.Storage.cache('online_view', 5000, []);
            if (viewed.indexOf(hash_behold) !== -1) {
              Lampa.Arrays.remove(viewed, hash_behold);
              Lampa.Storage.set('online_view', viewed);
              html.find('.flick-item__viewed').remove();
            }
          };

          element.timeclear = function () {
            element.timeline.percent = 0; element.timeline.time = 0; element.timeline.duration = 0;
            Lampa.Timeline.update(element.timeline);
          };

          html.on('hover:enter', function () {
            if (object.movie.id) Lampa.Favorite.add('history', object.movie, 100);
            if (params.onEnter) params.onEnter(element, html, { hash_timeline: hash_timeline, hash_behold: hash_behold });
          }).on('hover:focus', function (e) {
            last = e.target;
            if (params.onFocus) params.onFocus(element, html);
            scroll.update($(e.target), true);
          });

          if (params.onRender) params.onRender(element, html);

          _this.contextMenu({
            html: html, element: element,
            onFile: function (call) { if (params.onContextMenu) params.onContextMenu(element, html, {}, call); },
            onClearAllMark: function () { items.forEach(function (e) { e.unmark(); }); },
            onClearAllTime: function () { items.forEach(function (e) { e.timeclear(); }); }
          });

          scroll.append(html);
        });

        if (!headerFocus()) {
          if (scroll_to_elem) last = scroll_to_elem[0];
          else if (scroll_to_mark) last = scroll_to_mark[0];
        }
        if (focusIndex >= 0 && !headerFocus()) last = scroll.body().find('.flick-item').eq(Math.min(focusIndex, items.length-1))[0] || last;
        refreshContent();
        if (autoItem && active() && !Lampa.Select.opened()) {
          var index = items.indexOf(autoItem);
          autoItem = null;
          if (index >= 0) scroll.body().find('.flick-item').eq(index).trigger('hover:enter');
        }
      });
    };

    // --- Context menu ---
    this.contextMenu = function (params) {
      params.html.on('hover:long', function () {
        function show(extra) {
          var enabled = Lampa.Controller.enabled().name;
          var menu = [];
          if (Lampa.Platform.is('webos'))   menu.push({ title: Lampa.Lang.translate('player_lauch') + ' - Webos',   player: 'webos' });
          if (Lampa.Platform.is('android')) menu.push({ title: Lampa.Lang.translate('player_lauch') + ' - Android', player: 'android' });
          menu.push({ title: Lampa.Lang.translate('player_lauch') + ' - Lampa', player: 'lampa' });
          menu.push({ title: Lampa.Lang.translate('flick_video'), separator: true });
          menu.push({ title: Lampa.Lang.translate('torrent_parser_label_title'),        mark: true });
          menu.push({ title: Lampa.Lang.translate('torrent_parser_label_cancel_title'), unmark: true });
          menu.push({ title: Lampa.Lang.translate('time_reset'), timeclear: true });
          if (extra) menu.push({ title: Lampa.Lang.translate('copy_link'), copylink: true });
          menu.push({ title: Lampa.Lang.translate('more'), separator: true });
          menu.push({ title: Lampa.Lang.translate('flick_clear_marks'),     clearallmark: true });
          menu.push({ title: Lampa.Lang.translate('flick_clear_timecodes'), timeclearall: true });

          Lampa.Select.show({
            title: Lampa.Lang.translate('title_action'),
            items: menu,
            onBack: function () { Lampa.Controller.toggle(enabled); },
            onSelect: function (a) {
              if (a.mark)         params.element.mark();
              if (a.unmark)       params.element.unmark();
              if (a.timeclear)    params.element.timeclear();
              if (a.clearallmark) params.onClearAllMark();
              if (a.timeclearall) params.onClearAllTime();
              Lampa.Controller.toggle(enabled);
              if (a.player) { Lampa.Player.runas(a.player); params.html.trigger('hover:enter'); }
              if (a.copylink && extra) {
                if (extra.quality) {
                  var qual = [];
                  for (var i in extra.quality) qual.push({ title: i, file: extra.quality[i] });
                  Lampa.Select.show({
                    title: Lampa.Lang.translate('settings_server_links'),
                    items: qual,
                    onBack: function () { Lampa.Controller.toggle(enabled); },
                    onSelect: function (b) {
                      Lampa.Utils.copyTextToClipboard(b.file, function () { Lampa.Noty.show(Lampa.Lang.translate('copy_secuses')); }, function () { Lampa.Noty.show(Lampa.Lang.translate('copy_error')); });
                    }
                  });
                } else {
                  Lampa.Utils.copyTextToClipboard(extra.file, function () { Lampa.Noty.show(Lampa.Lang.translate('copy_secuses')); }, function () { Lampa.Noty.show(Lampa.Lang.translate('copy_error')); });
                }
              }
            }
          });
        }
        params.onFile(show);
      });
    };

    // --- Lifecycle ---
    this.create  = function () { return this.render(); };
    this.render  = function () { return files.render(); };
    this.back    = function () { cancelResolution(); Lampa.Activity.backward(); };
    this.pause   = function () { cancelResolution(); };
    this.stop    = function () { cancelResolution(); };

    this.start = function () {
      if (Lampa.Activity.active().activity !== this.activity) return;
      if (!initialized) { initialized = true; this.initialize(); }
      Lampa.Background.immediately(Lampa.Utils.cardImgBackgroundBlur(object.movie));
      Lampa.Controller.add('content', {
        toggle: function () {
          Lampa.Controller.collectionSet(scroll.render(), files.render());
          var node = last && files.render()[0].contains(last) ? last : false;
          Lampa.Controller.collectionFocus(node, scroll.render());
        },
        up:    function () { Navigator.canmove('up') ? Navigator.move('up') : Lampa.Controller.toggle('head'); },
        down:  function () { Navigator.move('down'); },
        right: function () { Navigator.canmove('right') ? Navigator.move('right') : showFilters(); },
        left:  function () { Navigator.canmove('left') ? Navigator.move('left') : Lampa.Controller.toggle('menu'); },
        back:  this.back.bind(this)
      });
      restoreContent();
    };

    var playerReturnTimer;
    this.destroy = function () {

      if (destroyed) return;
      destroyed = true;
      menuFrame = null;
      clearTimeout(playerReturnTimer);
      clearTimeout(recoveryTimer);
      recoveryTimer = null;
      playToken++;
      stopSearch();
      discovery.close();
      if (searchSummary && searchSummary.deferred) searchSummary.deferred.scope.close();
      searchSummary = null;
      pausedSearch = null;
      if (activeScope) activeScope.close();
      cancelResolution();
      Lampa.Player.listener.remove('close', onPlayerClose);
      Lampa.Player.listener.remove('destroy', onPlayerDestroy);
      Lampa.PlayerVideo.listener.remove('timeupdate', onPlayable);
      this.clearImages();
      filter.destroy();
      files.destroy();
      scroll.destroy();
    };

    function onPlayerClose(event) {
      cancelRecovery();
      if (!replacingPlayback && event && event.data && event.data.flickOwner === owner) {
        clearTimeout(playerReturnTimer);
        resumeSearch();
      }
    }
    function onPlayerDestroy() {
      if (replacingPlayback || !(observedWork || recovering || pausedSearch)) return;
      // Lampa 3.3.1 has no close event. Playlist switches also destroy the
      // player, so wait for Lampa to restore content or install its next item.
      var token = playToken;
      clearTimeout(playerReturnTimer);
      playerReturnTimer = setTimeout(function () {
        if (!active() || token !== playToken || Lampa.Player.playdata() || Lampa.Player.opened()) return;
        cancelRecovery();
        resumeSearch();
      }, 0);
    }
    Lampa.Player.listener.follow('close', onPlayerClose);
    Lampa.Player.listener.follow('destroy', onPlayerDestroy);
    Lampa.PlayerVideo.listener.follow('timeupdate', onPlayable);
  }
  // ============================================================
  // SETTINGS
  // ============================================================
  function initSettings() {
    var FLICK_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 392.697 392.697" fill="currentColor"><path d="M21.837,83.419l36.496,16.678L227.72,19.886c1.229-0.592,2.002-1.846,1.98-3.209c-0.021-1.365-0.834-2.592-2.082-3.145L197.766,0.3c-0.903-0.4-1.933-0.4-2.837,0L21.873,77.036c-1.259,0.559-2.073,1.803-2.081,3.18C19.784,81.593,20.584,82.847,21.837,83.419z"/><path d="M185.689,177.261l-64.988-30.01v91.617c0,0.856-0.44,1.655-1.167,2.114c-0.406,0.257-0.869,0.386-1.333,0.386c-0.368,0-0.736-0.082-1.079-0.244l-68.874-32.625c-0.869-0.416-1.421-1.293-1.421-2.256v-92.229L6.804,95.5c-1.083-0.496-2.344-0.406-3.347,0.238c-1.002,0.645-1.608,1.754-1.608,2.944v208.744c0,1.371,0.799,2.615,2.045,3.185l178.886,81.768c0.464,0.211,0.96,0.315,1.455,0.315c0.661,0,1.318-0.188,1.892-0.555c1.002-0.645,1.608-1.754,1.608-2.945V180.445C187.735,179.076,186.936,177.831,185.689,177.261z"/><path d="M389.24,95.74c-1.002-0.644-2.264-0.732-3.347-0.238l-178.876,81.76c-1.246,0.57-2.045,1.814-2.045,3.185v208.751c0,1.191,0.606,2.302,1.608,2.945c0.572,0.367,1.23,0.555,1.892,0.555c0.495,0,0.991-0.104,1.455-0.315l178.876-81.768c1.246-0.568,2.045-1.813,2.045-3.185V98.685C390.849,97.494,390.242,96.384,389.24,95.74z"/><path d="M372.915,80.216c-0.009-1.377-0.823-2.621-2.082-3.18l-60.182-26.681c-0.938-0.418-2.013-0.399-2.938,0.045l-173.755,82.992l60.933,29.117c0.462,0.211,0.958,0.316,1.455,0.316s0.993-0.105,1.455-0.316l173.066-79.092C372.122,82.847,372.923,81.593,372.915,80.216z"/></svg>';


    var api = Lampa.SettingsApi;
    if (!api || !api.addComponent || !api.addParam) return;
    api.addComponent({ component: COMPONENT_ID, icon: FLICK_ICON, name: PLUGIN_NAME, before: 'more' });
    api.addParam({
      component: COMPONENT_ID,
      param: { name: STORAGE_CUSTOM, type: 'button' },
      field: { name: Lampa.Lang.translate('flick_custom_server'), description: Lampa.Lang.translate('flick_server_hint') },
      onRender: function (item) {
        var field = $('<div class="settings-param__value"></div>').appendTo(item);
        field.text(Lampa.Storage.get(STORAGE_CUSTOM, ''));
        item.on('hover:enter', function () {
          Lampa.Input.edit({ title: Lampa.Lang.translate('flick_custom_server'), value: field.text(), free: true, confirmOnly: true }, function (value) {
            var raw = String(value || '').trim();
            var valid = servers(raw);
            if (raw && (!valid.length || raw.split(/[\s,;]+/).filter(Boolean).length > 5 || raw.split(/[\s,;]+/).filter(Boolean).some(function (s) { return !servers(s).length; }))) {
              return Lampa.Noty.show(Lampa.Lang.translate('flick_invalid'));
            }
            var saved = raw ? valid.join(', ') : '';
            Lampa.Storage.set(STORAGE_CUSTOM, saved);
            Lampa.Storage.set('flick_active_server', '');
            field.text(saved);
          });
        });
      }
    });
    if (canUseWtch()) api.addParam({
      component: COMPONENT_ID,
      param: { name: 'flick_wtch', type: 'trigger', default: false },
      field: { name: 'wtch.ch (HTTP)', description: Lampa.Lang.translate('flick_wtch_info') }
    });
    if (canUseWtch()) api.addParam({
      component: COMPONENT_ID,
      param: { name: 'flick_z01_http', type: 'trigger', default: false },
      field: { name: 'z01.online (HTTP)', description: Lampa.Lang.translate('flick_wtch_info') }
    });
    api.addParam({component:COMPONENT_ID,param:{name:'flick_audio_language',type:'select',default:'auto',
      values:{auto:'Lampa',ru:'Русский',uk:'Українська',ka:'ქართული',en:'English',original:'Original'}},
      field:{name:Lampa.Lang.translate('flick_audio_preference')}});
    api.addParam({component:COMPONENT_ID,param:{name:'flick_wikidata',type:'trigger',default:false},
      field:{name:'Wikidata: ID метаданных',description:'Дополнительный поиск идентификаторов по точному ID. Передаёт только публичный ID произведения; не видео.'}});
    api.addParam({component:COMPONENT_ID,param:{name:'flick_diagnostics',type:'trigger',default:false},
      field:{name:'Диагностика Flick',description:'Локальный отчёт без названий, URL и учётных данных. Включите до открытия карточки.'}});
    api.addParam({component:COMPONENT_ID,param:{name:'flick_diagnostics_vpn',type:'select',default:'unknown',
      values:{unknown:'Не указано',on:'Включён',off:'Выключен'}},
      field:{name:'VPN: метка в диагностике',description:'Укажите перед открытием карточки. Flick не определяет состояние VPN.'}});
    api.addParam({component:COMPONENT_ID,param:{name:'flick_diag_export',type:'button'},
      field:{name:'Экспорт диагностики (JSON)',description:'Скачать отчёт текущего сеанса.'},
      onRender:function(item){item.on('hover:enter',function(){
        try{if(FlickDiagnostics.download())return;}catch(e){}
        Lampa.Noty.show('Скачивание не поддерживается. Используйте копирование.');
      });}});
    api.addParam({component:COMPONENT_ID,param:{name:'flick_diag_copy',type:'button'},
      field:{name:'Копировать диагностику'},
      onRender:function(item){item.on('hover:enter',function(){
        var value=FlickDiagnostics.exportText();
        if(typeof navigator!=='undefined'&&navigator.clipboard&&navigator.clipboard.writeText){
          navigator.clipboard.writeText(value).then(function(){Lampa.Noty.show('Отчёт скопирован');},function(){Lampa.Noty.show('Копирование запрещено; используйте экспорт.');});
        }else Lampa.Noty.show('Копирование не поддерживается; используйте экспорт.');
      });}});
    api.addParam({component:COMPONENT_ID,param:{name:'flick_diag_clear',type:'button'},
      field:{name:'Очистить диагностику'},
      onRender:function(item){item.on('hover:enter',function(){FlickDiagnostics.clear();Lampa.Noty.show('Диагностика очищена');});}});
    api.addParam({
      component: COMPONENT_ID, param: { name: 'flick_reset', type: 'button' },
      field: { name: Lampa.Lang.translate('flick_reset_server') },
      onRender: function (item) {
        item.on('hover:enter', function () {
          Lampa.Storage.set('flick_active_server', '');
          Lampa.Noty.show(Lampa.Lang.translate('flick_reset_server'));
        });
      }
    });
  }

  // TEMPLATES & CSS
  // ============================================================
  function registerTemplates() {
    Lampa.Template.add('flick_item',
      '<div class="flick-item selector">' +
        '<div class="flick-item__img"><img alt=""><div class="flick-item__loader"></div></div>' +
        '<div class="flick-item__body">' +
          '<div class="flick-item__head"><div class="flick-item__title">{title}</div><div class="flick-item__time">{time}</div></div>' +
          '<div class="flick-item__timeline"></div>' +
          '<div class="flick-item__footer"><div class="flick-item__info">{info}</div><div class="flick-item__quality">{quality}</div></div>' +
        '</div>' +
      '</div>'
    );
    Lampa.Template.add('flick_loading',
      '<div class="flick-loading"><div class="broadcast__scan"><div></div></div>' +
      '<div class="flick-loading__list">' +
        '<div class="flick-loading__item selector"><div class="flick-loading__ico"></div><div class="flick-loading__body"></div></div>' +
        '<div class="flick-loading__item"><div class="flick-loading__ico"></div><div class="flick-loading__body"></div></div>' +
        '<div class="flick-loading__item"><div class="flick-loading__ico"></div><div class="flick-loading__body"></div></div>' +
      '</div></div>'
    );
    Lampa.Template.add('flick_empty',
      '<div class="flick-empty"><div class="flick-empty__title"></div><div class="flick-empty__time"></div><div class="flick-empty__buttons"></div></div>'
    );
    Lampa.Template.add('flick_rate',
      '<div class="flick-rate"><svg width="17" height="16" viewBox="0 0 17 16" fill="none"><path d="M8.39409 0.192139L10.99 5.30994L16.7882 6.20387L12.5475 10.4277L13.5819 15.9311L8.39409 13.2425L3.20626 15.9311L4.24065 10.4277L0 6.20387L5.79819 5.30994L8.39409 0.192139Z" fill="#fff"/></svg><span>{rate}</span></div>'
    );
    Lampa.Template.add('flick_folder',
      '<div class="flick-item flick-item--folder selector">' +
        '<div class="flick-folder__icon"><svg viewBox="0 0 128 112" fill="none"><rect y="20" width="128" height="92" rx="13" fill="white"/><path d="M29.9963 8H98.0037C96.0446 3.3021 91.4079 0 86 0H42C36.5921 0 31.9555 3.3021 29.9963 8Z" fill="white" fill-opacity="0.23"/><rect x="11" y="8" width="106" height="76" rx="13" fill="white" fill-opacity="0.51"/></svg></div>' +
        '<div class="flick-item__body"><div class="flick-item__head"><div class="flick-item__title">{title}</div><div class="flick-item__time">{time}</div></div><div class="flick-item__footer"><div class="flick-item__info">{info}</div></div></div>' +
      '</div>'
    );
    Lampa.Template.add('flick_watched',
      '<div class="flick-watched selector"><div class="flick-watched__icon"><svg width="21" height="21" viewBox="0 0 21 21" fill="none"><circle cx="10.5" cy="10.5" r="9" stroke="currentColor" stroke-width="3"/><path d="M14.8477 10.5628L8.20312 14.399L8.20313 6.72656L14.8477 10.5628Z" fill="currentColor"/></svg></div><div class="flick-watched__body"></div></div>'
    );
  }

  function injectCSS() {
    var css =
      '.flick-item__quality[data-quality-evidence=declared]:before{content:"~";}' +
      '.flick-item{position:relative;border-radius:.3em;background:rgba(0,0,0,.3);display:flex}' +
      '.flick-item__body{padding:1.2em;line-height:1.3;flex-grow:1;position:relative}' +
      '@media(max-width:480px){.flick-item__body{padding:.8em 1.2em}}' +
      '.flick-item__img{position:relative;width:13em;flex-shrink:0;min-height:8.2em}' +
      '.flick-item__img>img{position:absolute;top:0;left:0;width:100%;height:100%;object-fit:cover;border-radius:.3em;opacity:0;transition:opacity .3s}' +
      '.flick-item__img--loaded>img{opacity:1}' +
      '@media(max-width:480px){.flick-item__img{width:7em;min-height:6em}}' +
      '.flick-folder__icon{padding:1em;flex-shrink:0}.flick-folder__icon>svg{width:4.4em!important;height:4.4em!important}' +
      '.flick-item__viewed{position:absolute;top:1em;left:1em;background:rgba(0,0,0,.45);border-radius:100%;padding:.25em;font-size:.76em}' +
      '.flick-item__viewed>svg{width:1.5em!important;height:1.5em!important}' +
      '.flick-item__ep-num{position:absolute;top:0;left:0;right:0;bottom:0;display:flex;align-items:center;justify-content:center;font-size:2em}' +
      '.flick-item__loader{position:absolute;top:50%;left:50%;width:2em;height:2em;margin:-1em 0 0 -1em;background:url(./img/loader.svg) no-repeat center/contain}' +
      '.flick-item__head,.flick-item__footer{display:flex;justify-content:space-between;align-items:center}' +
      '.flick-item__timeline{margin:.8em 0}.flick-item__timeline>.time-line{display:block!important}' +
      '.flick-item__title{font-size:1.7em;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical}' +
      '@media(max-width:480px){.flick-item__title{font-size:1.4em}}' +
      '.flick-item__time{padding-left:2em}' +
      '.flick-item__info{display:flex;align-items:center;flex-wrap:wrap}' +
      '.flick-item__info>*{overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical}' +
      '.flick-item__quality{padding-left:1em;white-space:nowrap;font-weight:600;color:#4fc3f7}' +
      '.flick-item.focus::after{content:"";position:absolute;top:-.6em;left:-.6em;right:-.6em;bottom:-.6em;border-radius:.7em;border:.3em solid #fff;z-index:-1;pointer-events:none}' +
      '.flick-item+.flick-item{margin-top:1.5em}' +
      '.flick-item--folder .flick-item__footer{margin-top:.8em}' +
      '.flick-file-date{opacity:.7;font-size:.9em}' +
      '.flick-recovery{padding:1em;background:rgba(255,255,255,.09);margin:.4em 0;border-radius:.3em}' +
      '.flick-watched{padding:1em;display:flex;align-items:center}' +
      '.flick-watched__icon>svg{width:1.5em;height:1.5em}' +
      '.flick-watched__body{padding-left:1em;padding-top:.1em;display:flex;flex-wrap:wrap}' +
      '.flick-watched__body>span+span::before{content:" ● ";vertical-align:top;display:inline-block;margin:0 .5em}' +
      '.flick-rate{display:inline-flex;align-items:center}.flick-rate>svg{width:1.3em!important;height:1.3em!important}.flick-rate>span{font-weight:600;font-size:1.1em;padding-left:.7em}' +
      '.flick-split{font-size:.8em;margin:0 1em;flex-shrink:0}' +
      '.flick-empty{line-height:1.4}.flick-empty__title{font-size:1.8em;margin-bottom:.3em}.flick-empty__time{font-size:1.2em;font-weight:300;margin-bottom:1.6em}' +
      '.flick-empty__buttons{display:flex}.flick-empty__buttons>*+*{margin-left:1em}' +
      '.flick-empty__btn{background:rgba(0,0,0,.3);font-size:1.2em;padding:.5em 1.2em;border-radius:.2em;margin-bottom:2.4em}.flick-empty__btn.focus{background:#fff;color:#000}' +
      '.flick-loading{padding:1em}.flick-loading__list{margin-top:1em}' +
      '.flick-loading__item{background:rgba(255,255,255,.3);padding:1em;display:flex;align-items:center;border-radius:.3em}' +
      '.flick-loading__item>*{background:rgba(0,0,0,.3);border-radius:.3em}' +
      '.flick-loading__ico{width:4em;height:4em;margin-right:2.4em}.flick-loading__body{height:1.7em;width:70%}' +
      '.flick-loading__item+.flick-loading__item{margin-top:1em;opacity:.5}.flick-loading__item+.flick-loading__item+.flick-loading__item{opacity:.2}' +
      '.flick-server-status-val{font-size:.9em;opacity:.7;word-break:break-all}';

    Lampa.Template.add('flick_css', '<style>' + css + '</style>');
    $('body').append(Lampa.Template.get('flick_css', {}, true));
  }

  // ============================================================
  // LANG
  // ============================================================
  function initLang() {
    Lampa.Lang.add({

      flick_status_timeout: { ru: "Таймаут", en: "Timed out", uk: "Тайм-аут" },
      flick_status_network_error: { ru: "Ошибка сети", en: "Network error", uk: "Помилка мережі" },
      flick_status_access_denied: { ru: "Доступ запрещён", en: "Access denied", uk: "Доступ заборонено" },
      flick_status_invalid_response: { ru: "Непроверенный ответ", en: "Unverified response", uk: "Неперевірена відповідь" },
      flick_status_parse_error: { ru: "Ошибка формата", en: "Parse error", uk: "Помилка формату" },
      flick_status_identity_mismatch: { ru: "Не совпадает контент", en: "Content mismatch", uk: "Невідповідний контент" },
      flick_status_unsupported: { ru: "Формат не поддержан", en: "Unsupported", uk: "Не підтримується" },
      flick_status_cancelled: { ru: "Проверка отменена", en: "Cancelled", uk: "Скасовано" },
      flick_status_playback_error: { ru: "Ошибка воспроизведения", en: "Playback error", uk: "Помилка відтворення" },
      flick_status_not_found: { ru: "Контент отсутствует", en: "Not found", uk: "Контент відсутній" },
      flick_quality_claim: { ru: "Заявленное качество", en: "Declared quality", uk: "Заявлена якість" },
      flick_search_pending: { ru: "Поиск", en: "Searching", uk: "Пошук" },
      flick_search_partial: { ru: "Частичный поиск", en: "Partial search", uk: "Частковий пошук" },
      flick_search_complete: { ru: "Поиск завершён", en: "Search complete", uk: "Пошук завершено" },
      flick_history: { ru: 'Последний просмотр', en: 'Last watched', uk: 'Останній перегляд' },
      flick_unavailable: { ru: 'Нет доступного видео', en: 'No video available', uk: 'Немає доступного відео' },
      flick_blocked: { ru: 'Видео заблокировано правообладателем', en: 'Blocked by the rights holder', uk: 'Заблоковано правовласником' },
      flick_no_spare: { ru: 'Запустить видео не удалось. Выберите другой источник или озвучку.', en: 'Playback failed. Select another source or audio track.', uk: 'Не вдалося відтворити. Виберіть інше джерело чи озвучення.' },
      flick_audio_unknown: { ru: 'Озвучка не указана', en: 'Audio label unknown', uk: 'Озвучення не вказано' },
      flick_audio_preference: { ru: 'Предпочитаемый язык озвучки', en: 'Preferred audio language', uk: 'Бажана мова озвучення' },
      flick_status_language_mismatch: { ru: 'Язык озвучки не совпадает', en: 'Audio language mismatch', uk: 'Мова озвучення не збігається' },
      flick_manual: { ru: 'Поиск вручную · наличие не проверено', en: 'Manual search · availability unknown', uk: 'Ручний пошук · наявність не перевірено' },
      flick_connect_hint: { ru: 'Подключить wtch.ch (HTTP)', en: 'Connect wtch.ch (HTTP)', uk: 'Підключити wtch.ch (HTTP)' },
      flick_connect: { ru: 'Подключить и искать', en: 'Connect and search', uk: 'Підключити та шукати' },
      flick_wtch_info: { ru: 'Добавить к стандартным серверам. Название, ID и видео могут передаваться без шифрования.', en: 'Add to defaults. Title, IDs and video may travel unencrypted.', uk: 'Додати до стандартних. Назва, ID та відео можуть передаватися без шифрування.' },
      flick_retry: { ru: 'Повторить поиск', en: 'Try again', uk: 'Повторити пошук' },
      flick_next: { ru: 'Ищем другой источник…', en: 'Trying another source…', uk: 'Шукаємо інше джерело…' },
      flick_choose_version: { ru: 'Точного совпадения нет. Выберите вариант', en: 'No exact match. Choose a version', uk: 'Оберіть інший варіант' },
      flick_invalid: { ru: 'Укажите до пяти адресов HTTPS', en: 'Enter up to five HTTPS addresses', uk: 'Введіть до п’яти адрес HTTPS' },
      flick_watch:          { ru: 'Смотреть онлайн',     en: 'Watch online',          uk: 'Дивитися онлайн' },
      flick_video:          { ru: 'Видео',                en: 'Video',                 uk: 'Відео' },
      flick_no_history:     { ru: 'Нет истории просмотра', en: 'No watch history',     uk: 'Немає історії перегляду' },
      flick_nolink:         { ru: 'Не удалось получить ссылку', en: 'Failed to get link', uk: 'Не вдалося отримати посилання' },
      flick_source:         { ru: 'Источник',             en: 'Source',                uk: 'Джерело' },
      flick_no_results:     { ru: 'Поиск не дал результатов', en: 'No results found',  uk: 'Пошук не дав результатів' },
      flick_change_source:  { ru: 'Изменить источник',   en: 'Change source',          uk: 'Змінити джерело' },
      flick_no_server:      { ru: 'Не удалось подключиться к серверу', en: 'Could not connect to server', uk: 'Не вдалося підключитися до сервера' },
      flick_clear_marks:    { ru: 'Очистить все метки',  en: 'Clear all marks',        uk: 'Очистити всі мітки' },
      flick_clear_timecodes:{ ru: 'Очистить все тайм-коды', en: 'Clear all timecodes', uk: 'Очистити всі тайм-коди' },
      flick_custom_server:  { ru: 'Свой Lampac-сервер',  en: 'Custom Lampac server',   uk: 'Власний Lampac-сервер' },
      flick_reset_server:   { ru: 'Сбросить кэш сервера', en: 'Reset server cache',    uk: 'Скинути кеш сервера' },

      flick_server_hint: { ru: 'До пяти HTTPS-серверов через запятую вместо стандартных. Очистите поле для автовыбора.', en: 'Up to five HTTPS servers, comma separated. Leave empty for defaults.', uk: 'До п’яти HTTPS-серверів через кому. Очистіть для автовибору.' },
      flick_server_auto:    { ru: 'Автовыбор',           en: 'Auto-select',            uk: 'Автовибір' },
      title_online:         { ru: 'Онлайн',              en: 'Online',                 uk: 'Онлайн' }
    });
  }

  // ============================================================
  // START PLUGIN
  // ============================================================
  function startPlugin() {
    window.flick_plugin = true;

    initLang();
    injectCSS();
    registerTemplates();
    initSettings();

    function openMovie(object) {
      var activity = Lampa.Activity.active();
      var movie = activity && activity.movie;
      if (activity && activity.component === COMPONENT_ID && movie &&
          (movie === object || (object.id != null && movie.id === object.id && movie.source === object.source && !!movie.name === !!object.name))) return;
      registerTemplates();
      Lampa.Component.add(COMPONENT_ID, FlickComponent);
      var id = Lampa.Utils.hash(object.number_of_seasons ? object.original_name : object.original_title);
      var all = parseJson(Lampa.Storage.get('clarification_search', '{}')) || {};
      Lampa.Activity.push({
        url: '', title: Lampa.Lang.translate('title_online'), component: COMPONENT_ID,
        search: all[id] ? all[id] : object.title, search_one: object.title || object.name,
        search_two: object.original_title || object.original_name,
        movie: object, page: 1, clarification: all[id] ? true : false
      });
    }

    var manifest = {
      type: 'video',
      version: PLUGIN_VERSION,
      name: PLUGIN_NAME,
      description: 'Онлайн просмотр фильмов и сериалов',
      component: COMPONENT_ID,
      onContextMenu: function () { return { name: Lampa.Lang.translate('flick_watch'), description: '' }; },
      onContextLauch: openMovie
    };

    Lampa.Manifest.plugins = manifest;
    Lampa.Component.add(COMPONENT_ID, FlickComponent);

    var buttonHTML =
      '<div class="full-start__button selector view--online flick--button" data-subtitle="' + PLUGIN_NAME + ' v' + PLUGIN_VERSION + '">' +
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 392.697 392.697">' +
          '<path d="M21.837,83.419l36.496,16.678L227.72,19.886c1.229-0.592,2.002-1.846,1.98-3.209c-0.021-1.365-0.834-2.592-2.082-3.145L197.766,0.3c-0.903-0.4-1.933-0.4-2.837,0L21.873,77.036c-1.259,0.559-2.073,1.803-2.081,3.18C19.784,81.593,20.584,82.847,21.837,83.419z" fill="currentColor"/>' +
          '<path d="M185.689,177.261l-64.988-30.01v91.617c0,0.856-0.44,1.655-1.167,2.114c-0.406,0.257-0.869,0.386-1.333,0.386c-0.368,0-0.736-0.082-1.079-0.244l-68.874-32.625c-0.869-0.416-1.421-1.293-1.421-2.256v-92.229L6.804,95.5c-1.083-0.496-2.344-0.406-3.347,0.238c-1.002,0.645-1.608,1.754-1.608,2.944v208.744c0,1.371,0.799,2.615,2.045,3.185l178.886,81.768c0.464,0.211,0.96,0.315,1.455,0.315c0.661,0,1.318-0.188,1.892-0.555c1.002-0.645,1.608-1.754,1.608-2.945V180.445C187.735,179.076,186.936,177.831,185.689,177.261z" fill="currentColor"/>' +
          '<path d="M389.24,95.74c-1.002-0.644-2.264-0.732-3.347-0.238l-178.876,81.76c-1.246,0.57-2.045,1.814-2.045,3.185v208.751c0,1.191,0.606,2.302,1.608,2.945c0.572,0.367,1.23,0.555,1.892,0.555c0.495,0,0.991-0.104,1.455-0.315l178.876-81.768c1.246-0.568,2.045-1.813,2.045-3.185V98.685C390.849,97.494,390.242,96.384,389.24,95.74z" fill="currentColor"/>' +
          '<path d="M372.915,80.216c-0.009-1.377-0.823-2.621-2.082-3.18l-60.182-26.681c-0.938-0.418-2.013-0.399-2.938,0.045l-173.755,82.992l60.933,29.117c0.462,0.211,0.958,0.316,1.455,0.316s0.993-0.105,1.455-0.316l173.066-79.092C372.122,82.847,372.923,81.593,372.915,80.216z" fill="currentColor"/>' +
        '</svg>' +
        '<span>#{title_online}</span>' +
      '</div>';

    function addButton(e) {
      if (e.render.find('.flick--button').length) return;
      var btn = $(Lampa.Lang.translate(buttonHTML));
      btn.on('hover:enter', function () { openMovie(e.movie); });
      e.render.after(btn);
    }

    Lampa.Listener.follow('full', function (e) {
      if (e.type === 'complite') {
        addButton({ render: e.object.activity.render().find('.view--torrent'), movie: e.data.movie });
      }
    });

    try {
      if (Lampa.Activity.active().component === 'full') {
        addButton({ render: Lampa.Activity.active().activity.render().find('.view--torrent'), movie: Lampa.Activity.active().card });
      }
    } catch (e) {}


    if (Lampa.Storage.sync) {
      Lampa.Storage.sync('online_watched_last', 'object_object');
      Lampa.Storage.sync('online_last_balanser', 'object_object');
      Lampa.Storage.sync('online_view', 'object_array');
    }
  }

  if (!window.flick_plugin) startPlugin();
})();
