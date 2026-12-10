import { createMorphEngine } from './morph.js';
import './background.js';
import './invention.js';
import './emblem-forge.js';
import './publish.js';

const IMAGE_MODEL_ID = '3c50ac2a-0579-4252-9bb1-3b946135fb9a';
const PREFERENCES_KEY = 'inventionEngineStudioPreferences';
const DEFAULT_PROMPT = `Create an ultra-high-resolution 4K (3840×2160) product concept artwork titled “Invention Engine Suite – Imagine Beyond”: a futuristic single-page creative research dashboard viewed from a subtle 30-degree top-down angle. Use a deep matte black #070812 canvas with precise grid alignment, a thin header, polished obsidian left navigation rail, four performance metric tiles, and a large central Live Morph glass canvas showing a luminous low-poly crystal core suspended in a sparkling particle network. Add a compact morph dial, four visual-mode tiles, active-layer controls, prompt input, and restrained status details. Use a strict accent palette of electric violet #A92BFF, vibrant magenta #ED3BFF, and ice blue #68C8FF with crisp off-white typography. Give panels carbon-fiber matte and layered smoked-glass finishes, brushed titanium controls, subtle anisotropic reflections, tiny floating twin-cut diamonds along control edges, soft realistic dispersion, subtle chromatic aberration, faint shadows, and restrained inner glows. Include a responsive-looking 4-column metric grid, Live Morph title, practical compact labels, unknown markers only beside speculative data, immaculate 8-pixel spacing, generous negative space, and exact alignment. Illuminate with cool crisp highlights from above-right, soft pink fill from the left, and a thin violet rim light behind the interface. Premium corporate-meets-magical art direction, believable product UI, clean legible typography, sharp geometry, presentation-ready. The dashboard itself is the hero; no external frame, no extra decorative border, no illegible text, no clutter.`;
const t = (key, values) => window.miniappI18n?.t(key, values) ?? key;
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
const ui = {
  prompt: $('#prompt'), resolution: $('#resolution'), aspect: $('#aspect'), generate: $('#generateButton'), cost: $('#costValue'), size: $('#sizeLabel'), count: $('#charCount'),
  status: $('#statusMessage'), previewState: $('#previewState'), empty: $('#emptyState'), loading: $('#loadingState'), image: $('#generatedImage'), overlay: $('#imageOverlay'), openImage: $('#openImage'),
  title: $('#pageTitle'), intensity: $('#intensityRange'), dialValue: $('#dialValue'), intensityLabel: $('#intensityLabel'), morphReadout: $('#morphReadout'), canvas: $('#morphCanvas'), toast: $('#toast'),
};
const priceByResolution = { '1k': 60, '2k': 120, '4k': 560 };
const layerKeys = ['layer.crystal', 'layers.networkName', 'layers.glowName', 'layer.background'];
const layerDescriptions = ['layers.crystalDesc', 'layers.networkDesc', 'layers.glowDesc', 'layers.backgroundDesc'];
const layerKinds = ['crystal', 'network', 'glow', 'base'];
let selectedLayer = 0;
let layers = [];
let activeLayerIndex = 0;
let mode = 'prism';
let intensity = 72;
let isPlaying = true;
let sequence = 0;
let toastTimer;
let saveTimer;
let morphEngine;
let motionEnabled = true;
let accentIntensity = 'balanced';
let syncAlertsEnabled = true;
let creationAlertsEnabled = true;
let morphSnapshot = null;

