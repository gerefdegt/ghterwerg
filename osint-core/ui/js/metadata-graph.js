const NODE_BOUNDS_CACHE = new Map();
const LABEL_MAX_WIDTH = 240;
const MAX_LABEL_LINES = 6;
const DEFAULT_NODE_FONT =
  '500 12.5px "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
let _measureCtx = null;

function getMeasureContext() {
  if (_measureCtx !== null) return _measureCtx === false ? null : _measureCtx;

  if (typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext?.("2d");
    if (ctx) {
      _measureCtx = ctx;
      return ctx;
    }
  }
  if (typeof OffscreenCanvas !== "undefined") {
    const canvas = new OffscreenCanvas(1, 1);
    const ctx = canvas.getContext?.("2d");
    if (ctx) {
      _measureCtx = ctx;
      return ctx;
    }
  }

  _measureCtx = false;
  return null;
}

export function measureTextWidth(text, font) {
  const value = String(text ?? "");
  if (!value) return 0;
  const ctx = getMeasureContext();
  if (ctx) {
    ctx.font = font;
    return ctx.measureText(value).width;
  }
  return value.length * 7.2;
}

export function getNodeFont(api, nodeId) {
  const el = api.getNodeElement?.(nodeId);
  if (el) {
    const labelEl = el.querySelector?.(".node-label") ?? el;
    const style =
      typeof getComputedStyle === "function" ? getComputedStyle(labelEl) : null;
    if (style) {
      return `${style.fontWeight || "500"} ${style.fontSize || "12.5px"} ${style.fontFamily || '"Inter", sans-serif'}`;
    }
  }
  return DEFAULT_NODE_FONT;
}

export function getNodeLabelText(api, nodeId, fallbackData) {
  const el = api.getNodeElement?.(nodeId);
  const labelEl = el?.querySelector?.(".node-label") ?? el;
  const text = labelEl?.textContent;
  if (typeof text === "string" && text.trim().length > 0) return text.trim();
  return typeof fallbackData === "string" ? fallbackData : "";
}

export function wrapLabel(text, font, maxWidth = LABEL_MAX_WIDTH) {
  const raw = String(text ?? "").trim();
  if (!raw) return [""];

  const paragraphs = raw
    .split(/\r?\n/)
    .filter((paragraph) => paragraph.trim().length > 0);
  const lines = [];

  for (const paragraph of paragraphs) {
    const trimmed = paragraph.trim();
    if (!trimmed) continue;

    if (measureTextWidth(trimmed, font) <= maxWidth) {
      lines.push(trimmed);
      continue;
    }

    const words = trimmed.split(/\s+/);
    let current = "";

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (measureTextWidth(candidate, font) <= maxWidth) {
        current = candidate;
        continue;
      }

      if (current) {
        lines.push(current);
        current = "";
      }

      if (measureTextWidth(word, font) <= maxWidth) {
        current = word;
        continue;
      }

      let chunk = word;
      while (chunk.length > 0) {
        let cut = chunk.length;
        while (
          cut > 0 &&
          measureTextWidth(chunk.slice(0, cut), font) > maxWidth
        ) {
          cut -= 1;
        }
        if (cut === 0) cut = 1;
        lines.push(chunk.slice(0, cut));
        chunk = chunk.slice(cut);
      }
    }

    if (current) lines.push(current);
  }

  if (lines.length > MAX_LABEL_LINES) {
    const limited = lines.slice(0, MAX_LABEL_LINES);
    let last = limited[MAX_LABEL_LINES - 1].replace(/\s+$/, "");
    while (last.length > 0 && measureTextWidth(`${last}…`, font) > maxWidth) {
      last = last.slice(0, -1).replace(/\s+$/, "");
    }
    limited[MAX_LABEL_LINES - 1] = last ? `${last}…` : "…";
    return limited;
  }

  return lines;
}

export const METADATA_NODE_TYPES = Object.freeze({
  FILE: "file",
  DEVICE: "device",
  NOTE: "note",
  EVENT: "event",
  LOCATION: "location",
});

