import { useState, type ReactNode } from "react";
import DOMPurify from "dompurify";
import { Maximize2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Krul } from "@/components/Krul";
import type { Text } from "@/lib/db";
import { cn } from "@/lib/utils";

interface TextCardProps {
  text: Text;
  chosen?: boolean; // zet de krul
  className?: string;
  children?: ReactNode; // onderaan het blad
}

export const hasBody = (text: Pick<Text, "content" | "contentHtml">) => !!(text.content || text.contentHtml);

const BODY = "font-read text-[1.03rem] leading-[1.65] max-w-[36em] text-foreground [overflow-wrap:anywhere]";

// Tekst van een leerling of uit een gedeeld bestand: eerst scripts en javascript-links eruit
export function TextBody({ text }: { text: Pick<Text, "content" | "contentHtml"> }) {
  return text.contentHtml ? (
    <div className={`docx-content ${BODY}`} dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(text.contentHtml) }} />
  ) : (
    <div className={`whitespace-pre-wrap ${BODY}`}>{text.content}</div>
  );
}

export function TextCard({ text, chosen, className, children }: TextCardProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Card className={cn("px-5 pb-6 sm:px-7 lg:px-11 lg:pb-8", className)}>
      {/* Blijft in beeld, ook als je de tekst al tot het eind las */}
      {chosen && (
        <div className="sticky top-0 sm:top-44 z-[5] h-0 pointer-events-none">
          <Krul draw className="absolute right-10 sm:right-14 top-1 h-14 sm:h-16" />
        </div>
      )}
      <div className="flex items-center justify-between gap-2 min-h-14 lg:pt-4 max-sm:sticky max-sm:top-0 max-sm:bg-card">
        <h3 className="font-semibold text-muted-foreground [overflow-wrap:anywhere]">{text.anonymizedName}</h3>
        {hasBody(text) && (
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
        )}
      </div>
      {hasBody(text) ? (
        <TextBody text={text} />
      ) : (
        <p className="py-6 sm:py-16 text-lg text-center text-muted-foreground">
          Bekijk de papieren tekst van
          <strong className="block font-read text-2xl text-foreground [overflow-wrap:anywhere]">{text.anonymizedName}</strong>
        </p>
      )}
      {children}

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col sm:px-12">
          <DialogHeader>
            <DialogTitle>{text.anonymizedName}</DialogTitle>
          </DialogHeader>
          <div className="overflow-y-auto flex-1 mt-2 text-lg more-below" tabIndex={0}>
            <TextBody text={text} />
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
