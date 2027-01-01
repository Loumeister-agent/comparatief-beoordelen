// Bekende namen in een getypte tekst afdekken, alleen op het scherm. De opgeslagen tekst verandert niet.
import type { Text } from './db';

// Woorden die in bestandsnamen staan maar geen naam zijn
const NO_NAME = new Set(`tekst text leerling betoog essay opdracht verslag verhaal brief recensie beschouwing column samenvatting
  boekverslag schrijfopdracht toets nederlands klas groep versie definitief def concept kopie copy nieuw document doc docx word
  foto scan img image pdf handmatig toegevoegd inleveren ingeleverd final
  van de der den het een ten ter te el al la le du von da di dos bin ibn en of in op over voor met aan bij uit mijn`.split(/\s+/));

// Achternamen die ook gewone woorden zijn in een opmerking. Met een kleine letter of vooraan de zin is het het woord.
export const ORDINARY = new Set(`baan beeld berg best boer bol bos brand breed bron bruin deel dekker dik dun echt eind fijn goed groen groot half hand
  held hoek hoofd hoog jong kant kern klein kop kort kroon lang licht man meer mens mooi nieuw oud post punt recht rood rust
  scherp schoon slot snel stam stark steen sterk stil stof vlot vol vrij waard wit zin zwaar zwak zwart`.split(/\s+/));

/** De bekende naam in een woord, ook als Kims, Noortje of Kimmie */
const nameIn = (w: string, names: Set<string>) => names.has(w) ? w : [
  w.replace(/s$/, ''),
  ...[w.replace(/jes?$/, ''), w.replace(/[tp]jes?$/, ''), w.replace(/(.)\1ies?$/, '$1')].filter(n => n.length > 2),
].find(n => names.has(n));

const fold = (word: string) => word.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Losse voor- en achternamen uit de bestandsnamen en de namenlijst van de opdracht, plus die uit een deelbestand. */
export function knownNames(texts: Pick<Text, 'content' | 'originalFilename' | 'anonymizedName'>[], shared?: string[]): Set<string> {
  const count = new Map<string, number>();
  for (const t of texts) {
    const source = `${t.originalFilename ?? ''} ${t.anonymizedName}`.replace(/\.(docx?|txt|jpe?g|png|pdf)\b/gi, ' ');
    // Ook SamVoorbeeld, zonder spatie
    // en Annemarie naast Anne-Marie
    const joined = (source.match(/[\p{L}\p{M}]+(?:-[\p{L}\p{M}]+)+/gu) ?? []).map(w => w.replaceAll('-', '')).join(' ');
    const words = `${source} ${source.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')} ${joined}`.match(/[\p{L}\p{M}]{2,}/gu) ?? [];
    for (const w of new Set(words.map(fold))) if (!NO_NAME.has(w)) count.set(w, (count.get(w) ?? 0) + 1);
  }
  // Een titel in een bestandsnaam bevat gewone woorden. Die staan bij meer leerlingen ook zonder hoofdletter in de tekst.
  const ordinary = new Map<string, number>();
  for (const t of texts) {
    for (const w of new Set((t.content.match(/[\p{L}\p{M}]+/gu) ?? []).filter(w => /^\p{Ll}/u.test(w)).map(fold))) ordinary.set(w, (ordinary.get(w) ?? 0) + 1);
  }
  // Een woord in de meeste bestandsnamen is de titel van de opdracht, geen naam
  const own = [...count].filter(([w, n]) => (n === 1 || (n < texts.length && n <= Math.max(2, texts.length / 2))) && (ordinary.get(w) ?? 0) < 2).map(([w]) => w);
  return new Set([...own, ...(Array.isArray(shared) ? shared : [])]);
}

/** Alleen woorden met een hoofdletter, zodat "over" in een bestandsnaam geen gewone woorden afdekt. Met anyCase ook "kim", voor snel getypte opmerkingen. words (alleen voor het bord): namen die hier ook een
 * gewoon woord zijn. Met een hoofdletter worden die altijd afgedekt, ook vooraan een regel: liever te veel dan een naam voor de klas. */
export function coverNames(text: string, names: Set<string>, anyCase = false, words?: Set<string>): string {
  return text
    .replace(/[\p{L}\p{M}]+/gu, (word, at: number) => {
      const name = nameIn(fold(word), names);
      const capital = /^\p{Lu}/u.test(word);
      if (!name || !(anyCase || capital)) return word;
      if (words) return !capital && [name, fold(word)].some((w) => words.has(w) || ORDINARY.has(w)) ? word : '[naam]';
      if (anyCase && ORDINARY.has(name) && (!capital || /(^|[.!?:\n"“‘'(-])\s*$/.test(text.slice(0, at)))) return word;
      return '[naam]';
    })
    .replace(/\[naam\](?:[ -]\[naam\])+/g, '[naam]');
}

/** Voor opmerkingen: dekt ook "tekst 4" af, want zo noemt de app een leerling. own is de naam van de tekst waar de opmerking bij hoort. */
export const coverStudents = (text: string, names: Set<string>, own = '', words?: Set<string>) =>
  coverNames(text, names, true, words).replace(
    /(\b(?:de|deze|die|een|elke|per|je|jouw|zijn|haar|hun|mijn) )?\b(tekst (?:\d+|twee|drie|vier|vijf|zes|zeven|acht|negen|tien|elf|twaalf))\b/gi,
    // "noem in je tekst drie argumenten" gaat over het aantal, "beter dan tekst drie" over een leerling
    (found, before = '', ref: string) => ref.toLowerCase() === own.toLowerCase() || (before && !/\d/.test(ref)) ? found : `${before}[tekst]`,
  );

/** Namen die na het verwijderen van een leerling niet meer bekend zijn, maar nog wel in een opmerking of tekst staan */
export function namesLeftBehind(before: Text[], after: Text[], shared: string[] | undefined, remaining: (string | undefined)[]): string[] {
  const known = knownNames(after, shared);
  return [...knownNames(before, shared)].filter(n => !known.has(n) && remaining.some(t => t && coverNames(t, new Set([n]), true) !== t));
}

/** Als coverNames, maar alleen in de tekst van een Word-bestand en niet in de opmaak. */
export function coverNamesInHtml(html: string, names: Set<string>): string {
  const { body } = new DOMParser().parseFromString(html, 'text/html');
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  let changed = false;
  while (walker.nextNode()) {
    const node = walker.currentNode as CharacterData;
    const covered = coverNames(node.data, names);
    if (covered !== node.data) {
      node.data = covered;
      changed = true;
    }
  }
  return changed ? body.innerHTML : html;
}
