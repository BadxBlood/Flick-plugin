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
