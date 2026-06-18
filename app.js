import { NotesStore } from './store.js';
import { EditorEngine } from './editor.js';

// Application State
let state = {
  currentNoteId: null,
  currentFolder: 'all',
  selectedTag: null,
  searchQuery: '',
  sortBy: 'newest',
  previewMode: 'edit', // 'edit' or 'preview'
  theme: 'aurora'
};

// Debounce Timer for Autosave
let saveTimeout = null;
let pendingChanges = {};
let pendingNoteId = null;

// DOM Elements Cache
const elements = {
  body: document.body,
  
  // Sidebar
  sidebar: document.getElementById('sidebar'),
  btnNewNote: document.getElementById('btn-new-note'),
  navItems: document.querySelectorAll('.sidebar .nav-item[data-folder]'),
  countAll: document.getElementById('count-all'),
  countWork: document.getElementById('count-work'),
  countPersonal: document.getElementById('count-personal'),
  countIdeas: document.getElementById('count-ideas'),
  countTrash: document.getElementById('count-trash'),
  sidebarTags: document.getElementById('sidebar-tags'),
  btnSettings: document.getElementById('btn-settings'),
  
  // Notes List
  notesListColumn: document.getElementById('notes-list-column'),
  searchInput: document.getElementById('search-input'),
  notesCountSummary: document.getElementById('notes-count-summary'),
  sortSelect: document.getElementById('sort-select'),
  notesCardsContainer: document.getElementById('notes-cards-container'),
  
  // Editor Canvas
  editorCanvas: document.getElementById('editor-canvas'),
  noNoteCanvas: document.getElementById('no-note-canvas'),
  btnEmptyNewNote: document.getElementById('btn-empty-new-note'),
  mobileBack: document.getElementById('mobile-back'),
  noteTitle: document.getElementById('note-title'),
  btnPin: document.getElementById('btn-pin'),
  btnPreviewToggle: document.getElementById('btn-preview-toggle'),
  btnDelete: document.getElementById('btn-delete'),
  noteCategory: document.getElementById('note-category'),
  noteTags: document.getElementById('note-tags'),
  editorWorkspace: document.getElementById('editor-workspace'),
  editorTextarea: document.getElementById('editor-textarea'),
  editorPreview: document.getElementById('editor-preview'),
  
  // Editor Toolbar
  toolbarButtons: document.querySelectorAll('.btn-toolbar[data-format]'),
  
  // Footer Stats
  statWords: document.getElementById('stat-words'),
  statChars: document.getElementById('stat-chars'),
  statReadTime: document.getElementById('stat-read-time'),
  saveIndicator: document.getElementById('save-indicator'),
  saveIndicatorText: document.getElementById('save-indicator-text'),
  
  // Settings Modal
  modalSettings: document.getElementById('modal-settings'),
  btnCloseSettings: document.getElementById('btn-close-settings'),
  themeBtns: document.querySelectorAll('.theme-btn'),
  btnExportBackup: document.getElementById('btn-export-backup'),
  btnImportTrigger: document.getElementById('btn-import-trigger'),
  importFileInput: document.getElementById('import-file-input'),
  btnResetData: document.getElementById('btn-reset-data'),
  btnSaveSettings: document.getElementById('btn-save-settings'),
  
  // Delete Modal
  modalDeleteConfirm: document.getElementById('modal-delete-confirm'),
  btnCloseDelete: document.getElementById('btn-close-delete'),
  btnDeleteCancel: document.getElementById('btn-delete-cancel'),
  btnDeleteConfirmAction: document.getElementById('btn-delete-confirm-action'),
  deleteModalText: document.getElementById('delete-modal-text')
};

// -------------------------------------------------------------
// INITIALIZATION
// -------------------------------------------------------------
function init() {
  // Load settings
  const storedTheme = localStorage.getItem('aethernote_theme') || 'aurora';
  setTheme(storedTheme);

  // Initial rendering
  renderAll();

  // Setup Event Listeners
  setupEventListeners();

  // Handle auto-save flush on close
  window.addEventListener('beforeunload', flushPendingSave);

  // Refresh Lucide Icons
  refreshIcons();
}

