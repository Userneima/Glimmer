export type MenuPosition = {
  top: number;
  left: number;
  /** Which edge of the menu `top` refers to. */
  side: 'above' | 'below';
  /** False once what it acts on has scrolled out of the writing area. */
  isInView: boolean;
};

const GAP = 8;

type Bounds = { top: number; bottom: number; left: number; right: number };

// The part of the window the writing area shows: beside the sidebar, under the toolbar.
export const visibleBounds = (editorDom: HTMLElement): Bounds => {
  const scroller = editorDom.closest('[data-editor-scroll]');
  const area = scroller?.getBoundingClientRect();
  const toolbar = scroller?.querySelector('.editor-toolbar')?.getBoundingClientRect();
  return {
    top: Math.max(0, area?.top ?? 0, toolbar?.bottom ?? 0),
    bottom: Math.min(window.innerHeight, area?.bottom ?? window.innerHeight),
    left: Math.max(0, area?.left ?? 0),
    right: Math.min(window.innerWidth, area?.right ?? window.innerWidth),
  };
};

// Never on top of what it acts on: above it, below when there is no room, and
// only for a selection taller than the writing area pinned to its top edge.
export const placeMenu = (target: DOMRect, bounds: Bounds, menu: { width: number; height: number }): MenuPosition => {
  const half = menu.width / 2 + GAP;
  const left = Math.max(bounds.left + half, Math.min(bounds.right - half, target.left + target.width / 2));
  const isInView = target.bottom > bounds.top && target.top < bounds.bottom;
  if (target.top - GAP - menu.height >= bounds.top) {
    return { top: target.top - GAP, left, side: 'above', isInView };
  }
  if (target.bottom + GAP + menu.height <= bounds.bottom) {
    return { top: target.bottom + GAP, left, side: 'below', isInView };
  }
  return { top: bounds.top + GAP, left, side: 'below', isInView };
};

export const menuStyle = (position: MenuPosition) => ({
  top: `${position.top}px`,
  left: `${position.left}px`,
  transform: `translate(-50%, ${position.side === 'above' ? '-100%' : '0'})`,
  visibility: position.isInView ? undefined : 'hidden' as const,
});
