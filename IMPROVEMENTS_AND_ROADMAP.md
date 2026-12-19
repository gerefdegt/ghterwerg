# Что добавить и по какому приоритету улучшать

## 1. Приоритетность по бизнес-ценности

### P0 — обязательные вещи для реального использования

#### 1. Безопасность ключей и восстановление данных

Сейчас всё уже хорошо по уровню хранения `.osin`, но пользовательский опыт по ключу очень слабый.

Нужно добавить:

- экспорт ключа `app.key` в безопасный файл;
- импорт ключа в другую установку;
- явное уведомление “восстановление без ключа невозможно”;
- предупреждение при первом запуске по безопасности данных;
- автоматическое создание резервной копии ключа в безопасном месте.

#### 2. Модель достоверности данных

Это критично для OSINT.

Нужно добавить:

- поле `confidence` у узла/связи;
- статусы: verified / suspected / unverified / contradictory;
- `source` / `sourceType` / `sourceUrl`;
- возможность привязать источник к сущности или связи;
- отметку “данные были получены автоматически / вручную / из файла / из веб-источника”.

#### 3. Обновлённый onboarding

Пользователь должен понимать, как начать работу в приложении.

Нужны сценарии:

- “создать первый проект”;
- “добавить сущность”;
- “добавить источник”;
- “сохранить кейс”;
- “восстановить проект после перезапуска”.

#### 4. Наполнение real-world import flows

Сейчас проект чувствует себя как “ручной граф-редактор”, а не как исследовательская рабочая среда.

Нужно добавить:

- CSV import;
- JSON import;
- XML/GraphML import;
- PDF/data extraction presets;
- spreadsheet-like bulk addition.

---

### P1 — важные функциональные улучшения

#### 5. Timeline / временная ось

Очень полезно для расследований и анализа событий.

Нужно:

- у всех сущностей дата/время;
- временная линейка;
- фильтр по датам;
- выделение событий по периодам.

#### 6. Версионность и история изменений

Плюс для работы как на solo, так и в команде.

Нужно:

- versioning холста;
- автоснимки;
- compare current / previous;
- возможность восстановить состояние по снимку.

#### 7. Расширенная работа с вложениями

- OCR для изображений;
- PDF extraction;
- text indexing;
- автопривязка документов к сущностям;
- отображение exif + extracted text in a combined panel.

#### 8. Better graph analytics

- clustering;
- centrality;
- highlight strong connections;
- subgraph filtering;
- node/edge “importance score”.

---

### P2 — стратегически сильные идеи

#### 9. Case templates

Шаблоны для типовых расследований:

- person investigation;
- company network;
- financial flow map;
- incident timeline;
- asset footprint map.

#### 10. Collaboration

Потенциал очень большой, если проект станет командным tool.

Нужно добавить:

- project share;
- read-only mode;
- reviewer comments;
- evidence tagging;
- comments on nodes/edges.

#### 11. Smart recommendations

- “возможная связь между X и Y”; 
- “здесь есть непроверенные факты”;
- “судя по дате, этот узел связан с событием”.

#### 12. Case brief / report builder

- генерация отчёта по проекту;
- структурированный вывод для клиента или коллег;
- export in doc/report format.

---

## 2. Какие конкретно функции стоит добавить в первую очередь

### Блок A: главный пользовательский опыт

- видимость “source + confidence + last updated” у каждого элемента;
- автосоздание event timeline;
- подсветка подозрительных/недостоверных данных;
- простое импортирование CSV/JSON;
- UI-командный центр для “добавить источник, проверить, экспортировать”.

### Блок B: надёжность данных

- key backup/restore; 
- version history; 
- project integrity checks; 
- snapshot compare; 
- integrity warnings before close.

### Блок C: аналитика

- centrality score;
- relationship strength;
- cluster detection;
- filtered graph views;
- timeline analysis views.

---

## 3. Какие улучшения улучшат “идею продукта”

### 3.1. “Это не только редактор, а исследовательская среда”

Нужно выделить продуктовую позицию:

- Research workspace
- Graph-based evidence management
- Local case vault with trust tracking

### 3.2. Единая модель сущности

Каждый узел должен иметь курируемую структуру:

- id;
- type;
- name;
- aliases;
- confidence;
- source;
- createdAt;
- updatedAt;
- notes;
- attachments;
- relations;
- tags.

### 3.3. Чёткая логика “что является фактом, что предположением”

Очень важная вещь. Без неё приложение превращается в красивую запись гипотез, а не в инструмент расследования.

---

## 4. Что можно улучшить в архитектуре без переделки всего проекта

### 4.1. Разделить `app.js` на модули

Нужно выделить:

- graph-core.js
- node-actions.js
- edge-actions.js
- metadata-panel.js
- export-actions.js
- attachment-actions.js
- case-manager.js
- search-filter.js

### 4.2. Дополнить структуру `S` и модельом workspace

В `state.js` уже есть `S`, но можно добавить:

- `activeWorkspace`;
- `projectMeta`;
- `labels` / taxonomy;
- `confidencePolicy`;
- `history`;
- `favorites` / pinned entities.

### 4.3. Ввести strict rules для UI

- все данные проходят validation before render;
- методы возвращают нормализованные структуры;
- UI не должен быть единственным источником правды.

---

## 5. Рекомендуемая дорожная карта

### Этап 1 — Stabilization (1–2 месяца)

- backup key flow;
- onboarding;
- trust/confidence model;
- end-to-end QA;
- better local recovery warnings;
- cleanup of edge-case UI flows.

### Этап 2 — Research productivity (2–4 месяца)

- timeline;
- import/export formats;
- versioning;
- source attachments and metadata panels;
- layout improvements and graph overview tools.

### Этап 3 — Product intelligence (4–6 месяцев)

- graph analytics;
- clustering;
- relationships importance scoring;
- case templates;
- report generation.

### Этап 4 — Team workflows (6+ месяцев)

- collaboration;
- shareable cases;
- comments and reviews;
- project-level access control;
- richer data governance.

---

## 6. Итог

Если смотреть на продукт как на локальный инструмент для исследования данных, то у него уже есть сильная база. Но чтобы выйти из “MVP/alpha” состояния, ему надо закрыть четыре вещи:

1. доверие к данным;
2. безопасное и понятное хранение;
3. import / workflow clarity;
4. analysis features beyond graph drawing.

Именно по этим направлениям стоит двигаться дальше.
