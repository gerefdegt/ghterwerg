// ============ EXPORT (PNG / SVG / PDF / GraphML) ============

function escXml(s){
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// Перенос текста по словам, как это делает CSS в приложении.
// maxChars — сколько символов влезает в одну строку.
// Слова длиннее maxChars ломаются принудительно.
function wrapText(text, maxChars){
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';

  for(const w of words){
    if(w.length > maxChars){
      if(cur){ lines.push(cur); cur = ''; }
      let rest = w;
      while(rest.length > maxChars){
        lines.push(rest.slice(0, maxChars));
        rest = rest.slice(maxChars);
      }
      if(rest) cur = rest;
      continue;
    }
    if(!cur){
      cur = w;
    } else if(cur.length + 1 + w.length <= maxChars){
      cur += ' ' + w;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if(cur) lines.push(cur);
  return lines.length ? lines : [''];
}

function edgeGeomExport(a, b, edge){
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist, uy = dy / dist;
  const r1 = Math.min(38, dist * 0.35);
  const r2 = Math.min(46, dist * 0.40);
  const x1 = a.x + ux * r1, y1 = a.y + uy * r1;
  const x2 = b.x - ux * r2, y2 = b.y - uy * r2;
  const bend = (edge && edge.bend) ? edge.bend : 1;
  const diagonal = Math.abs(ux * uy);
  const curveAmt = Math.min(dist * 0.05, 18) * diagonal * 2;
  const px = -uy * curveAmt * bend;
  const py =  ux * curveAmt * bend;
  const cx = (x1 + x2) / 2 + px;
  const cy = (y1 + y2) / 2 + py;
  const mx = 0.25 * x1 + 0.5 * cx + 0.25 * x2;
  const my = 0.25 * y1 + 0.5 * cy + 0.25 * y2;
  return {
    d: `M ${x1.toFixed(2)} ${y1.toFixed(2)} Q ${cx.toFixed(2)} ${cy.toFixed(2)} ${x2.toFixed(2)} ${y2.toFixed(2)}`,
    mid: { x: mx, y: my }
  };
}

// Параметры обёртки текста (совпадают с .node-tag в CSS)
const LABEL_MAX_CHARS = 30;    // макс. символов в строке
const LABEL_CHAR_W    = 7.0;   // средняя ширина символа при 12.5px Inter
const LABEL_MAX_W     = 240;   // жёсткий максимум ширины подписи, как в CSS
const LABEL_MIN_W     = 60;    // как в CSS
const LABEL_LINE_H    = 17;    // межстрочный интервал
const LABEL_PAD_X     = 11;
const LABEL_PAD_Y     = 6;

function computeLabelLayout(n, EMAP){
  const ent = EMAP[n.type] || EMAP.note || {};
  const raw = (n.data && String(n.data).trim()) ? String(n.data) : (ent.ph || '');
  const isPlaceholder = !(n.data && String(n.data).trim());
  const lines = wrapText(raw, LABEL_MAX_CHARS);

  let maxLine = 0;
  lines.forEach(l => { if(l.length > maxLine) maxLine = l.length; });

  let width = maxLine * LABEL_CHAR_W + LABEL_PAD_X * 2;
  width = Math.max(LABEL_MIN_W, Math.min(LABEL_MAX_W, width));
  const height = lines.length * LABEL_LINE_H + LABEL_PAD_Y * 2;

  return { lines, width, height, isPlaceholder };
}

export function buildSvgString(nodes, edges, ICONS, EMAP){
  if(!nodes.length) throw new Error('Нет узлов для экспорта');

  // Предрасчёт лейблов и границ
  const labelInfo = new Map();
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

  nodes.forEach(n => {
    const info = computeLabelLayout(n, EMAP);
    labelInfo.set(n.id, info);

    const w = 32;                       // радиус круга
    const gap = 10;                      // зазор между кругом и подписью
    const labelTop = w + gap;
    const labelBottom = labelTop + info.height;

    if(n.x - w < minX) minX = n.x - w;
    if(n.x + w > maxX) maxX = n.x + w;
    if(n.y - w < minY) minY = n.y - w;
    if(n.y + labelBottom > maxY) maxY = n.y + labelBottom;

    // Подпись может быть шире круга
    const halfLabel = info.width / 2;
    if(n.x - halfLabel < minX) minX = n.x - halfLabel;
    if(n.x + halfLabel > maxX) maxX = n.x + halfLabel;
  });

  const pad = 100;
  minX -= pad; minY -= pad; maxX += pad; maxY += pad;
  const width  = Math.max(200, Math.ceil(maxX - minX));
  const height = Math.max(200, Math.ceil(maxY - minY));
  const ox = -minX;
  const oy = -minY;

  const nodeMap = new Map(nodes.map(n => [n.id, n]));

  let svg = '';
  svg += `<?xml version="1.0" encoding="UTF-8"?>`;
  svg += `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Inter, -apple-system, Segoe UI, Roboto, sans-serif">`;
  svg += `<rect x="0" y="0" width="${width}" height="${height}" fill="#0a0c10"/>`;

  // ===== РЁБРА =====
  svg += `<g class="edges">`;
  for(const e of edges){
    const a = nodeMap.get(e.from), b = nodeMap.get(e.to);
    if(!a || !b) continue;
    const geo = edgeGeomExport(a, b, e);
    const d = geo.d.replace(/(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g, (m, x, y) => {
      return (parseFloat(x) + ox).toFixed(2) + ' ' + (parseFloat(y) + oy).toFixed(2);
    });
    const color = e.state === 'confirmed' ? '#34d399'
               : e.state === 'question'  ? '#f5b545'
               : 'rgba(180,192,214,.55)';
    const dash  = e.state === 'question' ? ' stroke-dasharray="6 5"' : '';
    svg += `<path d="${d}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round"${dash}/>`;

    if(e.label){
      const mx = geo.mid.x + ox;
      const my = geo.mid.y + oy;
      const w = Math.max(30, e.label.length * 7.2 + 16);
      svg += `<rect x="${(mx - w/2).toFixed(2)}" y="${(my - 10).toFixed(2)}" width="${w.toFixed(2)}" height="20" rx="4" fill="#0f131b" stroke="rgba(255,255,255,.1)"/>`;
      svg += `<text x="${mx.toFixed(2)}" y="${(my + 4).toFixed(2)}" text-anchor="middle" font-size="11.5" fill="#c8d0e2">${escXml(e.label)}</text>`;
    }
  }
  svg += `</g>`;

  // ===== УЗЛЫ =====
  svg += `<g class="nodes">`;
  for(const n of nodes){
    const ent = EMAP[n.type] || EMAP.note;
    const [r, g, b] = String(ent.c).split(',').map(s => parseInt(s.trim(), 10));
    const color = `rgb(${r}, ${g}, ${b})`;
    const x = n.x + ox;
    const y = n.y + oy;

    svg += `<g transform="translate(${x.toFixed(2)}, ${y.toFixed(2)})">`;

    // Круг с иконкой
    svg += `<circle cx="0" cy="0" r="32" fill="#0e1219" stroke="${color}" stroke-width="1.6"/>`;
    const iconPath = ICONS[n.type] || ICONS.note || '';
    svg += `<g transform="translate(-14, -14)" stroke="${color}" fill="none" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">`;
    svg += `<svg x="0" y="0" width="28" height="28" viewBox="0 0 24 24">${iconPath}</svg>`;
    svg += `</g>`;

    // Подпись с переносом строк
    const info = labelInfo.get(n.id);
    const labelY = 32 + 10;                        // низ круга + gap
    const labelX = -info.width / 2;

    // Фон подписи
    svg += `<rect x="${labelX.toFixed(2)}" y="${labelY}" width="${info.width.toFixed(2)}" height="${info.height.toFixed(2)}" rx="8" fill="#0f131b" stroke="rgba(255,255,255,.05)"/>`;

    // Текст построчно
    const textColor = info.isPlaceholder ? '#5c6579' : '#dbe2ef';
    const fontStyle = info.isPlaceholder ? ' font-style="italic"' : '';
    const fontWeight = info.isPlaceholder ? 400 : 500;
    const baseline0 = labelY + LABEL_PAD_Y + 12;   // примерно высота строки

    info.lines.forEach((line, i) => {
      const ly = baseline0 + i * LABEL_LINE_H;
      svg += `<text x="0" y="${ly.toFixed(2)}" text-anchor="middle" font-size="12.5" font-weight="${fontWeight}" fill="${textColor}"${fontStyle}>${escXml(line)}</text>`;
    });

    svg += `</g>`;
  }
  svg += `</g>`;

  svg += `</svg>`;
  return { svg, width, height };
}

export async function rasterizeToPng(svgString, width, height, scale = 4){
  return new Promise((resolve, reject) => {
    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try{
        const maxDim = 8000;
        let s = scale;
        if(width * s > maxDim) s = maxDim / width;
        if(height * s > maxDim) s = Math.min(s, maxDim / height);

        const canvas = document.createElement('canvas');
        canvas.width  = Math.max(1, Math.round(width * s));
        canvas.height = Math.max(1, Math.round(height * s));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#0a0c10';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        canvas.toBlob(async (b) => {
          if(!b){ reject(new Error('toBlob failed')); return; }
          const buf = await b.arrayBuffer();
          resolve(new Uint8Array(buf));
        }, 'image/png');
      }catch(err){
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('SVG load failed'));
    };
    img.src = url;
  });
}

export async function rasterizeToJpeg(svgString, width, height, scale = 2, quality = 0.92){
  return new Promise((resolve, reject) => {
    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try{
        const maxDim = 5000;
        let s = scale;
        if(width * s > maxDim) s = maxDim / width;
        if(height * s > maxDim) s = Math.min(s, maxDim / height);

        const canvas = document.createElement('canvas');
        canvas.width  = Math.max(1, Math.round(width * s));
        canvas.height = Math.max(1, Math.round(height * s));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#0a0c10';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);

        canvas.toBlob(async (b) => {
          if(!b){ reject(new Error('toBlob failed')); return; }
          const buf = await b.arrayBuffer();
          resolve({ bytes: new Uint8Array(buf), width: canvas.width, height: canvas.height });
        }, 'image/jpeg', quality);
      }catch(err){
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('SVG load failed'));
    };
    img.src = url;
  });
}

