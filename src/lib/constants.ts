// src/lib/constants.ts
// Hoe vaak elke tekst wordt vergeleken kiest de docent per opdracht: zie per-text.ts

// Standaardfout: alleen voor de paarkeuze en als diagnose, niet om te bepalen of er genoeg vergeleken is
export const SE_RELIABLE = 0.75;
export const SE_REPEAT   = 1.00;    // >1.00: extra prioriteit / herhaal oké
export const DEFAULT_BATCH_SIZE = 8;

// Controle bij het uploaden (preflight.ts)
/** Een tekst is opvallend kort onder dit deel van de mediane lengte (in woorden) */
export const SHORT_TEXT_RATIO = 1 / 3;
/** Twee teksten zijn mogelijk dubbel bij dit aandeel gedeelde reeksen van vijf woorden */
export const NEAR_DUPLICATE_OVERLAP = 0.8;
/** Een bestand met een afbeelding en minder woorden dan dit geldt als foto of scan */
export const SCAN_MAX_WORDS = 20;

/** Bestandsnaam van een leerling die later met de hand is toegevoegd */
export const ADDED_BY_HAND = 'Handmatig toegevoegd';

// Vergelijkscherm
/** Zo lang (ms) staat de krul op het gekozen blad voordat het volgende paar komt */
export const MARK_MS = 600;

/** Topgroep en Ondergemiddeld: zoveel standaardafwijkingen van het gemiddelde (buitenste 10% van een normale verdeling) */
export const LABEL_OUTER_SD = 1.28;

/** Kleinste spreiding voor die grens: bij cijfers vlak bij elkaar is een tiende verschil nog geen topgroep */
export const LABEL_MIN_SPREAD = 0.5;
