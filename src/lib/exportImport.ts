import { db, Assignment, AssignmentMeta, Text, Judgement } from './db';
import { isConnected } from './graph';
import { fileNameOf, isTypedName, pairKey } from './utils';
import { saveAssignmentMeta } from './assignment-meta';
import { mergeBetween, readBetween } from './class-link';
import { currentName, slug } from './rater-id';
import { getEffectiveJudgements } from './effective-judgements';
import { getCountedJudgements } from './reliability-status';
import { ADDED_BY_HAND } from './constants';
import { coverStudents, isStudentName, knownNames, mentions, withEarlier } from './known-names';
import { ownBrowserId, toSendBack } from './received';
import { fromDataUrl, toDataUrl } from './photos';
import { mergeRevision, readRevision, revisionForFile, type RevisionFile } from './revision';
import { mergeRemarks, readRemarks } from './text-remarks';

export interface DatasetExport {
  assignment: Assignment;
  texts: (Omit<Text, 'pages' | 'revision'> & { pages?: string[]; revision?: RevisionFile })[]; // bladen als data-URL
  judgements: Judgement[];
  assignmentMeta?: AssignmentMeta; // cijferinstellingen en vaste cijfers; ontbreekt in oudere bestanden
  sharedBy?: string; // alleen in een deelbestand: de naam van de afzender
  sharedFrom?: string; // en een kenmerk van diens browser (received.ts)
}

/** True als het bestand een andere cijferberekening heeft dan de opdracht die er al staat. */
function gradingDiffers(a: Partial<AssignmentMeta>, b: Partial<AssignmentMeta> = {}) {
  const grading = (m: Partial<AssignmentMeta>) => JSON.stringify([
    m.gradeBase ?? 7, m.gradeScale ?? 1.2, m.gradeMin ?? 1, m.gradeMax ?? 10, m.gradeRounding ?? 0.1, m.gradeBand?.low, m.gradeBand?.high,
    (m.anchors ?? []).map(x => `${x.textId}:${x.grade}`).sort(),
  ]);
  return grading(a) !== grading(b);
}

/** choices: ook wat er bij oud en nieuw is gekozen; een collega begint daar blanco */
const textsForFile = async (assignmentId: number, choices: boolean): Promise<DatasetExport['texts']> => Promise.all(
  (await db.texts.where('assignmentId').equals(assignmentId).toArray())
    .map(async ({ pages, revision, ...text }) => ({
      ...text,
      ...(pages && { pages: await Promise.all(pages.map(toDataUrl)) }),
      ...(revision && { revision: await revisionForFile(revision, choices) }),
    })));

/** Alleen namen die toch al in deze teksten of opmerkingen staan */
const namesIn = (texts: Pick<FileText, 'content' | 'remarks' | 'revision'>[], names: Iterable<string>, judgements: Judgement[] = [], all = new Set(names)) =>
  [...all].filter(n => {
    const has = (written?: string | null, anyCase = false) => !!written && mentions(written, n, all, anyCase);
    return texts.some(t => has(t.content) || has(t.revision?.content) || t.remarks?.some(r => has(r.text, true))) || judgements.some(j => [j.comment, j.commentA, j.commentB].some(c => has(c, true)));
  }).sort();

/**
 * Exporteer beoordelingsdata voor een specifieke opdracht als JSON.
 * Een back-up bevat de instellingen; "Stuur terug" niet (settings: false), want de collega stuurt alleen oordelen.
 * "Stuur terug" laat ook teksten weg die niet van de afzender kwamen. Geeft terug of alles in het bestand staat.
 */
export async function exportDataset(assignmentId: number, { settings = true } = {}): Promise<boolean> {
  const assignment = await db.assignments.get(assignmentId);
  if (!assignment) {
    throw new Error('Opdracht niet gevonden');
  }

  const allTexts = await textsForFile(assignmentId, true);
  const back = settings ? undefined : await toSendBack(assignmentId);
  const texts = back ? allTexts.filter(t => back.texts.some(b => b.id === t.id)) : allTexts;
  const judgements = back?.judgements ?? await db.judgements.where('assignmentId').equals(assignmentId).toArray();

  const data: DatasetExport = {
    assignment: back && assignment.names ? { ...assignment, names: namesIn(texts, assignment.names, judgements) } : assignment,
    texts: back ? texts.map(t => ({ ...t, earlierNames: undefined })) : texts,
    judgements,
    // Een back-up heeft het veld altijd; ontbreekt het, dan komt het bestand van een oudere versie (of is het "Stuur terug").
    assignmentMeta: settings ? (await db.assignmentMeta.get(assignmentId)) ?? { assignmentId } : undefined,
  };

  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${assignment.title}_${settings ? 'data' : 'terug'}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return texts.length === allTexts.length;
}

