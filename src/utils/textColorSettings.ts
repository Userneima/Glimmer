import { adaptInk, isSameColor, type InkPair } from './inkColor';
import { getUiSetting, setUiSetting } from './uiSetting';

const COLOR_AUTO_BOLD_KEY = 'glimmer-color-auto-bold';
const DEFAULT_TEXT_COLOR_KEY = 'glimmer-default-text-color';

export type TextColor = InkPair & { id: string; name: string };

// The whole choice of text colours. Each half is tuned by hand for its theme and
// applied as is, so a swatch always looks exactly like the text it produces.
export const TEXT_COLORS: TextColor[] = [
  { id: 'red', name: '红色', light: '#DC2626', dark: '#EF4444' },
  { id: 'orange', name: '橙色', light: '#D9560B', dark: '#F97316' },
  { id: 'yellow', name: '黄色', light: '#BA8300', dark: '#EAB308' },
  { id: 'green', name: '绿色', light: '#15803D', dark: '#22C55E' },
  { id: 'cyan', name: '青色', light: '#0E7C93', dark: '#06B6D4' },
  { id: 'blue', name: '蓝色', light: '#2563EB', dark: '#3B82F6' },
  { id: 'purple', name: '紫色', light: '#7C3AED', dark: '#9266F7' },
  { id: 'pink', name: '粉色', light: '#D61F73', dark: '#EC4899' },
  { id: 'gray', name: '灰色', light: '#6B7789', dark: '#A7B4C6' },
];

/**
 * The palette entry a colour mark shows, if any. The dark half counts too: text
 * coloured before this palette had the same dark ink but another light one.
 */
export const findTextColor = (attrs: { color?: unknown; darkInk?: unknown } | undefined) => (
  TEXT_COLORS.find(({ light, dark }) => (
    (typeof attrs?.color === 'string' && isSameColor(attrs.color, light))
    || (typeof attrs?.darkInk === 'string' && isSameColor(attrs.darkInk, dark))
  ))
);

/** On unless it was turned off in settings. */
export const isColorAutoBoldEnabled = () => getUiSetting(COLOR_AUTO_BOLD_KEY) !== 'off';

export const setColorAutoBoldEnabled = (enabled: boolean) => {
  setUiSetting(COLOR_AUTO_BOLD_KEY, enabled ? 'on' : 'off');
};

/** The colour the keyboard shortcut applies. */
export const getDefaultTextColor = (): TextColor => {
  const stored = getUiSetting(DEFAULT_TEXT_COLOR_KEY) ?? '';
  // The first builds stored a hex value instead of an id.
  return TEXT_COLORS.find(({ id }) => id === stored)
    ?? findTextColor({ darkInk: adaptInk(stored)?.dark })
    ?? TEXT_COLORS[0];
};

export const setDefaultTextColor = (color: TextColor) => {
  setUiSetting(DEFAULT_TEXT_COLOR_KEY, color.id);
};
