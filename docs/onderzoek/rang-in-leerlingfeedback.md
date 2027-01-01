# Moet een leerling zien of die bij de top 10, 25, 50, 75 of 90% hoort?

Kort literatuuronderzoek, 1 januari 2027.

**Besluit van de eigenaar, 1 januari 2027.** Op de vraag wat er naast het cijfer op het leerlingblad mag staan, was het antwoord: "Niets: alleen cijfer en opmerkingen". Op het blad staan dus de opmerkingen, en het cijfer als de docent dat aanvinkt. Label, rang, groep en percentage staan er nooit op. De docent ziet label en rang wel, in de resultaten en de bestanden voor eigen gebruik. Hieronder staat het advies waarop het besluit volgde.

## Antwoord

Liever niet. Geef de leerling het cijfer en de opmerkingen, en laat label, rang en percentage weg. De docent blijft alles zien.

1. **De band klopt te vaak niet.** In een nagespeelde klas van 25 kreeg bij 10 vergelijkingen per tekst 43 tot 59% van de leerlingen de juiste band. Bij 20 vergelijkingen was dat 52 tot 66%.
2. **Het effect op leerlingen is niet te voorspellen.** Sommige studies vinden betere prestaties, andere slechtere, en voor zwakke leerlingen spreken ze elkaar tegen. Het onderzoek geeft dus geen reden voor een verbod, maar ook geen reden om een onzekere band toch te tonen.
3. **Opmerkingen doen het beter dan alleen een cijfer.** Dat vond een meta-analyse in basis- en voortgezet onderwijs. De app geeft die opmerkingen al mee.

Geen enkele gevonden studie test precies deze banden, of rangfeedback na vergelijkend beoordelen. Het advies combineert dus onderzoek naar verwante feedback met een eigen berekening.

## Wat het onderzoek zegt

"Gelezen" betekent: de relevante delen van de volledige tekst, vaak de vrij beschikbare werkversie. "Samenvatting" betekent: alleen de samenvatting.

### Studies waarin plaatsinformatie hielp

| Studie | Wie en wat | Uitkomst | Basis |
|---|---|---|---|
| Azmat en Iriberri (2010) | Middelbare school in Spanje; leerlingen zagen één jaar het klasgemiddelde naast hun eigen cijfer | Cijfers 5% hoger, ook bij zwakkere leerlingen; het effect verdween toen de informatie stopte | Gelezen |
| Fischer en Wagner (2018, 2023) | 352 Duitse leerlingen van ongeveer 11 en 12 jaar; rang op de vorige wiskundetoets | 1 tot 3 dagen vóór de toets: 0,2 cijferpunt beter op een schaal van 6. Vlak voor de toets: geen aantoonbaar effect van de rang. De winst kwam van jongens, terwijl hun zelfbeeld en vertrouwen in wiskunde juist daalden | Gelezen (2018), samenvatting (2023) |
| Macías e.a. (2026) | 386 studenten in Madrid; percentiel in de groep na een tussentoets | 0,41 punt hoger op een schaal van 10, vooral bij zwakkere studenten en bij wie zichzelf te hoog inschatte. Zonder correctie voor verschillen tussen studenten was het 0,17 en niet aantoonbaar | Gelezen |

### Studies waarin het niet hielp, of maar voor een deel van de groep

| Studie | Wie en wat | Uitkomst | Basis |
|---|---|---|---|
| Goulas en Megalokonomou (2021) | Griekse middelbare scholen; plaats binnen school en land | Sterke leerlingen tot 0,15 standaardafwijking beter, zwakke tot 0,3 slechter. Het omslagpunt lag rond het 40e tot 45e percentiel. Geen experiment: leerjaren met en zonder landelijk examen in het voorlaatste jaar zijn vergeleken | Gelezen (werkversie) |
| Azmat e.a. (2019) | Spaanse universiteit; plaats in tienden, elk halfjaar | Eerst iets slechtere resultaten, later ingehaald. De daling kwam van studenten die zichzelf te laag inschatten. Studenten waren wel tevredener | Gelezen (werkversie) |
| Brade e.a. (2022) | Duitse eerstejaars, met een herhaling | Alleen de boodschap "boven het gemiddelde" hielp; de andere boodschap deed geen kwaad | Samenvatting en inleiding |
| Ashraf e.a. (2014) | Opleiding tot zorgmedewerker in Zambia | Vergelijken met anderen verlaagde de prestaties, vooral bij zwakkere deelnemers | Samenvatting |

