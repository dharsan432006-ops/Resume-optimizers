export type CareerLevel = 'entry' | 'mid' | 'senior' | 'executive';

export type CountryMarket = 'GLOBAL' | 'US' | 'UK' | 'IN' | 'EU' | 'CA' | 'AU';

export type RuleCategory = 'Impact' | 'Level' | 'Keywords' | 'ATS' | 'Writing';

export type Priority = 'high' | 'medium' | 'low';

export type RewriteStatus = 'pending' | 'accepted' | 'edited' | 'rejected';

export interface StructuredSections {
  contact: string[];
  summary: string[];
  experience: string[];
  education: string[];
  skills: string[];
  certifications: string[];
  other: string[];
}

export interface LayoutDiagnostics {
  fileType: 'pdf' | 'docx' | 'text';
  pageCount: number;
  isScannedPdf: boolean;
  selectableTextChars: number;
  isMultiColumn: boolean;
  columnClusterCount: number;
  hasTables: boolean;
  hasTextBoxesOrDrawings: boolean;
  contactInHeaderFooterOnly: boolean;
  unsafeBulletGlyphs: string[];
  standardHeadingsFound: string[];
  missingStandardHeadings: string[];
}

export interface ParsedResume {
  rawText: string;
  lines: string[];
  sections: StructuredSections;
  layout: LayoutDiagnostics;
  wordCount: number;
  bulletLines: Array<{
    section: keyof StructuredSections;
    text: string;
    lineIndex: number;
    roleContext?: string;
  }>;
}

export interface RuleIssue {
  lineText: string;
  section: string;
  whyItMatters: string;
  howToFix: string;
  priority: Priority;
  rewriteEligible: boolean;
}

export interface RuleResult {
  id: string;
  category: RuleCategory;
  name: string;
  description: string;
  maxPoints: number;
  earnedPoints: number;
  passed: boolean;
  priority: Priority;
  summary: string;
  issues: RuleIssue[];
}

export interface CategoryScore {
  category: RuleCategory;
  label: string;
  maxPoints: number;
  earnedPoints: number;
  percentage: number;
  passedRules: number;
  totalRules: number;
}

export interface KeywordMatchItem {
  term: string;
  source: 'jd' | 'taxonomy';
  importance: Priority;
  status: 'experience_backed' | 'skills_only' | 'missing';
}

export interface JdMatchAnalysis {
  mode: 'job_description' | 'role_taxonomy';
  sourceLabel: string;
  matchPercentage: number;
  experienceBacked: string[];
  skillsOnly: string[];
  missingHighPriority: string[];
  missingOther: string[];
  items: KeywordMatchItem[];
}

export interface AnalysisReport {
  id: string;
  resumeId: string;
  versionNumber: number;
  totalScore: number;
  categoryScores: CategoryScore[];
  ruleResults: RuleResult[];
  whatWorks: Array<{
    ruleId: string;
    title: string;
    detail: string;
    category: RuleCategory;
  }>;
  fixFirst: Array<{
    ruleId: string;
    ruleName: string;
    category: RuleCategory;
    priority: Priority;
    pointsLost: number;
    lineText: string;
    section: string;
    whyItMatters: string;
    howToFix: string;
    rewriteEligible: boolean;
  }>;
  jdMatch: JdMatchAnalysis;
  scoringVersion: string;
  createdAt: string;
}

export interface RewriteSuggestion {
  id: string;
  resumeId: string;
  ruleId: string;
  originalText: string;
  userFacts: string;
  suggestedText: string | null;
  missingFacts: string[];
  rationale: string;
  guardrailPass: boolean;
  guardrailNotes: string[];
  providerName: string;
  status: RewriteStatus;
  finalText: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ResumeRecord {
  id: string;
  userId: string | null;
  guestSessionId: string | null;
  title: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  parsed: ParsedResume;
  workingText: string;
  targetRole: string;
  careerLevel: CareerLevel;
  countryMarket: CountryMarket;
  jobDescription: string;
  isSample: boolean;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  latestReport?: AnalysisReport;
  rewrites?: RewriteSuggestion[];
}

export interface ResumeSummary {
  id: string;
  title: string;
  originalFilename: string;
  targetRole: string;
  careerLevel: CareerLevel;
  countryMarket: CountryMarket;
  totalScore: number;
  versionNumber: number;
  isSample: boolean;
  expiresAt: string | null;
  updatedAt: string;
  createdAt: string;
}

export interface UserPublic {
  id: string;
  email: string;
  name: string;
  authProvider: 'credentials' | 'google';
  createdAt: string;
}

export interface RewriteRequestBody {
  resumeId: string;
  ruleId: string;
  originalText: string;
  userFacts?: string;
  targetRole?: string;
  careerLevel?: CareerLevel;
}

export const CATEGORY_MAX_POINTS: Record<RuleCategory, number> = {
  Impact: 28,
  Level: 16,
  Keywords: 20,
  ATS: 18,
  Writing: 18,
};
