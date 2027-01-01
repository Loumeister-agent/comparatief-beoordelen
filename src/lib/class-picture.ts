// Klasbeeld: alle opmerkingen per groep, zonder namen, zodat de docent er een lespunt uit kiest.
import { isCompared, type ExportData } from "./export";
import { GROUPS, placeInGroups } from "./groups";
import { coverNames } from "./known-names";

export interface ClassRemark {
  text: string;
  count: number; // bij zoveel teksten
}

/** Per groep de opmerkingen. results staan van hoog naar laag, of op groep met place gevuld. */
export function classPicture(results: ExportData[], feedback: Map<number, { text: string }[]>, names: Set<string>): ClassRemark[][] {
  const compared = results.filter(isCompared);
  const computed = compared.some((r) => r.place) ? [] : placeInGroups(compared);
  const groups = GROUPS.map(() => new Map<string, ClassRemark>());
  compared.forEach((r, i) => {
    const group = groups[(r.place ?? computed[i]).group];
    const own = new Set<string>(); // twee keer hetzelfde bij één tekst telt één keer
    for (const { text } of feedback.get(r.textId!) ?? []) {
      // De app noemt teksten "Tekst 3": ook dat wijst naar een leerling
      const shown = coverNames(text, names, true).replace(/\btekst \d+\b/gi, "[tekst]");
      const key = shown.toLowerCase().replace(/[\s.!]+$/, "");
      if (own.has(key)) continue;
      own.add(key);
      const same = group.get(key);
      if (same) same.count++;
      else group.set(key, { text: shown, count: 1 });
    }
  });
  return groups.map((group) => [...group.values()].sort((a, b) => b.count - a.count || a.text.localeCompare(b.text, "nl")));
}
