# Routekaart

## Visie

**Elke nakijkronde levert een les op en maakt de volgende ronde lichter.**

Nakijken eindigt nu vaak bij een cijfer. Deze app wil dat een docent na het vergelijken meteen iets heeft voor de volgende les: een lespunt, een voorbeeld, een gesprek. En dat de afspraken, opmerkingen en voorbeelden van deze ronde klaarstaan bij de volgende.

Gemak voor de docent is de maat, niet winst en niet het aantal functies. Daarom geldt voor elk onderdeel:

- **Het kost niets extra's.** Geen verplichte stap erbij. Wie alleen wil vergelijken, merkt er niets van.
- **Het blijft in de browser.** Geen account. Leerlingteksten gaan nergens heen tot de docent ze zelf deelt. Delen met een link gaat via een [versleuteld doorgeefpunt](doorgeef/README.md), de enige dienst.
- **Leerlingen zien nooit rang, label of groep**, ook niet in andere woorden. Besluit van de eigenaar, met [onderbouwing](docs/onderzoek/rang-in-leerlingfeedback.md).
- **Het belooft niet meer dan bewezen is.** Wel een beter gesprek, geen betere teksten of gemeten groei. Zie [wat vergelijken oplevert](docs/onderzoek/vergelijken-en-leren.md).

Wat de app al kan, staat in [`README.md`](README.md). De regels en besluiten voor bouwers staan in [`CLAUDE.md`](CLAUDE.md). Plannen voor vertaling en schoollicenties staan los hiervan in [`GROWTH_PLAN.md`](GROWTH_PLAN.md).

## Nu in aanbouw

Niets. Live zijn: de afspraak komt terug, een opmerking toevoegen zonder opnieuw te oordelen, kijkvraag en eigen opmerkingen hergebruiken, voorbeelden voor in de les, voorbeeldmap, de klas als jury, cijfers naast een andere klas leggen, en alles voor de les in een eigen tab "In de les". De regels en besluiten daarover staan in `CLAUDE.md`.

## Later

Elk onderdeel heeft één plan met wat de docent merkt, waarom, waar het in de code landt, valkuilen en wanneer het klaar is. Het plan is de bron; deze tabel wijst alleen de weg. De volgorde is een voorstel.

| Onderdeel | In het kort | Wacht op |
|---|---|---|
| [Nu herschrijven](docs/plannen/nu-herschrijven.md) (PLAN-32) | Een concrete herschrijfopdracht op het leerlingblad | – |
| [Onzekerheid in downloads](docs/plannen/onzekerheid-in-downloads.md) (PLAN-28) | De waarschuwing ook in CSV, en cijfers die te dicht bij elkaar liggen | – |
| [IJkteksten die meetellen](docs/plannen/ijkteksten.md) (PLAN-27) | Dezelfde afspraak voor elke klas | – |
| [Methoderapport](docs/plannen/methoderapport.md) (PLAN-29) | Eén bladzijde over hoe de uitslag tot stand kwam | – |
| [Vooraf afstemmen](docs/plannen/beoordelaars-afstemmen.md) (PLAN-21) | De sectie vergelijkt eerst samen voorbeelden | – |
| [Jury met telling](docs/plannen/jury-met-codes.md) (PLAN-33) | Leerlingen kiezen op hun eigen apparaat | De klas als jury eerst in een klas geprobeerd |
| [Passage aanwijzen](docs/plannen/passage-aanwijzen.md) (PLAN-34) | Een opmerking bij een zin uit de tekst | – |
| [Opmerkingen inspreken](docs/plannen/opmerkingen-inspreken.md) (PLAN-35) | Praten in plaats van typen | Nederlandse spraakherkenning op het apparaat |

### Zo bouw je verder

1. **Vraag de eigenaar eerst om akkoord** voor een onderdeel uit "Later". Het plan is een voorstel, geen opdracht.
2. Lees het plan en controleer de genoemde bestanden: de code kan veranderd zijn.
3. Bouw het onderdeel in een eigen pull request. Raakt het de database of de import, test dan ook dat een oude back-up dezelfde uitslag geeft.
4. Is het live, verwijder dan het plan en de regel hier, zet in `CLAUDE.md` alleen de regels en besluiten die niet uit de code blijken, en werk zo nodig `README.md` bij.

Een nieuw idee krijgt een eigen bestand in `docs/plannen/` met dezelfde koppen en een regel in de tabel.

## Bewust niet

| Idee | Waarom niet | Wat er wel is |
|---|---|---|
| **Kwaliteitsladder:** elke leerling ziet werk dat iets minder en iets beter is | Verraadt de plaats in de klas. De volgorde is ook te onzeker: een tekst die één plaats hoger staat, is maar in [56 tot 62% van de gevallen](docs/onderzoek/vergelijken-en-leren.md#staat-een-hogere-tekst-ook-echt-hoger) echt beter | Voorbeelden voor in de les, gelijk voor iedereen |
| **Groeicijfers en volgen over jaren** | Cijfers zijn relatief: gaat de hele klas vooruit, dan blijft het gemiddelde gelijk | Oud en nieuw |
| **Profielen, dashboard of portfolio per leerling** | Vraagt jarenlang bewaren van namen en werk, en de uitslag meet geen losse vaardigheden | Leerlingblad en klasbeeld |
| **Profiel per collega** | Voelt als controle, en zo'n profiel [verklaart weinig](docs/onderzoek/vergelijken-en-leren.md#betrouwbaarheid) | Beoordelaarsoverzicht en meningsverschillen |
| **AI die beoordeelt, samenvat of feedback schrijft via een dienst** (PLAN-20) | Leerlingteksten verlaten dan de browser. Onafhankelijk onderzoek bij Nederlandse leerlingteksten is niet gevonden | Eigen opmerkingen hergebruiken |
| **Leerlingen echt klassenwerk laten beoordelen** (PLAN-15) | Werk verspreidt zich over telefoons en klasgenoten herkennen elkaar | De klas als jury, met verzonnen teksten |
| **Accounts, koppeling met de leeromgeving, herinneringen, landelijke normen** | Vragen een server die meer weet dan een versleuteld doorgeefpunt | Delen per link of bestand |

**Gestopt of niet gekozen door de eigenaar** (1 januari 2027). Niet opnieuw voorstellen zonder nieuwe aanleiding:

- **Het vorige lespunt terug bij een nieuwe opdracht, en op het bord eerst kijken en dan pas het lespunt:** gebouwd in PR 88 en dezelfde dag teruggedraaid. De klas als jury en het lesbord blijven zoals ze zijn.
- **Een korte ronde zonder uitslag** en **een automatische back-up naar een eigen map.**

**Uitgesteld, zonder besluit van de eigenaar.** Geen plan, omdat er geen vraag naar bleek:

- **Geluid en video beoordelen** (rest van PLAN-18): grote bestanden passen slecht in de opslag van de browser. Foto's en pdf werken al.
- **Tijd per keuze meten** (PLAN-14): voelt bij samenwerken al snel als controle.
- **Kans per vergelijking tonen** (PLAN-22): vaktaal. Winst en verlies per tekst staan er al.

Eerder afgevallen: PLAN-5 (slimmere labels: wisselvallig per klas), PLAN-7 (strikt TypeScript: geen plan, doe het bij bestanden die je toch aanpast), PLAN-8 (nauwkeuriger standaardfout: geen merkbaar verschil) en PLAN-17 (actieplan op een eigen scherm: de schrijflijnen op het leerlingblad doen dit op papier).
