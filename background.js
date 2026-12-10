const canvas = document.getElementById('ambientCanvas');
const ctx = canvas?.getContext('2d', { alpha: true });
const root = document.documentElement;
const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
const state = { intensity: 72, mode: 'prism', playing: true, layers: 4, visibleLayers: 4, page: 'home', busy: false, pulse: 0 };
let width = 0;
let height = 0;
let dpr = 1;
let frame = 0;
let lastFrame = 0;
let elapsed = 0;
let observer;
const diamonds = Array.from({ length: 34 }, (_, index) => ({
  seed: index * 1.618,
  x: ((index * 0.61803398875) % 1),
  y: ((index * 0.38196601125) % 1),
  size: 5 + ((index * 17) % 22),
  speed: .0007 + (index % 6) * .00022,
  turn: (index % 2 ? 1 : -1) * (.00012 + (index % 4) * .00005),
  hue: index % 3 === 0 ? 'pink' : 'violet',
  alpha: .16 + (index % 5) * .035,
}));

function currentState() {
  const intensityInput = document.getElementById('intensityRange');
  const activeMode = document.querySelector('.mode-choice.is-active');
  const page = document.querySelector('.page-view.is-visible')?.dataset.view;
  const layerRows = Array.from(document.querySelectorAll('#layerList .layer-item'));
  state.intensity = Math.max(0, Math.min(100, Number(intensityInput?.value) || 0));
  state.mode = activeMode?.dataset.mode || state.mode;
  state.playing = Boolean(document.getElementById('playButton')?.classList.contains('is-selected'));
  state.layers = layerRows.length || state.layers;
  state.visibleLayers = layerRows.filter((row) => !row.classList.contains('is-hidden-layer')).length || (layerRows.length ? 0 : state.visibleLayers);
  state.page = page || state.page;
  state.pulse = Math.min(1, state.pulse + .22);
  if (state.layers) state.pulse = Math.min(1, state.pulse + Math.min(state.layers, 12) * .004);
  draw();
}
function colorSet() {
  const styles = getComputedStyle(root);
  const violet = styles.getPropertyValue('--violet').trim() || '#8b20ff';
  const pink = styles.getPropertyValue('--magenta').trim() || '#f02bcb';
  if (state.mode === 'nebula') return { main: pink, secondary: violet, accent: '#8b20ff' };
  if (state.mode === 'orbit') return { main: violet, secondary: pink, accent: '#8b20ff' };
  if (state.mode === 'lattice') return { main: violet, secondary: '#b52cff', accent: pink };
  return { main: violet, secondary: pink, accent: '#b52cff' };
}
function resize() {
  if (!canvas || !ctx) return;
  const nextDpr = Math.min(window.devicePixelRatio || 1, 1.5);
  width = Math.max(1, window.innerWidth);
  height = Math.max(1, window.innerHeight);
  dpr = nextDpr;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  draw();
}
function drawDiamond(item, time, colors, glow) {
  const drift = state.playing && !root.classList.contains('motion-off') && !reducedMotion?.matches ? time : 0;
  const x = (item.x * width + Math.sin(drift * item.speed * 1.8 + item.seed) * 18 + width) % width;
  const floatY = Math.cos(drift * item.speed * 2 + item.seed) * 16;
  const y = (item.y * height - drift * item.speed * 950 + height * 2) % (height + 80) - 40 + floatY;
  const size = item.size * (.72 + state.intensity / 210) * (state.busy ? 1.13 : 1);
  const angle = item.seed + drift * item.turn * 10;
  const color = item.hue === 'pink' ? colors.secondary : colors.main;
  const a = item.alpha * (.4 + state.visibleLayers / Math.max(1, state.layers) * .6) * (.55 + state.intensity / 180);
  const sin = Math.sin(angle), cos = Math.cos(angle);
  const points = [[0,-1.45],[.72,-.12],[0,1.35],[-.72,-.12]].map(([px, py]) => ({ x: x + (px * cos - py * sin) * size, y: y + (px * sin + py * cos) * size }));
  const gradient = ctx.createLinearGradient(points[0].x, points[0].y, points[2].x, points[2].y);
  gradient.addColorStop(0, `${color}${Math.round(a * 150).toString(16).padStart(2,'0')}`);
  gradient.addColorStop(.52, `${colors.accent}${Math.round(a * 94).toString(16).padStart(2,'0')}`);
  gradient.addColorStop(1, `${colors.secondary}${Math.round(a * 75).toString(16).padStart(2,'0')}`);
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  points.slice(1).forEach((point) => ctx.lineTo(point.x, point.y));
  ctx.closePath();
  ctx.fillStyle = gradient;
  ctx.strokeStyle = `${color}${Math.round(a * 255).toString(16).padStart(2,'0')}`;
  ctx.lineWidth = Math.max(.5, dpr * .7);
  ctx.shadowColor = color;
  ctx.shadowBlur = glow * (item.hue === 'pink' ? 9 : 6);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(points[0].x, points[0].y);
  ctx.lineTo(points[1].x, points[1].y);
  ctx.closePath();
  ctx.fillStyle = `${colors.secondary}${Math.round(a * 82).toString(16).padStart(2,'0')}`;
  ctx.fill();
}
function draw() {
  if (!ctx || !width || !height) return;
  const colors = colorSet();
  const time = elapsed;
  const glow = (0.3 + state.intensity / 115) * (state.busy ? 1.7 : 1) * (1 + state.pulse * .65);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const bloom = ctx.createRadialGradient(width * .5, height * .48, 0, width * .5, height * .48, Math.max(width, height) * .72);
  bloom.addColorStop(0, `${colors.main}${Math.round((.018 + state.intensity / 6000) * 255).toString(16).padStart(2,'0')}`);
  bloom.addColorStop(.55, `${colors.secondary}0a`);
  bloom.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = bloom;
  ctx.fillRect(0, 0, width, height);
  const activeX = state.page === 'home' ? .43 : state.page === 'creativity' ? .74 : .5;
  const activeY = state.page === 'home' ? .52 : .48;
  const focal = ctx.createRadialGradient(width * activeX, height * activeY, 0, width * activeX, height * activeY, Math.min(width, height) * (.3 + state.intensity / 600));
  focal.addColorStop(0, `${colors.secondary}${Math.round((state.busy ? .105 : .045 + state.intensity / 1800) * (1 + state.pulse * .8) * 255).toString(16).padStart(2,'0')}`);
  focal.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = focal;
  ctx.fillRect(0, 0, width, height);
  diamonds.forEach((item) => drawDiamond(item, time, colors, glow));
  if (state.busy) {
    const pulse = .5 + .5 * Math.sin(time * 3.2);
    ctx.strokeStyle = `${colors.secondary}${Math.round((.08 + pulse * .12) * 255).toString(16).padStart(2,'0')}`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(width * activeX, height * activeY, 30 + pulse * 24, 12 + pulse * 8, -.12, 0, Math.PI * 2);
    ctx.stroke();
  }
}
function animate(timestamp) {
  if (document.hidden) { frame = 0; return; }
  if (timestamp - lastFrame >= 33) {
    const delta = Math.min(50, timestamp - (lastFrame || timestamp));
    lastFrame = timestamp;
    if (state.playing && !root.classList.contains('motion-off') && !reducedMotion?.matches) elapsed += delta * .06;
    draw();
    state.pulse = Math.max(0, state.pulse - .012);
  }
  frame = requestAnimationFrame(animate);
}
function start() {
  if (frame || document.hidden) return;
  draw();
  frame = requestAnimationFrame(animate);
}
function stop() {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
}
function markBusy(value) {
  state.busy = Boolean(value);
  if (state.busy) start();
  draw();
}
function handleInteraction(event) {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;
  if (target.closest('[data-page], [data-go]')) requestAnimationFrame(currentState);
  if (target.closest('.mode-choice, #playButton, #resetButton, #dialButton, #shuffleButton, #intensityRange, #opacityRange, #layerPrev, #layerNext, #layerList, #addLayerButton, #moveLayerUp, #moveLayerDown, #deleteLayerButton, #generateButton, #generateIdeas, [data-layer-select], [data-layer-visible]')) {
    if (target.closest('#generateButton, #generateIdeas')) markBusy(true);
    requestAnimationFrame(currentState);
  }
}
function observeApp() {
  const loading = document.getElementById('loadingState');
  const ideaGenerate = document.getElementById('generateIdeas');
  const conceptResults = document.getElementById('conceptResults');
  const layerList = document.getElementById('layerList');
  const status = document.getElementById('statusMessage');
  const inventionStatus = document.getElementById('inventionStatus');
  if (observer) observer.disconnect();
  observer = new MutationObserver(() => {
    const imageBusy = loading && !loading.hidden;
    const ideasBusy = ideaGenerate?.disabled;
    markBusy(Boolean(imageBusy || ideasBusy));
    if (!imageBusy && !ideasBusy) requestAnimationFrame(currentState);
    if (status && !status.hidden && /success|ready|complete/i.test(status.textContent)) {
      state.pulse = 1;
      draw();
    }
    if (inventionStatus && !inventionStatus.hidden) {
      state.pulse = 1;
      draw();
    }
  });
  [loading, ideaGenerate, conceptResults, layerList, status, inventionStatus].filter(Boolean).forEach((node) => observer.observe(node, { attributes: true, childList: true, subtree: true, characterData: true }));
  document.addEventListener('click', handleInteraction, { passive: true });
  document.addEventListener('input', handleInteraction, { passive: true });
  document.addEventListener('change', handleInteraction, { passive: true });
  document.addEventListener('invention:apply-morph', () => { state.layers = 1; state.pulse = 1; requestAnimationFrame(currentState); });
  document.addEventListener('invention:morph-ready', () => { state.pulse = 1; requestAnimationFrame(currentState); });
  document.addEventListener('invention:morph-undone', () => { state.pulse = 1; requestAnimationFrame(currentState); });
  document.addEventListener('visibilitychange', () => document.hidden ? stop() : start());
  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('pageshow', start);
  window.addEventListener('pagehide', stop);
  reducedMotion?.addEventListener?.('change', draw);
  const rootObserver = new MutationObserver(draw);
  rootObserver.observe(root, { attributes: true, attributeFilter: ['class', 'data-accent'] });
  window.addEventListener('beforeunload', () => { observer?.disconnect(); rootObserver.disconnect(); stop(); }, { once: true });
}
if (canvas && ctx) {
  resize();
  observeApp();
  currentState();
  start();
}
