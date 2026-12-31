// src/lib/groups.ts
// Eerste ronde: drie even grote groepen, met de teksten die net zo goed in de groep ernaast kunnen horen.

export const GROUPS = ["Bovenste groep", "Middelste groep", "Onderste groep"] as const;

/** Zo dicht bij een grens (in standaardfouten) heet een tekst een twijfelgeval; in de simulatie ongeveer een op de drie */
const DOUBT = 0.5;

export interface GroupPlace {
  group: number; // plaats in GROUPS
  doubt: number[]; // groepen waar de tekst ook in kan horen
}

/** results staan van hoog naar laag; teksten met dezelfde rang blijven bij elkaar */
export function placeInGroups(results: { rank: number; theta: number; standardError: number }[]): GroupPlace[] {
  const n = results.length;
  const groups = results.map((r) => {
    const tied = results.filter((o) => o.rank === r.rank).length;
    const middle = r.rank - 1 + (tied - 1) / 2;
    return n === 2 ? middle * 2 : Math.floor((middle * 3) / n);
  });
  const present = [...new Set(groups)];
  const cuts = present.slice(1).map((below, i) => {
    const above = present[i];
    return { above, below, at: (results[groups.lastIndexOf(above)].theta + results[groups.indexOf(below)].theta) / 2 };
  });
  return results.map((r, i) => ({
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
export const doubtText = ({ group, doubt }: GroupPlace) =>
  doubt.length === 0 ? "" : doubt.length > 1 ? "Alle drie de groepen" : [group, ...doubt].sort((a, b) => a - b)
    .map((g, i) => (i === 0 ? GROUPS[g] : GROUPS[g].toLowerCase()).replace(" groep", "")).join(" of ") + " groep";
