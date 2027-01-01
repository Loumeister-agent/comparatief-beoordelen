import { useRef, useState } from "react";
import { Textarea } from "@/components/ui/textarea";
import { remarkKey } from "@/lib/class-picture";
import type { Text } from "@/lib/db";

const DOUBLE_CLICK_MS = 500;

interface CommentFieldProps {
  text: Text;
  value: string;
  onChange: (value: string) => void;
  readOnly: boolean;
  leerdoel?: string;
  remarks: string[]; // eigen eerdere opmerkingen
}

/**
 * Opmerking onder een tekst. Leerdoel en eerdere opmerkingen verschijnen zodra je in het veld staat en blijven tot het
 * volgende paar: inklappen bij het verlaten verschuift de pagina tijdens je klik, en dan mist die. Ook een gekozen opmerking
 * blijft staan: verdwijnt de knop, dan landt je tweede klik ernaast en typ je daarna in de sneltoetsen.
 */
export function CommentField({ text, value, onChange, readOnly, leerdoel, remarks }: CommentFieldProps) {
  const typed = new Set(value.split("\n").map(remarkKey).filter(Boolean));
  const scrollTimer = useRef<number>();
  const [opened, setOpened] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);

  return (
    // Druk je opnieuw, bijvoorbeeld om te selecteren of op een keuze, dan blijft het blad liggen tot je loslaat
    <div className="mt-6 scroll-mb-6 border-t pt-4" onPointerDown={() => clearTimeout(scrollTimer.current)}>
      <label htmlFor={`comment-${text.id}`} className="text-sm font-medium">
        Opmerking bij {text.anonymizedName} <span className="font-normal text-muted-foreground">(optioneel)</span>
      </label>
      <Textarea
        ref={field}
        id={`comment-${text.id}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        readOnly={readOnly}
        onFocus={() => setOpened(true)}
        // Op een telefoon vallen de keuzes anders onder de rand van het blad. Pas na een dubbelklik: schuift het blad
        // eerder, dan landt de tweede klik ergens anders en typ je in de sneltoetsen
        onClick={(e) => {
          const area = e.currentTarget;
          scrollTimer.current = window.setTimeout(() => {
            if (document.activeElement === area) area.parentElement!.scrollIntoView?.({ block: "nearest" });
          }, DOUBLE_CLICK_MS);
        }}
        placeholder="Wat is de eerste verbetering?"
        rows={2}
        className="mt-2 min-h-0"
      />
      {opened && !readOnly && (leerdoel || remarks.length > 0) && (
        <div className="mt-2 space-y-2 text-sm">
          {leerdoel && <p className="text-muted-foreground [overflow-wrap:anywhere]">Leerdoel: {leerdoel}</p>}
          {remarks.length > 0 && (
            // Het veld houdt de aandacht, ook als je tussen twee keuzes klikt; het toetsenbord van een telefoon blijft zo open
            <div role="group" data-no-shortcuts onMouseDown={(e) => e.preventDefault()} aria-label={`Eerdere opmerking invoegen bij ${text.anonymizedName}`} className="flex flex-wrap gap-2">
              {remarks.map((remark) => (
                <button
                  key={remark}
                  type="button"
                  aria-pressed={typed.has(remarkKey(remark))}
                  onClick={() => {
                    if (!typed.has(remarkKey(remark))) onChange(value.trim() ? `${value.trimEnd()}\n${remark}` : remark);
                    field.current?.focus();
                  }}
                  className="max-w-full rounded-md border border-input px-3 py-1.5 text-left hover:bg-accent aria-pressed:bg-muted aria-pressed:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="line-clamp-2 [overflow-wrap:anywhere]">{remark}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
