import { useRef } from "react";
import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { messageFor } from "@/lib/shared-file";

export interface Shared {
  title: string;
  file: string;
  remarks: boolean; // er gaan losse opmerkingen mee
}

/** Na "Deel met collega": het bestand is gedownload, hier staat het bericht dat erbij hoort */
export function ShareDialog({ shared, onClose }: { shared: Shared | null; onClose: () => void }) {
  const { toast } = useToast();
  const field = useRef<HTMLTextAreaElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(field.current!.value);
      toast({ title: "Bericht gekopieerd", description: "Plak het in Teams of een mail en voeg het bestand uit je downloads toe.", duration: 15000 });
      onClose();
    } catch {
      field.current?.select();
      toast({ title: "Kopiëren lukte niet", description: "Het bericht is geselecteerd. Kopieer het zelf.", variant: "destructive" });
    }
  };

  return (
    <Dialog open={shared !== null} onOpenChange={(open) => !open && onClose()}>
      {shared && (
        <DialogContent
          className="max-h-[90svh] overflow-y-auto"
          // Niet in het tekstveld: dan schuift op een telefoon het toetsenbord over het bericht
          onOpenAutoFocus={(e) => { e.preventDefault(); button.current?.focus(); }}
        >
          <DialogHeader>
            <DialogTitle>Stuur het bestand naar je collega</DialogTitle>
            <DialogDescription className="[overflow-wrap:anywhere]">
              "{shared.file}" staat bij je downloads. Stuur dit bericht mee, dan weet je collega wat te doen.
            </DialogDescription>
          </DialogHeader>
          <Textarea ref={field} defaultValue={messageFor(shared.title)} aria-label="Bericht voor je collega" className="h-[25rem] text-base sm:h-52" />
          <Button ref={button} onClick={copy} className="sm:w-fit">
            <Copy className="w-4 h-4" />
            Kopieer bericht
          </Button>
          <p className="text-sm text-muted-foreground">
            In het bestand staan geen oordelen.{shared.remarks && " Je opmerkingen uit Leerlingfeedback staan er wel in."}
          </p>
        </DialogContent>
      )}
    </Dialog>
  );
}
