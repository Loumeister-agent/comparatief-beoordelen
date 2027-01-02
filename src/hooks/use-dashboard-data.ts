// src/hooks/use-dashboard-data.ts
// Data loading, CRUD operations, and file import for the Dashboard page.

import { useEffect, useState, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { db, Assignment } from "@/lib/db";
import { importCSV, importResultsFromXLSX, exportTextsOnly } from "@/lib/exportImport";
import { BACKUP_TOAST, countNotBackedUp, saveToFile } from "@/lib/backup";
import { startPractice } from "@/lib/practice";
import { keepWork } from "@/lib/keep-storage";
import { isConnected } from "@/lib/graph";
import { perTextOf, ratersPlanned } from "@/lib/per-text";
import { getProgress, getReliabilityStatus, whatHelps } from "@/lib/reliability-status";
import { assignmentNameKey, currentName, raterIdFor, senderKey } from "@/lib/rater-id";
import { countUniqueRaters } from "@/lib/rater-analysis";
import { clashKey, isReceived, openDataset, SEND_BACK_TOAST, beforeImport } from "@/lib/shared-file";
import { isStorageFull, STORAGE_FULL_TOAST } from "@/lib/photos";
import { forgetReceived } from '@/lib/received';
import { addAnswer, forgetReply, hasLink, revokeLinks, sendsItself, type Answer } from '@/lib/share-link';
import { examplesOpenedToast, openExamplesFile } from "@/lib/examples";
import { useToast } from "@/hooks/use-toast";
import type { Shared } from "@/components/dashboard/ShareDialog";

export interface AssignmentStats {
  texts: number;
  judgements: number;
  expected: number; // hetzelfde totaal als op het vergelijkscherm
  reliableTexts: number;
  isDone: boolean;
  canContinue: boolean; // deze beoordelaar heeft nog paren die helpen
  shareDone: boolean; // bij samen beoordelen: het eigen deel is klaar
  hasOwn: boolean; // en gaf zelf al oordelen
  choseRevision: boolean; // en koos tussen oud en nieuw: ook dat kan terug naar een collega
  help: string; // wat nog helpt als je klaar bent
  raterCount: number;
  notBackedUp: number; // keuzes die nog in geen bestand staan
  lastJudged: number; // tijd van de laatste vergelijking, 0: geen
}

function importSummary(result: { assignmentTitle: string; newTexts: number; newJudgements: number; newComments?: number; newRemarks?: number; newRevisions?: number; newBetween?: number; isNew?: boolean; comparisons?: number; agreement?: 'added' | 'skipped'; isConnected: boolean }) {
  const { newTexts, newJudgements, newComments, comparisons } = result;
  const texts = `${newTexts} ${newTexts === 1 ? 'tekst' : 'teksten'}`;
  // Een teruggezette opdracht: hetzelfde getal als op de kaart, zonder de keuzes die later zijn herzien
  const judgements = result.isNew ? `${comparisons} ${comparisons === 1 ? 'vergelijking' : 'vergelijkingen'}` : `${newJudgements} ${newJudgements === 1 ? 'oordeel' : 'oordelen'}`;
  const parts = [
    newTexts ? `${texts} en ${judgements} toegevoegd.` : newJudgements ? `${judgements} toegevoegd.` : '',
    newComments ? `Opmerkingen toegevoegd bij ${newComments} ${newComments === 1 ? 'oordeel' : 'oordelen'}.` : '',
    result.newRemarks ? `Bij ${result.newRemarks} ${result.newRemarks === 1 ? 'tekst' : 'teksten'} een losse opmerking toegevoegd.` : '',
    result.newBetween ? `${result.newBetween} ${result.newBetween === 1 ? 'keuze' : 'keuzes'} tussen twee klassen toegevoegd.` : '',
    result.newRevisions ? `Oud en nieuw bijgewerkt bij ${result.newRevisions} ${result.newRevisions === 1 ? 'tekst' : 'teksten'}.` : '',
    result.agreement === 'added' ? 'De afspraak uit het bestand is overgenomen.' : '',
  ].filter(Boolean);
  const summary = `${result.assignmentTitle}: ${parts.join(' ') || 'alles stond er al.'}`;
  return result.isConnected ? summary : `${summary} Vergelijk nog een paar teksten voor een volledige rangorde.`;
}

/** Losse opmerkingen uit Leerlingfeedback gaan mee met delen; dat zeggen we vooraf */
export const hasRemarks = async (assignmentId: number) =>
  await db.texts.where('assignmentId').equals(assignmentId).filter(t => !!t.remarks?.some(r => r.text.trim())).count() > 0;

export function useDashboardData() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [assignments, setAssignments] = useState<Assignment[] | null>(null); // null: nog niet gelezen
  const [stats, setStats] = useState<Map<number, AssignmentStats>>(new Map());
  const [importing, setImporting] = useState(false);
  const [shared, setShared] = useState<Shared | null>(null); // net gedeeld: het bericht voor de collega staat open

  const loadAssignments = useCallback(async () => {
    const allAssignments = await db.assignments.orderBy('createdAt').reverse().toArray();
    const statsMap = new Map<number, AssignmentStats>();
    try {
      for (const assign of allAssignments) {
        const textsData = await db.texts.where('assignmentId').equals(assign.id!).toArray();
        const allJudgements = await db.judgements.where('assignmentId').equals(assign.id!).toArray();
        // Zelfde telling als het vergelijk- en resultatenscherm
        const raterId = raterIdFor(currentName(assign.id));
        const perText = perTextOf(assign, textsData.length);
        const { counted, counts, open, expected, shareDone } = getProgress(textsData, allJudgements, raterId, perText, ratersPlanned(assign, textsData.length));
        const isDone = getReliabilityStatus(counts, isConnected(textsData, counted), perText) === 'reliable';

        statsMap.set(assign.id!, {
          texts: textsData.length,
          judgements: counted.length,
          expected,
          canContinue: open.length > 0 && !shareDone,
          shareDone,
          hasOwn: allJudgements.some(j => j.raterId === raterId && !j.isFinal),
          choseRevision: textsData.some(t => t.revision?.choices.some(c => c.raterId === raterId)),
          help: whatHelps(textsData, allJudgements, raterId, isReceived(assign.id!), perText, assign.together, sendsItself(assign.id!) || hasLink(assign.id!)).text,
          reliableTexts: isDone ? counts.length : counts.filter(c => c >= perText).length,
          isDone,
          notBackedUp: assign.practice ? 0 : await countNotBackedUp(assign.id!),
          raterCount: countUniqueRaters(allJudgements.filter(j => !j.isFinal)),
          lastJudged: allJudgements.reduce((last, j) => Math.max(last, +j.createdAt || 0), 0),
        });
      }
    } finally {
      // Samen, anders verspringen de kaarten van 'Nog bezig' naar 'Klaar'; na een leesfout blijft staan wat al bekend was
      setStats(known => new Map([...known, ...statsMap]));
      setAssignments(allAssignments);
    }
  }, []);

  useEffect(() => {
    loadAssignments().catch((error) => {
      console.error('Load assignments error:', error);
      setAssignments(prev => prev ?? []);
      toast({ title: 'Je opdrachten konden niet worden gelezen', description: 'Ze zijn niet verwijderd. Laad de pagina opnieuw.', variant: 'destructive', duration: Infinity });
    });
  }, [loadAssignments, toast]);

  // ─── CRUD ───

  const handleEdit = useCallback(async (assignmentId: number, newTitle: string) => {
    try {
      await db.assignments.update(assignmentId, { title: newTitle, updatedAt: new Date() });
      toast({ title: 'Titel aangepast', description: `Titel is bijgewerkt naar "${newTitle}"` });
      await loadAssignments();
    } catch (error) {
      console.error('Update error:', error);
      toast({ title: 'Fout bij opslaan', variant: 'destructive' });
    }
  }, [toast, loadAssignments]);

  const handleExport = useCallback(async (assignmentId: number) => {
    try {
      await saveToFile(assignmentId);
      toast(BACKUP_TOAST);
      await loadAssignments();
    } catch (error) {
      console.error('Export error:', error);
      toast({ title: 'Back-up maken mislukt', variant: 'destructive' });
    }
  }, [toast, loadAssignments]);

  const handlePractice = useCallback(async () => {
    try {
      navigate(`/compare/${await startPractice()}`);
    } catch (error) {
      console.error('Practice error:', error);
      toast(isStorageFull(error) ? STORAGE_FULL_TOAST : { title: 'Oefening klaarzetten mislukt', variant: 'destructive' });
    }
  }, [navigate, toast]);

  const handleSendBack = useCallback(async (assignmentId: number) => {
    try {
      await saveToFile(assignmentId, { settings: false });
      toast(SEND_BACK_TOAST);
      await loadAssignments();
    } catch (error) {
      console.error('Send back error:', error);
      toast({ title: 'Bestand maken mislukt', variant: 'destructive' });
    }
  }, [toast, loadAssignments]);

  /** In de oefening is er geen deel: de voorbeeldkeuzes gaan niet mee */
  const markTogether = useCallback(async (assignmentId: number) => {
    if (!(await db.assignments.get(assignmentId))?.practice) await db.assignments.update(assignmentId, { together: true });
    await loadAssignments();
  }, [loadAssignments]);

  const handleShare = useCallback(async (assignmentId: number) => {
    try {
      const file = await exportTextsOnly(assignmentId);
      const { title } = (await db.assignments.get(assignmentId))!;
      setShared({ title, file, remarks: await hasRemarks(assignmentId) });
      await markTogether(assignmentId);
    } catch (error) {
      console.error('Share error:', error);
      toast({ title: 'Bestand maken mislukt', variant: 'destructive' });
    }
  }, [toast, markTogether]);

  const handleDuplicate = useCallback(async (id: number, title: string) => {
    try {
      const original = await db.assignments.get(id);
      const texts = await db.texts.where('assignmentId').equals(id).toArray();
      const newId = await db.transaction('rw', db.assignments, db.texts, async () => {
        const assignmentId = await db.assignments.add({
          title: `${title} (kopie)`,
          genre: original?.genre ?? '',
          leerdoel: original?.leerdoel,
          names: original?.names,
          comparisonsPerText: original?.comparisonsPerText,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
        for (const text of texts) {
          await db.texts.add({
            assignmentId: assignmentId as number,
            content: text.content,
            contentHtml: text.contentHtml,
            pages: text.pages,
            originalFilename: text.originalFilename,
            earlierNames: text.earlierNames,
            anonymizedName: text.anonymizedName,
            createdAt: new Date(),
          });
        }
        return assignmentId;
      });
      toast({ title: 'Opdracht gekopieerd', description: `"${title} (kopie)" is aangemaakt met ${texts.length} teksten` });
      void newId;
      await loadAssignments();
    } catch (error) {
      console.error('Duplicate error:', error);
      toast(isStorageFull(error) ? STORAGE_FULL_TOAST : { title: 'Fout bij kopiëren', variant: 'destructive' });
    }
  }, [toast, loadAssignments]);

  const handleDelete = useCallback(async (id: number, title: string) => {
    if (!confirm(`Weet je zeker dat je "${title}" wilt verwijderen?`)) return;
    try {
      await db.texts.where('assignmentId').equals(id).delete();
      await db.judgements.where('assignmentId').equals(id).delete();
      await db.scores.where('assignmentId').equals(id).delete();
      await db.assignments.delete(id);
      // Ook het lespunt en de instellingen, en wat eerder verwijderde opdrachten achterlieten
      await db.assignmentMeta.where('assignmentId').noneOf(await db.assignments.toCollection().primaryKeys()).delete();
      for (const key of [clashKey(id), senderKey(id), assignmentNameKey(id)]) localStorage.removeItem(key); // hier staan namen in
      forgetReceived(id);
      forgetReply(id);
      void revokeLinks(id); // de teksten hoeven dan ook niet meer online te staan
      toast({ title: 'Opdracht verwijderd', description: `"${title}" is verwijderd` });
      await loadAssignments();
    } catch (error) {
      console.error('Delete error:', error);
      toast({ title: 'Fout bij verwijderen', variant: 'destructive' });
    }
  }, [toast, loadAssignments]);

  // ─── Import ───

  /** into: oordelen uit een link, voor een opdracht die hier al staat */
  const openFile = useCallback(async (file: File, into?: number): Promise<boolean | void> => {
    setImporting(true);
    try {
      const fileName = file.name.toLowerCase();

      if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls')) {
        const result = await beforeImport(() => importResultsFromXLSX(file));
        void keepWork();
        toast({ title: 'Excel-bestand geopend', description: `${result.assignmentTitle}: ${result.newTexts} teksten toegevoegd` });
      } else if (fileName.endsWith('.csv')) {
        const result = await beforeImport(() => importCSV(file));
        void keepWork();
        toast({ title: 'Bestand geopend', description: importSummary(result) });
      } else if (fileName.endsWith('.json')) {
        const examples = into ? null : await openExamplesFile(await file.text());
        if (examples) {
          toast(examplesOpenedToast(examples));
          navigate('/voorbeelden');
          return;
        }
        const { result, compareId } = await openDataset(file, into);
        const separate = result.sameTitle ? ' Er stond al een opdracht met deze titel, maar met andere teksten. Dit is een aparte opdracht geworden.' : '';
        const photos = result.photosMissing ? ` Let op: bij ${result.photosMissing} ${result.photosMissing === 1 ? 'tekst' : 'teksten'} ontbreken foto's, want die waren in dit bestand niet te lezen. Vraag om een nieuw bestand.` : '';
        const replaced = result.revisionsReplaced ? ` Bij ${result.revisionsReplaced} ${result.revisionsReplaced === 1 ? 'tekst' : 'teksten'} stond in het bestand een latere nieuwe versie. De keuzes bij de vorige zijn vervallen.` : '';
        const differ = result.otherNames;
        const listed = differ.length > 6 ? [...differ.slice(0, 5), `${differ.length - 5} andere teksten`] : differ;
        const which = listed.join(', ').replace(/, ([^,]*)$/, ' en $1');
        const otherNames = differ.length ? ` Bij ${which} staat in het bestand een andere naam. De naam die hier staat, is gebleven. Aanpassen kan onder "Meer" bij "Leerlingbeheer".` : '';
        void keepWork();
        if (compareId) {
          if (separate || photos || replaced || otherNames) toast({ title: photos ? "Niet alle foto's zijn geopend" : separate ? 'Aparte opdracht gemaakt' : replaced ? 'Er is een latere nieuwe versie' : 'In het bestand staan andere namen', description: (separate + photos + replaced + otherNames).trim(), duration: 15000 });
          navigate(result.newRevisions ? `/oud-nieuw/${compareId}` : `/compare/${compareId}`);
          return;
        }
        const kept = otherNames
          + (result.revisionsSkipped ? ` Bij ${result.revisionsSkipped} ${result.revisionsSkipped === 1 ? 'tekst' : 'teksten'} staat hier al een latere nieuwe versie. Die blijft staan.` : '')
          + replaced
          + (result.revisionsRemoved ? ` Bij ${result.revisionsRemoved} ${result.revisionsRemoved === 1 ? 'tekst' : 'teksten'} haalde je de nieuwe versie weg. Die is niet teruggezet.` : '')
          + (result.agreement === 'skipped' ? ' In het bestand staat een andere afspraak. Die is niet overgenomen; jouw afspraak blijft staan.' : '')
          + (result.lessonPointSkipped ? ' Het lespunt uit het bestand is niet overgenomen. Je kiest het zelf in het klasbeeld.' : '')
          + (result.settingsSkipped ? ' De cijferberekening die deze opdracht al had, blijft gelden; die uit het bestand is niet overgenomen. Wil je die uit het bestand? Maak eerst een back-up, verwijder dan de opdracht, open dit bestand opnieuw en daarna je back-up.'
          : result.settingsMissing ? ' Dit bestand bevat geen cijferinstellingen, dus de standaardcijfers gelden. Had je eigen instellingen of vaste cijfers, stel die dan opnieuw in.' : '');
        const { notCounted, replacedFinals } = result;
        const merged = (notCounted && !result.isNew ? ` Van de toegevoegde oordelen ${notCounted === 1 ? 'telt er 1' : `tellen er ${notCounted}`} niet mee voor de rangorde: over dat paar is er een eindoordeel of een nieuwer oordeel van dezelfde docent.` : '')
          + (replacedFinals ? ` Let op: bij ${replacedFinals} ${replacedFinals === 1 ? 'paar' : 'paren'} vervangt een later eindoordeel uit dit bestand het eindoordeel dat er stond. Je wijzigt het bij de resultaten, onder Bespreek meningsverschillen.` : '');
        const { pairs, names } = result.sameName;
        if (pairs > 0) {
          const clash = `Bij ${pairs} ${pairs === 1 ? 'paar' : 'paren'} stond al een oordeel onder de naam ${names.join(', ')}. Per naam telt alleen het nieuwste. Was dit een andere docent? Dan telt nu maar één van jullie bij ${pairs === 1 ? 'dat paar' : 'die paren'}. Spreek voortaan ieder een andere naam af; al gegeven oordelen verandert dat niet.`;
          // De melding verdwijnt bij de volgende; het resultatenscherm toont haar daarom ook
          const earlier = localStorage.getItem(clashKey(result.assignmentId));
          localStorage.setItem(clashKey(result.assignmentId), earlier ? `${earlier} ${clash}` : clash);
          toast({
            title: 'Let op: niet alle oordelen tellen mee',
            description: `${importSummary(result)}${photos}${merged}${separate}${kept} ${clash}`,
            variant: 'destructive',
            duration: Infinity,
          });
        } else {
          toast({ title: into ? 'Oordelen toegevoegd' : 'Bestand geopend', description: importSummary(result) + photos + merged + separate + kept, duration: replacedFinals || photos ? Infinity : merged || separate || kept ? 15000 : undefined });
        }
      } else {
        if (/\.hei[cf]$/.test(fileName)) {
          toast({ title: 'Deze foto is HEIC', description: 'Sla hem op als jpg en kies hem bij Nieuwe opdracht.', variant: 'destructive', duration: 15000 });
          return;
        }
        if (/\.(jpe?g|png|pdf|docx?|txt)$/.test(fileName)) {
          toast({ title: 'Dit bestand hoort bij Nieuwe opdracht', description: "Klik op 'Nieuwe opdracht' en kies daar je foto's, pdf's of Word-bestanden. 'Bestand openen' is voor een back-up of een bestand van een collega.", variant: 'destructive', duration: 15000 });
          return;
        }
        throw new Error('Ongeldig bestandsformaat. Gebruik .xlsx, .csv of .json');
      }

      await loadAssignments();
      return true;
    } catch (error) {
      console.error('Import error:', error);
      toast(isStorageFull(error) ? STORAGE_FULL_TOAST : { title: into ? 'Toevoegen mislukt' : 'Bestand openen mislukt', description: file.size === 0 || error instanceof SyntaxError ? 'Dit bestand is leeg of beschadigd. Vraag om een nieuw bestand of kies een ander.' : error instanceof Error ? error.message : 'Ongeldig bestandsformaat', variant: 'destructive' });
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }, [toast, loadAssignments, navigate]);

  const handleAddAnswer = useCallback(async (assignmentId: number, answer: Answer) => {
    try {
      await addAnswer(assignmentId, answer, file => openFile(file, assignmentId));
      if (!answer.fresh.length) toast({ title: 'Opmerkingen toegevoegd', description: `Van ${answer.names}.` });
      await loadAssignments();
    } catch (error) {
      console.error('Add answer error:', error);
      toast({ title: 'Toevoegen mislukt', description: 'Er is niets kwijt. Laad de pagina opnieuw en probeer het nog eens.', variant: 'destructive' });
    }
  }, [openFile, loadAssignments, toast]);

  const handleImport = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) await openFile(file);
  }, [openFile]);

  return {
    assignments,
    stats,
    importing,
    fileInputRef,
    loadAssignments,
    handleEdit,
    handleExport,
    handleShare,
    shared,
    closeShared: () => setShared(null),
    handleSendBack,
    handlePractice,
    handleDelete,
    handleDuplicate,
    handleImport,
    openFile,
    markTogether,
    handleAddAnswer,
  };
}
