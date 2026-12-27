"""12-card metadata pilot; public TVmaze API, CC BY-SA, attributed. No VOD."""
import json,urllib.request,urllib.parse,time,pathlib,datetime
ROOT=pathlib.Path(__file__).parent
PILOT=[('Kitchen','tt2930610'),('Breaking Bad','tt0903747'),('Better Call Saul','tt3032476'),('The Wire','tt0306414'),('The Sopranos','tt0141842'),('Friends','tt0108778'),('Lost','tt0411008'),('Game of Thrones','tt0944947'),('The Office (US)','tt0386676'),('The Crown','tt4786824'),('The Simpsons','tt0096697'),('Doctor Who (2005)','tt0436992')]
def fetch(path):
 start=time.monotonic()
 req=urllib.request.Request('https://api.tvmaze.com'+path,headers={'User-Agent':'FlickResearch/0.1 (metadata only)','Origin':'https://lampa.mx'})
 with urllib.request.urlopen(req,timeout=12) as r:
  data=r.read(3*1024*1024+1)
  if len(data)>3*1024*1024: raise ValueError('oversize')
  return json.loads(data),{'ms':round((time.monotonic()-start)*1000),'bytes':len(data),'http':r.status,'cors':r.headers.get('Access-Control-Allow-Origin')}
def main():
 results=[]
 for name,imdb in PILOT:
  row={'expected':name,'imdb':imdb,'status':'FAILED','requests':[]}
  try:
   v,m=fetch('/lookup/shows?'+urllib.parse.urlencode({'imdb':imdb}));row['requests'].append(m)
   if v.get('externals',{}).get('imdb')!=imdb: raise ValueError('identity mismatch')
   row.update(status='VERIFIED',tvmaze=v['id'],title=v['name'],premiered=v['premiered'],language=v.get('language'),source=v['url'])
   time.sleep(.6)
   eps,m=fetch('/shows/'+str(v['id'])+'/episodebynumber?season=1&number=1');row['requests'].append(m)
   row['episode']={k:eps.get(k) for k in ('id','season','number','name','airdate','runtime')}
   if eps.get('season')!=1 or eps.get('number')!=1: raise ValueError('episode mismatch')
  except Exception as e: row.update(status='FAILED',error=type(e).__name__,reason=str(e)[:160])
  results.append(row);print(name,row['status'],flush=True);time.sleep(.65)
 for case,route in [('invalid_imdb','/lookup/shows?imdb=tt0000000000'),('invalid_episode','/shows/169/episodebynumber?season=999&number=999')]:
  try: _,m=fetch(route);results.append({'negative':case,'status':'FAILED','requests':[m]})
  except urllib.error.HTTPError as e: results.append({'negative':case,'status':'VERIFIED' if e.code==404 else 'FAILED','http':e.code})
  except Exception as e: results.append({'negative':case,'status':'FAILED','error':str(e)[:160]})
 (ROOT/'tvmaze-results.json').write_text(json.dumps({'attribution':'TVmaze (https://www.tvmaze.com/api), CC BY-SA','utc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'results':results},ensure_ascii=False,indent=2)+'\n')
if __name__=='__main__':main()
