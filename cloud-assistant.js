export function setupCloudAssistant({ t, input, modelSelect, modelSearch, freeOnlyToggle, refreshButton, runButton, output, status }) {
  let models = [];
  let busy = false;
  const standaloneSite = typeof location !== 'undefined' && location.hostname.endsWith('github.io');

  function setStatus(key) {
    status.textContent = t(key);
  }

  function showStandalone() {
    models = [];
    modelSelect.replaceChildren(new Option(t('cloud.standaloneOption'), ''));
    modelSelect.disabled = true;
    modelSearch.disabled = true;
    freeOnlyToggle.disabled = true;
    runButton.disabled = true;
    refreshButton.disabled = true;
    output.hidden = true;
    setStatus('cloud.runtimeRequired');
  }

  function costLabel(model) {
    if (model.costKind === 'free') return t('cloud.freeOption', { name: model.title });
    if (model.costKind === 'credits') {
      const credits = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(model.estimatedCostPerRun);
      return t('cloud.creditOption', { name: model.title, credits });
    }
    return t('cloud.unknownOption', { name: model.title });
  }

  function renderModelOptions() {
    const query = modelSearch.value.trim().toLowerCase();
    const showFreeOnly = freeOnlyToggle.checked;
    const filtered = models.filter(model => {
      const matchesSearch = `${model.title} ${model.capabilitySummary || ''}`.toLowerCase().includes(query);
      return matchesSearch && (!showFreeOnly || model.costKind === 'free');
    });
    const previous = modelSelect.value;
    modelSelect.replaceChildren();
    if (!filtered.length) {
      const emptyKey = showFreeOnly && !models.some(model => model.costKind === 'free') ? 'cloud.noFreeModels' : 'cloud.noMatches';
      modelSelect.add(new Option(t(emptyKey), ''));
      modelSelect.disabled = true;
      runButton.disabled = true;
      return false;
    }

    const groups = [
      { kind: 'free', label: t('cloud.freeGroup') },
      { kind: 'credits', label: t('cloud.creditGroup') },
      { kind: 'unknown', label: t('cloud.unknownGroup') }
    ];
    groups.forEach(group => {
      const entries = filtered.filter(model => model.costKind === group.kind);
      if (!entries.length) return;
      const optgroup = document.createElement('optgroup');
      optgroup.label = group.label;
      entries.forEach(model => optgroup.append(new Option(costLabel(model), model.id)));
      modelSelect.append(optgroup);
    });
    modelSelect.value = filtered.some(model => model.id === previous) ? previous : filtered[0].id;
    modelSelect.disabled = false;
    runButton.disabled = false;
    return true;
  }

  async function addCostEstimates(available) {
    const results = new Array(available.length);
    let nextIndex = 0;
    const worker = async () => {
      while (nextIndex < available.length) {
        const index = nextIndex++;
        const model = available[index];
        let details = null;
        try {
          if (typeof window.miniappsAI?.getModel === 'function') details = await window.miniappsAI.getModel(model.id);
        } catch (error) {
          console.info('Pricing estimate is unavailable for a cloud model.', error);
        }
        const estimate = details?.estimatedCostPerRun;
        const hasEstimate = estimate !== null && estimate !== undefined && Number.isFinite(Number(estimate)) && Number(estimate) >= 0;
        const rates = Array.isArray(details?.pricingRates) ? details.pricingRates : [];
        const confirmedFree = (hasEstimate && Number(estimate) === 0) || (!hasEstimate && rates.length > 0 && rates.every(rate => Number(rate?.credits) === 0));
        results[index] = {
          ...model,
          costKind: confirmedFree ? 'free' : hasEstimate && Number(estimate) > 0 ? 'credits' : 'unknown',
          estimatedCostPerRun: hasEstimate ? Number(estimate) : null
        };
      }
    };
    await Promise.all(Array.from({ length: Math.min(5, available.length) }, worker));
    return results;
  }

  async function loadModels() {
    if (standaloneSite) { showStandalone(); return; }
    if (busy) return;
    busy = true;
    refreshButton.disabled = true;
    modelSelect.disabled = true;
    modelSearch.disabled = true;
    freeOnlyToggle.disabled = true;
    runButton.disabled = true;
    modelSelect.replaceChildren(new Option(t('cloud.loading'), ''));
    setStatus('cloud.loadingStatus');

    try {
      if (typeof window.miniappsAI?.listModels !== 'function') throw new Error('MODEL_LIST_UNAVAILABLE');
      const available = await window.miniappsAI.listModels({ inputs: ['text'], outputs: ['text'] });
      const valid = Array.isArray(available)
        ? available.filter(model => model && typeof model.id === 'string' && typeof model.title === 'string')
        : [];
      if (!valid.length) {
        models = [];
        modelSelect.replaceChildren(new Option(t('cloud.noModels'), ''));
        modelSelect.disabled = true;
        setStatus('cloud.noModelsStatus');
        return;
      }
      models = await addCostEstimates(valid);
      models.sort((a, b) => {
        const rank = { free: 0, credits: 1, unknown: 2 };
        return rank[a.costKind] - rank[b.costKind] || a.title.localeCompare(b.title);
      });
      modelSearch.disabled = false;
      freeOnlyToggle.disabled = false;
      output.hidden = true;
      const rendered = renderModelOptions();
      if (rendered) setStatus(freeOnlyToggle.checked ? 'cloud.freeReadyStatus' : 'cloud.readyStatus');
      else setStatus(freeOnlyToggle.checked && !models.some(model => model.costKind === 'free') ? 'cloud.noFreeStatus' : 'cloud.noMatchesStatus');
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
      freeOnlyToggle.disabled = models.length === 0;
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
    freeOnlyToggle.disabled = true;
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
      freeOnlyToggle.disabled = models.length === 0;
      modelSelect.disabled = !modelSelect.value;
      runButton.disabled = !modelSelect.value;
    }
  }

  if (standaloneSite) showStandalone();
  refreshButton.addEventListener('click', loadModels);
  runButton.addEventListener('click', brainstorm);
  modelSearch.addEventListener('input', () => {
    output.hidden = true;
    const rendered = renderModelOptions();
    setStatus(rendered ? (freeOnlyToggle.checked ? 'cloud.freeReadyStatus' : 'cloud.readyStatus') : freeOnlyToggle.checked && !models.some(model => model.costKind === 'free') ? 'cloud.noFreeStatus' : 'cloud.noMatchesStatus');
  });
  freeOnlyToggle.addEventListener('change', () => {
    output.hidden = true;
    const rendered = renderModelOptions();
    setStatus(rendered ? (freeOnlyToggle.checked ? 'cloud.freeReadyStatus' : 'cloud.readyStatus') : freeOnlyToggle.checked && !models.some(model => model.costKind === 'free') ? 'cloud.noFreeStatus' : 'cloud.noMatchesStatus');
  });
  modelSelect.addEventListener('change', () => {
    output.hidden = true;
    setStatus(freeOnlyToggle.checked ? 'cloud.freeReadyStatus' : 'cloud.readyStatus');
  });
  loadModels();
  return { reload: loadModels };
}
