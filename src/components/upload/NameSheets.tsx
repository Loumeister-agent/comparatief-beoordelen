import { useId, type KeyboardEvent } from "react";
import { PageImage } from "@/components/compare/PhotoPages";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FILE_EXTENSIONS } from "@/lib/utils";

interface NameSheetsProps {
  texts: { file: File; page: Blob; label: string; fileName: string }[];
  names: Map<File, string>;
  onName: (file: File, name: string) => void;
}

/** Foto's heten vaak IMG_2031. Toont de bovenkant van elk blad nog zonder strook, zodat de docent de naam kan overtypen */
export function NameSheets({ texts, names, onName }: NameSheetsProps) {
  const id = useId();
  const plain = (name: string) => name.replace(FILE_EXTENSIONS, "");
  // Enter zou de opdracht starten; hier gaat hij naar het volgende veld
  const next = (e: KeyboardEvent, i: number) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    document.getElementById(`${id}-${i + 1}`)?.focus();
  };

  return (
    <section aria-labelledby={`${id}-title`} className="space-y-4 border-t pt-6">
      <div className="max-w-prose space-y-2">
        <h2 id={`${id}-title`} className="text-2xl font-extrabold leading-tight">Van wie is welke tekst?</h2>
        <p>
          Bij de uitslag staat nu alleen de bestandsnaam, zoals {plain(texts[0].fileName)}. Typ hier de naam, dan staat die erbij.
          Tijdens het vergelijken zie je de naam niet.
        </p>
        <p className="text-sm text-muted-foreground">Overslaan mag. Later kan het ook, bij de opdracht onder "Meer" en dan "Leerlingbeheer".</p>
      </div>
      <ul className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
        {texts.map(({ file, page, label, fileName }, i) => (
          <li key={i} className="space-y-2">
            <Label htmlFor={`${id}-${i}`}>{label}</Label>
            <div className="h-28 overflow-hidden rounded-md border"><PageImage page={page} alt={`Bovenkant van ${label}`} side={1000} className="w-full" /></div>
            <Input
              id={`${id}-${i}`}
              value={names.get(file) ?? ""}
              onChange={(e) => onName(file, e.target.value)}
              onKeyDown={(e) => next(e, i)}
              placeholder={plain(fileName)}
              autoComplete="off"
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
