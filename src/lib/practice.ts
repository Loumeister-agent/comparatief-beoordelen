// Oefening voor een docent alleen: twaalf verzonnen betogen over dezelfde stelling. Een deel van de keuzes is al als
// voorbeeld ingevuld, zodat je na een paar keuzes de uitslag ziet.
import { db, type Judgement } from "@/lib/db";
import { pairKey } from "@/lib/utils";

/**
 * quality is de volgorde waarin de voorbeeldkeuzes zijn gemaakt (12 = sterkst), geen sleutel met goede antwoorden:
 * sommige teksten hebben goede argumenten en veel fouten, andere zijn netjes maar leeg.
 */
export const PRACTICE_TEXTS: { quality: number; content: string }[] = [
  { quality: 7, content: `Om half negen zit ik in de les, maar mijn hoofd ligt nog op mijn kussen. Zo voelt het bij bijna iedereen in mijn klas. Daarom vind ik dat school een uur later moet beginnen.

Ten eerste slapen jongeren anders dan volwassenen. In de puberteit word je 's avonds later moe. Je kunt wel om tien uur in bed gaan liggen, maar dan staar je naar het plafond.

Ten tweede leer je weinig als je moe bent. Bij ons in de klas zegt in het eerste uur bijna niemand iets. In het derde uur steekt de halve klas zijn hand op.

Ouders zeggen dat de dag dan te laat eindigt. Dat klopt, maar een uur les waarin je oplet is meer waard dan een uur waarin je slaapt.` },
  { quality: 3, content: `Ik ga het hebben over of school later moet beginnen. Ik vind van wel. School begint nu te vroeg en dat is niet fijn.

Je bent dan moe en als je moe bent is dat niet fijn. Ook moet je vroeg opstaan en dat is vervelend. In de winter is het ook nog donker en koud als je op de fiets zit.

Verder is het zo dat je dan langer kan slapen. Slapen is belangrijk want anders ben je moe.

Er zijn ook mensen die vinden dat school niet later moet beginnen. Dat is hun mening. Maar ik vind dus van wel.

Dit was mijn betoog over later beginnen met school.` },
  { quality: 11, content: `Stel je voor dat je baas je elke dag om vijf uur 's ochtends laat vergaderen. Je zou protesteren, en terecht. Toch vragen we van pubers iets wat daarop lijkt: presteren op een moment dat hun lichaam nog nacht heeft. School hoort daarom een uur later te beginnen.

Het belangrijkste argument is de biologische klok. Die verschuift in de puberteit, waardoor je later slaperig wordt en later wakker. Vroeg naar bed gaan helpt dus maar een beetje.

Tegenstanders wijzen op ouders die om acht uur naar hun werk moeten. Dat is een echt probleem in de onderbouw. Maar een school kan de kantine om acht uur openen voor wie dat nodig heeft. Dan lossen we het op voor een kleine groep, in plaats van iedereen moe te laten zijn.

Een uur later beginnen kost bijna niets. Slaperige leerlingen kosten elke dag iets.` },
  { quality: 8, content: `School moet later beginen, want nu slaapt de halve klas. Vorige week viel er bij wiskunde echt iemand in slaap, de docent merkte het pas toen hij begon te snurken.

Dat is grappig maar eigenlijk ook erg. Want hij mist dan de uitleg en moet het thuis zelf uitzoeken. Dan is hij weer laat klaar en gaat hij weer te laat naar bed. Zo kom je in een cirkel waar je niet meer uitkomt.

Sommige docenten zeggen: ga dan eerder naar bed. Maar wij hebben tot vijf uur les, daarna sport en dan nog huiswerk. Voor elf uur lukt dat gewoon niet.

Als school een uur later begint word die cirkel doorbroken. Je begint uitgerust, je snapt de uitleg en je bent sneller klaar met je huiswerk. Dus eigenlijk win je dat uur gewoon terug.` },
  { quality: 5, content: `Naar mijn mening dient de school op een later tijdstip aan te vangen. Hiervoor zijn diverse argumenten aan te dragen.

Ten eerste is een goede nachtrust van groot belang voor de ontwikkeling van jongeren. Ten tweede zorgt een later tijdstip voor betere prestaties. Ten derde is het beter voor de motivatie van de leerlingen.

Daarentegen zijn er ook nadelen te benoemen. Zo zal de schooldag later eindigen. Dit nadeel weegt echter niet op tegen de voordelen.

Concluderend kan gesteld worden dat een later aanvangstijdstip vele voordelen met zich meebrengt. Het is derhalve aan te bevelen dat scholen dit gaan invoeren.` },
  { quality: 9, content: `Ik ben tegen. Dat verwacht je misschien niet van iemand van vijftien, maar laat me het uitleggen.

Natuurlijk is een uur extra slaap fijn. Alleen: dat uur verdwijnt niet, het schuift. Wie nu om half vier vrij is, is dat straks om half vijf. Mijn voetbaltraining begint om vijf uur en ik moet er twintig minuten voor fietsen. Mijn broer werkt na school in de supermarkt en zou gewoon minder verdienen.

En gaan we echt langer slapen? Ik ken mezelf. Als ik weet dat ik een uur later mag opstaan, kijk ik een uur langer filmpjes.

Een betere oplossing is om geen toetsen meer in het eerste uur te geven. Dan heeft niemand last van een slaperig hoofd op het moment dat het telt, en houden we onze middag.` },
  { quality: 1, content: `school moet later beginnen want ik ben altijd moe en iedereen is moe. en de lessen zijn dan saai. ik vind dat ze gewoon om 10 uur moeten beginnen dat is veel beter.

en als je te laat komt krijg je ook nog straf terwijl je er niks aan kan doen want de bus is soms te laat. dat vind ik oneerlijk

ook is het eten in de kantine duur

dus school moet later` },
  { quality: 10, content: `Wie om kwart voor acht op de fiets zit, ziet ze rijden: rijen leerlingen met hun capuchon op en hun ogen half dicht. We zijn er zo aan gewend dat niemand het meer raar vindt. Ik wel. School moet een uur later beginnen.

Vooral de veiligheid wordt vergeten. In de winter fietsen wij in het donker, tussen de vrachtwagens, terwijl we nog niet wakker zijn. Een uur later is het licht.

Daarnaast begint ook een docent liever met een klas die antwoord geeft. Nu gaat het eerste uur op aan stil krijgen en wakker worden.

Het rooster wordt lastiger, zegt de schoolleiding. Dat geloof ik. Maar een rooster is door mensen gemaakt en kan door mensen worden veranderd. Mijn slaap niet.` },
  { quality: 4, content: `Ik vind dat school een uur later moet beginnen. Daar heb ik drie argumenten voor.

Mijn eerste argument is dat je dan beter uitgerust bent. Als je beter uitgerust bent, kun je beter leren.

Mijn tweede argument is dat het gezonder is. Veel jongeren slapen te weinig en dat is ongezond.

Mijn derde argument is dat je dan rustig kunt ontbijten. Veel leerlingen slaan het ontbijt over omdat ze geen tijd hebben.

Een tegenargument is dat je later thuis bent. Maar dat is niet zo erg.

Daarom vind ik dat school een uur later moet beginnen.` },
  { quality: 6, content: `Weet je wat raar is? Volwassenen klagen dat jongeren zo sloom zijn, maar ze zetten ons wel om half 9 in een lokaal. Mijn vader begint pas om 9 uur en die heeft eerst twee koppen koffie nodig!!

Ik vind dus dat school later moet beginnen. Puberhersens werken nou eenmaal anders, dat hebben we bij biologie gehad. Je lichaam maakt het slaapstofje later aan. Dan is het toch logisch dat je daar rekening mee houd?

En bedenk eens hoeveel mensen er minder te laat zouden komen. Dat scheelt ook werk voor de conciërge die nu elke ochtend briefjes staat uit te delen.

Oke, je bent dan later thuis. Maar eerlijk, wat doe je nou helemaal tussen 3 en 4? Precies.` },
  { quality: 12, content: `"Morgenstond heeft goud in de mond", zegt mijn oma als ik weer eens met kleine ogen aan tafel zit. Voor haar klopt dat. Voor een gemiddelde vijftienjarige niet, en daarom moet de school een uur later beginnen.

Dat pubers laat in slaap vallen is geen slechte gewoonte, maar een fase van het lichaam. Wie ze om zeven uur wekt, haalt ze uit het deel van de nacht waarin ze het geleerde van gisteren verwerken. We geven dus les, en halen daarna zelf een deel weer weg.

Het sterkste bezwaar is dat de middag korter wordt. Sportclubs en bijbaantjes komen in de knel. Dat is waar, en daarom stel ik voor om de pauzes en tussenuren in te korten. Nu zit ik drie keer per week een uur te wachten in de aula. Met die uren is het verlies al bijna goedgemaakt.

Mijn oma mag haar gouden ochtend houden. Gun ons de onze, een uurtje later.` },
  { quality: 2, content: `Mensen willen dat school later begint maar ik vind van niet. Want dan ben je later uit en dat wil niemand. Als je later uit bent heb je minder tijd om te gamen of met vrienden af te spreken.

Ook is het zo dat je dan je huiswerk pas later kan maken. En dan ga je later slapen en ben je alsnog moe. Dus het heeft geen zin.

Aan de andere kant is uitslapen wel lekker. Daarom zou het misschien wel goed zijn als het later begint, in de winter bijvoorbeeld. Of op maandag.

Dus ik vind dat het zo moet blijven maar soms ook niet.` },
];