function boundsIntersect(a, b, margin = 0) {
  return (
    a.minX - margin < b.maxX + margin &&
    a.maxX + margin > b.minX - margin &&
    a.minY - margin < b.maxY + margin &&
    a.maxY + margin > b.minY - margin
  );
}

function boundsInside(inner, outer) {
  return (
    inner.minX >= outer.minX &&
    inner.maxX <= outer.maxX &&
    inner.minY >= outer.minY &&
    inner.maxY <= outer.maxY
  );
}

function computeBfsOrder(rootId, edges) {
  const adjacency = new Map();
  for (const edge of edges) {
    if (!edge) continue;
    const from = edge.from ?? edge.source;
    const to = edge.to ?? edge.target;
    if (!from || !to) continue;
    if (!adjacency.has(from)) adjacency.set(from, []);
    if (!adjacency.has(to)) adjacency.set(to, []);
    adjacency.get(from).push(to);
    adjacency.get(to).push(from);
  }

  const order = [rootId];
  const parentMap = new Map([[rootId, null]]);
  const queue = [rootId];

  while (queue.length > 0) {
    const current = queue.shift();
    for (const next of adjacency.get(current) || []) {
      if (parentMap.has(next)) continue;
      parentMap.set(next, current);
      order.push(next);
      queue.push(next);
    }
  }

  return { order, parentMap };
}

function parentOf(nodeId, parentMap) {
  return parentMap.get(nodeId) ?? null;
}

function findFreePosition(
  parentPos,
  nodeBounds,
  occupiedBoxes,
  canvasBounds,
  options = {},
) {
  const {
    minRadius = 220,
    maxRadius = 900,
    radiusStep = 60,
    angleStep = 30,
    margin = 20,
  } = options;

  const occupied = Array.isArray(occupiedBoxes)
    ? occupiedBoxes.filter(Boolean)
    : [];
  const graphCenter = occupied.length
    ? {
        x:
          occupied.reduce((sum, box) => sum + (box.minX + box.maxX) / 2, 0) /
          occupied.length,
        y:
          occupied.reduce((sum, box) => sum + (box.minY + box.maxY) / 2, 0) /
          occupied.length,
      }
    : parentPos;

  const candidateList = [];
  let startAngle = 0;
  if (
    graphCenter &&
    (graphCenter.x !== parentPos.x || graphCenter.y !== parentPos.y)
  ) {
    startAngle = Math.atan2(
      parentPos.y - graphCenter.y,
      parentPos.x - graphCenter.x,
    );
  }

  for (let radius = minRadius; radius <= maxRadius; radius += radiusStep) {
    for (let step = 0; step < 360; step += angleStep) {
      const angle =
        (startAngle + (step * Math.PI) / 180 + 2 * Math.PI) % (2 * Math.PI);
      const candidate = {
        x: parentPos.x + radius * Math.cos(angle),
        y: parentPos.y + radius * Math.sin(angle),
      };
      const halfWidth = Math.max(nodeBounds.width, 0) / 2;
      const halfHeight = Math.max(nodeBounds.height, 0) / 2;
      const candidateBox = {
        minX: candidate.x - halfWidth,
        minY: candidate.y - halfHeight,
        maxX: candidate.x + halfWidth,
        maxY: candidate.y + halfHeight,
      };

      if (!boundsInside(candidateBox, canvasBounds)) continue;
      const blocked = occupied.some((box) =>
        boundsIntersect(candidateBox, box, margin),
      );
      if (!blocked) candidateList.push(candidate);
    }
  }

  if (candidateList.length) {
    candidateList.sort((a, b) => {
      const distA = Math.hypot(a.x - parentPos.x, a.y - parentPos.y);
      const distB = Math.hypot(b.x - parentPos.x, b.y - parentPos.y);
      return distA - distB;
    });
    return candidateList[0];
  }

  const scanStep = Math.max(
    40,
    Math.ceil(Math.max(nodeBounds.width, nodeBounds.height, 180) / 2),
  );
  const scanLimit = Math.max(maxRadius, minRadius + 600);
  for (let radius = scanStep; radius <= scanLimit; radius += scanStep) {
    for (let dx = -radius; dx <= radius; dx += scanStep) {
      for (let dy = -radius; dy <= radius; dy += scanStep) {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) continue;
        const candidate = { x: parentPos.x + dx, y: parentPos.y + dy };
        const halfWidth = Math.max(nodeBounds.width, 0) / 2;
        const halfHeight = Math.max(nodeBounds.height, 0) / 2;
        const candidateBox = {
          minX: candidate.x - halfWidth,
          minY: candidate.y - halfHeight,
          maxX: candidate.x + halfWidth,
          maxY: candidate.y + halfHeight,
        };

        if (!boundsInside(candidateBox, canvasBounds)) continue;
        const blocked = occupied.some((box) =>
          boundsIntersect(candidateBox, box, margin),
        );
        if (!blocked) return candidate;
      }
    }
  }

  return parentPos;
}

