# Stage 6.1 coverage — measurements and boundaries

2026-12-27; parent c501c3888b6d033070911da45eb76965dd99a8cd; all measurements independent of production media. Status names: VERIFIED experimental within scope; DOCUMENTED code/docs; ASSUMED hypothesis; FAILED concrete check; UNTESTED no experiment; BLOCKED specific impediment. HTTP 200, directory and URL existence do not imply content.

## Public short directory experiment (VERIFIED)

Actual 16 sequential short metadata requests, two configured HTTPS hosts, one trial per case. z01 8/8 HTTP 200, 6/8 supported array; 2/8 dict (TMDB and all IDs, not parsed as array; not interpreted as absent). rc.bwa 0/8 successful: 7/8 HTTP 403, 1/8 timeout. No further requests after experiment, no workaround. CORS z01 returned requested origin https://lampa.mx on all 8 responses; this is a header observation, not browser execution. No cache-control experiment, cold/warm UNKNOWN. No title-specific provider or stream lookups; the asserted access is limited to public directory metadata. Exact input/output and elapsed durations in directory-results.json and catalog-results.json.

| Case on z01 | Raw rows | Admitted auto | Excluded (Filmix) | HTTP elapsed ms |
|---|---:|---:|---:|---:|
| Movie no IDs | 14 | 13 | 1 | 3689 |
| Jurassic World KP 594554 | 21 | 20 | 1 | 2647 |
| The Diamond Arm KP 46225 | 21 | 20 | 1 | 3410 |
| TV no IDs | 11 | 10 | 1 | 2709 |
| Kitchen KP 687595 | 21 | 20 | 1 | 2570 |
| Jurassic IMDb only | 16 | 15 | 1 | 5573 |
| Jurassic TMDB only | dict | UNKNOWN | UNKNOWN | 2328 |
| Jurassic all three IDs | dict | UNKNOWN | UNKNOWN | 2542 |

Counts reproduced by executing existing Flick catalog on sanitized same-origin simple route records; independently measured Filmix shape confirms security guard (HTTP other origin, no valid upgrade). 104 raw occurrences / 6 arrays, 98 auto route occurrences/104 raw (94.23%); 26 unique labels, 25 distinct eligible IDs. 6/6 arrays one Filmix label excluded, one distinct label excluded. All 98/98 admitted advertised manual routes applicable; no other observed manual exclusion. 6 successful arrays median 3059.5 ms, n=6 not sufficient for reliable p95. No browser timing or cache separation. The IMDb-only query shape isn't the production short directory contract, and was slower than the current 3800ms production timeout — no claim that same latency applies to production.

Jaccard **route-label lists**, not content catalogs:

| Pair | Intersection | Union | Jaccard | Additional labels in second |
|---|---:|---:|---:|---:|
| Film no KP → Jurassic KP | 13 | 20 | 0.65 | 7 |
| Jurassic KP → Diamond KP | 20 | 20 | 1.00 | 0 |
| TV no KP → Kitchen KP | 10 | 20 | 0.50 | 10 |
| Jurassic KP → Kitchen KP | 16 | 24 | 0.667 | 4 |
| Film no ID → Jurassic IMDb | 13 | 15 | 0.867 | 2 |

Seven added movie route labels are CDNVideoHub, KinoFeed, Kinogram, LordFilm, vFilm, VideoDB, ZetflixDB. TV additionally includes series-specific labels. Counts of real films, quality or voices added: UNKNOWN; no mapping tested. Directory-only differences: NOT a recall metric.

## Control corpus and metadata pilot

