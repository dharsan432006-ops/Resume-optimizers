import type {
  AnalysisReport,
  CareerLevel,
  CategoryScore,
  CountryMarket,
  ParsedResume,
  Priority,
  RuleCategory,
  RuleIssue,
  RuleResult,
} from '../shared/types.ts';
import { CATEGORY_MAX_POINTS } from '../shared/types.ts';
import { matchKeywords } from './jdMatcher.ts';

export const SCORING_VERSION = '1.0.0';

const STRONG_VERBS = new Set([
  'accelerated', 'achieved', 'architected', 'automated', 'built', 'championed',
  'consolidated', 'created', 'cut', 'decreased', 'delivered', 'designed',
  'developed', 'directed', 'drove', 'eliminated', 'engineered', 'established',
  'exceeded', 'expanded', 'expedited', 'generated', 'grew', 'implemented',
  'improved', 'increased', 'initiated', 'launched', 'led', 'lowered',
  'mentored', 'migrated', 'modernized', 'negotiated', 'optimized', 'orchestrated',
  'overhauled', 'owned', 'pioneered', 'produced', 'raised', 'rebuilt',
  'reduced', 'reengineered', 'refactored', 'replaced', 'resolved', 'restructured',
  'revamped', 'saved', 'scaled', 'shipped', 'simplified', 'spearheaded',
  'standardized', 'streamlined', 'strengthened', 'transformed', 'trimmed', 'unified',
]);

const WEAK_OPENERS = /^(responsible\s+for|worked\s+on|helped|assisted|participated|tasked\s+with|handled|duties\s+included|involved\s+in|was\s+responsible|contributed\s+to|supported)\b/i;

const OWNERSHIP_VERBS = /\b(owned|architected|spearheaded|pioneered|directed|led|established|drove|launched|founded|defined|authored|overhauled|championed|negotiated)\b/i;

const LEADERSHIP_PATTERNS = /\b(mentored|coached|managed|led\s+(?:a\s+)?(?:team|squad|group|pod|\d+)|supervised|hired|onboarded|direct\s+reports?|team\s+of\s+\d+|engineers?\s+through|design\s+reviews?|org\s+of\s+\d+)\b/i;

const SCALE_PATTERNS = /(\$[\d,]+(?:\.\d+)?\s*[kmb]?|\b\d+(?:\.\d+)?\s*(?:million|billion|k|m|b)\b|\b\d{1,3}(?:,\d{3})+\s*(?:users|customers|clinics|shipments|requests|accounts|orders|transactions|monthly|daily|annual|stores|clients|seats|employees)\b|\b\d+\s*(?:clinics|markets|countries|regions|teams|customers|enterprise\s+accounts|clients)\b|\bbudget\b|\barr\b|\bmrr\b|\bp&l\b|\brevenue\b)/i;

const COLLAB_PATTERNS = /\b(cross[- ]functional|stakeholders?|product\s+managers?|executives?|designers?|security|legal|finance|sales|engineering\s+leads?|qa|partnered\s+with|collaborated\s+with|aligned\s+with)\b/i;

const VAGUE_QUANTIFIERS = /\b(various|several|many|multiple|numerous|a\s+lot\s+of|some|countless|significant\s+number|lots\s+of|etc\.)\b/i;

const FIRST_PERSON_PRONOUNS = /\b(i|my|me|mine|myself|we|our|ours)\b/i;

const PASSIVE_VOICE_PATTERN = /\b(?:was|were|is|are|been|being)\s+(?:responsible\s+for|[a-z]+ed\s+by|assigned\s+to|asked\s+to|given\s+the\s+task|used\s+to\s+build)\b/i;

const CLICHE_BUZZWORDS = [
  'results-driven',
  'team player',
  'go-getter',
  'synergy',
  'rockstar',
  'ninja',
  'guru',
  'hardworking',
  'self-starter',
  'think outside the box',
  'detail-oriented',
  'passionate',
  'proven track record',
  'dynamic',
  'fast-paced',
  'cutting-edge',
  'best-of-breed',
  'wheelhouse',
  'move the needle',
  'value-add',
];

const COMMON_TYPOS: Array<[RegExp, string]> = [
  [/\bmanagment\b/i, 'managment → management'],
  [/\brecieved\b/i, 'recieved → received'],
  [/\bexperiance\b/i, 'experiance → experience'],
  [/\bsucessful\b/i, 'sucessful → successful'],
  [/\bdevelopement\b/i, 'developement → development'],
  [/\benviroment\b/i, 'enviroment → environment'],
  [/\bperfomance\b/i, 'perfomance → performance'],
  [/\bcolloborat/i, 'colloborat* → collaborat*'],
  [/\bseperate\b/i, 'seperate → separate'],
  [/\bacheive/i, 'acheive* → achieve*'],
  [/\boccured\b/i, 'occured → occurred'],
  [/\bteh\b/i, 'teh → the'],
  [/\bresponsibile\b/i, 'responsibile → responsible'],
];

const METRIC_EXTRACTORS = {
  percent: /\d+(?:\.\d+)?\s*%/i,
  currency: /(?:[$€£₹¥]\s*\d[\d,]*(?:\.\d+)?\s*[kmb]?|\b\d[\d,]*(?:\.\d+)?\s*(?:usd|eur|gbp|inr|cad|aud)\b)/i,
  time: /\b\d+(?:\.\d+)?\s*(?:ms|milliseconds?|seconds?|sec|minutes?|min|hours?|hrs?|days?|weeks?|months?|years?|x\s+faster)\b/i,
  scale: /\b\d{1,3}(?:,\d{3})+\b|\b\d+(?:\.\d+)?\s*(?:k|m|b|million|billion)\b|\b\d+\+?\s*(?:users|customers|clients|clinics|teams|engineers|accounts|stores|projects|migrations|releases|apis|services|endpoints|shipments|transactions|requests|hires|deployments|countries|markets)\b|\b\d+(?:\.\d+)?x\b/i,
};

function hasMetric(text: string): boolean {
  return (
    METRIC_EXTRACTORS.percent.test(text) ||
    METRIC_EXTRACTORS.currency.test(text) ||
    METRIC_EXTRACTORS.time.test(text) ||
    METRIC_EXTRACTORS.scale.test(text)
  );
}

function getMetricKinds(text: string): string[] {
  const kinds: string[] = [];
  if (METRIC_EXTRACTORS.percent.test(text)) kinds.push('percentage');
  if (METRIC_EXTRACTORS.currency.test(text)) kinds.push('currency');
  if (METRIC_EXTRACTORS.time.test(text)) kinds.push('time');
  if (METRIC_EXTRACTORS.scale.test(text)) kinds.push('scale');
  return kinds;
}

function firstWord(text: string): string {
  const m = text.trim().match(/^([A-Za-z]+)/);
  return m ? m[1].toLowerCase() : '';
}

function makeRule(params: {
  id: string;
  category: RuleCategory;
  name: string;
  description: string;
  maxPoints: number;
  earnedPoints: number;
  priority: Priority;
  summary: string;
  issues?: RuleIssue[];
}): RuleResult {
  const earned = Math.max(0, Math.min(params.maxPoints, Math.round(params.earnedPoints)));
  return {
    id: params.id,
    category: params.category,
    name: params.name,
    description: params.description,
    maxPoints: params.maxPoints,
    earnedPoints: earned,
    passed: earned === params.maxPoints && (params.issues?.length ?? 0) === 0,
    priority: params.priority,
    summary: params.summary,
    issues: params.issues ?? [],
  };
}

