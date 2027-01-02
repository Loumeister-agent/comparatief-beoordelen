# CLAUDE.md - Comparative Judgment App

## Project Overview

A **Dutch-language** web app for assessing student writing using **comparative judgment** (vergelijkend beoordelen). Teachers compare texts pairwise ("which is better?") instead of assigning absolute grades. The **Bradley-Terry model** converts these comparisons into a reliable ranking with grades and standard errors.

**Primary users are teachers** — non-technical colleagues who need a simple, intuitive tool. Every UI decision must prioritize clarity and ease of use. No jargon in the interface. Technical details (theta, SE, Hessian) stay hidden behind a "Toon achtergrondscores" toggle.

All data is stored **locally in the browser** (IndexedDB via Dexie). There is no server, no login, no cloud dependency.

## Tech Stack

- **React 18** + **TypeScript** + **Vite 7** (SWC compiler)
- **Tailwind CSS 3** + **shadcn-ui** (Radix primitives)
- **Dexie 4** (IndexedDB wrapper, schema version 10)
- **ExcelJS**, **jsPDF**, **Mammoth**, **pdf.js** (export/import/doc parsing)
- Deployed to **GitHub Pages** (base path `/comparatief-beoordelen/`); `hosting/` runs the same build on an own server

## Commands

```sh
npm install          # install dependencies
npm run dev          # dev server on port 8080
npm run build        # production build to dist/
npm run build:dev    # development build
npm run lint         # ESLint
npm run preview      # preview production build
```

**Testing**: Vitest tests live in `src/lib/__tests__/`. Run with `npx vitest run`.

## Architecture

### Routes (src/App.tsx)

| Route | Page | Purpose |
|-------|------|---------|
| `/` | Dashboard | Assignments in two groups, "Nog bezig" and "Klaar" (the norm is met), last used first with its date; once done, "Mijn oordelen" and "Deel met collega" are under "Meer" |
| `/upload` | Upload | Create assignment, add texts; offers the latest `afspraak` as learning goal (never over a typed one) |
| `/upload/:assignmentId` | Upload | Add files to an existing assignment, numbered after the last text (from "Leerlingbeheer") |
| `/upload/:assignmentId?nieuw` | Upload | Choose rewritten versions and check which student each file belongs to |
| `/compare/:assignmentId` | Compare | Pairwise comparison interface |
| `/results/:assignmentId` | Results | Ranking, grades, export |
| `/discuss/:assignmentId` | Discuss | Disagreements between raters, one pair at a time |
| `/grens/:assignmentId` | GradeLimit | Two texts around the pass mark side by side, to fix a grade on content |
| `/oud-nieuw/:assignmentId` | Revisions | Old and rewritten version per student, blind; shows a direction after the last choice |
| `/klassen/:assignmentId` | Classes | Do the grades hold up next to another class (`?met=`), and two students from different classes side by side |
| `/in-de-les` | LessonMenu | Second tab next to `/` (`AppHeader.tsx`): menu of everything for the class. `?opdracht=` sets the chosen assignment; sessionStorage remembers it until a newer assignment has judgements |
| `/klasbeeld/:assignmentId` | ClassPicture | All comments per group without names; the teacher picks a lesson point |
| `/les/:assignmentId`, `/les` | Lesson | The teacher prepares the board: lesson point, question, up to three texts from the assignment and the example folder |
| `/voorbeelden` | Examples | Example folder: texts kept for later lessons |
| `/jury` | Jury | Two invented texts from `practice.ts` for the board, with three questions; needs no assignment and stores no choices |
| `/bord` | Board | What the class sees |
| `/readme` | ReadMe | In-app documentation |

### Core Library (src/lib/)

