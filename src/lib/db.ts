import Dexie, { Table } from 'dexie';
import { fromDataUrl } from './photos';

export interface Assignment {
  id?: number;
  title: string;
  genre: string;
  leerdoel?: string; // Optioneel leidraad voor beoordelaars
  afspraak?: string; // wat docenten na het bespreken voor een volgende keer afspraken
  names?: string[]; // uit een deelbestand zonder bestandsnamen: woorden om in getypte tekst af te dekken
  comparisonsPerText?: number; // keuze van de docent; ontbreekt bij oudere opdrachten, lees via perTextOf (per-text.ts)
  gradesShown?: boolean; // heeft cijfers laten zien; die verdwijnen daarna niet meer (keep-grades.ts)
  together?: boolean; // gedeeld met een collega: ieder doet een deel; false: toch alleen verder (ratersPlanned in per-text.ts)
  linkKey?: string; // geheim van wie de opdracht deelt en wie hem krijgt, voor "Stuur terug" als link (choices-link.ts)
  lastNumber?: number; // hoogste "Tekst N" die ooit is weggehaald: dat nummer komt niet terug
  practice?: boolean; // oefening met verzonnen teksten (practice.ts)
  numComparisons?: number; // staat nog in oude opdrachten en wordt niet gebruikt
  createdAt: Date;
  updatedAt: Date;
}

export interface Text {
  id?: number;
  assignmentId: number;
  content: string;
  contentHtml?: string; // HTML-opmaak uit .docx (vet, cursief, kopjes, lijsten)
  // Handgeschreven tekst: elk blad als jpeg. Geen tabel of index erbij, dus geen nieuwe schemaversie; in een bestand een data-URL.
  pages?: Blob[];
  originalFilename: string;
  anonymizedName: string;
  earlierNames?: string[]; // vervangen bestandsnamen en getypte namen (withEarlier in known-names.ts); gaan nooit naar een collega
  remarks?: TextRemark[]; // getypt in Leerlingfeedback (text-remarks.ts); ook zonder nieuwe schemaversie
  revision?: Revision; // herschreven versie, om oud en nieuw te vergelijken (revision.ts); ook zonder nieuwe schemaversie
  revisionRemoved?: number; // Revision.at van een weggehaalde versie: een ouder bestand zet die niet terug
  createdAt: Date;
}

/** Telt niet mee in de rangorde: daarom staan de versie en de keuzes hier en niet bij de teksten en oordelen */
export interface Revision {
  content: string;
  contentHtml?: string;
  pages?: Blob[];
  at: number; // toegevoegd; blijft gelijk in bestanden
  choices: RevisionChoice[];
}

export interface RevisionChoice {
  raterId: string;
  raterName?: string;
  better: 'old' | 'new' | 'equal';
  at: number;
}

/** Opmerking bij een tekst, los van een oordeel */
export interface TextRemark {
  id: string; // blijft gelijk bij aanpassen, ook in bestanden: twee docenten met dezelfde naam overschrijven elkaar niet
  raterId: string;
  raterName?: string;
  text: string; // leeg: gewist
  at: number; // laatst aangepast
  covered?: boolean; // kopie voor een collega met [naam]: het origineel van hetzelfde moment gaat voor
}

export interface Judgement {
  id?: number;
  assignmentId: number;
  textAId: number;
  textBId: number;
  winner: 'A' | 'B' | 'EQUAL';
  comment?: string; // Oude algemene opmerking (backwards compatibility)
  commentA?: string; // Opmerking specifiek voor tekst A
  commentB?: string; // Opmerking specifiek voor tekst B
  createdAt: Date;
  raterId?: string;
  raterName?: string;
  sessionId?: string;
  source?: 'human' | 'ai';
  supersedesJudgementId?: number;
  isFinal?: boolean;
  pairKey?: string; // "smallId-bigId" voor snellere queries
}

export interface Score {
  id?: number;
  assignmentId: number;
  textId: number;
  theta: number;
  standardError: number;
  rank: number;
  label: string;
  grade: number;
  reliability: string;
  calculatedAt: Date;
}

export interface PreviousFit {
  id?: number;
  assignmentId: number;
  results: { textId: number; rank: number; grade: number }[];
  calculatedAt: Date;
}

export interface Anchor {
  textId: number;
  grade: number;
}

/** Laagste en hoogste cijfer die de docent koos */
export interface GradeBand {
  low: number;
  high: number;
}

/** Keuze tussen een tekst uit deze klas en een uit een andere klas (class-link.ts); telt in geen enkele uitslag mee */
export interface BetweenChoice {
  a: string; // kenmerk van de tekst (marksOf): id's veranderen bij het terugzetten van een back-up
  b: string;
  winner: 'A' | 'B' | 'EQUAL';
  raterId: string;
  at: number;
}

export interface AssignmentMeta {
  assignmentId: number;
  judgementMode?: 'accumulate' | 'replace' | 'moderate';
  seRepeatThreshold?: number;
  gradeBase?: number;   // default 7; niet meer in te stellen, geldt zonder gradeBand
  gradeScale?: number;  // default 1.2; idem
  gradeMin?: number;    // default 1
  gradeMax?: number;    // default 10
  gradeBand?: GradeBand; // gaat voor gradeBase en gradeScale; ontbreekt zolang de docent niets kiest
  gradeRounding?: 0.1 | 0.5 | 1; // default 0.1 (round to 1 decimal)
  anchors?: Anchor[];   // ijkpunten: tekst X → vast cijfer Y
  between?: BetweenChoice[]; // staat bij allebei de klassen, zodat elke back-up compleet is
  lessonPoint?: string; // opmerking die de docent in het klasbeeld koos, namen al afgedekt
  lessonPointEdited?: boolean; // de docent paste de woorden zelf aan
}

