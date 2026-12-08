export function setupCloudAssistant({ t, input, modelSelect, modelSearch, refreshButton, runButton, output, status }) {
  let models = [];
  let busy = false;
  // On the standalone GitHub Pages site the Miniapps SDK script may load but
  // cloud calls cannot succeed (no Miniapps runtime/auth). Detect that up
  // front so we show the honest notice immediately instead of attempting a
  // call that fails after ~1s with a generic error.
  const standaloneSite = typeof location !== 'undefined' && location.hostname.endsWith('github.io');

  function showStandalone() {
    models = [];
    modelSelect.replaceChildren(new Option(t('cloud.standaloneOption'), ''));
    modelSelect.disabled = true;
    modelSearch.disabled = true;
    runButton.disabled = true;
    refreshButton.disabled = true;
    output.hidden = true;
    setStatus('cloud.runtimeRequired');
  }

  function setStatus(key) {
    status.textContent = t(key);
  }

  function renderModelOptions() {
    const query = modelSearch.value.trim().toLowerCase();
    const filtered = models.filter(model => `${model.title} ${model.capabilitySummary || ''}`.toLowerCase().includes(query));
    const previous = modelSelect.value;
    modelSelect.replaceChildren();
    if (!filtered.length) {
      modelSelect.add(new Option(t('cloud.noMatches'), ''));
      modelSelect.disabled = true;
      runButton.disabled = true;
      return false;
    }
    filtered.forEach(model => modelSelect.add(new Option(model.title, model.id)));
    modelSelect.value = filtered.some(model => model.id === previous) ? previous : filtered[0].id;
    modelSelect.disabled = false;
    runButton.disabled = false;
    return true;
  }

  async function loadModels() {
    if (standaloneSite) { showStandalone(); return; }
    if (busy) return;
    busy = true;
    refreshButton.disabled = true;
    modelSelect.disabled = true;
    modelSearch.disabled = true;
    runButton.disabled = true;
    modelSelect.replaceChildren(new Option(t('cloud.loading'), ''));
    setStatus('cloud.loadingStatus');

    try {
      if (typeof window.miniappsAI?.listModels !== 'function') throw new Error('MODEL_LIST_UNAVAILABLE');
      const available = await window.miniappsAI.listModels({ inputs: ['text'], outputs: ['text'] });
      models = Array.isArray(available)
        ? available.filter(model => model && typeof model.id === 'string' && typeof model.title === 'string')
        : [];
      models.sort((a, b) => a.title.localeCompare(b.title));
      modelSelect.replaceChildren();
      if (!models.length) {
        modelSelect.add(new Option(t('cloud.noModels'), ''));
        modelSelect.disabled = true;
        setStatus('cloud.noModelsStatus');
        return;
      }
      modelSearch.disabled = false;
      output.hidden = true;
      setStatus(renderModelOptions() ? 'cloud.readyStatus' : 'cloud.noMatchesStatus');
    } catch (error) {
      const runtimeMissing = error?.message === 'MODEL_LIST_UNAVAILABLE';
      if (!runtimeMissing) console.error('Cloud model discovery failed', error);
      models = [];
      modelSelect.replaceChildren(new Option(t('cloud.errorOption'), ''));
      modelSelect.disabled = true;
      setStatus(runtimeMissing ? 'cloud.runtimeRequired' : 'cloud.loadError');
    } finally {
      busy = false;
      refreshButton.disabled = false;
      modelSearch.disabled = models.length === 0;
      if (!models.length) {
        modelSelect.disabled = true;
        runButton.disabled = true;
      }
    }
  }

  async function brainstorm() {
    if (busy) return;
    const prompt = input.value.trim();
    if (!prompt) {
      setStatus('cloud.promptRequired');
      input.focus();
      return;
    }
    const modelId = modelSelect.value;
    if (!modelId || !models.some(model => model.id === modelId)) {
      setStatus('cloud.chooseModel');
      return;
    }
    if (typeof window.miniappsAI?.callModel !== 'function') {
      setStatus('cloud.unavailable');
      return;
    }

    busy = true;
    runButton.disabled = true;
    refreshButton.disabled = true;
    modelSelect.disabled = true;
    modelSearch.disabled = true;
    output.hidden = true;
    setStatus('cloud.thinking');
    try {
      const result = await window.miniappsAI.callModel({
        modelId,
        messages: [
          { role: 'system', content: 'You are a practical invention brainstorming partner. Propose one original, plausible concept based on the user idea. In 3 short sentences explain what it is, how it helps, and one important limitation. Do not claim it is tested or technically validated.' },
          { role: 'user', content: prompt }
        ],
        timeoutMs: 45000
      });
      const answer = window.miniappsAI.extractText(result).trim();
      if (!answer) throw new Error('EMPTY_OUTPUT');
      output.textContent = answer;
      output.hidden = false;
      setStatus('cloud.complete');
    } catch (error) {
      console.error('Cloud brainstorm failed', error);
      const message = String(error?.message || '').toLowerCase();
      setStatus(message.includes('credit') ? 'cloud.creditsError' : message.includes('sign') || message.includes('auth') ? 'cloud.signInError' : 'cloud.runError');
    } finally {
      busy = false;
      refreshButton.disabled = false;
      modelSearch.disabled = models.length === 0;
      modelSelect.disabled = !modelSelect.value;
      runButton.disabled = !modelSelect.value;
    }
  }

  if (standaloneSite) showStandalone();
  refreshButton.addEventListener('click', loadModels);
  runButton.addEventListener('click', brainstorm);
  modelSearch.addEventListener('input', () => {
    output.hidden = true;
    setStatus(renderModelOptions() ? 'cloud.readyStatus' : 'cloud.noMatchesStatus');
  });
  modelSelect.addEventListener('change', () => {
    output.hidden = true;
    setStatus('cloud.readyStatus');
  });
  loadModels();
  return { reload: loadModels };
}
