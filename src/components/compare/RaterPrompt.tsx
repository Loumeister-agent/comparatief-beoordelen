import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { useRaterIdentification } from "@/hooks/use-compare-data";

interface RaterPromptProps {
  title?: string; // van de opdracht; leeg zolang die laadt
  received: boolean; // van een collega gekregen: dan is een eigen naam nodig
  rater: Pick<ReturnType<typeof useRaterIdentification>, "raterName" | "isAnonymous" | "raterNameInput" | "setRaterNameInput" | "handleRaterNameSubmit" | "senderName" | "takenBySender">;
}

/** Vraagt de naam van wie vergelijkt, zodat de app de eigen keuzes herkent */
export function RaterPrompt({ title, received, rater }: RaterPromptProps) {
  const { raterName, isAnonymous, raterNameInput, setRaterNameInput, handleRaterNameSubmit, senderName, takenBySender } = rater;
  const name = raterNameInput.trim();
  const nameOptional = !!title && !received && (!raterName || isAnonymous);
  const nameMissing = received && isAnonymous && name.toLowerCase() === 'docent';
  const nameTaken = !!name && takenBySender(name);

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <Card className="max-w-md w-full">
        <CardContent className="p-6 sm:p-9">
          <form
            className="space-y-5"
            onSubmit={(e) => { e.preventDefault(); if (((name && !nameMissing) || nameOptional) && !nameTaken) void handleRaterNameSubmit(name); }}
          >
            <div>
              {title && <p className="font-medium text-muted-foreground mb-2">{title}</p>}
              <h1 className="text-3xl font-extrabold mb-2">
                <label htmlFor="rater-name">Wat is je naam?</label>
              </h1>
              <p id="rater-name-help" className="text-sm text-muted-foreground">
                {nameOptional
                  ? "Werk je alleen? Dan kun je dit leeg laten. Werk je samen met collega's, vul dan je naam in. Dan zie je later wie wat koos."
                  : "Werk je samen met collega's? Dan zie je later wie wat koos."}
                {isAnonymous && " Wat je eerder zonder naam koos, hoort dan ook bij deze naam."}
              </p>
            </div>
            <Input
              id="rater-name"
              aria-describedby="rater-name-help"
              value={raterNameInput}
              onChange={(e) => setRaterNameInput(e.target.value)}
              placeholder="Bijv. Jan"
              autoFocus
            />
            {senderName && (
              <p className="text-sm font-medium" role="status">
                Je collega werkt onder de naam {senderName}. Kies een andere naam, bijvoorbeeld met je achternaam erbij.
              </p>
            )}
            <Button type="submit" disabled={(!name && !nameOptional) || nameMissing || nameTaken} className="w-full" size="lg">
              Start met vergelijken
            </Button>
            <p className="text-xs text-muted-foreground">
              Je naam gaat alleen mee als je een opdracht deelt, of als je oordelen naar je collega teruggaan.
            </p>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
