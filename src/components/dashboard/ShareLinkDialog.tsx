import { useEffect, useRef, useState } from "react";
import { Copy, Download, Link, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { RelayError } from "@/lib/relay";
import { hasLink, revokeLinks, shareLink } from "@/lib/share-link";

const dayOf = (time: number) => new Date(time).toLocaleDateString("nl-NL", { day: "numeric", month: "long" });

const messageFor = (title: string, link: string, expires: number) => `Wil je meebeoordelen? Het gaat om "${title}". Je ziet steeds twee teksten en kiest de betere. Je hebt geen account nodig.

Open deze link en begin:
${link}

Je oordelen komen vanzelf bij mij terug. De link werkt tot ${dayOf(expires)}. Stuur hem niet door: wie de link heeft, kan de teksten lezen.`;

const PROBLEM = {
  413: "Deze opdracht is te groot voor een link, meestal door veel foto's.",
  507: "Een link maken lukt nu niet, want de tijdelijke opslag is vol.",
} as Record<number, string>;

interface ShareLinkDialogProps {
  assignment: { id: number; title: string; remarks: boolean } | null; // null: dicht
  onClose: () => void;
  onShared: (assignmentId: number) => Promise<void>;
  onFile: (assignmentId: number) => void;
}

/** "Deel met collega": er gaat pas iets weg na "Maak link" */
export function ShareLinkDialog({ assignment, onClose, onShared, onFile }: ShareLinkDialogProps) {
  return (
    <Dialog open={assignment !== null} onOpenChange={(open) => !open && onClose()}>
      {assignment && <Content key={assignment.id} assignment={assignment} onClose={onClose} onShared={onShared} onFile={onFile} />}
    </Dialog>
  );
}

function Content({ assignment: { id, title, remarks }, onClose, onShared, onFile }: ShareLinkDialogProps & { assignment: NonNullable<ShareLinkDialogProps["assignment"]> }) {
  const { toast } = useToast();
  const [shared, setShared] = useState<{ link: string; expires: number } | null>(null);
  const [progress, setProgress] = useState<number | null>(null); // null: niet bezig
  const [problem, setProblem] = useState("");
  const [linked, setLinked] = useState(() => hasLink(id));
  const field = useRef<HTMLTextAreaElement>(null);
  const main = useRef<HTMLButtonElement>(null);
  // Het deelmenu helpt op een telefoon of tablet; op een computer is kopiëren handiger
  const canSend = !!navigator.share && window.matchMedia("(pointer: coarse)").matches;
  useEffect(() => { if (shared) main.current?.focus(); }, [shared]);

  const make = async () => {
    setProblem("");
    setProgress(0);
    try {
      const made = await shareLink(id, setProgress);
      await onShared(id);
      setShared(made);
      setLinked(true);
    } catch (error) {
      console.error("Share link error:", error);
      setProblem((error instanceof RelayError && PROBLEM[error.status]) || "Een link maken lukt nu niet. Controleer je internet en probeer het opnieuw.");
    }
    setProgress(null);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(field.current!.value);
      toast({ title: "Bericht gekopieerd", description: "Plak het in Teams of een mail aan je collega.", duration: 15000 });
      onClose();
    } catch {
      field.current?.select();
      toast({ title: "Kopiëren lukte niet", description: "Het bericht is geselecteerd. Kopieer het zelf.", variant: "destructive" });
    }
  };
  const send = () => navigator.share({ text: field.current!.value }).then(onClose, (error) => { if (error?.name !== "AbortError") void copy(); });

  const revoke = async () => {
    if (!confirm("Wil je de link intrekken? Wie hem nog niet opende, kan de teksten dan niet meer zien. Oordelen die nog niet binnen zijn, komen niet meer vanzelf.")) return;
    const done = await revokeLinks(id);
    toast(done ? { title: "Link ingetrokken", description: "Een collega die de opdracht al opende, houdt die in de eigen browser." }
      : { title: "Intrekken is nog niet gelukt", description: "De app probeert het opnieuw als je het startscherm opent. Tot dan werkt de link misschien nog.", variant: "destructive", duration: 15000 });
    onClose();
  };

  return (
    <DialogContent className="max-h-[90svh] overflow-y-auto" onOpenAutoFocus={(e) => { e.preventDefault(); main.current?.focus(); }}
      onInteractOutside={(e) => { if (progress !== null) e.preventDefault(); }}>
      <DialogHeader>
        <DialogTitle>{shared ? "Stuur de link naar je collega" : "Deel met collega"}</DialogTitle>
        <DialogDescription>
          {shared ? "Je collega opent de link en kan meteen beginnen." : "Je collega krijgt een link en kan meteen beginnen. De oordelen komen vanzelf bij jou terug, in deze browser."}
        </DialogDescription>
      </DialogHeader>
      {shared ? (
        <>
          <Textarea ref={field} defaultValue={messageFor(title, shared.link, shared.expires)} aria-label="Bericht voor je collega" className="h-80 text-base sm:h-64" />
          <div className="flex flex-wrap gap-2">
            {canSend && <Button ref={main} onClick={send} className="max-sm:w-full"><Share2 className="w-4 h-4" />Verstuur bericht</Button>}
            <Button ref={canSend ? undefined : main} variant={canSend ? "outline" : "default"} onClick={copy} className="max-sm:w-full"><Copy className="w-4 h-4" />Kopieer bericht</Button>
          </div>
        </>
      ) : (
        <>
          <p>De teksten gaan versleuteld naar een tijdelijke opslag op internet, zonder bestandsnamen en zonder jouw oordelen. Alleen wie de link heeft, kan ze lezen. Na 30 dagen werkt de link niet meer.{remarks && " Je opmerkingen uit Leerlingfeedback gaan mee."}</p>
          {problem && <p role="alert" className="font-medium">{problem} Delen met een bestand kan wel.</p>}
          {progress !== null && <Progress value={progress * 100} aria-label="Link maken" />}
          <div className="flex flex-wrap gap-2">
            <Button ref={main} onClick={make} disabled={progress !== null} className="max-sm:w-full"><Link className="w-4 h-4" />{progress !== null ? "Bezig…" : linked ? "Toon link" : "Maak link"}</Button>
            <Button variant="outline" disabled={progress !== null} onClick={() => { onClose(); onFile(id); }} className="max-sm:w-full"><Download className="w-4 h-4" />Liever een bestand</Button>
          </div>
        </>
      )}
      {linked && progress === null && <Button variant="ghost" size="sm" className="w-fit" onClick={revoke}>Trek de link in</Button>}
    </DialogContent>
  );
}
