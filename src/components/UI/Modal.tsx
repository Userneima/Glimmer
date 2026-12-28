import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { t } from '../../i18n';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '4xl';
}

// 弹窗可以叠着开（设置里再弹确认窗）。Esc 只关最上面那层，页面滚动等全关了才放开。
const openModals: symbol[] = [];

export const Modal: React.FC<ModalProps> = ({ isOpen, onClose, title, children, maxWidth = 'md' }) => {
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  useEffect(() => {
    if (!isOpen) return;
    const id = Symbol('modal');
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || openModals[openModals.length - 1] !== id) return;
      // 关掉这层后，排在后面的监听会看到下面那层变成最上层，不能让它也收到同一次 Esc。
      e.stopImmediatePropagation();
      onCloseRef.current();
    };
    openModals.push(id);
    document.addEventListener('keydown', handleEscape);
    document.body.style.overflow = 'hidden';

    return () => {
      openModals.splice(openModals.indexOf(id), 1);
      document.removeEventListener('keydown', handleEscape);
      if (openModals.length === 0) document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const maxWidthClasses = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
    '4xl': 'max-w-4xl',
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center animate-fade-in">
      {/* Backdrop with blur */}
      <div
        className="absolute inset-0 bg-primary-900/20 backdrop-blur-sm"
        onClick={onClose}
      />
      
      {/* Modal content */}
      <div 
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`
          relative 
          glimmer-panel backdrop-blur-apple
          rounded-apple-xl 
          shadow-apple-elevated
          ${maxWidthClasses[maxWidth]} 
          w-full mx-4 
          max-h-[85vh] 
          overflow-hidden
          animate-scale-in
          border
        `}
      >
        {/* Header */}
        <div className="glimmer-panel-header flex items-center justify-between px-6 py-4 border-b">
          <h2 className="text-lg font-semibold text-primary-900 tracking-tight">{title}</h2>
          <button
            onClick={onClose}
            aria-label={t('Close')}
            className="
              p-2 -mr-2
              text-primary-400 
              hover:text-primary-700 
              hover:bg-primary-100 
              rounded-apple-sm
              transition-all duration-200
              active:scale-95
            "
          >
            <X size={18} strokeWidth={2} />
          </button>
        </div>
        
        {/* Body */}
        <div className="px-6 py-5 overflow-y-auto max-h-[calc(85vh-70px)]">
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
};
