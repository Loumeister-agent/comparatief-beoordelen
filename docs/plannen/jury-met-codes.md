# De klas als jury, met telling

**Nummer:** PLAN-33 · **Moeite:** middel · **Stand:** niet begonnen; begint pas als de versie met handopsteken in de klas is geprobeerd

**Wat de docent merkt.** Leerlingen vergelijken op hun eigen apparaat dezelfde zes paren verzonnen teksten en leveren een korte code in. Je plakt alle codes en ziet per paar hoe de klas koos.

**Waarom.** Ook stille leerlingen kiezen dan, en je ziet waarover de klas verdeeld is. Vergelijken leidt vaker tot feedback op inhoud; leerwinst is niet aangetoond ([bron](../onderzoek/vergelijken-en-leren.md#leren-door-vergelijken-en-reviseren)). Dat de telling iets toevoegt aan handopsteken, is een eigen inschatting.

**Waar in de code.** Een route voor leerlingen in `App.tsx`, `TextPair` voor de paren, teksten uit `PRACTICE_TEXTS` in `practice.ts`, en een kleine module voor de code. De uitkomst komt op het bordscherm dat de eerste vijf opleveren.

**Afhankelijk van.** De klas als jury in lichte vorm en het bordscherm.

**Valkuilen**
- Geef iedereen dezelfde paren. Bij willekeurige paren krijgt elk paar maar enkele stemmen.
- Zes keuzes met "gelijkwaardig" zijn 729 mogelijkheden. Drie tekens uit een alfabet van 32 zijn genoeg, met ruimte voor controle op typefouten. Het formaat van `choices-link.ts` is hiervoor te zwaar.
- Gelijke codes zijn normaal: de app kan een dubbele inzending niet herkennen. Laat de docent het aantal codes met de klas vergelijken.
- Verander je de paren of de teksten, dan betekenen oude codes iets anders. Zet een versie in de code.
- `quality` in `practice.ts` is geen sleutel met goede antwoorden. Toon geen score en geen "goed" of "fout".

**Klaar als**
- De leerlingpagina niets opslaat, geen naam vraagt en geen netwerkverzoek met keuzes doet.
- De docent per paar de verdeling ziet, zonder ranglijst en zonder uitkomst per leerling.
- Een test codes heen en terug vertaalt en typefouten weigert.