| File | Responsibility |
|------|----------------|
| `bradley-terry.ts` | BT model fitting (damped Newton, `fitThetas`, shared with `split-half.ts`), full Hessian SE via Cholesky |
| `pairing.ts` | Smart pair generation: bridging phase + intra-component scoring |
| `reliability.ts` | Stop advice on the compare screen (rule from `reliability-status.ts`), plus diagnostics: core SE, ladder evidence, convergence |
| `constants.ts` | Thresholds for pair choice and labels |
| `per-text.ts` | The teacher's choice per assignment (`comparisonsPerText`): default, workload, time and what to expect, and from which average grades are shown (`GRADES_FROM`) |
| `backup.ts` | Which judgements and separate comments are in no file yet (last judgement id and comment versions per assignment in localStorage); every back-up and "Stuur terug" goes through `saveToFile` |
| `keep-storage.ts` | Asks the browser not to evict the data (`navigator.storage.persist`), at most once a day and only when the teacher saves work (new assignment, opened file, example, judgement outside the practice), because Firefox shows a question. `KeepNote.tsx` shows the state on the start screen; never word it as a guarantee |
| `choices-link.ts` | "Stuur terug" as a link: choices only, behind `#keuzes=`; strict reading of untrusted links, and finding the assignment they belong to |
| `received.ts` | Which assignments and texts came from a colleague (localStorage); "Stuur terug" sends only those texts, so it never lapses and never leaks another teacher's students |
| `practice.ts` | Practice assignment (`Assignment.practice`): twelve invented texts and 36 example judgements by "Voorbeeld"; `PracticeNote.tsx` explains the normal screens |
| `keep-grades.ts` | Marks an assignment once it shows grades (`Assignment.gradesShown`), so they never disappear when the average drops |
| `enough-for-grade.ts` | Which texts have enough comparisons for a grade or group, and how many the others still need |
| `groups.ts` | First round: three or five groups with doubtful texts instead of grades; each place carries its group names |
| `class-picture.ts` | Comments per group for the class picture: always three groups, known names covered, same comment counted once per text |
| `board.ts` | What may go on the board (`BoardChoice`, refs only, in sessionStorage so a refresh keeps it) and the texts without names; always open it with `openBoard` |
| `examples.ts` | Example folder: save a copy without names, and its own file to keep or share (strict reading, `importDataset` is not involved) |
| `effective-judgements.ts` | Filters raw judgements: moderation overrides, per-rater dedup |
| `db.ts` | Dexie schema v10 (7 tables: assignments, texts, judgements, scores, previousFits, assignmentMeta, examples) |
| `graph.ts` | DFS connectivity check |
| `export.ts` | CSV, Excel, PDF export + per-student feedback PDF |
| `pdf-doc.ts` | Empty PDF with a font that knows ş and ł; a line with an emoji or another script is drawn by the browser |
| `exportImport.ts` | JSON dataset export/import, CSV import, Excel import |
| `document-parser.ts` | Reads a chosen file: .docx via Mammoth, .txt, photo or pdf |
| `photos.ts` | Page images: downscale to JPEG, rotate, cover boxes, data URLs for JSON, full-storage message |
| `pdf.ts` | PDF pages to images with the bundled pdf.js (`pdfjs-dist`), loaded only when a pdf is chosen |
| `known-names.ts` | Shows known names in typed text as [naam] while comparing; stored text never changes. `findNames` finds them, `cutText` and `cutHtml` cut them out; in Word text always per line (`cutHtml`), because a name can be half bold |
| `text-remarks.ts` | Comments on a text apart from a judgement (`Text.remarks`): read strictly from files, merge by id (newest version wins), save |
| `revision.ts` | Rewritten versions (`Text.revision`): blind pair, strict reading, merging, and which student a file probably belongs to |
| `remarks.ts` | Comments per text, and which own comments are offered again: never one about a text on screen or with a known name |
| `rater-analysis.ts` | Per-rater agreement stats, disagreement detection, tie rate, judge infit |
| `split-half.ts` | Monte Carlo split-half reliability coefficient with Spearman-Brown correction |
| `anchor-grading.ts` | Anchor-based grading: refit linear transform through teacher-set anchor points |
| `grade-band.ts` | Turns the chosen lowest and highest grade into base, scale and limits; the sentence that says what the grades mean |
| `grade-limit.ts` | Which two texts around the pass mark to read next, and when that is offered (`canSetLimit`) |
| `class-results.ts` | `gradeClass`: place and grade per text for one assignment; the one calculation behind the results screen and the class comparison |
| `class-link.ts` | Two classes on one scale: distance with its error, next pair, verdict, conversion of one student, and storing the choices (`AssignmentMeta.between`) |
| `grade-label.ts` | Label (Topgroep, Bovengemiddeld, ...) from the shown grade and its distance to the average |
| `assignment-meta.ts` | Save per-assignment settings, also when the row does not exist yet |
| `reliability-status.ts` | The one norm for "enough comparisons" on all screens: the chosen average per text, none below about 70% of it, connected graph; also number left, per-person advice, which pairs still help (`helpfulPairs`) and what helps when they run out (`whatHelps`) |
| `utils.ts` | Shared utilities (pairKey, kendallTau, cn) |

