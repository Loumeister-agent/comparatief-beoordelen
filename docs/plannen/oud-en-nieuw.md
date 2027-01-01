# Oud en nieuw: is de herschreven versie beter?

**Nummer:** PLAN-31 · **Moeite:** middel tot groot · **Stand:** niet begonnen

**Wat de docent merkt.** Na een herschrijfronde zie je per leerling beide versies naast elkaar, zonder te weten welke de nieuwe is. Je kiest de betere. Daarna zie je bij wie de nieuwe versie de voorkeur kreeg.

**Waarom.** Cijfers uit twee rondes tonen geen vooruitgang, want ze zijn relatief. Een directe keuze geeft wel een richting. No More Marking zet beide versies op één schaal ([bron](../onderzoek/vergelijken-en-leren.md#wat-andere-platforms-doen)); deze lichtere vorm is een eigen inschatting.

**Waar in de code.** Een koppeling tussen twee teksten op `Text` (`db.ts`), koppelen bij `Upload.tsx`, en een eigen pagina met `TextPair`. De volgorde links en rechts kan via `display-order.ts`.

**Afhankelijk van.** Zinvoller na [nu herschrijven](nu-herschrijven.md): zonder concrete opdracht reviseren leerlingen weinig.

**Valkuilen**
- Koppelen op naam gaat mis bij twee leerlingen met dezelfde naam of bij "Tekst 3". Laat de docent de koppeling nakijken.
- Houd deze keuzes buiten `judgements` van de gewone opdracht: ze mogen de rangorde niet veranderen.
- Een klas van 28 kost 28 extra keuzes. Zeg dat vooraf.
- `TextCard` toont "Tekst 31", en een later toegevoegde tekst heeft een hoger nummer. Geef hier beide versies een neutrale naam. Lengte blijft een aanwijzing die je niet kunt wegnemen.
- `importDataset` geeft elke tekst een nieuw id. Zet de koppeling daar om, anders wijst ze na het terugzetten naar een andere leerling. `handleDuplicate` in `use-dashboard-data.ts` kopieert alleen benoemde velden.
- Keuzes buiten `judgements` zitten nog in geen back-up. Breid `DatasetExport` uit.
- Eén keuze van één docent is een voorkeur, geen bewijs van groei of van het effect van een les.

**Klaar als**
- De docent pas na de laatste keuze ziet welke versie de nieuwe was.
- De uitslag van de oorspronkelijke opdracht niet verandert, met een test.
- Koppeling en keuzes een back-up en terugzetten overleven, met een test.
- Nergens een groeicijfer staat.
