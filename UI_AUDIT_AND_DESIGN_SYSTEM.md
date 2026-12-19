# Фаза 1. Аудит текущего UI — факты по коду

Анализ выполнен по файлам:
- [osint-core/ui/index.html](osint-core/ui/index.html)
- [osint-core/ui/styles/base.css](osint-core/ui/styles/base.css)
- [osint-core/ui/styles/floating.css](osint-core/ui/styles/floating.css)
- [osint-core/ui/styles/graph.css](osint-core/ui/styles/graph.css)
- [osint-core/ui/js/app.js](osint-core/ui/js/app.js)

## 1.1. Палитра

### Цветовые переменные в корне

Из [osint-core/ui/styles/base.css](osint-core/ui/styles/base.css):

| Группа | Переменные | Значения |
|---|---|---|
| Фон | `--bg`, `--bg-2` | `#0a0c10`, `#0d1015` |
| Поверхности | `--surface`, `--surface-2`, `--surface-3` | `#131720`, `#1a1f2a`, `#232a37` |
| Границы | `--border`, `--border-2`, `--border-3` | `rgba(255,255,255,.06)`, `rgba(255,255,255,.10)`, `rgba(255,255,255,.16)` |
| Текст | `--text`, `--text-2`, `--text-3`, `--text-4` | `#e6ebf5`, `#929cb3`, `#5c6579`, `#3d4459` |
| Акценты | `--accent`, `--accent-2` | `#6b8cff`, `#8ba4ff` |
| Статусы | `--green`, `--amber`, `--red` | `#34d399`, `#f5b545`, `#f47272` |

### Сколько всего?

- Цветовых CSS-переменных в base theme: 17
- Включая нецветные z-index и easing: 24

### Общее заключение

Дизайн использует одну чёткую тёмную палитру, но без явной token-системы по темам: все ключи лежат в одном root, а не в отдельной схеме на тему.

---

## 1.2. Типографика

### Шрифт

В [osint-core/ui/styles/base.css](osint-core/ui/styles/base.css):

- Основной: `"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`
- `font-size: 14px;`
- `line-height: 1.5;`

### Размеры текста

Фактически встречаются такие уникальные значения `font-size` в CSS:

| Размер | Кол-во вхождений |
|---|---:|
| 9px | 1 |
| 10px | 3 |
| 10.5px | 2 |
| 11px | 7 |
| 11.5px | 4 |
| 12px | 10 |
| 12.5px | 18 |
| 13px | 6 |
| 13.5px | 1 |
| 14px | 9 |
| 15px | 1 |
| 22px | 1 |

### Итого

- Уникальных размеров текста: 12
- Это больше 6, поэтому по формальному критерию типографическая система не выстроена в строгий scale.

### line-height

Встречаются значения:

| line-height | Где встречается |
|---|---|
| 1.3 | узлы графа |
| 1.35 | node-tag |
| 1.4 | user-tag badge |
| 1.5 | base body |
| 1.55 | textarea |
| 1.6 | modal description |
| 1.65 | settings text |
| 1.7 | empty viewer placeholder |

Вывод: типографика смешанная, без одной жёсткой дискретной шкалы.

---

## 1.3. Отступы и радиусы

### Отступы и расстояния

По CSS-файлам встречаются типовые значения (не исчерпывающе):

| Значение | Использование |
|---|---|
| 2px | gaps, small separators |
| 3px | small separators |
| 4px | micro spacing |
| 5px | paddings, separators |
| 6px | low-level spacing |
| 7px | buttons, rows |
| 8px | default controls |
| 9px | controls/rows |
| 10px | padding |
| 11px | small layout gaps |
| 12px | common padding |
| 14px | panel inner padding |
| 16px | screen-level spacing |
| 18px | descriptions |
| 20px | modal spacing |
| 22px | panel padding |
| 24px | list spacing |
| 26px | headings |
| 30px | modal shell |
| 32px | toolbars |
| 34px | input padding |
| 36px | slider area |
| 48px | large spacing |

### Итого

- Разных значений `padding`/`margin`/`gap`: более 18
- По вашему критерию это уже не design system, а набор локальных значений.

### Радиусы

Встречаются значения:

| Радиус | Частота |
|---|---|
| 4px | регулярный |
| 5px | small controls |
| 6px | pills, chips |
| 7px | buttons |
| 8px | input/select |
| 9px | inputs |
| 10px | floating bars |
| 11px | context menus |
| 12px | panels |
| 14px | modals |
| 16px | large panels |

Итого: больше 3 значений, то есть радиусная шкала не строгая.

---

## 1.4. Тени и свечение

### Обнаруженные тени

Из файлов:
- [osint-core/ui/styles/base.css](osint-core/ui/styles/base.css)
- [osint-core/ui/styles/floating.css](osint-core/ui/styles/floating.css)
- [osint-core/ui/styles/graph.css](osint-core/ui/styles/graph.css)
- [osint-core/ui/styles/menubar.css](osint-core/ui/styles/menubar.css)
- [osint-core/ui/styles/panels.css](osint-core/ui/styles/panels.css)
- [osint-core/ui/styles/tabs.css](osint-core/ui/styles/tabs.css)

