import { cn } from "@/lib/utils";

/** De goedkeuringskrul van de nakijkende docent: logo, keuze gemaakt, uitslag klaar. */
export function Krul({ className, draw }: { className?: string; draw?: boolean }) {
  return (
    <svg viewBox="4 4 68 107" aria-hidden="true" className={cn("pen flex-shrink-0", draw && "pen-draw", className)}>
      <path pathLength="1" d="M8 64C15 49 23 48 28 60C32 71 41 66 50 53C62 35 73 12 58 9C42 6 37 28 47 47C58 67 73 79 67 97C62 110 46 109 42 98" />
    </svg>
  );
}
