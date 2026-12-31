import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { ArrowLeft, ChevronDown, ChevronRight, Upload as UploadIcon, X } from 'lucide-react';
import { db } from '@/lib/db';
import { parseDocument, generateAnonymizedName, parseNames, type ParseResult } from '@/lib/document-parser';
import { checkTexts, isBlocking, type PreflightIssue } from '@/lib/preflight';
import { useToast } from '@/hooks/use-toast';
import { HeaderNav } from '@/components/HeaderNav';

const Upload = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [mode, setMode] = useState<'upload' | 'names'>('upload');
  const [title, setTitle] = useState('');
  const [genre, setGenre] = useState('');
  const [leerdoel, setLeerdoel] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [namesText, setNamesText] = useState('');
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const names = parseNames(namesText);
  const [uploading, setUploading] = useState(false);
  // Gelezen inhoud per bestand; null = niet te lezen
  const [parsed, setParsed] = useState(new Map<File, ParseResult | null>());

  const reading = files.some(f => !parsed.has(f));
  // Alleen opnieuw als de bestanden veranderen, niet bij elke toetsaanslag in de titel
  const issues = useMemo(
    () => files.every(f => parsed.has(f)) ? checkTexts(files.map(f => ({ name: f.name, parsed: parsed.get(f)! }))) : [],
    [files, parsed]
  );
  const sameNames = [...new Set(names.filter((n, i) => names.findIndex(o => o.toLowerCase() === n.toLowerCase()) < i))];
  const count = (kind: PreflightIssue['kind']) => issues.filter(i => i.kind === kind).length;
  const summary = [
    `${files.length} ${files.length === 1 ? 'tekst' : 'teksten'} gekozen`,
    count('unreadable') && `${count('unreadable')} niet te lezen`,
    count('empty') && `${count('empty')} leeg`,
    count('garbled') && `${count('garbled')} met vreemde tekens`,
    count('short') && `${count('short')} opvallend kort`,
    count('duplicate') && `${count('duplicate')} mogelijk dubbel`,
    count('name') && `${count('name')} met dezelfde bestandsnaam`,
  ].filter(Boolean).join(' · ');

  const describe = (issue: PreflightIssue) => {
    const other = issue.other === undefined ? '' : `${generateAnonymizedName(issue.other)} (${files[issue.other].name})`;
    switch (issue.kind) {
      case 'unreadable': return 'Niet te lezen. Open het bestand in Word, sla het op als .docx en kies het opnieuw.';
      case 'empty': return 'Leeg: er staat geen tekst in. Haal het weg of kies het goede bestand.';
      case 'garbled': return 'Vreemde tekens (�) in plaats van bijvoorbeeld é. Sla het op als .docx, of als .txt met codering UTF-8, en kies het opnieuw.';
      case 'short': return `Opvallend kort: ${issue.words} woorden, de meeste teksten hebben er ongeveer ${issue.typicalWords}.`;
      case 'duplicate': return `Mogelijk dubbel: (bijna) dezelfde tekst als ${other}.`;
      case 'name': return `Dezelfde bestandsnaam als ${other}.`;
    }
  };

  const addFiles = (list: FileList) => {
    const chosen = Array.from(list);
    const readable = chosen.filter(f => /\.(docx?|txt)$/i.test(f.name));
    setFiles(prev => [...prev, ...readable]);
    readable.forEach(async file => {
      const result = await parseDocument(file).catch(error => {
        console.error('Parse error:', error);
        return null;
      });
      setParsed(prev => new Map(prev).set(file, result));
    });
    if (readable.length < chosen.length) {
      toast({
        title: 'Niet alle bestanden zijn toegevoegd',
        description: `Kies Word- of tekstbestanden. Overgeslagen: ${chosen.filter(f => !readable.includes(f)).map(f => f.name).join(', ')}`,
        variant: 'destructive'
      });
    }
  };

  const removeFile = (index: number) => {
    setFiles(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!title.trim()) {
      toast({
        title: 'Geef de opdracht een titel',
        variant: 'destructive'
      });
      return;
    }

    if (mode === 'upload' ? files.length < 2 : names.length < 2) {
      toast({
        title: mode === 'upload' ? 'Kies minstens twee teksten' : 'Typ minstens twee namen',
        description: mode === 'upload' ? undefined : 'Zet elke naam op een eigen regel.',
        variant: 'destructive'
      });
      return;
    }

    if (mode === 'upload' && issues.some(isBlocking)) {
      toast({
        title: 'Nog niet alle teksten zijn te gebruiken',
        description: 'Haal de rood gemarkeerde bestanden weg of vervang ze.',
        variant: 'destructive'
      });
      return;
    }

    setUploading(true);

    try {
      const texts: { content: string; contentHtml?: string; originalFilename: string; anonymizedName: string }[] =
        mode === 'upload'
          ? files.map((file, i) => {
              const { text, html } = parsed.get(file)!;
              return { content: text, contentHtml: html, originalFilename: file.name, anonymizedName: generateAnonymizedName(i) };
            })
          // Teksten op papier: alleen namen, geen inhoud
          : names.map(name => ({ content: '', originalFilename: name, anonymizedName: name }));

      const assignmentId = await db.transaction('rw', db.assignments, db.texts, async () => {
        const id = await db.assignments.add({
          title: title.trim(),
          genre: genre.trim() || 'Algemeen',
          leerdoel: leerdoel.trim() || undefined,
          createdAt: new Date(),
          updatedAt: new Date()
        });
        for (const text of texts) {
          await db.texts.add({ ...text, assignmentId: id, createdAt: new Date() });
        }
        return id;
      });

      navigate(`/compare/${assignmentId}`);
    } catch (error) {
      console.error('Upload error:', error);
      toast({
        title: 'Opdracht maken mislukt',
        description: 'Er is niets opgeslagen. Probeer het opnieuw.',
        variant: 'destructive'
      });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="min-h-screen">
      <div>
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={() => navigate('/')} disabled={uploading} aria-label="Terug naar overzicht" title="Terug naar overzicht">
              <ArrowLeft className="w-4 h-4" />
            </Button>
            <h1 className="text-lg font-extrabold">Nieuwe opdracht</h1>
          </div>
          <HeaderNav />
        </div>
      </div>

      <form onSubmit={handleSubmit} className="max-w-3xl mx-auto px-4 sm:px-6 py-6">
        <Card>
          <CardContent className="p-5 sm:p-10 space-y-6">
            <div className="space-y-2">
              <Label htmlFor="title">Titel</Label>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Bijv. Betoog 3V"
                autoFocus
                required
              />
            </div>

            <Tabs value={mode} onValueChange={(v) => setMode(v as 'upload' | 'names')}>
              <TabsList className="grid w-full grid-cols-2 mb-4">
                <TabsTrigger value="upload">Word-bestanden</TabsTrigger>
                <TabsTrigger value="names">Teksten op papier</TabsTrigger>
              </TabsList>

              <TabsContent value="upload" tabIndex={-1} className="space-y-4">
                <input
                  type="file"
                  multiple
                  accept=".docx,.doc,.txt"
                  onChange={(e) => {
                    if (e.target.files) addFiles(e.target.files);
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
                  onDrop={(e) => { e.preventDefault(); setDragOver(false); addFiles(e.dataTransfer.files); }}
                  className={`block border-2 border-dashed border-input rounded-md p-6 sm:p-9 text-center cursor-pointer transition-colors hover:border-primary peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 ${dragOver ? 'border-primary bg-primary/5' : ''}`}
                >
                  <UploadIcon className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
                  <span className="block font-medium">Kies de teksten of sleep ze hierheen</span>
                  <span className="block text-sm text-muted-foreground">Eén bestand per leerling, minstens twee</span>
                </label>

                {files.length > 0 && (
                  <div>
                    <p className="text-sm font-medium" aria-live="polite">
                      {reading ? 'Teksten lezen...' : summary}
                    </p>
                    <p className="text-sm text-muted-foreground mb-2">
                      Tijdens het vergelijken zie je alleen het nummer, niet de bestandsnaam.
                    </p>
                    {issues.length > 0 && (
                      <div className="mb-3 rounded-lg border p-3 text-sm">
                        <p className="font-medium mb-1">Kijk dit even na</p>
                        <ul className="space-y-2">
                          {[...issues].sort((a, b) => Number(isBlocking(b)) - Number(isBlocking(a))).map(issue => (
                            <li key={`${issue.index}-${issue.kind}`} className="flex items-start justify-between gap-3">
                              <span className="min-w-0 break-words">
                                <strong className="font-medium">{generateAnonymizedName(issue.index)}</strong>{' '}
                                <span className="text-muted-foreground">{files[issue.index].name}</span>
                                <span className={`block ${isBlocking(issue) ? 'text-destructive dark:text-red-400' : ''}`}>
                                  {describe(issue)}
                                </span>
                              </span>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => removeFile(issue.index)}
                                aria-label={`${files[issue.index].name} weghalen (${generateAnonymizedName(issue.index)})`}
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
                    <ul className={`divide-y border rounded-lg ${files.length > 8 ? 'max-h-[24rem] overflow-y-auto' : ''}`}>
                      {files.map((file, index) => (
                        <li key={index} className="flex items-center justify-between gap-3 pl-3 pr-1 py-1 text-sm">
                          <span className="truncate">
                            <strong className="font-medium">{generateAnonymizedName(index)}</strong>{' '}
                            <span className="text-muted-foreground">{file.name}</span>
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => removeFile(index)}
                            aria-label={`${file.name} weghalen`}
                          >
                            <X className="w-4 h-4" />
                          </Button>
                        </li>
                      ))}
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
                {sameNames.length > 0 && (
                  <p className="text-sm font-medium" role="status">
                    Dezelfde naam komt vaker voor: {sameNames.join(', ')}. Zet er bijvoorbeeld een letter van de achternaam bij.
                  </p>
                )}
              </TabsContent>
            </Tabs>

            <div>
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
                    <p className="text-sm text-muted-foreground">Je ziet het leerdoel boven de teksten tijdens het vergelijken.</p>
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
            </div>

            <Button type="submit" size="lg" className="w-full" disabled={uploading || (mode === 'upload' && reading)}>
              {uploading ? 'Bezig...' : 'Start met vergelijken'}
            </Button>
          </CardContent>
        </Card>
      </form>
    </div>
  );
};

export default Upload;
