import { useId, useMemo, useState, type ReactNode } from "react";
import DOMPurify from "dompurify";
import { Maximize2, ZoomIn, ZoomOut } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Krul } from "@/components/Krul";
import { PhotoPages } from "@/components/compare/PhotoPages";
import { useToast } from "@/hooks/use-toast";
import { db, type Text } from "@/lib/db";
import { coverNames, coverNamesInHtml } from "@/lib/known-names";
import { isStorageFull, rotatePhoto, STORAGE_FULL_TOAST } from "@/lib/photos";
import { cn } from "@/lib/utils";

interface TextCardProps {
  text: Text;
  chosen?: boolean; // zet de krul
  names?: Set<string>; // af te dekken in getypte tekst
  className?: string;
  children?: ReactNode; // onderaan het blad
}

export const hasBody = (text: Pick<Text, "content" | "contentHtml" | "pages">) => !!(text.content || text.contentHtml || text.pages?.length);

const ZOOMS = [1, 1.5, 2, 3];

const BODY = "font-read text-[1.03rem] leading-[1.65] max-w-[36em] text-foreground [overflow-wrap:anywhere]";

// Tekst van een leerling of uit een gedeeld bestand. Alleen opmaak die uit een Word-bestand kan komen: geen scripts,
// en niets dat bij het openen iets van buiten laadt, zoals een plaatje, een video of een stijl met een webadres.
const WORD_HTML = {
  ALLOWED_TAGS: "p h1 h2 h3 h4 h5 h6 strong b em i u s sup sub br a img ul ol li dl dt dd table thead tbody tr th td input #text".split(" "),
  ALLOWED_ATTR: ["href", "src", "alt", "id", "colspan", "rowspan", "type", "checked"],
};
DOMPurify.addHook("uponSanitizeAttribute", (_node, attribute) => {
  if (attribute.attrName === "src" && !attribute.attrValue.startsWith("data:")) attribute.keepAttr = false;
});

// Mammoth maakt alleen aankruisvakjes; een ander invoerveld komt uit een aangepast bestand
DOMPurify.addHook("uponSanitizeElement", (node, { tagName }) => {
  if (tagName === "input" && (node as Element).getAttribute("type")?.toLowerCase() !== "checkbox") node.parentNode?.removeChild(node);
});

// In elk Word-bestand heet de eerste voetnoot hetzelfde. Met een eigen voorvoegsel per blad springt een verwijzing naar de noot in die tekst.
function wordHtml(html: string, prefix: string) {
  const body = DOMPurify.sanitize(html, { ...WORD_HTML, RETURN_DOM: true });
  for (const element of body.querySelectorAll("[id]")) element.id = prefix + element.id;
  for (const link of body.querySelectorAll('a[href^="#"]')) link.setAttribute("href", `#${prefix}${link.getAttribute("href")!.slice(1)}`);
  return body.innerHTML;
}

export function TextBody({ text, scale = 1 }: { text: Pick<Text, "content" | "contentHtml" | "pages"> & { anonymizedName?: string }; scale?: number }) {
  const prefix = useId();
  if (text.pages?.length) return <PhotoPages name={text.anonymizedName ?? "Tekst"} pages={text.pages} zoom={scale} />;
  const style = scale === 1 ? undefined : { fontSize: `${1.03 * scale}rem` };
  return text.contentHtml ? (
    <div className={`docx-content ${BODY}`} style={style} dangerouslySetInnerHTML={{ __html: wordHtml(text.contentHtml, prefix) }} />
  ) : (
    <div className={`whitespace-pre-wrap ${BODY}`} style={style}>{text.content}</div>
  );
}

