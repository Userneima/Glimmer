import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Folder as FolderIcon,
  Moon,
  PanelLeftClose,
  Pin,
  Settings,
  Sun,
} from 'lucide-react';
import type { Diary, Folder } from '../../types';
import { t } from '../../i18n';
import { FolderTree } from '../Sidebar/FolderTree';
import { CloudSyncStatus } from '../UI/CloudSyncStatus';

type DesktopLeftSidebarProps = {
  isPinned: boolean;
  isExpanded: boolean;
  folders: Folder[];
  diaries: Diary[];
  selectedFolderId: string | null;
  trashCount: number;
  onOpenTrash: () => void;
  showCloudStatus: boolean;
  userEmail: string | null;
  onSignIn: () => void;
  onExpandChange: (expanded: boolean) => void;
  onPinnedChange: (pinned: boolean) => void;
  onCreateFolder: (name: string, parentId: string | null) => void;
  onUpdateFolder: (id: string, name: string) => void;
  onDeleteFolder: (id: string) => void;
  onMoveDiary: (diaryId: string, folderId: string | null) => void;
  canMoveDiary?: (diaryId: string) => boolean;
  onSelectFolder: (folderId: string | null) => void;
  onRetrySync: () => void;
  onOpenSettings: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
};

/** 悬停展开前等一小会儿，鼠标只是路过窗口左边缘时不展开。 */
const HOVER_EXPAND_DELAY_MS = 180;

/**
 * 文件夹树里的删除、重命名、新建子文件夹弹窗渲染在 body 里，不在侧栏 DOM 内。
 * 只要有弹窗开着就不收浮层；否则鼠标移向弹窗按钮时浮层带着弹窗一起消失。
 */
const hasOpenDialog = () =>
  document.querySelector('[role="dialog"], .fixed.inset-0') !== null;

const isDiaryDrag = (event: { dataTransfer: DataTransfer | null }) => (
  event.dataTransfer?.types.includes('application/x-diary-id') ?? false
);

