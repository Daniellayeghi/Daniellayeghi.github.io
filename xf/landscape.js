'use strict';

const gate = document.getElementById('gate');
const map = document.getElementById('landscape');
const form = document.getElementById('unlock');
const input = document.getElementById('access');
const message = document.getElementById('status');
const heading = document.title;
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
  message.textContent = 'Opening the map…';
  let bytes;
  try {
    const response = await fetch('./landscape.bin', { credentials: 'omit', referrerPolicy: 'no-referrer' });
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
      additionalData: new TextEncoder().encode('retold-landscape/v1'), tagLength: 128
    }, key, bytes.slice(12));
    if (current !== attempt) return;
    input.value = '';
    map.onload = () => {
      if (current !== attempt || !map.hasAttribute('srcdoc')) return;
      gate.hidden = true;
      map.hidden = false;
    };
    map.srcdoc = new TextDecoder().decode(html);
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
