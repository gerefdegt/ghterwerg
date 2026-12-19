import {
    applyCrop,
    closeCrop,
    closeViewer,
    getDataUri,
    getViewerNode,
    isAttachable,
    isImageAttachment,
    openCropDialog,
    openViewer,
    pickAttachment,
    resetCrop,
    saveAttachmentAs,
} from "./attachments.js";
import {
    EMAP,
    ENTITIES,
    GROUP_ORDER,
    ICONS,
    SVGNS,
    clamp,
    stableBend,
} from "./config.js";
import { toUserMessage } from "./error-utils.js";
import {
    buildGraphmlString,
    buildPdfBytes,
    buildSvgString,
    rasterizeToJpeg,
    rasterizeToPng,
} from "./export.js";
import {
    animateLayout,
    layoutCircular,
    layoutCluster,
    layoutForceCompact,
    layoutForceDirected,
    layoutGrid,
    layoutHierarchical,
    layoutRadial,
} from "./layout.js";
import { buildMetadataGraph } from "./metadata-graph.js";
import {
    S,
    commitActive,
    flushState,
    getActive,
    getLastActiveKey,
    loadState,
    markDirty,
    saveState,
    setRenderTabsCallback,
    syncActive,
    validateCanvasSnapshot,
} from "./state.js";

const tauriInvoke = (command, args = {}) =>
  window.__TAURI_INTERNALS__.invoke(command, args);

// ============ CONSTANTS ============
const GRID_SIZE = 16;
const UNDO_LIMIT = 60;
const AUTOSAVE_MS = 60_000;
const WATCHDOG_MS = 2500;
const WATCHDOG_AGE = 5000;

// ============ INJECTED CSS ============
(function injectCss() {
  if (document.getElementById("osint-app-extra-css")) return;
  const css = `
    .cmd-palette-bg { position: fixed; inset: 0; background: rgba(0,0,0,.5); z-index: 10000; display: flex; align-items: flex-start; justify-content: center; padding-top: 15vh; backdrop-filter: blur(4px); }
    .cmd-palette { width: 560px; max-width: 90vw; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; box-shadow: 0 20px 60px rgba(0,0,0,.6); overflow: hidden; }
    .cmd-palette input { width: 100%; padding: 16px 20px; background: transparent; border: 0; outline: none; color: var(--text); font-size: 15px; border-bottom: 1px solid var(--border); box-sizing: border-box; }
    .cmd-palette-list { max-height: 380px; overflow-y: auto; padding: 6px; }
    .cmd-palette-item { padding: 9px 12px; border-radius: 7px; cursor: pointer; display: flex; justify-content: space-between; align-items: center; font-size: 13px; color: var(--text); }
    .cmd-palette-item.active { background: rgba(107,140,255,.15); color: #fff; }
    .cmd-palette-item.disabled { opacity: .4; cursor: default; }
    .cmd-palette-hint { font-size: 11px; color: var(--text-3); padding: 6px 12px; border-top: 1px solid var(--border); display: flex; gap: 8px; align-items: center; }
    .cmd-palette-hint kbd { background: rgba(255,255,255,.08); padding: 2px 6px; border-radius: 4px; font-size: 10px; }
    .cmd-palette-empty { padding: 30px; text-align: center; color: var(--text-3); font-size: 12px; }
    .cmd-palette-label { flex: 1; }
    .node.focus-dim { opacity: 0.15; filter: grayscale(0.8); transition: opacity .2s; pointer-events: none; }
    .edge-group.focus-dim { opacity: 0.08; transition: opacity .2s; }
    .node.search-hit .node-ring { box-shadow: 0 0 0 3px #f5b545, 0 0 20px rgba(245,181,69,.4) !important; }
    .edge-group.search-hit .edge { stroke: #f5b545 !important; stroke-width: 3 !important; }
    .node-hover-tip { position: fixed; z-index: 9999; background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; font-size: 12px; color: var(--text); box-shadow: 0 8px 24px rgba(0,0,0,.5); pointer-events: none; max-width: 280px; }
    .node-tip-title { font-weight: 600; margin-bottom: 4px; color: #8ba4ff; }
    .node-tip-data { opacity: .9; word-break: break-word; margin-bottom: 4px; }
    .node-tip-meta { opacity: .5; font-size: 11px; }
    .node-badge { position: absolute; top: -6px; right: -6px; min-width: 16px; height: 16px; padding: 0 4px; border-radius: 8px; background: var(--accent); color: #fff; font-size: 10px; font-weight: 600; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 6px rgba(0,0,0,.4); box-sizing: border-box; pointer-events: none; }
    .quick-create { position: fixed; z-index: 9999; background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 6px; box-shadow: 0 12px 36px rgba(0,0,0,.55); min-width: 200px; max-height: 380px; overflow-y: auto; }
    .quick-create-item { display: flex; gap: 10px; align-items: center; padding: 7px 10px; background: transparent; border: 0; color: var(--text); font-size: 12.5px; cursor: pointer; border-radius: 6px; width: 100%; text-align: left; font-family: inherit; }
    .quick-create-item:hover { background: rgba(107,140,255,.15); }
    .quick-create-icon { width: 16px; height: 16px; display: inline-flex; flex-shrink: 0; }
    .quick-create-icon svg { width: 100%; height: 100%; stroke: currentColor; fill: none; stroke-width: 1.8; }
    .canvas-search { position: fixed; top: 60px; left: 50%; transform: translateX(-50%); z-index: 9999; background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 8px 12px; box-shadow: 0 8px 24px rgba(0,0,0,.5); display: flex; gap: 8px; align-items: center; min-width: 340px; }
    .canvas-search input { background: transparent; border: 0; outline: none; color: var(--text); font-size: 13px; flex: 1; font-family: inherit; }
    .canvas-search-count { font-size: 11px; color: var(--text-3); white-space: nowrap; }
    .canvas-search-close { background: transparent; border: 0; color: var(--text-3); font-size: 18px; cursor: pointer; line-height: 1; padding: 0 4px; }
    .canvas-search-close:hover { color: var(--text); }
    .tab-drop-indicator { position: absolute; width: 2px; background: var(--accent); border-radius: 1px; box-shadow: 0 0 6px var(--accent); pointer-events: none; z-index: 100; display: none; }
    .tab.dragging { opacity: .35; }
    .layout-menu-item { display: flex; justify-content: space-between; align-items: center; gap: 12px; width: 100%; padding: 8px 12px; background: transparent; border: 0; color: var(--text); font-size: 12.5px; font-family: inherit; text-align: left; cursor: pointer; border-radius: 6px; transition: background .12s; }
    .layout-menu-item:hover { background: rgba(107,140,255,.15); }
    .layout-menu-label { font-weight: 500; }
    .layout-menu-hint { font-size: 10.5px; color: var(--text-3); }
    .export-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 16px 0 4px; }
    .export-card { display: flex; align-items: center; gap: 14px; padding: 14px 16px; border-radius: 10px; background: rgba(255,255,255,.025); border: 1px solid var(--border); cursor: pointer; transition: all .15s; text-align: left; font-family: inherit; color: var(--text); width: 100%; }
    .export-card:hover { background: rgba(107,140,255,.09); border-color: rgba(107,140,255,.35); transform: translateY(-1px); box-shadow: 0 6px 18px rgba(107,140,255,.12); }
    .export-card-icon { width: 40px; height: 40px; display: grid; place-items: center; border-radius: 10px; background: rgba(107,140,255,.14); color: var(--accent-2); flex-shrink: 0; }
    .export-card-icon svg { width: 22px; height: 22px; stroke: currentColor; fill: none; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
    .export-card-title { font-size: 13px; font-weight: 600; color: var(--text); margin-bottom: 3px; }
    .export-card-desc { font-size: 11px; color: var(--text-3); }
    .export-dest { display: flex; flex-direction: column; gap: 8px; margin: 16px 0 4px; }
    .export-dest-opt { display: flex; align-items: flex-start; gap: 12px; padding: 12px 14px; border-radius: 10px; background: rgba(255,255,255,.025); border: 1px solid var(--border); cursor: pointer; transition: all .15s; }
    .export-dest-opt:hover { background: rgba(255,255,255,.04); }
    .export-dest-opt.active { background: rgba(107,140,255,.08); border-color: rgba(107,140,255,.4); }
    .export-dest-opt input[type="radio"] { appearance: none; width: 16px; height: 16px; border-radius: 50%; border: 2px solid var(--text-3); margin-top: 2px; flex-shrink: 0; position: relative; cursor: pointer; transition: border-color .15s; }
    .export-dest-opt input[type="radio"]:checked { border-color: var(--accent); }
    .export-dest-opt input[type="radio"]:checked::after { content: ""; position: absolute; inset: 3px; border-radius: 50%; background: var(--accent); }
    .export-dest-body { flex: 1; min-width: 0; }
    .export-dest-title { font-size: 13px; font-weight: 600; color: var(--text); margin-bottom: 3px; }
    .export-dest-hint { font-size: 11.5px; color: var(--text-3); word-break: break-all; }
    .settings-path-row { display: flex; gap: 8px; align-items: center; max-width: 560px; }
    .settings-path-row input { flex: 1; padding: 9px 12px; border-radius: 8px; background: rgba(255,255,255,.03); border: 1px solid var(--border); color: var(--text); font-size: 12.5px; outline: none; cursor: default; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  `;
  const style = document.createElement("style");
  style.id = "osint-app-extra-css";
  style.textContent = css;
  document.head.appendChild(style);
})();

// ============ I18N ============
const I18N = {
  ru: {
    "menu.file": "Файл",
    "menu.view": "Вид",
    "menu.help": "Справка",
    "win.min": "Свернуть",
    "win.max": "Развернуть",
    "win.close": "Закрыть",
    "file.create": "Создать холст",
    "file.open": "Открыть…",
    "file.save": "Сохранить",
    "file.saveAs": "Сохранить как…",
    "file.closeTab": "Закрыть холст",
    "file.quit": "Выход",
    "edit.clear": "Очистить холст",
    "edit.deleteNode": "Удалить выбранное",
    "view.fit": "Показать всё",
    "view.zoomIn": "Приблизить",
    "view.zoomOut": "Отдалить",
    "view.zoomReset": "Масштаб 100%",
    "help.hotkeys": "Горячие клавиши",
    "help.Settings": "Настройки",
    "sidebar.entities": "Сущности",
    "sidebar.search": "Поиск…",
    "empty.title": "Холст пуст",
    "empty.hint1": "Откройте меню и перетащите сущность,",
    "empty.hint2": "чтобы начать построение графа",
    "status.nodes": "Узлов:",
    "status.edges": "Связей:",
    "status.confirmed": "Подтв.:",
    "status.question": "Вопрос:",
    "databar.placeholder": "Введите данные",
    "ctx.title": "Состояние связи",
    "ctx.confirm": "Подтверждено",
    "ctx.question": "Под вопросом",
    "ctx.default": "Без статуса",
    "ctx.label": "Добавить метку",
    "ctx.labelEdit": "Изменить метку…",
    "ctx.reverse": "Развернуть",
    "ctx.delete": "Удалить связь",
    "tool.zoomIn": "Приблизить (Ctrl +)",
    "tool.zoomOut": "Отдалить (Ctrl −)",
    "tool.zoomReset": "100% (Ctrl 0)",
    "tool.fit": "Показать всё (F)",
    "tool.save": "Сохранить (Ctrl+S)",
    "tool.open": "Открыть (Ctrl+O)",
    "tool.clear": "Очистить холст",
    "tool.export": "Экспорт (Ctrl+E)",
    "tool.layout": "Упорядочить (Ctrl+L)",
    "viewer.saveAs": "Сохранить как…",
    "crop.title": "Обрезать изображение",
    "crop.hint": "Потяните мышью, чтобы выбрать область",
    "crop.reset": "Сбросить",
    "common.cancel": "Отмена",
    "common.save": "Сохранить",
    "common.ok": "OK",
    "common.apply": "Применить",
    "common.close": "Закрыть",
    "common.yes": "Да",
    "common.no": "Нет",
    "settings.title": "Настройки",
    "settings.general": "Общее",
    "settings.style": "Стиль",
    "settings.hotkeys": "Горячие клавиши",
    "settings.about": "Информация",
    "settings.lang.title": "Язык интерфейса",
    "settings.lang.desc": "Выберите язык интерфейса",
    "settings.font.title": "Размер шрифта",
    "settings.font.desc": "Ctrl+Alt+колесо на любом тексте",
    "settings.fontFamily.title": "Шрифт",
    "settings.fontFamily.desc": "Семейство шрифтов интерфейса",
    "settings.anim.title": "Анимации",
    "settings.anim.desc": "Плавные переходы",
    "settings.anim.toggle": "Включить анимации",
    "settings.theme.title": "Тема",
    "settings.theme.desc": "Стиль интерфейса",
    "settings.accent.title": "Акцентный цвет",
    "settings.accent.desc": "Цвет выделений",
    "settings.blur.title": "Прозрачность",
    "settings.blur.desc": "Размытие фона панелей",
    "settings.saveDir.title": "Папка сохранения",
    "settings.saveDir.desc":
      "Куда сохранять .osin-файлы и экспортированные отчёты",
    "settings.saveDir.default": "По умолчанию (Документы)",
    "settings.saveDir.pick": "Обзор…",
    "settings.saveDir.reset": "Сбросить",
    "settings.hotkeys.desc": "Все комбинации клавиш",
    "settings.hotkeys.infoTitle": "Быстрая смена размера шрифта",
    "settings.hotkeys.infoText": "Ctrl+Alt+колесо на любом тексте.",
    "settings.about.program": "Программа",
    "settings.about.version": "Версия",
    "settings.about.author": "Автор",
    "settings.about.contact": "Связь",
    "modal.saveChanges.title": "Сохранить изменения?",
    "modal.saveChanges.msg": "Холст «{name}» не сохранён. Сохранить?",
    "modal.saveChanges.discard": "Не сохранять",
    "modal.clear.title": "Очистить холст?",
    "modal.clear.msg": "Все узлы и связи будут удалены.",
    "modal.clear.ok": "Очистить",
    "modal.renameCanvas.title": "Переименовать холст",
    "modal.renameCanvas.msg": "Введите новое имя холста",
    "modal.renameNode.title": "Переименовать узел",
    "modal.renameNode.msg": "Введите новое имя для этого узла",
    "modal.edgeLabel.title": "Метка связи",
    "modal.edgeLabel.msg": "Введите подпись, которая появится на связи",
    "modal.edgeLabel.placeholder": "Например: «звонил», «работал в»",
    "modal.newCanvas.title": "Новый холст",
    "modal.newCanvas.msg": "Введите название.",
    "modal.newCanvas.placeholder": "Например: Дело №1234",
    "modal.newCanvas.ok": "Создать",
    "modal.saveAs.title": "Сохранить как…",
    "modal.saveAs.msg": "Имя файла и папка.",
    "modal.saveAs.fileNamePlaceholder": "Название файла",
    "modal.saveAs.folderPlaceholder": "Папка не выбрана",
    "modal.saveAs.browse": "Обзор…",
    "input.namePlaceholder": "Имя",
    "toast.saved": "Сохранено",
    "toast.savedToDocs": "Сохранено в проект",
    "toast.savedAs": "Сохранено: {name}.osin",
    "toast.opened": "Открыто: {name}",
    "toast.errorSave": "Ошибка сохранения: {err}",
    "toast.errorOpen": "Ошибка открытия: {err}",
    "file.saveError": "Не удалось сохранить файл",
    "toast.canvasCreated": "Холст создан",
    "toast.canvasCleared": "Холст очищен",
    "toast.nodeCopied": "Скопировано",
    "toast.copyError": "Не удалось скопировать",
    "toast.nodesDeleted": "Удалено узлов: {n}",
    "toast.edgeDeleted": "Связь удалена",
    "toast.edgeConfirmed": "Связь подтверждена",
    "toast.edgeQuestion": "Связь под вопросом",
    "toast.edgeDefault": "Статус сброшен",
    "toast.edgeLabelSaved": "Метка сохранена",
    "toast.edgeLabelRemoved": "Метка удалена",
    "toast.edgeReversed": "Направление изменено",
    "toast.edgeExists": "Связь уже существует",
    "toast.fileAttached": "Файл прикреплён",
    "toast.fileSaved": "Файл сохранён",
    "toast.fileError": "Ошибка чтения файла",
    "toast.attachmentRemoved": "Вложение удалено",
    "toast.imageCropped": "Изображение обрезано",
    "toast.folderError": "Ошибка выбора папки",
    "toast.chooseFolder": "Выберите папку",
    "toast.noCanvas": "Нет активного холста",
    "toast.fontSize": "Размер шрифта: {v}%",
    "toast.exporting": "Экспорт…",
    "toast.exported": "Сохранено: {path}",
    "toast.exportError": "Ошибка экспорта: {err}",
    "toast.exportEmpty": "Холст пуст",
    "nodeMenu.open": "Открыть",
    "nodeMenu.saveAs": "Сохранить как…",
    "nodeMenu.replace": "Заменить файл…",
    "nodeMenu.crop": "Обрезать",
    "nodeMenu.detach": "Удалить вложение",
    "nodeMenu.attach": "Прикрепить файл…",
    "nodeMenu.rename": "Переименовать",
    "nodeMenu.metadata": "Узнать информацию о фотографии",
    "metadata.copyTag": "Копировать значение",
    "nodeMenu.duplicate": "Дублировать",
    "nodeMenu.delete": "Удалить",
    "toast.undone": "Отменено",
    "toast.redone": "Повторено",
    "toast.nothingToUndo": "Нечего отменять",
    "toast.selected": "Выделено: {n}",
    "toast.pasted": "Вставлено узлов: {n}",
    "export.title": "Экспорт графа",
    "export.subtitle": "Выберите формат файла",
    "export.where": "Куда сохранить файл?",
    "export.toDocuments": "В Документы",
    "export.toMyFolder": "В мою папку",
    "export.pickFolder": "Выбрать папку…",
    "export.noFolder": "Папка не выбрана",
    "export.ok": "Экспорт",
    "export.card.png": "Высокое качество, 4×",
    "export.card.svg": "Векторный, редактируемый",
    "export.card.pdf": "Для печати и отправки",
    "export.card.graphml": "Для Gephi / yEd / Cytoscape",

    "layout.title": "Упорядочить граф",
    "layout.force": "Силовая (Force-directed)",
    "layout.force.hint": "Классика Maltego",
    "layout.forceCompact": "Силовая (компактная)",
    "layout.forceCompact.hint": "Центр + ограничение по вьюпорту",
    "layout.hierarchical": "Иерархическая",
    "layout.hierarchical.hint": "Уровни сверху вниз",
    "layout.hierarchicalHorizontal": "Иерархическая (слева направо)",
    "layout.hierarchicalHorizontal.hint": "Уровни слева направо",
    "layout.radial": "Радиальная",
    "layout.radial.hint": "Кольца вокруг центра",
    "layout.circular": "Круговая",
    "layout.circular.hint": "Узлы вокруг центра",
    "layout.grid": "Сетка",
    "layout.grid.hint": "Ровные ряды",
    "layout.cluster": "Кластерная",
    "layout.cluster.hint": "Группировка по типам",
    "layout.group.tree": "Дерево",
    "layout.group.radial": "Радиальные",
    "layout.group.force": "Силовые",
    "layout.group.other": "Прочее",
    "edgeKind.derived_from": "извлечено из",
    "edgeKind.captured_by": "снято на",
    "edgeKind.captured_at": "снято",
    "edgeKind.shot_with": "параметры съёмки",
    "edgeKind.has_property": "свойство",
    "edgeKind.located_at": "локация",
    "tags.exif": "EXIF",
    "tags.empty": "Тегов пока нет",
    "toast.layouting": "Упорядочивание…",
    "toast.layoutDone": "Готово",
    "toast.layoutFewNodes": "Слишком мало узлов для раскладки",

    "hotkey.commandPalette": "Командная палитра",
    "hotkey.export": "Экспорт…",
    "hotkey.layout": "Упорядочить",
    "hotkey.open": "Открыть .osin",
    "hotkey.save": "Сохранить",
    "hotkey.saveAs": "Сохранить как",
    "hotkey.create": "Создать холст",
    "hotkey.closeTab": "Закрыть холст",
    "hotkey.clear": "Очистить холст",
    "hotkey.undo": "Отменить",
    "hotkey.redo": "Повторить",
    "hotkey.selectAll": "Выделить всё",
    "hotkey.copy": "Копировать",
    "hotkey.paste": "Вставить",
    "hotkey.duplicate": "Дублировать",
    "hotkey.search": "Поиск на холсте",
    "hotkey.focus": "Режим фокуса",
    "hotkey.fitSelection": "Показать выделенное",
    "hotkey.snapGrid": "Привязка к сетке",
    "hotkey.rubberBand": "Рамка выделения",
    "hotkey.multiSelect": "Мультивыбор",
    "hotkey.addToSelection": "Добавить к выделению",
    "hotkey.quickCreate": "Быстрое создание",
    "hotkey.zoomIn": "Приблизить",
    "hotkey.zoomOut": "Отдалить",
    "hotkey.zoomReset": "Масштаб 100%",
    "hotkey.fitAll": "Показать всё",
    "hotkey.deleteSelected": "Удалить выделенное",
    "hotkey.cancelClose": "Отмена / закрыть",
    "hotkey.hotkeys": "Горячие клавиши",
  },
  en: {
    "menu.file": "File",
    "menu.view": "View",
    "menu.help": "Help",
    "win.min": "Minimize",
    "win.max": "Maximize",
    "win.close": "Close",
    "file.create": "New canvas",
    "file.open": "Open…",
    "file.save": "Save",
    "file.saveAs": "Save As…",
    "file.closeTab": "Close canvas",
    "file.quit": "Quit",
    "edit.clear": "Clear canvas",
    "edit.deleteNode": "Delete selected",
    "view.fit": "Fit to view",
    "view.zoomIn": "Zoom in",
    "view.zoomOut": "Zoom out",
    "view.zoomReset": "Zoom 100%",
    "help.hotkeys": "Hotkeys",
    "help.Settings": "Settings",
    "sidebar.entities": "Entities",
    "sidebar.search": "Search…",
    "empty.title": "Canvas is empty",
    "empty.hint1": "Drag an entity here",
    "empty.hint2": "to start building the graph",
    "status.nodes": "Nodes:",
    "status.edges": "Edges:",
    "status.confirmed": "Confirmed:",
    "status.question": "Question:",
    "databar.placeholder": "Enter data",
    "ctx.title": "Edge state",
    "ctx.confirm": "Confirmed",
    "ctx.question": "Under question",
    "ctx.default": "No status",
    "ctx.label": "Add label",
    "ctx.labelEdit": "Edit label…",
    "ctx.reverse": "Reverse",
    "ctx.delete": "Delete edge",
    "tool.zoomIn": "Zoom in (Ctrl +)",
    "tool.zoomOut": "Zoom out (Ctrl −)",
    "tool.zoomReset": "100% (Ctrl 0)",
    "tool.fit": "Fit to view (F)",
    "tool.save": "Save (Ctrl+S)",
    "tool.open": "Open (Ctrl+O)",
    "tool.clear": "Clear canvas",
    "tool.export": "Export (Ctrl+E)",
    "tool.layout": "Arrange (Ctrl+L)",
    "viewer.saveAs": "Save As…",
    "crop.title": "Crop image",
    "crop.hint": "Drag to select area",
    "crop.reset": "Reset",
    "common.cancel": "Cancel",
    "common.save": "Save",
    "common.ok": "OK",
    "common.apply": "Apply",
    "common.close": "Close",
    "common.yes": "Yes",
    "common.no": "No",
    "settings.title": "Settings",
    "settings.general": "General",
    "settings.style": "Style",
    "settings.hotkeys": "Hotkeys",
    "settings.about": "About",
    "settings.lang.title": "Interface language",
    "settings.lang.desc": "Choose the language",
    "settings.font.title": "Font size",
    "settings.font.desc": "Ctrl+Alt+wheel on any text",
    "settings.fontFamily.title": "Font",
    "settings.fontFamily.desc": "Interface font family",
    "settings.anim.title": "Animations",
    "settings.anim.desc": "Smooth transitions",
    "settings.anim.toggle": "Enable animations",
    "settings.theme.title": "Theme",
    "settings.theme.desc": "Interface style",
    "settings.accent.title": "Accent color",
    "settings.accent.desc": "Highlight color",
    "settings.blur.title": "Transparency",
    "settings.blur.desc": "Panel background blur",
    "settings.saveDir.title": "Save directory",
    "settings.saveDir.desc": "Where to store .osin files and exports",
    "settings.saveDir.default": "Default (Documents)",
    "settings.saveDir.pick": "Browse…",
    "settings.saveDir.reset": "Reset",
    "settings.hotkeys.desc": "All shortcuts",
    "settings.hotkeys.infoTitle": "Quick font size change",
    "settings.hotkeys.infoText": "Ctrl+Alt+wheel on any text.",
    "settings.about.program": "Program",
    "settings.about.version": "Version",
    "settings.about.author": "Author",
    "settings.about.contact": "Contact",
    "modal.saveChanges.title": "Save changes?",
    "modal.saveChanges.msg": 'Canvas "{name}" is not saved. Save?',
    "modal.saveChanges.discard": "Discard",
    "modal.clear.title": "Clear canvas?",
    "modal.clear.msg": "All nodes and edges will be deleted.",
    "modal.clear.ok": "Clear",
    "modal.renameCanvas.title": "Rename canvas",
    "modal.renameCanvas.msg": "Enter new canvas name",
    "modal.renameNode.title": "Rename node",
    "modal.renameNode.msg": "Enter new node name",
    "modal.edgeLabel.title": "Edge label",
    "modal.edgeLabel.msg": "Enter label text",
    "modal.edgeLabel.placeholder": 'e.g. "called", "worked at"',
    "modal.newCanvas.title": "New canvas",
    "modal.newCanvas.msg": "Enter a name.",
    "modal.newCanvas.placeholder": "e.g. Case #1234",
    "modal.newCanvas.ok": "Create",
    "modal.saveAs.title": "Save As…",
    "modal.saveAs.msg": "File name and folder.",
    "modal.saveAs.fileNamePlaceholder": "File name",
    "modal.saveAs.folderPlaceholder": "No folder",
    "modal.saveAs.browse": "Browse…",
    "input.namePlaceholder": "Name",
    "toast.saved": "Saved",
    "toast.savedToDocs": "Saved to project",
    "toast.savedAs": "Saved: {name}.osin",
    "toast.opened": "Opened: {name}",
    "toast.errorSave": "Save error: {err}",
    "toast.errorOpen": "Open error: {err}",
    "file.saveError": "Could not save the file",
    "toast.canvasCreated": "Canvas created",
    "toast.canvasCleared": "Canvas cleared",
    "toast.nodeCopied": "Copied",
    "toast.copyError": "Could not copy",
    "toast.nodesDeleted": "Deleted nodes: {n}",
    "toast.edgeDeleted": "Edge deleted",
    "toast.edgeConfirmed": "Edge confirmed",
    "toast.edgeQuestion": "Edge under question",
    "toast.edgeDefault": "Status reset",
    "toast.edgeLabelSaved": "Label saved",
    "toast.edgeLabelRemoved": "Label removed",
    "toast.edgeReversed": "Direction reversed",
    "toast.edgeExists": "Edge already exists",
    "toast.fileAttached": "File attached",
    "toast.fileSaved": "File saved",
    "toast.fileError": "Read error",
    "toast.attachmentRemoved": "Attachment removed",
    "toast.imageCropped": "Image cropped",
    "toast.folderError": "Folder error",
    "toast.chooseFolder": "Choose a folder",
    "toast.noCanvas": "No active canvas",
    "toast.fontSize": "Font size: {v}%",
    "toast.exporting": "Exporting…",
    "toast.exported": "Saved: {path}",
    "toast.exportError": "Export error: {err}",
    "toast.exportEmpty": "Canvas is empty",
    "nodeMenu.open": "Open",
    "nodeMenu.saveAs": "Save As…",
    "nodeMenu.replace": "Replace file…",
    "nodeMenu.crop": "Crop",
    "nodeMenu.detach": "Remove attachment",
    "nodeMenu.attach": "Attach file…",
    "nodeMenu.rename": "Rename",
    "nodeMenu.metadata": "Extract photo metadata",
    "metadata.copyTag": "Copy value",
    "nodeMenu.duplicate": "Duplicate",
    "nodeMenu.delete": "Delete",
    "toast.undone": "Undone",
    "toast.redone": "Redone",
    "toast.nothingToUndo": "Nothing to undo",
    "toast.selected": "Selected: {n}",
    "toast.pasted": "Pasted nodes: {n}",
    "export.title": "Export graph",
    "export.subtitle": "Choose file format",
    "export.where": "Where to save the file?",
    "export.toDocuments": "To Documents",
    "export.toMyFolder": "To my folder",
    "export.pickFolder": "Choose folder…",
    "export.noFolder": "No folder chosen",
    "export.ok": "Export",
    "export.card.png": "High quality, 4×",
    "export.card.svg": "Vector, editable",
    "export.card.pdf": "For print and sharing",
    "export.card.graphml": "For Gephi / yEd / Cytoscape",

    "layout.title": "Arrange graph",
    "layout.force": "Force-directed",
    "layout.force.hint": "Maltego-style",
    "layout.forceCompact": "Compact force",
    "layout.forceCompact.hint": "Center-locked and viewport-constrained",
    "layout.hierarchical": "Hierarchical",
    "layout.hierarchical.hint": "Levels top-down",
    "layout.hierarchicalHorizontal": "Hierarchical (left to right)",
    "layout.hierarchicalHorizontal.hint": "Levels left to right",
    "layout.radial": "Radial",
    "layout.radial.hint": "Rings around center",
    "layout.circular": "Circular",
    "layout.circular.hint": "Nodes around the center",
    "layout.grid": "Grid",
    "layout.grid.hint": "Even rows",
    "layout.cluster": "Clustered",
    "layout.cluster.hint": "Grouped by node type",
    "layout.group.tree": "Tree",
    "layout.group.radial": "Radial",
    "layout.group.force": "Force",
    "layout.group.other": "Other",
    "edgeKind.derived_from": "extracted from",
    "edgeKind.captured_by": "captured by",
    "edgeKind.captured_at": "captured at",
    "edgeKind.shot_with": "shooting settings",
    "edgeKind.has_property": "property",
    "edgeKind.located_at": "location",
    "tags.exif": "EXIF",
    "tags.empty": "No tags yet",
    "toast.layouting": "Arranging…",
    "toast.layoutDone": "Done",
    "toast.layoutFewNodes": "Too few nodes to arrange",

    "hotkey.commandPalette": "Command palette",
    "hotkey.export": "Export…",
    "hotkey.layout": "Arrange",
    "hotkey.open": "Open .osin",
    "hotkey.save": "Save",
    "hotkey.saveAs": "Save As",
    "hotkey.create": "New canvas",
    "hotkey.closeTab": "Close canvas",
    "hotkey.clear": "Clear canvas",
    "hotkey.undo": "Undo",
    "hotkey.redo": "Redo",
    "hotkey.selectAll": "Select all",
    "hotkey.copy": "Copy",
    "hotkey.paste": "Paste",
    "hotkey.duplicate": "Duplicate",
    "hotkey.search": "Canvas search",
    "hotkey.focus": "Focus mode",
    "hotkey.fitSelection": "Fit to selection",
    "hotkey.snapGrid": "Snap to grid",
    "hotkey.rubberBand": "Rubber band select",
    "hotkey.multiSelect": "Multi-select",
    "hotkey.addToSelection": "Add to selection",
    "hotkey.quickCreate": "Quick create",
    "hotkey.zoomIn": "Zoom in",
    "hotkey.zoomOut": "Zoom out",
    "hotkey.zoomReset": "Zoom 100%",
    "hotkey.fitAll": "Fit to view",
    "hotkey.deleteSelected": "Delete selected",
    "hotkey.cancelClose": "Cancel / close",
    "hotkey.hotkeys": "Hotkeys",
  },
};

