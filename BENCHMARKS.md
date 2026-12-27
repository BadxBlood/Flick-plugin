# Flick — BENCHMARKS

## 27.12.2026 / Stage 1

Baseline: Flick 0.3.0, main SHA `f9278746dad60c7e14afb823c779da67bc88061a`, рабочий SHA до этапа `ed281e14b45c591df0345ac312ca5e03bacb452d`. Неизмененный blob `plugin.js`: `8e96c4b8351f453c8ceb5bdad4d0d9417a2ce74d`.

Статусы: VERIFIED — выполненный эксперимент; DOCUMENTED — исходник/документация; ASSUMED — оценка; FAILED — конкретный эксперимент не удался (не равнозначно отсутствию контента); UNTESTED — не выполнен. Положительный результат теста дефекта означает, что дефект воспроизведен, а не исправлен.

## Среда, воспроизводимость

Node v24.24.0, Playwright 1.62.1, FFmpeg 7.1.6, Acorn 8.19.0 (встроенный в данный Node, только диагностический скрипт), Linux. Lampa 3.5.5 SHA `19027fa557f4497016f8ce0233bfee3003285b2f`; проверены сборка и manifest, blob app.min.js `ae8eccfd8297fc2bbe0935a95f0c83b18cc1f5b2`. Источники Lampa/XHR/DOM в полном стенде должны быть настоящим приложением; API сторонних серверов в существующих тестах подменены.

```sh
# clean clone of the audit branch
git hash-object plugin.js
node --check plugin.js
node --check tests/lampa.cjs
node --check tests/feasibility.cjs
node tests/feasibility.cjs
```

Диагностика читает неизмененный plugin.js, инструментирует копию строки только в памяти Node VM, извлекает helpers, не запускает startPlugin. Нет новых production dependencies. Используется локальный DOM contract stub, не настоящий HTML parser; запросы только к loopback с синтетическим JSON и mock Lampa.Reguest (clear инвалидирует callbacks, не abort). FFmpeg генерирует немое testsrc2 (3 с, 320×180, 15 fps, VP8) и реально декодирует его через клиентские HTTP-запросы к локальному HTTP-серверу. Сервер слушает 127.0.0.1, не прокси, фиксированные маршруты, после проверки закрывается, временный файл удаляется.

### Результаты offline PoC (последний прогон)

| Проверка | Статус | Факт |
|---|---|---|
| node --check plugin.js / оба теста | VERIFIED | exit 0 |
| Acorn strict ES5 parse | VERIFIED | 8.19.0, ecmaVersion:5 |
| Catalog manual/promotion/dedup | VERIFIED | один URL, promotion снимает manual |
| Origin validation | VERIFIED | относительный адрес того же origin принят, внешний отклонен |
| Quality label rank | VERIFIED | 4K выше 1080p и 720p, не проверены реальные кодеки |
| S2E3 / Studio / quality extraction | VERIFIED | синтетические DOM elements, не HTML parsing в browser |
| Wrong title/year negative example | VERIFIED | противоположный требованию результат: readItems не помечает неподходящую запись similar |
| URL absent | VERIFIED | функция не принимает корректный relative route |
| Promise absent | VERIFIED | request выбрасывает ошибку |
| template.content absent | VERIFIED | readItems выбрасывает ошибку |
| Metadata lookup / S/E / voice | VERIFIED | loopback fixture ID=fixture-1, season=2 episode=3 Studio, 180p; не TMDB, не внешний поставщик |
| Error taxonomy | VERIFIED | 404, zero bytes, timeout: три reject с undefined; дефект |
| Scope invalidation | VERIFIED | promise отвергнут, underlying HTTP завершился в mock, моделирующем clear |
| Local decode + reserve | VERIFIED | 5 попыток 404 → валидный видео URL; 45 кадров × 5 = 225; не Lampa |

13 проверок в tests/feasibility.cjs, все завершены VERIFIED, exit 0. Дополнительные syntax checks отдельно. Для воспроизведения ошибки/резерва FFmpeg используется независимый последовательный сценарий, а не production механизм Flick. Это демонстрация технического принципа, не подтверждение исправности PlayerVideo, browser UI, codecs on TV или реального failover Flick.

| Метрика | Значение | Статус |
|---|---|---|
| Число декодированных кадров | 225/225 | VERIFIED |
| Локальные failures первичного URL | 5/5 HTTP 404 | VERIFIED |
| Запасной decode | 5/5 exit 0, по 45 кадров | VERIFIED |
| Размер / кодек / длительность | 320×180 VP8 3.000 s | VERIFIED |
| Wall-clock 404 + полный decode, мс | 149, 130, 139, 125, 121 | VERIFIED |
| min / median / max, мс | 121 / 130 / 149 | VERIFIED |
| TTFF Lampa, p50/p95 поиска, сеть TV | нет результатов | UNTESTED |
| CPU/RSS/heap и физическая конкуренция HTTP Flick | нет результатов | UNTESTED |

Wall-clock включает запуск двух процессов FFmpeg, localhost, ускоренное декодирование не в реальном времени. Не переносить на TTFF пользовательского плеера или производительность устройства. n=5 не дает статистической оценки 95-го перцентиля работы продукта.

### Существующий браузерный стенд

`tests/lampa.cjs` в исходной версии — 32 named scenarios (directory, timeout, promote, jurassic, absent, decline, private, aliases, zhttp, mod, manual, history, blocked, external, hd, metadata, wtch, quality, tv-fail, tv-stop, mirror, server, poll, no-url, fatal, tv-exact, tv-voice, rch, empty, offline, cancel, settings).

