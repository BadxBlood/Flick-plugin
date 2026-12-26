"""One fixed Wikimedia Commons open-license silent sample; no arbitrary URL/proxy."""
import json, pathlib, subprocess, tempfile, time, urllib.parse, urllib.request
TITLE = "File:Integrating The Nancy Grace Roman Space Telescope's Two Halves (SVS14948 - Footage - Roman Integration Mezzinine View - no audio).webm"
API = "https://commons.wikimedia.org/w/api.php"
UA = "FlickStage1Audit/0.3.0 (metadata and bounded playback diagnostic; https://github.com/BadxBlood/Flick-plugin)"
def get(params):
    url=API+"?"+urllib.parse.urlencode({**params,"format":"json","formatversion":2})
    start=time.monotonic()
    with urllib.request.urlopen(urllib.request.Request(url,headers={"User-Agent":UA}),timeout=20) as r:
        data=json.loads(r.read(2_000_000))
        print(json.dumps({"operation":params.get("prop",params.get("list")),"http":r.status,"ms":round((time.monotonic()-start)*1000),"error":data.get("error",{}).get("code")}),flush=True)
        if "error" in data: raise RuntimeError(data["error"].get("code"))
        return data
data=get({"action":"query","titles":TITLE,"prop":"imageinfo","iiprop":"url|mime|size|extmetadata"})
pages=data["query"]["pages"]
assert len(pages)==1 and pages[0]["title"]==TITLE and "missing" not in pages[0],pages
p=pages[0]; info=p["imageinfo"][0]; md=info["extmetadata"]
license_name=md.get("LicenseShortName",{}).get("value","")
assert license_name.lower()=="public domain",license_name
assert info["mime"]=="video/webm"
assert "no audio" in p["title"].lower()
url=info["url"]; parsed=urllib.parse.urlparse(url)
assert parsed.scheme=="https" and parsed.hostname=="upload.wikimedia.org"
print(json.dumps({"operation":"exact title lookup / file resolution","title":p["title"],"pageid":p["pageid"],"license":license_name,"mime":info["mime"],"width":info["width"],"height":info["height"],"url":url}),flush=True)
# Query independently by page identifier; match title and ID, not text similarity.
id_data=get({"action":"query","pageids":p["pageid"],"prop":"info"})
assert id_data["query"]["pages"][0]["title"]==TITLE
print(json.dumps({"operation":"ID lookup","pageid":p["pageid"],"match":True}),flush=True)
# Bounded real media transfer; no full video retained, no audio content.
start=time.monotonic()
with tempfile.TemporaryDirectory() as tmp:
    target=pathlib.Path(tmp)/"sample.webm"
    rq=urllib.request.Request(url,headers={"User-Agent":UA,"Range":"bytes=0-4194303"})
    with urllib.request.urlopen(rq,timeout=25) as r:
        assert r.status in (200,206)
        content=r.read(4194304)
        print(json.dumps({"operation":"bounded media GET","status":r.status,"content_range":r.headers.get("Content-Range"),"bytes":len(content),"ms":round((time.monotonic()-start)*1000)}),flush=True)
        assert content[:4]==bytes.fromhex("1a45dfa3"),"missing EBML header"
    target.write_bytes(content)
    probe=subprocess.run(["ffprobe","-v","error","-show_entries","stream=codec_type,codec_name,width,height","-of","json",str(target)],capture_output=True,text=True,timeout=20,check=True)
    stream=json.loads(probe.stdout)["streams"]
    assert any(v["codec_type"]=="video" for v in stream)
    assert not any(v["codec_type"]=="audio" for v in stream),stream
    print(json.dumps({"operation":"probe actual streams","streams":stream}),flush=True)
    out=subprocess.run(["ffmpeg","-v","error","-i",str(target),"-an","-frames:v","30","-progress","pipe:1","-f","null","-"],capture_output=True,text=True,timeout=45)
    frames=[int(s.split("=")[1]) for s in out.stdout.splitlines() if s.startswith("frame=")]
    assert out.returncode==0 and frames and frames[-1]>=30,(out.returncode,out.stderr,frames)
    print(json.dumps({"operation":"decoded frames","frames":frames[-1],"status":"VERIFIED","ms":round((time.monotonic()-start)*1000)}),flush=True)