// -------------------------------------------------------------
// RENDERING FUNCTIONS
// -------------------------------------------------------------
function renderAll() {
  renderNoteList();
  renderTags();
  updateFolderCounts();
}

// Render Folder Counts in Sidebar
function updateFolderCounts() {
  const notes = NotesStore.getNotes();
  
  const allCount = notes.filter(n => !n.isTrashed).length;
  const workCount = notes.filter(n => n.category === 'Work' && !n.isTrashed).length;
  const personalCount = notes.filter(n => n.category === 'Personal' && !n.isTrashed).length;
  const ideasCount = notes.filter(n => n.category === 'Ideas' && !n.isTrashed).length;
  const trashCount = notes.filter(n => n.isTrashed).length;

  elements.countAll.textContent = allCount;
  elements.countWork.textContent = workCount;
  elements.countPersonal.textContent = personalCount;
  elements.countIdeas.textContent = ideasCount;
  elements.countTrash.textContent = trashCount;
}

// Render Note List Cards
function renderNoteList() {
  const notes = NotesStore.getNotes();
  let filtered = [...notes];

  // 1. Filter by Trash / Category folder
  if (state.currentFolder === 'trash') {
    filtered = filtered.filter(n => n.isTrashed);
  } else {
    // Exclude trashed notes
    filtered = filtered.filter(n => !n.isTrashed);
    
    if (state.currentFolder !== 'all') {
      filtered = filtered.filter(n => n.category === state.currentFolder);
    }
  }

  // 2. Filter by Tag
  if (state.selectedTag) {
    filtered = filtered.filter(n => n.tags.includes(state.selectedTag));
  }

  // 3. Filter by Search Query
  if (state.searchQuery.trim() !== '') {
    const q = state.searchQuery.toLowerCase();
    filtered = filtered.filter(n => 
      n.title.toLowerCase().includes(q) || 
      n.content.toLowerCase().includes(q)
    );
  }

  // 4. Sort notes
  // General rule: Pinned notes first (unless viewing Trash folder)
  filtered.sort((a, b) => {
    if (state.currentFolder !== 'trash') {
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;
    }

    // Secondary sorting based on user select
    if (state.sortBy === 'newest') {
      return b.updatedAt - a.updatedAt;
    } else if (state.sortBy === 'oldest') {
      return a.updatedAt - b.updatedAt;
    } else if (state.sortBy === 'az') {
      return a.title.localeCompare(b.title);
    } else if (state.sortBy === 'za') {
      return b.title.localeCompare(a.title);
    }
    return 0;
  });

  // Render count summary
  elements.notesCountSummary.textContent = `${filtered.length} Note${filtered.length === 1 ? '' : 's'}`;

  // Clear container
  elements.notesCardsContainer.innerHTML = '';

  if (filtered.length === 0) {
    elements.notesCardsContainer.innerHTML = `
      <div class="empty-state">
        <i data-lucide="folder-open"></i>
        <p>No notes found</p>
      </div>
    `;
    refreshIcons();
    return;
  }

  // Generate cards HTML
  filtered.forEach(note => {
    const card = document.createElement('div');
    card.className = `note-card ${note.id === state.currentNoteId ? 'active' : ''}`;
    card.setAttribute('data-id', note.id);
    
    // Set category specific color variable
    let catColor = 'var(--accent)';
    if (note.category === 'Work') catColor = 'var(--category-work)';
    else if (note.category === 'Personal') catColor = 'var(--category-personal)';
    else if (note.category === 'Ideas') catColor = 'var(--category-ideas)';
    card.style.setProperty('--accent-color', catColor);

    const dateStr = new Date(note.updatedAt).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric'
    });

    const snippet = note.content
      ? note.content.replace(/[#*`>_\n]/g, ' ').substring(0, 70)
      : 'No additional content';

    card.innerHTML = `
      <div class="note-card-header">
        <h4 class="note-card-title">${escapeHTML(note.title) || 'Untitled Note'}</h4>
        ${note.isPinned && !note.isTrashed ? '<i data-lucide="pin" class="note-card-pin"></i>' : ''}
      </div>
      <p class="note-card-snippet">${escapeHTML(snippet)}</p>
      <div class="note-card-footer">
        <span class="note-card-date">${dateStr}</span>
        <div class="note-card-meta">
          <span class="note-card-category" style="background:${catColor}20; color:${catColor}">${note.category}</span>
        </div>
      </div>
    `;
    
    card.addEventListener('click', () => selectNote(note.id));
    elements.notesCardsContainer.appendChild(card);
  });

  refreshIcons();
}

