(() => {
  const views = {
    studio: document.querySelector('#studioView'),
    gallery: document.querySelector('#galleryView'),
    connect: document.querySelector('#connectView')
  };
  const tabs = [...document.querySelectorAll('.nav-item[data-view]')];

  function showView(name) {
    if (!Object.hasOwn(views, name) || !views[name]) return;
    Object.entries(views).forEach(([key, view]) => {
      const active = key === name;
      view.hidden = !active;
      view.classList.toggle('active', active);
    });
    tabs.forEach(tab => {
      const active = tab.dataset.view === name;
      tab.classList.toggle('selected', active);
      if (active) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    });
  }

  document.addEventListener('click', event => {
    const tab = event.target.closest('.nav-item[data-view]');
    if (tab) {
      event.preventDefault();
      showView(tab.dataset.view);
      return;
    }
    const studioLink = event.target.closest('[data-go-studio], [data-view-link="studio"]');
    if (studioLink) {
      event.preventDefault();
      showView('studio');
    }
  });
})();
