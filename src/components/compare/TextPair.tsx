import type { ReactNode } from "react";
import { hasBody, TextCard } from "@/components/compare/TextCard";
import type { Text } from "@/lib/db";
import type { Side } from "@/lib/display-order";
import { cn } from "@/lib/utils";

interface TextPairProps {
  left: Text;
  right: Text;
  chosen?: Side;
  /** De keuze is gemaakt en het volgende paar komt eraan: het andere blad treedt terug */
  leaving?: boolean;
  /** Bekende namen, die in getypte tekst worden afgedekt */
  names?: Set<string>;
  /** Onderaan elk blad, bijvoorbeeld een opmerkingveld */
  footer?: (text: Text) => ReactNode;
  /** Hoogte op een telefoon: daar vullen de bladen dit blok */
  className?: string;
}

/**
 * Twee bladen naast elkaar, ook op een telefoon: daar schuif of tik je naar het andere blad.
 * Elk blad scrolt daar apart, zodat je bij beide teksten blijft waar je was.
 */
export function TextPair({ left, right, chosen, leaving, names, footer, className }: TextPairProps) {
  const swipe = hasBody(left) || hasBody(right);

  return (
    <div className={cn("relative", swipe && "max-sm:min-h-72", swipe && className)}>
      {chosen === "equal" && (
        <div className="sticky top-24 sm:top-56 z-[5] h-0 pointer-events-none">
          <svg viewBox="0 0 92 56" aria-hidden="true" className="pen pen-draw absolute left-1/2 top-20 w-28 -translate-x-1/2">
            <path pathLength="1" d="M10 18C32 12 58 14 82 12" />
            <path pathLength="1" d="M12 42C36 36 60 40 80 36" />
          </svg>
        </div>
      )}
      <div
        key={`${left.id}-${right.id}`}
        className={cn(
          "relative grid sm:grid-cols-2 gap-4 lg:gap-6 items-start animate-in fade-in-0 duration-200",
          swipe && "max-sm:absolute max-sm:inset-y-0 max-sm:-inset-x-3 max-sm:flex max-sm:items-stretch max-sm:gap-3 max-sm:px-3 max-sm:pb-2 max-sm:overflow-x-auto max-sm:snap-x max-sm:snap-mandatory max-sm:scroll-smooth",
        )}
      >
        {([["left", left], ["right", right]] as const).map(([side, text]) => (
          <div
            key={side}
            className={cn(
              "min-w-0 transition duration-200",
              swipe && "max-sm:w-[calc(100%-1.75rem)] max-sm:flex-none max-sm:snap-center",
              leaving && chosen && chosen !== "equal" && (chosen === side ? "-translate-y-1.5" : "translate-y-1.5 opacity-60"),
            )}
            // Telefoon: een tik op het blad dat half in beeld ligt, haalt het naar voren
            onClick={swipe ? (e) => { e.currentTarget.parentElement!.scrollLeft = side === "left" ? 0 : e.currentTarget.offsetLeft; } : undefined}
          >
            <TextCard
              text={text}
              chosen={chosen === side}
              names={names}
              className={swipe ? "max-sm:h-full max-sm:overflow-y-auto more-below" : undefined}
            >
              {footer?.(text)}
            </TextCard>
          </div>
        ))}
      </div>
    </div>
  );
}
