# Opmerkingen inspreken

**Nummer:** PLAN-35 · **Moeite:** onbekend · **Stand:** wacht op een technische voorwaarde

**Wat de docent merkt.** Je spreekt een opmerking in en leest hem meteen als tekst terug, klaar om aan te passen.

**Waarom.** Inspreken kan sneller zijn dan typen, vooral op een telefoon. No More Marking werkt met ingesproken opmerkingen. Het effect op deze app is een eigen inschatting.

**Voorwaarde.** Spraakherkenning in het Nederlands die **op het apparaat zelf** draait. Een browser kan geluid ook naar een dienst sturen, en dan verlaat wat je over een leerling zegt de browser. Of Nederlands op het apparaat werkt, is niet bevestigd. Zoek dat eerst uit.

**Waar in de code.** Een knop bij het opmerkingveld in `Compare.tsx`. De uitkomst is gewone tekst in `commentA` of `commentB`; er is geen nieuwe opslag.

**Afhankelijk van.** Niets in de app.

**Valkuilen**
- Toon de knop alleen als herkenning op het apparaat zeker is, en val niet stil terug op een dienst.
- Bewaar geen geluid.
- Een toetsenbord met eigen dicteerknop doet dit op veel telefoons al. Dat kan genoeg zijn.

**Klaar als**
- In het netwerkverkeer te zien is dat er geen geluid of tekst weggaat.
- Typen hetzelfde blijft werken.
