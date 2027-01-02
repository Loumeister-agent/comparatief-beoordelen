// Beelden van handgeschreven teksten: verkleinen, draaien, afdekken en omzetten voor een back-up of deelbestand.

/** Langste zijde in pixels: een A4 is dan ruim 170 dpi, leesbaar bij inzoomen en meestal 200 tot 600 kB */
export const MAX_SIDE = 2000;
/** Langste zijde van een klein beeld in een overzicht */
export const THUMB_SIDE = 600;
const QUALITY = 0.85;

/** Kleur van een afgedekt vak, op het scherm en in het beeld */
export const COVER_COLOR = '#56635d';

/** Vak op een blad, als deel (0 tot 1) van de breedte en de hoogte */
export interface Box { x: number; y: number; w: number; h: number }

/** Wat er wordt afgedekt. Per blad (own) kan de strook afwijken en kunnen er vakken bij. */
export interface Covers {
  stripOn: boolean;
  everySheet: boolean; // de strook ook op de volgende bladen van een tekst
  strip: number;
  own: Map<Blob, { strip?: number; boxes: Box[] }>;
}

/** Kan er een strook op dit blad? Standaard alleen op het eerste blad van een tekst, waar meestal de naam staat. */
export const hasStrip = ({ everySheet }: Covers, first: boolean) => first || everySheet;

export const stripOf = ({ stripOn, strip, own }: Covers, page: Blob) => own.get(page)?.strip ?? (stripOn ? strip : 0);

export function boxesFor(covers: Covers, page: Blob, first: boolean): Box[] {
  const strip = hasStrip(covers, first) ? stripOf(covers, page) : 0;
  return [...(strip > 0 ? [{ x: 0, y: 0, w: 1, h: strip }] : []), ...(covers.own.get(page)?.boxes ?? [])];
}

/** Hetzelfde vak nadat het blad een kwartslag met de klok mee is gedraaid */
export const rotateBox = ({ x, y, w, h }: Box): Box => ({ x: 1 - y - h, y: x, w: h, h: w });

/** Chrome gaf op toBlob soms nooit antwoord (gezien bij het afdekken van een scan van 60 bladen, oorzaak onbekend): dan zet toDataURL het beeld om. */
const NO_ANSWER = 5000;

export function toJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const done = (blob: Blob | null) => {
      clearTimeout(timer);
      canvas.width = canvas.height = 0; // Safari geeft het geheugen anders pas laat vrij
      if (blob) resolve(blob);
      else reject(new Error('Beeld omzetten mislukt'));
    };
    const timer = setTimeout(() => done(fromDataUrl(canvas.toDataURL('image/jpeg', QUALITY))), NO_ANSWER);
    canvas.toBlob(done, 'image/jpeg', QUALITY);
  });
}

async function redraw(
  image: Blob,
  size: (width: number, height: number) => [number, number],
  paint: (ctx: CanvasRenderingContext2D, bitmap: ImageBitmap, width: number, height: number) => void,
) {
  const bitmap = await createImageBitmap(image);
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = size(bitmap.width, bitmap.height);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#fff'; // een doorzichtige png wordt anders zwart
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  paint(ctx, bitmap, canvas.width, canvas.height);
  bitmap.close();
  return toJpeg(canvas);
}

/** Verkleint een foto. Opnieuw tekenen haalt ook de verborgen gegevens weg, zoals de plek waar hij is gemaakt. */
export const readPhoto = (file: Blob) => redraw(
  file,
  (w, h) => {
    const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
    return [Math.round(w * scale), Math.round(h * scale)];
  },
  (ctx, bitmap, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
);

const thumbs = new WeakMap<Blob, Map<number, Promise<Blob>>>();
let lastThumb: Promise<unknown> = Promise.resolve();

/** Klein beeld voor een overzicht. Eén voor één gemaakt: zestig volle bladen naast elkaar passen niet in het geheugen van een telefoon. */
export function thumbOf(page: Blob, side: number): Promise<Blob> {
  const sizes = thumbs.get(page) ?? new Map<number, Promise<Blob>>();
  thumbs.set(page, sizes);
  let thumb = sizes.get(side);
  if (!thumb) {
    thumb = lastThumb.then(() => redraw(
      page,
      (w, h) => {
        const scale = Math.min(1, side / Math.max(w, h));
        return [Math.round(w * scale), Math.round(h * scale)];
      },
      (ctx, bitmap, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
    )).catch(() => page);
    sizes.set(side, thumb);
    lastThumb = thumb;
  }
  return thumb;
}

/** Een kwartslag met de klok mee */
export const rotatePhoto = (page: Blob) => redraw(page, (w, h) => [h, w], (ctx, bitmap, w) => {
  ctx.translate(w, 0);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(bitmap, 0, 0);
});

/** Verft de vakken in het beeld zelf, zodat wat eronder staat nergens wordt bewaard. */
export const coverPhoto = async (page: Blob, boxes: Box[]) => boxes.length === 0 ? page
  : redraw(page, (w, h) => [w, h], (ctx, bitmap, w, h) => {
    ctx.drawImage(bitmap, 0, 0);
    ctx.fillStyle = COVER_COLOR;
    for (const b of boxes) ctx.fillRect(Math.floor(b.x * w), Math.floor(b.y * h), Math.ceil(b.w * w) + 1, Math.ceil(b.h * h) + 1);
  });

export function toDataUrl(page: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target!.result as string);
    reader.onerror = () => reject(new Error('Een foto kon niet worden gelezen'));
    reader.readAsDataURL(page);
  });
}

/** Alleen jpeg, want alleen dat schrijft de app zelf; null als het beeld niet te lezen is. */
export function fromDataUrl(url: unknown): Blob | null {
  const prefix = 'data:image/jpeg;base64,';
  if (typeof url !== 'string' || !url.startsWith(prefix)) return null;
  try {
    return new Blob([Uint8Array.from(atob(url.slice(prefix.length)), c => c.charCodeAt(0))], { type: 'image/jpeg' });
  } catch {
    return null;
  }
}

/** Dexie verpakt de fout van de browser soms in een andere. */
export function isStorageFull(error: unknown): boolean {
  const { name, inner } = (error ?? {}) as { name?: string; inner?: { name?: string } };
  return name === 'QuotaExceededError' || inner?.name === 'QuotaExceededError';
}

export const STORAGE_FULL_TOAST = {
  title: 'Er is te weinig opslagruimte in deze browser',
  description: "Er is niets opgeslagen of veranderd. Maak ruimte vrij op je apparaat, of maak een back-up van een oude opdracht en verwijder die daarna hier. Probeer het dan opnieuw, eventueel met minder foto's.",
  variant: 'destructive' as const,
  duration: Infinity,
};
