// src/lib/groups.ts
// Nog geen cijfers: drie, of bij meer vergelijkingen vijf even grote groepen, met de teksten die net zo goed in de groep ernaast kunnen horen.

export const GROUPS = ["Bovenste groep", "Middelste groep", "Onderste groep"];
export const FIVE_GROUPS = ["Bovenste groep", "Tweede groep", "Middelste groep", "Vierde groep", "Onderste groep"];

/** Zo dicht bij een grens (in standaardfouten) heet een tekst een twijfelgeval; in de simulatie ongeveer een op de drie, bij vijf groepen twee op de drie */
const DOUBT = 0.5;

export interface GroupPlace {
  names: string[]; // GROUPS of FIVE_GROUPS
  group: number; // plaats in names
  doubt: number[]; // groepen waar de tekst ook in kan horen
}

/** results staan van hoog naar laag; teksten met dezelfde rang blijven bij elkaar */
export function placeInGroups(results: { rank: number; theta: number; standardError: number }[], names = GROUPS): GroupPlace[] {
  const n = results.length;
  const groups = results.map((r) => {
    const tied = results.filter((o) => o.rank === r.rank).length;
    const middle = r.rank - 1 + (tied - 1) / 2;
    return n === 2 ? middle * 2 : Math.floor((middle * names.length) / n);
  });
  const present = [...new Set(groups)];
  const cuts = present.slice(1).map((below, i) => {
    const above = present[i];
    return { above, below, at: (results[groups.lastIndexOf(above)].theta + results[groups.indexOf(below)].theta) / 2 };
  });
  return results.map((r, i) => ({
    names,
    group: groups[i],
    doubt: cuts
      .filter((c) => (c.above === groups[i] || c.below === groups[i]) && Math.abs(r.theta - c.at) < DOUBT * r.standardError)
      .map((c) => (c.above === groups[i] ? c.below : c.above)),
  }));
}

/** Op groep en dan op naam: de volgorde binnen een groep is nog te onzeker om te tonen */
export const byGroup = <T extends { place?: GroupPlace; anonymizedName: string }>(rows: T[]): T[] =>
  [...rows].sort((a, b) => a.place!.group - b.place!.group || a.anonymizedName.localeCompare(b.anonymizedName, "nl", { numeric: true }));

/** "Bovenste of middelste groep", voor scherm en downloads; leeg zonder twijfel */
export const doubtText = ({ names, group, doubt }: GroupPlace) => {
  if (doubt.length === 0) return "";
  const all = [group, ...doubt].sort((a, b) => a - b);
  if (all.length === names.length) return "Alle drie de groepen";
  const words = all.map((g, i) => (i === 0 ? names[g] : names[g].toLowerCase()).replace(" groep", ""));
  return `${words.slice(0, -1).join(", ")} of ${words.at(-1)} groep`;
};
