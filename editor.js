// Markdown parsing and formatting utilities for AetherNote

export const EditorEngine = {
  // Simple custom markdown to HTML parser
  parseMarkdown(markdownText) {
    if (!markdownText) return '<p class="empty-preview">Nothing to preview yet. Start typing above!</p>';
    
    // Escape HTML characters to prevent XSS
    let html = markdownText
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    // Code Blocks (```javascript ... ```)
    html = html.replace(/```(\w*)\n([\s\S]*?)```/gm, (match, lang, code) => {
      return `<pre class="code-block-wrapper"><code class="language-${lang}">${code.trim()}</code></pre>`;
    });

    // Inline Code (`code`)
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

    // Headers (# Header)
    html = html.replace(/^# (.*?)$/gm, '<h1>$1</h1>');
    html = html.replace(/^## (.*?)$/gm, '<h2>$1</h2>');
    html = html.replace(/^### (.*?)$/gm, '<h3>$1</h3>');
    html = html.replace(/^#### (.*?)$/gm, '<h4>$1</h4>');

    // Blockquotes (> Quote)
    html = html.replace(/^&gt; (.*?)$/gm, '<blockquote>$1</blockquote>');

    // Bold (**bold** or __bold__)
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/__([^_]+)__/g, '<strong>$1</strong>');

    // Italic (*italic* or _italic_)
    html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    html = html.replace(/_([^_]+)_/g, '<em>$1</em>');

    // Links ([text](url))
    html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');

    // Unordered Lists (- item or * item)
    // First, let's process block lists
    let lines = html.split('\n');
    let insideList = false;
    let listType = null; // 'ul' or 'ol'
    let outputLines = [];

    for (let i = 0; i < lines.length; i++) {
      let line = lines[i];
      let ulMatch = line.match(/^[-*]\s+(.*)$/);
      let olMatch = line.match(/^(\d+)\.\s+(.*)$/);

      if (ulMatch) {
        if (!insideList || listType !== 'ul') {
          if (insideList) {
            outputLines.push(`</${listType}>`);
          }
          outputLines.push('<ul>');
          insideList = true;
          listType = 'ul';
        }
        outputLines.push(`<li>${ulMatch[1]}</li>`);
      } else if (olMatch) {
        if (!insideList || listType !== 'ol') {
          if (insideList) {
            outputLines.push(`</${listType}>`);
          }
          outputLines.push('<ol>');
          insideList = true;
          listType = 'ol';
        }
        outputLines.push(`<li>${olMatch[2]}</li>`);
      } else {
        if (insideList) {
          outputLines.push(`</${listType}>`);
          insideList = false;
          listType = null;
        }
        // Handle paragraphs if not empty
        if (line.trim() !== '') {
          // Check if line is already an HTML block tag (like h1, pre, blockquote, etc.)
          if (!line.match(/^\s*<(h[1-4]|pre|blockquote|ul|ol|li)/)) {
            outputLines.push(`<p>${line}</p>`);
          } else {
            outputLines.push(line);
          }
        } else {
          // preserve line breaks
          outputLines.push('<br>');
        }
      }
    }

    if (insideList) {
      outputLines.push(`</${listType}>`);
    }

    return outputLines.join('\n').replace(/<br>\n<br>/g, '<br>');
  },

  // Calculate stats for a given text
  getStats(text) {
    if (!text) return { words: 0, characters: 0, readTime: 0 };

    const characters = text.length;
    const words = text.trim().split(/\s+/).filter(w => w.length > 0).length;
    
    // Average reading speed: 200 words per minute
    const readTime = Math.ceil(words / 200);

    return { words, characters, readTime };
  },

  // Apply Markdown formatting around textarea selections
  insertFormatting(textarea, type) {
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = textarea.value;
    const selectedText = text.substring(start, end);
    let replacement = '';
    let selectionOffset = 0;

    switch (type) {
      case 'bold':
        replacement = `**${selectedText || 'bold text'}**`;
        selectionOffset = selectedText ? 0 : 2; // Position cursor inside asterisks if no selection
        break;
      case 'italic':
        replacement = `*${selectedText || 'italic text'}*`;
        selectionOffset = selectedText ? 0 : 1;
        break;
      case 'code':
        replacement = `\`${selectedText || 'code'}\``;
        selectionOffset = selectedText ? 0 : 1;
        break;
      case 'heading':
        // Check if cursor is at the start of a line
        const beforeText = text.substring(0, start);
        const lineStart = beforeText.lastIndexOf('\n') + 1;
        const lineContent = text.substring(lineStart, start);
        if (lineContent.startsWith('# ')) {
          // Cycle to H2
          textarea.setSelectionRange(lineStart, lineStart + 2);
          textarea.focus();
          document.execCommand('insertText', false, '## ');
          return;
        } else if (lineContent.startsWith('## ')) {
          // Cycle to H3
          textarea.setSelectionRange(lineStart, lineStart + 3);
          textarea.focus();
          document.execCommand('insertText', false, '### ');
          return;
        } else if (lineContent.startsWith('### ')) {
          // Cycle back to regular
          textarea.setSelectionRange(lineStart, lineStart + 4);
          textarea.focus();
          document.execCommand('insertText', false, '');
          return;
        } else {
          // Insert H1
          textarea.setSelectionRange(lineStart, lineStart);
          textarea.focus();
          document.execCommand('insertText', false, '# ');
          return;
        }
      case 'list':
        replacement = `\n- ${selectedText || 'list item'}`;
        break;
      case 'numlist':
        replacement = `\n1. ${selectedText || 'list item'}`;
        break;
      case 'quote':
        replacement = `\n> ${selectedText || 'quote'}`;
        break;
      case 'link':
        replacement = `[${selectedText || 'link text'}](https://example.com)`;
        selectionOffset = selectedText ? 0 : 1;
        break;
      default:
        return;
    }

    textarea.focus();
    // Use execCommand so undo history is preserved
    document.execCommand('insertText', false, replacement);

    // If there was no selection, adjust cursor position to be inside the formatting characters
    if (!selectedText && selectionOffset > 0) {
      const newCursorPos = start + replacement.length - selectionOffset;
      textarea.setSelectionRange(newCursorPos, newCursorPos);
    }
  }
};
