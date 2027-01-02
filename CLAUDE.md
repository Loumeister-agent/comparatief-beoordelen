# CLAUDE.md - Comparative Judgment App

## Project Overview

A **Dutch-language** web app for assessing student writing using **comparative judgment** (vergelijkend beoordelen). Teachers compare texts pairwise ("which is better?") instead of assigning absolute grades. The **Bradley-Terry model** converts these comparisons into a reliable ranking with grades and standard errors.

**Primary users are teachers** — non-technical colleagues who need a simple, intuitive tool. Every UI decision must prioritize clarity and ease of use. No jargon in the interface. Technical details (theta, SE, Hessian) stay hidden behind a "Toon achtergrondscores" toggle.

All data is stored **locally in the browser** (IndexedDB via Dexie). There is no login. One optional service, the relay in `doorgeef/`, passes on an encrypted copy when a teacher shares with a link; everything else works without it.

## Tech Stack

- **React 18** + **TypeScript** + **Vite 8** (SWC compiler)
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
npm test             # Vitest, tests in src/lib/__tests__/
```

## Architecture

Routes are in `src/App.tsx`, logic in `src/lib/`, data loading per page in `src/hooks/`, components in `src/components/` (per page in `results/`, `upload/`, `compare/`, `dashboard/`), the database in `src/lib/db.ts`. Read those for the current list. What the code does not tell you:

- `/upload` offers the latest `afspraak` as learning goal, never over a typed one.
- `/jury` needs no assignment and stores no choices; its texts are invented.
- `per-text.ts` and `reliability-status.ts` hold the one norm for "enough comparisons" on all screens. Do not add a second one.
- Every back-up and "Stuur terug" goes through `saveToFile` (`backup.ts`).
- "Stuur terug" sends only the texts that came from a colleague (`received.ts`), so it never leaks another teacher's students.
- Links and every opened file are untrusted input: read them strictly (`choices-link.ts`, `examples.ts`, `text-remarks.ts`, `revision.ts`).
- `keep-grades.ts`: once an assignment shows grades, they never disappear when the average drops.
- The assignment's own text never changes: known names are covered when it is shown, and in shared comments and saved examples (`known-names.ts`). In Word text always cut per line (`cutHtml`), because a name can be half bold.
- Never offer a comment again about a text on screen or with a known name (`remarks.ts`).
- Ask the browser to keep the data (`keep-storage.ts`) at most once a day and only when the teacher saves work, because Firefox shows a question. Never word the state in `KeepNote.tsx` as a guarantee.
- Always open the board with `openBoard` (`board.ts`); `BoardChoice` holds refs only.
- `ReceiveChoicesDialog.tsx` adds nothing until the teacher confirms.
- The feedback PDF has the grade off by default, its sheets in name order, and leaves out a comment that names a classmate unless the teacher ticks it.
- On the results screen and the feedback sheets the student's name leads and "Tekst 4" follows: use `studentLines`, `studentLabel` and `byStudent` (`known-names.ts`). Not on screens that are judged on content (`Compare`, `Discuss`, `GradeLimit`).
- `gradeClass` (`class-results.ts`) is the one calculation of place and grade, for the results screen and the class comparison. Do not add a second one.
- Learning goal and earlier comments in `CommentField.tsx` stay open until the next pair: collapsing on blur moves the page under the click.
- On a phone the first screen of Compare is exactly one viewport high and the sheets take what is left: keep new notices in a `PhoneLine`, secondary actions under "Meer".
- While discussing disagreements, earlier choices stay hidden until the moderator has chosen; the outcome is an `isFinal` judgement and the originals are kept.
- The stored winner does not depend on the left/right order shown (`display-order.ts`).
- `src/components/ui/` is the shadcn-ui library: do not edit it directly.
- `numComparisons` on an assignment is old and not used.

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
`Assignment.comparisonsPerText` (5 to 20, suggestion 7). Missing or invalid means 20: that was the fixed norm, so older assignments and back-ups keep their behaviour and grades. No index changed, so this needed no new schema version. Total = texts x number / 2. Each rater judges a pair once, so raters x (texts - 1) < number means more raters are needed.

`ratersPlanned` divides the work: more raters needed, or shared with a colleague (`Assignment.together`, set by "Deel met collega" and sent along). Until every planned rater's judgements are in, each rater stops at their share (`shareDone` in `getProgress`), because separate devices cannot see each other's work. "Toch alleen verder" lifts it (`together: false`). Assignments without a choice have no share.

A text that lags (added later) goes first: once the comparisons it needs use up all that is left, `helpfulPairs` offers only pairs with lagging or unconnected texts, so the number shown up front is the number it takes.

Below an average of `GRADES_FROM` (10) an assignment with a choice that never showed grades (`gradesShown`) shows groups with doubtful texts (three, or five from an average of `FIVE_FROM` (8) with at least 10 texts): no grades, rank, order or scores on screen or in any export (`ExportData.place` switches all of them). The expectation shown up front is an estimate from research (Kinnear, Jones & Davies 2025; Verhavert et al. 2019) and simulation. Keep it coarse and never promise a reliability. Five groups put just under half of the texts in the right group (41 to 54%, guessing 20%) and 80 to 92% in the right or next one; that hardly improves at 10, so 8 is a judgement, not a jump in the numbers. The class picture always uses three groups.

### Photos live on the text row
`Text.pages` holds JPEG blobs (max 2000 px); no table or index changed, so this needed no new schema version, and deleting a text deletes its photos. In JSON files each page is a `data:image/jpeg` URL. Covers are painted into the image before it is stored, so a covered name is in no back-up or shared file. "Deel met collega" leaves out `originalFilename` and sends `assignment.names` (only words already in the texts, to cover on screen); merging treats a missing file name as a match. The UI never promises anonymity.

A photo is often called IMG_2031 and the name on it is covered, so the teacher types whose text it is (`NameSheets.tsx`, later `ManageStudentsDialog.tsx`). That name replaces `originalFilename`, so results, exports, covering and sharing follow. A typed name has no extension (`isTypedName`); that is how a merge still matches an older back-up. Never replace a typed name (however short: Bo, Jan B.) or a real name from a file name (`hasName`), also not in a merge: the name here stays and the message names those texts (`otherNames`), and the other name from the file goes to `Text.earlierNames`, so it is covered here too, also in a later comment. Only the teacher changes a name: "Leerlingbeheer" has a field for every own text with a file name. The replaced name stays on the text row in `Text.earlierNames` (`withEarlier`; no index, so the schema stays v10). Names to cover and title words are derived from all names a text ever had (`knownNames`, `titleWords`): never store the outcome, because halfway through the renaming it is different. `earlierNames` is in back-ups and copies, never in "Deel met collega" or "Stuur terug". Give a text from a colleague no name field: the guess would travel back with "Stuur terug".

A pdf with the whole class is split by the teacher (`SplitScan.tsx`, `split-scan.ts`): every page becomes its own (empty) `File` in `Upload.tsx`, so joining, covering and naming work as for photos and nothing new is stored. Every pdf with more pages that is not split yet gets the question "Staat hier de hele klas in?": unsplit it becomes one text, with the other names uncovered. Nothing is saved before the start, so `Upload.tsx` asks before leaving (`usePrompt`); that needs the data router in `App.tsx`, and tests open the page with `inRouter`. Overviews with many pages use `PageImage` with `side`: sixty full pages side by side do not fit in a phone's memory.

### A comment without a judgement lives on the text row
`Text.remarks` holds what teachers type in "Leerlingfeedback": id, rater, words and time. No table or index changed, so the schema stays v10. It is never a judgement: nothing that counts or ranks reads it, and the compare screen never shows it, so it cannot steer a choice. Results, class picture, student sheets and exports add it to the comments (`feedbackData`). Every file takes it along, also "Deel met collega", where known names in it are covered because "Goed gedaan, Noor" would tell whose text it is. Merging goes by id, so two teachers with the same name never overwrite each other; a cleared comment stays as an empty row so that an old back-up does not bring it back. A link holds no comments.

### A colleague's comments stay hidden until your own round is done
`ownRoundDone()` (`remarks.ts`), applied in `use-results-data.ts` (`mayRead`), so it covers results, class picture, student sheets and exports; `StudentDetailsDialog` reads the database itself and gets `mayRead` as a prop, and `Discuss.tsx` applies the rule itself. Back-ups and shared files always hold everything. Done means no pairs left to judge. Who made the assignment is also done after their own share. There is no round in the practice assignment, nor in an own assignment that was never shared (`together` missing), has no choice per text, or where this browser does not know the rater (restored back-up): own work must never disappear. "Discuss" hides them in the same way. Each screen says that comments are hidden (`OTHERS_HIDDEN`).

### Sharing with a link goes through an encrypted relay
Design, limits and threat model: `doorgeef/README.md`. `relay.ts` encrypts and talks to the service, `share-link.ts` holds the rules. The key is only in the `#deel=` part of the link: never log it, never put it in a back-up or file (`localStorage` only), and take it out of the address bar at once. Nothing is sent before the teacher taps "Maak link". The link carries exactly what the shared file carries (`datasetToShare`). A colleague's answer comes in by itself but counts only after "Voeg toe", because anyone with the link can send one; it holds choices and comments only and goes through the same merge path as a file. Both the shared content (`readShared`) and the answer (`readAnswer`) are untrusted: allow known fields only. Without `RELAY_URL`, or when the service fails, the file route must keep working. Never move the service to a paid plan or raise `GRENS` above the free tier.

### Sending choices back as a link
This is the route for an assignment that was shared as a file, or whose link no longer works.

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
- Thresholds for pair choice and labels belong in `src/lib/constants.ts`, those that follow from the chosen number of comparisons in `src/lib/per-text.ts`

### What to avoid
- Don't break the core workflow (Upload -> Compare -> Results)
- Don't add server dependencies — this is a local-first browser app. The relay for "Deel met collega" is the only exception (owner, 2 January 2027)
- Don't remove the ability to work solo (single-rater must always work)
- Don't make the UI more complex without explicit user approval
- Don't change threshold values without updating README.md and constants.ts comments

---

## Features

`ROADMAP.md` is the index of what is not built: read it before you build, propose or reject a feature. It links one plan per feature in `docs/plannen/` (code locations, pitfalls, done-when) and lists what is deliberately not built. Evidence behind it: `docs/onderzoek/`.
