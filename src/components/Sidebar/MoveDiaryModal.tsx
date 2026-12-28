import React, { useMemo } from 'react';
import { Check, Folder as FolderIcon, FolderMinus } from 'lucide-react';
import type { Diary, Folder } from '../../types';
import { t } from '../../i18n';
import { Modal } from '../UI/Modal';

type FolderOption = Folder & { depth: number };

// 和左侧文件夹栏同一个顺序：新建的在前，子文件夹跟在上级后面。
const flattenFolders = (folders: Folder[]): FolderOption[] => {
  const result: FolderOption[] = [];
  const append = (parentId: string | null, depth: number) => {
    folders
      .filter((folder) => (folder.parentId ?? null) === parentId)
      .sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id))
      .forEach((folder) => {
        result.push({ ...folder, depth });
        append(folder.id, depth + 1);
      });
  };
  append(null, 0);
  return result;
};

/** 点一个文件夹就移过去，不用再按确认；移错了提示里能撤销。 */
export const MoveDiaryModal: React.FC<{
  diary: Diary;
  folders: Folder[];
  onMove: (folderId: string | null) => void;
  onClose: () => void;
}> = ({ diary, folders, onMove, onClose }) => {
  const options = useMemo(() => flattenFolders(folders), [folders]);
  const current = diary.folderId ?? null;

  const renderOption = (id: string | null, name: string, depth: number) => {
    const isCurrent = id === current;
    const Icon = id === null ? FolderMinus : FolderIcon;
    return (
      <button
        key={id ?? 'none'}
        type="button"
        autoFocus={isCurrent}
        aria-current={isCurrent}
        onClick={() => {
          if (!isCurrent) onMove(id);
          onClose();
        }}
        className={`glimmer-folder-row w-full ${isCurrent ? 'is-active' : ''}`}
        style={{ paddingLeft: `${10 + depth * 16}px` }}
      >
        <Icon size={16} strokeWidth={1.75} className="shrink-0" style={{ color: 'var(--aurora-muted)' }} />
        <span className="min-w-0 flex-1 truncate text-left text-sm font-medium">{name}</span>
        {isCurrent && <Check size={15} strokeWidth={2} className="shrink-0" />}
      </button>
    );
  };

  return (
    <Modal isOpen onClose={onClose} title={t('Move to Folder')} maxWidth="sm">
      <p className="mb-3 truncate text-sm text-primary-500">{diary.title || t('Untitled')}</p>
      <div className="-mx-2 max-h-[50vh] overflow-y-auto px-2 py-0.5">
        {options.map((folder) => renderOption(folder.id, folder.name, folder.depth))}
        {renderOption(null, '不放进任何文件夹', 0)}
      </div>
    </Modal>
  );
};
