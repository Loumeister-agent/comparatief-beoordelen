// src/pages/Results.tsx
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ChevronDown, ChevronUp, Columns2, Database, Download, FileSpreadsheet, FileText, MessageSquare, Presentation, Scale, Users } from "lucide-react";
import { HeaderNav } from "@/components/HeaderNav";
import { StudentDetailsDialog } from "@/components/StudentDetailsDialog";
import { useResultsData } from "@/hooks/use-results-data";
import type { ExportData } from "@/lib/export";
import { ReliabilityCard } from "@/components/results/ReliabilityCard";
import { RaterOverviewCard } from "@/components/results/RaterOverviewCard";
import { DisagreementsCard } from "@/components/results/DisagreementsCard";
import { AnchorInfoCard } from "@/components/results/AnchorInfoCard";
import { ResultsTable } from "@/components/results/ResultsTable";
import { AnchorDialog } from "@/components/results/AnchorDialog";
import { FeedbackDialog } from "@/components/results/FeedbackDialog";
import { GroupsCard } from "@/components/results/GroupsCard";
import { PracticeNote } from "@/components/PracticeNote";
import { PerTextDialog } from "@/components/PerTextDialog";
import { GRADES_FROM, perTextOf } from "@/lib/per-text";
import { comparisonsLeft } from "@/lib/reliability-status";
import { hasBody } from "@/components/compare/TextCard";
import { GradeBandFields } from "@/components/results/GradeBandFields";
import { GradeLine } from "@/components/results/GradeLine";
import { studentLabel } from "@/lib/known-names";
import { clashKey } from "@/lib/shared-file";
import { gradeMeaning } from "@/lib/grade-band";
import { canSetLimit } from "@/lib/grade-limit";
import { OTHERS_HIDDEN } from "@/lib/remarks";