### Custom Hooks (src/hooks/)

| Hook | Used by | Responsibility |
|------|---------|----------------|
| `use-assignment-data.ts` | (shared) | Load assignment + texts + judgements + meta from IndexedDB |
| `use-results-data.ts` | Results | BT calculation, rater analysis, split-half reliability, anchor management, all exports |
| `use-compare-data.ts` | Compare | BT maps, pair generation with fallback, judgement saving, manual pair selection, undo/review |
| `use-compare-data.ts` (useRaterIdentification) | Compare | Rater name/id, localStorage persistence |
| `use-dashboard-data.ts` | Dashboard | Assignment stats, CRUD, file import (JSON/CSV/XLSX) |

### Components (src/components/)

- `HeaderNav.tsx` — dark mode toggle (accepts optional `className`)
- `BackupNote.tsx` — suggests a back-up on the dashboard card and the end card
- `SendBackDialog.tsx` — "Stuur terug": copy a link, or make the file
- `dashboard/ReceiveChoicesDialog.tsx` — opened by a link from a colleague; adds nothing until the teacher confirms
- `ExampleDialog.tsx` — save a text in the example folder, with extra names to cover and the consent box
- `PerTextChoice.tsx` / `PerTextDialog.tsx` — choose how often each text is compared, with work and expectation up front (Upload, dashboard, results)
- `ManageStudentsDialog.tsx` — edit student list for an assignment
- `StudentDetailsDialog.tsx` — detailed per-student scores modal
- `results/` — Results page subcomponents:
  - `GroupsCard.tsx` — result of a first round: three or five groups, no order, no grades
  - `ReliabilityCard.tsx` — one status message + "Verder vergelijken" button, or "Mijn oordelen" when this rater has no useful pairs left
  - `RaterOverviewCard.tsx` — collapsible per-rater stats table with judge infit
  - `DisagreementsCard.tsx` — collapsible list of contested pairs
  - `AnchorInfoCard.tsx` — anchor status banner with clear-all button
  - `ResultsTable.tsx` — sortable results table with search, fixed grades ("Cijfer vastzetten"), "Toon achtergrondscores" (theta, SE, infit, split-half)
  - `GradeSmear.tsx` — dot at the grade with a smear of one standard error, shared by the table and the pass mark screen
  - `GradeBandFields.tsx` — lowest and highest grade plus rounding, above the grade line; shows the current range until the teacher sets one
  - `GradeLine.tsx` — every text as a sheet at its grade, shows gaps and clusters (`lib/grade-line.ts`)
  - `AnchorDialog.tsx` — set/edit/remove anchor grade for a text
  - `FeedbackDialog.tsx` — per-student feedback PDF: who has no comment yet with a field to type it, a comment naming a classmate stays off the sheet unless ticked, grade off by default, never a label, rank or group; sheets in name order
- `upload/NameSheets.tsx` — in the same step, only for photos and pdfs without a name in the file name (`hasName`): type whose text it is. The name replaces `Text.originalFilename`, so results, exports, covering and sharing follow. `ManageStudentsDialog.tsx` changes it later, but only for such files and typed names: never for a real name in a file name, and never for a text from a colleague. A typed name has no extension (`isTypedName`); that is how a merge still matches an older back-up, and a merge never replaces a name that is already there
- `upload/CoverCheck.tsx` — check all photographed sheets and cover names before comparing starts
- `Krul.tsx` — the red approval mark ("krul"): choice made, result reliable. The logo is `public/favicon.svg` (two sheets, the krul on the chosen one), used by the browser tab and `AppHeader.tsx`
- `compare/TextPair.tsx` — the two sheets side by side, on a phone as swipeable sheets; shared by Compare and Discuss
- `compare/CommentField.tsx` — comment under a sheet; learning goal and earlier comments appear on focus and stay until the next pair (collapsing on blur moves the page under the click)
- `compare/PhotoPages.tsx` — the pages of a handwritten text, with rotate per page
- `compare/PhoneLine.tsx` — on a phone one line (learning goal, tip, practice note) that opens on tap. On a phone the first screen of Compare is exactly one viewport high and the sheets take what is left: keep new notices in a `PhoneLine`, secondary actions under "Meer"
- `compare/TextCard.tsx` — one sheet (plain text, HTML, paper-only; fullscreen dialog)
- `compare/TextProgressCard.tsx` — per-text SE/comparison progress overview
- `compare/MyJudgementsDialog.tsx` — review/revise past judgements dialog
- `dashboard/TryOut.tsx` — three choices on the empty start screen that show what comparing is; saves nothing
- `dashboard/AssignmentCard.tsx` — per-assignment card with stats and action buttons
- `ui/` — shadcn-ui component library (do not edit directly)

