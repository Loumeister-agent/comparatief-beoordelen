# Wat vergelijken oplevert voor de les, en wat niet bewezen is

Bronnenblad bij [`ROADMAP.md`](../../ROADMAP.md) en de plannen in `docs/plannen/`, 1 januari 2027. Een korte zoektocht, geen systematisch overzicht.

"Gelezen" betekent: de relevante delen van de tekst of pagina, vaak via een hulpmiddel dat citaten en samenvattingen geeft. "Samenvatting" betekent: alleen de samenvatting of het zoekresultaat.

## Leren door vergelijken en reviseren

| Studie | Wat ze vond | Gevolg voor de app | Basis |
|---|---|---|---|
| [Bouwer e.a. 2018](https://www.frontiersin.org/articles/10.3389/feduc.2018.00086/full), 40 Belgische studenten | Wie vergeleek, gaf vaker kritiek op inhoud en opbouw. Hun eigen tekst was iets beter, maar niet aantoonbaar (d = 0,40; p = 0,21) | Beloof een beter gesprek, geen betere teksten | Gelezen |
| [Stuulen e.a. 2024](https://l1research.org/article/download/671/480/3290), 65 Nederlandse leerlingen uit leerjaar 4 | Teksten werden na revisie in alle groepen beter, ook zonder peerfeedback. Vergelijkende en gewone peerfeedback verschilden niet in tekstkwaliteit | Hetzelfde | Samenvatting |
| [Stuulen e.a. 2025](https://doi.org/10.59302/y2q1zs17), 16 leerlingen uit 5 vwo | Betekenisvolle revisies waren zeldzaam; vrijwel niemand maakte uit zichzelf een actieplan | Geef één concrete revisieopdracht | Samenvatting |
| [Juxtapeer, Cambre e.a. 2018](https://doi.org/10.1145/3173574.3173868), 476 online cursisten | Vergelijkers schreven langere en beter beoordeelde feedback. Leerwinst is niet gemeten | Vergelijken past bij feedback leren geven | Gelezen |
| [Rogers en Feller 2016](https://pubmed.ncbi.nlm.nih.gov/26825105), onder meer 5.740 online cursisten | Wie uitzonderlijk goed werk van anderen beoordeelde, haakte vaker af en zag dat werk als de norm | Toon voorbeelden als keuze van de docent, niet als "zo hoort het" | Samenvatting |

## IJkteksten

| Studie | Wat ze vond | Gevolg voor de app | Basis |
|---|---|---|---|
| [Humphry en Heldsinger 2020](https://www.frontiersin.org/articles/10.3389/feduc.2020.00006/full) | Docenten die teksten naast 17 gekalibreerde voorbeelden legden, kwamen goed overeen (gemiddelde correlatie 0,84 en 0,86). Het ging om verhalen op de basisschool | IJkteksten zijn kansrijk; voor langere teksten in het voortgezet onderwijs is het open | Gelezen |
| [Verhavert e.a. 2022](https://www.frontiersin.org/articles/10.3389/feduc.2021.785919/full) | Met een vaste set waren ongeveer 4 tot 9 vergelijkingen per nieuwe tekst nodig. Die set telde 140 teksten | Vijf ijkteksten uit één klas zijn een afspraak van de sectie, geen gevalideerde schaal | Gelezen |

## Een grens bepalen

[Novakovic en Suto](https://www.repository.cam.ac.uk/items/d5215a5e-85a3-44fd-9990-d1318f26c15b) (samenvatting) lieten Engelse examinatoren cijfergrenzen bepalen voor Biology en English. Paren vergelijken gaf bijna overal dezelfde grens als de gewone werkwijze; teksten op volgorde leggen niet. De hulp bij de grens in deze app, met één docent en twee teksten tegelijk, is niet onderzocht. De app beslist daarom niets zelf en toont de onzekerheid.

## Betrouwbaarheid

- Slimme paarkeuze kan de betrouwbaarheid te hoog laten lijken: 0,97 tegenover 0,82 in één studie ([Vitello en Bramley 2017](https://www.cambridgeassessment.org.uk/Images/423984-the-effect-of-adaptivity-on-the-reliability-coefficient-in-comparative-judgement.pdf), samenvatting). Deze app kiest paren ook slim. Het split-half-getal is dus geen bewijs.
- [Lesterhuis e.a. 2022](https://www.frontiersin.org/articles/10.3389/feduc.2022.823895) vonden vier typen beoordelaars, maar het type verklaarde maar 2 tot 11% van welk aspect iemand noemde (gelezen). Een profiel van een collega zegt dus weinig.

## Staat een hogere tekst ook echt hoger?

Uit [`rangbanden-simulatie.ts`](rangbanden-simulatie.ts): klassen van 25 teksten, 200 per situatie, met de paarkeuze en de rekenkern van de app. Gokken geeft 50%.

| Het "betere" voorbeeld staat | echt beter bij 10 keer per tekst | bij 20 keer |
|---|---|---|
| 1 plaats hoger | 56 tot 59% | 57 tot 62% |
| 3 plaatsen hoger | 65 tot 75% | 71 tot 81% |
| 5 plaatsen hoger | 73 tot 85% | 81 tot 92% |
| 8 plaatsen hoger | 83 tot 94% | 91 tot 98% |

De simulatie neemt aan dat alle docenten dezelfde maatstaf hebben. De echte cijfers zijn eerder lager.

## Wat andere platforms doen

Alles hieronder is wat de aanbieder zelf zegt. Geen platform is van binnen bekeken.

- **Comproved:** leerlingen stellen een [eigen feedbackvraag](https://comproved.com/en/assessment/feedback-literacy/) en maken een [actieplan](https://comproved.com/en/assessment/feedback-action-plan/) van de feedback.
- **No More Marking:** AI doet [90% van de vergelijkingen](https://help.nomoremarking.com/en/article/ai-enhanced-custom-tasks-overview-c03pfu/). Bij een [herschrijfronde](https://help.nomoremarking.com/en/article/assessing-primary-writing-year-6-redraft-2026-1h8wbmz/) komen beide versies op één schaal.
- **RM Compare:** een rangorde wordt een [herbruikbare meetlat](https://compare.rm.com/help-centre/licence-centre-home/shared-standards/sharing-standards-with-live/). Nieuw werk moet passen bij vak, taak, niveau en doel. Het [basisplan is gratis](https://compare.rm.com/pricing/).
- **PeerStudio:** kiest [voorbeelden om mee te vergelijken](https://www.peerstudio.org) en signaleert zwakke feedback.

## Voorbeeldwerk, privacy en opslag

- De leerling heeft het auteursrecht op eigen werk. Een [modelbeleid voor scholen](https://kl.nl/wp-content/uploads/2015/10/Auteursrechtenbeleid-VO-scholen-Nederland.pdf) laat school, leerling en ouders tekenen voor gebruik (gelezen; een model, geen wettekst).
- Werk zonder naam kan nog steeds een persoonsgegeven zijn. Alleen [echt anonieme gegevens](https://www.edpb.europa.eu/topics/ai-and-technology/anonymisation-pseudonymisation_nl) vallen daarbuiten.
- Safari kan opgeslagen gegevens wissen na [zeven dagen browsergebruik zonder bezoek aan de site](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria). Een bestand blijft nodig als back-up.

## Niet onderzocht

Geen docent heeft de plannen beoordeeld. Gesproken feedback, passages aanwijzen en zelfbeoordeling vooraf zijn niet apart nagezocht: hun waarde is open, niet weerlegd.
