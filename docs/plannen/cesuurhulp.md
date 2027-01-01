# Cesuurhulp: teksten rond een cijfergrens naast elkaar

**Nummer:** PLAN-30 · **Moeite:** klein tot middel · **Stand:** niet begonnen

**Wat de docent merkt.** Je kiest een grens, bijvoorbeeld 5,5. De app legt twee teksten rond die grens naast elkaar. Je leest ze en zet zo nodig een cijfer vast.

**Waarom.** Een grens stel je beter vast op de inhoud dan op een getal. Eigen inschatting: er is geen studie naar deze vorm gezocht. Andere grens dan 5,5 kunnen kiezen is nodig, want scholen verschillen.

**Waar in de code.** Openen vanuit `GradeLine.tsx` of `ResultsTable.tsx`. De teksten tonen met `compare/TextPair.tsx`, het cijfer vastzetten met de bestaande `AnchorDialog.tsx` en `saveAnchor` in `use-results-data.ts`.

**Afhankelijk van.** Niets.

**Valkuilen**
- Werkt alleen met cijfers, dus meestal vanaf gemiddeld 10 vergelijkingen per tekst (`GRADES_FROM`). Het voorstel is 7: veel docenten zien dit dus nooit. Toon de knop dan niet.
- Juist rond een grens is de plek onzeker. Toon die onzekerheid, en noem geen tekst "voldoende".
- Gebruik het getoonde cijfer: geijkt als er vaste cijfers zijn, na afronding.
- Een vast cijfer verschuift ook andere cijfers. Zeg dat vóór het vastzetten.

**Klaar als**
- De docent de grens kiest en de app zelf geen cijfer wijzigt.
- Teksten zonder uitslag (`hasResult` is onwaar) en opdrachten met groepen goed gaan.
- Een test de keuze van teksten rond de grens dekt, ook met afronding en vaste cijfers.
