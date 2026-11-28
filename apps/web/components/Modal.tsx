"use client";

import { useEffect } from "react";

export function Modal({
  title,
  onClose,
  children,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    // Solid ink backdrop: the form reads as a ticket laid on the counter.
    <div
      className="no-print fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-night p-4 sm:p-8"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`ticket modal-in w-full ${wide ? "max-w-3xl" : "max-w-2xl"} p-5 sm:p-6`}
      >
        <div className="airmail -mx-5 -mt-5 h-2 rounded-t-md sm:-mx-6 sm:-mt-6" aria-hidden />
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-display text-3xl font-bold leading-none">{title}</h3>
          <button onClick={onClose} className="btn-ghost" aria-label="Close">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
