# Болванка бота для геймтонов DatsTeam

Универсальный каркас на TypeScript/Node для участия в геймтонах DatsTeam.
Внутри — минимальная, но готовая к расширению структура из трёх частей:

1. **Инициализация** — загрузка `.env`, валидация конфига, логгер, HTTP-клиент, выбор адаптера и стратегии.
2. **Периодический опрос расписания** — `RoundScheduler` регулярно запрашивает список раундов, определяет активный раунд и эмитит события `start`/`end`.
3. **Игровой цикл** — `GameLoop` каждый тик получает состояние, спрашивает стратегию, отправляет действие и ждёт следующий тик.

Каркас не привязан к конкретному API. Всё легковстраиваемое крутится вокруг двух интерфейсов:
`GameAdapter` (сеть/API) и `Strategy` (механики). По умолчанию работает **offline** на `MockAdapter` — без токена и сети.

## Требования

- Node.js **20+** (проверено на 24)
- npm

## Быстрый старт

```bash
npm install
npm run dev
```

Без `.env` запускается в `DRY_RUN`: встроенный `MockAdapter` симулирует раунды и тики,
планировщик сам «находит» активный раунд и запускает игровой цикл. В логах видно:
`Раунд активен → Старт игрового цикла → тики → Ctrl+C → graceful shutdown`.

Скопируйте `.env.example` в `.env`, чтобы менять параметры:

```bash
cp .env.example .env
```

## Команды

| Команда             | Что делает                              |
| ------------------- | --------------------------------------- |
| `npm run dev`       | запуск с автоперезагрузкой (`tsx watch`) |
| `npm start`         | обычный запуск                          |
| `npm run build`     | компиляция в `dist/` (`tsc`)            |
| `npm run typecheck` | проверка типов без эмита                |

## Как это работает

```
index.ts
  └─ loadConfig() → createLogger() → buildAdapter() → createStrategy()
       └─ Orchestrator
            ├─ RoundScheduler (опрос расписания каждые N мс)
            │     └─ onRoundStart / onRoundEnd
            └─ GameLoop (запускается на активный раунд)
                  └─ getState → strategy.decide → sendAction → sleep до конца тика
```

- Планировщик не падает на ошибках сети: транспорт (`HttpClient`) сам делает retry + backoff,
  а `RoundScheduler` логирует сбой и продолжает опрос.
- `GameLoop` останавливается при завершении раунда, по сигналу `SIGINT`/`SIGTERM` или после
  лимита ошибок подряд. Пейсинг опирается на `tickRemainMs` из состояния (если адаптер его отдаёт),
  иначе — на `TICK_INTERVAL_MS`.

## Структура

```
src/
  index.ts              точка входа: инициализация и graceful shutdown
  config.ts             разбор .env (мини-dotenv) и валидация
  constants.ts          все умолчания/константы в одном месте
  logger.ts             структурированный логгер (JSON-строки)
  api/
    types.ts            GameAdapter, GameState, Action, RoundInfo
    http.ts             fetch-обёртка: baseURL, авторизация, таймаут, retry+backoff
    mockAdapter.ts      симулятор раундов/тиков для DRY_RUN
    restAdapter.ts      шаблон REST-адаптера (пути и маппинг настраиваются)
  core/
    scheduler.ts        RoundScheduler — периодический опрос расписания
    gameLoop.ts         GameLoop — тик-луп с пейсингом и хуками
    orchestrator.ts     связка scheduler + gameLoop + жизненный цикл
  game/
    strategy.ts         интерфейс Strategy + noop/random примеры
    registry.ts         registerStrategy/createStrategy — реестр механик
  utils/
    time.ts             sleep, computeBackoff
    async.ts            withTimeout, toErrorMessage
```

## Конфигурация

Все параметры читаются из `process.env` (и опционально из `.env`). Значения по умолчанию
(когда переменная не задана) вынесены в `src/constants.ts` — правьте их там, а не в коде разбора.

| Переменная                | По умолчанию               | Назначение                                         |
| ------------------------- | -------------------------- | -------------------------------------------------- |
| `DRY_RUN`                 | `true`                     | работа без сети на `MockAdapter`                   |
| `API_BASE_URL`            | `https://games.datsteam.dev` | базовый URL API                                  |
| `API_KEY`                 | —                          | токен (обязателен при `DRY_RUN=false`)             |
| `API_KEY_HEADER`          | `X-Auth-Token`             | имя заголовка авторизации                          |
| `ROUNDS_POLL_INTERVAL_MS` | `5000`                     | период опроса расписания, мс                       |
| `TICK_INTERVAL_MS`        | `1000`                     | целевой интервал тика, если сервер не шлёт `tickRemainMs` |
| `TICK_SAFETY_MARGIN_MS`   | `100`                      | запас, который добавляем после конца тика          |
| `REQUEST_TIMEOUT_MS`      | `10000`                    | таймаут одного HTTP-запроса                        |
| `HTTP_RETRIES`            | `3`                        | повторы при сетевых ошибках / 5xx                  |
| `LOG_LEVEL`               | `info`                     | `debug` / `info` / `warn` / `error`                |
| `STRATEGY`                | `noop`                     | имя зарегистрированной стратегии                   |