const GROUP_I18N = {
  Идентификация: { ru: "Идентификация", en: "Identity" },
  Биография: { ru: "Биография", en: "Biography" },
  Контакты: { ru: "Контакты", en: "Contacts" },
  Документы: { ru: "Документы", en: "Documents" },
  Гео: { ru: "Гео", en: "Geo" },
  Организации: { ru: "Организации", en: "Organizations" },
  Финансы: { ru: "Финансы", en: "Finance" },
  Технические: { ru: "Технические", en: "Technical" },
  Связь: { ru: "Связь", en: "Communication" },
  События: { ru: "События", en: "Events" },
  Связи: { ru: "Связи", en: "Relations" },
  Транспорт: { ru: "Транспорт", en: "Transport" },
  Недвижимость: { ru: "Недвижимость", en: "Real estate" },
  Юридические: { ru: "Юридические", en: "Legal" },
  Здоровье: { ru: "Здоровье", en: "Health" },
  Биометрия: { ru: "Биометрия", en: "Biometrics" },
  Прочее: { ru: "Прочее", en: "Other" },
};

const SETTINGS_KEY = "osint-settings-v1";
const RECENT_TYPES_KEY = "osint-recent-types";

const VALID_THEMES = ["dark", "light", "white", "violet", "graphite", "navy"];
const VALID_ACCENTS = ["blue", "violet", "green", "orange", "red"];
const ACCENT_ALIASES = {
  "#6b8cff": "blue",
  "#34d399": "green",
  "#f5b545": "orange",
  "#f47272": "red",
  "#a78bfa": "violet",
};

function normalizeTheme(value) {
  if (value === "darker") return "dark";
  return VALID_THEMES.includes(value) ? value : "dark";
}

function normalizeAccent(value) {
  if (typeof value !== "string") return "blue";
  const trimmed = value.trim().toLowerCase();
  if (VALID_ACCENTS.includes(trimmed)) return trimmed;
  if (ACCENT_ALIASES[trimmed]) return ACCENT_ALIASES[trimmed];
  if (ACCENT_ALIASES[value]) return ACCENT_ALIASES[value];
  return "blue";
}

function loadSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    const fontSize = Number(raw.fontSize);
    const blur = Number(raw.blur);
    return {
      lang: raw.lang === "en" ? "en" : "ru",
      fontSize: Number.isFinite(fontSize) ? clamp(fontSize, 85, 140) : 100,
      fontFamily: ["system", "segoe", "consolas"].includes(raw.fontFamily)
        ? raw.fontFamily
        : "system",
      animations: raw.animations !== false,
      theme: normalizeTheme(raw.theme),
      accent: normalizeAccent(raw.accent),
      blur: Number.isFinite(blur) ? clamp(blur, 0, 24) : 10,
    };
  } catch (e) {
    return {};
  }
}
function saveSetting(key, val) {
  const s = loadSettings();
  s[key] = val;
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch (e) {}
}
function t(key, params) {
  const s = loadSettings();
  const lang = s.lang || "ru";
  let str = (I18N[lang] && I18N[lang][key]) || I18N.ru[key] || key;
  if (params) {
    for (const k in params)
      str = str.replace(new RegExp("{" + k + "}", "g"), params[k]);
  }
  return str;
}
function tGroup(ruName) {
  const lang = loadSettings().lang || "ru";
  return (GROUP_I18N[ruName] && GROUP_I18N[ruName][lang]) || ruName;
}

// ============ DOM REFS ============
const $ = (id) => document.getElementById(id);
const canvas = $("canvas");
const world = $("world");
const grid = $("grid");
const gridDots = $("gridDots");
const edgeLayer = $("edgeLayer");
const nodesLayer = $("nodesLayer");
const paletteEl = $("palette");
const sidebar = $("sidebar");
const databar = $("databar");
const dbInput = $("dbInput");
const dbType = $("dbType");
const emptyHint = $("emptyHint");
const ctxMenu = $("ctxMenu");
const toastEl = $("toast");
const modalBg = $("modalBg");
const modalEl = $("modal");

// ============ APPLY SETTINGS ============
function applyTheme(theme) {
  const normalized = normalizeTheme(theme);
  document.documentElement.setAttribute("data-theme", normalized);
  saveSetting("theme", normalized);
}
function applyFontFamily(name) {
  const map = {
    system:
      '"Inter",-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    segoe: '"Segoe UI", Tahoma, Verdana, sans-serif',
    consolas: 'Consolas, "Cascadia Mono", "Courier New", monospace',
  };
  document.body.style.fontFamily = map[name] || map.system;
  saveSetting("fontFamily", name);
}
function applyFontSize(percent) {
  const pct = clamp(Number(percent) || 100, 85, 140);
  document.documentElement.style.fontSize = (pct / 100) * 14 + "px";
  saveSetting("fontSize", pct);
  const slider = $("setFont");
  const val = $("setFontVal");
  if (slider) slider.value = pct;
  if (val) val.textContent = pct + "%";
}
function applyAnimations(enabled) {
  document.body.classList.toggle("no-anim", !enabled);
  saveSetting("animations", !!enabled);
}
function applyAccent(color) {
  const normalized = normalizeAccent(color);
  document.documentElement.setAttribute("data-accent", normalized);
  saveSetting("accent", normalized);
}
function applyBlur(px) {
  document.documentElement.style.setProperty("--panel-blur", px + "px");
  saveSetting("blur", px);
}
function applyLang(lang) {
  saveSetting("lang", lang);
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.getAttribute("data-i18n"));
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    el.setAttribute("placeholder", t(el.getAttribute("data-i18n-placeholder")));
  });
  document.querySelectorAll("[data-i18n-title]").forEach((el) => {
    el.setAttribute("title", t(el.getAttribute("data-i18n-title")));
  });
  renderTabs();
  updateStatus();
  buildPalette($("searchInput")?.value || "");
  const settingsBg = document.getElementById("settingsBg");
  if (settingsBg?.classList.contains("show")) {
    const activeTab =
      document.querySelector(".settings-nav-item.active")?.dataset.tab ||
      "general";
    renderSettingsTab(activeTab);
  }
}
function applyAllSettings() {
  const s = loadSettings();
  if (s.theme) applyTheme(s.theme);
  const map = {
    system:
      '"Inter",-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    segoe: '"Segoe UI", Tahoma, Verdana, sans-serif',
    consolas: 'Consolas, "Cascadia Mono", "Courier New", monospace',
  };
  if (s.fontFamily)
    document.body.style.fontFamily = map[s.fontFamily] || map.system;
  if (s.fontSize)
    document.documentElement.style.fontSize = (s.fontSize / 100) * 14 + "px";
  if (s.accent) applyAccent(s.accent);
  if (s.animations === false) document.body.classList.add("no-anim");
  if (s.blur !== undefined)
    document.documentElement.style.setProperty("--panel-blur", s.blur + "px");
  applyLang(s.lang || "ru");
}

// ============ HELPERS ============
const getNode = (id) => S.nodes.find((n) => n.id === id);
const getEdge = (id) => S.edges.find((e) => e.id === id);
function displayedEdgeLabel(edge, target) {
  if (!edge?.metadata) return edge?.label || "";
  const relation = edge.metadataRelation || "";
  const key =
    relation === "captured_at" && target?.type === "location"
      ? "edgeKind.located_at"
      : `edgeKind.${relation}`;
  const localized = t(key);
  return localized === key ? edge.label || relation : localized;
}

function screenToWorld(cx, cy) {
  const r = canvas.getBoundingClientRect();
  return {
    x: (cx - r.left - S.pan.x) / S.scale,
    y: (cy - r.top - S.pan.y) / S.scale,
  };
}
function applyTransform() {
  world.style.transform = `translate3d(${S.pan.x}px, ${S.pan.y}px, 0) scale(${S.scale})`;
  const g = 32 * S.scale;
  const g2 = 128 * S.scale;
  grid.style.backgroundSize = `${g}px ${g}px, ${g}px ${g}px`;
  grid.style.backgroundPosition = `${S.pan.x}px ${S.pan.y}px, ${S.pan.x}px ${S.pan.y}px`;
  gridDots.style.backgroundSize = `${g2}px ${g2}px`;
  gridDots.style.backgroundPosition = `${S.pan.x}px ${S.pan.y}px`;
}
let toastT;
let metadataStatusTimer;
let metadataStatusHovered = false;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastT);
  toastT = setTimeout(() => toastEl.classList.remove("show"), 2800);
}
function showMetadataStatus(message, state = "done") {
  const status = $("metadataStatus");
  if (!status) return;
  clearTimeout(metadataStatusTimer);
  status.dataset.state = state;
  status.querySelector(".metadata-status-text").textContent = message;
  status.classList.add("show");
  if (!metadataStatusHovered) {
    metadataStatusTimer = setTimeout(
      () => status.classList.remove("show"),
      3000,
    );
  }
}
document
  .getElementById("metadataStatus")
  ?.addEventListener("mouseenter", () => {
    metadataStatusHovered = true;
    clearTimeout(metadataStatusTimer);
  });
document
  .getElementById("metadataStatus")
  ?.addEventListener("mouseleave", () => {
    metadataStatusHovered = false;
    const status = document.getElementById("metadataStatus");
    if (status?.classList.contains("show"))
      metadataStatusTimer = setTimeout(
        () => status.classList.remove("show"),
        3000,
      );
  });
function hasPhotoMetadata(metadata) {
  return Object.entries(metadata || {}).some(([key, value]) =>
    key === "extraTags"
      ? Array.isArray(value) && value.length > 0
      : value !== null && value !== undefined && value !== "",
  );
}
function snapToGrid(v) {
  return Math.round(v / GRID_SIZE) * GRID_SIZE;
}

// ============ MULTI-SELECTION ============
const multiSelect = new Set();

function hasSelection() {
  return multiSelect.size > 0;
}
function getSelectedNodes() {
  const arr = [];
  multiSelect.forEach((id) => {
    const n = getNode(id);
    if (n) arr.push(n);
  });
  return arr;
}

function removeEmptyNode(id) {
  if (!id) return false;
  const n = getNode(id);
  if (!n) return false;
  if (n.data && String(n.data).trim()) return false;
  if (n.attachment) return false;
  multiSelect.delete(id);
  if (S.selectedNode === id) S.selectedNode = null;
  deleteNode(id, { silent: true });
  return true;
}

function clearSelection(opts = {}) {
  const { removeEmpty = true } = opts;
  const id = S.selectedNode;
  multiSelect.clear();
  S.nodeEls.forEach((el) => el.classList.remove("selected"));
  S.selectedNode = null;
  closeDataBar();
  exitFocusModeIfActive();
  if (removeEmpty && id) removeEmptyNode(id);
}
function refreshSelectionVisual() {
  S.nodeEls.forEach((el, id) =>
    el.classList.toggle("selected", multiSelect.has(id)),
  );
  if (multiSelect.size === 1) {
    const onlyId = multiSelect.values().next().value;
    S.selectedNode = onlyId;
    const n = getNode(onlyId);
    if (n) openDataBar(n, false);
  } else {
    if (multiSelect.size === 0 && S.selectedNode) {
      const id = S.selectedNode;
      S.selectedNode = null;
      removeEmptyNode(id);
    } else {
      S.selectedNode = null;
    }
    closeDataBar();
  }
}
function selectSingle(id, focus = false) {
  if (S.selectedNode && S.selectedNode !== id) {
    removeEmptyNode(S.selectedNode);
  }
  multiSelect.clear();
  if (id) multiSelect.add(id);
  refreshSelectionVisual();
  if (focus && id) {
    const n = getNode(id);
    if (n) openDataBar(n, true);
  }
}
function selectToggle(id) {
  if (multiSelect.has(id)) multiSelect.delete(id);
  else multiSelect.add(id);
  refreshSelectionVisual();
}
function selectAdd(id) {
  if (id) multiSelect.add(id);
  refreshSelectionVisual();
}
function selectAll() {
  S.nodes.forEach((n) => multiSelect.add(n.id));
  refreshSelectionVisual();
  toast(t("toast.selected", { n: multiSelect.size }));
}

// ============ UNDO / REDO ============
let undoStack = [];
let redoStack = [];
let undoSuppressionDepth = 0;

