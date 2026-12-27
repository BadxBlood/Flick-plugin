# Stage 6.2 results (2026-12-27)

Parent research commit 972ff54528982ee1a165d271d83c3a44f2e6862d (includes proven 0.3.0 engine c501c3888b6d033070911da45eb76965dd99a8cd). Candidate version 0.3.1. Main unchanged. No new VOD route activated.

## Implemented
- Immediate catalogue and title discovery rather than waiting on metadata; bounded 4.5s Lampa callback tracked by activity scope; late positive result enriches active search without resetting list. Exact ID syntax and namespace, separate TV/movie, conflicting/ambiguous results rejected. Resolver calls for existing configured HTTPS default servers (fallback to first when second cannot supply KP); no cross-host plaintext metadata promotion. Positive-only 30 min in-memory cache (64 entries).
- Directory and title discovery keyed by exact request params; polling uses immutable query generation. Enumeration request keyed by URL+current full params, so changed ID can recheck one route, same params cannot. Existing direct filter selection avoids extra identical root request. Existing manual/advertised safety and same-origin HTTP rules preserved. Equal URL aliases preserved as bounded metadata, not duplicated as separate network calls; independent different endpoints preserved. Remaining: old successfully displayed result may remain manual-visible after enrichment even if newly conflicting; no automatic playback from it. Complete season/voice enumeration not implemented; need actual provider payload and latency data.
- Optional exact-ID Wikidata query (off by default; public ID to third party only when chosen), ambiguity and title-kind conflict guards, bounded timeout, no media URLs. API https://www.wikidata.org/wiki/Help:Data_access. Verified 3 mandatory ID matches 4294ms and 15/15 in one batched metadata query 4678ms, HTTP 200 ACAO *. No media coverage inference. Batch not equivalent to 15 individual browser requests.
- Local diagnostics opt-in, disabled by default, bounded 8 reports × 240 events and 64 route summaries. Browser JSON download, clipboard if supported, clear; RAM-only, no external reporting; report excludes private fields by construction. Per-route known label or 'other', server ordinal/class, flags, counts, status, claimed vs decoded height, L0–L5 and recovery events; anonymized voice ordinals. Locale settings use Russian labels for new controls; other locales not translated yet. No runtime TV/Mac user acceptance.
- No new content provider activated without authorized title-to-content evidence. Stage 6.1 source list retained: VideoHUB, HDVB, VeoVeo, Vibix, Rutube, VK, Collaps, VideoDB, Zetflix, RuDub, NinePeso etc. L0 only; real provider title search, enumeration, link and L4/L5 UNTESTED/BLOCKED. No credentials or explicit license-backed test mapping for these services. Public authorized metadata interfaces are not content. Existing providers may work on user network, but not verified here. No new provider server added from scraped lists.

## Measurements
| Metric | Baseline | Candidate | scope |
|---|---:|---:|---|
| Late IMDb callback after 1100ms | dropped | applied (within 4500ms) | actual code, controlled lifecycle |
| Exact-ID independent metadata pilot | no adapter | 15/15 | public HTTP metadata, not VOD |
| Directory eligible labels with KP, film/TV | 20/20 vs 13/10 no KP | no new live before/after route run | prior stage actual directory, not content |
| Search parallel 2 / 24s | unchanged | 13 checked/20 | deterministic 20-task workload |
| 3 / 24s | simulated only | 19/20 | 3 peak, 20 dispatched, 24s |
| 4 / 24s | simulated only | 20/20 | 4 peak, 20 dispatched, 18s |
| First result with 2,3,4 slots | n/a | 3000ms each | synthetic tasks |
| Best result time, memory, real HTTP requests | UNKNOWN | UNKNOWN | no live playback trials |
| Exact media matches, variants/voices/episodes, L4/L5 | UNKNOWN | UNKNOWN | no authorized comparative real production trials |
| New stable VOD provider | 0 confirmed | 0 confirmed | not zero availability, unmeasured |

No change to production 24s budget or 2 slots because simulated data cannot justify real defaults. User device required for actual comparison. See DEVICE_CHECK.md.

## Validation
Local deterministic build, Node syntax, ES5 Acorn 8.19.0 (CI has pinned 8.15.0), contracts (8), search policy (4), scheduler (6), playback policy (4), stage62 metadata/privacy tests pass. Offline feasibility loopback run pass; not a provider test. Local browser test could not launch because Playwright Chromium binary absent. CI workflow branch enabled, complete browser status must be checked before declaring regression pass. Main untouched. 

## Chromium gate and additional official-provider evidence
CI [52055578808](https://github.com/BadxBlood/Flick-plugin/actions/runs/52055578808), job 160956492920, functional SHA 70da53a704d110e6ab696f6e90cb9740b40bf841: all steps PASS, 34/34 legacy + late metadata/privacy browser scenarios, 41 executions / 97 baseline assertions; zero target failures, harness errors, uncaught. Includes 100 source menu cycles. Actual Mac acceptance still UNKNOWN.

RUTUBE official Mosfilm full-length feature page (The Diamond Arm, independent IMDb/TMDB/KP mapping) and official oEmbed HTTP200, 5390ms, no ACAO, matching title/owner, official iframe available. Embed dimensions are not decoded resolution. No video fetched or played. See rutube-official-evidence.json and rutube-official-poc.html: isolated manually activated official iframe, local bounded playback event status with exact-origin/source checks and duration guard; no arbitrary URL, no accounts, no media extraction, no remote script in parent. Provider-reported advancement is distinct from native decoded frames. It is not in normal Flick results because real playback, embedding in Lampa, rights/access in viewer environment and source search beyond one reviewed mapping are still untested. No additional VOD source in production. L1 evidence for 1 of 15 pilot target cards, L4/L5 still unknown, unique coverage not measurable. This supersedes previous blanket statement of missing explicit mapping (for this one official feature only).
