"""One exact-ID public Wikidata query, no video search, no authentication."""
import json,pathlib,urllib.request,urllib.parse,time
R=pathlib.Path(__file__).parent
cards=json.loads((R.parent/'6.1/corpus.json').read_text())['cards']
wanted=['Jurassic World','The Diamond Arm','Inception','Interstellar (film)','Oppenheimer (film)','Casablanca (film)','Spirited Away','Free Solo','Dune (1984 film)','Dune (2021 film)','Kitchen (TV series)','Sherlock (TV series)','Breaking Bad','The Simpsons','Neon Genesis Evangelion']
pilot=[next(c for c in cards if c['query_title']==title) for title in wanted]
assert sum(c['type']=='movie' for c in pilot)==10 and sum(c['type']=='tv' for c in pilot)==5
query='SELECT ?item ?imdb ?kp ?film ?tv WHERE { VALUES ?imdb { '+' '.join('"'+c['imdb'][0]+'"' for c in pilot)+' } ?item wdt:P345 ?imdb. OPTIONAL { ?item wdt:P2603 ?kp } OPTIONAL { ?item wdt:P4947 ?film } OPTIONAL { ?item wdt:P4983 ?tv } } LIMIT 100'
u='https://query.wikidata.org/sparql?'+urllib.parse.urlencode({'query':query,'format':'json'})
out={'scope':'public exact-ID metadata, not content availability','cards':[{k:c[k] for k in ('query_title','title_ru','type','year','imdb','kp','tmdb_movie','tmdb_tv','wikidata')} for c in pilot]}
try:
 t=time.monotonic()
 with urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'FlickResearch/0.3.1 (public identifier metadata audit)','Origin':'https://lampa.mx','Accept':'application/sparql-results+json'}),timeout=15) as r:
  data=json.load(r);out.update(http=r.status,cors=r.headers.get('Access-Control-Allow-Origin'),ms=round((time.monotonic()-t)*1000))
 rows=data['results']['bindings']
 for c in out['cards']:
  got=[{k:v['value'] for k,v in x.items()} for x in rows if x['imdb']['value']==c['imdb'][0]]
  expected=c['tmdb_movie'] if c['type']=='movie' else c['tmdb_tv'];field='film' if c['type']=='movie' else 'tv'
  c['metadata_match']=len(got)==1 and got[0]['item'].endswith('/'+c['wikidata']) and got[0].get('kp') in c['kp'] and got[0].get(field) in expected
  c['rows']=got
 out['matched']=sum(c['metadata_match'] for c in out['cards'])
except Exception as e:out['error']=type(e).__name__+': '+str(e)
(R/'metadata-pilot.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n');print({k:v for k,v in out.items() if k!='cards'})
