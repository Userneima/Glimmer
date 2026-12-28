import React from 'react';
import { Download } from 'lucide-react';
import { Input } from '../UI/Input';
import { Button } from '../UI/Button';
import { t } from '../../i18n';
import type { Diary } from '../../types';
import { isLongTermMasterDiary } from '../../utils/diarySystem';

interface DiaryHeaderProps {
  diary: Diary;
  isMobile?: boolean;
  onTitleChange: (title: string) => void;
  /** 在标题里按回车：光标到正文。 */
  onTitleEnter: () => void;
  onExport: () => void;
  onFinishTemplate?: () => void;
  onResetTemplate?: () => void;
}

// 标题这一行只放标题和导出。字数和最后编辑时间挪到正上方的工具条右侧，
// 它们和标题不在一个层级，不值得各占一行。
export const DiaryHeader: React.FC<DiaryHeaderProps> = ({
  diary,
  isMobile = false,
  onTitleChange,
  onTitleEnter,
  onExport,
  onFinishTemplate,
  onResetTemplate,
}) => {
  const isLongTermMaster = isLongTermMasterDiary(diary);
  const titlePlaceholder = diary.isTemplateDiary ? t('Leave blank to use date only') : t('Untitled');

  return (
    <div>
      <div className={`glimmer-content-column ${isMobile ? 'pt-3 pb-3' : 'pt-4 pb-3'}`}>
        {diary.isTemplateDiary && (
          <div className="glimmer-info-strip mb-2 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl px-3 py-2 text-sm">
            <span className="min-w-0 flex-1">{t('Editing the new diary template. Changes save automatically and apply to the next new diary.')}</span>
            <div className="flex shrink-0 items-center gap-2">
              {onResetTemplate && (
                <button
                  type="button"
                  onClick={onResetTemplate}
                  className="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-[var(--glimmer-surface-card-hover)] hover:text-slate-800"
                >
                  {t('Restore default')}
                </button>
              )}
              {onFinishTemplate && (
                <button
                  type="button"
                  onClick={onFinishTemplate}
                  className="rounded-lg bg-sky-500 px-3 py-1 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-sky-600"
                >
                  {t('Done')}
                </button>
              )}
            </div>
          </div>
        )}
        {isLongTermMaster && (
          <div className="mb-1.5">
            <span className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700">
              {t('System Document')}
            </span>
          </div>
        )}
        <div className="flex min-w-0 items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <Input
              value={diary.title}
              onChange={(e) => onTitleChange(e.target.value)}
              onKeyDown={(e) => {
                // 输入法选字时的回车是确认选字（Safari 里 isComposing 已经是 false，只能认 229）。
                if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.keyCode === 229) return;
                e.preventDefault();
                onTitleEnter();
              }}
              placeholder={titlePlaceholder}
              variant="minimal"
              disabled={isLongTermMaster}
              className={(isMobile ? 'text-xl' : 'text-2xl') + ' font-bold border-none focus:ring-0 px-0 w-full min-w-0 tracking-tight'}
              style={{ color: 'var(--aurora-primary)', opacity: isLongTermMaster ? 1 : undefined, paddingInline: 0 }}
            />
          </div>
          {!diary.isTemplateDiary && (
            <Button
              type="button"
              variant="glass"
              size="sm"
              onClick={onExport}
              title={t('Export Current Diary')}
              aria-label={t('Export Current Diary')}
              className="shrink-0"
            >
              <Download size={16} strokeWidth={1.9} />
              {!isMobile && <span>{t('Export')}</span>}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};
