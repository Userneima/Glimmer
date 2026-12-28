import { getUiSetting, removeUiSetting, setUiSetting } from './uiSetting';

// The one list of editor shortcuts: the settings page, every toolbar tooltip and
// the key handler (components/Editor/EditorShortcuts.ts) read from here.
const CUSTOM_KEYS_KEY = 'glimmer-shortcuts';

export type ShortcutId =
  | 'bold' | 'italic' | 'underline' | 'strike' | 'code' | 'highlight' | 'defaultColor'
  | 'heading1' | 'heading2' | 'heading3' | 'heading4' | 'heading5' | 'heading6' | 'paragraph'
  | 'orderedList' | 'bulletList' | 'taskList' | 'indent' | 'outdent' | 'quote'
  | 'undo' | 'redo' | 'lineBreak' | 'link' | 'search' | 'newDiary';

const DEFAULT_KEYS: Record<ShortcutId, string> = {
  bold: 'Mod+B',
  italic: 'Mod+I',
  underline: 'Mod+U',
  strike: 'Mod+Shift+S',
  code: 'Mod+E',
  highlight: 'Mod+Shift+H',
  defaultColor: 'Mod+Shift+X',
  heading1: 'Mod+Alt+1',
  heading2: 'Mod+Alt+2',
  heading3: 'Mod+Alt+3',
  heading4: 'Mod+Alt+4',
  heading5: 'Mod+Alt+5',
  heading6: 'Mod+Alt+6',
  paragraph: 'Mod+Alt+0',
  orderedList: 'Mod+Shift+7',
  bulletList: 'Mod+Shift+8',
  taskList: 'Mod+Shift+9',
  indent: 'Tab',
  outdent: 'Shift+Tab',
  quote: 'Mod+Shift+B',
  undo: 'Mod+Z',
  redo: 'Mod+Shift+Z',
  lineBreak: 'Shift+Enter',
  link: 'Mod+K',
  search: 'Mod+F',
  newDiary: 'Mod+N',
};

// Tab and Return belong to lists, undo and redo to the macOS Edit menu; moving
// them would leave the system's own binding still firing.
const FIXED_IDS: ReadonlySet<ShortcutId> = new Set(['indent', 'outdent', 'lineBreak', 'undo', 'redo']);
export const isFixedShortcut = (id: ShortcutId) => FIXED_IDS.has(id);

// These work wherever the focus is, not only in the text.
export const isAppShortcut = (id: ShortcutId) => id === 'search' || id === 'newDiary';

// A browser keeps Cmd+N for itself, so only the desktop app offers it.
const isDesktop = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export const SHORTCUT_GROUPS: { title: string; items: { id: ShortcutId; label: string }[] }[] = [
  {
    title: '日记',
    items: [
      { id: 'search', label: '搜索日记' },
      ...(isDesktop ? [{ id: 'newDiary' as const, label: '新建日记' }] : []),
    ],
  },
  {
    title: '文字',
    items: [
      { id: 'bold', label: '加粗' },
      { id: 'defaultColor', label: '默认颜色 / 恢复' },
      { id: 'italic', label: '斜体' },
      { id: 'underline', label: '下划线' },
      { id: 'strike', label: '删除线' },
      { id: 'highlight', label: '高亮' },
      { id: 'code', label: '行内代码' },
      { id: 'link', label: '加链接 / 改链接' },
    ],
  },
  {
    title: '段落',
    items: [
      { id: 'heading1', label: '标题 1' },
      { id: 'heading2', label: '标题 2' },
      { id: 'heading3', label: '标题 3' },
      { id: 'heading4', label: '标题 4' },
      { id: 'heading5', label: '标题 5' },
      { id: 'heading6', label: '标题 6' },
      { id: 'paragraph', label: '普通正文' },
      { id: 'orderedList', label: '有序列表' },
      { id: 'bulletList', label: '无序列表' },
      { id: 'taskList', label: '任务列表' },
      { id: 'quote', label: '引用' },
      { id: 'indent', label: '缩进' },
      { id: 'outdent', label: '撤回缩进' },
    ],
  },
  {
    title: '编辑',
    items: [
      { id: 'undo', label: '撤销' },
      { id: 'redo', label: '重做' },
      { id: 'lineBreak', label: '段内换行' },
    ],
  },
];

const ALL_ITEMS = SHORTCUT_GROUPS.flatMap((group) => group.items);
export const shortcutName = (id: ShortcutId) => ALL_ITEMS.find((item) => item.id === id)?.label ?? id;

// Taken by the system, the app menu or the browser before the editor sees them,
// or so ingrained (copy, paste) that rebinding them would break writing.
const RESERVED = new Set([
  ...'ACVXQWHMNTRPF,'.split('').map((key) => `Mod+${key}`),
  'Mod+Shift+V', 'Mod+Shift+Q', 'Mod+Alt+H', 'Mod+Shift+3', 'Mod+Shift+4', 'Mod+Shift+5',
]);