- VERIFIED: файлы получены по GitHub SHA и совпадают по blob hash; syntax checks проходят; Playwright 1.62.1 доступен.
- FAILED: попытка `LAMPA_DIR=... TEST_VIDEO=... node tests/lampa.cjs`: browserType.launch, executable chromium_headless_shell-1234 не найден. Системный /usr/bin/chromium — оболочка, отсутствует /usr/lib/chromium/chromium.
- FAILED: установка браузера через Playwright CLI; Chromium download HTTP 403 (среда запретила host). Не отключалась TLS-проверка. Попытка git clone Lampa через shell также не прошла проверку сертификата; исходники получены через GitHub connector, точный blob подтвержден.
- Исторический локальный прогон: 32/32 не начались; 0 успешных / 0 неуспешных сценариев / 32 не выполнено. Этот результат заменен успешным CI-прогоном ниже. Отдельно FAILED launcher. Физические Smart TV, Android, внешний плеер, HLS, звук, DRM, actual UI focus, возврат, resume, playback events и реальные источники — UNTESTED.
- Тест play в исходном стенде проверяет currentTime > 0.15 и storage; он проверяет больше, чем HTTP, но только локальный VP8 в современном Chromium. Никаких запросов к реальным каталогам: route intercept подменяет все.

Повторить на машине с рабочим Chromium:

```sh
npm install --no-save --package-lock=false playwright@1.62.1
npx playwright install chromium
git clone https://github.com/yumata/lampa.git /tmp/flick-lampa
git -C /tmp/flick-lampa checkout 19027fa557f4497016f8ce0233bfee3003285b2f
ffmpeg -f lavfi -i testsrc2=size=320x180:rate=15 -t 10 -an -c:v libvpx /tmp/flick-audit-test.webm
LAMPA_DIR=/tmp/flick-lampa TEST_VIDEO=/tmp/flick-audit-test.webm node tests/lampa.cjs
# CHROME=/path/to/installed/chromium is supported by the test.
```

## Реальные public metadata / quota checks (без загрузки видео)

Точка проверки: рабочая среда ассистента, не сеть пользователя. HTTPS HEAD официальных документов RUTUBE embed, TMDB FAQ, Cloudflare Workers limits — HTTP 200 (VERIFIED). Это не проверка упомянутых сервисов Lampac, регионов или CORS клиента.

| Проверка | Результат |
|---|---|
| RUTUBE: документированный play options по публичному ID из примера официального embed FAQ, GET, без чтения media URL | FAILED HTTP 404, 2146 мс; не доказательство общей недоступности Rutube. |
| Commons: GET list=search, srnamespace=6, srsearch=NASA Earth rotation, srlimit=2, format=json | VERIFIED HTTP 200, query.searchinfo.totalhits=1091 и ключи query/continue; это поиск файловых метаданных, не VOD. |
| Commons: action=query, meta=siteinfo, siprop=general | VERIFIED HTTP 200, sitename=Wikimedia Commons. |
| Commons: generator=search, gsrsearch=NASA Earth rotation webm, gsrnamespace=6, gsrlimit=5, prop=imageinfo, iiprop=mime\|size\|extmetadata | FAILED: HTTP 200, error cirrussearch-too-busy-error (2381 мс). Не получена лицензия конкретного видео. |
| Первичный Commons query с filetype:video | FAILED: HTTP 200, ожидаемые query/searchinfo отсутствовали, не валидный результат; причина не сохранена. |
| TMDB authenticated API, Lampac hosts, VideoHUB, HDVB, Veoveo, RUTUBE playback, content licensing | UNTESTED; нет проверенного разрешенного доступа/ключа/тестовых видео. |
| Cloudflare Workers free actual deployment/load | UNTESTED; только документация о квотах, не создан аккаунт/шлюз. |

