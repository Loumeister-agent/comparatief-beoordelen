// Twee klassen naast elkaar: houden de cijfers stand? En twee leerlingen uit verschillende klassen. Verandert nooit een cijfer.
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { ChoiceButtons } from "@/components/compare/ChoiceButtons";
import { RaterPrompt } from "@/components/compare/RaterPrompt";
import { hasBody } from "@/components/compare/TextCard";
import { TextPair } from "@/components/compare/TextPair";
import { HeaderNav } from "@/components/HeaderNav";
import { Krul } from "@/components/Krul";
import { GradeSmear } from "@/components/results/GradeSmear";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useRaterIdentification } from "@/hooks/use-compare-data";
import { useToast } from "@/hooks/use-toast";
import { gradeCurve, gradeError } from "@/lib/anchor-grading";
import { marksOf } from "@/lib/choices-link";
import {
  changeBetween, type ClassLink, compareStudents, FIRST_CHOICES, linkClasses, type LoadedClass, loadClass, mergeBetween, MORE_CHOICES, MOST_CHOICES,
  nextBetween, resolveBetween, TINY,
} from "@/lib/class-link";
import { type Assignment, type BetweenChoice, db, type Text } from "@/lib/db";
import { displayOrder, sameLook, type Side, winnerForSide } from "@/lib/display-order";
import { gradeRange } from "@/lib/grade-line";
import { keepGrades } from "@/lib/keep-grades";
import { knownNames } from "@/lib/known-names";
import { GRADES_FROM, timeFor } from "@/lib/per-text";
import { isReceived } from "@/lib/received";
import { byName, fileNameOf, formatGrade } from "@/lib/utils";

interface Loaded { first: LoadedClass; second?: LoadedClass; others: Assignment[]; firstMarks: Map<string, number>; secondMarks: Map<string, number> }

/** Kenmerk -> tekst. Twee gelijke teksten zijn niet uit elkaar te houden en doen niet mee; een tekst die ook in de andere klas zit evenmin */
async function marksFor(own: Text[], other: Text[]) {
  const marks = await marksOf(own);
  const there = new Set(other.map((t) => t.content).filter(Boolean));
  return new Map(own.flatMap((t, i): [string, number][] =>
    marks.indexOf(marks[i]) === marks.lastIndexOf(marks[i]) && !there.has(t.content) ? [[marks[i], t.id!]] : []));
}

const signed = (difference: number) => Math.abs(difference) < 0.05 ? "even hoog" : `${formatGrade(Math.abs(difference))} ${difference < 0 ? "lager" : "hoger"}`;

