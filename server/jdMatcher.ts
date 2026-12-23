import type { JdMatchAnalysis, KeywordMatchItem, ParsedResume, Priority } from '../shared/types.ts';

const ROLE_TAXONOMY: Array<{ match: RegExp; label: string; skills: string[] }> = [
  {
    match: /\b(software|backend|back-end|frontend|front-end|full[- ]?stack|platform|web|devops|sre|developer|programmer|mobile|ios|android|cloud engineer|systems engineer|qa engineer)\b/i,
    label: 'Software Engineering Baseline',
    skills: [
      'TypeScript',
      'JavaScript',
      'Python',
      'Node.js',
      'React',
      'SQL',
      'PostgreSQL',
      'REST APIs',
      'GraphQL',
      'Docker',
      'Kubernetes',
      'AWS',
      'CI/CD',
      'Git',
      'Automated Testing',
      'System Design',
      'Redis',
      'Terraform',
      'Observability',
      'Security',
    ],
  },
  {
    match: /\b(data|machine learning|ml|ai|analytics|scientist|bi)\b/i,
    label: 'Data & Analytics Baseline',
    skills: [
      'Python',
      'SQL',
      'PostgreSQL',
      'Statistics',
      'A/B Testing',
      'ETL',
      'Airflow',
      'dbt',
      'Snowflake',
      'Tableau',
      'Looker',
      'PyTorch',
      'Scikit-learn',
      'Machine Learning',
      'Data Modeling',
      'Forecasting',
    ],
  },
  {
    match: /\b(product manager|product owner|product lead|program manager|tpm)\b/i,
    label: 'Product Management Baseline',
    skills: [
      'Product Roadmap',
      'SQL',
      'A/B Testing',
      'User Research',
      'Stakeholder Management',
      'PRDs',
      'KPIs',
      'OKRs',
      'Agile',
      'Jira',
      'Go-to-Market',
      'Pricing',
      'Prioritization',
      'Analytics',
    ],
  },
  {
    match: /\b(design|ux|ui|product designer|brand|creative)\b/i,
    label: 'Product & UX Design Baseline',
    skills: [
      'Figma',
      'User Research',
      'Prototyping',
      'Wireframing',
      'Design Systems',
      'Accessibility',
      'Usability Testing',
      'Information Architecture',
      'Interaction Design',
      'Typography',
      'HTML/CSS',
      'Workshop Facilitation',
    ],
  },
  {
    match: /\b(marketing|growth|seo|content|demand|brand manager)\b/i,
    label: 'Marketing & Growth Baseline',
    skills: [
      'SEO',
      'SEM',
      'Google Analytics',
      'Lifecycle Marketing',
      'CRM',
      'HubSpot',
      'Paid Social',
      'Conversion Rate Optimization',
      'A/B Testing',
      'Content Strategy',
      'Email Marketing',
      'Attribution',
    ],
  },
  {
    match: /\b(finance|accountant|fp&a|controller|analyst|investment|audit)\b/i,
    label: 'Finance & Accounting Baseline',
    skills: [
      'Financial Modeling',
      'Excel',
      'SQL',
      'Forecasting',
      'Variance Analysis',
      'GAAP',
      'Budgeting',
      'ERP',
      'NetSuite',
      'SAP',
      'Audit',
      'Reconciliation',
      'Cash Flow',
      'Valuation',
    ],
  },
  {
    match: /\b(sales|account executive|ae|bdr|sdr|business development|partnerships)\b/i,
    label: 'Sales & Revenue Baseline',
    skills: [
      'Salesforce',
      'Pipeline Generation',
      'Outbound Prospecting',
      'Enterprise Sales',
      'Negotiation',
      'Forecasting',
      'Account Management',
      'MEDDIC',
      'Discovery',
      'Quota Attainment',
      'CRM',
      'Renewals',
    ],
  },
  {
    match: /\b(hr|people|recruiter|talent|human resources)\b/i,
    label: 'People & Talent Baseline',
    skills: [
      'Talent Acquisition',
      'Onboarding',
      'Performance Management',
      'Compensation',
      'HRIS',
      'Workday',
      'Employee Relations',
      'Sourcing',
      'Employer Branding',
      'Compliance',
      'DEI',
      'Workforce Planning',
    ],
  },
  {
    match: /\b(civil|structural|mechanical|electrical|industrial|geotechnical|environmental|construction)\b/i,
    label: 'Core Engineering & Construction Baseline',
    skills: [
      'AutoCAD',
      'Revit',
      'Civil 3D',
      'CAD',
      'PE License',
      'PMP',
      'Project Management',
      'Structural Analysis',
      'Site Development',
      'Permitting',
      'Cost Estimation',
      'Safety Compliance',
      'Scheduling',
      'Quality Assurance',
    ],
  },
];

