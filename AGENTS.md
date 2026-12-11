# AGENTS.md

Гайд для агента (и людей), которые будут развивать эту болванку под конкретный геймтон.

## Что это

Каркас бота для геймтонов DatsTeam на TypeScript/Node. Три обязательных блока уже есть:

1. инициализация (`src/config.ts`, `src/logger.ts`, `src/index.ts`);
2. периодический опрос расписания (`src/core/scheduler.ts`);
3. игровой цикл (`src/core/gameLoop.ts`).

Связка — `src/core/orchestrator.ts`. Реального API пока нет, поэтому по умолчанию
используется `MockAdapter` (`DRY_RUN=true`).

## Золотые правила

- **Не плодить рантайм-зависимости.** Используется встроенный `fetch` и `node:*`. Девы: `typescript`, `tsx`, `@types/node`.
- **ESM + NodeNext.** `package.json` с `"type": "module"`. Во всех относительных импортах указывать `.js` (даже для `.ts`-исходников).
- **Логирование только через `Logger`**, не через `console.*` (кроме фатального `main().catch`).
- **Не ломать границы расширения.** Работа с сетью — только в `api/`; механики — только в `game/`; оркестрация — в `core/`.
- **`AbortSignal` обязателен** для всех сетевых/ожидающих операций: остановка должна быть быстрой.
- **Никаких магических чисел в логике.** Все умолчания (интервалы, таймауты, лимиты, пути, mock-тайминги) — константы `DEFAULT_*` в `src/constants.ts`. Значения из API (`tickRemainMs`, `tick`, `duration`, `startAt/endAt`) приходят в рантайме через `GameAdapter` и приоритетнее констант; константы — только фолбэк.
- **Не добавлять `unref()`** на таймер планировщика — он специально держит процесс живым.
- Перед завершением задачи: `npm run typecheck` должен проходить без ошибок.

## Карта файлов

| Файл                      | Ответственность                                                        |
| ------------------------- | --------------------------------------------------------------------- |
| `src/index.ts`            | сборка зависимостей, выбор адаптера/стратегии, SIGINT/SIGTERM           |
| `src/config.ts`           | чтение `.env`, типизированный `Config`, валидация                      |
| `src/constants.ts`        | все умолчания (интервалы, таймауты, пути эндпоинтов, mock-тайминги)     |
| `src/logger.ts`           | уровни `debug/info/warn/error`, JSON-строки, `child(bindings)`         |
| `src/api/types.ts`        | `GameAdapter`, `GameState`, `Action`, `RoundInfo`                      |
| `src/api/http.ts`         | `HttpClient` + `ApiError`, таймауты, retry/backoff                     |
| `src/api/mockAdapter.ts`  | offline-«двойник» `GameAdapter` (в процессе, без сети; не HTTP-сервер) |
| `src/api/restAdapter.ts`  | шаблон REST-адаптера: `getRounds/getState/sendAction`, маппинг раундов |
| `src/core/scheduler.ts`   | `RoundScheduler`: опрос, поиск активного раунда, `onRoundStart/End`    |
| `src/core/gameLoop.ts`    | `GameLoop`: тик-луп, пейсинг, лимит ошибок, `GameLoopHooks`            |
| `src/core/orchestrator.ts`| запуск/остановка цикла по событиям расписания                          |
| `src/game/strategy.ts`    | интерфейс `Strategy` + `NoopStrategy`/`RandomStrategy`                 |
| `src/game/registry.ts`    | реестр стратегий: `registerStrategy` / `createStrategy`               |
| `src/utils/time.ts`       | `sleep(ms, signal)`, `computeBackoff`                                  |
| `src/utils/async.ts`      | `withTimeout`, `toErrorMessage`                                        |

## Рецепты

### Подключить реальный API
1. Посмотреть нужные эндпоинты в `docs/api-notes.md`.
2. Реализовать `GameAdapter` (или настроить `RestAdapter.endpoints` и `toRoundInfo`).
3. В `src/index.ts` → `buildAdapter()` вернуть новый адаптер для `dryRun=false`.
4. Авторизацию задать в `HttpClient.defaultHeaders` (имя заголовка — `API_KEY_HEADER`).

### Добавить механику
1. Новый класс `implements Strategy` в `src/game/` (или рядом в своей папке).
2. `registerStrategy("name", () => new MyStrategy())` в `src/game/registry.ts`.
3. Запуск: `STRATEGY=name npm run dev`.

Нужна логика вне `decide` — используйте хуки `GameLoopHooks` (`onTickStart`, `onTickEnd`, `onError`).

### Добавить настройку
1. Поле в `Config` (`src/config.ts`).
2. Значение по умолчанию — константа `DEFAULT_*` в `src/constants.ts`.
3. Разбор через `str/int/bool` в `loadConfig()` с этой константой.
4. Строка в `.env.example` и таблица в `README.md`.

## Команды и проверка

```bash
npm install
npm run dev        # запуск (по умолчанию MockAdapter)
npm run typecheck  # обязательная проверка перед завершением
npm run build      # компиляция в dist/
```

Быстрая проверка, что всё живо:

```bash
DRY_RUN=true ROUNDS_POLL_INTERVAL_MS=1000 TICK_INTERVAL_MS=700 npm start
```

Ожидаемо в логах: `Раунд активен` → `Старт игрового цикла` → `Игровой цикл запущен` → по `Ctrl+C` → `Завершено`.

## Подводные камни

- **Пейсинг тика.** Если адаптер отдаёт `tickRemainMs`, оно приоритетнее `TICK_INTERVAL_MS`. После действия цикл ждёт `остаток тика + TICK_SAFETY_MARGIN_MS`, чтобы не делать несколько действий в одном тике.
- **Единицы `duration` в расписании.** В `RestAdapter` `duration` трактуется как секунды и умножается на 1000. Проверьте по спеке конкретного геймтона.
- **Конец раунда.** `GameLoop` завершается, если `state.active === false`, либо когда планировщик прислал `onRoundEnd`.
- **Ошибки сети.** `HttpClient` ретраит 5xx/429/сетевые ошибки с backoff; 4xx — не ретраит.
- **`MockAdapter` — не сервер.** Это внутрипроцессная реализация `GameAdapter` с генерацией данных на лету (по умолчанию: раунд 15 с, пауза 5 с, старт через 3 с, тик 1 с, скользящее окно). Сети/токена не требует. Тайминги задаются опциями конструктора в `buildAdapter()`. Меняешь `DRY_RUN=false` — тот же код идёт через `RestAdapter`.
- **Тесты** в текущем объёме не добавлялись (по договорённости). При добавлении — используйте встроенный `node:test` (`node --import tsx --test`), без новых зависимостей.

## Референсы API

- Snake3D OpenAPI: `https://games.datsteam.dev/openapi/3338e4e6-f9d0-4f18-86ec-c72fcd3a8c17/openapi.yml`
- DatsBlack OpenAPI: `https://gamethon.datsteam.dev/DatsBlack/documentation/openapi.json`
- Конспект и маппинг: `docs/api-notes.md`
