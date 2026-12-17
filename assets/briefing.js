(() => {
  'use strict';
  const info = document.querySelector('.build-info');
  if (info) {
    document.addEventListener('click', event => {
      if (!info.contains(event.target)) info.open = false;
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && info.open) {
        info.open = false;
        info.querySelector('summary').focus();
      }
    });
  }
  const tabs = document.querySelector('.tabs');
  const current = tabs.querySelector('[aria-current]');
  if (current && tabs.scrollWidth > tabs.clientWidth)
    tabs.scrollLeft = current.offsetLeft - tabs.offsetLeft - 24;

  const incidentNav = document.querySelector('.incident-tools nav');
  if (incidentNav) {
    const items = [...document.querySelectorAll('.incident')];
    const expand = document.getElementById('expand-all');
    function syncExpand() {
      const open = items.every(item => item.open);
      expand.textContent = open ? '全部收起' : '全部展开';
      expand.setAttribute('aria-expanded', String(open));
    }
    function syncSection() {
      const target = document.getElementById(location.hash.slice(1));
      const archived = document.getElementById('archive').contains(target);
      document.getElementById('recent').hidden = archived;
      document.getElementById('archive').hidden = !archived;
      for (const link of incidentNav.children) {
        if ((link.hash === '#archive') === archived) link.setAttribute('aria-current','page');
        else link.removeAttribute('aria-current');
      }
      if (!target || target.id === 'recent' || target.id === 'archive') window.scrollTo(0, 0);
      else target.scrollIntoView();
    }
    expand.addEventListener('click', () => {
      const open = !items.every(item => item.open);
      for (const item of items) item.open = open;
      syncExpand();
    });
    for (const item of items) item.addEventListener('toggle', syncExpand);
    window.addEventListener('hashchange', syncSection);
    syncSection();
  }
})();
