"""Supplement TVmaze pilot without re-requesting verified shows. 2 requests/show, rate-limited."""
import json,time,pathlib,urllib.parse
from tvmaze import fetch
R=pathlib.Path(__file__).parent
pilot=json.loads((R/'tvmaze-results.json').read_text())
cards=json.loads((R/'corpus.json').read_text())
rows={x['imdb']:x for x in pilot['results'] if x.get('imdb')}
for c in cards['cards']:
 if c['type']!='tv':continue
 imdb=c['imdb'][0]
 if imdb in rows:continue
 r={'imdb':imdb,'expected':c['query_title'],'status':'FAILED','requests':[]}
 try:
  v,m=fetch('/lookup/shows?'+urllib.parse.urlencode({'imdb':imdb}));r['requests'].append(m)
  if v.get('externals',{}).get('imdb')!=imdb:raise ValueError('identity mismatch')
  r.update(tvmaze=v['id'],title=v['name'],source=v['url'],premiered=v['premiered'])
  time.sleep(.65)
  e,m=fetch('/shows/'+str(v['id'])+'/episodebynumber?season=1&number=1');r['requests'].append(m)
  if e.get('season')!=1 or e.get('number')!=1: raise ValueError('episode mismatch')
  r.update(status='VERIFIED',episode={k:e.get(k) for k in ('id','season','number','name','airdate','runtime')})
 except Exception as e:r.update(error=type(e).__name__,reason=str(e)[:160])
 rows[imdb]=r; print(c['query_title'],r['status'],flush=True);time.sleep(.65)
out={'attribution':pilot['attribution'],'results':list(rows.values())}
(R/'episode-results.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
