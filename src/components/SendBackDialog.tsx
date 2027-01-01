import { useEffect, useRef, useState } from "react";
import { Copy, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { makeChoicesLink } from "@/lib/choices-link";
import { currentName, raterIdFor } from "@/lib/rater-id";
import { toSendBack } from "@/lib/received";

interface SendBackDialogProps {
  assignmentId: number | null; // null: dicht
  onClose: () => void;
  onFile: (assignmentId: number) => void;
}

/** "Stuur terug": een link met alleen de oordelen, of het bestand met alles erin */
export function SendBackDialog({ assignmentId, onClose, onFile }: SendBackDialogProps) {
  const { toast } = useToast();
  const input = useRef<HTMLInputElement>(null);
  // Vooraf klaar: Safari kopieert alleen meteen na de klik
  const [ready, setReady] = useState<{ id: number; link: string | null; names: string[]; comments: number; noKey?: boolean; others?: string; none?: boolean } | null>(null);

  useEffect(() => {
    if (assignmentId === null) return; // bij het sluiten blijft de inhoud staan tot het venster weg is
    setReady(null);
    let current = true;
    void (async () => {
      const { texts, judgements, left, name } = await toSendBack(assignmentId);
      const others = left.length
        ? `${left.map((t) => t.anonymizedName).join(", ")} ${left.length === 1 ? "gaat" : "gaan"} niet mee, en de oordelen erover ook niet. De app stuurt alleen teksten terug die zeker van ${name ?? "je collega"} kwamen.`
        : undefined;
      const own = raterIdFor(currentName(assignmentId));
      const comments = judgements.filter((j) => j.comment || j.commentA || j.commentB).length
        + texts.filter((t) => t.remarks?.some((r) => r.raterId === own && r.text.trim())).length;
      const none = judgements.length === 0 && !texts.some((t) => t.revision?.choices.length);
      const made = await makeChoicesLink(assignmentId);
      if (!current) return;
      if (made === "no-key") setReady({ id: assignmentId, link: null, names: [], comments, noKey: true, others, none });
      else setReady({ id: assignmentId, link: made?.link ?? null, names: made?.names ?? [], comments, others, none });
    })().catch((error) => {
      console.error("Choices link error:", error);
      if (current) setReady({ id: assignmentId, link: null, names: [], comments: 0 });
    });
    return () => { current = false; };
  }, [assignmentId]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(ready!.link!);
      toast({ title: "Link gekopieerd", description: "Plak hem in een bericht aan je collega, bijvoorbeeld in Teams of een mail.", duration: 15000 });
      onClose();
    } catch {
      input.current?.select();
      toast({ title: "Kopiëren lukte niet", description: "De link is geselecteerd. Kopieer hem zelf, of maak het bestand.", variant: "destructive" });
    }
  };

  const withComments = !!ready?.comments;
  const fileFirst = withComments || !ready?.link;
  const fileButton = (
    <Button variant={fileFirst ? "default" : "outline"} onClick={() => { onFile(ready!.id); onClose(); }}>
      <Download className="w-4 h-4" />
      Maak bestand
    </Button>
  );

  return (
    <Dialog open={assignmentId !== null && ready !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Stuur je oordelen terug</DialogTitle>
          <DialogDescription>
            {ready?.link
              ? "Plak de link in een bericht. Je collega klikt erop en voegt je oordelen toe."
              : ready?.none
                ? "Er zijn nog geen oordelen om terug te sturen."
              : ready?.noKey
                ? "Stuur je collega het bestand. Een link kan hier nog niet, want de opdracht is gedeeld met een oudere versie van de app. Deelt je collega de opdracht opnieuw en open je dat bestand, dan kan het meestal wel."
                : "Deze oordelen passen niet in een link. Stuur je collega het bestand."}
          </DialogDescription>
        </DialogHeader>
        {ready?.others && <p role="status">{ready.others}</p>}
        {ready?.link ? (
          <>
            {withComments && (
              <p className="font-medium" role="status">
                Je schreef ook opmerkingen. Die gaan alleen mee met het bestand.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {withComments && fileButton}
              <Button variant={withComments ? "outline" : "default"} onClick={copy}>
                <Copy className="w-4 h-4" />
                Kopieer link
              </Button>
              {!withComments && fileButton}
            </div>
            <div className="space-y-2">
              <Input ref={input} readOnly value={ready.link} aria-label="Link met je oordelen" onFocus={(e) => e.target.select()} className="text-sm" />
              <p className="text-sm text-muted-foreground">In de link staan alleen de keuzes en de naam van {ready.names.join(" en ")}. Geen leerlingteksten en geen namen van leerlingen.</p>
            </div>
            {!withComments && <p className="text-sm text-muted-foreground">Werkt de link niet? Stuur dan het bestand. Daar staan ook de teksten in.</p>}
          </>
        ) : !ready?.none && <div>{fileButton}</div>}
      </DialogContent>
    </Dialog>
  );
}
