# Routekaart

## Visie

**Elke nakijkronde levert een les op en maakt de volgende ronde lichter.**

Nakijken eindigt nu vaak bij een cijfer. Deze app wil dat een docent na het vergelijken meteen iets heeft voor de volgende les: een lespunt, een voorbeeld, een gesprek. En dat de afspraken, opmerkingen en voorbeelden van deze ronde klaarstaan bij de volgende.

Gemak voor de docent is de maat, niet winst en niet het aantal functies. Daarom geldt voor elk onderdeel:

- **Het kost niets extra's.** Geen verplichte stap erbij. Wie alleen wil vergelijken, merkt er niets van.
- **Het blijft in de browser.** Geen server, geen account. Leerlingteksten gaan nergens heen tot de docent ze zelf deelt.
- **Leerlingen zien nooit rang, label of groep**, ook niet in andere woorden. Besluit van de eigenaar, met [onderbouwing](docs/onderzoek/rang-in-leerlingfeedback.md).
- **Het belooft niet meer dan bewezen is.** Wel een beter gesprek, geen betere teksten of gemeten groei. Zie [wat vergelijken oplevert](docs/onderzoek/vergelijken-en-leren.md).

Wat de app al kan, staat in [`README.md`](README.md) (voor docenten) en [`CLAUDE.md`](CLAUDE.md) (voor bouwers). Plannen voor vertaling en schoollicenties staan los hiervan in [`GROWTH_PLAN.md`](GROWTH_PLAN.md).

## Nu in aanbouw: de eerste vijf

De eigenaar gaf hiervoor akkoord. Is een onderdeel live, haal het dan hier weg en beschrijf het in `CLAUDE.md`.

| # | Onderdeel | Wat de docent merkt | Grens |
|---|---|---|---|
| 1 | **De afspraak komt terug** | Bij een nieuwe opdracht staat de laatste afspraak klaar, met "Neem over als leerdoel" | Een leerdoel dat er al staat, blijft staan |
| 2 | **Kijkvraag en eigen opmerkingen hergebruiken** | Bij het typen zie je een vraag die helpt, en je eigen eerdere opmerkingen | Niet over de teksten in beeld en niet met een bekende naam; op een telefoon kost het de leerlingtekst geen ruimte |
| 3 | **Voorbeelden voor in de les** | Een rustig bordscherm met je lespunt, of met twee of drie teksten als A, B en C | Willekeurige volgorde, namen afgedekt, geen cijfer, rang of groep; waarschuwing dat klasgenoten werk kunnen herkennen |
| 4 | **Voorbeeldmap** | Je bewaart een leerzame tekst met een zin waarom, en haalt hem later terug | Een kopie met afgedekte namen, alleen met toestemming; eigen bestand voor back-up en delen |
| 5 | **De klas als jury** | Op hetzelfde bordscherm twee verzonnen teksten; de klas stemt met handopsteken en legt een verschil uit | Geen codes, telefoons of telling |

## Later

Elk onderdeel heeft één plan met wat de docent merkt, waarom, waar het in de code landt, valkuilen en wanneer het klaar is. Het plan is de bron; deze tabel wijst alleen de weg. De volgorde is een voorstel.

| Onderdeel | In het kort | Wacht op |
|---|---|---|
| [Nu herschrijven](docs/plannen/nu-herschrijven.md) (PLAN-32) | Een concrete herschrijfopdracht op het leerlingblad | – |
| [Onzekerheid in downloads](docs/plannen/onzekerheid-in-downloads.md) (PLAN-28) | Dezelfde waarschuwing in elk bestand | – |
| [Cesuurhulp](docs/plannen/cesuurhulp.md) (PLAN-30) | Teksten rond een cijfergrens naast elkaar | – |
| [IJkteksten die meetellen](docs/plannen/ijkteksten.md) (PLAN-27) | Dezelfde afspraak voor elke klas | Voorbeeldmap |
| [Methoderapport](docs/plannen/methoderapport.md) (PLAN-29) | Eén bladzijde over hoe de uitslag tot stand kwam | – |
| [Oud en nieuw](docs/plannen/oud-en-nieuw.md) (PLAN-31) | Is de herschreven versie beter? | Liefst eerst Nu herschrijven |
| [Vooraf afstemmen](docs/plannen/beoordelaars-afstemmen.md) (PLAN-21) | De sectie vergelijkt eerst samen voorbeelden | Voorbeeldmap, de afspraak komt terug |
| [Jury met telling](docs/plannen/jury-met-codes.md) (PLAN-33) | Leerlingen kiezen op hun eigen apparaat | De klas als jury |
| [Passage aanwijzen](docs/plannen/passage-aanwijzen.md) (PLAN-34) | Een opmerking bij een zin uit de tekst | – |
| [Opmerkingen inspreken](docs/plannen/opmerkingen-inspreken.md) (PLAN-35) | Praten in plaats van typen | Nederlandse spraakherkenning op het apparaat |

