// Bekende namen in een getypte tekst afdekken, alleen op het scherm. De opgeslagen tekst verandert niet.
import { ADDED_BY_HAND } from './constants';
import type { Text } from './db';
import { fileNameOf, isTypedName } from './utils';

// Woorden die in bestandsnamen staan maar geen naam zijn
const NO_NAME = new Set(`tekst text leerling betoog essay opdracht verslag verhaal brief recensie beschouwing column samenvatting
  boekverslag schrijfopdracht toets nederlands klas groep versie definitief def concept kopie copy nieuw document doc docx word
  foto scan blad img image pdf handmatig toegevoegd inleveren ingeleverd final herschreven herschrijving verbeterd verbeterde geen naam onbekend
  havo vwo vmbo mavo gymnasium atheneum brugklas toetsweek proefwerk schoolexamen examen nr pg blz
  van de der den het een ten ter te el al la le du von da di dos bin ibn en of in op over voor met aan bij uit mijn`.split(/\s+/));

// Achternamen die ook gewone woorden zijn in een opmerking. Met een kleine letter of vooraan de zin is het het woord.
export const ORDINARY = new Set(`baan beeld berg best boer bol bos brand breed bron bruin deel dekker dik dun echt eind fijn goed groen groot half hand
  held hoek hoofd hoog jong kant kern klein kop kort kroon lang licht man meer mens mooi nieuw oud post punt recht rood rust
  scherp schoon slot snel stam stark steen sterk stil stof vlot vol vrij waard wit zin zwaar zwak zwart`.split(/\s+/));

const CAMERA = new Set(`dsc dscn dcim pxl mvimg photo picture fotos whatsapp screenshot schermafbeelding schermopname camscanner scanner scannable
  adobe lens office unknown untitled naamloos blad pagina page deel klassenset`.split(/\s+/));
const MONTHS = new Set(`jan feb mrt maart apr april mei may jun juni jul juli aug augustus sep sept okt oct nov dec december januari februari september oktober november`.split(/\s+/));

// "4H", "4 havo" en "V5b" zeggen niets over de naam ernaast, een ander getal wel: "Scan 12 dec"
const CLASS = /(?<![\p{L}\p{N}])(?:(?:[1-6][ _-]?)?(?:havo|vwo|vmbo|mavo|gymnasium|atheneum)(?:[ _-]?[1-6])?|[1-6] ?[a-z]|[1-6][a-z]{1,2}\d?|[hvmbkgta][1-6][a-z]?)(?![\p{L}\p{N}])/giu;

/** Staat er een naam in deze bestandsnaam? IMG_2031 en "Scan 12 dec" niet: dan weet de docent na het afdekken niet meer van wie de tekst is */
export const hasName = (fileName: string) => {
  const words = fileName.replace(/\.(docx?|txt|jpe?g|png|pdf)(?=, |$)/gi, '').normalize('NFC').replace(CLASS, ' ').split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
  const noName = (w: string) => NO_NAME.has(fold(w)) || CAMERA.has(fold(w));
  // Bo, Li en April zijn namen, maar niet in "Nr 3", "Scan 12 dec" of "Toets mei"
  const plain = !words.some(w => /\d/.test(w) || noName(w));
  return words.some(w => !noName(w) && (/^\p{L}{3,}$/u.test(w) && !MONTHS.has(fold(w)) || plain && (MONTHS.has(fold(w)) || /^\p{Lu}\p{Ll}$/u.test(w) || words.length === 1 && /^\p{L}{2}$/u.test(w))));
};

const PHOTO = new Set([...CAMERA, 'img', 'image', 'foto', 'scan']);

/** IMG_2031 of "Scan blad 5", ook zonder extensie: zo heet een foto, geen leerling. "Leerling 12" kan een eigen code van de docent zijn. */
export const isPhotoName = (fileName: string) => {
  const words = (fileName.replace(/\.(docx?|txt|jpe?g|png|pdf)(?=, |$)/gi, '').match(/[\p{L}\p{M}]+/gu) ?? []).map(fold);
  return /^(img_e\d+|\d{8}_\d{6})$/i.test(fileName.replace(/\.\w+$/, '')) || /\d/.test(fileName) && words.some(w => PHOTO.has(w)) && words.every(w => PHOTO.has(w) || MONTHS.has(w) || w === 'at' || w === 'wa');
};