function extractRoleEntries(experienceLines: string[]): Array<{ header: string; isCurrent: boolean; startYear: number | null; endYear: number | null; bullets: string[] }> {
  const entries: Array<{ header: string; isCurrent: boolean; startYear: number | null; endYear: number | null; bullets: string[] }> = [];
  let current: { header: string; isCurrent: boolean; startYear: number | null; endYear: number | null; bullets: string[] } | null = null;
  const BULLET_RX = /^(?:[•\-–—*◦▪▸►❖✦✓✔★☆◆◇▫➤➢➣➜●○]|\d+[.)])\s+/;

  for (const raw of experienceLines) {
    const line = raw.trim();
    if (!line) continue;
    const isBullet = BULLET_RX.test(line);
    const hasDate = /(?:19|20)\d{2}/.test(line) || /\b(present|current)\b/i.test(line);
    const looksHeader = !isBullet && line.length <= 120 && hasDate;

    if (looksHeader) {
      const years = Array.from(line.matchAll(/\b((?:19|20)\d{2})\b/g)).map((m) => parseInt(m[1], 10));
      const isCurrent = /\b(present|current)\b/i.test(line);
      current = {
        header: line,
        isCurrent,
        startYear: years[0] ?? null,
        endYear: isCurrent ? 2099 : years[1] ?? years[0] ?? null,
        bullets: [],
      };
      entries.push(current);
    } else if (current) {
      current.bullets.push(line.replace(BULLET_RX, '').trim());
    }
  }
  return entries;
}

function detectDateFormats(lines: string[]): Set<string> {
  const text = lines.join('\n');
  const formats = new Set<string>();
  if (/\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}\b/i.test(text)) {
    formats.add('Month YYYY');
  }
  if (/\b(?:0?[1-9]|1[0-2])\/\d{4}\b/.test(text)) {
    formats.add('MM/YYYY');
  }
  if (/\b\d{4}-(?:0[1-9]|1[0-2])\b/.test(text)) {
    formats.add('YYYY-MM');
  }
  if (/(?:^|[\s|–-])((?:19|20)\d{2})\s*[-–]\s*(?:(?:19|20)\d{2}|present|current)\b/im.test(text)) {
    formats.add('YYYY only');
  }
  return formats;
}

