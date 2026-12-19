import assert from "node:assert/strict";
import test from "node:test";
import { ENTITIES } from "./config.js";
import {
  buildMetadataGraph,
  measureNodeBounds,
  measureTextWidth,
  METADATA_NODE_TYPES,
  wrapLabel,
} from "./metadata-graph.js";

test("measureTextWidth returns positive width for non-empty text", () => {
  const font = '500 12.5px "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  const text = "Широта: 43.46744833333334°";
  const width = measureTextWidth(text, font);
  assert.ok(width > 0, `text width should be positive, got ${width}`);
});

test("measureTextWidth returns zero for empty text", () => {
  const font = '500 12.5px "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  assert.equal(measureTextWidth("", font), 0);
});

test("measureNodeBounds uses visible DOM label text instead of fallback node.data", () => {
  const font = '500 12.5px "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  const visibleText = "Короткий текст";
  const fallbackText = "Очень длинный текст который намеренно заметно длиннее чем реально видимый текст в DOM";
  const api = {
    getNodeBounds: () => ({ minX: -30, minY: -18, maxX: 30, maxY: 18 }),
    getNodeElement: () => ({
      querySelector: () => ({ textContent: visibleText }),
    }),
  };

  const box = measureNodeBounds({ id: "node-dom", x: 0, y: 0, data: fallbackText }, api, { x: 0, y: 0 });
  const visibleWidth = measureTextWidth(visibleText, font) + 18;
  assert.ok((box.maxX - box.minX) <= visibleWidth + 8, `bounds should follow the visible DOM text, got ${box.maxX - box.minX}px for visible text width ${visibleWidth}px`);
});

test("wrapLabel preserves explicit line breaks and wraps only long paragraphs", () => {
  const font = '500 12.5px "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

  const gpsText = "Широта: 43.46744833333334°\nДолгота: 11.8851266666663888°\nВремя GPS: 2008:10:23 14:27:07.24";
  const gpsLines = wrapLabel(gpsText, font, 240);
  assert.deepEqual(gpsLines, [
    "Широта: 43.46744833333334°",
    "Долгота: 11.8851266666663888°",
    "Время GPS: 2008:10:23 14:27:07.24",
  ]);
  for (const line of gpsLines) {
    assert.ok(measureTextWidth(line, font) <= 240, `GPS line exceeds limit: ${line}`);
  }

  const flashText = "Вспышка: not fired, no return light detection function, suppressed";
  const flashLines = wrapLabel(flashText, font, 240);
  assert.ok(flashLines.length >= 2 && flashLines.length <= 6, `flash should be wrapped to 2-6 lines, got ${flashLines.length}`);
  for (const line of flashLines) {
    assert.ok(measureTextWidth(line, font) <= 240, `flash line exceeds limit: ${line}`);
  }

  const mixedText = "Короткая строка\nОчень длинная строка, которая точно превысит двести сорок пикселей и должна быть перенесена на несколько строк";
  const mixedLines = wrapLabel(mixedText, font, 240);
  assert.equal(mixedLines[0], "Короткая строка");
  assert.ok(mixedLines.length > 1, `mixed text should wrap the long second paragraph, got ${mixedLines.length}`);
  for (const line of mixedLines) {
    assert.ok(measureTextWidth(line, font) <= 240, `mixed line exceeds limit: ${line}`);
  }
});

test("metadata graph node types all exist in the entity catalog", () => {
  const entityTypes = new Set(ENTITIES.map((entity) => entity.id));
  const missingTypes = Object.values(METADATA_NODE_TYPES).filter(
    (type) => !entityTypes.has(type),
  );
  assert.deepEqual(missingTypes, []);
});