### Zo bouw je verder

1. **Vraag de eigenaar eerst om akkoord** voor een onderdeel uit "Later". Het plan is een voorstel, geen opdracht.
2. Lees het plan en controleer de genoemde bestanden: de code kan veranderd zijn.
3. Bouw het onderdeel in een eigen pull request. Raakt het de database of de import, test dan ook dat een oude back-up dezelfde uitslag geeft.
4. Is het live, verwijder dan het plan en de regel hier, en beschrijf het onderdeel in `CLAUDE.md` en zo nodig in `README.md`.

Een nieuw idee krijgt een eigen bestand in `docs/plannen/` met dezelfde koppen en een regel in de tabel.

## Bewust niet

| Idee | Waarom niet | Wat er wel is |
|---|---|---|
| **Kwaliteitsladder:** elke leerling ziet werk dat iets minder en iets beter is | Verraadt de plaats in de klas. De volgorde is ook te onzeker: een tekst die één plaats hoger staat, is maar in [56 tot 63% van de gevallen](docs/onderzoek/vergelijken-en-leren.md#staat-een-hogere-tekst-ook-echt-hoger) echt beter | Voorbeelden voor in de les, gelijk voor iedereen |
| **Groeicijfers en volgen over jaren** | Cijfers zijn relatief: gaat de hele klas vooruit, dan blijft het gemiddelde gelijk | Oud en nieuw |
| **Profielen, dashboard of portfolio per leerling** | Vraagt jarenlang bewaren van namen en werk, en de uitslag meet geen losse vaardigheden | Leerlingblad en klasbeeld |
| **Profiel of tijdmeting per collega** (PLAN-14) | Voelt als controle, en een profiel [verklaart weinig](docs/onderzoek/vergelijken-en-leren.md#betrouwbaarheid) | Beoordelaarsoverzicht en meningsverschillen |
| **AI die beoordeelt, samenvat of feedback schrijft via een dienst** (PLAN-20) | Leerlingteksten verlaten dan de browser. Onafhankelijk onderzoek bij Nederlandse leerlingteksten is niet gevonden | Eigen opmerkingen hergebruiken |
| **Leerlingen echt klassenwerk laten beoordelen** (PLAN-15) | Werk verspreidt zich over telefoons en klasgenoten herkennen elkaar | De klas als jury, met verzonnen teksten |
| **Accounts, koppeling met de leeromgeving, herinneringen, landelijke normen** | Vragen een server | Delen per bestand of link |
| **Geluid en video beoordelen** (PLAN-18) | Grote bestanden passen slecht in de opslag van de browser, en er is geen vraag naar gebleken. Foto's en pdf werken al | Een platform zoals in de README |
| **Kans per vergelijking tonen** (PLAN-22) | Vaktaal met weinig extra waarde | Winst en verlies per tekst, en oordelen herzien |

Eerder afgevallen: PLAN-5 (slimmere labels: wisselvallig per klas), PLAN-7 (strikt TypeScript: geen plan, doe het bij bestanden die je toch aanpast), PLAN-8 (nauwkeuriger standaardfout: geen merkbaar verschil) en PLAN-17 (actieplan op een eigen scherm: de schrijflijnen op het leerlingblad doen dit op papier).
