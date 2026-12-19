import { stableBend } from './config.js';

export const S = {
  canvases: new Map(),
  activeCanvasId: null,
  canvasCounter: 1,
  nodes: [],
  edges: [],
  tags: [],
  pan: { x: 0, y: 0 },
  scale: 1,
  uid: 1,
  selectedNode: null,
  nodeEls: new Map(),
  edgeEls: new Map(),
};

const STORAGE_KEY = 'osint-canvases-v1';
const LAST_ACTIVE_KEY = 'osint-active-canvas';
const MAX_RECOVERY_BYTES = 4 * 1024 * 1024;
const MAX_NODES = 50_000;
const MAX_EDGES = 200_000;
const MAX_NODE_DATA = 1024 * 1024;
const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
let saveTimer;
let renderTabsCallback = null;

export function setRenderTabsCallback(fn){ renderTabsCallback = fn; }
export function getActive(){ return S.canvases.get(S.activeCanvasId) || null; }

export function syncActive(){
  const c = getActive();
  if(!c){
    S.nodes = []; S.edges = []; S.tags = [];
    S.pan = { x: 0, y: 0 }; S.scale = 1; S.uid = 1;
    return;
  }
  S.nodes = c.nodes; S.edges = c.edges;
  S.tags = Array.isArray(c.tags) ? c.tags : (c.tags = []);
  S.pan = c.pan; S.scale = c.scale; S.uid = c.uid;
}

export function commitActive(){
  const c = getActive();
  if(!c) return;
  c.nodes = S.nodes; c.edges = S.edges; c.tags = S.tags;
  c.pan = S.pan; c.scale = S.scale; c.uid = S.uid;
}

export function markDirty(){
  const c = getActive();
  if(!c) return;
  c.dirty = true;
  if(renderTabsCallback) renderTabsCallback();
  saveState();
}

function validateAttachment(att){
  if(!att || typeof att !== 'object' || typeof att.name !== 'string' || att.name.length > 1024 ||
      typeof (att.mimeType || att.type) !== 'string' || !/^[a-z0-9+-]+\/[a-z0-9+.-]+$/i.test(att.mimeType || att.type) ||
      (att.mimeType || att.type).length > 256 || !Number.isSafeInteger(att.size) ||
     att.size <= 0 || att.size > 25 * 1024 * 1024) return false;
  // Historical snapshots had only these metadata fields; retain a visible unavailable marker.
  if(att.unavailable) return true;
  return typeof att.id === 'string' && /^[0-9a-f-]{36}$/i.test(att.id) &&
    typeof att.sha256 === 'string' && /^[0-9a-f]{64}$/i.test(att.sha256) &&
    Number.isSafeInteger(att.createdAt) && !Object.hasOwn(att, 'data');
}

export function validateCanvasSnapshot(c){
  if(!c || typeof c !== 'object' || typeof c.id !== 'string' || !ID_RE.test(c.id) ||
     typeof c.name !== 'string' || !c.name.trim() || c.name.length > 1024 ||
     !Array.isArray(c.nodes) || !Array.isArray(c.edges) || c.nodes.length > MAX_NODES || c.edges.length > MAX_EDGES) return false;
  const ids = new Set();
  for(const node of c.nodes){
    if(!node || typeof node !== 'object' || typeof node.id !== 'string' || !ID_RE.test(node.id) || ids.has(node.id) ||
       typeof node.type !== 'string' || node.type.length > 64 || typeof node.data !== 'string' ||
       node.data.length > MAX_NODE_DATA || !Number.isFinite(node.x) || !Number.isFinite(node.y) ||
       Math.abs(node.x) > 10_000_000 || Math.abs(node.y) > 10_000_000 ||
       (node.attachment && !validateAttachment(node.attachment))) return false;
    ids.add(node.id);
  }
  const edgeIds = new Set();
  for(const edge of c.edges){
    if(!edge || typeof edge !== 'object' || typeof edge.id !== 'string' || !ID_RE.test(edge.id) || edgeIds.has(edge.id) ||
       typeof edge.from !== 'string' || typeof edge.to !== 'string' || !ids.has(edge.from) || !ids.has(edge.to) ||
       (edge.label !== undefined && (typeof edge.label !== 'string' || edge.label.length > 4096)) ||
       (edge.bend !== undefined && !Number.isFinite(edge.bend))) return false;
    edgeIds.add(edge.id);
  }
  if(c.tags !== undefined){
    if(!Array.isArray(c.tags) || c.tags.length > 10_000) return false;
    const tagIds = new Set();
    for(const tag of c.tags){
      if(!tag || typeof tag !== 'object' || typeof tag.id !== 'string' || !ID_RE.test(tag.id) || tagIds.has(tag.id) ||
         typeof tag.name !== 'string' || !tag.name.trim() || tag.name.length > 64 ||
         typeof tag.value !== 'string' || tag.value.length > 16_384 ||
         (tag.nodeId !== undefined && (typeof tag.nodeId !== 'string' || !ids.has(tag.nodeId)))) return false;
      tagIds.add(tag.id);
    }
  }
  if(c.pan && (!Number.isFinite(c.pan.x) || !Number.isFinite(c.pan.y) || Math.abs(c.pan.x) > 100_000_000 || Math.abs(c.pan.y) > 100_000_000)) return false;
  return Number.isFinite(c.scale ?? 1) && (c.scale ?? 1) >= 0.05 && (c.scale ?? 1) <= 20;
}

