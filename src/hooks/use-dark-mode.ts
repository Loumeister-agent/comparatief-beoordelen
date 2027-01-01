import { useEffect, useState } from "react";

/** Lichte of donkere weergave; voor de knop in de kop en het menu op een telefoon */
export function useDarkMode() {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem("darkMode");
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const shouldBeDark = stored ? stored === "true" : prefersDark;

    setIsDark(shouldBeDark);
    document.documentElement.classList.toggle("dark", shouldBeDark);
  }, []);

  const toggleDark = () => {
    // Van de pagina zelf: er kunnen twee knoppen zijn
    const newValue = !document.documentElement.classList.contains("dark");
    setIsDark(newValue);
    localStorage.setItem("darkMode", String(newValue));
    document.documentElement.classList.toggle("dark", newValue);
  };

  return { isDark, toggleDark };
}
