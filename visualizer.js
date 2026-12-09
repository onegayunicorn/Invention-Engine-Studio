export function setupVisualizer({ canvas, stage, image, fpsValue, t, setNotice, hasImage }) {
  const ctx = canvas.getContext('2d');
  const angleValue = document.querySelector('#angleValue');
  const themes = ['green', 'blue', 'uv'];
  const state = { mode: 'orbit', theme: 0, zoom: 1, rotation: 0, drag: null, pointers: new Map(), pinchDistance: 0 };
  let width = 0;
  let height = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let fpsClock = 0;
  let frameCount = 0;
  const particles = Array.from({ length: 115 }, () => ({ a: Math.random() * Math.PI * 2, b: Math.random() * Math.PI * 2, r: .2 + Math.random() * .78, s: .001 + Math.random() * .003, size: .6 + Math.random() * 2, hue: Math.random() }));

  function resizeCanvas() {
    const rect = stage.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawFrame(now) {
    if (!width || !height) resizeCanvas();
    ctx.clearRect(0, 0, width, height);
    const root = getComputedStyle(document.body);
    const primary = root.getPropertyValue('--primary').trim();
    const accent = root.getPropertyValue('--accent').trim();
    const centerX = width / 2;
    const centerY = height / 2;
    const radius = Math.min(width, height) * .28 * state.zoom;
    if (state.mode === 'focus' && image.complete && image.naturalWidth > 0) {
      const imageRadius = radius * .72;
      const sourceSide = Math.min(image.naturalWidth, image.naturalHeight);
      const sourceX = (image.naturalWidth - sourceSide) / 2;
      const sourceY = (image.naturalHeight - sourceSide) / 2;
      ctx.save();
      ctx.beginPath(); ctx.arc(centerX, centerY, imageRadius, 0, Math.PI * 2); ctx.clip();
      ctx.drawImage(image, sourceX, sourceY, sourceSide, sourceSide, centerX - imageRadius, centerY - imageRadius, imageRadius * 2, imageRadius * 2);
      ctx.restore();
      ctx.beginPath(); ctx.arc(centerX, centerY, imageRadius, 0, Math.PI * 2);
      ctx.lineWidth = 2; ctx.strokeStyle = primary; ctx.stroke();
    }
    const modeBoost = state.mode === 'field' ? 1.25 : state.mode === 'focus' ? .72 : 1;
    if (state.mode !== 'focus') {
      ctx.lineWidth = 1;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.a += p.s * (state.mode === 'blueprint' ? .3 : 1);
        const theta = p.a + state.rotation;
        const phi = p.b + Math.sin(now / 1800 + i) * .25;
        const perspective = Math.cos(phi);
        const x = centerX + Math.cos(theta) * p.r * radius * modeBoost;
        const y = centerY + Math.sin(theta) * p.r * radius * perspective;
        const depth = .35 + (Math.sin(phi) + 1) * .32;
        const size = p.size * depth;
        if (i % 5 === 0) {
          const next = particles[(i + 7) % particles.length];
          const nx = centerX + Math.cos(next.a + state.rotation) * next.r * radius * modeBoost;
          const ny = centerY + Math.sin(next.a + state.rotation) * next.r * radius * Math.cos(next.b);
          ctx.globalAlpha = .12 + .12 * depth;
          ctx.strokeStyle = accent;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(nx, ny); ctx.stroke();
        }
        ctx.globalAlpha = .4 + depth * .45;
        ctx.fillStyle = p.hue > .5 ? primary : accent;
        ctx.beginPath(); ctx.arc(x, y, size, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = .12;
      const glow = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, radius * .68);
      glow.addColorStop(0, primary); glow.addColorStop(1, 'transparent');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(centerX, centerY, radius * .68, 0, Math.PI * 2); ctx.fill();
    }
    if (state.mode === 'blueprint') {
      ctx.globalAlpha = .18; ctx.strokeStyle = primary; ctx.lineWidth = 1;
      for (let x = centerX % 28; x < width; x += 28) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke(); }
      for (let y = centerY % 28; y < height; y += 28) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke(); }
    }
    ctx.globalAlpha = 1;
    angleValue.textContent = `${((state.rotation * 180 / Math.PI % 360 + 360) % 360).toFixed(0)}°`;
    const stamp = typeof now === 'number' ? now : performance.now();
    if (!fpsClock) fpsClock = stamp;
    frameCount += 1;
    if (stamp - fpsClock >= 500) {
      const measured = Math.round((frameCount * 1000) / (stamp - fpsClock));
      fpsValue.textContent = String(Math.min(240, Math.max(1, measured)));
      fpsClock = stamp;
      frameCount = 0;
    }
    requestAnimationFrame(drawFrame);
  }

  document.querySelectorAll('.mode-chip').forEach(button => button.addEventListener('click', () => {
    document.querySelectorAll('.mode-chip').forEach(chip => chip.classList.toggle('selected', chip === button));
    state.mode = button.dataset.mode;
    if (hasImage()) image.hidden = state.mode === 'focus';
  }));
  document.querySelector('#themeButton').addEventListener('click', () => {
    state.theme = (state.theme + 1) % themes.length;
    document.body.dataset.theme = themes[state.theme];
  });
  document.querySelector('#fullscreenButton').addEventListener('click', async () => {
    try {
      if (!document.fullscreenElement) await stage.requestFullscreen?.();
      else await document.exitFullscreen?.();
    } catch (error) {
      setNotice(t('stage.fullscreenError'), true);
    }
  });
  canvas.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    state.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (state.pointers.size > 1) {
      const points = [...state.pointers.values()];
      state.pinchDistance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      state.drag = null;
    } else {
      state.drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    }
  });
  canvas.addEventListener('pointermove', event => {
    const point = state.pointers.get(event.pointerId);
    if (!point) return;
    point.x = event.clientX;
    point.y = event.clientY;
    if (state.pointers.size > 1) {
      const points = [...state.pointers.values()];
      const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      if (state.pinchDistance > 0) state.zoom = Math.max(.65, Math.min(1.7, state.zoom * distance / state.pinchDistance));
      state.pinchDistance = distance;
      return;
    }
    if (!state.drag || state.drag.id !== event.pointerId) return;
    state.rotation += (event.clientX - state.drag.x) * .008;
    state.drag.x = event.clientX; state.drag.y = event.clientY;
  });
  const finishPointer = event => {
    state.pointers.delete(event.pointerId);
    if (state.pointers.size < 2) state.pinchDistance = 0;
    if (state.pointers.size === 1) {
      const [id, point] = [...state.pointers.entries()][0];
      state.drag = { id, x: point.x, y: point.y };
    } else {
      state.drag = null;
    }
  };
  canvas.addEventListener('pointerup', finishPointer);
  canvas.addEventListener('pointercancel', finishPointer);
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    state.zoom = Math.max(.65, Math.min(1.7, state.zoom * (event.deltaY < 0 ? 1.08 : .93)));
  }, { passive: false });
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();
  requestAnimationFrame(drawFrame);
  return { getMode: () => state.mode };
}
