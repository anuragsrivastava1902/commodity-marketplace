import { useEffect, useId, useRef, type KeyboardEvent } from 'react';
import { Button } from './Button';

interface ConfirmDialogProps {
  title: string;
  text: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

// A popup that asks "are you sure?". The focus starts on the cancel button (the safe choice)
// and stays inside the popup. Esc and a tap outside the popup cancel.
export function ConfirmDialog({
  title,
  text,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const textId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // Remember where the focus was, and give it back when the popup closes.
    const before = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    return () => before?.focus();
  }, []);

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onCancel();
    } else if (event.key === 'Tab') {
      // Two buttons only: keep the focus moving between them.
      const first = cancelRef.current;
      const last = confirmRef.current;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
  }

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
      onKeyDown={onKeyDown}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={textId}
        className="w-full max-w-sm rounded-lg bg-surface p-4 shadow-lg"
      >
        <h2 id={titleId} className="text-xl font-bold">
          {title}
        </h2>
        <p id={textId} className="mt-2">
          {text}
        </p>
        <div className="mt-4 flex flex-col gap-3">
          <Button ref={cancelRef} onClick={onCancel} className="w-full">
            {cancelLabel}
          </Button>
          <Button ref={confirmRef} variant="secondary" onClick={onConfirm} className="w-full">
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
