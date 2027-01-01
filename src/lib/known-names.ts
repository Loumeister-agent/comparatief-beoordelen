// Bekende namen in een getypte tekst afdekken, alleen op het scherm. De opgeslagen tekst verandert niet.
import type { Text } from './db';

// Woorden die in bestandsnamen staan maar geen naam zijn
const NO_NAME = new Set(`tekst text leerling betoog essay opdracht verslag verhaal brief recensie beschouwing column samenvatting
  boekverslag schrijfopdracht toets nederlands klas groep versie definitief def concept kopie copy nieuw document doc docx word
  foto scan img image pdf handmatig toegevoegd inleveren ingeleverd final
  van de der den het een ten ter te el al la le du von da di dos bin ibn en of in op over voor met aan bij uit mijn`.split(/\s+/));

const fold = (word: string) => word.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Losse voor- en achternamen uit de bestandsnamen en de namenlijst van de opdracht, plus die uit een deelbestand. */
export function knownNames(texts: Pick<Text, 'content' | 'originalFilename' | 'anonymizedName'>[], shared?: string[]): Set<string> {
  const count = new Map<string, number>();
  for (const t of texts) {
    const source = `${t.originalFilename ?? ''} ${t.anonymizedName}`.replace(/\.(docx?|txt|jpe?g|png|pdf)\b/gi, ' ');
    // Ook SamVoorbeeld, zonder spatie
    const words = `${source} ${source.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')}`.match(/[\p{L}\p{M}]{2,}/gu) ?? [];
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

/** Alleen woorden met een hoofdletter, zodat "over" in een bestandsnaam geen gewone woorden afdekt. Met anyCase ook "kim", voor snel getypte opmerkingen. */
export function coverNames(text: string, names: Set<string>, anyCase = false): string {
  return text
    .replace(/[\p{L}\p{M}]+/gu, (word) => {
      const w = fold(word);
      return (anyCase || /^\p{Lu}/u.test(word)) && (names.has(w) || (w.endsWith('s') && names.has(w.slice(0, -1)))) ? '[naam]' : word;
    })
    .replace(/\[naam\](?:[ -]\[naam\])+/g, '[naam]');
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
