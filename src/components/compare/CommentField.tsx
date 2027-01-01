import { useRef } from "react";
import { Textarea } from "@/components/ui/textarea";
import { remarkKey } from "@/lib/class-picture";
import type { Text } from "@/lib/db";

interface CommentFieldProps {
  text: Text;
  value: string;
  onChange: (value: string) => void;
  readOnly: boolean;
  leerdoel?: string;
  remarks: string[]; // eigen eerdere opmerkingen
}

/** Opmerking onder een tekst. Leerdoel en eerdere opmerkingen staan er alleen terwijl je in het veld bent. */
export function CommentField({ text, value, onChange, readOnly, leerdoel, remarks }: CommentFieldProps) {
  const typed = new Set(value.split("\n").map(remarkKey));
  const field = useRef<HTMLTextAreaElement>(null);
  const offered = remarks.filter((r) => !typed.has(remarkKey(r)));

  return (
    <div className="group mt-6 scroll-mb-6 border-t pt-4">
      <label htmlFor={`comment-${text.id}`} className="text-sm font-medium">
        Opmerking bij {text.anonymizedName} <span className="font-normal text-muted-foreground">(optioneel)</span>
      </label>
      <Textarea
        ref={field}
        id={`comment-${text.id}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        readOnly={readOnly}
        // Op een telefoon vallen de keuzes anders onder de rand van het blad
        onFocus={(e) => e.currentTarget.parentElement!.scrollIntoView?.({ block: "nearest" })}
        placeholder="Wat is de eerste verbetering?"
        rows={2}
        className="mt-2 min-h-0"
      />
      {!readOnly && (leerdoel || offered.length > 0) && (
        <div className="hidden group-focus-within:block mt-2 space-y-2 text-sm">
          {leerdoel && <p className="text-muted-foreground [overflow-wrap:anywhere]">Leerdoel: {leerdoel}</p>}
          {offered.length > 0 && (
            <div role="group" data-no-shortcuts aria-label={`Eerdere opmerking invoegen bij ${text.anonymizedName}`} className="flex flex-wrap gap-2">
              {offered.map((remark) => (
                <button
                  key={remark}
                  type="button"
                  // Het veld houdt de aandacht, anders verdwijnt de keuze voor je klik aankomt
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onChange(value.trim() ? `${value.trimEnd()}\n${remark}` : remark);
                    // Deze knop verdwijnt; zonder dit gaat wat je daarna typt naar de sneltoetsen
                    field.current?.focus();
                  }}
                  className="max-w-full rounded-md border border-input px-3 py-1.5 text-left hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
