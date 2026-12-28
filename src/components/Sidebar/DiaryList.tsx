import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Search, Trash2, Calendar, CalendarPlus, Folder, Menu, FileText, ArrowUpDown, Check, X } from 'lucide-react';
import { TEMPLATE_DIARY_ID } from '../../types';
import type { Diary, Folder as DiaryFolder } from '../../types';
import {
  diaryDay,
  formatRelativeTime,
  isSameDay,
  parseDateInputValue,
  toDateInputValue,
} from '../../utils/date';
import { getDiaryWordCount } from '../../utils/text';
import { getDiaryPreviewText } from '../../utils/diaryPreview';
import { highlightTerms, searchSnippet, searchTerms, type TextSegment } from '../../utils/diarySearch';
import { isLongTermMasterDiary, isSystemDiary } from '../../utils/diarySystem';
import { MoveDiaryModal } from './MoveDiaryModal';
import { Modal } from '../UI/Modal';
import { Button } from '../UI/Button';
import { isTauriRuntime } from '../../utils/desktopStore';
import { withShortcut } from '../../utils/shortcuts';
import { useShortcuts } from '../../hooks/useShortcuts';
import { t } from '../../i18n';

const DIARY_SORT_MODE_KEY = 'diary-sort-mode';
const DIARY_SORT_MODE_TOUCHED_KEY = 'diary-sort-mode-touched';
type DiarySortMode = 'updated-desc' | 'updated-asc' | 'created-desc' | 'created-asc' | 'title-asc' | 'title-desc';
const DIARY_SORT_MODES: DiarySortMode[] = [
  'updated-desc',
  'updated-asc',
  'created-desc',
  'created-asc',
  'title-asc',
  'title-desc',
];
const DEFAULT_DIARY_SORT_MODE: DiarySortMode = 'created-desc';

const Highlighted: React.FC<{ segments: TextSegment[] }> = ({ segments }) => segments.map((segment, index) => (
  segment.hit ? <mark key={index} className="search-hit">{segment.text}</mark> : segment.text
));

interface DiaryListProps {
  diaries: Diary[];
  currentDiaryId: string | null;
  onSelectDiary: (id: string) => void;
  /** 在打开的这篇里跳到下一处 / 上一处命中。 */
  onSearchStep: (to: 'next' | 'previous') => void;
  onCreateDiary: (day?: number) => void;
  onDeleteDiary: (id: string) => void;
  onMoveDiary: (diaryId: string, folderId: string | null) => void;
  searchQuery: string;
  onSearch: (query: string) => void;
  selectedFolderId: string | null;
  folders: DiaryFolder[];
  /** 顶部「共 Y 篇」的总数。搜索在数据层就过滤了 diaries，所以不能拿 diaries.length 当总数。 */
  totalDiaryCount?: number;
}