// Render dynamic tag container in sidebar
function renderTags() {
  const notes = NotesStore.getNotes();
  const tagCounts = {};

  // Count tags in non-trashed notes
  notes.forEach(note => {
    if (!note.isTrashed && note.tags) {
      note.tags.forEach(tag => {
        const cleanTag = tag.trim().toLowerCase();
        if (cleanTag) {
          tagCounts[cleanTag] = (tagCounts[cleanTag] || 0) + 1;
        }
      });
    }
  });

  elements.sidebarTags.innerHTML = '';
  
  const tagList = Object.keys(tagCounts).sort();

  if (tagList.length === 0) {
    elements.sidebarTags.innerHTML = '<span style="color:var(--text-muted); font-size:0.8rem; padding-left:8px;">No tags yet</span>';
    return;
  }

  tagList.forEach(tag => {
    const pill = document.createElement('span');
    pill.className = `tag-pill ${tag === state.selectedTag ? 'active' : ''}`;
    pill.textContent = `#${tag} (${tagCounts[tag]})`;
    pill.addEventListener('click', () => {
      if (state.selectedTag === tag) {
        state.selectedTag = null; // Toggle off
      } else {
        state.selectedTag = tag; // Toggle on
      }
      renderNoteList();
      renderTags();
    });
    elements.sidebarTags.appendChild(pill);
  });
}