function snapshotActive() {
  const c = getActive();
  if (!c) return null;
  return JSON.stringify({ nodes: c.nodes, edges: c.edges, tags: c.tags || [] });
}
function pushUndoSnapshot() {
  if (undoSuppressionDepth) return;
  const snap = snapshotActive();
  if (!snap) return;
  undoStack.push(snap);
  if (undoStack.length > UNDO_LIMIT) undoStack.shift();
  redoStack.length = 0;
}
function applySnapshotString(snap) {
  const c = getActive();
  if (!c) return;
  let data;
  try {
    data = JSON.parse(snap);
  } catch (e) {
    return;
  }
  S.nodeEls.forEach((el) => el.remove());
  S.edgeEls.forEach((o) => o.group.remove());
  S.nodeEls.clear();
  S.edgeEls.clear();
  c.nodes = data.nodes;
  c.edges = data.edges;
  c.tags = Array.isArray(data.tags) ? data.tags : [];
  S.nodes = c.nodes;
  S.edges = c.edges;
  S.tags = c.tags;
  multiSelect.clear();
  S.selectedNode = null;
  closeDataBar();
  S.nodes.forEach((n) => renderNodeElement(n));
  renderEdges();
  updateStatus();
  markDirty();
}
function undo() {
  if (!undoStack.length) {
    toast(t("toast.nothingToUndo"));
    return;
  }
  const cur = snapshotActive();
  if (cur) redoStack.push(cur);
  applySnapshotString(undoStack.pop());
  toast(t("toast.undone"));
}
function redo() {
  if (!redoStack.length) return;
  const cur = snapshotActive();
  if (cur) undoStack.push(cur);
  applySnapshotString(redoStack.pop());
  toast(t("toast.redone"));
}

// ============ CLIPBOARD ============
let clipboard = null;
function copySelection() {
  const nodes = getSelectedNodes();
  if (!nodes.length) return;
  const ids = new Set(nodes.map((n) => n.id));
  const edges = S.edges.filter((e) => ids.has(e.from) && ids.has(e.to));
  clipboard = JSON.parse(
    JSON.stringify({
      nodes,
      edges,
      tags: S.tags.filter((tag) => tag.nodeId && ids.has(tag.nodeId)),
    }),
  );
  toast(t("toast.nodeCopied") + ": " + nodes.length);
}
function pasteClipboard() {
  if (!clipboard || !clipboard.nodes.length) return;
  pushUndoSnapshot();
  const baseX = Math.min(...clipboard.nodes.map((n) => n.x));
  const baseY = Math.min(...clipboard.nodes.map((n) => n.y));
  const r = canvas.getBoundingClientRect();
  const centerW = screenToWorld(r.left + r.width / 2, r.top + r.height / 2);
  const offsetX = centerW.x - baseX;
  const offsetY = centerW.y - baseY;
  const idMap = {};
  const newNodes = clipboard.nodes.map((src) => {
    const newId = "n" + S.uid++;
    idMap[src.id] = newId;
    const node = {
      id: newId,
      type: src.type,
      x: src.x + offsetX,
      y: src.y + offsetY,
      data: src.data,
      enriched: false,
      _createdAt: Date.now(),
    };
    if (src.attachment)
      node.attachment = JSON.parse(JSON.stringify(src.attachment));
    S.nodes.push(node);
    renderNodeElement(node);
    return node;
  });
  clipboard.edges.forEach((src) => {
    if (!idMap[src.from] || !idMap[src.to]) return;
    const eid = "e" + S.uid++;
    S.edges.push({
      id: eid,
      from: idMap[src.from],
      to: idMap[src.to],
      state: src.state || "default",
      label: src.label || "",
      bend: src.bend || stableBend(eid),
    });
  });
  for (const tag of clipboard.tags || []) {
    const nodeId = idMap[tag.nodeId];
    if (!nodeId) continue;
    S.tags.push({
      ...tag,
      id: `tag-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      nodeId,
    });
  }
  renderEdges();
  updateStatus();
  markDirty();
  multiSelect.clear();
  newNodes.forEach((n) => multiSelect.add(n.id));
  refreshSelectionVisual();
  toast(t("toast.pasted", { n: newNodes.length }));
}
function duplicateSelection() {
  if (!hasSelection()) return;
  const nodes = getSelectedNodes();
  const ids = new Set(nodes.map((n) => n.id));
  clipboard = JSON.parse(
    JSON.stringify({
      nodes,
      edges: S.edges.filter((e) => ids.has(e.from) && ids.has(e.to)),
      tags: S.tags.filter((tag) => tag.nodeId && ids.has(tag.nodeId)),
    }),
  );
  pasteClipboard();
}

// ============ MODALS ============
function showConfirmModal(opts) {
  return new Promise((resolve) => {
    modalEl.replaceChildren();
    const title = document.createElement("h2");
    title.textContent = opts.title;
    const message = document.createElement("p");
    message.className = "desc";
    message.textContent = opts.message;
    const actions = document.createElement("div");
    actions.className = "modal-actions";
    for (const choice of opts.buttons) {
      const button = document.createElement("button");
      button.className = "btn" + (choice.primary ? " primary" : "");
      button.dataset.choice = choice.value;
      button.textContent = choice.label;
      button.addEventListener("click", () => {
        modalBg.classList.remove("show");
        resolve(choice.value);
      });
      actions.appendChild(button);
    }
    modalEl.append(title, message, actions);
    modalBg.classList.add("show");
  });
}
function showInputModal(opts) {
  return new Promise((resolve) => {
    modalEl.replaceChildren();
    const title = document.createElement("h2");
    title.textContent = opts.title;
    modalEl.appendChild(title);
    if (opts.message) {
      const message = document.createElement("p");
      message.className = "desc";
      message.textContent = opts.message;
      modalEl.appendChild(message);
    }
    const input = document.createElement("input");
    input.type = "text";
    input.id = "inputModalField";
    input.placeholder = opts.placeholder || "";
    input.value = opts.defaultValue || "";
    input.maxLength = opts.maxLength || 120;
    input.autocomplete = "off";
    const actions = document.createElement("div");
    actions.className = "modal-actions";
    const cancel = document.createElement("button");
    cancel.className = "btn";
    cancel.textContent = t("common.cancel");
    const accept = document.createElement("button");
    accept.className = "btn primary";
    accept.textContent = opts.okLabel || t("common.save");
    actions.append(cancel, accept);
    modalEl.append(input, actions);
    modalBg.classList.add("show");
    setTimeout(() => {
      input.focus();
      input.select();
    }, 80);
    let done = false;
    const close = (value) => {
      if (done) return;
      done = true;
      modalBg.classList.remove("show");
      resolve(value);
    };
    accept.onclick = () => {
      const val = input.value.trim();
      if (!val) {
        input.focus();
        return;
      }
      close(val);
    };
    cancel.onclick = () => close(null);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        accept.click();
      }
      if (e.key === "Escape") {
        e.preventDefault();
        close(null);
      }
    });
  });
}

// ============ CANVAS MANAGEMENT ============
function findUntitledName() {
  const prefixes = ["Без названия ", "Untitled "];
  const taken = new Set();

  S.canvases.forEach((c) => {
    if (!c.name) return;
    for (const p of prefixes) {
      if (c.name.startsWith(p)) {
        const n = parseInt(c.name.slice(p.length), 10);
        if (!isNaN(n) && n > 0) taken.add(n);
        break;
      }
    }
  });

  let n = 1;
  while (taken.has(n)) n++;
  return "Без названия " + n;
}

function createCanvas(name = null, autoCreated = false) {
  const id = "c" + Date.now() + Math.random().toString(36).slice(2, 6);
  const finalName = name || findUntitledName();
  S.canvases.set(id, {
    id,
    name: finalName,
    nodes: [],
    edges: [],
    tags: [],
    pan: { x: 0, y: 0 },
    scale: 1,
    uid: 1,
    dirty: false,
    fileToken: null,
    autoCreated,
  });
  setActiveCanvas(id);
  saveState();
  return id;
}

function setActiveCanvas(id) {
  if (!S.canvases.has(id)) return;
  if (S.activeCanvasId) commitActive();
  nodesLayer.innerHTML = "";
  edgeLayer.innerHTML = "";
  S.nodeEls.clear();
  S.edgeEls.clear();
  S.selectedNode = null;
  multiSelect.clear();
  undoStack.length = 0;
  redoStack.length = 0;
  focusMode = false;
  closeDataBar();
  closeEdgeMenu();
  S.activeCanvasId = id;
  syncActive();
  applyTransform();
  S.nodes.forEach((n) => renderNodeElement(n));
  renderEdges();
  updateStatus();
  renderTabs();
  emptyHint.classList.toggle("hide", S.nodes.length > 0);
  try {
    localStorage.setItem(getLastActiveKey(), id);
  } catch (e) {}
}
async function closeCanvas(id) {
  const c = S.canvases.get(id);
  if (!c) return;
  const hasData = c.nodes.length > 0 || c.edges.length > 0;
  const needsSave = c.dirty || !c.fileToken;
  if (c.autoCreated && !hasData) {
    removeCanvas(id);
    return;
  }
  if (hasData && needsSave) {
    const choice = await showConfirmModal({
      title: t("modal.saveChanges.title"),
      message: t("modal.saveChanges.msg", { name: c.name }),
      buttons: [
        { label: t("common.cancel"), value: "cancel" },
        { label: t("modal.saveChanges.discard"), value: "discard" },
        { label: t("common.save"), value: "save", primary: true },
      ],
    });
    if (choice === "cancel") return;
    if (choice === "save") {
      const saved = await saveCanvasQuiet(c);
      if (!saved) return;
    }
  }
  removeCanvas(id);
}
function removeCanvas(id) {
  const c = S.canvases.get(id);
  if (!c) return;
  S.canvases.delete(id);
  if (S.activeCanvasId === id) {
    const next = S.canvases.keys().next().value;
    if (next) setActiveCanvas(next);
    else clearCanvasUI();
  } else renderTabs();
  saveState();
}
function clearCanvasUI() {
  nodesLayer.innerHTML = "";
  edgeLayer.innerHTML = "";
  S.nodeEls.clear();
  S.edgeEls.clear();
  S.nodes = [];
  S.edges = [];
  S.tags = [];
  S.activeCanvasId = null;
  S.selectedNode = null;
  S.pan = { x: 0, y: 0 };
  S.scale = 1;
  multiSelect.clear();
  undoStack.length = 0;
  redoStack.length = 0;
  closeDataBar();
  closeEdgeMenu();
  applyTransform();
  updateStatus();
  renderTabs();
  emptyHint.classList.remove("hide");
}
let _suppressAutoDrop = false;
function dropAutoCreatedIfEmpty() {
  if (_suppressAutoDrop) return;
  const c = getActive();
  if (!c) return;
  if (c.autoCreated && c.nodes.length === 0 && c.edges.length === 0) {
    removeCanvas(c.id);
  }
}
function renderTabs() {
  const list = $("tabsList");
  if (!list) return;
  list.innerHTML = "";
  const entries = [...S.canvases.entries()];
  entries.forEach(([id, c], idx) => {
    const tab = document.createElement("div");
    tab.className = "tab" + (c.id === S.activeCanvasId ? " active" : "");
    tab.dataset.id = c.id;
    tab.dataset.idx = idx;
    tab.title = c.name;
    tab.innerHTML = `
      <span class="tab-icon"><svg viewBox="0 0 24 24">
        <circle cx="12" cy="5.5" r="1.6"/><circle cx="5.5" cy="18" r="1.6"/><circle cx="18.5" cy="18" r="1.6"/>
        <path d="M10.8 7 6.7 16M13.2 7l4.1 9M7.3 18h9.4"/>
      </svg></span>
      <span class="tab-name"></span>
      ${c.dirty ? '<span class="tab-dirty"></span>' : ""}
      <button class="tab-close" title="${t("common.close")}">
        <svg viewBox="0 0 12 12"><path d="M3 3l6 6M9 3l-6 6"/></svg>
      </button>`;
    tab.querySelector(".tab-name").textContent = c.name;
    tab.addEventListener("click", (e) => {
      if (e.target.closest(".tab-close")) {
        e.stopPropagation();
        closeCanvas(c.id);
        return;
      }
      if (c.id !== S.activeCanvasId) setActiveCanvas(c.id);
    });
    tab.addEventListener("dblclick", async (e) => {
      if (e.target.closest(".tab-close")) return;
      const newName = await showInputModal({
        title: t("modal.renameCanvas.title"),
        message: t("modal.renameCanvas.msg"),
        defaultValue: c.name,
        placeholder: t("input.namePlaceholder"),
        okLabel: t("common.save"),
      });
      if (newName !== null) {
        c.name = newName;
        c.autoCreated = false;
        markDirty();
        renderTabs();
      }
    });
    attachTabDrag(tab, c.id, list);
    list.appendChild(tab);
  });
}
setRenderTabsCallback(renderTabs);

// ============ TAB DRAG & DROP ============
let tabDragState = null;

function attachTabDrag(tab, tabId, list) {
  tab.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    if (e.target.closest(".tab-close")) return;

    const startX = e.clientX;
    const startY = e.clientY;
    let started = false;
    let ghost = null;
    let indicator = null;

    const onMove = (ev) => {
      if (!started) {
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < 5) return;
        started = true;

        const rect = tab.getBoundingClientRect();
        ghost = tab.cloneNode(true);
        ghost.classList.add("tab-ghost");
        ghost.style.position = "fixed";
        ghost.style.left = rect.left + "px";
        ghost.style.top = rect.top + "px";
        ghost.style.width = rect.width + "px";
        ghost.style.height = rect.height + "px";
        ghost.style.zIndex = "9999";
        ghost.style.pointerEvents = "none";
        ghost.style.opacity = ".95";
        ghost.style.background = "var(--surface)";
        ghost.style.border = "1px solid var(--border)";
        ghost.style.borderRadius = "8px";
        ghost.style.boxShadow = "0 12px 32px rgba(0,0,0,.55)";
        document.body.appendChild(ghost);

        indicator = document.createElement("div");
        indicator.className = "tab-drop-indicator";
        indicator.style.display = "block";
        list.appendChild(indicator);

        tab.classList.add("dragging");
        document.body.style.cursor = "grabbing";
        document.body.style.userSelect = "none";
        tabDragState = { tabId, ghost, indicator, list };
      }

      ghost.style.transform = `translate(${ev.clientX - startX}px, ${ev.clientY - startY}px)`;
      updateDropIndicator(ev.clientX);
    };

    const onUp = (ev) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (!started) return;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      tab.classList.remove("dragging");

      const target = getDropTarget(ev.clientX);
      if (ghost) ghost.remove();
      if (indicator) indicator.remove();
      tabDragState = null;
      if (target && target.targetId !== tabId) {
        reorderCanvas(tabId, target.targetId, target.before);
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  });
}

function updateDropIndicator(clientX) {
  const state = tabDragState;
  if (!state) return;
  const info = getDropTarget(clientX);
  const indicator = state.indicator;
  const list = state.list;
  if (!info) {
    indicator.style.display = "none";
    return;
  }
  const targetTab = list.querySelector(`.tab[data-id="${info.targetId}"]`);
  if (!targetTab) {
    indicator.style.display = "none";
    return;
  }
  const tabRect = targetTab.getBoundingClientRect();
  const listRect = list.getBoundingClientRect();
  const x = info.before ? tabRect.left : tabRect.right;
  indicator.style.display = "block";
  indicator.style.left = x - listRect.left + list.scrollLeft - 1 + "px";
  indicator.style.top = "6px";
  indicator.style.height = listRect.height - 12 + "px";
}

function getDropTarget(clientX) {
  const list = $("tabsList");
  if (!list) return null;
  const tabs = [...list.querySelectorAll(".tab:not(.dragging)")];
  if (!tabs.length) return null;
  for (const tab of tabs) {
    const rect = tab.getBoundingClientRect();
    if (clientX < rect.left + rect.width / 2) {
      return { targetId: tab.dataset.id, before: true };
    }
  }
  const last = tabs[tabs.length - 1];
  return { targetId: last.dataset.id, before: false };
}

function reorderCanvas(srcId, targetId, before) {
  const entries = [...S.canvases.entries()];
  const srcIdx = entries.findIndex(([id]) => id === srcId);
  if (srcIdx < 0) return;
  const [srcEntry] = entries.splice(srcIdx, 1);
  let targetIdx = entries.findIndex(([id]) => id === targetId);
  if (targetIdx < 0) {
    entries.push(srcEntry);
  } else {
    if (!before) targetIdx++;
    entries.splice(targetIdx, 0, srcEntry);
  }
  S.canvases.clear();
  entries.forEach(([id, c]) => S.canvases.set(id, c));
  saveState();
  renderTabs();
}

function updateStatus() {
  $("cntNodes").textContent = S.nodes.length;
  $("cntEdges").textContent = S.edges.length;
  $("cntConfirmed").textContent = S.edges.filter(
    (e) => e.state === "confirmed",
  ).length;
  $("cntQuestion").textContent = S.edges.filter(
    (e) => e.state === "question",
  ).length;
}

// ============ PALETTE ============
const groups = {};
ENTITIES.forEach((e) => {
  (groups[e.group] ||= []).push(e);
});

const GROUP_ICONS = {
  Идентификация: `<circle cx="12" cy="8" r="3"/><path d="M5 20c0-3.6 3-6 7-6s7 2.4 7 6"/>`,
  Биография: `<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>`,
  Контакты: `<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18M8 13h2M14 13h2M8 16h2M14 16h2"/>`,
  Документы: `<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h6M9 16h6"/>`,
  Гео: `<path d="M12 21s6.4-5.7 6.4-10.4a6.4 6.4 0 1 0-12.8 0C5.6 15.3 12 21 12 21Z"/><circle cx="12" cy="10.3" r="2.4"/>`,
  Организации: `<rect x="4" y="3" width="10" height="18" rx="1.5"/><rect x="14" y="9" width="6" height="12" rx="1.5"/><path d="M7 7h2M7 11h2M7 15h2M16 12h2M16 15h2"/>`,
  Финансы: `<path d="M3 9.6 12 4l9 5.6M5 10.4v8.2M19 10.4v8.2M3.6 20h16.8"/>`,
  Технические: `<rect x="3" y="4" width="18" height="7" rx="1.5"/><rect x="3" y="13" width="18" height="7" rx="1.5"/><path d="M7 7.5h.01M7 16.5h.01"/>`,
  Связь: `<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>`,
  События: `<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>`,
  Связи: `<circle cx="9" cy="8" r="3.5"/><circle cx="17" cy="9" r="3"/><path d="M2 20c0-3.6 3-6 7-6s7 2.4 7 6M14 20c0-2 1.5-4 4-4 2 0 4 1.5 4 3.5"/>`,
  Транспорт: `<path d="M3.6 14 5.8 8.6A2 2 0 0 1 7.7 7.3h8.6a2 2 0 0 1 1.9 1.3L20.4 14v3.8h-2.6v-1.6H6.2v1.6H3.6z"/><circle cx="7.6" cy="14.2" r="1.2"/><circle cx="16.4" cy="14.2" r="1.2"/>`,
  Недвижимость: `<path d="M3 10 12 3l9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 21v-6h6v6"/>`,
  Юридические: `<path d="M12 3v18M7 7h10M5 21h14M9 7v6a3 3 0 0 0 6 0V7"/>`,
  Здоровье: `<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>`,
  Биометрия: `<path d="M12 11a1 1 0 0 0-1 1v4a4 4 0 0 0 4 4"/><path d="M18 11v5a6 6 0 0 1-12 0v-5a6 6 0 0 1 12 0z"/><path d="M8 11a4 4 0 0 1 8 0v5"/>`,
  Прочее: `<circle cx="12" cy="12" r="9"/><path d="M12 8v.01M12 12v4"/>`,
};

const openCategories = new Set();

function buildPalette(filter = "") {
  paletteEl.innerHTML = "";
  const f = filter.trim().toLowerCase();
  const isSearching = f.length > 0;
  let total = 0;
  const allGroups = [
    ...GROUP_ORDER.filter((g) => groups[g]),
    ...Object.keys(groups).filter((g) => !GROUP_ORDER.includes(g)),
  ];

  for (const g of allGroups) {
    const items = groups[g].filter(
      (e) =>
        !f ||
        e.name.toLowerCase().includes(f) ||
        e.id.includes(f) ||
        e.ph.toLowerCase().includes(f),
    );
    if (!items.length) continue;

    const cat = document.createElement("div");
    cat.className = "p-cat";
    const isOpen = isSearching || openCategories.has(g);
    if (isOpen) cat.classList.add("open");
    cat.dataset.group = g;
    cat.innerHTML = `
      <div class="p-cat-arrow"><svg viewBox="0 0 24 24"><polyline points="9 6 15 12 9 18"/></svg></div>
      <div class="p-cat-icon"><svg viewBox="0 0 24 24">${GROUP_ICONS[g] || GROUP_ICONS["Прочее"]}</svg></div>
      <div class="p-cat-name">${tGroup(g)}</div>
      <div class="p-cat-count">${items.length}</div>`;
    paletteEl.appendChild(cat);

    cat.addEventListener("click", (e) => {
      e.stopPropagation();
      if (isSearching) return;
      if (cat.classList.contains("open")) {
        cat.classList.remove("open");
        openCategories.delete(g);
      } else {
        cat.classList.add("open");
        openCategories.add(g);
      }
    });

    const itemsWrap = document.createElement("div");
    itemsWrap.className = "p-cat-items";
    paletteEl.appendChild(itemsWrap);

    items.forEach((ent) => {
      total++;
      const d = document.createElement("div");
      d.className = "p-item";
      d.dataset.type = ent.id;
      d.style.setProperty("--c", ent.c);
      d.innerHTML = `
        <div class="p-icon"><svg viewBox="0 0 24 24">${ICONS[ent.id] || ICONS.note}</svg></div>
        <div class="p-info"><b>${ent.name}</b><span>${ent.ph}</span></div>`;
      itemsWrap.appendChild(d);
    });
  }

  if (total === 0) {
    const empty = document.createElement("div");
    empty.className = "p-empty";
    empty.innerHTML = `
      <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
      <div>${t("sidebar.search")}</div>`;
    paletteEl.appendChild(empty);
  }

  $("entCount").textContent = total;
}

// ============ NODES ============
function createNode(type, x, y, data = "", forcedId = null, select = true) {
  if (!S.activeCanvasId) createCanvas(null, true);
  const ent = EMAP[type];
  if (!ent) return null;
  if (!forcedId) pushUndoSnapshot();
  const node = {
    id: forcedId || "n" + S.uid++,
    type,
    x,
    y,
    data: data || "",
    enriched: false,
    _createdAt: Date.now(),
  };
  if (forcedId) {
    const num = parseInt(forcedId.slice(1), 10);
    if (!isNaN(num) && num >= S.uid) S.uid = num + 1;
  }
  S.nodes.push(node);
  renderNodeElement(node);
  const el = S.nodeEls.get(node.id);
  updateStatus();
  if (S.nodes.length) emptyHint.classList.add("hide");
  const isAttachFlow = select && !forcedId && isAttachable(node);
  if (isAttachFlow) {
    el.style.opacity = "0";
    pickAttachment()
      .then((att) => {
        if (!att) {
          deleteNode(node.id, { silent: true });
          return;
        }
        node.attachment = att;
        if (!node.data) node.data = att.name;
        updateNodeLabel(node);
        updateNodeAttachmentVisual(node);
        el.style.opacity = "";
        el.animate(
          [
            { transform: "translate(-50%,-50%) scale(.75)", opacity: 0 },
            { transform: "translate(-50%,-50%) scale(1)", opacity: 1 },
          ],
          { duration: 260, easing: "cubic-bezier(.32,.72,.24,1.2)" },
        );
        selectSingle(node.id, true);
        markDirty();
        toast(t("toast.fileAttached"));
      })
      .catch((err) => {
        deleteNode(node.id, { silent: true });
        toast(t("toast.fileError"));
      });
    return node;
  }
  if (select) {
    el.animate(
      [
        { transform: "translate(-50%,-50%) scale(.75)", opacity: 0 },
        { transform: "translate(-50%,-50%) scale(1)", opacity: 1 },
      ],
      { duration: 260, easing: "cubic-bezier(.32,.72,.24,1.2)" },
    );
    selectSingle(node.id, true);
  }
  markDirty();
  return node;
}
function renderNodeElement(node) {
  if (!EMAP[node.type]) {
    node.type = "note";
  }
  if (!node._createdAt) node._createdAt = Date.now();
  const oldEl = nodesLayer.querySelector(`.node[data-id="${node.id}"]`);
  if (oldEl) oldEl.remove();
  const ent = EMAP[node.type];
  const el = document.createElement("div");
  el.className =
    "node" +
    (node.data ? "" : " empty") +
    (node.metadata ? " metadata-node" : "") +
    (node.metadataVisual === "location" ? " metadata-location" : "");
  el.dataset.id = node.id;
  el.style.left = node.x + "px";
  el.style.top = node.y + "px";
  el.style.setProperty("--c", ent.c);
  const icon =
    node.metadataVisual === "location"
      ? '<path d="M12 21s6-5.8 6-11a6 6 0 1 0-12 0c0 5.2 6 11 6 11Z"/><circle cx="12" cy="10" r="2"/>'
      : ICONS[node.type] || ICONS.note;
  el.innerHTML = `<div class="node-ring"><svg viewBox="0 0 24 24">${icon}</svg></div><div class="node-tag"></div>`;
  if (node.mapCoordinates) {
    const mapButton = document.createElement("button");
    mapButton.className = "metadata-map-button";
    mapButton.type = "button";
    mapButton.title = "Открыть OpenStreetMap";
    mapButton.setAttribute("aria-label", "Открыть координаты на карте");
    mapButton.innerHTML =
      '<svg viewBox="0 0 24 24"><path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20z"/><path d="M9 4v13.5M15 6.5V20"/></svg>';
    mapButton.addEventListener("pointerdown", (event) =>
      event.stopPropagation(),
    );
    mapButton.addEventListener("click", async (event) => {
      event.stopPropagation();
      try {
        await tauriInvoke("open_map_coordinates", {
          latitude: node.mapCoordinates.latitude,
          longitude: node.mapCoordinates.longitude,
        });
      } catch (error) {
        toast(`Не удалось открыть карту: ${String(error)}`);
      }
    });
    el.appendChild(mapButton);
  }
  nodesLayer.appendChild(el);
  S.nodeEls.set(node.id, el);
  updateNodeLabel(node);
  updateNodeAttachmentVisual(node);
  if (S.nodes.length) emptyHint.classList.add("hide");
  updateNodeBadges();
}
function updateNodeAttachmentVisual(node) {
  const el = S.nodeEls.get(node.id);
  if (!el) return;
  const ring = el.querySelector(".node-ring");
  const svg = ring.querySelector("svg");
  ring.style.backgroundImage = "";
  svg.style.display = "";
  el.querySelectorAll(".node-attach-badge").forEach((b) => b.remove());
  el.classList.remove("has-image");
  const att = node.attachment;
  if (!att) return;
  if (isImageAttachment(att) && !att.unavailable) {
    getDataUri(att)
      .then((uri) => {
        if (node.attachment !== att || !S.nodeEls.has(node.id)) return;
        ring.style.backgroundImage = `url("${uri}")`;
        ring.style.backgroundSize = "cover";
        ring.style.backgroundPosition = "center";
        svg.style.display = "none";
        el.classList.add("has-image");
      })
      .catch(() => {
        el.classList.remove("has-image");
      });
  } else {
    const badge = document.createElement("div");
    badge.className =
      "node-attach-badge" + (att.unavailable ? " stripped" : "");
    badge.innerHTML = att.unavailable
      ? `<svg viewBox="0 0 24 24"><path d="M12 9v4M12 17h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/></svg>`
      : `<svg viewBox="0 0 24 24"><path d="M21.44 11.05 12.25 20.24a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66L9.4 17.42a2 2 0 0 1-2.83-2.83l8.49-8.49"/></svg>`;
    el.appendChild(badge);
  }
}
function updateNodeLabel(node) {
  const el = S.nodeEls.get(node.id);
  if (!el) return;
  const tag = el.querySelector(".node-tag");
  if (node.data) {
    tag.textContent = node.data;
    tag.classList.remove("ph");
    el.classList.remove("empty");
  } else {
    tag.textContent = EMAP[node.type].ph;
    tag.classList.add("ph");
    el.classList.add("empty");
  }
}
function updateNodeBadges() {
  const counts = new Map();
  S.edges.forEach((e) => {
    counts.set(e.from, (counts.get(e.from) || 0) + 1);
    counts.set(e.to, (counts.get(e.to) || 0) + 1);
  });
  S.nodeEls.forEach((el, id) => {
    const ring = el.querySelector(".node-ring");
    if (!ring) return;
    let badge = ring.querySelector(".node-badge");
    const count = counts.get(id) || 0;
    if (count === 0) {
      if (badge) badge.remove();
      return;
    }
    if (!badge) {
      badge = document.createElement("div");
      badge.className = "node-badge";
      ring.appendChild(badge);
    }
    badge.textContent = count;
  });
}
function deleteNode(id, opts = {}) {
  if (!opts.silent && !opts.noUndo) pushUndoSnapshot();
  S.nodes = S.nodes.filter((n) => n.id !== id);
  S.tags = S.tags.filter((tag) => tag.nodeId !== id);
  const activeCanvas = getActive();
  if (activeCanvas) activeCanvas.tags = S.tags;
  const toRemove = S.edges
    .filter((e) => e.from === id || e.to === id)
    .map((e) => e.id);
  toRemove.forEach((eid) => removeEdge(eid, { noUndo: true }));
  const el = S.nodeEls.get(id);
  if (el) {
    if (opts.silent) {
      el.remove();
    } else {
      el.animate(
        [
          { transform: "translate(-50%,-50%) scale(1)", opacity: 1 },
          { transform: "translate(-50%,-50%) scale(.6)", opacity: 0 },
        ],
        { duration: 160, easing: "ease-in" },
      ).onfinish = () => el.remove();
    }
  }
  const dupEls = nodesLayer.querySelectorAll(`.node[data-id="${id}"]`);
  dupEls.forEach((d) => {
    if (d !== el) d.remove();
  });
  S.nodeEls.delete(id);
  multiSelect.delete(id);
  if (S.selectedNode === id) {
    S.selectedNode = null;
    closeDataBar();
  }
  updateStatus();
  updateNodeBadges();
  if (!S.nodes.length) emptyHint.classList.remove("hide");
  if (opts.skipDirty || opts.silent) {
    saveState();
    dropAutoCreatedIfEmpty();
  } else {
    markDirty();
    dropAutoCreatedIfEmpty();
  }
}
function deleteSelectedNodes() {
  if (!hasSelection()) return;
  pushUndoSnapshot();
  const ids = [...multiSelect];
  ids.forEach((id) => deleteNode(id, { silent: true, noUndo: true }));
  multiSelect.clear();
  markDirty();
  toast(t("toast.nodesDeleted", { n: ids.length }));
}

// ============ EDGES ============
function edgeGeom(a, b, edge) {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist,
    uy = dy / dist;
  const r1 = a.metadataVisual === "location" ? 22 : Math.min(38, dist * 0.35);
  const r2 = b.metadataVisual === "location" ? 22 : Math.min(46, dist * 0.4);
  const x1 = a.x + ux * r1,
    y1 = a.y + uy * r1;
  const x2 = b.x - ux * r2,
    y2 = b.y - uy * r2;
  const bend = edge && edge.bend ? edge.bend : 1;
  const diagonal = Math.abs(ux * uy);
  const curveAmt = Math.min(dist * 0.05, 18) * diagonal * 2;
  const px = -uy * curveAmt * bend;
  const py = ux * curveAmt * bend;
  const cx = (x1 + x2) / 2 + px;
  const cy = (y1 + y2) / 2 + py;
  const mx = 0.25 * x1 + 0.5 * cx + 0.25 * x2;
  const my = 0.25 * y1 + 0.5 * cy + 0.25 * y2;
  return {
    d: `M ${x1.toFixed(2)} ${y1.toFixed(2)} Q ${cx.toFixed(2)} ${cy.toFixed(2)} ${x2.toFixed(2)} ${y2.toFixed(2)}`,
    mid: { x: mx, y: my },
  };
}
function renderEdges() {
  const alive = new Set(S.edges.map((e) => e.id));
  for (const [id, o] of S.edgeEls) {
    if (!alive.has(id)) {
      o.group.remove();
      S.edgeEls.delete(id);
    }
  }
  for (const e of S.edges) {
    const a = getNode(e.from),
      b = getNode(e.to);
    if (!a || !b) continue;
    let o = S.edgeEls.get(e.id);
    if (!o) {
      const g = document.createElementNS(SVGNS, "g");
      g.setAttribute("class", "edge-group");
      g.dataset.state = e.state || "default";
      const hit = document.createElementNS(SVGNS, "path");
      hit.setAttribute("class", "edge-hit");
      const path = document.createElementNS(SVGNS, "path");
      path.setAttribute("class", "edge arrow");
      g.appendChild(hit);
      g.appendChild(path);
      const labelBg = document.createElementNS(SVGNS, "rect");
      labelBg.setAttribute("class", "edge-label-bg");
      labelBg.setAttribute("rx", "4");
      labelBg.setAttribute("ry", "4");
      labelBg.setAttribute("stroke-width", "1");
      labelBg.style.display = "none";
      const label = document.createElementNS(SVGNS, "text");
      label.setAttribute("class", "edge-label");
      label.style.display = "none";
      const title = document.createElementNS(SVGNS, "title");
      g.appendChild(title);
      g.appendChild(labelBg);
      g.appendChild(label);
      edgeLayer.appendChild(g);
      hit.addEventListener("mouseenter", () => g.classList.add("hover"));
      hit.addEventListener("mouseleave", () => g.classList.remove("hover"));
      hit.addEventListener("pointerdown", (ev) => ev.stopPropagation());
      hit.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        openEdgeMenu(e.id, ev.clientX, ev.clientY);
      });
      hit.addEventListener("mousedown", (ev) => {
        if (ev.button === 2) {
          ev.preventDefault();
          ev.stopPropagation();
          openEdgeMenu(e.id, ev.clientX, ev.clientY);
        }
      });
      o = { group: g, path, hit, label, labelBg, title, edgeRef: e };
      S.edgeEls.set(e.id, o);
    }
    o.group.dataset.state = e.state || "default";
    o.group.classList.toggle("metadata-edge", !!e.metadata);
    o.group.classList.toggle(
      "metadata-location-edge",
      e.metadataKind === "location",
    );
    if (o.title) {
      o.title.textContent = !e.metadata
        ? ""
        : e.state === "confirmed"
          ? "Из EXIF, записано камерой"
          : e.state === "question"
            ? "Из EXIF, может быть изменено редактором"
            : "Служебная связь из EXIF";
    }
    o.edgeRef = e;
    const geo = edgeGeom(a, b, e);
    o.path.setAttribute("d", geo.d);
    o.hit.setAttribute("d", geo.d);
    const visibleLabel = displayedEdgeLabel(e, b);
    if (visibleLabel) {
      o.label.textContent = visibleLabel;
      o.label.setAttribute("x", geo.mid.x);
      o.label.setAttribute("y", geo.mid.y);
      o.label.style.display = "";
      const w = Math.max(30, visibleLabel.length * 6.3 + 14);
      o.labelBg.setAttribute("x", geo.mid.x - w / 2);
      o.labelBg.setAttribute("y", geo.mid.y - 9);
      o.labelBg.setAttribute("width", w);
      o.labelBg.setAttribute("height", 18);
      o.labelBg.style.display = "";
    } else {
      o.label.style.display = "none";
      o.labelBg.style.display = "none";
    }
  }
  updateNodeBadges();
}
function updateEdgesForNode(nodeId) {
  for (const e of S.edges) {
    if (e.from !== nodeId && e.to !== nodeId) continue;
    const o = S.edgeEls.get(e.id);
    if (!o) continue;
    const a = getNode(e.from),
      b = getNode(e.to);
    if (!a || !b) continue;
    const geo = edgeGeom(a, b, e);
    o.path.setAttribute("d", geo.d);
    o.hit.setAttribute("d", geo.d);
    const visibleLabel = displayedEdgeLabel(e, b);
    if (visibleLabel) {
      o.label.textContent = visibleLabel;
      o.label.setAttribute("x", geo.mid.x);
      o.label.setAttribute("y", geo.mid.y);
      const w = Math.max(30, visibleLabel.length * 6.3 + 14);
      o.labelBg.setAttribute("x", geo.mid.x - w / 2);
      o.labelBg.setAttribute("y", geo.mid.y - 9);
    }
  }
}
function removeEdge(id, opts = {}) {
  if (!opts.noUndo) pushUndoSnapshot();
  const o = S.edgeEls.get(id);
  if (o) {
    o.group.style.transition = "opacity .16s";
    o.group.style.opacity = "0";
    setTimeout(() => {
      o.group.remove();
      S.edgeEls.delete(id);
    }, 170);
  }
  S.edges = S.edges.filter((e) => e.id !== id);
  updateNodeBadges();
}

// ============ EDGE MENU ============
let ctxEdgeId = null;
function openEdgeMenu(edgeId, x, y) {
  ctxEdgeId = edgeId;
  const e = getEdge(edgeId);
  if (!e) return;
  ctxMenu
    .querySelectorAll(".ctx-item")
    .forEach((b) => b.classList.remove("active"));
  const cur = e.state || "default";
  const curBtn = ctxMenu.querySelector(`[data-action="${cur}"]`);
  if (curBtn) curBtn.classList.add("active");
  $("ctxLabelText").textContent = e.label ? t("ctx.labelEdit") : t("ctx.label");
  ctxMenu.style.left = x + "px";
  ctxMenu.style.top = y + "px";
  ctxMenu.classList.add("show");
  const r = ctxMenu.getBoundingClientRect();
  if (r.right > innerWidth - 10) ctxMenu.style.left = x - r.width + "px";
  if (r.bottom > innerHeight - 10) ctxMenu.style.top = y - r.height + "px";
}
function closeEdgeMenu() {
  ctxMenu.classList.remove("show");
  ctxEdgeId = null;
}
ctxMenu.addEventListener("click", async (ev) => {
  const btn = ev.target.closest(".ctx-item");
  if (!btn || !ctxEdgeId) return;
  const action = btn.dataset.action;
  const e = getEdge(ctxEdgeId);
  if (!e) return;
  pushUndoSnapshot();
  if (action === "delete") {
    removeEdge(ctxEdgeId, { noUndo: true });
    toast(t("toast.edgeDeleted"));
  } else if (action === "confirm") {
    e.state = "confirmed";
    toast(t("toast.edgeConfirmed"));
  } else if (action === "question") {
    e.state = "question";
    toast(t("toast.edgeQuestion"));
  } else if (action === "default") {
    e.state = "default";
    toast(t("toast.edgeDefault"));
  } else if (action === "label") {
    const next = await showInputModal({
      title: t("modal.edgeLabel.title"),
      message: t("modal.edgeLabel.msg"),
      defaultValue: e.label || "",
      placeholder: t("modal.edgeLabel.placeholder"),
      okLabel: t("common.save"),
    });
    if (next !== null) {
      e.label = next;
      toast(next ? t("toast.edgeLabelSaved") : t("toast.edgeLabelRemoved"));
    } else {
      undoStack.pop();
    }
  } else if (action === "reverse") {
    const tmp = e.from;
    e.from = e.to;
    e.to = tmp;
    toast(t("toast.edgeReversed"));
  }
  renderEdges();
  updateStatus();
  markDirty();
  closeEdgeMenu();
});
document.addEventListener("pointerdown", (ev) => {
  if (!ctxMenu.contains(ev.target)) closeEdgeMenu();
});

// ============ DATA BAR ============
function openDataBar(node, focus) {
  const ent = EMAP[node.type];
  databar.style.setProperty("--c", ent.c);
  dbType.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[node.type] || ICONS.note}</svg><span>${ent.name}</span>`;
  dbInput.value = String(node.data || "").replace(/\s*\n\s*/g, " · ");
  dbInput.placeholder = t("databar.placeholder");
  const oldBtn = databar.querySelector(".db-use-filename");
  if (oldBtn) oldBtn.remove();
  if (node.attachment && node.attachment.name) {
    const btn = document.createElement("button");
    btn.className = "db-use-filename";
    btn.type = "button";
    btn.title = node.attachment.name;
    btn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M21.44 11.05 12.25 20.24a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66L9.4 17.42a2 2 0 0 1-2.83-2.83l8.49-8.49"/></svg>`;
    btn.onclick = () => {
      dbInput.value = node.attachment.name;
      dbInput.focus();
      dbInput.select();
    };
    const hint = databar.querySelector(".db-hint");
    databar.insertBefore(btn, hint);
  }
  databar.classList.add("show");
  if (focus)
    setTimeout(() => {
      dbInput.focus();
      dbInput.select();
    }, 70);
}
function closeDataBar() {
  databar.classList.remove("show");
  dbInput.blur();
}

