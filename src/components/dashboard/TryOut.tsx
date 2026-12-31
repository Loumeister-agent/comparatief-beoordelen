import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Krul } from "@/components/Krul";

const SENTENCES = [
  "Elke dag gooien wij op school achttien broodjes weg. Morgen kan dat anders.",
  "Ik ga het hebben over broodjes in de kantine want dat vind ik een belangrijk onderwerp.",
  "De kantine moet kleinere broodjes verkopen, want veel leerlingen gooien nu de helft weg.",
];
const PAIRS = [[1, 0], [2, 1], [0, 2]];

/** Laat op het lege startscherm voelen wat vergelijken is: drie keuzes, één volgorde. Bewaart niets. */
export function TryOut() {
  const [wins, setWins] = useState([0, 0, 0]);
  const [step, setStep] = useState(0);
  const [chosen, setChosen] = useState<number>();
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (chosen === undefined) return;
    const timer = setTimeout(() => {
      setWins(w => w.map((n, i) => (i === chosen ? n + 1 : n)));
      setStep(s => s + 1);
      setChosen(undefined);
    }, 550);
    return () => clearTimeout(timer);
  }, [chosen]);

  // De knop waar de focus op stond is weg: ga verder bij het volgende paar of de uitkomst
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current !== step) sectionRef.current?.querySelector<HTMLElement>("[data-focus]")?.focus({ preventScroll: true });
    shownStep.current = step;
  }, [step]);

  const pair = PAIRS[step];
  const tied = wins.every(n => n === 1);

  return (
    <section ref={sectionRef} aria-label="Probeer het vergelijken uit">
      {pair ? (
        <>
          <h2 className="text-2xl font-extrabold leading-tight">Probeer het: welke openingszin is beter?</h2>
          <p className="text-muted-foreground mt-1 mb-5">Keuze {step + 1} van {PAIRS.length}. Klik op het blad van je keuze.</p>
          <div className="grid grid-cols-2 gap-3 sm:gap-6">
            {pair.map((sentence, i) => (
              <button
                key={`${step}-${i}`}
                type="button"
                data-focus={i === 0 || undefined}
                aria-disabled={chosen !== undefined}
                onClick={() => chosen === undefined && setChosen(sentence)}
                className={`relative flex min-h-60 sm:min-h-80 flex-col justify-between gap-5 rounded-lg bg-card p-4 pt-5 sm:p-6 sm:pt-7 text-left shadow-sm transition-transform duration-200 hover:-translate-y-1.5 hover:rotate-0 focus-visible:-translate-y-1.5 focus-visible:rotate-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${i === 0 ? "-rotate-1" : "rotate-1"}`}
              >
                <span className="font-read sm:text-lg leading-normal sm:leading-relaxed">{SENTENCES[sentence]}</span>
                <span className="border-t pt-3 font-semibold">Deze is beter</span>
                {chosen === sentence && <Krul draw className="absolute bottom-2 right-3 h-24 sm:h-32" />}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <h2 data-focus tabIndex={-1} className="text-2xl font-extrabold leading-tight outline-none">
            {tied ? "Je koos elke zin één keer: ze eindigen gelijk" : "Dit is jouw volgorde"}
          </h2>
          <p className="text-muted-foreground mt-1 mb-5">
            De app maakte die van je drie keuzes. Met een stapel leerlingteksten werkt het net zo.
          </p>
          <ol className="space-y-2">
            {[0, 1, 2].sort((a, b) => wins[b] - wins[a]).map((sentence, i) => (
              <li key={sentence} className={`flex items-center gap-4 rounded-lg bg-card px-4 py-3 sm:px-6 sm:py-4 shadow-sm ${["", "ml-3 sm:ml-7", "ml-6 sm:ml-14"][i]}`}>
                <span className="text-3xl font-extrabold">{tied ? "=" : i + 1}</span>
                <span className="font-read text-[0.95rem] leading-normal">{SENTENCES[sentence]}</span>
              </li>
            ))}
          </ol>
          <Button variant="ghost" className="mt-3 -ml-4" onClick={() => { setWins([0, 0, 0]); setStep(0); }}>
            Opnieuw proberen
          </Button>
        </>
      )}
    </section>
  );
}
