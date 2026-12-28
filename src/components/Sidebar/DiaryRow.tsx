import React from 'react';
import { Folder, MoreHorizontal, Trash2 } from 'lucide-react';
import type { Diary } from '../../types';
import { diaryDay, splitDiaryTitle, weekdayLabel } from '../../utils/date';
import { getDiaryPreviewText } from '../../utils/diaryPreview';
import { highlightTerms, searchSnippet, type TextSegment } from '../../utils/diarySearch';
import { t } from '../../i18n';

const Highlighted: React.FC<{ segments: TextSegment[] }> = ({ segments }) => segments.map((segment, index) => (
  segment.hit ? <mark key={index} className="search-hit">{segment.text}</mark> : segment.text
));

interface DiaryRowProps {
  diary: Diary;
  isActive: boolean;
  terms: string[];
  /** 列表按月分了组时，日期栏只写几号；否则写「12/28」。 */
  grouped: boolean;
  /** 今年：不分组时，别的年份的日记在日期栏补上年份。 */
  currentYear: number;
  rowRef?: React.Ref<HTMLDivElement>;
  onOpen: () => void;
  onMove: () => void;
  onDelete: () => void;
  /** 触屏上的「⋯」：点开再选移动或删除。 */
  onMore: () => void;
}

// 一行日记：左边日期栏（几号 + 星期），右边名字和两行正文预览。
// 标题里的日期已经在日期栏里，名字只写日期后面那部分；没起名字的直接显示正文。
// 没写日期的笔记按创建那天放进日期栏，颜色调淡，表示这一天是推出来的。
export const DiaryRow: React.FC<DiaryRowProps> = ({
  diary, isActive, terms, grouped, currentYear, rowRef, onOpen, onMove, onDelete, onMore,
}) => {
  const { day: titleDay, name } = splitDiaryTitle(diary.title);
  const day = titleDay ?? diaryDay(diary);
  const snippet = terms.length > 0 ? searchSnippet(diary, terms) : null;
  const previewText = snippet ? '' : getDiaryPreviewText(diary.content, diary.id);
  // 搜的是标题里的日期（如 1228）：日期已经挪进日期栏，命中标记也打在日期栏上。
  const dateHit = titleDay !== null && terms.some((term) => /^\d+$/.test(term) && diary.title.trim().slice(0, 8).includes(term));
  const fullTitle = (diary.title || '').trim() || t('Untitled');

  return (
    <div
      ref={rowRef}
      draggable
      className={`glimmer-diary-row group ${isActive ? 'is-active' : ''}`}
      onClick={onOpen}
      tabIndex={0}
      aria-current={isActive ? 'true' : undefined}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
        e.preventDefault();
        onOpen();
      }}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('application/x-diary-id', diary.id);
      }}
      title={fullTitle}
    >
      <div className={`diary-row-date${titleDay ? '' : ' is-inferred'}${grouped ? '' : ' is-full'}`}>
        <span className="diary-row-day">
          {dateHit
            ? <mark className="search-hit">{grouped ? day.getDate() : `${day.getMonth() + 1}/${day.getDate()}`}</mark>
            : grouped ? day.getDate() : `${day.getMonth() + 1}/${day.getDate()}`}
        </span>
        <span className="diary-row-weekday">
          {!grouped && day.getFullYear() !== currentYear
            ? `${String(day.getFullYear()).slice(2)}·${weekdayLabel(day)}`
            : weekdayLabel(day)}
        </span>
      </div>
      <div className="diary-row-body">
        {name && (
          <h3 className="diary-row-name">
            {terms.length > 0 ? <Highlighted segments={highlightTerms(name, terms)} /> : name}
          </h3>
        )}
        <p className={`diary-row-preview ${snippet || previewText ? '' : 'is-empty'}`}>
          {snippet ? <Highlighted segments={snippet} /> : previewText || t('Nothing written yet')}
        </p>
      </div>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onMore(); }}
        className="diary-row-more"
        aria-label={`「${fullTitle}」的更多操作`}
      >
        <MoreHorizontal size={16} />
      </button>
      <div className="diary-row-actions">
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onMove(); }}
          className="diary-row-action"
          title={t('Move to Folder')}
          aria-label={t('Move to Folder')}
        >
          <Folder size={15} strokeWidth={1.75} />
        </button>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onDelete(); }}
          className="diary-row-action diary-row-action-danger"
          title={t('Delete')}
          aria-label={t('Delete')}
        >
          <Trash2 size={15} strokeWidth={1.75} />
        </button>
      </div>
    </div>
  );
};
