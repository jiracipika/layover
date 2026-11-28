"use client";

import type { TripIssue } from "@layover/core";

export function WarningsPanel({ issues }: { issues: TripIssue[] }) {
  if (issues.length === 0) return null;
  return (
    <div className="print-card rounded-lg border-2 border-crimson bg-card p-4 shadow-ticket">
      <div className="flex flex-wrap items-center gap-3">
        <span className="stamp stamp-alert">Fix first</span>
        <h3 className="font-display text-2xl font-bold leading-none text-crimson">
          {issues.length} problem{issues.length === 1 ? "" : "s"} to fix
        </h3>
      </div>
      <ul className="mt-3 space-y-1.5">
        {issues.map((issue, i) => (
          <li key={i} className="flex gap-2 text-sm text-ink">
            <span className="mt-2 h-1.5 w-1.5 shrink-0 bg-crimson" aria-hidden />
            {issue.message}
          </li>
        ))}
      </ul>
    </div>
  );
}
