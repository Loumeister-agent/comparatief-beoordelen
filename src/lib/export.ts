import { gradeMeaning } from './grade-band';
import { ADDED_BY_HAND } from './constants';
import { doubtText, type GroupPlace } from './groups';
import { studentLines } from './known-names';
import { newPdf, PDF_FONT } from './pdf-doc';
import { gradeCaution, GRADES_FROM } from './per-text';
import { fileNameOf, formatGrade } from './utils';

/** Is een tekst nog te weinig vergeleken, dan ontbreken rang, label, cijfers en scores (hasResult) en zegt reliability hoeveel er nog nodig zijn */
export interface ExportData {
  textId?: number;          // intern, niet geëxporteerd
  originalFilename?: string;
  anonymizedName: string;
  rank?: number;
  label?: string;
  grade?: number;
  anchoredGrade?: number;  // geijkt cijfer (PLAN-6)
  theta?: number;
  standardError?: number;
  reliability: string;
  judgementCount: number;
  comments?: string;
  infit?: number;
  infitLabel?: string;
  place?: GroupPlace;       // eerste ronde: groep in plaats van rang, cijfer en scores
}

type WithResult = ExportData & Required<Pick<ExportData, 'rank' | 'label' | 'grade' | 'theta' | 'standardError'>>;
export const hasResult = (d: ExportData): d is WithResult => d.rank != null;
const groupName = (d: ExportData) => d.place ? d.place.names[d.place.group] : d.reliability;

const csvText = (value: string) => /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

const firstRound = (data: ExportData[]) => data.some(d => d.place);
const firstRoundNote = (data: ExportData[]) => `Eerste ronde: ${data.some(d => d.place?.names.length === 5)
  ? 'vijf groepen (bovenste, tweede, middelste, vierde en onderste), nog geen cijfers. In nagespeelde klassen stond iets minder dan de helft van de teksten in de goede groep; de meeste andere stonden er één naast.'
  : 'drie groepen, nog geen cijfers.'} Bij twijfel ligt de tekst dicht bij een grens. Cijfers geeft de app vanaf gemiddeld ${GRADES_FROM} vergelijkingen per tekst.`;

/**
 * Export results to CSV
 */
export function exportToCSV(data: ExportData[], assignmentTitle: string) {
  const hasAnchored = data.some(d => d.anchoredGrade != null);
  const hasFileNames = data.some(d => fileNameOf(d));
  const headers = [
    'Tekst', ...(hasFileNames ? ['Bestandsnaam'] : []),
    ...(firstRound(data) ? ['Groep', 'Twijfel'] : ['Rang', 'Label', 'Cijfer', ...(hasAnchored ? ['Geijkt cijfer'] : []), 'Theta', 'SE', 'Betrouwbaarheid']),
    'Aantal beoordelingen', 'Opmerkingen'
  ];
  const rows = data.map(d => [
    csvText(d.anonymizedName),
    ...(hasFileNames ? [csvText(fileNameOf(d))] : []),
    ...(firstRound(data) ? [groupName(d), d.place ? csvText(doubtText(d.place)) : ''] : !hasResult(d) ? ['', '', '', ...(hasAnchored ? [''] : []), '', '', d.reliability] : [
      d.rank,
      d.label,
      csvText(formatGrade(d.grade)),
      ...(hasAnchored ? [d.anchoredGrade != null ? csvText(formatGrade(d.anchoredGrade)) : ''] : []),
      d.theta.toFixed(3),
      d.standardError.toFixed(3),
      d.reliability,
    ]),
    d.judgementCount,
    d.comments ? `"${d.comments.replace(/"/g, '""')}"` : ''
  ]);

  const csv = [headers, ...rows]
    .map(row => row.join(','))
    .join('\n');

  downloadFile(csv, `${assignmentTitle}_resultaten.csv`, 'text/csv');
}

/**
 * Export results to Excel
 */
