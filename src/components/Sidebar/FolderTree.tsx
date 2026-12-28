import React, { useState, useMemo } from 'react';
import { ChevronRight, Files, MoreHorizontal, Folder as FolderIcon, FolderOpen, FolderPlus, Edit2, Trash2 } from 'lucide-react';
import type { Diary, Folder } from '../../types';
import { isSystemDiary } from '../../utils/diarySystem';
import { Button } from '../UI/Button';
import { Modal } from '../UI/Modal';
import { Input } from '../UI/Input';
import { t } from '../../i18n';

interface FolderTreeProps {
  folders: Folder[];
  /** 用来数每个文件夹里有几篇；不传就不显示数字。 */
  diaries?: Diary[];
  /** 标题栏右边额外的按钮（桌面版放「固定侧栏」）。 */
  headerExtra?: React.ReactNode;
  onCreateFolder: (name: string, parentId: string | null) => void;
  onUpdateFolder: (id: string, name: string) => void;
  onDeleteFolder: (id: string) => void;
  onMoveDiary: (diaryId: string, folderId: string | null) => void;
  canMoveDiary?: (diaryId: string) => boolean;
  selectedFolderId: string | null;
  trashCount: number;
  onOpenTrash: () => void;
  onSelectFolder: (id: string | null) => void;
}

const COLLAPSED_KEY = 'glimmer-folder-collapsed';
// 「所有日记」「废纸篓」没有折叠箭头，图标和一级文件夹的图标对齐（4 + 箭头 16 + 间距 8 - 4）。
const LEAF_INDENT = '24px';