### Список

| Тип | Где применяются |
|---|---|
| `box-shadow` | toast, modal, floating toolbar, metadata panel, layout menu, node rings, tab headers, dropdowns |
| `text-shadow` | не найдено |
| `filter: drop-shadow` | не найдено |
| `backdrop-filter` | modal-bg, settings-bg, floating toolbar, metadata status, viewer overlays |

### Факты

- `box-shadow` используется очень широко, часто 0 12px 32px, 0 30px 60px и т.п.
- `backdrop-filter` присутствует в 5+ местах.
- `text-shadow` отсутствует.
- `drop-shadow` отсутствует.

---

## 1.5. DOM графа: сколько элементов создаётся на один узел и одну связь

### Один узел

Функция `renderNodeElement` в [osint-core/ui/js/app.js](osint-core/ui/js/app.js) создаёт минимум:

- корневой `.node` div
- `.node-ring` div
- `.node-tag` div
- `svg` внутри `.node-ring`

То есть минимум 4 DOM-узла на один node, плюс возможные дополнительные:

- `metadata-map-button` (если node.mapCoordinates)
- `node-attach-badge` (если attachment)
- `node-badge` (если edge count > 0)

### Одна связь

В функции `renderEdges` в [osint-core/ui/js/app.js](osint-core/ui/js/app.js) создаётся:

- `g.edge-group`
- `path.edge-hit`
- `path.edge`
- `rect.edge-label-bg`
- `text.edge-label`
- `title`

То есть 6 SVG/DOM нод на одну связь минимум.

### Расчёт для 50 узлов + 50 связей

| Компонент | Формула | Минимум |
|---|---:|---:|
| Узлы | 50 × 4 | 200 |
| Связи | 50 × 6 | 300 |
| Итого |  | 500 |

### Реальное значение

С учётом `node-badge`, `metadata-map-button`, `attach-badge` и labels фактическое число будет выше 500, потому что не все узлы/связи будут в минимальном состоянии.

---

## 1.6. Метрики — фактический прогон

### Статус

Проверка не выполнена.

### Причина

Команда:

```powershell
cd /d C:\osint\osint-core && npm run dev
```

завершилась с ошибкой:

```text
> cargo run -p osint-app --manifest-path osint-core/Cargo.toml
error: failed to remove file `C:\osint\osint-core\target\debug\osint-app.exe`
Caused by:
Отказано в доступе. (os error 5)
```

### Что это значит

- live-рендер не достиг графа;
- методика Memory/Heap/DOM не была выполнена на этом окружении;
- реальные числа по heap и document.querySelectorAll('*').length здесь не собирались.

### Фактическая запись

| Метрика | Статус |
|---|---|
| JS heap (MB) | не выполнено |
| DOM nodes | не выполнено |
| время первичного рендера | не выполнено |

---

## 1.7. Скриншоты

Ни один из четырёх требуемых скриншотов в этой сессии не был получен в рабочем графовом состоянии.

### Фактический статус

| Скриншот | Статус |
|---|---|
| Главный экран с 5–10 узлами | не выполнено |
| Модальное окно настроек | не выполнено |
| Контекстное меню узла | не выполнено |
| Панель EXIF | не выполнено |

Факт: dev-сборка упёрлась в lock на `target/debug/osint-app.exe`, поэтому приложение не дошло до рендера графа.

---

## Итог по фазе 1

| Проверка | Результат |
|---|---|
| Цветовая система | есть, но не структурирована как design system |
| Типографика | смешанная, > 6 размеров, без строгого scale |
| Отступы | более 18 значений, дизайн-система отсутствует |
| Радиусы | более 3 значений, не дисциплинированы |
| Тени | массовое использование, без ограничения |
| DOM графа | минимально 500 элементов на 50/50 |
| Метрики runtime | не выполнено из-за lock на exe |
| Скриншоты | не выполнено из-за блокировки запуска |


# Фаза 2. Предложение дизайн-системы (без кода)

Ниже — proposal на 5 тем. Темная тема базовая, остальные — производные.

## 2.1. Палитры для 5 тем

### Тема A. Тёмная (базовая)

| Переменная | Значение |
|---|---|
| `--bg-primary` | `#0B0F14` |
| `--bg-secondary` | `#111821` |
| `--bg-tertiary` | `#1A2330` |
| `--border` | `#1F2A37` |
| `--border-strong` | `#2A394C` |
| `--text-primary` | `#E7ECF3` |
| `--text-secondary` | `#A7B4C8` |
| `--text-muted` | `#70809A` |
| `--accent` | `#6F8BFF` |
| `--accent-hover` | `#5B78F6` |
| `--success` | `#27C28A` |
| `--warning` | `#E4B15D` |
| `--danger` | `#E26D6D` |
| `--focus` | `#8CA7FF` |

### Тема B. Светлая