### Константы vs значения из API

Есть два разных источника чисел, не путайте их:

- **`src/constants.ts`** — статические умолчания/фолбэки: интервалы, таймауты, лимиты,
  пути эндпоинтов, тайминги `MockAdapter`. Это значения «на случай, если ничего не задано».
  Меняете поведение по умолчанию — правите только здесь (и/или `.env`), не хардкодите числа в логике.
- **Данные из API в рантайме** — приходят через `GameAdapter` в `GameState`/`RoundInfo`:
  `tickRemainMs`, `tick`, `startAt/endAt`, `duration` и т. п. Они **приоритетнее** констант:
  например, пейсинг тика берёт `tickRemainMs`, а `TICK_INTERVAL_MS` — лишь fallback.

Итог: `constants.ts` — это дефолты, а реальные параметры игры приходят из ответов API и
переопределяют их во время работы.

## Подключение реального API

1. Реализуйте `GameAdapter` (`src/api/types.ts`):
   ```ts
   interface GameAdapter {
     readonly name: string;
     getRounds(signal?: AbortSignal): Promise<RoundInfo[]>;
     getState(signal?: AbortSignal): Promise<GameState>;
     sendAction(action: Action, signal?: AbortSignal): Promise<void>;
   }
   ```
2. Либо адаптируйте шаблон `RestAdapter`: поменяйте `endpoints` и маппинг в `toRoundInfo`.
3. В `src/index.ts` в `buildAdapter()` верните свой адаптер при `dryRun=false`.
4. Если формат состояния/действия другой — расширьте `GameState`/`Action` в `api/types.ts`.

Авторизация задаётся в `HttpClient` через `defaultHeaders`; имя заголовка настраивается
через `API_KEY_HEADER` (`X-Auth-Token` для Snake3D, `X-API-Key` для DatsBlack).

## Как добавить механику

1. Опишите класс, реализующий `Strategy` (`src/game/strategy.ts`):
   ```ts
   export class MyStrategy implements Strategy {
     readonly name = "my";
     decide(state: GameState): Action {
       return { direction: [1, 0, 0] };
     }
   }
   ```
2. Зарегистрируйте в `src/game/registry.ts`:
   ```ts
   registerStrategy("my", () => new MyStrategy());
   ```
3. Запустите с `STRATEGY=my`.

Дополнительную логику (логирование, метрики, память между тиками) можно встраивать
через хуки `GameLoopHooks` (`onTickStart`, `onTickEnd`, `onError`) без правки ядра.

## Offline-режим (DRY_RUN)

`MockAdapter` — это **не HTTP-сервер и не мок ответов боевого API**, а внутрипроцессная
заглушка, реализующая тот же интерфейс `GameAdapter`. Сетевых запросов нет, токен не нужен;
данные генерируются на лету в памяти.

Что он возвращает (значения по умолчанию, меняются через опции конструктора):

- `getRounds()` — «бесконечное» расписание: раунд длится `15 с`, пауза между раундами `5 с`,
  первый стартует через `3 с`. Отдаётся скользящее окно раундов вокруг текущего времени
  со статусами `pending/active/finished`.
- `getState()` — синтетическое состояние: `tick` (шаг `1 с` внутри раунда), `tickRemainMs`,
  `active: true/false`, имя текущего раунда.
- `sendAction()` — ничего никуда не шлёт, только считает действия и изредка пишет в `debug`-лог.

Этого достаточно, чтобы отлаживать планировщик, пейсинг и стратегии полностью без сети.
Когда появится реальный API — переключи `DRY_RUN=false`, и вместо `MockAdapter`
подставится `RestAdapter` (через `HttpClient`). `MockAdapter` при этом остаётся полезен
как локальный «двойник» и как эталон контракта `GameAdapter`.

## Материалы прошлых геймтонов

- Snake3D API: `https://games.datsteam.dev/openapi/3338e4e6-f9d0-4f18-86ec-c72fcd3a8c17/openapi.yml`
- DatsBlack (ReDoc): `https://gamethon.datsteam.dev/DatsBlack/documentation/index.html`
  (спека: `.../documentation/openapi.json`)
- Краткий конспект эндпоинтов и схем: см. `docs/api-notes.md`.