$("dbClose").addEventListener("click", () => {
  clearSelection({ removeEmpty: true });
});

dbInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    const n = getNode(S.selectedNode);
    if (!n) return;
    const val = dbInput.value.trim();
    if (!val && !(n.attachment && n.attachment.name)) {
      const id = n.id;
      multiSelect.delete(id);
      S.selectedNode = null;
      closeDataBar();
      deleteNode(id);
      return;
    }
    if (!val) {
      pushUndoSnapshot();
      n.data = n.attachment.name;
      n.enriched = false;
      updateNodeLabel(n);
      markDirty();
      closeDataBar();
      return;
    }
    pushUndoSnapshot();
    n.data = val;
    n.enriched = false;
    updateNodeLabel(n);
    markDirty();
    closeDataBar();
  }
  if (e.key === "Escape") {
    e.preventDefault();
    const n = getNode(S.selectedNode);
    if (n && !n.data && !n.attachment) {
      const id = n.id;
      S.selectedNode = null;
      multiSelect.delete(id);
      deleteNode(id);
    }
    closeDataBar();
  }
});

// ============ PALETTE DRAG ============
let ghost = null,
  ghostType = null;
paletteEl.addEventListener("pointerdown", (e) => {
  const item = e.target.closest(".p-item");
  if (!item || e.button !== 0) return;
  e.preventDefault();
  ghostType = item.dataset.type;
  const ent = EMAP[ghostType];
  ghost = document.createElement("div");
  ghost.className = "drag-ghost";
  ghost.style.setProperty("--c", ent.c);
  ghost.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[ghostType] || ICONS.note}</svg>`;
  ghost.style.left = e.clientX + "px";
  ghost.style.top = e.clientY + "px";
  document.body.appendChild(ghost);
  window.addEventListener("pointermove", onGhostMove);
  window.addEventListener("pointerup", onGhostUp);
});
function onGhostMove(e) {
  if (!ghost) return;
  ghost.style.left = e.clientX + "px";
  ghost.style.top = e.clientY + "px";
}
function onGhostUp(e) {
  window.removeEventListener("pointermove", onGhostMove);
  window.removeEventListener("pointerup", onGhostUp);
  if (ghost) {
    ghost.remove();
    ghost = null;
  }
  if (!ghostType) return;
  const target = document.elementFromPoint(e.clientX, e.clientY);
  if (target && target.closest("#canvas")) {
    const p = screenToWorld(e.clientX, e.clientY);
    createNode(ghostType, p.x, p.y);
    let recent = JSON.parse(localStorage.getItem(RECENT_TYPES_KEY) || "[]");
    recent = [ghostType, ...recent.filter((t) => t !== ghostType)].slice(0, 10);
    localStorage.setItem(RECENT_TYPES_KEY, JSON.stringify(recent));
  }
  ghostType = null;
}

// ============ NODE INTERACTION ============
nodesLayer.addEventListener("pointerdown", (e) => {
  const el = e.target.closest(".node");
  if (!el) return;
  const node = getNode(el.dataset.id);
  if (!node) return;
  if (e.button !== 0) return;
  e.stopPropagation();
  if (e.ctrlKey || e.metaKey) {
    selectToggle(node.id);
    return;
  }
  if (e.shiftKey) {
    selectAdd(node.id);
    return;
  }
  if (!multiSelect.has(node.id)) {
    selectSingle(node.id);
  }
  startNodeDrag(node, e);
});
nodesLayer.addEventListener("mousedown", (e) => {
  if (e.button !== 2) return;
  const el = e.target.closest(".node");
  if (!el) return;
  const node = getNode(el.dataset.id);
  if (!node) return;
  e.preventDefault();
  e.stopPropagation();
  if (!multiSelect.has(node.id)) {
    selectSingle(node.id, false);
  }
  const startX = e.clientX,
    startY = e.clientY;
  let moved = false;
  const onMove = (ev) => {
    if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 5) {
      moved = true;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    }
  };
  const onUp = (ev) => {
    window.removeEventListener("mousemove", onMove);
    window.removeEventListener("mouseup", onUp);
    if (!moved) openNodeMenu(node, ev.clientX, ev.clientY);
  };
  window.addEventListener("mousemove", onMove);
  window.addEventListener("mouseup", onUp);
  startLink(node, e);
});

function startNodeDrag(node, e) {
  const start = screenToWorld(e.clientX, e.clientY);
  const offX = node.x - start.x;
  const offY = node.y - start.y;
  const el = S.nodeEls.get(node.id);
  let moved = false;
  const selected = getSelectedNodes();
  if (!selected.some((n) => n.id === node.id)) selected.push(node);
  const initialPositions = selected.map((n) => ({ id: n.id, x: n.x, y: n.y }));
  const originX = node.x,
    originY = node.y;
  pushUndoSnapshot();
  _suppressAutoDrop = true;
  el.classList.add("dragging");
  const move = (ev) => {
    moved = true;
    const p = screenToWorld(ev.clientX, ev.clientY);
    let targetX = p.x + offX;
    let targetY = p.y + offY;
    if (ev.shiftKey) {
      targetX = snapToGrid(targetX);
      targetY = snapToGrid(targetY);
    }
    const dx = targetX - originX;
    const dy = targetY - originY;
    initialPositions.forEach((ip) => {
      const sn = getNode(ip.id);
      if (!sn) return;
      sn.x = ip.x + dx;
      sn.y = ip.y + dy;
      const sel = S.nodeEls.get(sn.id);
      if (sel) {
        sel.style.left = sn.x + "px";
        sel.style.top = sn.y + "px";
      }
    });
    initialPositions.forEach((ip) => updateEdgesForNode(ip.id));
  };
  const up = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    el.classList.remove("dragging");
    _suppressAutoDrop = false;
    if (!moved) undoStack.pop();
    else markDirty();
    dropAutoCreatedIfEmpty();
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
}
function startLink(fromNode, e) {
  canvas.classList.add("linking");
  const temp = document.createElementNS(SVGNS, "path");
  temp.setAttribute("class", "edge-temp");
  edgeLayer.appendChild(temp);
  const move = (ev) => {
    const p = screenToWorld(ev.clientX, ev.clientY);
    const geo = edgeGeom(fromNode, { x: p.x, y: p.y }, { bend: 1 });
    temp.setAttribute("d", geo.d);
  };
  move(e);
  let done = false;
  const up = (ev) => {
    if (done) return;
    done = true;
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("mousemove", move);
    window.removeEventListener("mouseup", up);
    canvas.classList.remove("linking");
    temp.remove();
    const target = document.elementFromPoint(ev.clientX, ev.clientY);
    const targetEl = target && target.closest(".node");
    if (!targetEl) return;
    const toNode = getNode(targetEl.dataset.id);
    if (!toNode || toNode.id === fromNode.id) return;
    const exists = S.edges.some(
      (x) =>
        (x.from === fromNode.id && x.to === toNode.id) ||
        (x.from === toNode.id && x.to === fromNode.id),
    );
    if (exists) {
      toast(t("toast.edgeExists"));
      return;
    }
    createEdge(fromNode, toNode);
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("mousemove", move);
  window.addEventListener("mouseup", up);
}

function createEdge(fromNode, toNode) {
  pushUndoSnapshot();
  const eid = "e" + S.uid++;
  const newEdge = {
    id: eid,
    from: fromNode.id,
    to: toNode.id,
    state: "default",
    label: "",
    bend: stableBend(eid),
  };
  S.edges.push(newEdge);
  renderEdges();
  updateStatus();
  markDirty();
  const o = S.edgeEls.get(newEdge.id);
  if (o) o.path.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
  return newEdge;
}

// ============ RUBBER BAND ============
function startRubberBand(e) {
  const r = canvas.getBoundingClientRect();
  const startX = e.clientX - r.left;
  const startY = e.clientY - r.top;

  const band = document.createElement("div");
  band.className = "rubber-band";
  band.style.cssText = `
    position:absolute;left:${startX}px;top:${startY}px;
    width:0;height:0;border:1px dashed var(--accent);
    background:rgba(107,140,255,.08);pointer-events:none;z-index:1000;
    border-radius:2px;`;
  canvas.appendChild(band);

  const move = (ev) => {
    const cx = ev.clientX - r.left;
    const cy = ev.clientY - r.top;
    band.style.left = Math.min(startX, cx) + "px";
    band.style.top = Math.min(startY, cy) + "px";
    band.style.width = Math.abs(cx - startX) + "px";
    band.style.height = Math.abs(cy - startY) + "px";
  };
  const up = (ev) => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    band.remove();
    const cx = ev.clientX - r.left;
    const cy = ev.clientY - r.top;
    const tl = screenToWorld(
      Math.min(startX, cx) + r.left,
      Math.min(startY, cy) + r.top,
    );
    const br = screenToWorld(
      Math.max(startX, cx) + r.left,
      Math.max(startY, cy) + r.top,
    );
    if (!ev.ctrlKey && !ev.metaKey) multiSelect.clear();
    S.nodes.forEach((n) => {
      if (n.x >= tl.x && n.x <= br.x && n.y >= tl.y && n.y <= br.y) {
        multiSelect.add(n.id);
      }
    });
    refreshSelectionVisual();
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
}

// ============ CANVAS CONTEXT MENU ============
function openCanvasContextMenu(x, y) {
  document.querySelectorAll(".canvas-ctx-menu").forEach((el) => el.remove());
  const menu = document.createElement("div");
  menu.className = "canvas-ctx-menu node-menu";
  menu.style.cssText = `position:fixed;left:${x}px;top:${y}px;z-index:9999`;
  const items = [
    { label: t("hotkey.paste"), action: "paste", disabled: !clipboard },
    { label: t("hotkey.selectAll"), action: "select-all" },
    {
      label: t("hotkey.duplicate"),
      action: "duplicate",
      disabled: !hasSelection(),
    },
    { sep: true },
    {
      label: t("hotkey.undo") + " (Ctrl+Z)",
      action: "undo",
      disabled: !undoStack.length,
    },
    {
      label: t("hotkey.redo") + " (Ctrl+Y)",
      action: "redo",
      disabled: !redoStack.length,
    },
    { sep: true },
    { label: t("hotkey.commandPalette") + " (Ctrl+K)", action: "palette" },
    { label: t("hotkey.export") + " (Ctrl+E)", action: "export" },
    { label: t("view.fit"), action: "fit" },
    { label: t("edit.clear"), action: "clear", danger: true },
  ];
  menu.innerHTML = items
    .map((it) => {
      if (it.sep) return `<div class="node-menu-sep"></div>`;
      const cls =
        "node-menu-item" +
        (it.danger ? " danger" : "") +
        (it.disabled ? " disabled" : "");
      const style = it.disabled
        ? ' style="opacity:.4;pointer-events:none"'
        : "";
      return `<button class="${cls}" data-action="${it.action}"${style}>${it.label}</button>`;
    })
    .join("");
  document.body.appendChild(menu);

  const r = menu.getBoundingClientRect();
  if (r.right > innerWidth - 8) menu.style.left = x - r.width + "px";
  if (r.bottom > innerHeight - 8) menu.style.top = y - r.height + "px";

  menu.addEventListener("click", async (ev) => {
    const btn = ev.target.closest(".node-menu-item");
    if (!btn) return;
    const action = btn.dataset.action;
    menu.remove();
    if (action === "paste") pasteClipboard();
    else if (action === "select-all") selectAll();
    else if (action === "duplicate") duplicateSelection();
    else if (action === "undo") undo();
    else if (action === "redo") redo();
    else if (action === "palette") openCommandPalette();
    else if (action === "export") openExportModal();
    else if (action === "fit") $("btnFit")?.click();
    else if (action === "clear") $("btnClear")?.click();
  });

  const close = (ev) => {
    if (!menu.contains(ev.target)) {
      menu.remove();
      document.removeEventListener("pointerdown", close, true);
    }
  };
  setTimeout(() => document.addEventListener("pointerdown", close, true), 0);
}

// ============ QUICK CREATE ============
function openQuickCreate(worldX, worldY, screenX, screenY) {
  document.querySelectorAll(".quick-create").forEach((el) => el.remove());
  const recent = JSON.parse(localStorage.getItem(RECENT_TYPES_KEY) || "[]");
  const defaults = [
    "person",
    "phone",
    "email",
    "username",
    "company",
    "location",
    "note",
    "doc_passport",
    "social_vk",
    "social_tg",
    "vehicle",
    "bank",
  ];
  const list = [...new Set([...recent, ...defaults])].slice(0, 12);

  const menu = document.createElement("div");
  menu.className = "quick-create";
  menu.style.left = screenX + "px";
  menu.style.top = screenY + "px";
  menu.innerHTML = list
    .map((tp) => {
      const ent = EMAP[tp];
      if (!ent) return "";
      return `<button class="quick-create-item" data-type="${tp}">
      <span class="quick-create-icon" style="color: rgb(${ent.c})"><svg viewBox="0 0 24 24">${ICONS[tp] || ICONS.note}</svg></span>
      <span>${ent.name}</span>
    </button>`;
    })
    .join("");
  document.body.appendChild(menu);

  const r = menu.getBoundingClientRect();
  if (r.right > innerWidth - 8) menu.style.left = screenX - r.width + "px";
  if (r.bottom > innerHeight - 8) menu.style.top = screenY - r.height + "px";

  menu.addEventListener("click", (ev) => {
    const btn = ev.target.closest(".quick-create-item");
    if (!btn) return;
    const type = btn.dataset.type;
    let recent = JSON.parse(localStorage.getItem(RECENT_TYPES_KEY) || "[]");
    recent = [type, ...recent.filter((t) => t !== type)].slice(0, 10);
    localStorage.setItem(RECENT_TYPES_KEY, JSON.stringify(recent));
    menu.remove();
    createNode(type, worldX, worldY);
  });

  const close = (ev) => {
    if (!menu.contains(ev.target)) {
      menu.remove();
      document.removeEventListener("pointerdown", close, true);
    }
  };
  setTimeout(() => document.addEventListener("pointerdown", close, true), 0);
}

// ============ PAN & ZOOM ============
canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 && e.button !== 1) return;
  if (e.target.closest(".node")) return;
  if (e.target.closest(".databar") || e.target.closest(".status")) return;
  if (e.target.closest(".edge-hit")) return;

  if (e.ctrlKey && e.altKey && e.button === 0) {
    e.preventDefault();
    const p = screenToWorld(e.clientX, e.clientY);
    openQuickCreate(p.x, p.y, e.clientX, e.clientY);
    return;
  }
  if (e.shiftKey && e.button === 0) {
    e.preventDefault();
    startRubberBand(e);
    return;
  }

  const emptySelectedId = S.selectedNode;
  let emptySelectedIsEmpty = false;
  if (emptySelectedId) {
    const n = getNode(emptySelectedId);
    if (n && !n.data && !n.attachment) emptySelectedIsEmpty = true;
  }

  closeEdgeMenu();

  const sx = e.clientX,
    sy = e.clientY;
  const px = S.pan.x,
    py = S.pan.y;
  let moved = false;
  canvas.classList.add("panning");

  const move = (ev) => {
    if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 3) moved = true;
    S.pan.x = px + (ev.clientX - sx);
    S.pan.y = py + (ev.clientY - sy);
    applyTransform();
  };
  const up = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    canvas.classList.remove("panning");
    if (!moved && !e.ctrlKey && !e.metaKey) {
      if (emptySelectedIsEmpty) {
        removeEmptyNode(emptySelectedId);
      }
      clearSelection({ removeEmpty: false });
    }
    saveState();
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
});
canvas.addEventListener(
  "wheel",
  (e) => {
    if (e.ctrlKey && e.altKey) return;
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    const mx = e.clientX - r.left;
    const my = e.clientY - r.top;
    const wx = (mx - S.pan.x) / S.scale;
    const wy = (my - S.pan.y) / S.scale;
    const f = Math.exp(-e.deltaY * 0.0014);
    S.scale = clamp(S.scale * f, 0.2, 3.5);
    S.pan.x = mx - wx * S.scale;
    S.pan.y = my - wy * S.scale;
    applyTransform();
    saveState();
  },
  { passive: false },
);
canvas.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  if (e.target.closest(".node")) return;
  if (e.target.closest(".edge-hit")) return;
  if (e.target.closest(".databar")) return;
  openCanvasContextMenu(e.clientX, e.clientY);
});

function zoomTo(target) {
  const r = canvas.getBoundingClientRect();
  const mx = r.width / 2,
    my = r.height / 2;
  const wx = (mx - S.pan.x) / S.scale;
  const wy = (my - S.pan.y) / S.scale;
  S.scale = clamp(target, 0.2, 3.5);
  S.pan.x = mx - wx * S.scale;
  S.pan.y = my - wy * S.scale;
  applyTransform();
  saveState();
}
function zoomBy(f) {
  zoomTo(S.scale * f);
}

function focusMetadataNode(nodeId, duration = 300) {
  const node = getNode(nodeId);
  if (!node) return;
  const rect = canvas.getBoundingClientRect();
  const start = { x: S.pan.x, y: S.pan.y };
  const end = {
    x: rect.width / 2 - node.x * S.scale,
    y: rect.height / 2 - node.y * S.scale,
  };
  const started = performance.now();
  const step = (now) => {
    const progress = Math.min(1, (now - started) / Math.max(1, duration));
    const eased = 1 - Math.pow(1 - progress, 3);
    S.pan.x = start.x + (end.x - start.x) * eased;
    S.pan.y = start.y + (end.y - start.y) * eased;
    applyTransform();
    if (progress < 1) requestAnimationFrame(step);
    else saveState();
  };
  requestAnimationFrame(step);
}

document.addEventListener(
  "wheel",
  (e) => {
    if (!e.ctrlKey || !e.altKey) return;
    e.preventDefault();
    e.stopPropagation();
    const s = loadSettings();
    const cur = s.fontSize || 100;
    const step = e.deltaY < 0 ? 5 : -5;
    const next = clamp(cur + step, 85, 140);
    if (next === cur) return;
    applyFontSize(next);
    toast(t("toast.fontSize", { v: next }));
  },
  { passive: false, capture: true },
);

// ============ LAYOUT APPLY ============
function fitNodesToViewport(nodes, padding = 80) {
  if (!nodes.length) return;
  const minX = Math.min(...nodes.map((n) => n.x)) - padding;
  const maxX = Math.max(...nodes.map((n) => n.x)) + padding;
  const minY = Math.min(...nodes.map((n) => n.y)) - padding;
  const maxY = Math.max(...nodes.map((n) => n.y)) + padding;
  const w = Math.max(maxX - minX, 1);
  const h = Math.max(maxY - minY, 1);
  const r = canvas.getBoundingClientRect();
  const nextScale = clamp(Math.min(r.width / w, r.height / h), 0.2, 1.8);
  S.scale = nextScale;
  S.pan.x = r.width / 2 - ((minX + maxX) / 2) * S.scale;
  S.pan.y = r.height / 2 - ((minY + maxY) / 2) * S.scale;
  applyTransform();
  saveState();
}

async function applyLayout(kind, opts = {}) {
  const selected = getSelectedNodes();
  const useSelection = selected.length > 1;
  let targetNodes, targetEdges;
  if (useSelection) {
    targetNodes = selected;
    const ids = new Set(selected.map((n) => n.id));
    targetEdges = S.edges.filter((e) => ids.has(e.from) && ids.has(e.to));
  } else {
    targetNodes = S.nodes;
    targetEdges = S.edges;
  }
  if (targetNodes.length < 2) {
    toast(t("toast.layoutFewNodes"));
    return;
  }

  toast(t("toast.layouting"));
  pushUndoSnapshot();

  let cx = 0,
    cy = 0;
  targetNodes.forEach((n) => {
    cx += n.x;
    cy += n.y;
  });
  cx /= targetNodes.length;
  cy /= targetNodes.length;

  let positions;
  if (kind === "force") {
    positions = layoutForceDirected(targetNodes, targetEdges, {
      iterations: targetNodes.length > 300 ? 200 : 400,
      width: 1400,
      height: 1000,
      linkDist: 160,
      charge: 1.0,
    });
  } else if (kind === "force-compact") {
    positions = layoutForceCompact(targetNodes, targetEdges, {
      iterations: targetNodes.length > 300 ? 220 : 320,
      width: 1200,
      height: 900,
      linkDist: 140,
      charge: 1.3,
      gravity: 0.025,
      fitScale: 1.1,
    });
  } else if (kind === "hierarchical") {
    positions = layoutHierarchical(targetNodes, targetEdges, {
      rootId: opts.rootId || null,
      levelGapY: 140,
      nodeGapX: 180,
      direction: "vertical",
    });
  } else if (kind === "hierarchical-horizontal") {
    positions = layoutHierarchical(targetNodes, targetEdges, {
      rootId: opts.rootId || null,
      levelGapY: 180,
      nodeGapX: 210,
      direction: "horizontal",
    });
  } else if (kind === "radial") {
    positions = layoutRadial(targetNodes, targetEdges, {
      ringGap: 180,
      minRadius: 90,
    });
  } else if (kind === "circular") {
    positions = layoutCircular(targetNodes, { radius: 220 });
  } else if (kind === "grid") {
    positions = layoutGrid(targetNodes, { cellX: 170, cellY: 150 });
  } else if (kind === "cluster") {
    positions = layoutCluster(targetNodes, targetEdges, {});
  } else return;

  positions.forEach((p) => {
    p.x += cx;
    p.y += cy;
  });
  await animateLayout(positions, S.nodeEls, targetNodes, targetEdges, 620);
  fitNodesToViewport(targetNodes, 90);
  const touchedIds = new Set(targetNodes.map((n) => n.id));
  S.edges.forEach((e) => {
    if (touchedIds.has(e.from) || touchedIds.has(e.to))
      updateEdgesForNode(e.from);
  });
  markDirty();
  toast(t("toast.layoutDone"));
}

// ============ LAYOUT MENU (боковая панель справа) ============
const LAYOUT_GROUPS = [
  {
    key: "tree",
    titleKey: "layout.group.tree",
    items: [
      {
        kind: "hierarchical",
        titleKey: "layout.hierarchical",
        hintKey: "layout.hierarchical.hint",
        icon: `<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="4" rx="1"/><rect x="3" y="17" width="6" height="4" rx="1"/><rect x="15" y="17" width="6" height="4" rx="1"/><path d="M12 7v4M6 17v-4h12v4"/></svg>`,
      },
      {
        kind: "hierarchical-horizontal",
        titleKey: "layout.hierarchicalHorizontal",
        hintKey: "layout.hierarchicalHorizontal.hint",
        icon: `<svg viewBox="0 0 24 24"><rect x="3" y="9" width="4" height="6" rx="1"/><rect x="17" y="3" width="4" height="6" rx="1"/><rect x="17" y="15" width="4" height="6" rx="1"/><path d="M7 12h6M17 12h-4V6M17 12h-4v6"/></svg>`,
      },
    ],
  },
  {
    key: "radial",
    titleKey: "layout.group.radial",
    items: [
      {
        kind: "radial",
        titleKey: "layout.radial",
        hintKey: "layout.radial.hint",
        icon: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/></svg>`,
      },
      {
        kind: "circular",
        titleKey: "layout.circular",
        hintKey: "layout.circular.hint",
        icon: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="4" r="1.5"/><circle cx="18" cy="8" r="1.5"/><circle cx="18" cy="16" r="1.5"/><circle cx="12" cy="20" r="1.5"/><circle cx="6" cy="16" r="1.5"/><circle cx="6" cy="8" r="1.5"/></svg>`,
      },
    ],
  },
  {
    key: "force",
    titleKey: "layout.group.force",
    items: [
      {
        kind: "force",
        titleKey: "layout.force",
        hintKey: "layout.force.hint",
        icon: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2.5"/><circle cx="5" cy="5" r="1.8"/><circle cx="19" cy="5" r="1.8"/><circle cx="5" cy="19" r="1.8"/><circle cx="19" cy="19" r="1.8"/><path d="M7 7l3 3M17 7l-3 3M7 17l3-3M17 17l-3-3"/></svg>`,
      },
      {
        kind: "force-compact",
        titleKey: "layout.forceCompact",
        hintKey: "layout.forceCompact.hint",
        icon: `<svg viewBox="0 0 24 24"><path d="M4 12c2.5-4.5 6.2-6.7 16-7"/><path d="M12 4v16"/><path d="M4 12h16"/><circle cx="12" cy="12" r="2.5"/></svg>`,
      },
    ],
  },
  {
    key: "other",
    titleKey: "layout.group.other",
    items: [
      {
        kind: "grid",
        titleKey: "layout.grid",
        hintKey: "layout.grid.hint",
        icon: `<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>`,
      },
      {
        kind: "cluster",
        titleKey: "layout.cluster",
        hintKey: "layout.cluster.hint",
        icon: `<svg viewBox="0 0 24 24"><path d="M7 8h10M7 12h10M7 16h10"/><circle cx="5" cy="8" r="1.5"/><circle cx="5" cy="12" r="1.5"/><circle cx="5" cy="16" r="1.5"/></svg>`,
      },
    ],
  },
];

