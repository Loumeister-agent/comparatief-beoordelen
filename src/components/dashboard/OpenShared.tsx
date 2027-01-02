import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { isStorageFull, STORAGE_FULL_TOAST } from "@/lib/photos";
import { RelayError } from "@/lib/relay";
import { openShared } from "@/lib/share-link";

/** De collega opende een deellink: haal de opdracht op en begin. secret null: er is een stuk van de link weggevallen. */
export function OpenShared({ secret }: { secret: string | null }) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [progress, setProgress] = useState(0);
  const [problem, setProblem] = useState<{ title: string; text: string; again?: boolean } | null>(null);
  const started = useRef(false);

  const open = async () => {
    setProblem(null);
    if (!secret) return setProblem({ title: "Deze link klopt niet", text: "Er is waarschijnlijk een stuk weggevallen. Kopieer de hele link uit het bericht en open hem opnieuw." });
    try {
      const { id, own } = await openShared(secret, setProgress);
      if (own) toast({ title: "Dit is je eigen link", description: "Stuur hem naar je collega. Hier staat de opdracht al." });
      navigate(own ? "/" : `/compare/${id}`, { replace: true }); // haalt ook de sleutel uit de adresbalk
    } catch (error) {
      console.error("Open shared error:", error);
      const status = error instanceof RelayError ? error.status : undefined;
      setProblem(status === 404 || status === 403 ? { title: "Deze link werkt niet meer", text: "Hij is verlopen of ingetrokken. Vraag je collega om een nieuwe link." }
        : status !== undefined ? { title: "De opdracht kon niet worden opgehaald", text: "Controleer je internet en probeer het opnieuw. Lukt het niet, vraag je collega dan om een bestand.", again: true }
        : isStorageFull(error) ? { title: STORAGE_FULL_TOAST.title, text: STORAGE_FULL_TOAST.description, again: true }
        : { title: "Deze link kon niet worden gelezen", text: "Er is niets opgeslagen. Kopieer de hele link uit het bericht en open hem opnieuw, of vraag je collega om een bestand." });
    }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (!started.current) { started.current = true; void open(); } }, []);

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center gap-5 px-4">
      {problem ? (
        <div role="alert" className="space-y-5">
          <h1 className="text-3xl font-extrabold leading-tight">{problem.title}</h1>
          <p>{problem.text}</p>
          <div className="flex flex-wrap gap-2">
            {problem.again && <Button onClick={() => void open()}>Probeer opnieuw</Button>}
            <Button variant={problem.again ? "outline" : "default"} onClick={() => navigate("/", { replace: true })}>Naar het startscherm</Button>
          </div>
        </div>
      ) : (
        <>
          <h1 className="text-3xl font-extrabold leading-tight">De teksten van je collega worden opgehaald</h1>
          <Progress value={progress * 100} aria-label="Teksten ophalen" />
          <p>Je ziet straks steeds twee teksten en kiest de betere.</p>
        </>
      )}
    </main>
  );
}
