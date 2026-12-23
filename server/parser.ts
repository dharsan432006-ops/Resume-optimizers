import JSZip from 'jszip';
import type { LayoutDiagnostics, ParsedResume, StructuredSections } from '../shared/types.ts';

export const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB strict limit

export class UploadValidationError extends Error {
  code:
    | 'FILE_TOO_LARGE'
    | 'EMPTY_FILE'
    | 'INVALID_MAGIC_BYTES'
    | 'UNSUPPORTED_TYPE'
    | 'CORRUPT_ARCHIVE'
    | 'PARSE_FAILED';
  status: number;

  constructor(
    message: string,
    code: UploadValidationError['code'],
    status = 400
  ) {
    super(message);
    this.name = 'UploadValidationError';
    this.code = code;
    this.status = status;
  }
}

const PDF_MAGIC = Buffer.from('%PDF-');
const ZIP_MAGIC_LOCAL = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

export function detectTrueFileType(buffer: Buffer, filename = ''): 'pdf' | 'docx' {
  if (!buffer || buffer.length === 0) {
    throw new UploadValidationError('The uploaded file is empty.', 'EMPTY_FILE', 400);
  }
  if (buffer.length > MAX_FILE_SIZE_BYTES) {
    throw new UploadValidationError(
      'File exceeds the 2 MB maximum upload limit. Export a smaller PDF or DOCX and try again.',
      'FILE_TOO_LARGE',
      413
    );
  }

  const lowerName = filename.toLowerCase();
  const isPdfMagic = buffer.length >= 5 && buffer.subarray(0, 5).equals(PDF_MAGIC);
  const isZipMagic = buffer.length >= 4 && buffer.subarray(0, 4).equals(ZIP_MAGIC_LOCAL);

  if (lowerName.endsWith('.pdf') && !isPdfMagic) {
    throw new UploadValidationError(
      'File signature does not match a valid PDF document (%PDF- header missing). Spoofed extensions are rejected.',
      'INVALID_MAGIC_BYTES',
      400
    );
  }

  if (lowerName.endsWith('.docx') && !isZipMagic) {
    throw new UploadValidationError(
      'File signature does not match a valid DOCX archive (ZIP/OpenXML header missing). Legacy .doc or spoofed files are rejected.',
      'INVALID_MAGIC_BYTES',
      400
    );
  }

  if (isPdfMagic) return 'pdf';
  if (isZipMagic) return 'docx';

  throw new UploadValidationError(
    'Unsupported file format. Upload a real PDF or DOCX file (max 2 MB).',
    'UNSUPPORTED_TYPE',
    415
  );
}

const UNSAFE_BULLET_REGEX = /[▸►❖✦✓✔★☆◆◇▪▫➤➢➣➜➤●○□■▪︎►▸‣⁃\uE000-\uF8FF]/g;

function findUnsafeBullets(text: string): string[] {
  const matches = text.match(UNSAFE_BULLET_REGEX);
  if (!matches) return [];
  return Array.from(new Set(matches)).slice(0, 10);
}

function decodeXmlEntities(xml: string): string {
  return xml
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

function extractXmlTextLines(xml: string): string[] {
  // Replace paragraph breaks and line breaks with newlines before stripping XML tags
  const normalized = xml
    .replace(/<w:tab\b[^>]*\/>/g, ' ')
    .replace(/<w:br\b[^>]*\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<\/w:tr>/g, '\n')
    .replace(/<\/w:tc>/g, ' | ')
    .replace(/<[^>]+>/g, '');

  return decodeXmlEntities(normalized)
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, ' ').replace(/\|\s*$/g, '').trim())
    .filter((line) => line.length > 0);
}

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
const PHONE_REGEX = /(?:\+?\d[\d\s\-().]{7,}\d)/;

