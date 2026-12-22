'use strict';
window.PWA = (() => {
  const storageKey = name => name + ':' + location.pathname.replace(/index\.html$/, '');
  // Date inputs use the device's calendar day, even across UTC midnight.
  function localDay(date = new Date()) {
    if (!Number.isFinite(date.getTime()) || date.getFullYear() < 1) throw new RangeError('Invalid calendar date');
    const year = String(date.getFullYear()).padStart(4, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return [year, month, day].join('-');
  }

  let timer;
  function toast(message) {
    const status = document.querySelector('#toast');
    status.textContent = message;
    clearTimeout(timer);
    timer = setTimeout(() => { status.textContent = ''; }, 2800);
  }

  function navigation(tabs, icon = () => '') {
    const route = location.hash.slice(1);
    const page = tabs.includes(route) ? route : tabs[0];
    const nav = document.querySelector('nav');
    nav.replaceChildren(...tabs.map(id => {
      const link = document.createElement('a');
      link.href = '#' + id;
      if (id === page) {
        link.className = 'selected';
        link.setAttribute('aria-current', 'page');
      }
      link.innerHTML = icon(id);
      link.append(id[0].toUpperCase() + id.slice(1));
      return link;
    }));
    return page;
  }

  async function install(script = './sw.js') {
    if (!('serviceWorker' in navigator)) return;
    let controlled = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (controlled) location.reload();
      controlled = true;
    });
    const reg = await navigator.serviceWorker.register(script, {updateViaCache:'none'});
    function notify() {
      if (!reg.waiting || !navigator.serviceWorker.controller) return;
      const banner = document.querySelector('aside');
      const reload = document.createElement('button');
      reload.dataset.action = 'update';
      reload.textContent = 'Reload now';
      reload.onclick = () => reg.waiting?.postMessage('activate');
      banner.replaceChildren('Update available ', reload);
      banner.hidden = false;
    }
    function watch() {
      reg.installing?.addEventListener('statechange', notify);
      notify();
    }
    watch();
    reg.addEventListener('updatefound', watch);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        reg.update().catch(() => {});
        notify();
      }
    });
  }
  return {storageKey, localDay, toast, navigation, install};
})();
