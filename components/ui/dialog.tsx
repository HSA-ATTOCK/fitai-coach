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
  className = "",
  children,
}: {
  labelledBy: string;
  onClose: () => void;
  /** Prevents closing, for example while saving. */
  locked?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      onCancel={(event) => {
        event.preventDefault();
        if (!locked) onClose();
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !locked) onClose();
      }}
      className={`m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl border border-white/10 bg-[#171b18] p-0 text-[#f4f7f3] shadow-2xl backdrop:bg-black/75 ${className}`}
    >
      <div className="p-5 sm:p-6">{children}</div>
    </dialog>
  );
}
