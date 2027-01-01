# Een passage aanwijzen bij een opmerking

**Nummer:** PLAN-34 · **Moeite:** middel · **Stand:** niet begonnen

**Wat de docent merkt.** Je selecteert een zin en typt je opmerking erbij. Op het leerlingblad staat de zin boven de opmerking.

**Waarom.** "Sterk argument" zegt meer als de leerling ziet welk argument. Eigen inschatting; niet apart onderzocht.

**Waar in de code.** Selecteren in `compare/TextCard.tsx`, opslaan naast `commentA` en `commentB` op `Judgement` (`db.ts`), tonen in `exportFeedbackPDF`.

**Afhankelijk van.** Niets.

**Valkuilen**
- Bij foto's en papier is er geen tekst om te selecteren. Het gewone opmerkingveld blijft dus de basis.
- Bewaar het citaat zelf, geen positie: Word-opmaak (`contentHtml`) en afgedekte namen verschuiven posities.
- Een citaat kan een naam bevatten en maakt een leerling herkenbaar. Het klasbeeld toont daarom geen citaten.
- Selecteren op een telefoon botst met vegen tussen de bladen in `TextPair.tsx`.
- "Stuur terug" als link neemt geen opmerkingen mee, dus ook geen citaten. Opent de docent later het bestand, dan vult `importDataset` alleen `comment`, `commentA` en `commentB` aan. Neem het citaat daar mee.

**Klaar als**
- Opmerkingen zonder passage precies zo werken als daarvoor, ook uit oude back-ups.
- Het op laptop en telefoon werkt zonder het kiezen te vertragen.
