import { useEffect, useRef, useState } from "react";
import { Copy, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { makeChoicesLink } from "@/lib/choices-link";
import { db } from "@/lib/db";
import { getReceived } from "@/lib/received";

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
  const [ready, setReady] = useState<{ id: number; link: string | null; names: string[]; comments: number; noKey?: boolean; others?: string } | null>(null);

  useEffect(() => {
    if (assignmentId === null) return; // bij het sluiten blijft de inhoud staan tot het venster weg is
    setReady(null);
    let current = true;
    void (async () => {
      const received = await getReceived(assignmentId);
      const extra = received ? (await db.texts.where("assignmentId").equals(assignmentId).toArray()).filter((t) => !received.texts.includes(t.id!)) : [];
      const others = extra.length ? `${extra.map((t) => t.anonymizedName).join(", ")} ${extra.length === 1 ? "kwam" : "kwamen"} niet van ${received!.name ?? "de collega die de opdracht deelde"}. ${extra.length === 1 ? "Die tekst en de oordelen erover gaan" : "Die teksten en de oordelen erover gaan"} niet mee.` : undefined;
      const comments = await db.judgements.where("assignmentId").equals(assignmentId).filter((j) => !!(j.comment || j.commentA || j.commentB)).count();
      const made = await makeChoicesLink(assignmentId);
      if (!current) return;
      if (made === "no-key") setReady({ id: assignmentId, link: null, names: [], comments, noKey: true, others });
      else setReady({ id: assignmentId, link: made?.link ?? null, names: made?.names ?? [], comments, others });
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
                Je schreef bij {ready.comments} {ready.comments === 1 ? "oordeel" : "oordelen"} een opmerking. Opmerkingen gaan alleen mee met het bestand.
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
        ) : <div>{fileButton}</div>}
      </DialogContent>
    </Dialog>
  );
}