export async function buildMetadataGraph(metadata, attachmentNodeId, api) {
  if (!hasMetadata(metadata)) return { status: "empty" };
  const sourceAttachmentId = api.sourceAttachmentId || null;
  const existing = sourceAttachmentId
    ? api.findMetadataRoot(sourceAttachmentId)
    : null;
  if (existing) {
    api.focusOn(existing.id, 300);
    return { status: "existing", rootNodeId: existing.id };
  }

  const attachmentNode = attachmentNodeId
    ? api.getNode(attachmentNodeId)
    : null;
  const hasAttachmentAnchor = Boolean(attachmentNode);
  const existingBounds =
    api.getExistingBounds?.(hasAttachmentAnchor ? [attachmentNodeId] : []) ||
    null;
  const canvasBounds = api.getCanvasWorldBounds?.() || {
    minX: -1000,
    minY: -700,
    maxX: 1000,
    maxY: 700,
  };
  const batch = api.beginBatch();
  const createdNodes = [];
  const createdEdges = [];
  const edgeMap = [];
  const makeNode = (key, type, data, extra = {}) => {
    const labelText = typeof data === "string" ? data : "";
    // Новые metadata-узлы ещё не имеют DOM, поэтому шрифт берётся из DEFAULT_NODE_FONT.
    // После addNode реальный шрифт совпадёт, т.к. .node-label использует тот же.
    const nodeFont = getNodeFont({ getNodeElement: () => undefined }, key);
    const shouldWrap =
      !extra.metadataRoot &&
      !extra.isAttachment &&
      labelText &&
      measureTextWidth(labelText, nodeFont) > LABEL_MAX_WIDTH;
    const safeData = shouldWrap
      ? wrapLabel(labelText, nodeFont).join("\n")
      : labelText;
    const id = api.addNode(type, 0, 0, safeData, {
      metadata: true,
      sourceAttachmentId,
      ...extra,
    });
    if (!id) throw new Error(`Не удалось создать узел типа "${type}"`);
    createdNodes.push(id);
    return id;
  };
  const makeEdge = (from, to, relation, kind = "", status = "default") => {
    const edgeId = api.addEdge(from, to, relation, kind, status);
    if (!edgeId) throw new Error("Не удалось создать связь графа метаданных");
    createdEdges.push(edgeId);
    edgeMap.push({ id: edgeId, from, to });
    return edgeId;
  };

  try {
    const rootId = hasAttachmentAnchor
      ? attachmentNodeId
      : makeNode(
          "root",
          METADATA_NODE_TYPES.FILE,
          `Фото: ${api.fileName || "изображение"}`,
          { metadataRoot: true },
        );

    let deviceId = null;
    if (metadata.cameraMake || metadata.cameraModel) {
      const deviceName = [metadata.cameraMake, metadata.cameraModel]
        .filter(Boolean)
        .join(" ");
      deviceId = makeNode("device", METADATA_NODE_TYPES.DEVICE, deviceName);
      makeEdge(rootId, deviceId, "captured_by", "", "confirmed");
      for (const [key, value, label] of [
        ["lens", metadata.lensModel, "Объектив"],
        ["software", metadata.software, "ПО"],
        ["artist", metadata.artist, "Автор"],
      ]) {
        if (value) {
          const child = makeNode(
            key,
            METADATA_NODE_TYPES.NOTE,
            `${label}: ${localizeExifValue(key, value)}`,
          );
          const status =
            key === "software" || key === "artist" ? "questioned" : "default";
          makeEdge(deviceId, child, "has_property", "", status);
        }
      }
    } else {
      for (const [key, value, label] of [
        ["lens", metadata.lensModel, "Объектив"],
        ["software", metadata.software, "ПО"],
        ["artist", metadata.artist, "Автор"],
      ]) {
        if (value) {
          const child = makeNode(
            key,
            METADATA_NODE_TYPES.NOTE,
            `${label}: ${localizeExifValue(key, value)}`,
          );
          const status =
            key === "software" || key === "artist" ? "questioned" : "default";
          makeEdge(rootId, child, "has_property", "", status);
        }
      }
    }

    if (metadata.datetimeOriginal) {
      const eventId = makeNode(
        "event",
        METADATA_NODE_TYPES.EVENT,
        `Съёмка: ${formatExifDate(metadata.datetimeOriginal)}`,
      );
      makeEdge(rootId, eventId, "captured_at", "", "confirmed");
    }

    if (
      Number.isFinite(metadata.gpsLatitude) &&
      Number.isFinite(metadata.gpsLongitude)
    ) {
      const lines = [
        `Широта: ${metadata.gpsLatitude}°`,
        `Долгота: ${metadata.gpsLongitude}°`,
      ];
      if (Number.isFinite(metadata.gpsAltitude))
        lines.push(`Высота: ${metadata.gpsAltitude} м`);
      if (Number.isFinite(metadata.gpsDirection))
        lines.push(`Направление: ${metadata.gpsDirection}°`);
      if (metadata.gpsTimestamp)
        lines.push(`Время GPS: ${metadata.gpsTimestamp}`);
      const locationId = makeNode(
        "location",
        METADATA_NODE_TYPES.LOCATION,
        lines.join("\n"),
        {
          metadataVisual: "location",
          mapCoordinates: {
            latitude: metadata.gpsLatitude,
            longitude: metadata.gpsLongitude,
          },
        },
      );
      makeEdge(rootId, locationId, "located_at", "location", "confirmed");
    }

    const shooting = [];
    if (metadata.exposureTime)
      shooting.push(
        `Выдержка: ${localizeExifValue("exposureTime", metadata.exposureTime)}`,
      );
    if (metadata.fNumber)
      shooting.push(
        `Диафрагма: ${localizeExifValue("fNumber", metadata.fNumber)}`,
      );
    if (metadata.iso != null)
      shooting.push(`ISO: ${localizeExifValue("iso", metadata.iso)}`);
    if (metadata.focalLength)
      shooting.push(
        `Фокус: ${localizeExifValue("focalLength", metadata.focalLength)}`,
      );
    if (metadata.flash)
      shooting.push(`Вспышка: ${localizeExifValue("flash", metadata.flash)}`);
    if (shooting.length) {
      const noteId = makeNode(
        "shooting",
        METADATA_NODE_TYPES.NOTE,
        shooting.join("\n"),
      );
      makeEdge(deviceId || rootId, noteId, "shot_with", "", "confirmed");
    }

    if (metadata.imageWidth || metadata.imageHeight) {
      const dimensionsId = makeNode(
        "dimensions",
        METADATA_NODE_TYPES.NOTE,
        `Размер: ${metadata.imageWidth || "?"}×${metadata.imageHeight || "?"} px`,
      );
      makeEdge(rootId, dimensionsId, "has_property");
    }

    api.finishBatchCreation(batch);
    const graphNodes = [
      ...(hasAttachmentAnchor ? [attachmentNode] : []),
      ...createdNodes.map((id) => api.getNode(id)).filter(Boolean),
    ];
    const graphEdges = createdEdges
      .map((id) => api.getEdge(id))
      .filter(Boolean);

    const positions = new Map();
    const occupiedBoxes = [];
    const rootNode = api.getNode(rootId);
    const rootAnchor = { x: 0, y: 0 };
    const rootBase = rootNode
      ? measureNodeBounds(rootNode, api, rootAnchor)
      : { minX: -120, minY: -80, maxX: 120, maxY: 80 };
    const rootPoint = hasAttachmentAnchor
      ? { x: attachmentNode.x, y: attachmentNode.y }
      : placementOffset(rootBase, rootAnchor, existingBounds, canvasBounds);

    positions.set(rootId, rootPoint);
    const rootBounds = measureNodeBounds(rootNode, api, rootPoint);
    if (existingBounds) occupiedBoxes.push(existingBounds);
    occupiedBoxes.push({
      minX: rootBounds.minX,
      minY: rootBounds.minY,
      maxX: rootBounds.maxX,
      maxY: rootBounds.maxY,
    });

    const { order, parentMap } = computeBfsOrder(rootId, graphEdges);
    for (const nodeId of order) {
      if (nodeId === rootId) continue;
      const parentId = parentOf(nodeId, parentMap);
      const parentPos = positions.get(parentId);
      const node = api.getNode(nodeId);
      if (!parentPos || !node) continue;

      const bounds = measureNodeBounds(node, api, parentPos);
      const width = bounds.maxX - bounds.minX;
      const height = bounds.maxY - bounds.minY;
      const pos = findFreePosition(
        parentPos,
        { width, height },
        occupiedBoxes,
        canvasBounds,
        {
          minRadius: 220,
          maxRadius: 900,
          radiusStep: 60,
          angleStep: 30,
          margin: 20,
        },
      );

      positions.set(nodeId, pos);
      const placedBounds = measureNodeBounds(node, api, pos);
      occupiedBoxes.push({
        minX: placedBounds.minX,
        minY: placedBounds.minY,
        maxX: placedBounds.maxX,
        maxY: placedBounds.maxY,
      });
    }

    await api.layoutAround(rootId, createdNodes, createdEdges, positions);
    api.commitBatch(batch);
    api.focusOn(rootId, 300);
    return {
      status: "created",
      rootNodeId: rootId,
      nodeIds: createdNodes,
      edgeIds: createdEdges,
    };
  } catch (error) {
    console.error("Metadata graph build failed:", error, {
      attachmentId: sourceAttachmentId,
      metadata,
    });
    api.rollback(createdNodes, createdEdges, batch);
    throw error;
  }
}