/** Getypt is altijd een naam, hoe kort ook: Bo, Li, Jan B. Alleen wie IMG_2031 terugzet, typt geen naam. */
export const isStudentName = (fileName?: string) => !!fileName && (isTypedName(fileName) ? !isPhotoName(fileName) : hasName(fileName));

/** Na het vergelijken staat de leerling voorop en "Tekst 4" erachter. Zonder naam, zoals bij IMG_2031 of een tekst van een collega, blijft "Tekst 4" voorop. */
export function studentLines(text: { originalFilename?: string; anonymizedName: string }): [main: string, extra: string] {
  const file = fileNameOf(text);
  return file && text.originalFilename !== ADDED_BY_HAND && isStudentName(text.originalFilename) ? [file, text.anonymizedName] : [text.anonymizedName, file];
}

/** Op één regel: "Noor (Tekst 4)" */
export const studentLabel = (text: Parameters<typeof studentLines>[0]) => {
  const [main, extra] = studentLines(text);
  return extra ? `${main} (${extra})` : main;
};

/** Op de naam die voorop staat, met Tekst 2 voor Tekst 10. Bij dezelfde naam op tekstnummer, anders verraadt de volgorde de rang. */
export const compareStudents = (a: Parameters<typeof studentLines>[0], b: typeof a) =>
  studentLines(a)[0].localeCompare(studentLines(b)[0], 'nl', { numeric: true }) || a.anonymizedName.localeCompare(b.anonymizedName, 'nl', { numeric: true });

export const byStudent = <T extends Parameters<typeof studentLines>[0]>(rows: T[]): T[] => [...rows].sort(compareStudents);

/** De bekende naam in een woord, ook als Kims, Noortje of Kimmie */
const nameIn = (w: string, names: Set<string>) => names.has(w) ? w : [
  w.replace(/s$/, ''),
  ...[w.replace(/jes?$/, ''), w.replace(/[tp]jes?$/, ''), w.replace(/(.)\1ies?$/, '$1')].filter(n => n.length > 2),
].find(n => names.has(n));

const fold = (word: string) => word.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

type Named = Pick<Text, 'originalFilename' | 'anonymizedName' | 'earlierNames'>;

/** Alle bestandsnamen en getypte namen die een tekst ooit had: zo blijft een vervangen naam bekend en de titel te herkennen */
const allNames = (t: Named) => [t.originalFilename ?? '', ...t.earlierNames ?? []];

/** Een andere naam, met de vorige erbij. Ook uit een bestand, dus streng gelezen. De naam van een foto zegt niets en hoeft niet mee. */
export function withEarlier(originalFilename: string, ...earlier: unknown[]): Pick<Text, 'originalFilename' | 'earlierNames'> {
  const names = earlier.flat().filter((n): n is string => typeof n === 'string' && !!n && n !== originalFilename && !isPhotoName(n));
  return { originalFilename, earlierNames: names.length > 0 ? [...new Set(names)] : undefined };
}

/** In hoeveel bestandsnamen of namen elk woord staat */
function countWords(texts: Named[]): Map<string, number> {
  const count = new Map<string, number>();
  for (const t of texts) {
    const source = `${allNames(t).join(' ')} ${t.anonymizedName}`.replace(/\.(docx?|txt|jpe?g|png|pdf)\b/gi, ' ');
    // Ook SamVoorbeeld, zonder spatie
    // en Annemarie naast Anne-Marie
    const joined = (source.match(/[\p{L}\p{M}]+(?:-[\p{L}\p{M}]+)+/gu) ?? []).map(w => w.replaceAll('-', '')).join(' ');
    const words = `${source} ${source.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')} ${joined}`.match(/[\p{L}\p{M}]{2,}/gu) ?? [];
    for (const w of new Set(words.map(fold))) if (!NO_NAME.has(w)) count.set(w, (count.get(w) ?? 0) + 1);
  }
  return count;
}

/** Een woord in de meeste bestandsnamen is de titel van de opdracht, geen naam. Ook als de docent al namen typte. */
export function titleWords(texts: Named[]): Set<string> {
  const files = texts.map(t => allNames(t).filter(n => n && !isTypedName(n))).filter(names => names.length > 0)
    .map(names => ({ originalFilename: names.join(' '), anonymizedName: '' }));
  const most = (n: number, total: number) => n > Math.max(2, total / 2);
  return new Set([
    // Vervangen namen tellen hier niet mee: na verwisselen staan Noor en Sam allebei bij elke tekst
    ...[...countWords(texts.map(t => ({ ...t, earlierNames: undefined })))].filter(([, n]) => n > 1 && (n === texts.length || most(n, texts.length))),
    ...[...countWords(files)].filter(([, n]) => n > 1 && (n === texts.length || most(n, files.length))),
  ].map(([w]) => w));
}

