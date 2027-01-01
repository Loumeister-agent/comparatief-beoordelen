import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { findTargets, readChoices, type ChoicesTarget } from "@/lib/choices-link";
import { currentName, raterIdFor } from "@/lib/rater-id";

interface ReceiveChoicesDialogProps {
  code: string;
  onClose: () => void;
  onAdd: (target: ChoicesTarget) => Promise<void>;
}

const count = (n: number) => `${n} ${n === 1 ? "oordeel" : "oordelen"}`;

/** Een collega stuurde oordelen als link. Er verandert niets tot de docent op de knop klikt. */
export function ReceiveChoicesDialog({ code, onClose, onAdd }: ReceiveChoicesDialogProps) {
  const [found, setFound] = useState<{ from: string; targets: ChoicesTarget[] } | "broken" | "version" | "error" | null>(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    void (async () => {
      const choices = await readChoices(code);
      if (typeof choices === "string") return setFound(choices);
      const names = [...new Set(choices.map((c) => c.raterName))];
      setFound({ from: names.join(" en "), targets: await findTargets(choices) });
    })().catch((error) => {
      console.error("Read choices error:", error);
      setFound("error");
    });
  }, [code]);

  if (!found) return null;

  const targets = typeof found === "object" ? found.targets : [];
  const fresh = targets.filter((t) => t.fresh.length > 0);
  const [first] = fresh;
  const already = targets.find((t) => t.fresh.length === 0 && t.missing === 0);
  const known = first ? first.judgements.length - first.fresh.length : 0;
  const underOwnName = first?.fresh.some((j) => j.raterId === raterIdFor(currentName(first.assignment.id)));

  const [title, text] =
    found === "broken" ? ["Deze link klopt niet", "Er is waarschijnlijk een stuk weggevallen. Kopieer de hele link uit het bericht en open hem opnieuw. Lukt dat niet, vraag je collega dan om het bestand."]
    : found === "version" ? ["Laad de pagina opnieuw", "Deze link komt uit een nieuwere versie van de app. Werkt hij na het laden nog niet, vraag je collega dan om het bestand."]
    : found === "error" ? ["De link kon niet worden gelezen", "Er is niets veranderd. Laad de pagina opnieuw of vraag je collega om het bestand."]
    : targets.length === 0 ? ["Deze teksten staan hier niet", `De oordelen van ${found.from} horen bij teksten die hier niet staan. Elke browser en elk webadres heeft eigen opdrachten.`]
    : !first && targets[0].missing > 0 ? ["Hier valt niets toe te voegen", `Wat bij "${targets[0].assignment.title}" past, staat er al. ${count(targets[0].missing)} van ${found.from} ${targets[0].missing === 1 ? "hoort" : "horen"} bij een tekst die hier niet meer staat.`]
    : !first ? ["Deze oordelen staan er al", `De oordelen van ${found.from} zijn al toegevoegd aan "${targets[0].assignment.title}". Er verandert niets.`]
    : [`Oordelen van ${found.from}`, fresh.length === 1
        ? `${count(first.fresh.length)} toevoegen aan "${first.assignment.title}"?`
        : `Deze teksten staan in meer opdrachten. Aan welke wil je de oordelen toevoegen?`];

  const add = async (target: ChoicesTarget) => {
    setAdding(true);
    await onAdd(target); // meldt zelf of het lukte
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !adding && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="leading-tight [overflow-wrap:anywhere]">{title}</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">{text}</DialogDescription>
        </DialogHeader>
        {typeof found === "object" && targets.length === 0 && (
          <ul className="list-disc space-y-1 pl-5">
            <li>Maakte je de opdracht in een andere browser of op een ander apparaat? Open de link daar.</li>
            <li>Maakte je de opdracht op een ander webadres van deze app? Vraag je collega om bij "Stuur terug" te kiezen voor "Maak bestand". Open dat bestand op het adres waar je de opdracht maakte.</li>
            <li>Heb je een back-up van de opdracht? Open die eerst en daarna de link.</li>
            <li>Heb je de opdracht opnieuw gemaakt? Dan zijn het voor de app andere teksten, ook met dezelfde titel en bestanden.</li>
            <li>Lukt het niet? Vraag je collega om het bestand. Dat opent dan meestal als een aparte opdracht.</li>
          </ul>
        )}
        {first && (
          <div className="space-y-2">
            {already && <p>Ze staan al in "{already.assignment.title}".</p>}
            {fresh.length === 1 && known > 0 && <p>Nog {count(known)} uit deze link {known === 1 ? "staat" : "staan"} er al.</p>}
            {fresh.length === 1 && first.missing > 0 && <p>{count(first.missing)} {first.missing === 1 ? "hoort" : "horen"} bij een tekst die hier niet meer staat. {first.missing === 1 ? "Dat blijft" : "Die blijven"} weg.</p>}
            {underOwnName
              ? <p className="font-medium">Let op: deze oordelen staan onder jouw naam. Van twee oordelen over hetzelfde paar telt dan alleen het nieuwste. Dat klopt alleen als je ze zelf gaf, bijvoorbeeld op een ander apparaat.</p>
              : <p className="text-muted-foreground">Je eigen oordelen blijven staan.</p>}
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button variant={first ? "outline" : "default"} disabled={adding} onClick={onClose}>{first ? "Niet nu" : "Sluiten"}</Button>
          {fresh.map((target) => (
            <Button key={target.assignment.id} disabled={adding} onClick={() => void add(target)} className="h-auto min-h-10 whitespace-normal [overflow-wrap:anywhere]">
              {fresh.length === 1 ? "Voeg toe" : `${target.assignment.title} (${count(target.fresh.length)})`}
            </Button>
          ))}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