const isApple = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

const PUNCTUATION: Record<string, string> = {
  Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[',
  BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`',
};

/** `Mod+Shift+X` for a key press, or null when it is not a usable combination. */
export const comboFromEvent = (event: KeyboardEvent): string | null => {
  // Option and Shift change `key` into a symbol, so only plain letters come from
  // it (that respects the keyboard layout); the rest comes from the physical key.
  const key = /^[a-z]$/i.test(event.key)
    ? event.key.toUpperCase()
    : event.code.match(/^(?:Key|Digit)(.)$/)?.[1] ?? PUNCTUATION[event.code];
  const mod = isApple ? event.metaKey : event.ctrlKey;
  const control = isApple && event.ctrlKey;
  if (!key || !(mod || control)) return null;
  return [mod && 'Mod', control && 'Ctrl', event.altKey && 'Alt', event.shiftKey && 'Shift', key]
    .filter(Boolean)
    .join('+');
};

// Defaults are written for reading; this puts them in comboFromEvent's order.
const normalize = (combo: string) => {
  const parts = combo.split('+');
  const key = parts.pop();
  return [...['Mod', 'Ctrl', 'Alt', 'Shift'].filter((name) => parts.includes(name)), key].join('+');
};

type CustomKeys = Partial<Record<ShortcutId, string>>;
let parsedFrom: string | null = null;
let customKeys: CustomKeys = {};

const readCustomKeys = (): CustomKeys => {
  const raw = getUiSetting(CUSTOM_KEYS_KEY);
  if (raw === parsedFrom) return customKeys;
  parsedFrom = raw;
  customKeys = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === 'object') {
      Object.entries(parsed).forEach(([id, combo]) => {
        if (id in DEFAULT_KEYS && !isFixedShortcut(id as ShortcutId) && typeof combo === 'string') {
          customKeys[id as ShortcutId] = combo;
        }
      });
    }
  } catch {
    // Unreadable: fall back to the defaults.
  }
  return customKeys;
};

const listeners = new Set<() => void>();
export const subscribeShortcuts = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
export const shortcutsSnapshot = () => getUiSetting(CUSTOM_KEYS_KEY) ?? '';

const save = (next: CustomKeys) => {
  if (Object.keys(next).length === 0) removeUiSetting(CUSTOM_KEYS_KEY);
  else setUiSetting(CUSTOM_KEYS_KEY, JSON.stringify(next));
  listeners.forEach((listener) => listener());
};

export const defaultCombo = (id: ShortcutId) => normalize(DEFAULT_KEYS[id]);
/** Empty string when the shortcut was removed. */
export const currentCombo = (id: ShortcutId) => readCustomKeys()[id] ?? defaultCombo(id);
export const isCustomized = (id: ShortcutId) => readCustomKeys()[id] !== undefined;

const IDS = Object.keys(DEFAULT_KEYS) as ShortcutId[];
export const shortcutForCombo = (combo: string) => IDS.find((id) => currentCombo(id) === combo);
/** A default key that no longer does anything: its built-in binding must stay quiet. */
export const isRetiredDefault = (combo: string) => (
  IDS.some((id) => !isAppShortcut(id) && defaultCombo(id) === combo) && !shortcutForCombo(combo)
);

export type AssignResult =
  | { status: 'saved' }
  | { status: 'reserved' }
  | { status: 'conflict'; with: ShortcutId };

/** With `replace`, the shortcut that held the combination loses it. */
export const assignShortcut = (id: ShortcutId, combo: string, replace = false): AssignResult => {
  if (RESERVED.has(combo) && combo !== defaultCombo(id)) return { status: 'reserved' };
  const next = { ...readCustomKeys() };
  const holder = combo ? shortcutForCombo(combo) : undefined;
  if (holder && holder !== id) {
    if (isFixedShortcut(holder)) return { status: 'reserved' };
    if (!replace) return { status: 'conflict', with: holder };
    next[holder] = '';
  }
  if (combo === defaultCombo(id)) delete next[id];
  else next[id] = combo;
  save(next);
  return { status: 'saved' };
};

export const resetAllShortcuts = () => save({});

const APPLE_SYMBOLS: Record<string, string> = { Mod: '⌘', Ctrl: '⌃', Shift: '⇧', Alt: '⌥', Enter: '↩' };

export const comboLabel = (combo: string) => {
  const parts = combo.split('+');
  return isApple
    ? parts.map((key) => APPLE_SYMBOLS[key] ?? key).join(' ')
    : parts.map((key) => (key === 'Mod' ? 'Ctrl' : key)).join('+');
};

export const shortcutLabel = (id: ShortcutId) => comboLabel(currentCombo(id));

export const withShortcut = (title: string, id: ShortcutId) => {
  const label = shortcutLabel(id);
  return label ? `${title}（${label}）` : title;
};