function hasMetadata(metadata) {
  return Object.entries(metadata || {}).some(([key, value]) => {
    if (key === "extraTags") return false;
    return value !== null && value !== undefined && value !== "";
  });
}

export function flattenExifTags(metadata) {
  if (!metadata || typeof metadata !== "object") return [];
  const entries = [];
  const rules = [
    ["cameraMake", "Производитель", "cameraMake"],
    ["cameraModel", "Модель", "cameraModel"],
    ["lensModel", "Объектив", "lensModel"],
    ["artist", "Автор", "artist"],
    ["software", "ПО", "software"],
    ["datetimeOriginal", "Дата съёмки", "datetimeOriginal"],
    ["datetimeDigitized", "Оцифровано", "datetimeDigitized"],
    ["gpsLatitude", "Широта", "gpsLatitude"],
    ["gpsLongitude", "Долгота", "gpsLongitude"],
    ["gpsAltitude", "Высота", "gpsAltitude"],
    ["gpsDirection", "Направление", "gpsDirection"],
    ["gpsTimestamp", "Время GPS", "gpsTimestamp"],
    ["exposureTime", "Выдержка", "exposureTime"],
    ["fNumber", "Диафрагма", "fNumber"],
    ["iso", "ISO", "iso"],
    ["focalLength", "Фокус", "focalLength"],
    ["flash", "Вспышка", "flash"],
    ["imageWidth", "Ширина", "imageWidth"],
    ["imageHeight", "Высота", "imageHeight"],
    ["orientation", "Ориентация", "orientation"],
    ["colorSpace", "Цветовое пространство", "colorSpace"],
    ["customRendered", "Обработка", "customRendered"],
    ["exposureProgram", "Программа экспозиции", "exposureProgram"],
    ["exposureMode", "Режим экспозиции", "exposureMode"],
    ["fileSource", "Источник файла", "fileSource"],
    ["contrast", "Контраст", "contrast"],
    ["saturation", "Насыщенность", "saturation"],
    ["sharpness", "Резкость", "sharpness"],
  ];
  for (const [key, label, field] of rules) {
    const value = metadata[field];
    if (value === null || value === undefined || value === "") continue;
    entries.push({
      group: "EXIF",
      key,
      name: label,
      value:
        typeof value === "string"
          ? localizeExifValue(key, value)
          : String(value),
    });
  }
  return entries;
}

