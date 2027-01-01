import { Moon, Sun } from "lucide-react";
import { useDarkMode } from "@/hooks/use-dark-mode";
import { Button } from "./ui/button";

export const HeaderNav = ({ className }: { className?: string }) => {
  const { isDark, toggleDark } = useDarkMode();

  return (
    <div className={`flex items-center gap-2${className ? ` ${className}` : ''}`}>
      <Button
        variant="ghost"
        size="icon"
        onClick={toggleDark}
        aria-label={isDark ? "Lichte weergave" : "Donkere weergave"}
        title={isDark ? "Lichte weergave" : "Donkere weergave"}
      >
        {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
      </Button>
    </div>
  );
};
