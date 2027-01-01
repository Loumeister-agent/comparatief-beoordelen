// "In de les": alles wat je na het beoordelen met de klas doet, los van de opdrachten zelf.
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FolderHeart, Hand, type LucideIcon, MessagesSquare, Presentation } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { db, type Assignment } from "@/lib/db";

const KEY = "les-opdracht";

interface ItemProps { to: string; icon: LucideIcon; title: string; children: string }

const Item = ({ to, icon: Icon, title, children }: ItemProps) => (
  <li>
    <Link to={to} className="flex h-full items-start gap-4 rounded-lg border bg-card p-5 shadow-sm transition-colors hover:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Icon className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
      <span>
        <span className="block text-xl font-extrabold leading-tight">{title}</span>
        <span className="mt-1 block text-muted-foreground">{children}</span>
      </span>
    </Link>
  </li>
);

const LessonMenu = () => {
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState<{ assignments: Assignment[]; examples: number }>();

  useEffect(() => {
    void (async () => {
      const judged = new Set(await db.judgements.orderBy("assignmentId").uniqueKeys());
      const assignments = await db.assignments.orderBy("createdAt").reverse().filter((a) => judged.has(a.id!)).toArray();
      setData({ assignments, examples: await db.examples.count() });
    })().catch((error) => {
      console.error("Lesson menu error:", error);
      toast({ title: "Fout bij laden", variant: "destructive" });
      setData({ assignments: [], examples: 0 });
    });
  }, [toast]);

  // Ook via de tab, de jury of de voorbeeldmap terug bij dezelfde klas, niet ongemerkt bij de nieuwste
  const picked = params.get("opdracht");
  // tot er een nieuwere opdracht met oordelen is
  const newest = data?.assignments[0]?.createdAt.getTime();
  const [kept, keptNewest] = (sessionStorage.getItem(KEY) ?? "").split("|");
  const wanted = picked ?? (newest !== undefined && newest <= Number(keptNewest) ? kept : null);
  const chosen = data?.assignments.find((a) => String(a.id) === wanted) ?? data?.assignments[0];
  useEffect(() => { if (picked && newest !== undefined) sessionStorage.setItem(KEY, `${picked}|${newest}`); }, [picked, newest]);

  return (
    <div className="min-h-screen">
      <AppHeader />
      {data && (
        <main className="max-w-6xl mx-auto px-4 sm:px-8 pt-5 pb-12 space-y-10">
          <h1 className="text-4xl font-extrabold leading-none tracking-tight">In de les</h1>
          <section aria-labelledby="uit-opdracht" className="space-y-4">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <h2 id="uit-opdracht" className="text-xl font-semibold">Uit je opdracht</h2>
              {data.assignments.length > 1 ? (
                // In het adres, zodat ook verversen en teruggaan dezelfde opdracht tonen
                <Select value={String(chosen!.id)} onValueChange={(id) => setParams({ opdracht: id }, { replace: true })}>
                  <SelectTrigger aria-label="Opdracht" className="w-full bg-card text-base sm:w-80"><SelectValue /></SelectTrigger>
                  <SelectContent>{data.assignments.map((a) => <SelectItem key={a.id} value={String(a.id)}>{a.title}</SelectItem>)}</SelectContent>
                </Select>
              ) : chosen && <p className="text-lg [overflow-wrap:anywhere]">{chosen.title}</p>}
              {chosen && <Button asChild variant="link" className="px-0 text-foreground underline"><Link to={`/results/${chosen.id}`}>Resultaten</Link></Button>}
            </div>
            {chosen ? (
              <ul className="grid gap-4 md:grid-cols-2">
                <Item to={`/klasbeeld/${chosen.id}`} icon={MessagesSquare} title="Klasbeeld">Kies een lespunt uit je opmerkingen.</Item>
                <Item to={`/les/${chosen.id}?menu`} icon={Presentation} title="Laat zien in de klas">Zet je lespunt en een paar teksten op het bord, zonder namen.</Item>
              </ul>
            ) : <p className="text-muted-foreground">Vergelijk eerst een paar teksten. Dan maak je hier een les van je opdracht.</p>}
          </section>
          <section aria-labelledby="zonder-opdracht" className="space-y-4">
            <h2 id="zonder-opdracht" className="text-xl font-semibold">Altijd te gebruiken</h2>
            <ul className="grid gap-4 md:grid-cols-2">
              <Item to="/jury" icon={Hand} title="De klas als jury">De klas kiest tussen twee verzonnen teksten.</Item>
              <Item to="/voorbeelden" icon={FolderHeart} title={`Voorbeeldmap${data.examples ? ` (${data.examples})` : ""}`}>Bewaar teksten die je vaker wilt laten zien.</Item>
            </ul>
          </section>
        </main>
      )}
    </div>
  );
};

export default LessonMenu;