test("metadata graph is placed outside existing graph bounds and does not move existing nodes", async () => {
  const api = createFakeApi();
  const existing = { id: "old", type: "person", x: 0, y: 0, data: "Existing" };
  api.nodes.set(existing.id, existing);
  const original = { x: existing.x, y: existing.y };
  const existingBounds = api.getExistingBounds();
  const result = await buildMetadataGraph(
    {
      cameraModel: "Camera",
      gpsLatitude: 48.1,
      gpsLongitude: 11.5,
      imageWidth: 4000,
      imageHeight: 3000,
    },
    null,
    api,
  );

  assert.equal(result.status, "created");
  assert.deepEqual({ x: existing.x, y: existing.y }, original);
  for (const id of result.nodeIds) {
    const node = api.nodes.get(id);
    const shape = api.getNodeBounds(id);
    const bounds = {
      minX: node.x + shape.minX,
      minY: node.y + shape.minY,
      maxX: node.x + shape.maxX,
      maxY: node.y + shape.maxY,
    };
    assert.equal(
      bounds.minX < existingBounds.maxX && bounds.maxX > existingBounds.minX &&
        bounds.minY < existingBounds.maxY && bounds.maxY > existingBounds.minY,
      false,
      `metadata node ${id} overlaps existing graph`,
    );
  }
});

test("EXIF relation states distinguish camera data from editable software metadata", async () => {
  const api = createFakeApi();
  const result = await buildMetadataGraph(
    {
      cameraMake: "Camera Co",
      software: "Editor 1.0",
      gpsLatitude: 48.1,
      gpsLongitude: 11.5,
      exposureTime: "1/500",
      imageWidth: 4000,
    },
    null,
    api,
  );
  const edges = [...api.edges.values()];
  const byRelation = (relation) => edges.find((edge) => edge.metadataRelation === relation);
  const softwareNode = [...api.nodes.values()].find((node) => node.data === "ПО: Editor 1.0");
  const softwareEdge = edges.find((edge) => edge.to === softwareNode?.id);
  const gpsEdge = edges.find((edge) => edge.metadataKind === "location");

  assert.equal(result.status, "created");
  assert.equal(byRelation("captured_by")?.state, "confirmed");
  assert.equal(byRelation("shot_with")?.state, "confirmed");
  assert.equal(gpsEdge?.state, "confirmed");
  assert.equal(softwareEdge?.state, "question");
  assert.equal(softwareEdge?.metadataConfidence, "questioned");
  assert.ok(edges.some((edge) => edge.metadataRelation === "has_property" && edge.state === "default"));
});

test("GPS caption below marker does not overlap sibling metadata nodes", async () => {
  const api = createFakeApi();
  const result = await buildMetadataGraph(
    {
      cameraModel: "Camera",
      datetimeOriginal: "2024:03:04 05:06:07",
      gpsLatitude: 40.7,
      gpsLongitude: -73.9,
      gpsAltitude: 8,
      gpsTimestamp: "2024-03-04 05:06:07",
    },
    null,
    api,
  );
  const location = [...api.nodes.values()].find((node) => node.metadataVisual === "location");
  const locationBounds = nodeBounds(location, api);
  for (const node of [...api.nodes.values()].filter((item) => item.id !== location.id)) {
    assert.equal(overlaps(locationBounds, nodeBounds(node, api)), false);
  }
  assert.equal(result.status, "created");
});

test("no_label_overlap_for_full_metadata", async () => {
  const api = createFakeApi();
  const result = await buildMetadataGraph(
    {
      cameraMake: "Canon",
      cameraModel: "EOS R5",
      lensModel: "RF 24-70mm f/2.8",
      artist: "Operator Name",
      software: "Adobe Lightroom Classic",
      datetimeOriginal: "2024:03:04 05:06:07",
      gpsLatitude: 40.7128,
      gpsLongitude: -74.0060,
      gpsAltitude: 8,
      gpsDirection: 122,
      gpsTimestamp: "2024-03-04 05:06:07",
      exposureTime: "1/500",
      fNumber: "f/2.8",
      iso: 200,
      focalLength: "50mm",
      flash: "not fired",
      imageWidth: 4000,
      imageHeight: 3000,
      orientation: "row 0 at top and column 0 at left",
      colorSpace: "sRGB",
      customRendered: "normal process",
      exposureProgram: "normal program",
      exposureMode: "auto exposure",
    },
    null,
    api,
  );

  assert.equal(result.status, "created");
  const nodes = [...api.nodes.values()];
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = measureNodeBounds(nodes[i], api);
      const b = measureNodeBounds(nodes[j], api);
      assert.equal(
        overlaps(a, b),
        false,
        `label overlap between ${nodes[i].id} and ${nodes[j].id}`,
      );
      assert.ok(Math.abs(a.minX - a.maxX) > 0, `invalid box for ${nodes[i].id}`);
      assert.ok(Math.abs(b.minX - b.maxX) > 0, `invalid box for ${nodes[j].id}`);
    }
  }
});