/**
 * De inhoud om te delen, als bestand of link: alleen teksten (zonder oordelen) zodat collega's schoon kunnen starten.
 * Gebruik: "Deel opdracht" — collega importeert het JSON-bestand en beoordeelt zelf.
 */
export async function datasetToShare(assignmentId: number): Promise<DatasetExport> {
  const assignment = await db.assignments.get(assignmentId);
  if (!assignment) {
    throw new Error('Opdracht niet gevonden');
  }

  // Blijft gelijk bij opnieuw delen, zodat links van eerdere collega's blijven werken
  const linkKey = assignment.linkKey ?? crypto.randomUUID();
  if (!assignment.linkKey) await db.assignments.update(assignmentId, { linkKey });

  const withNames = await textsForFile(assignmentId, false);
  // "Goed gedaan, Noor" zou de collega vertellen van wie de tekst is
  const known = knownNames(withNames, assignment.names);
  const texts = withNames.map(t => t.remarks ? { ...t, remarks: t.remarks.map(r => {
    const text = coverStudents(r.text, known, t.anonymizedName);
    return text === r.text ? r : { ...r, text, covered: true };
  }) } : t);

  // De bestandsnaam zegt vaak wie de tekst schreef. De collega krijgt alleen de namen die toch al in de teksten staan,
  // om ze op het scherm af te dekken, en niet bij welke tekst ze horen.
  const names = namesIn(texts, known);

  const data: DatasetExport = {
    assignment: { ...assignment, names, afspraak: undefined, practice: undefined, gradesShown: undefined, together: true, linkKey }, // de voorbeeldkeuzes van de oefening gaan niet mee
    // Op papier is de bestandsnaam gelijk aan de naam op het scherm; die blijft nodig om te koppelen
    texts: texts.map(t => ({ ...t, earlierNames: undefined, originalFilename: t.originalFilename === t.anonymizedName || t.originalFilename === ADDED_BY_HAND ? t.originalFilename : '' })),
    judgements: [], // geen oordelen — collega start blanco
  };
  const name = currentName(assignmentId);
  if (name && slug(name) !== 'docent') data.sharedBy = name;
  data.sharedFrom = ownBrowserId();

  return data;
}

/** "Deel met collega" als bestand. Geeft de bestandsnaam terug. */
export async function exportTextsOnly(assignmentId: number): Promise<string> {
  const data = await datasetToShare(assignmentId);
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${data.assignment.title}_opdracht.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return link.download;
}

type FileText = DatasetExport['texts'][number];

/** Een andere spatie, hoofdletter of schrijfwijze van de é is geen andere naam */
const plainName = (originalFilename = '') => fileNameOf({ originalFilename, anonymizedName: '' }).normalize('NFC').toLowerCase().trim().replace(/\s+/g, ' ');

/**
 * Zeker dezelfde tekst: zelfde naam, inhoud en uploadmoment. Een deelbestand heeft geen bestandsnamen, en de opdracht
 * die een collega daaruit opent dus ook niet; dan is dit de enige manier om te koppelen. "Tekst 3" kan ook een ander zijn.
 * Een getypte naam mag anders zijn: in een oudere back-up staat daar nog IMG_2031.jpg.
 */
const sameText = (a: Text | FileText, b: FileText) =>
  a.anonymizedName === b.anonymizedName && a.content === b.content &&
  (!a.originalFilename || !b.originalFilename || a.originalFilename === b.originalFilename || isTypedName(a.originalFilename) || isTypedName(b.originalFilename)) &&
  new Date(a.createdAt).getTime() === new Date(b.createdAt).getTime();

/**
 * Hoort het bestand bij deze opdracht? Dezelfde titel is niet genoeg: een andere klas kan net zo heten.
 * Genoeg is een gedeelde tekst (sameText, of zelfde naam en bestandsnaam plus dezelfde inhoud of hetzelfde uploadmoment), of
 * precies dezelfde namen zonder inhoud om te vergelijken (teksten op papier, apart ingevoerd).
 */
function sameClass(own: Text[], file: DatasetExport['texts']) {
  if (own.length === 0) return true;
  const name = (t: Pick<Text, 'anonymizedName' | 'originalFilename'>) => JSON.stringify([t.anonymizedName, t.originalFilename]);
  const shared = file.some(f => own.some(t => sameText(t, f) || (!!f.originalFilename && name(t) === name(f) &&
    ((!!f.content && t.content === f.content) || new Date(t.createdAt).getTime() === new Date(f.createdAt).getTime()))));
  // Foto's hebben ook geen tekst, maar horen niet bij een andere klas met dezelfde bestandsnamen
  const onPaper = (t: { content: string; pages?: unknown[] }) => !t.content && !t.pages?.length;
  const names = (list: Parameters<typeof name>[0][]) => JSON.stringify(list.map(name).sort());
  return shared || (names(own) === names(file) && file.every(f => f.originalFilename !== '') && (own.every(onPaper) || file.every(onPaper)));
}

