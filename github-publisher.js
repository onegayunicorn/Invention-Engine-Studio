const API = 'https://api.github.com';
const OWNER = 'onegayunicorn';
const REPO = 'Invention-Engine-Studio';
const BRANCH = 'main';
const FILES = ['index.html', 'styles.css', 'main.js', 'visualizer.js', 'navigation.js', 'offline-assistant.js', 'cloud-assistant.js', 'github-publisher.js', 'service-worker.js', 'manifest.json', 'icon.svg', 'README.md', 'locales/en.json'];

function encodeBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

export function setupGithubPublisher({ tokenInput, pushButton, pagesButton, status, t, getToken }) {
  let busy = false;
  async function api(path, token, options = {}) {
    const response = await fetch(`${API}${path}`, {
      ...options,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers
      }
    });
    const body = response.status === 204 ? null : await response.json().catch(() => null);
    if (!response.ok) throw new Error(body?.message || `HTTP_${response.status}`);
    return body;
  }

  async function publish() {
    if (busy) return;
    const token = getToken() || tokenInput.value.trim();
    if (!token) {
      status.textContent = t('publish.tokenRequired');
      return;
    }
    busy = true;
    pushButton.disabled = true;
    pagesButton.disabled = true;
    status.textContent = t('publish.readingFiles');
    try {
      const repo = await api(`/repos/${OWNER}/${REPO}`, token);
      const ref = await api(`/repos/${OWNER}/${REPO}/git/ref/heads/${BRANCH}`, token);
      const parent = await api(`/repos/${OWNER}/${REPO}/git/commits/${ref.object.sha}`, token);
      const entries = await Promise.all(FILES.map(async path => {
        const response = await fetch(new URL(path, document.baseURI));
        if (!response.ok) throw new Error(`FILE_${path}`);
        const content = await response.text();
        const blob = await api(`/repos/${OWNER}/${REPO}/git/blobs`, token, {
          method: 'POST', body: JSON.stringify({ content: encodeBase64(content), encoding: 'base64' })
        });
        return { path, mode: '100644', type: 'blob', sha: blob.sha };
      }));
      status.textContent = t('publish.committing');
      const tree = await api(`/repos/${OWNER}/${REPO}/git/trees`, token, {
        method: 'POST', body: JSON.stringify({ base_tree: parent.tree.sha, tree: entries })
      });
      const commit = await api(`/repos/${OWNER}/${REPO}/git/commits`, token, {
        method: 'POST', body: JSON.stringify({ message: 'Publish Invention Engine Studio PWA', tree: tree.sha, parents: [ref.object.sha] })
      });
      await api(`/repos/${OWNER}/${REPO}/git/refs/heads/${BRANCH}`, token, {
        method: 'PATCH', body: JSON.stringify({ sha: commit.sha, force: false })
      });
      status.textContent = t('publish.success', { url: repo.html_url });
      tokenInput.value = '';
      return true;
    } catch (error) {
      console.error('GitHub publish failed', error);
      status.textContent = /401|403|404|409|422/.test(error.message) ? t('publish.permissionError') : t('publish.failure');
      return false;
    } finally {
      busy = false;
      pushButton.disabled = false;
      pagesButton.disabled = false;
    }
  }

  async function enablePages() {
    if (busy) return;
    const token = getToken() || tokenInput.value.trim();
    if (!token) {
      status.textContent = t('publish.tokenRequired');
      return;
    }
    busy = true;
    pushButton.disabled = true;
    pagesButton.disabled = true;
    status.textContent = t('publish.pagesStarting');
    try {
      let pages;
      try {
        pages = await api(`/repos/${OWNER}/${REPO}/pages`, token);
        if (pages?.source?.branch !== BRANCH || pages?.source?.path !== '/') {
          pages = await api(`/repos/${OWNER}/${REPO}/pages`, token, {
            method: 'PUT', body: JSON.stringify({ source: { branch: BRANCH, path: '/' } })
          });
        }
      } catch (error) {
        if (!/404/.test(error.message)) throw error;
        pages = await api(`/repos/${OWNER}/${REPO}/pages`, token, {
          method: 'POST', body: JSON.stringify({ source: { branch: BRANCH, path: '/' } })
        });
      }
      status.textContent = t('publish.pagesSuccess', { url: pages?.html_url || `https://${OWNER}.github.io/${REPO}/` });
    } catch (error) {
      console.error('GitHub Pages setup failed', error);
      status.textContent = t('publish.pagesError');
    } finally {
      busy = false;
      pushButton.disabled = false;
      pagesButton.disabled = false;
    }
  }

  pushButton.addEventListener('click', publish);
  pagesButton.addEventListener('click', enablePages);
}