const Classes = () => {
  const { assignmentId } = useParams();
  const id = Number(assignmentId);
  const navigate = useNavigate();
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const rater = useRaterIdentification(id || undefined);
  const { raterId, showRaterPrompt } = rater;

  const [data, setData] = useState<Loaded>();
  const [target, setTarget] = useState(0); // zo ver loopt deze ronde; 0: geen ronde bezig
  const [saving, setSaving] = useState(false);
  const [sameTask, setSameTask] = useState(false);
  const [students, setStudents] = useState<{ a?: string; b?: string }>({});
  const [reading, setReading] = useState(false); // twee leerlingen naast elkaar
  const [choice, setChoice] = useState<Side>();

  const wanted = Number(params.get("met"));
  const load = useCallback(async () => {
    try {
      const others = await db.assignments.orderBy("createdAt").reverse().filter((a) => a.id !== id && !a.practice).toArray();
      const own = await loadClass(id);
      if (!own) {
        toast({ title: "Opdracht niet gevonden", variant: "destructive" });
        navigate("/");
        return;
      }
      // Zonder keuze de klas waar je het laatst mee vergeleek, anders de nieuwste
      const ownMarks = new Set(own.between.flatMap((c) => [c.a, c.b]));
      let other = others.find((a) => a.id === wanted);
      for (const a of other || ownMarks.size === 0 ? [] : others) {
        if (!other && (await db.assignmentMeta.get(a.id!))?.between?.some((c) => ownMarks.has(c.a) && ownMarks.has(c.b))) other = a;
      }
      const second = await loadClass((other ?? others[0])?.id ?? 0);
      for (const c of [own, second]) if (c?.graded) await keepGrades(c.assignment.id!);
      const [firstMarks, secondMarks] = await Promise.all([marksFor(own.texts, second?.texts ?? []), marksFor(second?.texts ?? [], own.texts)]);
      setData({ first: own, second, others, firstMarks, secondMarks });
    } catch (error) {
      console.error("Classes error:", error);
      toast({ title: "Fout bij laden", variant: "destructive" });
    }
  }, [id, wanted, navigate, toast]);
  useEffect(() => { void load(); }, [load]);

  const { first, second } = data ?? {};
  const ready = !!first?.ready && !!second?.ready;
  const choices = useMemo(() => mergeBetween(first?.between ?? [], second?.between ?? []), [first, second]);
  const between = useMemo(() => {
    if (!data || !ready) return [];
    const placed = new Set([...first!.graded!.placed, ...second!.graded!.placed].map((t) => t.id!));
    return resolveBetween(choices, data.firstMarks, data.secondMarks).filter((c) => placed.has(c.a) && placed.has(c.b));
  }, [data, ready, first, second, choices]);
  const next = useMemo(() => {
    if (!data || !ready) return null;
    const usable = (c: LoadedClass, marks: Map<string, number>) => {
      const ids = new Set(marks.values());
      return c.graded!.bt.filter((r) => ids.has(r.textId));
    };
    return nextBetween(usable(first!, data.firstMarks), usable(second!, data.secondMarks), between);
  }, [data, ready, first, second, between]);
  const link = useMemo(() => ready && (between.length >= FIRST_CHOICES || (between.length > 0 && !next)) ? linkClasses(first!.graded!, second!.graded!, between) : null, [ready, first, second, between, next]);

  const names = useMemo(() => new Set([first, second].flatMap((c) => c ? [...knownNames(c.texts, c.assignment.names)] : [])), [first, second]);

  const inRound = target > between.length && !!next;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const view = inRound ? `ronde ${between.length}` : reading ? `leerlingen ${choice ?? ""}` : "overzicht";
  const shownView = useRef(view);
  useEffect(() => {
    if (shownView.current === view) return;
    shownView.current = view;
    headingRef.current?.focus();
    window.scrollTo(0, 0);
  }, [view]);

  const pair = useMemo(() => {
    if (!next || !first || !second) return null;
    const a = first.texts.find((t) => t.id === next.a)!;
    const b = second.texts.find((t) => t.id === next.b)!;
    const { left, right, leftIsA } = displayOrder(a, b, raterId);
    // Zonder id en naam, zodat niets zegt uit welke klas een tekst komt. Op papier moet je weten welk blad je pakt.
    const [htmlA, htmlB] = sameLook(a.contentHtml, b.contentHtml);
    const sheet = (t: Text, name: string) => ({
      ...t, id: undefined, contentHtml: t === a ? htmlA : htmlB, anonymizedName: hasBody(t) ? name : `${t.anonymizedName}, ${(t === a ? first : second).assignment.title}`,
    });
    return { a, b, left: sheet(left, "Tekst A"), right: sheet(right, "Tekst B"), leftIsA };
  }, [next, first, second, raterId]);

  const change = useCallback(async (edit: (list: BetweenChoice[]) => BetweenChoice[]) => {
    setSaving(true);
    try {
      await changeBetween([first!.assignment.id!, second!.assignment.id!], edit);
      await load();
    } catch (error) {
      console.error("Save class choice error:", error);
      toast({ title: "Fout bij opslaan", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }, [first, second, load, toast]);

  const choose = useCallback((side: Side) => {
    if (!pair || !data || saving) return;
    const markOf = (marks: Map<string, number>, textId: number) => [...marks].find(([, t]) => t === textId)![0];
    const made: BetweenChoice = { a: markOf(data.firstMarks, pair.a.id!), b: markOf(data.secondMarks, pair.b.id!), winner: winnerForSide(side, pair.leftIsA), raterId, at: Date.now() };
    void change((list) => mergeBetween(list, [made]));
  }, [pair, data, saving, raterId, change]);

  if (inRound && showRaterPrompt) return <RaterPrompt title={first!.assignment.title} received={isReceived(id)} rater={rater} />;

  if (!data || !first) {
    return <div className="min-h-screen flex items-center justify-center"><p className="text-muted-foreground">Laden...</p></div>;
  }

  const [nameA, nameB] = [first.assignment.title, second?.assignment.title ?? ""];
  const back = () => reading ? setReading(false) : inRound ? setTarget(0) : navigate(`/results/${id}`);
  const inBoth = (c: BetweenChoice) => [[c.a, c.b], [c.b, c.a]].some(([a, b]) => data.firstMarks.has(a) && data.secondMarks.has(b));
  const mine = choices.filter((c) => c.raterId === raterId && inBoth(c)).at(-1);
  const undo = () => void change((list) => list.filter((c) => !(c.a === mine!.a && c.b === mine!.b && c.raterId === raterId && c.at === mine!.at)));

  const page = (subtitle: string, content: ReactNode, wide = false) => (
    <div className="min-h-screen">
      <div className="max-w-6xl mx-auto px-3 sm:px-6 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Button variant="ghost" size="icon" onClick={back} aria-label={inRound || reading ? "Terug naar overzicht van de klassen" : "Terug naar resultaten"} title="Terug">
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold leading-tight line-clamp-2 [overflow-wrap:anywhere]">{nameA}</h1>
            <p className="text-sm text-muted-foreground">{subtitle}</p>
          </div>
        </div>
        <HeaderNav />
      </div>
      <main className={`${wide ? "max-w-[100rem]" : "max-w-6xl"} mx-auto p-3 pb-28 sm:px-6 sm:py-5`}>{content}</main>
    </div>
  );

  if (inRound && pair) {
    return page(`Naast een andere klas • ${between.length + 1} van ${target}`, (
      <>
        <div className="sm:sticky sm:top-0 z-10 bg-desk pb-4 pt-1">
          <div className="flex items-start justify-between gap-3 mb-3">
            <div>
              <h2 ref={headingRef} tabIndex={-1} className="text-xl sm:text-2xl font-extrabold leading-tight outline-none">Welke tekst is beter?</h2>
              {hasBody(pair.a) && hasBody(pair.b) && !pair.a.pages === !pair.b.pages && <p className="text-sm text-muted-foreground">Eén tekst uit elke klas. Welke uit welke komt, zie je niet.</p>}
            </div>
            {mine && <Button variant="ghost" onClick={undo} disabled={saving}>Vorige</Button>}
          </div>
          <div className="max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-20 max-sm:bg-desk max-sm:p-3">
            <ChoiceButtons left={pair.left} right={pair.right} onChoose={choose} disabled={saving} />
          </div>
        </div>
        <TextPair key={`${next!.a}-${next!.b}`} left={pair.left} right={pair.right} names={names} className="max-sm:h-[calc(100svh-14.5rem)]" />
      </>
    ), !!(pair.left.pages || pair.right.pages));
  }

  const [textA, textB] = [first.texts.find((t) => String(t.id) === students.a), second?.texts.find((t) => String(t.id) === students.b)];
  if (reading && textA && textB) {
    // De klas erbij: in elke klas zit een "Tekst 3"
    const named = (t: Text, title: string) => ({ ...t, anonymizedName: `${t.anonymizedName}, ${title}` });
    const [left, right] = [named(textA, nameA), named(textB, nameB)];
    // Op de knoppen en in de kop alleen de naam, zolang dat duidelijk is
    const [shortLeft, shortRight] = textA.anonymizedName === textB.anonymizedName ? [left, right] : [textA, textB];
    return page("Twee leerlingen naast elkaar", (
      <>
        <div className="sm:sticky sm:top-0 z-10 bg-desk pb-4 pt-1">
          <div className="flex items-start justify-between gap-3 mb-3">
            <h2 ref={headingRef} tabIndex={-1} className="text-xl sm:text-2xl font-extrabold leading-tight outline-none [overflow-wrap:anywhere]">
              {!choice ? "Welke tekst is beter?" : choice === "equal" ? "Jij vindt ze gelijkwaardig" : `Jij vindt ${(choice === "left" ? shortLeft : shortRight).anonymizedName} beter`}
            </h2>
            {choice && <Button variant="outline" onClick={() => setReading(false)}>Andere leerlingen</Button>}
          </div>
          {choice
            ? <StudentGrades first={first} second={second!} a={textA} b={textB} link={link} choice={choice} />
            : (
              <div className="max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-20 max-sm:bg-desk max-sm:p-3">
                <ChoiceButtons left={shortLeft} right={shortRight} onChoose={setChoice} />
              </div>
            )}
        </div>
        <TextPair left={left} right={right} names={names} className="max-sm:h-[calc(100svh-16rem)]" />
      </>
    ), !!(textA.pages || textB.pages));
  }

  if (!second) {
    return page("Naast een andere klas", (
      <Card className="max-w-2xl mx-auto">
        <CardContent className="p-5 sm:p-10 space-y-5">
          <h2 className="text-2xl font-extrabold leading-tight">Er is nog geen andere klas</h2>
          <p>Zet de andere klas in een eigen opdracht. Is die van een collega? Vraag om de back-up en open die op het startscherm.</p>
          <Button onClick={() => navigate("/")}>Naar het startscherm</Button>
        </CardContent>
      </Card>
    ));
  }

  const done = between.length;
  const goal = done < FIRST_CHOICES ? FIRST_CHOICES : Math.min(done + MORE_CHOICES, MOST_CHOICES);
  const without = [first, second].filter((c) => !c.ready).map((c) => c.assignment.title);
  const picker = (which: "a" | "b", label: string, texts: Text[]) => (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={`leerling-${which}`} className="line-clamp-2 leading-snug [overflow-wrap:anywhere]">{label}</Label>
      <Select value={students[which] ?? ""} onValueChange={(value) => setStudents({ ...students, [which]: value })}>
        <SelectTrigger id={`leerling-${which}`} className="w-full text-base"><SelectValue placeholder="Kies een leerling" /></SelectTrigger>
        <SelectContent>{byName(texts).map((t) => <SelectItem key={t.id} value={String(t.id)}>{t.anonymizedName}{fileNameOf(t) && ` (${fileNameOf(t)})`}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );

  return page("Naast een andere klas", (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <Label htmlFor="andere-klas" className="text-base">Vergelijk met</Label>
        <Select value={String(second.assignment.id)} onValueChange={(value) => { setTarget(0); setStudents({ a: students.a }); setSameTask(false); setParams({ met: value }, { replace: true }); }}>
          <SelectTrigger id="andere-klas" className="w-full bg-card text-base sm:w-96"><SelectValue /></SelectTrigger>
          <SelectContent>{data.others.map((a) => <SelectItem key={a.id} value={String(a.id)}>{a.title}</SelectItem>)}</SelectContent>
        </Select>
      </div>

      <Card className="relative">
        {link?.verdict === "holds" && <Krul className="absolute right-6 top-5 h-14" />}
        <CardContent className="p-5 sm:p-8 space-y-5">
          {without.length > 0 ? (
            <>
              <h2 ref={headingRef} tabIndex={-1} className="text-2xl font-extrabold leading-tight outline-none">Houden de cijfers stand?</h2>
              <p className="[overflow-wrap:anywhere]">Dat kan pas als allebei de klassen cijfers hebben, vanaf gemiddeld {GRADES_FROM} vergelijkingen per tekst. Nog niet zover: {without.join(" en ")}.</p>
            </>
          ) : link ? (
            <Outcome link={link} nameA={nameA} nameB={nameB} done={done} headingRef={headingRef} />
          ) : (
            <>
              <h2 ref={headingRef} tabIndex={-1} className="text-2xl font-extrabold leading-tight outline-none">Houden de cijfers stand?</h2>
              {next
                ? <p>Je krijgt {FIRST_CHOICES} keer een tekst uit elke klas naast elkaar, naar schatting {timeFor(FIRST_CHOICES)}. Daarna zie je of gelijk werk ook een gelijk cijfer kreeg.</p>
                : <p>In deze twee opdrachten staan dezelfde teksten. Kies een andere klas.</p>}
            </>
          )}
          {next && !link && done === 0 && (
            <div className="space-y-1">
              <Label className="flex min-h-11 items-center gap-3 text-base leading-snug">
                <Checkbox checked={sameTask} onCheckedChange={(on) => setSameTask(on === true)} />
                Beide klassen maakten dezelfde schrijfopdracht
              </Label>
              <p className="text-sm text-muted-foreground">Niet dezelfde? Dan zegt een verschil niets over de cijfers. Leg dan hieronder twee leerlingen naast elkaar.</p>
            </div>
          )}
          {next && done < MOST_CHOICES && (
            <div className="flex flex-wrap items-center gap-3">
              <Button variant={link && link.verdict !== "open" ? "outline" : "default"} disabled={done === 0 && !sameTask} onClick={() => setTarget(goal)}>
                {done === 0 ? "Start met vergelijken" : done < FIRST_CHOICES ? "Ga verder" : `Nog ${goal - done} keuzes`}
              </Button>
              {done > 0 && done < FIRST_CHOICES && <span className="text-muted-foreground">{done} van {FIRST_CHOICES} keuzes</span>}
              {link && <span className="text-sm text-muted-foreground">Dat maakt de veeg smaller.</span>}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-5 sm:p-8 space-y-4">
          <h2 className="text-2xl font-extrabold leading-tight">Twee leerlingen naast elkaar</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {picker("a", nameA, first.texts)}
            {picker("b", nameB, second.texts)}
          </div>
          <Button variant="outline" disabled={!textA || !textB} onClick={() => { setChoice(undefined); setReading(true); }}>Leg naast elkaar</Button>
        </CardContent>
      </Card>

      <p className="px-1 text-muted-foreground">
        De app verandert geen cijfers. Dat doe je zelf, bij de resultaten van{" "}
        <Link to={`/results/${id}`} className="font-medium text-foreground underline underline-offset-4 [overflow-wrap:anywhere]">{nameA}</Link> of{" "}
        <Link to={`/results/${second.assignment.id}`} className="font-medium text-foreground underline underline-offset-4 [overflow-wrap:anywhere]">{nameB}</Link>.
      </p>
    </div>
  ));
};

/** Het antwoord over de klassen, met de onzekerheid */
function Outcome({ link, nameA, nameB, done, headingRef }: { link: ClassLink; nameA: string; nameB: string; done: number; headingRef: React.Ref<HTMLHeadingElement> }) {
  const { difference, margin, verdict, rows } = link;
  const [low, high] = [signed(difference - margin), signed(difference + margin)];
  const range = gradeRange(rows.flatMap((r) => [r.mark, r.low, r.high]));
  return (
    <>
      <div className={`space-y-2 [overflow-wrap:anywhere] ${verdict === "holds" ? "pr-16" : ""}`}>
        <h2 ref={headingRef} tabIndex={-1} className="text-2xl font-extrabold leading-tight outline-none">
          {verdict === "holds" ? "De cijfers houden stand" : verdict === "open" ? "Nog niet te zeggen" : `${nameB} kreeg waarschijnlijk ${difference < 0 ? "lagere" : "hogere"} cijfers voor gelijk werk`}
        </h2>
        <p>
          {verdict === "holds" ? "Een verschil van een heel punt is onwaarschijnlijk. Kleinere verschillen zijn zo niet te zien."
            : verdict === "open" ? `Gelijk werk kreeg in ${nameB} een cijfer tussen ${low} en ${high}.`
            : `Ongeveer ${signed(difference)}, ergens tussen ${formatGrade(Math.abs(difference) - margin)} en ${formatGrade(Math.abs(difference) + margin)}.${Math.abs(difference) - margin < TINY ? " Het verschil kan dus ook heel klein zijn." : ""}`}
        </p>
      </div>
      {rows.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">Links een cijfer in {nameA}, rechts wat hetzelfde werk kreeg in {nameB}. Raakt de veeg de streepjeslijn, dan kan het gelijk zijn.</p>
          <ul className="space-y-3">
            {rows.map((r) => (
              <li key={r.mark} className="grid grid-cols-[3.5rem_minmax(0,1fr)_5rem] items-center gap-3 sm:gap-4">
                <span className="font-semibold">Een {formatGrade(r.mark)}</span>
                <GradeSmear grade={r.grade} exact={(r.low + r.high) / 2} error={(r.high - r.low) / 2} range={range} limit={r.mark} />
                <span className="text-right leading-tight tabular-nums">
                  <strong className="block text-xl font-extrabold leading-tight">{formatGrade(r.grade)}</strong>
                  <span className="text-sm text-muted-foreground">{formatGrade(r.low)} tot {formatGrade(r.high)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-sm text-muted-foreground">Volgens {done} keuzes tussen de twee klassen.</p>
    </>
  );
}

type Line = { grade: number; low: number; high: number } & Partial<NonNullable<NonNullable<ReturnType<typeof compareStudents>>["converted"]>>;
const ABOUT = { atLeast: "waarschijnlijk minstens", atMost: "waarschijnlijk hoogstens" };

/** Na de keuze: de cijfers die de twee al hadden, en wat de klassen samen erover zeggen */
function StudentGrades({ first, second, a, b, link, choice }: { first: LoadedClass; second: LoadedClass; a: Text; b: Text; link: ClassLink | null; choice: Side }) {
  const gradeOf = ({ graded }: LoadedClass, text: Text) => {
    const i = graded?.bt.findIndex((r) => r.textId === text.id) ?? -1;
    if (i < 0) return undefined;
    const curve = gradeCurve(graded!.bt, graded!.anchors, graded!.grading);
    const exact = curve(graded!.bt[i].theta);
    const error = gradeError(curve, graded!.bt[i], graded!.bt);
    return { grade: graded!.shown[i], low: exact - error, high: exact + error } as Line;
  };
  const [own, other] = [gradeOf(first, a), gradeOf(second, b)];
  const result = link && own && other ? compareStudents(first.graded!, second.graded!, link, a.id!, b.id!) : null;
  const converted: Line | undefined = result?.converted;
  const shown = result ? converted : other;
  // Aan een open kant een punt extra, zodat te zien is dat de veeg doorloopt
  const range = gradeRange([own, shown].flatMap((g) => g ? [g.grade, g.openLow ? Math.max(1, g.low - 1) : g.low, g.openHigh ? Math.min(10, g.high + 1) : g.high] : []));
  const note = !result ? undefined
    : converted ? `In ${first.assignment.title} ${converted.bound ? ABOUT[converted.bound] : "ongeveer"} een ${formatGrade(converted.grade)}`
    : `Om te rekenen naar ${first.assignment.title} is dit te onzeker`;
  const better = result?.better && (result.better === "a" ? a : b);
  const against = result?.better && choice !== (result.better === "a" ? "left" : "right");

  const panel = (text: Text, title: string, grade: typeof own, line: typeof own, note?: string) => (
    <section aria-label={`Cijfer van ${text.anonymizedName}, ${title}`} className="rounded-lg bg-card shadow-sm p-3 sm:px-5 space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-semibold line-clamp-2 [overflow-wrap:anywhere]">{text.anonymizedName}</span>
        {grade && <strong className="text-2xl font-extrabold tabular-nums">{formatGrade(grade.grade)}</strong>}
      </div>
      <p className="text-sm leading-snug text-muted-foreground line-clamp-2 [overflow-wrap:anywhere]">{title}</p>
      {line ? <GradeSmear grade={line.grade} exact={(line.low + line.high) / 2} error={(line.high - line.low) / 2} range={range} openLow={line.openLow} openHigh={line.openHigh} noDot={!!line.bound} />
        : !grade && <p className="text-sm">Nog geen cijfer</p>}
      {note && <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{note}</p>}
    </section>
  );

  return (
    <div className="space-y-3">
      <p className="max-w-prose [overflow-wrap:anywhere]">
        {better ? `${better.anonymizedName} uit ${(better === a ? first : second).assignment.title} staat waarschijnlijk hoger, ook over de klassen heen.${against ? " Jouw keuze gaat daartegen in: lees ze nog eens." : ""}`
          : result ? "Omgerekend liggen ze te dicht bij elkaar om te zeggen wie hoger hoort."
          : "Of een cijfer in beide klassen evenveel waard is, weet je pas na de vergelijking van de klassen."}
      </p>
      <div className="grid grid-cols-2 gap-2 sm:gap-4 lg:gap-6">
        {panel(a, first.assignment.title, own, own)}
        {panel(b, second.assignment.title, other, shown, note)}
      </div>
    </div>
  );
}

export default Classes;