export async function parseDocxBuffer(buffer: Buffer): Promise<ParsedResume> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new UploadValidationError(
      'Unable to open DOCX archive. The file appears corrupted or encrypted.',
      'CORRUPT_ARCHIVE',
      400
    );
  }

  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new UploadValidationError(
      'ZIP archive is not a valid Word DOCX file (missing word/document.xml).',
      'INVALID_MAGIC_BYTES',
      400
    );
  }

  const docXml = await docFile.async('string');

  const colsMatch = docXml.match(/<w:cols[^>]*w:num="(\d+)"/);
  const declaredCols = colsMatch ? parseInt(colsMatch[1], 10) : 1;
  const hasTables = /<w:tbl\b/.test(docXml);
  const hasTextBoxesOrDrawings =
    /<w:txbxContent\b/.test(docXml) ||
    /<v:textbox\b/.test(docXml) ||
    /<wp:anchor\b/.test(docXml);

  // Inspect headers and footers for contact-info trap
  const headerFooterFiles = Object.keys(zip.files).filter(
    (name) => /^word\/(header|footer)\d*\.xml$/i.test(name)
  );
  let headerFooterText = '';
  for (const hfName of headerFooterFiles) {
    const f = zip.file(hfName);
    if (f) {
      headerFooterText += '\n' + extractXmlTextLines(await f.async('string')).join('\n');
    }
  }

  const bodyLines = extractXmlTextLines(docXml);
  const bodyText = bodyLines.join('\n');

  const bodyHasEmail = EMAIL_REGEX.test(bodyText);
  const bodyHasPhone = PHONE_REGEX.test(bodyText);
  const hfHasEmail = EMAIL_REGEX.test(headerFooterText);
  const hfHasPhone = PHONE_REGEX.test(headerFooterText);

  const contactInHeaderFooterOnly =
    (!bodyHasEmail && hfHasEmail) || (!bodyHasPhone && hfHasPhone);

  const explicitPageBreaks = (docXml.match(/<w:br[^>]*w:type="page"/g) || []).length;
  const wordCount = bodyText.split(/\s+/).filter(Boolean).length;
  const estimatedPages = Math.max(1, Math.max(explicitPageBreaks + 1, Math.ceil(wordCount / 520)));

  const isMultiColumn = declaredCols >= 2;
  const parsed = buildParsedResume({
    rawText: bodyText,
    lines: bodyLines,
    fileType: 'docx',
    pageCount: estimatedPages,
    isScannedPdf: false,
    selectableTextChars: bodyText.replace(/\s+/g, '').length,
    isMultiColumn,
    columnClusterCount: isMultiColumn ? declaredCols : 1,
    hasTables,
    hasTextBoxesOrDrawings,
    contactInHeaderFooterOnly,
  });

  return parsed;
}

interface PdfTextItemLike {
  str: string;
  transform: number[];
  width?: number;
  height?: number;
}

function detectXColumnClusters(xPositions: number[], pageWidth: number): number {
  if (xPositions.length < 18) return 1;
  // Filter items that look like line starts (left-ish positions across bins)
  const effectiveWidth = Math.max(pageWidth || 612, 400);
  const sorted = [...xPositions].sort((a, b) => a - b);
  const bins: Array<{ center: number; count: number }> = [];
  const mergeGap = effectiveWidth * 0.14;

  for (const x of sorted) {
    const existing = bins.find((b) => Math.abs(b.center - x) <= mergeGap);
    if (existing) {
      existing.center = (existing.center * existing.count + x) / (existing.count + 1);
      existing.count += 1;
    } else {
      bins.push({ center: x, count: 1 });
    }
  }

  // Count significant clusters separated by at least 26% of page width
  const significant = bins
    .filter((b) => b.count >= Math.max(5, Math.floor(xPositions.length * 0.18)))
    .sort((a, b) => a.center - b.center);

  if (significant.length < 2) return 1;

  let distinctClusters = 1;
  let lastCenter = significant[0].center;
  for (let i = 1; i < significant.length; i++) {
    if (significant[i].center - lastCenter >= effectiveWidth * 0.26) {
      distinctClusters += 1;
      lastCenter = significant[i].center;
    }
  }
  return Math.min(distinctClusters, 4);
}