### Database Schema (Dexie v10)

```
assignments:   ++id, title, createdAt
                 fields: title, genre, createdAt, updatedAt, comparisonsPerText?, gradesShown?, together?, afspraak?, numComparisons? (old, not used), names? (from a shared file, of a removed student still mentioned, or from the file name of a new version)
texts:         ++id, assignmentId, anonymizedName
                 fields: content, contentHtml?, pages? (JPEG blobs), remarks?, revision?, originalFilename, anonymizedName, createdAt
judgements:    ++id, assignmentId, pairKey, textAId, textBId, raterId, supersedesJudgementId, createdAt
                 fields: winner, comment?, commentA?, commentB?, raterId?, raterName?,
                         sessionId?, source?, supersedesJudgementId?, isFinal?, pairKey?
scores:        ++id, assignmentId, textId, rank
previousFits:  ++id, assignmentId, calculatedAt
assignmentMeta: assignmentId
                 fields: judgementMode?, seRepeatThreshold?, gradeBase?, gradeScale?,
                         gradeMin?, gradeMax?, gradeBand?, gradeRounding?, anchors?, between?, lessonPoint?, lessonPointEdited?
examples:      key (uuid, also in the file)
                 fields: content, contentHtml?, pages?, why, consent?, createdAt
```

**Schema history**: v4 (pairKey backfill) → v5 (grading defaults) → v6 (commentA/B) → v7 (raterName for team mode) → v8 (contentHtml for Word formatting) → v9 (anchors for anchor-based grading) → v10 (table `examples`)

When changing the schema, increment the version number in `db.ts` and add an `.upgrade()` handler for backward compatibility.

## Key Design Decisions

### Lambda values
- **Pair selection** (`use-compare-data.ts`): `lambda = 0.3` — stronger regularization for stable estimates with sparse data
- **Final results** (`use-results-data.ts`) and the stop advice and per-text progress on the compare screen: `lambda = 0.1` — less regularization for more accurate final scores; both screens must give the same advice
- This is intentional. Both values must be considered when changing regularization.

### Effective judgements
`getEffectiveJudgements()` must be called before any BT calculation. It handles:
- `isFinal` moderation overrides (newest final judgement wins)
- Per-rater deduplication (only most recent per rater per pair)
- Both `Results.tsx` and `Compare.tsx` use this filter. Never pass raw judgements to `calculateBradleyTerry`.

### Pairing strategy
Two phases: (1) **bridging** to connect disconnected graph components, (2) **intra-component** scoring that considers Fisher information, SE priority, core/wing composition, exposure balance. The `underCap` gate requires at least one text in the pair to be below the chosen number (AND logic, not OR). `nextPairs` stops when the norm is met, not on SE.

### The teacher chooses the number of comparisons per text
`Assignment.comparisonsPerText` (5 to 20, suggestion 7). Missing or invalid means 20: that was the fixed norm, so older assignments and back-ups keep their behaviour and grades. No index changed, so the schema stays v9. Total = texts x number / 2. Each rater judges a pair once, so raters x (texts - 1) < number means more raters are needed.

`ratersPlanned` divides the work: more raters needed, or shared with a colleague (`Assignment.together`, set by "Deel met collega" and sent along). Until every planned rater's judgements are in, each rater stops at their share (`shareDone` in `getProgress`), because separate devices cannot see each other's work. "Toch alleen verder" lifts it (`together: false`). Assignments without a choice have no share.

A text that lags (added later) goes first: once the comparisons it needs use up all that is left, `helpfulPairs` offers only pairs with lagging or unconnected texts, so the number shown up front is the number it takes.