export function buildPdfBytes(jpegBytes, width, height){
  const enc = new TextEncoder();
  const chunks = [];
  let offset = 0;
  const offsets = [];

  function pushStr(s){
    const b = enc.encode(s);
    chunks.push(b);
    offset += b.length;
  }
  function pushBytes(b){
    chunks.push(b);
    offset += b.length;
  }

  pushStr('%PDF-1.4\n');

  offsets.push(offset);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  offsets.push(offset);
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  offsets.push(offset);
  pushStr(`3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Contents 4 0 R /Resources << /XObject << /Im0 5 0 R >> >> >>\nendobj\n`);

  const content = `q\n${width} 0 0 ${height} 0 0 cm\n/Im0 Do\nQ`;
  offsets.push(offset);
  pushStr(`4 0 obj\n<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`);

  offsets.push(offset);
  pushStr(`5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`);
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  const xrefStart = offset;
  let xref = 'xref\n0 6\n0000000000 65535 f \n';
  for(let i = 0; i < 5; i++){
    xref += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  }
  pushStr(xref);
  pushStr(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);

  const total = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for(const c of chunks){ out.set(c, pos); pos += c.length; }
  return out;
}

export function buildGraphmlString(nodes, edges, EMAP){
  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
  xml += '<graphml xmlns="http://graphml.graphdrawing.org/xmlns" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://graphml.graphdrawing.org/xmlns http://graphml.graphdrawing.org/xmlns/1.0/graphml.xsd">\n';
  xml += '  <key id="d_type"  for="node" attr.name="type"  attr.type="string"/>\n';
  xml += '  <key id="d_data"  for="node" attr.name="data"  attr.type="string"/>\n';
  xml += '  <key id="d_name"  for="node" attr.name="name"  attr.type="string"/>\n';
  xml += '  <key id="d_x"     for="node" attr.name="x"     attr.type="double"/>\n';
  xml += '  <key id="d_y"     for="node" attr.name="y"     attr.type="double"/>\n';
  xml += '  <key id="d_state" for="edge" attr.name="state" attr.type="string"/>\n';
  xml += '  <key id="d_label" for="edge" attr.name="label" attr.type="string"/>\n';
  xml += '  <graph id="G" edgedefault="directed">\n';
  for(const n of nodes){
    const ent = EMAP[n.type] || {};
    xml += `    <node id="${escXml(n.id)}">\n`;
    xml += `      <data key="d_type">${escXml(n.type)}</data>\n`;
    xml += `      <data key="d_name">${escXml(ent.name || n.type)}</data>\n`;
    xml += `      <data key="d_data">${escXml(n.data || '')}</data>\n`;
    xml += `      <data key="d_x">${Number(n.x).toFixed(2)}</data>\n`;
    xml += `      <data key="d_y">${Number(n.y).toFixed(2)}</data>\n`;
    xml += `    </node>\n`;
  }
  for(const e of edges){
    xml += `    <edge id="${escXml(e.id)}" source="${escXml(e.from)}" target="${escXml(e.to)}">\n`;
    xml += `      <data key="d_state">${escXml(e.state || 'default')}</data>\n`;
    xml += `      <data key="d_label">${escXml(e.label || '')}</data>\n`;
    xml += `    </edge>\n`;
  }
  xml += '  </graph>\n';
  xml += '</graphml>\n';
  return xml;
}