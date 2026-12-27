# Flick — архитектура Stage 4 и исторический baseline 0.3.0

## Stage 4: UI Stability & Plugin Independence

Baseline `5633b7fcacaddfed8ae1153950eb4e5654da6709`. Stage 4 начат по явному поручению пользователя при сохраняющихся ограничениях Stage 1–3.

### ADR-04: Flick-owned native Select

Контракт проверен по [filter.js](https://github.com/yumata/lampa-source/blob/478af7498abdb7c97f9a9430798216fbf284a9ad/src/interaction/filter.js#L221-L322), [select.js](https://github.com/yumata/lampa-source/blob/478af7498abdb7c97f9a9430798216fbf284a9ad/src/interaction/select.js#L164-L350) и фактическому app.min.js Lampa 3.5.5 SHA 19027fa557f4497016f8ce0233bfee3003285b2f (Filter 54727–54825, Select 8266–8468, Controller 63311–63375, Activity 62247–62290). Select по выбору сначала hide, затем callback; close вызывает onBack. Filter.show самостоятельно открывает родительский Select после выбора вложенного пункта. Controller.toggle(content) выполняет toContent, закрывающий окна. Старое повторное Select.close и отложенные 10ms закрытия конфликтуют с этими контрактами.

- Flick не изменяет глобальные методы Lampa или сторонних компонентов. Только DOM-события sort/filter своего экземпляра Filter перенаправлены в showOwnedMenu. Filter.set/get/chosen/render/destroy сохраняются. Native Select получает снимок rows; новый сетевой ответ не трогает открытый DOM.
- menuFrame — уникальный token открытия. Второе открытие игнорируется, пока Select открыт; onSelect/onBack проверяют владельца и active. OnSelect не вызывает close; вложенный выбор закрывает текущий экран естественным hide, back возвращает родительский список; после выбора не требуется автоматическое повторное открытие.
- refreshContent только при активной активности, controller content, без открытых Select/Player. restoreContent только при собственном возврате; сохранён last/Hover focus, проверяется принадлежность DOM. Заголовок источника сохраняется при входе и асинхронном обновлении, даже без rows; пустой снимок меню не содержит выбираемого пункта.
- selectSource не повторяет текущую pending/manual операцию или уже готовый выбранный список. begin закрывает search, activeScope и playback; manualIntent предотвращает перезапись ручного выбора поздним стартом discovery. Одно discovery на host. Повторная явно запрошенная попытка после empty не блокируется.
- resolutionRequest и playToken ограничивают callback активной попыткой, локальный индикатор в существующем списке не блокирует controller. Отмена on back/pause/stop/destroy. Fatal defer timer принадлежит поколению и отменяется; metadata timer освобождается. Destroy вызывает filter.destroy дополнительно к files/scroll и снимает собственные Player listeners. Физический HTTP abort, сторонний native Select retained-last-frame и GC/heap leak по этим проверкам не доказаны.
- Сторонние launch, изменение методов Online MOD и MOD_CHOICES удалены. Файл legacy-external-ui.jsfrag теперь содержит только прежний Flick-owned HTTP opt-in/отмену и offers, не внешние расширения. Существующий HTTP opt-in не расширен; реальные API и разрешения всё ещё UNTESTED. Общие legacy online_* ключи и timeline остаются F11; не утверждаем изоляцию истории других плагинов.

Stage 3 ниже — историческое описание; Stage 4 не меняет правила автоматического поиска, качества, identity и классификации ошибок. Gate сравнивает историческую сигнатуру по ID, меняя лишь F5 external-target, и требует все новые UI assertions PASS.


## Stage 3: controlled refactoring (27.12.2026)

Начальный commit `fd435cda4013467b19379e5eacd8dc253cf1a962`, версия 0.3.0. Stage 1/2 остаются BLOCKED в части реального источника и физического TV; этап начат по явному поручению пользователя и ограничен структурой, моделями и диагностикой, не релиз.

### ADR-03: минимальная структура и сборка

Доказан браузерный стенд на модельном Lampac и независимый decode разрешенного видео вне Flick. Нет доказанной потребности в backend, CDN-прокси, новом runtime framework или искусственных адаптерах. Сохраняем один JS, одну IIFE, существующий Lampa API и Lampac. Выбираем ordered source fragments + чистые доменные функции + byte concatenation. FlickComponent остается общей lexical closure; это промежуточный физический перенос, не утверждение, что вся UI/поисковая логика уже независимо заменяема. Выделение функций по контрактам выполняется постепенно после тестирования, отдельно от поисковой политики.

`src/manifest.json` — явный упорядоченный список. `src/parts/*.jsfrag` — авторитетные исходники, фрагменты могут открывать/закрывать общую scope и не являются standalone scripts. `plugin.js` — единственный устанавливаемый, коммитящийся build output. Не редактировать generated output напрямую.

| Зона | Фактическое расположение и ответственность |
|---|---|
| Bootstrap | bootstrap-open, bootstrap-registration; IIFE, legacy Array polyfills, одноразовая регистрация |
| Platform | activity-state, platform-lifecycle, ui-initialize; Activity, Controller, Filter, Player listener ownership |
| Domain | domain-contracts; 9 независимых record factories, result status, adapter binding, legacy projections |
| Adapters | config, adapter-catalog, adapter-rch-and-parse, search-discovery-and-ui, playback-resolution; Lampac, нормализация и разбор |
| Transport | transport; Scope, request, timer, отмена callbacks; реальный abort не гарантирован |
| Search | search-discovery-and-ui, search-execution; очередь/first result/commit, без изменения политики |
| Playback | playback-resolution, playback-player; URL, playToken, fallback, playlist |
| Storage | storage-and-request-params, ui-similar-and-storage, ui-render-and-platform, settings; прежние ключи, настройки и история |
| UI | ui-format, ui-initialize, ui-similar-and-storage, ui-render-and-platform, ui-templates-and-css, ui-language; нативные события, фильтр, фокус |
| Legacy shortcut | legacy-external-ui; сохраненный F5, не целевой адаптер и не самостоятельный поиск |

22 ordered fragments (21 исходная lexical граница плюс domain fragment) — результат фактических разрывов, не 22 runtime modules. Search/playback/storage еще используют shared activity state. Это ограничение намеренно сохранено, чтобы не менять semantics до отдельной миграции.

### Модели: исполняемые record factories

Определены в domain-contracts.jsfrag как внутренний FlickModels, ES5, без глобального экспорта, без Lampa/DOM/сети. Проверены tests/contracts.cjs. ID opaque, непустая строка, вызывающий код обязан сохранить namespace; неизвестное значение null. Наличие модели не доказывает доступность источника.

| Модель | Поля и ответственность |
|---|---|
| ContentIdentity | namespace, id, kind movie/series, imdbId?, kinopoiskId?, title?, year?; ID разных каталогов/типов не равны, title/year не доказательство точности |
| Provider | id, name; логический provider/catalog label, не доказательство правообладания |
| Server | id, baseUrl; хост, не разрешение на контент |
| Route | id, providerId, serverId, endpoint, rch, manual; зеркала имеют свои id/serverId |
| SearchResult | routeId, status, items, evidence; явный исход операции |
| Episode | id, contentId, season (>=0, specials), number (>=1) |
| AudioTrack | id, providerId, name, language?; ID scoped to provider, название озвучки не глобальный ID |
| StreamCandidate | id, routeId, contentId, episodeId?, audioTrackId?, url?, claimedHeight?, measuredHeight?, codec?, expiresAt?; неподтвержденное качество не становится измеренным, unresolved URL может отсутствовать |
| PlaybackSession | id, activityId, candidateId, generation; владелец, токен, выбранный поток; модель пока не заменяет playToken |

Фактическая миграция Stage 3: Provider, Server и Route используются при добавлении каталога; legacyProvider/legacyRoute возвращают ровно исходные поля текущим consumers (legacy route.id = providerId, server = baseUrl). Не заменяем мутабельную route/socket/connection ссылку или dedup map. Canonical route.id=endpoint для текущего каталога, не глобальный ID media. Остальные модели реализованы и протестированы как domain contracts, но **не подключены к legacy search/playback data flow**. Это намеренный барьер, чтобы не смешать перенос с коррекцией F2/F3/F4/F6/F10/F11.

### Контракты адаптера

bindAdapter(id, operations, resultContract) возвращает ссылки на реальные функции и явные boolean capabilities. Неподдерживаемая операция отсутствует, флаг false, не empty mock. Целевой normalized контракт: scope + identity / route / result (по стадии), SearchResult или для resolution/validation соответствующий StreamCandidate и SearchResult; scope.cancelled приводит к cancelled, error taxonomy сохраняется. Объединенная операция может вернуть варианты сразу; повторный enumeration не обязателен. Реальный Lampac в данном этапе имеет resultContract: legacy-v0.3, без ложной нормализации.

| Операция | Legacy binding сейчас | Capability | Граница |
|---|---|---|---|
| discovery | discover(server) + внутренний directory(server) | true | существующие events/ID/poll; обнаруженный маршрут не значит, что видео существует |
| enumeration | readRoute(job,url,depth) | true | inert HTML, navigation, рекурсия; часть ответов уже содержит play URL |
| resolution | resolveFile(file) | true | direct play возвращает file, call разрешает URL; новых запросов нет |
| validation | отсутствует | false | label сортировка и URL allowlist не доказывают resolution, codec, право, playable |

hosts.forEach(adapter.discovery), adapter.enumeration(...), adapter.resolution(...) вызывают тот же код, с прежними аргументами. Условия/таймеры, число запросов, recovery, сортировка, HTML parsing сохранены. Для будущих источников требуется реальный разрешенный API и доказательство возможности, а не запись названия в реестр.

### Статусы результатов

Исполняемый конструктор SearchResult допускает строго: pending, available, not_found, timeout, network_error, access_denied, restricted, invalid_response, parse_error, identity_mismatch, unsupported, cancelled, playback_error. available требует непустого items; во всех остальных статусах items пустой, но status различает причины. not_found требует evidence=explicit_absence; вызывающий адаптер обязан доказать семантику ответа, флаг сам по себе не доказательство. access/restricted никогда не обходятся; invalid_response (структура протокола), parse_error (разбор), identity_mismatch (достоверно другая запись) отдельны. Неизвестный результат не исчезает как not_found; cancelled не изменяет state.

Реальные legacy request/readRoute все еще теряют причину и присваивают empty (F3). Stage 3 не исправляет это и не выдает новый конструктор за внедренную классификацию в UI. Условие следующей миграции — тесты, где ошибка и отсутствие различаются на подтвержденном контракте источника.

### Жизненные циклы и ownership

| Lifecycle | Активная реализация | Инвариант / граница |
|---|---|---|
| Lampa activity | owner, destroyed, active() | только текущая component activity; destroy закрывает scopes/listeners, физический focus еще не доказан |
| Discovery | discovery Scope, pending, serverIds | одна card activity; callback закрытой discovery не должен менять результат; underlying network может продолжаться (F8) |
| Search | search object identity, run.jobs scopes, stopSearch/accept | только matching run, guard destroyed; сохранили два jobs/first result, F2 |
| Manual selection | begin(wanted,only,direct) закрывает прежний search/activeScope/playback, увеличивает playToken | новая search session, отдельная независимая state machine пока не введена |
| Enumeration | job.scope, visited | belongs to run, direct navigation использует тот же readRoute; scope closed guard |
| Playback/resolution | playback Scope, playToken, active(), destroyed, entry.flickOwner | только matching token и active; URL validation не decoded playback |
| Recovery | recovering, badMedia, wanted season/episode/voice, work identity | error callback проверяет active/current/playdata; close cancels recovery; точность resume и реальные decoder failures UNTESTED |

PlaybackSession предложен для последующего постепенного переноса с сохранением generation guard. Scope не обещает физическую HTTP отмену; нельзя утверждать, что все операции уже независимы или что все stale callbacks исключены на физических TV.

### Воспроизводимая сборка и проверки

```sh
node scripts/build.cjs
node scripts/build.cjs --check
npm install --no-save --package-lock=false acorn@8.15.0
REQUIRE_PINNED_ACORN=1 node scripts/check-es5.cjs
node tests/contracts.cjs
node tests/feasibility.cjs
```

Сборка использует Node fs/path/crypto, без npm deps, timestamp, minification, remote code, eval, new Function или внешней сети. ES5 grammar — отдельный Acorn 8.15.0 в CI; локальный offline diagnostic допускает bundled parser Node (версия логируется, не равна pinned CI). Browser/runtime tests требуют только dev/test dependencies из закрепленных версий CI. tests/runtime-capabilities.cjs проверяет required APIs на реальной pinned Lampa 3.5.5 и Chromium, отдельно conditional APIs и canPlayType hints. tests/tv-probe.html сохраняется для физических устройств. Не добавлено новых полифиллов и не меняли существующие Array.find/findIndex; F7 остается неподтвержденным на старом hardware. ES5 грамматика не гарантирует Promise, URL, template.content, WebSocket, Object.assign, Lampa, jQuery, Navigator, кодеки. Runtime probe не выполняется при обычной загрузке plugin и не меняет поведение.

CI scripts/compare-baseline.cjs сверяет точные identities/outcomes 61 assertions с наблюденной Stage 2 signature на финальном run 52026280365: 50 PASS / 11 TARGET_FAIL, отсутствие errors. Новые failures, отсутствующий сценарий, duplicate, изменившийся known outcome — ошибка controlled refactor. Historical 32 suite сохраняется только пока политика не меняется. При будущей функциональной работе заменить устаревшие B assertions и frozen baseline gate документированными target acceptance tests, не ослаблять их для зеленого CI.

### Установочный артефакт и откат

Рабочая ветка, один plugin.js; не публиковать в main до отдельной приёмки. Не меняем 0.3.0, нет заявления о продуктовой новой версии. Для воспроизведения исходного бандла: checkout commit 22d1aa468a08fd01520b4453b5ae8b7574a56420 в отдельную ветку/worktree, build --check; исходный blob 8e96c4b8351f453c8ceb5bdad4d0d9417a2ce74d. Не перезаписывать main и не делать force-push.

---

## Исторический аудит (Stage 1, сохраняется для сравнения)


Аудит 27.12.2026. Исходная рабочая ветка `work/flick-engineering-baseline`, SHA `ed281e14b45c591df0345ac312ca5e03bacb452d`; код соответствует `main` `f9278746dad60c7e14afb823c779da67bc88061a`. Это описание фактической реализации и ограничений, не план рефакторинга. Обозначения: VERIFIED — эксперимент; DOCUMENTED — документ или статически проверенный исходник (не запуск); ASSUMED — гипотеза/оценка; FAILED — конкретная проверка не удалась; UNTESTED — не проверено. Подробнее в STATUS.md и BENCHMARKS.md.

## Термины

- Сервер: сетевой хост, предоставляющий интерфейс, например Lampac. Сервер не равен каталогу фильмов и не доказывает права на контент.
- Поставщик контента: владелец/лицензиат или сервис, предлагающий разрешённый контент. Название в чужом каталоге само по себе этого не доказывает.
- Балансер: серверная или клиентская логическая интеграция с каталогом/поставщиком. Это не обязательно независимый поставщик.
- Маршрут: конкретная операция/адрес у одного сервера, через который клиент обращается к балансеру.
- Зеркало: альтернативный маршрут к тому же логическому источнику; не гарантирует независимые upstream, одинаковые данные или права.
- Видеопоток: фактический ресурс для декодирования (URL/манифест, параметры, кодеки, срок действия, ограничения). Не равен результату поиска.
- Сторонний плагин: отдельный установленный компонент Lampa со своим жизненным циклом и состоянием, а не адаптер Flick.

## Фактический поток данных (DOCUMENTED)

```text
Lampa full event / Manifest → FlickComponent
  → card / ID enrichment → Lampac server discovery
  → catalog groups (normalized label + distinct route URL)
  → automatic queue (excluding manual-only routes, two concurrent jobs)
  → inert HTML / JSON interpretation → first accepted result
  → UI filters (season / voice) → resolve selected item
  → Lampa.Player.play / playlist → PlayerVideo events
  → same-entry reserve or another route; state via Lampa.Storage / Timeline
```

Одновременно существуют три разные категории интеграции: собственный Lampac-клиент, каталог ручных Lampac-маршрутов и прямой переход в установленный сторонний плагин. Последняя категория **не** является собственной функциональностью Flick; по AGENTS.md это расхождение, а не целевая архитектура. Адаптеры независимых API отсутствуют. Runtime зависит от Lampa, jQuery, Navigator, DOM, URL, Promise, WebSocket; имеются только полифиллы Array.find/findIndex в Flick.

Ссылки на код Flick фиксированы относительно исходного коммита: [plugin.js](https://github.com/BadxBlood/Flick-plugin/blob/f9278746dad60c7e14afb823c779da67bc88061a/plugin.js), [README](https://github.com/BadxBlood/Flick-plugin/blob/f9278746dad60c7e14afb823c779da67bc88061a/README.md), [tests](https://github.com/BadxBlood/Flick-plugin/blob/f9278746dad60c7e14afb823c779da67bc88061a/tests/lampa.cjs). Ключевые диапазоны: 120–144 (каталог), 164–258 (scope/transport), 260–311 (парсер/качество), 365–463 (переходы), 464–566 (статусы/discovery), 573–793 (поиск), 827–869 (резерв и resolve), 919–974 (фильтр), 976–1140 (воспроизведение), 1193–1210 и 1364–1380 (состояние), 1551–1596 (lifecycle).

## Lampa: проверенные контракты исходников

Развернутый код: [yumata/lampa-source @478af7498abdb7c97f9a9430798216fbf284a9ad](https://github.com/yumata/lampa-source/tree/478af7498abdb7c97f9a9430798216fbf284a9ad).
Развернутый пакет: [yumata/lampa @19027fa557f4497016f8ce0233bfee3003285b2f](https://github.com/yumata/lampa/tree/19027fa557f4497016f8ce0233bfee3003285b2f), версия 3.5.5 ([assembly.json](https://github.com/yumata/lampa/blob/19027fa557f4497016f8ce0233bfee3003285b2f/assembly.json)). На момент аудита это одновременно main и версия стенда. Сборка `app.min.js` также просмотрена (экспорты Lampa около 73742–73820); не утверждается побайтовая воспроизводимость сборки из source. Все контракты ниже DOCUMENTED, выполнение в браузере UNTESTED.

| Контракт | Подтверждение и смысл |
|---|---|
| Activity | [activity.js:230–333](https://github.com/yumata/lampa-source/blob/478af7498abdb7c97f9a9430798216fbf284a9ad/src/interaction/activity/activity.js#L230-L333), [399–490](https://github.com/yumata/lampa-source/blob/478af7498abdb7c97f9a9430798216fbf284a9ad/src/interaction/activity/activity.js#L399-L490), [594–641](https://github.com/yumata/lampa-source/blob/478af7498abdb7c97f9a9430798216fbf284a9ad/src/interaction/activity/activity.js#L594-L641): push создает и запускает, active возвращает верхнюю activity; backward возобновляет предыдущую и отложенно уничтожает текущую (200 мс); replace уничтожает и пересоздает; pause/stop при лимитах. |
| Controller | [controller.js:71–90, 243–265](https://github.com/yumata/lampa-source/blob/478af7498abdb7c97f9a9430798216fbf284a9ad/src/core/controller.js#L243-L265), [353–457](https://github.com/yumata/lampa-source/blob/478af7498abdb7c97f9a9430798216fbf284a9ad/src/core/controller.js#L353-L457): add регистрирует управление; toggle учитывает открытые окна; enable только перетоггливает уже активный контроллер; collectionSet/Focus управляют коллекцией и фокусом. |
| Filter | [filter.js:221–322](https://github.com/yumata/lampa-source/blob/478af7498abdb7c97f9a9430798216fbf284a9ad/src/interaction/filter.js#L221-L322): set/get, chosen, show, onSelect(type,a,b), вложенный Select, destroy очищает собственный scroll. set не обновляет уже открытый Select автоматически. |
| Select | [select.js:164–230](https://github.com/yumata/lampa-source/blob/478af7498abdb7c97f9a9430798216fbf284a9ad/src/interaction/select.js#L164-L230), [279–350](https://github.com/yumata/lampa-source/blob/478af7498abdb7c97f9a9430798216fbf284a9ad/src/interaction/select.js#L279-L350): show(object), стек, close вызывает onBack синхронно и может восстановить родителя, closeAll без onBack; не равнозначны hide. |
| Player | [player.js:130–203](https://github.com/yumata/lampa-source/blob/478af7498abdb7c97f9a9430798216fbf284a9ad/src/interaction/player.js#L130-L203), [350–370](https://github.com/yumata/lampa-source/blob/478af7498abdb7c97f9a9430798216fbf284a9ad/src/interaction/player.js#L350-L370), [825–921](https://github.com/yumata/lampa-source/blob/478af7498abdb7c97f9a9430798216fbf284a9ad/src/interaction/player.js#L825-L921), [963–1114](https://github.com/yumata/lampa-source/blob/478af7498abdb7c97f9a9430798216fbf284a9ad/src/interaction/player.js#L963-L1114): play(data), playlist(array), opened, close, playdata; fatal → work.error(work,retry), retry перезагружает Video и сбрасывает continued; выбор качества использует storage и quality map. |
| PlayerVideo | [video.js:157–248](https://github.com/yumata/lampa-source/blob/478af7498abdb7c97f9a9430798216fbf284a9ad/src/interaction/player/video.js#L157-L248), [601–672](https://github.com/yumata/lampa-source/blob/478af7498abdb7c97f9a9430798216fbf284a9ad/src/interaction/player/video.js#L601-L672), [988–1035](https://github.com/yumata/lampa-source/blob/478af7498abdb7c97f9a9430798216fbf284a9ad/src/interaction/player/video.js#L988-L1035): listener error/fatal, canplay, timeupdate; url, destroy(savemeta,keepPip), доступ к video. canplay ≠ timeupdate/декодированный просмотр. |
| Reguest | [reguest.js:205–250](https://github.com/yumata/lampa-source/blob/478af7498abdb7c97f9a9430798216fbf284a9ad/src/utils/reguest.js#L205-L250), [328–367](https://github.com/yumata/lampa-source/blob/478af7498abdb7c97f9a9430798216fbf284a9ad/src/utils/reguest.js#L328-L367), [619–683](https://github.com/yumata/lampa-source/blob/478af7498abdb7c97f9a9430798216fbf284a9ad/src/utils/reguest.js#L619-L683): конструктор, timeout, native(url,success,error,post,params), clear только очищает список callbacks — физический abort не обещан. Native может выбирать Android или обычный запрос; CORS зависит от платформы. |
| Storage | [storage.js:144–260](https://github.com/yumata/lampa-source/blob/478af7498abdb7c97f9a9430798216fbf284a9ad/src/core/storage/storage.js#L144-L260), [286–348](https://github.com/yumata/lampa-source/blob/478af7498abdb7c97f9a9430798216fbf284a9ad/src/core/storage/storage.js#L286-L348): get/set, field, cache(name,max,empty), sync, local storage и резерв; cache max — размер набора, не TTL. |
| Listener | [subscribe.js:4–77](https://github.com/yumata/lampa-source/blob/478af7498abdb7c97f9a9430798216fbf284a9ad/src/utils/subscribe.js#L4-L77): follow/add, remove по ссылке на callback, send со снимком списка подписчиков. |
| Component | [component.js:58–96](https://github.com/yumata/lampa-source/blob/478af7498abdb7c97f9a9430798216fbf284a9ad/src/core/component.js#L58-L96): create из зарегистрированного конструктора, add заменяет запись имени, get возвращает конструктор; исключение может перейти в nocomponent. |
| Manifest | [manifest.js:24–36](https://github.com/yumata/lampa-source/blob/478af7498abdb7c97f9a9430798216fbf284a9ad/src/core/manifest.js#L24-L36): plugins getter дает массив, setter добавляет объект с type. Не является API доступа к видеокаталогу стороннего плагина. |

Timeline: [timeline.js:51–155](https://github.com/yumata/lampa-source/blob/478af7498abdb7c97f9a9430798216fbf284a9ad/src/interaction/player/timeline.js#L51-L155) — старт/предложение продолжения/запись/сброс. Flick передает timeline, но hash зависит от названия и номера серии, а не полного ID; точное восстановление при смене разных потоков не доказано. Внешние плееры: [player.js:578–810](https://github.com/yumata/lampa-source/blob/478af7498abdb7c97f9a9430798216fbf284a9ad/src/interaction/player.js#L578-L810) — platform-specific launch и событие external; общий контракт обратного получения позиции/фатальной ошибки для всех внешних плееров отсутствует. Поэтому не обещать универсальное автоматическое восстановление.

## Три допустимых архитектурных варианта (оценка, не решение)

| Критерий | A: Lampac-клиент | B: клиент с типами адаптеров | C: B + необязательный шлюз разрешенных метаданных |
|---|---|---|---|
| Обязательные инфраструктурные затраты | ASSUMED $0 при разрешенном работающем внешнем сервере | ASSUMED $0 при разрешенных API без обязательного платного сервиса | ASSUMED $0 при бесплатных квотах и отсутствии платного апгрейда |
| Охват | DOCUMENTED только совместимый протокол | ASSUMED выше при наличии дополнительных разрешенных API | ASSUMED добавит лишь разрешенные серверные вызовы, не права/видео |
| Зависимость от третьих сторон | Высокая, общий сервер | Отдельные провайдеры/браузер | Дополнительно шлюз и его регион/квоты |
| Сложность сопровождения | ASSUMED низкая/средняя | ASSUMED средняя/высокая | ASSUMED высокая (auth, лимиты, мониторинг) |
| Старые TV | UNTESTED | UNTESTED; адаптеры требуют capability checks | UNTESTED; шлюз не исправляет кодеки и player SDK |
| Безопасность | Нет гарантий доверия внешнему хосту | Минимизация данных, отдельные границы источника | allowlist фиксированных операций, auth/rate limits, закрытый отказ, секреты на сервере; без универсального прокси |
| Потолок | Доступность Lampac | Доступность независимых разрешенных поставщиков | То же, плюс допустимый серверный transport |

**Предварительный вывод:** B лучше соответствует независимости интерфейса и возможного расширения, но выгода не измерена; A остается поддерживаемой интеграцией. C — гипотеза только при документированном разрешенном API и доказанной необходимости (CORS/auth), не обязательная архитектура. Не добавлять C ради обхода блокировок/прав/антибота. Нужны end-to-end измерения на реальном разрешенном источнике и устройствах; решение архитектуры не утверждено.

Официальные источники на 27.12.2026: [Lampac API](https://github.com/lampame/LampaC/blob/main/Lampac/docs/api/overview.mdx), [установка](https://github.com/lampame/LampaC/blob/main/Lampac/docs/installation.mdx) — сервер требует постоянно доступного хоста и обслуживания, лицензия ПО не дает права на видео. [RUTUBE embed](https://rutube.ru/info/embed/) — официальная интеграция плеера по ID, не гарантирует универсальный каталог/прямой поток. [TMDB FAQ](https://developer.themoviedb.org/docs/faq), [поиск](https://developer.themoviedb.org/docs/finding-data), [сезоны](https://developer.themoviedb.org/reference/tv-season-details), [лимиты](https://developer.themoviedb.org/docs/rate-limiting) — метаданные, ключ, атрибуция, бесплатное некоммерческое использование и отсутствие SLA, ориентир около 40 запросов/с, 429 обязателен к учету. [Wikimedia Commons API](https://commons.wikimedia.org/wiki/Commons:API) и [условия повторного использования](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia/en) — возможный источник открытых лицензий с проверкой каждой записи, не каталог коммерческих фильмов.

Cloudflare Workers Free: [лимиты](https://developers.cloudflare.com/workers/platform/limits/) — 100 000 вызовов/сутки, 10 мс CPU на вызов, 128 МБ памяти, 50 внешних subrequest, 6 одновременных исходящих соединений. 50 пользователей × 20 открытий карточки/сутки × 10 шлюзовых вызовов = 10 000 вызовов/сутки (ASSUMED, не нагрузочный тест), но upstream/квоты/регион/429/CPU могут ограничить раньше. Использовать только metadata, без передачи видео; [условия видео](https://developers.cloudflare.com/fundamentals/reference/policies-compliances/delivering-videos-with-cloudflare/) и [условия платформы](https://www.cloudflare.com/service-specific-terms-developer-platform/). Сетевой доступ реальной инсталляции/регионов не проверен. Не включать платный тариф. GitHub Pages — статический CDN, не бекенд; [ограничения](https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features). [jsDelivr](https://www.jsdelivr.com/?docs=gh) поддерживает привязку к SHA для воспроизводимого релиза, не гарантирует доступность в целевом регионе.

## Stage 5 — progressive Lampac search (automated browser gate PASS; feature scope partial)

The search session owns a bounded queue (2 simultaneous enumerations, 60 known routes, depth 4 plus root, 5.5 s per HTTP request, 24 s session budget). These inherited ceilings are conservative, not newly tuned from live-provider data. No automatic retry of a route inside a session; RCH handshake retains its existing single retry. The catalog deduplicates endpoint URLs; the route reader detects repeated URLs and bounds depth. A completed enumeration leaves the running queue immediately. Discovery remains isolated and its pending/error/truncation flags affect completeness.

SearchPolicy is a pure ES5 fragment. Explicit contradictory namespace IDs, media type, year or explicit content title reject a listing; matching IDs outrank title+year, which outranks unverified metadata. Unverified is not proof of identity. Normalized exact audio name and exact season/episode (including season 0) are mandatory where requested. For default series recommendation compare the earliest known season/episode, not an unrelated 2160p episode. Candidate quality is the maximum claim attached to that particular item, not the provider's listing. Rank lexicographically by identity, episode, verification (currently none), claimed height, last known canplay server, stable key. No decoder validation or measured codec/bitrate/HDR and no claim of automatic device-level compatibility. No arbitrary weighted score or fuzzy alias merging. Exact duplicate provider/media/audio/episode/quality mappings are counted once; independent routes remain visible for diagnostics. A newer result cannot start playback or supersede an explicit source/episode choice. Deferred recommendation during owned menus avoids closing the menu; an explicit choice cancels it.

Advertised same-origin Lampac /lite/<name> directory routes may enter the queue of the already configured server. Hardcoded, unadvertised seed routes remain manual. This is eligibility to attempt, not evidence of availability or authorization for specific content. Existing transport restrictions remain; no new servers, remote JS, proxies or third-party launches. HTTP 401/403 is access_denied; 408/504 or deadline timeout; other transport failures network_error; empty/unknown response invalid_response, malformed data parse_error, explicit contradiction identity_mismatch, restriction restricted. Explicit absence requires a documented provider signal: no such generic signal proven, so blank/404 is never not_found. Search summary is exposed as a bounded aggregate on the source control (data-flick-search/title); complete is conservative, relative to discovered applicable routes, with no pending/failed discovery, truncation or unresolved result status. Declared quality is marked ~ and data-quality-evidence=declared. Raw candidates and temporary URLs are session-local; no new persistent cache. Distinct TTL policies, codec/HDR/device validation, richer identity evidence, all-season/voice enumeration and route-specific dated playback history are unfinished. The displayed source remains a single-provider native Lampa view, with other sources available in the source menu.

## Stage 6 — bounded playback and local route health (candidate)

Pinned Lampa source SHA 478af7498abdb7c97f9a9430798216fbf284a9ad, player.js lines 115–153 (timeupdate/fatal/retry), 181–190 (quality switch), 350–367 (close only on user/player backward), and timeline.js 51–155 (resume). PlayerVideo.video() returns the active native video. No new player API or provider-specific hooks. Playback sample uses native currentTime and Lampa timeupdate; checks active owner, same route, same video, same selected media, playing/not seeking/readyState>=2, and plausible forward delta in <=2 seconds. L4 >=0.1 s accumulated progress, L5 >=3 s progressing AND >=3 s elapsed across qualifying samples. A discontinuity resets the stability interval; L4/L5 are highest observed evidence for that attempt, not continuous uptime guarantees. L0 discovery, L1 identity evidence and L2 resolved URL are independent fields; L3 is only a declared-container capability hint (canPlayType), never full codec/DRM validation. External unobservable playback UNKNOWN, not marked watched on handoff. No confirmation on canplay alone.

Recovery uses same-attempt alternate URL then alternative quality, same provider mirrors prioritized before other routes. Up to six attempts including initial launch and 45 s from first failure; same route/URL not retried automatically in a chain. Exact cross-route automatic selection requires positive content identity, known exact audio and exact season/episode, and consistency of version when supplied; unknown identity/voice remains manual. Automatic alternate URL/route clears the timeline attachment because exact time-axis equality is unproven; ordinary manual launch keeps native timeline behavior. No synthetic seek. Native user close cancels pending recovery and invalidates late work. Existing format sniffing only checks common direct container extensions; unrecognized HLS/DASH/external capabilities remain unknown. Runtime evidence and route observations are not source rights/access evidence.

Local health key is hash of provider/server/route (no raw media URLs, card titles or IDs stored), max 100 routes, 12 observations each, 7-day TTL. Technical network/timeout/stream/resolution/unsupported events trigger 60 s cooldown, not permanent exclusion. Started/stable clear cooldown; successful tie preference expires after 10 minutes. No absence/cancel penalty. Legacy active-server key retained for UI/history compatibility but not used as permanent playback ranking evidence. Provider expansion remains gated on a documented permitted integration with relevant exact ID mapping; Commons public-domain audit did not establish a film/series mapping; do not insert an unsupported source into menu.

Stage 6 follow-up: known same-provider mirrors must finish before launching a different provider during recovery (subject to known discovery). Common container hint must be positive for automatic reserve/route switch; unknown container remains available for manual play, not a confirmed incompatibility. Manual quality selections remove explicitly unsupported container links; Lampa native playlist callback no longer marks playback before time advances. Recovery close also invalidates pending playlist resolution. Health snapshot is deep-copied per search; no permanent legacy source priority. Route hash excludes query strings. Raw alternate quality links retained only until monitor captures bounded attempt alternatives.

## Stage 6.2 metadata ownership and diagnostics
FlickMetadata validates exact IDs, distinct movie/series namespace and anchored responses; in-memory positive 64-entry TTL cache. Discovery and directory signatures immutable per generation, polls use original query; enumeration retries only changed parameters within active run. Lampa callback bounded to 4500ms and checked for closed/destroyed scope, optional Wikidata API only on explicit setting. No extra video infrastructure. FlickDiagnostics is optional local memory report with strict allowlist, no raw strings from responses, no telemetry; 8 reports, 240 events/report, 64 route summaries. Native download/clipboard guarded. See research/6.2 for data boundaries, behavior and limitations.

## Stage 6.3: язык, разрешение и возобновление очереди

В 0.3.3 валидатор медиа отличает непрозрачный Lampac `/proxy/…` от API: допускается только ответ для уже разрешённого HTTP-сервера того же origin, с непрозрачным ключом и допустимым расширением. Flick не формирует этот адрес из URL потока. При отсутствии явных аудиополей принимаются только целые однозначные названия языка в `voice_name` или `translate`; студии, свободный текст, конфликт и субтитры не заменяют подтверждение языка.

В 0.3.4 на распознаваемой метке перевода с квадратными скобками допускается также явный языковой код в первом теге. Студия, вид перевода и `Лицензия` / `Звук с TS` хранятся отдельно, исходная подпись сохраняется. Экспорт `resolution_detail` может содержать до восьми уникальных кодов из закрытого списка для каждого из `primaryMedia` и `qualityMedia`; адреса, названия ключей качества, заголовки и параметры не записываются.

- Язык дорожки берётся из явных `audio_language` / `audio_lang`: `ru`, `uk`, `ka`, `en`, `original` либо `UNKNOWN`. Язык интерфейса задаёт начальное предпочтение; настройка Flick отделяет его от языка интерфейса. Название студии, `language` без контекста, заголовок и субтитры не доказывают язык дорожки. Явно выбранная дорожка с известным языком ограничивает выбор; неизвестные варианты видны при обычном ручном выборе. Автоматический межмаршрутный резерв требует совпадения известного языка, озвучки, идентичности, версии и номера эпизода; явное расхождение языка в ответе резолвера запрещает запуск.
- Резолвер различает форму ответа, запрет, отсутствующее/недопустимое медиа и ранее отказавший URL. При отсутствии основного URL допускает допустимый URL из существующей карты `quality`; непустой заблокированный основной URL и явное ограничение не подменяются. Транспорт сохраняет код HTTP, когда Lampa передаёт его в ошибке. Проверки URL и ограничения доступа сохраняют прежние границы.
- Идентичность учитывает отдельно IMDb, КП и TMDB, явные тип/год и тип медиа (указанные трейлеры и фрагменты исключаются). Название+год — косвенное свидетельство, не проверка фактического содержимого. L4/L5 проверяют продвижение и устойчивость; `claimedHeight` — декларация, `width` и `height` — размеры декодированного видео. Из L5 не следует подтверждение языка или фильма.
- При запуске воспроизведения текущий обычный поиск приостанавливается, отменённые незавершённые попытки допускаются повторно. При закрытии своего плеера сохраняется карточка, выбор и предыдущие результаты; активная очередь получает до 24 секунд при сроке хранения 2 минуты. Поздние результаты обновляют сводку и меню источников без смены списка, фокуса и автозапуска. Новое намерение или уничтожение карточки отменяет отложенный поиск. Внутреннее переключение при восстановлении не возобновляет очередь.
- Локальная диагностика схемы 2 выключена по умолчанию: не более 8 карточек и 240 событий на карточку, относительные метки и ограниченные поля. Отдельно записываются перечисление, транспорт, разрешение, подготовка и продвижение, размеры и метка VPN, выбранная человеком. Успешный HTTP-код, фактический codec/bitrate и аудиотреки не подставляются, если API их не предоставляет.
- Lampa 3.5.5 сообщает `Player.close` с данными, а 3.3.1 — только `Player.destroy`, в том числе при переключении серии. Совместимый обработчик последнего проверяет, не был ли запущен следующий элемент, после возврата управления Lampa.
