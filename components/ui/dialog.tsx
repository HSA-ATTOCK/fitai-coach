"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Modal built on the native dialog element, which traps focus, closes on
 * Escape and returns focus to the control that opened it.
 */
export function Dialog({
  labelledBy,
  onClose,
  locked = false,
  startAtTop = false,
  className = "",
  children,
}: {
  labelledBy: string;
  onClose: () => void;
  /** Prevents closing, for example while saving. */
  locked?: boolean;
  /** Focuses the dialog itself, so long content opens at its start. */
  startAtTop?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();

    if (startAtTop) {
      dialog?.focus();
      dialog?.scrollTo(0, 0);
    }

    return () => dialog?.close();
  }, [startAtTop]);

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-labelledby={labelledBy}
      onKeyDown={(event) => {
        // Browsers close a dialog on a repeated Escape even when it is refused.
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        if (!locked) onClose();
      }}
      onClose={() => {
        const dialog = ref.current;
        if (!dialog || dialog.open) return;
        if (locked) dialog.showModal();
        else onClose();
      }}
      onCancel={(event) => {
        // Leaving a file picker inside the dialog also sends this event.
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        if (!locked) onClose();
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !locked) onClose();
      }}
      className={`sheet m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl border border-white/10 bg-[#171b18] p-0 text-[#f4f7f3] shadow-2xl outline-none backdrop:bg-black/75 ${className}`}
    >
      <div className="p-5 sm:p-6">{children}</div>
    </dialog>
  );
}