const LAYOUT_HOTKEYS = {
  1: "hierarchical",
  2: "hierarchical-horizontal",
  3: "radial",
  4: "circular",
  5: "force",
  6: "force-compact",
  7: "grid",
  8: "cluster",
};

let layoutMenuEl = null;
let layoutTipEl = null;

function hideLayoutTip() {
  if (layoutTipEl) {
    layoutTipEl.remove();
    layoutTipEl = null;
  }
}

function closeLayoutMenu() {
  hideLayoutTip();
  if (layoutMenuEl) {
    layoutMenuEl.remove();
    layoutMenuEl = null;
  }
}

function showLayoutTip(btn, titleKey, hintKey) {
  hideLayoutTip();
  const tip = document.createElement("div");
  tip.className = "layout-tip";
  tip.innerHTML =
    `<div class="layout-tip-title">${t(titleKey)}</div>` +
    `<div class="layout-tip-hint">${t(hintKey)}</div>`;
  document.body.appendChild(tip);
  layoutTipEl = tip;

  // Позиционируем слева от кнопки, вертикально центрируем
  const r = btn.getBoundingClientRect();
  const tipRect = tip.getBoundingClientRect();
  let left = r.left - tipRect.width - 10;
  let top = r.top + r.height / 2 - tipRect.height / 2;
  if (document.body.classList.contains("metadata-tags-open")) {
    const panelWidth = Math.min(420, innerWidth - 28);
    left = Math.min(left, innerWidth - panelWidth - tipRect.width - 24);
  }
  if (left < 8) left = r.right + 10; // если не влезает — справа
  if (top < 8) top = 8;
  if (top + tipRect.height > innerHeight - 8)
    top = innerHeight - tipRect.height - 8;

  tip.style.left = left + "px";
  tip.style.top = top + "px";
  requestAnimationFrame(() => tip.classList.add("show"));
}

