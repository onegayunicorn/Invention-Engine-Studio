# Invention Engine Studio

A mobile-friendly invention visualization studio by **One Gay Unicorn**. Turn a short idea into a concept render, explore it in an animated particle scene, and save or export the result.

- **Launch:** https://onegayunicorn.github.io/Invention-Engine-Studio/
- **Repository:** https://github.com/onegayunicorn/Invention-Engine-Studio
- **Creator:** https://github.com/onegayunicorn

## Features

- AI-generated invention concept images with selectable visual styles.
- Animated particle visualizer with Orbit, Field, Blueprint, and Focus modes; drag to rotate and scroll or pinch to zoom.
- Stable invention IDs and prompt analysis for detected domains and word count.
- Gallery for saved concept renders, plus download, share, and fullscreen actions.
- Browser-local idea assistant with downloadable SmolLM2 model choices.
- Cloud brainstorming with a searchable live picker for text models available to the current account; access and credit cost vary by model and account.
- Installable Progressive Web App (PWA), app emblem, and cached app shell.
- Optional GitHub token verification and publishing controls.

## Use the studio

1. Open the launch page and enter an invention idea in the prompt field.
2. Choose a visual style and select **Generate Image**. Image generation may require network access, sign-in, and platform credits.
3. Explore the result in the visualizer. Use the mode controls to change the scene; drag to rotate and use a mouse wheel or touch pinch to zoom.
4. Save renders in the Gallery. Use the stage controls to download, share, or view the image fullscreen.
5. For a private, on-device brainstorm, choose a model in **Brainstorm offline**, download it while connected, then run the assistant. Model files use browser storage and may need to be downloaded again.
6. For cloud brainstorming, choose **REFRESH MODELS**, select any text model available to your account, and run **BRAINSTORM ONLINE**. This sends the idea to the selected model; sign-in or credits may be required.

## Install the PWA

Open the launch page over HTTPS in a supported browser and choose **Install app** or **Add to Home Screen**. If the in-app install button is not offered, use the browser menu. The service worker caches the app shell for repeat visits; online image generation and first-time model downloads still need network access.

## Run locally

The project is a static web app. Serve the repository from a local HTTP server rather than opening `index.html` as a `file://` URL; module imports and the service worker require an HTTP(S) origin. For example, with Python installed:

```sh
python -m http.server 8000
```

Then open `http://localhost:8000/`. The app uses browser APIs and the Miniapps AI runtime for hosted image generation. The offline assistant loads its runtime/model only when requested.

## Publish with GitHub Pages

The Connect screen can publish the app files to this repository and configure GitHub Pages:

1. Create a GitHub fine-grained personal access token with access to this repository. Grant **Contents: read and write** to push a commit; grant **Pages: read and write** to configure Pages.
2. In the app, open **Connect**, paste the token, and verify it.
3. Choose **Push Files + Commit**, then **Enable Pages**. Publishing creates a commit on the `main` branch; Pages deployment may take a few minutes.
4. Visit https://onegayunicorn.github.io/Invention-Engine-Studio/ after deployment.

The app uses the token only in the current open session and does not save it to app storage. Treat tokens as secrets, grant only the permissions needed, and revoke the token in GitHub when it is no longer needed. GitHub API calls and Pages deployment require network access and repository permissions.

## Troubleshooting

- **Tabs do not switch:** reload the published page after the latest deployment. The Studio, Gallery, and Connect navigation is handled by `navigation.js`; ensure that file is present in the deployed repository alongside `index.html`.
- **An old version keeps appearing:** close and reopen the page or refresh it after Pages finishes deploying. The service worker updates cached app files when it can reach the network; clearing the site cache can help if a stale copy persists.
- **Install option is missing:** use HTTPS and a supported browser, then check the browser menu for Install or Add to Home Screen.
- **Offline model will not download:** the first download needs internet access and enough free browser storage. Try the smaller model or clear unused site data, then retry.
- **Image generation fails:** check network access, sign-in, and available platform credits, then try a shorter or different prompt.
- **Cloud AI or image render is unavailable on GitHub Pages:** the Miniapps AI runtime (`window.miniappsAI`) is only injected when the app runs inside Miniapps. A standalone GitHub Pages copy has no runtime, so the cloud picker shows a runtime notice and image generation is disabled. The browser-local assistant, gallery (saved in browser storage on that site), visualizer, and PWA still work. Use the Miniapps-hosted app for cloud models and image renders.
- **GitHub publishing fails:** confirm the token is valid, has access to this repository, and includes the required Contents or Pages permissions for the selected action.

## Project files

- `index.html` — studio layout and controls.
- `styles.css` — responsive visual design.
- `main.js` — image generation, gallery, and app interactions.
- `visualizer.js` — animated stage, visualization modes, rotation, zoom, theme, and fullscreen controls.
- `navigation.js` — independent bottom-tab and studio navigation.
- `offline-assistant.js` — local model download and brainstorming workflow.
- `cloud-assistant.js` — runtime discovery and selected-model cloud brainstorming.
- `github-publisher.js` — GitHub commit and Pages setup actions.
- `service-worker.js`, `manifest.json`, and `icon.svg` — PWA installation and app-shell caching.
- `locales/en.json` — English interface strings.
