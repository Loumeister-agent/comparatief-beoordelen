// Een voorbeeld bewaren: een tekst uit een opdracht, of (zonder text) een eigen tekst die je plakt.
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { TextBody } from "@/components/compare/TextCard";
import { useToast } from "@/hooks/use-toast";
import { coverOnBoard, forBoard, type BoardNames, type BoardText } from "@/lib/board";
import { addExample, WHY_MAX } from "@/lib/examples";
import { knownNames } from "@/lib/known-names";
import { isStorageFull, STORAGE_FULL_TOAST } from "@/lib/photos";

interface ExampleDialogProps {
  text?: BoardText;
  names?: BoardNames; // af te dekken
  invented?: boolean; // geen leerlingwerk, dus geen toestemming nodig
  onClose: () => void;
  onSaved: () => void;
}

export function ExampleDialog({ text, names, invented, onClose, onSaved }: ExampleDialogProps) {
  const { toast } = useToast();
  const [own, setOwn] = useState("");
  const [why, setWhy] = useState("");
  const [more, setMore] = useState("");
  const [student, setStudent] = useState(!!text && !invented); // werk van een leerling
  const [consent, setConsent] = useState(false);
  const [saving, setSaving] = useState(false);

  const allNames = useMemo<BoardNames>(() => {
    const typed = knownNames([{ content: "", originalFilename: "", anonymizedName: more }]);
    return { all: new Set([...names?.all ?? [], ...typed]), words: new Set([...names?.words ?? []].filter((w) => !typed.has(w))) };
  }, [names, more]);
  const covered = useMemo(() => forBoard(text ?? { content: own.trim() }, allNames), [text, own, allNames]);
  const ready = !!why.trim() && (!!text || !!own.trim()) && (!student || consent);

  const save = async () => {
    setSaving(true);
    try {
      await addExample({ ...covered, why: coverOnBoard(why, allNames), ...(student && { consent: true }) });
      toast({ title: "Bewaard in je voorbeeldmap" });
      onSaved();
    } catch (error) {
      console.error("Save example error:", error);
      toast(isStorageFull(error) ? STORAGE_FULL_TOAST : { title: "Bewaren mislukt", variant: "destructive" });
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{text ? "Bewaar als voorbeeld" : "Eigen tekst toevoegen"}</DialogTitle>
          <DialogDescription>
            {text ? "Je bewaart een kopie in deze browser. Die blijft staan als je de opdracht verwijdert." : "Een tekst die je zelf schreef, of werk van een leerling. Je bewaart hem in deze browser."}
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (ready && !saving) void save(); }}>
          <div className="space-y-1.5">
            <Label htmlFor="waarom">Waarom is deze tekst leerzaam?</Label>
            <Input id="waarom" value={why} onChange={(e) => setWhy(e.target.value)} maxLength={WHY_MAX} placeholder="Bijvoorbeeld: weerlegt het tegenargument echt" />
          </div>
          {text ? (
            <div className="max-h-56 overflow-y-auto rounded-lg border p-4 more-below" tabIndex={0} role="region" aria-label="De tekst zoals je hem bewaart">
              <TextBody text={covered} />
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="eigen-tekst">Tekst</Label>
              <Textarea id="eigen-tekst" rows={8} value={own} onChange={(e) => setOwn(e.target.value)} className="font-read text-base" />
              {covered.content !== own.trim() && <p className="text-sm font-semibold" role="status">Er lijkt een leerling in te staan. In het voorbeeld komt daar [naam] of [mailadres].</p>}
              <Label className="flex min-h-11 items-center gap-3 font-normal">
                <Checkbox checked={student} onCheckedChange={(on) => setStudent(on === true)} />
                Een leerling schreef deze tekst
              </Label>
            </div>
          )}
          {student && (
            <>
              {(!!text?.pages?.length || /<img/i.test(text?.contentHtml ?? "")) && (
                <p className="text-sm">Staat er nog een naam op een foto of plaatje? Die kun je hier niet afdekken. Bewaar de tekst dan niet.</p>
              )}
              {!text?.pages?.length && (
                <div className="space-y-1.5">
                  <Label htmlFor="meer-namen">Staat er nog een naam in? Typ hem hier, dan dekt de app hem af</Label>
                  <Input id="meer-namen" value={more} onChange={(e) => setMore(e.target.value)} placeholder="Mag leeg blijven" autoComplete="off" />
                </div>
              )}
              <Label className="flex min-h-11 items-start gap-3 font-normal leading-snug">
                <Checkbox checked={consent} onCheckedChange={(on) => setConsent(on === true)} />
                De leerling vindt het goed dat ik deze tekst bewaar en in de klas laat zien
              </Label>
            </>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>Annuleren</Button>
            <Button type="submit" disabled={!ready || saving}>Bewaar</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