export async function parsePdfBuffer(buffer: Buffer): Promise<ParsedResume> {
  let pdfjsLib: typeof import('pdfjs-dist/legacy/build/pdf.mjs');
  try {
    pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
  } catch (err) {
    throw new UploadValidationError(
      `PDF parser failed to initialize: ${err instanceof Error ? err.message : 'unknown error'}`,
      'PARSE_FAILED',
      500
    );
  }

  let loadingTask: ReturnType<typeof pdfjsLib.getDocument>;
  let doc: Awaited<ReturnType<typeof pdfjsLib.getDocument>['promise']>;
  try {
    loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: true,
      disableFontFace: true,
      verbosity: 0,
    });
    doc = await loadingTask.promise;
  } catch {
    throw new UploadValidationError(
      'Unable to parse PDF file. It may be password-protected or corrupted.',
      'CORRUPT_ARCHIVE',
      400
    );
  }

  const pageCount = doc.numPages;
  const allLines: string[] = [];
  const lineStartXs: number[] = [];
  let maxPageWidth = 612;
  let totalSelectableChars = 0;

  for (let p = 1; p <= pageCount; p++) {
    const page = await doc.getPage(p);
    const viewport = page.getViewport({ scale: 1 });
    if (viewport.width > maxPageWidth) maxPageWidth = viewport.width;

    const textContent = await page.getTextContent();
    const rawItems = (textContent.items as PdfTextItemLike[]).filter(
      (item) => typeof item.str === 'string' && item.str.trim().length > 0 && Array.isArray(item.transform)
    );

    totalSelectableChars += rawItems.reduce((sum, item) => sum + item.str.replace(/\s+/g, '').length, 0);

    // Group items into horizontal lines using y coordinate (transform[5])
    const rows: Array<{ y: number; items: PdfTextItemLike[] }> = [];
    for (const item of rawItems) {
      const y = item.transform[5] ?? 0;
      let row = rows.find((r) => Math.abs(r.y - y) <= 3.5);
      if (!row) {
        row = { y, items: [] };
        rows.push(row);
      }
      row.items.push(item);
    }

    // Sort rows top-to-bottom
    rows.sort((a, b) => b.y - a.y);

    for (const row of rows) {
      row.items.sort((a, b) => (a.transform[4] ?? 0) - (b.transform[4] ?? 0));

      // Split into column segments when there is a large horizontal gap (> 48pt)
      const segments: Array<{ startX: number; text: string }> = [];
      let currentText = '';
      let currentStartX = row.items[0]?.transform[4] ?? 0;
      let prevEndX = currentStartX;

      for (let i = 0; i < row.items.length; i++) {
        const it = row.items[i];
        const x = it.transform[4] ?? 0;
        const w = it.width ?? it.str.length * 4.5;
        if (i > 0 && x - prevEndX > 48 && currentText.trim().length > 0) {
          segments.push({ startX: currentStartX, text: currentText.trim() });
          currentText = it.str;
          currentStartX = x;
        } else {
          const needsSpace = i > 0 && x - prevEndX > 1.8 && !currentText.endsWith(' ') && !it.str.startsWith(' ');
          currentText += (needsSpace ? ' ' : '') + it.str;
        }
        prevEndX = x + w;
      }
      if (currentText.trim().length > 0) {
        segments.push({ startX: currentStartX, text: currentText.trim() });
      }

      if (segments.length >= 2) {
        // Two horizontally distant blocks on the same row strongly indicate column layout
        for (const seg of segments) {
          if (seg.text.length >= 4) {
            lineStartXs.push(seg.startX);
          }
        }
        allLines.push(segments.map((s) => s.text).join('   '));
      } else if (segments.length === 1) {
        lineStartXs.push(segments[0].startX);
        allLines.push(segments[0].text);
      }
    }
  }

  if (typeof loadingTask.destroy === 'function') {
    await loadingTask.destroy().catch(() => {});
  }

  const rawText = allLines.join('\n').trim();
  const isScannedPdf = totalSelectableChars < 80;
  const columnClusterCount = isScannedPdf ? 1 : detectXColumnClusters(lineStartXs, maxPageWidth);
  const isMultiColumn = columnClusterCount >= 2;

  return buildParsedResume({
    rawText,
    lines: allLines,
    fileType: 'pdf',
    pageCount,
    isScannedPdf,
    selectableTextChars: totalSelectableChars,
    isMultiColumn,
    columnClusterCount,
    hasTables: false,
    hasTextBoxesOrDrawings: false,
    contactInHeaderFooterOnly: false,
  });
}