const KNOWN_TECHNICAL_AND_DOMAIN_TERMS: string[] = [
  'TypeScript',
  'JavaScript',
  'Python',
  'Java',
  'Go',
  'Golang',
  'Rust',
  'C++',
  'C#',
  'Ruby',
  'PHP',
  'Swift',
  'Kotlin',
  'SQL',
  'PostgreSQL',
  'MySQL',
  'MongoDB',
  'Redis',
  'DynamoDB',
  'Snowflake',
  'BigQuery',
  'React',
  'Next.js',
  'Vue',
  'Angular',
  'Node.js',
  'Express',
  'FastAPI',
  'Django',
  'Flask',
  'Spring Boot',
  'REST APIs',
  'REST API',
  'GraphQL',
  'gRPC',
  'Kafka',
  'RabbitMQ',
  'Event-Driven',
  'Microservices',
  'Docker',
  'Kubernetes',
  'AWS',
  'GCP',
  'Azure',
  'Terraform',
  'CI/CD',
  'GitHub Actions',
  'Jenkins',
  'Linux',
  'Git',
  'OpenTelemetry',
  'Datadog',
  'Prometheus',
  'Grafana',
  'Observability',
  'Automated Testing',
  'Playwright',
  'Cypress',
  'Jest',
  'Pytest',
  'System Design',
  'Distributed Systems',
  'Accessibility',
  'WCAG',
  'Figma',
  'User Research',
  'Design Systems',
  'Prototyping',
  'A/B Testing',
  'Tableau',
  'Looker',
  'Power BI',
  'Airflow',
  'dbt',
  'Spark',
  'Machine Learning',
  'PyTorch',
  'TensorFlow',
  'NLP',
  'LLMs',
  'Salesforce',
  'HubSpot',
  'Jira',
  'Agile',
  'Scrum',
  'OKRs',
  'KPIs',
  'Product Roadmap',
  'Stakeholder Management',
  'Cross-Functional',
  'Technical Mentorship',
  'Mentorship',
  'Security',
  'OAuth',
  'SOC 2',
  'GDPR',
  'HIPAA',
  'Excel',
  'Financial Modeling',
  'GAAP',
  'Forecasting',
  'Budgeting',
  'SEO',
  'SEM',
  'CRM',
  'Latency',
  'Reliability',
  'Cost Efficiency',
  'Cloud Infrastructure',
  'Architecture Reviews',
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildTermRegex(term: string): RegExp {
  const escaped = escapeRegex(term);
  const startsWord = /^[A-Za-z0-9]/.test(term);
  const endsWord = /[A-Za-z0-9]$/.test(term);
  return new RegExp(`${startsWord ? '\\b' : ''}${escaped}${endsWord ? '\\b' : ''}`, 'i');
}

function termAppearsIn(term: string, text: string): boolean {
  if (!text) return false;
  if (buildTermRegex(term).test(text)) return true;
  // Normalize plural / singular variants for common phrases
  if (/APIs$/i.test(term)) return buildTermRegex(term.slice(0, -1)).test(text);
  if (/^technical mentorship$/i.test(term)) return /\bmentor(ed|ing|ship)?\b/i.test(text);
  if (/^mentorship$/i.test(term)) return /\bmentor(ed|ing|ship)?\b/i.test(text);
  if (/^cross-functional$/i.test(term)) return /\bcross[- ]functional\b/i.test(text);
  if (/^cost efficiency$/i.test(term)) return /\bcost(s)?\b/i.test(text);
  if (/^cloud infrastructure$/i.test(term)) return /\b(aws|gcp|azure|cloud)\b/i.test(text);
  if (/^automated testing$/i.test(term)) return /\b(automated test|unit test|integration test|pytest|jest|playwright)\b/i.test(text);
  if (/^architecture reviews$/i.test(term)) return /\b(design review|architecture review)\b/i.test(text);
  if (/^event-driven$/i.test(term)) return /\bevent[- ]driven\b/i.test(text);
  return false;
}

export function getTaxonomyForRole(targetRole: string): { label: string; skills: string[] } {
  const role = targetRole.trim();
  if (role) {
    const matched = ROLE_TAXONOMY.find((t) => t.match.test(role));
    if (matched) return { label: matched.label, skills: matched.skills };
  }
  return {
    label: 'General Professional Baseline',
    skills: [
      'Stakeholder Management',
      'Cross-Functional',
      'OKRs',
      'KPIs',
      'SQL',
      'Excel',
      'Forecasting',
      'Budgeting',
      'Agile',
      'Mentorship',
      'Security',
      'Observability',
    ],
  };
}

const JD_STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'will', 'your',
  'our', 'are', 'you', 'they', 'their', 'about', 'into', 'over', 'such', 'more',
  'than', 'been', 'being', 'also', 'must', 'should', 'could', 'would', 'able',
  'years', 'year', 'experience', 'required', 'preferred', 'strong', 'proven',
  'ability', 'work', 'working', 'team', 'teams', 'role', 'position', 'company',
  'join', 'help', 'build', 'using', 'including', 'across', 'within', 'through',
  'based', 'skills', 'skill', 'knowledge', 'understanding', 'familiarity',
  'proficiency', 'proficient', 'demonstrated', 'excellent', 'great', 'good',
  'plus', 'bonus', 'minimum', 'degree', 'bachelor', 'master', 'bs', 'ms', 'ba',
  'equal', 'opportunity', 'employer', 'benefits', 'salary', 'remote', 'hybrid',
  'onsite', 'full', 'time', 'part', 'responsibilities', 'qualifications',
  'requirements', 'summary', 'description', 'overview', 'mission', 'values',
  'candidate', 'ideal', 'seeking', 'looking', 'who', 'what', 'when', 'where',
  'how', 'why', 'all', 'any', 'both', 'each', 'other', 'new', 'well', 'high',
  'fast', 'paced', 'dynamic', 'environment', 'deliver', 'drive', 'lead', 'manage',
  'support', 'ensure', 'develop', 'design', 'create', 'maintain', 'improve',
  'collaborate', 'partner', 'communicate', 'written', 'verbal', 'communication',
  'internal', 'external', 'multiple', 'various', 'complex', 'track', 'record',
  'production', 'hands', 'level', 'senior', 'junior', 'staff', 'principal',
  'manager', 'engineer', 'developer', 'analyst', 'specialist', 'director',
]);