/**
 * Dubbel is alleen hetzelfde paar, dezelfde beoordelaar en hetzelfde moment.
 * createdAt is tekst in het bestand en een Date in de database; ontbreekt het, dan geldt 0.
 */
export const judgementKey = (a: number, b: number, j: Pick<Judgement, 'raterId' | 'createdAt'>) =>
  `${pairKey(a, b)}|${j.raterId ?? ''}|${new Date(j.createdAt ?? 0).getTime()}`;

const CHANGED_MEANWHILE = 'De opdracht is intussen gewijzigd of verwijderd. Open de link opnieuw.';

/**
 * Importeer beoordelingsdata uit een JSON-bestand
 * Retourneert stats over toegevoegde data
 * into: alleen in deze opdracht samenvoegen (oordelen uit een link), nooit een opdracht of tekst toevoegen
 * mayMerge: mag de inhoud bij deze bestaande opdracht? Zo niet, dan wordt het een aparte
 */
export async function importDataset(file: File, into?: number, mayMerge: (assignmentId: number) => boolean = () => true): Promise<{
  newTexts: number;
  newJudgements: number;
  /** Alle vergelijkingen die de opdracht nu heeft, geteld zoals op het startscherm. */
  comparisons: number;
  /** Oordelen die er al stonden zonder opmerking (uit een link) en die nu hun opmerking krijgen. */
  newComments: number;
  /** Teksten die er al stonden en waar een losse opmerking bij komt of verandert. */
  newRemarks: number;
  /** Teksten die er al stonden en waar een nieuwe versie of een keuze tussen oud en nieuw bij komt. */
  newRevisions: number;
  /** Keuzes tussen een tekst uit deze en een uit een andere klas die erbij komen. */
  newBetween: number;
  /** Teksten waar een latere nieuwe versie uit het bestand de versie met keuzes hier vervangt. */
  revisionsReplaced: number;
  /** Teksten waar de versie uit het bestand hier is weggehaald; die komt niet terug. */
  revisionsRemoved: number;
  /** Teksten waar in het bestand een andere leerlingnaam staat; die hier blijft. */
  otherNames: string[];
  /** Teksten waar al een latere nieuwe versie stond; die blijft. */
  revisionsSkipped: number;
  assignmentTitle: string;
  assignmentId: number;
  /** De teksten uit het bestand, met hun id hier. */
  textIds: number[];
  isNew: boolean;
  /** Nieuw aangemaakt terwijl er al een opdracht met deze titel stond, met andere teksten. */
  sameTitle: boolean;
  isConnected: boolean;
  settingsSkipped: boolean;
  /** De afspraak uit het bestand: overgenomen omdat er nog geen was, of een andere dan de eigen, die blijft staan. */
  agreement?: 'added' | 'skipped';
  /** Het lespunt uit het bestand is niet overgenomen in de bestaande opdracht. */
  lessonPointSkipped: boolean;
  /** Een nieuwe opdracht uit een bestand met oordelen maar zonder cijferinstellingen: de standaardcijfers gelden. */
  settingsMissing: boolean;
  /** Toegevoegde oordelen die niet meetellen: er is een eindoordeel of een nieuwer oordeel van dezelfde docent. */
  notCounted: number;
  /** Paren waar een later eindoordeel uit het bestand een ander eindoordeel verving. */
  replacedFinals: number;
  /** Paren waar een oordeel onder dezelfde naam maar van een ander moment stond: daarvan telt alleen het nieuwste. */
  sameName: { pairs: number; names: string[] };
  /** Toegevoegde teksten waarvan een of meer foto's niet te lezen waren. */
  photosMissing: number;
}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    
    reader.onload = async (e) => {
      try {
        const json = e.target?.result as string;
        const data: DatasetExport = JSON.parse(json);

        // Valideer data structuur
        if (!data.assignment || !data.texts || !data.judgements) {
          throw new Error('Ongeldig bestandsformaat');
        }

        const { assignment, texts, judgements } = data;

        // Alles of niets: raakt de opslag vol, dan blijft er geen halve opdracht achter
        resolve(await db.transaction('rw', db.assignments, db.texts, db.judgements, db.assignmentMeta, async () => {
          // Check of assignment al bestaat: zelfde title + genre en dezelfde klas
          const sameTitled = await db.assignments
            .where('title')
            .equals(assignment.title)
            .filter(a => into ? a.id === into : a.genre === assignment.genre && mayMerge(a.id!))
            .toArray();
          let existing: Assignment | undefined;
          for (const candidate of sameTitled) {
            if (sameClass(await db.texts.where('assignmentId').equals(candidate.id!).toArray(), texts)) {
              existing = candidate;
              break;
            }
          }

          if (into && !existing) throw new Error(CHANGED_MEANWHILE);

          let assignmentId: number;

          if (existing) {
            // Gebruik bestaande opdracht
            assignmentId = existing.id!;
            // Teruggezet uit een back-up van vóór het delen: met de sleutel passen links van collega's weer
            if (!existing.linkKey && assignment.linkKey) await db.assignments.update(assignmentId, { linkKey: assignment.linkKey });
            // Een eigen afspraak gaat voor; ontbreekt die, dan komt die uit het bestand
            if (!existing.afspraak && assignment.afspraak) await db.assignments.update(assignmentId, { afspraak: assignment.afspraak });
          } else {
            // Maak nieuwe opdracht aan (zonder id, laat Dexie auto-increment)
            const { id, ...assignmentData } = assignment;
            assignmentId = await db.assignments.add({
              ...assignmentData,
              createdAt: assignmentData.createdAt ? new Date(assignmentData.createdAt) : new Date(),
              updatedAt: new Date(),
            });
          }

          // Import texts - vermijd duplicaten op originalFilename + anonymizedName.
          // Elke bestaande tekst hoort bij hooguit een tekst uit het bestand: twee leerlingen met
          // dezelfde naam blijven er twee. Eerst koppelen op zelfde uploadmoment en inhoud, dan op volgorde.
          let newTextsCount = 0;
          let photosMissing = 0;
          let newRemarks = 0;
          let newRevisions = 0;
          const otherNames: string[] = [];
          let revisionsSkipped = 0;
          let revisionsReplaced = 0;
          let revisionsRemoved = 0;
          const textIdMap = new Map<number, number>(); // oude id -> nieuwe id
          const ownTexts = await db.texts.where('assignmentId').equals(assignmentId).toArray();
          const claimed = new Set<number>();

          for (const exact of [true, false]) {
            for (const text of texts) {
              if (textIdMap.has(text.id!)) continue;
              const match = ownTexts.find(t =>
                !claimed.has(t.id!) &&
                (exact ? sameText(t, text) : t.anonymizedName === text.anonymizedName &&
                  // undefined: een bestand van vóór dit veld
                  (text.originalFilename === undefined || (!!text.originalFilename && t.originalFilename === text.originalFilename)))
              );
              if (match) {
                textIdMap.set(text.id!, match.id!);
                claimed.add(match.id!);
              }
            }
          }

          for (const text of texts) {
            const { id, pages, remarks: fileRemarks, revision: fileRevision, ...textData } = text;
            const revision = readRevision(fileRevision);
            const revisionPagesMissing = (revision?.pages?.length ?? 0) < (fileRevision?.pages?.length ?? 0);
            const remarks = readRemarks(fileRemarks);
            const photos = pages?.map(fromDataUrl).filter(p => p !== null);
            const known = ownTexts.find(t => t.id === textIdMap.get(id!));
            if (known) {
              // Foto's die eerder ontbraken, komen er alsnog bij
              if (photos && photos.length > (known.pages?.length ?? 0) && !known.content) await db.texts.update(known.id!, { pages: photos });
              // Eerst een deelbestand geopend en nu de eigen back-up: dan weet je weer welke tekst van wie is
              // Ook als hier nog IMG_2031 staat en in het bestand al een naam. Een naam die hier al staat, blijft altijd staan; otherNames meldt het verschil.
              const takeName = text.originalFilename && (!known.originalFilename || (!isStudentName(known.originalFilename) && isTypedName(text.originalFilename) && isStudentName(text.originalFilename)));
              if (!takeName && isStudentName(known.originalFilename) && isStudentName(text.originalFilename) && plainName(known.originalFilename) !== plainName(text.originalFilename)) {
                otherNames.push(known.anonymizedName);
              }
              // De andere naam onthouden: een opmerking, nu of later, kan hem noemen
              const named = withEarlier(takeName ? text.originalFilename : known.originalFilename, known.earlierNames, known.originalFilename, text.earlierNames, text.originalFilename);
              if (takeName || named.earlierNames?.length !== known.earlierNames?.length) await db.texts.update(known.id!, named);
              const merged = mergeRemarks(known.remarks, remarks);
              if (JSON.stringify(merged) !== JSON.stringify(known.remarks ?? [])) {
                await db.texts.update(known.id!, { remarks: merged });
                newRemarks++;
              }
              // Alleen als er nu geen versie is: wie dezelfde tekst opnieuw toevoegde, krijgt de keuzes van de collega wel
              const removed = !known.revision && !!fileRevision && fileRevision.at <= (known.revisionRemoved ?? 0);
              if (removed) revisionsRemoved++;
              const together = mergeRevision(known.revision, removed ? undefined : revision);
              if (together === 'older') revisionsSkipped++;
              else if (together !== 'same') {
                await db.texts.update(known.id!, { revision: together });
                newRevisions++;
                if (known.revision?.choices.some(c => !together.choices.some(o => o.raterId === c.raterId))) revisionsReplaced++;
              }
              const kept = typeof together === 'string' ? known.revision : together;
              if (revisionPagesMissing && !removed && together !== 'older' && (kept?.pages?.length ?? 0) < fileRevision!.pages!.length) photosMissing++;
              continue;
            }
            if (into) throw new Error(CHANGED_MEANWHILE);
            // Voeg nieuwe tekst toe
            if ((photos && photos.length < pages!.length) || revisionPagesMissing) photosMissing++;
            const newId = await db.texts.add({
              ...textData,
              earlierNames: withEarlier(textData.originalFilename, textData.earlierNames).earlierNames,
              ...(photos?.length && { pages: photos }),
              ...(remarks.length && { remarks }),
              ...(revision && { revision }),
              assignmentId,
              createdAt: textData.createdAt ? new Date(textData.createdAt) : new Date(),
            });
            textIdMap.set(id!, newId);
            newTextsCount++;
          }

          // Instellingen alleen bij een nieuwe opdracht; een bestaande houdt de eigen cijferberekening.
          let settingsSkipped = false;
          let lessonPointSkipped = false;
          let newBetween = 0;
          if (data.assignmentMeta) {
            const meta = {
              ...data.assignmentMeta,
              assignmentId,
              between: readBetween(data.assignmentMeta.between),
              anchors: (data.assignmentMeta.anchors ?? [])
                .filter(a => textIdMap.has(a.textId))
                .map(a => ({ ...a, textId: textIdMap.get(a.textId)! })),
            };
            if (existing) {
              const own = await db.assignmentMeta.get(assignmentId);
              settingsSkipped = gradingDiffers(meta, own);
              lessonPointSkipped = !!meta.lessonPoint && meta.lessonPoint !== own?.lessonPoint;
              const between = mergeBetween(own?.between ?? [], meta.between);
              const known = new Set((own?.between ?? []).map(c => JSON.stringify(c)));
              newBetween = between.filter(c => !known.has(JSON.stringify(c))).length;
              if (newBetween) await saveAssignmentMeta(assignmentId, { between });
            } else await saveAssignmentMeta(assignmentId, meta);
          }

          // Import judgements
          let newJudgementsCount = 0;
          let newComments = 0;
          const judgedPairs = new Set<string>();

          // Haal bestaande oordelen op voor deze opdracht
          const existingJudgements = await db.judgements
            .where('assignmentId')
            .equals(assignmentId)
            .toArray();

          // Per paar en naam telt alleen het nieuwste oordeel (getEffectiveJudgements); eindoordelen vallen daarbuiten.
          const raterPair = (a: number, b: number, j: Judgement) => `${pairKey(a, b)}|${j.raterId ?? ''}`;
          const before = new Map<string, Judgement>();
          const raterPairsBefore = new Set<string>();
          existingJudgements.forEach(j => {
            judgedPairs.add(judgementKey(j.textAId, j.textBId, j));
            before.set(judgementKey(j.textAId, j.textBId, j), j);
            if (!j.isFinal) raterPairsBefore.add(raterPair(j.textAId, j.textBId, j));
          });
          // Bevat het bestand een oordeel dat er al stond, dan is het dezelfde docent die iets herzag.
          // shortcut: wie jouw back-up opent en onder jouw naam oordeelt, krijgt geen waarschuwing;
          // uit elkaar houden kan pas met een eigen id per apparaat in de opslag.
          const sameHistory = new Set<string>();
          const addedIds = new Set<number>();
          const added = new Map<string, string>(); // paar+naam -> naam

          for (const judgement of judgements) {
            // Map oude text IDs naar nieuwe IDs
            const newTextAId = textIdMap.get(judgement.textAId);
            const newTextBId = textIdMap.get(judgement.textBId);

            if (!newTextAId || !newTextBId) {
              console.warn('Judgement overgeslagen: tekst niet gevonden', judgement);
              continue;
            }

            // Check duplicaat
            const key = judgementKey(newTextAId, newTextBId, judgement);
            const group = raterPair(newTextAId, newTextBId, judgement);
            if (before.has(key)) sameHistory.add(group);
            else if (!judgement.isFinal && raterPairsBefore.has(group)) added.set(group, judgement.raterName || 'onbekend');
            if (judgedPairs.has(key)) {
              // Eerst een link geopend en nu het bestand: alleen daarin staan de opmerkingen. Wat er al staat, blijft.
              const known = before.get(key);
              const { comment, commentA, commentB } = judgement;
              if (known && (comment || commentA || commentB) && !known.comment && !known.commentA && !known.commentB
                && known.textAId === newTextAId && known.winner === judgement.winner) {
                await db.judgements.update(known.id!, { comment, commentA, commentB });
                before.delete(key);
                newComments++;
              }
              continue; // Skip duplicaat
            }

            // Voeg oordeel toe
            const { id, ...judgementData } = judgement;
            const newId = await db.judgements.add({
              ...judgementData,
              assignmentId,
              textAId: newTextAId,
              textBId: newTextBId,
              createdAt: new Date(judgementData.createdAt ?? 0),
            });
          
            judgedPairs.add(key);
            addedIds.add(newId);
            newJudgementsCount++;
          }

          // Check of grafiek verbonden is
          const allTexts = await db.texts.where('assignmentId').equals(assignmentId).toArray();
          const allJudgements = await db.judgements.where('assignmentId').equals(assignmentId).toArray();
          const connected = isConnected(allTexts, allJudgements);

          // Ook de namenlijst van het bestand zelf: een opmerking, nu of later, kan zo'n naam noemen
          const { names: stored } = (await db.assignments.get(assignmentId))!;
          const shared = Array.isArray(stored) ? stored : [];
          const covered = knownNames(allTexts, shared);
          const fromFile = [assignment.names].flat().filter((n): n is string => !!n && typeof n === 'string');
          const uncovered = [...new Set(fromFile)].filter(n => !covered.has(n));
          if (uncovered.length) await db.assignments.update(assignmentId, { names: [...shared, ...uncovered] });

          const clashes = [...added].filter(([group]) => !sameHistory.has(group));

          const counting = getEffectiveJudgements(allJudgements);
          const notCounted = addedIds.size - counting.filter(j => addedIds.has(j.id!)).length;
          const choice = (j: Judgement) => (j.winner === 'A' ? j.textAId : j.winner === 'B' ? j.textBId : 0);
          const finalsBefore = getEffectiveJudgements(existingJudgements.filter(j => j.isFinal));
          const replacedFinals = finalsBefore.filter(old => counting.some(now => addedIds.has(now.id!) &&
            pairKey(now.textAId, now.textBId) === pairKey(old.textAId, old.textBId) && choice(now) !== choice(old))).length;

          return {
            sameName: { pairs: clashes.length, names: [...new Set(clashes.map(([, name]) => name))] },
            newTexts: newTextsCount,
            newJudgements: newJudgementsCount,
            comparisons: getCountedJudgements(allJudgements).length,
            newComments,
            newRemarks,
            newRevisions,
            newBetween,
            otherNames,
            revisionsSkipped,
            revisionsReplaced,
            revisionsRemoved,
            assignmentTitle: assignment.title,
            assignmentId,
            textIds: [...textIdMap.values()],
            isNew: !existing,
            sameTitle: !existing && sameTitled.length > 0,
            isConnected: connected,
            settingsSkipped,
            agreement: !existing || !assignment.afspraak || existing.afspraak === assignment.afspraak ? undefined : existing.afspraak ? 'skipped' : 'added',
            lessonPointSkipped,
            settingsMissing: !existing && !data.assignmentMeta && judgements.length > 0,
            notCounted,
            replacedFinals,
            photosMissing,
          };
        }));
      } catch (error) {
        reject(error);
      }
    };

    reader.onerror = () => reject(new Error('Fout bij lezen bestand'));
    reader.readAsText(file);
  });
}

