import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Calendar, CalendarCheck, CalendarPlus, Menu, FileText, ArrowUpDown, Check, X, Folder, Trash2 } from 'lucide-react';
import { TEMPLATE_DIARY_ID } from '../../types';
import type { Diary, Folder as DiaryFolder } from '../../types';
import {
  diaryDay,
  isSameDay,
  parseDateInputValue,
  toDateInputValue,
} from '../../utils/date';
import { searchTerms } from '../../utils/diarySearch';
import { isLongTermMasterDiary, isSystemDiary } from '../../utils/diarySystem';
import { MoveDiaryModal } from './MoveDiaryModal';
import { DiaryRow } from './DiaryRow';
import { MiniCalendar } from './MiniCalendar';
import { Modal } from '../UI/Modal';
import { Button } from '../UI/Button';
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

interface DiaryListProps {
  diaries: Diary[];
  currentDiaryId: string | null;
  onSelectDiary: (id: string) => void;
  /** 在打开的这篇里跳到下一处 / 上一处命中。 */
  onSearchStep: (to: 'next' | 'previous') => void;
  onCreateDiary: (day?: number) => void;
  /** 顶部「今天」：打开今天的日记，还没写就新建。 */
  onOpenToday: () => void;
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
  onOpenToday,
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
  const sortMenuRef = useRef<HTMLDivElement>(null);
  // 打开排序菜单时焦点落到当前选中项，上下键在选项间移动。
  useEffect(() => {
    if (isSortMenuOpen) sortMenuRef.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
  }, [isSortMenuOpen]);
  const handleSortMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')];
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    const target = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: items.length - 1 }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    items[(target + items.length) % items.length]?.focus();
  };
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
  const [menuDiary, setMenuDiary] = useState<Diary | null>(null);
  const [currentYear] = useState(() => new Date().getFullYear());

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
  // 小日历上带点的日子：已经写过的。
  const writtenDays = useMemo(() => isBackfillOpen
    ? new Set(diaries.filter((diary) => !isSystemDiary(diary)).map((diary) => toDateInputValue(diaryDay(diary).getTime())))
    : null, [diaries, isBackfillOpen]);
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
        // 按日记写的是哪天排（标题日期优先），隔天补写的不会排到后一天前面。
        case 'created-desc':
          return diaryDay(b).getTime() - diaryDay(a).getTime() || b.createdAt - a.createdAt;
        case 'created-asc':
          return diaryDay(a).getTime() - diaryDay(b).getTime() || a.createdAt - b.createdAt;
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
  // 和左栏文件夹的篇数同一个口径：长期任务不算。
  const visibleCount = sortedDiaries.filter((diary) => !isSystemDiary(diary)).length;
  // 选了某个文件夹时标题写它的名字，文件夹栏收起时也知道现在看的是哪一组。
  const selectedFolderName = !isSearching && selectedFolderId
    ? folders.find((folder) => folder.id === selectedFolderId)?.name
    : undefined;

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

  // 按日期排时按月分组，月份标题吸在列表顶上；按编辑时间或标题排时不分组。
  const grouped = sortMode === 'created-desc' || sortMode === 'created-asc';
  const monthOf = (diary: Diary) => {
    const day = diaryDay(diary);
    return `${day.getFullYear()}年${day.getMonth() + 1}月`;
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
      {/* 顶部两行：标题行和左边文件夹栏的标题一样高（48px），下面一行是搜索，排序收在搜索框右端。 */}
      <div className="glimmer-panel-header border-b">
        <div className="flex h-12 items-center gap-1 pl-4 pr-2">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('openSidebar'))}
            className="glimmer-sidebar-icon -ml-2 md:hidden"
            aria-label={t('Show folders')}
            title={t('Show folders')}
          >
            <Menu size={18} />
          </button>
          <h2 className="min-w-0 truncate text-[15px] font-semibold" style={{ color: 'var(--aurora-primary)' }} title={selectedFolderName}>
            {selectedFolderName ?? t('Diaries')}
          </h2>
          {visibleCount !== totalCount && (
            <span
              className="ml-1 shrink-0 text-xs tabular-nums"
              style={{ color: 'var(--aurora-muted)' }}
              title={t('Showing diaries summary').replace('{visible}', String(visibleCount)).replace('{total}', String(totalCount))}
            >
              {visibleCount} / {totalCount}
            </span>
          )}
          <div className="flex-1" />
          <div className="relative flex shrink-0 items-center gap-1">
            {/* 补写：默认今天还是主按钮，这里专门给过去的日子留入口 */}
            <button
              ref={backfillButtonRef}
              type="button"
              onClick={() => (isBackfillOpen ? closeBackfill() : openBackfill())}
              className="glimmer-sidebar-icon"
              title={t('Backfill a diary')}
              aria-label={t('Backfill a diary')}
              aria-expanded={isBackfillOpen}
            >
              <CalendarPlus size={16} strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={onOpenToday}
              className="glimmer-accent-button flex h-[30px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg pl-2 pr-2.5 text-[13px] font-medium shadow-sm transition-all duration-200 active:scale-95"
              title={t('Open today\'s diary, or start it')}
            >
              <CalendarCheck size={15} strokeWidth={2} />
              {t('Today')}
            </button>

            {isBackfillOpen && (
              <>
                <div className="fixed inset-0 z-[60]" onClick={() => setIsBackfillOpen(false)} />
                <div
                  role="dialog"
                  aria-label={t('Backfill a diary')}
                  // 用 Tab 离开弹层就收起，免得透明遮罩还挡在页面上。
                  onBlur={(event) => {
                    const next = event.relatedTarget;
                    if (next instanceof Node && !event.currentTarget.contains(next) && next !== backfillButtonRef.current) {
                      setIsBackfillOpen(false);
                    }
                  }}
                  className="absolute right-0 top-full z-[61] mt-2 w-[248px] rounded-xl border p-3 shadow-lg"
                  style={{ borderColor: 'var(--glimmer-border)', background: 'linear-gradient(var(--glimmer-surface-strong), var(--glimmer-surface-strong)), var(--glimmer-editor-surface)' }}
                >
                  <p className="text-sm font-semibold" style={{ color: 'var(--aurora-primary)' }}>
                    {t('Backfill a diary')}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-4" style={{ color: 'var(--aurora-muted)' }}>
                    {t('Days with a dot already have a diary.')}
                  </p>
                  <div className="mt-2">
                    <MiniCalendar
                      value={backfillDate}
                      max={backfillMax}
                      hasDiary={(day) => writtenDays?.has(day) ?? false}
                      onChange={setBackfillDate}
                    />
                  </div>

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

        <div className="px-3 pb-3">
          <div className="relative">
            <Search
              size={15}
              strokeWidth={1.75}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2"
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
              className="glimmer-field h-9 w-full rounded-lg pl-8 pr-16 text-[13.5px] focus:outline-none transition-colors duration-200"
              style={{ color: 'var(--aurora-primary)' }}
            />
            <div className="absolute inset-y-0 right-1 flex items-center gap-0.5">
              {searchQuery && (
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => onSearch('')}
                  className="flex h-7 w-7 items-center justify-center rounded-md transition-colors duration-150 hover:bg-[var(--glimmer-surface-active)]"
                  style={{ color: 'var(--aurora-muted)' }}
                  title="清空搜索"
                  aria-label="清空搜索"
                >
                  <X size={14} strokeWidth={2} />
                </button>
              )}
              {/* 排序：收在搜索框右端，点开才是具体选项。 */}
              <div className="relative">
                <button
                  ref={sortButtonRef}
                  type="button"
                  onClick={() => setIsSortMenuOpen((open) => !open)}
                  className="flex h-7 w-7 items-center justify-center rounded-md transition-colors duration-150 hover:bg-[var(--glimmer-surface-active)]"
                  style={{ color: sortMode === DEFAULT_DIARY_SORT_MODE ? 'var(--aurora-muted)' : 'var(--aurora-accent)' }}
                  title={`${t('Sort by')}：${sortModeLabels[sortMode]}`}
                  aria-label={t('Sort by')}
                  aria-haspopup="menu"
                  aria-expanded={isSortMenuOpen}
                >
                  <ArrowUpDown size={14} strokeWidth={1.8} />
                </button>

                {isSortMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-[60]" onClick={() => setIsSortMenuOpen(false)} />
                    <div
                      role="menu"
                      ref={sortMenuRef}
                      onKeyDown={handleSortMenuKeyDown}
                      onBlur={(event) => {
                        const next = event.relatedTarget;
                        if (next instanceof Node && !event.currentTarget.contains(next) && next !== sortButtonRef.current) setIsSortMenuOpen(false);
                      }}
                      className="absolute right-0 top-full z-[61] mt-2 w-max max-w-[248px] rounded-xl border p-1 shadow-lg"
                      style={{ borderColor: 'var(--glimmer-border)', background: 'linear-gradient(var(--glimmer-surface-strong), var(--glimmer-surface-strong)), var(--glimmer-editor-surface)' }}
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
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors duration-150 hover:bg-[var(--glimmer-surface-active)]"
                            style={{ color: isActive ? 'var(--aurora-accent)' : 'var(--aurora-secondary)' }}
                          >
                            <Check size={14} strokeWidth={2} className="shrink-0" style={{ visibility: isActive ? 'visible' : 'hidden' }} />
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
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {sortedDiaries.map((diary, index) => {
            const isLongTermMaster = isLongTermMasterDiary(diary);
            const isActive = currentDiaryId === diary.id;

            // 长期任务系统文档固定在列表最上方，只占一行。
            if (isLongTermMaster) {
              return (
                <div
                  key={diary.id}
                  className={`glimmer-diary-row ${isActive ? 'is-active' : ''}`}
                  onClick={() => onSelectDiary(diary.id)}
                  tabIndex={0}
                  aria-current={isActive ? 'true' : undefined}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' && e.key !== ' ') return;
                    e.preventDefault();
                    onSelectDiary(diary.id);
                  }}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-[10px]">
                    {/* 图标占日期栏的宽度，「长期任务」和下面各篇的名字左对齐。 */}
                    <span className={`flex h-[22px] items-center ${grouped ? 'w-[50px]' : 'w-[72px]'} shrink-0 justify-center`}>
                      <FileText size={15} strokeWidth={1.8} style={{ color: 'var(--aurora-muted)' }} />
                    </span>
                    <h3
                      className="flex-1 truncate text-[14px] font-medium leading-[22px]"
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

            const month = grouped ? monthOf(diary) : null;
            const previous = sortedDiaries[index - 1];
            const showMonth = month !== null
              && (!previous || isLongTermMasterDiary(previous) || monthOf(previous) !== month);
            return (
              <React.Fragment key={diary.id}>
                {showMonth && <div className="glimmer-diary-month">{month}</div>}
                <DiaryRow
                  diary={diary}
                  isActive={isActive}
                  terms={terms}
                  grouped={grouped}
                  currentYear={currentYear}
                  rowRef={isActive ? activeRowRef : undefined}
                  onOpen={() => openDiary(diary.id)}
                  onMove={() => setMovingDiary(diary)}
                  onDelete={() => openDeleteModal(diary.id)}
                  onMore={() => setMenuDiary(diary)}
                />
              </React.Fragment>
            );
        })}
        {/* 长期任务固定在最上面，不算篇数；一篇普通日记都没有时在它下面给出空状态。 */}
        {visibleCount === 0 && (
          <div className="flex flex-col items-center justify-center py-12 px-6">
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
        )}
      </div>

      <Modal isOpen={menuDiary !== null} onClose={() => setMenuDiary(null)} title={menuDiary ? (menuDiary.title.trim() || t('Untitled')) : ''}>
        <div className="flex flex-col gap-1">
          {menuDiary && ([
            [t('Move to Folder'), Folder, () => setMovingDiary(menuDiary), false],
            [t('Delete'), Trash2, () => openDeleteModal(menuDiary.id), true],
          ] as const).map(([label, Icon, action, danger]) => (
            <button
              key={label}
              type="button"
              className="flex items-center gap-3 rounded-lg px-3 py-3 text-left text-[15px] hover:bg-[var(--glimmer-surface-active)]"
              style={{ color: danger ? 'var(--glimmer-task-dropped)' : 'var(--aurora-primary)' }}
              onClick={() => { setMenuDiary(null); action(); }}
            >
              <Icon size={17} strokeWidth={1.75} />
              {label}
            </button>
          ))}
        </div>
      </Modal>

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