131 enumerated Wikipedia titles, 126 unique entities resolved through pageprops + live Wikidata claims; 126/131, 96.2% metadata retrieval in curated list; not a random sample. Five unresolved titles recorded. All 126 have IMDb, movie or TV TMDB, original-title claims and date claims. 99 publication-date, 27 start-time; earliest claimed year retained plus all claim years. IDs not ground truth beyond recorded Wikidata claims; do not assume claim set is always accurate. Russian/English labels, original names, years, type, KP where returned. All required cards confirmed: Jurassic World IMDb tt0369610 TMDB 135397 KP 594554; Diamond Arm tt0062759 TMDB 20873 KP 46225; Kitchen tt2930610 TMDB TV 45994 KP 687595. 27 TV cards. Corpus is provided as JSON; explicit negatives separately. TVmaze (CC BY-SA attribution in results) pilot 12 IMDb lookups, 12 exact returned IMDb and S1E1: 12/12 metadata match, 24 requests, 30,042 response bytes, ACAO * on all 24. Median lookup 7388 ms, episode 2925 ms, per-card summed HTTP time 10982.5 ms, n=12, no reliable p95 and no caching control. Two negative API cases (invalid identifier and absurd episode) 2/2 HTTP 404. Other negative Flick scenarios UNTESTED, not conflated with metadata 404. No media coverage inference.

## Real authorized archive tests

- Wikimedia Commons [Great Guns! (1927), silent version](https://commons.wikimedia.org/wiki/File:Great_Guns!_(1927)_silent_version.webm), a complete 6m51s short film, not a demo/trailer. Metadata declares public domain and explicitly silent version. Exact file/page ID 136898295; separate ID lookup matches. Two metadata requests 5327ms and 4452ms, bounded range HTTP 206 4,194,304 bytes 5359ms, CORS *. FFprobe: VP9 video only, coded 720x480 vs declared 640x480 (likely display/coded differences; no assumption), duration 411.036s. FFmpeg 90 independently decoded frames 186ms. VERIFIED L2 + external decoding; not L4 or L5 in Flick, no movie-card mapping proven. One trial, no p50/p95. No audio track, voices or subtitles claim; intertitles not selectable subtitles.
- Library of Congress [Lash of the whip (1924)](https://www.loc.gov/item/2023600652): DOCUMENTED 46-minute full silent feature digital file; item rights assessment and archive terms apply. Official item JSON FAILED HTTP 403 before L1 machine confirmation, STOP, no stream tested. Not NOT_FOUND. Browser native Playwright blocked locally: Chromium wrapper exists but executable /usr/lib/chromium/chromium absent. Existing CI 97 assertions from Stage 6 not rerun here; no production changes.

## Provider and content coverage metrics

| Metric | Numerator / denominator | Status |
|---|---|---|
| Directory HTTP response array | 6 / 16 configured-host probes | VERIFIED directory only |
| Directory applicable labels | 98 / 104 occurrences | VERIFIED directory only |
| Exact Match Rate (metadata pilot) | 12 / 12 IMDb-matched episodes | VERIFIED metadata only |
| Discovery Coverage (real content) | 0 tested / 126 corpus cards | UNTESTED; rate N/A, not 0% |
| Exact Match Rate (content) | 0 evaluated / 0 authorized title responses | N/A |
| Playable Coverage (Flick L4) | 0 / 0 authorized production playback trials | BLOCKED |
| Stable Playback Coverage (Flick L5) | 0 / 0 authorized production playback trials | BLOCKED |
| Unique Content Coverage / Coverage Gain | 0 verified increment / 0 comparative playback corpus | UNKNOWN, not 0% |
| False positives / negatives | 0 judged / 0 known real availability labels | N/A |
| Audio/episodes/720p/1080p/2160p prevalence | 0 evaluated / 0 applicable playback samples | N/A |
| p50/p95 exact search or launch | 0 live Flick samples | N/A |
| Uncertain coverage | 126/126 corpus cards lack Flick L5 outcome | VERIFIED audit boundary |
| Competitor comparison, catalog-content Jaccard | 0 matched real playback pairs | UNTESTED |

Main product metric remains unmeasurable because rights-cleared title-level responses and actual Flick playback remain missing. New verified working VOD provider in Flick = zero; this does not assert zero playable works. New independent archive transport/decode sample = one complete short film, not mainstream feature/series coverage. No conflation of simulated and actual network results. 

After the pilot, supplemental TVmaze metadata checks verified S1E1 for 25/27 TV corpus cards (remaining 2 UNKNOWN/FAILED: Interns (TV series), Sklifosovsky (TV series)). See episode-results.json and episode-controls.json. No media tested.