Below an average of `GRADES_FROM` (10) an assignment with a choice that never showed grades (`gradesShown`) shows groups with doubtful texts (three, or five from an average of `FIVE_FROM` (8) with at least 10 texts): no grades, rank, order or scores on screen or in any export (`ExportData.place` switches all of them). The expectation shown up front is an estimate from research (Kinnear, Jones & Davies 2025; Verhavert et al. 2019) and simulation. Keep it coarse and never promise a reliability. Five groups put just under half of the texts in the right group (41 to 54%, guessing 20%) and 80 to 92% in the right or next one; that hardly improves at 10, so 8 is a judgement, not a jump in the numbers. The class picture always uses three groups.

### Photos live on the text row
`Text.pages` holds JPEG blobs (max 2000 px); no table or index changed, so the schema stays v9 and deleting a text deletes its photos. In JSON files each page is a `data:image/jpeg` URL. Covers are painted into the image before it is stored, so a covered name is in no back-up or shared file. "Deel met collega" leaves out `originalFilename` and sends `assignment.names` (only words already in the texts, to cover on screen); merging treats a missing file name as a match. The UI never promises anonymity.

### A comment without a judgement lives on the text row
`Text.remarks` holds what teachers type in "Leerlingfeedback": id, rater, words and time. No table or index changed, so the schema stays v10. It is never a judgement: nothing that counts or ranks reads it, and the compare screen never shows it, so it cannot steer a choice. Results, class picture, student sheets and exports add it to the comments (`feedbackData`). Every file takes it along, also "Deel met collega", where known names in it are covered because "Goed gedaan, Noor" would tell whose text it is. Merging goes by id, so two teachers with the same name never overwrite each other; a cleared comment stays as an empty row so that an old back-up does not bring it back. A link holds no comments.

### A colleague's comments stay hidden until your own round is done
`ownRoundDone()` (`remarks.ts`), applied in `use-results-data.ts` (`mayRead`), so it covers results, class picture, student sheets and exports; `StudentDetailsDialog` reads the database itself and gets `mayRead` as a prop, and `Discuss.tsx` applies the rule itself. Back-ups and shared files always hold everything. Done means no pairs left to judge. Who made the assignment is also done after their own share. There is no round in the practice assignment, nor in an own assignment that was never shared (`together` missing), has no choice per text, or where this browser does not know the rater (restored back-up): own work must never disappear. "Discuss" hides them in the same way. Each screen says that comments are hidden (`OTHERS_HIDDEN`).

### Sending choices back as a link
The link holds raters (id and name), times and choices, plus a 32-bit hash per text (upload time and typed text; for paper and photos the name on screen with `Assignment.linkKey`, a secret made by "Deel met collega" that is in the shared file and back-ups but never in the link, so a class list does not reveal who is who; hashes are sorted for the same reason). No texts, titles, student names, comments or final judgements. Texts are matched by hash, so texts added or removed later do no harm. The receiver turns the link into the same data as a returned file and merges it with `importDataset(file, into)`: one merge path, and times are exact to the millisecond, so link and file never count twice. A file opened after the link still adds the comments. If a link cannot hold it (too long, final judgements, identical texts, photos or paper shared before `linkKey` existed), only the file is offered. When the format changes, raise the leading version number.

### Grading is norm-referenced
`grade = base + scale * z_score` means grades are relative within the cohort. The average student always gets the base grade (default 7). This is inherent to comparative judgment — document it clearly in any UI that shows grades.

The teacher sets a lowest and highest grade on the results screen (`AssignmentMeta.gradeBand`, no index changed): the weakest text gets the lowest, the strongest the highest, the rest linear in theta. `bandGrading()` turns that into `base`, `scale`, `min` and `max`. Without `gradeBand` the old base and scale apply, so older assignments keep their grades; there is no screen for base and scale any more. With fixed grades and a band, `gradeCurve()` draws a bent line from the lowest grade through every fixed grade to the highest: each fixed grade is exact and a better text never gets a lower grade (fixed grades against the ranking meet halfway). One straight line cut off at the ends was tried first and gave up to half a class the same grade. A fixed grade outside the band is allowed and moves that end along, because around the pass mark the teacher may decide that a text fails after all. Texts that differ but end up with the same lowest or highest grade are counted in the dialog before saving (`sameGradeNote`). Without a band the straight line through the fixed grades stays as it was. Use `gradeCurve()` and `gradeError()` for a place or smear, never your own slope. The band is stored as typed and rounded when used, so changing the rounding and back loses nothing.

