import type { Text } from "@/lib/db";

export type Side = "left" | "right" | "equal";

/**
 * Links/rechts is willekeurig per paar en beoordelaar, maar ligt vast: bij herzien
 * staat een paar weer zoals eerst, ook als A en B dan omgewisseld zijn.
 */
export function displayOrder(textA: Text, textB: Text, raterId: string) {
  const [low, high] = textA.id! < textB.id! ? [textA, textB] : [textB, textA];
  const leftIsA = (coin(`${raterId}:${low.id}-${high.id}`) ? low : high) === textA;
  return leftIsA
    ? { left: textA, right: textB, leftIsA }
    : { left: textB, right: textA, leftIsA };
}

/** FNV-1a met een nabewerking; zonder die stap volgt de uitkomst het patroon van de id's. */
function coin(seed: string): boolean {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) & 1) === 0;
}

/** Vertaalt de gekozen kant op het scherm naar de winnaar in het paar. */
export function winnerForSide(side: Side, leftIsA: boolean): "A" | "B" | "EQUAL" {
  if (side === "equal") return "EQUAL";
  return (side === "left") === leftIsA ? "A" : "B";
}

/** Opmaak bij maar één van de twee zou verraden welke het is; een geplakte foto staat alleen in de opmaak en blijft dus wel */
export function sameLook(a?: string, b?: string): [string | undefined, string | undefined] {
  const html = (h?: string) => (a && b) || h?.includes("<img") ? h : undefined;
  return [html(a), html(b)];
}
