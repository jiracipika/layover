"use client";

import type { TripIssue } from "@layover/core";

export function WarningsPanel({ issues }: { issues: TripIssue[] }) {
  if (issues.length === 0) return null;
  return (
    <div className="print-card rounded-2xl border border-red-200 bg-red-50 p-4">
      <h3 className="text-sm font-semibold text-red-800">
        {issues.length} problem{issues.length === 1 ? "" : "s"} to fix
      </h3>
      <ul className="mt-2 space-y-1.5">
        {issues.map((issue, i) => (
          <li key={i} className="text-sm text-red-700">
            {issue.message}
          </li>
        ))}
      </ul>
    </div>
  );
}
