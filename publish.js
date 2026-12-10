const t = (key, values) => window.miniappI18n?.t(key, values) ?? key;
const $ = (selector, root = document) => root.querySelector(selector);
const REPO = 'https://api.github.com/repos/onegayunicorn/Invention-Engine-Studio';
const REPO_URL = 'https://github.com/onegayunicorn/Invention-Engine-Studio';
const PAGES_URL = 'https://onegayunicorn.github.io/Invention-Engine-Studio/';
const BRANCH = 'Invention-Engine-suite';
const FILES = [
  'index.html', 'styles.css', 'main.js', 'morph.js', 'invention.js', 'background.js',
  'background.css', 'emblem-forge.js', 'emblem-forge.css', 'publish.css', 'emblem-document-v1.schema.json',
  'locales/en.json', 'miniapp.i18n.json', 'publish.js', 'manifest.webmanifest',
  'service-worker.js', 'app-icon.svg',
];
let token = '';
let deferredInstall = null;

function status(element, key, values, kind = '') {
  if (!element) return;
  element.textContent = t(key, values);
  element.className = `publish-status${kind ? ` ${kind}` : ''}`;
  element.hidden = false;
}
function setSession(isReady) {
  $('#githubLoginForm').hidden = isReady;
  $('#githubSession').hidden = !isReady;
  $('#githubPushButton').disabled = !isReady;
  $('#githubLogoutButton').hidden = !isReady;
}
async function github(path, options = {}) {
  const response = await fetch(`${REPO}${path}`, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(options.headers || {}),
    },
  });
  let body = null;
  try { body = await response.json(); } catch { body = null; }
  if (!response.ok) {
    const error = new Error(body?.message || `GitHub request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return body;
}
function friendlyError(error) {
  if (error?.status === 401) return t('publish.authInvalid');
  if (error?.status === 403) return t('publish.permissionError');
  if (error?.status === 404) return t('publish.repoMissing');
  if (error?.status === 409 || error?.status === 422) return t('publish.branchConflict');
  return t('publish.networkError');
}
async function login(event) {
  event.preventDefault();
  const input = $('#githubToken');
  const candidate = input.value.trim();
  const message = $('#githubAuthStatus');
  if (!candidate) { status(message, 'publish.tokenRequired', null, 'is-error'); input.focus(); return; }
  const button = $('#githubLoginButton');
  button.disabled = true;
  status(message, 'publish.checkingAccess');
  token = candidate;
  try {
    const repo = await github('');
    if (repo?.full_name?.toLowerCase() !== 'onegayunicorn/invention-engine-studio') throw new Error('Repository did not match.');
    input.value = '';
    setSession(true);
    status($('#githubSessionStatus'), 'publish.accessReady', { repository: repo.full_name }, 'is-success');
    status(message, 'publish.loginSuccess', null, 'is-success');
  } catch (error) {
    token = '';
    input.value = '';
    status(message, friendlyError(error), null, 'is-error');
  } finally {
    button.disabled = false;
  }
}
function logout() {
  token = '';
  $('#githubToken').value = '';
  setSession(false);
  $('#githubAuthStatus').hidden = true;
  $('#githubPushStatus').hidden = true;
}
async function readAppFiles() {
  const entries = await Promise.all(FILES.map(async (path) => {
    const response = await fetch(new URL(path, document.baseURI), { cache: 'no-store' });
    if (!response.ok) throw new Error(`Could not read ${path}.`);
    return { path, mode: '100644', type: 'blob', content: await response.text() };
  }));
  return entries;
}
async function pushApp() {
  const message = $('#githubPushStatus');
  const button = $('#githubPushButton');
  if (!token) { status(message, 'publish.loginFirst', null, 'is-error'); return; }
  if (!window.confirm(t('publish.confirmPush', { count: FILES.length, branch: BRANCH }))) return;
  button.disabled = true;
  $('#githubLogoutButton').disabled = true;
  status(message, 'publish.readingFiles', { count: FILES.length });
  try {
    const [repo, entries] = await Promise.all([github(''), readAppFiles()]);
    let baseRef;
    let branchExists = true;
    try {
      baseRef = await github(`/git/ref/heads/${encodeURIComponent(BRANCH)}`);
    } catch (error) {
      if (error.status !== 404) throw error;
      branchExists = false;
      baseRef = await github(`/git/ref/heads/${encodeURIComponent(repo.default_branch)}`);
    }
    const parentSha = baseRef.object.sha;
    const baseCommit = await github(`/git/commits/${encodeURIComponent(parentSha)}`);
    status(message, 'publish.uploading', { count: entries.length, branch: BRANCH });
    const tree = await github('/git/trees', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ base_tree: baseCommit.tree.sha, tree: entries }),
    });
    const commit = await github('/git/commits', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: t('publish.commitMessage'), tree: tree.sha, parents: [parentSha] }),
    });
    if (branchExists) {
      await github(`/git/refs/heads/${encodeURIComponent(BRANCH)}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sha: commit.sha, force: false }),
      });
    } else {
      await github('/git/refs', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ref: `refs/heads/${BRANCH}`, sha: commit.sha }),
      });
    }
    status(message, 'publish.pushSuccess', { count: entries.length, branch: BRANCH }, 'is-success');
    const link = $('#githubCommitLink');
    link.href = `${REPO_URL}/commit/${commit.sha}`;
    link.hidden = false;
  } catch (error) {
    console.error('GitHub publishing failed.', error);
    status(message, friendlyError(error), null, 'is-error');
  } finally {
    button.disabled = !token;
    $('#githubLogoutButton').disabled = !token;
  }
}
function handleInstallPrompt(event) {
  event.preventDefault();
  deferredInstall = event;
  $('#pwaInstallButton').disabled = false;
  status($('#pwaStatus'), 'publish.installReady');
}
async function installPwa() {
  const message = $('#pwaStatus');
  if (deferredInstall) {
    try {
      deferredInstall.prompt();
      const choice = await deferredInstall.userChoice;
      status(message, choice?.outcome === 'accepted' ? 'publish.installAccepted' : 'publish.installDismissed', null, choice?.outcome === 'accepted' ? 'is-success' : '');
    } catch {
      status(message, 'publish.installFallback', null, 'is-error');
    } finally {
      deferredInstall = null;
      $('#pwaInstallButton').disabled = true;
    }
    return;
  }
  status(message, window.matchMedia('(display-mode: standalone)').matches ? 'publish.alreadyInstalled' : 'publish.installFallback');
}
function registerPwa() {
  if (!('serviceWorker' in navigator) || location.protocol !== 'https:' || window.top !== window.self) {
    status($('#pwaStatus'), 'publish.hostRequired');
    return;
  }
  navigator.serviceWorker.register(new URL('service-worker.js', document.baseURI), { scope: new URL('./', document.baseURI).pathname })
    .then(() => status($('#pwaStatus'), 'publish.pwaReady', null, 'is-success'))
    .catch((error) => {
      console.warn('PWA offline support is not available in this host.', error);
      status($('#pwaStatus'), 'publish.pwaUnavailable');
    });
}
function initPublish() {
  if (!$('#publishPage')) return;
  $('#githubLoginForm').addEventListener('submit', login);
  $('#githubLogoutButton').addEventListener('click', logout);
  $('#githubPushButton').addEventListener('click', pushApp);
  $('#pwaInstallButton').addEventListener('click', installPwa);
  window.addEventListener('beforeinstallprompt', handleInstallPrompt);
  window.addEventListener('appinstalled', () => status($('#pwaStatus'), 'publish.installAccepted', null, 'is-success'));
  $('#githubToken').addEventListener('input', () => { $('#githubAuthStatus').hidden = true; });
  $('#githubPushButton').disabled = true;
  $('#pwaInstallButton').disabled = false;
  const repoLink = $('#githubRepoLink');
  repoLink.href = REPO_URL;
  registerPwa();
}
initPublish();