export const DesktopLeftSidebar: React.FC<DesktopLeftSidebarProps> = ({
  isPinned,
  isExpanded,
  folders,
  diaries,
  selectedFolderId,
  trashCount,
  onOpenTrash,
  showCloudStatus,
  userEmail,
  onSignIn,
  onExpandChange,
  onPinnedChange,
  onCreateFolder,
  onUpdateFolder,
  onDeleteFolder,
  onMoveDiary,
  canMoveDiary,
  onSelectFolder,
  onRetrySync,
  onOpenSettings,
  theme,
  onToggleTheme,
}) => {
  // 未固定时展开的文件夹栏浮在日记列表上面，不占 flex 行的宽度。
  const isOverlay = isExpanded && !isPinned;

  const expandTimerRef = useRef<number | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const folderButtonRef = useRef<HTMLButtonElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  // 键盘打开或 Esc 收起时窄栏会切换 inert，焦点会掉到 body；这两个标记让焦点跟着移到浮层或回到文件夹图标。
  const focusOverlayOnOpenRef = useRef(false);
  const returnFocusOnCloseRef = useRef(false);

  useEffect(() => {
    if (isOverlay && focusOverlayOnOpenRef.current) {
      focusOverlayOnOpenRef.current = false;
      overlayRef.current?.querySelector<HTMLElement>('button, [href], input, [tabindex]:not([tabindex="-1"])')?.focus();
    }
    if (!isOverlay && returnFocusOnCloseRef.current) {
      returnFocusOnCloseRef.current = false;
      folderButtonRef.current?.focus();
    }
  }, [isOverlay]);

  const clearExpandTimer = useCallback(() => {
    if (expandTimerRef.current !== null) {
      window.clearTimeout(expandTimerRef.current);
      expandTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearExpandTimer, [clearExpandTimer]);

  // 从浮层里打开弹窗时，鼠标移进弹窗会被 modal 保护留下；弹窗关掉后鼠标已经不在栏上，
  // 只靠 mouseleave 再也收不起来。这里在鼠标下一次移动出栏时补收一次。
  useEffect(() => {
    if (isPinned || !isExpanded) return;
    const handlePointerMove = (event: PointerEvent) => {
      const root = rootRef.current;
      if (!root) return;
      if (event.target instanceof Node && root.contains(event.target)) return;
      if (hasOpenDialog()) return;
      onExpandChange(false);
    };
    document.addEventListener('pointermove', handlePointerMove);
    return () => document.removeEventListener('pointermove', handlePointerMove);
  }, [isExpanded, isPinned, onExpandChange]);

  // 拖着日记时鼠标移动只发拖动事件，上面那段和悬停都收不到，展开和收起在这里管。
  // 拖起来就把窄栏点亮，提示能往这儿放；碰到它立刻展开，不用等悬停的那一小会儿。
  const [isDraggingDiary, setIsDraggingDiary] = useState(false);
  useEffect(() => {
    const handleStart = (event: DragEvent) => setIsDraggingDiary(isDiaryDrag(event));
    const handleEnd = () => setIsDraggingDiary(false);
    const handleOver = (event: DragEvent) => {
      if (isPinned || !isDiaryDrag(event)) return;
      const isInside = event.target instanceof Node && rootRef.current?.contains(event.target);
      if (Boolean(isInside) !== isExpanded) onExpandChange(Boolean(isInside));
    };
    // 拖走的那一行可能已经不在列表里，等不到 dragend；拖动结束后鼠标一动就算完。
    const endings = ['dragend', 'drop', 'pointermove'] as const;
    document.addEventListener('dragstart', handleStart);
    document.addEventListener('dragover', handleOver);
    endings.forEach((name) => document.addEventListener(name, handleEnd));
    return () => {
      document.removeEventListener('dragstart', handleStart);
      document.removeEventListener('dragover', handleOver);
      endings.forEach((name) => document.removeEventListener(name, handleEnd));
    };
  }, [isExpanded, isPinned, onExpandChange]);

  // 浮层打开时按 Esc 收起；焦点在浮层里或鼠标正停在栏上时都算。
  useEffect(() => {
    if (!isOverlay) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (hasOpenDialog()) return;
      const root = rootRef.current;
      const focusInside = root !== null && document.activeElement instanceof Node && root.contains(document.activeElement);
      const hovered = root !== null && root.matches(':hover');
      if (focusInside || hovered) {
        returnFocusOnCloseRef.current = focusInside;
        onExpandChange(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOverlay, onExpandChange]);

  const handleMouseEnter = () => {
    if (isPinned || isExpanded) return;
    clearExpandTimer();
    expandTimerRef.current = window.setTimeout(() => {
      expandTimerRef.current = null;
      onExpandChange(true);
    }, HOVER_EXPAND_DELAY_MS);
  };

  const handleMouseLeave = () => {
    clearExpandTimer();
    if (isPinned) return;
    if (hasOpenDialog()) return;
    onExpandChange(false);
  };

  const openImmediately = (event: React.MouseEvent<HTMLButtonElement>) => {
    clearExpandTimer();
    // detail 为 0 表示是键盘（回车、空格）触发的点击。
    focusOverlayOnOpenRef.current = event.detail === 0;
    onExpandChange(true);
  };

  // 点文件夹图标立刻展开；固定状态下悬停不做任何事。
  const handleUnpin = () => {
    onPinnedChange(false);
    // 鼠标还停在栏上时，先按悬浮展开继续显示，移开再收起。
    onExpandChange(true);
  };

  const renderPanel = () => (
    <>
      <div className="min-h-0 flex-1 overflow-hidden">
        <FolderTree
          folders={folders}
          diaries={diaries}
          onCreateFolder={onCreateFolder}
          onUpdateFolder={onUpdateFolder}
          onDeleteFolder={onDeleteFolder}
          onMoveDiary={onMoveDiary}
          canMoveDiary={canMoveDiary}
          selectedFolderId={selectedFolderId}
          onSelectFolder={onSelectFolder}
          trashCount={trashCount}
          onOpenTrash={onOpenTrash}
          headerExtra={
            // 固定 / 收起侧栏是这块面板自己的事，放在它的标题栏上。
            <button
              type="button"
              onClick={isPinned ? handleUnpin : () => onPinnedChange(true)}
              className="glimmer-sidebar-icon"
              title={isPinned ? t('Collapse sidebar') : t('Keep sidebar open')}
              aria-label={isPinned ? t('Collapse sidebar') : t('Keep sidebar open')}
            >
              {isPinned ? <PanelLeftClose size={16} strokeWidth={1.75} /> : <Pin size={16} strokeWidth={1.75} />}
            </button>
          }
        />
      </div>

      {/* 底部一行：左边同步状态（写明现在怎样），右边主题和设置。 */}
      <div className="glimmer-panel-header mt-auto flex items-center gap-1 border-t px-2 py-1.5">
        <div className="min-w-0 flex-1">
          {showCloudStatus && (
            <CloudSyncStatus
              userEmail={userEmail}
              onRetry={onRetrySync}
              onSignIn={onSignIn}
            />
          )}
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          className="glimmer-sidebar-icon"
          title={theme === 'dark' ? t('Switch to light mode') : t('Switch to dark mode')}
          aria-label={theme === 'dark' ? t('Switch to light mode') : t('Switch to dark mode')}
        >
          {theme === 'dark' ? <Sun size={16} strokeWidth={1.75} /> : <Moon size={16} strokeWidth={1.75} />}
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          className="glimmer-sidebar-icon"
          title={t('Settings')}
          aria-label={t('Settings')}
        >
          <Settings size={16} strokeWidth={1.75} />
        </button>
      </div>
    </>
  );

  return (
    <div
      ref={rootRef}
      className={`relative flex-shrink-0 flex flex-col ${isPinned ? 'overflow-hidden' : ''}`}
      style={{
        width: isPinned ? '16rem' : '3rem',
        transition: 'width 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
        willChange: 'width',
        // 悬浮展开要盖在同级的日记列表上；固定时照旧占位，不抬高层级。
        zIndex: isOverlay ? 30 : undefined,
      }}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* 收起时留一个文件夹图标，提示这里能展开；面板展开后文件夹树自带标题。 */}
      {!isPinned && (
        <div
          className="glimmer-panel h-full flex-shrink-0 flex flex-col border-r"
          style={isDraggingDiary ? { background: 'var(--glimmer-surface-active)' } : undefined}
          inert={isOverlay ? true : undefined}
          aria-hidden={isOverlay ? true : undefined}
        >
          <div className="glimmer-panel-header flex h-12 w-12 items-center justify-center">
            <button
              ref={folderButtonRef}
              type="button"
              onClick={openImmediately}
              className="glimmer-sidebar-icon"
              title={t('Folders')}
              aria-label={t('Folders')}
            >
              <FolderIcon size={16} strokeWidth={1.75} />
            </button>
          </div>

          <div className="glimmer-panel-header mt-auto">
            <div className="flex flex-col items-center gap-2 py-2">
              {showCloudStatus && (
                <CloudSyncStatus
                  userEmail={userEmail}
                  onRetry={onRetrySync}
                  onSignIn={onSignIn}
                  compact
                />
              )}
              <button
                type="button"
                onClick={onToggleTheme}
                className="glimmer-sidebar-icon"
                title={theme === 'dark' ? t('Switch to light mode') : t('Switch to dark mode')}
                aria-label={theme === 'dark' ? t('Switch to light mode') : t('Switch to dark mode')}
              >
                {theme === 'dark' ? <Sun size={16} strokeWidth={1.75} /> : <Moon size={16} strokeWidth={1.75} />}
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="glimmer-sidebar-icon"
                title={t('Settings')}
                aria-label={t('Settings')}
              >
                <Settings size={16} strokeWidth={1.75} />
              </button>
            </div>
          </div>
        </div>
      )}

      {isPinned && (
        <div className="glimmer-panel h-full flex flex-col overflow-hidden border-r">{renderPanel()}</div>
      )}

      {/* 悬浮展开：从 48px 图标栏的左边缘伸出来，盖住日记列表，列表和正文都不动。 */}
      {isOverlay && (
        <div
          ref={overlayRef}
          className="glimmer-panel glimmer-folder-overlay absolute inset-y-0 left-0 z-10 flex w-64 flex-col overflow-hidden border-r"
          // 用键盘 Tab 出浮层时收起；焦点去了弹窗（渲染在 body 里）时不收。
          onBlur={(event) => {
            const next = event.relatedTarget;
            if (!(next instanceof Node) || rootRef.current?.contains(next)) return;
            if (hasOpenDialog()) return;
            onExpandChange(false);
          }}
        >
          {renderPanel()}
        </div>
      )}
    </div>
  );
};
