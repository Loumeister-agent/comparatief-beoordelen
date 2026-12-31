import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Voorstel voor een back-up, zolang er keuzes zijn die nog in geen bestand staan */
export function BackupNote({ count, onSave }: { count: number; onSave: () => void }) {
  if (count === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
      <p>{count === 1 ? "1 keuze staat" : `${count} keuzes staan`} nog niet in een back-up.</p>
      <Button variant="outline" size="sm" onClick={onSave}>
        <Download className="w-4 h-4" />
        Maak back-up
      </Button>
    </div>
  );
}