function nodeBounds(node, api) {
  const shape = api.getNodeBounds(node.id);
  return {
    minX: node.x + shape.minX,
    minY: node.y + shape.minY,
    maxX: node.x + shape.maxX,
    maxY: node.y + shape.maxY,
  };
}

function overlaps(a, b) {
  return a.minX < b.maxX && a.maxX > b.minX && a.minY < b.maxY && a.maxY > b.minY;
}

function createFakeApi({ failLayout = false } = {}) {
  const nodes = new Map();
  const edges = new Map();
  let nextId = 1;
  const calls = { focused: null, batches: 0, rollbacks: 0, committed: 0 };
  return {
    nodes,
    edges,
    calls,
    sourceAttachmentId: "attachment-uuid",
    fileName: "photo.jpg",
    findMetadataRoot(sourceId) {
      return (
        [...nodes.values()].find(
          (node) => node.metadataRoot && node.sourceAttachmentId === sourceId,
        ) || null
      );
    },
    getNode(id) {
      return nodes.get(id);
    },
    getEdge(id) {
      return edges.get(id);
    },
    beginBatch() {
      calls.batches++;
      return {};
    },
    finishBatchCreation() {},
    commitBatch() {
      calls.committed++;
    },
    addNode(type, x, y, data, properties = {}) {
      const id = `n${nextId++}`;
      nodes.set(id, { id, type, x, y, data, ...properties });
      return id;
    },
    getNodeBounds(id) {
      const node = nodes.get(id);
      if (node?.metadataVisual === "location")
        return { minX: -125, minY: -22, maxX: 125, maxY: 145 };
      return { minX: -125, minY: -85, maxX: 125, maxY: 85 };
    },
    getExistingBounds() {
      if (!nodes.size) return null;
      const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
      for (const node of nodes.values()) {
        const shape = this.getNodeBounds(node.id);
        bounds.minX = Math.min(bounds.minX, node.x + shape.minX);
        bounds.minY = Math.min(bounds.minY, node.y + shape.minY);
        bounds.maxX = Math.max(bounds.maxX, node.x + shape.maxX);
        bounds.maxY = Math.max(bounds.maxY, node.y + shape.maxY);
      }
      return bounds;
    },
    getCanvasWorldBounds() {
      return { minX: -1000, minY: -700, maxX: 1000, maxY: 700 };
    },
    addEdge(from, to, relation, kind, status) {
      const id = `e${nextId++}`;
      const state = status === "questioned" ? "question" : status || "default";
      edges.set(id, {
        id,
        from,
        to,
        label: kind === "location" ? "" : relation,
        metadataRelation: relation,
        metadataKind: kind,
        state,
        metadataConfidence: status === "question" ? "questioned" : status,
      });
      return id;
    },
    async layoutAround(_root, nodeIds, _edgeIds, positions) {
      if (failLayout) throw new Error("layout failed");
      for (const [id, position] of positions) {
        const node = nodes.get(id);
        if (node) Object.assign(node, position);
      }
      assert.ok(nodeIds.length > 0);
    },
    focusOn(id, duration) {
      calls.focused = { id, duration };
    },
    rollback(nodeIds, edgeIds) {
      calls.rollbacks++;
      for (const id of [...edgeIds].reverse()) edges.delete(id);
      for (const id of [...nodeIds].reverse()) nodes.delete(id);
    },
  };
}

