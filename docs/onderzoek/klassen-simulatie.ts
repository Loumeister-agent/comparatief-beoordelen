// Hoeveel keuzes tussen twee klassen zijn nodig voordat "de cijfers houden stand" iets betekent?
// Hoort bij klassen-vergelijken.md. Draaien (elk deel ongeveer een minuut): npx tsx docs/onderzoek/klassen-simulatie.ts <deel>, zie parts onderaan
import { calculateBradleyTerry } from "@/lib/bradley-terry";
import { type Choice, fitShift, MARGIN, nextBetween, type Placed, verdictOf } from "@/lib/class-link";
import type { Judgement, Text } from "@/lib/db";
import { generatePairs } from "@/lib/pairing";

const RUNS = Number(process.env.RUNS ?? 200);
let seed = Number(process.env.SEED ?? 1);
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
Math.random = random;
const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const sd = (v: number[]) => Math.sqrt(mean(v.map((x) => (x - mean(v)) ** 2)));
const wins = (a: number, b: number) => (random() < 1 / (1 + Math.exp(b - a)) ? 1 : 0);

/** De keuzes binnen een klas, met de paren die de app geeft; view is hoe deze docent de teksten ziet */
function judge(texts: Text[], view: Map<number, number>, perText: number): Judgement[] {
  const own: Judgement[] = [];
  const goal = Math.ceil((texts.length * perText) / 2);
  while (own.length < goal) {
    const fit = own.length ? calculateBradleyTerry(texts, own, 0.3) : [];
    const bt = fit.length ? { theta: new Map(fit.map((f) => [f.textId, f.theta])), se: new Map(fit.map((f) => [f.textId, f.standardError])) } : undefined;
    const pairs = generatePairs(texts, own, { perText, bt }).slice(0, goal - own.length);
    if (!pairs.length) break;
    for (const { textA, textB } of pairs) {
      own.push({ textAId: textA.id!, textBId: textB.id!, raterId: "x", winner: wins(view.get(textA.id!)!, view.get(textB.id!)!) ? "A" : "B" } as Judgement);
    }
  }
  return own;
}

/** Een vaste kleine set: van elk even groot stuk van de uitslag de middelste */
const anchorsOf = (placed: Placed[], count: number): Placed[] => {
  const sorted = [...placed].sort((a, b) => a.theta - b.theta);
  return count >= sorted.length ? sorted : Array.from({ length: count }, (_, i) => sorted[Math.floor(((i + 0.5) * sorted.length) / count)]);
};

interface Setup { n: number; perText: number; spread: number; taste: number; gap: number; anchors: number; steps: number[] }

function simulate({ n, perText, spread, taste, gap, anchors, steps }: Setup) {
  const out = steps.map(() => [] as { est: number; err: number; real: number; stretch: number; pairs: { clear: boolean; right: boolean; apart: number }[] }[]);
  for (let run = 0; run < RUNS; run++) {
    const truth = new Map<number, number>();
    const classes = [0, 1].map((c) => {
      const texts = Array.from({ length: n }, (_, i) => ({ id: c * 1000 + i + 1 })) as Text[];
      for (const t of texts) truth.set(t.id!, normal() * spread + (c ? gap * spread : 0));
      return texts;
    });
    // taste: hoe ver de blik van een docent per tekst afwijkt van wat docenten samen vinden; elke klas had een eigen docent
    const views = [0, 1].map(() => new Map([...truth].map(([id, t]) => [id, t + normal() * taste])));
    const judged = classes.map((texts, c) => judge(texts, views[c], perText));
    const fits = classes.map((texts, c) => calculateBradleyTerry(texts, judged[c], 0.1));
    const sigma = fits.map((f) => sd(f.map((r) => r.theta)));
    const within: Choice[] = judged.flat().map((j) => ({ a: j.textAId, b: j.textBId, won: j.winner === "A" ? 1 : 0 }));
    const [first, second] = fits.map((f) => anchorsOf(f, anchors));
    const ids = classes.map((texts) => texts.map((t) => t.id!));
    const trueOf = ids.map((list) => list.map((id) => truth.get(id)!));
    // Wat gelijk werk in de eerste klas echt hoger scoort dan in de tweede, in de cijfers die de app gaf (gemiddelde 7, spreiding 1,2)
    const perPoint = mean(fits.map((f, c) => {
      const t = f.map((r) => truth.get(r.textId)! - mean(trueOf[c]));
      return f.reduce((sum, r, i) => sum + r.theta * t[i], 0) / t.reduce((sum, v) => sum + v * v, 0);
    }));
    const real = (1.2 * perPoint * (mean(trueOf[1]) - mean(trueOf[0]))) / mean(sigma);
    const between: Choice[] = [];
    let link = { shift: 0, error: Infinity };
    steps.forEach((step, s) => {
      while (between.length < step) {
        const next = nextBetween(first, second, between);
        if (!next) break;
        between.push({ ...next, won: wins(views[0].get(next.a)!, views[0].get(next.b)!) }); // de eerste docent kiest
      }
      link = fitShift(ids[0], ids[1], within, between);
      const slope = 1.2 / mean(sigma);
      // Twee losse leerlingen: wie is beter, volgens uitslag plus koppeling?
      const pairs = Array.from({ length: 20 }, () => {
        const [a, b] = [fits[0][Math.floor(random() * n)], fits[1][Math.floor(random() * n)]];
        const apart = a.theta - b.theta - link.shift;
        const error = Math.sqrt(a.standardError ** 2 + b.standardError ** 2 + link.error ** 2);
        return { clear: Math.abs(apart) > 1.64 * error, right: apart > 0 === truth.get(a.textId)! > truth.get(b.textId)!, apart: Math.abs(apart) * slope };
      });
      out[s].push({ est: link.shift * slope, err: link.error * slope, real, stretch: perPoint, pairs });
    });
  }
  return out;
}