const HEADING_PATTERNS: Array<{ section: keyof StructuredSections; label: string; regex: RegExp }> = [
  {
    section: 'summary',
    label: 'Summary',
    regex: /^(?:professional\s+summary|executive\s+summary|summary|profile|objective|about\s+me|career\s+profile)$/i,
  },
  {
    section: 'experience',
    label: 'Experience',
    regex: /^(?:work\s+experience|professional\s+experience|experience|employment\s+history|career\s+history|relevant\s+experience)$/i,
  },
  {
    section: 'education',
    label: 'Education',
    regex: /^(?:education|academic\s+background|academics|qualifications)$/i,
  },
  {
    section: 'skills',
    label: 'Skills',
    regex: /^(?:skills|technical\s+skills|core\s+competencies|key\s+skills|competencies|tools\s*(?:&|and)\s*technologies|technologies|proficiencies)$/i,
  },
  {
    section: 'certifications',
    label: 'Certifications',
    regex: /^(?:certifications|licenses?\s*(?:&|and)\s*certifications|credentials|certificates|awards?\s*(?:&|and)\s*certifications)$/i,
  },
];

const NON_STANDARD_HEADING_ALIASES =
  /^(?:my\s+story|who\s+i\s+am|where\s+i'?ve\s+worked|my\s+journey|toolbox|superpowers|what\s+i\s+bring|career\s+highlights|selected\s+projects|projects|publications|volunteer|interests|languages)$/i;

const BULLET_PREFIX_REGEX = /^(?:[•\-–—*◦▪▸►❖✦✓✔★☆◆◇▫➤➢➣➜●○]|\d+[.)])\s+/;

export function splitIntoSections(lines: string[]): {
  sections: StructuredSections;
  standardHeadingsFound: string[];
  missingStandardHeadings: string[];
} {
  const sections: StructuredSections = {
    contact: [],
    summary: [],
    experience: [],
    education: [],
    skills: [],
    certifications: [],
    other: [],
  };

  const standardHeadingsFound = new Set<string>();
  let current: keyof StructuredSections = 'contact';
  let sawAnyHeading = false;

  for (const rawLine of lines) {
    const cleaned = rawLine.replace(/^[\s•\-–—*]+|[:\s]+$/g, '').trim();
    if (!cleaned) continue;

    // Check if line looks like a standalone heading (short, <= 45 chars, no ending sentence period)
    if (cleaned.length <= 45 && !/[.!?]$/.test(cleaned)) {
      const matched = HEADING_PATTERNS.find((h) => h.regex.test(cleaned));
      if (matched) {
        current = matched.section;
        sawAnyHeading = true;
        standardHeadingsFound.add(matched.label);
        continue;
      }
      if (NON_STANDARD_HEADING_ALIASES.test(cleaned)) {
        sawAnyHeading = true;
        if (/story|who i am/i.test(cleaned)) current = 'summary';
        else if (/worked|journey|highlights/i.test(cleaned)) current = 'experience';
        else if (/toolbox|superpowers|bring/i.test(cleaned)) current = 'skills';
        else current = 'other';
        continue;
      }
    }

    // If still in contact and we've passed 6 lines without heading, route remaining to summary/other
    if (!sawAnyHeading && sections.contact.length >= 6) {
      current = 'other';
    }
    sections[current].push(rawLine.trim());
  }

  const requiredStandard = ['Experience', 'Education', 'Skills'];
  const missingStandardHeadings = requiredStandard.filter((h) => !standardHeadingsFound.has(h));

  return {
    sections,
    standardHeadingsFound: Array.from(standardHeadingsFound),
    missingStandardHeadings,
  };
}

