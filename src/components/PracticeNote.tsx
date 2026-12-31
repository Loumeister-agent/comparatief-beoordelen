import type { ReactNode } from "react";

/** Uitleg bij de oefening met verzonnen teksten: de rondleiding loopt mee op de gewone schermen */
export function PracticeNote({ title, children }: { title: string; children: ReactNode }) {
  return (
    <aside aria-label="Uitleg bij de oefening" className="no-print rounded-lg border-2 border-dashed border-primary bg-card p-4 text-left text-sm space-y-1">
      <p className="font-extrabold text-base">{title}</p>
      {children}
    </aside>
  );
}