/** Losse voor- en achternamen uit de bestandsnamen en de namenlijst van de opdracht, plus die uit een deelbestand. */
export function knownNames(texts: (Named & Pick<Text, 'content'>)[], shared?: string[]): Set<string> {
  const titles = titleWords(texts);
  // Een titel in een bestandsnaam bevat gewone woorden. Die staan bij meer leerlingen ook zonder hoofdletter in de tekst.
  const ordinary = new Map<string, number>();
  for (const t of texts) {
    for (const w of new Set((t.content.match(/[\p{L}\p{M}]+/gu) ?? []).filter(w => /^\p{Ll}/u.test(w)).map(fold))) ordinary.set(w, (ordinary.get(w) ?? 0) + 1);
  }
  const own = [...countWords(texts).keys()].filter(w => !titles.has(w) && (ordinary.get(w) ?? 0) < 2);
  return new Set([...own, ...(Array.isArray(shared) ? shared : []).filter((n) => n && typeof n === 'string' && !NO_NAME.has(n))]); // ook een eerder bewaard "geen" vervalt
}

/** Een stuk tekst dat weg moet, en wat ervoor in de plaats komt */
export interface Cut { from: number; to: number; by: string }

/** NoorVink, of noorvink als beide delen namen van minstens drie letters zijn. Eén deel moet echt een naam zijn: GroenLinks blijft staan. */
function joinedNames(word: string, names: Set<string>, isWord: (name: string) => boolean): boolean {
  const camel = word.replace(/(\p{Ll}\p{M}*)(\p{Lu})/gu, '$1 $2').split(' ');
  if (camel.length > 1) return camel.some((part) => { const name = nameIn(fold(part), names); return !!name && !isWord(name); });
  const w = fold(word);
  return [...names].some((first) => {
    const last = first.length > 2 && w.length > first.length + 2 && w.startsWith(first) && nameIn(w.slice(first.length), names);
    return !!last && !(isWord(first) && isWord(last));
  });
}

/** Alleen woorden met een hoofdletter, zodat "over" in een bestandsnaam geen gewone woorden afdekt. Met anyCase ook "kim", voor snel getypte opmerkingen. words (alleen voor het bord): namen die hier ook een
 * gewoon woord zijn. Met een hoofdletter worden die altijd afgedekt, ook vooraan een regel: liever te veel dan een naam voor de klas. */
