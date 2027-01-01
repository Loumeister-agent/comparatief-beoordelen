// Het bord voor de klas: wat de docent in Lesson.tsx of Jury.tsx klaarzette.
import { useEffect, useReducer, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { AArrowDown, AArrowUp, ArrowLeft, ArrowRight, Maximize, Printer, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TextBody } from "@/components/compare/TextCard";
import { useToast } from "@/hooks/use-toast";
import { LETTERS, loadBoardTexts, readBoard, setBoardOpen, type BoardText } from "@/lib/board";
import { cn } from "@/lib/utils";

const SIZES = [0.8, 1, 1.25, 1.55, 1.9, 2.4];
const COLUMNS = ["", "", "md:grid-cols-2", "lg:grid-cols-3"];

/** Leeg scherm voordat er weer iets van de docent in beeld komt */
function EmptyBoard({ text, action, onLeave }: { text: string; action: string; onLeave: () => void }) {
  const leave = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    onLeave();
  };
  return (
    <main className="min-h-svh flex flex-col items-center justify-end gap-3 p-8 text-center">
      <h1 className="sr-only">Leeg bord</h1>
      <p className="max-w-prose text-muted-foreground">{text}</p>
      <Button variant="outline" onClick={leave}>{action}</Button>
    </main>
  );
}

const NO_NAMES = ["/bord", "/jury", "/readme"];

/**
 * Om alle pagina's heen: heeft het bord aangestaan, dan komt vóór elke pagina waar namen kunnen staan eerst een leeg scherm,
 * hoe je er ook komt (knop, terug, vooruit, geschiedenis, verversen). Een nieuwe pagina valt er vanzelf onder.
 */
