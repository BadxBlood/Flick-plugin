# Матрица регрессионного покрытия (Flick 0.3.0)

## Stage 4: изменение требований и новые проверки

Историческая матрица Stage 2 ниже сохранена как доказательство прежних ожиданий. Два B-теста заменены: mod проверяет, что mock Online MOD не запускается, его preference не меняется, нет синтетического Lumex, а собственное видео воспроизводится; external проверяет отсутствие launch/mod, отсутствие передачи карточки, возврат из меню и own playback. Фактических сторонних скриптов в CI нет. external-target теперь должен PASS для no-third-party-launch-entries, остальные 60 старых outcome identities неизменны. Исторический stage2-signature.json не переписывается.

| Сценарий | Новая обязательная проверка |
|---|---|
| ui-stress | 100 открытий/закрытий, двойное нажатие, native Controller back, прежний Navigator node, повторный выбор A, cleanup |
| ui-during-response | удержанный fixture response, неизменный Select node/focus, возврат к кнопке |
| ui-rapid-switch | B→C→C, запрос B подтверждён перед C, поздний B не заменяет C, один запрос на выбор, нет playback |
| ui-exit-resources | выход при удержанном запросе, cleanup Filter/Player listeners/request/timers, повторная карточка |
| ui-playback-return | декодированное fixture видео, возврат к тому же node |
| ui-empty-discovery | доступность кнопки до discovery, duplicate card activation, результат после закрытия |
| ui-independent-absent | собственное воспроизведение без mock plugins, сравнение catalog/list/request trace с external-target |
| ui-retry | empty → retry → own fixture result |

Тестовая инструментализация локально оборачивает Reguest/Filter, Player listeners, setTimeout/clearTimeout для учета принадлежащих Flick ресурсов. Замер не равен heap snapshot или OS HTTP abort. Физический D-pad/старые TV и реальная сеть остаются UNTESTED.

Сценарий series-controls теперь открывает фактическую кнопку Flick, не вызывая устаревший Filter.show напрямую. При выходе capture читает Filter только активного Flick, поскольку после корректного destroy native data=null. Не ослаблены проверки выхода, ошибок и новой карточки.

## Историческая матрица Stage 2

Baseline stage 2: `fc50807d8bd64d660532fc02e525e72f3b23a2e5`; plugin blob `8e96c4b8351f453c8ceb5bdad4d0d9417a2ce74d`; оригинальный tests/lampa.cjs blob `ca139b10b27ed295bb255b448187402cc894e88e`. Lampa 3.5.5, SHA `19027fa557f4497016f8ce0233bfee3003285b2f`.

A — сохранить контракт; B — историческое ожидание, не обязательное для будущей версии; C — недостаточное доказательство, добавить отдельную проверку; D — отсутствующее покрытие. Один тест может иметь несколько аспектов. Ни один старый тест не удален, не изменен и не ослаблен. Его PASS означает только сохранение поведения 0.3.0. Для будущих версий нельзя использовать весь старый suite как обязательный product gate без замены B-тестов.

| Старый тест | Категория | Что сохраняется / что меняется | Новый probe / недостающее |
|---|---|---|---|
| directory | B, A | ручной выбор и точный URL сохраняются; запрет запросов manual-only — устарел для применимых маршрутов | directory-target и race: обход всех eligible; результаты в BENCHMARKS |
| timeout | B, C | сохранение ручного выбора; HTTP 504 не timeout транспорта; отсутствие автообхода уже не требование | empty-vs-timeout (реальное ожидание > client timeout) |
| promote | A | dedup URL и promotion | same-provider-mirrors |
| jurassic | A, B | точные ID, явное HTTP opt-in, play; список с переходами не критерий полноты | authorization gate отдельно; реальный каталог UNTESTED |
| absent | A, C | пустая выдача, не запрашивать отсутствующий маршрут; не проверяет достоверность отсутствия | empty-vs-timeout |
| decline | A | отмена opt-in, отсутствие неразрешенных запросов | сохранить |
| private | A | явно заданный custom host | сохранить |
| aliases | A, C | нормализация имен источника; нет проверки одинакового видео | duplicate-variant / same-provider-mirrors |
| zhttp | A | HTTP только opt-in | физический TV UNTESTED |
| mod | B | переход в Online MOD и его storage устарели; fixture имитирует чужой компонент | external-target: отсутствие внешних launch entries при установленном mock manifest; отдельный named MOD target еще нужен |
| manual | A, C | переключение A/B и пустой B | source-ui: repeated/rapid, back, controller |
| history | A, C | последний просмотр не меняет выбранный результат | playback-return; реальный resume пока нет |
| blocked | A | не запрашивать видео, явно заблокированное правообладателем | сохранить |
| external | B | переход в другой компонент устарел; не доказывает поиск | external-target: no third-party launch entries и собственное fixture playback |
| hd | A, C | SD→HD в коротком окне; нет 720→1080→2160 | race-480-720, race-720-1080-2160 |
| metadata | A, C | наличие imdb_id в запросе + decode fixture; callback stub, не точное совпадение | wrong-title |
| wtch | A, C | явный opt-in и play контролируемого ответа | live permission UNTESTED |
| quality | C | тестирует 404 основного URL → резерв; не проверяет реальное разрешение, 720p label при 320×180 | declared-vs-decoded; startup-failure |
| tv-fail | A, C | сохранение списка/закрытие плеера при отсутствии резерва | user-selected season/episode/voice |
| tv-stop | A | отмена восстановления при закрытии Player | сохранить |
| mirror | A | dedup logical provider и переход к зеркалу при пустом ответе | same-provider-mirrors |
| server | A, C | один 503 не блокирует playback; не отличает причину | one-error |
| no-url | A | пустой resolve не запускает видео; резерв | сохранить |
| poll | A, C | polling fixture, не предел запросов | запросы/метрики; production network UNTESTED |
| tv-exact | A | не запускать другую серию | episode-voice-fallback |
| tv-voice | A, C | не запускать другую озвучку автоматически; не проверяет реальную смену озвучки | episode-voice-fallback, series-controls |
| fatal | A, C | startup 404; не после успешного старта | startup-failure, after-start-failure (callback injection only) |
| empty | A, C | пустой экран, hidden не запрошен; не отделяет error/absence | empty, empty-vs-timeout |
| offline | A | все discovery servers 503 → сообщение о сервере | all-offline |
| rch | A, C | два mock websocket session; не настоящее подключение | сохранить offline только |
| settings | A | нормализация адресов и dedup | сохранить |
| cancel | A, C | выход во время fetch; не проверяет новую карточку при позднем ответе | switch-card |

