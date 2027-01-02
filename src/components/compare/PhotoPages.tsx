import { useEffect, useState } from "react";
import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { thumbOf } from "@/lib/photos";

/** side: verklein tot deze langste zijde, voor een scherm met veel bladen */
export function PageImage({ page, alt, className, side }: { page: Blob; alt: string; className?: string; side?: number }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let next: string | undefined;
    let gone = false;
    const show = (image: Blob) => {
      if (gone) return;
      next = URL.createObjectURL(image);
      setUrl(next);
    };
    if (side) void thumbOf(page, side).then(show);
    else show(page);
    return () => {
      gone = true;
      if (next) URL.revokeObjectURL(next);
    };
  }, [page, side]);
  return <img src={url} alt={alt} draggable={false} loading="lazy" decoding="async" className={className} />;
}

interface PhotoPagesProps {
  name: string;
  pages: Blob[];
  zoom?: number;
  onRotate?: (index: number) => void;
  busy?: boolean;
}

/** De bladen van een handgeschreven tekst onder elkaar; wie inzoomt, schuift in het vak eromheen. */
export function PhotoPages({ name, pages, zoom = 1, onRotate, busy }: PhotoPagesProps) {
  return (
    <div className="space-y-4" style={{ width: `${zoom * 100}%` }}>
      {pages.map((page, i) => (
        <figure key={i}>
          {(onRotate || pages.length > 1) && (
            <figcaption className="sticky left-0 flex w-fit items-center gap-2 text-sm text-muted-foreground">
              Blad {i + 1} van {pages.length}
              {onRotate && (
                <Button variant="ghost" size="sm" disabled={busy} onClick={() => onRotate(i)} aria-label={`Blad ${i + 1} van ${name} draaien`}>
                  <RotateCw className="w-4 h-4" />
                  Draaien
                </Button>
              )}
            </figcaption>
          )}
          <PageImage page={page} alt={`${name}, blad ${i + 1}`} className="w-full rounded-sm" />
        </figure>
      ))}
    </div>
  );
}
