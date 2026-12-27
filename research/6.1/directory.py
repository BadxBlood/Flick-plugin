"""Public directory metadata only. No title searches, stream URLs, credentials or playback."""
import json, time, urllib.request, urllib.parse, pathlib, hashlib, datetime
from collections import Counter
ROOT=pathlib.Path(__file__).parent
BASES=['https://z01.online','https://rc.bwa.ad']
CASES=[('movie_no_id',{'serial':0}),('jurassic_kp',{'serial':0,'kinopoisk_id':594554}),('diamond_kp',{'serial':0,'kinopoisk_id':46225}),('tv_no_id',{'serial':1}),('kitchen_kp',{'serial':1,'kinopoisk_id':687595}),('jurassic_tmdb',{'serial':0,'id':135397}),('jurassic_imdb',{'serial':0,'imdb_id':'tt0369610'}),('jurassic_all',{'serial':0,'id':135397,'imdb_id':'tt0369610','kinopoisk_id':594554})]
def main():
 results=[]
 for base in BASES:
  for name,params in CASES:
   t=time.monotonic()
   row={'server':base,'case':name,'parameters':params,'status':'FAILED'}
   try:
    url=base+'/lite/events?'+urllib.parse.urlencode({'life':'true',**params})
    req=urllib.request.Request(url,headers={'User-Agent':'FlickResearch/0.1 (public directory metadata only)','Origin':'https://lampa.mx'})
    with urllib.request.urlopen(req,timeout=8) as r:
     data=r.read(128*1024+1); row.update(http=r.status,cors=r.headers.get('Access-Control-Allow-Origin'),bytes=len(data))
    if len(data)>128*1024: raise ValueError('oversize')
    obj=json.loads(data)
    if not isinstance(obj,list): row.update(status='UNTESTED',shape=type(obj).__name__); results.append(row); continue
    # Retain only labels and simple same-origin paths; never save URLs with query strings.
    safe=[]
    for x in obj:
     if not isinstance(x,dict): continue
     u=urllib.parse.urlsplit(urllib.parse.urljoin(base+'/',str(x.get('url',''))))
     import re
     eligible=(u.scheme=='https' and u.netloc==urllib.parse.urlsplit(base).netloc and not u.query and not u.fragment and bool(re.fullmatch(r'/lite/[a-zA-Z0-9_-]+',u.path)))
     safe.append({'name':str(x.get('name',''))[:180],'balanser':str(x.get('balanser',''))[:100],'path':u.path if eligible else None,'show':x.get('show'),'rch':bool(x.get('rch'))})
    row.update(status='VERIFIED',rows=len(obj),routes=safe)
   except Exception as e: row.update(error=type(e).__name__,reason=str(e)[:160])
   finally: row['ms']=round((time.monotonic()-t)*1000)
   results.append(row)
   print(base,name,row['status'],row.get('rows'),row.get('reason',''),flush=True)
   time.sleep(.65)
 (ROOT/'directory-results.json').write_text(json.dumps({'utc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'results':results},ensure_ascii=False,indent=2)+'\n')
if __name__=='__main__': main()