// -------------------------------------------------------------
// EVENT BINDINGS & UI LOGIC
// -------------------------------------------------------------
function setupEventListeners() {
  // Folder Navigation clicks
  elements.navItems.forEach(item => {
    item.addEventListener('click', () => {
      elements.navItems.forEach(nav => nav.classList.remove('active'));
      item.classList.add('active');
      
      state.currentFolder = item.getAttribute('data-folder');
      state.selectedTag = null; // Clear tag filter on folder change
      
      renderNoteList();
      renderTags();

      // If active note does not match this folder, unselect it
      if (state.currentNoteId) {
        const notes = NotesStore.getNotes();
        const activeNote = notes.find(n => n.id === state.currentNoteId);
        
        if (!activeNote || 
            (state.currentFolder === 'trash' && !activeNote.isTrashed) ||
            (state.currentFolder !== 'trash' && activeNote.isTrashed) ||
            (state.currentFolder !== 'all' && state.currentFolder !== 'trash' && activeNote.category !== state.currentFolder)) {
          unselectNote();
        }
      }
    });
  });

  // Search input change
  elements.searchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    renderNoteList();
  });

  // Sorting change
  elements.sortSelect.addEventListener('change', (e) => {
    state.sortBy = e.target.value;
    renderNoteList();
  });

  // New Note button clicks
  elements.btnNewNote.addEventListener('click', createNewNote);
  elements.btnEmptyNewNote.addEventListener('click', createNewNote);

  // Mobile back button
  elements.mobileBack.addEventListener('click', () => {
    elements.notesListColumn.classList.remove('hidden');
    elements.editorCanvas.classList.add('hidden');
  });

  // Editor Inputs logic
  elements.noteTitle.addEventListener('input', () => {
    updateNoteData({ title: elements.noteTitle.value });
  });

  elements.editorTextarea.addEventListener('input', () => {
    updateNoteData({ content: elements.editorTextarea.value });
    updateStatsAndPreview();
  });

  elements.noteCategory.addEventListener('change', () => {
    updateNoteData({ category: elements.noteCategory.value });
    renderAll(); // Refresh list to reflect category badge change
  });

  elements.noteTags.addEventListener('input', () => {
    // Split input by commas, clean spacing
    const tagsArr = elements.noteTags.value.split(',')
      .map(tag => tag.trim().toLowerCase())
      .filter(tag => tag.length > 0);
      
    updateNoteData({ tags: tagsArr });
    // Debounce list rendering to prevent tags keyboard input disruption
    if (saveTimeout) clearTimeout(saveTimeout);
    saveTimeout = setTimeout(() => {
      renderAll();
    }, 800);
  });

  // Pin button click
  elements.btnPin.addEventListener('click', () => {
    if (!state.currentNoteId) return;
    const updated = NotesStore.togglePin(state.currentNoteId);
    elements.btnPin.classList.toggle('active', updated.isPinned);
    renderNoteList();
  });

  // Preview Toggle Button click
  elements.btnPreviewToggle.addEventListener('click', togglePreviewMode);

  // Delete button click
  elements.btnDelete.addEventListener('click', deleteCurrentNote);

  // Formatter toolbar clicks
  elements.toolbarButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const format = btn.getAttribute('data-format');
      EditorEngine.insertFormatting(elements.editorTextarea, format);
      
      // Dispatch input event to trigger auto-save
      elements.editorTextarea.dispatchEvent(new Event('input'));
    });
  });

  // Settings Modal controls
  elements.btnSettings.addEventListener('click', () => {
    elements.modalSettings.style.display = 'flex';
  });

  elements.btnCloseSettings.addEventListener('click', () => {
    elements.modalSettings.style.display = 'none';
  });

  elements.btnSaveSettings.addEventListener('click', () => {
    elements.modalSettings.style.display = 'none';
  });

  elements.modalSettings.addEventListener('click', (e) => {
    if (e.target === elements.modalSettings) {
      elements.modalSettings.style.display = 'none';
    }
  });

  // Theme selector buttons
  elements.themeBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      elements.themeBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const theme = btn.getAttribute('data-theme');
      setTheme(theme);
    });
  });

  // Settings export backup
  elements.btnExportBackup.addEventListener('click', () => {
    const backup = NotesStore.exportBackup();
    const blob = new Blob([backup], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aethernote_backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });

  // Settings import backup
  elements.btnImportTrigger.addEventListener('click', () => {
    elements.importFileInput.click();
  });

  elements.importFileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const success = NotesStore.importBackup(event.target.result);
      if (success) {
        alert("Backup imported successfully!");
        elements.modalSettings.style.display = 'none';
        unselectNote();
        renderAll();
      } else {
        alert("Error importing backup. Please verify it is a valid backup file.");
      }
    };
    reader.readAsText(file);
    // Reset file input value so same file can be loaded again
    elements.importFileInput.value = '';
  });

  // Reset database button
  elements.btnResetData.addEventListener('click', () => {
    if (confirm("Are you sure you want to restore starter notes and clear all your changes?")) {
      NotesStore.clearAll();
      elements.modalSettings.style.display = 'none';
      unselectNote();
      renderAll();
    }
  });

  // Delete Confirmation Modal buttons
  elements.btnCloseDelete.addEventListener('click', closeDeleteModal);
  elements.btnDeleteCancel.addEventListener('click', closeDeleteModal);
  elements.btnDeleteConfirmAction.addEventListener('click', confirmPermanentDelete);
  elements.modalDeleteConfirm.addEventListener('click', (e) => {
    if (e.target === elements.modalDeleteConfirm) {
      closeDeleteModal();
    }
  });
}

