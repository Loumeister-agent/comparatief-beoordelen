import { useEffect, useRef, useState } from "react";
import { PageImage } from "@/components/compare/PhotoPages";
import { Button } from "@/components/ui/button";
import { THUMB_SIDE } from "@/lib/photos";
import { everyPages, groupPages, toggleStart, usualSize } from "@/lib/split-scan";
import { cn } from "@/lib/utils";

interface SplitScanProps {
  fileName: string;
  pages: Blob[];
  /** Het nummer van elk blad in de pdf: na weghalen blijft blad 5 blad 5 */
  numbers?: number[];
  /** Hoe het nu verdeeld is, als de docent dit opnieuw opent */
  current?: boolean[];
  onSplit: (starts: boolean[]) => void;
  onCancel: () => void;
}

/** Een scan van de hele klas verdelen: de docent wijst aan op welk blad een nieuwe leerling begint. */
export function SplitScan({ fileName, pages, numbers, current, onSplit, onCancel }: SplitScanProps) {
  // Elke stap blijft bewaard: een tik op een blad verdeelt alles erna opnieuw
  const [steps, setSteps] = useState(() => [{ perStudent: current ? usualSize(current) : 1, starts: current ?? everyPages(pages.length, 1) }]);
  const { perStudent, starts } = steps.at(-1)!;
  const change = (perStudent: number, starts: boolean[]) => setSteps((prev) => {
    const next = { perStudent, starts };
    return JSON.stringify(next) === JSON.stringify(prev.at(-1)) ? prev : [...prev, next];
  });
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { headingRef.current?.focus(); }, []);

  const students = groupPages(pages, starts).length;
  let student = 0;

  return (
    <div className="space-y-5">
      <div className="max-w-prose space-y-2">
        <h2 ref={headingRef} tabIndex={-1} className="text-2xl font-extrabold leading-tight outline-none">Waar begint elke leerling?</h2>
        <p className="[overflow-wrap:anywhere]">{fileName}: {pages.length} bladen. Kies hoeveel bladen de meeste leerlingen hebben.</p>
      </div>

      <div role="group" aria-label="Bladen per leerling" className="flex flex-wrap items-center gap-2">
        <span className="mr-1 font-medium">Bladen per leerling</span>
        {[1, 2, 3, 4, 5, 6].filter((n) => n === 1 || n < pages.length).map((n) => (
          <Button
            key={n}
            type="button"
            variant={n === perStudent ? "default" : "outline"}
            aria-pressed={n === perStudent}
            onClick={() => change(n, everyPages(pages.length, n))}
          >
            {n}
          </Button>
        ))}
      </div>

      <p className="max-w-prose text-sm text-muted-foreground">
        Heeft iemand een blad meer of minder? Klik op het blad waar de volgende leerling begint, of op een begin dat niet klopt. Alle bladen erna worden dan opnieuw verdeeld, ook als je daar al iets had aangepast. Werk daarom van voor naar achter.
      </p>

      <ol className="grid grid-cols-3 gap-y-4 sm:grid-cols-5 lg:grid-cols-6">
        {pages.map((page, i) => {
          const start = i === 0 || starts[i];
          if (start) student++;
          return (
            <li key={i} className={cn("border-l-4 pl-2 pr-1", start ? "border-primary" : "border-transparent")}>
              <button
                type="button"
                disabled={i === 0}
                aria-pressed={start}
                onClick={() => change(perStudent, toggleStart(starts, i, perStudent))}
                className="block w-full rounded-md text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className={cn("mb-1 block truncate", start ? "font-extrabold" : "text-muted-foreground")}>{start ? `Leerling ${student}` : "hoort erbij"}</span>
                <PageImage page={page} alt="" side={THUMB_SIDE} className={cn("aspect-[3/4] w-full rounded-sm border bg-background object-contain", !start && "opacity-70")} />
                <span className="mt-1 block text-xs text-muted-foreground">Blad {numbers?.[i] ?? i + 1}</span>
              </button>
            </li>
          );
        })}
      </ol>

      {/* Blijft in beeld: bij zestig bladen staat de knop anders ver onderaan */}
      <div className="sticky bottom-0 -mx-5 flex flex-wrap gap-2 border-t bg-card px-5 py-3 sm:-mx-10 sm:px-10">
        <Button type="button" size="lg" className="max-sm:w-full" disabled={students < 2} onClick={() => onSplit(starts)}>
          Verdeel over {students} {students === 1 ? "leerling" : "leerlingen"}
        </Button>
        <Button type="button" size="lg" variant="outline" className="max-sm:flex-1 max-sm:px-3" disabled={steps.length === 1} onClick={() => setSteps((prev) => prev.slice(0, -1))}>Maak ongedaan</Button>
        <Button type="button" size="lg" variant="ghost" className="max-sm:flex-1 max-sm:px-3" onClick={onCancel}>Annuleren</Button>
      </div>
    </div>
  );
}
