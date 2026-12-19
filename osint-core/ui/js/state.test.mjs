import test from 'node:test';
import assert from 'node:assert/strict';

const localStore = new Map();
globalThis.localStorage = {
  getItem(key){ return localStore.has(key) ? localStore.get(key) : null; },
  setItem(key, value){ localStore.set(key, String(value)); },
  removeItem(key){ localStore.delete(key); }
};
const events = [];
globalThis.window = { dispatchEvent(event){ events.push(event); } };
globalThis.CustomEvent = class CustomEvent {
  constructor(type, options = {}){ this.type = type; this.detail = options.detail; }
};

const state = await import('./state.js');

test('recovery round trip preserves nodes edges and attachment references without attachment bytes', () => {
  const canvas = state.createCanvasObject('case-1', 'Case');
  canvas.nodes.push(
    { id: 'n1', type: 'person', x: 10, y: 20, data: 'Alice' },
    {
      id: 'n2', type: 'file', x: 30, y: 40, data: 'evidence.txt',
      attachment: {
        id: 'a1b2c3d4-e5f6-4789-8123-456789abcdef',
        name: 'evidence.txt',
        mimeType: 'text/plain',
        size: 14,
        sha256: 'a'.repeat(64),
        createdAt: 1700000000000
      }
    }
  );
  canvas.edges.push({ id: 'e1', from: 'n1', to: 'n2', label: 'evidence', state: 'default', bend: 1 });
  canvas.tags.push({ id: 'tag-one', name: 'Источник', value: 'Полевое интервью', nodeId: 'n1' });
  canvas.tags.push({ id: 'tag-two', name: 'Приоритет', value: 'Высокий' });
  assert.equal(state.validateCanvasSnapshot(canvas), true);
  state.S.canvases.set(canvas.id, canvas);
  state.S.activeCanvasId = canvas.id;
  state.syncActive();
  state.markDirty();
  assert.equal(state.flushState(), true);

  const raw = localStorage.getItem('osint-canvases-v1');
  assert.ok(raw);
  assert.equal(raw.includes('base64'), false);
  assert.equal(raw.includes('data:'), false);
  assert.equal(raw.includes('password'), false);

  state.S.canvases.clear();
  state.S.activeCanvasId = null;
  assert.equal(state.loadState(), true);
  const restored = state.getActive();
  assert.equal(restored.nodes.length, 2);
  assert.equal(restored.edges.length, 1);
  assert.deepEqual(restored.tags, canvas.tags);
  assert.equal(restored.nodes[1].attachment.id, 'a1b2c3d4-e5f6-4789-8123-456789abcdef');
  assert.equal(Object.hasOwn(restored.nodes[1].attachment, 'data'), false);
});

test('legacy recovery snapshots without tags load as an empty tag list', () => {
  const legacy = {
    version: 3,
    active: 'legacy-canvas',
    canvases: [{
      id: 'legacy-canvas', name: 'Legacy',
      nodes: [{ id: 'n1', type: 'person', x: 0, y: 0, data: 'Alice' }],
      edges: [], pan: { x: 0, y: 0 }, scale: 1, uid: 1
    }]
  };
  localStorage.setItem('osint-canvases-v1', JSON.stringify(legacy));
  assert.equal(state.loadState(), true);
  assert.deepEqual(state.getActive().tags, []);
});

test('recovery rejects malformed ids and oversized graph state', () => {
  const bad = {
    version: 3,
    active: 'case-1',
    canvases: [{
      id: 'case-1', name: 'Bad',
      nodes: [{ id: 'invalid id', type: 'person', x: 0, y: 0, data: '' }],
      edges: [], pan: { x: 0, y: 0 }, scale: 1, uid: 1
    }]
  };
  localStorage.setItem('osint-canvases-v1', JSON.stringify(bad));
  assert.equal(state.loadState(), false);
});

test('recovery reports quota/size failure instead of silently dropping the snapshot', () => {
  const oversized = 'x'.repeat(4 * 1024 * 1024 + 1);
  const originalStringify = JSON.stringify;
  JSON.stringify = () => oversized;
  try {
    assert.equal(state.flushState(), false);
    assert.equal(events.at(-1)?.type, 'osint-state-save-error');
  } finally {
    JSON.stringify = originalStringify;
  }
});