export async function exportToXLSX(data: ExportData[], assignmentTitle: string, perText: number, meaning = gradeMeaning({ base: 7 })) {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Resultaten');

  const hasAnchored = data.some(d => d.anchoredGrade != null);
  const hasFileNames = data.some(d => fileNameOf(d));
  const groups = firstRound(data);
  // Echte getallen, zodat Excel ermee rekent en in het Nederlands een komma toont
  const number = (value: number, digits: number) => Number.isFinite(value) ? Number(value.toFixed(digits)) : String(value);
  const grade = { numFmt: '0.0' };
  const score = { numFmt: '0.000' };
  worksheet.columns = [
    { header: 'Tekst', key: 'tekst', width: 20 },
    ...(hasFileNames ? [{ header: 'Bestandsnaam', key: 'bestandsnaam', width: 30 }] : []),
    ...(groups ? [
      { header: 'Groep', key: 'groep', width: 18 },
      { header: 'Twijfel', key: 'twijfel', width: 30 },
    ] : [
      { header: 'Rang', key: 'rang', width: 10 },
      { header: 'Label', key: 'label', width: 15 },
      { header: 'Cijfer', key: 'cijfer', width: 10, style: grade },
      ...(hasAnchored ? [{ header: 'Geijkt cijfer', key: 'geijktCijfer', width: 12, style: grade }] : []),
      { header: 'Theta', key: 'theta', width: 10, style: score },
      { header: 'SE', key: 'se', width: 10, style: score },
      { header: 'Betrouwbaarheid', key: 'betrouwbaarheid', width: 20 },
    ]),
    { header: 'Aantal beoordelingen', key: 'aantalBeoordelingen', width: 20 },
    { header: 'Opmerkingen', key: 'opmerkingen', width: 30 }
  ];

  data.forEach(d => {
    worksheet.addRow({
      tekst: d.anonymizedName,
      ...(hasFileNames ? { bestandsnaam: fileNameOf(d) } : {}),
      ...(groups ? { groep: groupName(d), twijfel: d.place ? doubtText(d.place) : '' } : !hasResult(d) ? { betrouwbaarheid: d.reliability } : {
        rang: d.rank,
        label: d.label,
        cijfer: number(d.grade, 1),
        ...(hasAnchored ? { geijktCijfer: d.anchoredGrade != null ? number(d.anchoredGrade, 1) : '' } : {}),
        theta: number(d.theta, 3),
        se: number(d.standardError, 3),
        betrouwbaarheid: d.reliability,
      }),
      aantalBeoordelingen: d.judgementCount,
      opmerkingen: d.comments || ''
    });
  });

  if (!groups) for (const key of ['theta', 'se']) worksheet.getRow(1).getCell(key).note = 'Uitleg staat op het tabblad Uitleg.';

  // Tweede blad: de kolomkoppen zelf blijven gelijk, want het importeren leest die
  const caution = gradeCaution(data.map(d => d.judgementCount));
  const explanation = workbook.addWorksheet('Uitleg');
  explanation.columns = [{ width: 24 }, { width: 100 }];
  explanation.addRows(groups ? [['Groep', firstRoundNote(data)]] : [
    ['Cijfer', 'Vergelijkt de teksten met elkaar: ' + meaning + '.' + (caution ? ` ${caution}` : '')],
    ...(hasAnchored ? [['Geijkt cijfer', 'Cijfer omgerekend met de cijfers die je hebt vastgezet.']] : []),
    ['Theta', 'Score waaruit het cijfer is berekend. Hoger is beter; het gemiddelde is 0.'],
    ['SE', 'Onzekerheid van die score. Lager is zekerder.'],
    ['Betrouwbaarheid', `Of het doel voor deze opdracht is gehaald: elke tekst gemiddeld ${perText} keer vergelijken. Dat is geen garantie.`],
  ]);

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${assignmentTitle}_resultaten.xlsx`;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Export results to PDF
 */
export async function exportToPDF(data: ExportData[], assignmentTitle: string) {
  const { default: autoTable } = await import('jspdf-autotable');
  const doc = await newPdf();

  // Title
  doc.setFontSize(18);
  doc.text(assignmentTitle, 14, 20);
  
  doc.setFontSize(12);
  doc.text('Vergelijkende beoordeling - Resultaten', 14, 28);

  const groups = firstRound(data);
  const note = groups ? firstRoundNote(data) : gradeCaution(data.map(d => d.judgementCount));
  doc.setFontSize(10);
  const noteLines: string[] = note ? doc.splitTextToSize(note, 180) : [];
  if (note) doc.text(noteLines, 14, 35);

  // Table
  const hasAnchored = data.some(d => d.anchoredGrade != null);
  const pdfHeaders = groups
    ? ['Tekst', 'Groep', 'Twijfel', 'Opmerkingen']
    : ['Tekst', 'Rang', 'Label', 'Cijfer', ...(hasAnchored ? ['Geijkt cijfer'] : []), 'Betrouwbaarheid', 'Opmerkingen'];

  autoTable(doc, {
    startY: 35 + noteLines.length * 5,
    head: [pdfHeaders],
    body: data.map(d => {
      const name = [d.anonymizedName, fileNameOf(d)].filter(Boolean).join('\n');
      if (groups) return [name, groupName(d), d.place ? doubtText(d.place) : '', d.comments || ''];
      if (!hasResult(d)) return [name, '–', '–', '–', ...(hasAnchored ? ['–'] : []), d.reliability, d.comments || ''];
      const row = [
        name,
        d.rank.toString(),
        d.label,
        formatGrade(d.grade),
      ];
      if (hasAnchored) row.push(d.anchoredGrade != null ? formatGrade(d.anchoredGrade) : '–');
      row.push(d.reliability, d.comments || '');
      return row;
    }),
    theme: 'striped',
    headStyles: { fillColor: [37, 99, 235] },
    styles: { fontSize: 8, font: PDF_FONT },
    columnStyles: { [pdfHeaders.length - 1]: { cellWidth: 50 } }
  });

  doc.save(`${assignmentTitle}_resultaten.pdf`);
}

/**
 * Export results to JSON
 */
/**
 * Per-student feedback data for the feedback PDF
 */
export interface StudentFeedback {
  anonymizedName: string;
  originalFilename?: string;
  /** Ontbreekt bij een tekst die nog te weinig is vergeleken: dan alleen de opmerkingen */
  grade?: number;
  anchoredGrade?: number;
  comments: { text: string; raterName?: string }[];
}

/**
 * Export per-student feedback as a PDF — one section per student.
 * Designed to be handed to students: collected comments as bullet points, then
 * lines for the student's own next step. The grade is optional. Label,
 * rank, group or percentage never appear: the owner decided on 1 January 2027
 * that a student sees only the grade and the comments.
 */
export async function exportFeedbackPDF(
  students: StudentFeedback[],
  assignmentTitle: string,
  hasMultipleRaters: boolean,
  showGrades: boolean,
): Promise<boolean> {
  // Only include students that have at least one comment
  const withFeedback = students.filter(s => s.comments.length > 0);

  if (withFeedback.length === 0) {
    return false; // signal: nothing to export
  }

  const doc = await newPdf();
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const usable = pageWidth - 2 * margin;

  for (let i = 0; i < withFeedback.length; i++) {
    const s = withFeedback[i];
    if (i > 0) doc.addPage();

    let y = 20;
    // Een lange naam of titel loopt door op de volgende regel; y staat daarna op de laatste regel
    const wrapped = (text: string) => {
      const lines: string[] = doc.splitTextToSize(text, usable);
      doc.text(lines, margin, y);
      y += ((lines.length - 1) * doc.getFontSize() * doc.getLineHeightFactor()) / doc.internal.scaleFactor;
    };
    const [name, other] = studentLines(s);
    const extra = other === ADDED_BY_HAND ? '' : other; // zegt een leerling niets
    // Elk vervolgblad draagt de naam, want de bladen gaan los de klas in
    const nextPage = () => {
      doc.addPage();
      doc.setFontSize(10);
      doc.setTextColor(100, 100, 100);
      y = 20;
      wrapped([name, extra].filter(Boolean).join(' - '));
      y += 12;
    };

    // Assignment title
    doc.setFontSize(11);
    doc.setTextColor(120, 120, 120);
    wrapped(assignmentTitle);
    y += 10;

    // Student name
    doc.setFontSize(20);
    doc.setTextColor(0, 0, 0);
    wrapped(`Feedback: ${name}`);
    if (extra) {
      y += 6;
      doc.setFontSize(10);
      doc.setTextColor(100, 100, 100);
      wrapped(extra);
    }
    y += 10;

    // Grade line (optional)
    if (showGrades && s.grade != null) {
      const displayGrade = s.anchoredGrade != null ? s.anchoredGrade : s.grade;
      doc.setFontSize(13);
      doc.setTextColor(60, 60, 60);
      doc.text(`Cijfer: ${formatGrade(displayGrade)}`, margin, y);
      y += 4;
    }

    // Divider
    doc.setDrawColor(200, 200, 200);
    doc.line(margin, y, margin + usable, y);
    y += 8;

    // Feedback section heading
    doc.setFontSize(12);
    doc.setTextColor(0, 0, 0);
    doc.text('Feedback van beoordelaars:', margin, y);
    y += 8;

    // Deduplicate comments (same text from same rater = duplicate)
    const seen = new Set<string>();
    const unique: { text: string; raterName?: string }[] = [];
    for (const c of s.comments) {
      const key = `${c.raterName ?? ''}::${c.text}`;
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(c);
      }
    }

    // Render comments as bullet points
    doc.setFontSize(10);
    for (const c of unique) {
      // Wrap long comments
      const prefix = hasMultipleRaters && c.raterName ? `${c.raterName}: ` : '';
      const fullText = `${prefix}${c.text}`;
      const lines = doc.splitTextToSize(fullText, usable - 8);

      // Check page overflow
      if (y + lines.length * 5 + 4 > doc.internal.pageSize.getHeight() - 15) {
        nextPage();
      }

      // Bullet
      doc.setTextColor(100, 100, 100);
      doc.text('•', margin, y);
      doc.setTextColor(40, 40, 40);
      doc.text(lines, margin + 6, y);
      y += lines.length * 5 + 3;
    }

    // Alleen schrijfruimte: de leerling kiest zelf wat hij met de feedback doet
    const ruled = 3;
    if (y + 14 + ruled * 10 > doc.internal.pageSize.getHeight() - 15) nextPage();
    y += 8;
    doc.setFontSize(12);
    doc.setTextColor(0, 0, 0);
    doc.text('Mijn volgende stap', margin, y);
    y += 6;
    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    doc.text('Kies één opmerking. Wat doe je daarmee in je volgende tekst?', margin, y);
    doc.setDrawColor(150, 150, 150);
    for (let line = 1; line <= ruled; line++) doc.line(margin, y + line * 10, margin + usable, y + line * 10);
  }

  doc.save(`${assignmentTitle}_feedback.pdf`);
  return true;
}

/**
 * Export results to JSON
 */
export function exportToJSON(data: ExportData[], assignmentTitle: string) {
  const json = JSON.stringify(data, null, 2);
  downloadFile(json, `${assignmentTitle}_resultaten.json`, 'application/json');
}

function downloadFile(content: string, filename: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
