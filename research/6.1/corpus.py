"""Public metadata only. Wikipedia pageprops → Wikidata item claims; no media requests."""
import urllib.request,urllib.parse,json,time,pathlib,datetime
ROOT=pathlib.Path(__file__).parent
GROUPS={
'popular':'Jurassic World|Inception|Interstellar (film)|The Dark Knight|Avatar (2009 film)|Titanic (1997 film)|The Matrix|Gladiator (2000 film)|The Lord of the Rings: The Fellowship of the Ring|The Shawshank Redemption',
'recent':'Oppenheimer (film)|Barbie (film)|Dune: Part Two|The Batman (film)|Everything Everywhere All at Once|Poor Things (film)|The Holdovers|Anora|The Substance|A Real Pain',
'classic':'Casablanca (film)|Citizen Kane|12 Angry Men (1957 film)|Rear Window|Vertigo (film)|The Godfather|Psycho (1960 film)|Lawrence of Arabia (film)|The General (1926 film)|Metropolis (1927 film)',
'russian':'Leviathan (2014 film)|Loveless (film)|The Return (2003 film)|Brother (1997 film)|Brother 2|Night Watch (2004 film)|Day Watch (film)|The Island (2006 film)|The Fool (2014 film)|Beanpole (film)',
'soviet':'The Diamond Arm|Operation Y and Shurik\'s Other Adventures|Kidnapping, Caucasian Style|Ivan Vasilievich Changes Profession|The Irony of Fate|Moscow Does Not Believe in Tears|Stalker (1979 film)|Solaris (1972 film)|Andrei Rublev (film)|Come and See',
'tv':'Breaking Bad|Better Call Saul|The Wire|The Sopranos|Friends|Lost (2004 TV series)|Game of Thrones|The Office (American TV series)|The Crown (TV series)|Severance (TV series)',
'russian_tv':'Kitchen (TV series)|Brigada|Interns (TV series)|Sklifosovsky (TV series)|Method (TV series)|The Sniffer|Major (TV series)|To the Lake|Epidemic (Russian TV series)|Chernobyl: Zone of Exclusion',
'multiseason':'Doctor Who|Doctor Who (2005 TV series)|The Simpsons|South Park|Star Trek: The Next Generation|The X-Files|Supernatural (American TV series)|Grey\'s Anatomy|Sherlock (TV series)|Black Mirror',
'animation':'Spirited Away|Toy Story|Finding Nemo|WALL-E|Inside Out (2015 film)|Shrek|The Lion King|Coco (2017 film)|The Incredibles|Up (2009 film)',
'anime':'Akira (1988 film)|Your Name|Princess Mononoke|Perfect Blue|Paprika (2006 film)|Ghost in the Shell (1995 film)|Grave of the Fireflies|Neon Genesis Evangelion|Cowboy Bebop|Fullmetal Alchemist: Brotherhood',
'documentary':'Man with a Movie Camera|Nanook of the North|Free Solo|March of the Penguins|The Act of Killing|Apollo 11 (2019 film)|The Cove (film)|My Octopus Teacher|Searching for Sugar Man|Citizenfour',
'lesser_known':'The Turin Horse|Columbus (2017 film)|Paterson (film)|Caché (film)|The Spirit of the Beehive|A Separation|The Rider (film)|The Quiet Girl|Aftersun (2022 film)|The Lunchbox',
'remake_homonym':'Dune (1984 film)|Dune (2021 film)|King Kong (1933 film)|King Kong (2005 film)|The Thing (1982 film)|The Thing (2011 film)|Solaris (2002 film)|Suspiria (1977 film)|Suspiria (2018 film)|The Jungle Book (1967 film)|The Jungle Book (2016 film)'
}
def get(url,params):
 req=urllib.request.Request(url+'?'+urllib.parse.urlencode(params),headers={'User-Agent':'FlickResearch/0.1 (public metadata audit)'})
 with urllib.request.urlopen(req,timeout=25) as r: return json.load(r)
def claims(e,p):
 out=[]
 for c in e.get('claims',{}).get(p,[]):
  v=c.get('mainsnak',{}).get('datavalue',{}).get('value')
  if v is not None: out.append(v)
 return out
def main():
 lookup={}; errors=[]
 entries=[(group,title) for group,ts in GROUPS.items() for title in ts.split('|')]
 for i in range(0,len(entries),35):
  batch=entries[i:i+35]
  try:
   obj=get('https://en.wikipedia.org/w/api.php',{'action':'query','titles':'|'.join(t for _,t in batch),'prop':'pageprops','ppprop':'wikibase_item','redirects':1,'format':'json','formatversion':2})['query']
   aliases={x['from']:x['to'] for x in obj.get('normalized',[])+obj.get('redirects',[])}
   pages={p['title']:p.get('pageprops',{}).get('wikibase_item') for p in obj['pages']}
   for g,t in batch:
    s=t
    for _ in range(4): s=aliases.get(s,s)
    if pages.get(s): lookup[t]=pages[s]
    else: errors.append({'title':t,'error':'missing page item'})
  except Exception as e: errors.append({'batch':i,'error':str(e)})
  time.sleep(.5)
 ids=list(dict.fromkeys(lookup.values())); entities={}
 for i in range(0,len(ids),30):
  try:
   o=get('https://www.wikidata.org/w/api.php',{'action':'wbgetentities','ids':'|'.join(ids[i:i+30]),'props':'claims|labels','languages':'en|ru','format':'json'})
   entities.update(o['entities'])
  except Exception as e: errors.append({'entity_batch':i,'error':str(e)})
  time.sleep(.5)
 cards=[];seen=set()
 for g,t in entries:
  qid=lookup.get(t); e=entities.get(qid,{})
  imdb=claims(e,'P345'); dates=claims(e,'P577') or claims(e,'P580') or claims(e,'P571'); tmdb_f=claims(e,'P4947');tmdb_t=claims(e,'P4983');kp=claims(e,'P2603')
  if not qid or qid in seen or not imdb or not dates or not (tmdb_f or tmdb_t): continue
  years=sorted({int(d['time'][1:5]) for d in dates if isinstance(d,dict) and d.get('time','').startswith('+') and d['time'][1:5].isdigit()})
  if not years: continue
  labels=e.get('labels',{}); originals=claims(e,'P1476')
  card={'category':g,'query_title':t,'wikidata':qid,'imdb':imdb,'tmdb_movie':tmdb_f,'tmdb_tv':tmdb_t,'kp':kp,'title_en':labels.get('en',{}).get('value'),'title_ru':labels.get('ru',{}).get('value'),'original_titles':originals,'year':years[0],'years_claimed':years,'date_property':next((p for p in ['P577','P580','P571'] if claims(e,p)),None),'type':'tv' if tmdb_t and not tmdb_f else 'movie' if tmdb_f and not tmdb_t else 'UNKNOWN','source':'https://www.wikidata.org/wiki/'+qid,'status':'VERIFIED_METADATA_CLAIMS_NOT_CONTENT','episode_control':None}
  cards.append(card);seen.add(qid)
 out={'utc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'requested':len(entries),'resolved':len(cards),'errors':errors,'cards':cards}
 (ROOT/'corpus.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n');print('metadata cards',len(cards),'errors',len(errors),flush=True)
if __name__=='__main__':main()