function localizeExifValue(key, value) {
  if (value === null || value === undefined || value === "") return value;
  const text = String(value).trim();
  const maps = {
    flash: {
      "not fired": "не сработала",
      "no return light detection function, suppressed": "не сработала",
      "auto mode": "авто",
      fired: "сработала",
      "on, returned light": "сработала",
      off: "выключена",
    },
    orientation: {
      "row 0 at top and column 0 at left": "нормальная",
      "row 0 at bottom and column 0 at left": "перевёрнута на 180°",
      "row 0 at left and column 0 at top":
        "повёрнута на 90° по часовой стрелке",
      "row 0 at right and column 0 at top":
        "повёрнута на 90° против часовой стрелки",
      "row 0 at top and column 0 at right":
        "повёрнута на 90° по часовой стрелке",
      "row 0 at bottom and column 0 at right":
        "повёрнута на 90° против часовой стрелки",
      "row 0 at left and column 0 at bottom":
        "перевёрнута на 90° по часовой стрелке",
      "row 0 at right and column 0 at bottom":
        "перевёрнута на 90° против часовой стрелки",
    },
    colorSpace: {
      sRGB: "sRGB",
      Uncalibrated: "не калибровано",
    },
    customRendered: {
      "normal process": "обычная обработка",
    },
    exposureProgram: {
      "normal program": "обычная",
      "aperture priority": "приоритет диафрагмы",
      "shutter priority": "приоритет выдержки",
      "creative program": "творческая",
      "action program": "экшн",
      "portrait mode": "портретный режим",
      "landscape mode": "пейзажный режим",
    },
    exposureMode: {
      "auto exposure": "авто",
      "manual exposure": "ручная",
      "auto bracket": "автокоррекция",
    },
    fileSource: {
      "digital still camera": "цифровая камера",
    },
    contrast: { normal: "обычный" },
    saturation: { normal: "обычная" },
    sharpness: { normal: "обычная" },
  };

  if (maps[key]?.[text.toLowerCase()]) return maps[key][text.toLowerCase()];
  if (maps[key]?.[text]) return maps[key][text];
  return text;
}

