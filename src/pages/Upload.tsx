import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { ArrowLeft, ChevronDown, ChevronRight, Upload as UploadIcon, X } from 'lucide-react';
import { db } from '@/lib/db';
import { parseDocument, generateAnonymizedName, parseNames } from '@/lib/document-parser';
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

  const addFiles = (list: FileList) => {
    const chosen = Array.from(list);
    const readable = chosen.filter(f => /\.(docx?|txt)$/i.test(f.name));
    setFiles(prev => [...prev, ...readable]);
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

    setUploading(true);

    try {
      // Eerst alles lezen, zodat een onleesbaar bestand geen halve opdracht achterlaat
      const texts: { content: string; contentHtml?: string; originalFilename: string; anonymizedName: string }[] = [];
      if (mode === 'upload') {
        for (const [i, file] of files.entries()) {
          try {
            const { text, html } = await parseDocument(file);
            texts.push({ content: text, contentHtml: html, originalFilename: file.name, anonymizedName: generateAnonymizedName(i) });
          } catch (error) {
            console.error('Parse error:', error);
            removeFile(i);
            toast({
              title: `${file.name} is niet te lezen`,
              description: 'Open het bestand in Word, sla het op als .docx en kies het opnieuw.',
              variant: 'destructive'
            });
            return;
          }
        }
      } else {
        // Teksten op papier: alleen namen, geen inhoud
        texts.push(...names.map(name => ({ content: '', originalFilename: name, anonymizedName: name })));
      }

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
    <div className="min-h-screen bg-background">
      <div className="border-b bg-card">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={() => navigate('/')} disabled={uploading} aria-label="Terug naar overzicht" title="Terug naar overzicht">
              <ArrowLeft className="w-4 h-4" />
            </Button>
            <h1 className="text-lg font-bold">Nieuwe opdracht</h1>
          </div>
          <HeaderNav />
        </div>
      </div>

      <form onSubmit={handleSubmit} className="max-w-3xl mx-auto px-4 sm:px-6 py-6">
        <Card>
          <CardContent className="p-6 space-y-6">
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
                  className={`block border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors hover:border-primary peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 ${dragOver ? 'border-primary bg-primary/5' : ''}`}
                >
                  <UploadIcon className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
                  <span className="block font-medium">Kies de teksten of sleep ze hierheen</span>
                  <span className="block text-sm text-muted-foreground">Eén bestand per leerling, minstens twee</span>
                </label>

                {files.length > 0 && (
                  <div>
                    <p className="text-sm font-medium">{files.length} {files.length === 1 ? 'tekst' : 'teksten'} gekozen</p>
                    <p className="text-sm text-muted-foreground mb-2">
                      Tijdens het vergelijken zie je alleen het nummer, niet de bestandsnaam.
                    </p>
                    <ul className="max-h-60 overflow-y-auto divide-y border rounded-lg">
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

            <Button type="submit" size="lg" className="w-full" disabled={uploading}>
              {uploading ? 'Bezig...' : 'Start met vergelijken'}
            </Button>
          </CardContent>
        </Card>
      </form>
    </div>
  );
};

export default Upload;
