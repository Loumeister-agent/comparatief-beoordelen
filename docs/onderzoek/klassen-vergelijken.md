# Houden de cijfers stand naast een andere klas?

Onderbouwing bij het scherm "Andere klas", 2 januari 2027. Een korte zoektocht en een eigen simulatie, geen systematisch overzicht.

## Antwoord

Ja, in grove stappen. Na 20 tot 40 keuzes tussen twee klassen kan de app zeggen of gelijk werk waarschijnlijk een ander cijfer kreeg, of dat een verschil van een heel punt onwaarschijnlijk is. Kleinere verschillen kan ze niet uitsluiten.

- **Werk:** 20 keuzes, naar schatting 40 tot 80 minuten. Twee klassen van 25 helemaal opnieuw samen beoordelen kost bij 10 keer per tekst 250 keuzes.
- **Marge:** na 20 keuzes ongeveer 0,75 punt naar elke kant, na 30 ongeveer 0,6 en na 40 ongeveer 0,5 tot 0,55.
- **Twee losse leerlingen:** van willekeurige paren uit twee klassen is ongeveer de helft duidelijk. Liggen ze omgerekend minder dan een half punt uit elkaar, dan is het dat nooit.

## Wat het onderzoek zegt

"Gelezen" betekent: de relevante delen, deels via een hulpmiddel dat citaten geeft. "Samenvatting" betekent: alleen de samenvatting of het zoekresultaat.