## D — дополнительные сценарии и границы

- UI: source-ui — 3 открытия/закрытия, выбор B/A, двойное быстрое открытие, Controller state. Не физический пульт; hover:enter — нативный событийный контракт Lampa, не эмуляция аппаратных клавиш.
- Lifecycle: switch-card — запоздалый ответ, смена ID, выход, повторное открытие; reload — повторная загрузка скрипта и единственная кнопка, не счетчик всех listeners.
- Player: playback-return — состояние списка и controller; after-start-failure — fatal callback при движущемся видео, не поврежденный реальный stream; startup-failure — реальный 404 в fixture.
- Search: race-720-1080-2160, race-480-720, unknown-quality, declared-vs-decoded, wrong-title, same-provider-mirrors, duplicate-variant, empty-vs-timeout, changed-format, one-error, all-offline, empty.
- ТВ: episode-voice-fallback — более высокие варианты другой серии/озвучки; series-controls — nested season/voice и второй эпизод. Не реальные каталоги сериалов.
- Не покрыто полноценно: native D-pad/focus physical TV, полноценный resume на позиции, latency при реальных сетях, DRM/HLS, codec negotiation, полный каталог разрешенных источников, external dispatch rejection на будущей реализации, фактическое потребление JS heap/TV memory, live конкурентное сравнение. Для них не присваивать PASS.

## Запуск

```sh
# Подготовка Chromium, Lampa, TEST_VIDEO — BENCHMARKS.md (Stage 1).
LAMPA_DIR=/tmp/flick-lampa TEST_VIDEO=/tmp/flick-audit-test.webm node tests/lampa.cjs
LAMPA_DIR=/tmp/flick-lampa TEST_VIDEO=/tmp/flick-audit-test.webm BENCH_N=5 node tests/regression.cjs
# ONLY=source-ui,switch-card и STRICT=1 для проверки целевых контрактов.
```

Baseline mode печатает отдельные `TARGET_FAIL` (не PASS), падает при ошибках стенда/необработанных исключениях. STRICT=1 падает также при TARGET_FAIL. Все внешние маршруты в Chromium перехватываются, видео — generated silent VP8 fixture, никакие third-party scripts не исполняются. Измерения на синтетической выборке не эквивалентны реальному продукту.

## Финальный результат