API URL для Commons — `https://commons.wikimedia.org/w/api.php`, параметры выше; RUTUBE — [документированный metadata interface](https://rutube.ru/info/embed/), публичный пример ID 7716bd3e665725c3c008ae7ab4ff02e2, без доступа к защищенному медиа и без загрузки видеопотока. HTTP 200 может содержать ошибку JSON; нельзя равнять status code и удачный поиск. Источники документации и лимитов — ARCHITECTURE.md и STATUS.md.

## Предлагаемая методика следующего измерения (ASSUMED, не результаты)

До утверждения архитектуры собрать одинаковую разрешенную выборку movie/TV/недоступный объект/одноименные произведения/разные озвучки и сезоны. Указать ID, expected result, разрешение на просмотр, регион, дату, модель устройства, Lampa SHA, способ сети и ограничения. Раздельно проверить A/B/C только если имеются реальные разрешенные интерфейсы. Одинаковая выборка, отдельно cold и warm, одинаковые задержки и отказы. Не измерять чужие каталоги без разрешения. Ничего не считать успехом только по HTTP-коду.

| Метрика | Определение |
|---|---|
| Search recall / exact precision | найденные точные доступные записи / известные доступные; точные / все принятые |
| False negative | доступная подтвержденная запись скрыта или объявлена отсутствующей |
| First result / completion | время от Flick click до первого точного результата / до завершения всех eligible probes |
| TTFF | от Play до реально движущегося currentTime/декодированного кадра |
| Failover success/time | точная та же серия и озвучка восстановлены; время от fatal до resumed playback |
| Resume error | абсолютная разница секунд позиции до/после возвращения |
| Focus/back | доля успешных сценариев D-pad, source menu, nested select, back, return, rapid switch |
| Request overhead | запросы, bytes, физические in-flight, canceled vs invalidated callbacks |
| CPU / memory | p50/p95 CPU, RSS/heap, GC, leak после 20 повторных открытий/закрытий |
| Device compatibility | тест по семейству/версии runtime, протоколам и кодекам; конкретный нижний порог |
| Cost / availability | сутки/квоты на 50 пользователей, региональная доступность, upstream 429, деградация |

Не публиковать оценки превосходства до таких проверок. Текущий результат: **BLOCKED** для перехода к рефакторингу.

## Дополнительный CI-прогон — 27.12.2026

**VERIFIED: 32 PASS / 0 FAIL / 0 UNTESTED** для существующих E2E. [GitHub Actions run 52023737697](https://github.com/BadxBlood/Flick-plugin/actions/runs/52023737697), job 160853820514, workflow commit `c86bcbaeb2c9e279cc493b2736f91896446e0b36`, Ubuntu 24.04, Node 24.22.3, Playwright 1.62.1, Chromium установлен Playwright. Lampa SHA и blob, plugin.js blob проверены перед запуском. Все шаги job success. Стандартный GitHub-hosted runner публичного репозитория не требует обязательных расходов ([GitHub billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions)). Workflow только для рабочей ветки; permissions contents: read.

Проверено по фактическому логу job, а не только по общему статусу: timeout, directory, promote, decline, absent, jurassic, zhttp, aliases, private, history, manual, mod, external, blocked, hd, wtch, quality, metadata, tv-fail, mirror, tv-stop, server, no-url, poll, tv-exact, tv-voice, fatal, empty, offline, rch, settings, cancel. Интервал от первой до последней строки PASS около 38 с; это не TTFF и не поисковая задержка продукта. Реальные каталоги подменены; MOD fixture синтетический; некоторые сценарии подтверждают устаревшие требования manual/external. Тесты не изменялись. Ни один результат не подтверждает физические TV.

## Дополнительный независимый live PoC (Wikimedia Commons)

Файл: [NASA, Roman Integration Mezzinine View, no audio](https://commons.wikimedia.org/wiki/File:Integrating_The_Nancy_Grace_Roman_Space_Telescope%27s_Two_Halves_(SVS14948_-_Footage_-_Roman_Integration_Mezzinine_View_-_no_audio).webm). Public domain согласно карточке и API; [NASA media usage](https://www.nasa.gov/nasa-brand-center/images-and-media/). Скрипт tests/authorized-source.py фиксирует файл, ограничивает чтение 4 MiB, проверяет ID/точное имя/лицензию/MIME/host и отсутствие аудио на уровне stream probe, удаляет временный файл. Python 3 + ffprobe + ffmpeg, никаких ключей или инфраструктуры. Команда `python3 tests/authorized-source.py`.

| Метрика / операция | Фактический результат | Статус |
|---|---|---|
| Точное имя, imageinfo | HTTP 200, 2305 мс | VERIFIED |
| ID lookup | pageid 181913874, exact match, HTTP 200, 2269 мс | VERIFIED |
| License | Public domain, silent NASA sample | VERIFIED |
| Range GET | HTTP 206, bytes 0–4194303/61565343, 4194304 bytes, 2708 мс | VERIFIED |
| ffprobe | VP8, 4096×2160, единственный video stream | VERIFIED |
| FFmpeg decode | 30 кадров, exit 0; 4084 мс от начала GET до проверки decode | VERIFIED |
| Озвучки / сезоны / серии | У этого образца отсутствуют; коммерческий каталог не проверен | UNTESTED |
| Native Flick/Lampa и TV playback | Не выполнялись на этом реальном URL | UNTESTED |

n=1, измерения wall-clock из среды аудита. Это не TTFF, не CORS browser check и не streaming benchmark всего файла. Реальный источник проверен независимым скриптом, не адаптером Flick; прежний неудачный общий metadata search не отменяется.

## TV diagnostic — воспроизводимость

Строгий ES5 parse скрипта в tests/tv-probe.html — VERIFIED; физическое исполнение — UNTESTED. Для локальной проверки на разрешенной сети с телевизором:

```sh
dir=$(mktemp -d)
cp tests/tv-probe.html "$dir/index.html"
ffmpeg -f lavfi -i testsrc2=size=320x180:rate=15 -t 10 -an -c:v libx264 -pix_fmt yuv420p -movflags +faststart "$dir/probe.mp4"
ffmpeg -f lavfi -i testsrc2=size=320x180:rate=15 -t 10 -an -c:v libvpx "$dir/probe.webm"
# Заменить LAN_IP на адрес компьютера в доверенной локальной сети.
python3 -m http.server 8765 --bind LAN_IP --directory "$dir"
# На ТВ открыть http://LAN_IP:8765/, проверить обе кнопки, записать UA и журнал.
# Остановить сервер Ctrl+C, затем удалить только этот временный каталог.
```

Не открывать порт наружу. Страница фиксирует ES5 runtime APIs, capability hints, реальное продвижение currentTime и размеры, ошибки, timeout, key events. Это не эмуляция Lampa, не D-pad acceptance test и не доказательство целевого device support. Источники таблиц рантайма в STATUS.md. Stage 1 overall: **BLOCKED** (browser gate PASS; independent live PoC PASS; real Flick provider/physical device gates UNTESTED).

## 27.12.2026 / Stage 2 — методика baseline

Исходный commit `fc50807d8bd64d660532fc02e525e72f3b23a2e5`, неизмененный plugin.js blob `8e96c4b8351f453c8ceb5bdad4d0d9417a2ce74d`. Исторические результаты Stage 1 выше не подменяют новый прогон.

- Повторный локальный `node tests/feasibility.cjs`: 13/13 VERIFIED, 225/225 декодированных кадров, 5/5 recovery в FFmpeg loopback. Wall-clock 404→decode: 162, 163, 134, 151, 129 мс (min 129, median 151, max 163, n=5; не TTFF).
- Runner [52025194604](https://github.com/BadxBlood/Flick-plugin/actions/runs/52025194604), test commit `9a86ae0aad0423f5427fa5c5e3975b6c19de564f` — оригинальные 32 теста плюс новый harness.
- `tests/regression.cjs` фиксирует per-scenario события: discovery/route/media, source query ID, момент отправки/ответа fixture, снимки результата и controller, pageerror, ошибки маршрутизации, отдельные PASS/TARGET_FAIL. Сценарии запускаются в отдельных browser contexts, до трех параллельно; benchmark повторяется последовательно по 5 раз на новом context, затем после возврата в ту же карточку. Это fresh context / warmed app storage, а не гарантированный прогретый HTTP-кэш (Playwright routing отключает HTTP cache).
- First observable: от клика Flick до появления .flick-item или .flick-empty (для успешного benchmark — первого результата). Playback: от выбора до наблюдаемого currentTime > 0.15 и videoWidth > 0, proxy для TTFF, не фото-датчик и не точный timestamp первого кадра. Search completion: в текущей версии нет отдельного подтвержденного события завершения всех eligible probes; наблюдение списка после задержки не является completion. Считать отдельно запросы provider discovery / route / media, уникальные проверенные route hosts; время последнего fixture callback не равнозначно завершению поиска.
- Recall определяется только для 3/2 размеченных distinct fixture results по их отображенным названиям; это финальная видимая выдача автопоиска, не общая полнота реального каталога. Precision определена на fixture с явным wrong title/year. Пустое множество не дает precision. Не агрегировать эти разнородные кейсы в общую accuracy.
- UI failures — число TARGET_FAIL в UI-проверках, не число жалоб пользователя. Uncaught — pageerror. Harness errors отдельно, измерение памяти не реализовано и не подменяется размером скрипта. Временные показатели p50 по 5 cold/warm наблюдениям при успешном запуске; p95 не вычислять на n=5. Все задержки искусственные, не реальные сетевые показатели. 
- Stage 1 independent live PoC и результаты официальных документов не смешиваются с offline baseline. Сопоставимый конкурентный benchmark UNTESTED: нет разрешенного общего каталога и сопоставимого стенда.

### Фактический CI run 52025194604

32/32 historical PASS; 25 исполнений target benchmark harness (20 различных + 5 повторов), 53 assertions: 44 PASS, 9 TARGET_FAIL, 0 harness errors, 0 uncaught pageerror, 0 route errors. Job 160858469432. Source UI 11/11, switch-card 3/3, series-controls 5/5, fallback S2E3 Studio PASS. Запросы в новом harness суммарно 49 discovery + 54 route + 16 media = 119 (включая 5 невалидных warm попыток; не сетевой трафик provider).
 
| Сценарий | first observable, ms | discovery / route / media | Наблюдение |
|---|---:|---|---|
| 720 → 1080 → 2160 | 124 | 3 / 2 / 0 | 720p, видимая recall 1/3 |
| 480 → 720 | 350 | 2 / 2 / 0 | 720p, видимая recall 1/2 |
| unknown → 1080 | 134 | 2 / 2 / 0 | unknown, видимая recall 1/2 |
| wrong title/year | 84 | 2 / 2 / 0 | 0/1 precision |
| declared 2160p | 83 | 1 / 1 / 1 | videoHeight 180; advancing proxy 186 ms |
| changed format | 821 | 2 / 2 / 0 | B найден, A ложная классификация |
| timeout/empty | 5852 | 3 / 3 / 0 | один empty UI, три одинаковые причины |
| one error | 326 | 2 / 2 / 0 | B найден, 503 ошибочно «Нет доступного видео» |
| all offline | 54 | 2 / 0 / 0 | empty screen, не первый успешный результат |
| no results | 74 | 2 / 2 / 0 | empty screen |
| startup failure | 101 | 2 / 3 / 3 | B advancing proxy 516 ms |
| episode/voice fallback | 82 | 2 / 3 / 3 | exact S2E3 Studio advancing proxy 521 ms |
| source UI | 76 | 2 / 4 / 0 | 11 assertions PASS, физический focus UNTESTED |

Холодный benchmark, n=5: first observable (ms) 212,216,210,212,215, p50=212; advancing proxy 182,180,186,185,175, p50=182; 5/5 cold успешных. p95 не вычислен. Warm измерение первого прогона INVALID (пойман прежний DOM, 15–19 ms до нового ответа; нет второго запроса media). Не считать 0/5 warm реальным дефектом. Второе исполнение тестирует исправленный диагностический метод. Search completion, CPU/RSS/heap и физические TV не измерены. 

### Второй CI run 52025751882

Commit `c2e2e6b2c423885a3664f1487fc7f25e1c38924b`, job 160860209174. 32/32 original, 27 executions, 61 assertion (45 PASS, 16 TARGET_FAIL). Ошибок стенда/uncaught/route errors — 0. 53 discovery + 56 route + 17 media = 126 запросов fixture. В race 720/1080/2160 запросы к A/B, C не проверен (первый прогон проверял A/C: discovery порядок влиял на состав jobs). Видимая recall 1/3, unknown→1080 recall 1/2, 480→720 recall 1/2. wrong-title precision 0/1.

| Метрика benchmark (n=5) | Cold fresh browser context | Warm same context / reopen |
|---|---|---|
| First result, ms samples | 212, 211, 210, 215, 215 | 124, 125, 124, 123, 128 |
| p50 first result | 212 | 124 |
| Advancing video proxy, ms | 178, 186, 188, 182, 186 | 0/5 successes, timeout 6500 each |
| p50 advancing proxy | 186 | не определен |
| Запросы discovery/route/media на запуск | 1/1/1 | 1/1/0 |
| Успех воспроизведения | 5/5 | 0/5 |
| p95 | n=5 недостаточно | n=5 недостаточно |

Warm first result во втором run валиден по новому DOM и route response. Не утверждать, что warm playback failure доказан на физических устройствах: пока click глобальный, подтвержденное наблюдение в стенде, причина требует уточнения. Следующая версия диагностического кода использует active component root и собирает состояние Player/Video при timeout. 

### Финальный валидный baseline — CI run 52026280365

Commit `0f16a027ee8ce855d728f13e58051a337351827e`, job 160861917880. 32/32 original PASS, 27 executions, 61 assertion: 50 PASS / 11 TARGET_FAIL, 0 harness errors, 0 uncaught, 0 route errors. Discovery 53 + route 56 + media 22 = 131 fixture requests total. Исправлен исключительно селектор в harness: клик scoped к активному component render, warm исключает прежние узлы; все 10 benchmark playback подтвердили advancing time, первичные warm failures больше не воспроизводятся и не считаются дефектом плагина.

| Показатель (n=5 в каждом режиме) | Cold fresh context | Warm previous app state, reopen |
|---|---|---|
| First result samples, ms | 228, 226, 230, 224, 225 | 142, 125, 133, 139, 131 |
| p50 first result, ms | 226 | 133 |
| Advancing-video proxy samples, ms | 197, 185, 189, 201, 192 | 188, 193, 186, 177, 174 |
| p50 advancing-video proxy, ms | 192 | 186 |
| Successful play | 5/5 | 5/5 |
| Discovery / route / media per attempt | 1 / 1 / 1 | 1 / 1 / 1 |
| p95 | UNTESTED — n=5 | UNTESTED — n=5 |
| JSHeapUsedSize bytes | 11434196, 11408116, 11376056, 11609324, 11529976 | 12283104, 12291592, 12225140, 7614020, 12378304 |
| p50 JSHeapUsedSize bytes | 11434196 | 12283104 |

CDP Performance.getMetrics snapshots after advancing video, includes Lampa, plugin, test browser context; no forced GC, variation includes normal GC (one warm ~7.6 MB). Это не RSS, CPU, peak или retained heap/leak. Warm означает сохраненный app state и тот же browser context, а не HTTP cache, поскольку Playwright route перехватывает сеть.

| Последний прогон (размеченные fixtures) | First observable ms | Discovery / route / media | Evidence |
|---|---:|---|---|
| 720 → 1080 → 2160 | 155 | 3 / 2 / 0 | 720p, видимая recall 1/3 |
| unknown → 1080 | 110 | 2 / 2 / 0 | unknown, recall 1/2 |
| 480 → 720 | 361 | 2 / 2 / 0 | 720p, recall 1/2 |
| directory-target | 406 | 3 / 1 / 0 | применимый manual-only A не запрошен |
| wrong title/year | 96 | 2 / 2 / 0 | precision 0/1 |
| declared 2160p | 103 | 1 / 1 / 1 | actual 180p, advancing proxy 213 ms |
| changed format | 388 | 2 / 2 / 0 | B найден, A misclassified |
| one error | 334 | 2 / 2 / 0 | B найден, A misclassified |
| timeout/empty | 5903 | 3 / 3 / 0 | empty screen, три одинаковые причины |
| source UI | 106 | 2 / 4 / 0 | 11/11 assertions PASS |
| startup failure | 103 | 2 / 3 / 3 | B advancing proxy 572 ms |
| exact fallback | 101 | 2 / 3 / 3 | S2E3 Studio advancing proxy 560 ms |
| season/voice episode | 83 | 1 / 4 / 1 | S2E2 Other advancing proxy 203 ms |
| external target | 60 | 1 / 1 / 1 | launch entries present, native A moving video 201 ms |

UI assertion failures 0/11 в source-ui (не гарантирует физический focus), необработанных browser exceptions 0. Ни одна synthetic latency не является real provider performance. Search completion / точный first decoded frame / физический focus/resume / real after-start decoder failure / CPU/RSS и сравнительный live baseline — UNTESTED. Исходные данные предыдущих запусков сохранены выше как история диагностики, но финальные показатели — только эта таблица. Готовность к дальнейшему этапу BLOCKED, см. STATUS.md; функциональный код не изменен.

## Stage 3 — reproducible build and regression parity

Stage 2 baseline commit fd435cda4013467b19379e5eacd8dc253cf1a962, signature из job 160861917880. Сравниваем exact assertion names/status per scenario/iteration, count and zero harness/page/route errors, не пытаемся исправить known target failures структурным переносом. Никаких live provider calls.

| Проверка | Исходный artifact / structural extract | Contract binding artifact |
|---|---|---|
| Байт | 92023 | 97812 |
| SHA256 | 20f4c587170d3004df68690543e2f9f1ff420c63c4fe81fb74a984d534bf9c88 | 30d050f971cb89800e98231e65567e3bd59795b6f2ee48635c7a9bd52275733a |
| Git blob | 8e96c4b8351f453c8ceb5bdad4d0d9417a2ce74d | 216a94147c033f9c0154264f73d1a63fec32723d |
| Строгий ES5 local (Acorn 8.19.0) | PASS | PASS |
| Local feasibility.cjs | 13/13 | 13/13 |
| Domain contracts | not yet present | 8/8 |
| Единственный output | VERIFIED | VERIFIED |

Первый commit 22d1aa468a08fd01520b4453b5ae8b7574a56420, [run 52027341883](https://github.com/BadxBlood/Flick-plugin/actions/runs/52027341883), job 160865309558: BUILD exact original SHA256, CI Acorn pinned 8.15.0 PASS, 32 legacy PASS, 27 executions / 61 assertions / 11 known TARGET_FAIL / 0 harness errors / 0 pageerror, BASELINE MATCH по логу. Это доказывает неизменность устанавливаемого JS в первом переносе. Второй commit 74e03e888aa8cea2a0a8f69325a2929724d57eb4 проверяется отдельно. Не сравнивать скорость при искусственных задержках как производительность реальных источников; +6.29% размера — измеренный overhead, не измерение CPU.

Второй CI run 52027654151 / job 160866288854: BUILD 97812 exact SHA256, Acorn 8.15.0 PASS, 8 contract PASS, 13 feasibility VERIFIED; 27/61 exact BASELINE MATCH, 11 known TARGET_FAIL, 0 harness errors, 0 pageerror. Job FAILED из-за нового runtime probe (timeout window.appready 30s), 32 legacy сценария были SKIPPED, не считать PASS. Runtime probe исправлен настройкой языка из старого E2E до goto и ожиданием стабилизации приложения; suite теперь всегда запускается, включая случай неудачи probe.

### Финальный контроль Stage 3 / CI 52028214861

Commit 5355e801a520acdf205acd1fd6196d25a6d2fe09, job 160868118352, все шаги SUCCESS. Из фактического лога: BUILD 97812 SHA256 30d050f971cb89800e98231e65567e3bd59795b6f2ee48635c7a9bd52275733a; ES5 PASS Acorn 8.15.0; CONTRACTS 8 PASS; 13 VERIFIED feasibility; 32 legacy PASS; 27 executions, 61 assertions, 50 PASS / 11 known TARGET_FAIL, 0 harness errors, 0 uncaught, 0 route errors, BASELINE MATCH. Runtime probe: 27 required groups и 5 conditional capabilities true before/after, Lampa 3.5.5 SHA прежний, HeadlessChrome 151.0.7922.34; error list empty. Старые TV UNTESTED; canPlayType VP8/AVC probably только hints.

| Показатель (n=5, fixture) | Stage 2 cold | Stage 3 cold | Stage 2 warm | Stage 3 warm |
|---|---:|---:|---:|---:|
| first result p50 ms | 226 | 222 | 133 | 130 |
| advancing proxy p50 ms | 192 | 186 | 186 | 182 |
| successful playback | 5/5 | 5/5 | 5/5 | 5/5 |
| discovery / route / media per attempt | 1/1/1 | 1/1/1 | 1/1/1 | 1/1/1 |
| JSHeapUsedSize p50 bytes | 11434196 | 11455324 | 12283104 | 12304044 |

Stage 3 cold first samples 218,220,222,224,223 ms; cold advancing 186,192,192,183,178 ms. Warm first 130,121,121,131,133 ms; warm advancing 172,185,182,172,187 ms. CDP heap cold 11551708,11474744,11455324,11427912,11409388; warm 12400008,12324064,12304044,12276112,12260920. Sum request counts all scenarios = 53 discovery + 56 route + 22 media = 131, exactly Stage 2. n=5 no p95. These minor differences do not demonstrate speedup or memory leak (GC, runner variation, artificial delays); no measurable new functional regression in controlled assertions. Product pipeline remains legacy, no real provider or physical TV verified. No claim of optimal search.

## Stage 4 — промежуточные измерения

Baseline Stage 3 final CI 52028214861, bundle 97812 bytes. [Run 52029173549](https://github.com/BadxBlood/Flick-plugin/actions/runs/52029173549) job 160871201518: independence-only commit a0e5a79b92a0c880cd129e64ed3b37983bc775ed SUCCESS, ES5 pinned, 32 scenarios PASS, 61 checks 51 PASS 10 TARGET_FAIL, zero errors. Bundle 93801 bytes, SHA256 be1e52729148e4a70bba78bc4fd041abe850fe598d8552ad6872f2366504d1af.

[Run 52029736881](https://github.com/BadxBlood/Flick-plugin/actions/runs/52029736881) job 160873033453: 32 historical/replaced scenarios PASS; 32 target executions, 77 observed checks (2 missing because of harness abort after Filter.destroy), 10 known TARGET_FAIL, 2 harness errors, 0 uncaught, 18/18 new UI assertions PASS. Overall FAILED; correct active-view capture rather than remove filter.destroy. Raw controlled 100/100 repeated menu open/close while invoking duplicate open per iteration, native Controller back, same Navigator node, zero open requests/timers/listeners after destroy, filter 1 created/1 destroyed. Pending response kept exact Select DOM node and focus during render; after close source button focused. B→C→C exactly one B and C request after manual offset, C selected and rendered, no media during search. Player returned to same DOM node after decoded 320x180 fixture. No physical TV or real provider.

Instrumented counters track actual Flick-owned Reguest.native/clear and JS timers/listeners/Filter.destroy via local test wrapper, not native socket closure or retained heap. Stress test performs 100 cycles in a browser with event-loop yield; uses Lampa hover:enter and Controller.trigger('back'), not hardware D-pad. No p95 from n=5; no cross-run speed claims.


### Final Stage 4 — CI 52030171227

Commit 568737575f2a34b5099217627f426e61d1c4927a, job 160874456832, all steps SUCCESS. BUILD 98384 SHA256 483cd9c1b5adef6eee2cd2de6c8dffd33cf903b0af7be94117da421de26d9238; strict ES5 Acorn 8.15.0; 8 contracts; 13 feasibility; 32 old/replaced scenarios; runtime 27 required / 5 conditional before/after, zero errors. 35 executions, 86 assertions, 76 PASS / 10 previous TARGET_FAIL, 0 harness/page/route errors, exact Stage 4 gate; independence match. 25/25 new checks. Main unchanged.

| Fixture metric (n=5) | Stage 3 cold | Stage 4 cold | Stage 3 warm | Stage 4 warm |
|---|---:|---:|---:|---:|
| first result p50 ms | 222 | 213 | 130 | 120 |
| advancing video proxy p50 ms | 186 | 186 | 182 | 174 |
| playback success | 5/5 | 5/5 | 5/5 | 5/5 |
| JSHeapUsedSize p50 bytes | 11455324 | 11508260 | 12304044 | 12389272 |

Samples cold first: 211,213,211,214,213; warm first: 131,118,121,120,117; cold advancing: 183,188,185,186,193; warm advancing: 174,170,183,185,172. Cold heap: 11508260,11541456,11441344,11458832,11587404; warm heap: 12389272,12421320,7624072,12339812,12467720. No p95, n=5; heap influenced by GC. Historical identical 27 executions exactly 53 discovery +56 route +22 media =131, as Stage 3. All 35 including new UI =67+71+24=162; not a traffic regression (additional test cases). Size +572 bytes (+0.58%) against Stage 3 overall, includes independence removal and lifecycle behavior. No speedup claim or long-duration memory leak guarantee.

100/100 cycles PASS, 4 owned request objects created, 0 pending after, 2/0 Player listeners, 1/1 Filter create/destroy, 0 pending plugin timers. Exit held request 1 open, 2 timers, 2 listeners before; after 0/0/0 and activity no longer Flick; reopen PASS. B manual response 858ms vs C 432ms; C persisted after late B, B/C one each after offset; no media requests. Empty-catalog source button PASS; 2/2 activity count after duplicate card clicks. Independence present vs absent identical trace. Only browser fixtures, not a physical TV hang reproduction or real provider trial.

## Stage 5 controlled scheduler comparison

Reproduction: `BASELINE_FRAGMENT=/path/to/stage4/src/parts/search-execution.jsfrag node tests/search-scheduler.cjs`. Retrieve old fragment at immutable SHA 116ede7900d96c09c594ba6701fdc276bfd28c07. The production launch/pump/accept/stopSearch functions are run with fake monotonic time, stub enumeration/DOM commit; this is not browser/real HTTP performance. Fixture A720 30 ms, B1080 500 ms, C2160 750 ms after dispatch, 2 slots; all identities unknown, no contradictory records. Local result:

| Metric | Stage 4 | Stage 5 |
| --- | ---: | ---: |
| Enumeration requests launched | 2 | 3 |
| Routes incorporated before termination | 1 | 3 |
| Distinct candidates incorporated | 1 | 3 |
| Fixture recall (known 3) | 33.3% | 100% |
| First display (virtual ms) | 30 | 30 |
| Termination (virtual ms) | 30 | 780 |
| Selected declared height | 720 | 2160 |
| Peak simultaneous slots | 2 | 2 |

B's late fake callback did not affect old search; C was never requested. New C starts at 30 ms as A releases its slot; B at 500 ms then C at 780 ms. No precision estimate for race (identity intentionally unverified); deterministic identity/season/voice tests separately reject explicit conflicts. Local policy 4 grouped tests, scheduler 6 scenarios (race, errors, advertised only, budget, cancellation, permutation). 8 domain contracts. No p50/p95 of virtual one-off runs; no live performance inference. The browser comparison below uses identical intercepted fixtures. Real provider candidate recall, network time, first frame and decoded quality remain UNTESTED here.


### Stage 5 pinned Lampa Chromium CI comparison

Stage 4 run 52030171227, job 160874456832 vs Stage 5 run 52047219225, job 160929573138. Both on the same pinned Lampa distribution and fixture harness; separate hosted Linux Chromium runs, not an actual MacBook or external server benchmark. Stage 5: 32 existing browser scenarios passed; 35 regression executions, 86 assertions passed (25 UI); 0 target failures, harness errors, uncaught exceptions. Stage 4 was 76/86, 10 known target failures. Replacements for false old absence and decoded-equals-claimed expectations are documented in TEST_COVERAGE.md.

| Browser scenario | Stage 4 first UI ms | Stage 5 first UI ms | Stage 4 route HTTP requests | Stage 5 route HTTP requests | Stage 4 selected | Stage 5 selected |
|---|---:|---:|---:|---:|---|---|
| 720 → 1080 → 2160 | 88 | 78 | 2 | 3 | 720p | 2160p claim |
| 480 → 720 | 339 | 131 | 2 | 2 | 720p | 720p claim |
| unknown → 1080 | 97 | 123 | 2 | 2 | unknown | 1080p claim |
| explicit wrong title/year | 68 (wrong) | 833 (correct) | 2 | 2 | wrong 1080p | correct 720p |

Stage 5 race: search session first 47 ms, complete 807 ms, three of three unique candidates, 6 total intercepted discovery+route requests. Stage 4 final UI incorporated only one of three; 5 intercepted requests (2 were route). Stage 5 mismatch test precision 1/1 vs Stage 4 0/1 on exactly one fixture; no real-world generalization. Empty-vs-timeout: 1 invalid_response, 2 timeout, zero false not_found, session partial (5544 ms). Label mismatch test verified actual local 320×180 playback without claiming decoded 2160p.

Single-route fixture (5 independent iterations each, then immediate repeat with warm browser/storage; no new result cache):

| Metric (p50, n=5 per run/cache state) | Stage 4 cold | Stage 5 cold | Stage 4 warm | Stage 5 warm |
|---|---:|---:|---:|---:|
| First UI result ms | 213 | 212 | 120 | 122 |
| Click to advancing playback ms | 186 | 181 | 174 | 178 |
| Intercepted requests per cycle | 3 | 3 | 3 | 3 |
| JS heap used snapshot bytes | 11508260 | 11686980 | 12389272 | 10605524 |
| Advancing local playback | 5/5 | 5/5 | 5/5 | 5/5 |

n=5 insufficient for p95; memory snapshot is not a leak or peak measure. No material speed difference established in single-route test. This is measured browser fixture timing, not the virtual-time table above or a live provider benchmark. All links/time values refer to immutable tested functional commit; documentation-only follow-up does not alter plugin.js.

## Stage 6 — controlled playback benchmarks
Pure policy tests: 4 groups covering no motion/seek/pause, L4/L5 threshold, exact identity/episode/voice/version, six-attempt/45 s budget, alternate de-duplication, cooldown, TTL and no negative penalty. Final browser gate recorded below. New real provider coverage 0 confirmed; no live latency/quality/throughput measurements. Recovery fixtures use silent locally generated WebM. Any post-start injected fatal callback is not actual decoder failure; initial missing media requests use real HTTP fixture failures. Stable interval criterion 3 seconds of plausible advancing native position and at least 3 seconds wall time.

Stage 6 first CI [52049602965](https://github.com/BadxBlood/Flick-plugin/actions/runs/52049602965), job 160937260611, commit 093c700868a0af0f63661bdbd1a699b7ac99cdcc: 32 existing, 39 regression runs / 93 assertions PASS, zero target failures, harness errors or uncaught. L5 local fixture: advancing 3.187515 s, wall 3.187 s, decoded height 180. Same-entry reserve 209 ms to advancing video (3 browser HTTP requests, 2 to missing URL from browser loading, 1 backup); chained two failed streams → valid stream 1195 ms (5 browser media requests). Unknown identity did not auto-play B. These are first candidate results; follow-up hardens mirror ordering, playlist evidence and format handling and adds mirror/403 fixtures; must rerun.

Stage 6 independent authorized source repeat (local shell, 2026-12-27): `python tests/authorized-source.py` PASS. Commons fixed NASA silent public domain sample, pageid 181913874. Metadata 6684 ms HTTP 200; ID lookup 2838 ms HTTP 200; media 4194304 bytes HTTP 206 4107 ms; actual 4096×2160 VP8, 30 frames FFmpeg decode 4619 ms including transfer/probe. Three remote requests, no additional provider credentials, no Lampa playback/film catalog or unique movie coverage claim. One run only, not comparable to fixture speed.


### Final Stage 6 Chromium gate

[Run 52050046276](https://github.com/BadxBlood/Flick-plugin/actions/runs/52050046276), job 160938681825, immutable functional SHA 21b0383f7e28c7c46046331a9ccfb70d38785fdd, pinned Lampa 3.5.5 distribution. All steps success, 32/32 legacy, 41 runs/97 assertions PASS (86 prior +11 Stage 6, 25 UI), no harness/target/uncaught errors. Exact independence trace match. 4 playback policy groups, 4 search policy groups, 6 scheduler cases, 8 domain contracts and 13 offline checks.

| Designated positive recovery fixture | Click to advancing video ms | Browser media HTTP requests | Verified final |
|---|---:|---:|---|
| Startup failure, different provider | 547 | 3 | B video |
| Exact episode + audio (2160p decoys excluded) | 537 | 3 | exact S2E3 Studio |
| Same-entry reserve | 220 | 3 | backup URL |
| HTTP 403 fixture (simulated expired link) | 527 | 3 | B video; one plugin launch per URL |
| Same-provider mirror ahead of C | 715 | 3 | mirror video, no C media |
| Two failed media then third route | 1236 | 5 | C video |

6/6 designated positive recovery fixtures achieved advancing WebM (100% in this small selected set; no inference for real providers). More than one HTTP GET for a rejected URL can occur in Chromium's native loader; counts are HTTP requests, not plugin attempt count. Negative fixture unknown identity: no B auto-play; existing mismatch/close/return scenarios passed. After-start fatal injection: URL switched to B, not a new advancing-frame assertion nor physical decoder failure. L5 local: 3.176105 s media advance, 3.175 s qualifying wall time, decoded height 180; click to first advancing frame 194 ms. All timing individual observations, not p50/p95. No additional movie/series or voices/quality coverage established: 0 new confirmed providers. Independent actual Commons media probe as above. MacBook user acceptance, external players, production provider rights/access and cross-source exact resume UNTESTED.

## Stage 6.1 — real public metadata and archive tests
See COVERAGE.md and research/6.1 JSON for detailed denominators, raw observations, independent script reproduction. Short directory 16 requests, 6 arrays/16; z01 8 HTTP 200 including 2 dict; rc 7 HTTP403 + 1 timeout. Six valid arrays median 3059.5 ms, n=6. 98/104 eligible route occurrences. Directory label Jaccard unrelated KP movies 1.00; TV with/without KP 0.50. TVmaze pilot 12/12 exact IMDb plus S1E1, 24 HTTP successes, 30,042 bytes, median 10,982.5 ms summed per card, 2/2 negative metadata 404. Commons one rights-cleared complete short film, 4MiB HTTP206, 90 actual VP9 frames decoded (186ms independent decode); Lampa L4/L5 untested. LoC full silent feature metadata 403. No p95 with small n, cache uncontrolled, no provider coverage, FPS/bitrate or superiority claim. Stage 6 controlled baseline remains unchanged.

After the pilot, supplemental TVmaze metadata checks verified S1E1 for 25/27 TV corpus cards (remaining 2 UNKNOWN/FAILED: Interns (TV series), Sklifosovsky (TV series)). See episode-results.json and episode-controls.json. No media tested.

## Stage 6.2 — exact identity and scheduler comparison
Independent Wikidata public JSON query: 3 mandatory cards 4294ms; 15-card batch 15/15 exact prior ID claims, HTTP200, 4678ms ACAO *. Metadata only; no p95 or cold/warm inference. Deterministic 20 enumeration tasks identical latency pattern 3s or 5.5s, budget 24s: 2 slots checked 13/20 (15 launched), 3 checked 19/20 (20 launched), 4 checked 20/20 (20 launched, 18s completion); first 3s all. Not real network or CPU/memory benchmark. Production 2/24s unchanged. No L4/L5 comparison for protected feature/series because no permitted streams verified.

Stage 6.2 browser CI 52055578808, job 160956492920, functional SHA 70da53a704d110e6ab696f6e90cb9740b40bf841: 34/34 browser scenarios + 41 runs / 97 baseline checks, zero failures, harness errors or uncaught; includes menu stress. Single source silent fixture n=5 each: cold median first result 211ms, warm 122ms; cold click-to-advancement 185ms, warm 167ms (not external media, not provider speed; no p95 at n=5). RUTUBE Mosfilm official feature oEmbed n=1 HTTP200 5390ms, metadata L1 only, no ACAO, no media fetch or playback. No decoded quality or full media coverage measured.
## Stage 6.3 — сопоставимость и встроенный браузер

Исторические выгрузки Flick 0.3.1, Lampa 3.3.1: 27 из 55 применимых маршрутов проверены на первом завершении поиска (VPN не подтверждён) и 28 из 48 (VPN со слов пользователя). По карточкам с L5: Filmix 5/5 и 3/5; VK 3/5 и 0/5; VeoVeo 0/5 и 1/5 соответственно. Значения не образуют парное сравнение: состав, порядок, условия кэша и политика VPN не подтверждены. Идентичность и язык для этих L5 остались `UNKNOWN`.

Контрольный браузерный сценарий: закреплённые сборки Lampa 3.3.1 `b9dce426b7561ad88a4c675581021f6482dfa7af` и 3.5.5 `19027fa557f4497016f8ce0233bfee3003285b2f`; базовый Flick 0.3.1 и рабочий 0.3.2, по одному запуску на сочетание. На всех четырёх — L5 в локальном плеере, декодировано 320×180 при заявленных 2160p. `ru` и IMDb в тесте заданы метаданными, видео без звука. Тест возврата на двух маршрутах проверяет приостановку, повтор незавершённого маршрута, сохранение списка и фокуса. Рост реального покрытия, задержки реальных источников, фактические дорожки, кодек/битрейт и результат для тех же пяти фильмов после исправлений не измерены.

Для ручной проверки на этой машине: `node scripts/browser-qa.cjs`, затем [открыть стенд](http://127.0.0.1:8763/), выбрать версию Lampa и сборку (`baseline` или `current`), нажать «Открыть тестовую карточку Flick», затем выбрать `Fixture`. Для повторного запуска обновить страницу. Внешняя сеть стенда отключена. Файлы уже находятся в `.local-qa/`: дистрибутивы `lampa-3.3.1/` и `lampa-3.5.5/`, `baseline.js` и немой `test.webm`. Они локальные и не входят в опубликованный плагин. На другой машине можно указать ту же структуру файлов через `FLICK_QA_ASSETS`.
