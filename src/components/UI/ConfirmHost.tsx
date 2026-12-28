import React, { useCallback, useEffect, useRef, useState } from 'react';
import { registerConfirmHost, type ConfirmRequest } from '../../utils/dialogs';
import { t } from '../../i18n';
import { Button } from './Button';
import { Modal } from './Modal';

export const ConfirmHost: React.FC = () => {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  const answerRef = useRef<((confirmed: boolean) => void) | null>(null);

  const close = useCallback((confirmed: boolean) => {
    answerRef.current?.(confirmed);
    answerRef.current = null;
    setRequest(null);
  }, []);

  useEffect(() => registerConfirmHost((next, answer) => {
    answerRef.current?.(false);
    answerRef.current = answer;
    setRequest(next);
  }), []);

  if (!request) return null;
  return (
    <Modal isOpen onClose={() => close(false)} title={request.title} maxWidth="sm">
      <div className="mb-5 space-y-2 text-sm leading-6 text-primary-600">
        {request.body.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" autoFocus={request.danger} onClick={() => close(false)}>
          {t('Cancel')}
        </Button>
        <Button
          variant={request.danger ? 'danger' : 'accent'}
          autoFocus={!request.danger}
          onClick={() => close(true)}
        >
          {request.confirmLabel}
        </Button>
      </div>
    </Modal>
  );
};