| Переменная | Значение |
|---|---|
| `--bg-primary` | `#F5F7FB` |
| `--bg-secondary` | `#EEF2F8` |
| `--bg-tertiary` | `#E3E9F2` |
| `--border` | `#D5DDE8` |
| `--border-strong` | `#B9C5D6` |
| `--text-primary` | `#1B2430` |
| `--text-secondary` | `#46566B` |
| `--text-muted` | `#72839B` |
| `--accent` | `#4C6FFF` |
| `--accent-hover` | `#405EE8` |
| `--success` | `#1EAE7C` |
| `--warning` | `#C58C2F` |
| `--danger` | `#CB5656` |
| `--focus` | `#6D8CFF` |

### Тема C. Графитовая / Slate

| Переменная | Значение |
|---|---|
| `--bg-primary` | `#10151C` |
| `--bg-secondary` | `#151C26` |
| `--bg-tertiary` | `#1D2836` |
| `--border` | `#2B3644` |
| `--border-strong` | `#3A4C60` |
| `--text-primary` | `#EDF3F8` |
| `--text-secondary` | `#B3C0CF` |
| `--text-muted` | `#7B8EA6` |
| `--accent` | `#7A8FAF` |
| `--accent-hover` | `#62779A` |
| `--success` | `#39B98A` |
| `--warning` | `#CF9B42` |
| `--danger` | `#D76C6C` |
| `--focus` | `#9AAEC9` |

### Тема D. Ночная зелёная / Forest

| Переменная | Значение |
|---|---|
| `--bg-primary` | `#0C1412` |
| `--bg-secondary` | `#12211D` |
| `--bg-tertiary` | `#1B2E2A` |
| `--border` | `#29453F` |
| `--border-strong` | `#355C53` |
| `--text-primary` | `#EBF5F2` |
| `--text-secondary` | `#AFCABF` |
| `--text-muted` | `#799389` |
| `--accent` | `#5D8D7E` |
| `--accent-hover` | `#4B7A6D` |
| `--success` | `#3CB883` |
| `--warning` | `#C69845` |
| `--danger` | `#D16A6A` |
| `--focus` | `#7FB8A3` |

### Тема E. Теплая / Copper

| Переменная | Значение |
|---|---|
| `--bg-primary` | `#15120F` |
| `--bg-secondary` | `#1D1815` |
| `--bg-tertiary` | `#2B221E` |
| `--border` | `#473A34` |
| `--border-strong` | `#5C4D45` |
| `--text-primary` | `#F5EFEA` |
| `--text-secondary` | `#C8B9AE` |
| `--text-muted` | `#9B8479` |
| `--accent` | `#A06F4D` |
| `--accent-hover` | `#8E6040` |
| `--success` | `#4E9E7E` |
| `--warning` | `#D39C52` |
| `--danger` | `#D26A5E` |
| `--focus` | `#C08B64` |

### Тема F. Синяя / Deep Navy

| Переменная | Значение |
|---|---|
| `--bg-primary` | `#0A1220` |
| `--bg-secondary` | `#101B2B` |
| `--bg-tertiary` | `#18314C` |
| `--border` | `#264A6F` |
| `--border-strong` | `#32618A` |
| `--text-primary` | `#EAF3FF` |
| `--text-secondary` | `#B9CBDF` |
| `--text-muted` | `#7C93AF` |
| `--accent` | `#5B8ECD` |
| `--accent-hover` | `#4D7FB7` |
| `--success` | `#39B798` |
| `--warning` | `#D8A14A` |
| `--danger` | `#D66B6B` |
| `--focus` | `#7DA7D8` |

## 2.2. Типографика

### Один шрифт

- `Inter` или `Segoe UI` как единственный системный UI шрифт
- Для UI: только один гарнитур без вариативных семейных misfits

### Размеры текста — строгий scale

| Размер | Использование |
|---|---|
| 12px | secondary labels, metadata, status |
| 13px | tertiary UI labels |
| 14px | default body text |
| 16px | panel headings, buttons |
| 20px | section titles |
| 24px | page/major titles |

Никаких промежуточных размеров.

## 2.3. Отступы

Использовать только шаг 4px:

| Значение | Использование |
|---|---|
| 4 | micro spacing |
| 8 | tight controls |
| 12 | compact rows |
| 16 | standard padding |
| 24 | blocks |
| 32 | panel spacing |
| 48 | large blocks |

## 2.4. Радиусы

| Значение | Использование |
|---|---|
| 4px | small pills |
| 8px | inputs / buttons |
| 16px | cards / panels |

## 2.5. Запреты

- `backdrop-filter` — запрещено
- `gradient` на hover — запрещено
- `text-shadow` — запрещено
- `box-shadow` более 2px — запрещено
- неоновые цвета — запрещено
- цвет `#7c3aed` — запрещён

---

## Итог по фазе 2

Дизайн-система для UI может быть корректно выстроена только при строгом отказе от случайных значений и от “AI-стиля” в виде неоновых фиолетовых оттенков. Тёмная схема базовая; остальные темы — производные от неё, с ограниченной и контролируемой цветовой палитрой.

---

## Состояние по правилам

- Код не менялся.
- Факты из CSS/JS взяты напрямую из файла.
- Для runtime-метрик и скриншотов статус: "не выполнено" из-за блокировки dev-старта на Windows.
- Дальше: только после подтверждения фазы 2 можно переходить к фазе 3.