export function measureNodeBounds(node, api, point = null) {
  const shape = api.getNodeBounds?.(node.id) || {
    minX: -125,
    minY: -85,
    maxX: 125,
    maxY: 85,
  };
  const anchor = point || { x: node.x ?? 0, y: node.y ?? 0 };
  const cacheKey = `${node.id}:${anchor.x}:${anchor.y}`;
  const cached = NODE_BOUNDS_CACHE.get(cacheKey);
  if (cached) return cached;

  const text = getNodeLabelText(
    api,
    node.id,
    typeof node.data === "string" ? node.data : "",
  );
  const circleBox = {
    minX: anchor.x + shape.minX,
    minY: anchor.y + shape.minY,
    maxX: anchor.x + shape.maxX,
    maxY: anchor.y + shape.maxY,
  };

  if (!text) {
    NODE_BOUNDS_CACHE.set(cacheKey, circleBox);
    return circleBox;
  }

  const font = getNodeFont(api, node.id);
  const fontSize =
    Number.parseFloat(font.match(/(\d+(?:\.\d+)?)px/)?.[1] ?? "13") || 13;
  const lineHeight = Math.max(fontSize * 1.35, 18);
  const lines = String(text).split(/\r?\n/).filter(Boolean);
  const padding = 18;
  const maxLineWidth = lines.reduce(
    (max, line) => Math.max(max, measureTextWidth(line, font)),
    0,
  );
  const textWidth = maxLineWidth + padding;
  const textHeight = Math.max(lines.length * lineHeight + padding, 0);

  const labelBox = {
    minX: anchor.x - textWidth / 2,
    minY: anchor.y - textHeight / 2,
    maxX: anchor.x + textWidth / 2,
    maxY: anchor.y + textHeight / 2,
  };

  const box = {
    minX: Math.min(circleBox.minX, labelBox.minX),
    minY: Math.min(circleBox.minY, labelBox.minY),
    maxX: Math.max(circleBox.maxX, labelBox.maxX),
    maxY: Math.max(circleBox.maxY, labelBox.maxY),
  };

  NODE_BOUNDS_CACHE.set(cacheKey, box);
  return box;
}

