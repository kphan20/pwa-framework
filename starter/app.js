'use strict';
PWA.install().catch(() => PWA.toast('Offline installation unavailable'));
const storage = PWA.storage.local();
const key = PWA.storageKey('notes:v1');
const main = document.querySelector('main');

async function render() {
  const page = PWA.navigation(['notes', 'about']);
  if (page === 'about') {
    main.innerHTML = '<h1>About</h1><p class="stack">Your note stays in this browser.</p>';
    return;
  }
  main.innerHTML = '<h1>Notes</h1><div class="stack"><label>My note<textarea rows="8"></textarea></label><button class="primary">Save note</button></div>';
  const note = main.querySelector('textarea');
  note.value = await storage.get(key) || '';
  main.querySelector('button').onclick = async () => {
    try {
      await storage.set(key, note.value);
      PWA.toast('Saved on this device');
    } catch { PWA.toast('Storage unavailable'); }
  };
}
window.addEventListener('hashchange', render);
render();