/** Voorbeeld om in de klas te laten zien: een kopie met afgedekte namen, los van elke opdracht (examples.ts) */
export interface Example {
  key: string; // ook in het bestand, zodat hetzelfde voorbeeld niet dubbel binnenkomt
  content: string;
  contentHtml?: string;
  pages?: Blob[];
  why: string; // waarom het leerzaam is
  consent?: boolean; // werk van een leerling, die het goed vindt; ontbreekt bij een eigen tekst
  createdAt: Date;
}

export class AssessmentDB extends Dexie {
  assignments!: Table<Assignment, number>;
  texts!: Table<Text, number>;
  judgements!: Table<Judgement, number>;
  scores!: Table<Score, number>;
  previousFits!: Table<PreviousFit, number>;
  assignmentMeta!: Table<AssignmentMeta, number>;
  examples!: Table<Example, string>;

  constructor() {
    super('AssessmentDB');
    
    this.version(4).stores({
      assignments: '++id, title, createdAt',
      texts: '++id, assignmentId, anonymizedName',
      judgements: '++id, assignmentId, pairKey, textAId, textBId, raterId, supersedesJudgementId, createdAt',
      scores: '++id, assignmentId, textId, rank',
      previousFits: '++id, assignmentId, calculatedAt',
      assignmentMeta: 'assignmentId'
    }).upgrade(async tx => {
      // backfill judgements
      await tx.table('judgements').toCollection().modify((j: Judgement) => {
        if (!j.pairKey && typeof j.textAId === 'number' && typeof j.textBId === 'number') {
          const a = Math.min(j.textAId, j.textBId);
          const b = Math.max(j.textAId, j.textBId);
          j.pairKey = `${a}-${b}`;
        }
        if (j.source === undefined) j.source = 'human';
        if (j.isFinal === undefined) j.isFinal = false;
      });

      // ensure assignmentMeta
      const meta = tx.table('assignmentMeta');
      for (const a of await tx.table('assignments').toArray()) {
        if (!(await meta.get(a.id!))) {
          await meta.put({ assignmentId: a.id!, judgementMode: 'accumulate', seRepeatThreshold: 0.8 });
        }
      }
    });

    // Version 5: backfill grading defaults
    this.version(5).stores({
      assignments: '++id, title, createdAt',
      texts: '++id, assignmentId, anonymizedName',
      judgements: '++id, assignmentId, pairKey, textAId, textBId, raterId, supersedesJudgementId, createdAt',
      scores: '++id, assignmentId, textId, rank',
      previousFits: '++id, assignmentId, calculatedAt',
      assignmentMeta: 'assignmentId'
    }).upgrade(async tx => {
      await tx.table('assignmentMeta').toCollection().modify((meta: AssignmentMeta) => {
        if (meta.gradeBase === undefined) meta.gradeBase = 7;
        if (meta.gradeScale === undefined) meta.gradeScale = 1.2;
        if (meta.gradeMin === undefined) meta.gradeMin = 1;
        if (meta.gradeMax === undefined) meta.gradeMax = 10;
      });
    });

    // Version 6: add commentA and commentB fields
    this.version(6).stores({
      assignments: '++id, title, createdAt',
      texts: '++id, assignmentId, anonymizedName',
      judgements: '++id, assignmentId, pairKey, textAId, textBId, raterId, supersedesJudgementId, createdAt',
      scores: '++id, assignmentId, textId, rank',
      previousFits: '++id, assignmentId, calculatedAt',
      assignmentMeta: 'assignmentId'
    });

    // Version 7: add raterName field to judgements (team judgement support)
    this.version(7).stores({
      assignments: '++id, title, createdAt',
      texts: '++id, assignmentId, anonymizedName',
      judgements: '++id, assignmentId, pairKey, textAId, textBId, raterId, supersedesJudgementId, createdAt',
      scores: '++id, assignmentId, textId, rank',
      previousFits: '++id, assignmentId, calculatedAt',
      assignmentMeta: 'assignmentId'
    });

    // Version 8: add contentHtml field to texts (preserve Word document formatting)
    this.version(8).stores({
      assignments: '++id, title, createdAt',
      texts: '++id, assignmentId, anonymizedName',
      judgements: '++id, assignmentId, pairKey, textAId, textBId, raterId, supersedesJudgementId, createdAt',
      scores: '++id, assignmentId, textId, rank',
      previousFits: '++id, assignmentId, calculatedAt',
      assignmentMeta: 'assignmentId'
    });

    // Version 9: add anchors field to assignmentMeta (anchor-based grading, PLAN-6)
    this.version(9).stores({
      assignments: '++id, title, createdAt',
      texts: '++id, assignmentId, anonymizedName',
      judgements: '++id, assignmentId, pairKey, textAId, textBId, raterId, supersedesJudgementId, createdAt',
      scores: '++id, assignmentId, textId, rank',
      previousFits: '++id, assignmentId, calculatedAt',
      assignmentMeta: 'assignmentId'
    });

    // Version 10: voorbeeldmap. Alleen een tabel erbij; Dexie houdt de andere tabellen zoals ze in versie 9 staan
    this.version(10).stores({ examples: 'key' });

    // Een oudere versie van de app bewaart de bladen uit een deelbestand als data-URL
    this.table('texts').hook('reading', (text: Text) => {
      for (const t of [text, text?.revision]) {
        if (t?.pages?.some(p => typeof p === 'string')) t.pages = t.pages.map(p => typeof p === 'string' ? fromDataUrl(p) : p).filter(p => p !== null);
      }
      return text;
    });
  }
}

export const db = new AssessmentDB();