function openLayoutMenu() {
  // Повторное нажатие на "Упорядочить" закрывает панель
  if (layoutMenuEl) {
    closeLayoutMenu();
    return;
  }

  const menu = document.createElement("div");
  menu.className = "layout-menu";
  menu.innerHTML = LAYOUT_GROUPS.map(
    (group) => `
    <div class="layout-menu-group">
      <div class="layout-menu-group-title">${t(group.titleKey)}</div>
      <div class="layout-menu-item-row">
        ${group.items
          .map(
            (item) => `
          <button class="layout-menu-item" data-kind="${item.kind}" aria-label="${t(item.titleKey)}">
            ${item.icon}
          </button>
        `,
          )
          .join("")}
      </div>
    </div>
  `,
  ).join("");
  document.body.appendChild(menu);
  layoutMenuEl = menu;

  // Тултипы при наведении
  menu.querySelectorAll(".layout-menu-item").forEach((btn) => {
    const item = LAYOUT_GROUPS.flatMap((group) => group.items).find(
      (k) => k.kind === btn.dataset.kind,
    );
    if (!item) return;
    btn.addEventListener("mouseenter", () =>
      showLayoutTip(btn, item.titleKey, item.hintKey),
    );
    btn.addEventListener("mouseleave", hideLayoutTip);
  });

  // Применение раскладки. Панель НЕ закрываем — можно применять несколько подряд.
  menu.addEventListener("click", async (ev) => {
    const btn = ev.target.closest(".layout-menu-item");
    if (!btn) return;
    await applyLayout(btn.dataset.kind);
  });

  const onKey = (e) => {
    if (e.key === "Escape") {
      closeLayoutMenu();
      document.removeEventListener("keydown", onKey);
    }
  };
  document.addEventListener("keydown", onKey);
}

// ============ EXPORT — MODAL ============
const EXPORT_FORMATS = {
  png: {
    label: "PNG",
    desc: () => t("export.card.png"),
    icon: `<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>`,
    ext: "png",
  },
  svg: {
    label: "SVG",
    desc: () => t("export.card.svg"),
    icon: `<svg viewBox="0 0 24 24"><path d="m12 2 8 4v12l-8 4-8-4V6z"/><path d="m12 22V12M4 6l8 6 8-6"/></svg>`,
    ext: "svg",
  },
  pdf: {
    label: "PDF",
    desc: () => t("export.card.pdf"),
    icon: `<svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9 15h6M9 18h4"/></svg>`,
    ext: "pdf",
  },
  graphml: {
    label: "GraphML",
    desc: () => t("export.card.graphml"),
    icon: `<svg viewBox="0 0 24 24"><circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="12" cy="18" r="2.5"/><path d="M8.5 6h7M6.8 8.4l4 7.2M17.2 8.4l-4 7.2"/></svg>`,
    ext: "graphml",
  },
};

function openExportModal() {
  const c = getActive();
  if (!c || !S.nodes.length) {
    toast(t("toast.exportEmpty"));
    return;
  }

  modalEl.replaceChildren();
  const title = document.createElement("h2");
  title.textContent = t("export.title");
  const subtitle = document.createElement("p");
  subtitle.className = "desc";
  subtitle.textContent = t("export.subtitle");
  const grid = document.createElement("div");
  grid.className = "export-grid";
  for (const [key, format] of Object.entries(EXPORT_FORMATS)) {
    const button = document.createElement("button");
    button.className = "export-card";
    button.dataset.format = key;
    const icon = document.createElement("span");
    icon.className = "export-card-icon";
    icon.innerHTML = format.icon;
    const body = document.createElement("span");
    const label = document.createElement("div");
    label.className = "export-card-title";
    label.textContent = format.label;
    const desc = document.createElement("div");
    desc.className = "export-card-desc";
    desc.textContent = format.desc();
    body.append(label, desc);
    button.append(icon, body);
    button.addEventListener("click", () => openExportDestinationModal(key));
    grid.appendChild(button);
  }
  const actions = document.createElement("div");
  actions.className = "modal-actions";
  const cancel = document.createElement("button");
  cancel.className = "btn";
  cancel.textContent = t("common.cancel");
  cancel.addEventListener("click", () => modalBg.classList.remove("show"));
  actions.appendChild(cancel);
  modalEl.append(title, subtitle, grid, actions);
  modalBg.classList.add("show");
}

async function openExportDestinationModal(format) {
  const c = getActive();
  if (!c) return;
  modalBg.classList.remove("show");
  await exportGraph(format, c);
}

async function exportGraph(format, c) {
  if (!c || !S.nodes.length) {
    toast(t("toast.exportEmpty"));
    return;
  }
  toast(t("toast.exporting"));
  try {
    const base = sanitizeFileName(c.name);
    const fmtInfo = EXPORT_FORMATS[format];
    let bytes;
    if (format === "svg") {
      const { svg } = buildSvgString(S.nodes, S.edges, ICONS, EMAP);
      bytes = Array.from(new TextEncoder().encode(svg));
    } else if (format === "png") {
      const { svg, width, height } = buildSvgString(
        S.nodes,
        S.edges,
        ICONS,
        EMAP,
      );
      bytes = Array.from(await rasterizeToPng(svg, width, height, 4));
    } else if (format === "pdf") {
      const { svg, width, height } = buildSvgString(
        S.nodes,
        S.edges,
        ICONS,
        EMAP,
      );
      const {
        bytes: jpegBytes,
        width: w,
        height: h,
      } = await rasterizeToJpeg(svg, width, height, 2, 0.92);
      bytes = Array.from(buildPdfBytes(jpegBytes, w, h));
    } else if (format === "graphml") {
      const xml = buildGraphmlString(S.nodes, S.edges, EMAP);
      bytes = Array.from(new TextEncoder().encode(xml));
    } else {
      return;
    }
    const savedName = await tauriInvoke("save_export_dialog", {
      fileName: `${base}.${fmtInfo.ext}`,
      extension: fmtInfo.ext,
      data: bytes,
    });
    if (savedName) toast(t("toast.exported", { path: savedName }));
  } catch (err) {
    toast(t("toast.exportError", { err: t("common.error") }));
  }
}

// ============ FLOATING TOOLS ============
$("btnZoomIn")?.addEventListener("click", () => zoomBy(1.25));
$("btnZoomOut")?.addEventListener("click", () => zoomBy(1 / 1.25));
$("btnZoomReset")?.addEventListener("click", () => zoomTo(1));
$("btnFit")?.addEventListener("click", () => {
  if (!S.nodes.length) {
    S.pan = { x: 0, y: 0 };
    S.scale = 1;
    applyTransform();
    return;
  }
  fitNodesToViewport(S.nodes, 160);
});
$("btnLayout")?.addEventListener("click", (e) => {
  openLayoutMenu(e.currentTarget);
});
$("btnExport")?.addEventListener("click", () => openExportModal());

function fitToSelection() {
  const sel = getSelectedNodes();
  if (!sel.length) {
    $("btnFit")?.click();
    return;
  }
  fitNodesToViewport(sel, 160);
}
$("btnSave")?.addEventListener("click", () => saveCanvasQuiet());
$("btnOpen")?.addEventListener("click", () => openOsin());
$("btnClear")?.addEventListener("click", async () => {
  if (!S.nodes.length) return;
  const choice = await showConfirmModal({
    title: t("modal.clear.title"),
    message: t("modal.clear.msg"),
    buttons: [
      { label: t("common.cancel"), value: "cancel" },
      { label: t("modal.clear.ok"), value: "clear", primary: true },
    ],
  });
  if (choice !== "clear") return;
  pushUndoSnapshot();
  S.nodeEls.forEach((el) => el.remove());
  S.edgeEls.forEach((o) => o.group.remove());
  S.nodes = [];
  S.edges = [];
  S.nodeEls.clear();
  S.edgeEls.clear();
  multiSelect.clear();
  S.selectedNode = null;
  closeDataBar();
  updateStatus();
  emptyHint.classList.remove("hide");
  S.pan = { x: 0, y: 0 };
  S.scale = 1;
  applyTransform();
  markDirty();
  toast(t("toast.canvasCleared"));
});

// ============ SAVE / OPEN ============
function sanitizeFileName(name) {
  return (
    (name || "untitled").replace(/[\\/:*?"<>|]/g, "_").trim() || "untitled"
  );
}

function osinPayload(c) {
  return {
    version: 3,
    name: c.name,
    nodes: c.nodes,
    edges: c.edges,
    tags: Array.isArray(c.tags) ? c.tags : [],
    view: { pan: c.pan, scale: c.scale },
  };
}

function getNextUid(nodes, edges) {
  let maximum = 0;
  for (const item of [...nodes, ...edges]) {
    const match = /^[ne](\d+)$/.exec(item.id);
    if (match) maximum = Math.max(maximum, Number(match[1]));
  }
  return maximum + 1;
}

async function saveCanvasQuiet(canvasToSave = getActive()) {
  const c = canvasToSave;
  if (!c) {
    toast(t("toast.noCanvas"));
    return false;
  }
  if (c === getActive()) commitActive();
  try {
    const payload = osinPayload(c);
    let saved;
    if (c.fileToken) {
      await tauriInvoke("save_osin", { fileToken: c.fileToken, payload });
      saved = { fileToken: c.fileToken };
    } else {
      saved = await tauriInvoke("save_osin_dialog", {
        payload,
        defaultName: `${sanitizeFileName(c.name)}.osin`,
      });
    }
    if (!saved) return false;
    c.fileToken = saved.fileToken;
    c.dirty = false;
    c.autoCreated = false;
    if (saved.fileName) c.name = saved.fileName.replace(/\.osin$/i, "");
    if (c === getActive()) renderTabs();
    saveState();
    toast(t("toast.savedAs", { name: c.name }));
    return true;
  } catch (err) {
    toast(toUserMessage(err, t("file.saveError")));
    return false;
  }
}

async function saveAsCanvas() {
  const c = getActive();
  if (!c) {
    toast(t("toast.noCanvas"));
    return;
  }
  commitActive();
  try {
    const saved = await tauriInvoke("save_osin_dialog", {
      payload: osinPayload(c),
      defaultName: `${sanitizeFileName(c.name)}.osin`,
    });
    if (!saved) return;
    c.fileToken = saved.fileToken;
    c.dirty = false;
    c.autoCreated = false;
    if (saved.fileName) c.name = saved.fileName.replace(/\.osin$/i, "");
    renderTabs();
    saveState();
    toast(t("toast.savedAs", { name: c.name }));
  } catch (err) {
    toast(toUserMessage(err, t("file.saveError")));
  }
}

async function openOsin() {
  let picked;
  try {
    picked = await tauriInvoke("pick_osin_file");
  } catch (err) {
    toast(toUserMessage(err, t("toast.errorOpen")));
    return;
  }
  if (!picked) return;
  let opened;
  try {
    opened = await tauriInvoke("open_osin", { fileToken: picked.fileToken });
  } catch (err) {
    toast(toUserMessage(err, t("toast.errorOpen")));
    return;
  }
  try {
    const data = opened.payload;
    const id = "c" + Date.now() + Math.random().toString(36).slice(2, 6);
    const canvasData = {
      id,
      name: picked.fileName.replace(/\.osin$/i, ""),
      nodes: data.nodes,
      edges: data.edges,
      tags: Array.isArray(data.tags) ? data.tags : [],
      pan: data.view?.pan || { x: 0, y: 0 },
      scale: data.view?.scale ?? 1,
      uid: getNextUid(data.nodes, data.edges),
      dirty: false,
      fileToken: picked.fileToken,
      autoCreated: false,
    };
    if (!validateCanvasSnapshot(canvasData)) throw new Error("invalid-payload");
    S.canvases.set(id, canvasData);
    setActiveCanvas(id);
    saveState();
    toast(t("toast.opened", { name: canvasData.name }));
  } catch (err) {
    toast(toUserMessage(err, t("toast.errorOpen")));
  }
}

// ============ COMMAND PALETTE ============
let cmdPaletteEl = null;
let cmdPaletteInput = null;
let cmdPaletteList = null;
let cmdPaletteItems = [];
let cmdPaletteFiltered = [];
let cmdPaletteIdx = 0;

function openCommandPalette() {
  if (cmdPaletteEl) {
    closeCommandPalette();
    return;
  }
  cmdPaletteEl = document.createElement("div");
  cmdPaletteEl.className = "cmd-palette-bg";
  cmdPaletteEl.innerHTML = `
    <div class="cmd-palette">
      <input type="text" id="cmdPaletteInput" placeholder="${t("sidebar.search")}" autocomplete="off" spellcheck="false">
      <div class="cmd-palette-list" id="cmdPaletteList"></div>
      <div class="cmd-palette-hint">
        <kbd>↑</kbd><kbd>↓</kbd> <kbd>Enter</kbd> <kbd>Esc</kbd>
      </div>
    </div>`;
  document.body.appendChild(cmdPaletteEl);
  cmdPaletteInput = document.getElementById("cmdPaletteInput");
  cmdPaletteList = document.getElementById("cmdPaletteList");
  cmdPaletteItems = buildCommandList();
  cmdPaletteFiltered = [...cmdPaletteItems];
  cmdPaletteIdx = 0;
  renderCmdPaletteList();
  cmdPaletteInput.focus();
  cmdPaletteInput.addEventListener("input", () => {
    const f = cmdPaletteInput.value.trim().toLowerCase();
    cmdPaletteFiltered = cmdPaletteItems.filter(
      (c) =>
        !f ||
        c.label.toLowerCase().includes(f) ||
        (c.hint || "").toLowerCase().includes(f),
    );
    cmdPaletteIdx = 0;
    renderCmdPaletteList();
  });
  cmdPaletteInput.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      cmdPaletteIdx = Math.min(
        cmdPaletteIdx + 1,
        cmdPaletteFiltered.length - 1,
      );
      renderCmdPaletteList();
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      cmdPaletteIdx = Math.max(cmdPaletteIdx - 1, 0);
      renderCmdPaletteList();
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const item = cmdPaletteFiltered[cmdPaletteIdx];
      if (item && !item.disabled) {
        closeCommandPalette();
        setTimeout(() => item.run(), 10);
      }
    }
    if (e.key === "Escape") {
      e.preventDefault();
      closeCommandPalette();
    }
  });
  cmdPaletteEl.addEventListener("click", (e) => {
    if (e.target === cmdPaletteEl) closeCommandPalette();
  });
}
function closeCommandPalette() {
  if (cmdPaletteEl) {
    cmdPaletteEl.remove();
    cmdPaletteEl = null;
    cmdPaletteInput = null;
    cmdPaletteList = null;
  }
}
function renderCmdPaletteList() {
  if (!cmdPaletteList) return;
  cmdPaletteList.replaceChildren();
  if (!cmdPaletteFiltered.length) {
    const empty = document.createElement("div");
    empty.className = "cmd-palette-empty";
    empty.textContent = t("sidebar.search");
    cmdPaletteList.appendChild(empty);
    return;
  }
  cmdPaletteFiltered.forEach((item, i) => {
    const d = document.createElement("div");
    d.className =
      "cmd-palette-item" +
      (i === cmdPaletteIdx ? " active" : "") +
      (item.disabled ? " disabled" : "");
    const label = document.createElement("span");
    label.className = "cmd-palette-label";
    label.textContent = item.label;
    d.appendChild(label);
    if (item.hint) {
      const hint = document.createElement("span");
      hint.style.cssText = "font-size:11px;color:var(--text-3);margin-left:8px";
      hint.textContent = item.hint;
      d.appendChild(hint);
    }
    d.addEventListener("mouseenter", () => {
      cmdPaletteIdx = i;
      renderCmdPaletteList();
    });
    d.addEventListener("click", () => {
      if (item.disabled) return;
      closeCommandPalette();
      setTimeout(() => item.run(), 10);
    });
    cmdPaletteList.appendChild(d);
    if (i === cmdPaletteIdx)
      setTimeout(() => d.scrollIntoView({ block: "nearest" }), 0);
  });
}
function buildCommandList() {
  const items = [];
  const add = (label, hint, run, disabled) =>
    items.push({ label, hint, run, disabled: !!disabled });
  add(t("hotkey.create"), "Ctrl+T", () => openCreateModal());
  add(t("hotkey.open"), "Ctrl+O", () => openOsin());
  add(t("hotkey.save"), "Ctrl+S", () => saveCanvasQuiet());
  add(t("hotkey.saveAs"), "Ctrl+Shift+S", () => saveAsCanvas());
  add(t("hotkey.closeTab"), "Ctrl+W", () => {
    if (S.activeCanvasId) closeCanvas(S.activeCanvasId);
  });
  add(t("hotkey.clear"), "Ctrl+Shift+X", () => $("btnClear")?.click());
  add(
    t("hotkey.export"),
    "Ctrl+E",
    () => openExportModal(),
    S.nodes.length === 0,
  );
  add(t("hotkey.fitAll"), "F", () => $("btnFit")?.click());
  add(
    t("hotkey.fitSelection"),
    "Shift+F",
    () => fitToSelection(),
    !hasSelection(),
  );
  add(
    t("layout.hierarchical"),
    "Ctrl+1",
    () => applyLayout("hierarchical"),
    S.nodes.length < 2,
  );
  add(
    t("layout.hierarchicalHorizontal"),
    "Ctrl+2",
    () => applyLayout("hierarchical-horizontal"),
    S.nodes.length < 2,
  );
  add(
    t("layout.radial"),
    "Ctrl+3",
    () => applyLayout("radial"),
    S.nodes.length < 2,
  );
  add(
    t("layout.circular"),
    "Ctrl+4",
    () => applyLayout("circular"),
    S.nodes.length < 2,
  );
  add(
    t("layout.force"),
    "Ctrl+5",
    () => applyLayout("force"),
    S.nodes.length < 2,
  );
  add(
    t("layout.forceCompact"),
    "Ctrl+6",
    () => applyLayout("force-compact"),
    S.nodes.length < 2,
  );
  add(
    t("layout.grid"),
    "Ctrl+7",
    () => applyLayout("grid"),
    S.nodes.length < 2,
  );
  add(
    t("layout.cluster"),
    "Ctrl+8",
    () => applyLayout("cluster"),
    S.nodes.length < 2,
  );
  add(t("hotkey.zoomReset"), "Ctrl+0", () => zoomTo(1));
  add(t("hotkey.zoomIn"), "Ctrl++", () => zoomBy(1.25));
  add(t("hotkey.zoomOut"), "Ctrl+−", () => zoomBy(1 / 1.25));
  add(t("hotkey.selectAll"), "Ctrl+A", () => selectAll());
  add(t("hotkey.copy"), "Ctrl+C", () => copySelection(), !hasSelection());
  add(t("hotkey.paste"), "Ctrl+V", () => pasteClipboard(), !clipboard);
  add(
    t("hotkey.duplicate"),
    "Ctrl+D",
    () => duplicateSelection(),
    !hasSelection(),
  );
  add(
    t("hotkey.deleteSelected"),
    "Del",
    () => deleteSelectedNodes(),
    !hasSelection(),
  );
  add(t("hotkey.undo"), "Ctrl+Z", () => undo(), !undoStack.length);
  add(t("hotkey.redo"), "Ctrl+Y", () => redo(), !redoStack.length);
  add(
    t("hotkey.search"),
    "Ctrl+F",
    () => openCanvasSearch(),
    S.nodes.length === 0,
  );
  add(t("hotkey.focus"), "Ctrl+H", () => toggleFocusMode(), !hasSelection());
  add(t("layout.force"), "", () => applyLayout("force"), S.nodes.length < 2);
  add(
    t("layout.hierarchical"),
    "",
    () => applyLayout("hierarchical"),
    S.nodes.length < 2,
  );
  add(t("layout.radial"), "", () => applyLayout("radial"), S.nodes.length < 2);
  add(t("layout.grid"), "", () => applyLayout("grid"), S.nodes.length < 2);
  add(t("settings.title"), "", () => openSettings("general"));
  add(t("help.hotkeys"), "?", () => openSettings("hotkeys"));
  return items;
}

