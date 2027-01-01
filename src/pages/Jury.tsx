// De klas als jury: twee verzonnen teksten op het bord, stemmen met handopsteken en daarna een verschil uitleggen.
// Hangt van geen opdracht af en bewaart geen keuzes.
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Presentation, Shuffle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HeaderNav } from "@/components/HeaderNav";
import { TextBody } from "@/components/compare/TextCard";
import { LETTERS, openBoard, readBoard, refTo, shuffle } from "@/lib/board";
import { PRACTICE_TEXTS } from "@/lib/practice";

const FROM = "/jury";
const QUESTIONS = [
  "Welke tekst overtuigt je het meest? Steek je hand op voor A of B.",
  "Noem één verschil tussen A en B. Waar zie je dat?",
  "Kies één zin uit A of B en maak hem sterker.",
];

const ALL = PRACTICE_TEXTS.map((_, i) => refTo.invented(i));
const draw = () => shuffle(ALL).slice(0, 2); // willekeurig, dus los van welke tekst sterker is

const Jury = () => {
  const navigate = useNavigate();
  const [pair, setPair] = useState(() => {
    const earlier = readBoard();
    return earlier?.from === FROM ? earlier.texts.filter((ref) => ALL.includes(ref)) : draw();
  });

  return (
    <div className="min-h-screen">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => navigate("/")} aria-label="Terug naar het startscherm" title="Terug naar het startscherm">
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <p className="text-lg font-extrabold leading-tight">De klas als jury</p>
        </div>
        <HeaderNav />
      </div>

      <main className="max-w-6xl mx-auto px-4 sm:px-8 pt-3 pb-12 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-prose space-y-1">
            <h1 className="text-3xl font-extrabold leading-tight">Laat de klas kiezen tussen twee teksten</h1>
            <p className="text-muted-foreground">Ze zijn verzonnen, met fouten en al, en gaan over de stelling dat school een uur later moet beginnen. Een goed antwoord is er niet: het gaat om de uitleg.</p>
          </div>
          <div className="flex flex-wrap gap-2 max-sm:w-full">
            <Button size="lg" variant="outline" className="max-sm:w-full" onClick={() => setPair(draw())}><Shuffle className="w-5 h-5" />Andere teksten</Button>
            <Button size="lg" className="max-sm:w-full" onClick={() => openBoard({ from: FROM, question: QUESTIONS[0], more: QUESTIONS.slice(1), texts: pair }, navigate)}>
              <Presentation className="w-5 h-5" />
              Toon op het bord
            </Button>
          </div>
        </div>

        <section aria-labelledby="vragen" className="max-w-prose">
          <h2 id="vragen" className="font-semibold">Op het bord komen na elkaar deze vragen</h2>
          <ol className="mt-1 list-decimal space-y-1 pl-5">{QUESTIONS.map((q) => <li key={q}>{q}</li>)}</ol>
        </section>

        <div className="grid items-start gap-5 md:grid-cols-2">
          {pair.map((ref, i) => (
            <section key={ref} aria-label={`Tekst ${LETTERS[i]}`} className="min-w-0 rounded-lg border bg-card p-4 shadow-sm sm:px-6">
              <h2 className="mb-2 text-xl font-extrabold">{LETTERS[i]}</h2>
              <TextBody text={PRACTICE_TEXTS[ALL.indexOf(ref)]} />
            </section>
          ))}
        </div>
      </main>
    </div>
  );
};

export default Jury;
