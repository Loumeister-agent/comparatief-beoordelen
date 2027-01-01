// De voorbeeldmap: teksten met een zin waarom ze leerzaam zijn, om in elke les weer te gebruiken.
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Download, FolderOpen, Plus, Presentation, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ExampleDialog } from "@/components/ExampleDialog";
import { HeaderNav } from "@/components/HeaderNav";
import { TextBody } from "@/components/compare/TextCard";
import { useToast } from "@/hooks/use-toast";
import { namesInApp, type BoardNames } from "@/lib/board";
import { db, type Example } from "@/lib/db";
import { examplesFile, examplesOpenedToast, getExamples, openExamplesFile } from "@/lib/examples";
import { isStorageFull, STORAGE_FULL_TOAST } from "@/lib/photos";

const Examples = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [examples, setExamples] = useState<Example[]>();
  const [adding, setAdding] = useState<BoardNames>(); // gevuld zolang het venster open is
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(() => getExamples().then(setExamples, (error) => {
    console.error("Examples error:", error);
    toast({ title: "Fout bij laden", variant: "destructive" });
  }), [toast]);
  useEffect(() => { void load(); }, [load]);

  const add = async () => {
    try {
      setAdding(await namesInApp());
    } catch (error) {
      console.error("Names error:", error);
      toast({ title: "Fout bij laden", variant: "destructive" });
    }
  };

  const download = async () => {
    try {
      const url = URL.createObjectURL(await examplesFile());
      const link = document.createElement("a");
      link.href = url;
      link.download = "Voorbeeldmap.json";
      link.click();
      URL.revokeObjectURL(url);
      toast({ title: "Je voorbeeldmap staat bij je downloads", description: "Terugzetten of openen bij een collega kan met 'Bestand openen'." });
    } catch (error) {
      console.error("Export examples error:", error);
      toast({ title: "Bestand maken mislukt", variant: "destructive" });
    }
  };

  const open = async (file: File) => {
    try {
      const result = await openExamplesFile(await file.text());
      if (!result) throw new Error("Dit is geen voorbeeldmap. Een opdracht of back-up open je op het startscherm.");
      toast(examplesOpenedToast(result));
      await load();
    } catch (error) {
      console.error("Open examples error:", error);
      toast(isStorageFull(error) ? STORAGE_FULL_TOAST : {
        title: "Bestand openen mislukt",
        description: error instanceof SyntaxError || !(error instanceof Error) ? "Dit bestand is leeg of beschadigd." : error.message,
        variant: "destructive",
      });
    }
  };

  const remove = async ({ key, why }: Example) => {
    if (!confirm(`Weet je zeker dat je het voorbeeld "${why || "zonder uitleg"}" wilt verwijderen?`)) return;
    try {
      await db.examples.delete(key);
      await load();
    } catch (error) {
      console.error("Delete example error:", error);
      toast({ title: "Fout bij verwijderen", variant: "destructive" });
    }
  };

  const openButton = (
    <Button variant="outline" onClick={() => fileInput.current?.click()}><FolderOpen />Bestand openen</Button>
  );

  return (
    <div className="min-h-screen">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => navigate("/")} aria-label="Terug naar het startscherm" title="Terug naar het startscherm">
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <p className="text-lg font-extrabold leading-tight">Voorbeeldmap</p>
        </div>
        <HeaderNav />
      </div>
      <input
        ref={fileInput}
        type="file"
        accept=".json"
        className="hidden"
        aria-label="Voorbeeldmap openen"
        onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void open(file); }}
      />

      <main className="max-w-6xl mx-auto px-4 sm:px-8 pt-3 pb-12 space-y-6">
        {examples?.length === 0 && (
          <div className="max-w-prose space-y-4">
            <h1 className="text-3xl font-extrabold leading-tight">Nog geen voorbeelden</h1>
            <p>Hier bewaar je teksten die je vaker in de klas wilt laten zien. Plak een eigen tekst, of kies bij een opdracht <strong>Klasbeeld</strong>, <strong>Laat zien in de klas</strong> en dan <strong>Bewaar als voorbeeld</strong>.</p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void add()}><Plus />Eigen tekst toevoegen</Button>
              {openButton}
            </div>
          </div>
        )}
        {examples && examples.length > 0 && (
          <>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-prose space-y-1">
                <h1 className="text-3xl font-extrabold leading-tight">Je voorbeelden</h1>
                <p className="text-muted-foreground">Ze staan alleen in deze browser. Bewaar ze ook als bestand.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => navigate("/les")}><Presentation />Laat zien in de klas</Button>
                <Button variant="outline" onClick={() => void add()}><Plus />Eigen tekst toevoegen</Button>
                <Button variant="outline" onClick={download}><Download />Bewaar als bestand</Button>
                {openButton}
              </div>
            </div>
            <ul className="grid items-start gap-5 md:grid-cols-2">
              {examples.map((example) => (
                <li key={example.key} className="min-w-0 rounded-lg border bg-card p-4 shadow-sm sm:px-6">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-lg font-extrabold leading-tight [overflow-wrap:anywhere]">{example.why || "Zonder uitleg"}</h2>
                      <p className="text-sm text-muted-foreground">
                        {example.consent ? "Van een leerling, met toestemming" : "Eigen of verzonnen tekst"}
                      </p>
                    </div>
                    <Button variant="ghost" size="icon" className="-mr-2 -mt-1 flex-shrink-0" onClick={() => void remove(example)} aria-label={`Verwijder voorbeeld: ${example.why}`} title="Verwijderen"><Trash2 /></Button>
                  </div>
                  <div className="mt-3 max-h-60 overflow-y-auto more-below" tabIndex={0} role="region" aria-label={`Tekst bij: ${example.why}`}>
                    <TextBody text={example} />
                  </div>
                </li>
              ))}
            </ul>
            <p className="max-w-prose text-sm text-muted-foreground">
              In het bestand staan de teksten zelf. Deel het alleen met een collega als de leerlingen dat ook goed vinden. Wil een leerling het niet meer? Verwijder het voorbeeld dan hier en uit je bestanden.
            </p>
          </>
        )}
      </main>
      {adding && <ExampleDialog names={adding} onClose={() => setAdding(undefined)} onSaved={() => { setAdding(undefined); void load(); }} />}
    </div>
  );
};

export default Examples;
