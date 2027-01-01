// src/components/results/FeedbackDialog.tsx
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { hasBody, TextBody } from "@/components/compare/TextCard";
import { AlertTriangle, ChevronDown, ChevronRight, Download } from "lucide-react";
import type { Feedback } from "@/hooks/use-results-data";
import { classmateRemarks, sheetKey } from "@/lib/class-picture";
import { db, type Text, type TextRemark } from "@/lib/db";
import type { ExportData } from "@/lib/export";
import { OTHERS_HIDDEN } from "@/lib/remarks";
import { byName, fileNameOf } from "@/lib/utils";

interface FeedbackDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onExport: (showGrades: boolean, omit: Set<string>) => void;
  withGrades: boolean; // na een eerste ronde zijn er nog geen cijfers
  results: ExportData[];
  feedback: Feedback;
  ownRater: string;
  othersHidden: boolean;
  ownRemarks: (textId: number) => TextRemark[];
  onRemark: (textId: number, id: string, text: string) => void;
  names: Set<string>; // bekende namen van leerlingen
  onOwnJudgements?: () => void; // alleen als deze docent zelf oordelen gaf
}

export function FeedbackDialog({ open, onOpenChange, ...rest }: FeedbackDialogProps) {
  const [showGrades, setShowGrades] = useState(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90dvh] overflow-y-auto pb-0 focus:outline-none" onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement).focus(); }}>
        <Content {...rest} onOpenChange={onOpenChange} showGrades={showGrades} setShowGrades={setShowGrades} />
      </DialogContent>
    </Dialog>
  );
}

type ContentProps = Omit<FeedbackDialogProps, "open"> & { showGrades: boolean; setShowGrades: (show: boolean) => void };