test("empty EXIF creates no nodes or edges", async () => {
  const api = createFakeApi();
  const result = await buildMetadataGraph({}, "attachment-node", api);
  assert.equal(result.status, "empty");
  assert.equal(api.nodes.size, 0);
});

test("metadata graph omits the generic extra-tags summary node and keeps bounding boxes apart", async () => {
  const api = createFakeApi();
  const result = await buildMetadataGraph(
    {
      cameraMake: "Canon",
      cameraModel: "EOS",
      lensModel: "Lens",
      software: "Editor 1.0",
      datetimeOriginal: "2024:01:02 03:04:05",
      gpsLatitude: 48.1,
      gpsLongitude: 11.5,
      gpsAltitude: 18,
      exposureTime: "1/500",
      fNumber: "f/2.8",
      iso: 200,
      focalLength: "50mm",
      flash: "not fired",
      imageWidth: 4000,
      imageHeight: 3000,
      orientation: "row 0 at top and column 0 at left",
      horizontalResolution: 300,
      verticalResolution: 300,
      extraTags: [{ group: "EXIF", name: "Artist", value: "Example" }],
    },
    null,
    api,
  );

  assert.equal(result.status, "created");
  assert.equal(
    [...api.nodes.values()].some((node) => node.data === "Прочих тегов: 1" || node.metadataSummary),
    false,
  );

  const bounds = [...api.nodes.values()].map((node) => ({
    node,
    box: nodeBounds(node, api),
  }));
  for (let i = 0; i < bounds.length; i++) {
    for (let j = i + 1; j < bounds.length; j++) {
      assert.equal(
        overlaps(bounds[i].box, bounds[j].box),
        false,
        `metadata node overlap: ${bounds[i].node.id} and ${bounds[j].node.id}`,
      );
    }
  }
});

test("metadata graph uses the existing attachment as root without creating a duplicate", async () => {
  const api = createFakeApi();
  const attachment = {
    id: "attachment-node",
    type: "photo",
    x: 50,
    y: 60,
    data: "photo.jpg",
  };
  api.nodes.set(attachment.id, attachment);
  const result = await buildMetadataGraph(
    {
      cameraMake: "Canon",
      cameraModel: "EOS",
      lensModel: "Lens",
      datetimeOriginal: "2024:01:02 03:04:05",
      gpsLatitude: -12.5,
      gpsLongitude: 42.25,
      gpsAltitude: 5,
      imageWidth: 100,
      imageHeight: 80,
      extraTags: [{ group: "EXIF", name: "Artist", value: "Example" }],
    },
    attachment.id,
    api,
  );

  assert.equal(result.status, "created");
  assert.equal(result.rootNodeId, attachment.id);
  assert.equal(result.nodeIds.includes(attachment.id), false);
  assert.equal(
    [...api.nodes.values()].filter((node) => node.data === "Фото: photo.jpg").length,
    0,
  );
  assert.equal(api.calls.committed, 1);
  assert.equal(api.calls.rollbacks, 0);
  assert.equal(api.calls.focused.id, result.rootNodeId);
  assert.ok(
    [...api.nodes.values()]
      .filter((node) => node !== attachment)
      .every(
        (node) =>
          node.metadata === true &&
          node.sourceAttachmentId === "attachment-uuid",
      ),
  );
  assert.equal(
    [...api.edges.values()].some((edge) => edge.label === "derived_from"),
    false,
  );
  assert.ok(
    [...api.nodes.values()].some(
      (node) =>
        node.metadataVisual === "location" &&
        node.mapCoordinates.latitude === -12.5,
    ),
  );
  assert.equal(
    [...api.nodes.values()].some((node) => node.metadataSummary),
    false,
  );
});

