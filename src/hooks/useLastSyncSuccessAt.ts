import { useSyncExternalStore } from 'react';
import { getLastSyncSuccessAt, subscribeLastSync } from '../utils/lastSync';

const subscribe = (listener: () => void) => subscribeLastSync(listener);
const getSnapshot = () => getLastSyncSuccessAt();

// 上次同步成功的时间，按当前账号读。换账号时组件会重渲染，快照跟着换，不会显示上一个账号的时间。
export const useLastSyncSuccessAt = () => useSyncExternalStore(subscribe, getSnapshot);
