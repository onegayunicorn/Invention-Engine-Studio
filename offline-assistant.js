const MODEL_OPTIONS = {
  'onnx-community/SmolLM2-135M-Instruct-ONNX': 'SmolLM2 · 135M (smaller download)',
  'onnx-community/SmolLM2-360M-Instruct-ONNX': 'SmolLM2 · 360M (richer ideas)'
};

export function setupOfflineAssistant({ t, input, modelSelect, downloadButton, runButton, useButton, output, status }) {
  const pipelines = new Map();
  let latestText = '';
  let busy = false;

  function setStatus(key, values) {
    status.textContent = t(key, values);
  }

  async function loadModel() {
    const modelId = modelSelect.value;
    if (pipelines.has(modelId)) return pipelines.get(modelId);
    setStatus('offline.loadingLibrary');
    try {
      const { env, pipeline } = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2');
      env.useBrowserCache = true;
      env.allowRemoteModels = true;
      setStatus('offline.downloading');
      const instance = await pipeline('text-generation', modelId, {
        dtype: 'q4',
        progress_callback: progress => {
          if (progress?.status === 'progress' && Number.isFinite(progress.progress)) {
            setStatus('offline.downloadProgress', { percent: Math.round(progress.progress) });
          } else if (progress?.status === 'downloading') {
            setStatus('offline.downloading');
          }
        }
      });
      pipelines.set(modelId, instance);
      setStatus('offline.ready');
      return instance;
    } catch (error) {
      console.error('Offline model setup failed', error);
      throw error;
    }
  }

  async function withBusy(button, action) {
    if (busy) return;
    busy = true;
    downloadButton.disabled = true;
    runButton.disabled = true;
    button.setAttribute('aria-busy', 'true');
    try {
      await action();
    } catch (error) {
      const details = String(error?.message || error || '').toLowerCase();
      if (/401|403|unauthori[sz]ed|forbidden|gated|access denied/.test(details)) {
        setStatus('offline.accessError');
      } else if (!navigator.onLine) {
        setStatus('offline.networkNeeded');
      } else {
        setStatus('offline.modelError');
      }
    } finally {
      busy = false;
      downloadButton.disabled = false;
      runButton.disabled = false;
      button.removeAttribute('aria-busy');
    }
  }

  downloadButton.addEventListener('click', () => withBusy(downloadButton, async () => {
    await loadModel();
    setStatus('offline.ready');
  }));

  runButton.addEventListener('click', () => withBusy(runButton, async () => {
    const prompt = input.value.trim();
    if (!prompt) {
      setStatus('offline.promptRequired');
      input.focus();
      return;
    }
    const model = await loadModel();
    setStatus('offline.thinking');
    const result = await model(
      `You are a practical invention brainstorming assistant. Suggest one original, plausible concept based on the user's idea. Reply in 3 short sentences: what it is, how it helps, and one important limitation. Do not claim it is tested or technically validated.\nUser idea: ${prompt}\nConcept:`,
      { max_new_tokens: 110, do_sample: true, temperature: 0.7, repetition_penalty: 1.15 }
    );
    const generated = result?.[0]?.generated_text;
    if (typeof generated !== 'string') throw new Error('EMPTY_OUTPUT');
    latestText = generated.split('Concept:').pop().trim();
    if (!latestText) throw new Error('EMPTY_OUTPUT');
    output.textContent = latestText;
    output.hidden = false;
    useButton.hidden = false;
    setStatus('offline.complete');
  }));

  useButton.addEventListener('click', () => {
    if (!latestText) return;
    input.value = `${input.value.trim()}\n\nOffline brainstorm: ${latestText}`.trim().slice(0, 500);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    setStatus('offline.added');
  });

  modelSelect.addEventListener('change', () => {
    output.hidden = true;
    useButton.hidden = true;
    setStatus('offline.firstDownload');
  });

  return { modelOptions: MODEL_OPTIONS };
}
