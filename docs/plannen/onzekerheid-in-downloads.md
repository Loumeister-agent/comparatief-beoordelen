# Onzekerheid overal bij de cijfers

**Nummer:** rest van PLAN-28 · **Moeite:** klein · **Stand:** grotendeels gebouwd

**Wat de docent merkt.** Ook in CSV staat dat cijfers bij weinig vergelijkingen alleen een richting geven. En je ziet het als twee cijfers te dicht bij elkaar liggen om iets te betekenen.

**Waarom.** Excel en de uitslag-pdf waarschuwen al onder gemiddeld 14 vergelijkingen, CSV niet. Een bestand gaat vaak verder dan het scherm. Dat verschil is gezien in de code.

**Waar in de code.** `gradeCaution` in `per-text.ts` levert de zin. `exportToCSV` in `export.ts` gebruikt die nog niet. De veeg om de stip in `ResultsTable.tsx` toont de onzekerheid op het scherm al.

**Afhankelijk van.** Niets.

**Valkuilen**
- Een extra regel boven de kopregel breekt het inlezen van CSV. Zet de waarschuwing in een eigen kolom achteraan.
- Zet de waarschuwing niet op het leerlingblad: daar staan alleen opmerkingen en eventueel het cijfer. `FeedbackDialog.tsx` is de plek om de docent te waarschuwen die het cijfer aanvinkt.
- Houd één norm: gebruik `gradeCaution` en maak geen tweede grens. Bij groepen zijn er geen cijfers; daar hoort `firstRoundNote` uit `export.ts`, zoals in Excel en pdf.
- Noem twee cijfers "te dicht bij elkaar" op basis van dezelfde veeg als op het scherm (één standaardfout, omgerekend naar cijfers in `ResultsTable.tsx`). Zet die omrekening dan op één gedeelde plek.
- Een marge in cijferpunten in Excel kan met dezelfde omrekening. Zeg erbij dat het een benadering is.

**Klaar als**
- CSV, Excel en pdf bij dezelfde opdracht dezelfde waarschuwing geven, met een test.
- De docent op het scherm ziet welke buren niet van elkaar te onderscheiden zijn, zonder dat de tabel voller wordt.
- Een opdracht met genoeg vergelijkingen de zin uit `gradeCaution` niet krijgt.
