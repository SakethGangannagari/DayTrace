import { useEffect, useMemo, useRef } from 'react';
import {
  Bold,
  Italic,
  Underline,
  List,
  ListOrdered,
  Quote,
  Heading2,
  Code,
  Undo2,
  Redo2,
  RemoveFormatting,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { sanitizeHtml, stripHtml } from '../../lib/sanitize';

const TOOLBAR_BUTTONS = [
  { cmd: 'bold', icon: Bold, label: 'Bold (Ctrl+B)' },
  { cmd: 'italic', icon: Italic, label: 'Italic (Ctrl+I)' },
  { cmd: 'underline', icon: Underline, label: 'Underline (Ctrl+U)' },
  { divider: true },
  { cmd: 'formatBlock', value: 'H2', icon: Heading2, label: 'Section Heading' },
  { cmd: 'insertUnorderedList', icon: List, label: 'Bullet List' },
  { cmd: 'insertOrderedList', icon: ListOrdered, label: 'Numbered List' },
  { cmd: 'formatBlock', value: 'BLOCKQUOTE', icon: Quote, label: 'Blockquote' },
  { cmd: 'insertCode', icon: Code, label: 'Inline Code' },
  { divider: true },
  { cmd: 'removeFormat', icon: RemoveFormatting, label: 'Clear Formatting' },
  { cmd: 'undo', icon: Undo2, label: 'Undo (Ctrl+Z)' },
  { cmd: 'redo', icon: Redo2, label: 'Redo (Ctrl+Y)' },
];

export function RichTextEditor({
  value,
  onChange,
  placeholder = "What's on your mind today?",
  focusMode = false,
  onToggleFocusMode,
  totalWordsOverride,
}) {
  const editorRef = useRef(null);
  const lastHtmlRef = useRef('');

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (value !== lastHtmlRef.current) {
      el.innerHTML = sanitizeHtml(value || '');
      lastHtmlRef.current = value || '';
    }
  }, [value]);

  const emitChange = () => {
    const el = editorRef.current;
    if (!el) return;
    const raw = el.innerHTML;
    lastHtmlRef.current = raw;
    onChange?.(raw);
  };

  const applyCommand = (btn) => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();

    if (btn.cmd === 'insertCode') {
      const sel = window.getSelection();
      const selected = sel?.toString();
      if (selected) {
        document.execCommand('insertHTML', false, `<code>${selected.replace(/[<>]/g, '')}</code>`);
      } else {
        document.execCommand('insertHTML', false, '<code>code</code>');
      }
    } else if (btn.cmd === 'formatBlock') {
      document.execCommand('formatBlock', false, btn.value);
    } else {
      document.execCommand(btn.cmd, false, btn.value || null);
    }
    emitChange();
  };

  const stats = useMemo(() => {
    const plain = stripHtml(value || '');
    const chars = plain.length;
    const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
    return { chars, words: totalWordsOverride ?? words };
  }, [value, totalWordsOverride]);

  return (
    <div className="flex flex-col rounded-2xl border border-slate-200/80 dark:border-[#263247] bg-white dark:bg-[#111827] overflow-hidden focus-within:border-[#7C3AED]/70 focus-within:ring-2 focus-within:ring-[#7C3AED]/10 transition">
      {/* Elegant Formatting Toolbar with Tooltips */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-slate-100 dark:border-[#263247] bg-[#F8FAFC] dark:bg-[#151F32]">
        <div className="flex flex-wrap items-center gap-0.5">
          {TOOLBAR_BUTTONS.map((btn, i) => {
            if (btn.divider) {
              return (
                <div
                  key={`d-${i}`}
                  className="w-px h-4 bg-slate-200 dark:bg-[#263247] mx-1.5"
                />
              );
            }
            const Icon = btn.icon;
            return (
              <button
                key={btn.label}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  applyCommand(btn);
                }}
                title={btn.label}
                aria-label={btn.label}
                className="group relative p-2 rounded-lg text-slate-500 dark:text-[#94A3B8] hover:bg-white dark:hover:bg-[#1E293B] hover:text-[#7C3AED] dark:hover:text-[#C4B5FD] transition"
              >
                <Icon className="w-[15px] h-[15px]" />
                <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#111827] dark:bg-[#0B1120] border border-slate-700/60 px-2 py-1 text-[10px] font-medium text-white shadow-lg z-20">
                  {btn.label}
                </span>
              </button>
            );
          })}
        </div>

        {onToggleFocusMode && (
          <button
            type="button"
            onClick={onToggleFocusMode}
            title={focusMode ? 'Exit Focus Mode (Esc)' : 'Fullscreen Focus Mode'}
            aria-label={focusMode ? 'Exit Focus Mode' : 'Enter Focus Mode'}
            className={`group relative inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
              focusMode
                ? 'bg-[#7C3AED] text-white'
                : 'text-slate-500 dark:text-[#94A3B8] hover:bg-white dark:hover:bg-[#1E293B] hover:text-[#7C3AED] dark:hover:text-[#C4B5FD]'
            }`}
          >
            {focusMode ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Exit Focus</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Focus</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Distraction-Free Document Canvas */}
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        data-placeholder={placeholder}
        onInput={emitChange}
        onBlur={emitChange}
        className={`editor-editable diary-prose leading-[1.8] text-[15.5px] text-[#111827] dark:text-[#F8FAFC] overflow-y-auto px-6 py-5 focus:outline-none ${
          focusMode ? 'min-h-[60vh]' : 'min-h-[380px] max-h-[680px]'
        }`}
      />

      {/* Editor Bottom Status Bar */}
      <div className="flex items-center justify-between gap-4 px-5 py-2.5 border-t border-slate-100 dark:border-[#263247] bg-[#F8FAFC]/80 dark:bg-[#151F32]/70 text-[11px] font-medium text-slate-500 dark:text-[#94A3B8] tabular-nums">
        <div className="flex items-center gap-3">
          <span>{stats.words} {stats.words === 1 ? 'word' : 'words'}</span>
          <span className="text-slate-300 dark:text-[#263247]">•</span>
          <span>{stats.chars} {stats.chars === 1 ? 'character' : 'characters'}</span>
        </div>
        <span className="hidden sm:inline text-slate-400 dark:text-[#64748B]">
          Ctrl+S to save draft
        </span>
      </div>
    </div>
  );
}