function migrateLegacyAttachment(att){
  if(!att || typeof att !== 'object') return att;
  if(att.stripped || (!att.id && typeof att.name === 'string')){
    return { name: att.name, type: att.type || 'application/octet-stream', size: Number(att.size) || 1, unavailable: true };
  }
  return att;
}

function serializeCanvasForStorage(c){
  return {
    id: c.id, name: c.name,
    nodes: c.nodes.map(node => ({
      ...node,
      attachment: node.attachment ? migrateLegacyAttachment(node.attachment) : undefined
    })),
    edges: c.edges,
    tags: Array.isArray(c.tags) ? c.tags.map(tag => ({
      id: tag.id, name: tag.name, value: tag.value,
      ...(tag.nodeId ? { nodeId: tag.nodeId } : {})
    })) : [],
    pan: c.pan, scale: c.scale, uid: c.uid,
    dirty: c.dirty || false,
    autoCreated: c.autoCreated || false
  };
}

function writeStateNow(){
  commitActive();
  const snapshot = {
    version: 3,
    active: S.activeCanvasId,
    canvases: Array.from(S.canvases.values()).map(serializeCanvasForStorage)
  };
  const serialized = JSON.stringify(snapshot);
  if(serialized.length > MAX_RECOVERY_BYTES){
    window.dispatchEvent(new CustomEvent('osint-state-save-error', { detail: 'recovery-size-limit' }));
    return false;
  }
  try{
    localStorage.setItem(STORAGE_KEY, serialized);
    return true;
  }catch{
    window.dispatchEvent(new CustomEvent('osint-state-save-error', { detail: 'storage-unavailable' }));
    return false;
  }
}

export function flushState(){
  clearTimeout(saveTimer);
  return writeStateNow();
}

export function saveState(){
  commitActive();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(writeStateNow, 250);
}

export function loadState(){
  try{
    const raw = localStorage.getItem(STORAGE_KEY);
    if(!raw || raw.length > MAX_RECOVERY_BYTES) return false;
    const data = JSON.parse(raw);
    if(!data || !Array.isArray(data.canvases) || data.canvases.length > 500) return false;
    if(data.version !== undefined && ![1, 2, 3].includes(data.version)) return false;
    const recovered = new Map();
    for(const source of data.canvases){
      if(!source || typeof source !== 'object') return false;
      const c = {
        id: source.id,
        name: source.name,
        nodes: Array.isArray(source.nodes) ? source.nodes.map(node => ({
          ...node,
          attachment: migrateLegacyAttachment(node.attachment)
        })) : source.nodes,
        edges: source.edges,
        tags: Array.isArray(source.tags) ? source.tags : [],
        pan: source.pan || { x: 0, y: 0 },
        scale: source.scale ?? 1,
        uid: Number.isSafeInteger(source.uid) && source.uid > 0 ? source.uid : 1,
        dirty: source.dirty === true,
        fileToken: null,
        autoCreated: source.autoCreated === true
      };
      if(!validateCanvasSnapshot(c) || recovered.has(c.id)) return false;
      recovered.set(c.id, c);
    }
    S.canvases = recovered;
    S.activeCanvasId = recovered.has(data.active) ? data.active : recovered.keys().next().value || null;
    syncActive();
    return true;
  }catch{
    return false;
  }
}

export function createCanvasObject(id, name, autoCreated = false){
  return {
    id,
    name: name || `Без названия ${S.canvasCounter++}`,
    nodes: [], edges: [], tags: [],
    pan: { x: 0, y: 0 }, scale: 1, uid: 1,
    dirty: false, fileToken: null, autoCreated
  };
}

export function getLastActiveKey(){ return LAST_ACTIVE_KEY; }