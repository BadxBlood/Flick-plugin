"""One fixed public-domain, explicitly silent version of a complete 1927 short film.
Metadata checks, exact page ID, capped range, independent decoder. No temporary URL stored."""
import json,urllib.request,urllib.parse,time,pathlib,subprocess,tempfile,datetime
ROOT=pathlib.Path(__file__).parent
TITLE='File:Great Guns! (1927) silent version.webm'
UA='FlickResearch/0.1 (public domain silent film audit)'
def get(params):
 t=time.monotonic();u='https://commons.wikimedia.org/w/api.php?'+urllib.parse.urlencode({**params,'format':'json','formatversion':2})
 with urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':UA}),timeout=20) as r:
  return json.load(r),{'http':r.status,'ms':round((time.monotonic()-t)*1000)}
def main():
 row={'source':'https://commons.wikimedia.org/wiki/'+urllib.parse.quote(TITLE.replace(' ','_')),'status':'FAILED','level':'L0','requests':[]}
 try:
  obj,m=get({'action':'query','titles':TITLE,'prop':'imageinfo','iiprop':'url|mime|size|extmetadata|metadata'});row['requests'].append(m)
  p=obj['query']['pages'][0]; info=p['imageinfo'][0]
  license=info['extmetadata']['LicenseShortName']['value'];desc=info['extmetadata'].get('ImageDescription',{}).get('value','')
  if p['title']!=TITLE or license.lower()!='public domain' or 'silent version' not in desc.lower(): raise ValueError('rights or silent exact title not confirmed')
  row.update(level='L1',pageid=p['pageid'],title=p['title'],license=license,declared_width=info['width'],declared_height=info['height'])
  o,m=get({'action':'query','pageids':p['pageid'],'prop':'info'});row['requests'].append(m)
  if o['query']['pages'][0]['title']!=TITLE:raise ValueError('page ID mismatch')
  url=info['url'];u=urllib.parse.urlsplit(url)
  if u.scheme!='https' or u.hostname!='upload.wikimedia.org' or info['mime']!='video/webm': raise ValueError('unexpected format or origin')
  row['level']='L2';t=time.monotonic()
  with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':UA,'Range':'bytes=0-4194303'}),timeout=25) as r:
   b=r.read(4194304);row['requests'].append({'http':r.status,'ms':round((time.monotonic()-t)*1000),'bytes':len(b),'cors':r.headers.get('Access-Control-Allow-Origin'),'content_range':r.headers.get('Content-Range')})
  with tempfile.TemporaryDirectory() as d:
   f=pathlib.Path(d)/'film.webm';f.write_bytes(b)
   probe=subprocess.run(['ffprobe','-v','error','-show_entries','stream=codec_type,codec_name,width,height:format=duration','-of','json',str(f)],capture_output=True,text=True,timeout=20,check=True)
   md=json.loads(probe.stdout); streams=md['streams']
   if any(x['codec_type']=='audio' for x in streams): raise ValueError('unexpected audio track; no decoding')
   row.update(streams=streams,duration=md.get('format',{}).get('duration'))
   t=time.monotonic();v=subprocess.run(['ffmpeg','-v','error','-i',str(f),'-map','0:v:0','-frames:v','90','-f','framemd5','-'],capture_output=True,text=True,timeout=20)
   frames=[l for l in v.stdout.splitlines() if l and not l.startswith('#')]
   row.update(decoded_frames=len(frames),decode_ms=round((time.monotonic()-t)*1000),status='VERIFIED' if len(frames)==90 else 'FAILED',decoder='FFmpeg independently, not Flick L4/L5')
 except Exception as e:row.update(error=type(e).__name__,reason=str(e)[:160])
 (ROOT/'commons-results.json').write_text(json.dumps(row,ensure_ascii=False,indent=2)+'\n');print(json.dumps(row,ensure_ascii=False))
if __name__=='__main__':main()