### A rewritten version is not a text
`Text.revision` holds the new version and the choices between old and new (`old`, `new` or `equal` per rater). It is not a row in `texts` and its choices are not in `judgements`, so it cannot change ranks or grades; no table or index changed, so the schema stays v10. Deleting a student deletes it too, and a file needs no ids to match. `blindPair` gives neutral names, a fixed random side and no Word formatting when only one version has it; nothing on screen or in a toast may say which is new, or whose text it is (so no line about covered names on one sheet), before the rater's last choice. Show a direction only: no grade, count or percentage of progress. "Deel met collega" leaves the choices out; a link cannot carry them, so then only the file is offered. When two files differ, the version added last stays; the same typed text added by two teachers is one version with the choices of both. Removing a version leaves `Text.revisionRemoved`, so an older file does not bring it back. File names of new versions are not stored, but names in them go to `assignment.names` to be covered. Copying an assignment leaves new versions out, like judgements.

### The pass mark is set on content, by the teacher
`GradeLimit.tsx` shows the nearest text on each side of 5.5 (or another limit; not stored), then only texts whose smear reaches the limit. It shows the calibrated, rounded grade but measures the distance before rounding, and never changes a grade itself: the teacher fixes one with the normal anchor dialog, which shows the new lowest and highest grade first (`previewAnchor`), because two fixed texts close together stretch all grades. A pair stays on screen when a fixed grade shifts the others. Only offered when grades are shown and the average is at least `GRADES_FROM`, also for older assignments. Never call a text "voldoende" or "onvoldoende": around the limit that is exactly what is uncertain.

### Two classes: only the distance is estimated, and no grade changes
`class-link.ts`, evidence in `docs/onderzoek/klassen-vergelijken.md`. `fitShift` fits the judgements of both classes and the choices between them, with one unknown for the distance, so the uncertainty of each text counts. The distance is then applied to each class's own result; a class never gets a new ranking or grade. Choices are spread over all texts, because a fixed set of five or eight anchors was clearly less accurate in the simulation (twelve came close). Pairs match on place in the own class and must not follow the running distance: that made the error larger than the reported margin. `STRETCH` corrects for the app's own pairs, which stretch the scale within a class. Nothing is said before `FIRST_CHOICES` (20), and the words follow `verdictOf`: probably different, less than a whole point, or cannot tell yet. Change `MARGIN`, `STRETCH`, `nextBetween` or the wording only after running the simulation again. Below `TINY` at the low end of the margin the screen adds that the difference may be very small. A student converted beyond the strongest or weakest text of the other class gets no grade but "minstens" or "hoogstens" with an open smear: a dot at the end of the scale looked most certain where the app knows least. The teacher confirms first that both classes had the same writing task: otherwise a harder task and a stricter grade look the same.

The round is blind (no name, class or grade; paper texts excepted, because you must know which sheet to take). A pair of students the teacher picks is not stored and never counts for the classes. Choices are in `AssignmentMeta.between` of both assignments, so each back-up is complete; they refer to texts by `marksOf`, because ids change on restore, and are read strictly (`readBetween`). "Deel met collega", "Stuur terug" and links leave them out. No index changed, so the schema stays v10.

### A text with too few comparisons has no result
`enoughForGrade()` (`enough-for-grade.ts`). The class is every text from the first judgement, plus what was added before half of them had reached the bar; who starts with three texts and then adds the rest has no late texts. This is measured at the moment of adding, so it does not shift later. A late text needs 3 comparisons with texts that take part themselves (half the chosen number if that is lower). The bar follows from the teacher's choice only, so "nog 2" never becomes more; raising the choice from 5 lifts it from 2 to 3. Four comparisons (at most `leastPerText`) with one text that takes part also lets a text in, if the others it was compared with get in too: late texts are mostly compared with each other. Because `leastPerText` is also the floor of the norm, nobody is left without a result once the round is done; keep those two coupled. Texts of the class need half their median count, at most the same bar: a fixed 3 would take grades away from interim results where everyone has few. Texts below it are left out of the fit in `use-results-data.ts`, together with their judgements, so they do not shift anyone else's grade. They stay in `results` without rank, label, grade or score; check `hasResult()` (`export.ts`) before using those fields. Screen and exports say how many comparisons are still needed.

