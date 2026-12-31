import { describe, expect, it } from "vitest";
import type { Text } from "@/lib/db";
import { displayOrder, winnerForSide } from "@/lib/display-order";

const tekst = (id: number, anonymizedName: string) => ({ id, anonymizedName }) as Text;
const een = tekst(1, "Tekst 1");
const twee = tekst(2, "Tekst 2");

const raters = ["rater-anna", "rater-bram", "rater-carla", "rater-daan"];

describe("keuze op het scherm", () => {
  it.each(raters)("slaat de gekozen kant op voor %s, hoe het paar ook is omgedraaid", (rater) => {
    for (const [a, b] of [[een, twee], [twee, een]]) {
      const { left, right, leftIsA } = displayOrder(a, b, rater);
      const winnaar = (kant: "left" | "right") => (winnerForSide(kant, leftIsA) === "A" ? a : b);

      expect(left).toBe(displayOrder(een, twee, rater).left);
      expect(winnaar("left")).toBe(left);
      expect(winnaar("right")).toBe(right);
      expect(winnerForSide("equal", leftIsA)).toBe("EQUAL");
    }
  });

  it("zet elke tekst ongeveer even vaak links", () => {
    const teksten = Array.from({ length: 30 }, (_, i) => tekst(i + 1, `Tekst ${i + 1}`));
    for (const rater of raters) {
      const links = new Map<number, number>();
      for (const [i, a] of teksten.entries()) {
        for (const b of teksten.slice(i + 1)) {
          const { id } = displayOrder(a, b, rater).left;
          links.set(id!, (links.get(id!) ?? 0) + 1);
        }
      }
      // Elke tekst zit in 29 paren
      for (const t of teksten) {
        expect(links.get(t.id!) ?? 0).toBeGreaterThan(4);
        expect(links.get(t.id!) ?? 0).toBeLessThan(25);
      }
    }
  });
});
