# Flick — текущий статус аудита

## Stage 6.3 — точность вариантов и диагностика

Follow-up 0.3.4: в экспорте 0.3.3 у CDNVideoHub, HDVB и Lampac Rutube ещё четыре `disallowed_media` на одном сервере. Новая сборка различает причину отказа отдельно для `url` и карты `quality` (например, внешний HTTP, другой путь того же сервера или форма значения). Политика допуска адресов прежняя. Flick учитывает явный языковой код из меток вида `Дубляж [Rus, …]`; тип перевода, студия и источник звука учитываются отдельно от языка. Это метаданные провайдера, не проверка дорожки. Воспроизведение проблемных вариантов пока не подтверждено; HDRezka и Vibix не менялись.

Follow-up 0.3.3: экспорт 0.3.2 на Lampa 3.3.1 показал семь `disallowed_media` у CDNVideoHub, HDVB и Lampac Rutube после ответа с полями `url` и `quality`. В [публичном коде Lampac](https://github.com/lampac-nextgen/lampac/blob/b57c2df058fbcc5bc6b2284077a32b19f4ea2d2c/Shared/Controllers/BaseController.cs#L580-L597) медиамаршрут может иметь форму `/proxy/<непрозрачный ключ>`. Синтетический ответ этого формата воспроизвёл ошибку в 0.3.2. Поддержка добавлена только для медиассылок того же разрешённого HTTP-сервера; правила API-маршрутов не менялись. Также распознаются однозначные названия языка в полях Lampac `voice_name` / `translate` при отсутствии явных аудиополей. Формат реальных отклонённых адресов, язык дорожек и прирост L5 на реальной выборке пока не подтверждены.

Ветка `work/flick-6-3-playable-coverage`, Flick 0.3.2. База: `10658c0aae61e13b377ca79d3eacb048b66280f4` (бандл 0.3.1 совпадает с `70da53a704d110e6ab696f6e90cb9740b40bf841`). Откат: [закреплённый бандл 0.3.1](https://cdn.jsdelivr.net/gh/BadxBlood/Flick-plugin@70da53a704d110e6ab696f6e90cb9740b40bf841/plugin.js).

| Источник | Наблюдение по двум исходным выгрузкам 0.3.1 | Причина / изменение 6.3 |
|---|---|---|
| CDNVideoHub | 0/12 разрешений, `resolution_error` | Конкретный исходный payload и причина неизвестны. Есть раздельные коды и тесты клиентского резолвера. |
| HDVB | 0/8, из них 7 `resolution_error`, 1 `network_error` | Транспортная ошибка не определяет причину остальных семи. |
| Lampac Rutube | 0/16, `resolution_error` | Нет доказательства ошибки конкретной ветки; официальный oEmbed POC отдельно, API воспроизведения для Flick не добавлен. |
| VeoVeo | 7/7 разрешений; 5 событий `stream_error` в выгрузке с неопределённым VPN; L5 в первой выгрузке | Проблема после получения URL; формат/сеть/декодер не установлены. Ошибка отдельного потока больше не заменяет результат поиска источника. |
| Rezka / Vibix | Rezka: 15 `invalid_response` и 1 тайм-аут; Vibix: 9 тайм-аутов | Сбои перечисления. Они не считаются сбоями разрешения медиа или подтверждённым отсутствием. |

**BLOCKED** для прироста реальных точных воспроизводимых вариантов и сравнения пяти исходных карточек: у выгрузок нет воспроизводимых данных о составе выборки, кешах и VPN, а разрешённый проверочный доступ к соответствующим потокам не подтверждён. История не используется как доказательство роста. Новых источников, серверов или расходов нет.

## Stage 1: Technical Feasibility Audit

Дата: 27.12.2026. **BLOCKED**: статический аудит, 32/32 браузерных E2E в настоящей Lampa на Chromium и независимый эксперимент с открытым видео завершены; физические TV и полный цикл разрешенного поставщика внутри Flick не проверены. Не рефакторить, не принимать это за PASS продукта.

## Базовая линия / откат

- Рабочая ветка до аудита: `work/flick-engineering-baseline`, SHA `ed281e14b45c591df0345ac312ca5e03bacb452d`.
- `main`: `f9278746dad60c7e14afb823c779da67bc88061a`, Flick **0.3.0**, объявление и README совпадают.
- SHA blob неизмененного `plugin.js`: `8e96c4b8351f453c8ceb5bdad4d0d9417a2ce74d`; `servers.json`: `f459cb9e9a997e02f63bd41115629b55dacd55f4`; `tests/lampa.cjs`: `ca139b10b27ed295bb255b448187402cc894e88e`.
- Исходное дерево: AGENTS.md, README.md, plugin.js, servers.json, tests/lampa.cjs. ARCHITECTURE.md, STATUS.md, BENCHMARKS.md отсутствовали. Нет package.json, lockfile, CI-конфигурации или отдельного build system; клиент — IIFE с шаблонами CSS/i18n в одном файле, 92 023 байта.
- Установка: README указывает jsDelivr с плавающим `@main`, через настройки расширений Lampa. Обновление зависит от CDN/кэша/перезапуска; одновременная установка двух версий конфликтует по идентификатору и глобальному флагу. Отдельный механизм обновления/отката не найден.
- Воспроизводимый откат без изменения main: в чистом клоне создать отдельную ветку от исходного SHA: `git switch -c audit-rollback ed281e14b45c591df0345ac312ca5e03bacb452d`. Проверить `git rev-parse HEAD` и `git hash-object plugin.js`. Для установки исходного JS используют закрепленный коммит вместо плавающего main; проверить доступность CDN, удалить/отключить другой экземпляр и перезапустить Lampa. Не сбрасывать чужие изменения force-push.
- История прочитана: 24 коммита до Stage 1. Ранние версии меняли startup/settings, выбор серверов и RCH; 0.2.0 — объединение Lampac и retry (30409a21); 0.2.1 — фильтрация, recovery и переходы наружу (b2d1dbde); 0.3.0 — каталог отдельно от per-title, ID и ручное именованное переключение (f9278746). Исторические сообщения о количестве рабочих серверов не являются текущими измерениями. Версии в истории немонотонны, ориентироваться на SHA.
- Зависимости тестов: Playwright 1.62.1, Chromium, FFmpeg, Lampa 3.5.5 SHA 19027fa557f4497016f8ce0233bfee3003285b2f; MOD_FIXTURE опционален (без него заглушка). В продукте отдельной npm-сборки нет.
- `servers.json` version 4, updated 2026-12-26 дублирует два встроенных хоста. README прямо указывает: изменения JSON не обновляют JS. Код опционально добавляет HTTP-хосты только на HTTP/Android и при отсутствии custom; custom (до 5) заменяет дефолтные. Реальная доступность ни одного хоста не подтверждена.

## Независимо подтвержденные расхождения и риски

Ссылки на [исходный plugin.js](https://github.com/BadxBlood/Flick-plugin/blob/f9278746dad60c7e14afb823c779da67bc88061a/plugin.js). Приоритет P0 — блокирует целевую функциональность/корректность; P1 — существенный риск; P2 — сопровождение. Состояние исправления: не исправлялись (этап исследования).

| ID | Приоритет / статус доказательства | Наблюдение |
|---|---|---|
| F1 | P0 DOCUMENTED + VERIFIED helper | 496–510, 745–757, 810–812: общий каталог отмечен manual, автоматическая очередь исключает manual; promotion только того же URL при per-title discovery. User story «все применимые» не выполняется. |
| F2 | P0 DOCUMENTED | 646–660, 710–725: первый принятый результат отменяет другие jobs; только при известном SD ниже 720p есть 450 мс ожидания. Нет исчерпывающего прогрессивного поиска, глобального сравнения, устойчивой сортировки равных по rank ответов. Два параллельных jobs, лимит 60 маршрутов и окно 24 с не доказывают полноту. |
| F3 | P0 VERIFIED на границе helper | 178–196 и 728–735: HTTP 404, пустое тело, timeout превращаются в reject() без причины; catch присваивает empty в том числе сетевой ошибке. 468–491: даже empty/blocked остаются в sort, только подпись. Это не надежное подтверждение отсутствия и не исключение из основной выдачи. |
| F4 | P0 VERIFIED на границе parser | 260–301, 573–625: метод play/call без similar принимается без проверки полного идентификатора/года/типа; изолированный тест вернул запись чужого названия и года как non-similar. Не доказано, что конкретный удаленный источник возвращает неправильный фильм; дефект отсутствия обязательной проверки на этой границе подтвержден. |
| F5 | P0 DOCUMENTED | 365–463, 930–952: внешний запуск через onContextLauch, включая временную подмену search в Online MOD. Это не собственное получение результатов Flick и не соответствует AGENTS.md. Переход/возврат на физическом TV UNTESTED. |
| F6 | P1 DOCUMENTED | 303–311, 662–668, 1052–1062, 1070–1132: качество определяется строковой меткой/дефолтом; нет оценки кодека, DRM, транспорта, actual resolution или способности устройства. Lampa допускает и объектные quality entries, Flick принимает только строковые. «4K» не доказательство 4K. |
| F7 | P1 DOCUMENTED + VERIFIED runtime probes | 12–20, 67–75, 179, 209, 262–266, 357: ES5 grammar проходит, но URL, Promise, WebSocket, template.content, Object.assign, classList и другие API нужны. Изолированно отсутствие URL/Promise/template.content ломает операции или тихо убирает маршрут. Наличие полифилла Promise в Lampa 3.5.5 не доказывает старые версии. |
| F8 | P1 DOCUMENTED | 164–196, 1575–1595: close scopes инвалидирует результаты, но Lampa.Reguest.clear обнуляет callbacks, не гарантирует остановку HTTP. Изолированный транспорт, моделирующий clear, подтвердил завершение underlying запроса после отмены. Кроме того, filter.destroy отсутствует в destroy Flick, хотя Filter имеет собственный scroll; фактическая утечка UNTESTED. |
| F9 | P1 DOCUMENTED | 919–974 и 1557–1573: Select.close синхронно вызывает onBack, вложенный Filter может открыть родителя; updateSources меняет массив Filter, а не уже открытый Select. Controller.enable не гарантирует переключение контроллера. Возможны stale menu / конфликт фокуса; причина конкретного подвисания не доказана без E2E. |
| F10 | P1 DOCUMENTED | 827–834, 976–1025: резерв локального URL/качества, затем другое решение; сериал фильтруется по сезону/эпизоду/voice строке. Отсутствующая или ошибочная озвучка, matching названий, повторение позиции и player lifecycle требуют E2E. canplay отмечает источник раньше подтвержденного движения времени; внешнее открытие не доказывает воспроизведение. |
| F11 | P1 DOCUMENTED | 341, 1193–1210, 1364–1380: состояние использует movie.id без namespace и timeline по названию/номерам; возможны коллизии разных типов/карт, continuity не проверена. Storage использует общие online-ключи, риск пересечения с другими расширениями. |
| F12 | P1 DOCUMENTED | 90–103, 243–258, 836–847, 1074: разрешение URL имеет базовые ограничения и запрет remote scripts; однако наличие разрешенного HTTPS origin не доказывает лицензию, безопасность ответа или права. Секреты не обнаружены как часть текущего интеграционного контракта; HTTP opt-in передает данные без шифрования. Проверка токенов, TTL, разрешений и политики источника обязательна. |
| F13 | P2 DOCUMENTED | Плавающий main URL, отсутствие lockfile и CI workflow, расхождение server list при редактировании JSON. Нет воспроизводимых метрик предыдущих релизов. |

Существующая тестовая база целенаправленно закрепляет старую логику: [tests/lampa.cjs:217–236](https://github.com/BadxBlood/Flick-plugin/blob/f9278746dad60c7e14afb823c779da67bc88061a/tests/lampa.cjs#L217-L236) ожидает, что manual не запрашивается автоматически; mod/external тесты около 280–324 ожидают переход в сторонний компонент. При изменении требований заменять тесты с обоснованием, не ослаблять. 32/32 сценария VERIFIED на GitHub Actions (см. BENCHMARKS.md); первоначальный локальный запуск FAILED из-за отсутствия браузера. Тесты не изменены и не доказывают новые требования.

## Референсы

Восстановлены ссылки пользователя: wtch.ch/m, bylampa.github.io/cinema.js, bylampa.github.io/online_mod.js. Проверены статические JS в точном [bylampa/bylampa.github.io @396278bee650f10d61bd8507608531989903d50f](https://github.com/bylampa/bylampa.github.io/tree/396278bee650f10d61bd8507608531989903d50f).
- [Online MOD](https://github.com/bylampa/bylampa.github.io/blob/396278bee650f10d61bd8507608531989903d50f/online_mod.js): 578 715 символов; многомодульные поисковые компоненты с собственными search/destroy (например строки 689/765, 1272/1352), отдельный Lampa.Player.play/playlist, changeBalanser (14275), регистрация собственного компонента/manifest (16052–16089). Это пример разделения логических поставщиков, не основание копировать их интеграции, токены или использовать неразрешенный контент. Runtime UNTESTED.
- [Cinema](https://github.com/bylampa/bylampa.github.io/blob/396278bee650f10d61bd8507608531989903d50f/cinema.js): 527 066 символов, 11 строк, обфускация. Прозрачный контракт и права не установлены; не выполнялся и не деобфусцировался. Функциональный/провайдерный охват UNTESTED.
- wtch.ch/m — HTTP-адрес, ранее предоставленный пользователем; в Flick связан с opt-in Lampac host, не проверен разрешенный API и право на контент, не запускался. Showy — упоминание в README, код не установлен; Veoveo — подтвержденный код/документированный интерфейс не найден. Не переносить названия в продукт как доказательство наличия.

## Матрица источников

V = VERIFIED (эксперимент), D = DOCUMENTED (документация/статический исходник), A = ASSUMED (оценка), F = FAILED (конкретная проверка не удалась), U = UNTESTED. D о наличии записи/ручного маршрута **не подтверждает доступ к медиа**. По умолчанию в каждой неподтвержденной колонке U. «Стоимость» означает установленную стоимость доступа, а не отсутствие собственного VPS. Требование разрешенного доступа — предварительное для любых запросов и playback.

| Название | Тип интеграции | Внешний плагин | Доступность | Поиск | Фильм | Сериал/S/E | Озвучки | Качество | Playback | Ограничения | Стоимость | Сопровождение |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Lampac (тип) | D server API | D нет | U | D протокол | D схема | D схема | D схема | D метки | U | D сервер/контент/права отдельно | U | A среднее |
| z01.online HTTPS | D configured host | D нет | U | D клиент | U | U | U | U | U | D внешний, разрешение не подтверждено | U | A среднее |
| rc.bwa.ad HTTPS | D configured host | D нет | U | D клиент | U | U | U | U | U | D внешний, разрешение не подтверждено | U | A среднее |
| wtch.ch / z01.online HTTP | D opt-in host | D нет | U | D клиент | U | U | U | U | U | D mixed content, незашифрованные данные, право не проверено | U | A высокое |
| VideoHUB | D запись Lampac и shortcut | D нет для маршрута; да для shortcut | U | D ручное / U live | U | U | U | U | U | D название/алиас, разрешенный контракт не найден | U | A неопределенное |
| HDVB | D запись Lampac | D нет | U | D ручное / U live | U | U | U | U | U | D название, разрешенный контракт не найден | U | A неопределенное |
| Rutube (Lampac label) | D запись Lampac | D нет | U | D ручное / U live | U | U | U | U | U | D не тождественен официальному embed | U | A неопределенное |
| Veoveo | U | U | U | U | U | U | U | U | U | U официальная идентификация/API | U | U |
| RUTUBE (официальный embed) | D iframe/player SDK | D нет для встроенного плеера | D docs; F пример metadata 404 | U универсальный поиск; D по ID | U exact catalog | U S/E | U | D quality events | U | D embed, права/регион/доступ; не прямой поток | D публичный embed; U партнерские условия | A среднее |
| TMDB | D metadata API | D нет через документированный API | D docs, U authenticated | D ID/search | D metadata | D season metadata | U | U | D не VOD | D ключ/атрибуция/429, не коммерческий бесплатно | D бесплатно для noncommercial | A низкое |
| Wikimedia Commons | D metadata API + V разрешение файла | D нет | V API JSON и media Range | V metadata search, точное имя и ID одного файла; U VOD | U коммерческий каталог | U | U | V VP8 4096×2160 у образца | V 30 кадров FFmpeg; U Flick/Lampa/TV | D проверка лицензии каждого файла, не коммерческий VOD | V $0 для проверенного образца | A среднее |
| Локальное synthetic video | V изолированный Node/FFmpeg | V нет | V loopback | V fixture ID lookup | V synthetic metadata; U фактический фильм | V synthetic S/E | V fixture | V 320×180 VP8 | V FFmpeg, U Lampa | D не внешний поставщик; тестовый ресурс | V $0 | A низкое |
| Online MOD | D сторонний компонент | D да | U | D собственные модули | U | U | U | U | U | D переход не соответствует AGENTS | U | A высокое |
| Cinema | D обфусцированный скрипт | D отдельный компонент | U | U | U | U | U | U | U | D не выполнялся | U | A высокое |
| Showy | D упоминание README | D да | U | U | U | U | U | U | U | U код/документация | U | U |
| Filmix | D метка/алиас в коде Flick | D shortcut внешнего компонента или D маршрут при discovery | U | U | U | U | U | U | U | U разрешение и фактические возможности | U | U |
| HDrezka / Rezka | D метка/алиас в коде Flick | D shortcut внешнего компонента или D маршрут при discovery | U | U | U | U | U | U | U | U разрешение и фактические возможности | U | U |
| Vibix | D метка/алиас в коде Flick | D shortcut внешнего компонента или D маршрут при discovery | U | U | U | U | U | U | U | U разрешение и фактические возможности | U | U |
| VK Video | D метка/алиас в коде Flick | D shortcut внешнего компонента или D маршрут при discovery | U | U | U | U | U | U | U | U разрешение и фактические возможности | U | U |
| Lumex | D метка/алиас в коде Flick | D shortcut внешнего компонента или D маршрут при discovery | U | U | U | U | U | U | U | U разрешение и фактические возможности | U | U |
| Kinobase | D метка/алиас в коде Flick | D shortcut внешнего компонента или D маршрут при discovery | U | U | U | U | U | U | U | U разрешение и фактические возможности | U | U |
| Collaps | D метка/алиас в коде Flick | D shortcut внешнего компонента или D маршрут при discovery | U | U | U | U | U | U | U | U разрешение и фактические возможности | U | U |
| CDNMovies | D метка/алиас в коде Flick | D shortcut внешнего компонента или D маршрут при discovery | U | U | U | U | U | U | U | U разрешение и фактические возможности | U | U |
| Zetflix | D метка/алиас в коде Flick | D shortcut внешнего компонента или D маршрут при discovery | U | U | U | U | U | U | U | U разрешение и фактические возможности | U | U |
| FanCDN | D метка/алиас в коде Flick | D shortcut внешнего компонента или D маршрут при discovery | U | U | U | U | U | U | U | U разрешение и фактические возможности | U | U |
| FanSerials | D метка/алиас в коде Flick | D shortcut внешнего компонента или D маршрут при discovery | U | U | U | U | U | U | U | U разрешение и фактические возможности | U | U |
| VideoSeed | D метка/алиас в коде Flick | D shortcut внешнего компонента или D маршрут при discovery | U | U | U | U | U | U | U | U разрешение и фактические возможности | U | U |
| RedHeadSound | D метка/алиас в коде Flick | D shortcut внешнего компонента или D маршрут при discovery | U | U | U | U | U | U | U | U разрешение и фактические возможности | U | U |
| AniLibria | D метка/алиас в коде Flick | D shortcut внешнего компонента или D маршрут при discovery | U | U | U | U | U | U | U | U разрешение и фактические возможности | U | U |
| AniLibria.top | D метка/алиас в коде Flick | D shortcut внешнего компонента или D маршрут при discovery | U | U | U | U | U | U | U | U разрешение и фактические возможности | U | U |
| AnimeLib | D метка/алиас в коде Flick | D shortcut внешнего компонента или D маршрут при discovery | U | U | U | U | U | U | U | U разрешение и фактические возможности | U | U |
| Kodik | D метка/алиас в коде Flick | D shortcut внешнего компонента или D маршрут при discovery | U | U | U | U | U | U | U | U разрешение и фактические возможности | U | U |
| Alloha | D метка/алиас в коде Flick | D shortcut внешнего компонента или D маршрут при discovery | U | U | U | U | U | U | U | U разрешение и фактические возможности | U | U |
| KinoPub | D метка/алиас в коде Flick | D shortcut внешнего компонента или D маршрут при discovery | U | U | U | U | U | U | U | U разрешение и фактические возможности | U | U |

## Реальный потолок при $0

Самостоятельный плагин может быть качественным агрегатором **доступного и разрешенного** контента, включая собственную медиатеку, законные Lampac-инстанции поставщика/пользователя, открыто лицензированные видео и официальные SDK, если выполняются условия источников. Плагин можно доставлять как один JS без обязательного backend. Квоты для 50 пользователей в гипотетическом metadata-only шлюзе выглядят достаточными, но не гарантируют доступность провайдеров, URL, кодеки или право на контент.

**Полный бесплатный автоматический охват коммерческих фильмов и сериалов на всех перечисленных источниках недостижим как гарантированный продукт при заданных ограничениях.** На сегодня не установлен ни один внешний источник с экспериментально доказанным полным циклом «разрешенный поиск → точная карточка → требуемая озвучка/серия/качество → реальное воспроизведение в Lampa». Увеличение числа названий не меняет этот потолок. Нельзя обещать превосходство над конкурентами без сопоставимых тестов.

## Неподтвержденное и условия снятия BLOCKED

- Браузерный стенд (32 сценария) — **VERIFIED 32/32 PASS** в Chromium, [run 52023737697](https://github.com/BadxBlood/Flick-plugin/actions/runs/52023737697). Этот пункт снят; реальные каталоги подменены fixtures, метрики продукта не измерялись.
- Runtime старых TV: конкретные версии Tizen/webOS/Android, CORS/native transport, code/decode, D-pad и return/back; минимальная поддерживаемая версия пока не определена.
- Независимый разрешенный источник: Commons, NASA public domain, pageid 181913874, точное совпадение ID/имени, 4 MiB реально получены, 30 кадров декодированы FFmpeg. **VERIFIED** для независимого тракта, **UNTESTED** для Flick/Lampa и каталога фильмов/сериалов. Получить разрешенный интеграционный источник для полного продуктового end-to-end без обхода ограничений. Официальный RUTUBE embed можно оценивать только по разрешенному видео, не по каталогу стороннего балансера.
- Сравнение A/B/C и преимущество над конкурентами — гипотеза до прогона на одинаковой выборке. Не развертывать backend и не начинать рефакторинг автоматически.

Готовность к следующему этапу: **BLOCKED**. Изменения Stage 1 ограничены документацией, изолированными тестами и рабочим CI workflow. Функциональный plugin.js не изменен.

## Дополнительная проверка ограничений TV (27.12.2026)

- DOCUMENTED: [Samsung Web Engine Specifications](https://developer.samsung.com/smarttv/develop/specifications/web-engine-specifications.html): Tizen 2.3/2.4 (2015–2016) WebKit r152340; Tizen 3.0 (2017) Chromium M47; 4.0 M56; 5.0 M63; 5.5 M69; 6.0 M76; 6.5 M85; 7.0 M94; 8.0 M108; 9.0 M120; 10.0 M130. Fetch отсутствует в Tizen 2.3/2.4. ES5 grammar не гарантирует URL/Promise/template и другие runtime API.
- DOCUMENTED: [LG webOS Web Engine](https://webostv.developer.lge.com/develop/specifications/web-api-and-web-engine): webOS 1.x/2.x packaged web app WebKit 537.41/538.2, браузер Chromium 26/34; 3.x Chromium 38, 4.x 53, 5.x 68, 6.x 79, webOS 22/23/24/25/26 — Chromium 87/94/108/120/132. Браузер телевизора и packaged app могут иметь различные рантаймы.
- DOCUMENTED: [LG AV formats](https://webostv.developer.lge.com/develop/specifications/video-audio-50) — поколение, контейнер, профиль и кодек проверять отдельно; поддержка декодера не равнозначна поддержке любого контейнера. Нет доказательства воспроизведения 4K VP8/WebM на старых телевизорах.
- VERIFIED: отдельная HTML-диагностика tests/tv-probe.html проходит строгий ES5 parse. UNTESTED: выполнение на физических устройствах, D-pad/back в Lampa, реальный playback, CORS/native transport, resume, внешние плееры, HLS, звук; минимальная поддерживаемая версия не утверждена. Современный Chromium не эмулирует эти ограничения.

Решение: не выбирать окончательную архитектуру и не переходить к рефакторингу автоматически. Браузерный gate пройден; независимый источник доказал технический принцип, но не закрывает продуктовый gate. Физических устройств в среде нет.

## Stage 2 — Baseline & Regression Harness (27.12.2026)

Начало этапа по явному поручению пользователя, только диагностика, несмотря на BLOCKED Stage 1 для рефакторинга. Ветка `work/flick-engineering-baseline` на момент начала: `fc50807d8bd64d660532fc02e525e72f3b23a2e5`. Версия 0.3.0, main и blob production-кода прежние. AGENTS.md, ARCHITECTURE.md, STATUS.md, BENCHMARKS.md прочитаны; запреты остаются в силе.

### Контракты тестирования

- Полная поименная классификация 32 старых тестов A/B/C/D: [TEST_COVERAGE.md](TEST_COVERAGE.md). Старый suite сохраняется как исторический regression baseline. B: directory/timeout (запрет автоматического поиска применимых manual-only маршрутов), mod/external (переходы в чужие компоненты). Сохранить соответствующие требования согласия пользователя, dedup, отсутствие запрещенных запросов; старые B-ожидания не переносить в product gate будущей версии.
- Новый отдельный `tests/regression.cjs` использует настоящий Lampa и Chromium с перехватами всех внешних HTTP/WebSocket. Эталонные видео генерируются, никаких каталожных провайдеров не вызывается. Сценарии target contract отделены от старого baseline: TARGET_FAIL означает нарушение цели, не пройденный тест. STRICT=1 включает жесткий target gate, ошибки стенда и uncaught являются ошибками в обоих режимах.
- Baseline browser: прежний CI с добавленным Stage 2 шагом, test commit `9a86ae0aad0423f5427fa5c5e3975b6c19de564f`, run [52025194604](https://github.com/BadxBlood/Flick-plugin/actions/runs/52025194604).
- Изолированные 13 Stage 1 проверок: VERIFIED 13/13 в повторном локальном запуске. Они подтверждают границы parser/request/catalog, не устройство и не рабочий UI.
- Функциональный код, оригинальные тесты и конфигурация поставщиков не менялись.

### Приоритеты и подтверждения

| ID | Приоритет | Статус | Доказательство / дефект |
|---|---|---|---|
| F1 | P0 | VERIFIED helper / DOCUMENTED | каталог manual-only, даже применимый маршрут автоматически не ищется. Stage 1 fixture. |
| F2 | P0 | DOCUMENTED | first accepted ≥720p либо неизвестное качество закрывает jobs; поздние лучшие результаты не сравниваются. |
| F3 | P0 | VERIFIED helper / DOCUMENTED | 404, пустой ответ, timeout теряют тип ошибки; false-empty и источник остается в основной выдаче. |
| F4 | P0 | VERIFIED helper | явно чужие title/year принимаются без similar. |
| F5 | P0 | DOCUMENTED | mod/external делегируют поиск стороннему плагину; не целевая самостоятельная функциональность. |
| F6 | P1 | DOCUMENTED | метка качества, codec/actual resolution не проверены. |
| F7 | P1 | VERIFIED helper | отсутствие runtime API ломает обработку в изолированных проверках; физическая совместимость UNTESTED. |
| F8 | P1 | VERIFIED mock / DOCUMENTED | underlying request завершается после close в mock, filter.destroy не вызван; утечка памяти UNTESTED. |
| F9 | P1 | ASSUMED UI / DOCUMENTED contract | возможные конфликт Select/onBack/Controller и stale menu; конкретное зависание нельзя считать доказанным без наблюдения. |
| F10 | P1 | DOCUMENTED | playback recovery с сохранением идентичности и позиции требует дополнительных проверок. |
| F11 | P2 | DOCUMENTED | потенциальные коллизии storage/timeline ключей; фактическая коллизия UNTESTED. |
| F13 | P2 | DOCUMENTED | плавающий main installer, дублирующий каталог; CI появился только в audit branch. |
| P3 | — | UNTESTED | косметические дефекты специально не исследовались; не присваивать искусственный приоритет. |

Конкурентный baseline BLOCKED: нет разрешенных сопоставимых данных и подтвержденных интерфейсов, ранее предоставленные скрипты не исполняются. Модельный ответ Flick нельзя сравнивать с реальным сетевым результатом конкурента. Остальные непроверенные гипотезы и ограничения Stage 1 остаются открытыми.

### Первое фактическое исполнение Stage 2

CI run 52025194604 / job 160858469432. 32/32 старых PASS (лог проверен). Новый набор: 25 исполнений (20 уникальных сценариев + 5 benchmark repeats), 53 проверенных утверждения, 44 PASS, 9 TARGET_FAIL, 0 harness errors, 0 pageerror, 0 route errors. Зелёный CI подтверждает успешное выполнение режима диагностики, не прохождение target gate. STRICT=1 должен отклонять эти расхождения.

| Дефект | Приоритет | Доказательство нового browser run |
|---|---|---|
| F2 | P0 VERIFIED | race: отображён 720p вместо доступных 1080/2160, только 2/3 route hosts запрошены; unknown-quality победил доступные 1080p. |
| F3 | P0 VERIFIED | blank fixture, timeout и валидный, но слишком поздний ответ — все три строки «Нет доступного видео»; HTTP 503 и неизвестная JSON-схема показывают ту же причину, хотя B работает. Пустая fixture известна стенду; пустой HTML сам по себе не доказывает отсутствие у реального поставщика. |
| F4 | P0 VERIFIED | явно чужая запись Wrong title/1999 принята вместо Fixture 33/2020; precision 0/1 по маркированной выдаче. |
| F6 | P1 VERIFIED | UI показывает 2160p, фактическое video.videoHeight = 180, движение времени подтверждено. Это демонстрация отсутствия валидации метки, не неисправность декодера. |

Остальные подтвержденные границы: повторные 3 открытия, 3 закрытия, выбор B/A, двойное быстрое открытие в source-ui — 11/11 утверждений PASS, но проверены DOM entries и Controller, не реальная видимость overlay и физический D-pad. Финальный snapshot имеет controller content, focus=0 для .flick-item.focus; это не доказывает потерю общего фокуса (фокус может быть на другом selector). Конкретное подвисание кнопки не воспроизведено в данном тесте. switch-card (late answer/exit/reopen) 3/3 PASS. Reload: одна кнопка после повторного script load. Playback return: список и controller восстановлены; позиция не измерялась. Начальный 404 → B реально движется. После старта: инъекция fatal callback → новый URL B и запрос медиа; именно advancing time резерва не измерено в этом сценарии. Сезон 2, voice Other, episode 2 воспроизвелись; fallback сохранил S2E3 Studio, проигнорировал высокое качество другой серии/voice.

В первом benchmark ошибочно наблюдался старый DOM при reopen: warm first 15–19 ms раньше, чем новый ответ примерно +100 ms, ни одного второго media request. Warm метрики признаны невалидными, не записывать это как подтвержденный дефект. В исправленном только тестовом коде отмечается старый DOM, ожидается другая активность, новая выдача и новый route response. Второй прогон также добавляет target проверки directory и external. 

### Второй фактический прогон

[CI run 52025751882](https://github.com/BadxBlood/Flick-plugin/actions/runs/52025751882) / job 160860209174, commit `c2e2e6b2c423885a3664f1487fc7f25e1c38924b`: старый E2E 32/32, 27 executions (22 уникальных + 5 benchmark repeats), 61 утверждение, 45 PASS, 16 TARGET_FAIL, 0 ошибок стенда, 0 pageerror, 0 route errors. Повторены все 9 первоначальных TARGET_FAIL. Две новые проверки подтвердили F1 и F5; пять новых TARGET_FAIL — повторный запуск после закрытия/выхода/возврата в ту же карточку.

| Дефект | Приоритет | Доказательство второго run |
|---|---|---|
| F1 | P0 VERIFIED | directory-target: A в каталоге и доступен в fixture, 1080p, но не запрошен; B 720p показан, A остался «Поиск вручную · наличие не проверено». |
| F5 | P0 VERIFIED (mock manifests) | external-target: в основной выдаче launch entries «Открыть в online_mod», «Открыть в cinema»; собственный A успешно воспроизведен. Сторонний код не запускался. Старые mod/external тесты подтверждают dispatch через fixture. Named MOD специальная ветка отдельно не проверена новым target; direct launch forbidden by AGENTS. |
| F14 | P1 OBSERVED / root cause UNCONFIRMED | 5/5 новый результат после отката/возврата в ту же карточку, затем 0/5 повторных запусков; 6.5s timeout, без нового media request. В первом run был stale DOM; во втором проверены новая выдача и новый route response, но клик еще глобальный. Не объявлять root cause в production до проверки click target активного компонента. |

Следующая дополнительная проверка в test commit `0f16a027ee8ce855d728f13e58051a337351827e`: все play clicks scoped к `Lampa.Activity.active().activity.render()`, warm clicks только fresh element; сохраняются подробности target, открытый Player, media state при timeout, CDP heap. Изменения только в tests/regression.cjs.

### Финальный проверенный прогон Stage 2 / решение по F14

[CI run 52026280365](https://github.com/BadxBlood/Flick-plugin/actions/runs/52026280365) / job 160861917880, commit `0f16a027ee8ce855d728f13e58051a337351827e`. По фактическому логу: 32/32 legacy PASS, 27 executions (22 уникальных сценария + 5 benchmark repeats), 61 target assertion: **50 PASS / 11 TARGET_FAIL**, 0 harness errors, 0 pageerror, 0 route errors. 11 нарушений повторены, соответствуют F1/F2/F3/F4/F5/F6. F14 **снят как неподтвержденный продуктовый дефект**: после scoping playback trigger к active component и fresh node все 5/5 warm воспроизведены и получен новый media request. До этого глобальный selector выбирал потенциально неактивный DOM; изменен только harness, не plugin.js. Ни одного исправления продукта не заявлено.

Подтверждено на контролируемых fixture: F1, F2, F3, F4, F5, F6; P0/P1 приоритеты выше. F3 при blank HTML: fixture имеет известную истину, но реальный интерфейс не доказывает absence. F7/F8 изолированные runtime/helper/mocked результаты предыдущего этапа остаются ограниченными. F9 (физический focus, подвисание источника), F10 (точность resume и реальный decoder failure после старта), F11 (коллизия состояния), F8 (утечка памяти) — ASSUMED или UNTESTED в заявленных границах. P3 не подтверждены. Heap snapshot не измеряет leak.

Результаты 5 cold/5 warm, метрики, request counts, 3 размеченных recall cases и precision negative example — BENCHMARKS.md. Матрица [TEST_COVERAGE.md](TEST_COVERAGE.md) отражает A/B/C/D, named MOD и реальные физические focus/позиция остаются отдельными пробелами. Старые B-тесты документированно исторические, новые target checks намеренно фиксируют FAIL. Никаких изменений main, plugin.js, servers.json и tests/lampa.cjs; новый workflow продолжает проверять старый точный blob. Перед началом будущего production refactor заменить устаревшие исторические assertions соответствующими полными target acceptance tests и изменить pinned baseline gate в отдельном этапе.

**Итог Stage 2:** диагностический стенд PASS (все запуски выполнены, нет ошибок стенда); целевой контракт текущего Flick FAIL (11 утверждений, 6 групп дефектов); готовность к следующему этапу **BLOCKED**. Не считать 11 TARGET_FAIL препятствием, требующим их исправления *на этапе 2*: они являются ожидаемыми доказательствами для будущей работы. Причина gate — незакрытые Stage 1 реальные поставщики внутри Flick, физические TV, а также неполное покрытие действительного focus/resume и post-start media failure, отсутствие независимой метрики полного search completion. Сравнение конкурентов UNTESTED при несопоставимых разрешенных данных. Рефакторинг не начат; следующие этапы не запускаются автоматически.

## Stage 3 — Architecture & Controlled Refactoring

Baseline fd435cda4013467b19379e5eacd8dc253cf1a962. Этап начат по явному поручению пользователя при сохраняющемся BLOCKED Stage 1/2. Только структурная работа, не выпуск новой версии. Контракты: ARCHITECTURE.md.

1. 22d1aa468a08fd01520b4453b5ae8b7574a56420 — 21 ordered source fragment, воспроизводимая сборка. Сравнение bytes = исходный plugin.js (92023 bytes, SHA256 20f4c587170d3004df68690543e2f9f1ff420c63c4fe81fb74a984d534bf9c88). CI [52027341883](https://github.com/BadxBlood/Flick-plugin/actions/runs/52027341883) — 32 legacy PASS, 61 assertion exact match (50 PASS, 11 known TARGET_FAIL), strict ES5 Acorn 8.15.0 PASS; локальные 13 helper checks PASS.
2. 74e03e888aa8cea2a0a8f69325a2929724d57eb4 — независимые record factories, active catalog legacy projections, real Lampac operation binding; validation false, normalized SearchResult контракт еще не consumers. Scope/playToken/current logic preserved. Бандл 97812 bytes (+5789, +6.29%), blob 216a94147c033f9c0154264f73d1a63fec32723d, SHA256 30d050f971cb89800e98231e65567e3bd59795b6f2ee48635c7a9bd52275733a. Локально build --check, offline Acorn 8.19.0, 8 contract checks и 13 feasibility checks PASS. Обратная замена только доменного фрагмента, catalog projections, трех callsites и adapter binding восстановила точный исходный byte sequence. CI отдельный run.

Не исправляли F1–F6, F7–F11/F13. Реальный search/transport продолжает legacy semantics; F14 снят на Stage 2. Существующие тесты не изменены, known TARGET_FAIL проверяются строго по identities/status. Новый model contract не подтверждает, что pipeline уже использует normalized outcomes, модели или истинные характеристики video. Dynamic/runtime old TVs, реальный источник, полноценный after-start failure/resume, search completion/physical focus — остаются непроверенными. Нет нового поставщика/инфраструктуры/платного dependency.

Второй CI [52027654151](https://github.com/BadxBlood/Flick-plugin/actions/runs/52027654151), job 160866288854: reproducible build/Acorn 8.15.0/8 contracts/13 feasibility PASS, 61 assertion exact match с 11 known failures. Runtime probe не достиг window.appready за 30s; старый suite пропущен последующим CI шагом. Это не доказательство product regression, но job FAILED. Исправлена только подготовка runtime стенда (та же initial language, что в проходящих E2E), legacy suite запускается даже при ошибке probe и не маскирует ее. Проверка повторным CI обязательна.

### Финальная проверка Stage 3

[CI 52028214861](https://github.com/BadxBlood/Flick-plugin/actions/runs/52028214861), job 160868118352, test commit 5355e801a520acdf205acd1fd6196d25a6d2fe09. Все шаги SUCCESS. Лог: 32/32 legacy, 13/13 feasibility, 8/8 contracts, Acorn 8.15.0 strict ES5, runtime probe 27/27 required groups и 5/5 conditional checks (before/after) на pinned Lampa 3.5.5 / HeadlessChrome 151.0.7922.34, ноль pageerror. VP8/AVC canPlayType=probably — только capability hints. Target assertions 50 PASS / 11 прежних TARGET_FAIL, 27 executions, 61 assertion exact BASELINE MATCH, ноль harness/page/route errors. 5 cold/5 warm playback PASS; fixture requests 53 discovery + 56 route + 22 media = 131, совпадают со Stage 2. Предыдущий runtime probe timeout снят после исправления тестовой среды, продуктовый код не менялся в этом исправлении.

**Итог Stage 3: PASS для контролируемого структурного переноса в проверенном окружении; готовность к следующему этапу BLOCKED по прежним физическим/реальным интеграционным ограничениям.** Не утверждается полная изоляция UI/search/transport, подключение canonical SearchResult к legacy pipeline или доказанная совместимость старых TV. F1 (manual-only), F2 (first acceptable result), F3 (lossy errors), F4 (identity mismatch), F5 (external shortcuts), F6 (quality labels) сохранены и воспроизведены точным набором assertions. F7–F11/F13 остаются в прежних состояниях. Сборка и архитектура не означают готовность продукта; основная ветка не изменена, рефакторинг завершен в audit branch, дальнейшая смена политики не начата.

## Stage 4 — UI Stability & Plugin Independence

Начальный SHA 5633b7fcacaddfed8ae1153950eb4e5654da6709, версия 0.3.0, work/flick-engineering-baseline. Main f9278746dad60c7e14afb823c779da67bc88061a не меняется. Работа явно запрошена при сохраняющемся gate real provider / old TV.

1. a0e5a79b92a0c880cd129e64ed3b37983bc775ed: удалены launchMod, MOD_CHOICES, чужие onContextLauch, перехват чужого search, UI-labels external и dependence on Manifest.plugins list. Сохранены собственная регистрация manifest Flick, Lampac и прежний явный HTTP opt-in. Заменены устаревшие mod/external тесты (не ослабление): без чужого launch, собственный playback, preference MOD не меняется. [CI 52029173549](https://github.com/BadxBlood/Flick-plugin/actions/runs/52029173549) SUCCESS: 32 сценария, 61 assertion 51 PASS/10 known TARGET_FAIL, zero harness/uncaught, frozen gate matches единственное ожидаемое исправление F5. ES5 pinned 8.15.0, 8 contracts.
2. 1cbc996c06d757f4e56b3475a887b0cacec17103: own Select snapshot/guard, no delayed Select.close, source button remains visible, manual operation dedup and cancel, Filter.destroy, local resolution indicator, stale generation guards. [CI 52029736881](https://github.com/BadxBlood/Flick-plugin/actions/runs/52029736881) FAILED overall: все 32 legacy/replaced scenarios PASS, 32 executions/77 observed target assertions/10 known TARGET_FAIL/0 uncaught. Все 18 новых UI checks PASS, но capture после выхода дважды читал уничтоженный Filter.get (native data=null): switch-card и ui-stress harness errors. Это наблюдатель стенда, не ошибка в продукте; исправление ограничивает capture активной Flick activity, не возвращает утечку. Stress 100/100, 4 own native requests/0 pending, 2 Player listeners перед выходом/0 после, 1 filter/1 destroy, 0 own pending timer; B/C request trace 1/1 after manual switches; controlled real decode 320x180 and previous node restored. Не объявлять весь run PASS.
3. 568737575f2a34b5099217627f426e61d1c4927a: fix capture after destroy, дополнены early/duplicate/retry/absence parity tests, duplicate activity guard, manual retry, deferred recovery timer ownership. Финальный CI подтверждён ниже.

F5 исправлен на fixtures. F8: отсутствовавший вызов Filter.destroy исправлен и измерены owned resource counters; физический abort и длительная деградация heap не доказаны. F9: подтверждены конфликтные native contracts (Filter.show parent reopen + Select.hide before callback + close onBack); конфликтные вызовы удалены. Симптом физического подвисания конкретного TV не воспроизведён, утверждение об устранении допускается только для покрытых браузерных сценариев. F1/F2/F3/F4/F6 остаются известными дефектами, F7/F10/F11/F12 физических/фактических интеграций остаются ограничениями. Общие legacy storage online_* ключи оставлены, не утверждается независимость истории; никак не требуется установка чужого плагина. Не добавлен ни один live provider и не отправлялись запросы к непроверенному контенту.


### Финальный контроль Stage 4

[CI 52030171227](https://github.com/BadxBlood/Flick-plugin/actions/runs/52030171227), job 160874456832, проверенный code/test commit 568737575f2a34b5099217627f426e61d1c4927a. Все шаги SUCCESS. 32/32 legacy/replaced; 13/13 offline feasibility; 8/8 contracts; strict ES5 Acorn 8.15.0; runtime Lampa 3.5.5 pinned distribution, 27/27 required и 5/5 conditional before/after, errors empty. 35 executions / 86 assertions: 76 PASS, 10 known TARGET_FAIL, 0 harness errors, 0 uncaught, 0 route errors. INDEPENDENCE MATCH catalogue, listing and fixture request trace; exact gate including all 25 new assertions PASS. No weakening of historical failures F1/F2/F3/F4/F6.

| UI test | Status / фактическое наблюдение |
|---|---|
| 100 open/close + duplicate open | VERIFIED 100/100, native Controller back, exact prior Navigator node |
| Same source | VERIFIED reselect A no additional route; B→C→C one B and one C route after manual offset |
| Late response B | VERIFIED response 858ms vs C 432ms, UI remains C, no media during search |
| Open menu during response | VERIFIED same DOM node, same focus, controller select, no player; return source focus |
| Before discovery | VERIFIED source button visible, catalogue 0, select open, duplicate card clicks activity count 2→2, filters 1 |
| Exit while loading | VERIFIED pending request 1, timers 2, listeners 2 before; after exit all 0, filter 1 created/1 destroyed, no Flick items/player/Select, reopened new card |
| Playback return | VERIFIED real advancing silent fixture 320×180; controller content, same node still attached |
| Retry | VERIFIED empty→retry→own fixture result |
| With/without fake third-party manifests | VERIFIED no launch/mod entries, own playback, exact catalogue/list and network trace; real third-party plugin runtime UNTESTED |

Build: 98384 bytes, blob 1f1d7877e794a6bfbf8642b8bb7705001f382c04, SHA256 483cd9c1b5adef6eee2cd2de6c8dffd33cf903b0af7be94117da421de26d9238. Tested commit 568737575f2a34b5099217627f426e61d1c4927a is immutable rollback/install reference for this stage; Stage 3 baseline 5633b7fcacaddfed8ae1153950eb4e5654da6709. No new required infrastructure.

**Stage 4 PASS for verified UI/independence contract in Chromium fixtures; next stage readiness BLOCKED by prior real-authorized-source and physical-TV gates.** Physical source-button freezing on specific hardware not reproduced, no universal claim; long-duration heap leak, physical HTTP abort, actual remote provider availability, real third-party runtime, exact resume and full search policy not proven. Do not release main; next stage not started.

## Stage 5 — automated gate PASS; feature scope PARTIAL / BLOCKED (2026-12-27)

Parent: `116ede7900d96c09c594ba6701fdc276bfd28c07` (Stage 4). Version remains 0.3.0; branch work/flick-engineering-baseline only. Rollback: install immutable parent plugin.js; do not rewrite main. MacBook/browser is the current acceptance target per user; Smart TV compatibility remains unverified, not a blocking device test at this stage.

Implemented progressive scheduler and explicit result statuses, per-item ranking, identity mismatch filtering, source-directory eligibility, preservation of manual selection, playback freeze, in-session candidate dedup, aggregate completeness diagnostics. Locally passed ES5, domain contracts, pure policy, scheduler simulation, offline feasibility. Local Chromium launcher targets an absent binary. Full pinned Lampa Chromium CI succeeded: run 52047219225, job 160929573138, functional commit 75f55d19c4700587cf74aba06dcefe012a232ca1; 32 existing scenarios, 35 regression executions, 86 assertions (25 UI), zero target failures, zero harness/uncaught errors. Stage 4 independence trace remains equal with and without other plugins. No provider authorization, catalog recall on live content, independent real API integration, measured quality on real streams or platform compatibility verified. Automated gate PASS was independently checked against CI logs. Full Stage 5 readiness remains BLOCKED because several specified capabilities are incomplete; live provider and MacBook browser user acceptance remain unverified. Known missing work: explicit negative provider contract, comprehensive season/voice enumeration, runtime codec/DRM constraints, dated per-route reliability, independently scoped TTL caches, further browser focus tests. Unknown matching remains manual-capable, not verified. Do not start Stage 6.

## Stage 6 — automated playback gate PASS; provider expansion BLOCKED (2026-12-27)

Explicit Stage 6 task from user permits work after Stage 5 partial gate; prior gaps remain. Parent d1f462b52f6772cdd788621ef3e70598f4660473, version 0.3.0, main unchanged. Playback policy, actual timeupdate observation, bounded recovery and route statistics implemented. Existing tests with formerly unverified automatic cross-route playback now supply explicit fixture IMDb IDs and audio; wrong audio/episode scenarios preserved. Added browser stable, reserve, no uncertain auto-play, chained failure, mirror priority and HTTP 403 scenarios. Final CI run 52050046276 (job 160938681825), functional SHA 21b0383f7e28c7c46046331a9ccfb70d38785fdd: all steps success; 32 existing scenarios; 41 regression runs/97 assertions PASS (25 UI), zero target failures, harness errors or uncaught; independence fixture trace matches. 6/6 designated positive real advancing fixture recovery cases; after-start injection verified switch URL only, not a physical decoder failure. No live provider/real catalog claims.

Provider matrix update, no new real providers activated:
- Lampac configured servers z01.online / rc.bwa.ad: DOCUMENTED route types; fixture playback only VERIFIED in prior runs. Current stage fixture tests PASS; real availability, coverage, voices, qualities, latency and request budget UNTESTED; same infrastructure dependence possible. No mandatory service costs added.
- VideoHUB, HDVB, Rutube labels via configured Lampac and HTTP opt-in WTCH/ZHTTP: prior DOCUMENTED labels/routes only, rights and actual access UNTESTED, no new live requests. No additional coverage established.
- Veoveo: official permitted integration and exact content mapping not established; not added.
- Wikimedia Commons NASA public-domain page: prior independent FFmpeg fixture verification only; no matching movie/series provider contract inside Flick, not added. No general-purpose public catalog or remote script bypass.
- Other legacy aliases in Stage 1 matrix unchanged; own plugin only, no claimed new access. New unique coverage confirmed: 0. Maintenance costs of new integration N/A; infrastructure cost $0.

Stage 6 remaining: real authorized provider/stream validation, complete codec/DRM checks, cross-stream timeline equality, source-level coverage benchmarks, physical/actual MacBook acceptance; no new provider without relevant permitted mapping. Browser tests on controlled media are not proof for physical TV or real provider.

### Stage 6 explicit source matrix (live unless noted)
D = configuration or documented contract only; U = unverified; V = experimentally verified within indicated boundary. No new source has a confirmed film/series mapping + permitted live playback. All independent unverified entries: incremental films/series/voices/quality U, live reliability/latency/requests U, access cost and maintenance U. No new mandatory cost.

| Source | Current integration / verified state | Incremental real coverage / voices / qualities | Real reliability, latency, request count | Cost / maintenance |
|---|---|---|---|---|
| Lampac type | D client protocol; V intercepted fixtures only | U | U live | $0 own infra; third-party terms U |
| z01.online HTTPS | D configured; V simulated host only | U | U live | U access; existing adapter |
| rc.bwa.ad HTTPS | D configured; V simulated host only | U | U live | U access; existing adapter |
| wtch.ch / z01.online HTTP | D explicit opt-in; V simulated host only | U | U live | U access; existing adapter / plaintext risk |
| VideoHUB | D seed/label; V simulated route only | U | U | U |
| HDVB | D seed/label; V simulated route only | U | U | U |
| Rutube (Lampac label) | D seed/label; V simulated route only | U | U | U |
| Veoveo | U; not integrated | U | U | U |
| RUTUBE official embed | D SDK; not integrated; prior metadata request failed | U | U | U terms / external embed |
| TMDB | D metadata, not media source | No VOD | U live | Prior documented metadata terms |
| Wikimedia Commons | V exact public-domain file ID + 30 FFmpeg decoded frames, no Flick/Lampa movie mapping | 1 independent diagnostic sample; 0 new VOD coverage proven | V 3 requests, one trial below | $0 verified sample; no new adapter |
| Local generated fixture | V L5 native Lampa Chromium, 320×180 | test only | V controlled playback/recovery | $0 |
| Online MOD | Removed third-party launch, reference only | U | U | N/A |
| Cinema | Removed third-party launch, reference only | U | U | N/A |
| Showy | U; not integrated | U | U | U |
| Filmix | D dynamic label/alias only | U | U | U |
| HDrezka / Rezka | D dynamic label/alias only | U | U | U |
| Vibix | D dynamic label/alias only | U | U | U |
| VK Video | D dynamic label/alias only | U | U | U |
| Lumex | Historical reference; U standalone live | U | U | U |
| Kinobase | Historical reference; U standalone live | U | U | U |
| Collaps | Historical reference; U standalone live | U | U | U |
| CDNMovies | Historical reference; U standalone live | U | U | U |
| Zetflix | Historical reference; U standalone live | U | U | U |
| FanCDN | Historical reference; U standalone live | U | U | U |
| FanSerials | Historical reference; U standalone live | U | U | U |
| VideoSeed | Historical reference; U standalone live | U | U | U |
| RedHeadSound | Historical reference; U standalone live | U | U | U |
| AniLibria | Historical reference; U standalone live | U | U | U |
| AniLibria.top | Historical reference; U standalone live | U | U | U |
| AnimeLib | Historical reference; U standalone live | U | U | U |
| Kodik | Historical reference; U standalone live | U | U | U |
| Alloha | Historical reference; U standalone live | U | U | U |
| KinoPub | Historical reference; U standalone live | U | U | U |

No provider-specific code added on the basis of names alone. Stage 6 repeated `python tests/authorized-source.py` successfully: Commons pageid 181913874, verified public domain and silent WebM, actual API metadata HTTP 200 6684 ms; independent page ID HTTP 200 2838 ms; 4 MiB media range HTTP 206 4107 ms, VP8 4096×2160, 30 FFmpeg frames decoded 4619 ms including transfer/probe. Single trial, independent of Lampa; not a new working movie/series provider. No protected audiovisual content requested. No p50/p95 based on one observation.


Final Stage 6 status: controlled playback implementation/regression PASS, full stage BLOCKED by no confirmed additional permitted provider with movie/series identity mapping, and unchanged real external playback/cross-stream timeline/codec limitations. Actual external silent public-domain transport + independent FFmpeg repeated PASS; not Flick/Lampa playback. Main unchanged. Test build immutable SHA 21b0383f7e28c7c46046331a9ccfb70d38785fdd, blob 4619acb71f1a12289c3604108d2e4f3c0f282cf5. Revert by reinstalling Stage 5 functional 75f55d19c4700587cf74aba06dcefe012a232ca1, without force-pushing main. Stage 7 not started.

## Stage 6.1 — research branch, new directory evidence; actual catalog expansion not established (2026-12-27)
Parent c501c3888b6d033070911da45eb76965dd99a8cd; v0.3.0 bundle unchanged. See PROVIDERS.md, COVERAGE.md, PROVIDER_RESEARCH.md and research/6.1. Reproduced 14/21/21/11/21 directory counts and 13/20/20/10/20 auto admission; 26 observed labels, 25 eligible. Exact same set for two unrelated movies, so not content coverage. Filmix guard excludes cross-host plaintext route, intentionally not bypassed. 7 movie/10 TV extra advertised labels with KP, second default host 7x403/1 timeout; externalids endpoint not verified. Controlled actual startDiscovery ignored late IMDb callback. 126 metadata cards, 12 TVmaze episode pilot exact; real silent public-domain short film Commons exact ID + 90 decoded frames outside Flick, LoC feature API 403. No new confirmed Flick L4/L5 provider, permission/real coverage still BLOCKED. No changes to search/UI/player, no next stage started.

After the pilot, supplemental TVmaze metadata checks verified S1E1 for 25/27 TV corpus cards (remaining 2 UNKNOWN/FAILED: Interns (TV series), Sklifosovsky (TV series)). See episode-results.json and episode-controls.json. No media tested.

## Stage 6.2 — 0.3.1 candidate, not main
See research/6.2/RESULTS.md, DEVICE_CHECK.md, metadata-pilot.json. Immediate discovery + bounded late ID enrichment, positive exact-ID cache, independent optional Wikidata metadata, re-enumerate changed parameter signatures without duplicate requests, local opt-in diagnostic JSON. 15/15 exact metadata claims in live batch (HTTP200 4678ms, ACAO *). No new confirmed L4/L5 VOD providers and no verified real coverage gain. Runtime Mac/TV, full live source probes and competitor comparison BLOCKED/UNTESTED. Production budgets unchanged; synthetic scheduler 2/3/4 slots checked 13/19/20 of 20. Local ES5/build and pure/fixture diagnostics pass. Browser local missing; CI branch requested. Do not treat metadata or L0 as media success.

Stage 6.2 CI 52055578808 PASS: 34 browser scenarios, 41 regression executions / 97 assertions, 0 target/harness/uncaught errors. Functional SHA 70da53a704d110e6ab696f6e90cb9740b40bf841. Supplemental RUTUBE official Mosfilm feature exact title + public oEmbed L1 verified (one pilot card); isolated POC only, no production enablement, L4/L5 UNKNOWN. Mac device diagnostics and actual coverage still BLOCKED. See research/6.2/RESULTS.md.
