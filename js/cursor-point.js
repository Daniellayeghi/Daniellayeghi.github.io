(() => {
  const dot = document.createElement('span');
  dot.className = 'cursor-point';
  dot.setAttribute('aria-hidden', 'true');
  document.body.append(dot);

  const ink = document.createElement('canvas').getContext('2d');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  let pos = { x: 7, y: 7 }, target = pos, route = [];
  let step, cols, rows, width, height, wall, parent, queue;
  let dirty = true, steer = true, frame = 0, last = 0, planned = -Infinity;
  const cell = p => (1 + Math.floor(p.y / step)) * cols + 1 + Math.floor(p.x / step);
  const center = i => ({ x: (i % cols - 0.5) * step, y: (Math.floor(i / cols) - 0.5) * step });
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  function mapPage() {
    width = document.documentElement.clientWidth;
    height = document.documentElement.clientHeight;
    step = Math.max(4, Math.ceil(Math.sqrt(width * height / 95000)));
    cols = Math.ceil(width / step) + 2;
    rows = Math.ceil(height / step) + 2;
    wall = new Uint8Array(cols * rows);
    parent = new Int32Array(wall.length);
    queue = new Int32Array(wall.length);
    // A solid border keeps neighbour lookups and the whole dot inside the viewport.
    for (let i = 0; i < wall.length; i++) {
      const p = center(i);
      if (p.x < 3 || p.y < 3 || p.x > width - 3 || p.y > height - 3) wall[i] = 1;
    }
    function block(r) {
      if (!r.width || !r.height || r.bottom < 0 || r.top > height) return;
      const x0 = clamp(1 + Math.floor((r.left - 3) / step), 1, cols - 1);
      const x1 = clamp(2 + Math.floor((r.right + 3) / step), x0, cols - 1);
      const y0 = Math.max(1, 1 + Math.floor((r.top - 3) / step));
      const y1 = Math.min(rows - 2, 1 + Math.floor((r.bottom + 3) / step));
      for (let y = y0; y <= y1; y++) wall.fill(1, y * cols + x0, y * cols + x1);
    }
    for (const el of document.querySelectorAll('img, video, iframe, button, summary, .skip-link:focus')) block(el.getBoundingClientRect());
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let node; (node = walker.nextNode());) {
      const el = node.parentElement;
      if (!node.textContent.trim() || el.closest('script, style, button, summary, details:not([open]), .skip-link')) continue;
      range.selectNodeContents(node);
      const bounds = range.getBoundingClientRect();
      if (!bounds.height || bounds.bottom < 0 || bounds.top > height) continue;
      // Keep whitespace open. Large display type gets individual letter bounds.
      const style = getComputedStyle(el);
      if (ink) ink.font = [style.fontStyle, style.fontWeight, style.fontSize, style.fontFamily].join(' ');
      const heading = el.closest('h1,h2,h3');
      const parts = heading ? /\S/gu : /\S+/gu;
      for (const m of node.textContent.matchAll(parts)) {
        range.setStart(node, m.index);
        range.setEnd(node, m.index + m[0].length);
        const rects = range.getClientRects();
        const metrics = heading ? null : ink?.measureText(m[0]);
        if (rects.length !== 1 || !Number.isFinite(metrics?.fontBoundingBoxAscent)) {
          for (const r of rects) block(r);
          continue;
        }
        const r = rects[0];
        const baseline = r.top + (r.height + metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2;
        const top = baseline - metrics.actualBoundingBoxAscent - 1;
        const bottom = baseline + metrics.actualBoundingBoxDescent + 1;
        block(new DOMRect(r.left, top, r.width, bottom - top));
      }
    }
    pos = { x: clamp(pos.x, 3, width - 3), y: clamp(pos.y, 3, height - 3) };
    if (wall[cell(pos)]) {
      let best = Infinity, nearest = null;
      for (let i = 0; i < wall.length; i++) {
        if (wall[i]) continue;
        const p = center(i), d = distance(pos, p);
        if (d < best) { best = d; nearest = p; }
      }
      if (nearest) pos = nearest;
    }
    dot.hidden = Boolean(wall[cell(pos)]);
    planned = -Infinity;
    dirty = false;
    steer = true;
  }

  // When a segment crosses a corner, both neighbouring cells must also be clear.
  function clear(a, b) {
    const n = Math.max(1, Math.ceil(distance(a, b) * 2 / step));
    let previous = cell(a);
    for (let k = 1; k <= n; k++) {
      const next = cell({ x: a.x + (b.x - a.x) * k / n, y: a.y + (b.y - a.y) * k / n });
      if (wall[next]) return false;
      const dx = next % cols - previous % cols;
      if (dx && Math.abs(next - previous) > 1 && (wall[previous + dx] || wall[next - dx])) return false;
      previous = next;
    }
    return true;
  }

  function plan() {
    const goal = { x: clamp(target.x, 3, width - 3), y: clamp(target.y, 3, height - 3) };
    if (clear(pos, goal)) return [goal];
    const start = cell(pos), end = cell(goal);
    if (wall[start]) return [];
    parent.fill(-1);
    parent[start] = start;
    queue[0] = start;
    let tail = 1, best = start, closest = Infinity;
    const neighbours = [-1, 1, -cols, cols];
    for (let head = 0; head < tail; head++) {
      const i = queue[head];
      if (i === end) { best = i; break; }
      const p = center(i), d = (p.x - goal.x) ** 2 + (p.y - goal.y) ** 2;
      if (d < closest) { closest = d; best = i; }
      for (const j of neighbours) {
        const next = i + j;
        if (wall[next] || parent[next] !== -1) continue;
        parent[next] = i;
        queue[tail++] = next;
      }
    }
    const path = [];
    if (best === end) path.push(goal);
    for (let i = best; i !== start; i = parent[i]) path.push(center(i));
    path.push(center(start));
    // The stack is in reverse travel order. Skip visible waypoints.
    return path;
  }

  function wake() {
    if (!frame && !motion.matches && !document.hidden) frame = requestAnimationFrame(move);
  }
  function move(now) {
    frame = 0;
    if (dirty) mapPage();
    if (dot.hidden) return;
    if (steer && now - planned >= 65) {
      route = plan();
      planned = now;
      steer = false;
    }
    const dt = Math.min((now - last) / 1000, 0.04);
    last = now;
    if (route.length) {
      while (route.length > 1 && clear(pos, route[route.length - 2])) route.pop();
      const next = route[route.length - 1], d = distance(pos, next);
      const speed = clamp(distance(pos, target) * 2.2, 95, 520);
      if (d <= speed * dt) pos = route.pop();
      else {
        const fraction = speed * dt / d;
        pos = { x: pos.x + (next.x - pos.x) * fraction, y: pos.y + (next.y - pos.y) * fraction };
      }
    }
    dot.style.transform = `translate3d(${pos.x}px,${pos.y}px,0)`;
    if (route.length || steer) wake();
  }
  function reflow() { dirty = true; wake(); }
  function aim(e) {
    if (motion.matches || (e.type === 'pointermove' && e.pointerType === 'touch')) return;
    target = { x: e.clientX, y: e.clientY };
    steer = true;
    wake();
  }
  window.addEventListener('pointermove', aim, { passive: true });
  window.addEventListener('pointerdown', aim, { passive: true });
  window.addEventListener('scroll', reflow, { passive: true });
  window.addEventListener('resize', reflow);
  document.addEventListener('toggle', reflow, true);
  document.addEventListener('focusin', reflow);
  document.addEventListener('focusout', reflow);
  new ResizeObserver(reflow).observe(document.body);
  document.fonts.ready.then(reflow);
  function resume() {
    cancelAnimationFrame(frame);
    frame = 0;
    reflow();
  }
  document.addEventListener('visibilitychange', resume);
  motion.addEventListener('change', resume);
  wake();
})();
