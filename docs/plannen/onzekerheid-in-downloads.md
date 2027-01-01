# Onzekerheid overal bij de cijfers

**Nummer:** rest van PLAN-28 · **Moeite:** klein · **Stand:** grotendeels gebouwd

**Wat de docent merkt.** Ook in CSV staat dat cijfers bij weinig vergelijkingen alleen een richting geven. En je ziet het als twee cijfers te dicht bij elkaar liggen om iets te betekenen.

**Waarom.** Excel en de uitslag-pdf waarschuwen al onder gemiddeld 14 vergelijkingen, CSV niet. Een bestand gaat vaak verder dan het scherm. Dat verschil is gezien in de code.

**Waar in de code.** `gradeCaution` in `per-text.ts` levert de zin. `exportToCSV` in `export.ts` gebruikt die nog niet. De veeg om de stip in `ResultsTable.tsx` toont de onzekerheid op het scherm al.

**Afhankelijk van.** Niets.

**Valkuilen**
- Een extra regel boven de kopregel breekt het inlezen van CSV. Zet de waarschuwing in een eigen kolom achteraan.
- Zet de waarschuwing niet op het leerlingblad: daar staan alleen opmerkingen en eventueel het cijfer. `FeedbackDialog.tsx` is de plek om de docent te waarschuwen die het cijfer aanvinkt.
- Houd één norm: gebruik `gradeCaution` en maak geen tweede grens.

**Klaar als**
- CSV, Excel en pdf bij dezelfde opdracht dezelfde waarschuwing geven, met een test.
- Een opdracht met genoeg vergelijkingen geen waarschuwing krijgt.