export const FolderTree: React.FC<FolderTreeProps> = ({
  folders,
  diaries,
  headerExtra,
  onCreateFolder,
  onUpdateFolder,
  onDeleteFolder,
  onMoveDiary,
  canMoveDiary,
  selectedFolderId,
  trashCount,
  onOpenTrash,
  onSelectFolder,
}) => {
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [createParentId, setCreateParentId] = useState<string | null>(null);
  const [editingFolder, setEditingFolder] = useState<Folder | null>(null);
  const [deletingFolderId, setDeletingFolderId] = useState<string | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);
  // 触屏上每行只有一个「⋯」，点开再选新建子文件夹、重命名、删除。
  const [menuFolder, setMenuFolder] = useState<Folder | null>(null);

  const getDraggedDiaryId = (e: React.DragEvent): string | null => {
    const diaryId = e.dataTransfer.getData('application/x-diary-id');
    return diaryId || null;
  };

  const handleDropToFolder = (e: React.DragEvent, folderId: string | null) => {
    e.preventDefault();
    const diaryId = getDraggedDiaryId(e);
    if (!diaryId) {
      setDragOverTarget(null);
      return;
    }
    if (canMoveDiary && !canMoveDiary(diaryId)) {
      setDragOverTarget(null);
      return;
    }
    onMoveDiary(diaryId, folderId);
    setDragOverTarget(null);
  };

  const handleCreateFolder = () => {
    if (newFolderName.trim()) {
      onCreateFolder(newFolderName.trim(), createParentId);
      setNewFolderName('');
      setCreateParentId(null);
      setIsCreateModalOpen(false);
    }
  };

  const handleEditFolder = () => {
    if (editingFolder && newFolderName.trim()) {
      onUpdateFolder(editingFolder.id, newFolderName.trim());
      setNewFolderName('');
      setEditingFolder(null);
      setIsEditModalOpen(false);
    }
  };

  const handleDeleteFolder = () => {
    if (deletingFolderId) {
      onDeleteFolder(deletingFolderId);
      setDeletingFolderId(null);
      setIsDeleteModalOpen(false);
    }
  };

  const openEditModal = (folder: Folder) => {
    setEditingFolder(folder);
    setNewFolderName(folder.name);
    setIsEditModalOpen(true);
  };

  const openDeleteModal = (folderId: string) => {
    setDeletingFolderId(folderId);
    setIsDeleteModalOpen(true);
  };

  const openCreateModal = (parentId: string | null = null) => {
    setCreateParentId(parentId);
    setNewFolderName('');
    setIsCreateModalOpen(true);
  };

  const childrenByParent = useMemo(() => {
    const map = new Map<string | null, Folder[]>();
    folders.forEach((folder) => {
      const key = folder.parentId ?? null;
      map.set(key, [...(map.get(key) ?? []), folder]);
    });
    map.forEach((items) => {
      items.sort((a, b) => {
        const createdAtDiff = b.createdAt - a.createdAt;
        if (createdAtDiff !== 0) return createdAtDiff;
        return b.id.localeCompare(a.id);
      });
    });
    return map;
  }, [folders]);

  const rootFolders = useMemo(() => [...folders.filter(f => !f.parentId)].sort((a, b) => {
      const createdAtDiff = b.createdAt - a.createdAt;
      if (createdAtDiff !== 0) return createdAtDiff;
      return b.id.localeCompare(a.id);
  }), [folders]);

  // 每个文件夹的篇数，含子文件夹里的；「所有日记」是全部普通日记。
  const counts = useMemo(() => {
    if (!diaries) return null;
    const own = new Map<string | null, number>();
    let total = 0;
    for (const diary of diaries) {
      if (isSystemDiary(diary)) continue;
      total += 1;
      own.set(diary.folderId, (own.get(diary.folderId) ?? 0) + 1);
    }
    const withChildren = new Map<string, number>();
    const sum = (folder: Folder, seen: Set<string>): number => {
      if (seen.has(folder.id)) return 0;
      seen.add(folder.id);
      const value = (own.get(folder.id) ?? 0)
        + (childrenByParent.get(folder.id) ?? []).reduce((acc, child) => acc + sum(child, seen), 0);
      withChildren.set(folder.id, value);
      return value;
    };
    folders.forEach((folder) => { if (!withChildren.has(folder.id)) sum(folder, new Set()); });
    return { total, byFolder: withChildren };
  }, [diaries, folders, childrenByParent]);

  // 有子文件夹的可以折起来，记住手动的开合；没折过时和以前一样全部展开。
  // 选中的文件夹被折在里面时，不自动展开，改为把它的上级标成选中色。
  const [collapsed, setCollapsed] = useState<Set<string>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? '[]') as string[]);
    } catch {
      return new Set();
    }
  });
  const toggleCollapsed = (id: string) => {
    const next = new Set(collapsed);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setCollapsed(next);
    try { localStorage.setItem(COLLAPSED_KEY, JSON.stringify([...next])); } catch { /* 只在这次打开里记住。 */ }
  };
  const hiddenSelectionIn = useMemo(() => {
    const byId = new Map(folders.map((folder) => [folder.id, folder]));
    const ancestors: string[] = [];
    let cursor = selectedFolderId ? byId.get(selectedFolderId)?.parentId ?? null : null;
    while (cursor && !ancestors.includes(cursor)) {
      ancestors.push(cursor);
      cursor = byId.get(cursor)?.parentId ?? null;
    }
    // 最外层那个折起来的上级才是看得见的那一行。
    return [...ancestors].reverse().find((id) => collapsed.has(id)) ?? null;
  }, [folders, selectedFolderId, collapsed]);

  const renderFolderNode = (folder: Folder, depth = 0): React.ReactNode => {
    const childFolders = childrenByParent.get(folder.id) ?? [];
    const isSelected = selectedFolderId === folder.id;
    const isDragTarget = dragOverTarget === folder.id;
    const isOpen = !collapsed.has(folder.id);
    const count = counts?.byFolder.get(folder.id);

    return (
      <React.Fragment key={folder.id}>
        <div
          className={`glimmer-folder-row group ${isSelected ? 'is-active' : ''} ${
            hiddenSelectionIn === folder.id ? 'has-hidden-selection' : ''
          } ${
            isDragTarget ? 'is-drag-over' : ''
          }`}
          style={{ paddingLeft: `${4 + depth * 16}px` }}
          onClick={() => onSelectFolder(folder.id)}
          tabIndex={0}
          aria-current={isSelected ? 'true' : undefined}
          onKeyDown={(e) => {
            if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
            e.preventDefault();
            onSelectFolder(folder.id);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOverTarget(folder.id);
          }}
          onDragLeave={() => setDragOverTarget(null)}
          onDrop={(e) => handleDropToFolder(e, folder.id)}
        >
          {childFolders.length > 0 ? (
            <button
              type="button"
              className="glimmer-folder-chevron"
              onClick={(e) => { e.stopPropagation(); toggleCollapsed(folder.id); }}
              aria-label={isOpen ? `收起「${folder.name}」` : `展开「${folder.name}」`}
              aria-expanded={isOpen}
            >
              <ChevronRight size={14} strokeWidth={2} className={isOpen ? 'rotate-90' : ''} />
            </button>
          ) : (
            <span className="glimmer-folder-chevron" aria-hidden="true" />
          )}
          {isSelected
            ? <FolderOpen size={16} strokeWidth={1.75} className="shrink-0" style={{ color: 'var(--aurora-accent)' }} />
            : <FolderIcon size={16} strokeWidth={1.75} className="shrink-0" style={{ color: hiddenSelectionIn === folder.id ? 'var(--aurora-accent)' : 'var(--aurora-muted)' }} />}
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{folder.name}</span>
          {count !== undefined && <span className="glimmer-folder-count">{count}</span>}
          <button
            type="button"
            className="glimmer-folder-more"
            onClick={(e) => { e.stopPropagation(); setMenuFolder(folder); }}
            aria-label={`「${folder.name}」的更多操作`}
          >
            <MoreHorizontal size={16} />
          </button>
          {/* 有鼠标时悬停才出现，顶替篇数的位置；触屏用上面的「⋯」。 */}
          <div className="glimmer-folder-actions">
            <button
              onClick={(e) => {
                e.stopPropagation();
                openCreateModal(folder.id);
              }}
              type="button"
              className="glimmer-folder-action"
              title={t('New Subfolder')}
              aria-label={t('New Subfolder')}
            >
              <FolderPlus size={14} />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                openEditModal(folder);
              }}
              type="button"
              className="glimmer-folder-action"
              title={t('Edit')}
              aria-label={t('Edit')}
            >
              <Edit2 size={14} />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                openDeleteModal(folder.id);
              }}
              type="button"
              className="glimmer-folder-action is-danger"
              title={t('Delete')}
              aria-label={t('Delete')}
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>
        {isOpen && childFolders.map((child) => renderFolderNode(child, depth + 1))}
      </React.Fragment>
    );
  };

  return (
    <div className="glimmer-panel h-full flex flex-col">
      <div className="glimmer-panel-header flex h-12 items-center gap-1 border-b pl-4 pr-2">
        <h2 className="flex-1 text-[15px] font-semibold" style={{ color: 'var(--aurora-primary)' }}>{t('Folders')}</h2>
        <button
          type="button"
          onClick={() => openCreateModal(null)}
          className="glimmer-sidebar-icon"
          title={t('New Folder')}
          aria-label={t('New Folder')}
        >
          <FolderPlus size={16} strokeWidth={1.75} />
        </button>
        {headerExtra}
      </div>

      {/* 文件夹列表区：和日记列表同一套扁平行，缩进表示层级 */}
      <div className="flex-1 overflow-y-auto px-2 py-2">
        {/* 全部日记：第一行，和其他文件夹同样的样式 */}
        <button
          type="button"
          onClick={() => onSelectFolder(null)}
          className={`glimmer-folder-row w-full ${
            selectedFolderId === null ? 'is-active' : ''
          } ${dragOverTarget === 'all' ? 'is-drag-over' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOverTarget('all');
          }}
          onDragLeave={() => setDragOverTarget(null)}
          onDrop={(e) => handleDropToFolder(e, null)}
          style={{ paddingLeft: LEAF_INDENT }}
        >
          <Files
            size={16}
            strokeWidth={1.75}
            className="shrink-0"
            style={{ color: selectedFolderId === null ? 'var(--aurora-accent)' : 'var(--aurora-muted)' }}
          />
          <span className="min-w-0 flex-1 truncate text-left text-sm font-medium">
            {t('All Diaries')}
          </span>
          {counts && <span className="glimmer-folder-count">{counts.total}</span>}
          <span className="glimmer-folder-more-spacer" aria-hidden="true" />
        </button>

        {rootFolders.map(folder => renderFolderNode(folder))}
      </div>

      <div className="px-2 py-1.5" style={{ borderTop: '1px solid var(--glimmer-border)' }}>
        <button
          type="button"
          onClick={onOpenTrash}
          className="glimmer-folder-row w-full"
          style={{ color: 'var(--aurora-secondary)', paddingLeft: LEAF_INDENT }}
        >
          <Trash2 size={16} strokeWidth={1.75} className="shrink-0" style={{ color: 'var(--aurora-muted)' }} />
          <span className="min-w-0 flex-1 truncate text-left text-sm font-medium">{t('Trash')}</span>
          {trashCount > 0 ? <span className="glimmer-folder-count">{trashCount}</span> : null}
          <span className="glimmer-folder-more-spacer" aria-hidden="true" />
        </button>
      </div>

      <Modal isOpen={menuFolder !== null} onClose={() => setMenuFolder(null)} title={menuFolder?.name ?? ''}>
        <div className="flex flex-col gap-1">
          {menuFolder && ([
            [t('New Subfolder'), FolderPlus, () => openCreateModal(menuFolder.id), false],
            [t('Rename Folder'), Edit2, () => openEditModal(menuFolder), false],
            [t('Delete Folder'), Trash2, () => openDeleteModal(menuFolder.id), true],
          ] as const).map(([label, Icon, action, danger]) => (
            <button
              key={label}
              type="button"
              className="flex items-center gap-3 rounded-lg px-3 py-3 text-left text-[15px] hover:bg-[var(--glimmer-surface-active)]"
              style={{ color: danger ? 'var(--glimmer-task-dropped)' : 'var(--aurora-primary)' }}
              onClick={() => { setMenuFolder(null); action(); }}
            >
              <Icon size={17} strokeWidth={1.75} />
              {label}
            </button>
          ))}
        </div>
      </Modal>

      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => {
          setIsCreateModalOpen(false);
          setCreateParentId(null);
          setNewFolderName('');
        }}
        title={createParentId ? t('Create Subfolder') : t('Create New Folder')}
      >
        <Input
          value={newFolderName}
          onChange={(e) => setNewFolderName(e.target.value)}
          placeholder={t('Folder name')}
          onKeyDown={(e) => {
            // 输入法选字时的回车是给输入法的（Safari 只能认 229）。
            if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.keyCode === 229) return;
            handleCreateFolder();
          }}
          autoFocus
        />
        <div className="flex gap-2 mt-4">
          <Button onClick={handleCreateFolder} className="flex-1">
            {t('Create')}
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              setIsCreateModalOpen(false);
              setCreateParentId(null);
              setNewFolderName('');
            }}
            className="flex-1"
          >
            {t('Cancel')}
          </Button>
        </div>
      </Modal>

      <Modal
        isOpen={isEditModalOpen}
        onClose={() => {
          setIsEditModalOpen(false);
          setEditingFolder(null);
          setNewFolderName('');
        }}
        title={t('Rename Folder')}
      >
        <Input
          value={newFolderName}
          onChange={(e) => setNewFolderName(e.target.value)}
          placeholder={t('Folder name')}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.keyCode === 229) return;
            handleEditFolder();
          }}
          autoFocus
        />
        <div className="flex gap-2 mt-4">
          <Button onClick={handleEditFolder} className="flex-1">
            {t('Save')}
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              setIsEditModalOpen(false);
              setEditingFolder(null);
              setNewFolderName('');
            }}
            className="flex-1"
          >
            {t('Cancel')}
          </Button>
        </div>
      </Modal>

      <Modal
        isOpen={isDeleteModalOpen}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setDeletingFolderId(null);
        }}
        title={t('Delete Folder')}
      >
        <p className="text-slate-600 mb-4 leading-relaxed">
          {t('Are you sure you want to delete this folder? Subfolders will also be deleted, and diaries in them will be moved to "All Diaries".')}
        </p>
        <div className="flex gap-2">
          <Button variant="danger" onClick={handleDeleteFolder} className="flex-1">
            {t('Delete')}
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              setIsDeleteModalOpen(false);
              setDeletingFolderId(null);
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