**Zwakke leerlingen:** schade bij Goulas en bij Ashraf, winst bij Azmat en Iriberri en bij Macías, geen effect bij Brade.

### Wat overzichten zeggen

- **Shute (2008)** raadt vergelijking met andere leerlingen af bij feedback om van te leren, zeker voor zwakke leerlingen. Gelezen.
- **Kluger en DeNisi (1996)** vonden niet dat feedback met een vergelijking met anderen aantoonbaar anders werkt dan feedback zonder. Volgens henzelf kan dat aan meetfouten liggen. Ontmoedigende feedback werkte wel minder goed. Gelezen.
- **Koenka e.a. (2021)** bundelden onderzoek in basis- en voortgezet onderwijs. Leerlingen met alleen cijfers presteerden slechter en waren minder gemotiveerd dan leerlingen met opmerkingen. Samenvatting.

### Labels en vooruitgang

- **Een label doet iets, los van de score.** Papay e.a. (2016) vergeleken leerlingen vlak boven en vlak onder een grens bij een wiskunde-examen in Massachusetts. Arme leerlingen in steden gingen vaker naar de universiteit als zij rond hun zestiende net het hoogste label kregen: 5 procentpunt. Niet elke grens had effect. Zit een leerling door toeval aan de verkeerde kant, dan kan dat dus gevolgen hebben. Gelezen.
- **Een ranglijst van vooruitgang kan zwakke leerlingen motiveren.** Hermes e.a. (2021) gaven basisschoolleerlingen punten voor verbetering. In een deel van de klassen stond daar een ranglijst bij. Zwakke leerlingen raakten daar gemotiveerder, maar ervoeren ook meer stress. De winst bij rekenen was onzeker. Gelezen (werkversie).

## Hoe vaak klopt zo'n band in deze app?

Percentielen passen bij toetsen met een grote normgroep. Hier is de groep één klas. In een klas van 25 zijn de banden 2, 4, 6, 6, 4 en 3 leerlingen groot, dus één plaats verschil geeft al snel een andere band.

[`rangbanden-simulatie.ts`](rangbanden-simulatie.ts) speelt klassen na met de paarkeuze en de rekenkern van de app. De uitkomsten voor 25 teksten, 200 klassen per situatie:

| | 10 keer per tekst | 20 keer per tekst |
|---|---|---|
| Juiste band | 43 tot 59% | 52 tot 66% |
| Twee of meer banden ernaast | 3 tot 12% | 1 tot 6% |
| "Top 10%" terecht gekregen | 50 tot 63% | 59 tot 72% |
| Juiste helft van de klas | 79 tot 88% | 86 tot 91% |
| Plaatsen ernaast, de middelste leerling | 2 tot 3 | 1 tot 2 |
| Plaatsen ernaast, een op de tien leerlingen | minstens 5 tot 8 | minstens 4 tot 6 |

De uitkomst is het slechtst als teksten op elkaar lijken en het best als ze sterk verschillen (spreiding 1 tot 2 op de schaal van het model). De simulatie neemt aan dat docenten dezelfde maatstaf hebben. In het echt zijn ze het soms oneens, dus de werkelijkheid is eerder slechter dan beter.

Een exacte rang ("rang 14 van 25") heeft hetzelfde probleem en lijkt nog preciezer. Daarom geldt het advies ook voor de rang. Het cijfer heeft er ook last van, maar is vaak nodig; de handleiding noemt die onzekerheid al.

## Wat ervoor pleit om het wel te doen

- Leerlingen die zichzelf te hoog inschatten, kunnen baat hebben bij eerlijke informatie over hun plaats. Wie zichzelf te laag inschat, kan er juist door verslappen.
- Twee studies in het voortgezet onderwijs vonden winst, ook bij zwakkere leerlingen in een ervan.
- Het cijfer in deze app is zelf al een vergelijking met de klas: gemiddeld werk krijgt standaard een 7. Geen rang tonen maakt het cijfer dus niet los van de groep.

Wil een docent toch iets over de plaats zeggen, dan is "bovenste of onderste helft" het betrouwbaarst. Dat kan beter in een gesprek dan op papier: de docent kan inschatten of de leerling zichzelf te hoog of te laag ziet, en daar hangt het effect in meerdere studies van af.

