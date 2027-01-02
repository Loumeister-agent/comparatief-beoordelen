import { useDarkMode } from "@/hooks/use-dark-mode";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useLayoutEffect, useState } from "react";
import { createBrowserRouter, RouterProvider, Routes, Route, useLocation, useNavigationType } from "react-router-dom";
import Dashboard from "./pages/Dashboard";
import Upload from "./pages/Upload";
import Compare from "./pages/Compare";
import Results from "./pages/Results";
import Revisions from "./pages/Revisions";
import Classes from "./pages/Classes";
import Discuss from "./pages/Discuss";
import GradeLimit from "./pages/GradeLimit";
import ClassPicture from "./pages/ClassPicture";
import Lesson from "./pages/Lesson";
import LessonMenu from "./pages/LessonMenu";
import Examples from "./pages/Examples";
import Jury from "./pages/Jury";
import Board, { AfterBoard } from "./pages/Board";
import ReadMe from "./pages/ReadMe";
import NotFound from "./pages/NotFound";
import { isPastedLink } from "./lib/choices-link";

// GitHub Pages serves from /comparatief-beoordelen/; dev server uses root
const basename = import.meta.env.PROD ? "/comparatief-beoordelen" : "";

/** Een nieuwe pagina begint bovenaan; bij teruggaan zet de browser je waar je was */
const ScrollToTop = () => {
  useDarkMode(); // hier, want het bord heeft geen kop en ververst anders in het licht
  const { pathname } = useLocation();
  const back = useNavigationType() === "POP";
  // Alleen bij een ander adres: het sluiten van een link met keuzes laat de pagina staan
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { if (!back) window.scrollTo(0, 0); }, [pathname]);
  return null;
};

const Pages = () => (
    <>
      <ScrollToTop />
      <AfterBoard>
        <Toaster />{/* hierbinnen: in een melding kan een naam staan */}
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/upload" element={<Upload />} />
          <Route path="/upload/:assignmentId" element={<Upload />} />
          <Route path="/compare/:assignmentId" element={<Compare />} />
          <Route path="/results/:assignmentId" element={<Results />} />
          <Route path="/discuss/:assignmentId" element={<Discuss />} />
          <Route path="/grens/:assignmentId" element={<GradeLimit />} />
          <Route path="/oud-nieuw/:assignmentId" element={<Revisions />} />
          <Route path="/klassen/:assignmentId" element={<Classes />} />
          <Route path="/in-de-les" element={<LessonMenu />} />
          <Route path="/klasbeeld/:assignmentId" element={<ClassPicture />} />
          <Route path="/voorbeelden" element={<Examples />} />
          <Route path="/les" element={<Lesson />} />
          <Route path="/les/:assignmentId" element={<Lesson />} />
          <Route path="/jury" element={<Jury />} />
          <Route path="/bord" element={<Board />} />
          <Route path="/readme" element={<ReadMe />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </AfterBoard>
    </>
);

// Een link van een collega geplakt in een tabblad waar de app al open staat: alleen het stuk achter # verandert. De router telt
// die stap niet mee (geen idx) en zou daarna bij terug niets vragen. Opnieuw laden zet dat recht; de link opent dan gewoon.
window.addEventListener("hashchange", () => { if (isPastedLink()) window.location.reload(); });

const App = () => {
  // Deze router kan een docent vragen of die echt weg wil, ook bij terug op een telefoon (Upload)
  const [router] = useState(() => createBrowserRouter([{ path: "*", element: <Pages />, errorElement: <p className="p-6">Er ging iets mis. Ververs de pagina.</p> }], { basename }));
  return (
    <TooltipProvider>
      <RouterProvider router={router} />
    </TooltipProvider>
  );
};

export default App;