const GENERIC_ACRONYMS = new Set([
  'US', 'UK', 'EU', 'CA', 'AU', 'IN', 'REMOTE', 'HYBRID', 'ONSITE', 'FTE',
  'PDF', 'DOC', 'FAQ', 'TBD', 'ETC', 'E.G', 'I.E', 'YES', 'NOT', 'THE', 'AND',
  'FOR', 'WITH', 'ARE', 'YOU', 'OUR', 'ALL', 'ANY', 'WHO', 'ONE', 'TWO',
  'USA', 'UTC', 'EST', 'PST', 'CST', 'GMT', 'AM', 'PM', 'HR', 'IT', 'JD',
  'II', 'III', 'IV', 'VI', 'TX', 'CA', 'NY', 'WA', 'FL', 'IL', 'MA', 'CO', 'GA',
]);

export function extractJdTerms(jobDescription: string): Array<{ term: string; importance: Priority }> {
  const terms: Array<{ term: string; importance: Priority }> = [];
  const seen = new Set<string>();
  const jdLower = jobDescription.toLowerCase();
  const jdLines = jobDescription.split(/\r?\n/);

  const isInRequiredLine = (rx: RegExp) =>
    jdLines.some((line) => /\b(required|must|strong|production|essential|core|minimum|mandatory)\b/i.test(line) && rx.test(line));

  const addTerm = (rawTerm: string, forcedHigh = false) => {
    const clean = rawTerm.replace(/^[\s.,;:()[\]"'/-]+|[\s.,;:()[\]"'/-]+$/g, '').trim();
    if (clean.length < 2 || clean.length > 36) return;
    const key = clean.toLowerCase();
    if (seen.has(key) || JD_STOPWORDS.has(key)) return;
    const rx = buildTermRegex(clean);
    const matches = jdLower.match(new RegExp(rx.source, 'gi'));
    if (!matches || matches.length === 0) return;
    seen.add(key);
    const importance: Priority =
      forcedHigh || matches.length >= 2 || isInRequiredLine(rx) ? 'high' : 'medium';
    terms.push({ term: clean, importance });
  };

  // 1. Known cross-industry technical & domain keywords
  for (const term of KNOWN_TECHNICAL_AND_DOMAIN_TERMS) {
    const rx = buildTermRegex(term);
    if (rx.test(jdLower)) {
      const canonical = term.toLowerCase() === 'rest api' ? 'REST APIs' : term;
      addTerm(canonical);
    }
  }

  // 2. Dynamic acronyms / certifications / standards / hyphenated tools (e.g., PE, PMP, CPA, HIPAA, HEC-RAS, NPDES, SAP, CI/CD)
  const acronymMatches = jobDescription.match(/\b[A-Z][A-Z0-9&/+]*(?:-[A-Z0-9&/+]+)*\b/g) ?? [];
  for (const rawAc of acronymMatches) {
    const ac = rawAc.replace(/^[-/+]+|[-/+]+$/g, '');
    if (ac.length < 2 || ac.length > 14) continue;
    if (GENERIC_ACRONYMS.has(ac.toUpperCase())) continue;
    if (/^\d+$/.test(ac)) continue;
    // Skip normal capitalized words (only all-caps acronyms/codes pass here)
    if (/[a-z]/.test(ac)) continue;
    addTerm(ac, true);
  }

  // 3. Dynamic CamelCase / Proper-noun tool names (e.g., AutoCAD, HubSpot, QuickBooks, LangChain, DocuSign, Workday)
  const toolMatches = jobDescription.match(/\b[A-Z][a-z]+[A-Z][A-Za-z0-9]*\b/g) ?? [];
  for (const tool of toolMatches) {
    addTerm(tool);
  }

  // 3b. Dynamic mid-sentence capitalized proper nouns / software tools (e.g., Revit, Figma, Epic, SolidWorks, Primavera, SketchUp)
  const properNounSkip = new Set([
    'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
    'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august',
    'september', 'october', 'november', 'december', 'active', 'deep', 'strong',
    'preferred', 'required', 'plus', 'bonus', 'minimum', 'senior', 'junior',
    'lead', 'staff', 'principal', 'director', 'manager', 'engineer', 'analyst',
    'bachelor', 'master', 'degree', 'united', 'states', 'english', 'spanish',
  ]);
  for (const line of jdLines) {
    const stripped = line.replace(/^[\s•\-*]+/, '').trim();
    // Only scan words after a lowercase/comma/conjunction/number so sentence starters aren't treated as tools
    const midMatches = stripped.matchAll(/(?:[a-z0-9,)]|\band\b|\bor\b|\bwith\b|\bin\b|\busing\b)\s+([A-Z][a-z]{2,20})\b/g);
    for (const m of midMatches) {
      const candidate = m[1];
      if (!candidate) continue;
      const lower = candidate.toLowerCase();
      if (JD_STOPWORDS.has(lower) || properNounSkip.has(lower)) continue;
      addTerm(candidate);
    }
  }

  // 4. If few structured terms were found (e.g., non-tech/operations/healthcare JD),
  // extract frequent meaningful words & two-word phrases from requirement lines
  if (terms.length < 10) {
    const phraseCounts = new Map<string, number>();
    const sourceLines = jdLines.filter((l) =>
      /^[\s•\-*]/.test(l) || /\b(required|must|experience|knowledge|proficient|skills?|tools?)\b/i.test(l)
    );
    const textPool = sourceLines.length > 0 ? sourceLines.join('\n') : jobDescription;
    const words = textPool
      .toLowerCase()
      .split(/[^a-z0-9+#.-]+/)
      .filter((w) => w.length >= 4 && !JD_STOPWORDS.has(w) && !/^\d+$/.test(w));

    for (const w of words) {
      if (seen.has(w)) continue;
      phraseCounts.set(w, (phraseCounts.get(w) ?? 0) + 1);
    }

    const sortedWords = Array.from(phraseCounts.entries())
      .filter(([, count]) => count >= 2 || terms.length < 5)
      .sort((a, b) => b[1] - a[1]);

    for (const [word, count] of sortedWords) {
      if (terms.length >= 16) break;
      const titled = word.charAt(0).toUpperCase() + word.slice(1);
      addTerm(titled, count >= 3);
    }
  }

  // Drop shorter terms that are fully contained inside a more specific extracted term
  const deduped = terms.filter((candidate) => {
    const cLower = candidate.term.toLowerCase();
    return !terms.some((other) => {
      const oLower = other.term.toLowerCase();
      return oLower.length > cLower.length && new RegExp(`\\b${escapeRegex(cLower)}\\b`, 'i').test(oLower);
    });
  });

  // Sort high-priority terms first
  const rank: Record<Priority, number> = { high: 0, medium: 1, low: 2 };
  return deduped.sort((a, b) => rank[a.importance] - rank[b.importance]).slice(0, 24);
}

export function matchKeywords(
  parsed: ParsedResume,
  targetRole: string,
  jobDescription: string
): JdMatchAnalysis {
  const experienceText = [
    ...parsed.sections.experience,
    ...parsed.sections.summary,
    ...parsed.sections.other,
  ].join('\n');
  const skillsText = [
    ...parsed.sections.skills,
    ...parsed.sections.certifications,
  ].join('\n');

  const trimmedJd = jobDescription.trim();
  const jdTerms = trimmedJd.length >= 30 ? extractJdTerms(trimmedJd) : [];

  const usingJd = jdTerms.length >= 3;
  const taxonomy = getTaxonomyForRole(targetRole);

  const targets: Array<{ term: string; source: 'jd' | 'taxonomy'; importance: Priority }> = usingJd
    ? jdTerms.map((t) => ({ term: t.term, source: 'jd', importance: t.importance }))
    : taxonomy.skills.slice(0, 14).map((skill, idx) => ({
        term: skill,
        source: 'taxonomy',
        importance: idx < 6 ? 'high' : 'medium',
      }));

  const items: KeywordMatchItem[] = [];
  const experienceBacked: string[] = [];
  const skillsOnly: string[] = [];
  const missingHighPriority: string[] = [];
  const missingOther: string[] = [];

  for (const t of targets) {
    const inExp = termAppearsIn(t.term, experienceText);
    const inSkills = termAppearsIn(t.term, skillsText);

    if (inExp) {
      items.push({ ...t, status: 'experience_backed' });
      experienceBacked.push(t.term);
    } else if (inSkills) {
      items.push({ ...t, status: 'skills_only' });
      skillsOnly.push(t.term);
    } else {
      items.push({ ...t, status: 'missing' });
      if (t.importance === 'high') missingHighPriority.push(t.term);
      else missingOther.push(t.term);
    }
  }

  // Weighted match: experience-backed = 1.0, skills-only = 0.55, missing = 0
  const total = Math.max(1, items.length);
  const weighted = experienceBacked.length * 1.0 + skillsOnly.length * 0.55;
  const matchPercentage = Math.round((weighted / total) * 100);

  return {
    mode: usingJd ? 'job_description' : 'role_taxonomy',
    sourceLabel: usingJd
      ? 'Pasted Job Description'
      : `Estimated ${taxonomy.label} (no JD provided)`,
    matchPercentage: Math.min(100, Math.max(0, matchPercentage)),
    experienceBacked,
    skillsOnly,
    missingHighPriority,
    missingOther,
    items,
  };
}
