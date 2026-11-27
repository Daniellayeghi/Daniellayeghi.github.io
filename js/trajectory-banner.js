(() => {
  const banner = document.createElement('div');
  banner.className = 'trajectory-banner';
  banner.innerHTML = '<canvas aria-hidden="true"></canvas><button type="button"></button>';
  const canvas = banner.querySelector('canvas');
  const button = banner.querySelector('button');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const steps = 64;
  const grid = Array.from({ length: steps + 1 }, (_, i) => i / steps);
  let seed = 2607;
  function uniform() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return (seed + 0.5) / 4294967296;
  }
  // Six sine modes of a Brownian bridge. Both endpoints stay pinned.
  function bridge() {
    const modes = Array.from({ length: 6 }, (_, k) =>
      Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform()) / (k + 1));
    return grid.map(s => 0.22 * modes.reduce((y, a, k) => y + a * Math.sin((k + 1) * Math.PI * s), 0));
  }
  const paths = Array.from({ length: 36 }, () => ({ a: bridge(), b: bridge(), y: [], weight: 0 }));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduced.matches, visible = true, frame = 0, last = 0, t = 0;
  let width, height, inset, span, pointer, wellX = 0.53, wellY = 0.69;

  function draw(dt) {
    t += dt;
    if (pointer?.until < performance.now()) pointer = null;
    const follow = 1 - Math.exp(-6 * dt);
    wellX += ((pointer?.x ?? 0.53 + 0.16 * Math.sin(t * 0.29)) - wellX) * follow;
    wellY += ((pointer?.y ?? 0.5 + 0.28 * Math.sin(t * 0.54 + 1)) - wellY) * follow;
    const focus = grid.map(s => Math.exp(-0.5 * ((s - wellX) / 0.085) ** 2));
    const mean = new Float64Array(grid.length);
    const a = Math.cos(t * 0.22), b = Math.sin(t * 0.22);
    let total = 0, peak = 0;
    for (const path of paths) {
      let cost = 0;
      for (let j = 0; j <= steps; j++) {
        const y = path.y[j] = 0.5 + a * path.a[j] + b * path.b[j];
        cost += focus[j] * (1 - Math.exp(-0.5 * ((y - wellY) / 0.13) ** 2));
      }
      // Feynman–Kac weights for the running cost integrated along each path.
      path.weight = Math.exp(-35 * cost / steps);
      total += path.weight;
      peak = Math.max(peak, path.weight);
      for (let j = 0; j <= steps; j++) mean[j] += path.weight * path.y[j];
    }
    const dark = document.documentElement.dataset.theme === 'dark';
    const ink = dark ? '#84b7c4' : '#457484';
    const copper = dark ? '#f2ad71' : '#a05229';
    ctx.clearRect(0, 0, width, height);
    function trace(values, divisor = 1) {
      ctx.beginPath();
      for (let j = 0; j <= steps; j++) ctx.lineTo(inset + span * grid[j], height * values[j] / divisor);
      ctx.stroke();
    }
    ctx.strokeStyle = ink;
    ctx.lineWidth = 0.9;
    for (const path of paths) {
      ctx.globalAlpha = 0.14 + 0.40 * path.weight / peak;
      trace(path.y);
    }
    const x = inset + span * wellX, y = height * wellY;
    ctx.strokeStyle = copper;
    for (const radius of [1, 2]) {
      ctx.globalAlpha = 0.26 / radius;
      ctx.beginPath();
      ctx.ellipse(x, y, radius * span * 0.085, radius * height * 0.13, 0, 0, 2 * Math.PI);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    ctx.moveTo(x - 3, y); ctx.lineTo(x + 3, y);
    ctx.moveTo(x, y - 3); ctx.lineTo(x, y + 3);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1.8;
    trace(mean, total);
    const phase = (0.15 + t / 7) % 1;
    const j = Math.floor(phase * steps);
    const beadY = mean[j] + (mean[j + 1] - mean[j]) * (phase * steps - j);
    ctx.fillStyle = copper;
    for (const [cx, cy, r] of [[inset, height / 2, 2.3], [inset + span, height / 2, 2.3], [inset + span * phase, height * beadY / total, 3]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, 2 * Math.PI);
      ctx.fill();
    }
  }

  // Cap the frame rate and suspend the clock whenever the banner is out of view.
  function tick(now) {
    if (now - last >= 32) {
      draw(last ? Math.min((now - last) / 1000, 0.1) : 0);
      last = now;
    }
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    last = 0;
    if (visible && !paused && !document.hidden) frame = requestAnimationFrame(tick);
    button.textContent = paused ? '▷' : 'Ⅱ';
    button.setAttribute('aria-label', (paused ? 'Play' : 'Pause') + ' trajectory animation');
  }
  function resize() {
    width = banner.clientWidth;
    height = banner.clientHeight;
    inset = Math.min(24, width * 0.025);
    span = width - 2 * inset;
    const scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    draw(0);
  }
  function aim(event) {
    const box = canvas.getBoundingClientRect();
    pointer = { x: Math.max(0, Math.min(1, (event.clientX - box.left - inset) / span)), y: (event.clientY - box.top) / height };
  }
  canvas.onpointerdown = canvas.onpointermove = aim;
  canvas.onpointerup = event => { if (pointer && event.pointerType === 'touch') pointer.until = performance.now() + 1500; };
  canvas.onpointerleave = event => { if (event.pointerType !== 'touch') pointer = null; };
  canvas.onpointercancel = () => { pointer = null; };
  button.onclick = () => { paused = !paused; sync(); };
  reduced.onchange = () => { paused = reduced.matches; sync(); };
  document.querySelector('.skip-link').after(banner);
  document.body.classList.add('with-trajectories');
  resize();
  new ResizeObserver(resize).observe(banner);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(banner);
  new MutationObserver(() => draw(0)).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  document.addEventListener('visibilitychange', sync);
  sync();
})();
