(() => {
  'use strict';

  const STORAGE_KEY = 'nova-start-page-v1';
  const DIRTY_KEY = 'nova-shared-unsynced';
  const PREVIOUS_KEY = 'nova-previous-local-page';
  const ICONS = window.NOVA_ICONS || {};
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const ACCENTS = [
    { id: 'mint', label: 'Mint', color: '#b8f36b' },
    { id: 'sky', label: 'Sky', color: '#7dd3fc' },
    { id: 'violet', label: 'Violet', color: '#b4a0ff' },
    { id: 'rose', label: 'Rose', color: '#fb8fa3' },
    { id: 'amber', label: 'Amber', color: '#fbbf24' }
  ];

  const SHORTCUT_COLORS = [
    { label: 'Mint', color: '#b8f36b' },
    { label: 'Sky', color: '#7dd3fc' },
    { label: 'Violet', color: '#b4a0ff' },
    { label: 'Rose', color: '#fb8fa3' },
    { label: 'Amber', color: '#fbbf24' },
    { label: 'White', color: '#f4f5f7' }
  ];

  const ENGINES = {
    google: 'https://www.google.com/search?q=',
    duckduckgo: 'https://duckduckgo.com/?q=',
    bing: 'https://www.bing.com/search?q=',
    brave: 'https://search.brave.com/search?q='
  };

  const DEFAULT_LINKS = [
    { id: 'google', name: 'Google', url: 'https://www.google.com', icon: 'google', color: '#7dd3fc' },
    { id: 'youtube', name: 'YouTube', url: 'https://www.youtube.com', icon: 'youtube', color: '#ff5c72' },
    { id: 'gmail', name: 'Gmail', url: 'https://mail.google.com', icon: 'gmail', color: '#fb7185' },
    { id: 'drive', name: 'Drive', url: 'https://drive.google.com', icon: 'googledrive', color: '#fbbf24' },
    { id: 'github', name: 'GitHub', url: 'https://github.com', icon: 'github', color: '#f4f5f7' },
    { id: 'chatgpt', name: 'ChatGPT', url: 'https://chatgpt.com', icon: 'openai', color: '#5eead4' },
    { id: 'x', name: 'X', url: 'https://x.com', icon: 'x', color: '#f4f5f7' },
    { id: 'instagram', name: 'Instagram', url: 'https://www.instagram.com', icon: 'instagram', color: '#fb8fa3' },
    { id: 'whatsapp', name: 'WhatsApp', url: 'https://web.whatsapp.com', icon: 'whatsapp', color: '#5eead4' }
  ];

  const freshState = () => ({
    version: 1,
    name: '',
    links: DEFAULT_LINKS.map((link) => ({ ...link })),
    settings: {
      accent: 'mint',
      engine: 'google',
      notes: true,
      hour24: false
    },
    notes: [],
    apps: []
  });

  let state = freshState();
  let editing = false;
  let arranging = false;
  let editingId = null;
  let selectedShortcutColor = SHORTCUT_COLORS[0].color;
  let toastTimeout = null;
  let notesSaveTimeout = null;
  let drag = null;
  let storageWarned = false;
  let syncReady = null;
  let activeList = 'links';

  let grid = $('#shortcut-grid');
  const searchForm = $('#search-form');
  const searchInput = $('#search-input');
  const engineSelect = $('#engine-select');
  const shortcutDialog = $('#shortcut-dialog');
  const shortcutForm = $('#shortcut-form');
  const settingsDialog = $('#settings-dialog');
  const settingsForm = $('#settings-form');
  const notesStatus = $('#notes-status');
  const toast = $('#toast');

  function uid() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return `link-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function normalizeUrl(value) {
    let raw = String(value || '').trim();
    if (!raw) throw new Error('A website URL is required.');
    if (!/^[a-z][a-z\d+.-]*:/i.test(raw)) raw = `https://${raw}`;
    const url = new URL(raw);
    if (!['http:', 'https:'].includes(url.protocol)) {
      throw new Error('Please use an http or https website address.');
    }
    if (!url.hostname) throw new Error('Please enter a valid website address.');
    return url.href;
  }

  function safeIconUrl(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    if (/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(raw)) return raw;
    try {
      const url = new URL(raw);
      if (['http:', 'https:'].includes(url.protocol)) return url.href;
    } catch (_) {
      return '';
    }
    return '';
  }

  function hostnameFor(url) {
    try {
      return new URL(url).hostname.replace(/^www\./i, '').toLowerCase();
    } catch (_) {
      return '';
    }
  }

  function detectIconKey(url) {
    const host = hostnameFor(url);
    if (!host) return '';
    const matches = [
      ['youtube.com', 'youtube'],
      ['mail.google.com', 'gmail'],
      ['drive.google.com', 'googledrive'],
      ['github.com', 'github'],
      ['chatgpt.com', 'openai'],
      ['openai.com', 'openai'],
      ['twitter.com', 'x'],
      ['x.com', 'x'],
      ['instagram.com', 'instagram'],
      ['whatsapp.com', 'whatsapp'],
      ['reddit.com', 'reddit'],
      ['netflix.com', 'netflix'],
      ['amazon.', 'amazon'],
      ['notion.so', 'notion'],
      ['notion.com', 'notion'],
      ['figma.com', 'figma'],
      ['spotify.com', 'spotify'],
      ['linkedin.com', 'linkedin'],
      ['discord.com', 'discord'],
      ['twitch.tv', 'twitch'],
      ['google.com', 'google']
    ];
    for (const [domain, key] of matches) {
      if (domain.endsWith('.') ? host.includes(domain) : host === domain || host.endsWith(`.${domain}`)) {
        return ICONS[key] ? key : '';
      }
    }
    return '';
  }

  function sanitizeLinks(inputLinks) {
    const seenIds = new Set();
    let links;
    if (Array.isArray(inputLinks)) {
      links = inputLinks.slice(0, 60).map((item) => {
        const candidate = item && typeof item === 'object' ? item : {};
        let url = '';
        try { url = normalizeUrl(candidate.url); } catch (_) { return null; }
        let id = typeof candidate.id === 'string' && candidate.id ? candidate.id : uid();
        if (seenIds.has(id)) id = `${id}-${Math.random().toString(36).slice(2, 6)}`;
        seenIds.add(id);
        const host = hostnameFor(url);
        const name = String(candidate.name || host || 'Website').trim().slice(0, 30) || 'Website';
        let icon = '';
        if (typeof candidate.icon === 'string' && ICONS[candidate.icon]) {
          icon = candidate.icon;
        } else {
          icon = safeIconUrl(candidate.icon);
        }
        const color = typeof candidate.color === 'string' && /^#[0-9a-f]{6}$/i.test(candidate.color)
          ? candidate.color
          : SHORTCUT_COLORS[0].color;
        return { id, name, url, icon, color };
      }).filter(Boolean);
    } else {
      links = [];
    }

    return links;
  }

  function sanitizeState(input, fallback = freshState()) {
    const source = input && typeof input === 'object' ? input : {};
    const sourceSettings = source.settings && typeof source.settings === 'object' ? source.settings : {};

    return {
      version: 1,
      name: String(source.name || '').trim().slice(0, 24),
      links: Array.isArray(source.links) ? sanitizeLinks(source.links) : fallback.links.map((link) => ({ ...link })),
      settings: {
        accent: ACCENTS.some((accent) => accent.id === sourceSettings.accent) ? sourceSettings.accent : 'mint',
        engine: ENGINES[sourceSettings.engine] ? sourceSettings.engine : 'google',
        notes: sourceSettings.notes !== false,
        hour24: Boolean(sourceSettings.hour24)
      },
      notes: Array.isArray(source.notes) ? source.notes.slice(0, 100).map((note) => ({ id: String(note?.id || uid()), text: String(note?.text || '').slice(0, 2000) })) : (source.notes ? [{ id: uid(), text: String(source.notes).slice(0, 2000) }] : []),
      apps: Array.isArray(source.apps) ? sanitizeLinks(source.apps) : []
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return freshState();
      return sanitizeState(JSON.parse(raw));
    } catch (_) {
      return freshState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      localStorage.setItem(DIRTY_KEY, '1');
      if (syncReady) syncReady.save(state);
      return true;
    } catch (_) {
      if (!storageWarned) {
        storageWarned = true;
        showToast('Browser storage is unavailable. Export a backup to keep your changes.');
      }
      return false;
    }
  }

  function showToast(message, actionLabel, action) {
    window.clearTimeout(toastTimeout);
    toast.replaceChildren();
    const text = document.createElement('span');
    text.className = 'toast-message';
    text.textContent = message;
    toast.append(text);

    if (actionLabel && typeof action === 'function') {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'toast-action';
      button.textContent = actionLabel;
      button.addEventListener('click', () => {
        hideToast();
        action();
      });
      toast.append(button);
    }

    toast.hidden = false;
    toast.style.animation = 'none';
    void toast.offsetWidth;
    toast.style.animation = '';
    toastTimeout = window.setTimeout(hideToast, actionLabel ? 6500 : 3800);
  }

  function hideToast() {
    window.clearTimeout(toastTimeout);
    toast.hidden = true;
  }

  function applyAccent() {
    document.documentElement.dataset.accent = state.settings.accent;
    $$('#accent-colors .color-swatch').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.accent === state.settings.accent));
    });
  }

  function updateGreeting() {
    const hour = new Date().getHours();
    let phrase = 'Good evening';
    if (hour >= 5 && hour < 12) phrase = 'Good morning';
    else if (hour >= 12 && hour < 17) phrase = 'Good afternoon';
    else if (hour >= 22 || hour < 5) phrase = 'Good night';

    const greeting = $('#greeting');
    greeting.replaceChildren();
    greeting.append(document.createTextNode(state.name ? `${phrase}, ${state.name}` : phrase));
    const dot = document.createElement('span');
    dot.className = 'accent-dot';
    dot.textContent = '.';
    greeting.append(dot);
  }

  function updateClock() {
    const now = new Date();
    const fullDate = new Intl.DateTimeFormat(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric'
    }).format(now);
    const shortDate = new Intl.DateTimeFormat(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric'
    }).format(now);
    const time = new Intl.DateTimeFormat(undefined, {
      hour: 'numeric',
      minute: '2-digit',
      hour12: !state.settings.hour24
    }).format(now);

    $('#header-date').textContent = shortDate;
    $('#header-time').textContent = time;
    $('#hero-date').textContent = `${fullDate} · Make today a good one.`;
    updateGreeting();
  }

  function makeSvg(markup, className = '') {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'currentColor');
    svg.setAttribute('aria-hidden', 'true');
    if (className) svg.setAttribute('class', className);
    svg.innerHTML = markup;
    return svg;
  }

  function monogramFor(name) {
    const cleaned = String(name || '').trim();
    return cleaned ? cleaned.charAt(0).toUpperCase() : 'N';
  }

  function fillIconContainer(container, link) {
    container.replaceChildren();
    container.style.setProperty('--brand', link.color || SHORTCUT_COLORS[0].color);

    if (link.icon && ICONS[link.icon]) {
      container.append(makeSvg(ICONS[link.icon]));
      return;
    }

    if (link.icon || hostnameFor(link.url)) {
      const image = document.createElement('img');
      image.src = link.icon || `${new URL(link.url).origin}/favicon.ico`;
      image.alt = '';
      image.draggable = false;
      image.referrerPolicy = 'no-referrer';
      image.addEventListener('error', () => {
        const favicon = link.url ? `${new URL(link.url).origin}/favicon.ico` : '';
        if (favicon && image.src !== favicon) {
          image.src = favicon;
          return;
        }
        const monogram = document.createElement('span');
        monogram.className = 'shortcut-monogram';
        monogram.textContent = monogramFor(link.name);
        container.replaceChildren(monogram);
      });
      container.append(image);
      return;
    }

    const monogram = document.createElement('span');
    monogram.className = 'shortcut-monogram';
    monogram.textContent = monogramFor(link.name);
    container.append(monogram);
  }

  function createShortcutItem(link) {
    const item = document.createElement('div');
    item.className = 'shortcut-item';
    item.dataset.id = link.id;

    const handle = document.createElement('button');
    handle.type = 'button';
    handle.className = 'drag-handle';
    handle.tabIndex = -1;
    handle.setAttribute('aria-label', `Drag to reorder ${link.name}`);
    handle.setAttribute('aria-hidden', 'true');
    handle.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="8" cy="5" r="1.6"/><circle cx="16" cy="5" r="1.6"/><circle cx="8" cy="12" r="1.6"/><circle cx="16" cy="12" r="1.6"/><circle cx="8" cy="19" r="1.6"/><circle cx="16" cy="19" r="1.6"/></svg>';

    const card = document.createElement('a');
    card.className = 'shortcut-card';
    card.href = link.url;
    card.target = '_blank';
    card.rel = 'noopener noreferrer';
    card.draggable = false;
    card.setAttribute('aria-label', `Open ${link.name}`);
    card.title = link.url;

    const icon = document.createElement('span');
    icon.className = 'shortcut-icon';
    fillIconContainer(icon, link);

    const label = document.createElement('span');
    label.className = 'shortcut-label';
    label.textContent = link.name;

    card.append(icon, label);
    card.addEventListener('click', (event) => {
      if (arranging) {
        event.preventDefault();
        return;
      }
      if (editing) {
        event.preventDefault();
        selectList(item.closest('.shortcuts-section').classList.contains('apps-section') ? 'apps' : 'links');
        openShortcutDialog(link.id);
      }
    });

    const actions = document.createElement('div');
    actions.className = 'shortcut-actions';
    actions.setAttribute('aria-hidden', 'true');

    const editButton = document.createElement('button');
    editButton.type = 'button';
    editButton.className = 'shortcut-action';
    editButton.dataset.action = 'edit';
    editButton.dataset.id = link.id;
    editButton.tabIndex = -1;
    editButton.setAttribute('aria-label', `Edit ${link.name}`);
    editButton.title = 'Edit shortcut';
    editButton.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14.5 5.5 4 4M4 20l4.5-1 10-10a2.8 2.8 0 0 0-4-4l-10 10L4 20Z"/></svg>';

    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'shortcut-action delete';
    deleteButton.dataset.action = 'delete';
    deleteButton.dataset.id = link.id;
    deleteButton.tabIndex = -1;
    deleteButton.setAttribute('aria-label', `Remove ${link.name}`);
    deleteButton.title = 'Remove shortcut';
    deleteButton.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/></svg>';

    actions.append(editButton, deleteButton);
    item.append(handle, card, actions);
    return item;
  }

  function createAddTile() {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'add-shortcut';
    button.id = activeList === 'apps' ? 'add-app-tile' : 'add-shortcut-tile';
    button.setAttribute('aria-label', activeList === 'apps' ? 'Add an app' : 'Add a shortcut');
    button.innerHTML = `
      <span class="add-shortcut-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
      </span>
      <span class="add-shortcut-label">${activeList === 'apps' ? 'Add app' : 'Add site'}</span>
    `;
    button.addEventListener('click', () => { selectList(button.closest('.apps-section') ? 'apps' : 'links'); openShortcutDialog(); });
    return button;
  }

  function selectList(list) {
    if (activeList === list) return;
    setEditing(false);
    activeList = list;
    grid = $(list === 'apps' ? '#app-grid' : '#shortcut-grid');
    updateManageUI();
  }

  function renderAllLists() {
    selectList('links');
    renderShortcuts();
    selectList('apps');
    renderShortcuts();
    selectList('links');
  }

  function listId(base) { return activeList === 'apps' ? `#app-${base}` : `#${base}`; }

  function renderShortcuts() {
    grid.replaceChildren();
    state[activeList].forEach((link) => grid.append(createShortcutItem(link)));
    grid.append(createAddTile());
    $(activeList === 'apps' ? '#app-count' : '#shortcut-count').textContent = String(state[activeList].length);
    updateManageUI();
  }

  function updateManageUI() {
    document.body.classList.toggle('editing', editing);
    $$('.shortcuts-section').forEach((section) => section.classList.toggle('active-list', section.contains(grid)));
    document.body.classList.toggle('arranging', arranging);
    $(listId('manage-button')).setAttribute('aria-pressed', String(editing));
    $(listId('manage-button-label')).textContent = editing ? 'Done' : 'Manage';
    $(listId('manage-toolbar')).hidden = !editing;
    $(listId('arrange-hint')).hidden = !arranging;
    $(listId('arrange-button')).setAttribute('aria-pressed', String(arranging));
    $(listId('arrange-button-label')).textContent = arranging ? 'Arranging' : 'Arrange';

    $$('.shortcut-item', grid).forEach((item) => {
      const handle = $('.drag-handle', item);
      const actions = $('.shortcut-actions', item);
      if (handle) {
        handle.tabIndex = arranging ? 0 : -1;
        handle.setAttribute('aria-hidden', String(!arranging));
      }
      if (actions) {
        actions.setAttribute('aria-hidden', String(!editing || arranging));
        $$('button', actions).forEach((button) => {
          button.tabIndex = editing && !arranging ? 0 : -1;
        });
      }
    });
  }

  function setEditing(value) {
    editing = Boolean(value);
    if (!editing) arranging = false;
    updateManageUI();
  }

  function setArranging(value) {
    arranging = Boolean(value);
    if (arranging) editing = true;
    updateManageUI();
    if (arranging) {
      showToast('Drag the handles to reorder. Use arrow keys when a shortcut is focused.');
    }
  }

  function updateWidgets() {
    const showNotes = state.settings.notes;
    $('#notes-widget').hidden = !showNotes;
    $('#widgets').hidden = !showNotes;
    $('#widgets').classList.toggle('single-widget', true);
  }

  function updateNotesCount() {
    $('#notes-count').textContent = `${state.notes.length} notes`;
  }

  function renderNotes() {
    const list = $('#notes-list');
    list.replaceChildren();
    state.notes.forEach((note) => {
      const row = document.createElement('div');
      row.className = 'note-row';
      const textarea = document.createElement('textarea');
      textarea.maxLength = 2000;
      textarea.value = note.text;
      textarea.placeholder = 'Jot something down…';
      textarea.setAttribute('aria-label', 'Note');
      textarea.addEventListener('input', () => {
        note.text = textarea.value;
        queueNotesSave();
      });
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'note-remove';
      remove.textContent = '×';
      remove.setAttribute('aria-label', 'Delete note');
      remove.addEventListener('click', () => {
        state.notes = state.notes.filter((item) => item.id !== note.id);
        renderNotes();
        updateNotesCount();
        saveState();
      });
      row.append(textarea, remove);
      list.append(row);
    });
  }

  function queueNotesSave() {
    try { localStorage.setItem(DIRTY_KEY, '1'); } catch (_) { /* saveState reports storage errors */ }
    setNotesStatus('Saving…', true);
    window.clearTimeout(notesSaveTimeout);
    notesSaveTimeout = window.setTimeout(() => {
      const saved = saveState();
      updateNotesCount();
      setNotesStatus(saved ? 'Saved' : 'Not saved', !saved);
    }, 350);
  }

  function setNotesStatus(label, saving = false) {
    notesStatus.classList.toggle('saving', saving);
    if (notesStatus.lastChild && notesStatus.lastChild.nodeType === Node.TEXT_NODE) {
      notesStatus.lastChild.textContent = ` ${label}`;
    }
  }

  function updateSettingsControls() {
    $('#display-name').value = state.name;
    $('#settings-engine').value = state.settings.engine;
    engineSelect.value = state.settings.engine;
    $('#hour24-toggle').checked = state.settings.hour24;
    $('#notes-toggle').checked = state.settings.notes;
    applyAccent();
  }

  function applyState() {
    applyAccent();
    updateSettingsControls();
    updateGreeting();
    updateClock();
    renderAllLists();
    updateWidgets();
    renderNotes();
    updateNotesCount();
    setNotesStatus('Saved');
  }

  function buildSwatches() {
    const shortcutColors = $('#shortcut-colors');
    const accentColors = $('#accent-colors');
    shortcutColors.replaceChildren();
    accentColors.replaceChildren();

    SHORTCUT_COLORS.forEach(({ label, color }) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'color-swatch';
      button.style.setProperty('--swatch', color);
      button.dataset.color = color;
      button.setAttribute('aria-label', `${label} icon color`);
      button.setAttribute('aria-pressed', 'false');
      button.addEventListener('click', () => {
        selectedShortcutColor = color;
        updateShortcutSwatches();
        updateShortcutPreview();
      });
      shortcutColors.append(button);
    });

    ACCENTS.forEach(({ id, label, color }) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'color-swatch';
      button.style.setProperty('--swatch', color);
      button.dataset.accent = id;
      button.setAttribute('aria-label', `${label} accent`);
      button.setAttribute('aria-pressed', 'false');
      button.addEventListener('click', () => {
        state.settings.accent = id;
        applyAccent();
        saveState();
      });
      accentColors.append(button);
    });
  }

  function updateShortcutSwatches() {
    $$('#shortcut-colors .color-swatch').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.color === selectedShortcutColor));
    });
  }

  function updateShortcutPreview() {
    const preview = $('#shortcut-preview');
    const name = $('#shortcut-name').value.trim();
    const rawUrl = $('#shortcut-url').value.trim();
    const rawIcon = $('#shortcut-icon').value.trim();
    let url = '';
    try { url = rawUrl ? normalizeUrl(rawUrl) : ''; } catch (_) { url = ''; }
    const customIcon = safeIconUrl(rawIcon);
    const detectedIcon = !rawIcon && url ? detectIconKey(url) : '';
    const link = {
      name: name || 'N',
      icon: customIcon || detectedIcon,
      url,
      color: selectedShortcutColor
    };
    preview.style.setProperty('--preview-color', selectedShortcutColor);
    fillIconContainer(preview, link);
  }

  function openShortcutDialog(id = null) {
    editingId = id;
    shortcutForm.reset();
    $('#shortcut-name').setCustomValidity('');
    $('#shortcut-url').setCustomValidity('');
    $('#shortcut-icon').setCustomValidity('');

    const link = id ? state[activeList].find((item) => item.id === id) : null;
    if (link) {
      $('#shortcut-dialog-title').textContent = activeList === 'apps' ? 'Edit app' : 'Edit shortcut';
      $('#shortcut-submit').textContent = 'Save changes';
      $('#shortcut-name').value = link.name;
      $('#shortcut-url').value = link.url;
      $('#shortcut-icon').value = link.icon && !ICONS[link.icon] ? link.icon : '';
      selectedShortcutColor = link.color || SHORTCUT_COLORS[0].color;
    } else {
      $('#shortcut-dialog-title').textContent = activeList === 'apps' ? 'Add an app' : 'Add a shortcut';
      $('#shortcut-submit').textContent = activeList === 'apps' ? 'Add app' : 'Add shortcut';
      selectedShortcutColor = SHORTCUT_COLORS[0].color;
    }

    updateShortcutSwatches();
    updateShortcutPreview();
    if (!shortcutDialog.open) shortcutDialog.showModal();
    window.setTimeout(() => $('#shortcut-name').focus(), 60);
  }

  function closeDialog(dialog) {
    if (dialog && dialog.open) dialog.close();
  }

  function handleShortcutSubmit(event) {
    event.preventDefault();
    const nameInput = $('#shortcut-name');
    const urlInput = $('#shortcut-url');
    const iconInput = $('#shortcut-icon');
    const name = nameInput.value.trim();
    nameInput.setCustomValidity(name ? '' : 'Give your shortcut a name.');
    if (!name) {
      nameInput.reportValidity();
      return;
    }

    let url;
    try {
      url = normalizeUrl(urlInput.value);
      urlInput.setCustomValidity('');
    } catch (error) {
      urlInput.setCustomValidity(error.message);
      urlInput.reportValidity();
      return;
    }

    const rawIcon = iconInput.value.trim();
    const customIcon = safeIconUrl(rawIcon);
    if (rawIcon && !customIcon) {
      iconInput.setCustomValidity('Use a valid http(s) image URL or leave this blank.');
      iconInput.reportValidity();
      return;
    }
    iconInput.setCustomValidity('');

    const icon = customIcon || detectIconKey(url);
    if (editingId) {
      const index = state[activeList].findIndex((link) => link.id === editingId);
      if (index !== -1) {
        state[activeList][index] = {
          ...state[activeList][index],
          name: name.slice(0, 30),
          url,
          icon,
          color: selectedShortcutColor
        };
      }
    } else {
      state[activeList].push({
        id: uid(),
        name: name.slice(0, 30),
        url,
        icon,
        color: selectedShortcutColor
      });
    }

    saveState();
    renderShortcuts();
    closeDialog(shortcutDialog);
    showToast(editingId ? 'Item updated.' : 'Item added.');
    editingId = null;
  }

  function deleteShortcut(id) {
    const index = state[activeList].findIndex((link) => link.id === id);
    if (index === -1) return;
    const [removed] = state[activeList].splice(index, 1);
    saveState();
    renderShortcuts();
    showToast(`“${removed.name}” removed.`, 'Undo', () => {
      if (!state[activeList].some((link) => link.id === removed.id)) {
        state[activeList].splice(Math.min(index, state[activeList].length), 0, removed);
        saveState();
        renderShortcuts();
      }
      showToast('Item restored.');
    });
  }

  function syncOrderFromDom() {
    const ids = $$('.shortcut-item', grid).map((item) => item.dataset.id);
    const byId = new Map(state[activeList].map((link) => [link.id, link]));
    state[activeList] = ids.map((id) => byId.get(id)).filter(Boolean);
  }

  function startDrag(event) {
    if (!drag || drag.active) return;
    drag.active = true;
    drag.item.classList.add('dragging');
    document.body.classList.add('is-dragging');

    const ghost = document.createElement('div');
    ghost.className = 'drag-ghost';
    const icon = $('.shortcut-icon', drag.item).cloneNode(true);
    const label = $('.shortcut-label', drag.item).cloneNode(true);
    ghost.append(icon, label);
    document.body.append(ghost);
    drag.ghost = ghost;
    positionGhost(event.clientX, event.clientY);
  }

  function positionGhost(x, y) {
    if (!drag || !drag.ghost) return;
    drag.ghost.style.left = `${x}px`;
    drag.ghost.style.top = `${y}px`;
  }

  function findDropTarget(x, y) {
    const items = $$('.shortcut-item', grid).filter((item) => item !== drag.item);
    let nearest = null;
    let nearestDistance = Infinity;
    let nearestRect = null;

    for (const item of items) {
      const rect = item.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const distance = Math.hypot(x - centerX, y - centerY);
      if (distance < nearestDistance) {
        nearest = item;
        nearestDistance = distance;
        nearestRect = rect;
      }
    }

    if (!nearest || nearestDistance > 220) return { item: null, after: false };

    const sameRow = y >= nearestRect.top - 24 && y <= nearestRect.bottom + 24;
    const after = sameRow
      ? x > nearestRect.left + nearestRect.width / 2
      : y > nearestRect.top + nearestRect.height / 2;
    return { item: nearest, after };
  }

  function onDragMove(event) {
    if (!drag) return;
    if (!drag.active) {
      const distance = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
      if (distance < 6) return;
      startDrag(event);
    }
    event.preventDefault();
    positionGhost(event.clientX, event.clientY);

    if (drag.target) drag.target.classList.remove('drag-target');
    const target = findDropTarget(event.clientX, event.clientY);
    drag.target = target.item;
    drag.after = target.after;
    if (target.item) target.item.classList.add('drag-target');
  }

  function cleanupDrag() {
    document.removeEventListener('pointermove', onDragMove);
    document.removeEventListener('pointerup', onDragEnd);
    document.removeEventListener('pointercancel', onDragEnd);
    if (drag) {
      drag.item.classList.remove('dragging');
      if (drag.target) drag.target.classList.remove('drag-target');
      if (drag.ghost) drag.ghost.remove();
    }
    document.body.classList.remove('is-dragging');
    drag = null;
  }

  function onDragEnd() {
    if (!drag) return;
    if (drag.active && drag.target && drag.target.isConnected) {
      const reference = drag.after ? drag.target.nextSibling : drag.target;
      grid.insertBefore(drag.item, reference);
      syncOrderFromDom();
      saveState();
    }
    cleanupDrag();
  }

  function handleGridPointerDown(event) {
    if (!arranging) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const item = event.target.closest('.shortcut-item');
    if (!item) return;
    event.preventDefault();
    drag = {
      item,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
      ghost: null,
      target: null,
      after: false
    };
    document.addEventListener('pointermove', onDragMove, { passive: false });
    document.addEventListener('pointerup', onDragEnd);
    document.addEventListener('pointercancel', onDragEnd);
  }

  function handleGridKeydown(event) {
    if (!arranging) return;
    const item = event.target.closest('.shortcut-item');
    if (!item) return;
    const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    event.preventDefault();

    const items = $$('.shortcut-item', grid);
    const index = items.indexOf(item);
    const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length || 1;
    let targetIndex = index;
    if (event.key === 'ArrowLeft') targetIndex = index - 1;
    if (event.key === 'ArrowRight') targetIndex = index + 1;
    if (event.key === 'ArrowUp') targetIndex = index - columns;
    if (event.key === 'ArrowDown') targetIndex = index + columns;
    if (event.key === 'Home') targetIndex = 0;
    if (event.key === 'End') targetIndex = items.length - 1;
    targetIndex = clamp(targetIndex, 0, items.length - 1);
    if (targetIndex === index) return;

    const reference = targetIndex > index ? items[targetIndex].nextSibling : items[targetIndex];
    grid.insertBefore(item, reference);
    syncOrderFromDom();
    saveState();
    const focusTarget = event.target.closest('button, a') || item;
    if (focusTarget.isConnected) focusTarget.focus({ preventScroll: true });
  }

  function exportBackup() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `nova-start-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    closeDialog(settingsDialog);
    showToast('Backup exported.');
  }

  async function importBackup(file) {
    if (!file) return;
    try {
      if (file.size > 1024 * 1024) throw new Error('That backup is too large.');
      const parsed = JSON.parse(await file.text());
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.links)) {
        throw new Error('This does not look like a Nova backup.');
      }
      state = sanitizeState(parsed);
      saveState();
      applyState();
      closeDialog(settingsDialog);
      showToast('Backup imported. Welcome back.');
    } catch (error) {
      closeDialog(settingsDialog);
      showToast(error.message || 'Could not import that backup.');
    }
  }

  function resetEverything() {
    closeDialog(settingsDialog);
    showToast('Reset shortcuts, apps, notes, and settings?', 'Reset', () => {
      state = freshState();
      saveState();
      setEditing(false);
      applyState();
      closeDialog(settingsDialog);
      showToast('A fresh start. Everything has been reset.');
    });
  }

  function bindEvents() {
    searchForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const query = searchInput.value.trim();
      if (!query) {
        searchInput.focus();
        return;
      }
      const engine = ENGINES[state.settings.engine] || ENGINES.google;
      window.location.href = `${engine}${encodeURIComponent(query)}`;
    });

    engineSelect.addEventListener('change', () => {
      state.settings.engine = engineSelect.value;
      $('#settings-engine').value = state.settings.engine;
      saveState();
    });

    $('#settings-button').addEventListener('click', () => {
      updateSettingsControls();
      if (!settingsDialog.open) settingsDialog.showModal();
    });

    $('#manage-button').addEventListener('click', () => { selectList('links'); setEditing(!editing); });
    $('#app-manage-button').addEventListener('click', () => { selectList('apps'); setEditing(!editing); });
    $('#done-button').addEventListener('click', () => { selectList('links'); setEditing(false); });
    $('#app-done-button').addEventListener('click', () => { selectList('apps'); setEditing(false); });
    $('#arrange-button').addEventListener('click', () => { selectList('links'); setArranging(!arranging); });
    $('#app-arrange-button').addEventListener('click', () => { selectList('apps'); setArranging(!arranging); });
    $('#toolbar-add').addEventListener('click', () => { selectList('links'); openShortcutDialog(); });
    $('#app-toolbar-add').addEventListener('click', () => { selectList('apps'); openShortcutDialog(); });

    [$('#shortcut-grid'), $('#app-grid')].forEach((listGrid, index) => {
      const list = index ? 'apps' : 'links';
      listGrid.addEventListener('click', (event) => {
        const button = event.target.closest('.shortcut-action');
        if (!button) return;
        selectList(list);
        event.preventDefault();
        event.stopPropagation();
        if (button.dataset.action === 'edit') openShortcutDialog(button.dataset.id);
        if (button.dataset.action === 'delete') deleteShortcut(button.dataset.id);
      });
      listGrid.addEventListener('pointerdown', (event) => { selectList(list); handleGridPointerDown(event); });
      listGrid.addEventListener('keydown', (event) => { selectList(list); handleGridKeydown(event); });
    });

    shortcutForm.addEventListener('submit', handleShortcutSubmit);
    $('#shortcut-name').addEventListener('input', () => {
      $('#shortcut-name').setCustomValidity('');
      updateShortcutPreview();
    });
    $('#shortcut-url').addEventListener('input', () => {
      $('#shortcut-url').setCustomValidity('');
      updateShortcutPreview();
    });
    $('#shortcut-icon').addEventListener('input', () => {
      $('#shortcut-icon').setCustomValidity('');
      updateShortcutPreview();
    });

    $$('[data-close-dialog]').forEach((button) => {
      button.addEventListener('click', () => closeDialog(document.getElementById(button.dataset.closeDialog)));
    });

    [shortcutDialog, settingsDialog].forEach((dialog) => {
      dialog.addEventListener('click', (event) => {
        if (event.target === dialog) closeDialog(dialog);
      });
    });

    $('#add-note').addEventListener('click', () => {
      if (state.notes.length >= 100) { showToast('Maximum 100 notes.'); return; }
      const note = { id: uid(), text: '' };
      state.notes.push(note);
      renderNotes();
      updateNotesCount();
      saveState();
      $('#notes-list .note-row:last-child textarea')?.focus();
    });

    $('#display-name').addEventListener('input', (event) => {
      state.name = event.target.value.slice(0, 24);
      updateGreeting();
      saveState();
    });

    $('#settings-engine').addEventListener('change', (event) => {
      state.settings.engine = event.target.value;
      engineSelect.value = state.settings.engine;
      saveState();
    });

    $('#hour24-toggle').addEventListener('change', (event) => {
      state.settings.hour24 = event.target.checked;
      updateClock();
      saveState();
    });

    $('#notes-toggle').addEventListener('change', (event) => {
      state.settings.notes = event.target.checked;
      updateWidgets();
      saveState();
    });

    settingsForm.addEventListener('submit', (event) => event.preventDefault());

    $('#export-button').addEventListener('click', exportBackup);
    $('#import-button').addEventListener('click', () => $('#import-input').click());
    $('#import-input').addEventListener('change', (event) => {
      const file = event.target.files && event.target.files[0];
      importBackup(file);
      event.target.value = '';
    });
    $('#reset-button').addEventListener('click', resetEverything);
    $('#restore-local-button').addEventListener('click', () => {
      try {
        const previous = JSON.parse(localStorage.getItem(PREVIOUS_KEY));
        if (!previous || !Array.isArray(previous.links)) return;
        state = sanitizeState(previous);
        saveState();
        applyState();
        showToast('Previous local version restored and sent to all devices.');
      } catch (_) { showToast('Could not restore that version.'); }
    });

    document.addEventListener('keydown', (event) => {
      const target = event.target;
      const isTyping = target instanceof HTMLElement && (
        target.matches('input, textarea, select') || target.isContentEditable
      );
      const dialogOpen = shortcutDialog.open || settingsDialog.open;

      if (event.key === '/' && !isTyping && !dialogOpen) {
        event.preventDefault();
        searchInput.focus();
        searchInput.select();
      }

      if (event.key === 'Escape' && !dialogOpen && editing) {
        if (arranging) setArranging(false);
        else setEditing(false);
      }
    });


  }

  window.addEventListener('nova-firebase-ready', (event) => {
    syncReady = event.detail;
    syncReady.start({
      getLocal: () => state,
      onStatus: (message) => { $('#sync-status').textContent = message; },
      onRemote: (remote) => {
        if (localStorage.getItem(DIRTY_KEY) === '1') return;
        const next = sanitizeState(remote);
        if (JSON.stringify(next) === JSON.stringify(state)) return;
        try {
          localStorage.setItem(PREVIOUS_KEY, JSON.stringify(state));
          $('#restore-local-button').hidden = false;
        } catch (_) { /* Keep loading the cloud copy if storage is unavailable. */ }
        state = next;
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) { /* Still show the cloud copy. */ }
        applyState();
      }
    });
  });

  function init() {
    buildSwatches();
    state = loadState();
    $('#restore-local-button').hidden = !localStorage.getItem(PREVIOUS_KEY);
    applyState();
    bindEvents();
    updateClock();
    window.setInterval(updateClock, 1000);


    if ('serviceWorker' in navigator && /^https?:$/.test(window.location.protocol)) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {
          // The page remains fully usable without offline support.
        });
      });
    }
  }

  init();
})();
