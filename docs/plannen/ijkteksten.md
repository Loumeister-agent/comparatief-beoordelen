# IJkteksten die meetellen in een volgende opdracht

**Nummer:** PLAN-27 · **Moeite:** groot · **Stand:** niet begonnen; de voorbeeldmap is de eerste stap

**Wat de docent merkt.** De sectie bewaart een paar teksten met een afgesproken cijfer. Die doen mee in een nieuwe opdracht, zodat je nieuwe klas langs dezelfde afspraak ligt.

**Waarom.** Nu is elk cijfer relatief: de gemiddelde tekst krijgt standaard een 7, ook in een sterke klas. Van de plannen heeft dit het beste bewijs, maar dat komt van grotere, gekalibreerde sets ([IJkteksten](../onderzoek/vergelijken-en-leren.md#ijkteksten)). Noem het een afspraak van de sectie, geen gevalideerde schaal.

**Waar in de code.** `anchor-grading.ts` rekent al met vaste cijfers, maar koppelt ze aan tekst-id's binnen één opdracht. Nodig zijn een markering op `Text`, paren kiezen in `pairing.ts`, en uitsluiting van ijkteksten in `use-results-data.ts`, `groups.ts`, `class-picture.ts` en `export.ts`. Delen loopt via `exportImport.ts`.

**Afhankelijk van.** De voorbeeldmap, als bron van de teksten. De map bewaart bewust geen cijfer. Het afgesproken cijfer hoort bij de set ijkteksten, samen met de herkomst: naam van de set, opdracht, genre en datum.

**Al gebouwd.** Twee bestaande klassen naast elkaar leggen ("Andere klas"). In die [simulatie](../onderzoek/klassen-vergelijken.md) waren vijf of acht vaste teksten per klas duidelijk minder nauwkeurig dan alle teksten; twaalf kwam in de buurt. Simuleer een kleine set ijkteksten dus eerst.

**Valkuilen**
- IJkteksten tellen niet mee in het klasgemiddelde, aantallen, groepen, labels, leerlingbladen en exports. Loop elke plek na die over alle teksten telt.
- Ze kosten extra keuzes. Toon dat vooraf in `PerTextChoice.tsx`.
- Een ander genre of een andere opdracht maakt de vergelijking ongeldig. Vraag het na.
- Eén ijktekst verschuift alleen; pas vanaf twee verandert ook de spreiding.
- Beloof geen precisie tussen jaren en toon geen groeicijfer.

**Klaar als**
- Een opdracht zonder ijkteksten exact dezelfde rangorde en cijfers geeft als daarvoor, met een test op een oude back-up.
- Elke export en elk scherm is nagelopen op meegetelde ijkteksten.
- Een simulatie laat zien hoeveel ijkteksten en keuzes nodig zijn voordat de app er cijfers op baseert.