// ============ FOCUS MODE ============
let focusMode = false;
function toggleFocusMode() {
  if (!hasSelection()) {
    toast(t("toast.selected", { n: 0 }));
    return;
  }
  focusMode = !focusMode;
  if (focusMode) {
    const selectedIds = new Set(multiSelect);
    const related = new Set(selectedIds);
    const queue = [...selectedIds];
    while (queue.length) {
      const id = queue.shift();
      S.edges.forEach((e) => {
        if (e.from === id && !related.has(e.to)) {
          related.add(e.to);
          queue.push(e.to);
        } else if (e.to === id && !related.has(e.from)) {
          related.add(e.from);
          queue.push(e.from);
        }
      });
    }
    S.nodeEls.forEach((el, id) =>
      el.classList.toggle("focus-dim", !related.has(id)),
    );
    S.edgeEls.forEach((o) => {
      const e = o.edgeRef;
      o.group.classList.toggle(
        "focus-dim",
        !(related.has(e.from) && related.has(e.to)),
      );
    });
  } else {
    S.nodeEls.forEach((el) => el.classList.remove("focus-dim"));
    S.edgeEls.forEach((o) => o.group.classList.remove("focus-dim"));
  }
}
function exitFocusModeIfActive() {
  if (!focusMode) return;
  focusMode = false;
  S.nodeEls.forEach((el) => el.classList.remove("focus-dim"));
  S.edgeEls.forEach((o) => o.group.classList.remove("focus-dim"));
}

// ============ NODE HOVER TOOLTIP ============
function initNodeTooltip() {
  const tip = document.createElement("div");
  tip.className = "node-hover-tip";
  tip.style.display = "none";
  document.body.appendChild(tip);
  let hoverTimer = null;
  nodesLayer.addEventListener("mouseover", (e) => {
    const el = e.target.closest(".node");
    if (!el) return;
    clearTimeout(hoverTimer);
    const id = el.dataset.id;
    hoverTimer = setTimeout(() => {
      const n = getNode(id);
      if (!n) return;
      const ent = EMAP[n.type];
      const edgeCount = S.edges.filter(
        (x) => x.from === id || x.to === id,
      ).length;
      const attInfo = n.attachment ? " · " + t("nodeMenu.attach") : "";
      tip.replaceChildren();
      const title = document.createElement("div");
      title.className = "node-tip-title";
      title.textContent = ent.name;
      const data = document.createElement("div");
      data.className = "node-tip-data";
      data.textContent = n.data || t("databar.placeholder");
      const meta = document.createElement("div");
      meta.className = "node-tip-meta";
      meta.textContent = `${edgeCount}${attInfo}`;
      tip.append(title, data, meta);
      const r = el.getBoundingClientRect();
      tip.style.display = "";
      const tRect = tip.getBoundingClientRect();
      let left = r.right + 8;
      let top = r.top;
      if (left + tRect.width > innerWidth - 8) left = r.left - tRect.width - 8;
      if (top + tRect.height > innerHeight - 8)
        top = innerHeight - tRect.height - 8;
      if (top < 8) top = 8;
      tip.style.left = left + "px";
      tip.style.top = top + "px";
    }, 400);
  });
  nodesLayer.addEventListener("mouseout", (e) => {
    const el = e.target.closest(".node");
    if (!el) return;
    clearTimeout(hoverTimer);
    tip.style.display = "none";
  });
}

// ============ CANVAS SEARCH ============
let canvasSearchEl = null;
function openCanvasSearch() {
  if (canvasSearchEl) return;
  canvasSearchEl = document.createElement("div");
  canvasSearchEl.className = "canvas-search";
  canvasSearchEl.innerHTML = `
    <input type="text" id="canvasSearchInput" placeholder="${t("hotkey.search")}" autocomplete="off" spellcheck="false">
    <span class="canvas-search-count" id="canvasSearchCount"></span>
    <button class="canvas-search-close" id="canvasSearchClose">×</button>`;
  document.body.appendChild(canvasSearchEl);
  const input = canvasSearchEl.querySelector("#canvasSearchInput");
  const count = canvasSearchEl.querySelector("#canvasSearchCount");
  const close = canvasSearchEl.querySelector("#canvasSearchClose");
  input.focus();
  input.addEventListener("input", () => {
    const q = input.value.trim().toLowerCase();
    S.nodeEls.forEach((el) => el.classList.remove("search-hit"));
    S.edgeEls.forEach((o) => o.group.classList.remove("search-hit"));
    if (!q) {
      count.textContent = "";
      return;
    }
    let hits = 0;
    S.nodes.forEach((n) => {
      const ent = EMAP[n.type];
      const search = (
        (n.data || "") +
        " " +
        (ent ? ent.name : "")
      ).toLowerCase();
      if (search.includes(q)) {
        const el = S.nodeEls.get(n.id);
        if (el) {
          el.classList.add("search-hit");
          hits++;
        }
      }
    });
    S.edges.forEach((e) => {
      if ((e.label || "").toLowerCase().includes(q)) {
        const o = S.edgeEls.get(e.id);
        if (o) {
          o.group.classList.add("search-hit");
          hits++;
        }
      }
    });
    count.textContent = hits ? hits : "—";
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      closeCanvasSearch();
    }
  });
  close.addEventListener("click", closeCanvasSearch);
}
function closeCanvasSearch() {
  if (!canvasSearchEl) return;
  canvasSearchEl.remove();
  canvasSearchEl = null;
  S.nodeEls.forEach((el) => el.classList.remove("search-hit"));
  S.edgeEls.forEach((o) => o.group.classList.remove("search-hit"));
}

// ============ LOCAL RECOVERY AUTOSAVE ============
const recoveryInterval = setInterval(() => {
  flushState();
}, AUTOSAVE_MS);
window.addEventListener("pagehide", () => {
  clearInterval(recoveryInterval);
  flushState();
});
window.addEventListener("beforeunload", () => {
  flushState();
});
window.addEventListener("osint-state-save-error", () => {
  toast(
    "Не удалось сохранить recovery-копию. Проверьте свободное место и размер данных.",
  );
});

// ============ WATCHDOG ============
setInterval(() => {
  if (_suppressAutoDrop) return;
  const now = Date.now();
  const toRemove = [];
  S.nodes.forEach((n) => {
    if (multiSelect.has(n.id)) return;
    if (n.data && String(n.data).trim()) return;
    if (n.attachment) return;
    const age = n._createdAt ? now - n._createdAt : 0;
    if (age > WATCHDOG_AGE) {
      toRemove.push(n.id);
    }
  });
  toRemove.forEach((id) => {
    removeEmptyNode(id);
  });
}, WATCHDOG_MS);

// ============ HELP ============
$("btnHelp")?.addEventListener("click", () => openSettings("general"));

// ============ KEYBOARD ============
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    const vb = document.getElementById("viewerBg");
    const cb = document.getElementById("cropBg");
    const sb = document.getElementById("settingsBg");
    if (vb?.classList.contains("show")) {
      closeViewer();
      return;
    }
    if (cb?.classList.contains("show")) {
      closeCrop();
      return;
    }
    if (sb?.classList.contains("show")) {
      closeSettings();
      return;
    }
  }
  const typing =
    document.activeElement === dbInput ||
    document.activeElement?.tagName === "INPUT" ||
    document.activeElement?.tagName === "TEXTAREA";
  if (e.key === "Escape") {
    if (cmdPaletteEl) {
      closeCommandPalette();
      return;
    }
    if (canvasSearchEl) {
      closeCanvasSearch();
      return;
    }
    if (modalBg.classList.contains("show")) {
      modalBg.classList.remove("show");
      return;
    }
    if (ctxMenu.classList.contains("show")) {
      closeEdgeMenu();
      return;
    }
    if (typing) return;
    clearSelection();
    return;
  }
  if (typing) return;

  if (e.ctrlKey || e.metaKey) {
    const k = e.key.toLowerCase();
    if (k === "k") {
      e.preventDefault();
      openCommandPalette();
      return;
    }
    if (k === "h") {
      e.preventDefault();
      toggleFocusMode();
      return;
    }
    if (k === "l") {
      e.preventDefault();
      const btn = $("btnLayout");
      if (btn) openLayoutMenu(btn);
      return;
    }
    if (k === "e") {
      e.preventDefault();
      openExportModal();
      return;
    }
    if (k === "a") {
      e.preventDefault();
      selectAll();
      return;
    }
    if (k === "c") {
      e.preventDefault();
      copySelection();
      return;
    }
    if (k === "v") {
      e.preventDefault();
      pasteClipboard();
      return;
    }
    if (k === "d") {
      e.preventDefault();
      duplicateSelection();
      return;
    }
    if (k === "z" && !e.shiftKey) {
      e.preventDefault();
      undo();
      return;
    }
    if (k === "y" || (k === "z" && e.shiftKey)) {
      e.preventDefault();
      redo();
      return;
    }
    if (k === "f") {
      e.preventDefault();
      if (S.nodes.length > 0) openCanvasSearch();
      else $("searchInput")?.focus();
      return;
    }
    if (e.ctrlKey && !e.altKey && !e.metaKey && /[1-8]/.test(e.key)) {
      e.preventDefault();
      const kind = LAYOUT_HOTKEYS[e.key];
      if (kind) {
        applyLayout(kind);
      }
      return;
    }
    if (e.key === "0") {
      e.preventDefault();
      zoomTo(1);
      return;
    }
    if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      zoomBy(1.25);
      return;
    }
    if (e.key === "-") {
      e.preventDefault();
      zoomBy(1 / 1.25);
      return;
    }
    if (k === "s") {
      e.preventDefault();
      if (e.shiftKey) saveAsCanvas();
      else saveCanvasQuiet();
      return;
    }
    if (k === "o") {
      e.preventDefault();
      openOsin();
      return;
    }
    if (k === "t") {
      e.preventDefault();
      openCreateModal();
      return;
    }
    if (k === "w") {
      e.preventDefault();
      if (S.activeCanvasId) closeCanvas(S.activeCanvasId);
      return;
    }
    if (k === "x" && e.shiftKey) {
      e.preventDefault();
      $("btnClear")?.click();
      return;
    }
  }

  if (e.shiftKey && (e.key === "F" || e.key === "f")) {
    e.preventDefault();
    fitToSelection();
    return;
  }
  if (e.key === "Delete" || e.key === "Backspace") {
    if (hasSelection()) {
      e.preventDefault();
      deleteSelectedNodes();
    }
    return;
  }
  if (e.key === "f" || e.key === "F") {
    $("btnFit")?.click();
    return;
  }
  if (e.key === "?") {
    $("btnHelp")?.click();
    return;
  }

  if (ctxMenu.classList.contains("show") && ctxEdgeId) {
    if (e.key === "1") {
      ctxMenu.querySelector('[data-action="confirm"]').click();
      return;
    }
    if (e.key === "2") {
      ctxMenu.querySelector('[data-action="question"]').click();
      return;
    }
    if (e.key === "0") {
      ctxMenu.querySelector('[data-action="default"]').click();
      return;
    }
    if (e.key === "l" || e.key === "L") {
      ctxMenu.querySelector('[data-action="label"]').click();
      return;
    }
    if (e.key === "r" || e.key === "R") {
      ctxMenu.querySelector('[data-action="reverse"]').click();
      return;
    }
    if (e.key === "Backspace" || e.key === "Delete") {
      ctxMenu.querySelector('[data-action="delete"]').click();
      return;
    }
  }
});

// ============ WINDOW BUTTONS ============
$("winMin")?.addEventListener("click", () =>
  tauriInvoke("window_minimize").catch(() => {}),
);
$("winMax")?.addEventListener("click", () =>
  tauriInvoke("window_toggle_maximize").catch(() => {}),
);
$("winClose")?.addEventListener("click", () =>
  tauriInvoke("window_close").catch(() => {}),
);

// ============ MENU ============
const menuMap = { file: "ddFile", view: "ddView", help: "ddHelp" };
let openMenu = null;
function closeAllDropdowns() {
  document
    .querySelectorAll(".dropdown.show")
    .forEach((dd) => dd.classList.remove("show"));
  document
    .querySelectorAll(".mb-item.active")
    .forEach((btn) => btn.classList.remove("active"));
  openMenu = null;
}
function positionDropdown(dropdown, button) {
  const rect = button.getBoundingClientRect();
  dropdown.style.left = rect.left + "px";
  dropdown.style.top = rect.bottom + 2 + "px";
}
document.querySelectorAll(".mb-item").forEach((button) => {
  button.addEventListener("mousedown", (e) => {
    e.stopPropagation();
    const key = button.dataset.menu;
    const dropdown = $(menuMap[key]);
    if (!dropdown) return;
    if (openMenu === key) {
      closeAllDropdowns();
      return;
    }
    closeAllDropdowns();
    positionDropdown(dropdown, button);
    dropdown.classList.add("show");
    button.classList.add("active");
    openMenu = key;
  });
});
document.addEventListener("mousedown", (e) => {
  if (!e.target.closest(".dropdown") && !e.target.closest(".mb-item"))
    closeAllDropdowns();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeAllDropdowns();
});
document.querySelectorAll(".dd-item").forEach((item) => {
  item.addEventListener("click", () => {
    const action = item.dataset.action;
    closeAllDropdowns();
    switch (action) {
      case "create":
        openCreateModal();
        break;
      case "open":
        openOsin();
        break;
      case "save":
        saveCanvasQuiet();
        break;
      case "save-as":
        saveAsCanvas();
        break;
      case "close-tab":
        if (S.activeCanvasId) closeCanvas(S.activeCanvasId);
        break;
      case "quit":
        tauriInvoke("window_close").catch(() => {});
        break;
      case "clear":
        $("btnClear")?.click();
        break;
      case "delete-node":
        if (hasSelection()) deleteSelectedNodes();
        break;
      case "fit":
        $("btnFit")?.click();
        break;
      case "zoom-in":
        $("btnZoomIn")?.click();
        break;
      case "zoom-out":
        $("btnZoomOut")?.click();
        break;
      case "zoom-reset":
        $("btnZoomReset")?.click();
        break;
      case "help":
        openSettings("general");
        break;
    }
  });
});

// ============ CREATE MODAL ============
function openCreateModal() {
  modalEl.innerHTML = `
    <h2>${t("modal.newCanvas.title")}</h2>
    <p class="desc">${t("modal.newCanvas.msg")}</p>
    <input type="text" id="newCanvasName" placeholder="${t("modal.newCanvas.placeholder")}" maxlength="64">
    <div class="modal-actions">
      <button class="btn" id="mCancel">${t("common.cancel")}</button>
      <button class="btn primary" id="mCreate">${t("modal.newCanvas.ok")}</button>
    </div>`;
  modalBg.classList.add("show");
  const input = $("newCanvasName");
  setTimeout(() => input.focus(), 80);
  const doCreate = () => {
    const name = input.value.trim();
    if (!name) {
      input.focus();
      return;
    }
    createCanvas(name, false);
    modalBg.classList.remove("show");
    toast(t("toast.canvasCreated"));
  };
  $("mCreate").onclick = doCreate;
  $("mCancel").onclick = () => modalBg.classList.remove("show");
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      doCreate();
    }
    if (e.key === "Escape") modalBg.classList.remove("show");
  });
}

// ============ SIDEBAR RESIZER ============
(function initResizer() {
  const resizer = document.getElementById("resizer");
  const sidebar = document.getElementById("sidebar");
  if (!resizer || !sidebar) return;
  let startX = 0,
    startW = 0,
    dragging = false;
  resizer.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    dragging = true;
    startX = e.clientX;
    startW = sidebar.getBoundingClientRect().width;
    resizer.classList.add("dragging");
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    e.preventDefault();
  });
  window.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const newW = Math.max(180, Math.min(520, startW + e.clientX - startX));
    sidebar.style.width = newW + "px";
  });
  window.addEventListener("pointerup", () => {
    if (!dragging) return;
    dragging = false;
    resizer.classList.remove("dragging");
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
    try {
      localStorage.setItem("osint-sidebar-width", sidebar.style.width);
    } catch (e) {}
  });
  try {
    const saved = localStorage.getItem("osint-sidebar-width");
    if (saved) sidebar.style.width = saved;
  } catch (e) {}
})();

// ============ NODE MENU ============
function createMetadataGraphApi(attachmentNode) {
  const attachment = attachmentNode?.attachment;
  const sourceAttachmentId = attachment?.id || null;
  return {
    sourceAttachmentId,
    fileName: attachment?.name || "изображение",
    findMetadataRoot(sourceId) {
      const attachmentAnchor = S.nodes.find(
        (node) => node.attachment?.id === sourceId,
      );
      const hasMetadataBranches = S.nodes.some(
        (node) => node.metadata && node.sourceAttachmentId === sourceId,
      );
      if (attachmentAnchor && hasMetadataBranches) return attachmentAnchor;
      return (
        S.nodes.find(
          (node) => node.metadataRoot && node.sourceAttachmentId === sourceId,
        ) || null
      );
    },
    getNode,
    getEdge,
    getNodeBounds(nodeId) {
      const node = getNode(nodeId);
      const element = S.nodeEls.get(nodeId);
      if (!node || !element) {
        return { minX: -125, minY: -85, maxX: 125, maxY: 85 };
      }
      const rect = element.getBoundingClientRect();
      const topLeft = screenToWorld(rect.left, rect.top);
      const bottomRight = screenToWorld(rect.right, rect.bottom);
      return {
        minX: topLeft.x - node.x,
        minY: topLeft.y - node.y,
        maxX: bottomRight.x - node.x,
        maxY: bottomRight.y - node.y,
      };
    },
    getExistingBounds(excludeNodeIds = []) {
      const excluded = new Set(excludeNodeIds);
      const nodes = S.nodes.filter((node) => !excluded.has(node.id));
      if (!nodes.length) return null;
      const bounds = {
        minX: Infinity,
        minY: Infinity,
        maxX: -Infinity,
        maxY: -Infinity,
      };
      for (const node of nodes) {
        const shape = this.getNodeBounds(node.id);
        bounds.minX = Math.min(bounds.minX, node.x + shape.minX);
        bounds.minY = Math.min(bounds.minY, node.y + shape.minY);
        bounds.maxX = Math.max(bounds.maxX, node.x + shape.maxX);
        bounds.maxY = Math.max(bounds.maxY, node.y + shape.maxY);
      }
      return bounds;
    },
    getCanvasWorldBounds() {
      const rect = canvas.getBoundingClientRect();
      const topLeft = screenToWorld(rect.left, rect.top);
      const bottomRight = screenToWorld(rect.right, rect.bottom);
      return {
        minX: Math.min(topLeft.x, bottomRight.x),
        minY: Math.min(topLeft.y, bottomRight.y),
        maxX: Math.max(topLeft.x, bottomRight.x),
        maxY: Math.max(topLeft.y, bottomRight.y),
      };
    },
    beginBatch() {
      const batch = {
        undo: undoStack.slice(),
        redo: redoStack.slice(),
        suppressionActive: true,
      };
      pushUndoSnapshot();
      undoSuppressionDepth++;
      return batch;
    },
    finishBatchCreation(batch) {
      if (batch?.suppressionActive) {
        undoSuppressionDepth = Math.max(0, undoSuppressionDepth - 1);
        batch.suppressionActive = false;
      }
    },
    commitBatch(batch) {
      this.finishBatchCreation(batch);
      markDirty();
    },
    addNode(type, x, y, data, properties = {}) {
      if (!EMAP[type]) {
        console.warn(`Metadata node type "${type}" is missing from ENTITIES`);
        throw new Error(
          `Не удалось создать узел типа "${type}" — тип отсутствует в каталоге`,
        );
      }
      const id = `n${S.uid++}`;
      const node = createNode(type, x, y, data, id, false);
      if (!node) {
        console.warn(
          `createNode returned null for valid metadata type "${type}"`,
        );
        return null;
      }
      Object.assign(node, {
        metadata: true,
        sourceAttachmentId,
        ...properties,
      });
      renderNodeElement(node);
      markDirty();
      return id;
    },
    addEdge(fromId, toId, relation, kind = "", status = "default") {
      const fromNode = getNode(fromId),
        toNode = getNode(toId);
      if (!fromNode || !toNode) return null;
      const edge = createEdge(fromNode, toNode);
      edge.metadata = true;
      edge.sourceAttachmentId = sourceAttachmentId;
      edge.label = relation || "";
      edge.metadataRelation = relation || "";
      edge.state =
        status === "questioned"
          ? "question"
          : ["confirmed", "question", "default"].includes(status)
            ? status
            : "default";
      edge.metadataConfidence = status === "question" ? "questioned" : status;
      renderEdges();
      markDirty();
      return edge.id;
    },
    async layoutAround(rootId, nodeIds, edgeIds, positions) {
      const root = getNode(rootId);
      if (!root) throw new Error("Корень графа метаданных не найден");
      const nodes = nodeIds.map(getNode).filter(Boolean);
      const edges = edgeIds.map(getEdge).filter(Boolean);
      await animateLayout(positions, S.nodeEls, nodes, edges, 300);
      for (const edge of edges) {
        updateEdgesForNode(edge.from);
        updateEdgesForNode(edge.to);
      }
      markDirty();
    },
    focusOn: focusMetadataNode,
    rollback(nodeIds, edgeIds, batch) {
      for (const id of [...edgeIds].reverse()) removeEdge(id, { noUndo: true });
      for (const id of [...nodeIds].reverse())
        deleteNode(id, { silent: true, noUndo: true });
      this.finishBatchCreation(batch);
      if (batch) {
        undoStack = batch.undo;
        redoStack = batch.redo;
      }
      markDirty();
    },
  };
}

async function extractPhotoMetadataForNode(node) {
  const attachment = node?.attachment;
  if (!attachment || attachment.unavailable || !isImageAttachment(attachment))
    return;
  showMetadataStatus("Ищу метаданные…", "loading");
  try {
    const metadata = await tauriInvoke("extract_photo_metadata", {
      attachmentId: attachment.id,
      sha256: attachment.sha256,
      name: attachment.name,
      mimeType: attachment.mimeType || attachment.type,
    });
    if (!hasPhotoMetadata(metadata)) {
      showMetadataStatus("Метаданные не найдены", "done");
      return;
    }
    const result = await buildMetadataGraph(
      metadata,
      node.id,
      createMetadataGraphApi(node),
    );
    if (result.status === "existing")
      showMetadataStatus("Граф метаданных уже построен", "done");
    else showMetadataStatus("Готово: построен граф метаданных", "done");
  } catch (error) {
    console.error("Metadata graph build failed:", error, {
      attachmentId: attachment.id,
      metadata,
    });
    showMetadataStatus(`Ошибка: ${String(error)}`, "error");
  }
}

