interface MethodologyViewProps {
  onStartAnalyze: () => void;
}

const RULE_GROUPS = [
  {
    category: 'Impact',
    points: 28,
    rules: [
      ['IMP-01', 'Strong action verbs', '4', 'Start bullets with concrete verbs instead of duty phrases.'],
      ['IMP-02', 'Quantified outcomes', '5', 'Back up impact with %, currency, time saved, or scale.'],
      ['IMP-03', 'Achievements over duties', '4', 'Focus on what changed rather than job descriptions.'],
      ['IMP-04', 'Metric diversity', '3', 'Combine multiple metric types across experience.'],
      ['IMP-05', 'Avoid vague quantifiers', '3', 'Flag filler words like "various" or "several".'],
      ['IMP-06', 'Quantified lead bullet', '4', 'Lead your latest role with a strong measured win.'],
      ['IMP-07', 'Active voice dominance', '3', 'Keep ownership direct and unambiguous.'],
      ['IMP-08', 'Zero first-person pronouns', '2', 'Eliminate I, my, me, we, and our.'],
    ],
  },
  {
    category: 'Level & Scope',
    points: 16,
    rules: [
      ['LVL-01', 'Career progression signals', '3', 'Show clear titles and promotions over time.'],
      ['LVL-02', 'Leadership & mentoring scope', '3', 'Scaled to entry, mid, senior, or executive level.'],
      ['LVL-03', 'Ownership verbs', '3', 'Use Architected, Led, Owned, Launched where true.'],
      ['LVL-04', 'Scale, budget, or reach', '3', 'Anchor percentages in users, revenue, or volume.'],
      ['LVL-05', 'Summary length & focus', '2', 'Concise word count tailored to career level.'],
      ['LVL-06', 'Cross-functional collaboration', '2', 'Show alignment across stakeholder functions.'],
    ],
  },
  {
    category: 'Keywords & JD Match',
    points: 20,
    rules: [
      ['KEY-01', 'Target role title alignment', '3', 'Echo accurate role terminology naturally.'],
      ['KEY-02', 'Hard-skill coverage', '5', 'Match against target JD or role taxonomy baseline.'],
      ['KEY-03', 'Structured Skills section', '3', 'Clear comma-separated list for parser extraction.'],
      ['KEY-04', 'Skills proven in Experience', '4', 'Distinguish Experience-backed from Skills-only terms.'],
      ['KEY-05', 'Market & locale conventions', '2', 'Flag DOB or marital status for US/UK/CA/AU markets.'],
      ['KEY-06', 'Low high-priority gaps', '3', 'Keep missing required keywords to two or fewer.'],
    ],
  },
  {
    category: 'ATS Compatibility',
    points: 18,
    rules: [
      ['ATS-01', 'Selectable text layer', '4', 'Fail scanned or image-only PDFs automatically.'],
      ['ATS-02', 'Single-column layout', '3', 'Detect multi-column x-coordinate clusters and DOCX cols.'],
      ['ATS-03', 'Standard section headings', '3', 'Require recognizable labels like Experience and Skills.'],
      ['ATS-04', 'Body contact completeness', '3', 'Detect email/phone trapped in DOCX headers/footers.'],
      ['ATS-05', 'No tables or text boxes', '2', 'Flag XML tables, floating drawings, and text boxes.'],
      ['ATS-06', 'Page count density', '2', 'Target 1–2 pages (up to 3 for executive).'],
      ['ATS-07', 'Safe bullet glyphs', '1', 'Avoid icon-font bullets and private-use glyphs.'],
    ],
  },
  {
    category: 'Writing & Polish',
    points: 18,
    rules: [
      ['WRT-01', 'Concise bullet length', '3', 'Keep bullets inside the 10–28 word scan window.'],
      ['WRT-02', 'Verb tense consistency', '3', 'Past tense consistently for completed positions.'],
      ['WRT-03', 'Date format consistency', '3', 'Use a single date format across roles and education.'],
      ['WRT-04', 'Zero buzzword clichés', '3', 'Strip empty self-descriptions like "team player".'],
      ['WRT-05', 'Opening verb diversity', '2', 'Avoid repeating the same opener 3+ times.'],
      ['WRT-06', 'Typos & punctuation consistency', '2', 'Catch common typos and trailing-period drift.'],
      ['WRT-07', 'Reverse-chronological order', '2', 'List newest positions first.'],
    ],
  },
];

export function MethodologyView({ onStartAnalyze }: MethodologyViewProps) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-12">
      <div className="max-w-2xl">
        <p className="text-xs font-medium text-[var(--text-muted)]">Scoring methodology · v1.0.0</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-4xl">
          34 deterministic rules. 100 exact points.
        </h1>
        <p className="mt-3 text-base leading-relaxed text-[var(--text-secondary)]">
          Scores are never computed by a language model. Uploading the same document with the same targeting always produces the exact same breakdown.
        </p>
      </div>

      <div className="mt-10 space-y-10">
        {RULE_GROUPS.map((group) => (
          <section key={group.category}>
            <div className="flex items-baseline justify-between border-b border-[var(--border-strong)] pb-2">
              <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                {group.category}
              </h2>
              <span className="font-mono text-sm font-semibold text-[var(--accent)] tabular-nums">
                {group.points} pts · {group.rules.length} rules
              </span>
            </div>
            <div className="mt-3 divide-y divide-[var(--border-hairline)]">
              {group.rules.map(([id, name, pts, desc]) => (
                <div key={id} className="grid grid-cols-1 gap-2 py-3 sm:grid-cols-12 sm:items-baseline">
                  <div className="font-mono text-xs text-[var(--text-muted)] sm:col-span-2">{id}</div>
                  <div className="text-sm font-semibold text-[var(--text-primary)] sm:col-span-4">{name}</div>
                  <div className="text-sm text-[var(--text-secondary)] sm:col-span-5">{desc}</div>
                  <div className="font-mono text-xs text-[var(--text-muted)] tabular-nums sm:col-span-1 sm:text-right">
                    {pts}p
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>

      <div className="mt-12 border-t border-[var(--border-hairline)] pt-8 flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-xl text-sm text-[var(--text-secondary)]">
          AI is strictly isolated to optional line rewrites, wrapped in <span className="font-mono text-xs">&lt;untrusted_resume_data&gt;</span> delimiters, run with zero-retention flags, and checked by a deterministic post-LLM number guardrail.
        </p>
        <button
          type="button"
          onClick={onStartAnalyze}
          className="rounded-md bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer whitespace-nowrap"
        >
          Audit a resume
        </button>
      </div>
    </div>
  );
}
