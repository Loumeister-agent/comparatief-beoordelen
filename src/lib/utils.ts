import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Canonical key for a text pair: "smallId-bigId" */
export function pairKey(a: number, b: number): string {
  return `${Math.min(a, b)}-${Math.max(a, b)}`;
}

/**
 * Kendall's tau-b: rangcorrelatie tussen twee ranglijsten
 * Retourneert waarde tussen -1 en 1 (1 = perfecte overeenkomst)
 */
export function kendallTau(ranks1: number[], ranks2: number[]): number {
  const n = ranks1.length;
  if (n !== ranks2.length || n < 2) return 0;
  
  let concordant = 0;
  let discordant = 0;
  
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const sign1 = Math.sign(ranks1[i] - ranks1[j]);
      const sign2 = Math.sign(ranks2[i] - ranks2[j]);
      
      if (sign1 === sign2 && sign1 !== 0) concordant++;
      else if (sign1 !== 0 && sign2 !== 0) discordant++;
    }
  }
  
  const total = concordant + discordant;
  return total === 0 ? 0 : (concordant - discordant) / total;
}

/** Cijfer met één decimaal en een komma, voor op het scherm */
export function formatGrade(grade: number): string {
  return grade.toFixed(1).replace(".", ",");
}

/** Afgerond op 0,1, 0,5 of 1 */
export const roundTo = (grade: number, step: number) => Math.round(grade * (1 / step)) / (1 / step);

/** Getypt getal met een komma of een punt; NaN als het geen getal is */
export function parseDecimal(input: string): number {
  const typed = input.trim();
  return /^\d+([.,]\d+)?$/.test(typed) ? Number(typed.replace(",", ".")) : NaN;
}

/** Achter elke naam: een tekst van meerdere foto's heet "a.jpg, b.jpg" */
export const FILE_EXTENSIONS = /\.(docx?|txt|jpe?g|png|pdf)(?=, |$)/gi;

/** Door de docent getypt (NameSheets, Leerlingbeheer) in plaats van de naam van een bestand: dan is er geen extensie */
export const isTypedName = (fileName?: string) => !!fileName && fileName.replace(FILE_EXTENSIONS, '') === fileName;

/** Bestandsnaam zonder .docx; leeg als die niets toevoegt aan de naam van de tekst */
export function fileNameOf(text: { originalFilename?: string; anonymizedName: string }): string {
  const name = (text.originalFilename ?? '').replace(FILE_EXTENSIONS, '');
  return name === text.anonymizedName ? '' : name;
}

/** Op naam, met Tekst 2 voor Tekst 10 */
export const byName = <T extends { anonymizedName: string }>(rows: T[]): T[] =>
  [...rows].sort((a, b) => a.anonymizedName.localeCompare(b.anonymizedName, "nl", { numeric: true }));

/** Teller op het start- en vergelijkscherm, bijvoorbeeld "8 van ca. 15 vergelijkingen" */
export const comparisonCount = (done: number, expected: number) =>
  `${done < expected ? `${done} van ca. ${expected}` : done} ${Math.max(done, expected) === 1 ? "vergelijking" : "vergelijkingen"}`;
