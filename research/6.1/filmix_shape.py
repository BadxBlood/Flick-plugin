"""One directory-only diagnostic; report URL shape, never save or request URL."""
import urllib.request,urllib.parse,json,pathlib,re
R=pathlib.Path(__file__).parent
try:
 u='https://z01.online/lite/events?life=true&kinopoisk_id=594554&serial=0'
 with urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'FlickResearch/0.1 (public directory metadata only)','Origin':'https://lampa.mx'}),timeout=8) as r:data=json.load(r)
 row=next(x for x in data if x.get('balanser')=='filmix')
 v=urllib.parse.urlsplit(urllib.parse.urljoin('https://z01.online/',row.get('url','')))
 d={'name':'Filmix','scheme':v.scheme,'same_origin':v.netloc=='z01.online','simple_lite_path':bool(re.fullmatch('/lite/[a-zA-Z0-9_-]+',v.path)),'has_query':bool(v.query),'has_fragment':bool(v.fragment),'http_z01_upgrade_eligible':v.scheme=='http' and v.netloc=='z01.online' and v.path.startswith('/lite/'),'status':'VERIFIED'}
except Exception as e:d={'status':'FAILED','error':str(e)}
(R/'filmix-shape.json').write_text(json.dumps(d,indent=2)+'\n');print(d)