## Wat dit niet dekt

- Dit is een korte zoektocht, geen systematisch overzicht. Er kunnen studies ontbreken.
- Er is geen Nederlands onderzoek gevonden naar rangfeedback aan leerlingen in het voortgezet onderwijs.
- De studies gaan vooral over wiskunde, examens en studiepunten, niet over schrijven.
- Bekijk het advies opnieuw als er onderzoek komt naar rang of percentiel bij schrijfopdrachten, of als de app klassen samen gaat vergelijken in een grote groep.

## Bronnen

- Ashraf, N., Bandiera, O., & Lee, S. S. (2014). Awards unbundled: Evidence from a natural field experiment. *Journal of Economic Behavior & Organization, 100*, 44-63. https://doi.org/10.1016/j.jebo.2014.01.001
- Azmat, G., Bagues, M., Cabrales, A., & Iriberri, N. (2019). What you don't know... can't hurt you? A natural field experiment on relative performance feedback in higher education. *Management Science, 65*(8), 3714-3736. https://doi.org/10.1287/mnsc.2018.3131 (gelezen: https://docs.iza.org/dp9853.pdf)
- Azmat, G., & Iriberri, N. (2010). The importance of relative performance feedback information: Evidence from a natural experiment using high school students. *Journal of Public Economics, 94*(7-8), 435-452. https://doi.org/10.1016/j.jpubeco.2010.04.001 (gelezen: https://cep.lse.ac.uk/pubs/download/dp0915.pdf)
- Brade, R., Himmler, O., & Jäckle, R. (2022). Relative performance feedback and the effects of being above average: Field experiment and replication. *Economics of Education Review, 89*, 102268. https://doi.org/10.1016/j.econedurev.2022.102268 (gelezen: https://mpra.ub.uni-muenchen.de/113016/)
- Fischer, M., & Wagner, V. (2018). *Effects of timing and reference frame of feedback: Evidence from a field experiment* (IZA DP 11970). https://docs.iza.org/dp11970.pdf. Gepubliceerd in 2023 als: Do timing and reference frame of feedback influence high-stakes educational outcomes? *Economics of Education Review, 94*, 102379. https://doi.org/10.1016/j.econedurev.2023.102379
- Goulas, S., & Megalokonomou, R. (2021). Knowing who you actually are: The effect of feedback on short- and longer-term outcomes. *Journal of Economic Behavior & Organization, 183*, 589-615. https://doi.org/10.1016/j.jebo.2021.01.013 (gelezen: de werkversie van 2015, Warwick Economics Research Paper 1075)
- Hermes, H., Huschens, M., Rothlauf, F., & Schunk, D. (2021). Motivating low-achievers: Relative performance feedback in primary schools. *Journal of Economic Behavior & Organization, 187*, 45-59. https://doi.org/10.1016/j.jebo.2021.04.004 (gelezen: https://download.uni-mainz.de/RePEc/pdf/Discussion_Paper_1908.pdf)
- Kluger, A. N., & DeNisi, A. (1996). The effects of feedback interventions on performance. *Psychological Bulletin, 119*(2), 254-284. https://doi.org/10.1037/0033-2909.119.2.254
- Koenka, A. C., Linnenbrink-Garcia, L., Moshontz, H., Atkinson, K. M., Sanchez, C. E., & Cooper, H. (2021). A meta-analysis on the impact of grades and comments on academic motivation and achievement: A case for written feedback. *Educational Psychology, 41*(7), 922-947. https://doi.org/10.1080/01443410.2019.1659939
- Macías, C., Santero, R., Sanz, I., & Tena, J. D. (2026). *Does relative performance feedback improve academic outcomes? Evidence from a randomised controlled trial in a Spanish university* (EdWorkingPaper 26-1504). https://edworkingpapers.com/sites/default/files/ai26-1504.pdf
- Papay, J. P., Murnane, R. J., & Willett, J. B. (2016). The impact of test score labels on human-capital investment decisions. *Journal of Human Resources, 51*(2), 357-388. https://doi.org/10.3368/jhr.51.2.0713-5837R (gelezen: https://www.nber.org/papers/w17120.pdf)
- Shute, V. J. (2008). Focus on formative feedback. *Review of Educational Research, 78*(1), 153-189. https://doi.org/10.3102/0034654307313795