function nodeBoundsForPosition(node, point, api) {
  return measureNodeBounds(node, api, point);
}

function boundsForLayout(nodes, positions, api) {
  const bounds = {
    minX: Infinity,
    minY: Infinity,
    maxX: -Infinity,
    maxY: -Infinity,
  };
  for (const node of nodes) {
    const point = positions.get(node.id);
    if (!point) continue;
    const box = measureNodeBounds(node, api, point);
    bounds.minX = Math.min(bounds.minX, box.minX);
    bounds.minY = Math.min(bounds.minY, box.minY);
    bounds.maxX = Math.max(bounds.maxX, box.maxX);
    bounds.maxY = Math.max(bounds.maxY, box.maxY);
  }
  return bounds;
}

function intersects(left, right) {
  return (
    left.minX < right.maxX &&
    left.maxX > right.minX &&
    left.minY < right.maxY &&
    left.maxY > right.minY
  );
}

function translatedBounds(bounds, x, y = 0) {
  return {
    minX: bounds.minX + x,
    minY: bounds.minY + y,
    maxX: bounds.maxX + x,
    maxY: bounds.maxY + y,
  };
}

function placementOffset(localBounds, rootPoint, existingBounds, canvasBounds) {
  if (!existingBounds) {
    const centerX = (canvasBounds.minX + canvasBounds.maxX) / 2;
    const centerY = (canvasBounds.minY + canvasBounds.maxY) / 2;
    return {
      x: centerX - (localBounds.minX + localBounds.maxX) / 2,
      y: centerY - (localBounds.minY + localBounds.maxY) / 2,
      direction: 1,
    };
  }

  const width = localBounds.maxX - localBounds.minX;
  const rightSpace = canvasBounds.maxX - existingBounds.maxX;
  const leftSpace = existingBounds.minX - canvasBounds.minX;
  const direction = rightSpace >= leftSpace ? 1 : -1;
  const canFitRight = rightSpace >= width + 200;
  const canFitLeft = leftSpace >= width + 200;
  const useRight = canFitRight || (!canFitLeft && direction > 0);
  const x = useRight
    ? existingBounds.maxX + 200 - localBounds.minX
    : existingBounds.minX - 200 - localBounds.maxX;
  const rootY = (existingBounds.minY + existingBounds.maxY) / 2;
  let y = rootY - rootPoint.y;
  const graphHeight = localBounds.maxY - localBounds.minY;
  const canvasHeight = canvasBounds.maxY - canvasBounds.minY;
  if (graphHeight > canvasHeight) {
    y =
      (canvasBounds.minY + canvasBounds.maxY) / 2 -
      (localBounds.minY + localBounds.maxY) / 2;
  } else {
    if (localBounds.minY + y < canvasBounds.minY)
      y = canvasBounds.minY - localBounds.minY;
    if (localBounds.maxY + y > canvasBounds.maxY)
      y = canvasBounds.maxY - localBounds.maxY;
  }
  return { x, y, direction: useRight ? 1 : -1 };
}

function formatExifDate(value) {
  const match = String(value).match(
    /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}:\d{2}:\d{2})$/,
  );
  if (!match) return String(value);
  const date = new Date(`${match[1]}-${match[2]}-${match[3]}T${match[4]}`);
  return Number.isNaN(date.getTime())
    ? String(value)
    : new Intl.DateTimeFormat("ru-RU", {
        dateStyle: "medium",
        timeStyle: "medium",
      }).format(date);
}
