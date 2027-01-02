import { gradePosition } from "@/lib/grade-line";

interface GradeSmearProps {
  grade: number;
  /** Eén standaardfout, omgerekend naar cijfers: zo ver loopt de veeg naar elke kant */
  error: number;
  range: [number, number];
  /** Midden van de veeg, als het cijfer is afgerond */
  exact?: number;
  /** Streepjeslijn bij dit cijfer */
  limit?: number;
  /** Aan deze kant is niet bekend hoe ver het gaat: de veeg loopt door en vervaagt */
  openLow?: boolean;
  openHigh?: boolean;
  /** Zonder stip, als het cijfer zelf niet bekend is */
  noDot?: boolean;
}

/** Stip op het cijfer, met een veeg die laat zien hoeveel het nog kan verschuiven */
export function GradeSmear({ grade, error, range, exact = grade, limit, openLow, openHigh, noDot }: GradeSmearProps) {
  const from = openLow ? 0 : gradePosition(exact - error, range);
  const to = openHigh ? 100 : gradePosition(exact + error, range);
  const fade = openLow || openHigh ? `linear-gradient(to right, ${openLow ? "transparent, black 60%" : "black"}, ${openHigh ? "black 40%, transparent" : "black"})` : undefined;
  return (
    <div className="relative h-5 min-w-24" aria-hidden="true">
      <div className="absolute inset-x-0 top-1/2 border-t" />
      <div className="absolute top-1/2 h-2.5 -translate-y-1/2 rounded-full bg-smear [print-color-adjust:exact]" style={{ left: `${from}%`, width: `${to - from}%`, maskImage: fade, WebkitMaskImage: fade }} />
      {limit !== undefined && <div className="absolute -inset-y-1 border-l-2 border-dashed border-foreground" style={{ left: `${gradePosition(limit, range)}%` }} />}
      {!noDot && <div className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-primary [print-color-adjust:exact]" style={{ left: `${gradePosition(grade, range)}%` }} />}
    </div>
  );
}
