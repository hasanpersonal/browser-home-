(() => {
  'use strict';

  const STORAGE_KEY = 'nova-start-page-v1';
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
      timer: true,
      hour24: false
    },
    notes: '',
    timer: {
      duration: 25 * 60,
      remaining: 25 * 60,
      running: false,
      endAt: null
    }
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
  let timerCompletedOnLoad = false;

  const grid = $('#shortcut-grid');
  const searchForm = $('#search-form');
  const searchInput = $('#search-input');
  const engineSelect = $('#engine-select');
  const shortcutDialog = $('#shortcut-dialog');
  const shortcutForm = $('#shortcut-form');
  const settingsDialog = $('#settings-dialog');
  const settingsForm = $('#settings-form');
  const notesInput = $('#notes-input');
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

  function sanitizeState(input, fallback = freshState()) {
    const source = input && typeof input === 'object' ? input : {};
    const sourceSettings = source.settings && typeof source.settings === 'object' ? source.settings : {};
    const seenIds = new Set();
    let links;

    if (Array.isArray(source.links)) {
      links = source.links.slice(0, 60).map((item) => {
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
      links = fallback.links.map((link) => ({ ...link }));
    }

    const sourceTimer = source.timer && typeof source.timer === 'object' ? source.timer : {};
    const duration = clamp(Number(sourceTimer.duration) || fallback.timer.duration, 60, 5400);
    let remaining = clamp(
      Number.isFinite(Number(sourceTimer.remaining)) ? Number(sourceTimer.remaining) : duration,
      0,
      duration
    );
    let running = Boolean(sourceTimer.running);
    let endAt = Number.isFinite(Number(sourceTimer.endAt)) ? Number(sourceTimer.endAt) : null;

    if (running) {
      if (!endAt) {
        running = false;
      } else if (endAt <= Date.now()) {
        remaining = 0;
        running = false;
        endAt = null;
        timerCompletedOnLoad = true;
      } else {
        remaining = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      }
    }

    return {
      version: 1,
      name: String(source.name || '').trim().slice(0, 24),
      links,
      settings: {
        accent: ACCENTS.some((accent) => accent.id === sourceSettings.accent) ? sourceSettings.accent : 'mint',
        engine: ENGINES[sourceSettings.engine] ? sourceSettings.engine : 'google',
        notes: sourceSettings.notes !== false,
        timer: sourceSettings.timer !== false,
        hour24: Boolean(sourceSettings.hour24)
      },
      notes: String(source.notes || '').slice(0, 2000),
      timer: { duration, remaining, running, endAt }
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

    if (link.icon) {
      const image = document.createElement('img');
      image.src = link.icon;
      image.alt = '';
      image.draggable = false;
      image.referrerPolicy = 'no-referrer';
      image.addEventListener('error', () => {
        const monogram = document.createElement('span');
        monogram.className = 'shortcut-monogram';
        monogram.textContent = monogramFor(link.name);
        container.replaceChildren(monogram);
      }, { once: true });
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
    button.id = 'add-shortcut-tile';
    button.setAttribute('aria-label', 'Add a shortcut');
    button.innerHTML = `
      <span class="add-shortcut-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
      </span>
      <span class="add-shortcut-label">Add site</span>
    `;
    button.addEventListener('click', () => openShortcutDialog());
    return button;
  }

  function renderShortcuts() {
    grid.replaceChildren();
    state.links.forEach((link) => grid.append(createShortcutItem(link)));
    grid.append(createAddTile());
    $('#shortcut-count').textContent = String(state.links.length);
    updateManageUI();
  }

  function updateManageUI() {
    document.body.classList.toggle('editing', editing);
    document.body.classList.toggle('arranging', arranging);
    $('#manage-button').setAttribute('aria-pressed', String(editing));
    $('#manage-button-label').textContent = editing ? 'Done' : 'Manage';
    $('#manage-toolbar').hidden = !editing;
    $('#arrange-hint').hidden = !arranging;
    $('#arrange-button').setAttribute('aria-pressed', String(arranging));
    $('#arrange-button-label').textContent = arranging ? 'Arranging' : 'Arrange';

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
    const showTimer = state.settings.timer;
    $('#notes-widget').hidden = !showNotes;
    $('#timer-widget').hidden = !showTimer;
    $('#widgets').hidden = !showNotes && !showTimer;
    $('#widgets').classList.toggle('single-widget', showNotes !== showTimer);
  }

  function updateNotesCount() {
    $('#notes-count').textContent = `${state.notes.length} / 2000`;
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
    $('#timer-toggle-setting').checked = state.settings.timer;
    applyAccent();
  }

  function applyState() {
    applyAccent();
    updateSettingsControls();
    updateGreeting();
    updateClock();
    renderShortcuts();
    updateWidgets();
    notesInput.value = state.notes;
    updateNotesCount();
    setNotesStatus('Saved');
    renderTimer();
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

    const link = id ? state.links.find((item) => item.id === id) : null;
    if (link) {
      $('#shortcut-dialog-title').textContent = 'Edit shortcut';
      $('#shortcut-submit').textContent = 'Save changes';
      $('#shortcut-name').value = link.name;
      $('#shortcut-url').value = link.url;
      $('#shortcut-icon').value = link.icon && !ICONS[link.icon] ? link.icon : '';
      selectedShortcutColor = link.color || SHORTCUT_COLORS[0].color;
    } else {
      $('#shortcut-dialog-title').textContent = 'Add a shortcut';
      $('#shortcut-submit').textContent = 'Add shortcut';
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
      const index = state.links.findIndex((link) => link.id === editingId);
      if (index !== -1) {
        state.links[index] = {
          ...state.links[index],
          name: name.slice(0, 30),
          url,
          icon,
          color: selectedShortcutColor
        };
      }
    } else {
      state.links.push({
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
    showToast(editingId ? 'Shortcut updated.' : 'Shortcut added.');
    editingId = null;
  }

  function deleteShortcut(id) {
    const index = state.links.findIndex((link) => link.id === id);
    if (index === -1) return;
    const [removed] = state.links.splice(index, 1);
    saveState();
    renderShortcuts();
    showToast(`“${removed.name}” removed.`, 'Undo', () => {
      if (!state.links.some((link) => link.id === removed.id)) {
        state.links.splice(Math.min(index, state.links.length), 0, removed);
        saveState();
        renderShortcuts();
      }
      showToast('Shortcut restored.');
    });
  }

  function syncOrderFromDom() {
    const ids = $$('.shortcut-item', grid).map((item) => item.dataset.id);
    const byId = new Map(state.links.map((link) => [link.id, link]));
    state.links = ids.map((id) => byId.get(id)).filter(Boolean);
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

  function formatTime(seconds) {
    const safe = Math.max(0, Math.ceil(seconds));
    const minutes = Math.floor(safe / 60);
    const remainder = safe % 60;
    return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
  }

  function currentRemaining() {
    if (state.timer.running && state.timer.endAt) {
      return Math.max(0, Math.ceil((state.timer.endAt - Date.now()) / 1000));
    }
    return state.timer.remaining;
  }

  function renderTimer() {
    const timer = state.timer;
    const remaining = currentRemaining();
    const progress = timer.duration > 0 ? clamp(1 - remaining / timer.duration, 0, 1) : 0;
    $('#timer-time').textContent = formatTime(remaining);
    $('#timer-ring').style.setProperty('--progress', `${progress * 360}deg`);
    $('#timer-state').classList.toggle('running', timer.running);
    $('#timer-state').classList.toggle('paused', !timer.running && remaining > 0 && remaining < timer.duration);

    let status = 'Ready';
    if (timer.running) status = 'Focusing';
    else if (remaining === 0) status = 'Complete';
    else if (remaining < timer.duration) status = 'Paused';
    $('#timer-state').textContent = status;

    let label = 'Start focus';
    if (timer.running) label = 'Pause';
    else if (remaining === 0) label = 'Again';
    else if (remaining < timer.duration) label = 'Resume';
    $('#timer-toggle-label').textContent = label;
    $('#timer-toggle-icon').innerHTML = timer.running
      ? '<path d="M7 5h4v14H7zM13 5h4v14h-4z"></path>'
      : '<path d="M8 5.5v13l11-6.5-11-6.5Z"></path>';

    $('#timer-caption').textContent = timer.duration <= 5 * 60 ? 'short break' : 'focus session';
    $$('.preset').forEach((button) => {
      button.classList.toggle('active', Number(button.dataset.minutes) * 60 === timer.duration);
    });

    document.title = timer.running
      ? `${formatTime(remaining)} · Nova`
      : 'Nova — Your start page';
  }

  function toggleTimer() {
    if (state.timer.running) {
      state.timer.remaining = currentRemaining();
      state.timer.running = false;
      state.timer.endAt = null;
      saveState();
      renderTimer();
      return;
    }
    if (state.timer.remaining <= 0) state.timer.remaining = state.timer.duration;
    state.timer.running = true;
    state.timer.endAt = Date.now() + state.timer.remaining * 1000;
    saveState();
    renderTimer();
  }

  function resetTimer() {
    state.timer.running = false;
    state.timer.endAt = null;
    state.timer.remaining = state.timer.duration;
    saveState();
    renderTimer();
  }

  function setTimerPreset(minutes) {
    const duration = clamp(Number(minutes) * 60, 60, 5400);
    state.timer.duration = duration;
    state.timer.remaining = duration;
    state.timer.running = false;
    state.timer.endAt = null;
    saveState();
    renderTimer();
  }

  function completeTimer() {
    state.timer.running = false;
    state.timer.remaining = 0;
    state.timer.endAt = null;
    saveState();
    renderTimer();
    showToast('Focus session complete. Take a breath — you earned it.');
    playCompletionTone();
  }

  function playCompletionTone() {
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      const context = new AudioContextClass();
      const gain = context.createGain();
      gain.connect(context.destination);
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.09, context.currentTime + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.7);
      [660, 880].forEach((frequency, index) => {
        const oscillator = context.createOscillator();
        oscillator.type = 'sine';
        oscillator.frequency.value = frequency;
        oscillator.connect(gain);
        oscillator.start(context.currentTime + index * 0.16);
        oscillator.stop(context.currentTime + 0.72);
      });
      window.setTimeout(() => context.close(), 900);
    } catch (_) {
      // Audio is a nice-to-have; the visual completion toast always works.
    }
  }

  function tickTimer() {
    if (!state.timer.running) return;
    const remaining = currentRemaining();
    if (remaining <= 0) {
      completeTimer();
      return;
    }
    if (remaining !== state.timer.remaining) {
      state.timer.remaining = remaining;
      renderTimer();
    }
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
    showToast('Reset shortcuts, notes, timer, and settings?', 'Reset', () => {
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

    $('#manage-button').addEventListener('click', () => setEditing(!editing));
    $('#done-button').addEventListener('click', () => setEditing(false));
    $('#arrange-button').addEventListener('click', () => setArranging(!arranging));
    $('#toolbar-add').addEventListener('click', () => openShortcutDialog());

    grid.addEventListener('click', (event) => {
      const button = event.target.closest('.shortcut-action');
      if (!button) return;
      event.preventDefault();
      event.stopPropagation();
      if (button.dataset.action === 'edit') openShortcutDialog(button.dataset.id);
      if (button.dataset.action === 'delete') deleteShortcut(button.dataset.id);
    });

    grid.addEventListener('pointerdown', handleGridPointerDown);
    grid.addEventListener('keydown', handleGridKeydown);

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

    notesInput.addEventListener('input', () => {
      state.notes = notesInput.value.slice(0, 2000);
      updateNotesCount();
      setNotesStatus('Saving…', true);
      window.clearTimeout(notesSaveTimeout);
      notesSaveTimeout = window.setTimeout(() => {
        const saved = saveState();
        setNotesStatus(saved ? 'Saved' : 'Not saved', !saved);
      }, 350);
    });

    $('#clear-notes').addEventListener('click', () => {
      if (!state.notes) return;
      const previous = state.notes;
      state.notes = '';
      notesInput.value = '';
      updateNotesCount();
      saveState();
      setNotesStatus('Saved');
      showToast('Notes cleared.', 'Undo', () => {
        state.notes = previous;
        notesInput.value = previous;
        updateNotesCount();
        saveState();
        setNotesStatus('Saved');
      });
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

    $('#timer-toggle-setting').addEventListener('change', (event) => {
      state.settings.timer = event.target.checked;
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

    $('#timer-toggle').addEventListener('click', toggleTimer);
    $('#timer-reset').addEventListener('click', resetTimer);
    $$('.preset').forEach((button) => {
      button.addEventListener('click', () => setTimerPreset(button.dataset.minutes));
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

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && state.timer.running) tickTimer();
    });
  }

  function init() {
    buildSwatches();
    state = loadState();
    applyState();
    bindEvents();
    updateClock();
    window.setInterval(updateClock, 1000);
    window.setInterval(tickTimer, 250);

    if (timerCompletedOnLoad) {
      window.setTimeout(() => {
        showToast('Your focus session finished while you were away.');
      }, 700);
    }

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
