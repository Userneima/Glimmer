import React, { useState, useRef, useEffect } from 'react';
import { MoreVertical } from 'lucide-react';

interface ActionItem {
  label: string;
  onClick: () => void;
}

interface ActionMenuProps {
  items: ActionItem[];
  className?: string;
  title?: string;
  label?: string;
  menuAlign?: 'left' | 'right';
  menuPlacement?: 'down' | 'up';
}

export const ActionMenu: React.FC<ActionMenuProps> = ({
  items,
  className,
  title = 'More actions',
  label,
  menuAlign = 'right',
  menuPlacement = 'down',
}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  return (
    <div className={`relative inline-block ${className ?? ''}`} ref={ref}>
      <button
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(v => !v)}
        className={`inline-flex items-center justify-center rounded transition-colors hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
          label ? 'gap-1 px-2 py-1.5 text-[13px] text-primary-500' : 'p-2'
        }`}
        title={title}
        type="button"
      >
        <MoreVertical size={16} />
        {label ? <span className="whitespace-nowrap">{label}</span> : null}
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute z-50 w-44 overflow-hidden rounded-apple border shadow-apple backdrop-blur-apple ${
            menuAlign === 'left' ? 'left-0' : 'right-0'
          } ${menuPlacement === 'up' ? 'bottom-full mb-1.5' : 'mt-1.5'}`}
          style={{ backgroundColor: 'var(--glimmer-surface-strong)', borderColor: 'var(--glimmer-border)' }}
        >
          {items.map((it, idx) => (
            <button
              key={idx}
              role="menuitem"
              onClick={() => {
                it.onClick();
                setOpen(false);
              }}
              className="w-full text-left px-3 py-2 text-sm text-primary-900 transition-colors hover:bg-primary-50"
            >
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