### Labels follow the shown grade
`gradeLabels()` in `grade-label.ts` compares the shown grade (calibrated if there are fixed grades, after rounding) with the shown average: above is Bovengemiddeld, at or below is Gemiddeld, and 1.28 standard deviations away (the outer 10% of a normal distribution; the deviation counts as at least 0.5) is Topgroep or Ondergemiddeld. So one grade never gets two labels, and nothing below the average is called Bovengemiddeld. Texts with an equal outcome share one rank (1, 2, 2, 4).

Everything meant for a student shows at most the grade and the comments: no label, rank, percentage or group, also not in other words. The owner decided this on 1 January 2027; only the owner can change it. The teacher keeps label and rank in the results and exports. Research behind it: `docs/onderzoek/rang-in-leerlingfeedback.md`.

### The board never shows who or how good
`Board.tsx` gets a lesson point, a question and texts as A, B and C in random order: no name, title, grade, rank, label or group, also not in words like "goed" and "zwak", in the address or in a toast. `AfterBoard` in `App.tsx` wraps every route: once the board has been on (`BoardChoice.open`), any page that may show names starts with an empty screen until the teacher dismisses it, whatever the way there (close, back, forward, history, refresh, or a page the browser kept in memory: see `pageshow`; Playwright switches that memory off by default). Only the pages in `NO_NAMES` (board, jury, manual) are exempt; add one only if it can never show a name or title. Names are covered more strictly than while comparing (`forBoard`: any case, no links). New things for the class go through this screen.

### Judging and lessons are separate tabs
The owner decided this on 1 January 2027. **Beoordelen** (`/`) holds everything from upload to results, including "Leerlingfeedback", the agreement between colleagues and the practice assignment. **In de les** (`/in-de-les`) holds what is only for the class: class picture, board, jury and example folder. The results have one button to it, and the menu and the class picture link back to the results. A new lesson function goes in that menu, not on a judging page. Old addresses keep working.

### Examples are copies
An example has no link to the assignment or student: names are covered before saving, and no file name, grade, rank or group goes along. Student work needs the consent box. An assignment back-up does not contain examples; the folder has its own file (`format: "voorbeeldmap"`, raise `version` when it changes), recognised by "Bestand openen". Examples never count in a ranking.

## Coding Guidelines

### Language
- **UI text**: Dutch (this is a Dutch educational tool)
- **Code comments**: Dutch or English (existing codebase mixes both; either is fine)
- **Variable/function names**: English

### UX principles
- **Keep it simple**. The primary users are teachers, not developers.
- Every new feature must have a clear, jargon-free label in the UI.
- Technical details (theta, SE, Hessian) stay behind opt-in toggles.
- New features should not clutter the main workflow (Upload -> Compare -> Results).
- When in doubt, hide advanced options in a settings dialog or collapsible section.
- The start screen shows only what is needed to begin plus the promise (free, no account, texts stay in the browser); other explanation goes in "Hoe werkt het en hoeveel tijd kost het?" or the manual.

### Visual style ("De krul")
White sheets on a desk, marked with a red pen. Tokens live in `src/index.css`.
- `bg-desk` is the page, `bg-card`/`bg-background` is paper; `font-read` (Literata) is for student texts, the rest is Alegreya Sans. Fonts are served from `public/fonts/`, never from outside.
- Red (`--pen`) only marks a choice or a finished result. Deleting uses `destructive` with an icon and text.
- The left and right choice buttons have the same color, so color cannot steer the judgement. Never show the current ranking while comparing.

### Code style
- Use the existing `@/` path alias (maps to `src/`)
- Use shared utilities from `src/lib/utils.ts` (e.g., `pairKey()` for pair keys)
- Use `shadcn-ui` components from `src/components/ui/` — don't add new UI libraries
- All database queries go through the `db` singleton from `src/lib/db.ts`
- Export types from `db.ts` when adding new interfaces
- Constants belong in `src/lib/constants.ts`

### What to avoid
- Don't break the core workflow (Upload -> Compare -> Results)
- Don't add server dependencies — this is a local-first browser app
- Don't remove the ability to work solo (single-rater must always work)
- Don't make the UI more complex without explicit user approval
- Don't change threshold values without updating README.md and constants.ts comments

---

## Implemented Features