| Studie | Wat ze vond | Gevolg voor de app | Basis |
|---|---|---|---|
| [Benton 2021](https://www.frontiersin.org/articles/10.3389/feduc.2021.775203/full), simulatie | Twee bestaande schalen koppelen kan met paren van steeds één tekst uit elke groep. Elke tekst één keer gebruiken was veel zuiniger dan dezelfde teksten vaak: 300 keuzes gaven ongeveer dezelfde zekerheid als 1500 | Geen kleine vaste set ankerteksten | Gelezen |
| [Benton e.a. 2020](https://www.cambridgeassessment.org.uk/Images/599225-comparing-the-simplified-pairs-method-of-standard-maintaining-to-statistical-equating.pdf), 6 examinatoren, 300 keuzes, essays Engels | De keuzes vonden een verschil van 11,9% van de schaal; het bekende verschil was 9,3%. De marge was ongeveer 5% naar elke kant, op een cijferschaal een half punt | Ook met veel keuzes blijft de marge groot: beloof geen tienden | Gelezen |
| [Leech e.a. 2022](https://www.frontiersin.org/articles/10.3389/feduc.2022.803040/full), wiskunde en natuurwetenschap | Bij wiskunde zagen examinatoren het verschil in moeilijkheid ongeveer goed, bij natuurwetenschap niet | Bij verschillende opdrachten is niet te zien of een cijfer klopt | Gelezen |
| [Verhavert e.a. 2022](https://www.frontiersin.org/articles/10.3389/feduc.2021.785919/full) | Nieuwe teksten op een bestaande schaal leggen kan, met een vaste set van 140 of 200 teksten. Of het ook tussen verschillende taken werkt, is niet onderzocht | Hetzelfde | Gelezen |
| [Bouwer e.a. 2015](https://research.vu.nl/en/publications/effect-of-genre-on-the-generalizability-of-writing-scores/) | Maar 10% van de verschillen in schrijfscores kwam door de schrijfvaardigheid van de leerling zelf; taak en genre tellen zwaar mee | Vergelijk alleen klassen met dezelfde schrijfopdracht | Samenvatting |

Geen gevonden studie onderzocht één docent die twee klassen koppelt met 20 tot 40 keuzes. Daarvoor is er alleen de simulatie.

## De simulatie

[`klassen-simulatie.ts`](klassen-simulatie.ts) speelt twee klassen na met de paarkeuze en de rekenkern van de app: 25 teksten, 10 keer per tekst en 200 herhalingen per situatie. Elke klas heeft een eigen docent. Die ziet de teksten precies zoals ze zijn ("eens"), of wijkt per tekst af ("oneens"). De docent van de eerste klas maakt de keuzes tussen de klassen.

De docent stopt zodra er een antwoord is, na 20, 30 of 40 keuzes:

| Echt verschil | "Waarschijnlijk andere cijfers" | waarvan de goede kant | "Houden stand" | waarvan echt minder dan een punt | Nog niet te zeggen |
|---|---|---|---|---|---|
| ongeveer 0 | 15 tot 19% | 90 tot 92% | 79 tot 83% | 100% | 2% |
| ongeveer een half punt | 37 tot 38% | 99 tot 100% | 59% | 100% | 3 tot 4% |
| ongeveer 0,9 punt | 72 tot 79% | 100% | 21 tot 27% | 95 tot 98% | 0 tot 1% |
| ongeveer 1,3 punt | 91 tot 97% | 100% | 4 tot 10% | 57 tot 68% | 0% |

Bij "ongeveer 0" zijn de klassen gemiddeld gelijk, maar per herhaling verschillen ze door toeval een paar tienden. Een gemeld verschil is dan meestal klein en echt, soms niet. Bij 1,3 punt zei de app in 2 tot 3% van alle gevallen ten onrechte dat de cijfers standhouden.

**Een gemeld verschil kan heel klein zijn.** De marge zegt hoe klein het minstens lijkt. In een aparte proef met 750 herhalingen per situatie (deel `ondergrens`, vijf keer `RUNS=150` met een ander startgetal, `SEED`) was het echte verschil kleiner dan 0,3 punt in:

| Ondergrens van de marge | Klassen gemiddeld gelijk | Alle vier de afstanden samen |
|---|---|---|
| 0 tot 0,1 | 45% van 155 meldingen | 9% van 1068 |
| 0,1 tot 0,2 | 31% van 65 | 4% van 711 |
| 0,2 tot 0,3 | 27% van 26 | 3% van 444 |
| 0,3 of meer | 29% van 21 | 1% van 1125 |

Ligt de ondergrens onder 0,3, dan zegt de app er daarom bij dat het verschil ook heel klein kan zijn. Dat vangt 246 van de 267 meldingen bij gelijke klassen. De grens is een keuze. Over alle afstanden samen loopt het risico geleidelijk af; zijn de klassen echt gelijk, dan blijft het ook daarboven rond 3 op de 10, maar dat komt weinig voor (21 van de 1500 keer).

**Een vaste kleine set of alle teksten?** Bij een verschil van een half punt:

| Teksten per klas die meedoen | Marge bij 20 keuzes | bij 40 keuzes | Gemiddeld ernaast bij 20 keuzes | bij 40 keuzes |
|---|---|---|---|---|
| 5 | 1,10 | 1,08 | 0,50 | 0,51 |
| 8 | 0,90 | 0,77 | 0,36 | 0,34 |
| 12 | 0,83 | 0,65 | 0,30 | 0,25 |
| alle 25 | 0,74 | 0,53 | 0,30 | 0,21 |

Met vijf of acht ankers helpt doorgaan nauwelijks, want de plek van elk anker in de eigen klas blijft onzeker. Twaalf is bij 20 keuzes ongeveer even goed, daarna iets minder. Daarom kiest de app uit alle teksten en gebruikt ze elke tekst ongeveer even vaak.

**Welke teksten naast elkaar?** Teksten op dezelfde plek in hun eigen klas. Bijsturen met de tussenstand leek zuiniger, maar hield een toevallige uitschieter in stand: de fout was dan groter dan de app zelf berekende (binnen twee standaardfouten in 50 tot 95% van de gevallen). Dat komt uit een losse proef met 60 herhalingen per situatie; die variant zit niet in het script.

**Een correctie.** De paren die de app binnen een klas kiest, rekken de uitslag op, met 3 tot 44% in de nagespeelde situaties. Keuzes tussen klassen doen dat niet. Zonder correctie kwam een verschil van 0,91 punt als 0,67 uit de berekening. De app vermenigvuldigt de afstand en de onzekerheid daarom met 1,25; dan wordt het 0,84. Dat getal is gekozen met dezelfde simulatie en is dus niet los daarvan getoetst.

**Hoe eerlijk is de marge?** De app rekent met twee standaardfouten. Het echte verschil lag in 89 tot 99% van de gevallen binnen de marge, ook bij kleine klassen, bij teksten die sterk op elkaar lijken en bij docenten die het oneens zijn.

**Twee leerlingen.** "Staat waarschijnlijk hoger" klopte in 93 tot 98% van de gevallen, en in 90% als de teksten sterk op elkaar lijken.

## Wat de app zegt en niet zegt

- Ze zegt iets over gelijk werk volgens de keuzes van wie vergelijkt. Dat is geen landelijke norm en geen bewijs dat een docent te streng is.
- Zonder dezelfde schrijfopdracht zijn een strenger cijfer en een moeilijkere opdracht niet uit elkaar te houden. De docent bevestigt daarom vooraf dat de opdracht gelijk was. Voorbereiding, tijd en hulp kan de app ook niet zien.
- Eén keuze tussen twee leerlingen is een indruk. Ze telt niet mee bij de klassen, omdat de docent die twee zelf uitzocht en weet van wie ze zijn.
- Ze verandert geen cijfer.

## Niet onderzocht

Hoe vaak "waarschijnlijk minstens" of "hoogstens" bij een omgerekend cijfer klopt; het rekent met één standaardfout. Geen docent heeft dit geprobeerd. De simulatie rekent met een rechte cijferlijn; een bandbreedte, vaste cijfers en de regels voor een 5,5, 7 en 8 zitten er niet in. Ze neemt aan dat een docent binnen en tussen klassen dezelfde maatstaf gebruikt, niet moe wordt en geen leerling herkent. De tijd per keuze komt uit andere studies. Drie of meer klassen tegelijk koppelen is niet gebouwd en niet nagespeeld: elk tweetal klassen is een eigen vergelijking.
