// State manager for AetherNote

const STORAGE_KEY = 'aethernote_notes';

// Default starter notes to showcase the app
const STARTER_NOTES = [
  {
    id: 'starter-1',
    title: 'Welcome to AetherNote ✨',
    content: `# Welcome to AetherNote!

AetherNote is a premium, high-performance Markdown notepad. We've designed this app to offer a clean, responsive, and gorgeous writing experience.

Here are a few quick tips to get started:

1. **Auto-save**: Every keystroke you make is saved instantly to your browser's local storage.
2. **Markdown Support**: Toggle the **Preview** button in the toolbar to see this document fully styled.
3. **Categories & Tags**: Use the editor's metadata bar to organize notes into categories (e.g. *Personal*, *Work*, *Ideas*) and tags (e.g. *tutorial*, *notes*).
4. **Favorites**: Click the pin icon in the note list to pin your important notes to the top.
5. **Trash System**: Deleting a note moves it to the trash first. You can recover it or empty the trash anytime.

*Start typing in this note to edit it, or click the **New Note** button in the sidebar to create a blank canvas!*`,
    category: 'Ideas',
    tags: ['tutorial', 'guide'],
    isPinned: true,
    isTrashed: false,
    createdAt: Date.now() - 3600000,
    updatedAt: Date.now() - 3600000
  },
  {
    id: 'starter-2',
    title: 'Markdown Cheat Sheet 📝',
    content: `# Markdown Quick Reference

Use these markdown rules to style your notes:

## Headers
# Header 1
## Header 2
### Header 3

## Emphasis
*This text will be italic*  
**This text will be bold**  
***This will be both***

## Lists
### Unordered
- Item 1
- Item 2
  - Sub-item 2a
  - Sub-item 2b

### Ordered
1. First item
2. Second item
3. Third item

## Code Blocks
Use backticks for \`inline code\`.

For code blocks, wrap with triple backticks:
\`\`\`javascript
function greet() {
  console.log("Hello, AetherNote!");
}
\`\`\`

## Quotes
> "The only way to do great work is to love what you do."
> — Steve Jobs

## Links
[Google](https://google.com)`,
    category: 'Work',
    tags: ['markdown', 'cheat-sheet'],
    isPinned: false,
    isTrashed: false,
    createdAt: Date.now() - 7200000,
    updatedAt: Date.now() - 7200000
  }
];

export const NotesStore = {
  // Get all notes
  getNotes() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) {
        // Initialize with starter notes if empty
        localStorage.setItem(STORAGE_KEY, JSON.stringify(STARTER_NOTES));
        return JSON.parse(JSON.stringify(STARTER_NOTES));
      }
      return JSON.parse(stored);
    } catch (e) {
      console.error("Failed to read from localStorage", e);
      return [];
    }
  },

  // Save all notes array back to store
  _saveAll(notes) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
      return true;
    } catch (e) {
      console.error("Failed to save to localStorage", e);
      return false;
    }
  },

  // Save single note (Create or Update)
  saveNote(noteData) {
    const notes = this.getNotes();
    const now = Date.now();
    let updatedNote;

    if (!noteData.id) {
      // Create new note
      updatedNote = {
        id: 'note_' + Math.random().toString(36).substr(2, 9) + '_' + now,
        title: noteData.title || 'Untitled Note',
        content: noteData.content || '',
        category: noteData.category || 'Personal',
        tags: Array.isArray(noteData.tags) ? noteData.tags : [],
        isPinned: !!noteData.isPinned,
        isTrashed: false,
        createdAt: now,
        updatedAt: now
      };
      notes.push(updatedNote);
    } else {
      // Update existing note
      const index = notes.findIndex(n => n.id === noteData.id);
      if (index !== -1) {
        updatedNote = {
          ...notes[index],
          title: noteData.title !== undefined ? noteData.title : notes[index].title,
          content: noteData.content !== undefined ? noteData.content : notes[index].content,
          category: noteData.category !== undefined ? noteData.category : notes[index].category,
          tags: Array.isArray(noteData.tags) ? noteData.tags : notes[index].tags,
          isPinned: noteData.isPinned !== undefined ? noteData.isPinned : notes[index].isPinned,
          isTrashed: noteData.isTrashed !== undefined ? noteData.isTrashed : notes[index].isTrashed,
          updatedAt: now
        };
        notes[index] = updatedNote;
      } else {
        // ID provided but not found, create new anyway
        updatedNote = {
          ...noteData,
          createdAt: now,
          updatedAt: now
        };
        notes.push(updatedNote);
      }
    }

    this._saveAll(notes);
    return updatedNote;
  },

  // Move note to trash
  trashNote(id) {
    const notes = this.getNotes();
    const note = notes.find(n => n.id === id);
    if (note) {
      note.isTrashed = true;
      note.isPinned = false; // Unpin when trashing
      note.updatedAt = Date.now();
      this._saveAll(notes);
    }
    return note;
  },

  // Restore note from trash
  restoreNote(id) {
    const notes = this.getNotes();
    const note = notes.find(n => n.id === id);
    if (note) {
      note.isTrashed = false;
      note.updatedAt = Date.now();
      this._saveAll(notes);
    }
    return note;
  },

  // Delete note permanently
  deleteNotePermanently(id) {
    let notes = this.getNotes();
    notes = notes.filter(n => n.id !== id);
    this._saveAll(notes);
    return true;
  },

  // Empty all notes in the trash
  emptyTrash() {
    let notes = this.getNotes();
    notes = notes.filter(n => !n.isTrashed);
    this._saveAll(notes);
    return true;
  },

  // Toggle Pinned Status
  togglePin(id) {
    const notes = this.getNotes();
    const note = notes.find(n => n.id === id);
    if (note) {
      note.isPinned = !note.isPinned;
      note.updatedAt = Date.now();
      this._saveAll(notes);
    }
    return note;
  },

  // Clear everything (Reset)
  clearAll() {
    localStorage.removeItem(STORAGE_KEY);
    return this.getNotes(); // Restores starters
  },

  // Export JSON string
  exportBackup() {
    const notes = this.getNotes();
    return JSON.stringify(notes, null, 2);
  },

  // Import JSON backup
  importBackup(jsonString) {
    try {
      const parsed = JSON.parse(jsonString);
      if (!Array.isArray(parsed)) throw new Error("Backup must be an array of notes");
      
      // Basic validation of keys
      const validated = parsed.map(note => {
        return {
          id: note.id || 'note_' + Math.random().toString(36).substr(2, 9) + '_' + Date.now(),
          title: note.title || 'Untitled Note',
          content: note.content || '',
          category: note.category || 'Personal',
          tags: Array.isArray(note.tags) ? note.tags : [],
          isPinned: !!note.isPinned,
          isTrashed: !!note.isTrashed,
          createdAt: note.createdAt || Date.now(),
          updatedAt: note.updatedAt || Date.now()
        };
      });

      this._saveAll(validated);
      return true;
    } catch (e) {
      console.error("Failed to import notes backup", e);
      return false;
    }
  }
};