export function TextCard({ text, chosen, names, className, children }: TextCardProps) {
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [zoom, setZoom] = useState(0);
  const [pages, setPages] = useState(text.pages);
  const [rotating, setRotating] = useState(false);
  const [showNames, setShowNames] = useState(false);

  const covered = useMemo(() => names?.size ? {
    ...text,
    content: coverNames(text.content, names),
    contentHtml: text.contentHtml && coverNamesInHtml(text.contentHtml, names),
  } : text, [text, names]);
  const hasNames = covered.content !== text.content || covered.contentHtml !== text.contentHtml;

  // Bewaren, want dezelfde tekst komt vaak terug
  const rotate = async (index: number) => {
    setRotating(true);
    try {
      // Uit de database: een eerdere draai kan net bewaard zijn terwijl dit paar al geladen was
      const next = [...(await db.texts.get(text.id!))!.pages!];
      next[index] = await rotatePhoto(next[index]);
      await db.texts.update(text.id!, { pages: next });
      text.pages = next; // de volgende paren zijn al geladen en gebruiken ditzelfde object
      setPages(next);
    } catch (error) {
      console.error("Rotate error:", error);
      toast(isStorageFull(error) ? STORAGE_FULL_TOAST : { title: "Draaien mislukt", variant: "destructive" });
    } finally {
      setRotating(false);
    }
  };

  const body = pages?.length
    ? <PhotoPages name={text.anonymizedName} pages={pages} zoom={ZOOMS[zoom]} onRotate={text.id ? rotate : undefined} busy={rotating} />
    : <TextBody text={showNames ? text : covered} />;

  const zoomButtons = !!pages?.length && ([["kleiner", ZoomOut, -1], ["groter", ZoomIn, 1]] as const).map(([label, Icon, step]) => (
    <Button
      key={label}
      variant="ghost"
      size="icon"
      onClick={() => setZoom(zoom + step)}
      disabled={!ZOOMS[zoom + step]}
      aria-label={`${text.anonymizedName} ${label}`}
      title={step > 0 ? "Inzoomen" : "Uitzoomen"}
      className="text-muted-foreground"
    >
      <Icon />
    </Button>
  ));

  return (
    <Card className={cn("under-bar px-5 pb-6 sm:px-7 lg:px-11 lg:pb-8", pages?.length && "px-3 sm:px-4 lg:px-5", className)}>
      {/* Blijft in beeld, ook als je de tekst al tot het eind las */}
      {chosen && (
        <div className="sticky top-0 sm:top-44 z-[5] h-0 pointer-events-none">
          <Krul draw className="absolute right-10 sm:right-14 top-0.5 h-12" />
        </div>
      )}
      <div className="flex items-center justify-between gap-2 min-h-14 lg:pt-4 max-sm:min-h-11 max-sm:sticky max-sm:top-0 max-sm:bg-card">
        <h3 className="font-semibold text-muted-foreground [overflow-wrap:anywhere]">{text.anonymizedName}</h3>
        {hasBody(text) && (
          <div className="flex flex-shrink-0">
          {zoomButtons}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setIsOpen(true)}
            aria-label={`${text.anonymizedName} groot lezen`}
            title="Tekst groot lezen"
            className="-mr-3 flex-shrink-0 text-muted-foreground"
          >
            <Maximize2 />
          </Button>
          </div>
        )}
      </div>
      {/* Zonder id is het een blad bij oud en nieuw: een regel bij maar één versie zou verraden welke de nieuwe is */}
      {hasNames && text.id && (
        <p className="mb-3 text-sm text-muted-foreground">
          {showNames ? "Je ziet de tekst zoals hij is ingeleverd." : "Woorden uit de bestandsnamen of de namenlijst staan er als [naam]."}{" "}
          <button
            type="button"
            onClick={() => setShowNames(!showNames)}
            className="rounded-md px-1 font-medium text-foreground underline underline-offset-4 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {showNames ? "Dek de namen af" : "Toon de namen"}
          </button>
        </p>
      )}
      {hasBody(text) ? (
        // Ingezoomd schuif je binnen het blad; op een telefoon scrolt het blad zelf al omlaag
        <div className={zoom > 0 ? "overflow-x-auto overscroll-x-contain sm:max-h-[75svh] sm:overflow-y-auto" : undefined} tabIndex={zoom > 0 ? 0 : undefined}>
          {body}
        </div>
      ) : (
        <p className="py-6 sm:py-16 text-lg text-center text-muted-foreground">
          Bekijk de papieren tekst van
          <strong className="block font-read text-2xl text-foreground [overflow-wrap:anywhere]">{text.anonymizedName}</strong>
        </p>
      )}
      {children}

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent aria-describedby={undefined} className={cn("max-w-3xl max-h-[90vh] flex flex-col sm:px-12", pages?.length && "max-w-[96vw] max-h-[96svh] px-3 sm:px-6")}>
          <DialogHeader>
            <DialogTitle>{text.anonymizedName}</DialogTitle>
            {zoomButtons && <div className="flex justify-center sm:justify-start">{zoomButtons}</div>}
          </DialogHeader>
          <div className="overflow-auto flex-1 mt-2 text-lg more-below" tabIndex={0}>
            {body}
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