All of the following are live in the current codebase. `ROADMAP.md` is the index of what is not: read it before you build, propose or reject a feature. It links one plan per feature in `docs/plannen/` (code locations, pitfalls, done-when) and lists what is deliberately not built. Evidence behind it: `docs/onderzoek/`.

| Plan | Feature | Key files |
|------|---------|-----------|
| PLAN-1 | Multi-rater collaboration: rater identification, JSON share/merge, per-rater overview, disagreements | `Compare.tsx`, `rater-analysis.ts`, `Results.tsx` |
| PLAN-2 | Judge consistency metrics: agreement %, tie rate, pairwise disagreements | `rater-analysis.ts`, `RaterOverviewCard.tsx`, `DisagreementsCard.tsx` |
| PLAN-3 | Item infit/outfit per text (threshold 0.7–1.3), shown behind technical-details toggle | `bradley-terry.ts`, `ResultsTable.tsx` |
| PLAN-4 | Unit tests | `src/lib/__tests__/` |
| PLAN-6 | Anchor-based grading: schema v9 `anchors`, single-anchor offset, multi-anchor least-squares, bent line with a grade band | `anchor-grading.ts`, `AnchorDialog.tsx`, `AnchorInfoCard.tsx` |
| PLAN-9 | Tie guidance: nudge shown when rater's tie rate exceeds 40% | `Compare.tsx` |
| PLAN-10 | Per-text progress card on Compare page (worst-first) | `compare/TextProgressCard.tsx` |
| PLAN-11 | UX polish: 8 teacher-facing improvements (labels, hints, tooltips) | Various |
| PLAN-12 | Judge infit per rater (requires ≥10 judgements; flags >1.2 / >1.5) | `rater-analysis.ts`, `RaterOverviewCard.tsx` |
| PLAN-13 | Split-half reliability: 20 Monte Carlo splits, Spearman-Brown correction | `split-half.ts`, `ResultsTable.tsx` |
| PLAN-19 | Undo/review judgements: undo line under the question until the next choice, revise-in-place dialog, `supersedesJudgementId` | `MyJudgementsDialog.tsx`, `use-compare-data.ts` |
| PLAN-24 | Left/right order per pair and rater, stable when a judgement is revised; the stored winner does not depend on it | `display-order.ts` |
| PLAN-25 | Discuss disagreements one pair at a time: earlier choices stay hidden until the moderator has chosen; the outcome is an `isFinal` judgement and the originals are kept | `Discuss.tsx`, `rater-analysis.ts` |
| PLAN-26 | Check of new texts before comparing starts: empty, very short, duplicates | `preflight.ts`, `Upload.tsx` |
| PLAN-30 | Pass mark help: two texts around 5.5 side by side, with the uncertainty, to fix a grade on content | `GradeLimit.tsx`, `grade-limit.ts` |
| PLAN-31 | Old and new: compare a rewritten version blind, outside the ranking | `Revisions.tsx`, `revision.ts`, `Upload.tsx` |
| – | Another class: check whether grades hold up across two classes, and compare two students | `Classes.tsx`, `class-link.ts` |
| UI-1 | Grade line: texts as sheets at their grade (replaces the histogram) | `GradeLine.tsx`, `grade-line.ts` |
| UI-2 | Student name search/filter in Results table | `ResultsTable.tsx` |
| UI-3 | Lowest and highest grade, and grade rounding (0.1 / 0.5 / 1), on the results screen | `GradeBandFields.tsx`, `grade-band.ts`, `use-results-data.ts` |
| UI-4 | Assignment duplication (clones texts, excludes judgements/meta) | `use-dashboard-data.ts`, `AssignmentCard.tsx` |
| UI-5 | Assignment search/filter on Dashboard (appears when ≥4 assignments exist) | `Dashboard.tsx` |
| UI-6 | Prominent "Start met vergelijken" / "Ga verder" button based on judgement progress, gone when no pairs are left (`/compare/:id?oordelen` opens "Mijn oordelen"); other actions under "Meer" | `AssignmentCard.tsx` |
| UI-7 | Print stylesheet: `.no-print` utility, table borders, `break-inside: avoid` | `index.css` |
| UI-8 | Fullscreen text reader dialog (Maximize2 icon on each TextCard) | `compare/TextCard.tsx` |
| UI-9 | Keyboard shortcut E (alias for T) for Gelijkwaardig | `Compare.tsx` |