function Content({ onOpenChange, onExport, withGrades, results, feedback, ownRater, othersHidden, ownRemarks, onRemark, names, onOwnJudgements, showGrades, setShowGrades }: ContentProps) {
  const students = byName(results);
  // Vast zolang het venster open is: een rij waarin je typt, mag niet verspringen
  const [without] = useState(() => new Set(students.filter((r) => !r.comments).map((r) => r.textId)));
  const allMentions = () => classmateRemarks(students, feedback, names);
  const [atOpen] = useState(() => new Set(allMentions().map((m) => sheetKey(m.student.textId!, m.text))));
  const mentions = allMentions().filter((m) => atOpen.has(sheetKey(m.student.textId!, m.text)));
  // Een opmerking met een klasgenoot gaat alleen op het blad als de docent haar aanvinkt; sluiten zet dat terug
  const [included, setIncluded] = useState<Set<string>>(new Set());
  const omit = new Set(allMentions().map((m) => sheetKey(m.student.textId!, m.text)).filter((key) => !included.has(key)));
  const noSheets = !results.some((r) => feedback.get(r.textId!)?.some((c) => !omit.has(sheetKey(r.textId!, c.text))));
  const include = (key: string, on: boolean) => {
    const next = new Set(included);
    if (on) next.add(key); else next.delete(key);
    setIncluded(next);
  };
  // Een losse opmerking pas je in de lijst zelf aan, een van tijdens het vergelijken bij Mijn oordelen
  type Comment = { raterId?: string; id?: string };
  const isMentioned = (test: (c: Comment) => boolean) => mentions.some((m) => feedback.get(m.student.textId!)?.some((c) => c.text === m.text && test(c)));
  const ownJudged = (c: Comment) => !c.id && (!c.raterId || c.raterId === ownRater);
  const [othersOpen, setOthersOpen] = useState(() => isMentioned((c) => !!c.id));
  const hintAbove = isMentioned(ownJudged);
  const hintInList = !hintAbove && [...feedback.values()].flat().some(ownJudged);
  const [texts, setTexts] = useState<Map<number, Text>>(new Map());
  // Het veld van een eigen losse opmerking; een opmerking van een ander heeft er geen
  const fieldOf = (textId: number, text: string) =>
    feedback.get(textId)?.find((c) => c.text === text && ownRemarks(textId).some((o) => o.id === c.id))?.id;
  const goTo = (id: string) => {
    flushSync(() => setOthersOpen(true));
    const field = [...document.querySelectorAll<HTMLElement>("[data-remark]")].find((el) => el.dataset.remark === id);
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: "center" });
  };
  useEffect(() => {
    db.texts.bulkGet(results.map((r) => r.textId!))
      .then((found) => setTexts(new Map(found.flatMap((t) => t ? [[t.id!, t]] : []))), (error) => console.error("Load texts error:", error));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const missing = results.filter((r) => !r.comments).length;
  const none = missing === results.length;
  const others = students.filter((r) => !without.has(r.textId));
  // Wel een opmerking, maar geen blad omdat alles is weggelaten
  const leftOut = students.filter((r) => feedback.get(r.textId!)?.every((c) => omit.has(sheetKey(r.textId!, c.text))));
  const hint = onOwnJudgements && (
    <p className="text-sm">
      Een opmerking van tijdens het vergelijken aanpassen? Open <button type="button" className="underline underline-offset-2 font-medium" onClick={onOwnJudgements}>Mijn oordelen</button>, klik bij het paar op "Herzie" en maak dezelfde keuze met de nieuwe opmerking erbij.
    </p>
  );
  const rows = (list: ExportData[]) => (
    <ul className="divide-y">
      {list.map((r) => (
        <Row key={r.textId} student={r} text={texts.get(r.textId!)} feedback={feedback.get(r.textId!) ?? []}
          own={ownRemarks(r.textId!)} onChange={(id, value) => onRemark(r.textId!, id, value)} names={names}
          isIncluded={(text) => included.has(sheetKey(r.textId!, text))} onInclude={(text, on) => include(sheetKey(r.textId!, text), on)} />
      ))}
    </ul>
  );

  return (
    <>
      <DialogHeader>
        <DialogTitle>Leerlingfeedback</DialogTitle>
      </DialogHeader>
      <div className="min-w-0 space-y-4">
        <DialogDescription>
          Eén PDF met per leerling een blad: jouw opmerkingen en schrijflijnen voor "Mijn volgende stap".
        </DialogDescription>
        {othersHidden && <p className="text-sm">{OTHERS_HIDDEN}</p>}
        {mentions.length > 0 && (
          <div className="rounded-lg border border-destructive p-3 text-sm space-y-2">
            <p className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
              <span>
                <strong>{mentions.length === 1 ? "In één opmerking lijkt" : `In ${mentions.length} opmerkingen lijkt`} een klasgenoot te staan.</strong>
                {mentions.length === 1 ? " Die gaat" : " Die gaan"} niet op het blad, tenzij je dat aanvinkt. Bewaard blijft alles.
              </span>
            </p>
            <ul className="max-h-48 overflow-y-auto space-y-2" tabIndex={0} aria-label="Opmerkingen met een klasgenoot">
              {mentions.map(({ student, text }) => {
                const field = fieldOf(student.textId!, text);
                return (
                  <li key={`${student.textId} ${text}`} className="[overflow-wrap:anywhere]">
                    <span className="text-muted-foreground">{student.anonymizedName} {fileNameOf(student)}:</span> {text}
                    <div className="flex flex-wrap items-center gap-x-4">
                      <label className="flex min-h-11 items-center gap-2 cursor-pointer sm:min-h-8">
                        <Checkbox checked={included.has(sheetKey(student.textId!, text))} onCheckedChange={(on) => include(sheetKey(student.textId!, text), on === true)}
                          aria-label={`Toch op het blad van ${student.anonymizedName}: ${text}`} />
                        Toch op het blad
                      </label>
                      {field && <button type="button" className="min-h-11 underline underline-offset-2 font-medium sm:min-h-8" aria-label={`Pas de opmerking bij ${student.anonymizedName} aan`} onClick={() => goTo(field)}>Pas aan</button>}
                    </div>
                  </li>
                );
              })}
            </ul>
            {hintAbove && hint}
          </div>
        )}
        {without.size > 0 && (
          <section aria-label="Leerlingen zonder opmerking">
            <p role="status">
              <strong>{none ? "Er zijn nog geen opmerkingen." : missing === 0 ? (leftOut.length === 0 && "Elke leerling heeft een opmerking.") : `Nog geen opmerking bij ${missing} ${missing === 1 ? "leerling" : "leerlingen"}.`}</strong>
              {!none && missing > 0 && (missing === 1 ? " Die krijgt geen blad." : " Die krijgen geen blad.")}
            </p>
            {rows(students.filter((r) => without.has(r.textId)))}
          </section>
        )}
        {others.length > 0 && (
          <section aria-label="Leerlingen met opmerking">
            <button type="button" aria-expanded={othersOpen} onClick={() => setOthersOpen(!othersOpen)} className="flex min-h-11 items-center gap-2 text-left font-medium">
              {othersOpen ? <ChevronDown className="w-4 h-4 shrink-0" /> : <ChevronRight className="w-4 h-4 shrink-0" />}
              {others.length} {others.length === 1 ? "leerling heeft" : "leerlingen hebben"} al een opmerking
            </button>
            {othersOpen && <>{hintInList && hint}{rows(others)}</>}
          </section>
        )}
        {/* Bij een hele klas is de lijst lang: de download blijft in beeld */}
        <div className="sticky bottom-0 -mx-6 flex flex-wrap items-center justify-end gap-x-4 gap-y-3 border-t bg-background px-6 py-4">
          {leftOut.length > 0 && (
            <p role="status" className="w-full max-h-20 overflow-y-auto text-sm [overflow-wrap:anywhere]">
              <strong>Door het weglaten geen blad voor:</strong> {leftOut.map((r) => `${r.anonymizedName} ${fileNameOf(r)}`.trim()).join(", ")}
            </p>
          )}
          {withGrades && <div className="mr-auto flex items-center gap-2">
            <Checkbox
              id="feedback-grades"
              checked={showGrades}
              onCheckedChange={(checked) => setShowGrades(checked === true)}
            />
            <Label htmlFor="feedback-grades" className="text-sm cursor-pointer">
              Zet cijfer erbij
            </Label>
          </div>}
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Sluiten
            </Button>
            <Button disabled={noSheets} onClick={() => {
              onExport(showGrades, omit);
              onOpenChange(false);
            }}>
              <Download className="w-4 h-4 mr-2" />
              Download PDF
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}

interface RowProps {
  student: ExportData;
  text?: Text;
  feedback: { text: string; id?: string }[];
  own: TextRemark[]; // losse opmerkingen die je hier mag aanpassen
  onChange: (id: string, value: string) => void;
  names: Set<string>;
  isIncluded: (text: string) => boolean;
  onInclude: (text: string, on: boolean) => void;
}

// Verschijnt het vinkje terwijl je typt, dan mag het niet achter de onderbalk blijven
const reveal = (el: HTMLElement | null) => {
  if (el?.parentElement?.contains(document.activeElement)) el.scrollIntoView({ block: "nearest" });
};

function Row({ student, text, feedback, own, onChange, names, isIncluded, onInclude }: RowProps) {
  // Vast zolang je typt, want een leeggemaakt veld mag niet verdwijnen. Meestal één veld; meer als je op twee plekken typte
  const [fields] = useState(() => {
    const filled = own.filter((r) => r.text.trim());
    return filled.length > 0 ? filled.map((r) => r.id) : [crypto.randomUUID()];
  });
  const given = feedback.filter((c) => !c.id || !fields.includes(c.id)).map((c) => c.text);
  const [reading, setReading] = useState(false);
  const id = `feedback-${student.textId}`;
  return (
    <li className="space-y-2 py-3">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="min-w-0 [overflow-wrap:anywhere]">
          <span className="sr-only">Opmerking bij </span><span className="font-medium">{student.anonymizedName}</span>{fileNameOf(student) && <span className="text-sm text-muted-foreground"> {fileNameOf(student)}</span>}
        </label>
        {text && hasBody(text) && (
          <Button variant="ghost" size="sm" className="-mr-3 shrink-0" aria-expanded={reading} aria-label={`${reading ? "Verberg" : "Lees"} tekst van ${student.anonymizedName}`} onClick={() => setReading(!reading)}>
            {reading ? "Verberg tekst" : "Lees tekst"}
          </Button>
        )}
      </div>
      {reading && text && (
        <div className="max-h-72 overflow-y-auto rounded-lg border bg-card p-4 more-below" tabIndex={0} role="region" aria-label={student.anonymizedName}>
          <TextBody text={text} />
        </div>
      )}
      {given.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {[...new Set(given)].map((c) => <li key={c} className="whitespace-pre-line [overflow-wrap:anywhere]">{c}</li>)}
        </ul>
      )}
      {fields.map((key, i) => {
        const value = own.find((r) => r.id === key)?.text ?? "";
        const classmate = classmateRemarks([student], new Map([[student.textId!, [{ text: value.trim() }]]]), names).length > 0;
        return (
          <div key={key} className="space-y-2">
            <Textarea data-remark={key} id={i === 0 ? id : undefined} aria-label={i === 0 ? undefined : `Opmerking ${i + 1} bij ${student.anonymizedName}`} value={value} onChange={(e) => onChange(key, e.target.value)}
              placeholder="Wat is de eerste verbetering?" rows={2} className="min-h-0 scroll-mb-32" />
            {classmate && <>
              <p role="status" className="text-sm font-semibold">Let op: hierin lijkt een klasgenoot te staan{isIncluded(value.trim()) ? ". Het komt toch op het blad." : ", dus dit gaat niet op het blad."}</p>
              <label ref={reveal} className="flex min-h-11 w-fit items-center gap-2 text-sm cursor-pointer scroll-mb-56 sm:min-h-8 sm:scroll-mb-40">
                <Checkbox checked={isIncluded(value.trim())} onCheckedChange={(on) => onInclude(value.trim(), on === true)}
                  aria-label={`Toch op het blad: opmerking bij ${student.anonymizedName}`} />
                Toch op het blad
              </label>
            </>}
          </div>
        );
      })}
    </li>
  );
}
