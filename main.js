import { setupOfflineAssistant } from './offline-assistant.js';
import { setupCloudAssistant } from './cloud-assistant.js';
import { setupGithubPublisher } from './github-publisher.js';

let fallbackCatalog = {};
fetch(new URL('locales/en.json', document.baseURI)).then(response => {
  if (!response.ok) throw new Error('CATALOG_UNAVAILABLE');
  return response.json();
}).then(catalog => { fallbackCatalog = catalog; }).catch(() => {});

document.addEventListener('DOMContentLoaded', () => {
  const t = (key, values) => {
    const platformText = window.miniappI18n?.t(key, values);
    if (platformText && platformText !== key) return platformText;
    const fallbackText = key.split('.').reduce((part, segment) => part?.[segment], fallbackCatalog);
    if (typeof fallbackText !== 'string') return platformText ?? key;
    return values ? fallbackText.replace(/\{([^}]+)\}/g, (_, name) => String(values[name] ?? '')) : fallbackText;
  };
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const modelId = '9a164a15-dc0d-4351-91ca-d0b8c9db450b';
  const storageKey = 'inventionEngine.gallery.v1';
  const canvas = $('#particleCanvas');
  const ctx = canvas.getContext('2d');
  const stage = $('#visualStage');
  const image = $('#featuredImage');
  const empty = $('#stageEmpty');
  const notice = $('#notice');
  const promptInput = $('#promptInput');
  const generateButton = $('#generateButton');
  const styleSelect = $('#renderStyle');
  const galleryGrid = $('#galleryGrid');
  const galleryEmpty = $('#galleryEmpty');
  const navCount = $('#galleryCount');
  const fpsValue = $('#fpsValue');
  const state = { mode: 'orbit', theme: 0, zoom: 1, rotation: 0, drag: null, imageAsset: null, history: [], githubUser: null, githubToken: null, busy: false };
  const analysisPanel = $('#analysisPanel');
  const analysisId = $('#analysisId');
  const analysisWords = $('#analysisWords');
  const analysisDomains = $('#analysisDomains');
  const themes = ['green', 'blue', 'uv'];
  const styleNames = { photoreal: 'style.photo', concept: 'style.concept', blueprint: 'style.blueprint', patent: 'style.patent', cyberpunk: 'style.cyberpunk', medical: 'style.medical', quantum: 'style.quantum' };
  const domainTerms = ['AI', 'Agriculture', 'Aerospace', 'Accessibility', 'Biotech', 'Education', 'Energy', 'Finance', 'Hardware', 'Health', 'Quantum', 'Robotics', 'Security', 'Software', 'Sustainability'];
  let width = 0;
  let height = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let fpsClock = 0;
  let frameCount = 0;
  const particles = Array.from({ length: 115 }, () => ({ a: Math.random() * Math.PI * 2, b: Math.random() * Math.PI * 2, r: .2 + Math.random() * .78, s: .001 + Math.random() * .003, size: .6 + Math.random() * 2, hue: Math.random() }));

  function setNotice(message, isError = false) {
    notice.textContent = message;
    notice.classList.toggle('error', isError);
    notice.hidden = !message;
  }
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
    $('#angleValue').textContent = `${((state.rotation * 180 / Math.PI % 360 + 360) % 360).toFixed(0)}°`;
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
  function toggleImage(asset, promptText, style) {
    state.imageAsset = asset || null;
    if (asset?.publicUrl) {
      image.src = asset.publicUrl;
      image.hidden = state.mode === 'focus';
      empty.hidden = true;
      $('#imageCaption').textContent = `${t(styleNames[style] || 'style.photo')} · ${promptText}`;
      $('#imageCaption').hidden = false;
      $('#stageMeta').textContent = t('stage.generated');
      $('#renderStatus').textContent = t('stage.complete');
    } else {
      image.removeAttribute('src');
      image.hidden = true;
      empty.hidden = false;
      $('#imageCaption').hidden = true;
      $('#stageMeta').textContent = t('stage.ready');
      $('#renderStatus').textContent = t('stage.idle');
    }
  }
  function promptHash(value) {
    let hash = 2166136261;
    for (let index = 0; index < value.length; index += 1) {
      hash ^= value.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }
  function inventionIdFor(prompt, style) {
    return `INV-${promptHash(`${style}:${prompt}`).toString(16).toUpperCase().padStart(8, '0')}`;
  }
  function updateAnalysis(prompt, style) {
    const words = prompt.trim().split(/\s+/).filter(Boolean);
    const normalized = ` ${prompt.toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
    const matched = domainTerms.filter(term => normalized.includes(` ${term.toLowerCase()} `));
    analysisId.textContent = inventionIdFor(prompt, style);
    analysisWords.textContent = String(words.length);
    analysisDomains.replaceChildren();
    const labels = matched.length ? matched : [t('analysis.general')];
    labels.forEach(label => {
      const chip = document.createElement('span');
      chip.className = `domain-chip${matched.length ? '' : ' quiet'}`;
      chip.textContent = label;
      analysisDomains.append(chip);
    });
    analysisPanel.hidden = false;
    return analysisId.textContent;
  }
  function updateGalleryCount() {
    const count = state.history.length;
    navCount.textContent = String(count);
    navCount.hidden = count === 0;
  }
  function addGalleryCard(item) {
    const card = document.createElement('article');
    card.className = 'gallery-card';
    const thumb = document.createElement('img');
    thumb.src = item.asset.publicUrl;
    thumb.alt = item.prompt;
    thumb.loading = 'lazy';
    const copy = document.createElement('div');
    copy.className = 'gallery-card-copy';
    const title = document.createElement('strong');
    title.textContent = item.prompt;
    const meta = document.createElement('small');
    meta.textContent = `${t(styleNames[item.style] || 'style.photo')} · ${new Date(item.createdAt).toLocaleDateString()}`;
    const actions = document.createElement('div');
    actions.className = 'gallery-card-actions';
    const useButton = document.createElement('button');
    useButton.type = 'button'; useButton.textContent = t('gallery.use');
    useButton.addEventListener('click', () => {
      promptInput.value = item.prompt;
      $('#charCount').textContent = String(item.prompt.length);
      styleSelect.value = item.style;
      updateAnalysis(item.prompt, item.style);
      toggleImage(item.asset, item.prompt, item.style);
      showView('studio');
    });
    const deleteButton = document.createElement('button');
    deleteButton.type = 'button'; deleteButton.textContent = t('gallery.delete');
    deleteButton.addEventListener('click', async () => {
      state.history = state.history.filter(entry => entry.id !== item.id);
      await persistHistory();
      renderGallery();
    });
    actions.append(useButton, deleteButton);
    copy.append(title, meta, actions);
    card.append(thumb, copy);
    return card;
  }
  function renderGallery() {
    galleryGrid.replaceChildren();
    galleryEmpty.hidden = state.history.length > 0;
    state.history.forEach(item => galleryGrid.append(addGalleryCard(item)));
    updateGalleryCount();
  }
  async function readStoredGallery() {
    const store = window.miniappsAI?.storage;
    if (store && typeof store.getItem === 'function') return store.getItem(storageKey);
    try {
      return window.localStorage.getItem(storageKey);
    } catch (error) {
      return null;
    }
  }
  async function writeStoredGallery(value) {
    const store = window.miniappsAI?.storage;
    if (store && typeof store.setItem === 'function') {
      await store.setItem(storageKey, value);
      return;
    }
    window.localStorage.setItem(storageKey, value);
  }
  async function persistHistory() {
    try {
      await writeStoredGallery(JSON.stringify(state.history));
      return true;
    } catch (error) {
      setNotice(t('gallery.saveError'), true);
      return false;
    }
  }
  async function loadHistory() {
    try {
      const raw = await readStoredGallery();
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) state.history = parsed.filter(item => item && item.id && item.asset?.publicUrl && item.prompt);
      }
    } catch (error) {
      setNotice(t('gallery.loadError'), true);
    }
    renderGallery();
  }

  async function generate(event) {
    event?.preventDefault();
    const prompt = promptInput.value.trim();
    if (!prompt || state.busy) {
      if (!prompt) { setNotice(t('prompt.empty'), true); promptInput.focus(); }
      return;
    }
    const standaloneSite = location.hostname.endsWith('github.io');
    if (standaloneSite || !window.miniappsAI?.callStructured) {
      setNotice(t(standaloneSite ? 'error.aiUnavailableStandalone' : 'error.aiUnavailable'), true);
      return;
    }
    state.busy = true;
    generateButton.disabled = true;
    generateButton.querySelector('span').textContent = t('prompt.generating');
    $('#stageMeta').textContent = t('stage.generating');
    $('#renderStatus').textContent = t('stage.generating');
    setNotice('');
    const style = styleSelect.value;
    const inventionId = updateAnalysis(prompt, style);
    const seed = promptHash(`${style}:${prompt}`);
    const stylePrompt = {
      photoreal: 'Photorealistic industrial design product render, believable materials and studio lighting.',
      concept: 'Expressive concept art, imaginative silhouette, art-directed lighting and rich material detail.',
      blueprint: 'Precise white-on-deep-blue engineering blueprint, orthographic product drawing, clean annotations and fine grid.',
      patent: 'Elegant black ink patent illustration on warm paper, exploded-view industrial design, technical line art.',
      cyberpunk: 'Cyberpunk industrial design render, vivid neon accents, cinematic dark environment and polished surfaces.',
      medical: 'Clean medical device product visualization, soft clinical light, refined white and teal materials.',
      quantum: 'Abstract quantum-inspired product visualization, luminous energy forms, precise modern industrial design.'
    }[style] || '';
    try {
      const result = await window.miniappsAI.callStructured({
        modelId,
        input: { prompt: `${prompt}. ${stylePrompt} Single original invention concept, centered composition, no logos or readable text.`, image_size: 'landscape_4_3', num_images: 1, seed, output_format: 'png', enable_safety_checker: true },
        outputMediaPersistence: 'durable'
      });
      const assets = window.miniappsAI.extractMediaAssets(result, { kind: 'image' });
      const asset = assets.find(entry => entry.publicUrl && !entry.temporary) || assets.find(entry => entry.publicUrl);
      if (!asset) throw new Error('NO_IMAGE');
      toggleImage(asset, prompt, style);
      let savedAsset = asset;
      if (asset.temporary) {
        if (!asset.canPromote) {
          setNotice(t('gallery.saveError'), true);
          return;
        }
        try {
          savedAsset = await window.miniappsAI.promoteFile(asset);
        } catch (promotionError) {
          setNotice(t('gallery.saveError'), true);
          return;
        }
      }
      const item = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, inventionId, prompt, style, createdAt: new Date().toISOString(), asset: savedAsset };
      state.history.unshift(item);
      state.history = state.history.slice(0, 40);
      const didSave = await persistHistory();
      renderGallery();
      setNotice(didSave ? t('prompt.success') : t('gallery.saveError'), !didSave);
    } catch (error) {
      console.error('Image generation failed', error);
      const message = String(error?.message || '').toLowerCase();
      setNotice(message.includes('credit') ? t('error.credits') : message.includes('sign') || message.includes('auth') ? t('error.signIn') : t('error.generation'), true);
      $('#stageMeta').textContent = t('stage.ready');
      $('#renderStatus').textContent = t('stage.idle');
    } finally {
      state.busy = false;
      generateButton.disabled = false;
      generateButton.querySelector('span').textContent = t('prompt.generate');
    }
  }
  function showView(name) {
    const views = { studio: $('#studioView'), gallery: $('#galleryView'), connect: $('#connectView') };
    Object.entries(views).forEach(([key, view]) => {
      const active = key === name;
      view.classList.toggle('active', active);
      view.hidden = !active;
    });
    $$('.nav-item').forEach(button => {
      const active = button.dataset.view === name;
      button.classList.toggle('selected', active);
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
  }

  async function verifyGithub(event) {
    event.preventDefault();
    const input = $('#githubToken');
    const token = input.value.trim();
    const resultBox = $('#githubResult');
    if (!token) {
      resultBox.textContent = t('connect.tokenRequired');
      resultBox.className = 'github-result error'; resultBox.hidden = false;
      return;
    }
    const button = $('#githubSubmit');
    button.disabled = true;
    button.textContent = t('connect.checking');
    resultBox.hidden = true;
    try {
      const response = await fetch('https://api.github.com/user', { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, signal: AbortSignal.timeout(12000) });
      if (!response.ok) throw new Error(response.status === 401 ? 'BAD_TOKEN' : 'GITHUB_UNAVAILABLE');
      const user = await response.json();
      state.githubUser = user.login || user.name || 'GitHub';
      state.githubToken = token;
      input.value = '';
      resultBox.textContent = t('connect.connected', { name: state.githubUser });
      resultBox.className = 'github-result';
      $('#disconnectButton').hidden = false;
    } catch (error) {
      resultBox.textContent = error.message === 'BAD_TOKEN' ? t('connect.invalidToken') : t('connect.failed');
      resultBox.className = 'github-result error';
    } finally {
      resultBox.hidden = false;
      button.disabled = false;
      button.textContent = t('connect.verify');
    }
  }
  async function getImageBlob(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error('IMAGE_FETCH');
    return response.blob();
  }
  async function downloadImage() {
    if (!state.imageAsset?.publicUrl) { setNotice(t('stage.noImage'), true); return; }
    try {
      const blob = await getImageBlob(state.imageAsset.publicUrl);
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl; link.download = 'one-gay-unicorn-invention.png';
      document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    } catch (error) {
      setNotice(t('stage.downloadError'), true);
    }
  }
  async function shareImage() {
    if (!state.imageAsset?.publicUrl) { setNotice(t('stage.noImage'), true); return; }
    try {
      const blob = await getImageBlob(state.imageAsset.publicUrl);
      const file = new File([blob], 'invention-concept.png', { type: blob.type || 'image/png' });
      if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
        await navigator.share({ title: 'My invention concept', files: [file] });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(state.imageAsset.publicUrl);
        setNotice(t('stage.linkCopied'));
      } else {
        setNotice(t('stage.shareUnavailable'), true);
      }
    } catch (error) {
      if (error.name !== 'AbortError') setNotice(t('stage.shareError'), true);
    }
  }

  $('#promptForm').addEventListener('submit', generate);
  promptInput.addEventListener('input', () => { $('#charCount').textContent = String(promptInput.value.length); });
  $$('.mode-chip').forEach(button => button.addEventListener('click', () => {
    $$('.mode-chip').forEach(chip => chip.classList.toggle('selected', chip === button));
    state.mode = button.dataset.mode;
    if (state.imageAsset?.publicUrl) image.hidden = state.mode === 'focus';
  }));
  $('#themeButton').addEventListener('click', () => {
    state.theme = (state.theme + 1) % themes.length;
    document.body.dataset.theme = themes[state.theme];
  });
  $('#fullscreenButton').addEventListener('click', async () => {
    try {
      if (!document.fullscreenElement) await stage.requestFullscreen?.();
      else await document.exitFullscreen?.();
    } catch (error) { setNotice(t('stage.fullscreenError'), true); }
  });
  $('#downloadButton').addEventListener('click', downloadImage);
  $('#shareButton').addEventListener('click', shareImage);
  $('#githubForm').addEventListener('submit', verifyGithub);
  $('#disconnectButton').addEventListener('click', () => {
    state.githubUser = null;
    state.githubToken = null;
    $('#githubResult').hidden = true;
    $('#disconnectButton').hidden = true;
    $('#githubToken').value = '';
  });
  $('#githubToken').addEventListener('input', () => { if (state.githubUser) $('#githubResult').hidden = true; });
  setupOfflineAssistant({
    t,
    input: promptInput,
    modelSelect: $('#offlineModel'),
    downloadButton: $('#downloadModelButton'),
    runButton: $('#offlineRunButton'),
    useButton: $('#useOfflineIdeaButton'),
    output: $('#offlineOutput'),
    status: $('#offlineStatus')
  });
  setupCloudAssistant({
    t,
    input: promptInput,
    modelSelect: $('#cloudModel'),
    modelSearch: $('#cloudModelSearch'),
    refreshButton: $('#refreshCloudModelsButton'),
    runButton: $('#cloudRunButton'),
    output: $('#cloudOutput'),
    status: $('#cloudStatus')
  });
  setupGithubPublisher({
    tokenInput: $('#githubToken'),
    pushButton: $('#pushAppButton'),
    pagesButton: $('#enablePagesButton'),
    status: $('#publishStatus'),
    t,
    getToken: () => state.githubToken
  });
  let installPrompt = null;
  const installButton = $('#installButton');
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    installPrompt = event;
    installButton.hidden = false;
  });
  installButton.addEventListener('click', async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
    } catch (error) {
      setNotice(t('pwa.installError'), true);
    }
    installPrompt = null;
    installButton.hidden = true;
  });
  window.addEventListener('appinstalled', () => { installButton.hidden = true; });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('./service-worker.js').catch(error => {
      console.info('Offline app shell is unavailable in this context.', error);
    });
  }
  canvas.addEventListener('pointerdown', event => {
    state.drag = { x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (!state.drag) return;
    state.rotation += (event.clientX - state.drag.x) * .008;
    state.drag.x = event.clientX; state.drag.y = event.clientY;
  });
  canvas.addEventListener('pointerup', () => { state.drag = null; });
  canvas.addEventListener('pointercancel', () => { state.drag = null; });
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    state.zoom = Math.max(.65, Math.min(1.7, state.zoom * (event.deltaY < 0 ? 1.08 : .93)));
  }, { passive: false });
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();
  requestAnimationFrame(drawFrame);
  loadHistory();
});