async function copyTagValue(value) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
    } else {
      throw new Error("Clipboard API unavailable");
    }
  } catch {
    const textarea = document.createElement("textarea");
    textarea.value = value;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand("copy");
    textarea.remove();
    if (!copied) {
      toast(t("toast.copyError"));
      return;
    }
  }
  toast(t("toast.nodeCopied"));
}

function openMetadataTagsPanel(exifTags = [], options = {}) {
  if (!Array.isArray(exifTags) || !exifTags.length) return;
  document.querySelector(".metadata-tags-panel")?.remove();
  document.body.classList.add("metadata-tags-open");
  const panel = document.createElement("aside");
  panel.className = "metadata-tags-panel";

  const header = document.createElement("div");
  header.className = "metadata-tags-header";
  const title = document.createElement("strong");
  title.textContent = `${t("tags.exif")} (${exifTags.length})`;
  const close = document.createElement("button");
  close.type = "button";
  close.textContent = "×";
  close.setAttribute("aria-label", t("common.close"));
  close.addEventListener("click", () => {
    panel.remove();
    document.body.classList.remove("metadata-tags-open");
  });
  header.append(title, close);

  const body = document.createElement("div");
  body.className = "metadata-tags-body";

  if (!exifTags.length) {
    const empty = document.createElement("p");
    empty.className = "metadata-tags-empty";
    empty.textContent = t("tags.empty");
    body.appendChild(empty);
  } else {
    for (const tag of exifTags) {
      const row = document.createElement("div");
      row.className = "metadata-tag-row";
      const name = document.createElement("strong");
      name.textContent = `${tag.group || "EXIF"} → ${tag.name}`;
      const value = document.createElement("div");
      value.className = "metadata-tag-row-value";
      value.textContent = tag.value;
      const copy = document.createElement("button");
      copy.className = "metadata-tag-copy";
      copy.type = "button";
      copy.title = t("metadata.copyTag");
      copy.setAttribute("aria-label", t("metadata.copyTag"));
      copy.innerHTML =
        '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>';
      copy.addEventListener("click", () => copyTagValue(tag.value));
      row.append(name, value, copy);
      body.appendChild(row);
    }
  }

  panel.append(header, body);
  document.body.appendChild(panel);
}

function openExifPanelForNode(node) {
  if (
    !node?.attachment ||
    !isImageAttachment(node.attachment) ||
    node.attachment.unavailable
  )
    return;
  const metadata = node.metadataSnapshot || {};
  const tags = flattenExifTags(metadata);
  openMetadataTagsPanel(tags);
}

const nodeMenuEl = document.getElementById("nodeMenu");
let nodeMenuTargetId = null;

function closeNodeMenu() {
  if (nodeMenuEl.classList.contains("show")) {
    nodeMenuEl.classList.remove("show");
  }
  nodeMenuTargetId = null;
}
function openNodeMenu(node, x, y) {
  closeNodeMenu();
  nodeMenuTargetId = node.id;
  const items = [];
  const hasAtt = !!node.attachment;
  const canAtt = isAttachable(node);

  if (hasAtt) {
    items.push({ label: t("nodeMenu.open"), action: "open" });
    items.push({ label: t("nodeMenu.saveAs"), action: "save-as" });
    if (isImageAttachment(node.attachment) && !node.attachment.unavailable) {
      items.push({ label: t("nodeMenu.metadata"), action: "extract-metadata" });
    }
    items.push({ label: t("nodeMenu.replace"), action: "replace" });
    if (isImageAttachment(node.attachment) && !node.attachment.unavailable) {
      items.push({ label: t("nodeMenu.crop"), action: "crop" });
    }
    items.push({ sep: true });
    items.push({ label: t("nodeMenu.detach"), action: "detach", danger: true });
  } else if (canAtt) {
    items.push({ label: t("nodeMenu.attach"), action: "attach" });
    items.push({ sep: true });
  }
  items.push({ label: t("nodeMenu.rename"), action: "rename" });
  if (
    hasAtt &&
    isImageAttachment(node.attachment) &&
    !node.attachment.unavailable
  ) {
    items.push({ label: "Показать EXIF-теги", action: "show-exif" });
  }
  items.push({ label: t("nodeMenu.duplicate"), action: "duplicate" });
  items.push({ label: t("hotkey.focus"), action: "focus" });
  items.push({ sep: true });
  items.push({ label: t("nodeMenu.delete"), action: "delete", danger: true });

  nodeMenuEl.innerHTML = items
    .map((it) =>
      it.sep
        ? `<div class="node-menu-sep"></div>`
        : `<button class="node-menu-item${it.danger ? " danger" : ""}" data-action="${it.action}">${it.label}</button>`,
    )
    .join("");
  nodeMenuEl.style.left = x + "px";
  nodeMenuEl.style.top = y + "px";
  nodeMenuEl.classList.add("show");
  const r = nodeMenuEl.getBoundingClientRect();
  if (r.right > innerWidth - 8) nodeMenuEl.style.left = x - r.width + "px";
  if (r.bottom > innerHeight - 8) nodeMenuEl.style.top = y - r.height + "px";
}
document.addEventListener(
  "pointerdown",
  (e) => {
    if (!nodeMenuEl.classList.contains("show")) return;
    if (nodeMenuEl.contains(e.target)) return;
    closeNodeMenu();
  },
  true,
);

nodeMenuEl.addEventListener("click", async (e) => {
  const item = e.target.closest(".node-menu-item");
  if (!item || !nodeMenuTargetId) return;
  const action = item.dataset.action;
  const node = getNode(nodeMenuTargetId);
  nodeMenuEl.classList.remove("show");
  nodeMenuTargetId = null;
  if (!node) return;

  if (action === "open") {
    openViewer(node);
  } else if (action === "show-exif") {
    const metadata = node.metadataSnapshot || {};
    const tags = flattenExifTags(metadata);
    if (!tags.length) return;
    openMetadataTagsPanel(tags);
  } else if (action === "extract-metadata") {
    await extractPhotoMetadataForNode(node);
  } else if (action === "save-as") {
    if (!node.attachment) return;
    try {
      const ok = await saveAttachmentAs(node.attachment);
      if (ok) toast(t("toast.fileSaved"));
    } catch (err) {
      toast(t("toast.errorSave", { err }));
    }
  } else if (action === "replace" || action === "attach") {
    try {
      const att = await pickAttachment();
      if (!att) return;
      pushUndoSnapshot();
      node.attachment = att;
      if (!node.data) node.data = att.name;
      updateNodeLabel(node);
      updateNodeAttachmentVisual(node);
      markDirty();
      toast(t("toast.fileAttached"));
    } catch (err) {
      toast(t("toast.errorSave", { err }));
    }
  } else if (action === "crop") {
    openCropDialog(node, (newAtt) => {
      pushUndoSnapshot();
      node.attachment = newAtt;
      updateNodeAttachmentVisual(node);
      markDirty();
      toast(t("toast.imageCropped"));
    });
  } else if (action === "detach") {
    pushUndoSnapshot();
    delete node.attachment;
    updateNodeAttachmentVisual(node);
    markDirty();
    toast(t("toast.attachmentRemoved"));
  } else if (action === "focus") {
    selectSingle(node.id);
    toggleFocusMode();
  } else if (action === "rename") {
    const newName = await showInputModal({
      title: t("modal.renameNode.title"),
      message: t("modal.renameNode.msg"),
      defaultValue: node.data || "",
      placeholder: t("input.namePlaceholder"),
      okLabel: t("common.save"),
    });
    if (newName !== null) {
      pushUndoSnapshot();
      node.data = newName;
      node.enriched = false;
      updateNodeLabel(node);
      markDirty();
    }
  } else if (action === "duplicate") {
    pushUndoSnapshot();
    const copy = {
      id: "n" + S.uid++,
      type: node.type,
      x: node.x + 40,
      y: node.y + 40,
      data: node.data,
      enriched: false,
      _createdAt: Date.now(),
    };
    if (node.attachment)
      copy.attachment = JSON.parse(JSON.stringify(node.attachment));
    S.nodes.push(copy);
    renderNodeElement(copy);
    markDirty();
    toast(t("toast.nodeCopied"));
  } else if (action === "delete") {
    deleteNode(node.id);
  }
});

// ============ VIEWER / CROP ============
document.getElementById("viewerClose")?.addEventListener("click", closeViewer);
document.getElementById("viewerBg")?.addEventListener("click", (e) => {
  if (e.target.id === "viewerBg") closeViewer();
});
document
  .getElementById("viewerDownload")
  ?.addEventListener("click", async () => {
    const node = getViewerNode();
    if (!node?.attachment) return;
    try {
      const ok = await saveAttachmentAs(node.attachment);
      if (ok) toast(t("toast.fileSaved"));
    } catch (err) {
      toast(t("toast.errorSave", { err }));
    }
  });
document.getElementById("cropCancel")?.addEventListener("click", closeCrop);
document.getElementById("cropReset")?.addEventListener("click", resetCrop);
document.getElementById("cropApply")?.addEventListener("click", applyCrop);
document.getElementById("cropBg")?.addEventListener("click", (e) => {
  if (e.target.id === "cropBg") closeCrop();
});

// ============ INIT ============
applyAllSettings();
buildPalette();
$("searchInput").addEventListener("input", (e) => buildPalette(e.target.value));

const restored = loadState();
if (restored && S.canvases.size > 0) {
  const emptyAutoIds = [];
  S.canvases.forEach((c) => {
    const empty =
      (!c.nodes || c.nodes.length === 0) && (!c.edges || c.edges.length === 0);
    if (empty && c.autoCreated) emptyAutoIds.push(c.id);
  });
  emptyAutoIds.forEach((id) => S.canvases.delete(id));
}
if (!restored || S.canvases.size === 0) {
  clearCanvasUI();
} else {
  if (!S.activeCanvasId || !S.canvases.has(S.activeCanvasId)) {
    S.activeCanvasId = S.canvases.keys().next().value;
  }
  syncActive();
  setActiveCanvas(S.activeCanvasId);
}
renderTabs();
applyTransform();
updateStatus();

// ============ TOOLTIPS ============
(function initTooltips() {
  const tip = document.getElementById("tooltip");
  if (!tip) return;
  let target = null;
  let showTimer = null;
  document.addEventListener("mouseover", (e) => {
    const el = e.target.closest("[title]");
    if (!el || el === target) return;
    if (target) restoreTooltip(target);
    target = el;
    const text = el.getAttribute("title");
    if (!text) return;
    el.setAttribute("data-tooltip-orig", text);
    el.removeAttribute("title");
    clearTimeout(showTimer);
    showTimer = setTimeout(() => {
      tip.textContent = text;
      tip.classList.remove("above", "below");
      tip.classList.add("show");
      const r = el.getBoundingClientRect();
      const tipRect = tip.getBoundingClientRect();
      let left = r.left + r.width / 2;
      let top = r.bottom + 8;
      let below = true;
      if (top + tipRect.height > innerHeight - 8) {
        top = r.top - 8;
        below = false;
      }
      if (left - tipRect.width / 2 < 8) {
        left = tipRect.width / 2 + 8;
      }
      if (left + tipRect.width / 2 > innerWidth - 8) {
        left = innerWidth - tipRect.width / 2 - 8;
      }
      tip.style.left = left + "px";
      tip.style.top = top + "px";
      tip.classList.toggle("below", below);
      tip.classList.toggle("above", !below);
    }, 150);
  });
  document.addEventListener("mouseout", (e) => {
    if (!target) return;
    if (e.relatedTarget && target.contains(e.relatedTarget)) return;
    restoreTooltip(target);
    target = null;
    clearTimeout(showTimer);
    tip.classList.remove("show");
  });
  function restoreTooltip(el) {
    const orig = el.getAttribute("data-tooltip-orig");
    if (orig) {
      el.setAttribute("title", orig);
      el.removeAttribute("data-tooltip-orig");
    }
  }
})();

// ============ SETTINGS ============
const settingsBg = document.getElementById("settingsBg");
const settingsContent = document.getElementById("settingsContent");

function openSettings(tab = "general") {
  if (!settingsBg) return;
  settingsBg.classList.add("show");
  document
    .querySelectorAll(".settings-nav-item")
    .forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  renderSettingsTab(tab);
}
function closeSettings() {
  if (settingsBg) settingsBg.classList.remove("show");
}
document.querySelectorAll(".settings-nav-item").forEach((btn) => {
  btn.addEventListener("click", () => {
    document
      .querySelectorAll(".settings-nav-item")
      .forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    renderSettingsTab(btn.dataset.tab);
  });
});
document
  .getElementById("settingsClose")
  ?.addEventListener("click", closeSettings);
settingsBg?.addEventListener("click", (e) => {
  if (e.target === settingsBg) closeSettings();
});

function renderSettingsTab(tab) {
  if (!settingsContent) return;
  const s = loadSettings();
  if (tab === "general") settingsContent.innerHTML = renderGeneralTab(s);
  else if (tab === "style") settingsContent.innerHTML = renderStyleTab(s);
  else if (tab === "hotkeys") settingsContent.innerHTML = renderHotkeysTab();
  else if (tab === "about") settingsContent.innerHTML = renderAboutTab();
  bindSettingsHandlers();
}

function renderGeneralTab(s) {
  const lang = s.lang || "ru";
  const fontSize = s.fontSize || 100;
  const fontFamily = s.fontFamily || "system";
  const animations = s.animations !== false;

  return `
    <div class="settings-row">
      <h4>${t("settings.lang.title")}</h4>
      <p class="desc">${t("settings.lang.desc")}</p>
      <select class="settings-select" id="setLang">
        <option value="ru" ${lang === "ru" ? "selected" : ""}>Русский</option>
        <option value="en" ${lang === "en" ? "selected" : ""}>English</option>
      </select>
    </div>
    <div class="settings-row">
      <h4>${t("settings.font.title")}</h4>
      <p class="desc">${t("settings.font.desc")}</p>
      <div class="settings-slider-row">
        <input type="range" id="setFont" min="85" max="140" value="${fontSize}" step="5">
        <span class="settings-slider-val" id="setFontVal">${fontSize}%</span>
      </div>
    </div>
    <div class="settings-row">
      <h4>${t("settings.fontFamily.title")}</h4>
      <p class="desc">${t("settings.fontFamily.desc")}</p>
      <select class="settings-select" id="setFontFamily">
        <option value="system" ${fontFamily === "system" ? "selected" : ""}>Inter / System</option>
        <option value="segoe" ${fontFamily === "segoe" ? "selected" : ""}>Segoe UI</option>
        <option value="consolas" ${fontFamily === "consolas" ? "selected" : ""}>Consolas</option>
      </select>
    </div>
    <div class="settings-row">
      <h4>${t("settings.anim.title")}</h4>
      <p class="desc">${t("settings.anim.desc")}</p>
      <label class="settings-toggle">
        <input type="checkbox" id="setAnimations" ${animations ? "checked" : ""}>
        <span>${t("settings.anim.toggle")}</span>
      </label>
    </div>`;
}
function renderStyleTab(s) {
  const theme = normalizeTheme(s.theme || "dark");
  const accent = normalizeAccent(s.accent || "blue");
  const blur = s.blur !== undefined ? s.blur : 10;
  const themeLabel = {
    dark: "Dark",
    light: "Light",
    white: "White",
    violet: "Violet",
    graphite: "Graphite",
    navy: "Navy",
  };
  return `
    <div class="settings-row">
      <h4>${t("settings.theme.title")}</h4>
      <p class="desc">${t("settings.theme.desc")}</p>
      <select class="settings-select" id="setTheme">
        <option value="dark" ${theme === "dark" ? "selected" : ""}>${themeLabel.dark}</option>
        <option value="light" ${theme === "light" ? "selected" : ""}>${themeLabel.light}</option>
        <option value="white" ${theme === "white" ? "selected" : ""}>${themeLabel.white}</option>
        <option value="violet" ${theme === "violet" ? "selected" : ""}>${themeLabel.violet}</option>
        <option value="graphite" ${theme === "graphite" ? "selected" : ""}>${themeLabel.graphite}</option>
        <option value="navy" ${theme === "navy" ? "selected" : ""}>${themeLabel.navy}</option>
      </select>
    </div>
    <div class="settings-row">
      <h4>${t("settings.accent.title")}</h4>
      <p class="desc">${t("settings.accent.desc")}</p>
      <select class="settings-select" id="setAccent">
        <option value="blue" ${accent === "blue" ? "selected" : ""}>Blue</option>
        <option value="violet" ${accent === "violet" ? "selected" : ""}>Violet</option>
        <option value="green" ${accent === "green" ? "selected" : ""}>Green</option>
        <option value="orange" ${accent === "orange" ? "selected" : ""}>Orange</option>
        <option value="red" ${accent === "red" ? "selected" : ""}>Red</option>
      </select>
    </div>
    <div class="settings-row">
      <h4>${t("settings.blur.title")}</h4>
      <p class="desc">${t("settings.blur.desc")}</p>
      <div class="settings-slider-row">
        <input type="range" id="setBlur" min="0" max="24" value="${blur}" step="1">
        <span class="settings-slider-val" id="setBlurVal">${blur}px</span>
      </div>
    </div>`;
}
function renderHotkeysTab() {
  const keys = [
    [t("hotkey.commandPalette"), ["Ctrl", "K"]],
    [t("hotkey.export"), ["Ctrl", "E"]],
    [t("hotkey.layout"), ["Ctrl", "L"]],
    [t("hotkey.open"), ["Ctrl", "O"]],
    [t("hotkey.save"), ["Ctrl", "S"]],
    [t("hotkey.saveAs"), ["Ctrl", "Shift", "S"]],
    [t("hotkey.create"), ["Ctrl", "T"]],
    [t("hotkey.closeTab"), ["Ctrl", "W"]],
    [t("hotkey.clear"), ["Ctrl", "Shift", "X"]],
    ["—", []],
    [t("hotkey.undo"), ["Ctrl", "Z"]],
    [t("hotkey.redo"), ["Ctrl", "Y"]],
    [t("hotkey.selectAll"), ["Ctrl", "A"]],
    [t("hotkey.copy"), ["Ctrl", "C"]],
    [t("hotkey.paste"), ["Ctrl", "V"]],
    [t("hotkey.duplicate"), ["Ctrl", "D"]],
    [t("hotkey.search"), ["Ctrl", "F"]],
    [t("hotkey.focus"), ["Ctrl", "H"]],
    [t("hotkey.fitSelection"), ["Shift", "F"]],
    [t("hotkey.snapGrid"), ["Shift", "(drag)"]],
    [t("hotkey.rubberBand"), ["Shift", "(drag)"]],
    [t("hotkey.multiSelect"), ["Ctrl", "Click"]],
    [t("hotkey.addToSelection"), ["Shift", "Click"]],
    [t("hotkey.quickCreate"), ["Ctrl", "Alt", "LMB"]],
    ["—", []],
    [t("hotkey.zoomIn"), ["Ctrl", "+"]],
    [t("hotkey.zoomOut"), ["Ctrl", "−"]],
    [t("hotkey.zoomReset"), ["Ctrl", "0"]],
    [t("hotkey.fitAll"), ["F"]],
    ["—", []],
    [t("hotkey.deleteSelected"), ["Del"]],
    [t("hotkey.cancelClose"), ["Esc"]],
  ];
  return `
    <div class="settings-row">
      <h4>${t("settings.hotkeys")}</h4>
      <p class="desc">${t("settings.hotkeys.desc")}</p>
      <div class="settings-hotkeys">
        ${keys
          .map(([label, kbd]) => {
            if (label === "—")
              return `<div style="height:1px;background:var(--border);margin:8px 0"></div>`;
            return `<div class="hotkey-row">
            <span>${label}</span>
            <span class="hotkey-keys">${kbd.map((k) => `<kbd>${k}</kbd>`).join("")}</span>
          </div>`;
          })
          .join("")}
      </div>
      <div class="settings-info-card">
        <div class="info-icon">
          <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 16v-5M12 8h.01"/></svg>
        </div>
        <div class="info-body">
          <div class="info-title">${t("settings.hotkeys.infoTitle")}</div>
          <div class="info-text">${t("settings.hotkeys.infoText")}</div>
        </div>
      </div>
    </div>`;
}
function renderAboutTab() {
  return `
    <div class="settings-about">
      <div class="settings-about-card"><div class="label">${t("settings.about.program")}</div><div class="value">OSINT Graph Studio</div></div>
      <div class="settings-about-card"><div class="label">${t("settings.about.version")}</div><div class="value mono">v1.0.0 (alpha)</div></div>
    </div>`;
}
function bindSettingsHandlers() {
  const langSel = $("setLang");
  if (langSel)
    langSel.addEventListener("change", () => applyLang(langSel.value));
  const fontSlider = $("setFont");
  const fontVal = $("setFontVal");
  if (fontSlider) {
    fontSlider.addEventListener("input", () => {
      fontVal.textContent = fontSlider.value + "%";
      document.documentElement.style.fontSize =
        (fontSlider.value / 100) * 14 + "px";
    });
    fontSlider.addEventListener("change", () =>
      applyFontSize(fontSlider.value),
    );
  }
  const ffSel = $("setFontFamily");
  if (ffSel)
    ffSel.addEventListener("change", () => applyFontFamily(ffSel.value));
  const animChk = $("setAnimations");
  if (animChk)
    animChk.addEventListener("change", () => applyAnimations(animChk.checked));
  const themeSel = $("setTheme");
  if (themeSel)
    themeSel.addEventListener("change", () => applyTheme(themeSel.value));
  const accentSel = $("setAccent");
  if (accentSel)
    accentSel.addEventListener("change", () => applyAccent(accentSel.value));
  const blurSlider = $("setBlur");
  const blurVal = $("setBlurVal");
  if (blurSlider) {
    blurSlider.addEventListener("input", () => {
      blurVal.textContent = blurSlider.value + "px";
    });
    blurSlider.addEventListener("change", () => applyBlur(blurSlider.value));
  }
}

// ============ READY ============
