import { useSyncExternalStore } from 'react';
import { shortcutsSnapshot, subscribeShortcuts } from '../utils/shortcuts';

/** Re-renders the caller when a shortcut changes, so shown keys never go stale. */
export const useShortcuts = () => useSyncExternalStore(subscribeShortcuts, shortcutsSnapshot);
