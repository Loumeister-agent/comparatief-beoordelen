// "In de les": alles wat je na het beoordelen met de klas doet, los van de opdrachten zelf.
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FolderHeart, Hand, type LucideIcon, MessagesSquare, Presentation } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { db, type Assignment } from "@/lib/db";

interface ItemProps { to: string; state?: unknown; icon: LucideIcon; title: string; children: string }

const Item = ({ to, state, icon: Icon, title, children }: ItemProps) => (
  <li>
    <Link to={to} state={state} className="flex h-full items-start gap-4 rounded-lg border bg-card p-5 shadow-sm transition-colors hover:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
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

  const chosen = data?.assignments.find((a) => String(a.id) === params.get("opdracht")) ?? data?.assignments[0];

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
                // In het adres, zodat je na een bord of klasbeeld bij dezelfde opdracht terugkomt
                <Select value={String(chosen!.id)} onValueChange={(id) => setParams({ opdracht: id }, { replace: true })}>
                  <SelectTrigger aria-label="Opdracht" className="w-full bg-card text-base sm:w-80"><SelectValue /></SelectTrigger>
                  <SelectContent>{data.assignments.map((a) => <SelectItem key={a.id} value={String(a.id)}>{a.title}</SelectItem>)}</SelectContent>
                </Select>
              ) : chosen && <p className="text-lg [overflow-wrap:anywhere]">{chosen.title}</p>}
            </div>
            {chosen ? (
              <ul className="grid gap-4 md:grid-cols-2">
                <Item to={`/klasbeeld/${chosen.id}`} icon={MessagesSquare} title="Klasbeeld">Kies een lespunt uit je opmerkingen.</Item>
                <Item to={`/les/${chosen.id}`} state={{ menu: true }} icon={Presentation} title="Laat zien in de klas">Zet je lespunt en een paar teksten op het bord, zonder namen.</Item>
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
