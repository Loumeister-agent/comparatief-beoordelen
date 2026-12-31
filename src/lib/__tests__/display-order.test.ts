import { describe, expect, it } from "vitest";
import type { Text } from "@/lib/db";
import { displayOrder, winnerForSide } from "@/lib/display-order";

const tekst = (id: number, anonymizedName: string) => ({ id, anonymizedName }) as Text;
const een = tekst(1, "Tekst 1");
const twee = tekst(2, "Tekst 2");

describe("keuze op het scherm", () => {
  it.each([[een, twee], [twee, een]])("slaat de gekozen kant op, hoe het paar ook is omgedraaid", (a, b) => {
    const { left, right, leftIsA } = displayOrder(a, b);
    const winnaar = (kant: "left" | "right") => (winnerForSide(kant, leftIsA) === "A" ? a : b);

    expect(left).toBe(een);
    expect(winnaar("left")).toBe(left);
    expect(winnaar("right")).toBe(right);
    expect(winnerForSide("equal", leftIsA)).toBe("EQUAL");
  });
});
