import type { Text } from "@/lib/db";

export type Side = "left" | "right" | "equal";

/** Links/rechts staat op naam, los van welke tekst in het paar A of B is. */
export function displayOrder(textA: Text, textB: Text) {
  const leftIsA = textA.anonymizedName.localeCompare(textB.anonymizedName) <= 0;
  return leftIsA
    ? { left: textA, right: textB, leftIsA }
    : { left: textB, right: textA, leftIsA };
}

/** Vertaalt de gekozen kant op het scherm naar de winnaar in het paar. */
export function winnerForSide(side: Side, leftIsA: boolean): "A" | "B" | "EQUAL" {
  if (side === "equal") return "EQUAL";
  return (side === "left") === leftIsA ? "A" : "B";
}