/**
 * Helper: map winner value (tolerant voor 'A'|'B'|'EQUAL'|'TIE' of namen)
 */
function mapWinner(raw: string, textAName: string, textBName: string): 'A' | 'B' | 'EQUAL' | null {
  const w = (raw || '').trim().toUpperCase();
  if (w === 'A' || w === 'B' || w === 'EQUAL') return w as 'A' | 'B' | 'EQUAL';
  if (w === 'TIE') return 'EQUAL';
  if (raw === textAName) return 'A';
  if (raw === textBName) return 'B';
  return null; // onbekend -> overslaan
}

/**
 * Importeer beoordelingsdata uit een CSV-bestand
 * CSV moet de volgende kolommen hebben: title, genre, originalFilename, anonymizedName, textAAnonymizedName, textBAnonymizedName, winner
 */
export async function importCSV(file: File): Promise<{
  newTexts: number;
  newJudgements: number;
  assignmentTitle: string;
  isConnected: boolean;
}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    
    reader.onload = async (e) => {
      try {
        const csv = e.target?.result as string;
        const lines = csv.split('\n').filter(line => line.trim());
        
        if (lines.length < 2) {
          throw new Error('CSV bestand is leeg of heeft geen data');
        }

        // Detect delimiter (comma vs semicolon)
        const rawHeader = lines[0];
        const delimiter = rawHeader.includes(';') && !rawHeader.includes(',') ? ';' : ',';
        
        // Parse header
        const header = rawHeader.split(delimiter).map(h => h.trim());
        const requiredColumns = ['title', 'genre', 'originalFilename', 'anonymizedName'];
        const hasRequired = requiredColumns.every(col => header.includes(col));
        
        // Onze eigen uitslag-CSV: daarin staan geen teksten of oordelen om te openen
        if (header[0] === 'Tekst' && header.includes('Aantal beoordelingen')) {
          throw new Error('Dit is de uitslag als CSV. Die kun je niet openen in de app. Open de back-up van de opdracht.');
        }

        if (!hasRequired) {
          throw new Error(`CSV moet de volgende kolommen bevatten: ${requiredColumns.join(', ')}`);
        }

        // Parse rows
        const rows = lines.slice(1).map(line => {
          const values = line.split(delimiter).map(v => v.trim());
          const row: Record<string, string> = {};
          header.forEach((col, i) => {
            row[col] = values[i] || '';
          });
          return row;
        });

        if (rows.length === 0) {
          throw new Error('Geen data gevonden in CSV');
        }

        // Extract assignment info from first row
        const firstRow = rows[0];
        const assignmentTitle = firstRow.title;
        const genre = firstRow.genre || 'Algemeen';

        // Check if assignment exists
        const existing = await db.assignments
          .where('title')
          .equals(assignmentTitle)
          .filter(a => a.genre === genre)
          .first();

        let assignmentId: number;

        if (existing) {
          assignmentId = existing.id!;
        } else {
          // Create new assignment
          assignmentId = await db.assignments.add({
            title: assignmentTitle,
            genre,
            createdAt: new Date(),
            updatedAt: new Date(),
          });
        }

        // Import texts
        let newTextsCount = 0;
        const textMap = new Map<string, number>(); // anonymizedName -> id

        // Get unique texts from rows
        const uniqueTexts = new Map<string, { originalFilename: string; anonymizedName: string }>();
        rows.forEach(row => {
          if (row.originalFilename && row.anonymizedName) {
            uniqueTexts.set(row.anonymizedName, {
              originalFilename: row.originalFilename,
              anonymizedName: row.anonymizedName,
            });
          }
        });

        for (const [anonymizedName, textData] of uniqueTexts) {
          const existingText = await db.texts
            .where('assignmentId')
            .equals(assignmentId)
            .filter(t => t.anonymizedName === anonymizedName)
            .first();

          if (existingText) {
            textMap.set(anonymizedName, existingText.id!);
          } else {
            const newId = await db.texts.add({
              assignmentId,
              originalFilename: textData.originalFilename,
              anonymizedName: textData.anonymizedName,
              content: '', // CSV doesn't contain content
              createdAt: new Date(),
            });
            textMap.set(anonymizedName, newId);
            newTextsCount++;
          }
        }

        // Import judgements if columns exist
        let newJudgementsCount = 0;
        const judgedPairs = new Set<string>();

        // Get existing judgements
        const existingJudgements = await db.judgements
          .where('assignmentId')
          .equals(assignmentId)
          .toArray();

        existingJudgements.forEach(j => {
          const pairKey = [j.textAId, j.textBId].sort().join('-');
          judgedPairs.add(pairKey);
        });

        // Check if judgement columns exist
        const hasJudgements = header.includes('textAAnonymizedName') && 
                              header.includes('textBAnonymizedName') && 
                              header.includes('winner');

        if (hasJudgements) {
          for (const row of rows) {
            const textAName = row.textAAnonymizedName;
            const textBName = row.textBAnonymizedName;
            const winner = row.winner;

            if (!textAName || !textBName || !winner) continue;

            const textAId = textMap.get(textAName);
            const textBId = textMap.get(textBName);

            if (!textAId || !textBId) {
              console.warn('Judgement overgeslagen: tekst niet gevonden', { textAName, textBName });
              continue;
            }

            // Check duplicate
            const pairKey = [textAId, textBId].sort().join('-');
            if (judgedPairs.has(pairKey)) {
              continue;
            }

            // Map winner
            const mapped = mapWinner(winner, textAName, textBName);
            if (!mapped) {
              console.warn('Judgement overgeslagen: ongeldige winner waarde', { winner, textAName, textBName });
              continue;
            }

            // Add judgement
            await db.judgements.add({
              assignmentId,
              textAId,
              textBId,
              winner: mapped,
              createdAt: new Date(),
            });

            judgedPairs.add(pairKey);
            newJudgementsCount++;
          }
        }

        // Check connectivity
        const allTexts = await db.texts.where('assignmentId').equals(assignmentId).toArray();
        const allJudgements = await db.judgements.where('assignmentId').equals(assignmentId).toArray();
        const connected = isConnected(allTexts, allJudgements);

        resolve({
          newTexts: newTextsCount,
          newJudgements: newJudgementsCount,
          assignmentTitle,
          isConnected: connected,
        });
      } catch (error) {
        reject(error);
      }
    };

    reader.onerror = () => reject(new Error('Fout bij lezen bestand'));
    reader.readAsText(file);
  });
}

