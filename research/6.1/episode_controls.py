"""Combine independent metadata only; preserve unsuccessful episode checks."""
import json,pathlib
R=pathlib.Path(__file__).parent
x=json.loads((R/'corpus.json').read_text());e=json.loads((R/'episode-results.json').read_text());m={y['imdb']:y for y in e['results']}
out=[]
for c in x['cards']:
 if c['type']!='tv':continue
 r=m.get(c['imdb'][0]);control={'season':1,'episode':1,'status':'VERIFIED' if r and r.get('status')=='VERIFIED' else 'UNTESTED_OR_FAILED','source':r.get('source') if r else None,'metadata':r.get('episode') if r else None}
 out.append({'wikidata':c['wikidata'],'imdb':c['imdb'],'control':control})
(R/'episode-controls.json').write_text(json.dumps({'attribution':e['attribution'],'verified':sum(y['control']['status']=='VERIFIED' for y in out),'tv_cards':len(out),'controls':out},ensure_ascii=False,indent=2)+'\n')
