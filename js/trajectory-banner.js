(() => {
  const banner = document.createElement('div');
  banner.className = 'trajectory-banner';
  banner.innerHTML = '<canvas aria-hidden="true"></canvas><button type="button"></button>';
  const canvas = banner.querySelector('canvas');
  const button = banner.querySelector('button');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const steps = 160;
  const grid = Array.from({ length: steps + 1 }, (_, i) => i / steps);
  let seed = 2607;
  function uniform() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return (seed + 0.5) / 4294967296;
  }
  // Condition a Gaussian random walk on returning to zero at the far edge.
  function bridge() {
    const walk = [0];
    const diffusion = 0.53 / Math.sqrt(steps);
    for (let j = 1; j <= steps; j++) {
      const noise = Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
      walk.push(walk[j - 1] + diffusion * noise);
    }
    return walk.map((y, j) => y - grid[j] * walk[steps]);
  }
  const paths = Array.from({ length: 36 }, () => ({
    a: bridge(), b: bridge(), rate: 0.24 + 0.27 * uniform(), y: [], weight: 0
  }));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduced.matches, visible = true, frame = 0, last = 0, t = 0;
  // A close-up of the bridge interiors; coordinates refer to the full simulation.
  const first = 22, lastStep = steps - first, verticalZoom = 1.25;
  let width, height, columns, pointer, wellX = 0.53, wellY = 0.69;
  const row = y => Math.round(height * (0.5 + (y - 0.5) * verticalZoom));

  function draw(dt) {
    t += dt;
    if (pointer?.until < performance.now()) pointer = null;
    const follow = 1 - Math.exp(-6 * dt);
    wellX += ((pointer?.x ?? 0.53 + 0.16 * Math.sin(t * 0.29)) - wellX) * follow;
    wellY += ((pointer?.y ?? 0.5 + 0.28 * Math.sin(t * 0.54 + 1)) - wellY) * follow;
    const focus = grid.map(s => Math.exp(-0.5 * ((s - wellX) / 0.085) ** 2));
    const mean = new Float64Array(grid.length);
    let total = 0, peak = 0;
    for (const path of paths) {
      const a = Math.cos(t * path.rate), b = Math.sin(t * path.rate);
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
    const ink = dark ? '#d9ddcc' : '#252721';
    const copper = dark ? '#ff9754' : '#a43c13';
    ctx.clearRect(0, 0, width, height);

    // Draw sample-and-hold steps, increment marks or individual sample pixels.
    function stamp(values, divisor, style, offset = 0) {
      ctx.beginPath();
      let y = row(values[first] / divisor);
      for (let j = first; j < lastStep; j++) {
        const x = columns[j], nextX = columns[j + 1], nextY = row(values[j + 1] / divisor);
        if (style === 'dots') {
          if ((j + offset) % 3) ctx.rect(x, y, 1, 1);
        } else {
          if (style === 'steps') ctx.rect(x, y, nextX - x, 1);
          ctx.rect(nextX - 1, Math.min(y, nextY), 1, Math.abs(nextY - y) + 1);
        }
        y = nextY;
      }
      ctx.fill();
    }
    ctx.fillStyle = ink;
    const marks = ['steps', 'dots', 'increments', 'dots'];
    paths.forEach((path, i) => {
      ctx.globalAlpha = (i % 12 === 0 ? 0.56 : 0.13) + 0.34 * path.weight / peak;
      stamp(path.y, 1, marks[i % marks.length], i);
    });
    ctx.fillStyle = copper;
    ctx.globalAlpha = 1;
    stamp(mean, total, 'steps');
    if (pointer) {
      const x = Math.round((steps * wellX - first) * width / (lastStep - first)), y = row(wellY);
      ctx.fillRect(x - 2, y, 5, 1);
      ctx.fillRect(x, y - 2, 1, 5);
    }
  }

  // Cap the frame rate and suspend the clock whenever the banner is out of view.
  function tick(now) {
    if (now - last >= 64) {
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
    // One backing pixel occupies roughly two CSS pixels, including on Retina screens.
    width = canvas.width = Math.max(1, Math.round(banner.clientWidth / 2));
    height = canvas.height = Math.max(1, Math.round(banner.clientHeight / 2));
    columns = grid.map((_, j) => Math.round((j - first) * width / (lastStep - first)));
    draw(0);
  }
  function aim(event) {
    const box = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
    pointer = {
      x: (first + x * (lastStep - first)) / steps,
      y: 0.5 + ((event.clientY - box.top) / box.height - 0.5) / verticalZoom
    };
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