// -------------------------------------------------------------
// STATE TRANSITIONS & NOTE EDIT CONTROLS
// -------------------------------------------------------------
function selectNote(noteId) {
  // Flush any pending save for the previous note before switching!
  flushPendingSave();

  const notes = NotesStore.getNotes();
  const note = notes.find(n => n.id === noteId);
  if (!note) return;

  state.currentNoteId = noteId;

  // Highlight active card
  document.querySelectorAll('.note-card').forEach(card => {
    card.classList.toggle('active', card.getAttribute('data-id') === noteId);
  });

  // Populate Editor Fields
  elements.noteTitle.value = note.title;
  elements.editorTextarea.value = note.content;
  elements.noteCategory.value = note.category;
  elements.noteTags.value = note.tags.join(', ');

  // Update Pin icon active state
  elements.btnPin.classList.toggle('active', note.isPinned);

  // Update Delete Icon based on trash status
  if (note.isTrashed) {
    elements.btnDelete.title = 'Delete Permanently';
    elements.btnDelete.classList.add('danger');
    // Hide metadata, toolbar, and textarea changes in Trash
    elements.noteCategory.disabled = true;
    elements.noteTags.disabled = true;
    elements.noteTitle.disabled = true;
    elements.editorTextarea.disabled = true;
    elements.editorToolbar.style.display = 'none';
    
    // Auto switch to preview mode in Trash
    setEditorPreviewView(true);
  } else {
    elements.btnDelete.title = 'Move to Trash';
    elements.btnDelete.classList.remove('danger');
    elements.noteCategory.disabled = false;
    elements.noteTags.disabled = false;
    elements.noteTitle.disabled = false;
    elements.editorTextarea.disabled = false;
    elements.editorToolbar.style.display = 'flex';
    
    // Restore saved preview toggle state
    setEditorPreviewView(state.previewMode === 'preview');
  }

  // Update Stats and Preview Panel
  updateStatsAndPreview();

  // Show Canvas
  elements.noNoteCanvas.style.display = 'none';
  elements.editorCanvas.classList.remove('hidden');

  // Mobile responsive layout shifts
  if (window.innerWidth <= 640) {
    elements.notesListColumn.classList.add('hidden');
    elements.mobileBack.style.display = 'flex';
  } else {
    elements.mobileBack.style.display = 'none';
  }

  // Set Save Indicator
  elements.saveIndicator.className = 'save-indicator saved';
  elements.saveIndicatorText.textContent = 'Saved';
  refreshIcons();
}

function unselectNote() {
  state.currentNoteId = null;
  elements.noNoteCanvas.style.display = 'flex';
  elements.editorCanvas.classList.add('hidden');
  document.querySelectorAll('.note-card').forEach(card => card.classList.remove('active'));
}

function createNewNote() {
  // Determine appropriate category
  let defaultCategory = 'Personal';
  if (['Work', 'Personal', 'Ideas'].includes(state.currentFolder)) {
    defaultCategory = state.currentFolder;
  }

  const newNote = NotesStore.saveNote({
    title: '',
    content: '',
    category: defaultCategory,
    tags: state.selectedTag ? [state.selectedTag] : []
  });

  // Re-render notes
  renderAll();
  
  // Select newly created note
  selectNote(newNote.id);
  
  // Focus title input
  elements.noteTitle.focus();
}

// Update note data (autosave triggers)
function updateNoteData(changes) {
  if (!state.currentNoteId) return;

  // If we are starting edits on a different note, flush the previous one first
  if (pendingNoteId && pendingNoteId !== state.currentNoteId) {
    flushPendingSave();
  }

  pendingNoteId = state.currentNoteId;
  pendingChanges = { ...pendingChanges, ...changes };

  // Set visual feedback
  elements.saveIndicator.className = 'save-indicator saving';
  elements.saveIndicatorText.textContent = 'Saving...';
  refreshIcons();

  if (saveTimeout) clearTimeout(saveTimeout);

  // Debounce saving database updates
  saveTimeout = setTimeout(() => {
    flushPendingSave();
  }, 400);
}

// Flush pending changes immediately to local storage
function flushPendingSave() {
  if (!pendingNoteId) return;

  if (saveTimeout) {
    clearTimeout(saveTimeout);
    saveTimeout = null;
  }

  const noteIdToSave = pendingNoteId;
  const changesToSave = { ...pendingChanges };

  // Reset pending track parameters BEFORE saving to prevent conflicts
  pendingNoteId = null;
  pendingChanges = {};

  const updated = NotesStore.saveNote({
    id: noteIdToSave,
    ...changesToSave
  });

  // Re-render note card content
  const card = document.querySelector(`.note-card[data-id="${noteIdToSave}"]`);
  if (card) {
    const dateStr = new Date(updated.updatedAt).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric'
    });
    const snippet = updated.content
      ? updated.content.replace(/[#*`>_\n]/g, ' ').substring(0, 70)
      : 'No additional content';

    const titleEl = card.querySelector('.note-card-title');
    const snippetEl = card.querySelector('.note-card-snippet');
    const dateEl = card.querySelector('.note-card-date');
    
    if (titleEl) titleEl.textContent = updated.title || 'Untitled Note';
    if (snippetEl) snippetEl.textContent = snippet;
    if (dateEl) dateEl.textContent = dateStr;
  }

  // Refresh folder counts
  updateFolderCounts();

  // Re-render tags and note lists when tags change
  if (changesToSave.tags !== undefined) {
    renderTags();
  }

  // If the saved note is still the active one, show "Saved"
  if (state.currentNoteId === noteIdToSave) {
    elements.saveIndicator.className = 'save-indicator saved';
    elements.saveIndicatorText.textContent = 'Saved';
    refreshIcons();
  }
}