const Results = () => {
  const navigate = useNavigate();

  const {
    assignment,
    texts,
    results,
    loading,
    connected,
    allPairsJudged,
    own,
    raterCount,
    raterAnalysis,
    splitHalf,
    anchors,
    gradingConfig,
    // Anchor management
    saveAnchor,
    removeAnchor,
    clearAllAnchors,
    saveGrading,
    // Exports
    handleExport,
    handleExportDataset,
    handleExportFeedback,
    feedbackData,
    mayRead,
    ownRater,
    othersHidden,
    ownRemarks,
    typeRemark,
    names,
  } = useResultsData();

  // Local UI state
  const [perTextOpen, setPerTextOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [clashHidden, setClashHidden] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<ExportData | null>(null);
  const [feedbackDialogOpen, setFeedbackDialogOpen] = useState(false);
  const [anchorDialogOpen, setAnchorDialogOpen] = useState(false);
  const [anchorTarget, setAnchorTarget] = useState<{ textId: number; name: string; currentGrade?: number } | null>(null);

  const openAnchorDialog = (textId: number, name: string, currentGrade?: number) => {
    setAnchorTarget({ textId, name, currentGrade });
    setAnchorDialogOpen(true);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-muted-foreground">Resultaten laden...</p>
      </div>
    );
  }

  const clash = assignment && !clashHidden ? localStorage.getItem(clashKey(assignment.id!)) : null;
  const hideClash = () => {
    localStorage.removeItem(clashKey(assignment!.id!));
    setClashHidden(true);
  };

  const groups = results.some(r => r.place);

  return (
    <div className="min-h-screen">
      <div>
        <div className="max-w-6xl mx-auto px-4 sm:px-8 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Button variant="ghost" size="icon" onClick={() => navigate("/")} className="no-print" aria-label="Terug naar overzicht" title="Terug naar overzicht">
              <ArrowLeft className="w-4 h-4" />
            </Button>
            <div className="min-w-0">
              <h1 className="text-lg font-extrabold leading-tight line-clamp-2 [overflow-wrap:anywhere]">{assignment?.title}</h1>
              <p className="text-sm text-muted-foreground">Resultaten</p>
            </div>
          </div>
          <HeaderNav className="no-print" />
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-8 pt-3 pb-12 space-y-6">
        <ReliabilityCard
          results={results}
          perText={perTextOf(assignment ?? undefined, results.length)}
          onMore={() => setPerTextOpen(true)}
          graphConnected={connected === true}
          allPairsJudged={allPairsJudged}
          raterCount={raterCount}
          own={own}
          onContinue={() => navigate(`/compare/${assignment?.id}`)}
          onOwnJudgements={() => navigate(`/compare/${assignment?.id}?oordelen`)}
        />

        {assignment?.practice && (
          <PracticeNote title="Zo lees je deze uitslag">
            <ol className="list-decimal pl-5 space-y-1">
              {groups ? (
                <>
                  <li>De app verdeelt de teksten over {results.find(r => r.place)!.place!.names.length === 5 ? "vijf" : "drie"} groepen. Kijk eerst of je het daar ongeveer mee eens bent.</li>
                  <li>Bij "Twijfel" ligt een tekst dicht bij een grens. Klik erop en lees die nog eens.</li>
                  <li>Download de uitslag onderaan. Er staan geen cijfers in, want daarvoor is nog te weinig vergeleken. Cijfers zie je pas na ongeveer {comparisonsLeft(results.map(r => r.judgementCount), GRADES_FROM)} extra keuzes.</li>
                </>
              ) : (
                <>
                  <li>De teksten staan op volgorde, met een cijfer{anchors.length > 0 ? "" : `: ${gradeMeaning(gradingConfig)}`}.</li>
                  <li>De veeg om de stip laat zien hoeveel een cijfer nog kan verschuiven.</li>
                  <li>Klopt een cijfer niet met je eigen oordeel? Zet het vast met het potlood.</li>
                </>
              )}
              <li>De ingevulde voorbeeldkeuzes tellen hier mee. Met je eigen teksten maak je alle keuzes zelf.</li>
            </ol>
            <p>Klaar met oefenen? Verwijder de oefening op het startscherm via "Meer".</p>
          </PracticeNote>
        )}

        {clash && (
          <div role="note" className="rounded-lg border border-destructive bg-card shadow-sm p-4 text-sm space-y-2">
            <p><strong>Niet alle oordelen tellen mee.</strong> {clash}</p>
            <Button variant="outline" size="sm" className="no-print" onClick={hideClash}>Melding verbergen</Button>
          </div>
        )}

        {groups ? <GroupsCard results={results} onSelectStudent={setSelectedStudent} /> : <>
        <GradeBandFields results={results} anchors={anchors} grading={gradingConfig} onSave={saveGrading} />

        <GradeLine results={results} onSelectStudent={setSelectedStudent} />

        {canSetLimit(results) && (
          <div className="px-5 sm:px-8 no-print">
            <Button variant="outline" onClick={() => navigate(`/grens/${assignment?.id}`)}>
              <Scale className="w-4 h-4" />
              Bekijk de grens voldoende/onvoldoende
            </Button>
          </div>
        )}

        <AnchorInfoCard anchors={anchors} results={results} band={gradingConfig.band} onClearAll={clearAllAnchors} />

        <ResultsTable
          results={results}
          anchors={anchors}
          splitHalf={splitHalf}
          gradingConfig={gradingConfig}
          onSelectStudent={setSelectedStudent}
          onOpenAnchorDialog={openAnchorDialog}
        />
        </>}

        <div className="flex flex-wrap gap-2 no-print">
          <Button variant="outline" onClick={() => handleExport("xlsx")}>
            <FileSpreadsheet className="w-4 h-4" />
            Download Excel
          </Button>
          <Button variant="outline" onClick={() => handleExport("pdf")}>
            <FileText className="w-4 h-4" />
            Download PDF
          </Button>
          <Button variant="outline" onClick={() => setFeedbackDialogOpen(true)}>
            <MessageSquare className="w-4 h-4" />
            Leerlingfeedback
          </Button>
          <Button variant="outline" onClick={() => navigate(`/in-de-les?opdracht=${assignment?.id}`)}>
            <Presentation className="w-4 h-4" />
            In de les
          </Button>
          {texts.some(hasBody) && (
            <Button variant="outline" onClick={() => navigate(`/oud-nieuw/${assignment?.id}`)}>
              <Columns2 className="w-4 h-4" />
              Oud en nieuw
            </Button>
          )}
          {!assignment?.practice && (
            <Button variant="outline" onClick={() => navigate(`/klassen/${assignment?.id}`)}>
              <Users className="w-4 h-4" />
              Andere klas
            </Button>
          )}
          <Button variant="ghost" onClick={() => setMoreOpen(!moreOpen)} aria-expanded={moreOpen}>
            Meer
            {moreOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </Button>
          {moreOpen && (
            <>
              <Button variant="ghost" onClick={() => handleExport("csv")}>
                <Download className="w-4 h-4" />
                Download CSV
              </Button>
              <Button variant="ghost" onClick={handleExportDataset}>
                <Database className="w-4 h-4" />
                Maak back-up
              </Button>
            </>
          )}
          {othersHidden && <p className="w-full text-sm text-muted-foreground">{OTHERS_HIDDEN} Ze staan ook nog niet in je downloads.</p>}
        </div>

        {raterAnalysis && (
          <DisagreementsCard
            disagreements={raterAnalysis.disagreements}
            agreement={assignment?.afspraak}
            onDiscuss={(pair) => navigate(`/discuss/${assignment?.id}${pair ? `?pair=${pair}` : ""}`)}
          />
        )}
        {raterAnalysis && <RaterOverviewCard raterAnalysis={raterAnalysis} />}
      </div>

      {/* Student Details Dialog */}
      <StudentDetailsDialog
        textId={selectedStudent?.textId ?? null}
        studentName={selectedStudent ? studentLabel(selectedStudent) : ''}
        assignmentId={assignment?.id || 0}
        practice={assignment?.practice}
        mayRead={mayRead}
        othersHidden={othersHidden}
        open={!!selectedStudent}
        onOpenChange={(open) => !open && setSelectedStudent(null)}
      />

      <PerTextDialog
        assignmentId={assignment?.id ?? 0}
        open={perTextOpen}
        onOpenChange={setPerTextOpen}
        onSaved={() => navigate(`/compare/${assignment?.id}`)}
        forGrades
      />

      {/* Feedback Export Dialog */}
      <FeedbackDialog
        open={feedbackDialogOpen}
        onOpenChange={setFeedbackDialogOpen}
        onExport={handleExportFeedback}
        withGrades={!groups}
        results={results}
        feedback={feedbackData}
        ownRater={ownRater}
        othersHidden={othersHidden}
        ownRemarks={ownRemarks}
        onRemark={typeRemark}
        names={names}
        onOwnJudgements={own.judged ? () => navigate(`/compare/${assignment?.id}?oordelen`) : undefined}
      />

      {/* Anchor Setting Dialog */}
      <AnchorDialog
        open={anchorDialogOpen}
        onOpenChange={setAnchorDialogOpen}
        target={anchorTarget}
        results={results}
        anchors={anchors}
        gradingConfig={gradingConfig}
        onSave={saveAnchor}
        onRemove={removeAnchor}
      />
    </div>
  );
};

export default Results;
