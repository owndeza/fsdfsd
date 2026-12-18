const box = document.querySelector('#enabled');
chrome.storage.local.get({enabled: true}).then(v => {box.checked = v.enabled;});
box.addEventListener('change', () => chrome.storage.local.set({enabled: box.checked}));
