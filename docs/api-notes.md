# Заметки по API прошлых геймтонов

Реального API пока нет. Ниже — конспект двух прошлых геймтонов, чтобы быстро вспомнить
форматы и маппинг при подключении нового. Источники — публичные OpenAPI-спеки DatsTeam.

## Snake3D (игра «DatsNewWay»)

- Base URL: `https://games.datsteam.dev`
- Авторизация: заголовок `X-Auth-Token`
- Спека: `https://games.datsteam.dev/openapi/3338e4e6-f9d0-4f18-86ec-c72fcd3a8c17/openapi.yml`
- Стиль: реального времени, по тикам. Действие и наблюдение совмещены в одном запросе.

### Эндпоинты

| Метод | Путь          | Назначение                                                      |
| ----- | ------------- | --------------------------------------------------------------- |
| GET   | `/api/rounds` | расписание раундов                                              |
| POST  | `/api/move`   | отправить ходы змеек и получить состояние тика                  |
| GET   | `/api/logs`   | логи игрока                                                     |
| GET   | `/stats`      | статистика (достижения, игроки, реалмы)                         |

### Ключевые схемы

`RoundListResponse` → `{ eventId, now, rounds: RoundResponse[] }`,
`RoundResponse` → `{ name, startAt, endAt, duration, status, repeat }`.

`POST /api/move` тело — `command.Player` → `{ snakes: [{ id, direction: [x,y,z] }] }`.
Ответ — `dto.MoveResponse`:

```
mapSize:   [x, y, z]
turn:      number
tickRemainMs: number      // остаток текущего тика
snakes:    view.Snake[]   // свои змейки: id, geometry, direction, status, ...
enemies:   view.Enemy[]
food:      view.Food[]    // { c:[x,y,z], points, type }
specialFood: { golden, suspicious }
fences:    number[][]
points:    number
name:      string
reviveTimeoutSec: number
```

`view.Snake.status`: `alive | dead`. Координаты — XYZ, направление — вектор.
Карта трактуется как `mapSize`, змейки — `geometry` (массив клеток).

### Маппинг под каркас

- `getRounds()` → `GET /api/rounds`, `rounds[]` → `RoundInfo` (`startAt/endAt` — ISO-строки,
  `duration` — секунды, умножать на 1000 при необходимости).
- `getState()` + `sendAction()` удобно объединить в адаптере: `POST /api/move` возвращает
  новое состояние — то есть `getState` может отдавать последний ответ, а `sendAction`
  выполнять `/api/move`.

## DatsBlack (пираты / Санта)

- Base URL: `https://datsblack.datsteam.dev`
- Авторизация: заголовок `X-API-Key`
- Спека: `https://gamethon.datsteam.dev/DatsBlack/documentation/openapi.json`
- Стиль: пошаговый REST, тик ≈ 3 секунды. Нет эндпоинта расписания.
  Команды обрабатываются в конце тика.

### Эндпоинты

| Метод | Путь                          | Назначение                       |
| ----- | ----------------------------- | -------------------------------- |
| GET   | `/api/map`                    | карта (ссылка `mapUrl`)          |
| GET   | `/api/scan`                   | состояние: свои и враги, зона    |
| POST  | `/api/longScan`               | дальнее сканирование точки       |
| POST  | `/api/shipCommand`            | команды кораблям                 |
| POST  | `/api/deathMatch/registration`| регистрация на deathmatch        |
| POST  | `/api/deathMatch/exitBattle`  | выход из боя                     |
| POST  | `/api/royalBattle/registration`| регистрация на battle royale    |

### Ключевые схемы

`ScanResponse` → `{ scan: Scan, success, errors }`,
`Scan` → `{ myShips: MyShip[], enemyShips: EnemyShip[], zone?: Zone, tick }`.

`ShipsCommands` → `{ ships: ShipCommand[] }`,
`ShipCommand` → `{ id, changeSpeed?, rotate? (-90|90), cannonShoot? { x, y } }`.

`MyShip` → `{ id, x, y, size, hp, maxHp, direction, speed, maxSpeed, minSpeed,
maxChangeSpeed, cannonCooldown, cannonCooldownLeft, cannonRadius, scanRadius,
cannonShootSuccessCount }`.

`EnemyShip` → `{ x, y, hp, maxHp, size, direction, speed }`.
`Zone` (battle royale) → `{ x, y, radius }`.

### Маппинг под каркас

- Расписания нет: вместо `RoundScheduler` по `/rounds` можно считать раунд активным
  по времени (или по успешной регистрации), либо добавить собственный источник расписания.
- `getState()` → `GET /api/scan`.
- `sendAction()` → `POST /api/shipCommand` с `{ ships: [...] }`.
- `duration` в расписаниях (если появится) — уточнять единицы по спеке.

## Общие наблюдения

- У Snake3D авторизация `X-Auth-Token`, у DatsBlack — `X-API-Key`. Поэтому в каркасе
  имя заголовка вынесено в `API_KEY_HEADER`.
- Тик задаётся сервером: используйте `tickRemainMs`/`tick`, не фиксированный sleep.
- Ответы почти всегда оборачиваются `{ success, errors[] }` — проверяйте `success`.
