'use strict';

const gate = document.getElementById('gate');
const map = document.getElementById('landscape');
const form = document.getElementById('unlock');
const input = document.getElementById('access');
const message = document.getElementById('status');
const heading = document.title;
const short = document.body.dataset.page === 'shortlist';
const context = short ? 'retold-shortlist/v1' : 'retold-landscape/v1';
const dataFile = (short ? './shortlist.bin' : './landscape.bin') + '?v=' + document.body.dataset.revision;
const destination = new URL(short ? '../' : 'shortlist/', location.href);

// The sandbox cannot read the key or choose an arbitrary navigation target.
window.addEventListener('message', event => {
  if (event.source !== map.contentWindow || event.origin !== 'null' ||
      event.data !== 'retold:change-page' || map.hidden) return;
  const key = new URLSearchParams(location.hash.slice(1)).get('key');
  if (!key || !/^[A-Za-z0-9_-]{43}$/.test(key)) return;
  destination.hash = 'key=' + key;
  location.assign(destination.href);
});
let attempt = 0;

function showForm(text, error = false) {
  message.textContent = text;
  message.classList.toggle('error', error);
  gate.hidden = false;
  form.hidden = false;
}

async function openMap(encoded) {
  const current = ++attempt;
  map.hidden = true;
  map.onload = null;
  map.removeAttribute('srcdoc');
  document.title = heading;
  if (!encoded) {
    showForm('Open the private link you received, or paste it below.');
    return;
  }
  if (!/^[A-Za-z0-9_-]{43}$/.test(encoded)) {
    showForm('Check that you copied the complete private link.', true);
    return;
  }
  gate.hidden = false;
  form.hidden = true;
  message.classList.remove('error');
  message.textContent = short ? 'Opening the shortlist…' : 'Opening the map…';
  let bytes;
  try {
    const response = await fetch(dataFile, { cache: 'no-cache', credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!response.ok) throw new Error('download');
    bytes = new Uint8Array(await response.arrayBuffer());
  } catch {
    if (current === attempt) showForm('The map could not be downloaded. Try opening the link again.', true);
    return;
  }
  if (current !== attempt) return;
  try {
    // The fragment stays in the browser. Only the encrypted document is hosted.
    const raw = Uint8Array.from(atob(encoded.replace(/-/g, '+').replace(/_/g, '/') + '='), c => c.charCodeAt(0));
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
    const html = await crypto.subtle.decrypt({
      name: 'AES-GCM', iv: bytes.slice(0, 12),
      additionalData: new TextEncoder().encode(context), tagLength: 128
    }, key, bytes.slice(12));
    if (current !== attempt) return;
    input.value = '';
    map.onload = () => {
      if (current !== attempt || !map.hasAttribute('srcdoc')) return;
      gate.hidden = true;
      map.hidden = false;
    };
    const documentText = new TextDecoder().decode(html);
    // Only the fixed view name crosses the iframe boundary. The private fragment stays here.
    const assembly = short && new URLSearchParams(location.search).get('view') === 'assembly';
    map.srcdoc = assembly ? documentText.replace('<html lang="en">', '<html lang="en" data-view="assembly">') : documentText;
  } catch {
    if (current === attempt) showForm('This key did not open the map. Check the full link and try again.', true);
  }
}

function openFragment() {
  openMap(new URLSearchParams(location.hash.slice(1)).get('key'));
}
form.addEventListener('submit', event => {
  event.preventDefault();
  const value = input.value.trim();
  let key = value;
  if (value.includes('#')) key = new URLSearchParams(value.slice(value.indexOf('#') + 1)).get('key');
  if (!/^[A-Za-z0-9_-]{43}$/.test(key || '')) {
    showForm('Enter the access key or the complete private link.', true);
    return;
  }
  history.replaceState(null, '', '#key=' + key);
  openFragment();
});
window.addEventListener('hashchange', openFragment);
openFragment();
