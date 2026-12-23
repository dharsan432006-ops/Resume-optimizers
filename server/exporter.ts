import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from 'docx';
import PDFDocument from 'pdfkit';
import type { ParsedResume } from '../shared/types.ts';

const BULLET_PREFIX_RX = /^(?:[•\-–—*◦▪▸►❖✦✓✔★☆◆◇▫➤➢➣➜●○]|\d+[.)])\s+/;

interface ExportSection {
  title: string;
  lines: string[];
}

function buildOrderedSections(parsed: ParsedResume): ExportSection[] {
  const list: ExportSection[] = [];
  if (parsed.sections.summary.length > 0) list.push({ title: 'SUMMARY', lines: parsed.sections.summary });
  if (parsed.sections.experience.length > 0) list.push({ title: 'EXPERIENCE', lines: parsed.sections.experience });
  if (parsed.sections.education.length > 0) list.push({ title: 'EDUCATION', lines: parsed.sections.education });
  if (parsed.sections.skills.length > 0) list.push({ title: 'SKILLS', lines: parsed.sections.skills });
  if (parsed.sections.certifications.length > 0) list.push({ title: 'CERTIFICATIONS', lines: parsed.sections.certifications });
  if (parsed.sections.other.length > 0) list.push({ title: 'ADDITIONAL', lines: parsed.sections.other });
  return list;
}

export async function exportResumeToDocx(parsed: ParsedResume): Promise<Buffer> {
  const contactLines = parsed.sections.contact;
  const candidateName = contactLines[0] || 'Candidate Resume';
  const contactMeta = contactLines.slice(1).join(' | ');
  const children: Paragraph[] = [];

  children.push(
    new Paragraph({
      alignment: AlignmentType.LEFT,
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: candidateName,
          bold: true,
          size: 32,
          font: 'Calibri',
          color: '111827',
        }),
      ],
    })
  );

  if (contactMeta) {
    children.push(
      new Paragraph({
        spacing: { after: 180 },
        children: [
          new TextRun({
            text: contactMeta,
            size: 20,
            font: 'Calibri',
            color: '374151',
          }),
        ],
      })
    );
  }

  for (const section of buildOrderedSections(parsed)) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 180, after: 80 },
        border: {
          bottom: { color: 'CBD5E1', space: 4, style: BorderStyle.SINGLE, size: 6 },
        },
        children: [
          new TextRun({
            text: section.title,
            bold: true,
            size: 22,
            font: 'Calibri',
            color: '1E3A5F',
          }),
        ],
      })
    );

    for (const rawLine of section.lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;
      const isBullet = BULLET_PREFIX_RX.test(trimmed);
      if (isBullet) {
        children.push(
          new Paragraph({
            bullet: { level: 0 },
            spacing: { after: 55 },
            children: [
              new TextRun({
                text: trimmed.replace(BULLET_PREFIX_RX, '').trim(),
                size: 21,
                font: 'Calibri',
                color: '111827',
              }),
            ],
          })
        );
      } else {
        const isRoleHeader =
          section.title === 'EXPERIENCE' && (/(?:19|20)\d{2}/.test(trimmed) || trimmed.includes('|'));
        children.push(
          new Paragraph({
            spacing: { before: isRoleHeader ? 100 : 0, after: 45 },
            children: [
              new TextRun({
                text: trimmed,
                bold: isRoleHeader,
                size: 21,
                font: 'Calibri',
                color: '111827',
              }),
            ],
          })
        );
      }
    }
  }

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 720, bottom: 720, left: 820, right: 820 },
          },
        },
        children,
      },
    ],
  });

  return Buffer.from(await Packer.toBuffer(doc));
}

export async function exportResumeToPdf(parsed: ParsedResume): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'LETTER',
      margins: { top: 48, bottom: 48, left: 52, right: 52 },
      info: {
        Title: parsed.sections.contact[0] || 'ProofLine Resume',
        Producer: 'ProofLine ATS-Safe Exporter',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const contactLines = parsed.sections.contact;
    const candidateName = contactLines[0] || 'Candidate Resume';
    const contactMeta = contactLines.slice(1).join('  |  ');

    doc.font('Helvetica-Bold').fontSize(18).fillColor('#111827').text(candidateName);
    if (contactMeta) {
      doc.moveDown(0.25);
      doc.font('Helvetica').fontSize(9.5).fillColor('#374151').text(contactMeta);
    }

    for (const section of buildOrderedSections(parsed)) {
      doc.moveDown(0.8);
      doc.font('Helvetica-Bold').fontSize(10.5).fillColor('#1E3A5F').text(section.title);
      const y = doc.y + 1;
      doc
        .strokeColor('#CBD5E1')
        .lineWidth(0.75)
        .moveTo(doc.page.margins.left, y)
        .lineTo(doc.page.width - doc.page.margins.right, y)
        .stroke();
      doc.moveDown(0.45);

      for (const rawLine of section.lines) {
        const trimmed = rawLine.trim();
        if (!trimmed) continue;
        const isBullet = BULLET_PREFIX_RX.test(trimmed);
        if (isBullet) {
          doc
            .font('Helvetica')
            .fontSize(9.8)
            .fillColor('#111827')
            .text(`•  ${trimmed.replace(BULLET_PREFIX_RX, '').trim()}`, {
              indent: 8,
              lineGap: 1.5,
            });
          doc.moveDown(0.2);
        } else {
          const isRoleHeader =
            section.title === 'EXPERIENCE' && (/(?:19|20)\d{2}/.test(trimmed) || trimmed.includes('|'));
          if (isRoleHeader) doc.moveDown(0.25);
          doc
            .font(isRoleHeader ? 'Helvetica-Bold' : 'Helvetica')
            .fontSize(9.8)
            .fillColor('#111827')
            .text(trimmed, { lineGap: 1.5 });
          doc.moveDown(0.15);
        }
      }
    }

    doc.end();
  });
}