export const PER_TEXT = 7;
/** Voorbeeldkeuzes; de docent maakt daarna de laatste zes */
export const EXAMPLES = 36;
const COMMENTS: Record<number, string> = {
  2: "Sterk begin en het tegenargument wordt echt weerlegd.",
  4: "Netjes geschreven, maar de argumenten worden niet uitgelegd.",
  6: "Weinig opbouw, en de kantine hoort er niet bij.",
  7: "Mooie laatste zin.",
};

/** Elke tekst zes keer, tegen de drie volgende in de lijst. Bij bijna even sterke teksten wint de zwakste, zoals in het echt. */
export const examplePairs = () => PRACTICE_TEXTS.flatMap((a, i) => [1, 2, 3].map((step) => {
  const other = (i + step) % PRACTICE_TEXTS.length;
  const lead = a.quality - PRACTICE_TEXTS[other].quality;
  return { a: i, b: other, winner: ((lead > 0) !== (Math.abs(lead) === 1) ? "A" : "B") as Judgement["winner"] };
}));

/** Zet de oefening klaar en geeft het nummer van de opdracht */
export async function startPractice(): Promise<number> {
  const now = new Date();
  return db.transaction("rw", db.assignments, db.texts, db.judgements, async () => {
    const assignmentId = await db.assignments.add({
      title: "Oefening: school later beginnen",
      genre: "Verzonnen betogen",
      leerdoel: "de schrijver overtuigt de lezer met uitgewerkte argumenten",
      practice: true,
      comparisonsPerText: PER_TEXT,
      createdAt: now,
      updatedAt: now,
    });
    const ids: number[] = [];
    for (const [i, { content }] of PRACTICE_TEXTS.entries()) {
      const name = `Tekst ${i + 1}`;
      ids.push(await db.texts.add({ assignmentId, content, originalFilename: name, anonymizedName: name, createdAt: now }));
    }
    const commented = new Set<number>();
    const comment = (i: number) => {
      if (commented.has(i)) return undefined;
      commented.add(i);
      return COMMENTS[i];
    };
    await db.judgements.bulkAdd(examplePairs().map(({ a, b, winner }) => ({
      assignmentId, textAId: ids[a], textBId: ids[b], winner, commentA: comment(a), commentB: comment(b),
      raterId: "rater-voorbeeld", raterName: "Voorbeeld", source: "human" as const,
      isFinal: true, // telt mee zonder dat "Voorbeeld" een tweede beoordelaar wordt, en het paar komt niet nog eens langs
      pairKey: pairKey(ids[a], ids[b]), createdAt: now,
    })));
    return assignmentId;
  });
}
