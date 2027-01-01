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
  { quality: 3, content: `Ik ga het hebben over of school later moet beginnen. Ik vind van wel. School begint nu te vroeg en dat is niet fijn. Daarom wil ik in dit betoog vertellen waarom ik dat vind.

Je bent dan moe en als je moe bent is dat niet fijn. Ook moet je vroeg opstaan en dat is vervelend. In de winter is het ook nog donker en koud als je op de fiets zit, en dat is ook niet fijn. Soms regent het ook nog en dan kom je nat aan.

Verder is het zo dat je dan langer kan slapen. Slapen is belangrijk want anders ben je moe. Als je genoeg slaapt ben je niet moe en dat is fijner dan wel moe zijn. Daarom is slapen belangrijk voor iedereen, ook voor volwassenen en kinderen.

Daarnaast kun je dan rustiger aan doen in de ochtend. Je hoeft niet zo te haasten en haasten is niet leuk.

Er zijn ook mensen die vinden dat school niet later moet beginnen. Dat is hun mening en dat mag. Maar ik vind dus van wel, om de redenen die ik net heb genoemd.

Dit was mijn betoog over later beginnen met school. Ik hoop dat u het er mee eens bent.` },
  { quality: 11, content: `Laat je baas je elke dag om vijf uur 's ochtends vergaderen en je protesteert. Toch vragen we pubers iets wat daarop lijkt: presteren terwijl hun lichaam nog nacht heeft. School hoort een uur later te beginnen.

In de puberteit verschuift de biologische klok. Je wordt later slaperig en later wakker, dus vroeg naar bed gaan helpt maar een beetje.

Tegenstanders wijzen op ouders die om acht uur werken. In de onderbouw is dat een echt probleem. Open dan de kantine om acht uur voor wie dat nodig heeft. Zo los je het op voor een kleine groep, in plaats van iedereen moe te laten zijn.` },
  { quality: 8, content: `School moet later beginen, want nu slaapt de halve klas. Vorige week viel er bij wiskunde echt iemand in slaap, de docent merkte het pas toen hij begon te snurken.

Dat is grappig maar eigenlijk ook erg. Want hij mist dan de uitleg en moet het thuis zelf uitzoeken. Dan is hij weer laat klaar en gaat hij weer te laat naar bed. Zo kom je in een cirkel waar je niet meer uitkomt.

Sommige docenten zeggen: ga dan eerder naar bed. Maar wij hebben tot vijf uur les, daarna sport en dan nog huiswerk. Voor elf uur lukt dat gewoon niet.

Als school een uur later begint word die cirkel doorbroken. Je begint uitgerust, je snapt de uitleg en je bent sneller klaar met je huiswerk. Dus eigenlijk win je dat uur gewoon terug.` },
  { quality: 5, content: `Naar mijn mening dient de school op een later tijdstip aan te vangen. Hiervoor zijn diverse argumenten aan te dragen, die in het onderstaande betoog achtereenvolgens aan de orde zullen komen.

Ten eerste is een goede nachtrust van groot belang voor de ontwikkeling van jongeren. Dit is een aspect dat in de huidige maatschappij niet onderschat dient te worden en dat dan ook de nodige aandacht verdient.

Ten tweede zorgt een later tijdstip voor betere prestaties. Goede prestaties zijn immers van essentieel belang, zowel voor de leerling zelf als voor de onderwijsinstelling in haar geheel.

Ten derde is het beter voor de motivatie van de leerlingen. Motivatie vormt namelijk een belangrijke factor binnen het leerproces en draagt in aanzienlijke mate bij aan het welbevinden.

Daarentegen zijn er ook nadelen te benoemen. Zo zal de schooldag op een later moment eindigen. Dit nadeel weegt echter niet op tegen de bovengenoemde voordelen.

Concluderend kan gesteld worden dat een later aanvangstijdstip vele voordelen met zich meebrengt. Het is derhalve aan te bevelen dat scholen hiertoe overgaan.` },
  { quality: 9, content: `Ik ben tegen, ook al ben ik vijftien. Dat uur les verdwijnt niet, het schuift. Wie nu om half vier vrij is, is straks om half vijf vrij. Dan mis ik mijn training en verdient mijn broer minder bij de supermarkt.

En slapen we dan echt langer? Wie later op mag, kijkt 's avonds gewoon langer filmpjes.

Geef liever geen toetsen in het eerste uur. Dan telt een slaperig hoofd niet mee en houden we onze middag.` },
  { quality: 1, content: `school moet later beginnen want ik ben altijd moe en iedereen is moe. en de lessen zijn dan saai. ik vind dat ze gewoon om 10 uur moeten beginnen dat is veel beter.

en als je te laat komt krijg je ook nog straf terwijl je er niks aan kan doen want de bus is soms te laat. dat vind ik oneerlijk. laatst moest ik ook melden om half 8 en toen was de conciërge er zelf nog niet dus dat slaat nergens op

ook is het eten in de kantine duur. een broodje kaas is gewoon heel duur en er is bijna nooit iets lekkers. en de automaat doet het niet altijd en dan ben je je geld kwijt

en mijn broertje moet ook vroeg op maar die zit op de basisschool dus dat is anders

dus school moet later` },
  { quality: 10, content: `Wie om kwart voor acht fietst, ziet ze rijden: leerlingen met capuchons op en ogen half dicht. We vinden dat niet meer raar. Ik wel. School moet een uur later beginnen.

Wij gaan niet expres laat slapen: in de puberteit word je later moe. En de veiligheid wordt vergeten. In de winter fietsen wij in het donker tussen de vrachtwagens, terwijl we nog niet wakker zijn. Een uur later is het een stuk lichter.

Het rooster wordt lastiger, zegt de schoolleiding. Maar een rooster is door mensen gemaakt en kan door mensen worden veranderd. Mijn slaap niet.` },
  { quality: 4, content: `Ik vind dat school een uur later moet beginnen. Daar heb ik drie argumenten voor.

Mijn eerste argument is dat je dan beter uitgerust bent. Als je beter uitgerust bent, kun je beter leren.

Mijn tweede argument is dat het gezonder is. Veel jongeren slapen te weinig en dat is ongezond.

Mijn derde argument is dat je dan kunt ontbijten.

Daarom vind ik dat school later moet beginnen.` },
  { quality: 6, content: `Weet je wat raar is? Volwassenen klagen dat jongeren zo sloom zijn, maar ze zetten ons wel om half 9 in een lokaal. Mijn vader begint pas om 9 uur en die heeft eerst twee koppen koffie nodig!!

Ik vind dus dat school later moet beginnen. Puberhersens werken nou eenmaal anders, dat hebben we bij biologie gehad. Je lichaam maakt het slaapstofje later aan. Dan is het toch logisch dat je daar rekening mee houd?

En bedenk eens hoeveel mensen er minder te laat zouden komen. Dat scheelt ook werk voor de conciërge die nu elke ochtend briefjes staat uit te delen.

Oke, je bent dan later thuis. Maar eerlijk, wat doe je nou helemaal tussen 3 en 4? Precies.` },
  { quality: 12, content: `'Morgenstond heeft goud in de mond', zegt mijn oma als ik met kleine ogen aan tafel zit. Voor haar klopt dat. Voor een vijftienjarige meestal niet. Daarom moet de school een uur later beginnen.

Dat pubers laat in slaap vallen, is geen slechte gewoonte maar een fase van het lichaam. Wek je ze om zeven uur, dan haal je ze vaak uit de slaap waarin ze het geleerde van gisteren verwerken. We geven les en halen daarna zelf een deel weer weg.

Het sterkste bezwaar is dat sport en bijbaantjes in de knel komen. Schrap daarom tussenuren: ik zit drie keer per week een uur te wachten in de aula. Dan is een groot deel van het verlies goedgemaakt.

Gun ons ook een gouden ochtend, een uurtje later.` },
  { quality: 2, content: `Mensen willen dat school later begint maar ik vind van niet. Dan ben je later uit en heb je minder tijd om te gamen.

Aan de andere kant is uitslapen wel lekker. Misschien dus toch later, op maandag.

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
