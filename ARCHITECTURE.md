# Flick — архитектура на исходной точке 0.3.0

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
