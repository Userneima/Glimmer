import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { useShortcuts } from '../../hooks/useShortcuts';
import {
  SHORTCUT_GROUPS,
  assignShortcut,
  comboFromEvent,
  comboLabel,
  defaultCombo,
  isCustomized,
  isFixedShortcut,
  resetAllShortcuts,
  shortcutLabel,
  shortcutName,
  type ShortcutId,
} from '../../utils/shortcuts';
import { SettingsSection } from './SettingsSection';

const GROUP_DESCRIPTIONS: Record<string, string> = {
  日记: '光标在哪都能用。',
  文字: '先选中文字再按；没选中时，对接下来输入的字生效。默认颜色在选中文字后的工具条里改。',
  段落: '对光标所在的段落生效，再按一次标题、列表或引用就取消。',
  编辑: '这几个和缩进一样是系统通用按键，不能改。',
};

const MODIFIER_KEYS = new Set(['Meta', 'Control', 'Alt', 'Shift', 'CapsLock']);

type Conflict = { combo: string; with: ShortcutId };

const ShortcutRow: React.FC<{
  id: ShortcutId;
  isRecording: boolean;
  onRecord: () => void;
  onStop: () => void;
}> = ({ id, isRecording, onRecord, onStop }) => {
  const rowRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const label = shortcutLabel(id);
  const name = shortcutName(id);

  const start = () => {
    setError(null);
    setConflict(null);
    onRecord();
  };

  const assign = (combo: string, replace = false) => {
    const result = assignShortcut(id, combo, replace);
    if (result.status === 'reserved') {
      setConflict(null);
      setError(`${comboLabel(combo)} 是系统或常用按键，换一个。`);
      return;
    }
    if (result.status === 'conflict') {
      setError(null);
      setConflict({ combo, with: result.with });
      return;
    }
    onStop();
  };
  const assignRef = useRef(assign);
  useEffect(() => { assignRef.current = assign; });

  useEffect(() => {
    if (!isRecording) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      // Captured before the dialog, so Esc ends recording without closing settings.
      const isPlain = !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey;
      if (isPlain && (event.key === 'Tab' || event.key === 'Enter' || event.key === ' ')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat || MODIFIER_KEYS.has(event.key)) return;
      if (event.key === 'Escape') return onStop();
      if (isPlain && (event.key === 'Backspace' || event.key === 'Delete')) return assignRef.current('');
      const combo = comboFromEvent(event);
      if (combo) return assignRef.current(combo);
      setConflict(null);
      setError('要带上 ⌘ 或 Ctrl，再加一个字母、数字或符号键。');
    };
    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && rowRef.current?.contains(event.target)) return;
      onStop();
    };
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('pointerdown', handlePointerDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('pointerdown', handlePointerDown, true);
    };
  }, [isRecording, onStop]);

  return (
    <div ref={rowRef} className="py-1 text-sm">
      <div className="flex min-h-8 items-center justify-between gap-3">
        <dt className="text-slate-600">{name}</dt>
        <dd className="flex items-center gap-1">
          {isFixedShortcut(id) ? (
            <span className="whitespace-nowrap px-2 tabular-nums text-slate-400">{label}</span>
          ) : (
            <>
              {isCustomized(id) && !isRecording && (
                <button
                  type="button"
                  title={`恢复默认（${comboLabel(defaultCombo(id))}）`}
                  aria-label={`${name}恢复默认`}
                  onClick={() => {
                    start();
                    assign(defaultCombo(id));
                  }}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-[var(--glimmer-surface-card-hover)] hover:text-slate-700"
                >
                  <RotateCcw size={13} />
                </button>
              )}
              <button
                type="button"
                aria-label={`修改${name}快捷键`}
                onClick={isRecording ? onStop : start}
                className={`whitespace-nowrap rounded-lg border px-2 py-1 font-medium tabular-nums transition-colors ${
                  isRecording
                    ? 'glimmer-card-active text-sky-700'
                    : 'border-transparent text-slate-800 hover:border-[var(--glimmer-border)] hover:bg-[var(--glimmer-surface-card-hover)]'
                }`}
              >
                {isRecording ? '按下新按键…' : label || <span className="font-normal text-slate-400">未设置</span>}
              </button>
            </>
          )}
        </dd>
      </div>
      {isRecording && (
        <div className="pb-1 text-xs leading-5 text-slate-500" role="status">
          {conflict ? (
            <span className="flex flex-wrap items-center gap-x-2">
              {comboLabel(conflict.combo)} 现在是「{shortcutName(conflict.with)}」，换过来后它就没有快捷键了。
              <button
                type="button"
                onClick={() => assign(conflict.combo, true)}
                className="font-medium text-sky-700 hover:underline"
              >
                换过来
              </button>
              <button type="button" onClick={onStop} className="hover:underline">取消</button>
            </span>
          ) : error ?? 'Esc 取消，Delete 去掉快捷键'}
        </div>
      )}
    </div>
  );
};

export const SettingsShortcutsPanel: React.FC = () => {
  const customized = useShortcuts() !== '';
  const [recording, setRecording] = useState<ShortcutId | null>(null);
  const stop = React.useCallback(() => setRecording(null), []);

  return (
    <div className="space-y-6">
      <div className="flex min-h-7 items-center justify-between gap-3 text-xs text-slate-500">
        <span>点右边的按键就能改，改完马上生效。</span>
        {customized && (
          <button
            type="button"
            onClick={() => {
              stop();
              resetAllShortcuts();
            }}
            className="whitespace-nowrap rounded-lg px-2 py-1 font-medium text-sky-700 hover:bg-[var(--glimmer-surface-card-hover)]"
          >
            全部恢复默认
          </button>
        )}
      </div>
      {SHORTCUT_GROUPS.map((group) => (
        <SettingsSection key={group.title} title={group.title} description={GROUP_DESCRIPTIONS[group.title]}>
          <dl className="glimmer-card grid items-start gap-x-8 rounded-2xl border px-4 py-2 md:grid-cols-2">
            {group.items.map((item) => (
              <ShortcutRow
                key={item.id}
                id={item.id}
                isRecording={recording === item.id}
                onRecord={() => setRecording(item.id)}
                onStop={stop}
              />
            ))}
          </dl>
        </SettingsSection>
      ))}
    </div>
  );
};
