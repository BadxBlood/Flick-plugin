"""One documented silent feature film (LoC 2023600652); bounded read and decode.
No third-party player or protected recording. No stream URL persisted."""
import json,urllib.request,urllib.parse,time,pathlib,subprocess,tempfile,datetime
ROOT=pathlib.Path(__file__).parent
ITEM='2023600652'
def req(url,limit,headers=None):
 t=time.monotonic()
 with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'FlickResearch/0.1 (public archive metadata audit)',**(headers or {})}),timeout=20) as r:
  return r.read(limit),{'http':r.status,'ms':round((time.monotonic()-t)*1000),'cors':r.headers.get('Access-Control-Allow-Origin'),'content_range':r.headers.get('Content-Range')}
def main():
 row={'item':ITEM,'source':'https://www.loc.gov/item/'+ITEM,'status':'FAILED','level':'L0','requests':[]}
 try:
  raw,m=req(row['source']+'/?fo=json',2*1024*1024); row['requests'].append(m)
  obj=json.loads(raw); item=obj['item']
  row.update(title=item.get('title'),date=item.get('date'),medium=item.get('medium'),rights=item.get('rights_advisory'))
  if 'lash of the whip' not in str(row['title']).lower() or '1924' not in str(row['date']) or 'si.,' not in str(row['medium']): raise ValueError('silent exact film metadata not confirmed')
  row['level']='L1'
  def walk(v):
   if isinstance(v,dict):
    if isinstance(v.get('url'),str): yield v
    for x in v.values(): yield from walk(x)
   elif isinstance(v,list):
    for x in v: yield from walk(x)
  candidates=[x for x in walk(obj.get('resources',[])) if x.get('url','').startswith('https://') and urllib.parse.urlsplit(x['url']).hostname in ('tile.loc.gov','www.loc.gov','loc.gov','media.loc.gov','stream-media.loc.gov') and '.mp4' in urllib.parse.urlsplit(x['url']).path.lower()]
  if not candidates: raise ValueError('public MP4 unavailable in official metadata')
  candidate=candidates[0];row.update(level='L2',format=candidate.get('mimetype'),declared_width=candidate.get('width'),declared_height=candidate.get('height'))
  size=8*1024*1024
  b,m=req(candidate['url'],size,{'Range':'bytes=0-'+str(size-1)});row['requests'].append(m);row['bytes']=len(b)
  if m['http']!=206: raise ValueError('bounded range not honored')
  with tempfile.TemporaryDirectory() as d:
   f=pathlib.Path(d)/'silent.mp4';f.write_bytes(b)
   p=subprocess.run(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(f)],capture_output=True,text=True,timeout=15)
   parsed=json.loads(p.stdout); streams=parsed.get('streams',[])
   if any(s.get('codec_type')=='audio' for s in streams): raise ValueError('unexpected audio track; no decoding')
   video=next(s for s in streams if s.get('codec_type')=='video')
   row.update(codec=video.get('codec_name'),width=video.get('width'),height=video.get('height'),duration=parsed.get('format',{}).get('duration'))
   t=time.monotonic();p=subprocess.run(['ffmpeg','-v','error','-i',str(f),'-map','0:v:0','-frames:v','90','-f','framemd5','-'],capture_output=True,text=True,timeout=20)
   frames=[l for l in p.stdout.splitlines() if l and not l.startswith('#')]
   row.update(decoded_frames=len(frames),decode_ms=round((time.monotonic()-t)*1000),status='VERIFIED' if len(frames)==90 else 'FAILED',level='L2',decoder='FFmpeg independent; not Lampa L4/L5')
 except Exception as e: row.update(error=type(e).__name__,reason=str(e)[:160])
 (ROOT/'loc-results.json').write_text(json.dumps(row,ensure_ascii=False,indent=2)+'\n');print(json.dumps(row,ensure_ascii=False))
if __name__=='__main__': main()
