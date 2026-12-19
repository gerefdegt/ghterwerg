export const ATTACHABLE_TYPES = new Set(['image', 'photo', 'file']);

const attachmentCache = new Map();
const MAX_ATTACHMENT_CACHE_CHARS = 50 * 1024 * 1024;
const viewerObjectUrls = new Set();
const invoke = (command, args = {}) => window.__TAURI_INTERNALS__.invoke(command, args);

export function isAttachable(node){ return ATTACHABLE_TYPES.has(node.type); }
export function isImageAttachment(att){ const mime = att?.mimeType || att?.type; return typeof mime === 'string' && /^[a-z0-9+-]+\/[a-z0-9+.-]+$/i.test(mime) && mime.startsWith('image/'); }
export function isPdfAttachment(att){ return (att?.mimeType || att?.type) === 'application/pdf'; }
export function isTextAttachment(att){ const mime = att?.mimeType || att?.type; return typeof mime === 'string' && (mime.startsWith('text/') || mime === 'application/json'); }
export function formatSize(bytes){
  if(bytes === undefined || bytes === null) return '';
  if(bytes < 1024) return bytes + ' Б';
  if(bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' КБ';
  return (bytes / 1024 / 1024).toFixed(2) + ' МБ';
}

export async function loadAttachmentData(att){
  if(!att || att.unavailable || !att.id || !att.sha256) throw new Error('Вложение недоступно в recovery snapshot');
  if(attachmentCache.has(att.id)){
    const cached = attachmentCache.get(att.id);
    attachmentCache.delete(att.id);
    attachmentCache.set(att.id, cached);
    return cached;
  }
  const data = await invoke('read_attachment_data', { attachmentId: att.id, sha256: att.sha256 });
  if(typeof data !== 'string' || data.length > 25 * 1024 * 1024 * 4 / 3 + 8) throw new Error('Некорректные данные вложения');
  cacheAttachment(att.id, data);
  return data;
}

function cacheAttachment(id, data){
  attachmentCache.delete(id);
  attachmentCache.set(id, data);
  let total = [...attachmentCache.values()].reduce((size, item) => size + item.length, 0);
  while(total > MAX_ATTACHMENT_CACHE_CHARS && attachmentCache.size > 1){
    const oldest = attachmentCache.keys().next().value;
    total -= attachmentCache.get(oldest).length;
    attachmentCache.delete(oldest);
  }
}

export async function getDataUri(att){
  const mime = att?.mimeType || att?.type;
  if(typeof mime !== 'string' || !/^[a-z0-9+-]+\/[a-z0-9+.-]+$/i.test(mime)) throw new Error('Некорректный MIME тип');
  const data = await loadAttachmentData(att);
  return `data:${mime};base64,${data}`;
}

export async function pickAttachment(){
  return invoke('import_attachment');
}

export async function saveAttachmentAs(att){
  return invoke('export_attachment_dialog', {
    attachmentId: att.id,
    sha256: att.sha256,
    name: att.name
  });
}

async function storeAttachmentBase64(name, mimeType, data){
  if(typeof data !== 'string' || data.length > 25 * 1024 * 1024 * 4 / 3 + 8) {
    throw new Error('Размер вложения превышает 25 МБ');
  }
  const attachment = await invoke('store_attachment_data', { name, mimeType, data });
  cacheAttachment(attachment.id, data);
  return attachment;
}

function setPlaceholder(body, name, text, size){
  const wrapper = document.createElement('div');
  wrapper.className = 'viewer-placeholder';
  if(name){
    const title = document.createElement('div');
    title.className = 'viewer-placeholder-name';
    title.textContent = name;
    wrapper.appendChild(title);
  }
  if(size){
    const sizeEl = document.createElement('div');
    sizeEl.className = 'viewer-placeholder-size';
    sizeEl.textContent = formatSize(size);
    wrapper.appendChild(sizeEl);
  }
  const hint = document.createElement('div');
  hint.className = 'viewer-placeholder-hint';
  hint.textContent = text;
  wrapper.appendChild(hint);
  body.replaceChildren(wrapper);
}

// ============ VIEWER ============
let viewerNode = null;

export async function openViewer(node){
  viewerNode = node;
  const att = node.attachment;
  if(!att) return;
  const bg = document.getElementById('viewerBg');
  const title = document.getElementById('viewerTitle');
  const body = document.getElementById('viewerBody');
  title.textContent = `${att.name}  ·  ${formatSize(att.size)}`;
  body.replaceChildren();

  if(att.unavailable){
    setPlaceholder(body, att.name, 'Вложение из старой recovery-копии недоступно. Откройте исходный зашифрованный .osin файл.', att.size);
  }else if(isImageAttachment(att)){
    try{
      const img = document.createElement('img');
      img.src = await getDataUri(att);
      img.className = 'viewer-image';
      if(viewerNode === node) body.replaceChildren(img);
    }catch{
      setPlaceholder(body, att.name, 'Не удалось прочитать вложение.', att.size);
    }
  }else if(isPdfAttachment(att)){
    try{
      const data = await loadAttachmentData(att);
      const raw = atob(data);
      const bytes = new Uint8Array(raw.length);
      for(let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      viewerObjectUrls.add(url);
      const iframe = document.createElement('iframe');
      iframe.src = url;
      iframe.className = 'viewer-pdf';
      iframe.title = att.name;
      iframe.setAttribute('sandbox', '');
      if(viewerNode === node) body.replaceChildren(iframe);
    }catch{
      setPlaceholder(body, att.name, 'Не удалось прочитать PDF-вложение.', att.size);
    }
  }else if(isTextAttachment(att)){
    try{
      const text = new TextDecoder().decode(base64ToBytes(await loadAttachmentData(att)));
      const pre = document.createElement('pre');
      pre.className = 'viewer-text';
      pre.textContent = text;
      body.replaceChildren(pre);
    }catch{
      setPlaceholder(body, '', 'Не удалось прочитать файл.', 0);
    }
  }else{
    setPlaceholder(body, att.name, 'Этот тип файла нельзя отобразить. Используйте «Сохранить как…».', att.size);
  }
  bg.classList.add('show');
}

export function closeViewer(){
  const bg = document.getElementById('viewerBg');
  if(bg) bg.classList.remove('show');
  viewerNode = null;
  for(const url of viewerObjectUrls) URL.revokeObjectURL(url);
  viewerObjectUrls.clear();
}

export function getViewerNode(){ return viewerNode; }

// ============ CROP ============
let cropState = null;

export async function openCropDialog(node, onApply){
  const bg = document.getElementById('cropBg');
  const img = document.getElementById('cropImg');
  const rect = document.getElementById('cropRect');
  const stage = document.getElementById('cropStage');
  const info = document.getElementById('cropInfo');
  const att = node.attachment;
  if(!att || att.unavailable || !isImageAttachment(att)) return;

  try{ img.src = await getDataUri(att); }
  catch{ info.textContent = 'Не удалось прочитать изображение'; return; }
  rect.hidden = true;
  info.textContent = 'Потяните мышью, чтобы выбрать область';
  cropState = { img, rect, stage, info, naturalW: img.naturalWidth, naturalH: img.naturalHeight,
    x: 0, y: 0, w: 0, h: 0, dragging: false, startX: 0, startY: 0, node, onApply };
  img.onload = () => {
    if(cropState){ cropState.naturalW = img.naturalWidth; cropState.naturalH = img.naturalHeight; }
  };
  bg.classList.add('show');

  stage.onpointerdown = e => {
    const r = stage.getBoundingClientRect();
    cropState.dragging = true;
    cropState.startX = e.clientX - r.left;
    cropState.startY = e.clientY - r.top;
    cropState.x = cropState.startX; cropState.y = cropState.startY;
    cropState.w = 0; cropState.h = 0;
    rect.hidden = false;
    updateRect();
    stage.setPointerCapture(e.pointerId);
    e.preventDefault();
  };
  stage.onpointermove = e => {
    if(!cropState?.dragging) return;
    const r = stage.getBoundingClientRect();
    const cx = e.clientX - r.left, cy = e.clientY - r.top;
    cropState.x = Math.min(cropState.startX, cx);
    cropState.y = Math.min(cropState.startY, cy);
    cropState.w = Math.abs(cx - cropState.startX);
    cropState.h = Math.abs(cy - cropState.startY);
    updateRect();
  };
  stage.onpointerup = () => {
    if(!cropState) return;
    cropState.dragging = false;
    if(cropState.w > 5 && cropState.h > 5) info.textContent = `Выделено: ${Math.round(cropState.w)}×${Math.round(cropState.h)} px`;
    else { rect.hidden = true; info.textContent = 'Потяните мышью, чтобы выбрать область'; }
  };
}

function updateRect(){
  if(!cropState) return;
  const { rect, x, y, w, h } = cropState;
  rect.style.left = x + 'px'; rect.style.top = y + 'px';
  rect.style.width = w + 'px'; rect.style.height = h + 'px';
}

export async function applyCrop(){
  if(!cropState) return;
  const { img, naturalW, naturalH, x, y, w, h, node, onApply } = cropState;
  if(w < 5 || h < 5 || !naturalW || !naturalH) return;
  const dispW = img.clientWidth, dispH = img.clientHeight;
  if(!dispW || !dispH) return;
  const sx = Math.round(x * naturalW / dispW), sy = Math.round(y * naturalH / dispH);
  const sw = Math.max(1, Math.round(w * naturalW / dispW)), sh = Math.max(1, Math.round(h * naturalH / dispH));
  const canvas = document.createElement('canvas');
  canvas.width = sw; canvas.height = sh;
  const ctx = canvas.getContext('2d');
  if(!ctx) return;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  const dataUrl = canvas.toDataURL(node.attachment.mimeType || node.attachment.type, 1.0);
  const base64 = dataUrl.split(',')[1];
  const replacement = await storeAttachmentBase64(node.attachment.name, node.attachment.mimeType || node.attachment.type, base64);
  onApply(replacement);
  closeCrop();
}

export function resetCrop(){
  if(!cropState) return;
  cropState.rect.hidden = true; cropState.w = 0; cropState.h = 0;
  cropState.info.textContent = 'Потяните мышью, чтобы выбрать область';
}

export function closeCrop(){
  const bg = document.getElementById('cropBg');
  if(bg) bg.classList.remove('show');
  cropState = null;
}

function base64ToBytes(b64){
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for(let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}