import { useCallback, useEffect, useState } from 'react';
import { syncManager } from '../utils/syncManager';
import { syncQueue, type SyncOperation } from '../utils/syncQueue';

// 当前账号的同步队列。入队和同步完成都不会主动通知每个界面，所以开着面板时每 3 秒重读一次。
// 账号切换会关闭设置、面板重新挂载，所以这里不单独处理 userId 变化时的立即刷新。
export const useSyncQueue = (userId: string | null) => {
  const [items, setItems] = useState<SyncOperation[]>(() => syncQueue.getAll(userId));

  const refresh = useCallback(() => {
    setItems(syncQueue.getAll(userId));
  }, [userId]);

  useEffect(() => {
    const unsubscribe = syncManager.addListener(refresh);
    const timer = window.setInterval(refresh, 3000);

    return () => {
      unsubscribe();
      window.clearInterval(timer);
    };
  }, [refresh]);

  return { items, refresh };
};
