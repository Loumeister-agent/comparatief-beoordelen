import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { HeaderNav } from "@/components/HeaderNav";

const TABS = [{ to: "/", label: "Beoordelen" }, { to: "/in-de-les", label: "In de les" }];

/** Kop van de twee hoofdpagina's: beoordelen, en wat je daarna in de klas doet */
export function AppHeader() {
  const { pathname } = useLocation();
  return (
    <header className="max-w-6xl mx-auto px-4 sm:px-8 pt-3 pb-2 flex flex-wrap items-center gap-x-2 gap-y-1">
      <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="size-9 mr-1" />
      <p className="flex-1 sm:flex-none min-w-0 text-lg font-extrabold leading-tight">Vergelijkende beoordeling</p>
      <nav aria-label="Hoofdmenu" className="flex gap-1 max-sm:order-last max-sm:w-full sm:ml-6 sm:mr-auto">
        {TABS.map(({ to, label }) => (
          <Link
            key={to}
            to={to}
            aria-current={pathname === to ? "page" : undefined}
            className="flex min-h-11 flex-1 items-center justify-center whitespace-nowrap border-b-2 border-foreground/20 px-4 text-lg hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:border-foreground aria-[current=page]:font-extrabold"
          >
            {label}
          </Link>
        ))}
      </nav>
      <Button asChild variant="link" className="text-foreground underline px-2"><Link to="/readme">Handleiding</Link></Button>
      <HeaderNav />
    </header>
  );
}
