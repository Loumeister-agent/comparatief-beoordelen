// Klasbeeld: alle opmerkingen per groep, zonder namen, zodat de docent er een lespunt uit kiest.
import { hasResult, type ExportData } from "./export";
import { GROUPS, placeInGroups } from "./groups";
import { coverStudents, knownNames } from "./known-names";

export interface ClassRemark {
  text: string;
  count: number; // bij zoveel teksten
}

/** Dezelfde opmerking, ook met een andere hoofdletter of een punt erachter */
export const remarkKey = (text: string) => text.toLowerCase().replace(/[\s.!]+$/, "");

/** Opmerkingen waarin een andere leerling lijkt te staan: die komen zo op het blad van de leerling */
/** Een opmerking bij een tekst, om haar van het leerlingblad te houden */
export const sheetKey = (textId: number, text: string) => `${textId} ${text}`;

export const classmateRemarks = (results: ExportData[], feedback: Map<number, { text: string }[]>, names: Set<string>) =>
  results.flatMap((r) => {
    const own = knownNames([{ content: "", originalFilename: r.originalFilename ?? "", anonymizedName: r.anonymizedName }]);
    const others = new Set([...names].filter((name) => !own.has(name)));
    return [...new Set((feedback.get(r.textId!) ?? []).map((c) => c.text))]
      .filter((text) => coverStudents(text, others, r.anonymizedName) !== text)
      .map((text) => ({ student: r, text }));
  });

/** Altijd drie groepen, ook als de uitslag er vijf heeft: voor een lespunt is fijner niet nodig */
export function classPicture(results: ExportData[], feedback: Map<number, { text: string }[]>, names: Set<string>): ClassRemark[][] {
  const compared = results.filter(hasResult).sort((a, b) => a.rank - b.rank);
  const places = placeInGroups(compared);
  const groups = GROUPS.map(() => new Map<string, ClassRemark>());
  compared.forEach((r, i) => {
    const group = groups[places[i].group];
    const own = new Set<string>(); // twee keer hetzelfde bij één tekst telt één keer
    for (const { text } of feedback.get(r.textId!) ?? []) {
      const shown = coverStudents(text, names);
      const key = remarkKey(shown);
      if (own.has(key)) continue;
      own.add(key);
      const same = group.get(key);
      if (same) same.count++;
      else group.set(key, { text: shown, count: 1 });
    }
  });
  return groups.map((group) => [...group.values()].sort((a, b) => b.count - a.count || a.text.localeCompare(b.text, "nl")));
}
