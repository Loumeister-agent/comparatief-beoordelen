import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";

/** Op een telefoon één regel, zodat de leerlingtekst de ruimte krijgt; een tik toont alles. Een schermlezer leest altijd de hele tekst. */
export function PhoneLine({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const Icon = open ? ChevronUp : ChevronDown;

  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={() => setOpen(!open)}
      className="sm:hidden mb-1 flex min-h-8 w-full items-center gap-2 rounded-md text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className={cn("min-w-0 flex-1", open ? "max-h-[40svh] overflow-y-auto [overflow-wrap:anywhere]" : "truncate")}>{children}</span>
      <Icon className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
    </button>
  );
}