// Delete Note Action
function deleteCurrentNote() {
  if (!state.currentNoteId) return;

  const notes = NotesStore.getNotes();
  const note = notes.find(n => n.id === state.currentNoteId);
  if (!note) return;

  if (note.isTrashed) {
    // If already trashed, open the permanent delete confirmation modal
    openDeleteModal(note.title);
  } else {
    // Soft trash
    NotesStore.trashNote(state.currentNoteId);
    unselectNote();
    renderAll();
  }
}

// Permanent Delete Confirmations
function openDeleteModal(title) {
  elements.deleteModalText.innerHTML = `Are you sure you want to permanently delete <strong>"${escapeHTML(title) || 'this note'}"</strong>? This action is irreversible.`;
  elements.modalDeleteConfirm.style.display = 'flex';
}

function closeDeleteModal() {
  elements.modalDeleteConfirm.style.display = 'none';
}

function confirmPermanentDelete() {
  if (!state.currentNoteId) return;
  NotesStore.deleteNotePermanently(state.currentNoteId);
  closeDeleteModal();
  unselectNote();
  renderAll();
}

// Toggle Markdown Preview View
function togglePreviewMode() {
  if (state.previewMode === 'edit') {
    state.previewMode = 'preview';
    setEditorPreviewView(true);
  } else {
    state.previewMode = 'edit';
    setEditorPreviewView(false);
  }
}

function setEditorPreviewView(showPreview) {
  if (showPreview) {
    elements.editorWorkspace.classList.add('preview-only');
    elements.btnPreviewToggle.classList.add('active');
    elements.btnPreviewToggle.title = 'Edit Note';
    elements.btnPreviewToggle.innerHTML = '<i data-lucide="edit-2"></i>';
  } else {
    elements.editorWorkspace.classList.remove('preview-only');
    elements.btnPreviewToggle.classList.remove('active');
    elements.btnPreviewToggle.title = 'Preview Note';
    elements.btnPreviewToggle.innerHTML = '<i data-lucide="eye"></i>';
  }
  refreshIcons();
}

// Update Stats counter & Markdown parser preview pane
function updateStatsAndPreview() {
  const text = elements.editorTextarea.value;
  
  // 1. Update counts
  const stats = EditorEngine.getStats(text);
  elements.statWords.textContent = `${stats.words} word${stats.words === 1 ? '' : 's'}`;
  elements.statChars.textContent = `${stats.characters} character${stats.characters === 1 ? '' : 's'}`;
  elements.statReadTime.textContent = `${stats.readTime} min read`;

  // 2. Render Markdown preview
  elements.editorPreview.innerHTML = EditorEngine.parseMarkdown(text);
}

// -------------------------------------------------------------
// UTILITIES
// -------------------------------------------------------------
function setTheme(themeName) {
  state.theme = themeName;
  elements.body.setAttribute('data-theme', themeName);
  localStorage.setItem('aethernote_theme', themeName);

  // Sync settings modal buttons
  elements.themeBtns.forEach(btn => {
    const activeTheme = btn.getAttribute('data-theme');
    btn.classList.toggle('active', activeTheme === themeName);
  });
}

function escapeHTML(str) {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function refreshIcons() {
  if (window.lucide) {
    window.lucide.createIcons();
  }
}

// Launch App
init();