test("second extraction focuses existing root instead of creating duplicates", async () => {
  const api = createFakeApi();
  const metadata = { cameraModel: "Camera" };
  const first = await buildMetadataGraph(metadata, null, api);
  const nodeCount = api.nodes.size;
  const second = await buildMetadataGraph(metadata, null, api);
  assert.equal(second.status, "existing");
  assert.equal(api.nodes.size, nodeCount);
  assert.equal(api.calls.focused.id, first.rootNodeId);
});

test("no_overlap_full_metadata", async () => {
  const api = createFakeApi();
  const result = await buildMetadataGraph(
    {
      cameraMake: "Canon",
      cameraModel: "EOS R5",
      lensModel: "RF 24-70mm f/2.8",
      artist: "Operator Name",
      software: "Adobe Lightroom Classic",
      datetimeOriginal: "2024:03:04 05:06:07",
      gpsLatitude: 40.7128,
      gpsLongitude: -74.006,
      gpsAltitude: 8,
      gpsDirection: 122,
      gpsTimestamp: "2024-03-04 05:06:07",
      exposureTime: "1/500",
      fNumber: "f/2.8",
      iso: 200,
      focalLength: "50mm",
      flash: "not fired",
      imageWidth: 4000,
      imageHeight: 3000,
    },
    null,
    api,
  );

  assert.equal(result.status, "created");
  const nodes = [...api.nodes.values()];
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = measureNodeBounds(nodes[i], api);
      const b = measureNodeBounds(nodes[j], api);
      assert.equal(overlaps(a, b), false, `metadata nodes overlap: ${nodes[i].id} and ${nodes[j].id}`);
    }
  }
});

test("all_nodes_inside_viewport", async () => {
  const api = createFakeApi();
  const result = await buildMetadataGraph(
    {
      cameraMake: "Sony",
      cameraModel: "Alpha",
      lensModel: "35mm",
      software: "Photos",
      datetimeOriginal: "2024:05:06 07:08:09",
      gpsLatitude: 51.5,
      gpsLongitude: -0.1,
      exposureTime: "1/125",
      imageWidth: 6000,
      imageHeight: 4000,
    },
    null,
    api,
  );

  assert.equal(result.status, "created");
  const view = api.getCanvasWorldBounds();
  for (const node of api.nodes.values()) {
    const bounds = measureNodeBounds(node, api);
    assert.ok(bounds.minX >= view.minX && bounds.maxX <= view.maxX, `${node.id} exceeds canvas X bounds`);
    assert.ok(bounds.minY >= view.minY && bounds.maxY <= view.maxY, `${node.id} exceeds canvas Y bounds`);
  }
});

test("external_graph_not_overlapped", async () => {
  const api = createFakeApi();
  const existing = {
    id: "existing-root",
    type: "person",
    x: 120,
    y: 100,
    data: "Existing",
  };
  api.nodes.set(existing.id, existing);
  api.getExistingBounds = () => ({
    minX: 40,
    minY: 20,
    maxX: 260,
    maxY: 190,
  });

  const result = await buildMetadataGraph(
    {
      cameraModel: "Camera",
      gpsLatitude: 48.1,
      gpsLongitude: 11.5,
      imageWidth: 4000,
      imageHeight: 3000,
      software: "Lens APP",
    },
    null,
    api,
  );

  assert.equal(result.status, "created");
  const nodes = [...api.nodes.values()].filter((node) => node.id !== existing.id);
  const collisionBox = api.getExistingBounds();
  for (const node of nodes) {
    const bounds = measureNodeBounds(node, api);
    assert.equal(overlaps(bounds, collisionBox), false, `metadata node overlaps existing graph: ${node.id}`);
  }
});

test("failed batch rolls back edges then nodes", async () => {
  const api = createFakeApi({ failLayout: true });
  await assert.rejects(
    () => buildMetadataGraph({ cameraModel: "Camera" }, null, api),
    /layout failed/,
  );
  assert.equal(api.calls.rollbacks, 1);
  assert.equal(api.nodes.size, 0);
  assert.equal(api.edges.size, 0);
});