export function AfterBoard({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  // Bij terug kan de browser een pagina tonen zoals je die verliet, zonder iets opnieuw te tekenen. Verborgen verlaten en
  // eerst opnieuw kijken, zodat er geen naam langsflitst.
  useEffect(() => {
    const root = document.documentElement;
    const hide = () => { root.style.visibility = "hidden"; };
    const show = () => { flushSync(refresh); root.style.visibility = ""; };
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", show);
    return () => { window.removeEventListener("pagehide", hide); window.removeEventListener("pageshow", show); };
  }, []);
  const choice = readBoard();
  if (!choice?.open || NO_NAMES.includes(pathname)) return children;
  return (
    <EmptyBoard
      text="Zet eerst de beamer uit of op pauze: op de volgende pagina kunnen namen staan."
      action={choice.from === pathname ? "Terug naar je voorbereiding" : "Ga verder"}
      onLeave={() => { setBoardOpen(false); refresh(); }}
    />
  );
}

const Board = () => {
  const navigate = useNavigate();
  const { dismiss } = useToast();
  const [choice] = useState(readBoard);
  const [texts, setTexts] = useState<BoardText[]>();
  const [start] = useState(() => window.innerWidth < 640 ? 1 : 2);
  const [size, setSize] = useState(start);
  const [step, setStep] = useState(0);
  const [told, setTold] = useState(false); // staat het lespunt al bij de teksten?
  const [alone, setAlone] = useState<number>(); // één tekst groot

  // Eén keer, want dismiss is bij elke render nieuw. In een melding kan een naam of een titel staan.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { dismiss(); setBoardOpen(true); }, []);
  useEffect(() => {
    if (!choice) return;
    loadBoardTexts(choice).then(setTexts, (error) => {
      console.error("Board error:", error);
      setTexts([]);
    });
  }, [choice]);

  if (!choice) return <EmptyBoard text="Er staat niets op het bord." action="Terug naar het startscherm" onLeave={() => navigate("/", { replace: true })} />;
  if (!texts) return null;

  const { point } = choice;
  const later = !!point && texts.length > 0; // eerst zelf kijken, dan pas het lespunt
  const questions = [choice.question, ...choice.more ?? []];
  const question = questions[step];
  const go = (to: number) => { setStep(to); window.scrollTo(0, 0); }; // op een klein scherm staat de vraag anders buiten beeld
  const shown = texts.map((text, i) => ({ text, letter: LETTERS[i], i })).filter(({ i }) => alone === undefined || alone === i);

  return (
    <main className="min-h-svh flex flex-col gap-4 p-4 sm:p-6 lg:gap-6 lg:px-10 lg:h-svh print:h-auto print:block">
      <div className={cn("mx-auto max-w-[60rem] text-center text-balance", texts.length === 0 && "my-auto space-y-4")}>
        {(!point || later) && <h1 className="sr-only">Het bord</h1>}
        {point && !later && <h1 className="text-4xl font-extrabold leading-tight sm:text-6xl [overflow-wrap:anywhere]">{point}</h1>}
        {question && <p role={questions.length > 1 ? "status" : undefined} className={cn("mt-1 leading-snug [overflow-wrap:anywhere]", point && !later ? "text-2xl sm:text-3xl" : told ? "text-xl lg:text-2xl" : "text-2xl font-bold lg:text-3xl")}>{question}</p>}
        {later && <div role="status">{told && <h2 className="mt-1 text-3xl font-extrabold leading-tight lg:text-4xl [overflow-wrap:anywhere]">{point}</h2>}</div>}
      </div>

      {texts.length > 0 && (
        <div className={cn("grid flex-1 min-h-0 gap-4 lg:gap-6 print:block", COLUMNS[shown.length])}>
          {shown.map(({ text, letter, i }) => (
            <section
              key={letter}
              aria-label={`Tekst ${letter}`}
              tabIndex={0}
              className={cn(
                "sheet more-below min-w-0 rounded-lg bg-card px-5 pb-6 shadow-[var(--shadow-paper)] sm:px-8 lg:overflow-auto",
                text.pages?.length && "overflow-auto", // ingezoomd; anders scrolt op een klein scherm de pagina en blijft de letter staan
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring print:mb-6 print:overflow-visible print:bg-none",
              )}
            >
              <h2 className="sticky left-0 top-0 z-[1] -mx-2 bg-card py-3 print:static">
                {texts.length === 1 ? <span className="px-2 text-3xl font-extrabold leading-none">{letter}</span> : (
                  <button
                    type="button"
                    aria-pressed={alone === i}
                    aria-label={alone === i ? "Toon alle teksten" : `Toon alleen tekst ${letter}`}
                    title={alone === i ? "Toon alle teksten" : `Toon alleen tekst ${letter}`}
                    onClick={() => setAlone(alone === i ? undefined : i)}
                    className="min-h-11 min-w-11 rounded-md px-2 text-left text-3xl font-extrabold leading-none hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {letter}
                  </button>
                )}
              </h2>
              <div className="[&>div]:mx-auto">
                <TextBody text={{ ...text, anonymizedName: `Tekst ${letter}` }} scale={text.pages?.length ? SIZES[size] / SIZES[start] : SIZES[size]} />
              </div>
            </section>
          ))}
        </div>
      )}

      <div className="no-print flex flex-wrap justify-end gap-1 text-muted-foreground max-lg:sticky max-lg:bottom-0 max-lg:-mx-4 max-lg:bg-desk max-lg:px-4 max-lg:py-1">
        {questions.length > 1 && (
          <div className="mr-auto flex gap-1">
            <Button variant="outline" size="icon" onClick={() => go(step - 1)} disabled={step === 0} aria-label="Vorige vraag" title="Vorige vraag" className="text-foreground"><ArrowLeft /></Button>
            <Button variant="outline" onClick={() => go(step + 1)} disabled={step === questions.length - 1} aria-label="Volgende vraag" className="text-foreground"><span className="max-sm:sr-only">Volgende vraag</span><ArrowRight /></Button>
          </div>
        )}
        {later && <Button variant="outline" className="mr-auto text-foreground" onClick={() => { setTold(!told); window.scrollTo(0, 0); }}>{told ? "Verberg lespunt" : "Toon lespunt"}</Button>}
        {texts.length > 0 && <>
          <Button variant="ghost" size="icon" onClick={() => setSize(size - 1)} disabled={size === 0} aria-label="Tekst kleiner" title="Tekst kleiner"><AArrowDown /></Button>
          <Button variant="ghost" size="icon" onClick={() => setSize(size + 1)} disabled={size === SIZES.length - 1} aria-label="Tekst groter" title="Tekst groter"><AArrowUp /></Button>
          <Button variant="ghost" size="icon" onClick={() => window.print()} aria-label="Afdrukken" title="Afdrukken"><Printer /></Button>
        </>}
        {document.fullscreenEnabled && (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}
            aria-label="Volledig scherm aan of uit"
            title="Volledig scherm aan of uit"
          >
            <Maximize />
          </Button>
        )}
        <Button variant="ghost" onClick={() => navigate(-1)}><X />Sluit bord</Button>
      </div>
    </main>
  );
};

export default Board;