Run [52026280365](https://github.com/BadxBlood/Flick-plugin/actions/runs/52026280365), 32/32 original, 22 уникальных target probes и 5 benchmark repeats, 50 PASS / 11 TARGET_FAIL / 0 harness errors / 0 pageerror. Cold/warm 5/5 каждый после исправления scope test click; прежнее подозрение F14 закрыто как ошибка измерителя. Неосуществленные проверки как D/UNTESTED указаны выше. Достоверные измерения в BENCHMARKS.md, дефекты в STATUS.md.

## Stage 3 frozen parity gate

tests/stage2-signature.json извлечен из фактического финального Stage 2 browser log job 160861917880. scripts/compare-baseline.cjs проверяет все 61 identity/status и 27 executions, включая 11 known TARGET_FAIL и ноль harness/page/route errors. Historical B tests не являются будущими product requirements, но в контролируемом переносе все старые 32 остаются как guard неизменности. После утвержденной смены политики раздельно заменить B assertions целевыми и убрать exact frozen failure signature как production acceptance gate. tests/contracts.cjs — восемь проверок pure моделей и binding. tests/runtime-capabilities.cjs — отдельная проверка runtime API pinned Lampa/Chromium, не физический TV.

Final Stage 3 CI [52028214861](https://github.com/BadxBlood/Flick-plugin/actions/runs/52028214861) verified 32/32 legacy, exact 61 assertion parity, 8/8 contract tests, 13/13 feasibility, 27 required runtime groups and 5 conditional capability checks. No new regression in these controlled scenarios; known 11 target failures left untouched.


Stage 4 final [CI 52030171227](https://github.com/BadxBlood/Flick-plugin/actions/runs/52030171227): 32 old/replaced scenarios, 35 target executions, 86 assertions (76 PASS / 10 historical TARGET_FAIL), 25/25 Stage 4 checks, exact independence catalog/list/request trace, zero harness/page/route errors. Intermediate run 52029736881 failed only because capture read native destroyed Filter; active-only capture fixed, original assertions restored. No physical TV claims.

## Stage 5 expectation changes

The old first-success policy is superseded: race, unknown-quality and directory require all eligible routes and best known candidate. Legacy quality test now requires second route probe; HD waits for progressive result. Directory must auto-probe advertised same-origin routes but never enable plaintext server by itself. Timeout keeps unadvertised seeds manual. Replace impossible assertion that declared height equals decoded fixture height with a check that it is explicitly represented as a claim; local decoded playback remains required. Replace old blank-as-confirmed-absence criterion with invalid-response retained and partial search; no weakened timeout or playback check. The baseline gate preserves all other required Stage 4 identities/outcomes. Pure policy and virtual scheduler are additional—not substitutes for pinned Lampa/Chromium.

## Stage 6 recovery contract
Existing positive fallback fixtures now explicitly provide matching IMDb IDs and selected audio (not a change to expected successful recovery). Unknown identity is exercised separately and must not auto-play a different route. Added stable L5, same-entry URL reserve, chained failed streams and uncertain-identity stop. Existing 86 assertions unchanged except timing of successful playback marking now waits for L4, not canplay. No assertion is removed; all harness errors still fail.


Stage 6 final: 6 new browser scenarios / 11 assertions; mirror before other provider (known eligible mirror), HTTP 403 fixture with launch trace distinguishes native repeated HTTP GETs from plugin retry. Same-entry reserve, chained failures, unknown-identity stop, L5 true native progressing interval. 41 total regression executions, 97 PASS, zero harness/uncaught/route errors, exact Stage 5 baseline gate plus added checks. All 32 legacy cases still PASS. Existing tv-stop verifies no successful video request after player is closed; does not establish physical TV behavior. Native post-start error boundary injection checks replacement URL; real post-start decoder error remains untested. No runtime third-party launch or real provider API execution.
## Stage 6.3

Follow-up 0.3.3 добавляет две проверки `tests/stage63.cjs`: JSON-ответ с медиамаршрутом `/proxy/…` и сохранение действующих ограничений; однозначные, неоднозначные и конфликтующие метки языка Lampac.

Follow-up 0.3.4 проверяет структурированные метки Filmix/HDVB, приоритет выбранного языка, отдельные причины отказа основного адреса и качеств, и отбрасывание произвольных значений при экспорте (`tests/stage63.cjs`, `tests/stage62.cjs`).

| Проверки | Покрытие |
|---|---|
| `node tests/stage63.cjs` | Отсутствующий URL, невалидный ответ, запрещённый URL, явное ограничение, дорожки разного языка у одного провайдера, низкое качество нужного языка выше иностранного, явный выбор языка, корректный ID при другом языке, противоречие языка при resolve, неизвестный язык, трейлер, карта `quality` без основного URL. |
| `STRICT=1 node tests/regression.cjs` | Видимый ручной выбор неизвестного языка, подпись каждой строки, разрешённый URL с неудачей запуска и повтором, доступная кнопка «Источник», L5 без подтверждённых фильма и языка, 2160p заявлено / 320×180 декодировано, возобновление только незавершённых запросов при возврате, без перехвата фокуса. |
| `node tests/lampa.cjs`; `node tests/stage62.cjs` | Отмена восстановления (`tv-stop`), опциональность, ограничение и очистка диагностики, приватность экспорта. Перепроверка на двух закреплённых версиях Lampa в CI. |

Предыдущие сценарии и идентификаторы проверок сохранены. Положительные тесты резерва задают явный общий язык и соответствующий ID. Проверка утечек ожидает ровно три подписки во время работы (добавилась `Player.destroy` для Lampa 3.3.1) и ноль после выхода. Реальные каталоги и физические ТВ этой матрицей не проверяются.
