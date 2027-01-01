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
      if (target?.closest?.("input, textarea, select, [role=dialog], [role=combobox], [role=listbox], [data-no-shortcuts]")) return;

      const key = e.key.toLowerCase();
      if (key === "a") onChoose("left");
      else if (key === "b") onChoose("right");
      else if (key === "t" || key === "e") onChoose("equal");
    };

    window.addEventListener("keydown", handleKeyPress);
    return () => window.removeEventListener("keydown", handleKeyPress);
  }, [onChoose]);

  const pressed = (side: Side) => (selected ? selected === side : undefined);
  const mark = (side: Side) => selected === side && <Check className="w-5 h-5" />;
  const ring = (side: Side) => (selected === side ? "ring-2 ring-offset-2 ring-foreground" : "");

  const choice = (side: "left" | "right", text: Text, key: string) => (
    <Button
      onClick={() => onChoose(side)}
      disabled={disabled}
      aria-pressed={pressed(side)}
      className={`h-auto min-h-14 px-2 sm:px-4 text-base sm:text-lg font-semibold whitespace-normal ${ring(side)}`}
    >
      {mark(side)}
      <span className="line-clamp-3 sm:line-clamp-2 leading-tight [overflow-wrap:anywhere]">{text.anonymizedName} is beter</span>
      <kbd className="hidden lg:inline font-sans text-sm font-normal whitespace-nowrap">toets {key}</kbd>
    </Button>
  );

  // Links en rechts dezelfde kleur, zodat kleur de keuze niet stuurt
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-2 sm:gap-4 lg:gap-6">
      {choice("left", left, "A")}
      <Button
        variant="outline"
        onClick={() => onChoose("equal")}
        disabled={disabled}
        aria-pressed={pressed("equal")}
        className={`h-auto min-h-14 px-2 sm:px-4 text-sm sm:text-lg ${ring("equal")}`}
      >
        {mark("equal")}
        Gelijkwaardig
        <kbd className="hidden lg:inline font-sans text-sm font-normal whitespace-nowrap">toets T</kbd>
      </Button>
      {choice("right", right, "B")}
    </div>
  );
}
