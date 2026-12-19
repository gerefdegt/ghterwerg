// ============ LAYOUT ALGORITHMS ============
// Чистые функции: вход — nodes/edges, выход — Map<id, {x,y}>
// Никаких обращений к DOM или глобальному состоянию.

/**
 * Force-directed (Fruchterman-Reingold).
 * Итеративная симуляция: узлы отталкиваются, рёбра притягивают.
 */
export function layoutForceDirected(nodes, edges, opts = {}){
  const iterations  = opts.iterations  || 400;
  const width       = opts.width       || 1200;
  const height      = opts.height      || 900;
  const charge      = opts.charge      || 1.2;   // сила отталкивания
  const linkDist    = opts.linkDist    || 140;   // идеальная длина ребра
  const linkStrength= opts.linkStrength|| 0.06;  // сила притяжения
  const gravity     = opts.gravity     || 0.015; // притяжение к центру
  const damping     = opts.damping     || 0.85;  // затухание скорости

  const n = nodes.length;
  if(n === 0) return new Map();
  if(n === 1){
    const m = new Map();
    m.set(nodes[0].id, { x: 0, y: 0 });
    return m;
  }

  // Инициализация: узлы вокруг центра с небольшим разбросом
  const positions = new Map();
  const velocities = new Map();
  // Используем угловое распределение для старта, чтобы не было коллизий
  nodes.forEach((node, i) => {
    const angle = (i / n) * Math.PI * 2;
    const radius = Math.min(width, height) * 0.35;
    positions.set(node.id, {
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius
    });
    velocities.set(node.id, { x: 0, y: 0 });
  });

  // Приведение рёбер к парам (from, to)
  const edgePairs = edges.map(e => [e.from, e.to]);

  // Оптимальное расстояние между узлами (k)
  const k = Math.sqrt((width * height) / n) * 0.6;

  // Адаптивные итерации для больших графов
  const iters = Math.min(iterations, Math.max(120, 2500 - n * 2));

  for(let iter = 0; iter < iters; iter++){
    const temp = k * (1 - iter / iters) * 0.9; // охлаждение

    // === ОТТАЛКИВАНИЕ (все пары) ===
    for(let i = 0; i < n; i++){
      for(let j = i + 1; j < n; j++){
        const a = positions.get(nodes[i].id);
        const b = positions.get(nodes[j].id);
        let dx = a.x - b.x;
        let dy = a.y - b.y;
        let dist = Math.hypot(dx, dy);
        if(dist < 0.01){ dx = (Math.random() - 0.5) * 0.1; dy = (Math.random() - 0.5) * 0.1; dist = 0.1; }
        const force = (k * k) / dist * charge;
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        const va = velocities.get(nodes[i].id);
        const vb = velocities.get(nodes[j].id);
        va.x += fx; va.y += fy;
        vb.x -= fx; vb.y -= fy;
      }
    }

    // === ПРИТЯЖЕНИЕ ПО СВЯЗЯМ ===
    for(const [from, to] of edgePairs){
      const a = positions.get(from);
      const b = positions.get(to);
      if(!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.01;
      const force = (dist - linkDist) * linkStrength;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      const va = velocities.get(from);
      const vb = velocities.get(to);
      if(va){ va.x += fx; va.y += fy; }
      if(vb){ vb.x -= fx; vb.y -= fy; }
    }

    // === ГРАВИТАЦИЯ К ЦЕНТРУ ===
    for(const node of nodes){
      const p = positions.get(node.id);
      const v = velocities.get(node.id);
      v.x -= p.x * gravity;
      v.y -= p.y * gravity;
    }

    // === ПРИМЕНЕНИЕ С ОГРАНИЧЕНИЕМ ПО TEMPERATURE ===
    for(const node of nodes){
      const p = positions.get(node.id);
      const v = velocities.get(node.id);
      v.x *= damping;
      v.y *= damping;
      const vmag = Math.hypot(v.x, v.y);
      const maxStep = temp;
      if(vmag > maxStep){
        v.x = (v.x / vmag) * maxStep;
        v.y = (v.y / vmag) * maxStep;
      }
      p.x += v.x;
      p.y += v.y;
    }
  }

  return positions;
}

/**
 * Иерархический (BFS-уровни от корня).
 * Верхний уровень сверху, нижние ниже.
 */
export function layoutHierarchical(nodes, edges, opts = {}){
  const rootId      = opts.rootId    || null;
  const levelGapY   = opts.levelGapY || 130;
  const nodeGapX    = opts.nodeGapX  || 180;
  const direction   = opts.direction || 'vertical'; // 'vertical' | 'horizontal'

  const n = nodes.length;
  if(n === 0) return new Map();
  const positions = new Map();

  // Строим граф смежности (неориентированный)
  const adj = new Map();
  nodes.forEach(node => adj.set(node.id, []));
  edges.forEach(e => {
    if(adj.has(e.from)) adj.get(e.from).push(e.to);
    if(adj.has(e.to))   adj.get(e.to).push(e.from);
  });

  // BFS от корня. Если корня нет — берём узел с максимальным количеством связей
  let root = rootId;
  if(!root || !adj.has(root)){
    let maxDeg = -1;
    nodes.forEach(node => {
      const deg = adj.get(node.id).length;
      if(deg > maxDeg){ maxDeg = deg; root = node.id; }
    });
    // Если граф пустой по связям — берём первый узел
    if(!root) root = nodes[0].id;
  }

  // BFS: уровни
  const level = new Map();
  const visited = new Set();
  const queue = [[root, 0]];
  visited.add(root);
  while(queue.length){
    const [id, lvl] = queue.shift();
    level.set(id, lvl);
    for(const next of adj.get(id) || []){
      if(!visited.has(next)){
        visited.add(next);
        queue.push([next, lvl + 1]);
      }
    }
  }

  // Отдельные компоненты — прибавляем после основного дерева
  let extraLevel = 0;
  nodes.forEach(node => {
    if(!visited.has(node.id)){
      visited.add(node.id);
      // Размещаем компонент справа на том же уровне
      level.set(node.id, 0);
    }
    const l = level.get(node.id);
    if(l > extraLevel) extraLevel = l;
  });

  // Группируем по уровням
  const byLevel = new Map();
  level.forEach((lvl, id) => {
    if(!byLevel.has(lvl)) byLevel.set(lvl, []);
    byLevel.get(lvl).push(id);
  });

  // Находим максимальную ширину уровня
  let maxWidth = 0;
  byLevel.forEach(arr => { if(arr.length > maxWidth) maxWidth = arr.length; });

  // Раскладываем
  byLevel.forEach((ids, lvl) => {
    const count = ids.length;
    const totalWidth = (count - 1) * nodeGapX;
    const startX = -totalWidth / 2;
    ids.forEach((id, i) => {
      const x = startX + i * nodeGapX;
      const y = lvl * levelGapY;
      if(direction === 'vertical'){
        positions.set(id, { x, y });
      } else {
        positions.set(id, { x: y, y: x });
      }
    });
  });

  // Центрируем весь граф по (0,0)
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  positions.forEach(p => {
    if(p.x < minX) minX = p.x;
    if(p.x > maxX) maxX = p.x;
    if(p.y < minY) minY = p.y;
    if(p.y > maxY) maxY = p.y;
  });
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  positions.forEach(p => { p.x -= cx; p.y -= cy; });

  return positions;
}

/**
 * Радиальный — уровни по кольцам вокруг центра.
 * Корень в центре, следующий уровень на 1-м кольце, следующий — на 2-м и т.д.
 */
export function layoutRadial(nodes, edges, opts = {}){
  const rootId    = opts.rootId    || null;
  const ringGap   = opts.ringGap   || 180;
  const minRadius = opts.minRadius || 80;

  const n = nodes.length;
  if(n === 0) return new Map();
  if(n === 1){
    return new Map([[nodes[0].id, { x: 0, y: 0 }]]);
  }
  const positions = new Map();

  // Смежность
  const adj = new Map();
  nodes.forEach(node => adj.set(node.id, []));
  edges.forEach(e => {
    if(adj.has(e.from)) adj.get(e.from).push(e.to);
    if(adj.has(e.to))   adj.get(e.to).push(e.from);
  });

  // BFS от корня
  let root = rootId;
  if(!root || !adj.has(root)){
    let maxDeg = -1;
    nodes.forEach(node => {
      const deg = adj.get(node.id).length;
      if(deg > maxDeg){ maxDeg = deg; root = node.id; }
    });
    if(!root) root = nodes[0].id;
  }

  const level = new Map();
  const visited = new Set();
  const queue = [[root, 0]];
  visited.add(root);
  while(queue.length){
    const [id, lvl] = queue.shift();
    level.set(id, lvl);
    for(const next of adj.get(id) || []){
      if(!visited.has(next)){
        visited.add(next);
        queue.push([next, lvl + 1]);
      }
    }
  }

  // Несвязанные — на внешнее кольцо
  let maxLevel = 0;
  level.forEach(l => { if(l > maxLevel) maxLevel = l; });
  nodes.forEach(node => {
    if(!visited.has(node.id)){
      level.set(node.id, maxLevel + 1);
      visited.add(node.id);
    }
  });

  // Группировка по уровням
  const byLevel = new Map();
  level.forEach((lvl, id) => {
    if(!byLevel.has(lvl)) byLevel.set(lvl, []);
    byLevel.get(lvl).push(id);
  });

  // Раскладываем по кольцам
  byLevel.forEach((ids, lvl) => {
    if(lvl === 0){
      positions.set(ids[0], { x: 0, y: 0 });
      return;
    }
    const radius = minRadius + lvl * ringGap;
    const count = ids.length;
    ids.forEach((id, i) => {
      const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
      positions.set(id, {
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius
      });
    });
  });

  return positions;
}

/**
 * Сетка — узлы ровно по сетке N×M.
 */
export function layoutGrid(nodes, opts = {}){
  const cellX = opts.cellX || 160;
  const cellY = opts.cellY || 140;
  const cols  = opts.cols  || Math.ceil(Math.sqrt(nodes.length));
  const positions = new Map();
  const totalW = (cols - 1) * cellX;
  const rows = Math.ceil(nodes.length / cols);
  const totalH = (rows - 1) * cellY;
  nodes.forEach((node, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    positions.set(node.id, {
      x: col * cellX - totalW / 2,
      y: row * cellY - totalH / 2
    });
  });
  return positions;
}

export function layoutForceCompact(nodes, edges, opts = {}){
  const positions = layoutForceDirected(nodes, edges, {
    iterations: opts.iterations || 280,
    width: opts.width || 1200,
    height: opts.height || 900,
    charge: opts.charge || 1.4,
    linkDist: opts.linkDist || 130,
    linkStrength: opts.linkStrength || 0.08,
    gravity: opts.gravity || 0.03,
    damping: opts.damping || 0.88,
  });
  const xs = [...positions.values()].map((p) => p.x);
  const ys = [...positions.values()].map((p) => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const spanX = Math.max(maxX - minX, 1);
  const spanY = Math.max(maxY - minY, 1);
  const maxSpan = Math.max(spanX, spanY, 1);
  const scale = Math.min(1, (opts.fitScale ?? 0.8) * (700 / maxSpan));
  for (const point of positions.values()) {
    point.x *= scale;
    point.y *= scale;
  }
  return positions;
}

export function layoutCircular(nodes, opts = {}){
  const positions = new Map();
  const count = nodes.length;
  if (count === 0) return positions;
  if (count === 1) {
    positions.set(nodes[0].id, { x: 0, y: 0 });
    return positions;
  }
  const radius = opts.radius || Math.max(140, 36 + count * 24);
  const centerX = opts.centerX || 0;
  const centerY = opts.centerY || 0;
  nodes.forEach((node, index) => {
    const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
    positions.set(node.id, {
      x: centerX + Math.cos(angle) * radius,
      y: centerY + Math.sin(angle) * radius,
    });
  });
  return positions;
}

export function layoutCluster(nodes, edges, opts = {}){
  const positions = new Map();
  if (!nodes.length) return positions;
  const groups = new Map();
  nodes.forEach((node) => {
    const key = node.type || "unknown";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(node);
  });
  const keys = [...groups.keys()];
  const shell = Math.max(120, 90 + keys.length * 60);
  keys.forEach((key, groupIndex) => {
    const items = groups.get(key);
    const angle = (groupIndex / keys.length) * Math.PI * 2;
    const cx = Math.cos(angle) * shell;
    const cy = Math.sin(angle) * shell;
    items.forEach((node, offsetIndex) => {
      const ring = Math.ceil(Math.sqrt(items.length));
      const ringStep = 72;
      const row = Math.floor(offsetIndex / ring);
      const col = offsetIndex % ring;
      const localX = (col - (ring - 1) / 2) * ringStep;
      const localY = (row - (ring - 1) / 2) * ringStep;
      positions.set(node.id, {
        x: cx + localX,
        y: cy + localY,
      });
    });
  });
  return positions;
}

export function layoutForceAtlas2(nodes, edges, opts = {}) {
  return layoutForceCompact(nodes, edges, { ...opts, gravity: opts.gravity || 0.04, charge: opts.charge || 1.2 });
}

/**
 * Плавная анимация узлов из текущих позиций в целевые.
 * Возвращает Promise, который резолвится по завершении.
 */
export function animateLayout(targetPositions, nodeEls, nodes, edges, duration = 600){
  return new Promise(resolve => {
    const startPositions = new Map();
    nodes.forEach(n => startPositions.set(n.id, { x: n.x, y: n.y }));
    const startTime = performance.now();

    function step(now){
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3); // easeOutCubic

      nodes.forEach(n => {
        const from = startPositions.get(n.id);
        const to   = targetPositions.get(n.id);
        if(!from || !to) return;
        n.x = from.x + (to.x - from.x) * eased;
        n.y = from.y + (to.y - from.y) * eased;
        const el = nodeEls.get(n.id);
        if(el){
          el.style.left = n.x + 'px';
          el.style.top  = n.y + 'px';
        }
      });

      // Обновляем рёбра (только те, что затрагивают перемещённые узлы)
      // Простая реализация: пересчитать все рёбра — не так критично при <1000
      edges.forEach(e => {
        const fromEl = nodeEls.get(e.from);
        const toEl   = nodeEls.get(e.to);
        if(!fromEl || !toEl) return;
        // Здесь не вызываем updateEdgesForNode — это делает app.js через callback
      });

      if(t < 1){
        requestAnimationFrame(step);
      } else {
        resolve();
      }
    }
    requestAnimationFrame(step);
  });
}