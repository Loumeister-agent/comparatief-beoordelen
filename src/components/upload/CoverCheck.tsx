import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { ArrowLeft, ArrowRight, Plus, RotateCw, X } from "lucide-react";
import { PageImage } from "@/components/compare/PhotoPages";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { boxesFor, COVER_COLOR, hasStrip, stripOf, THUMB_SIDE, type Box, type Covers } from "@/lib/photos";

export interface Sheet {
  page: Blob;
  name: string; // "Tekst 3, blad 1 van 2"
  first: boolean; // eerste blad van een tekst
}

const place = (b: Box) => ({ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%`, backgroundColor: COVER_COLOR });
const clamp = (n: number, min = 0, max = 1) => Math.min(Math.max(n, min), max);

function StripSlider({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const id = useId();
  return (
    <div className="flex items-center gap-3">
      <Label htmlFor={id}>Hoogte van de strook</Label>
      <input
        id={id}
        type="range"
        min={0}
        max={50}
        value={Math.round(value * 100)}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} // zou de opdracht al starten
        className="h-9 w-40 accent-primary"
      />
    </div>
  );
}

interface CoverCheckProps {
  sheets: Sheet[];
  covers: Covers;
  onChange: (covers: Covers) => void;
  onRotate: (page: Blob) => Promise<void>;
}

/** Alle bladen nakijken en namen afdekken, voordat het vergelijken begint. */
export function CoverCheck({ sheets, covers, onChange, onRotate }: CoverCheckProps) {
  const [open, setOpen] = useState<number | null>(null);
  const [rotating, setRotating] = useState(false);
  const [draft, setDraft] = useState<{ from: { x: number; y: number }; box: Box } | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { headingRef.current?.focus(); }, []);

  const sheet = open === null ? undefined : sheets[open];
  const own = (sheet && covers.own.get(sheet.page)) ?? { boxes: [] };
  const change = (next: Partial<typeof own>) =>
    onChange({ ...covers, own: new Map(covers.own).set(sheet!.page, { ...own, ...next }) });

  const point = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) };
  };
  const draw = (e: PointerEvent<HTMLDivElement>) => {
    if (!draft) return;
    const { from } = draft;
    const to = point(e);
    setDraft({ from, box: { x: Math.min(from.x, to.x), y: Math.min(from.y, to.y), w: Math.abs(from.x - to.x), h: Math.abs(from.y - to.y) } });
  };
  const finish = () => {
    // Een tik zonder slepen is geen vak
    if (draft && draft.box.w > 0.01 && draft.box.h > 0.005) change({ boxes: [...own.boxes, draft.box] });
    setDraft(null);
  };

  const remove = (i: number) => change({ boxes: own.boxes.filter((_, n) => n !== i) });
  const moveWithKeys = (e: KeyboardEvent, i: number) => {
    const step = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] }[e.key];
    if (!step) return;
    e.preventDefault();
    const b = own.boxes[i];
    const next = e.shiftKey
      ? { ...b, w: clamp(b.w + step[0], 0.02, 1 - b.x), h: clamp(b.h + step[1], 0.02, 1 - b.y) }
      : { ...b, x: clamp(b.x + step[0], 0, 1 - b.w), y: clamp(b.y + step[1], 0, 1 - b.h) };
    change({ boxes: own.boxes.map((old, n) => (n === i ? next : old)) });
  };

  return (
    <div className="space-y-5">
      <div className="max-w-prose space-y-2">
        <h2 ref={headingRef} tabIndex={-1} className="text-2xl font-extrabold leading-tight outline-none">Kijk na of er nog namen zichtbaar zijn</h2>
        <p>
          {covers.stripOn && `Bovenaan ${covers.everySheet ? "elk blad" : "het eerste blad van elke tekst"} is een strook afgedekt, want daar staat vaak de naam. Kijk of de strook hoog genoeg is. Bedekt hij ook de tekst zelf? Maak hem dan minder hoog of zet hem uit. `}
          Staat er {covers.stripOn && "ergens anders "}een naam? Kies het blad en sleep een vak over de naam.
        </p>
        <p className="text-sm text-muted-foreground">
          De app herkent zelf geen namen op een foto. Wat je niet afdekt, blijft zichtbaar, en je kunt een leerling ook aan het handschrift herkennen.
          Wat je afdekt, kun je na het starten niet meer terughalen in de app. Je eigen bestanden veranderen niet.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <div className="flex items-center gap-2">
          <Checkbox
            id="strip"
            checked={covers.stripOn}
            // Uit is uit, ook voor bladen met een eigen hoogte
            onCheckedChange={(on) => onChange({ ...covers, stripOn: on === true, own: new Map([...covers.own].map(([page, { boxes }]) => [page, { boxes }])) })}
          />
          <Label htmlFor="strip">Bovenste strook afdekken</Label>
        </div>
        {covers.stripOn && sheets.some(s => !s.first) && (
          <div className="flex items-center gap-2">
            <Checkbox id="every-sheet" checked={covers.everySheet} onCheckedChange={(on) => onChange({ ...covers, everySheet: on === true })} />
            <Label htmlFor="every-sheet">Ook op de volgende bladen</Label>
          </div>
        )}
        {covers.stripOn && <StripSlider value={covers.strip} onChange={(strip) => onChange({ ...covers, strip })} />}
      </div>

      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {sheets.map((s, i) => (
          <li key={i}>
            <button
              type="button"
              onClick={() => setOpen(i)}
              className="block w-full rounded-md border p-2 text-left text-sm hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="mb-1 block font-medium">{s.name}</span>
              <span className="relative block">
                <PageImage page={s.page} alt="" side={THUMB_SIDE} className="min-h-24 w-full" />
                {boxesFor(covers, s.page, s.first).map((b, n) => <span key={n} className="absolute" style={place(b)} />)}
              </span>
            </button>
          </li>
        ))}
      </ul>

      <Dialog open={!!sheet} onOpenChange={(isOpen) => { if (!isOpen) setOpen(null); }}>
        <DialogContent className="max-h-[96svh] max-w-3xl overflow-y-auto p-4 sm:p-6">
          {sheet && (
            <>
              <DialogHeader>
                <DialogTitle>{sheet.name}</DialogTitle>
                <DialogDescription>
                  Sleep over het blad om een vak af te dekken.
                  <span className="[@media(pointer:coarse)]:hidden"> Met het toetsenbord: voeg een vak toe en verplaats het met de pijltjes; met Shift erbij verandert de grootte.</span>
                </DialogDescription>
              </DialogHeader>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => change({ boxes: [...own.boxes, { x: 0.3, y: 0.45, w: 0.4, h: 0.06 }] })}>
                  <Plus className="w-4 h-4" />
                  Vak toevoegen
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={rotating}
                  onClick={async () => { setRotating(true); await onRotate(sheet.page); setRotating(false); }}
                >
                  <RotateCw className="w-4 h-4" />
                  Draaien
                </Button>
                {hasStrip(covers, sheet.first) && <StripSlider value={stripOf(covers, sheet.page)} onChange={(strip) => change({ strip })} />}
              </div>

              <div
                className="relative mx-auto w-fit touch-none select-none cursor-crosshair"
                onPointerDown={(e) => {
                  if (rotating || e.button !== 0) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  const from = point(e);
                  setDraft({ from, box: { ...from, w: 0, h: 0 } });
                }}
                onPointerMove={draw}
                onPointerUp={finish}
                onPointerCancel={() => setDraft(null)}
              >
                {/* Met een vinger kun je niet tegelijk scrollen en slepen: dan past het hele blad in beeld */}
                <PageImage page={sheet.page} alt={sheet.name} className="max-w-full [@media(pointer:coarse)]:max-h-[60svh]" />
                {hasStrip(covers, sheet.first) && <div className="absolute" style={place({ x: 0, y: 0, w: 1, h: stripOf(covers, sheet.page) })} />}
                {own.boxes.map((b, i) => (
                  <div
                    key={i}
                    role="group"
                    tabIndex={0}
                    aria-label={`Afgedekt vak ${i + 1}`}
                    onKeyDown={(e) => moveWithKeys(e, i)}
                    className="absolute focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    style={place(b)}
                  >
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => remove(i)}
                      aria-label={`Vak ${i + 1} weghalen`}
                      title="Vak weghalen"
                      className="absolute -right-3 -top-3 flex h-8 w-8 items-center justify-center rounded-full border bg-card text-foreground"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                {draft && <div className="absolute opacity-80" style={place(draft.box)} />}
              </div>

              <div className="flex justify-between gap-2">
                <Button type="button" variant="outline" disabled={open === 0} onClick={() => setOpen(open! - 1)}>
                  <ArrowLeft className="w-4 h-4" />
                  Vorige
                </Button>
                {open! < sheets.length - 1 ? (
                  <Button type="button" onClick={() => setOpen(open! + 1)}>
                    Volgende
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                ) : (
                  <Button type="button" onClick={() => setOpen(null)}>Klaar</Button>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