export function findNames(text: string, names: Set<string>, anyCase = false, words?: Set<string>): Cut[] {
  const isWord = (w: string) => ORDINARY.has(w) || !!words?.has(w);
  const hit = (word: string, at: number) => {
    // @noorvink, @noor_v2008: wie een naam in een accountnaam zet, bedoelt een persoon
    if (word.startsWith('@')) return fold(word).split(/[^\p{L}]+/u).some((part) => part && (nameIn(part, names) || [...names].some((n) => n.length > 2 && part.includes(n))));
    const name = nameIn(fold(word), names);
    const capital = /^\p{Lu}/u.test(word);
    if (!name) return (anyCase || /\p{Lu}/u.test(word)) && joinedNames(word, names, isWord);
    if (!(anyCase || capital)) return false;
    if (words) return capital || ![name, fold(word)].some(isWord);
    return !(anyCase && ORDINARY.has(name) && (!capital || /(^|[.!?:\n"“‘'(-])\s*$/.test(text.slice(0, at))));
  };
  return [...text.matchAll(/@[\p{L}\p{M}\p{N}_]+(?:\.[\p{L}\p{M}\p{N}_]+)*|[\p{L}\p{M}]+/gu)]
    .filter(({ 0: word, index }) => hit(word, index))
    .map(({ 0: word, index }) => ({ from: word.startsWith('@') ? index + 1 : index, to: index + word.length, by: '[naam]' }));
}

/** Op volgorde, met overlap samengevoegd en "[naam] [naam]" als één naam */
function merge(cuts: Cut[], text: string): Cut[] {
  const merged: Cut[] = [];
  for (const cut of [...cuts].sort((a, b) => a.from - b.from || b.to - a.to)) {
    const last = merged.at(-1);
    if (last && (cut.from < last.to || (cut.by === last.by && /^[ -]$/.test(text.slice(last.to, cut.from))))) last.to = Math.max(last.to, cut.to);
    else merged.push({ ...cut });
  }
  return merged;
}

export const cutText = (text: string, cuts: Cut[]) =>
  merge(cuts, text).reduceRight((t, { from, to, by }) => t.slice(0, from) + by + t.slice(to), text).replace(/\[naam\](?:[ -]\[naam\])+/g, '[naam]');

export const coverNames = (text: string, names: Set<string>, anyCase = false, words?: Set<string>) => cutText(text, findNames(text, names, anyCase, words));

/** Voor opmerkingen: dekt ook "tekst 4" af, want zo noemt de app een leerling. own is de naam van de tekst waar de opmerking bij hoort. */
export const coverStudents = (text: string, names: Set<string>, own = '', words?: Set<string>) =>
  coverNames(text, names, true, words).replace(
    /(\b(?:de|deze|die|een|elke|per|je|jouw|zijn|haar|hun|mijn) )?\b(tekst (?:\d+|twee|drie|vier|vijf|zes|zeven|acht|negen|tien|elf|twaalf))\b/gi,
    // "noem in je tekst drie argumenten" gaat over het aantal, "beter dan tekst drie" over een leerling
    (found, before = '', ref: string) => ref.toLowerCase() === own.toLowerCase() || (before && !/\d/.test(ref)) ? found : `${before}[tekst]`,
  );

/** Staat deze naam in de tekst? Ook in "noorvink", dat alleen met de andere namen erbij te herkennen is. */
export function mentions(text: string, name: string, names: Set<string>, anyCase = false): boolean {
  const cover = (known: Set<string>) => coverNames(text, known, anyCase);
  if (cover(new Set([name])) !== text) return true;
  return fold(text).includes(name) && cover(names) !== cover(new Set([...names].filter((n) => n !== name)));
}

/** Namen die na het verwijderen van een leerling niet meer bekend zijn, maar nog wel in een opmerking of tekst staan */
export function namesLeftBehind(before: Text[], after: Text[], shared: string[] | undefined, remaining: (string | undefined)[]): string[] {
  const known = knownNames(after, shared);
  const all = knownNames(before, shared);
  return [...all].filter(n => !known.has(n) && remaining.some(t => t && mentions(t, n, all, true)));
}

// Wat in TextBody een nieuwe regel, cel of plaatje geeft. Al het andere is opmaak midden in een zin.
const BREAKS = "p, h1, h2, h3, h4, h5, h6, br, img, ul, ol, li, dl, dt, dd, table, thead, tbody, tr, th, td, input";

/** Knipt in de tekst van een Word-bestand, niet in de opmaak. Zoekt per regel, want "No" kan vet zijn en "or" niet. Geeft terug of er iets is geknipt. */
export function cutHtml(body: HTMLElement, find: (text: string) => Cut[]): boolean {
  const lines: Node[][] = [[]];
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let block: Element | null = null;
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node instanceof Element) {
      if (node.matches(BREAKS)) lines.push([]);
      continue;
    }
    const within = node.parentElement!.closest(BREAKS);
    if (within !== block) lines.push([]);
    block = within;
    lines.at(-1)!.push(node);
  }
  let changed = false;
  for (const nodes of lines) {
    const line = nodes.map((n) => n.nodeValue).join("");
    let at = 0;
    const parts = nodes.map((node) => ({ node, from: at, to: (at += node.nodeValue!.length) }));
    // Ook per stukje: in "<b>Noor</b>en" is de naam alleen zo te vinden
    const cuts = merge([...find(line), ...parts.flatMap(({ node, from }) => find(node.nodeValue!).map((c) => ({ ...c, from: c.from + from, to: c.to + from })))], line);
    changed ||= cuts.length > 0;
    for (const { node, from, to } of parts) {
      const here = cuts.filter((c) => c.from < to && c.to > from);
      // Wat ervoor in de plaats komt, staat in het eerste stukje
      if (here.length) node.nodeValue = here.reduceRight((t, c) => t.slice(0, Math.max(0, c.from - from)) + (c.from >= from ? c.by : "") + t.slice(c.to - from), node.nodeValue!);
    }
  }
  return changed;
}

/** Als coverNames, voor een Word-bestand */
export function coverNamesInHtml(html: string, names: Set<string>): string {
  const { body } = new DOMParser().parseFromString(html, 'text/html');
  return cutHtml(body, (text) => findNames(text, names)) ? body.innerHTML : html;
}
