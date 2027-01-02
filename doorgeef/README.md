# Doorgeefpunt: delen met een link

De docent tikt op "Deel met collega" en krijgt een link. De collega opent die en vergelijkt meteen. De oordelen komen vanzelf bij de docent terug. Besluit van de eigenaar, 2 januari 2027. Dit is de enige dienst die de app gebruikt; zonder deze dienst werkt alles behalve de link, en delen kan dan met een bestand.

## Hoe het werkt

1. De browser van de docent maakt dezelfde inhoud als het deelbestand (`datasetToShare` in `exportImport.ts`): geen bestandsnamen, geen oordelen, geen cijfers. Die wordt ingepakt met gzip, versleuteld en in stukken verstuurd.
2. De link is `https://loumeister.github.io/comparatief-beoordelen/#deel=<geheim>`. Alles achter `#` stuurt een browser niet mee naar een server.
3. De browser van de collega haalt de stukken op, ontsleutelt ze en opent ze langs dezelfde weg als een deelbestand (`openDataset`).
4. Na elk oordeel stuurt de browser van de collega het eigen werk versleuteld terug, met de melding of de eigen ronde klaar is. Elke nieuwe versie vervangt de vorige.
5. Opent de docent de app, dan haalt die de antwoorden op. Is de collega klaar, dan voegt de app de oordelen toe langs dezelfde weg als een teruggestuurd bestand (`importDataset(file, into)`), dus dubbel binnenkomen telt niet dubbel. Is de collega nog bezig, dan staat er alleen hoe ver, met een knop om ze toch al toe te voegen. Reden: met een half deel denkt de app dat alle beoordelaars er zijn, en laat ze de docent de rest doen (`getProgress`).

## Sleutels

- Geheim in de link: 32 willekeurige bytes. Met HKDF-SHA-256 volgen daaruit, met een eigen label: het adres van de doos (16 bytes), het leesbewijs (32 bytes), de sleutel voor de teksten en de sleutel voor de antwoorden.
- De dienst krijgt het adres en het leesbewijs. Daaruit is het geheim niet terug te rekenen. Van het leesbewijs en het beheerbewijs bewaart de dienst alleen de SHA-256.
- Beheerbewijs: 32 willekeurige bytes, alleen in de browser van de docent. Nodig om antwoorden op te halen en in te trekken. Het staat in `localStorage` en nooit in een back-up of deelbestand.
- AES-256-GCM, een nieuwe willekeurige nonce per stuk. Meegetekend worden de soort, het nummer en het totaal, zodat de dienst geen stukken kan weglaten of verwisselen.
- Elke collega krijgt een eigen antwoordvak met een willekeurig nummer.

## Wat de dienst bewaart

Per doos één Durable Object in de EU (`jurisdiction("eu")`): de versleutelde stukken, per collega het laatste versleutelde antwoord, de twee hashes, grootte, en maak- en vervaldatum. De dienst schrijft geen logboek. Cloudflare ziet bij elk verzoek wel het IP-adres, de tijd en de grootte.

Na 30 dagen wist een alarm alles. "Trek de link in" wist de inhoud meteen; alleen een leeg merkteken blijft tot de vervaldatum, zodat niemand dezelfde link opnieuw kan vullen.

## Grenzen

| Wat | Grens |
|---|---|
| Inhoud van een doos | 80 MB, in stukken van 1 MB |
| Antwoord | 1 MB per collega, 20 collega's per doos |
| Alle dozen samen | 4 GB gereserveerd (gratis laag: 5 GB) |
| Nieuwe dozen | 300 per dag samen, en 10 per minuut per IP-adres (bij benadering) |
| Bewaren | 30 dagen |

Dit draait op Workers Free. Boven een grens van die laag geeft Cloudflare een fout en geen rekening. Misbruik kan de link dus tijdelijk onbruikbaar maken, maar kost niets; het bestand blijft werken.

## Dreigingsbeeld

| Wie | Kan | Kan niet, of wat we doen |
|---|---|---|
| Cloudflare, of wie in de opslag komt | Zien dat er een doos is, hoe groot, wanneer en vanaf welk IP-adres; dozen weigeren of wissen | Teksten, titel, namen of oordelen lezen of ongemerkt veranderen |
| Wie de link heeft (ook het chatprogramma) | De teksten lezen en een antwoord insturen | Hetzelfde geldt nu voor het bestand. De docent kan de link intrekken. Een antwoord onder de naam van de docent wordt nooit vanzelf toegevoegd; eindoordelen worden genegeerd |
| Wie een kwaadaardige link stuurt | Een verzonnen opdracht laten openen | Zelfde strenge lezing als een bestand (DOMPurify, alleen jpeg); oordelen en instellingen worden weggegooid; uitgepakt hooguit 200 MB |
| Een vreemde op internet | Dozen maken tot de grens | Geen kosten; zie Grenzen |
| Wie GitHub Pages of de repository beheert | De app zelf veranderen | Dat kan nu ook al |

Intrekken haalt niet terug wat een collega al heeft geopend: dat staat in diens browser.

## Privacy in gewone taal

Leerlingteksten blijven persoonsgegevens, ook versleuteld. Wie de link gebruikt, zet ze tijdelijk bij Cloudflare, onleesbaar voor Cloudflare en voor de maker van de app. De school blijft verantwoordelijk; of dit mag, kan per school verschillen. Daarom vraagt de app het eerst, in één venster met "Maak link" en daarnaast "Liever een bestand". Er gaat niets weg voordat de docent op "Maak link" klikt.

## Verzoeken

Alle adressen beginnen met `/v1/<adres>`. Bewijzen gaan in `Authorization: Bearer`. CORS staat open voor elk webadres: er zijn geen cookies, en zonder bewijs is er niets te halen.

| Verzoek | Bewijs | Doet |
|---|---|---|
| `POST /v1/<adres>` `{stukken, bytes, lezen, beheer}` | – | Maakt een doos als die er nog niet is; reserveert de ruimte |
| `PUT /v1/<adres>/stuk/<n>` | beheer | Zet een stuk neer, zolang de doos niet compleet is |
| `GET /v1/<adres>` | lezen | Aantal stukken en vervaldatum; 404 als de doos niet compleet, ingetrokken of verlopen is |
| `GET /v1/<adres>/stuk/<n>` | lezen | Een stuk |
| `PUT /v1/<adres>/antwoord/<vak>` | lezen | Zet of vervangt een antwoord |
| `GET /v1/<adres>/antwoorden` | beheer | De antwoorden met hun versie |
| `DELETE /v1/<adres>` | beheer | Trekt in en wist |