/**
 * Importeer resultaten uit een Excel-bestand (geëxporteerd via Results.tsx)
 * Excel moet de volgende kolommen hebben: Tekst, Rang, Label, Cijfer, Theta, SE, Betrouwbaarheid
 */
export async function importResultsFromXLSX(file: File): Promise<{
  newTexts: number;
  assignmentTitle: string;
}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    
    reader.onload = async (e) => {
      try {
        const buffer = e.target?.result as ArrayBuffer;
        const ExcelJS = (await import('exceljs')).default;
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.load(buffer).catch(() => {
          throw new Error('Dit Excel-bestand kan niet worden geopend. Sla het op als .xlsx en probeer het opnieuw.');
        });
        
        // Lees eerste sheet
        const worksheet = workbook.worksheets[0];
        
        if (!worksheet) {
          throw new Error('Excel bestand bevat geen sheets');
        }

        const jsonData: Record<string, unknown>[] = [];
        const headers: string[] = [];
        
        worksheet.eachRow((row, rowNumber) => {
          if (rowNumber === 1) {
            // Header row
            row.eachCell((cell) => {
              headers.push(String(cell.value || ''));
            });
          } else {
            // Data rows
            const rowData: Record<string, unknown> = {};
            row.eachCell((cell, colNumber) => {
              const header = headers[colNumber - 1];
              if (header) {
                rowData[header] = cell.value;
              }
            });
            jsonData.push(rowData);
          }
        });
        
        if (jsonData.length === 0) {
          throw new Error('Excel bestand bevat geen data');
        }

        // Valideer kolommen
        const firstRow = jsonData[0];
        if (headers.includes('Groep') && !headers.includes('Cijfer')) {
          throw new Error('Dit is de uitslag van een eerste ronde, met groepen en zonder cijfers. Die kun je niet openen in de app. Open de back-up van de opdracht.');
        }
        const requiredColumns = ['Tekst', 'Rang', 'Label', 'Cijfer', 'Theta', 'SE', 'Betrouwbaarheid'];
        const missingColumns = requiredColumns.filter(col => !headers.includes(col));
        
        if (missingColumns.length > 0) {
          throw new Error(`Excel mist de volgende kolommen: ${missingColumns.join(', ')}`);
        }

        // Haal titel uit bestandsnaam (verwijder _resultaten.xlsx suffix)
        const assignmentTitle = file.name
          .replace(/_resultaten\.xlsx$/i, '')
          .replace(/\.xlsx$/i, '')
          .trim() || 'Geïmporteerde opdracht';

        // Check of assignment al bestaat
        const existing = await db.assignments
          .where('title')
          .equals(assignmentTitle)
          .first();

        let assignmentId: number;

        if (existing) {
          // Gebruik bestaande opdracht
          assignmentId = existing.id!;
          
          // Verwijder oude scores
          await db.scores.where('assignmentId').equals(assignmentId).delete();
        } else {
          // Maak nieuwe opdracht aan
          assignmentId = await db.assignments.add({
            title: assignmentTitle,
            genre: 'Geïmporteerd',
            createdAt: new Date(),
            updatedAt: new Date(),
          });
        }

        // Import teksten en scores
        let newTextsCount = 0;
        
        for (const row of jsonData) {
          const anonymizedName = String(row['Tekst'] || '').trim();
          const rank = parseInt(String(row['Rang'] || '0'));
          const label = String(row['Label'] || 'Gemiddeld').trim();
          const grade = parseFloat(String(row['Cijfer'] || '7').replace(',', '.'));
          const theta = parseFloat(String(row['Theta'] || '0').replace(',', '.'));
          const se = parseFloat(String(row['SE'] || '1').replace(',', '.'));
          const reliability = String(row['Betrouwbaarheid'] || 'Onvoldoende gegevens').trim();

          if (!anonymizedName) {
            console.warn('Rij overgeslagen: geen tekst naam', row);
            continue;
          }

          // Check of tekst al bestaat
          const existingText = await db.texts
            .where('assignmentId')
            .equals(assignmentId)
            .filter(t => t.anonymizedName === anonymizedName)
            .first();

          let textId: number;

          if (existingText) {
            textId = existingText.id!;
          } else {
            // Maak nieuwe tekst aan (zonder content)
            textId = await db.texts.add({
              assignmentId,
              originalFilename: anonymizedName,
              anonymizedName: anonymizedName,
              content: '',
              createdAt: new Date(),
            });
            newTextsCount++;
          }

          if (!row['Rang']) continue; // nog niet vergeleken: geen score

          // Voeg score toe
          await db.scores.add({
            assignmentId,
            textId,
            theta,
            standardError: se,
            rank,
            label,
            grade,
            reliability,
            calculatedAt: new Date(),
          });
        }

        resolve({
          newTexts: newTextsCount,
          assignmentTitle,
        });
      } catch (error) {
        reject(error);
      }
    };

    reader.onerror = () => reject(new Error('Fout bij lezen bestand'));
    reader.readAsArrayBuffer(file);
  });
}

