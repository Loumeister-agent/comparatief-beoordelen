# Nu herschrijven op het leerlingblad

**Nummer:** PLAN-32 · **Moeite:** klein · **Stand:** niet begonnen

**Wat de docent merkt.** Bij **Leerlingfeedback** kun je kiezen voor "Nu herschrijven". Op het blad staat dan: "Kies één opmerking. Herschrijf één zin. Wat heb je veranderd, en waarom?"

**Waarom.** In een kleine Nederlandse studie waren betekenisvolle revisies zeldzaam en maakte vrijwel niemand uit zichzelf een actieplan ([bron](../onderzoek/vergelijken-en-leren.md#leren-door-vergelijken-en-reviseren)). Dat deze opdracht helpt, is een eigen inschatting.

**Waar in de code.** Een keuze in `FeedbackDialog.tsx`, doorgegeven via `use-results-data.ts` aan `exportFeedbackPDF` in `export.ts`. Daar staan nu "Mijn volgende stap" en drie schrijflijnen.

**Afhankelijk van.** Niets.

**Valkuilen**
- "Mijn volgende stap" blijft de standaard; de docent hoeft niets te kiezen.
- Meer schrijflijnen kunnen over de paginarand vallen. Reken de hoogte mee vóór `nextPage`.
- Op het blad staan nooit label, rang, percentage of groep, ook niet in andere woorden.

**Klaar als**
- De standaard-pdf niet verandert.
- Beide vormen bekeken zijn met één korte en met veel lange opmerkingen.
