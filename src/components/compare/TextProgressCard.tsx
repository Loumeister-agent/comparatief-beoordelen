import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { ChevronDown, ChevronUp } from "lucide-react";

interface TextProgressItem {
  textId: number;
  name: string;
  comparisons: number;
  se: number;
  status: "reliable" | "almost" | "needsWork";
}

const STATUS = {
  reliable: "Vaak genoeg vergeleken",
  almost: "Bijna klaar",
  needsWork: "Meer nodig",
} as const;

export function TextProgressCard({ items }: { items: TextProgressItem[] }) {
  const [open, setOpen] = useState(false);

  if (items.length === 0) return null;

  const reliableCount = items.filter((i) => i.status === "reliable").length;

  return (
    <Card>
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="w-full text-left px-4 py-3 flex items-center justify-between gap-3 hover:bg-accent rounded-lg transition-colors"
      >
        <span className="text-sm">
          <span className="font-medium">Voortgang per tekst</span>
          <span className="block sm:inline sm:ml-3 text-muted-foreground">{reliableCount} van de {items.length} vaak genoeg vergeleken</span>
        </span>
        {open ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
      </button>

      {open && (
        <CardContent className="px-4 pb-4">
          <ul className="divide-y max-h-60 overflow-y-auto" tabIndex={0} aria-label="Voortgang per tekst">
            {items.map((item) => (
              <li key={item.textId} className="flex items-baseline justify-between gap-3 py-1.5 text-sm">
                <span className="truncate">{item.name}</span>
                <span className="text-muted-foreground whitespace-nowrap">
                  {STATUS[item.status]} · {item.comparisons} keer
                </span>
              </li>
            ))}
          </ul>
        </CardContent>
      )}
    </Card>
  );
}
