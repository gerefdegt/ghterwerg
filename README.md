# OSINT Graph Studio

Desktop-приложение для локального построения графов в Tauri v2, Rust и vanilla JavaScript.

## Активная реализация

Единственный поддерживаемый продуктовый workspace расположен в `osint-core/`:

- `ui/` — интерфейс графа, canvas, nodes, edges, attachments и export.
- `crates/osint-app/` — Tauri entrypoint и минимальный IPC surface.
- `crates/osint-ui/` — Rust commands для encrypted files, attachments, exports и window controls.
- `crates/osint-storage/` — authoritative `.osin` v3 container: AES-256-GCM with an authenticated 20-byte header and a local 32-byte app key.
- `crates/osint-osint/` — experimental providers, не подключённые к приложению и не зарегистрированные в его IPC.

`src-tauri/` — legacy implementation; не использовать для сборки продукта и не писать через неё новые `.osin` файлы. Она оставлена временно для исторической миграции; отдельные команды и формат из неё не являются частью active workflow.

## Разработка

Требуются Rust stable, Node.js и Tauri v2 системные требования для Windows.

- `npm run dev` — запуск active app.
- `npm run build` — release compile.
- `npm run bundle` — Tauri installer bundle.
- `npm test` — Rust workspace tests.
- `npm run test:ui` — UI recovery/state tests.
- `npm run clippy` — strict Clippy.

Эквивалентные команды Cargo запускаются с `osint-core/Cargo.toml`.

## Сохранность данных

- `.osin` — бинарный зашифрованный container v3. Пользовательский пароль не запрашивается.
- При первом сохранении/открытии приложение создаёт случайный 32-байтовый ключ в `app_local_data_dir()/app.key`; заголовок `OSIN | version | flags | nonce` целиком authenticated как AES-GCM additional authenticated data.
- Файлы v3 зависят от локального ключа установки. Не удаляйте `app.key`; перенос `.osin` на другую установку без безопасного переноса ключа невозможен. На Unix права ключа ограничиваются `0600`.
- Формат v2 несовместим с v3 и не импортируется автоматически.
- Размер `.osin` ограничен 100 MiB; размер одного attachment — 25 MiB.
- Attachments хранятся под случайными UUID в application-local-data. Graph/recovery snapshots в localStorage содержат ссылки, metadata и graph data, но не attachment bytes, абсолютные paths или пароли.
- Если браузерное локальное хранилище недоступно/переполнено, интерфейс показывает ошибку recovery-save. Локальные graph snapshot данные не шифруются отдельно; на shared/untrusted Windows account не сохраняйте чувствительные случаи, пока не настроено шифрование recovery storage на уровне ОС.
- Старые plaintext JSON `.osin` не открываются текущим безопасным open flow. Создайте encrypted файл заново только после отдельной доверенной миграции; не открывайте старый JSON как зашифрованный контейнер.

## Providers

OSINT enrichment временно отключён: нет кнопок/настроек provider в UI и нет зарегистрированных provider IPC commands. Никакие внешние lookups не входят в основной workflow. Rust provider crate остаётся экспериментальным исходным кодом, но active app от него не зависит.

## Security posture / ограничения

- Tauri capability выдаёт только оконные drag permission; filesystem доступ из frontend и global Tauri object отключены. User-selected file dialogs/storage выполняются Rust commands.
- CSP задан в Tauri config; production DevTools disabled.
- `.osin` graph schema проверяет version, IDs, размеры, координаты, связи, attachments и SHA-256.
- Exported reports и явно выбранные пользователем attachment exports остаются plaintext по назначению.
- `src-tauri/` legacy code и сторонние scripts не входят в active binary, однако до их отдельного удаления их не следует запускать как продукт.

## Поддерживаемые экспорты

PNG, SVG, PDF и GraphML сохраняются через native file dialog и allowlist Rust command. Экспортные файлы не шифруются автоматически."# ghterwerg" 
