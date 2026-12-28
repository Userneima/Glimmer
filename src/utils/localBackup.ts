import { invoke } from '@tauri-apps/api/core';
import type { Diary } from '../types';
import { flushDesktopStore } from './desktopStore';
import { isSystemDiary } from './diarySystem';
import { storage } from './storage';
import { showToast } from './toast';

type LocalBackupSnapshot = {
  app: 'Glimmer';
  version: 1;
  source: 'desktop-daily-backup' | 'desktop-major-change-backup';
  reason: LocalBackupReason;
  createdAt: number;
  userId: string | null;
  data: {
    diaries: ReturnType<typeof storage.getDiaries>;
    folders: ReturnType<typeof storage.getFolders>;
    tasks: ReturnType<typeof storage.getTasks>;
    tags: ReturnType<typeof storage.getTags>;
    diaryTagColors: ReturnType<typeof storage.getDiaryTagColors>;
  };
};

type LocalBackupResult = {
  path: string;
};

export type LocalBackupReason = 'daily' | 'major-change';

const LAST_DAILY_BACKUP_KEY = 'glimmer-last-daily-local-backup-date';

const isTauriRuntime = () =>
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

const formatBackupTimestamp = (date: Date) => {
  const pad = (value: number) => String(value).padStart(2, '0');
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
    '-',
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds()),
  ].join('');
};

const localDateKey = (date: Date) => {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

export const buildLocalBackupSnapshot = (
  userId: string | null,
  reason: LocalBackupReason,
): LocalBackupSnapshot => ({
  app: 'Glimmer',
  version: 1,
  source: reason === 'daily' ? 'desktop-daily-backup' : 'desktop-major-change-backup',
  reason,
  createdAt: Date.now(),
  userId,
  data: {
    diaries: storage.getDiaries(),
    folders: storage.getFolders(),
    tasks: storage.getTasks(),
    tags: storage.getTags(),
    diaryTagColors: storage.getDiaryTagColors(),
  },
});

export const getLocalBackupSignature = () => {
  const snapshot = buildLocalBackupSnapshot(null, 'major-change');
  return JSON.stringify({
    diaryCount: snapshot.data.diaries.length,
    folderCount: snapshot.data.folders.length,
    taskCount: snapshot.data.tasks.length,
    tagCount: snapshot.data.tags.length,
    diaries: snapshot.data.diaries
      .map((diary) => [diary.id, diary.title, diary.updatedAt, diary.content.length, diary.tags.join('|')])
      .sort(),
    folders: snapshot.data.folders
      .map((folder) => [folder.id, folder.name, folder.parentId ?? '', folder.color ?? ''])
      .sort(),
    tasks: snapshot.data.tasks
      .map((task) => [task.id, task.title, task.completed, task.completedAt ?? '', task.tags.join('|')])
      .sort(),
    tags: snapshot.data.tags
      .map((tag) => [tag.id, tag.name, tag.color, tag.usageCount])
      .sort(),
  });
};

export const shouldRunDailyLocalBackup = () => {
  if (!isTauriRuntime()) return false;
  const today = localDateKey(new Date());
  return localStorage.getItem(LAST_DAILY_BACKUP_KEY) !== today;
};

export const writeDesktopLocalBackup = async (
  userId: string | null,
  reason: LocalBackupReason,
): Promise<LocalBackupResult | null> => {
  if (!isTauriRuntime()) return null;

  const snapshot = buildLocalBackupSnapshot(userId, reason);
  if (
    snapshot.data.diaries.length === 0 &&
    snapshot.data.tasks.length === 0 &&
    snapshot.data.tags.length === 0
  ) {
    return null;
  }

  const fileName = `glimmer-backup-${reason}-${formatBackupTimestamp(new Date(snapshot.createdAt))}.json`;
  const result = await invoke<LocalBackupResult>('write_local_backup', {
    payload: {
      fileName,
      content: JSON.stringify(snapshot, null, 2),
    },
  });

  if (reason === 'daily') {
    localStorage.setItem(LAST_DAILY_BACKUP_KEY, localDateKey(new Date(snapshot.createdAt)));
  }

  return result;
};

// ---- 桌面版自动备份文件：列出、恢复、在访达里打开 ----
export type LocalBackupFile = { fileName: string; modifiedMs: number; bytes: number };

export const listLocalBackupFiles = async (): Promise<LocalBackupFile[]> => {
  if (!isTauriRuntime()) return [];
  return invoke<LocalBackupFile[]>('list_local_backups');
};

export const countData = (data: unknown) => {
  const { diaries, folders } = (data ?? {}) as { diaries?: unknown; folders?: unknown };
  return {
    diaries: Array.isArray(diaries) ? (diaries as Diary[]).filter((diary) => !isSystemDiary(diary)).length : 0,
    folders: Array.isArray(folders) ? folders.length : 0,
  };
};

// 读出一份自动备份。备份文件把数据包在 data 里一层。读不出日记、或是别的账号的备份，直接报错。
export const readLocalBackupFile = async (fileName: string, userId: string | null): Promise<unknown> => {
  const raw = await invoke<string>('read_local_backup', { fileName });
  const parsed = JSON.parse(raw) as { data?: { diaries?: unknown }; diaries?: unknown; userId?: string | null };
  const data = parsed.data ?? parsed;
  if (!Array.isArray(data.diaries) || data.diaries.length === 0) throw new Error('这份备份里没有日记');
  if (parsed.userId && userId && parsed.userId !== userId) {
    throw new Error('这份备份属于另一个账号，登录那个账号后再恢复');
  }
  return data;
};

// 整份替换本机数据：先给现在的内容留一份备份，备份没写成就不动；写进数据文件后重新加载界面。
export const replaceLocalData = async (userId: string | null, replace: () => void) => {
  await writeDesktopLocalBackup(userId, 'major-change');
  replace();
  try {
    await flushDesktopStore();
  } catch (err) {
    console.error('Failed to write replaced data', err);
    showToast('没能写进数据文件，这次没有替换。请检查磁盘空间后重试。', 'error', 4000);
    await new Promise((resolve) => window.setTimeout(resolve, 4000));
  }
  window.location.reload();
};

export const revealLocalBackupFolder = async () => {
  if (!isTauriRuntime()) return;
  await invoke('reveal_local_backups');
};
