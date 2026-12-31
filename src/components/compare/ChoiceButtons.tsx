// src/components/compare/ChoiceButtons.tsx
import { useEffect } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Text } from "@/lib/db";
import type { Side } from "@/lib/display-order";

interface ChoiceButtonsProps {
  left: Text;
  right: Text;
  onChoose: (side: Side) => void;
  disabled?: boolean;
  selected?: Side; // alleen als de keuze op het scherm blijft staan
}

/** De drie keuzes, met de sneltoetsen A, B en T (of E). */
export function ChoiceButtons({ left, right, onChoose, disabled, selected }: ChoiceButtonsProps) {
  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement;
      if (target?.closest?.("input, textarea, select, [role=dialog], [role=combobox], [role=listbox]")) return;

      const key = e.key.toLowerCase();
      if (key === "a") onChoose("left");
      else if (key === "b") onChoose("right");
      else if (key === "t" || key === "e") onChoose("equal");
    };

    window.addEventListener("keydown", handleKeyPress);
    return () => window.removeEventListener("keydown", handleKeyPress);
  }, [onChoose]);

  const pressed = (side: Side) => (selected ? selected === side : undefined);
  const mark = (side: Side) => selected === side && <Check className="w-5 h-5 mr-2 flex-shrink-0" />;
  const ring = (side: Side) => (selected === side ? "ring-2 ring-offset-2 ring-foreground" : "");

  return (
    <div className="grid grid-cols-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-2 sm:gap-6">
      <Button
        onClick={() => onChoose("left")}
        disabled={disabled}
        aria-pressed={pressed("left")}
        className={`h-14 px-2 sm:px-4 text-base font-semibold bg-[hsl(var(--choice-a))] hover:bg-[hsl(var(--choice-a))] hover:opacity-90 text-white ${ring("left")}`}
      >
        {mark("left")}
        <span className="truncate max-sm:whitespace-normal max-sm:line-clamp-2 max-sm:leading-tight max-sm:[overflow-wrap:anywhere]">{left.anonymizedName} is beter</span>
        <kbd className="hidden lg:inline ml-2 text-xs font-normal">toets A</kbd>
      </Button>
      <Button
        variant="outline"
        onClick={() => onChoose("equal")}
        disabled={disabled}
        aria-pressed={pressed("equal")}
        className={`h-10 sm:h-14 text-base order-last col-span-2 sm:order-none sm:col-span-1 ${ring("equal")}`}
      >
        {mark("equal")}
        Gelijkwaardig
        <kbd className="hidden lg:inline ml-2 text-xs font-normal">toets T</kbd>
      </Button>
      <Button
        onClick={() => onChoose("right")}
        disabled={disabled}
        aria-pressed={pressed("right")}
        className={`h-14 px-2 sm:px-4 text-base font-semibold bg-[hsl(var(--choice-b))] hover:bg-[hsl(var(--choice-b))] hover:opacity-90 text-white ${ring("right")}`}
      >
        {mark("right")}
        <span className="truncate max-sm:whitespace-normal max-sm:line-clamp-2 max-sm:leading-tight max-sm:[overflow-wrap:anywhere]">{right.anonymizedName} is beter</span>
        <kbd className="hidden lg:inline ml-2 text-xs font-normal">toets B</kbd>
      </Button>
    </div>
  );
}
