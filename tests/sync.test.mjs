import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';

const html = readFileSync('index.html', 'utf8');
const icons = readFileSync('brand-icons.js', 'utf8');
const app = readFileSync('app.js', 'utf8');
const bundle = (await build({ entryPoints: ['firebase-sync.js'], bundle: true, format: 'iife', write: false,
  alias: { 'firebase/app': './tests/mock-firebase.js', 'firebase/firestore': './tests/mock-firebase.js' }
})).outputFiles[0].text;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function store() {
  const listeners = new Set();
  let value = null;
  const emit = () => {
    for (const next of listeners) next({ exists: () => value !== null, data: () => value,
      metadata: { fromCache: false, hasPendingWrites: false } });
  };
  return {
    subscribe(next) { listeners.add(next); queueMicrotask(() => next({ exists: () => value !== null, data: () => value,
      metadata: { fromCache: false, hasPendingWrites: false } })); return () => listeners.delete(next); },
    async write(page) { value = page; queueMicrotask(emit); },
    current: () => value
  };
}

function device(shared, prior) {
  const dom = new JSDOM(html, { url: 'https://nova.example/', runScripts: 'outside-only' });
  const { window } = dom;
  window.__mockStore = shared;
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () { this.open = false; };
  if (prior) {
    window.localStorage.setItem('nova-start-page-v1', JSON.stringify(prior));
    window.localStorage.setItem('nova-shared-unsynced', '1');
  }
  window.eval(icons);
  window.eval(app);
  window.eval(bundle);
  return { window, close: () => dom.window.close(), $: (selector) => window.document.querySelector(selector) };
}

test('one shared Firestore page flows to new and already-open devices without sign-in', async () => {
  const shared = store();
  const a = device(shared);
  await wait(50); // Seed first document.
  assert.equal(shared.current().page.links.length, 9);
  const b = device(shared);
  await wait(50);
  assert.equal(b.$('#shortcut-count').textContent, '9');
  a.$('#add-note').click();
  await wait(550);
  assert.equal(b.$('#notes-count').textContent, '1 notes');
  assert.equal(shared.current().page.notes.length, 1);
  const c = device(shared);
  await wait(50);
  assert.equal(c.$('#notes-count').textContent, '1 notes');
  assert.equal(b.$('#sync-status').textContent, 'Synced across devices');
  a.close(); b.close(); c.close();
});

test('unsynced local changes survive reload and upload after reconnect', async () => {
  const shared = store();
  const a = device(shared);
  await wait(50);
  const local = structuredClone(shared.current().page);
  local.notes = [{ id: 'offline-note', text: 'Written offline' }];
  const b = device(shared, local);
  await wait(150);
  assert.equal(shared.current().page.notes[0].text, 'Written offline');
  assert.equal(a.$('#notes-count').textContent, '1 notes');
  assert.equal(b.window.localStorage.getItem('nova-shared-unsynced'), null);
  a.close(); b.close();
});

test('loading cloud data keeps a restorable copy of different local data', async () => {
  const shared = store();
  const a = device(shared);
  await wait(50);
  const previous = structuredClone(shared.current().page);
  previous.name = 'Old local name';
  const dom = new JSDOM(html, { url: 'https://nova.example/', runScripts: 'outside-only' });
  const { window } = dom;
  window.__mockStore = shared;
  window.localStorage.setItem('nova-start-page-v1', JSON.stringify(previous));
  window.eval(icons);
  window.eval(app);
  window.eval(bundle);
  await wait(50);
  assert.equal(window.document.querySelector('#restore-local-button').hidden, false);
  assert.equal(JSON.parse(window.localStorage.getItem('nova-previous-local-page')).name, 'Old local name');
  a.close(); dom.window.close();
});

test('new accent colors save and sync, with import/export controls removed', async () => {
  const shared = store();
  const a = device(shared);
  await wait(50);
  assert.equal(a.window.document.querySelectorAll('#accent-colors .color-swatch').length, 8);
  assert.equal(a.$('[data-accent="coral"]').style.getPropertyValue('--swatch'), '#ffa588');
  assert.equal(a.$('#import-button'), null);
  assert.equal(a.$('#export-button'), null);
  a.$('[data-accent="coral"]').click();
  await wait(550);
  const b = device(shared);
  await wait(50);
  assert.equal(b.window.document.documentElement.dataset.accent, 'coral');
  a.close(); b.close();
});

test('legacy icon colors are ignored and all app tiles follow the theme without a per-app picker', async () => {
  const shared = store();
  const legacy = {
    links: [{ id: 'old', name: 'Old app', url: 'https://example.org', icon: '', color: '#ff0000' }],
    apps: [{ id: 'other', name: 'Other', url: 'https://example.com', icon: 'google', color: '#0000ff' }],
    settings: { accent: 'mint', engine: 'google', notes: true }, notes: []
  };
  const a = device(shared, legacy);
  await wait(50);
  assert.equal(a.$('#shortcut-colors'), null);
  assert.equal(a.$('#shortcut-preview').style.getPropertyValue('--preview-color'), '');
  assert.equal(a.$('#shortcut-grid .shortcut-icon').style.getPropertyValue('--brand'), '');
  assert.ok(a.$('#shortcut-grid .shortcut-image-tint img'));
  assert.equal(shared.current().page.links[0].color, undefined);
  assert.equal(shared.current().page.apps[0].color, undefined);
  a.$('[data-accent="indigo"]').click();
  await wait(550);
  assert.equal(shared.current().page.settings.accent, 'indigo');
  assert.equal(a.$('#shortcut-grid .shortcut-icon').style.getPropertyValue('--brand'), '');
  a.close();
});

test('tap-to-edit works without hovering or an edit icon', async () => {
  const shared = store();
  const a = device(shared);
  await wait(50);
  a.$('#manage-button').click();
  a.$('#shortcut-grid .shortcut-card').click();
  assert.equal(a.$('#shortcut-dialog-title').textContent, 'Edit shortcut');
  assert.equal(a.$('#shortcut-dialog').open, true);
  a.close();
});