export function scoreResume(params: {
  resumeId: string;
  parsed: ParsedResume;
  targetRole: string;
  careerLevel: CareerLevel;
  countryMarket: CountryMarket;
  jobDescription: string;
}): Omit<AnalysisReport, 'id' | 'versionNumber' | 'createdAt'> {
  const { parsed, targetRole, careerLevel, countryMarket, jobDescription } = params;
  const expBullets = parsed.bulletLines.filter((b) => b.section === 'experience');
  const allBullets = parsed.bulletLines.length > 0 ? parsed.bulletLines : expBullets;
  const roleEntries = extractRoleEntries(parsed.sections.experience);
  const jdMatch = matchKeywords(parsed, targetRole, jobDescription);
  const fullText = parsed.rawText;
  const summaryText = parsed.sections.summary.join(' ');
  const expText = parsed.sections.experience.join('\n');
  const contactText = parsed.sections.contact.join('\n');

  const rules: RuleResult[] = [];

  // ==========================================================
  // CATEGORY 1: IMPACT (28 pts, 8 rules)
  // ==========================================================

  // IMP-01: Strong action verbs (4 pts)
  const weakVerbBullets = allBullets.filter((b) => WEAK_OPENERS.test(b.text) || !STRONG_VERBS.has(firstWord(b.text)));
  const strongRatio = allBullets.length === 0 ? 0 : (allBullets.length - weakVerbBullets.length) / allBullets.length;
  const imp01Pts = allBullets.length === 0 ? 0 : strongRatio >= 0.85 ? 4 : strongRatio >= 0.65 ? 3 : strongRatio >= 0.45 ? 2 : strongRatio >= 0.2 ? 1 : 0;
  rules.push(
    makeRule({
      id: 'IMP-01',
      category: 'Impact',
      name: 'Strong action verbs',
      description: 'Open every experience bullet with a concrete, outcome-oriented action verb.',
      maxPoints: 4,
      earnedPoints: imp01Pts,
      priority: 'high',
      summary: `${allBullets.length - weakVerbBullets.length} of ${allBullets.length} bullets open with strong action verbs.`,
      issues: weakVerbBullets
        .filter((b) => WEAK_OPENERS.test(b.text))
        .slice(0, 4)
        .map((b) => ({
          lineText: b.text,
          section: 'Experience',
          whyItMatters: 'Duty phrases like "Responsible for" or "Worked on" hide ownership and slow down recruiter scanning.',
          howToFix: 'Replace the opener with a decisive verb describing what you built, improved, reduced, or led.',
          priority: 'high',
          rewriteEligible: true,
        })),
    })
  );

  // IMP-02: Quantified outcomes (5 pts)
  const unquantifiedBullets = allBullets.filter((b) => !hasMetric(b.text));
  const quantCount = allBullets.length - unquantifiedBullets.length;
  const quantRatio = allBullets.length === 0 ? 0 : quantCount / allBullets.length;
  const imp02Pts = allBullets.length === 0 ? 0 : quantRatio >= 0.65 ? 5 : quantRatio >= 0.5 ? 4 : quantRatio >= 0.35 ? 3 : quantRatio >= 0.2 ? 2 : quantCount >= 1 ? 1 : 0;
  rules.push(
    makeRule({
      id: 'IMP-02',
      category: 'Impact',
      name: 'Quantified outcomes',
      description: 'Back up accomplishments with numbers, percentages, dollar figures, time saved, or scale.',
      maxPoints: 5,
      earnedPoints: imp02Pts,
      priority: 'high',
      summary: `${quantCount} of ${allBullets.length} bullets contain measurable metrics (${Math.round(quantRatio * 100)}%).`,
      issues: unquantifiedBullets.slice(0, 4).map((b) => ({
        lineText: b.text,
        section: 'Experience',
        whyItMatters: 'Hiring managers scan for proof of scale and business results before booking interviews.',
        howToFix: 'Add the factual metric behind this work (%, revenue, latency, hours saved, or volume handled).',
        priority: 'high',
        rewriteEligible: true,
      })),
    })
  );

  // IMP-03: Achievements vs. duty-only bullets (4 pts)
  const dutyOnlyBullets = allBullets.filter((b) => WEAK_OPENERS.test(b.text) || (!hasMetric(b.text) && !/\b(by|resulting in|cutting|reducing|increasing|saving|eliminating|launching|shipping|scaling|accelerating)\b/i.test(b.text)));
  const achRatio = allBullets.length === 0 ? 0 : (allBullets.length - dutyOnlyBullets.length) / allBullets.length;
  const imp03Pts = allBullets.length === 0 ? 0 : achRatio >= 0.75 ? 4 : achRatio >= 0.55 ? 3 : achRatio >= 0.35 ? 2 : achRatio > 0 ? 1 : 0;
  rules.push(
    makeRule({
      id: 'IMP-03',
      category: 'Impact',
      name: 'Achievements over duties',
      description: 'Describe what changed because of your work rather than listing a job description.',
      maxPoints: 4,
      earnedPoints: imp03Pts,
      priority: 'high',
      summary: `${allBullets.length - dutyOnlyBullets.length} of ${allBullets.length} bullets read as concrete achievements.`,
      issues: dutyOnlyBullets.slice(0, 3).map((b) => ({
        lineText: b.text,
        section: 'Experience',
        whyItMatters: 'Job descriptions tell recruiters what anyone in your seat does; outcomes show what you achieved.',
        howToFix: 'Connect the action to its concrete result or operational change.',
        priority: 'high',
        rewriteEligible: true,
      })),
    })
  );

  // IMP-04: Metric diversity (3 pts)
  const metricKinds = new Set<string>();
  for (const b of allBullets) {
    for (const k of getMetricKinds(b.text)) metricKinds.add(k);
  }
  const imp04Pts = metricKinds.size >= 3 ? 3 : metricKinds.size === 2 ? 2 : metricKinds.size === 1 ? 1 : 0;
  rules.push(
    makeRule({
      id: 'IMP-04',
      category: 'Impact',
      name: 'Metric diversity',
      description: 'Use at least two to three metric types (%, currency, time, volume/scale) across experience.',
      maxPoints: 3,
      earnedPoints: imp04Pts,
      priority: 'low',
      summary: metricKinds.size > 0 ? `Uses ${metricKinds.size} metric types: ${Array.from(metricKinds).join(', ')}.` : 'No distinct metric categories detected yet.',
      issues:
        imp04Pts < 3
          ? [
              {
                lineText: `Metric types detected: ${metricKinds.size > 0 ? Array.from(metricKinds).join(', ') : 'none'}`,
                section: 'Experience',
                whyItMatters: 'Combining efficiency, revenue/cost, and scale figures paints a well-rounded picture of business impact.',
                howToFix: 'Include factual dollar/cost, time-saved, or user-scale outcomes where true to your work.',
                priority: 'low',
                rewriteEligible: false,
              },
            ]
          : [],
    })
  );

  // IMP-05: Avoid vague quantifiers (3 pts)
  const vagueBullets = allBullets.filter((b) => VAGUE_QUANTIFIERS.test(b.text));
  const imp05Pts = vagueBullets.length === 0 ? 3 : vagueBullets.length === 1 ? 2 : vagueBullets.length === 2 ? 1 : 0;
  rules.push(
    makeRule({
      id: 'IMP-05',
      category: 'Impact',
      name: 'Avoid vague quantifiers',
      description: 'Replace filler words like "various", "several", or "multiple" with exact figures.',
      maxPoints: 3,
      earnedPoints: imp05Pts,
      priority: 'medium',
      summary: vagueBullets.length === 0 ? 'Zero vague quantifiers detected.' : `${vagueBullets.length} bullet(s) rely on vague quantifiers.`,
      issues: vagueBullets.slice(0, 3).map((b) => ({
        lineText: b.text,
        section: 'Experience',
        whyItMatters: 'Words like "various" and "several" sound imprecise and weaken the credibility of surrounding metrics.',
        howToFix: 'Replace vague words with the exact count, or remove the qualifier if the exact figure is unknown.',
        priority: 'medium',
        rewriteEligible: true,
      })),
    })
  );

  // IMP-06: Strong quantified lead bullet on latest role (4 pts)
  const latestLeadBullet = roleEntries[0]?.bullets[0] ?? allBullets[0]?.text ?? '';
  const leadHasStrongVerb = latestLeadBullet ? STRONG_VERBS.has(firstWord(latestLeadBullet)) && !WEAK_OPENERS.test(latestLeadBullet) : false;
  const leadHasMetric = latestLeadBullet ? hasMetric(latestLeadBullet) : false;
  const imp06Pts = !latestLeadBullet ? 0 : leadHasStrongVerb && leadHasMetric ? 4 : leadHasStrongVerb || leadHasMetric ? 2 : 0;
  rules.push(
    makeRule({
      id: 'IMP-06',
      category: 'Impact',
      name: 'Quantified lead bullet',
      description: 'Make the very first bullet under your most recent role a high-impact quantified win.',
      maxPoints: 4,
      earnedPoints: imp06Pts,
      priority: 'high',
      summary: imp06Pts === 4 ? 'Most recent role opens with a strong, quantified win.' : 'Your top experience bullet needs a stronger verb and measurable outcome.',
      issues:
        imp06Pts < 4 && latestLeadBullet
          ? [
              {
                lineText: latestLeadBullet,
                section: 'Experience',
                whyItMatters: 'Recruiters spend only seconds on the first pass, and your top bullet anchors their impression.',
                howToFix: 'Move your strongest measurable outcome to bullet #1 and lead with a sharp action verb.',
                priority: 'high',
                rewriteEligible: true,
              },
            ]
          : [],
    })
  );

  // IMP-07: Active voice dominance (3 pts)
  const passiveBullets = allBullets.filter((b) => PASSIVE_VOICE_PATTERN.test(b.text));
  const imp07Pts = allBullets.length === 0 ? 0 : passiveBullets.length === 0 ? 3 : passiveBullets.length === 1 ? 2 : 1;
  rules.push(
    makeRule({
      id: 'IMP-07',
      category: 'Impact',
      name: 'Active voice dominance',
      description: 'Write directly in active voice so your ownership stays unambiguous.',
      maxPoints: 3,
      earnedPoints: imp07Pts,
      priority: 'medium',
      summary: passiveBullets.length === 0 ? 'All bullets use direct active voice.' : `${passiveBullets.length} line(s) use passive phrasing.`,
      issues: passiveBullets.slice(0, 3).map((b) => ({
        lineText: b.text,
        section: 'Experience',
        whyItMatters: 'Passive constructions obscure who actually executed the work.',
        howToFix: 'Convert "was responsible for / was completed by" phrases into direct active verbs.',
        priority: 'medium',
        rewriteEligible: true,
      })),
    })
  );

  // IMP-08: Zero first-person pronouns (2 pts)
  const pronounLines = [...parsed.sections.summary, ...parsed.sections.experience]
    .map((line) => line.replace(/^[•\-–—*]\s*/, '').trim())
    .filter((line) => FIRST_PERSON_PRONOUNS.test(line));
  const imp08Pts = pronounLines.length === 0 ? 2 : pronounLines.length === 1 ? 1 : 0;
  rules.push(
    makeRule({
      id: 'IMP-08',
      category: 'Impact',
      name: 'Zero first-person pronouns',
      description: 'Avoid "I", "my", "me", "we", and "our" for crisp third-person resume style.',
      maxPoints: 2,
      earnedPoints: imp08Pts,
      priority: 'medium',
      summary: pronounLines.length === 0 ? 'Clean implied-subject style with no first-person pronouns.' : `${pronounLines.length} line(s) contain first-person pronouns.`,
      issues: pronounLines.slice(0, 3).map((line) => ({
        lineText: line,
        section: parsed.sections.summary.includes(line) ? 'Summary' : 'Experience',
        whyItMatters: 'First-person pronouns waste space and read informally compared to standard resume phrasing.',
        howToFix: 'Remove "I am" / "my" / "we" and start directly with your title or action verb.',
        priority: 'medium',
        rewriteEligible: true,
      })),
    })
  );

  // ==========================================================
  // CATEGORY 2: LEVEL & SCOPE (16 pts, 6 rules)
  // ==========================================================

  // LVL-01: Career progression / promotions (3 pts)
  const hasMultipleRoles = roleEntries.length >= 2;
  const hasProgressionWords = /\b(senior|lead|staff|principal|manager|director|head|vp|promoted|advanced|junior)\b/i.test(
    roleEntries.map((r) => r.header).join(' ')
  );
  const lvl01Pts =
    careerLevel === 'entry'
      ? roleEntries.length >= 1 ? 3 : 1
      : hasMultipleRoles && hasProgressionWords
        ? 3
        : hasMultipleRoles
          ? 2
          : 1;
  rules.push(
    makeRule({
      id: 'LVL-01',
      category: 'Level',
      name: 'Career progression signals',
      description: 'Show increasing scope, seniority, or title progression aligned with your target level.',
      maxPoints: 3,
      earnedPoints: lvl01Pts,
      priority: 'medium',
      summary: `${roleEntries.length} dated role(s) parsed with ${hasProgressionWords ? 'clear' : 'limited'} title progression.`,
      issues:
        lvl01Pts < 3
          ? [
              {
                lineText: roleEntries[0]?.header || 'Experience headers',
                section: 'Experience',
                whyItMatters: 'Clear progression helps hiring teams quickly gauge your readiness for the target level.',
                howToFix: 'Display distinct role titles and date ranges for promotions or expanded scopes.',
                priority: 'medium',
                rewriteEligible: false,
              },
            ]
          : [],
    })
  );

  // LVL-02: Leadership / mentoring / team size (3 pts, scaled by career_level)
  const leadershipMatches = allBullets.filter((b) => LEADERSHIP_PATTERNS.test(b.text)).length;
  const requiredLeadership = careerLevel === 'executive' ? 3 : careerLevel === 'senior' ? 1 : 0;
  const lvl02Pts =
    careerLevel === 'entry'
      ? 3
      : careerLevel === 'mid'
        ? leadershipMatches >= 1 || COLLAB_PATTERNS.test(expText) ? 3 : 1
        : leadershipMatches >= requiredLeadership
          ? 3
          : leadershipMatches > 0
            ? 2
            : 0;
  rules.push(
    makeRule({
      id: 'LVL-02',
      category: 'Level',
      name: 'Leadership & mentoring scope',
      description: 'Reflect team leadership, mentoring, or coaching scaled to your target career level.',
      maxPoints: 3,
      earnedPoints: lvl02Pts,
      priority: careerLevel === 'senior' || careerLevel === 'executive' ? 'high' : 'low',
      summary: `${leadershipMatches} bullet(s) show mentoring, coaching, or leadership (${careerLevel} bar).`,
      issues:
        lvl02Pts < 3
          ? [
              {
                lineText: allBullets[0]?.text || 'Experience section',
                section: 'Experience',
                whyItMatters: `At the ${careerLevel} level, employers expect visible leverage through mentoring, reviews, or team ownership.`,
                howToFix: 'Highlight people mentored, onboarding led, or team size you actually guided.',
                priority: careerLevel === 'senior' || careerLevel === 'executive' ? 'high' : 'medium',
                rewriteEligible: true,
              },
            ]
          : [],
    })
  );

  // LVL-03: Ownership verbs (3 pts)
  const ownershipCount = allBullets.filter((b) => OWNERSHIP_VERBS.test(b.text)).length;
  const targetOwnership = careerLevel === 'executive' ? 4 : careerLevel === 'senior' ? 2 : 1;
  const lvl03Pts = ownershipCount >= targetOwnership ? 3 : ownershipCount > 0 ? 2 : 0;
  rules.push(
    makeRule({
      id: 'LVL-03',
      category: 'Level',
      name: 'Ownership verbs',
      description: 'Demonstrate end-to-end initiative with ownership verbs like Architected, Led, Owned, or Launched.',
      maxPoints: 3,
      earnedPoints: lvl03Pts,
      priority: 'medium',
      summary: `${ownershipCount} bullet(s) use high-ownership verbs (target ≥ ${targetOwnership}).`,
      issues:
        lvl03Pts < 3
          ? [
              {
                lineText: allBullets.find((b) => !OWNERSHIP_VERBS.test(b.text))?.text || 'Experience bullets',
                section: 'Experience',
                whyItMatters: 'Senior hiring rubrics distinguish contributors from owners who drive projects end-to-end.',
                howToFix: 'Where factually accurate, replace passive participation verbs with ownership verbs.',
                priority: 'medium',
                rewriteEligible: true,
              },
            ]
          : [],
    })
  );

  // LVL-04: Budget / scale / customer reach (3 pts)
  const scaleCount = allBullets.filter((b) => SCALE_PATTERNS.test(b.text)).length;
  const lvl04Pts = scaleCount >= 2 ? 3 : scaleCount === 1 ? 2 : 0;
  rules.push(
    makeRule({
      id: 'LVL-04',
      category: 'Level',
      name: 'Scale, budget, or reach',
      description: 'Anchor your achievements in tangible business scope such as users, revenue, budgets, or accounts.',
      maxPoints: 3,
      earnedPoints: lvl04Pts,
      priority: 'medium',
      summary: `${scaleCount} bullet(s) reference measurable user, customer, volume, or financial scale.`,
      issues:
        lvl04Pts < 3
          ? [
              {
                lineText: allBullets.find((b) => !SCALE_PATTERNS.test(b.text))?.text || 'Experience section',
                section: 'Experience',
                whyItMatters: 'A percentage gain without scale (10 users vs. 1M users) leaves recruiters guessing at complexity.',
                howToFix: 'Add the factual user base, request volume, clinic/store count, or budget managed.',
                priority: 'medium',
                rewriteEligible: true,
              },
            ]
          : [],
    })
  );

  // LVL-05: Level-appropriate summary length (2 pts)
  const summaryWords = summaryText.split(/\s+/).filter(Boolean).length;
  const [minW, maxW] =
    careerLevel === 'entry' ? [15, 55] : careerLevel === 'executive' ? [35, 95] : [20, 75];
  const lvl05Pts = summaryWords >= minW && summaryWords <= maxW ? 2 : summaryWords > 0 ? 1 : 0;
  rules.push(
    makeRule({
      id: 'LVL-05',
      category: 'Level',
      name: 'Summary length & focus',
      description: `Keep your summary tight and level-appropriate (${minW}–${maxW} words for ${careerLevel}).`,
      maxPoints: 2,
      earnedPoints: lvl05Pts,
      priority: 'low',
      summary: summaryWords === 0 ? 'No summary section found.' : `Summary is ${summaryWords} words (ideal ${minW}–${maxW}).`,
      issues:
        lvl05Pts < 2
          ? [
              {
                lineText: summaryText.slice(0, 140) || 'Missing Summary section',
                section: 'Summary',
                whyItMatters: 'An overly long or missing summary misses the fastest opportunity to frame your target role.',
                howToFix: `Aim for 2–3 crisp sentences (${minW}–${maxW} words) highlighting specialty, scope, and verified results.`,
                priority: 'low',
                rewriteEligible: Boolean(summaryText),
              },
            ]
          : [],
    })
  );

  // LVL-06: Cross-functional / stakeholder collaboration (2 pts)
  const hasCollab = COLLAB_PATTERNS.test(expText);
  const lvl06Pts = hasCollab ? 2 : 0;
  rules.push(
    makeRule({
      id: 'LVL-06',
      category: 'Level',
      name: 'Cross-functional collaboration',
      description: 'Show effective partnership with adjacent functions or stakeholders.',
      maxPoints: 2,
      earnedPoints: lvl06Pts,
      priority: 'low',
      summary: hasCollab ? 'Experience includes clear cross-functional collaboration.' : 'No cross-functional stakeholder signals found.',
      issues: hasCollab
        ? []
        : [
            {
              lineText: 'Experience section',
              section: 'Experience',
              whyItMatters: 'Most modern roles require coordinating with product, design, security, sales, or operations.',
              howToFix: 'Mention real partner teams you aligned with to ship key outcomes.',
              priority: 'low',
              rewriteEligible: false,
            },
          ],
    })
  );

  // ==========================================================
  // CATEGORY 3: KEYWORDS & JD MATCH (20 pts, 6 rules)
  // ==========================================================

  // KEY-01: Target role title alignment (3 pts)
  const roleTokens = targetRole
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3 && !['the', 'and', 'for', 'with'].includes(t));
  const titleHits = roleTokens.filter((tok) => `${summaryText}\n${expText}`.toLowerCase().includes(tok));
  const key01Pts =
    roleTokens.length === 0
      ? 3
      : titleHits.length === roleTokens.length
        ? 3
        : titleHits.length >= Math.ceil(roleTokens.length * 0.5)
          ? 2
          : 0;
  rules.push(
    makeRule({
      id: 'KEY-01',
      category: 'Keywords',
      name: 'Target role title alignment',
      description: 'Echo the core phrasing of your target role naturally in your summary or experience.',
      maxPoints: 3,
      earnedPoints: key01Pts,
      priority: 'high',
      summary:
        roleTokens.length === 0
          ? 'No target role set; default baseline applied.'
          : `${titleHits.length} of ${roleTokens.length} target role terms appear in your resume.`,
      issues:
        key01Pts < 3
          ? [
              {
                lineText: `Target role: ${targetRole}`,
                section: 'Summary',
                whyItMatters: 'Recruiters and ATS search filters often match directly on role title phrasing.',
                howToFix: 'Reference your accurate target role focus in your summary headline.',
                priority: 'high',
                rewriteEligible: false,
              },
            ]
          : [],
    })
  );

  // KEY-02: JD / role-baseline hard-skill coverage (5 pts)
  const cov = jdMatch.matchPercentage;
  const key02Pts = cov >= 80 ? 5 : cov >= 65 ? 4 : cov >= 50 ? 3 : cov >= 35 ? 2 : cov >= 20 ? 1 : 0;
  rules.push(
    makeRule({
      id: 'KEY-02',
      category: 'Keywords',
      name: 'Hard-skill coverage',
      description: 'Cover core required skills from the job description or role baseline.',
      maxPoints: 5,
      earnedPoints: key02Pts,
      priority: 'high',
      summary: `${cov}% weighted match against ${jdMatch.sourceLabel} (${jdMatch.experienceBacked.length} in Experience, ${jdMatch.skillsOnly.length} Skills-only).`,
      issues:
        jdMatch.missingHighPriority.length > 0
          ? [
              {
                lineText: `Missing priority terms: ${jdMatch.missingHighPriority.slice(0, 5).join(', ')}`,
                section: 'Skills / Experience',
                whyItMatters: 'Missing core hard skills reduces shortlist probability against qualified applicants.',
                howToFix: 'If you genuinely have hands-on experience with these tools, add them accurately to Experience and Skills.',
                priority: 'high',
                rewriteEligible: false,
              },
            ]
          : [],
    })
  );

  // KEY-03: Dedicated structured Skills section (3 pts)
  const skillsText = parsed.sections.skills.join(', ');
  const skillTokens = skillsText.split(/[,|•;/\n]+/).map((s) => s.trim()).filter((s) => s.length >= 2);
  const key03Pts = skillTokens.length >= 6 ? 3 : skillTokens.length >= 3 ? 2 : skillTokens.length >= 1 ? 1 : 0;
  rules.push(
    makeRule({
      id: 'KEY-03',
      category: 'Keywords',
      name: 'Structured Skills section',
      description: 'Include a clear, comma-separated Skills section so parsers extract tools cleanly.',
      maxPoints: 3,
      earnedPoints: key03Pts,
      priority: 'medium',
      summary: skillTokens.length > 0 ? `${skillTokens.length} distinct skill entries detected.` : 'No dedicated Skills section found.',
      issues:
        key03Pts < 3
          ? [
              {
                lineText: skillsText || 'Missing Skills section',
                section: 'Skills',
                whyItMatters: 'ATS systems and quick recruiter scans rely on a dedicated Skills section to verify core tooling.',
                howToFix: 'Add a plain-text Skills heading listing at least 6–12 genuine tools, frameworks, or domain methods.',
                priority: 'medium',
                rewriteEligible: false,
              },
            ]
          : [],
    })
  );

  // KEY-04: Proving keywords inside Experience bullets (4 pts)
  const skillsOnlyList = jdMatch.skillsOnly;
  const key04Pts =
    skillsOnlyList.length === 0
      ? 4
      : skillsOnlyList.length <= 2
        ? 3
        : skillsOnlyList.length <= 4
          ? 2
          : 1;
  rules.push(
    makeRule({
      id: 'KEY-04',
      category: 'Keywords',
      name: 'Skills proven in Experience',
      description: 'Demonstrate key skills inside Experience bullets rather than listing them only in Skills.',
      maxPoints: 4,
      earnedPoints: key04Pts,
      priority: 'high',
      summary:
        skillsOnlyList.length === 0
          ? 'All matched keywords are backed by Experience bullets.'
          : `${skillsOnlyList.length} matched skill(s) appear in Skills only: ${skillsOnlyList.slice(0, 5).join(', ')}.`,
      issues:
        skillsOnlyList.length > 0
          ? [
              {
                lineText: `Skills-only (unproven in Experience): ${skillsOnlyList.slice(0, 6).join(', ')}`,
                section: 'Experience',
                whyItMatters: 'Recruiters discount keywords that appear only in a comma-separated list with no context or outcome.',
                howToFix: 'Weave verified usage of these skills into bullets describing projects where you actually applied them.',
                priority: 'high',
                rewriteEligible: false,
              },
            ]
          : [],
    })
  );

  // KEY-05: Country / locale conventions (2 pts)
  const hasSensitiveLocaleFields = /\b(date\s+of\s+birth|d\.o\.b\.?|dob:|marital\s+status|married|single|father'?s\s+name|religion|nationality|passport\s+no|gender:|age:\s*\d+)\b/i.test(fullText);
  const strictAntiBiasMarket = ['US', 'UK', 'CA', 'AU'].includes(countryMarket);
  const key05Pts = strictAntiBiasMarket && hasSensitiveLocaleFields ? 0 : 2;
  rules.push(
    makeRule({
      id: 'KEY-05',
      category: 'Keywords',
      name: 'Market & locale conventions',
      description: 'Follow local privacy and hiring norms (no DOB, marital status, or personal attributes for US/UK/CA/AU).',
      maxPoints: 2,
      earnedPoints: key05Pts,
      priority: key05Pts === 0 ? 'high' : 'low',
      summary:
        key05Pts === 2
          ? `Aligned with ${countryMarket} hiring conventions.`
          : `Detected personal details discouraged in ${countryMarket} resumes.`,
      issues:
        key05Pts === 0
          ? [
              {
                lineText: parsed.lines.find((l) => /\b(date\s+of\s+birth|dob|marital|religion|father'?s\s+name|passport|age:)\b/i.test(l)) || 'Personal info section',
                section: 'Contact',
                whyItMatters: `Employers in ${countryMarket} avoid resumes with DOB, marital status, or religion due to anti-discrimination laws.`,
                howToFix: 'Remove date of birth, marital status, religion, and national ID details.',
                priority: 'high',
                rewriteEligible: false,
              },
            ]
          : [],
    })
  );

  // KEY-06: Minimize high-priority missing JD gaps (3 pts)
  const highGapCount = jdMatch.missingHighPriority.length;
  const key06Pts = highGapCount === 0 ? 3 : highGapCount <= 2 ? 2 : highGapCount <= 4 ? 1 : 0;
  rules.push(
    makeRule({
      id: 'KEY-06',
      category: 'Keywords',
      name: 'Low high-priority gaps',
      description: 'Keep missing required keywords to two or fewer.',
      maxPoints: 3,
      earnedPoints: key06Pts,
      priority: highGapCount > 2 ? 'high' : 'low',
      summary: highGapCount === 0 ? 'Zero high-priority keyword gaps.' : `${highGapCount} high-priority term(s) missing.`,
      issues:
        highGapCount > 0
          ? [
              {
                lineText: `Missing: ${jdMatch.missingHighPriority.slice(0, 6).join(', ')}`,
                section: 'Keywords',
                whyItMatters: 'Large required-skill gaps can trigger automatic rejection during screening.',
                howToFix: 'Only add missing skills you legitimately possess; otherwise prioritize roles closer to your stack.',
                priority: highGapCount > 2 ? 'high' : 'medium',
                rewriteEligible: false,
              },
            ]
          : [],
    })
  );

  // ==========================================================
  // CATEGORY 4: ATS COMPATIBILITY (18 pts, 7 rules)
  // ==========================================================

  // ATS-01: Selectable text check (4 pts)
  const ats01Pts = parsed.layout.isScannedPdf ? 0 : parsed.layout.selectableTextChars >= 250 ? 4 : 2;
  rules.push(
    makeRule({
      id: 'ATS-01',
      category: 'ATS',
      name: 'Selectable text layer',
      description: 'Ensure PDF/DOCX text is selectable and machine-readable (not a scanned image).',
      maxPoints: 4,
      earnedPoints: ats01Pts,
      priority: 'high',
      summary: parsed.layout.isScannedPdf
        ? 'Scanned/image-only PDF detected — ATS parsers cannot read this file.'
        : `${parsed.layout.selectableTextChars.toLocaleString()} selectable characters extracted cleanly.`,
      issues: parsed.layout.isScannedPdf
        ? [
            {
              lineText: 'Image-only PDF (< 80 selectable characters)',
              section: 'Document',
              whyItMatters: 'Most ATS systems skip or fail image-only PDFs entirely, leaving your application blank.',
              howToFix: 'Re-export directly from Word, Google Docs, or LaTeX (or run OCR) so text is selectable.',
              priority: 'high',
              rewriteEligible: false,
            },
          ]
        : [],
    })
  );

  // ATS-02: Single-column bounding-box check (3 pts)
  const ats02Pts = parsed.layout.isMultiColumn ? 0 : 3;
  rules.push(
    makeRule({
      id: 'ATS-02',
      category: 'ATS',
      name: 'Single-column layout',
      description: 'Use a single vertical column so text reads top-to-bottom without jumbling.',
      maxPoints: 3,
      earnedPoints: ats02Pts,
      priority: 'high',
      summary: parsed.layout.isMultiColumn
        ? `Multi-column layout detected (${parsed.layout.columnClusterCount} column clusters).`
        : 'Clean single-column reading order verified.',
      issues: parsed.layout.isMultiColumn
        ? [
            {
              lineText: `${parsed.layout.columnClusterCount}-column structure detected`,
              section: 'Layout',
              whyItMatters: 'Older ATS parsers read across columns horizontally, mixing dates, skills, and job titles.',
              howToFix: 'Export a clean single-column version using ProofLine’s ATS-safe exporter.',
              priority: 'high',
              rewriteEligible: false,
            },
          ]
        : [],
    })
  );

  // ATS-03: Standard section headings (3 pts)
  const missingHeadings = parsed.layout.missingStandardHeadings;
  const ats03Pts = missingHeadings.length === 0 ? 3 : missingHeadings.length === 1 ? 2 : 0;
  rules.push(
    makeRule({
      id: 'ATS-03',
      category: 'ATS',
      name: 'Standard section headings',
      description: 'Use recognizable labels like Experience, Education, and Skills.',
      maxPoints: 3,
      earnedPoints: ats03Pts,
      priority: 'medium',
      summary:
        missingHeadings.length === 0
          ? `Found standard headings: ${parsed.layout.standardHeadingsFound.join(', ')}.`
          : `Missing standard heading(s): ${missingHeadings.join(', ')}.`,
      issues: missingHeadings.map((h) => ({
        lineText: `Missing heading: ${h}`,
        section: 'Structure',
        whyItMatters: 'Creative labels like "My Journey" or "Toolbox" break automatic section segmentation.',
        howToFix: `Use the exact standard heading "${h}".`,
        priority: 'medium',
        rewriteEligible: false,
      })),
    })
  );

  // ATS-04: Contact info completeness in document body (3 pts)
  const hasEmail = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(contactText || fullText);
  const hasPhone = /(?:\+?\d[\d\s\-().]{7,}\d)/.test(contactText || fullText);
  const hasHeaderTrap = parsed.layout.contactInHeaderFooterOnly;
  const ats04Pts = hasHeaderTrap ? 0 : hasEmail && hasPhone ? 3 : hasEmail || hasPhone ? 2 : 0;
  rules.push(
    makeRule({
      id: 'ATS-04',
      category: 'ATS',
      name: 'Body contact completeness',
      description: 'Keep email and phone in the main document body (never trapped in DOCX headers/footers).',
      maxPoints: 3,
      earnedPoints: ats04Pts,
      priority: 'high',
      summary: hasHeaderTrap
        ? 'Contact info appears trapped inside a DOCX header or footer.'
        : hasEmail && hasPhone
          ? 'Email and phone detected cleanly in the document body.'
          : 'Email or phone number is missing from the document body.',
      issues:
        ats04Pts < 3
          ? [
              {
                lineText: hasHeaderTrap ? 'Header/footer contact block' : contactText.slice(0, 120) || 'Missing contact header',
                section: 'Contact',
                whyItMatters: 'Many ATS parsers ignore Word headers and footers completely, losing your contact details.',
                howToFix: 'Move your name, email, phone, and city into the top lines of the main document body.',
                priority: 'high',
                rewriteEligible: false,
              },
            ]
          : [],
    })
  );

  // ATS-05: No tables, text boxes, or floating drawings (2 pts)
  const hasUnsafeObjects = parsed.layout.hasTables || parsed.layout.hasTextBoxesOrDrawings;
  const ats05Pts = hasUnsafeObjects ? 0 : 2;
  rules.push(
    makeRule({
      id: 'ATS-05',
      category: 'ATS',
      name: 'No tables or text boxes',
      description: 'Avoid tables, floating drawings, and text boxes that obscure text extraction.',
      maxPoints: 2,
      earnedPoints: ats05Pts,
      priority: 'medium',
      summary: hasUnsafeObjects ? 'Detected embedded tables or text boxes in document XML.' : 'No tables, text boxes, or floating drawings found.',
      issues: hasUnsafeObjects
        ? [
            {
              lineText: [parsed.layout.hasTables ? 'Tables' : '', parsed.layout.hasTextBoxesOrDrawings ? 'Text boxes / drawings' : ''].filter(Boolean).join(' & '),
              section: 'Layout',
              whyItMatters: 'Text locked inside tables or floating frames can be dropped or reordered by ATS parsers.',
              howToFix: 'Convert content to plain paragraphs and tab stops or export cleanly via ProofLine.',
              priority: 'medium',
              rewriteEligible: false,
            },
          ]
        : [],
    })
  );

  // ATS-06: Page count density (2 pts)
  const pages = parsed.layout.pageCount;
  const ats06Pts = pages >= 1 && pages <= 2 ? 2 : pages === 3 && careerLevel === 'executive' ? 2 : 1;
  rules.push(
    makeRule({
      id: 'ATS-06',
      category: 'ATS',
      name: 'Page count density',
      description: 'Keep resumes concise at 1–2 pages (up to 3 for executive roles).',
      maxPoints: 2,
      earnedPoints: ats06Pts,
      priority: 'low',
      summary: `${pages} page(s) · ${parsed.wordCount} words.`,
      issues:
        ats06Pts < 2
          ? [
              {
                lineText: `${pages} pages (${parsed.wordCount} words)`,
                section: 'Document',
                whyItMatters: 'Overly long resumes dilute your strongest recent achievements during quick recruiter reviews.',
                howToFix: 'Trim older roles (> 10 years) and condense bullets to 1–2 pages.',
                priority: 'low',
                rewriteEligible: false,
              },
            ]
          : [],
    })
  );

  // ATS-07: Safe bullet glyphs (1 pt)
  const unsafeBullets = parsed.layout.unsafeBulletGlyphs;
  const ats07Pts = unsafeBullets.length === 0 ? 1 : 0;
  rules.push(
    makeRule({
      id: 'ATS-07',
      category: 'ATS',
      name: 'Safe bullet glyphs',
      description: 'Use standard round bullets (•) or hyphens (-) instead of decorative symbols.',
      maxPoints: 1,
      earnedPoints: ats07Pts,
      priority: 'low',
      summary: unsafeBullets.length === 0 ? 'All bullets use ATS-safe glyphs.' : `Decorative bullet symbols found: ${unsafeBullets.join(' ')}`,
      issues:
        unsafeBullets.length > 0
          ? [
              {
                lineText: `Decorative glyphs: ${unsafeBullets.join(' ')}`,
                section: 'Formatting',
                whyItMatters: 'Icon-font bullets and custom arrows can render as garbled characters during text parsing.',
                howToFix: 'Replace decorative symbols with standard bullets (•) or hyphens (-).',
                priority: 'low',
                rewriteEligible: false,
              },
            ]
          : [],
    })
  );

  // ==========================================================
  // CATEGORY 5: WRITING & POLISH (18 pts, 7 rules)
  // ==========================================================

  // WRT-01: Concise bullet length (10–28 words) (3 pts)
  const badLengthBullets = allBullets.filter((b) => {
    const wc = b.text.split(/\s+/).filter(Boolean).length;
    return wc < 9 || wc > 28;
  });
  const wrt01Pts = allBullets.length === 0 ? 0 : badLengthBullets.length === 0 ? 3 : badLengthBullets.length <= 2 ? 2 : badLengthBullets.length <= 4 ? 1 : 0;
  rules.push(
    makeRule({
      id: 'WRT-01',
      category: 'Writing',
      name: 'Concise bullet length',
      description: 'Aim for 10–28 words per bullet for effortless one- to two-line scanning.',
      maxPoints: 3,
      earnedPoints: wrt01Pts,
      priority: 'low',
      summary: `${allBullets.length - badLengthBullets.length} of ${allBullets.length} bullets hit the 10–28 word target.`,
      issues: badLengthBullets.slice(0, 3).map((b) => ({
        lineText: b.text,
        section: 'Experience',
        whyItMatters: 'Very short bullets lack substance, while 30+ word walls of text get skipped.',
        howToFix: 'Trim filler words or split long bullets into crisp single-idea statements.',
        priority: 'low',
        rewriteEligible: true,
      })),
    })
  );

  // WRT-02: Verb tense consistency (past for finished roles) (3 pts)
  const presentInPastIssues: RuleIssue[] = [];
  for (const role of roleEntries) {
    if (role.isCurrent) continue;
    for (const bullet of role.bullets) {
      const w = firstWord(bullet);
      if (/^(build|develop|manage|lead|design|create|write|maintain|support|help|work|run|own|optimize|deploy|collaborate|participate)$/i.test(w)) {
        presentInPastIssues.push({
          lineText: bullet,
          section: 'Experience',
          whyItMatters: 'Finished roles should use past tense consistently to avoid careless proofreading signals.',
          howToFix: `Change "${w}" to past tense.`,
          priority: 'medium',
          rewriteEligible: true,
        });
      }
    }
  }
  const wrt02Pts = presentInPastIssues.length === 0 ? 3 : presentInPastIssues.length === 1 ? 2 : 1;
  rules.push(
    makeRule({
      id: 'WRT-02',
      category: 'Writing',
      name: 'Verb tense consistency',
      description: 'Use past tense consistently for completed positions.',
      maxPoints: 3,
      earnedPoints: wrt02Pts,
      priority: 'medium',
      summary: presentInPastIssues.length === 0 ? 'Past tense used consistently across completed roles.' : `${presentInPastIssues.length} finished-role bullet(s) start in present tense.`,
      issues: presentInPastIssues.slice(0, 3),
    })
  );

  // WRT-03: Date format consistency (3 pts)
  const dateFormats = detectDateFormats([...parsed.sections.experience, ...parsed.sections.education]);
  const wrt03Pts = dateFormats.size <= 1 ? 3 : dateFormats.size === 2 ? 1 : 0;
  rules.push(
    makeRule({
      id: 'WRT-03',
      category: 'Writing',
      name: 'Date format consistency',
      description: 'Format every employment and education date identically (e.g., "Jan 2022 - Present").',
      maxPoints: 3,
      earnedPoints: wrt03Pts,
      priority: 'medium',
      summary: dateFormats.size <= 1 ? `Consistent date format (${Array.from(dateFormats)[0] || 'standard'}).` : `Mixed date formats detected: ${Array.from(dateFormats).join(' vs. ')}.`,
      issues:
        dateFormats.size > 1
          ? [
              {
                lineText: `Formats mixed: ${Array.from(dateFormats).join(', ')}`,
                section: 'Experience / Education',
                whyItMatters: 'Mixed formats (like "Jan 2022" and "05/2017") create visual friction and can confuse timeline parsers.',
                howToFix: 'Standardize all dates to a single format such as "MMM YYYY - MMM YYYY".',
                priority: 'medium',
                rewriteEligible: false,
              },
            ]
          : [],
    })
  );

  // WRT-04: Cliché / buzzword elimination (3 pts)
  const foundCliches = CLICHE_BUZZWORDS.filter((c) => new RegExp(`\\b${c.replace(/[-/]/g, '[-/]')}\\b`, 'i').test(fullText));
  const wrt04Pts = foundCliches.length === 0 ? 3 : foundCliches.length <= 2 ? 2 : foundCliches.length <= 4 ? 1 : 0;
  const clicheByLine = new Map<string, string[]>();
  for (const cliche of foundCliches) {
    const line = parsed.lines.find((l) => l.toLowerCase().includes(cliche.toLowerCase())) || cliche;
    const list = clicheByLine.get(line) ?? [];
    list.push(cliche);
    clicheByLine.set(line, list);
  }
  rules.push(
    makeRule({
      id: 'WRT-04',
      category: 'Writing',
      name: 'Zero buzzword clichés',
      description: 'Cut empty self-descriptions like "results-driven", "team player", or "proven track record".',
      maxPoints: 3,
      earnedPoints: wrt04Pts,
      priority: 'medium',
      summary: foundCliches.length === 0 ? 'Zero hollow buzzwords found.' : `Found ${foundCliches.length} cliché phrase${foundCliches.length === 1 ? '' : 's'}: ${foundCliches.slice(0, 5).join(', ')}.`,
      issues: Array.from(clicheByLine.entries()).slice(0, 3).map(([lineText, words]) => ({
        lineText,
        section: summaryText.toLowerCase().includes(lineText.toLowerCase()) ? 'Summary' : 'Experience',
        whyItMatters: 'Clichés claim qualities without proof and waste precious reading space.',
        howToFix: `Remove ${words.map((w) => `"${w}"`).join(', ')} and replace with concrete domain expertise or verified evidence.`,
        priority: 'medium',
        rewriteEligible: true,
      })),
    })
  );

  // WRT-05: Opening action-verb diversity (2 pts)
  const verbCounts = new Map<string, number>();
  for (const b of allBullets) {
    const w = firstWord(b.text);
    if (w) verbCounts.set(w, (verbCounts.get(w) ?? 0) + 1);
  }
  const overused = Array.from(verbCounts.entries()).filter(([, c]) => c >= 3);
  const wrt05Pts = overused.length === 0 ? 2 : 1;
  rules.push(
    makeRule({
      id: 'WRT-05',
      category: 'Writing',
      name: 'Opening verb diversity',
      description: 'Avoid repeating the same opening verb three or more times.',
      maxPoints: 2,
      earnedPoints: wrt05Pts,
      priority: 'low',
      summary: overused.length === 0 ? 'Good variety across bullet openers.' : `Repeated openers: ${overused.map(([v, c]) => `"${v}" (${c}×)`).join(', ')}.`,
      issues: overused.slice(0, 2).map(([verb, count]) => ({
        lineText: `Opening word "${verb}" repeated ${count} times`,
        section: 'Experience',
        whyItMatters: 'Repetitive openers make distinct accomplishments blur together.',
        howToFix: `Vary "${verb}" with accurate alternatives matching each action.`,
        priority: 'low',
        rewriteEligible: false,
      })),
    })
  );

  // WRT-06: Common typo & trailing-period consistency check (2 pts)
  const typoHits = COMMON_TYPOS.filter(([rx]) => rx.test(fullText)).map(([, label]) => label);
  const withPeriod = allBullets.filter((b) => /\.$/.test(b.text.trim())).length;
  const withoutPeriod = allBullets.length - withPeriod;
  const periodMismatch = allBullets.length >= 3 && withPeriod > 0 && withoutPeriod > 0;
  const wrt06Pts = typoHits.length === 0 && !periodMismatch ? 2 : typoHits.length === 0 || !periodMismatch ? 1 : 0;
  const wrt06Issues: RuleIssue[] = [];
  if (typoHits.length > 0) {
    wrt06Issues.push({
      lineText: `Possible typo${typoHits.length === 1 ? '' : 's'}: ${typoHits.join(', ')}`,
      section: 'Writing',
      whyItMatters: 'Even minor spelling errors distract recruiters from strong qualifications.',
      howToFix: 'Correct the flagged spelling errors and run a final proofread.',
      priority: 'high',
      rewriteEligible: false,
    });
  }
  if (periodMismatch) {
    wrt06Issues.push({
      lineText: `${withPeriod} bullet${withPeriod === 1 ? '' : 's'} end with a period, ${withoutPeriod} do not`,
      section: 'Experience',
      whyItMatters: 'Inconsistent trailing punctuation signals rushed editing.',
      howToFix: 'Either end every bullet with a period or omit trailing periods across all bullets.',
      priority: 'low',
      rewriteEligible: false,
    });
  }
  rules.push(
    makeRule({
      id: 'WRT-06',
      category: 'Writing',
      name: 'Typos & punctuation consistency',
      description: 'Keep spelling clean and trailing periods consistent on every bullet.',
      maxPoints: 2,
      earnedPoints: wrt06Pts,
      priority: typoHits.length > 0 ? 'high' : 'low',
      summary: wrt06Pts === 2 ? 'No common typos and consistent bullet punctuation.' : wrt06Issues[0]?.lineText ?? 'Minor polish issues found.',
      issues: wrt06Issues,
    })
  );

  // WRT-07: Reverse-chronological ordering (2 pts)
  let isReverseChrono = true;
  let orderIssueLine = '';
  for (let i = 1; i < roleEntries.length; i++) {
    const prevEnd = roleEntries[i - 1].endYear;
    const currEnd = roleEntries[i].endYear;
    if (prevEnd && currEnd && currEnd > prevEnd) {
      isReverseChrono = false;
      orderIssueLine = `${roleEntries[i].header} appears after ${roleEntries[i - 1].header}`;
      break;
    }
  }
  rules.push(
    makeRule({
      id: 'WRT-07',
      category: 'Writing',
      name: 'Reverse-chronological order',
      description: 'List your most recent role first and proceed backward in time.',
      maxPoints: 2,
      earnedPoints: isReverseChrono ? 2 : 0,
      priority: 'medium',
      summary: isReverseChrono ? 'Experience is cleanly ordered from newest to oldest.' : 'Roles appear out of reverse-chronological order.',
      issues: isReverseChrono
        ? []
        : [
            {
              lineText: orderIssueLine,
              section: 'Experience',
              whyItMatters: 'Recruiters expect your current or most recent position at the top of Experience.',
              howToFix: 'Reorder roles so the latest end date appears first.',
              priority: 'medium',
              rewriteEligible: false,
            },
          ],
    })
  );

  // Sanity guard: exactly 34 rules summing to 100 max points
  const categoryOrder: RuleCategory[] = ['Impact', 'Level', 'Keywords', 'ATS', 'Writing'];
  const categoryScores: CategoryScore[] = categoryOrder.map((cat) => {
    const group = rules.filter((r) => r.category === cat);
    const earnedPoints = group.reduce((s, r) => s + r.earnedPoints, 0);
    const maxPoints = CATEGORY_MAX_POINTS[cat];
    return {
      category: cat,
      label: cat === 'Level' ? 'Level & Scope' : cat === 'Keywords' ? 'Keywords & JD' : cat === 'ATS' ? 'ATS Ready' : cat === 'Writing' ? 'Writing & Polish' : 'Impact',
      maxPoints,
      earnedPoints,
      percentage: Math.round((earnedPoints / maxPoints) * 100),
      passedRules: group.filter((r) => r.earnedPoints === r.maxPoints).length,
      totalRules: group.length,
    };
  });

  const totalScore = categoryScores.reduce((sum, c) => sum + c.earnedPoints, 0);

  const whatWorks = rules
    .filter((r) => r.earnedPoints === r.maxPoints)
    .slice(0, 8)
    .map((r) => ({
      ruleId: r.id,
      title: r.name,
      detail: r.summary,
      category: r.category,
    }));

  const priorityRank: Record<Priority, number> = { high: 0, medium: 1, low: 2 };
  const rawFixFirst = rules
    .filter((r) => r.earnedPoints < r.maxPoints)
    .flatMap((r) => {
      const pointsLost = r.maxPoints - r.earnedPoints;
      if (r.issues.length === 0) {
        return [
          {
            ruleId: r.id,
            ruleName: r.name,
            category: r.category,
            priority: r.priority,
            pointsLost,
            lineText: r.summary,
            section: r.category,
            whyItMatters: r.description,
            howToFix: `Resolve ${r.name} to recover up to ${pointsLost} point${pointsLost === 1 ? '' : 's'}.`,
            rewriteEligible: false,
          },
        ];
      }
      return r.issues.slice(0, 2).map((issue) => ({
        ruleId: r.id,
        ruleName: r.name,
        category: r.category,
        priority: issue.priority,
        pointsLost,
        lineText: issue.lineText,
        section: issue.section,
        whyItMatters: issue.whyItMatters,
        howToFix: issue.howToFix,
        rewriteEligible: issue.rewriteEligible,
      }));
    })
    .sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority] || b.pointsLost - a.pointsLost);

  // Deduplicate exact line repeats so users see distinct actionable lines first
  const seenLines = new Set<string>();
  const fixFirst = rawFixFirst
    .filter((item) => {
      const key = item.lineText.trim().toLowerCase();
      if (seenLines.has(key)) return false;
      seenLines.add(key);
      return true;
    })
    .slice(0, 12);

  return {
    resumeId: params.resumeId,
    totalScore,
    categoryScores,
    ruleResults: rules,
    whatWorks,
    fixFirst,
    jdMatch,
    scoringVersion: SCORING_VERSION,
  };
}
