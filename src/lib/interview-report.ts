import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { formatInterviewTime, RESULT_LABEL, type InterviewResultCode } from "./interviews";

export type ReportInterview = {
  round: number;
  interviewerName: string;
  scheduledAt: Date;
  submittedAt: Date | null;
  codingQuestion: string | null;
  codingComments: string | null;
  communicationComments: string | null;
  attitude: string | null;
  generalComments: string | null;
  result: InterviewResultCode | null;
};

export type ReportCandidate = {
  name: string;
  position: string;
  createdAt: Date;
  createdBy: string | null;
  interviews: ReportInterview[];
};

// EmergeFlow tokens.
const BLUE = rgb(0x0d / 255, 0x51 / 255, 0x9b / 255);
const TEXT = rgb(0.09, 0.11, 0.16);
const MUTED = rgb(0.4, 0.44, 0.5);
const BORDER = rgb(0.88, 0.9, 0.93);
const SUBTLE = rgb(0.965, 0.973, 0.984);
const RESULT_COLOR: Record<InterviewResultCode, ReturnType<typeof rgb>> = {
  select: rgb(0.13, 0.55, 0.27),
  reject: rgb(0.78, 0.16, 0.16),
  backup: BLUE,
};

const PAGE_W = 595.28; // A4
const PAGE_H = 841.89;
const MARGIN = 50;
const CONTENT_W = PAGE_W - MARGIN * 2;

/** The standard PDF fonts only cover Latin-1; swap anything else for a close match or "?". */
function clean(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u20B9/g, "Rs ")
    .replace(/\t/g, "    ")
    .replace(/[^\n\x20-\x7E\xA0-\xFF]/g, "?");
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of clean(text).split(/\r?\n/)) {
    let line = "";
    for (const word of paragraph.split(/ +/)) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= width) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      // A single word longer than the line is broken by character.
      let rest = word;
      while (font.widthOfTextAtSize(rest, size) > width) {
        let cut = rest.length - 1;
        while (cut > 1 && font.widthOfTextAtSize(rest.slice(0, cut), size) > width) cut--;
        lines.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      line = rest;
    }
    lines.push(line);
  }
  return lines;
}

export async function buildInterviewReport(candidate: ReportCandidate, logoPng: Uint8Array | null): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Interview report - ${clean(candidate.name)}`);
  pdf.setAuthor("EmergeFlow HRMS");
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let logo: PDFImage | null = null;
  if (logoPng) {
    try {
      logo = await pdf.embedPng(logoPng);
    } catch {
      logo = null;
    }
  }

  let page: PDFPage = pdf.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - MARGIN;

  const newPage = () => {
    page = pdf.addPage([PAGE_W, PAGE_H]);
    y = PAGE_H - MARGIN;
  };
  const ensure = (height: number) => {
    if (y - height < MARGIN + 20) newPage();
  };
  const text = (s: string, x: number, size: number, font: PDFFont, color = TEXT) =>
    page.drawText(clean(s), { x, y, size, font, color });

  // Header: logo, title, generated date.
  if (logo) {
    const h = 34;
    const w = (logo.width / logo.height) * h;
    page.drawImage(logo, { x: MARGIN, y: y - h, width: w, height: h });
    y -= h + 44;
  }
  text("Interview report", MARGIN, 22, bold, BLUE);
  const generated = `Generated ${formatInterviewTime(new Date())}`;
  page.drawText(generated, { x: PAGE_W - MARGIN - regular.widthOfTextAtSize(generated, 9), y: y + 4, size: 9, font: regular, color: MUTED });
  y -= 14;
  page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_W - MARGIN, y }, thickness: 1.5, color: BLUE });
  y -= 24;

  // Candidate summary.
  const submitted = candidate.interviews.filter((i) => i.submittedAt);
  const summary: [string, string][] = [
    ["Candidate", candidate.name],
    ["Position", candidate.position],
    ["Added", `${candidate.createdAt.toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric", timeZone: "Asia/Kolkata" })}${candidate.createdBy ? ` by ${candidate.createdBy}` : ""}`],
    ["Rounds with feedback", `${submitted.length} of ${candidate.interviews.length}`],
  ];
  for (const [label, value] of summary) {
    text(label, MARGIN, 10, bold, MUTED);
    const lines = wrap(value, regular, 11, CONTENT_W - 140);
    for (const line of lines) {
      page.drawText(line, { x: MARGIN + 140, y, size: 11, font: regular, color: TEXT });
      y -= 15;
    }
    y -= 3;
  }
  y -= 12;

  if (candidate.interviews.length === 0) {
    text("No interviews yet.", MARGIN, 11, regular, MUTED);
  }

  // One section per interview, in round order.
  for (const interview of candidate.interviews) {
    ensure(90);
    // Section bar.
    const barH = 28;
    page.drawRectangle({ x: MARGIN, y: y - barH + 8, width: CONTENT_W, height: barH, color: SUBTLE, borderColor: BORDER, borderWidth: 1 });
    page.drawText(clean(`Round ${interview.round}: ${interview.interviewerName}`), { x: MARGIN + 10, y: y - 10, size: 12, font: bold, color: TEXT });
    const badge = interview.result ? RESULT_LABEL[interview.result] : interview.submittedAt ? "" : "Awaiting feedback";
    if (badge) {
      const color = interview.result ? RESULT_COLOR[interview.result] : MUTED;
      page.drawText(badge, { x: PAGE_W - MARGIN - 10 - bold.widthOfTextAtSize(badge, 11), y: y - 10, size: 11, font: bold, color });
    }
    y -= barH + 6;
    text(`Interview: ${formatInterviewTime(interview.scheduledAt)}`, MARGIN + 10, 9, regular, MUTED);
    y -= 12;
    if (interview.submittedAt) {
      text(`Feedback submitted: ${formatInterviewTime(interview.submittedAt)}`, MARGIN + 10, 9, regular, MUTED);
      y -= 12;
    }
    y -= 8;

    if (!interview.submittedAt) {
      y -= 10;
      continue;
    }

    const fields: [string, string | null][] = [
      ["Coding question asked", interview.codingQuestion],
      ["Coding knowledge", interview.codingComments],
      ["Communication", interview.communicationComments],
      ["Attitude", interview.attitude],
      ["General comments", interview.generalComments],
    ];
    for (const [label, value] of fields) {
      ensure(32);
      text(label, MARGIN + 10, 9.5, bold, MUTED);
      y -= 14;
      for (const line of wrap(value || "None", regular, 10.5, CONTENT_W - 20)) {
        ensure(14);
        page.drawText(line, { x: MARGIN + 10, y, size: 10.5, font: regular, color: value ? TEXT : MUTED });
        y -= 14;
      }
      y -= 6;
    }
    y -= 14;
  }

  // Footer on every page.
  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    const footer = `${clean(candidate.name)}  |  Confidential: HR and admins only  |  Page ${i + 1} of ${pages.length}`;
    p.drawLine({ start: { x: MARGIN, y: 38 }, end: { x: PAGE_W - MARGIN, y: 38 }, thickness: 0.5, color: BORDER });
    p.drawText(footer, { x: MARGIN, y: 26, size: 8, font: regular, color: MUTED });
  });

  return pdf.save();
}
