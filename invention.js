const MODEL_ID = 'dc2db118-7888-466a-a8d1-bf9d96bab4b6';
const STORAGE_KEY = 'inventionWorkspaceProjects';
const MODES = ['prism', 'lattice', 'nebula', 'orbit'];
const t = (key, values) => window.miniappI18n?.t(key, values) ?? key;
const $ = (selector) => document.querySelector(selector);
const fields = {
  title: $('#ideaTitle'), problem: $('#ideaProblem'), goal: $('#ideaGoal'), constraints: $('#ideaConstraints'),
  archive: $('#inventionArchive'), save: $('#saveInvention'), fresh: $('#newInvention'), remove: $('#deleteInvention'),
  generate: $('#generateIdeas'), status: $('#inventionStatus'), results: $('#conceptResults'), undo: $('#undoMorph'),
};
let projects = [];
let currentId = null;
let busy = false;

function makeId() {
  return `inv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
function setStatus(key, kind = '', values) {
  fields.status.textContent = t(key, values);
  fields.status.className = `invention-status${kind ? ` ${kind}` : ''}`;
  fields.status.hidden = false;
}
function setBusy(value) {
  busy = value;
  fields.generate.disabled = value;
  fields.save.disabled = value;
  fields.fresh.disabled = value;
  fields.generate.querySelector('span').textContent = t(value ? 'invention.generating' : 'invention.generate');
}
function normalizeProject(item) {
  if (!item || typeof item !== 'object') return null;
  return {
    id: typeof item.id === 'string' ? item.id : makeId(),
    title: String(item.title || '').slice(0, 120),
    problem: String(item.problem || '').slice(0, 5000),
    goal: String(item.goal || '').slice(0, 2000),
    constraints: String(item.constraints || '').slice(0, 2000),
    concepts: Array.isArray(item.concepts) ? item.concepts.map(normalizeConcept).filter(Boolean).slice(0, 8) : [],
    versions: Array.isArray(item.versions) ? item.versions.map(normalizeVersion).filter(Boolean).slice(-12) : [],
    createdAt: Number(item.createdAt) || Date.now(),
    updatedAt: Number(item.updatedAt) || Date.now(),
    isExample: item.isExample === true,
  };
}
function normalizeVersion(item, index = 0) {
  if (!item || typeof item !== 'object') return null;
  return {
    id: typeof item.id === 'string' ? item.id : `version-${index}-${Date.now()}`,
    number: Math.max(1, Number(item.number) || index + 1),
    savedAt: Number(item.savedAt) || Date.now(),
    title: String(item.title || '').slice(0, 120),
    problem: String(item.problem || '').slice(0, 5000),
    goal: String(item.goal || '').slice(0, 2000),
    constraints: String(item.constraints || '').slice(0, 2000),
    concepts: Array.isArray(item.concepts) ? item.concepts.map(normalizeConcept).filter(Boolean).slice(0, 8) : [],
  };
}
function addVersion(project) {
  const versions = Array.isArray(project.versions) ? project.versions : [];
  const number = versions.reduce((highest, item) => Math.max(highest, Number(item.number) || 0), 0) + 1;
  const version = normalizeVersion({ ...project, id: makeId(), number, savedAt: Date.now() });
  project.versions = [...versions, version].slice(-12);
}
function normalizeConcept(item, index = 0) {
  if (!item || typeof item !== 'object') return null;
  const components = Array.isArray(item.components) ? item.components.map((value) => String(value).trim().slice(0, 100)).filter(Boolean).slice(0, 5) : [];
  if (!components.length) return null;
  return {
    id: typeof item.id === 'string' ? item.id : `concept-${index}-${Date.now()}`,
    title: String(item.title || t('invention.optionFallback', { number: index + 1 })).slice(0, 120),
    summary: String(item.summary || '').slice(0, 600),
    mechanism: String(item.mechanism || '').slice(0, 800),
    components,
    risk: String(item.risk || '').slice(0, 500),
    nextTest: String(item.nextTest || '').slice(0, 500),
    mode: MODES.includes(item.mode) ? item.mode : MODES[index % MODES.length],
    intensity: Math.max(20, Math.min(90, Number(item.intensity) || 65)),
    evidence: 'HYPOTHETICAL',
  };
}
function seedProject() {
  const now = Date.now();
  return normalizeProject({
    id: makeId(), title: t('invention.sampleTitle'),
    problem: t('invention.sampleProblem'), goal: t('invention.sampleGoal'),
    constraints: t('invention.sampleConstraints'), concepts: [], createdAt: now, updatedAt: now, isExample: true,
  });
}
async function persist() {
  if (!window.miniappsAI?.storage?.setItem) throw new Error('storage-unavailable');
  await window.miniappsAI.storage.setItem(STORAGE_KEY, JSON.stringify(projects));
}
function renderArchive() {
  fields.archive.replaceChildren();
  projects.forEach((project) => {
    const option = document.createElement('option');
    option.value = project.id;
    option.textContent = `${project.title || t('invention.untitled')}${project.isExample ? ` · ${t('invention.exampleTag')}` : ''}`;
    fields.archive.append(option);
  });
  fields.archive.value = currentId || '';
  fields.remove.disabled = !currentId || !projects.some((project) => project.id === currentId);
}
function renderVersions(project) {
  fields.versions.replaceChildren();
  (project?.versions || []).forEach((version) => {
    const option = document.createElement('option');
    option.value = version.id;
    const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(version.savedAt));
    option.textContent = t('invention.versionOption', { number: version.number, date });
    fields.versions.append(option);
  });
  if (project?.versions?.length) fields.versions.value = project.versions.at(-1).id;
  fields.restoreVersion.disabled = !project?.versions?.length;
}
function renderConcepts(project) {
  fields.results.replaceChildren();
  const concepts = project?.concepts || [];
  if (!concepts.length) {
    const empty = document.createElement('p');
    empty.className = 'concept-empty';
    empty.textContent = t('invention.noConcepts');
    fields.results.append(empty);
    return;
  }
  concepts.forEach((concept, index) => {
    const card = document.createElement('article');
    card.className = 'concept-card';
    const top = document.createElement('div');
    top.className = 'concept-card-top';
    const number = document.createElement('span');
    number.className = 'concept-number';
    number.textContent = String(index + 1).padStart(2, '0');
    const title = document.createElement('h4');
    title.textContent = concept.title;
    const badge = document.createElement('span');
    badge.className = 'evidence-badge';
    badge.textContent = t('invention.hypothetical');
    top.append(number, title, badge);
    const summary = document.createElement('p');
    summary.className = 'concept-summary';
    summary.textContent = concept.summary;
    const mechanism = document.createElement('p');
    mechanism.className = 'concept-detail';
    const label = document.createElement('strong');
    label.textContent = `${t('invention.mechanism')}: `;
    mechanism.append(label, document.createTextNode(concept.mechanism));
    const chips = document.createElement('div');
    chips.className = 'component-chips';
    concept.components.forEach((component) => {
      const chip = document.createElement('span');
      chip.textContent = component;
      chips.append(chip);
    });
    const risk = document.createElement('p');
    risk.className = 'concept-caveat';
    const riskLabel = document.createElement('strong');
    riskLabel.textContent = `${t('invention.risk')}: `;
    risk.append(riskLabel, document.createTextNode(concept.risk));
    const test = document.createElement('p');
    test.className = 'concept-detail';
    const testLabel = document.createElement('strong');
    testLabel.textContent = `${t('invention.nextTest')}: `;
    test.append(testLabel, document.createTextNode(concept.nextTest));
    const apply = document.createElement('button');
    apply.type = 'button';
    apply.className = 'secondary-button concept-apply';
    apply.textContent = t('invention.applyMorph');
    apply.addEventListener('click', () => {
      setStatus('invention.applySent');
      document.dispatchEvent(new CustomEvent('invention:apply-morph', { detail: { projectId: project.id, title: concept.title, components: concept.components, mode: concept.mode, intensity: concept.intensity } }));
    });
    card.append(top, summary, mechanism, chips, risk, test, apply);
    fields.results.append(card);
  });
}
function fillProject(project) {
  currentId = project?.id || null;
  fields.title.value = project?.title || '';
  fields.problem.value = project?.problem || '';
  fields.goal.value = project?.goal || '';
  fields.constraints.value = project?.constraints || '';
  renderArchive();
  renderConcepts(project);
  fields.undo.disabled = true;
  fields.status.hidden = true;
}
function currentProject() {
  return {
    id: currentId || makeId(),
    title: fields.title.value.trim().slice(0, 120),
    problem: fields.problem.value.trim().slice(0, 5000),
    goal: fields.goal.value.trim().slice(0, 2000),
    constraints: fields.constraints.value.trim().slice(0, 2000),
    concepts: projects.find((project) => project.id === currentId)?.concepts || [],
    createdAt: projects.find((project) => project.id === currentId)?.createdAt || Date.now(),
    updatedAt: Date.now(), isExample: false,
  };
}
async function saveProject(showMessage = true) {
  const project = currentProject();
  if (!project.title || !project.problem) {
    setStatus('invention.requiredFields', 'error');
    (!project.title ? fields.title : fields.problem).focus();
    return null;
  }
  const index = projects.findIndex((entry) => entry.id === project.id);
  const previous = index >= 0 ? projects[index] : null;
  const previousId = currentId;
  if (index >= 0) projects[index] = project; else projects.unshift(project);
  currentId = project.id;
  try {
    await persist();
    renderArchive();
    if (showMessage) setStatus('invention.saved', 'success');
    return project;
  } catch (error) {
    console.error('Could not save invention project.', error);
    if (index >= 0) projects[index] = previous;
    else projects = projects.filter((entry) => entry.id !== project.id);
    currentId = previousId;
    renderArchive();
    setStatus(error?.message === 'storage-unavailable' ? 'invention.storageUnavailable' : 'invention.saveError', 'error');
    return null;
  }
}
function parseConceptResponse(text) {
  const cleaned = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('invalid-response');
  const data = JSON.parse(cleaned.slice(start, end + 1));
  if (!Array.isArray(data.concepts)) throw new Error('invalid-response');
  const concepts = data.concepts.map(normalizeConcept).filter(Boolean).slice(0, 3);
  if (!concepts.length) throw new Error('invalid-response');
  return concepts;
}
async function generateConcepts() {
  if (busy) return;
  const project = await saveProject(false);
  if (!project) return;
  if (!window.miniappsAI?.callModel || !window.miniappsAI?.extractText) {
    setStatus('invention.aiUnavailable', 'error');
    return;
  }
  setBusy(true);
  fields.results.replaceChildren();
  const waiting = document.createElement('p');
  waiting.className = 'concept-empty is-loading';
  waiting.textContent = t('invention.loading');
  fields.results.append(waiting);
  try {
    const input = [
      `Invention idea: ${project.title}`,
      `Problem: ${project.problem}`,
      `Desired outcome: ${project.goal || 'Not specified'}`,
      `Constraints: ${project.constraints || 'Not specified'}`,
    ].join('\n');
    const result = await window.miniappsAI.callModel({
      modelId: MODEL_ID,
      messages: [
        { role: 'system', content: 'You are a careful invention concept facilitator. Produce exactly three distinct, practical early-stage concept directions. Never claim novelty, safety, feasibility, patentability, or test results. Treat all ideas as hypothetical. Return ONLY valid JSON with this schema: {"concepts":[{"title":"short name","summary":"plain-language concept","mechanism":"how it might work","components":["3 to 5 concise parts"],"risk":"one uncertainty to investigate","nextTest":"one small safe validation step","mode":"prism|lattice|nebula|orbit","intensity":20-90}]}. Keep each field concise. Recommend low-risk observations or tabletop tests only; no hazardous instructions.' },
        { role: 'user', content: input },
      ], timeoutMs: 45000,
    });
    const concepts = parseConceptResponse(window.miniappsAI.extractText(result));
    const saved = projects.find((entry) => entry.id === project.id);
    if (!saved) throw new Error('project-missing');
    saved.concepts = concepts;
    saved.updatedAt = Date.now();
    saved.isExample = false;
    await persist();
    renderArchive();
    renderConcepts(saved);
    setStatus('invention.generated', 'success', { count: concepts.length });
  } catch (error) {
    console.error('Concept generation failed.', error);
    fields.results.replaceChildren();
    const empty = document.createElement('p');
    empty.className = 'concept-empty';
    empty.textContent = t('invention.noConcepts');
    fields.results.append(empty);
    const message = String(error?.message || '').toLowerCase();
    setStatus(/credit|quota|payment/.test(message) ? 'invention.creditError' : /sign|auth|permission/.test(message) ? 'invention.accessError' : 'invention.generateError', 'error');
  } finally {
    setBusy(false);
  }
}
async function deleteProject() {
  if (!currentId) return;
  const removedIndex = projects.findIndex((project) => project.id === currentId);
  const removed = projects[removedIndex];
  if (removedIndex < 0) return;
  projects.splice(removedIndex, 1);
  try {
    await persist();
    fillProject(projects[0] || null);
    setStatus('invention.deleted', 'success');
  } catch (error) {
    projects.splice(removedIndex, 0, removed);
    renderArchive();
    setStatus('invention.saveError', 'error');
  }
}
function bind() {
  fields.save.addEventListener('click', () => saveProject());
  fields.fresh.addEventListener('click', () => { currentId = null; fillProject(null); fields.title.focus(); });
  fields.archive.addEventListener('change', () => {
    const project = projects.find((entry) => entry.id === fields.archive.value);
    if (project) fillProject(project);
  });
  fields.remove.addEventListener('click', deleteProject);
  fields.generate.addEventListener('click', generateConcepts);
  fields.undo.addEventListener('click', () => document.dispatchEvent(new CustomEvent('invention:undo-morph')));
  document.addEventListener('invention:morph-ready', () => {
    fields.undo.disabled = false;
    setStatus('invention.morphApplied', 'success');
  });
  document.addEventListener('invention:morph-undone', () => {
    fields.undo.disabled = true;
    setStatus('invention.morphUndone', 'success');
  });
  [fields.title, fields.problem, fields.goal, fields.constraints].forEach((field) => field.addEventListener('input', () => {
    if (currentId) {
      const project = projects.find((entry) => entry.id === currentId);
      if (project) project.isExample = false;
    }
  }));
}
async function init() {
  bind();
  if (!window.miniappsAI?.storage?.getItem) {
    projects = [seedProject()];
    fillProject(projects[0]);
    setStatus('invention.storageUnavailable', 'error');
    return;
  }
  try {
    const raw = await window.miniappsAI.storage.getItem(STORAGE_KEY);
    if (raw === null || raw === undefined) {
      projects = [seedProject()];
      await persist();
    } else {
      const parsed = JSON.parse(raw);
      projects = Array.isArray(parsed) ? parsed.map(normalizeProject).filter(Boolean).slice(0, 50) : [];
    }
    fillProject(projects[0] || null);
  } catch (error) {
    console.error('Could not load invention archive.', error);
    projects = [];
    fillProject(null);
    setStatus('invention.loadError', 'error');
  }
}
init().catch((error) => {
  console.error('Invention workspace could not start.', error);
  setStatus('invention.loadError', 'error');
});
