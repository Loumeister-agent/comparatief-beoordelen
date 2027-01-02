import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useIsMobile } from "@/hooks/use-mobile";
import { hasResult, type ExportData } from "@/lib/export";
import { gradePosition, gradeRange, shortName, stackLevels } from "@/lib/grade-line";
import { studentLabel } from "@/lib/known-names";
import { formatGrade } from "@/lib/utils";

interface GradeLineProps {
  results: ExportData[];
  onSelectStudent: (student: ExportData) => void;
}

const MAX_HEIGHT = 340; // px; daarboven schuiven de bladen als een stapel over elkaar

/** Elke tekst als blad op zijn plek tussen de cijfers, zodat je gaten en groepjes ziet. */
export function GradeLine({ results: all, onSelectStudent }: GradeLineProps) {
  const isMobile = useIsMobile();
  const results = all.filter(hasResult);
  if (results.length < 3) return null;

  const gradeOf = (r: ExportData) => r.anchoredGrade ?? r.grade;
  const grades = results.map(gradeOf);
  const range = gradeRange(grades);
  const average = grades.reduce((a, b) => a + b, 0) / grades.length;

  const positions = grades.map(g => gradePosition(g, range));
  const levels = stackLevels(positions, isMobile ? 9 : 5.6);
  const top = Math.max(...levels);
  const sheetHeight = isMobile ? 38 : 54;
  // Nooit krapper dan 24 px, anders is een blad niet meer goed aan te klikken
  const step = Math.min(sheetHeight + 4, Math.max(24, MAX_HEIGHT / (top + 1)));

  return (
    <section aria-label="Teksten op de cijferlijn" className="px-5 sm:px-8">
      <TooltipProvider delayDuration={100}>
        <div className="relative border-b-2 border-foreground" style={{ height: top * step + sheetHeight + 40 }}>
          <div className="absolute inset-y-0 border-l-2 border-dashed border-muted-foreground/60" style={{ left: `${gradePosition(average, range)}%` }}>
            <span className="absolute left-2 -top-1 whitespace-nowrap text-sm text-muted-foreground">
              gemiddeld {formatGrade(average)}{results.some(r => r.anchoredGrade != null) ? " (geijkt)" : ""}
            </span>
          </div>
          {results.map((r, i) => (
            <Tooltip key={r.textId}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => onSelectStudent(r)}
                  aria-label={`${studentLabel(r)}, cijfer ${formatGrade(grades[i])}`}
                  className="sheet absolute w-7 md:w-10 -translate-x-1/2 rounded-lg bg-card dark:bg-secondary dark:text-secondary-foreground pt-1 md:pt-1.5 text-sm md:text-base font-extrabold leading-none shadow-sm flex justify-center transition-transform hover:-translate-y-1.5 focus-visible:-translate-y-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  style={{ left: `${positions[i]}%`, bottom: levels[i] * step + 3, height: sheetHeight, zIndex: top - levels[i] + 1 }}
                >
                  {shortName(r.anonymizedName)}
                </button>
              </TooltipTrigger>
              <TooltipContent>{studentLabel(r)}: {formatGrade(grades[i])}</TooltipContent>
            </Tooltip>
          ))}
        </div>
      </TooltipProvider>
      <div className="relative h-8" aria-hidden="true">
        {Array.from({ length: range[1] - range[0] + 1 }, (_, i) => range[0] + i).map(n => (
          <span key={n} className="absolute -translate-x-1/2 flex flex-col items-center font-semibold leading-tight" style={{ left: `${gradePosition(n, range)}%` }}>
            <span className="h-2 border-l-2 border-foreground" />
            {n}
          </span>
        ))}
      </div>
    </section>
  );
}
