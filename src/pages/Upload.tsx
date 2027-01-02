import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { unstable_usePrompt as usePrompt, useBeforeUnload, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { ArrowLeft, Camera, ChevronDown, ChevronRight, FileText, X } from 'lucide-react';
import { db, type Text } from '@/lib/db';
import { keepGrades } from '@/lib/keep-grades';
import { keepWork } from '@/lib/keep-storage';
import { keepReceived } from '@/lib/received';
import { parseDocument, generateAnonymizedName, parseNames, textNumber, type ParseResult } from '@/lib/document-parser';
import { checkTexts, isBlocking, type PreflightIssue } from '@/lib/preflight';
import { boxesFor, coverPhoto, isStorageFull, rotateBox, rotatePhoto, STORAGE_FULL_TOAST, THUMB_SIDE, type Covers } from '@/lib/photos';
import { PageImage } from '@/components/compare/PhotoPages';
import { hasBody } from '@/components/compare/TextCard';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { namesInNew, suggestText } from '@/lib/revision';
import { hasName } from '@/lib/known-names';
import { SplitScan } from '@/components/upload/SplitScan';
import { regroup } from '@/lib/split-scan';
import { NameSheets } from '@/components/upload/NameSheets';
import { CoverCheck, type Sheet } from '@/components/upload/CoverCheck';
import { useToast } from '@/hooks/use-toast';
import { PerTextChoice } from '@/components/PerTextChoice';
import { minPerText, suggestedPerText } from '@/lib/per-text';
import { byName, fileNameOf } from '@/lib/utils';
import { HeaderNav } from '@/components/HeaderNav';

const isPhoto = (file: File) => /\.(jpe?g|png|pdf)$/i.test(file.name);
const nameOf = (item: File[]) => item.map(f => f.name).join(', ');

const Upload = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  // Met een opdracht in het adres: teksten toevoegen aan die opdracht, genummerd na de laatste
  const addingTo = Number(useParams().assignmentId) || undefined;
  // Met ?nieuw: herschreven versies kiezen bij teksten die er al staan (Revisions.tsx)
  const [searchParams] = useSearchParams();
  const revising = !!addingTo && searchParams.has('nieuw');
  const [stored, setStored] = useState<Text[]>([]);
  // Een herschreven versie lijkt op de oude: daar geen controle op dubbel
  const existing = useMemo(() => revising ? [] : stored, [revising, stored]);
  const [lastNumber, setLastNumber] = useState(0);
  const [linked, setLinked] = useState(new Map<File, number>()); // eerste bestand -> tekst, door de docent gekozen
  const numberOf = (index: number) => revising ? linkOf(index)?.anonymizedName ?? `Bestand ${index + 1}` :
    generateAnonymizedName(index + Math.max(lastNumber, ...existing.map(t => textNumber(t.anonymizedName))));
  const [mode, setMode] = useState<'upload' | 'names'>('upload');
  const [title, setTitle] = useState('');
  const [genre, setGenre] = useState('');
  const [leerdoel, setLeerdoel] = useState('');
  const [last, setLast] = useState<{ title: string; afspraak: string }>(); // de laatste afspraak uit een eerdere opdracht
  const [items, setItems] = useState<File[][]>([]); // per leerling een of meer bestanden
  const [namesText, setNamesText] = useState('');
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [readingPage, setReadingPage] = useState<{ page: number; total: number }>(); // een scan van de hele klas duurt even
  // Een scan van de hele klas: elk blad werkt als een eigen bestand, zodat samenvoegen, afdekken en namen gewoon blijven werken
  const [scans, setScans] = useState(new Map<File, File[]>());
  const [splitting, setSplitting] = useState<File | null>(null);
  const [savingText, setSavingText] = useState(0); // afdekken kan een seconde per blad duren, want Chrome wacht met omzetten op een rustig moment
  const [dragOver, setDragOver] = useState(false);
  const names = parseNames(namesText);
  const [chosenPerText, setChosenPerText] = useState<number | null>(null); // null: het voorstel
  const textCount = mode === 'upload' ? items.length : names.length;
  const perText = Math.max(minPerText(textCount), chosenPerText ?? suggestedPerText(textCount));
  const [uploading, setUploading] = useState(false);
  // Wat er mis was bij het starten. Weg zodra de docent iets verandert of verdergaat: anders staat de melding nog over de teksten.
  const problem = useRef<ReturnType<typeof toast>>();
  useEffect(() => () => problem.current?.dismiss(), [title, namesText, items, linked, mode]);
  // Gelezen inhoud per bestand; null = niet te lezen
  const [parsed, setParsed] = useState(new Map<File, ParseResult | null>());

  // Bladen nakijken en namen afdekken, alleen bij foto's en pdf's
  const [checking, setChecking] = useState(false);
  const [covers, setCovers] = useState<Covers>({ stripOn: true, everySheet: false, strip: 0.12, own: new Map() });
  const [typedNames, setTypedNames] = useState(new Map<File, string>()); // eerste bestand -> naam van de leerling
  useEffect(() => { window.scrollTo(0, 0); }, [checking, splitting]);

  // Terug op een telefoon of in de browser gooit alles weg, want er is nog niets bewaard. Na het opslaan opent de app zelf de volgende pagina: dan niet vragen.
  const unsaved = items.length > 0 || names.length > 0;
  usePrompt({ when: unsaved && !uploading, message: 'Wil je hier weg? Wat je koos, verdeelde, afdekte en typte, gaat dan verloren.' });
  useBeforeUnload((e) => { if (unsaved) e.preventDefault(); });

  useEffect(() => {
    if (!addingTo) return;
    void (async () => {
      const assignment = await db.assignments.get(addingTo);
      if (!assignment) return navigate('/');
      setStored(await db.texts.where('assignmentId').equals(addingTo).toArray());
      setLastNumber(assignment.lastNumber ?? 0);
      setTitle(assignment.title);
    })();
  }, [addingTo, navigate]);

  useEffect(() => {
    if (addingTo) return;
    // shortcut: "laatste" is de nieuwste opdracht met een afspraak; een tijdstip op de afspraak zelf pas als dat misgaat
    void db.assignments.orderBy('createdAt').reverse().filter(a => !!a.afspraak && !a.practice).first()
      .then(a => setLast(a && { title: a.title, afspraak: a.afspraak! }));
  }, [addingTo]);

  const open = useMemo(() => byName(stored.filter(t => hasBody(t) && !t.revision)), [stored]);
  const suggested = useMemo(() => new Map(revising ? items.map(([file]) => [file,
    // Het nummer van een blad zegt niet van wie het is: de stapel kan anders liggen dan de vorige keer
    [...scans.values()].some(sheetFiles => sheetFiles.includes(file)) ? undefined : suggestText(file.name, parsed.get(file)?.text ?? '', stored)]) : []), [revising, items, parsed, stored, scans]);
  const linkOf = (index: number) => {
    const id = linked.get(items[index][0]) ?? suggested.get(items[index][0]);
    return open.find(t => t.id === id);
  };
  const links = revising ? items.map((_, i) => linkOf(i)) : [];
  // De voorgestelde leerling heeft al een nieuwe versie en is dus niet te kiezen
  const doneFor = (index: number) => linkOf(index) ? undefined : stored.find(t => t.revision && t.id === suggested.get(items[index][0]));
  const linkedTwice = links.find((t, i) => t && links.indexOf(t) < i);

  const files = items.flat();
  const reading = files.some(f => !parsed.has(f));
  const pagesOf = (item: File[]) => item.flatMap(f => parsed.get(f)?.pages ?? []);
  const sheets: Sheet[] = items.flatMap((item, i) => pagesOf(item).map((page, n, all) => ({
    page, first: n === 0, name: `${numberOf(i)}${all.length > 1 ? `, blad ${n + 1} van ${all.length}` : ''}`,
  })));
  // Zonder naam in de bestandsnaam weet de docent na het afdekken niet meer van wie de tekst is
  const unnamed = revising ? [] : items.flatMap((item, i) => {
    const page = pagesOf(item)[0];
    return page && !hasName(nameOf(item)) ? [{ file: item[0], page, label: numberOf(i), fileName: nameOf(item) }] : [];
  });
  // Alleen opnieuw als de bestanden veranderen, niet bij elke toetsaanslag in de titel
  const fileIssues = useMemo(
    () => items.flat().every(f => parsed.has(f)) ? checkTexts([
      // Wat er al staat telt mee, zodat je een bestand niet twee keer toevoegt
      ...existing.map(t => ({ name: t.originalFilename, parsed: { text: t.content, pages: t.pages } })),
      ...items.map(item => ({
      name: nameOf(item),
      // Alleen foto's en pdf's gaan samen in één tekst
      parsed: item.length === 1 ? parsed.get(item[0])!
        : item.every(f => parsed.get(f)) ? { text: '', pages: item.flatMap(f => parsed.get(f)!.pages ?? []) } : null,
      })),
    ]).filter(issue => issue.index >= existing.length).map(issue => ({ ...issue, index: issue.index - existing.length })) : [],
    [items, parsed, existing]
  );
  // Per ongeluk het oude bestand gekozen. Hoofdletters en leestekens tellen mee, want ook die kan een leerling verbeteren.
  const plain = (content = '', html = '') => (content.trim() || html).replace(/\s+/g, ' ');
  const issues = [...fileIssues, ...links.flatMap((first, index): PreflightIssue[] => {
    const body = parsed.get(items[index][0]);
    const text = plain(body?.text, body?.html);
    return first && text && text === plain(first.content, first.contentHtml) ? [{ index, kind: 'unchanged' }] : [];
  })];
  const sameNames = [...new Set(names.filter((n, i) => names.findIndex(o => o.toLowerCase() === n.toLowerCase()) < i))];
  const count = (kind: PreflightIssue['kind']) => issues.filter(i => i.kind === kind).length;
  const summary = [
    `${items.length} ${items.length === 1 ? 'tekst' : 'teksten'} gekozen`,
    count('unreadable') && `${count('unreadable')} niet te lezen`,
    count('empty') && `${count('empty')} leeg`,
    count('garbled') && `${count('garbled')} met vreemde tekens`,
    count('short') && `${count('short')} opvallend kort`,
    count('duplicate') && `${count('duplicate')} mogelijk dubbel`,
    count('unchanged') && `${count('unchanged')} gelijk aan de eerste versie`,
    count('name') && `${count('name')} met dezelfde bestandsnaam`,
  ].filter(Boolean).join(' · ');

  const describe = (issue: PreflightIssue) => {
    const there = existing[issue.other ?? -1];
    const added = (issue.other ?? 0) - existing.length;
    const other = issue.other === undefined ? '' : there ? `${there.anonymizedName}, die al in de opdracht staat` : `${numberOf(added)} (${nameOf(items[added])})`;
    switch (issue.kind) {
      case 'unreadable': return items[issue.index].some(isPhoto)
        ? 'Niet te lezen. Open het bestand zelf. Lukt dat, sla het dan opnieuw op als jpg of als pdf zonder wachtwoord en kies het opnieuw.'
        : 'Niet te lezen. Open het bestand in Word, sla het op als .docx en kies het opnieuw.';
      case 'empty': return 'Leeg: er staat geen tekst in. Haal het weg of kies het goede bestand.';
      case 'garbled': return 'Vreemde tekens (�) in plaats van bijvoorbeeld é. Sla het op als .docx, of als .txt met codering UTF-8, en kies het opnieuw.';
      case 'short': return `Opvallend kort: ${issue.words} woorden, de meeste teksten hebben er ongeveer ${issue.typicalWords}.`;
      case 'duplicate': return `Mogelijk dubbel: (bijna) dezelfde tekst als ${other}.`;
      case 'unchanged': return 'De tekst is gelijk aan de eerste versie. Kies het herschreven bestand.';
      case 'name': return `Dezelfde bestandsnaam als ${other}.`;
    }
  };

  const addFiles = async (list: FileList) => {
    const chosen = Array.from(list);
    const readable = chosen.filter(f => isPhoto(f) || /\.(docx?|txt)$/i.test(f.name));
    setItems(prev => [...prev, ...readable.map(f => [f])]);
    if (readable.length < chosen.length) {
      toast({
        title: 'Niet alle bestanden zijn toegevoegd',
        description: `Kies foto's (jpg of png), pdf-, Word- of tekstbestanden. Overgeslagen: ${chosen.filter(f => !readable.includes(f)).map(f => f.name).join(', ')}`,
        variant: 'destructive'
      });
    }
    // Eén voor één: tientallen foto's tegelijk passen niet in het werkgeheugen van een tablet
    for (const file of readable) {
      const result = await parseDocument(file, (page, total) => setReadingPage({ page, total })).catch(error => {
        console.error('Parse error:', error);
        return null;
      });
      setReadingPage(undefined);
      setParsed(prev => new Map(prev).set(file, result));
    }
  };

  // Vanaf "Teksten op papier": het andere tabblad moet er al staan, anders is er geen bestandsveld
  const choosePhotos = () => {
    flushSync(() => setMode('upload'));
    const input = document.getElementById('file-upload');
    input?.focus();
    input?.click();
  };

  const isScan = (item: File[]) => item.length === 1 && /\.pdf$/i.test(item[0].name) && pagesOf(item).length > 1;
  /** Nog niet verdeelde pdf's met meer bladen, de dikste eerst: daar zit de klas het vaakst in */
  const unsplit = items.filter(isScan).sort((a, b) => pagesOf(b).length - pagesOf(a).length);
  const onlyScan = items.length === 1 && !reading && isScan(items[0]) ? items[0][0] : undefined;
  /** De bladen van een verdeelde scan die er nog zijn: wat de docent weghaalde, komt niet terug */
  const sheetsOf = (scan: File) => files.filter(f => scans.get(scan)?.includes(f));
  const scanPages = (scan: File) => (scans.has(scan) ? sheetsOf(scan) : [scan]).flatMap(f => parsed.get(f)?.pages ?? []);
  const splitScan = (scan: File, starts: boolean[]) => {
    let sheetFiles = scans.get(scan);
    if (!sheetFiles) {
      // Een naam in de bestandsnaam is hier de naam van de klas of de opdracht: de bladen heten "Scan", zodat de docent de leerling kan typen
      const stem = hasName(scan.name) ? 'Scan' : scan.name.replace(/\.pdf$/i, '');
      const used = [...files.map(f => f.name), ...stored.map(t => t.originalFilename ?? '')];
      let sheetName = `${stem} blad`;
      for (let n = 2; used.some(name => name.startsWith(`${sheetName} `)); n++) sheetName = `${stem} ${n} blad`;
      const pages = scanPages(scan);
      const made = pages.map((_, i) => new File([], `${sheetName} ${i + 1}.pdf`));
      sheetFiles = made;
      setParsed(prev => new Map([...prev, ...made.map((f, i): [File, ParseResult] => [f, { text: '', pages: [pages[i]] }])]));
      setScans(prev => new Map(prev).set(scan, made));
    }
    const own = new Set(sheetFiles);
    setItems(prev => regroup(prev.map(item => item.flatMap(f => f === scan ? [...own] : [f])), own, starts));
    setSplitting(null);
  };

  const removeItem = (index: number) => setItems(prev => prev.filter((_, i) => i !== index));
  const joinPrevious = (index: number) =>
    setItems(prev => prev.flatMap((item, i) => i === index ? [] : [i === index - 1 ? [...item, ...prev[index]] : item]));
  const separate = (index: number) => setItems(prev => prev.flatMap((item, i) => i === index ? item.map(f => [f]) : [item]));

  const rotateSheet = async (page: Blob) => {
    try {
      const next = await rotatePhoto(page);
      setParsed(prev => new Map([...prev].map(([file, result]) =>
        [file, result?.pages?.includes(page) ? { ...result, pages: result.pages.map(p => p === page ? next : p) } : result])));
      setCovers(prev => {
        const own = new Map(prev.own);
        const old = own.get(page);
        own.delete(page);
        return { ...prev, own: old ? own.set(next, { ...old, boxes: old.boxes.map(rotateBox) }) : own };
      });
    } catch (error) {
      console.error('Rotate error:', error);
      toast({ title: 'Draaien mislukt', variant: 'destructive' });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!title.trim()) {
      problem.current = toast({
        title: 'Geef de opdracht een titel',
        variant: 'destructive'
      });
      return;
    }

    // Eén scan met de hele klas: daar is nog niets mis mee
    if (!addingTo && mode === 'upload' && onlyScan) {
      setSplitting(onlyScan);
      return;
    }

    if (addingTo ? items.length < 1 : mode === 'upload' ? items.length < 2 : names.length < 2) {
      problem.current = toast({
        title: addingTo ? 'Kies eerst een bestand' : mode === 'upload' ? 'Kies minstens twee teksten' : 'Typ minstens twee namen',
        description: mode === 'upload' ? undefined : 'Zet elke naam op een eigen regel.',
        variant: 'destructive'
      });
      return;
    }

    if (linkedTwice || links.includes(undefined)) {
      problem.current = toast({
        title: linkedTwice ? `${linkedTwice.anonymizedName} is twee keer gekozen` : 'Kies bij elk bestand de leerling',
        description: linkedTwice ? "Kies per leerling één versie. Meer foto's van één leerling voeg je samen." : undefined,
        variant: 'destructive'
      });
      return;
    }

    if (mode === 'upload' && issues.some(isBlocking)) {
      problem.current = toast({
        title: 'Nog niet alle teksten zijn te gebruiken',
        description: 'Haal de rood gemarkeerde bestanden weg of vervang ze.',
        variant: 'destructive'
      });
      return;
    }

    if (mode === 'upload' && sheets.length > 0 && !checking) {
      setChecking(true);
      return;
    }

    setUploading(true);

    try {
      const texts: { content: string; contentHtml?: string; pages?: Blob[]; originalFilename: string; anonymizedName: string }[] =
        mode === 'upload'
          ? items.map((item, i) => {
              const { text, html } = parsed.get(item[0])!;
              return { content: text, contentHtml: html, originalFilename: typedNames.get(item[0])?.trim() || nameOf(item), anonymizedName: numberOf(i) };
            })
          // Teksten op papier: alleen namen, geen inhoud
          : names.map(name => ({ content: '', originalFilename: name, anonymizedName: name }));

      if (mode === 'upload') {
        for (const [i, item] of items.entries()) {
          setSavingText(i + 1);
          const pages: Blob[] = [];
          for (const [n, page] of pagesOf(item).entries()) pages.push(await coverPhoto(page, boxesFor(covers, page, n === 0)));
          if (pages.length > 0) texts[i].pages = pages;
        }
      }

      if (revising) {
        const at = Date.now();
        const found = namesInNew(stored, texts.map((text, i) => ({ ...text, text: links[i]! })));
        await db.transaction('rw', db.assignments, db.texts, async () => {
          if (found.length) await db.assignments.where('id').equals(addingTo!).modify(a => { a.names = [...new Set([...a.names ?? [], ...found])]; });
          for (const [i, { content, contentHtml, pages }] of texts.entries()) await db.texts.update(links[i]!.id!, { revision: { content, contentHtml, pages, at, choices: [] } });
        });
        navigate(`/oud-nieuw/${addingTo}`, { replace: true });
        return;
      }

      if (addingTo) {
        await keepGrades(addingTo);
        await keepReceived(addingTo);
        await db.transaction('rw', db.texts, async () => {
          for (const text of texts) await db.texts.add({ ...text, assignmentId: addingTo, createdAt: new Date() });
        });
        toast({
          title: texts.length === 1 ? 'Tekst toegevoegd' : `${texts.length} teksten toegevoegd`,
          description: 'Vergelijk verder. Daarna krijgt elke nieuwe tekst ook een plek in de uitslag.',
        });
        navigate('/');
        return;
      }

      const assignmentId = await db.transaction('rw', db.assignments, db.texts, async () => {
        const id = await db.assignments.add({
          title: title.trim(),
          genre: genre.trim() || 'Algemeen',
          leerdoel: leerdoel.trim() || undefined,
          comparisonsPerText: perText,
          createdAt: new Date(),
          updatedAt: new Date()
        });
        for (const text of texts) {
          await db.texts.add({ ...text, assignmentId: id, createdAt: new Date() });
        }
        return id;
      });

      void keepWork();
      navigate(`/compare/${assignmentId}`);
    } catch (error) {
      console.error('Upload error:', error);
      toast(isStorageFull(error) ? STORAGE_FULL_TOAST : {
        title: addingTo ? 'Toevoegen mislukt' : 'Opdracht maken mislukt',
        description: 'Er is niets opgeslagen. Probeer het opnieuw.',
        variant: 'destructive'
      });
    } finally {
      setUploading(false);
    }
  };

  const back = splitting || checking ? 'Terug naar de bestanden' : revising ? 'Terug naar oud en nieuw' : 'Terug naar overzicht';

  return (
    <div className="min-h-screen">
      <div>
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={() => splitting ? setSplitting(null) : checking ? setChecking(false) : navigate(revising ? `/oud-nieuw/${addingTo}` : '/', { replace: revising })} disabled={uploading} aria-label={back} title={back}>
              <ArrowLeft className="w-4 h-4" />
            </Button>
            <h1 className="text-lg font-extrabold [overflow-wrap:anywhere]">{revising ? `Nieuwe versies bij ${title}` : addingTo ? `Teksten toevoegen aan ${title}` : 'Nieuwe opdracht'}</h1>
          </div>
          <HeaderNav />
        </div>
      </div>

      <form onSubmit={handleSubmit} className={`${checking || splitting ? 'max-w-5xl' : 'max-w-3xl'} mx-auto px-4 sm:px-6 py-6`}>
        <Card>
          <CardContent className="p-5 sm:p-10 space-y-6">
            {splitting ? (
              <SplitScan
                fileName={splitting.name}
                pages={scanPages(splitting)}
                numbers={scans.has(splitting) ? sheetsOf(splitting).map(f => scans.get(splitting)!.indexOf(f) + 1) : undefined}
                current={scans.has(splitting) ? sheetsOf(splitting).map(f => items.some(item => item.find(other => scans.get(splitting)!.includes(other)) === f)) : undefined}
                onSplit={(starts) => splitScan(splitting, starts)}
                onCancel={() => setSplitting(null)}
              />
            ) : checking ? <>
              <CoverCheck sheets={sheets} covers={covers} onChange={setCovers} onRotate={rotateSheet} />
              {unnamed.length > 0 && <NameSheets texts={unnamed} names={typedNames} onName={(file, name) => setTypedNames(prev => new Map(prev).set(file, name))} />}
            </> : <>
            {!addingTo && <div className="space-y-2">
              <Label htmlFor="title">Titel</Label>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Bijv. Betoog 3V"
                autoFocus
                required
              />
            </div>}

            <Tabs value={mode} onValueChange={(v) => setMode(v as 'upload' | 'names')}>
              {!addingTo && <TabsList className="grid w-full grid-cols-2 mb-4">
                <TabsTrigger value="upload">Foto, pdf of Word</TabsTrigger>
                <TabsTrigger value="names">Teksten op papier</TabsTrigger>
              </TabsList>}

              <TabsContent value="upload" tabIndex={-1} className="space-y-4">
                <input
                  type="file"
                  multiple
                  accept=".docx,.doc,.txt,.jpg,.jpeg,.png,.pdf"
                  onChange={(e) => {
                    if (e.target.files) void addFiles(e.target.files);
                    e.target.value = '';
                  }}
                  onKeyDown={(e) => {
                    // De browser opent de bestandskiezer zelf alleen met de spatiebalk
                    if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.click(); }
                  }}
                  className="peer sr-only"
                  id="file-upload"
                />
                <label
                  htmlFor="file-upload"
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => { e.preventDefault(); setDragOver(false); void addFiles(e.dataTransfer.files); }}
                  className={`block border-2 border-dashed border-input rounded-md p-6 sm:p-9 text-center cursor-pointer transition-colors hover:border-primary peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 ${dragOver ? 'border-primary bg-primary/5' : ''}`}
                >
                  <span className="mb-2 flex justify-center gap-3 text-muted-foreground">
                    <Camera className="w-8 h-8" />
                    <FileText className="w-8 h-8" />
                  </span>
                  <span className="block font-medium">{revising ? 'Kies de nieuwe versies: foto\'s, pdf\'s of Word-bestanden' : 'Kies foto\'s, pdf\'s of Word-bestanden'}</span>
                  <span className="block text-sm text-muted-foreground">Of sleep ze hierheen. Eén bestand per leerling{addingTo ? '' : ', minstens twee'}. Meer foto's van één leerling voeg je daarna samen.</span>
                </label>

                {items.length > 0 && (
                  <div>
                    <p className="text-sm font-medium" aria-live="polite">
                      {reading ? `Teksten lezen... ${files.filter(f => parsed.has(f)).length} van ${files.length}${readingPage && readingPage.total > 1 ? ` (blad ${readingPage.page} van ${readingPage.total})` : ''}` : summary}
                    </p>
                    <p className="text-sm text-muted-foreground mb-2">
                      {revising ? 'Kijk na of elk bestand bij de goede leerling staat.' : 'Tijdens het vergelijken zie je alleen het nummer, niet de bestandsnaam.'}
                      {files.some(f => !isPhoto(f)) && ' Namen uit de bestandsnamen staan in getypte tekst als [naam]. De app kan er een missen.'}
                      {files.some(isPhoto) && <strong className="block font-medium text-foreground">Een naam op een foto of pdf blijft zichtbaar tijdens het vergelijken. In de volgende stap kun je namen afdekken.</strong>}
                    </p>
                    {unsplit.length > 0 && (
                      <div className="mb-3 space-y-2 rounded-lg border p-3 text-sm">
                        <p><strong className="font-medium">Staat hier de hele klas in?</strong> Verdeel de bladen dan over de leerlingen. Anders wordt de pdf één tekst.</p>
                        <ul className="max-h-48 space-y-2 overflow-y-auto">
                          {unsplit.map((item, i) => (
                            <li key={i} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                              <span className="min-w-0 [overflow-wrap:anywhere]">{nameOf(item)}, {pagesOf(item).length} bladen</span>
                              <Button type="button" size="sm" variant={onlyScan ? 'default' : 'outline'} onClick={() => setSplitting(item[0])} aria-label={`Verdeel over leerlingen: ${nameOf(item)}`}>Verdeel over leerlingen</Button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {[...scans].filter(([, sheetFiles]) => files.some(f => sheetFiles.includes(f))).map(([scan], i) => (
                      <p key={i} className="mb-3 text-sm [overflow-wrap:anywhere]">
                        {scan.name} is verdeeld.{' '}
                        <button type="button" className="font-medium underline underline-offset-4" onClick={() => setSplitting(scan)}>Verdeling aanpassen</button>
                      </p>
                    ))}
                    {issues.length > 0 && (
                      <div className="mb-3 rounded-lg border p-3 text-sm">
                        <p className="font-medium mb-1">Kijk dit even na</p>
                        <ul className="space-y-2">
                          {[...issues].sort((a, b) => Number(isBlocking(b)) - Number(isBlocking(a))).map(issue => (
                            <li key={`${issue.index}-${issue.kind}`} className="flex items-start justify-between gap-3">
                              <span className="min-w-0 break-words">
                                <strong className="font-medium">{numberOf(issue.index)}</strong>{' '}
                                <span className="text-muted-foreground">{nameOf(items[issue.index])}</span>
                                <span className={`block ${isBlocking(issue) ? 'text-destructive dark:text-red-400' : ''}`}>
                                  {describe(issue)}
                                </span>
                              </span>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => removeItem(issue.index)}
                                aria-label={`${nameOf(items[issue.index])} weghalen (${numberOf(issue.index)})`}
                              >
                                Weghalen
                              </Button>
                            </li>
                          ))}
                        </ul>
                        {!issues.some(isBlocking) && (
                          <p className="mt-2 text-muted-foreground">Klopt het toch? Dan kun je gewoon beginnen.</p>
                        )}
                      </div>
                    )}
                    {/* Scrolt pas boven de acht, en dan met een halve rij onderaan zodat je ziet dat er meer is */}
                    <ul className={`divide-y border rounded-lg ${items.length > 8 ? 'max-h-[24rem] overflow-y-auto' : ''}`}>
                      {items.map((item, index) => {
                        const pages = pagesOf(item);
                        return (
                        <li key={index} className="flex items-center justify-between gap-3 pl-3 pr-1 py-1 text-sm">
                          <span className="min-w-0 flex-1">
                            <span className="block truncate">
                              {!revising && <strong className="font-medium">{numberOf(index)}</strong>}{' '}
                              <span className="text-muted-foreground">{nameOf(item)}</span>
                            </span>
                            {revising && (
                              <span className="my-1 block max-w-sm">
                                <Select value={String(linkOf(index)?.id ?? '')} onValueChange={(id) => setLinked(prev => new Map(prev).set(item[0], Number(id)))}>
                                  <SelectTrigger aria-label={`Leerling bij ${nameOf(item)}`} className={linkOf(index) ? '' : 'border-destructive'}>
                                    <SelectValue placeholder="Kies de leerling" />
                                  </SelectTrigger>
                                  <SelectContent className="max-w-[calc(100vw-1rem)]">
                                    {byName(stored.filter(hasBody)).map(t => <SelectItem key={t.id} value={String(t.id)} disabled={!!t.revision}>{[t.anonymizedName, fileNameOf(t), t.revision && 'al een nieuwe versie'].filter(Boolean).join(' · ')}</SelectItem>)}
                                  </SelectContent>
                                </Select>
                                {doneFor(index) && <span className="mt-1 block">{doneFor(index)!.anonymizedName} heeft al een nieuwe versie. Haal die eerst weg bij Oud en nieuw.</span>}
                                {/* Dat verraadt de nieuwe versie; de docent mag toch door */}
                                {linkOf(index) && !!linkOf(index)!.pages !== pages.length > 0 && parsed.get(item[0]) && (
                                  <span className="mt-1 block">De ene versie is getypt en de andere een foto of pdf. Je ziet dan zelf welke nieuw is.</span>
                                )}
                              </span>
                            )}
                            {pages.length > 0 && (
                              <span className="my-1 flex flex-wrap items-center gap-2">
                                {pages.slice(0, 3).map((page, n) => <PageImage key={n} page={page} alt="" side={THUMB_SIDE} className="h-16 min-w-8 rounded-sm border" />)}
                                {pages.length > 1 && <span className="text-muted-foreground">{pages.length} bladen</span>}
                                {index > 0 && pagesOf(items[index - 1]).length > 0 && (
                                  <Button type="button" variant="outline" size="sm" onClick={() => joinPrevious(index)}>
                                    Hoort bij {numberOf(index - 1)}
                                  </Button>
                                )}
                                {item.length > 1 && (
                                  <Button type="button" variant="ghost" size="sm" onClick={() => separate(index)} aria-label={`${numberOf(index)} weer losmaken`}>
                                    Losmaken
                                  </Button>
                                )}
                              </span>
                            )}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => removeItem(index)}
                            aria-label={`${nameOf(item)} weghalen`}
                          >
                            <X className="w-4 h-4" />
                          </Button>
                        </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </TabsContent>

              <TabsContent value="names" tabIndex={-1} className="space-y-2">
                <Label htmlFor="names">Namen van de leerlingen, één per regel</Label>
                <Textarea
                  id="names"
                  value={namesText}
                  onChange={(e) => setNamesText(e.target.value)}
                  placeholder={'Sam Voorbeeld\nRobin Verzonnen'}
                  rows={8}
                />
                <p className="text-sm text-muted-foreground" aria-live="polite">
                  {names.length} {names.length === 1 ? 'naam' : 'namen'}. Je leest de teksten op papier en kiest hier welke beter is.
                </p>
                <p className="text-sm">
                  Handgeschreven teksten liever op het scherm lezen?{' '}
                  <button type="button" className="font-medium underline underline-offset-4" onClick={choosePhotos}>Kies foto's of een pdf</button>
                </p>
                {sameNames.length > 0 && (
                  <p className="text-sm font-medium" role="status">
                    Dezelfde naam komt vaker voor: {sameNames.join(', ')}. Zet er bijvoorbeeld een letter van de achternaam bij.
                  </p>
                )}
              </TabsContent>
            </Tabs>

            {!addingTo && textCount >= 2 && <PerTextChoice texts={textCount} value={perText} onChange={setChosenPerText} />}

            {!addingTo && last && <div className="rounded-lg border p-3 text-sm space-y-2">
              <p className="[overflow-wrap:anywhere]">
                <span className="font-medium">Afspraak bij {last.title}:</span> {last.afspraak}
              </p>
              {/* Een leerdoel dat je zelf typte, blijft staan */}
              {!leerdoel.trim()
                ? <Button type="button" variant="outline" size="sm" onClick={() => { setLeerdoel(last.afspraak); setDetailsOpen(true); }}>Neem over als leerdoel</Button>
                : <p className="text-muted-foreground" role="status">{leerdoel.includes(last.afspraak) ? 'Overgenomen als leerdoel. Je kunt het nog aanpassen.' : 'Je hebt al een leerdoel. Dat blijft staan.'}</p>}
            </div>}

            {!addingTo && <div>
              <button
                type="button"
                onClick={() => setDetailsOpen(!detailsOpen)}
                aria-expanded={detailsOpen}
                className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
              >
                {detailsOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                Leerdoel of genre toevoegen (optioneel)
              </button>
              {detailsOpen && (
                <div className="mt-4 space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="leerdoel">Leerdoel</Label>
                    <Textarea
                      id="leerdoel"
                      value={leerdoel}
                      onChange={(e) => setLeerdoel(e.target.value)}
                      placeholder="Bijv. let op de opbouw en samenhang van de argumenten"
                      rows={2}
                    />
                    <p className="text-sm text-muted-foreground">Je ziet het leerdoel boven de teksten tijdens het vergelijken. Deel je de opdracht, dan ziet je collega het ook.</p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="genre">Genre</Label>
                    <Input
                      id="genre"
                      value={genre}
                      onChange={(e) => setGenre(e.target.value)}
                      placeholder="Bijv. betoog, verslag of verhaal"
                    />
                  </div>
                </div>
              )}
            </div>}

            </>}

            {!splitting && <Button type="submit" size="lg" className="w-full" disabled={uploading || (mode === 'upload' && reading)}>
              {uploading ? (checking && savingText ? `Bezig... tekst ${savingText} van ${items.length}` : 'Bezig...') : onlyScan && mode === 'upload' && !addingTo ? 'Verder: verdeel over leerlingen' : mode === 'upload' && sheets.length > 0 && !checking ? 'Verder: namen afdekken' : addingTo && !revising ? 'Voeg toe' : 'Start met vergelijken'}
            </Button>}
          </CardContent>
        </Card>
      </form>
    </div>
  );
};

export default Upload;