function isLikelyRoleHeader(line: string): boolean {
  if (BULLET_PREFIX_REGEX.test(line)) return false;
  if (line.length > 110) return false;
  return (
    /(?:19|20)\d{2}/.test(line) ||
    /\b(?:present|current)\b/i.test(line) ||
    /\b(?:engineer|manager|director|lead|analyst|designer|developer|specialist|consultant|architect|coordinator|officer|vp|president|intern|scientist|researcher|associate|head of|administrator)\b/i.test(line)
  );
}

export function extractBulletLines(sections: StructuredSections): ParsedResume['bulletLines'] {
  const results: ParsedResume['bulletLines'] = [];
  let currentRole = '';

  sections.experience.forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    if (isLikelyRoleHeader(trimmed)) {
      currentRole = trimmed;
      return;
    }
    if (BULLET_PREFIX_REGEX.test(trimmed) || trimmed.split(/\s+/).length >= 6) {
      results.push({
        section: 'experience',
        text: trimmed.replace(BULLET_PREFIX_REGEX, '').trim(),
        lineIndex: idx,
        roleContext: currentRole || undefined,
      });
    }
  });

  sections.other.forEach((line, idx) => {
    const trimmed = line.trim();
    if (BULLET_PREFIX_REGEX.test(trimmed)) {
      results.push({
        section: 'other',
        text: trimmed.replace(BULLET_PREFIX_REGEX, '').trim(),
        lineIndex: idx,
      });
    }
  });

  return results;
}

export function buildParsedResume(params: {
  rawText: string;
  lines: string[];
  fileType: 'pdf' | 'docx' | 'text';
  pageCount: number;
  isScannedPdf: boolean;
  selectableTextChars: number;
  isMultiColumn: boolean;
  columnClusterCount: number;
  hasTables: boolean;
  hasTextBoxesOrDrawings: boolean;
  contactInHeaderFooterOnly: boolean;
}): ParsedResume {
  const { sections, standardHeadingsFound, missingStandardHeadings } = splitIntoSections(params.lines);
  const bulletLines = extractBulletLines(sections);
  const wordCount = params.rawText.split(/\s+/).filter(Boolean).length;
  const unsafeBulletGlyphs = findUnsafeBullets(params.rawText);

  const layout: LayoutDiagnostics = {
    fileType: params.fileType,
    pageCount: params.pageCount,
    isScannedPdf: params.isScannedPdf,
    selectableTextChars: params.selectableTextChars,
    isMultiColumn: params.isMultiColumn,
    columnClusterCount: params.columnClusterCount,
    hasTables: params.hasTables,
    hasTextBoxesOrDrawings: params.hasTextBoxesOrDrawings,
    contactInHeaderFooterOnly: params.contactInHeaderFooterOnly,
    unsafeBulletGlyphs,
    standardHeadingsFound,
    missingStandardHeadings,
  };

  return {
    rawText: params.rawText,
    lines: params.lines,
    sections,
    layout,
    wordCount,
    bulletLines,
  };
}

export function parsePlainTextResume(text: string, previousLayout?: Partial<LayoutDiagnostics>): ParsedResume {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  const inferredPages = Math.max(1, Math.ceil(wordCount / 520));

  return buildParsedResume({
    rawText: lines.join('\n'),
    lines,
    fileType: previousLayout?.fileType ?? 'text',
    pageCount: previousLayout?.pageCount ?? inferredPages,
    isScannedPdf: false,
    selectableTextChars: text.replace(/\s+/g, '').length,
    isMultiColumn: previousLayout?.isMultiColumn ?? false,
    columnClusterCount: previousLayout?.columnClusterCount ?? 1,
    hasTables: previousLayout?.hasTables ?? false,
    hasTextBoxesOrDrawings: previousLayout?.hasTextBoxesOrDrawings ?? false,
    contactInHeaderFooterOnly: previousLayout?.contactInHeaderFooterOnly ?? false,
  });
}

export async function parseUploadedResume(buffer: Buffer, filename: string): Promise<ParsedResume> {
  const fileType = detectTrueFileType(buffer, filename);
  if (fileType === 'pdf') {
    return parsePdfBuffer(buffer);
  }
  return parseDocxBuffer(buffer);
}