export const DiaryList: React.FC<DiaryListProps> = ({
  diaries,
  currentDiaryId,
  onSelectDiary,
  onSearchStep,
  onCreateDiary,
  onDeleteDiary,
  onMoveDiary,
  searchQuery,
  onSearch,
  selectedFolderId,
  folders,
  totalDiaryCount,
}) => {
  useShortcuts();
  const [sortMode, setSortMode] = useState<DiarySortMode>(() => {
    const saved = localStorage.getItem(DIARY_SORT_MODE_KEY);
    const userTouchedSort = localStorage.getItem(DIARY_SORT_MODE_TOUCHED_KEY) === 'true';
    if (saved && DIARY_SORT_MODES.includes(saved as DiarySortMode)) {
      return userTouchedSort ? (saved as DiarySortMode) : DEFAULT_DIARY_SORT_MODE;
    }
    return DEFAULT_DIARY_SORT_MODE;
  });

  // 持久化排序模式
  const handleSortModeChange = (newMode: typeof sortMode) => {
    setSortMode(newMode);
    localStorage.setItem(DIARY_SORT_MODE_KEY, newMode);
    localStorage.setItem(DIARY_SORT_MODE_TOUCHED_KEY, 'true');
  };

  const [isSortMenuOpen, setIsSortMenuOpen] = useState(false);
  const sortButtonRef = useRef<HTMLButtonElement>(null);
  const closeSortMenu = () => {
    setIsSortMenuOpen(false);
    sortButtonRef.current?.focus();
  };

  useEffect(() => {
    if (!isSortMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setIsSortMenuOpen(false); sortButtonRef.current?.focus(); }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isSortMenuOpen]);

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deletingDiaryId, setDeletingDiaryId] = useState<string | null>(null);
  const [movingDiary, setMovingDiary] = useState<Diary | null>(null);

  // 补写：默认停在昨天，也可以选更早的一天。选中的那天已经有日记时按钮变成「打开」。
  const [isBackfillOpen, setIsBackfillOpen] = useState(false);
  const [backfillMax, setBackfillMax] = useState(() => toDateInputValue(Date.now()));
  const [backfillDate, setBackfillDate] = useState(() => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    return toDateInputValue(yesterday.getTime());
  });
  const diaryForDay = (timestamp: number) => diaries.find((diary) => (
    !isSystemDiary(diary) && isSameDay(diaryDay(diary).getTime(), timestamp)
  ));
  const selectedTimestamp = parseDateInputValue(backfillDate);
  const selectedDiary = selectedTimestamp === null ? undefined : diaryForDay(selectedTimestamp);

  const openBackfill = () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    setBackfillDate(toDateInputValue(yesterday.getTime()));
    setBackfillMax(toDateInputValue(Date.now()));
    setIsBackfillOpen(true);
  };

  const backfillButtonRef = useRef<HTMLButtonElement>(null);
  const closeBackfill = () => {
    setIsBackfillOpen(false);
    backfillButtonRef.current?.focus();
  };

  useEffect(() => {
    if (!isBackfillOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeBackfill();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isBackfillOpen]);

  const openOrCreateForDay = (timestamp: number, existing?: Diary) => {
    if (existing) onSelectDiary(existing.id);
    else onCreateDiary(timestamp);
    setIsBackfillOpen(false);
  };

  const folderDescendantIds = useMemo(() => {
    const childrenByParent = new Map<string | null, DiaryFolder[]>();
    folders.forEach((folder) => {
      const key = folder.parentId ?? null;
      childrenByParent.set(key, [...(childrenByParent.get(key) ?? []), folder]);
    });

    const map = new Map<string, Set<string>>();
    const collect = (folderId: string): Set<string> => {
      const cached = map.get(folderId);
      if (cached) return cached;
      const ids = new Set<string>([folderId]);
      (childrenByParent.get(folderId) ?? []).forEach((child) => {
        collect(child.id).forEach((id) => ids.add(id));
      });
      map.set(folderId, ids);
      return ids;
    };

    folders.forEach((folder) => collect(folder.id));
    return map;
  }, [folders]);

  const selectedFolderIds = useMemo(() => {
    if (!selectedFolderId) return null;
    return folderDescendantIds.get(selectedFolderId) ?? new Set([selectedFolderId]);
  }, [folderDescendantIds, selectedFolderId]);

  // 搜索时在所有日记里找，不只当前文件夹：左侧总会选中某个月份，只搜当前文件夹的话，
  // 上个月写的内容永远搜不到。
  const terms = searchTerms(searchQuery);
  const isSearching = terms.length > 0;
  const filteredDiaries = diaries.filter((diary) => {
    const isLongTermMaster = isLongTermMasterDiary(diary);
    return (
      diary.id !== TEMPLATE_DIARY_ID &&
      (isSearching || isLongTermMaster || selectedFolderId === null || (diary.folderId !== null && selectedFolderIds?.has(diary.folderId)))
    );
  });

  const sortedDiaries = useMemo(() => {
    const normalizedTitle = (title: string) => (title || '').trim().toLocaleLowerCase();
    const master = filteredDiaries.find((d) => isLongTermMasterDiary(d));
    const others = filteredDiaries.filter((d) => !isLongTermMasterDiary(d));
    const list = [...others];

    const sortedOthers = list.sort((a, b) => {
      switch (sortMode) {
        case 'updated-asc':
          return a.updatedAt - b.updatedAt;
        case 'created-desc':
          return b.createdAt - a.createdAt;
        case 'created-asc':
          return a.createdAt - b.createdAt;
        case 'title-asc':
          return normalizedTitle(a.title).localeCompare(normalizedTitle(b.title), 'zh-CN', {
            sensitivity: 'base',
          });
        case 'title-desc':
          return normalizedTitle(b.title).localeCompare(normalizedTitle(a.title), 'zh-CN', {
            sensitivity: 'base',
          });
        case 'updated-desc':
        default:
          return b.updatedAt - a.updatedAt;
      }
    });

    return master ? [master, ...sortedOthers] : sortedOthers;
  }, [filteredDiaries, sortMode]);

  // 回车先打开第一条；已经从这次搜索里打开过一篇，再按就是跳到它的下一处。
  const openedForQueryRef = useRef<string | null>(null);
  const openDiary = (id: string) => {
    openedForQueryRef.current = searchQuery;
    onSelectDiary(id);
  };
  const activeRowRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    activeRowRef.current?.scrollIntoView({ block: 'nearest' });
  }, [currentDiaryId]);

  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    // 输入法正在选字：回车、上下键和 Esc 都是给它的（Safari 只能认 229）。
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === 'Escape') {
      if (searchQuery) onSearch('');
      else event.currentTarget.blur();
      return;
    }
    if (!isSearching || sortedDiaries.length === 0) return;
    const index = sortedDiaries.findIndex((diary) => diary.id === currentDiaryId);
    const hasOpened = index >= 0 && openedForQueryRef.current === searchQuery;
    if (event.key === 'Enter') {
      event.preventDefault();
      if (hasOpened) onSearchStep(event.shiftKey ? 'previous' : 'next');
      else openDiary(sortedDiaries[0].id);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const next = hasOpened ? index + (event.key === 'ArrowDown' ? 1 : -1) : 0;
      if (sortedDiaries[next]) openDiary(sortedDiaries[next].id);
    }
  };

  const totalCount = totalDiaryCount ?? diaries.length;
  const visibleCount = sortedDiaries.length;

  const openDeleteModal = (diaryId: string) => {
    setDeletingDiaryId(diaryId);
    setIsDeleteModalOpen(true);
  };

  const handleDeleteDiary = () => {
    if (deletingDiaryId) {
      onDeleteDiary(deletingDiaryId);
      setDeletingDiaryId(null);
      setIsDeleteModalOpen(false);
    }
  };

  // 列表里未来时间（例如同步时钟偏差算出的「36分钟后」）统一显示「刚刚」，
  // 公共的 formatRelativeTime 保持不变。
  const formatListRelativeTime = (timestamp: number): string => {
    const relative = formatRelativeTime(timestamp);
    return relative.endsWith('后') || relative === '马上' ? '刚刚' : relative;
  };

  const sortModeLabels: Record<DiarySortMode, string> = {
    'updated-desc': t('Last edited (newest first)'),
    'updated-asc': t('Last edited (oldest first)'),
    'created-desc': t('Created date (newest first)'),
    'created-asc': t('Created date (oldest first)'),
    'title-asc': t('Title A-Z'),
    'title-desc': t('Title Z-A'),
  };

  return (
    <div className="glimmer-panel h-full flex flex-col border-r">
      <div className="glimmer-panel-header p-4 border-b">
        <div className="flex items-center justify-between mb-4">
          {/* 移动端侧边栏按钮 */}
          <button
            onClick={() => {
              // 触发侧边栏打开事件
              const event = new CustomEvent('openSidebar');
              window.dispatchEvent(event);
            }}
            className="p-2 rounded-lg text-primary-600 hover:bg-primary-50 transition-colors md:hidden"
            aria-label="Open sidebar"
          >
            <Menu size={20} />
          </button>
          {/* 标题区域 - 居中显示 */}
          <div className="flex-1 text-center">
            <h2 className="text-lg font-semibold tracking-tight" style={{ color: 'var(--aurora-primary)' }}>{t('Diaries')}</h2>
            {visibleCount !== totalCount && (
              <p className="text-xs mt-1" style={{ color: 'var(--aurora-muted)' }}>
                {t('Showing diaries summary').replace('{visible}', String(visibleCount)).replace('{total}', String(totalCount))}
              </p>
            )}
          </div>
          <div className="relative flex items-center gap-2">
            {/* 加号按钮 - 弥散光渐变强调色 */}
            <button
              onClick={() => onCreateDiary()}
              className="glimmer-accent-button p-2.5 rounded-xl shadow-sm hover:shadow-md transition-all duration-200 active:scale-95"
              title={isTauriRuntime() ? withShortcut(t('New Diary'), 'newDiary') : t('New Diary')}
            >
              <Plus size={18} strokeWidth={2} />
            </button>
            {/* 补写：默认今天还是主按钮，这里专门给过去的日子留入口 */}
            <button
              ref={backfillButtonRef}
              type="button"
              onClick={() => (isBackfillOpen ? closeBackfill() : openBackfill())}
              className="p-2.5 rounded-xl border transition-colors duration-200"
              style={{
                borderColor: 'var(--glimmer-border)',
                backgroundColor: 'var(--glimmer-surface-card)',
                color: 'var(--aurora-secondary)',
              }}
              title={t('Backfill a diary')}
              aria-label={t('Backfill a diary')}
              aria-expanded={isBackfillOpen}
            >
              <CalendarPlus size={18} strokeWidth={1.75} />
            </button>

            {isBackfillOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={closeBackfill}
                />
                <div
                  className="absolute right-0 top-full z-50 mt-2 w-64 rounded-xl border p-3 shadow-lg"
                  style={{
                    borderColor: 'var(--glimmer-border)',
                    backgroundColor: 'var(--glimmer-surface-strong)',
                  }}
                >
                  <p className="text-sm font-semibold" style={{ color: 'var(--aurora-primary)' }}>
                    {t('Backfill a diary')}
                  </p>

                  <label className="mt-3 block text-xs font-medium" style={{ color: 'var(--aurora-muted)' }}>
                    {t('Pick a day')}
                  </label>
                  <input
                    type="date"
                    value={backfillDate}
                    max={backfillMax}
                    onChange={(event) => setBackfillDate(event.target.value)}
                    className="glimmer-field mt-1 w-full rounded-lg px-2.5 py-2 text-sm focus:outline-none"
                    style={{ color: 'var(--aurora-primary)' }}
                  />

                  <button
                    type="button"
                    disabled={selectedTimestamp === null}
                    onClick={() => {
                      if (selectedTimestamp === null) return;
                      openOrCreateForDay(selectedTimestamp, selectedDiary);
                    }}
                    className="glimmer-accent-button mt-2 w-full rounded-lg px-3 py-2 text-sm font-medium shadow-sm transition-all duration-200 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {selectedDiary ? t("Open that day's diary") : t('Backfill this day')}
                  </button>

                  <p className="mt-2 text-[11px] leading-4" style={{ color: 'var(--aurora-muted)' }}>
                    {t('Backfilled diaries only keep the log part, without the today plan.')}
                  </p>
                </div>
              </>
            )}
          </div>
        </div>
        {/* 搜索框 - 毛玻璃材质。排序按钮固定 42px（与搜索框同高），不参与收缩，
            整行宽度就是列表栏内边距以内的宽度。 */}
        <div className="flex items-stretch gap-2">
          <div className="relative min-w-0 flex-1">
            <Search
              size={18}
              strokeWidth={1.75}
              className="absolute left-3 top-1/2 transform -translate-y-1/2"
              style={{ color: 'var(--aurora-muted)' }}
            />
            <input
              type="text"
              placeholder={t('Search diaries...')}
              value={searchQuery}
              onChange={(e) => onSearch(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              data-diary-search=""
              title={withShortcut(t('Search diaries...'), 'search')}
              className="glimmer-field w-full pl-10 pr-9 py-2.5 rounded-xl focus:outline-none transition-colors duration-200"
              style={{
                color: 'var(--aurora-primary)'
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onSearch('')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5"
                style={{ color: 'var(--aurora-muted)' }}
                title="清空搜索"
                aria-label="清空搜索"
              >
                <X size={15} strokeWidth={2} />
              </button>
            )}
          </div>

          {/* 排序：收进搜索框右侧的小图标，点开才是具体选项。
              46px 是搜索框的现有高度（16px 字 / 24px 行高 + 上下 10px 内边距 + 1px 边框），
              搜索框是 flex:1，按钮固定方形，整行不会超出列表栏内边距。 */}
          <div className="relative shrink-0">
            <button
              ref={sortButtonRef}
              type="button"
              onClick={() => setIsSortMenuOpen((open) => !open)}
              className="glimmer-field flex h-[46px] w-[46px] items-center justify-center rounded-xl transition-colors duration-200"
              style={{ color: 'var(--aurora-muted)' }}
              title={t('Sort by')}
              aria-label={t('Sort by')}
              aria-haspopup="menu"
              aria-expanded={isSortMenuOpen}
            >
              <ArrowUpDown size={16} strokeWidth={1.8} />
            </button>

            {isSortMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setIsSortMenuOpen(false)}
                />
                <div
                  role="menu"
                  className="absolute right-0 top-full z-50 mt-2 w-max max-w-[264px] rounded-xl border p-1 shadow-lg"
                  style={{
                    borderColor: 'var(--glimmer-border)',
                    backgroundColor: 'var(--glimmer-surface-strong)',
                  }}
                >
                  {DIARY_SORT_MODES.map((mode) => {
                    const isActive = sortMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        role="menuitemradio"
                        aria-checked={isActive}
                        onClick={() => {
                          handleSortModeChange(mode);
                          closeSortMenu();
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors duration-150"
                        style={{ color: isActive ? 'var(--aurora-accent)' : 'var(--aurora-secondary)' }}
                        onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'var(--glimmer-surface-active)'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
                      >
                        <Check
                          size={14}
                          strokeWidth={2}
                          className="shrink-0"
                          style={{ visibility: isActive ? 'visible' : 'hidden' }}
                        />
                        <span className="truncate whitespace-nowrap">{sortModeLabels[mode]}</span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {sortedDiaries.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full p-6">
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4" style={{ backgroundColor: 'var(--glimmer-surface-muted)' }}>
              <Calendar size={32} strokeWidth={1.5} style={{ color: 'var(--aurora-muted)' }} />
            </div>
            <p className="text-sm text-center" style={{ color: 'var(--aurora-muted)' }}>
              {searchQuery ? t('No diaries found') : t('No diaries yet. Create one!')}
            </p>
            {!searchQuery && (
              <button
                onClick={() => onCreateDiary()}
                className="glimmer-accent-button mt-4 px-4 py-2 text-sm rounded-xl font-medium shadow-sm hover:shadow-md transition-all duration-200 active:scale-95"
              >
                {t('Create first diary')}
              </button>
            )}
          </div>
        ) : (
            sortedDiaries.map(diary => {
            const isLongTermMaster = isLongTermMasterDiary(diary);
            const isActive = currentDiaryId === diary.id;
            const snippet = isSearching ? searchSnippet(diary, terms) : null;
            const previewText = snippet ? '' : getDiaryPreviewText(diary.content, diary.id);

            // 长期任务系统文档固定在列表最上方，只占一行。
            if (isLongTermMaster) {
              return (
                <div
                  key={diary.id}
                  className={`glimmer-diary-row ${isActive ? 'is-active' : ''}`}
                  onClick={() => onSelectDiary(diary.id)}
                >
                  <div className="flex items-center gap-2">
                    <FileText
                      size={14}
                      strokeWidth={1.8}
                      className="shrink-0"
                      style={{ color: 'var(--aurora-muted)' }}
                    />
                    <h3
                      className="flex-1 truncate text-[14.5px] font-semibold tracking-tight"
                      style={{ color: 'var(--aurora-primary)' }}
                    >
                      {t('Long-term Master')}
                    </h3>
                    <span className="shrink-0 text-xs" style={{ color: 'var(--aurora-muted)' }}>
                      {t('System Document')}
                    </span>
                  </div>
                </div>
              );
            }

            return (
            <div
              key={diary.id}
              ref={isActive ? activeRowRef : undefined}
              draggable
              className={`glimmer-diary-row group ${isActive ? 'is-active' : ''}`}
              onClick={() => openDiary(diary.id)}
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('application/x-diary-id', diary.id);
              }}
            >
              <div className="flex flex-col">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <h3
                    className="flex-1 truncate text-[14.5px] font-semibold tracking-tight"
                    style={{ color: 'var(--aurora-primary)' }}
                  >
                    {isSearching && diary.title
                      ? <Highlighted segments={highlightTerms(diary.title, terms)} />
                      : diary.title || t('Untitled')}
                  </h3>
                  <div className="diary-row-actions flex shrink-0 items-center gap-0.5">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setMovingDiary(diary);
                      }}
                      className="diary-row-action rounded-lg p-1.5 transition-colors duration-150 active:scale-95"
                      title={t('Move to Folder')}
                      aria-label={t('Move to Folder')}
                    >
                      <Folder size={15} strokeWidth={1.75} />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        openDeleteModal(diary.id);
                      }}
                      className="diary-row-action diary-row-action-danger rounded-lg p-1.5 transition-colors duration-150 active:scale-95"
                      title={t('Delete')}
                      aria-label={t('Delete')}
                    >
                      <Trash2 size={15} strokeWidth={1.75} />
                    </button>
                  </div>
                </div>
                <p
                  className="mb-1.5 line-clamp-2 text-[13px] leading-relaxed"
                  style={{ color: snippet || previewText ? 'var(--aurora-secondary)' : 'var(--aurora-muted)' }}
                >
                  {snippet ? <Highlighted segments={snippet} /> : previewText || t('Nothing written yet')}
                </p>
                <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--aurora-muted)' }}>
                  <span className="font-medium">{getDiaryWordCount(diary.content)} {t('words')}</span>
                  <span>·</span>
                  <span>{formatListRelativeTime(diary.updatedAt)}</span>
                </div>
              </div>
            </div>
            );
          })
        )}
      </div>

      {movingDiary && (
        <MoveDiaryModal
          diary={movingDiary}
          folders={folders}
          onMove={(folderId) => onMoveDiary(movingDiary.id, folderId)}
          onClose={() => setMovingDiary(null)}
        />
      )}

      <Modal
        isOpen={isDeleteModalOpen}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setDeletingDiaryId(null);
        }}
        title={t('Delete Diary')}
      >
        <p className="text-primary-600 mb-5 leading-relaxed">
          {t('Are you sure you want to delete this diary? This action cannot be undone.')}
        </p>
        <div className="flex gap-3">
          <Button variant="danger" onClick={handleDeleteDiary} className="flex-1">
            {t('Delete')}
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              setIsDeleteModalOpen(false);
              setDeletingDiaryId(null);
            }}
            className="flex-1"
          >
            {t('Cancel')}
          </Button>
        </div>
      </Modal>
    </div>
  );
};