const pct = (part: number, whole: number) => (whole ? `${Math.round((100 * part) / whole)}%` : "-");
const verdict = (r: { est: number; err: number }) => verdictOf(r.est, MARGIN * r.err);
/** Zoals in de app: wie na 20 keuzes een antwoord heeft, stopt; anders tien erbij, tot 40 */
const stop = (all: ReturnType<typeof simulate>) =>
  all[0].map((_, run) => all.map((runs) => runs[run]).find((r) => verdict(r) !== "open") ?? all[all.length - 1][run]);

/** Meldt de app een verschil, hoe klein is het dan echt? Per ondergrens van de marge */
function smallest(name: string, runs: ReturnType<typeof stop>) {
  const said = runs.filter((r) => verdict(r) === "differs").map((r) => ({ low: Math.abs(r.est) - MARGIN * r.err, real: r.real * Math.sign(r.est) }));
  for (const from of [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.7]) {
    const to = from === 0.7 ? Infinity : from === 0.5 ? 0.7 : from + 0.1;
    const here = said.filter((r) => r.low >= from && r.low < to);
    const part = (max: number) => here.filter((r) => r.real < max).length;
    console.log(`${name} | ondergrens ${from} tot ${to === Infinity ? "meer" : to.toFixed(1)} | ${here.length} keer gemeld | echt andere kant ${part(0)} | echt onder 0,3: ${part(0.3)} (${pct(part(0.3), here.length)}) | echt onder 0,5: ${part(0.5)} (${pct(part(0.5), here.length)})`);
  }
}

function report(name: string, setup: Setup) {
  const all = simulate(setup);
  const stopped = stop(all);
  [...all, stopped].forEach((runs, s) => {
    const said = (v: string) => runs.filter((r) => verdict(r) === v);
    const pairs = runs.flatMap((r) => r.pairs);
    const clear = pairs.filter((p) => p.clear);
    const close = pairs.filter((p) => p.apart < 0.5);
    console.log([
      name, s < all.length ? `${setup.steps[s]} keuzes` : "stopt bij een antwoord",
      `echt ${mean(runs.map((r) => r.real)).toFixed(2)}`, `geschat ${mean(runs.map((r) => r.est)).toFixed(2)}`,
      `marge ±${(MARGIN * mean(runs.map((r) => r.err))).toFixed(2)}`, `gemiddeld ernaast ${mean(runs.map((r) => Math.abs(r.est - r.real))).toFixed(2)}`,
      `binnen marge ${pct(runs.filter((r) => Math.abs(r.est - r.real) <= MARGIN * r.err).length, runs.length)}`,
      `"verschil" ${pct(said("differs").length, runs.length)} (kant goed ${pct(said("differs").filter((r) => r.est > 0 === r.real > 0).length, said("differs").length)})`,
      `"houdt stand" ${pct(said("holds").length, runs.length)} (echt onder 1 punt ${pct(said("holds").filter((r) => Math.abs(r.real) < 1).length, said("holds").length)})`,
      `leerlingen: duidelijk ${pct(clear.length, pairs.length)}, daarvan goed ${pct(clear.filter((p) => p.right).length, clear.length)}, minder dan een half punt uit elkaar: duidelijk ${pct(close.filter((p) => p.clear).length, close.length)}`,
      `rek ${mean(runs.map((r) => r.stretch)).toFixed(2)}`,
    ].join(" | "));
  });
}

const base: Setup = { n: 25, perText: 10, spread: 1.5, taste: 0, gap: 0, anchors: Infinity, steps: [20, 30, 40] };
const parts: Record<string, () => void> = {
  ankers: () => { for (const anchors of [5, 8, 12, Infinity]) report(`${anchors === Infinity ? "alle" : anchors} teksten per klas`, { ...base, anchors, gap: 0.42, taste: 0.5 }); },
  gelijk: () => { for (const taste of [0, 0.7]) report(`klassen gelijk, smaak ${taste}`, { ...base, taste }); },
  half: () => { for (const taste of [0, 0.7]) report(`half punt uit elkaar, smaak ${taste}`, { ...base, taste, gap: 0.42 }); },
  heel: () => { for (const taste of [0, 0.7]) report(`heel punt uit elkaar, smaak ${taste}`, { ...base, taste, gap: 0.83 }); },
  anderhalf: () => { for (const taste of [0, 0.7]) report(`anderhalf punt uit elkaar, smaak ${taste}`, { ...base, taste, gap: 1.25 }); },
  klas: () => { for (const [n, perText, spread] of [[12, 10, 1.5], [28, 20, 1.5], [25, 10, 1], [25, 10, 2]]) report(`${n} teksten, ${perText} keer, spreiding ${spread}`, { ...base, n, perText, spread, gap: 0.42, taste: 0.5 }); },
  ondergrens: () => {
    const runs = [0, 0.42, 0.83, 1.25].map((gap) => [0, 0.7].flatMap((taste) => stop(simulate({ ...base, gap, taste }))));
    smallest("klassen gelijk", runs[0]);
    smallest("alle vier de afstanden", runs.flat());
  },
};
for (const part of process.argv[2] ? [process.argv[2]] : Object.keys(parts)) parts[part]();
