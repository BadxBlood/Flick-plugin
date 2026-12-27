"""Generate conservative evidence registry from documented module lists and measured directory data."""
import json,pathlib
R=pathlib.Path(__file__).parent
rus='https://docs.lampac.dev/providers/rus';paid='https://docs.lampac.dev/providers/paid';anime='https://docs.lampac.dev/providers/anime'
requested='CDNVideoHub|HDVB|Rutube|VK Video|VeoVeo|Vibix|Filmix|HDrezka|Lumex|Kinobase|CDNMovies|Collaps|Alloha|Zetflix|VideoDB|VideoSeed|FanCDN|FanSerials|RedHeadSound|RuDub|Kodik|AniLibria|AnimeLib|iRemux|Kinotochka|NinePeso|Gencit|Mirage|Lift|LordFilm|Kinogram|KinoFeed|vFilm'.split('|')
groups={rus:'Aladin|CDNVideoHub|Collaps|FanCDN|FlixCDN|Gencit|HDVB|Kinobase|Kinogo|Kinoteatrkg|Kinotochka|LeProduction|Mirage|NinePeso|Phantom|PizdatoeHD|RedHeadSound|RuDub|Rutube|Spectre|VeoVeo|Vibix|VideoDB|VideoSeed|VK Video|Zetflix|ZetflixDB',paid:'Alloha|Filmix|GetsTV|IptvOnline|iRemux|KinoPub|HDrezka|SakhTV|VoKino',anime:'AiLiberty|AniDub|AniLiberty|AniLibria|AniMedia|AnimeGo|AnimeLib|Animebesst|Animevost|Dreamerscast|Kodik|Mikai|MoonAnime|AnimeON'}
aliases={'CDNVideoHub':['cdnvideohub','videohub'],'Rutube':['rutubemovie'],'VK Video':['vkmovie'],'HDrezka':['rezka','hdrezka'],'iRemux':['remux'],'FanCDN':['fancdn'],'FanSerials':['fanserials'],'AniLibria':['anilibria'],'AniLiberty':['aniliberty'],'ZetflixDB':['zetflixdb']}
observed={}
for r in json.load(open(R/'directory-results.json'))['results']:
 if r['status']=='VERIFIED':
  for x in r['routes']: observed.setdefault(x['balanser'],[]).append(r['case'])