function makeDefaultLayers() {
  return layerKeys.map((nameKey, index) => ({ id: `base-${index}`, nameKey, descriptionKey: layerDescriptions[index], kind: layerKinds[index], opacity: [100, 82, 65, 100][index], visible: true }));
}
function layerName(layer) { return layer.customName || t(layer.nameKey); }
function storageAvailable() {
  return Boolean(window.miniappsAI?.storage?.getItem && window.miniappsAI?.storage?.setItem);
}
function showToast(key, values) {
  ui.toast.textContent = t(key, values);
  ui.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { ui.toast.hidden = true; }, 3200);
}
function updateCount() {
  if (ui.prompt && ui.count) ui.count.textContent = String(ui.prompt.value.length);
}
function updatePrice() {
  if (!ui.resolution) return;
  ui.cost.textContent = String(priceByResolution[ui.resolution.value] ?? 60);
  ui.size.textContent = ui.resolution.value.toUpperCase();
}
function showStatus(message, kind = '') {
  ui.status.textContent = message;
  ui.status.className = `status-message${kind ? ` ${kind}` : ''}`;
  ui.status.hidden = false;
}
function setPreviewState(labelKey, state = '') {
  const label = $('.preview-state span', ui.previewState);
  if (label) label.textContent = t(labelKey);
  ui.previewState.className = `preview-state${state ? ` ${state}` : ''}`;
}
function setLoading(loading) {
  ui.generate.disabled = loading;
  ui.loading.hidden = !loading;
  if (loading) {
    ui.empty.hidden = true;
    ui.image.hidden = true;
    ui.overlay.hidden = true;
  } else {
    ui.empty.hidden = Boolean(ui.image.getAttribute('src'));
    ui.image.hidden = !ui.image.getAttribute('src');
    ui.overlay.hidden = !ui.image.getAttribute('src');
  }
}
function messageForError(error) {
  const raw = String(error?.message ?? '').toLowerCase();
  if (/credit|payment|balance|quota/.test(raw)) return t('creativity.creditError');
  if (/sign|auth|permission/.test(raw)) return t('creativity.accessError');
  if (/timeout|timed out/.test(raw)) return t('creativity.timeoutError');
  return t('creativity.genericError');
}
function setActivePage(page) {
  const valid = document.querySelector(`[data-view="${page}"]`) ? page : 'home';
  $$('[data-view]').forEach((view) => {
    const shown = view.dataset.view === valid;
    view.hidden = !shown;
    view.classList.toggle('is-visible', shown);
  });
  $$('[data-page]').forEach((button) => {
    const active = button.dataset.page === valid;
    button.classList.toggle('is-active', active);
    if (active) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
  });
  ui.title.textContent = t(`page.${valid}`);
  document.title = `${t(`page.${valid}`)} · ${t('app.title')}`;
  if (valid === 'home') requestAnimationFrame(() => morphEngine?.resize());
  if (location.hash !== `#${valid}`) history.replaceState(null, '', `#${valid}`);
}
function navigateTo(page) {
  setActivePage(page);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function updateIntensity(value) {
  intensity = Math.max(0, Math.min(100, Number(value) || 0));
  ui.intensity.value = String(intensity);
  ui.dialValue.textContent = String(intensity);
  ui.intensityLabel.textContent = `${intensity}%`;
  ui.morphReadout.textContent = `${t('morph.field')} ${intensity}%`;
  const arc = Math.round(intensity * 0.72);
  $('.dial').style.background = `conic-gradient(from 225deg, var(--violet) 0 ${arc}%, var(--panel-soft) ${arc}% ${Math.min(arc + 5, 100)}%, transparent ${Math.min(arc + 5, 100)}% 100%)`;
  $('.layer-meter span').style.width = `${layers[activeLayerIndex]?.opacity ?? 73}%`;
  morphEngine?.setIntensity(intensity);
}
function selectMode(nextMode) {
  mode = nextMode;
  $$('.mode-choice').forEach((button) => button.classList.toggle('is-active', button.dataset.mode === mode));
  morphEngine?.setMode(mode);
  scheduleSave();
}
function updateLayerControl() {
  if (!layers.length) return;
  activeLayerIndex = (activeLayerIndex + layers.length) % layers.length;
  const active = layers[activeLayerIndex];
  $('#activeLayerName').textContent = t(active.nameKey);
  $('#activeLayerCount').textContent = `${String(activeLayerIndex + 1).padStart(2, '0')} / ${String(layers.length).padStart(2, '0')}`;
  $('.layer-meter span').style.width = `${active.opacity}%`;
  renderLayerList();
}
function svgUse(symbol) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#${symbol}`);
  svg.append(use);
  return svg;
}
function renderLayerList() {
  const list = $('#layerList');
  if (!list) return;
  list.replaceChildren();
  layers.forEach((layer, index) => {
    const row = document.createElement('div');
    row.className = `layer-item${selectedLayer === index ? ' is-selected' : ''}${layer.visible ? '' : ' is-hidden-layer'}`;
    const visibility = document.createElement('button');
    visibility.className = 'layer-visibility';
    visibility.type = 'button';
    visibility.textContent = layer.visible ? '◉' : '○';
    visibility.setAttribute('aria-label', t(layer.visible ? 'layers.hideLayer' : 'layers.showLayer', { name: t(layer.nameKey) }));
    visibility.dataset.layerVisible = String(index);
    const glyph = document.createElement('span');
    glyph.className = `layer-list-glyph ${layer.kind}-glyph`;
    glyph.append(svgUse(layer.kind === 'base' ? 'i-layers' : layer.kind === 'glow' ? 'i-spark' : layer.kind === 'network' ? 'i-network' : 'i-crystal'));
    const copy = document.createElement('span');
    copy.className = 'layer-item-copy';
    const title = document.createElement('strong');
    title.textContent = layerName(layer);
    const description = document.createElement('small');
    description.textContent = t(layer.descriptionKey, { opacity: layer.opacity });
    copy.append(title, description);
    const grip = document.createElement('span');
    grip.className = 'layer-grip';
    grip.textContent = '⋮⋮';
    const select = document.createElement('button');
    select.type = 'button';
    select.className = 'layer-select';
    select.dataset.layerSelect = String(index);
    select.setAttribute('aria-label', t('layers.selectLayer', { name: t(layer.nameKey) }));
    select.append(glyph, copy, grip);
    row.append(visibility, select);
    list.append(row);
  });
  $('#layerTotal').textContent = t('layers.count', { count: layers.length });
  if (layers.length) {
    const chosen = layers[Math.min(selectedLayer, layers.length - 1)];
    selectedLayer = Math.min(selectedLayer, layers.length - 1);
    $('#selectedLayerTitle').textContent = layerName(chosen);
    $('#opacityRange').value = String(chosen.opacity);
    $('#opacityValue').textContent = `${chosen.opacity}%`;
    updateLayerControlText(chosen);
  }
}
function updateLayerControlText(layer) {
  const originalIndex = layers.indexOf(layer);
  activeLayerIndex = Math.max(0, originalIndex);
  $('#activeLayerName').textContent = layerName(layer);
  $('#activeLayerCount').textContent = `${String(activeLayerIndex + 1).padStart(2, '0')} / ${String(layers.length).padStart(2, '0')}`;
  $('.layer-meter span').style.width = `${layer.opacity}%`;
}
function selectLayer(index) {
  if (!Number.isInteger(index) || !layers[index]) return;
  selectedLayer = index;
  renderLayerList();
  scheduleSave();
}
function savePreferences() {
  if (!storageAvailable()) return Promise.resolve();
  const data = { prompt: ui.prompt.value, resolution: ui.resolution.value, aspect: ui.aspect.value, intensity, mode, activeLayerIndex, selectedLayer, layers, accentIntensity, motionEnabled, syncAlertsEnabled, creationAlertsEnabled };
  return window.miniappsAI.storage.setItem(PREFERENCES_KEY, JSON.stringify(data));
}
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try { await savePreferences(); }
    catch (error) { console.warn('Could not save studio preferences.', error); showToast('common.saveError'); }
  }, 220);
}
async function loadPreferences() {
  if (!storageAvailable()) return;
  try {
    const raw = await window.miniappsAI.storage.getItem(PREFERENCES_KEY);
    if (!raw) return;
    const prefs = JSON.parse(raw);
    if (!prefs || typeof prefs !== 'object') return;
    if (typeof prefs.prompt === 'string') ui.prompt.value = prefs.prompt;
    if (['1k', '2k', '4k'].includes(prefs.resolution)) ui.resolution.value = prefs.resolution;
    if (['16:9', '21:9', '3:2', '4:3', '1:1'].includes(prefs.aspect)) ui.aspect.value = prefs.aspect;
    if (Number.isFinite(prefs.intensity)) intensity = Math.max(0, Math.min(100, prefs.intensity));
    if (['prism', 'lattice', 'nebula', 'orbit'].includes(prefs.mode)) mode = prefs.mode;
    if (Array.isArray(prefs.layers) && prefs.layers.length) {
      layers = prefs.layers.filter((item) => item && typeof item === 'object' && typeof item.nameKey === 'string').slice(0, 12).map((item, index) => ({
        id: typeof item.id === 'string' ? item.id : `saved-${index}`,
        customName: typeof item.customName === 'string' ? item.customName.slice(0, 100) : '',
        nameKey: layerKeys.includes(item.nameKey) || item.nameKey === 'layers.newLayer' ? item.nameKey : 'layers.newLayer',
        descriptionKey: layerDescriptions.includes(item.descriptionKey) ? item.descriptionKey : 'layers.extraDesc',
        kind: ['crystal', 'network', 'glow', 'base'].includes(item.kind) ? item.kind : 'crystal',
        opacity: Math.max(0, Math.min(100, Number(item.opacity) || 0)), visible: item.visible !== false,
      }));
    }
    if (Number.isInteger(prefs.activeLayerIndex)) activeLayerIndex = prefs.activeLayerIndex;
    if (Number.isInteger(prefs.selectedLayer)) selectedLayer = prefs.selectedLayer;
    accentIntensity = ['soft', 'balanced', 'vivid'].includes(prefs.accentIntensity) ? prefs.accentIntensity : 'balanced';
    motionEnabled = prefs.motionEnabled !== false;
    syncAlertsEnabled = prefs.syncAlertsEnabled !== false;
    creationAlertsEnabled = prefs.creationAlertsEnabled !== false;
  } catch (error) {
    console.warn('Could not load saved studio preferences.', error);
    showToast('common.loadError');
  }
}
function updateClock() {
  const clock = $('#clockValue');
  if (clock) clock.textContent = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' }).format(new Date());
}
function setMotionPreference(enabled) {
  motionEnabled = enabled;
  document.documentElement.classList.toggle('motion-off', !enabled);
  morphEngine?.setMotionPreference(enabled);
  scheduleSave();
}
function setAccentPreference(value) {
  accentIntensity = value;
  document.documentElement.dataset.accent = value;
  morphEngine?.draw();
  scheduleSave();
}
function showHelp() {
  $('#helpDialog').hidden = false;
  $('#helpDone').focus();
}
function closeHelp() {
  $('#helpDialog').hidden = true;
  $('#helpButton').focus();
}
async function generateImage() {
  const prompt = ui.prompt.value.trim();
  if (!prompt) { showStatus(t('creativity.emptyPromptError')); ui.prompt.focus(); return; }
  if (!window.miniappsAI?.callStructured || !window.miniappsAI?.extractMediaAssets) { showStatus(t('creativity.unavailableError')); return; }
  ui.status.hidden = true;
  ui.image.removeAttribute('src'); ui.openImage.removeAttribute('href');
  setLoading(true); setPreviewState('creativity.rendering', 'is-loading');
  try {
    await savePreferences();
    const result = await window.miniappsAI.callStructured({
      modelId: IMAGE_MODEL_ID,
      input: { prompt, resolution: ui.resolution.value, aspect_ratio: ui.aspect.value, output_format: 'png', enable_prompt_expansion: false },
      outputMediaPersistence: 'temporary', timeoutMs: 180000,
    });
    const assets = window.miniappsAI.extractMediaAssets(result, { kind: 'image' });
    const asset = assets.find((item) => item?.publicUrl);
    if (!asset) throw new Error('No image was returned.');
    ui.image.alt = t('creativity.imageAlt');
    ui.openImage.href = asset.publicUrl;
    ui.image.onload = () => {
      setLoading(false); setPreviewState('creativity.complete', 'is-done'); showStatus(t('creativity.success'), 'success');
    };
    ui.image.onerror = () => {
      ui.image.removeAttribute('src'); setLoading(false); setPreviewState('creativity.previewError'); showStatus(t('creativity.previewErrorMessage'));
    };
    ui.image.src = asset.publicUrl;
    if (ui.image.complete && ui.image.naturalWidth > 0) ui.image.onload();
  } catch (error) {
    console.error('Image generation failed.', error);
    setLoading(false); setPreviewState('creativity.awaiting'); showStatus(messageForError(error));
  }
}
function applyPreset(preset) {
  const promptMap = { photoreal: 'preset.prompt.photoreal', blueprint: 'preset.prompt.blueprint', cyberpunk: 'preset.prompt.cyberpunk' };
  const addition = t(promptMap[preset]);
  const current = ui.prompt.value.trim();
  const base = current || DEFAULT_PROMPT;
  ui.prompt.value = `${base}\n\nStyle direction: ${addition}`.slice(0, 5000);
  updateCount();
  $$('.preset-chip').forEach((chip) => chip.classList.toggle('is-active', chip.dataset.preset === preset));
  scheduleSave();
  navigateTo('creativity');
  ui.prompt.focus();
}
function setPlaying(playing) {
  isPlaying = playing;
  morphEngine?.setPlaying(isPlaying);
  const use = $('use', $('#playButton'));
  use.setAttribute('href', isPlaying ? '#i-pause' : '#i-play');
  $('#playButton').setAttribute('aria-label', t(isPlaying ? 'control.pause' : 'control.play'));
  $('#playButton').classList.toggle('is-selected', isPlaying);
}
function resetDashboard() {
  morphEngine?.reset(); sequence = 0;
  updateIntensity(72);
  selectMode('prism');
  setPlaying(true);
  activeLayerIndex = 0; updateLayerControl();
  showToast('control.resetDone');
}
function changeActiveLayer(step) {
  if (!layers.length) return;
  activeLayerIndex = (activeLayerIndex + step + layers.length) % layers.length;
  const active = layers[activeLayerIndex];
  $('#activeLayerName').textContent = layerName(active);
  $('#activeLayerCount').textContent = `${String(activeLayerIndex + 1).padStart(2, '0')} / ${String(layers.length).padStart(2, '0')}`;
  $('.layer-meter span').style.width = `${active.opacity}%`;
}
function addLayer() {
  if (layers.length >= 12) { showToast('layers.limit'); return; }
  layers.unshift({ id: `new-${Date.now()}`, nameKey: 'layers.newLayer', descriptionKey: 'layers.extraDesc', kind: 'crystal', opacity: 100, visible: true });
  selectedLayer = 0; activeLayerIndex = 0; renderLayerList(); scheduleSave(); showToast('layers.added');
}
function moveLayer(direction) {
  const target = selectedLayer + direction;
  if (target < 0 || target >= layers.length) { showToast('layers.edge'); return; }
  [layers[selectedLayer], layers[target]] = [layers[target], layers[selectedLayer]];
  selectedLayer = target; renderLayerList(); scheduleSave();
}
function deleteLayer() {
  if (layers.length <= 1) { showToast('layers.keepOne'); return; }
  layers.splice(selectedLayer, 1); selectedLayer = Math.min(selectedLayer, layers.length - 1); renderLayerList(); scheduleSave(); showToast('layers.removed');
}
function exportAnalytics() {
  try {
    const rows = [['Metric', 'Value'], ['Creative sessions', '128'], ['Visual renders', '342'], ['Focus time hours', '26.3'], ['Layers created', '64']];
    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = 'invention-engine-analytics.csv'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('analytics.exported');
  } catch (error) { console.warn('CSV export failed.', error); showToast('analytics.exportError'); }
}
function runSync() {
  const message = $('#syncMessage');
  message.textContent = t('sync.notConnected');
  message.hidden = false;
  showToast('sync.notConnected');
}
function updateRangeMessage(select) {
  const selected = select.options[select.selectedIndex];
  showToast('analytics.rangeChanged', { range: selected.textContent });
}
function applyInventionMorph(event) {
  const detail = event.detail || {};
  const components = Array.isArray(detail.components) ? detail.components.map((name) => String(name).trim().slice(0, 100)).filter(Boolean).slice(0, 12) : [];
  if (!components.length) return;
  morphSnapshot = { layers: layers.map((layer) => ({ ...layer })), mode, intensity, activeLayerIndex, selectedLayer };
  layers = components.map((customName, index) => ({
    id: `concept-${Date.now()}-${index}`, customName, nameKey: 'layers.newLayer', descriptionKey: 'layers.extraDesc',
    kind: ['crystal', 'network', 'glow', 'base'][index % 4], opacity: Math.max(45, 100 - index * 10), visible: true,
  }));
  activeLayerIndex = 0;
  selectedLayer = 0;
  mode = ['prism', 'lattice', 'nebula', 'orbit'].includes(detail.mode) ? detail.mode : 'prism';
  intensity = Math.max(20, Math.min(90, Number(detail.intensity) || 65));
  renderLayerList();
  selectMode(mode);
  updateIntensity(intensity);
  morphEngine?.reset();
  morphEngine?.setEmblem(typeof detail.svg === 'string' ? detail.svg : null);
  scheduleSave();
  navigateTo('home');
  requestAnimationFrame(() => morphEngine?.resize());
  document.dispatchEvent(new CustomEvent('invention:morph-ready'));
}
function undoInventionMorph() {
  if (!morphSnapshot) return;
  const previous = morphSnapshot;
  morphSnapshot = null;
  layers = previous.layers.map((layer) => ({ ...layer }));
  mode = previous.mode;
  intensity = previous.intensity;
  activeLayerIndex = previous.activeLayerIndex;
  selectedLayer = previous.selectedLayer;
  renderLayerList();
  selectMode(mode);
  updateIntensity(intensity);
  morphEngine?.setEmblem(null);
  scheduleSave();
  document.dispatchEvent(new CustomEvent('invention:morph-undone'));
}
function bindEvents() {
  document.addEventListener('invention:apply-morph', applyInventionMorph);
  document.addEventListener('invention:undo-morph', undoInventionMorph);
  $$('[data-page]').forEach((button) => button.addEventListener('click', () => navigateTo(button.dataset.page)));
  $$('[data-go]').forEach((button) => button.addEventListener('click', () => navigateTo(button.dataset.go)));
  $('#settingsShortcut').addEventListener('click', () => navigateTo('settings'));
  $('#profileButton').addEventListener('click', () => navigateTo('settings'));
  $('#helpButton').addEventListener('click', showHelp);
  $('#helpFromSettings').addEventListener('click', showHelp);
  $('#closeHelp').addEventListener('click', closeHelp);
  $('#helpDone').addEventListener('click', closeHelp);
  $('#helpDialog').addEventListener('click', (event) => { if (event.target === $('#helpDialog')) closeHelp(); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !$('#helpDialog').hidden) closeHelp(); });
  ui.prompt.addEventListener('input', () => { updateCount(); scheduleSave(); });
  ui.prompt.addEventListener('blur', scheduleSave);
  ui.resolution.addEventListener('change', () => { updatePrice(); scheduleSave(); });
  ui.aspect.addEventListener('change', scheduleSave);
  ui.generate.addEventListener('click', generateImage);
  ui.intensity.addEventListener('input', () => { updateIntensity(ui.intensity.value); scheduleSave(); });
  $('#dialButton').addEventListener('click', () => { updateIntensity((intensity + 5) % 101); scheduleSave(); });
  $('#playButton').addEventListener('click', () => setPlaying(!isPlaying));
  $('#resetButton').addEventListener('click', resetDashboard);
  $('#shuffleButton').addEventListener('click', () => { const modes = ['prism', 'lattice', 'nebula', 'orbit']; sequence = (sequence + 1) % modes.length; selectMode(modes[sequence]); showToast('control.sequenceChanged'); });
  $$('.mode-choice').forEach((button) => button.addEventListener('click', () => selectMode(button.dataset.mode)));
  $('#layerPrev').addEventListener('click', () => changeActiveLayer(-1));
  $('#layerNext').addEventListener('click', () => changeActiveLayer(1));
  $('#layerList').addEventListener('click', (event) => {
    const visibility = event.target.closest('[data-layer-visible]');
    if (visibility) {
      const index = Number(visibility.dataset.layerVisible); layers[index].visible = !layers[index].visible; renderLayerList(); scheduleSave(); return;
    }
    const select = event.target.closest('[data-layer-select]');
    if (select) selectLayer(Number(select.dataset.layerSelect));
  });
  $('#addLayerButton').addEventListener('click', addLayer);
  $('#moveLayerUp').addEventListener('click', () => moveLayer(-1));
  $('#moveLayerDown').addEventListener('click', () => moveLayer(1));
  $('#deleteLayerButton').addEventListener('click', deleteLayer);
  $('#opacityRange').addEventListener('input', (event) => {
    const layer = layers[selectedLayer]; if (!layer) return;
    layer.opacity = Number(event.target.value); $('#opacityValue').textContent = `${layer.opacity}%`;
    renderLayerList(); scheduleSave();
  });
  $('#blendMode').addEventListener('change', scheduleSave);
  $('#syncNowButton').addEventListener('click', runSync);
  $('#configureSync').addEventListener('click', () => navigateTo('settings'));
  $('#syncPreferencesButton').addEventListener('click', () => navigateTo('settings'));
  $('#refreshLog').addEventListener('click', () => showToast('intelligence.refreshed'));
  $('#exportButton').addEventListener('click', exportAnalytics);
  $('#insightRange').addEventListener('change', (event) => updateRangeMessage(event.target));
  $('#analyticsRange').addEventListener('change', (event) => updateRangeMessage(event.target));
  $$('.preset-chip').forEach((button) => button.addEventListener('click', () => applyPreset(button.dataset.preset)));
  $('#accentSelect').addEventListener('change', (event) => setAccentPreference(event.target.value));
  $('#motionToggle').addEventListener('change', (event) => setMotionPreference(event.target.checked));
  $('#syncAlertsToggle').addEventListener('change', (event) => { syncAlertsEnabled = event.target.checked; scheduleSave(); });
  $('#creationAlertsToggle').addEventListener('change', (event) => { creationAlertsEnabled = event.target.checked; scheduleSave(); });
  $('#blendMode').addEventListener('change', () => { showToast('layers.blendSaved'); scheduleSave(); });
  window.addEventListener('resize', () => morphEngine?.resize());
  window.addEventListener('hashchange', () => setActivePage(location.hash.slice(1)));
}
async function init() {
  ui.prompt.value = DEFAULT_PROMPT;
  layers = makeDefaultLayers();
  await loadPreferences();
  morphEngine = createMorphEngine(ui.canvas, { intensity, mode, playing: isPlaying, motionEnabled });
  updateCount(); updatePrice();
  renderLayerList();
  $$('.mode-choice').forEach((button) => button.classList.toggle('is-active', button.dataset.mode === mode));
  $('#accentSelect').value = accentIntensity;
  $('#motionToggle').checked = motionEnabled;
  $('#syncAlertsToggle').checked = syncAlertsEnabled;
  $('#creationAlertsToggle').checked = creationAlertsEnabled;
  setAccentPreference(accentIntensity);
  updateIntensity(intensity);
  setPlaying(true);
  bindEvents();
  updateClock(); setInterval(updateClock, 30000);
  const requestedPage = location.hash.slice(1);
  setActivePage(requestedPage || 'home');
  morphEngine.resize();
  morphEngine.start();
}
init().catch((error) => {
  console.error('Dashboard could not initialize.', error);
  showToast('common.initError');
});