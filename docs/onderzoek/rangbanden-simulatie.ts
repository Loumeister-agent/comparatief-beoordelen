// Hoe vaak klopt "top 10, 25, 50, 75 of 90%" als je een klas naspeelt met de rekenkern van de app?
// Hoort bij rang-in-leerlingfeedback.md en vergelijken-en-leren.md. Draaien (ongeveer een minuut): npx tsx docs/onderzoek/rangbanden-simulatie.ts
import { calculateBradleyTerry } from "@/lib/bradley-terry";
import type { Judgement, Text } from "@/lib/db";
import { generatePairs } from "@/lib/pairing";

const RUNS = 200;
const CUTS = [0.1, 0.25, 0.5, 0.75, 0.9, 1];

let seed = 1; // vaste reeks, dus elke keer dezelfde uitkomst
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
Math.random = random; // pairing.ts loot bij gelijke paren
const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
const placesOf = (values: number[]) => values.map((v) => 1 + values.filter((w) => w > v).length);
const standardize = (values: number[]) => {
  const mean = values.reduce((a, b) => a + b) / values.length;
  const sd = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length);
  return values.map((v) => (v - mean) / sd);
};

/** Elke beoordelaar krijgt de paren die de app kiest; de kans op een keuze volgt uit het ware verschil */
function judge(texts: Text[], truth: number[], perText: number): Judgement[] {
  const raters = Math.ceil(perText / (texts.length - 1));
  const goal = Math.ceil(Math.ceil((texts.length * perText) / 2) / raters);
  return Array.from({ length: raters }, (_, rater) => {
    const own: Judgement[] = [];
    while (own.length < goal) {
      const fit = own.length ? calculateBradleyTerry(texts, own, 0.3) : [];
      const bt = fit.length
        ? { theta: new Map(fit.map((f) => [f.textId, f.theta])), se: new Map(fit.map((f) => [f.textId, f.standardError])) }
        : undefined;
      const pairs = generatePairs(texts, own, { perText, bt }).slice(0, goal - own.length);
      if (!pairs.length) break;
      for (const { textA, textB } of pairs) {
        const chanceA = 1 / (1 + Math.exp(truth[textB.id! - 1] - truth[textA.id! - 1]));
        own.push({ textAId: textA.id!, textBId: textB.id!, raterId: String(rater), winner: random() < chanceA ? "A" : "B" } as Judgement);
      }
    }
    return own;
  }).flat();
}

for (const spread of [1, 1.5, 2]) for (const n of [12, 25, 30]) for (const perText of [10, 20]) {
  const bandOf = (place: number) => CUTS.findIndex((cut) => place <= cut * n + 1e-9);
  const count = { band: 0, farOff: 0, half: 0, top: 0, topRight: 0, gradeOff: 0 };
  const placesOff: number[] = [];
  const higher = [1, 3, 5, 8].map((steps) => ({ steps, pairs: 0, right: 0 })); // is een tekst die hoger staat ook echt beter?
  for (let run = 0; run < RUNS; run++) {
    const texts = Array.from({ length: n }, (_, i) => ({ id: i + 1 })) as Text[];
    const truth = texts.map(() => normal() * spread);
    const fit = calculateBradleyTerry(texts, judge(texts, truth, perText), 0.1);
    const found = texts.map((t) => fit.find((f) => f.textId === t.id)!.theta);
    const [real, shown, zReal, zShown] = [placesOf(truth), placesOf(found), standardize(truth), standardize(found)];
    real.forEach((place, i) => {
      const off = Math.abs(bandOf(place) - bandOf(shown[i]));
      if (off === 0) count.band++;
      if (off > 1) count.farOff++;
      if (place <= n / 2 === shown[i] <= n / 2) count.half++;
      if (bandOf(shown[i]) === 0) {
        count.top++;
        if (bandOf(place) === 0) count.topRight++;
      }
      if (Math.abs(zReal[i] - zShown[i]) * 1.2 > 1) count.gradeOff++; // 1,2 is de standaardspreiding van de cijfers
      placesOff.push(Math.abs(place - shown[i]));
    });
    const order = texts.map((_, i) => i).sort((a, b) => found[b] - found[a]);
    for (const h of higher) for (let i = h.steps; i < n; i++) {
      h.pairs++;
      if (truth[order[i - h.steps]] > truth[order[i]]) h.right++;
    }
  }
  placesOff.sort((a, b) => a - b);
  const pct = (part: number, whole = n * RUNS) => `${Math.round((100 * part) / whole)}%`;
  console.log([
    `spreiding ${spread}, ${n} teksten, ${perText} keer`,
    `juiste band ${pct(count.band)}`,
    `twee of meer banden ernaast ${pct(count.farOff)}`,
    `"top 10%" terecht ${pct(count.topRight, count.top)}`,
    `juiste helft ${pct(count.half)}`,
    `cijfer meer dan een punt ernaast ${pct(count.gradeOff)}`,
    `plaatsen ernaast: mediaan ${placesOff[placesOff.length >> 1]}, een op de tien minstens ${placesOff[Math.floor(placesOff.length * 0.9)]}`,
    `hoger is echt beter: ${higher.map((h) => `${h.steps} plaatsen ${pct(h.right, h.pairs)}`).join(", ")}`,
  ].join(" | "));
}
