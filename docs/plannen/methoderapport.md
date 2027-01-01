# Methoderapport: hoe kwam deze uitslag tot stand?

**Nummer:** PLAN-29 · **Moeite:** klein tot middel · **Stand:** niet begonnen

**Wat de docent merkt.** Met één knop download je een bladzijde voor je sectie of archief: hoeveel teksten, keuzes en beoordelaars, wat is besproken, en hoe zeker de uitslag is.

**Waarom.** Een docent moet een cijfer kunnen uitleggen. Eigen inschatting: er is geen docent die erom vroeg.

**Waar in de code.** Een functie naast `exportToPDF` in `export.ts`, met `pdf-doc.ts`. De meeste gegevens staan al in `use-results-data.ts`: `raterAnalysis` (leeg bij alleen werken), `anchors`, `gradingConfig`, `connected`. De afronding staat in `assignmentMeta.gradeRounding`. De status komt uit `reliability-status.ts`. De knop hoort onder **Meer** op de resultatenpagina.

**Afhankelijk van.** Handig na [onzekerheid in downloads](onzekerheid-in-downloads.md), want het deelt de waarschuwing.

**Valkuilen**
- Geef het split-half-getal geen hoofdrol: slimme paarkeuze kan het te gunstig maken ([bron](../onderzoek/vergelijken-en-leren.md#betrouwbaarheid)).
- Bij een eerste ronde zijn er groepen en geen cijfers. Het rapport volgt dat.
- Namen van leerlingen zijn niet nodig. Namen van collega's alleen als de docent dat kiest.
- Schrijf gewone taal; theta en infit horen hooguit in een bijlage.

**Klaar als**
- Het rapport op één bladzijde past en klopt voor alleen werken, samenwerken, groepen, cijfers en vaste cijfers.
- Getallen gelijk zijn aan die op het scherm, met een test.