names=list(dict.fromkeys(requested+[n for s in groups.values() for n in s.split('|')]+['AnimeUA','Ashdi','Geosaitebi','Kinoukr','UAFlix','NextEmbed','Wikimedia Commons','Library of Congress','TVmaze','Wikidata','YouTube']))
fields='official_page documentation integration_type protocol standalone_client intermediate_server third_party_plugin registration traffic authorization documented_api allowed_use mandatory_cost https cors smart_tv id_search title_search movies series seasons_episodes voices subtitles formats_codecs max_confirmed_resolution preplay_characteristics playback_confirmation integration_cost maintenance shutdown_risk potential_unique_coverage measured_unique_coverage independence'.split()
rows=[]
for n in names:
 a={f:'UNKNOWN' for f in fields}; refs=[url for url,s in groups.items() if n in s.split('|')]
 labels=aliases.get(n,[n.lower()])
 cases=sorted(set(c for label in labels for c in observed.get(label,[])))
 a.update(name=n,requested=n in requested,aliases=labels,documentation=refs or 'UNKNOWN',directory_cases=cases,directory_status='VERIFIED_L0_LABEL_ONLY' if cases else 'UNTESTED',status='DOCUMENTED_MODULE_ONLY' if refs else 'UNTESTED',priority='P3' if refs or cases else 'P4')
 if refs:a.update(integration_type='Lampac NextGen server module (DOCUMENTED)',intermediate_server='required for this integration mode, not proven for all APIs',third_party_plugin='not required via Flick compatible adapter; no new adapter tested')
 if paid in refs:a.update(authorization='NextGen groups as paid/token-based; exact terms UNKNOWN',mandatory_cost='UNKNOWN; group classified paid',priority='P3')
 if n in ['CDNVideoHub','HDVB','Vibix']:
  u,num={'CDNVideoHub':('https://cdnvideohub.com/',2000),'HDVB':('https://hdvb-balanser.video/',1000),'Vibix':('https://www.vibix.tv/',1000)}[n]
  a.update(official_page=u,traffic=f'{num} unique visitors/day for advertised webmaster partner program (DOCUMENTED)',registration='partner onboarding (DOCUMENTED)',allowed_use='partner terms; direct licensed access not established',priority='P3')
  if n=='CDNVideoHub':a.update(documented_api='public API advertised; Swagger content not readable in research',documentation=refs+['https://public-api.cdnvideohub.com/api/v1/docs/index.html'],movies='claimed non-Russian catalog, exact coverage UNKNOWN')
  if n=='HDVB':a.update(movies='advertised',series='advertised',voices='advertised',preplay_characteristics='1080 advertised, not confirmed')
  if n=='Vibix':a.update(voices='advertised',traffic='1000 unique visitors/day; 80% Russian starts (partner conditions)')
 if n=='Rutube':a.update(official_page='https://rutube.ru/',documentation=refs+['https://rutube.ru/info/embed/','https://github.com/rutube/RutubePlayerJSAPI'],integration_type='Lampac route or official iframe (distinct modes)',protocol='HTTPS iframe, postMessage documented',documented_api='official embed SDK',allowed_use='individual embeddable permitted videos only; no verified mapping',standalone_client='official embed documented; native Lampa integration UNTESTED')
 if n=='VK Video':a.update(official_page='https://vkvideo.ru/',documentation=refs+['https://dev.vk.com/ru/widgets/video'],documented_api='official page not readable via web tool; UNKNOWN')
 if n=='VeoVeo':a.update(integration_type='NextGen offline catalog file (DOCUMENTED); Flick directory label verified')
 if n=='ZetflixDB':a.update(independence='DOCUMENTED dependency on VideoDB; not independent',priority='P4')
 if n=='Aladin':a.update(independence='DOCUMENTED based on Alloha; not independent',priority='P4')
 if n=='FanCDN':a.update(independence='DOCUMENTED fanserial backend; overlap with FanSerials not measured')
 if n=='Kodik':a.update(authorization='API key required by documented configuration',movies='DOCUMENTED module',series='DOCUMENTED module')
 if n=='Filmix':a.update(priority='P0',integration_type='NextGen module; short z01 directory entry rejected by path guard (VERIFIED); content access UNKNOWN')
 if n in ['NinePeso','FlixCDN']:a.update(movies='DOCUMENTED module',series='DOCUMENTED module')
 if n=='RuDub':a.update(series='DOCUMENTED module')
 if n=='Mirage':a.update(voices='DOCUMENTED module')
 if n=='Collaps':a.update(formats_codecs='DASH documented (codecs UNKNOWN)')
 if n=='Wikimedia Commons':a.update(official_page='https://commons.wikimedia.org/',documentation=['https://www.mediawiki.org/wiki/API:Imageinfo'],integration_type='open metadata and file by exact ID',protocol='HTTPS JSON/direct approved media',standalone_client='metadata VERIFIED, native Lampa UNTESTED',intermediate_server='not required for API',third_party_plugin='no',mandatory_cost='$0 public metadata',allowed_use='file-specific license; only rights-cleared content',https='VERIFIED',priority='P3')
 if n=='Library of Congress':a.update(official_page='https://www.loc.gov/',documentation=['https://www.loc.gov/item/2023600652','https://www.loc.gov/apis/'],integration_type='official archive REST + rights-cleared media',allowed_use='item-specific rights',directory_status='FAILED API 403 in this environment',priority='P3')
 if n=='TVmaze':a.update(official_page='https://www.tvmaze.com/',documentation=['https://www.tvmaze.com/api'],integration_type='metadata only, not VOD',protocol='HTTPS REST JSON',standalone_client='DOCUMENTED CORS',intermediate_server='no',third_party_plugin='no',allowed_use='CC BY-SA attribution and sharealike',mandatory_cost='$0 public API',id_search='IMDb lookup DOCUMENTED',title_search='DOCUMENTED',series='metadata only',seasons_episodes='metadata only',https='VERIFIED',cors='DOCUMENTED',priority='P0 metadata only')
 if n=='Wikidata':a.update(official_page='https://www.wikidata.org/',documentation=['https://www.wikidata.org/wiki/Wikidata:Data_access'],integration_type='public metadata only',protocol='HTTPS JSON',standalone_client='metadata VERIFIED via Python',mandatory_cost='$0 public metadata',id_search='VERIFIED QID claims',movies='metadata only',series='metadata only',https='VERIFIED',priority='P0 metadata only')
 if n=='YouTube':a.update(official_page='https://www.youtube.com/',documentation=['https://developers.google.com/youtube/iframe_api_reference','https://developers.google.com/youtube/data/getting-started'],integration_type='official embed and quota-limited search',allowed_use='rights-cleared embeddable videos only',authorization='Data API project/key for search; consent for protected operations',documented_api='yes',priority='P3')
 rows.append(a)
(R/'provider-registry.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n')
print('candidate entries',len(rows),'observed labels',len(observed),'matches',sum(bool(r['directory_cases']) for r in rows))
