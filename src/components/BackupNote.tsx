import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Voorstel voor een back-up, zolang er keuzes of opmerkingen zijn die nog in geen bestand staan. Zonder aantal: herziene keuzes en eindoordelen tellen hier mee en op de tellers niet */
export function BackupNote({ count, onSave }: { count: number; onSave: () => void }) {
  if (count === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
      <p>Nog niet alles staat in een back-up.</p>
      <Button variant="outline" size="sm" onClick={onSave}>
        <Download className="w-4 h-4" />
        Maak back-up
      </Button>
    </div>
  );
}
