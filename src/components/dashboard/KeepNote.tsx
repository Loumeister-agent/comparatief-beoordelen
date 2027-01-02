import { useState } from "react";
import { Button } from "@/components/ui/button";
import { askToKeep, isKept } from "@/lib/keep-storage";

/** Hoe het ervoor staat met de opslag; leest dat pas bij het openklappen. Nooit een garantie: een back-up blijft nodig */
export function KeepNote() {
  const [kept, setKept] = useState<boolean | undefined>();
  const [asked, setAsked] = useState(false);

  return (
    <details
      className="max-w-prose text-sm"
      onToggle={(e) => {
        if (!e.currentTarget.open) return;
        setAsked(false);
        void isKept().then(setKept);
      }}
    >
      <summary className="min-h-8 w-fit cursor-pointer rounded-md py-1 font-semibold hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        Blijven mijn opdrachten bewaard?
      </summary>
      <div className="mt-2 space-y-3" aria-live="polite">
        <p>
          {kept
            ? "Deze browser ruimt je opdrachten niet uit zichzelf op. Ze zijn wel weg als je de browsergegevens wist of als je apparaat stukgaat. Maak dus ook een back-up."
            : "Ze staan alleen in deze browser. Die kan ze opruimen, bijvoorbeeld als je apparaat vol raakt of als je de app lang niet opent. Maak dus een back-up."}
        </p>
        {asked && !kept && <p>De browser heeft dit niet toegezegd. Soms lukt het later wel, als je de app vaker gebruikt.</p>}
        {kept === false && !asked && (
          <Button variant="outline" size="sm" onClick={() => void askToKeep().then((yes) => { setKept(yes); setAsked(true); })}>
            Vraag de browser ze te bewaren
          </Button>
        )}
      </div>
    </details>
  );
}
