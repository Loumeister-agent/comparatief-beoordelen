import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, CheckCircle, AlertCircle } from 'lucide-react';
import { HeaderNav } from '@/components/HeaderNav';

const ReadMe = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen">
      {/* Header */}
      <div>
        <div className="max-w-4xl mx-auto px-4 sm:px-8 pt-4 pb-6">
          <div className="flex items-start justify-between mb-4">
            <Button
              variant="ghost"
              onClick={() => navigate('/')}
            >
              <ArrowLeft className="w-4 h-4" />
              Terug naar overzicht
            </Button>
            <HeaderNav />
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold leading-none tracking-tight mb-3">Handleiding</h1>
          <p className="text-xl text-muted-foreground">
            Stap voor stap uitleg over vergelijkende beoordeling
          </p>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-4xl mx-auto px-4 sm:px-8 pb-12 space-y-6">

        {/* Quick Start */}
        <Card>
          <CardHeader>
            <CardTitle>Snel aan de slag</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p>
              <strong>Eerst oefenen?</strong> Kies op het startscherm "Probeer het met 12 verzonnen teksten". Een deel van de keuzes is al ingevuld als voorbeeld. Jij maakt de laatste zes en ziet daarna een uitslag met uitleg. De oefening verwijder je via "Meer".
            </p>
            <p>In drie stappen van leerlingteksten naar een uitslag:</p>
            <ol className="list-decimal list-inside space-y-2">
              <li><strong>Maak een opdracht aan</strong>: klik op "Nieuwe opdracht", kies de teksten en kies hoe vaak je elke tekst wilt vergelijken. Je ziet vooraf hoeveel werk dat is.</li>
              <li><strong>Vergelijk</strong>: je krijgt steeds twee teksten te zien. Klik op de betere. Ga door tot de app zegt dat je klaar bent.</li>
              <li><strong>Bekijk de resultaten</strong>: na een eerste ronde zie je drie of vijf groepen, bij meer vergelijkingen een rangorde met cijfers. Je kunt ze downloaden als Excel of PDF.</li>
            </ol>
            <p className="text-sm text-muted-foreground mt-2">
              Dat is alles! Hieronder vind je uitgebreidere uitleg per onderdeel.
            </p>
          </CardContent>
        </Card>

        {/* Why this app */}
        <Card>
          <CardHeader>
            <CardTitle>Waarom deze app?</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p>
              Twee docenten die dezelfde tekst beoordelen, komen vaak tot een ander cijfer. Met deze app geef je niet meteen een cijfer, maar kies je steeds: "welke van deze twee is beter?" Uit al die keuzes berekent de app hoe de teksten zich tot elkaar verhouden.
            </p>
            <ul className="list-disc list-inside space-y-1 text-muted-foreground">
              <li><strong>Gratis</strong> en zonder account.</li>
              <li><strong>De teksten blijven in je browser</strong> tot je ze zelf deelt.</li>
              <li><strong>Het is wel werk.</strong> Een eerste ronde met 28 teksten is ongeveer 98 keuzes, naar schatting 3,5 tot 6,5 uur. Dat is niet per se sneller dan cijfers geven. Je kunt het over meer dagen verdelen.</li>
            </ul>
            <p className="text-sm bg-muted/50 p-3 rounded-lg">
              <strong>Geschikt voor:</strong> elke schrijfopdracht waarbij je wilt weten hoe leerlingen zich tot elkaar verhouden — betogen, verhalen, verslagen, brieven, en meer.
            </p>
          </CardContent>
        </Card>

        {/* What is CJ */}
        <Card>
          <CardHeader>
            <CardTitle>Wat is vergelijkende beoordeling?</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p>
              Bij vergelijkende beoordeling geef je <strong>niet direct een cijfer</strong>. Je vergelijkt steeds twee teksten en kiest welke beter is. Uit al die vergelijkingen berekent de app een volgorde.
            </p>

            <div>
              <h4 className="font-semibold mb-2">Wat kun je ervan verwachten?</h4>
              <ul className="list-disc list-inside space-y-1 text-muted-foreground">
                <li>Je hoeft geen punten te tellen: je zegt alleen welke tekst beter is.</li>
                <li>Hoe vaker elke tekst aan de beurt komt, hoe steviger de uitslag. Helemaal zeker wordt het nooit.</li>
                <li>Doe je het alleen, dan is het jouw oordeel. Een collega kan anders kiezen.</li>
              </ul>
            </div>

            <p className="text-sm bg-muted/50 p-3 rounded-lg">
              <strong>In gewone woorden:</strong> stel dat je een klas op lengte wilt zetten, maar je mag steeds maar twee kinderen naast elkaar zien. Na een paar keer weet je wie bij de langen hoort en wie bij de korten. Voor de precieze plek in de rij moet je vaker kijken. En kinderen die bijna even lang zijn, blijven lastig.
            </p>
          </CardContent>
        </Card>

        {/* Step 1: Upload */}
        <Card>
          <CardHeader>
            <CardTitle>Stap 1: Opdracht aanmaken</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p>Klik op <strong>"Nieuwe opdracht"</strong> op het startscherm.</p>

            <div>
              <h4 className="font-semibold mb-2">Teksten toevoegen</h4>
              <p className="text-muted-foreground mb-2">Er zijn twee manieren:</p>
              <ul className="list-disc list-inside space-y-2 text-muted-foreground">
                <li>
                  <strong>Foto, pdf of Word</strong> — kies of sleep foto's van handgeschreven teksten (.jpg of .png), pdf's, Word-bestanden (.docx) of tekstbestanden (.txt). Elk bestand wordt een aparte leerlingtekst, ook een pdf met meer bladen. Staat de hele klas in één pdf, klik dan op "Verdeel over leerlingen" en wijs aan op welk blad elke leerling begint. Heb je meer foto's van één leerling, klik dan bij de volgende foto op "Hoort bij Tekst 1". Heet een foto bijvoorbeeld IMG_2031, dan typ je bij het afdekken van wie de tekst is. Die naam zie je bij de uitslag, niet bij het vergelijken.
                </li>
                <li>
                  <strong>Teksten op papier</strong> — typ de namen van de leerlingen, één per regel (of anonieme codes zoals "Tekst 1", "Tekst 2"). Tijdens het vergelijken zie je dan een kaartje met de naam in plaats van de volledige tekst.
                </li>
              </ul>
            </div>

            <div>
              <h4 className="font-semibold mb-2">Namen afdekken</h4>
              <ul className="list-disc list-inside space-y-1 text-muted-foreground">
                <li><strong>Foto's en pdf's</strong> — voor het vergelijken kijk je alle bladen na. Bovenaan elk eerste blad is een strook afgedekt. Met "Ook op de volgende bladen" geldt dat voor elk blad. Bedekt de strook ook de tekst zelf, maak hem dan minder hoog of zet hem uit. Je kunt zelf vakken toevoegen. Na het starten kun je dit niet meer wijzigen. Zie je later nog een naam, maak de opdracht dan opnieuw.</li>
                <li><strong>Getypte teksten</strong> — namen uit de bestandsnamen of de namenlijst zie je tijdens het vergelijken als [naam]. Met "Toon de namen" zie je de tekst zoals hij is ingeleverd. De bewaarde tekst en je downloads veranderen niet. In een afbeelding in een Word-bestand dekt de app niets af.</li>
                <li><strong>Deel met collega</strong> — de bestandsnamen gaan niet mee. In een getypte tekst zelf blijven namen wel staan; je collega ziet ze op het scherm als [naam] en kan ze tonen. Alleen jouw opdracht en je eigen back-up onthouden welk bestand bij welke tekst hoort.</li>
                <li>De app kan een naam missen, en een handschrift of de inhoud kan ook verraden wie het schreef.</li>
              </ul>
            </div>

            <div>
              <h4 className="font-semibold mb-2">Hoe vaak vergelijken?</h4>
              <p className="text-muted-foreground mb-2">
                Met de schuif kies je hoe vaak elke tekst gemiddeld aan de beurt komt. Je ziet meteen het aantal keuzes, de geschatte tijd en wat je ervan mag verwachten.
              </p>
              <ul className="list-disc list-inside space-y-1 text-muted-foreground">
                <li><strong>5 tot 7 keer: eerste indruk.</strong> Je krijgt drie groepen en een lijst met twijfelgevallen. Geen cijfers, ook niet in de downloads. De app stelt 7 keer voor.</li>
                <li><strong>8 of 9 keer: eerste indruk, fijner verdeeld.</strong> Je krijgt vijf groepen met twijfelgevallen, ook zonder cijfers. Daarvoor zijn minstens 10 teksten nodig; met minder blijven het drie groepen.</li>
                <li><strong>10 tot 13 keer: redelijk beeld.</strong> Je krijgt een rangorde met cijfers. De cijfers geven alleen een richting.</li>
                <li><strong>14 tot 20 keer: vrij stevig beeld.</strong> Ook dan zegt een klein verschil in cijfer weinig.</li>
              </ul>
              <p className="mt-2 text-muted-foreground">
                Dit zijn schattingen uit onderzoek en een simulatie, geen belofte. Je krijgt elk paar maar één keer. Met 8 teksten kom je dus alleen tot 7 keer; voor meer heb je collega's nodig. Met minder dan 11 teksten krijg je in je eentje nooit cijfers: daarvoor moet er een collega bij. Het aantal verander je later via "Meer" en dan "Aantal vergelijkingen" op het startscherm. Je keuzes blijven meetellen.
              </p>
            </div>

            <div>
              <h4 className="font-semibold mb-2">Instellingen</h4>
              <ul className="list-disc list-inside space-y-1 text-muted-foreground">
                <li><strong>Titel</strong> — geef de opdracht een herkenbare naam (bijv. "Betoog 3V").</li>
                <li><strong>Leerdoel</strong> (optioneel, uitklapbaar) — staat tijdens het vergelijken boven de teksten. Sprak je bij een eerdere opdracht iets af voor de volgende keer, dan zie je dat hier terug met de knop <strong>"Neem over als leerdoel"</strong>.</li>
                <li><strong>Genre</strong> (optioneel, uitklapbaar) — bijv. "Betoog", "Verhaal", "Verslag". Puur voor je eigen overzicht.</li>
              </ul>
            </div>

            <p className="text-sm text-muted-foreground">
              Je kunt later altijd leerlingen toevoegen, verwijderen of de naam bij een tekst verbeteren via "Meer" en dan "Leerlingbeheer" bij de opdracht op het startscherm. Een nieuwe tekst kies je als Word-bestand, foto of pdf en krijgt een nummer. Typ je alleen een naam, dan zie je die bij het vergelijken. De uitslag kan door een wijziging verschuiven. Cijfers die je al had, blijven staan. Een nieuwe leerling krijgt pas een plek en een cijfer na een paar vergelijkingen, meestal 3.
            </p>
          </CardContent>
        </Card>

        {/* Step 2: Compare */}
        <Card>
          <CardHeader>
            <CardTitle>Stap 2: Vergelijken</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p>
              Klik op <strong>"Start met vergelijken"</strong> of <strong>"Ga verder"</strong> bij een opdracht. Je ziet twee teksten naast elkaar.
            </p>

            <div>
              <h4 className="font-semibold mb-2">Wat moet je doen?</h4>
              <ol className="list-decimal list-inside space-y-1 text-muted-foreground">
                <li>Lees beide teksten.</li>
                <li>Klik op de knop van de <strong>betere</strong> tekst.</li>
                <li>Zijn ze echt even goed? Klik dan op <strong>"Gelijkwaardig"</strong>.</li>
                <li>Het volgende paar verschijnt automatisch.</li>
              </ol>
            </div>

            <div>
              <h4 className="font-semibold mb-2">Sneltoetsen (optioneel)</h4>
              <p className="text-muted-foreground mb-2">Als je snel wilt werken, kun je het toetsenbord gebruiken:</p>
              <ul className="list-disc list-inside text-muted-foreground">
                <li><strong>A</strong> — kies de linker tekst</li>
                <li><strong>B</strong> — kies de rechter tekst</li>
                <li><strong>T</strong> — gelijkwaardig</li>
              </ul>
            </div>

            <div>
              <h4 className="font-semibold mb-2">Opmerkingen</h4>
              <p className="text-muted-foreground">
                Onder elke tekst kun je een korte opmerking typen, bijvoorbeeld de eerste verbetering. Dit is optioneel en telt niet mee voor de uitslag. Klik je in het veld, dan verschijnen het leerdoel en je eigen eerdere opmerkingen uit deze opdracht, tot het volgende paar; klik op een opmerking om haar over te nemen. Opmerkingen over de twee teksten in beeld en opmerkingen met een naam die de app kent, staan er niet bij. Je ziet de opmerkingen terug bij de resultaten per leerling en in de leerlingfeedback.
              </p>
            </div>

            <div>
              <h4 className="font-semibold mb-2">Wanneer stoppen?</h4>
              <p className="text-muted-foreground">
                Bovenaan zie je een voortgangsbalk. Is het gekozen aantal gehaald, dan krijg je geen nieuwe paren meer en zie je een rode krul met <strong>"Klaar"</strong>. Na een eerste ronde kun je echt stoppen, of bij de resultaten kiezen voor "Doorgaan voor cijfers". Je krijgt elk paar maar één keer. Bij een kleine groep kunnen de paren op zijn voordat het gekozen aantal is gehaald; laat dan een of meer collega's meebeoordelen. De app zegt hoeveel beoordelaars nodig zijn en hoeveel vergelijkingen ieder ongeveer doet. Kies je "Deel met collega", dan doet ieder een deel: met twee beoordelaars ongeveer de helft. Is jouw deel klaar, dan stopt de app en wacht je op de link of het bestand van je collega. Met "Toch alleen verder" ga je zelf door. Bij opdrachten van voor deze keuze stopt de app niet bij een deel. Met "Resultaten" bovenaan bekijk je altijd de tussenstand.
              </p>
              <p className="mt-2 text-muted-foreground">
                Ben je klaar en wil je een keuze herzien? Dat kan met "Mijn oordelen" bij de opdracht op het startscherm, soms onder "Meer".
              </p>
            </div>

            <div>
              <h4 className="font-semibold mb-2">Tips</h4>
              <ul className="list-disc list-inside text-muted-foreground space-y-1">
                <li>Kies altijd de betere tekst, ook als het verschil klein is. Gebruik "Gelijkwaardig" alleen als ze echt even goed zijn.</li>
                <li>Wees consistent: gebruik dezelfde criteria bij elke vergelijking.</li>
                <li>Je kunt op elk moment stoppen: elke keuze is meteen bewaard. Op het startscherm staat hoeveel keuzes en tijd je nog te gaan hebt. Opdrachten die klaar zijn, staan daar bij elkaar onder "Klaar". Op het startscherm stelt de app ook een back-up voor zolang er keuzes zijn die nog niet in een bestand staan.</li>
                <li>Maak je geen zorgen over fouten. Eén verkeerd oordeel verandert de uitslag meestal weinig, en je kunt het herzien.</li>
              </ul>
            </div>
          </CardContent>
        </Card>

        {/* Step 3: Results */}
        <Card>
          <CardHeader>
            <CardTitle>Stap 3: Resultaten bekijken</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p>
              Klik op <strong>"Resultaten"</strong> bij een opdracht. Wat je ziet, hangt af van hoe vaak de teksten zijn vergeleken.
            </p>

            <div>
              <h4 className="font-semibold mb-2">Na een eerste ronde: drie of vijf groepen</h4>
              <p className="text-muted-foreground">
                Is elke tekst gemiddeld minder dan 10 keer vergeleken, dan zie je groepen, zonder cijfers. Tot gemiddeld 8 keer zijn dat een bovenste, middelste en onderste groep. Vanaf gemiddeld 8 keer zijn het er vijf, als je minstens 10 teksten hebt: bovenste, tweede, middelste, vierde en onderste. Bij "Twijfel" ligt de tekst dicht bij de grens met een andere groep: lees die nog eens. In nagespeelde klassen stonden met drie groepen ongeveer 6 van de 10 teksten in de goede groep; met gokken zijn dat er 3. Met vijf groepen waren dat er 4 of 5, en met gokken 2. 8 of 9 van de 10 stonden dan in de goede groep of in die ernaast. Vijf groepen zeggen dus meer over de plek, maar zitten er vaker naast, en meer dan de helft van de teksten is een twijfelgeval. Voeg je een leerling toe of verwijder je er een, dan kan het gemiddelde zakken en zie je weer drie groepen tot je verder vergelijkt. Gebruik de groepen dus als startpunt, bijvoorbeeld om te kiezen welke teksten je nog eens leest. Opdrachten van voor deze keuze houden hun cijfers, zolang je het aantal niet wijzigt. Had een opdracht al cijfers, dan blijven die staan, ook als je een leerling toevoegt of verwijdert.
              </p>
            </div>

            <div>
              <h4 className="font-semibold mb-2">Vanaf gemiddeld 10 keer: rangorde en cijfers</h4>
              <ul className="list-disc list-inside space-y-2 text-muted-foreground">
                <li>
                  <strong>Rangorde</strong> — alle teksten gesorteerd van best naar minst goed. Klik op een naam om de tekst zelf te lezen, met alle vergelijkingen en opmerkingen. Cijfers overnemen? Klik boven de namen op <strong>Leerling</strong>, dan staan ze op alfabet.
                </li>
                <li>
                  <strong>Cijfer</strong> — automatisch berekend. De gemiddelde leerling krijgt standaard een 7,0. Boven de cijferlijn kies je zelf het laagste en het hoogste cijfer.
                </li>
                <li>
                  <strong>De cijferlijn</strong>: elke tekst ligt als een blad op de plek van het cijfer. Zo zie je welke teksten dicht bij elkaar liggen en waar een gat zit.
                </li>
                <li>
                  <strong>Plek</strong>: de stip is het cijfer (op een telefoon staat hij onder de naam). De veeg laat zien hoeveel een cijfer nog kan verschuiven. Hoe breder de veeg, hoe minder zeker het cijfer.
                </li>
                <li>
                  <strong>Label</strong> — volgt uit het cijfer. Boven het gemiddelde van de groep is Bovengemiddeld, en ver daarboven Topgroep. Op of onder het gemiddelde is Gemiddeld, en ver daaronder Ondergemiddeld. Bij hetzelfde cijfer hoort altijd hetzelfde label.
                </li>
              </ul>
            </div>

            <div>
              <h4 className="font-semibold mb-2">Betrouwbaarheid</h4>
              <p className="text-muted-foreground mb-2">Bovenaan zie je of het gekozen aantal is gehaald. Meer vergelijkingen maken de uitslag steviger, maar een garantie is er nooit.</p>
              <ul className="space-y-2">
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-5 h-5 text-secondary flex-shrink-0 mt-0.5" />
                  <span className="text-muted-foreground"><strong>Eerste ronde klaar</strong> of <strong>Klaar met vergelijken</strong>: het gekozen aantal is gehaald en alle teksten hangen via vergelijkingen met elkaar samen.</span>
                </li>
                <li className="flex items-start gap-2">
                  <AlertCircle className="w-5 h-5 text-foreground flex-shrink-0 mt-0.5" />
                  <span className="text-muted-foreground"><strong>Bijna klaar</strong>: elke tekst zit dicht bij het gekozen aantal. De rangorde is bruikbaar, maar met meer vergelijkingen wordt hij zekerder.</span>
                </li>
                <li className="flex items-start gap-2">
                  <AlertCircle className="w-5 h-5 text-foreground flex-shrink-0 mt-0.5" />
                  <span className="text-muted-foreground"><strong>Tussenstand</strong> of <strong>Voorlopige uitslag</strong>: er zijn nog te weinig vergelijkingen. Klik op "Verder vergelijken". Zie je die knop niet, dan heb je alle paren gehad. Er staat dan bij wat nog helpt, bijvoorbeeld een collega laten meebeoordelen.</span>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="font-semibold mb-2">Downloaden</h4>
              <p className="text-muted-foreground">
                Je kunt de resultaten downloaden als <strong>Excel</strong> (handig voor in je cijferadministratie), <strong>PDF</strong> (handig om uit te printen), of via "Meer" als <strong>CSV</strong> (voor eigen verwerking). <strong>Leerlingfeedback</strong> geeft een PDF met per leerling een blad: de opmerkingen en schrijflijnen voor "Mijn volgende stap". Je ziet bij wie nog een opmerking ontbreekt en typt die daar meteen; met <strong>Lees tekst</strong> haal je de tekst erbij. Zo'n opmerking telt niet als keuze en gaat mee in back-ups en in bestanden voor een collega. Het cijfer staat er alleen op als je dat aanvinkt. Label, groep en plaats in de rangorde staan er nooit op: die zie alleen jij. Op het blad staat de naam van de leerling bovenaan, als die in de bestandsnaam staat of als je hem typte. In de andere bestanden staat bij "Tekst 1" ook de bestandsnaam, zodat je weet van wie de tekst is.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Les */}
        <Card>
          <CardHeader>
            <CardTitle>In de les</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p>
              In de tab <Link to="/in-de-les" className="underline">In de les</Link> staat alles wat je met de klas doet, los van het beoordelen.
            </p>

            <div>
              <h4 className="font-semibold mb-2">Oud en nieuw</h4>
              <p className="text-muted-foreground">
                Heeft een leerling de tekst herschreven? Klik op <strong>Oud en nieuw</strong> en kies de nieuwe versies. De app stelt voor bij welke leerling elk bestand hoort; kijk dat na. Je krijgt per leerling twee versies naast elkaar en kiest de betere. Pas na de laatste keuze zie je welke versie nieuw was. Het is een voorkeur, geen bewijs van vooruitgang: er komt geen cijfer bij en de uitslag van de opdracht verandert niet. Deel je de opdracht, dan krijgt je collega de nieuwe versies zonder jouw keuzes. Stuurt je collega keuzes terug, dan gaan die alleen mee met het bestand en niet met de link.
              </p>
            </div>

            <div>
              <h4 className="font-semibold mb-2">Andere klas</h4>
              <p className="text-muted-foreground">
                Houden de cijfers stand naast die van een andere klas? Klik bij de resultaten op <strong>Andere klas</strong>. Maakten beide klassen dezelfde schrijfopdracht, dan kies je 20 keer tussen een tekst uit elke klas. Welke uit welke komt, zie je niet. Daarna lees je of gelijk werk waarschijnlijk een ander cijfer kreeg en hoe zeker dat is. Een verschil van een paar tienden is zo niet te zien. Je kunt ook twee leerlingen uit verschillende klassen naast elkaar leggen; die keuze bewaart de app niet. Is de andere klas van een collega, vraag dan om de back-up en open die op het startscherm. De app verandert geen cijfer.
              </p>
            </div>

            <div>
              <h4 className="font-semibold mb-2">Klasbeeld</h4>
              <p className="text-muted-foreground">
                Klik op <strong>Klasbeeld</strong> om alle opmerkingen per groep bij elkaar te zien. Dat zijn altijd drie groepen. Namen die de app kent, staan er als [naam]; initialen en andere namen blijven staan. Klik op de opmerking die een les waard is: dat is je lespunt. Je kunt de woorden nog aanpassen. De app bewaart het bij de opdracht. Je ziet wat opviel tijdens het vergelijken, niet hoe vaak iets in de klas voorkomt.
              </p>
            </div>

            <div>
              <h4 className="font-semibold mb-2">Laat zien in de klas</h4>
              <p className="text-muted-foreground">
                Hier zet je je lespunt, een vraag en twee of drie teksten op het bord, of alleen het lespunt. De teksten heten A, B en C, in willekeurige volgorde. Namen, cijfers, groepen en plaatsen komen er niet op. Lees de teksten eerst na: namen die de app niet kent en namen op een foto zijn niet afgedekt, en klasgenoten kunnen werk herkennen. Zet de beamer pas aan als het bord in beeld is: in de voorbereiding staan namen. <strong>Sluit bord</strong> brengt je eerst naar een leeg scherm, zodat je de beamer kunt uitzetten.
              </p>
            </div>

            <div>
              <h4 className="font-semibold mb-2">Voorbeeldmap</h4>
              <p className="text-muted-foreground">
                Wil je een tekst vaker gebruiken? Kies bij <strong>Laat zien in de klas</strong> voor <strong>Bewaar als voorbeeld</strong> en schrijf op waarom hij leerzaam is. De app bewaart een kopie met afgedekte namen, die blijft staan als je de opdracht verwijdert. Voor werk van een leerling vink je aan dat die het goed vindt. In je <Link to="/voorbeelden" className="underline">voorbeeldmap</Link> voeg je ook eigen teksten toe. De map zit niet in de back-up van een opdracht: maak er met <strong>Bewaar als bestand</strong> een eigen bestand van.
              </p>
            </div>

            <div>
              <h4 className="font-semibold mb-2">De klas als jury</h4>
              <p className="text-muted-foreground">
                Met <Link to="/jury" className="underline">De klas als jury</Link> zet je twee verzonnen teksten op het bord. De klas stemt met handopsteken, legt een verschil uit en maakt één zin sterker. Je hebt er geen opdracht voor nodig en de app bewaart er niets van. Een goed antwoord is er niet: het gaat om de uitleg.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Team mode */}
        <Card>
          <CardHeader>
            <CardTitle>Samenwerken met collega's</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p>
              Je kunt dezelfde set teksten met meerdere collega's beoordelen. Dan hangt de uitslag minder af van de smaak van één docent, en je ziet achteraf precies wie wat beoordeeld heeft en waar jullie het oneens zijn.
            </p>

            <div className="p-3 bg-muted/50 rounded-lg text-sm text-muted-foreground">
              <strong>Wat is een "bestand" in dit geval?</strong> De app werkt met gewone computerbestanden, zoals een Word- of Excel-bestand. Je hoeft er niets mee te doen behalve het opslaan en doorsturen — de app regelt de rest zelf.
            </div>

            <div>
              <h4 className="font-semibold mb-3">Stap voor stap</h4>
              <ol className="space-y-4">
                <li className="flex gap-3">
                  <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center flex-shrink-0 mt-0.5 font-bold">1</span>
                  <div>
                    <p className="text-muted-foreground"><strong>Jij:</strong> maak de opdracht aan en upload de teksten. Klik dan op het startscherm bij de opdracht op <strong>"Deel met collega"</strong>. Er wordt een bestand gedownload naar je computer.</p>
                  </div>
                </li>
                <li className="flex gap-3">
                  <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center flex-shrink-0 mt-0.5 font-bold">2</span>
                  <div>
                    <p className="text-muted-foreground"><strong>Jij:</strong> stuur het gedownloade bestand naar je collega('s) — per e-mail of via Teams/WhatsApp. Klik op <strong>"Kopieer bericht"</strong> en plak dat erbij: daarin staan het adres van de app en de stappen voor je collega.</p>
                  </div>
                </li>
                <li className="flex gap-3">
                  <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center flex-shrink-0 mt-0.5 font-bold">3</span>
                  <div>
                    <p className="text-muted-foreground"><strong>Collega:</strong> opent de app op zijn of haar eigen apparaat, klikt op <strong>"Bestand openen"</strong> op het startscherm en kiest het ontvangen bestand. Vul bij het begin van het beoordelen je naam in — dat is belangrijk zodat de app kan bijhouden wie wie is.</p>
                  </div>
                </li>
                <li className="flex gap-3">
                  <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center flex-shrink-0 mt-0.5 font-bold">4</span>
                  <div>
                    <p className="text-muted-foreground"><strong>Collega:</strong> de app begint meteen met vergelijken. Klik als je klaar bent op <strong>"Stuur terug"</strong>. Kopieer de link en plak hem in een bericht aan je collega. In de link staan alleen je keuzes en je naam, geen leerlingteksten en geen namen van leerlingen. Schreef je opmerkingen, kies dan <strong>"Maak bestand"</strong> en stuur dat: in de link passen ze niet.</p>
                  </div>
                </li>
                <li className="flex gap-3">
                  <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center flex-shrink-0 mt-0.5 font-bold">5</span>
                  <div>
                    <p className="text-muted-foreground"><strong>Jij:</strong> klik op de link van je collega en daarna op <strong>"Voeg toe"</strong>. Doe dat in de browser waarin je de opdracht maakte. Kreeg je een bestand, open het dan via <strong>"Bestand openen"</strong> op het startscherm. Je eigen oordelen blijven staan. Open je een link of bestand twee keer, dan telt alles toch één keer.</p>
                  </div>
                </li>
              </ol>
            </div>

            <div>
              <h4 className="font-semibold mb-2">Naam invullen is belangrijk</h4>
              <p className="text-muted-foreground">
                Wanneer een beoordelaar voor het eerst op de vergelijkpagina komt, vraagt de app: <em>"Wat is je naam?"</em> Werk je alleen, dan kun je dit leeg laten. Werk je samen, gebruik dan per collega een eigen naam. Zo kan de app later tonen wie welk oordeel gaf. Opmerkingen van een collega zie je pas als je eigen ronde klaar is, zodat ze je keuzes niet sturen. Je naam blijft op je eigen apparaat en gaat alleen mee in links en bestanden die je zelf deelt.
              </p>
            </div>

            <div>
              <h4 className="font-semibold mb-2">Beoordelaarsoverzicht</h4>
              <p className="text-muted-foreground">
                Zodra er meerdere beoordelaars zijn, staat op de resultatenpagina het overzicht <strong>"Beoordelaars"</strong>. Klik erop om het te openen. Daar zie je per collega hoeveel vergelijkingen hij/zij heeft gedaan en hoe goed de oordelen overeenkomen met de gezamenlijke rangorde.
              </p>
            </div>

            <div>
              <h4 className="font-semibold mb-2">Meningsverschillen</h4>
              <p className="text-muted-foreground">
                Als collega's het bij bepaalde paren oneens zijn, verschijnt het overzicht <strong>"Meningsverschillen"</strong>. Klik op <strong>"Bespreek meningsverschillen"</strong> om ze één voor één langs te lopen. Je kiest eerst zelf; daarna zie je wat iedereen koos en welke opmerkingen daarbij zijn geschreven. Spreek samen in één zin af waar je de volgende keer op let, als je wilt; die zin staat bij de resultaten. Bespreek het verschil en bewaar jullie eindoordeel. Voor de rangorde telt dat in plaats van de eerdere keuzes. Die blijven wel bewaard, en je kunt het eindoordeel later wijzigen.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Grading */}
        <Card>
          <CardHeader>
            <CardTitle>Cijfers instellen</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p>
              De cijfers zijn <strong>relatief</strong>: ze geven de positie van een leerling ten opzichte van de rest van de klas weer. Zolang je niets instelt, krijgt de gemiddelde leerling een 7,0.
            </p>

            <div>
              <h4 className="font-semibold mb-2">Laagste en hoogste cijfer</h4>
              <p className="text-muted-foreground mb-2">
                Bij de resultaten staan boven de cijferlijn het <strong>laagste</strong> en het <strong>hoogste cijfer</strong>. Pas ze aan en je ziet meteen hoe de cijfers verschuiven:
              </p>
              <ul className="list-disc list-inside text-muted-foreground space-y-1">
                <li>De zwakste tekst krijgt het laagste cijfer, de sterkste het hoogste. De rest komt ertussen, naar verhouding. Springt één tekst er ver uit, dan komen de andere dus dichter bij elkaar te liggen.</li>
                <li>Heb je ook cijfers vastgezet, dan gaan die voor. De andere cijfers verdeelt de app tussen het laagste cijfer, je vaste cijfers en het hoogste cijfer. Een vast cijfer mag ook lager of hoger zijn dan die grenzen; dan schuift de grens mee.</li>
                <li>Met <strong>"Terug naar automatisch"</strong> krijg je de oude cijfers terug. De gekozen afronding blijft staan.</li>
              </ul>
            </div>

            <p className="text-sm bg-muted/50 p-3 rounded-lg">
              <strong>Let op:</strong> omdat de cijfers relatief zijn, krijgt een klas met alleen uitstekende schrijvers dezelfde verdeling als een zwakke klas. Dit is inherent aan vergelijkende beoordeling — het systeem kan alleen zeggen wie <em>beter</em> is, niet hoe goed iemand in absolute zin is.
            </p>

            <div>
              <h4 className="font-semibold mb-2">Ijkpunten (vast cijfer instellen)</h4>
              <p className="text-muted-foreground mb-2">
                Wil je dat een specifieke tekst een bepaald cijfer krijgt? Klik op het <strong>potlood</strong> naast het cijfer in de resultatentabel en typ het vaste cijfer. De app past de andere cijfers daarop aan.
              </p>
              <ul className="list-disc list-inside text-muted-foreground space-y-1">
                <li><strong>Eén ijkpunt</strong> — het hele cijferbereik verschuift, de onderlinge verhoudingen blijven gelijk, zolang je geen laagste en hoogste cijfer hebt gekozen.</li>
                <li><strong>Meerdere ijkpunten</strong> — de app zoekt cijfers die zo goed mogelijk bij alle vaste cijfers passen. Ook een vastgezet cijfer kan daardoor iets anders uitvallen. Koos je een laagste en hoogste cijfer, dan krijgt elke vastgezette tekst precies jouw cijfer, behalve als vaste cijfers tegen de rangorde ingaan of als twee teksten op dezelfde plek staan; dan telt het midden.</li>
              </ul>
              <p className="text-muted-foreground mt-2">
                Heb je een cijfer vastgezet, dan zie je twee kolommen: het <strong>berekende cijfer</strong> en het <strong>geijkte cijfer</strong>. Gebruik dan het geijkte cijfer. Ijkpunten kun je altijd weer verwijderen.
              </p>
            </div>

            <div>
              <h4 className="font-semibold mb-2">De grens voldoende/onvoldoende</h4>
              <p className="text-muted-foreground">
                Zijn de teksten gemiddeld 10 keer of vaker vergeleken, klik dan bij de resultaten op <strong>"Bekijk de grens voldoende/onvoldoende"</strong>. Je leest twee teksten rond de 5,5 naast elkaar. De veeg laat zien tussen welke cijfers een tekst waarschijnlijk hoort. Past het cijfer niet bij wat je leest, zet het dan vast. De andere cijfers passen zich aan, en je ziet vooraf van welk tot welk cijfer ze dan lopen. Zet liever niet twee teksten vast die vlak bij elkaar liggen: dat vergroot of verkleint alle verschillen. Je kunt ook een andere grens kiezen. De app wijzigt zelf geen cijfer.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* FAQ */}
        <Card>
          <CardHeader>
            <CardTitle>Veelgestelde vragen</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="font-semibold">Hoeveel vergelijkingen moet ik doen?</p>
              <p className="text-sm text-muted-foreground">Dat kies je zelf. Elke vergelijking telt voor twee teksten: 28 teksten elk gemiddeld 7 keer is 98 keuzes, 10 keer is 140 en 20 keer is 280. Reken op 2 tot 4 minuten per keuze; korte teksten gaan sneller. Met een collega erbij doet ieder ongeveer de helft.</p>
            </div>
            <div>
              <p className="font-semibold">Wat als ik per ongeluk de verkeerde kies?</p>
              <p className="text-sm text-muted-foreground">Klik onder de vraag op "Ongedaan maken", of herzie de keuze later via "Mijn oordelen".</p>
            </div>
            <div>
              <p className="font-semibold">Worden mijn gegevens ergens opgeslagen?</p>
              <p className="text-sm text-muted-foreground">Alleen in je eigen browser. De app stuurt je teksten en keuzes niet naar een server. Zodra je een opdracht maakt, vraagt de app de browser om je werk niet zelf op te ruimen. Niet elke browser zegt dat toe; onderaan het startscherm zie je hoe het ervoor staat. Als je je browsergegevens wist, zijn je gegevens altijd weg — klik dus na elke sessie op "Maak back-up" bij de opdracht op het startscherm en bewaar het bestand op een veilige plek. Met "Bestand openen" zet je de opdracht terug, ook op een ander apparaat. Vul daar dezelfde naam in, dan herkent de app je eigen keuzes.</p>
            </div>
            <div>
              <p className="font-semibold">Kan ik de app op mijn telefoon gebruiken?</p>
              <p className="text-sm text-muted-foreground">Ja, maar een laptop of tablet werkt prettiger omdat je de twee teksten dan naast elkaar ziet. Op een telefoon schuif je opzij voor de andere tekst. Resultaten, "Mijn oordelen", "Stuur terug" en uitleg staan tijdens het vergelijken onder "Meer".</p>
            </div>
            <div>
              <p className="font-semibold">Kan ik later nog leerlingen toevoegen?</p>
              <p className="text-sm text-muted-foreground">Ja, via "Meer" en dan "Leerlingbeheer" bij de opdracht op het startscherm. De nieuwe leerling moet dan wel voldoende keer vergeleken worden. Is de klas al goed op weg, dan komt een cijfer of groep pas na 3 vergelijkingen met leerlingen die al een cijfer of groep hebben, of na 2 als je gemiddeld 5 keer per tekst koos. Voeg je er meer tegelijk toe, dan kan het ook eerder. Tot dan staat er hoeveel vergelijkingen hoogstens nog nodig zijn en telt de leerling niet mee voor de cijfers van de anderen.</p>
            </div>
            <div>
              <p className="font-semibold">Waarom is een tekst nog niet genoeg vergeleken?</p>
              <p className="text-sm text-muted-foreground">Klik op "Verder vergelijken". Heb je alle paren gehad, laat dan een collega meebeoordelen. In Excel en CSV heet dit "Onvoldoende gegevens", of bijvoorbeeld "Nog 2 vergelijkingen nodig voor een cijfer". Het systeem kiest automatisch de teksten die het meest nodig zijn.</p>
            </div>
            <div>
              <p className="font-semibold">Hoe nauwkeurig zijn de cijfers?</p>
              <p className="text-sm text-muted-foreground">Niet op de tiende. In nagespeelde klassen zat bij 10 keer per tekst ongeveer 1 op de 6 cijfers er meer dan een heel punt naast. Bij 20 keer was dat ongeveer 1 op de 11 met twee docenten, en 1 op de 8 als je alleen beoordeelt. Kijk vooral naar de rangorde en de labels en houd je eigen oordeel ernaast.</p>
            </div>
            <div>
              <p className="font-semibold">Mijn collega kan het bestand niet importeren — wat nu?</p>
              <p className="text-sm text-muted-foreground">Controleer of je collega het juiste bestand heeft (het eindigt op <code>.json</code>). Klik op "Bestand openen" op het startscherm en selecteer het bestand. Werkt het nog niet? Stuur het bestand eventueel als bijlage in een e-mail — soms blokkeert Teams bepaalde bestandstypen.</p>
            </div>
            <div>
              <p className="font-semibold">De link van mijn collega werkt niet — wat nu?</p>
              <p className="text-sm text-muted-foreground">Staat er dat de teksten hier niet staan? Open de link dan in de browser waarin je de opdracht maakte, of open eerst je back-up. Maakte je de opdracht op een ander webadres van de app, dan werkt alleen het bestand: open dat op dat adres. Klopt de link niet, dan viel er waarschijnlijk een stuk weg: kopieer hem opnieuw uit het bericht. Lukt het nog niet, vraag je collega dan om "Stuur terug" en "Maak bestand" te kiezen.</p>
            </div>
            <div>
              <p className="font-semibold">Mijn collega is niet zo handig met computers. Hoe leg ik het uit?</p>
              <p className="text-sm text-muted-foreground">Zeg gewoon: "Open de link die ik je stuur, klik op 'Bestand openen', kies het bestand dat ik je gestuurd heb, vul je naam in en ga dan vergelijken. Als je klaar bent, klik je op 'Stuur terug' en 'Kopieer link' en plak je die in een bericht aan mij." Meer hoeft je collega niet te weten.</p>
            </div>
          </CardContent>
        </Card>

        {/* Tips */}
        <Card>
          <CardHeader>
            <CardTitle>Tips voor een goed resultaat</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="list-disc list-inside space-y-2 text-muted-foreground">
              <li><strong>Wees consistent</strong> — beoordeel alle paren op dezelfde criteria. Bedenk van tevoren wat je belangrijk vindt (bijv. inhoud, structuur, taalgebruik).</li>
              <li><strong>Kies altijd</strong> — probeer altijd een voorkeur aan te geven, ook als het verschil klein is. "Gelijkwaardig" is alleen voor teksten die echt even goed zijn.</li>
              <li><strong>Blijf niet hangen</strong>: is het verschil klein, kies dan de tekst die je net iets beter vindt.</li>
              <li><strong>Verdeel het over meerdere sessies</strong> — zo blijf je scherp. Je kunt tussendoor pauzeren; je voortgang wordt bewaard.</li>
              <li><strong>Werk samen</strong> — met meer beoordelaars hangt het resultaat minder af van één persoon. Met twee beoordelaars doet ieder de helft van de vergelijkingen.</li>
            </ul>
          </CardContent>
        </Card>

        {/* Data & Privacy */}
        <Card>
          <CardHeader>
            <CardTitle>Gegevens en privacy</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <ul className="list-disc list-inside space-y-2 text-muted-foreground">
              <li>Alle data wordt <strong>lokaal in je browser</strong> opgeslagen. Er is geen account en de app stuurt je teksten nergens heen.</li>
              <li>Niemand anders kan bij je gegevens, tenzij je ze zelf exporteert en deelt.</li>
              <li>Als je je browsergegevens wist, zijn je gegevens weg. Ook een browser kan ze opruimen als je lang niet komt. Maak na elke sessie een back-up.</li>
              <li>Foto's nemen veel ruimte in, ook in een back-up of deelbestand: reken op ongeveer een halve MB per blad. Is het bestand te groot om te mailen, deel het dan via Teams.</li>
              <li>Voor het openen van de app heb je internet nodig.</li>
            </ul>
          </CardContent>
        </Card>

        {/* Back button */}
        <div className="text-center pb-8">
          <Button onClick={() => navigate('/')} size="lg">
            Terug naar overzicht
          </Button>
        </div>
      </div>
    </div>
  );
};

export default ReadMe;
