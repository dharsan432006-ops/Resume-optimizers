import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  RefreshCw,
  Trash2,
  Wand2,
} from 'lucide-react';
import { api } from '../lib/api';
import type {
  CareerLevel,
  CountryMarket,
  Priority,
  ResumeRecord,
  RewriteSuggestion,
} from '../../shared/types';
import { RewritePanel, type RewriteTarget } from './RewritePanel';

interface ReportViewProps {
  resume: ResumeRecord;
  previousScore: number | null;
  onResumeUpdated: (next: ResumeRecord, prevScore: number | null, message: string) => void;
  onDeleted: () => void;
  onOpenRecoveryText: (text: string) => Promise<void>;
}

type ReportTab = 'overview' | 'keywords' | 'rules' | 'editor';

export function ReportView({
  resume,
  previousScore,
  onResumeUpdated,
  onDeleted,
  onOpenRecoveryText,
}: ReportViewProps) {
  const report = resume.latestReport;
  const [activeTab, setActiveTab] = useState<ReportTab>('overview');
  const [priorityFilter, setPriorityFilter] = useState<'all' | Priority>('all');
  const [rewriteTarget, setRewriteTarget] = useState<RewriteTarget | null>(null);

  const [workingText, setWorkingText] = useState(resume.workingText);
  const [targetRole, setTargetRole] = useState(resume.targetRole);
  const [careerLevel, setCareerLevel] = useState<CareerLevel>(resume.careerLevel);
  const [countryMarket, setCountryMarket] = useState<CountryMarket>(resume.countryMarket);
  const [jobDescription, setJobDescription] = useState(resume.jobDescription);
  const [recoveryText, setRecoveryText] = useState('');

  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');

  const scoreDelta =
    previousScore !== null && report ? report.totalScore - previousScore : null;

  const hasUnsavedEdits =
    workingText !== resume.workingText ||
    targetRole !== resume.targetRole ||
    careerLevel !== resume.careerLevel ||
    countryMarket !== resume.countryMarket ||
    jobDescription !== resume.jobDescription;

  const filteredFixes = useMemo(() => {
    if (!report) return [];
    if (priorityFilter === 'all') return report.fixFirst;
    return report.fixFirst.filter((f) => f.priority === priorityFilter);
  }, [report, priorityFilter]);

  if (!report) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-center">
        <p className="text-sm text-[var(--text-secondary)]">Report data is unavailable for this resume.</p>
      </div>
    );
  }

  async function handleRescore(overrideText?: string) {
    setBusy(true);
    setError('');
    try {
      const prev = report!.totalScore;
      const result = await api.rescoreResume(resume.id, {
        workingText: overrideText ?? workingText,
        targetRole,
        careerLevel,
        countryMarket,
        jobDescription,
      });
      setWorkingText(result.resume.workingText);
      const delta = (result.resume.latestReport?.totalScore ?? prev) - prev;
      const msg =
        delta > 0
          ? `Re-scored at ${result.resume.latestReport?.totalScore}/100 (+${delta} pts).`
          : delta < 0
            ? `Re-scored at ${result.resume.latestReport?.totalScore}/100 (${delta} pts).`
            : `Re-scored at ${result.resume.latestReport?.totalScore}/100 (no change).`;
      onResumeUpdated(result.resume, prev, result.clonedFromSample ? `Saved editable draft. ${msg}` : msg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to re-score resume.');
    } finally {
      setBusy(false);
    }
  }

  async function handleApplyRewrite(
    originalText: string,
    finalText: string,
    _suggestion: RewriteSuggestion
  ) {
    const cleanOrig = originalText.trim();
    let updated = workingText;
    if (updated.includes(cleanOrig)) {
      updated = updated.replace(cleanOrig, finalText.trim());
    } else {
      // Fallback: match case-insensitively on bullet lines
      const lines = updated.split(/\r?\n/);
      const idx = lines.findIndex((l) => l.toLowerCase().includes(cleanOrig.slice(0, 32).toLowerCase()));
      if (idx >= 0) {
        const prefix = lines[idx].match(/^(?:[•\-–—*]\s*)/)?.[0] ?? '- ';
        lines[idx] = `${prefix}${finalText.trim()}`;
        updated = lines.join('\n');
      }
    }
    setWorkingText(updated);
    await handleRescore(updated);
  }

  async function handleDelete() {
    setBusy(true);
    setError('');
    try {
      await api.deleteResume(resume.id);
      onDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete resume.');
    } finally {
      setBusy(false);
      setConfirmDelete(false);
    }
  }

  const priorityTone = (p: Priority) =>
    p === 'high'
      ? 'text-[var(--err-text)]'
      : p === 'medium'
        ? 'text-[var(--warn-text)]'
        : 'text-[var(--text-secondary)]';

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      {/* Top report summary header */}
      <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-start">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--text-muted)]">
              <span>{resume.isSample ? 'Sample preview' : resume.originalFilename}</span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{resume.careerLevel} level</span>
              <span aria-hidden="true">·</span>
              <span>{resume.countryMarket} market</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {resume.parsed.layout.pageCount} {resume.parsed.layout.pageCount === 1 ? 'page' : 'pages'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">v{report.versionNumber}</span>
              {resume.expiresAt && !resume.isSample && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Guest copy auto-deletes in 24h</span>
                </>
              )}
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-3xl">
              {resume.title}
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-[var(--text-secondary)]">
              Deterministic rubric across 34 rules · Matched against{' '}
              <span className="font-medium text-[var(--text-primary)]">{report.jdMatch.sourceLabel}</span>
            </p>
          </div>

          <div className="flex shrink-0 items-baseline gap-4 border-t border-[var(--border-hairline)] pt-4 lg:border-t-0 lg:border-l lg:pl-8 lg:pt-0">
            <div>
              <div className="text-xs font-medium text-[var(--text-muted)]">Total score</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span
                  data-testid="total-score"
                  className="font-mono text-5xl font-semibold tracking-tight text-[var(--text-primary)] tabular-nums"
                >
                  {report.totalScore}
                </span>
                <span className="font-mono text-sm text-[var(--text-muted)] tabular-nums">/ 100</span>
              </div>
              {scoreDelta !== null && scoreDelta !== 0 && (
                <div
                  className={`mt-1 font-mono text-xs font-medium tabular-nums ${
                    scoreDelta > 0 ? 'text-[var(--ok-text)]' : 'text-[var(--err-text)]'
                  }`}
                >
                  {scoreDelta > 0 ? `+${scoreDelta}` : scoreDelta} pts since last score
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 5 category score bars */}
        <div className="mt-7 grid grid-cols-1 gap-4 border-t border-[var(--border-hairline)] pt-6 sm:grid-cols-2 lg:grid-cols-5">
          {report.categoryScores.map((cat) => (
            <div key={cat.category}>
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--text-primary)]">{cat.label}</span>
                <span className="font-mono text-[var(--text-secondary)] tabular-nums">
                  {cat.earnedPoints}/{cat.maxPoints}
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                <div
                  className="h-full rounded-full bg-[var(--accent)] transition-transform duration-300 origin-left"
                  style={{ width: `${Math.max(4, cat.percentage)}%` }}
                />
              </div>
              <div className="mt-1.5 text-[11px] text-[var(--text-muted)] tabular-nums">
                {cat.passedRules} of {cat.totalRules} rules passed
              </div>
            </div>
          ))}
        </div>

        {/* Primary actions */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleRescore()}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" />
              {hasUnsavedEdits ? 'Re-score changes' : 'Re-score'}
            </button>
            <a
              href={api.exportUrl(resume.id, 'docx')}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export DOCX
            </a>
            <a
              href={api.exportUrl(resume.id, 'pdf')}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export PDF
            </a>
          </div>

          {!resume.isSample && (
            <div className="flex items-center gap-2">
              {confirmDelete ? (
                <>
                  <span className="text-xs text-[var(--err-text)]">Delete permanently?</span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDelete()}
                    className="rounded-md bg-[var(--err-text)] px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                  >
                    Confirm delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-md border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] cursor-pointer"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--err-bg)] hover:text-[var(--err-text)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Delete copy
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="mt-5 rounded-md border border-[var(--err-border)] bg-[var(--err-bg)] px-4 py-3 text-sm text-[var(--err-text)]"
        >
          {error}
        </div>
      )}

      {/* Scanned PDF Recovery Banner */}
      {resume.parsed.layout.isScannedPdf && (
        <section className="mt-6 rounded-lg border border-[var(--warn-border)] bg-[var(--warn-bg)] p-6">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--warn-text)]" aria-hidden="true" />
            <div className="flex-1">
              <h2 className="font-sans text-base font-semibold text-[var(--warn-text)]">
                Scanned or image-only PDF detected
              </h2>
              <p className="mt-1 text-sm text-[var(--text-primary)]">
                This file contains fewer than 80 selectable characters, so most ATS systems cannot read it. Re-export directly from Word or Google Docs, run OCR, or paste your resume text below to recover your diagnostic immediately.
              </p>
              <textarea
                rows={4}
                value={recoveryText}
                onChange={(e) => setRecoveryText(e.target.value)}
                placeholder="Paste selectable text from your resume here..."
                aria-label="Paste resume text to recover from scanned PDF"
                className="mt-3 w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm text-[var(--text-primary)]"
              />
              <button
                type="button"
                disabled={recoveryText.trim().length < 40 || busy}
                onClick={() => void onOpenRecoveryText(recoveryText)}
                className="mt-3 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--accent-ink)] disabled:opacity-50 cursor-pointer"
              >
                Analyze pasted text
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Layout flags summary (plain unboxed text) */}
      {(resume.parsed.layout.isMultiColumn ||
        resume.parsed.layout.hasTables ||
        resume.parsed.layout.hasTextBoxesOrDrawings ||
        resume.parsed.layout.contactInHeaderFooterOnly) && (
        <div className="mt-5 rounded-md border border-[var(--warn-border)] bg-[var(--warn-bg)] px-4 py-3 text-sm text-[var(--warn-text)]">
          <span className="font-semibold">Layout warnings:</span>{' '}
          {[
            resume.parsed.layout.isMultiColumn
              ? `${resume.parsed.layout.columnClusterCount}-column layout`
              : '',
            resume.parsed.layout.hasTables ? 'embedded tables' : '',
            resume.parsed.layout.hasTextBoxesOrDrawings ? 'text boxes / drawings' : '',
            resume.parsed.layout.contactInHeaderFooterOnly
              ? 'contact details trapped in DOCX header/footer'
              : '',
          ]
            .filter(Boolean)
            .join(' · ')}
          . Download the single-column DOCX or PDF export above to flatten automatically.
        </div>
      )}

      {/* Direct JD Paste & Audit Banner when no Job Description was supplied */}
      {report.jdMatch.mode !== 'job_description' ? (
        <section className="mt-6 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                Paste a job description for exact keyword scoring
              </h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Every job posting asks for different skills. Right now, Keywords &amp; JD ({report.categoryScores.find((c) => c.category === 'Keywords')?.earnedPoints ?? 0}/20) is an estimated baseline using{' '}
                <span className="font-medium text-[var(--text-primary)]">{report.jdMatch.sourceLabel.replace(/^Estimated\s+|\s*\(no JD provided\)$/gi, '')}</span>.
              </p>
            </div>
          </div>
          <label htmlFor="inline-jd-input" className="sr-only">
            Paste job description to run JD-based audit
          </label>
          <textarea
            id="inline-jd-input"
            rows={4}
            value={jobDescription}
            onChange={(e) => setJobDescription(e.target.value)}
            placeholder="Paste the full job description (requirements, tools, responsibilities) here..."
            className="mt-3.5 w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm leading-relaxed text-[var(--text-primary)]"
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[var(--text-muted)]">
              ProofLine extracts required terms directly from the pasted posting and checks Experience vs. Skills-only proof.
            </span>
            <button
              type="button"
              disabled={busy || jobDescription.trim().length < 30}
              onClick={() => void handleRescore()}
              className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              {busy ? 'Auditing...' : 'Audit against this JD'}
            </button>
          </div>
        </section>
      ) : (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 text-sm">
          <span className="text-[var(--text-secondary)]">
            <span className="font-semibold text-[var(--text-primary)]">Audited against your Job Description</span>
            <span className="mx-2 text-[var(--text-muted)]" aria-hidden="true">·</span>
            <span className="font-mono text-xs tabular-nums">{report.jdMatch.items.length}</span> keywords extracted ({report.jdMatch.experienceBacked.length} proven in Experience, {report.jdMatch.skillsOnly.length} Skills-only, {report.jdMatch.missingHighPriority.length + report.jdMatch.missingOther.length} missing)
          </span>
          <button
            type="button"
            onClick={() => {
              setActiveTab('keywords');
              document.getElementById('report-tabs')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer whitespace-nowrap"
          >
            Edit JD &amp; view matrix
          </button>
        </div>
      )}

      {/* Segmented Workspace Tabs */}
      <div
        id="report-tabs"
        className="mt-8 flex gap-1 overflow-x-auto border-b border-[var(--border-hairline)] scroll-mt-20"
        role="tablist"
        aria-label="Diagnostic report sections"
      >
        {[
          { id: 'overview', label: `Fixes & Wins (${report.fixFirst.length})` },
          { id: 'keywords', label: `Keywords & JD (${report.jdMatch.matchPercentage}%)` },
          { id: 'rules', label: 'All 34 Rules' },
          { id: 'editor', label: 'Edit & Sections' },
        ].map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id as ReportTab)}
              className={`whitespace-nowrap shrink-0 border-b-2 px-4 py-3 text-sm font-medium cursor-pointer ${
                active
                  ? 'border-[var(--accent)] text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Overview — What to Fix First + What Works */}
      {activeTab === 'overview' && (
        <div className="mt-7 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                What to fix first
              </h2>
              <div className="flex gap-1 rounded-md bg-[var(--bg-subtle)] p-1" role="group" aria-label="Filter fixes by priority">
                {(['all', 'high', 'medium', 'low'] as const).map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setPriorityFilter(level)}
                    className={`rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors cursor-pointer ${
                      priorityFilter === level
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {level}
                  </button>
                ))}
              </div>
            </div>

            {filteredFixes.length === 0 ? (
              <div className="mt-4 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-secondary)]">
                No {priorityFilter === 'all' ? '' : `${priorityFilter}-priority `}issues remaining in this view.
              </div>
            ) : (
              <ol className="mt-4 divide-y divide-[var(--border-hairline)] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
                {filteredFixes.map((item, idx) => (
                  <li key={`${item.ruleId}-${idx}`} className="p-5 sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                          <span className={`font-semibold capitalize ${priorityTone(item.priority)}`}>
                            {item.priority} priority
                          </span>
                          <span className="text-[var(--text-muted)]" aria-hidden="true">·</span>
                          <span className="text-[var(--text-muted)]">{item.category}</span>
                          <span className="text-[var(--text-muted)]" aria-hidden="true">·</span>
                          <span className="text-[var(--text-muted)]">{item.section}</span>
                          <span className="text-[var(--text-muted)]" aria-hidden="true">·</span>
                          <span className="font-mono text-[var(--text-muted)] tabular-nums">-{item.pointsLost} pts</span>
                        </div>
                        <h3 className="mt-1.5 font-sans text-base font-semibold text-[var(--text-primary)]">
                          {item.ruleName}
                        </h3>
                      </div>

                      {item.rewriteEligible && (
                        <button
                          type="button"
                          onClick={() =>
                            setRewriteTarget({
                              ruleId: item.ruleId,
                              ruleName: item.ruleName,
                              originalText: item.lineText,
                            })
                          }
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--accent-soft)] hover:border-[var(--accent)] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Wand2 className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                          Rewrite line
                        </button>
                      )}
                    </div>

                    <p className="mt-3 rounded bg-[var(--bg-subtle)] px-3.5 py-2.5 font-mono text-xs leading-relaxed text-[var(--text-primary)]">
                      “{item.lineText}”
                    </p>

                    <div className="mt-3.5 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                      <div>
                        <span className="text-xs font-semibold text-[var(--text-muted)]">Why it matters</span>
                        <p className="mt-1 leading-relaxed text-[var(--text-secondary)]">{item.whyItMatters}</p>
                      </div>
                      <div>
                        <span className="text-xs font-semibold text-[var(--text-muted)]">How to fix</span>
                        <p className="mt-1 leading-relaxed text-[var(--text-secondary)]">{item.howToFix}</p>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {/* Right rail: What works */}
          <aside className="lg:col-span-4">
            <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
              What works
            </h2>
            <ul className="mt-4 divide-y divide-[var(--border-hairline)] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
              {report.whatWorks.length === 0 ? (
                <li className="p-5 text-sm text-[var(--text-secondary)]">
                  Fix the top items on the left to unlock passing checks here.
                </li>
              ) : (
                report.whatWorks.map((w) => (
                  <li key={w.ruleId} className="p-4">
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ok-text)]" aria-hidden="true" />
                      <div>
                        <div className="text-sm font-semibold text-[var(--text-primary)]">{w.title}</div>
                        <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">{w.detail}</p>
                      </div>
                    </div>
                  </li>
                ))
              )}
            </ul>
          </aside>
        </div>
      )}

      {/* TAB 2: Keywords & JD Match */}
      {activeTab === 'keywords' && (
        <div className="mt-7 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-6">
            <div className="flex items-baseline justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
              <div>
                <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                  Keyword coverage matrix
                </h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  {report.jdMatch.mode === 'job_description'
                    ? 'Extracted from your target job description.'
                    : `No job description pasted — using ${report.jdMatch.sourceLabel}.`}
                </p>
              </div>
              <span className="font-mono text-2xl font-semibold text-[var(--accent)] tabular-nums">
                {report.jdMatch.matchPercentage}%
              </span>
            </div>

            <div className="overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-secondary)]">
                  <tr>
                    <th className="px-4 py-3">Term</th>
                    <th className="px-4 py-3">Priority</th>
                    <th className="px-4 py-3">Evidence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {report.jdMatch.items.map((item) => (
                    <tr key={item.term}>
                      <td className="px-4 py-3 font-medium text-[var(--text-primary)]">{item.term}</td>
                      <td className={`px-4 py-3 text-xs font-medium capitalize ${priorityTone(item.importance)}`}>
                        {item.importance}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {item.status === 'experience_backed' ? (
                          <span className="font-medium text-[var(--ok-text)]">Backed in Experience</span>
                        ) : item.status === 'skills_only' ? (
                          <span className="font-medium text-[var(--warn-text)]">Skills section only</span>
                        ) : (
                          <span className="font-medium text-[var(--err-text)]">Missing</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
              <h3 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                Update targeting &amp; JD
              </h3>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Changing role, level, market, or job description recalculates all 34 rules immediately.
              </p>
              <div className="mt-4 space-y-3.5">
                <div>
                  <label htmlFor="report-target-role" className="block text-xs font-medium text-[var(--text-secondary)]">
                    Target role
                  </label>
                  <input
                    id="report-target-role"
                    type="text"
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="report-level" className="block text-xs font-medium text-[var(--text-secondary)]">
                      Career level
                    </label>
                    <select
                      id="report-level"
                      value={careerLevel}
                      onChange={(e) => setCareerLevel(e.target.value as CareerLevel)}
                      className="mt-1 w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
                    >
                      <option value="entry">Entry</option>
                      <option value="mid">Mid</option>
                      <option value="senior">Senior</option>
                      <option value="executive">Executive</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="report-market" className="block text-xs font-medium text-[var(--text-secondary)]">
                      Market
                    </label>
                    <select
                      id="report-market"
                      value={countryMarket}
                      onChange={(e) => setCountryMarket(e.target.value as CountryMarket)}
                      className="mt-1 w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
                    >
                      <option value="GLOBAL">Global</option>
                      <option value="US">US</option>
                      <option value="UK">UK</option>
                      <option value="CA">CA</option>
                      <option value="AU">AU</option>
                      <option value="EU">EU</option>
                      <option value="IN">IN</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="report-jd" className="block text-xs font-medium text-[var(--text-secondary)]">
                    Job description
                  </label>
                  <textarea
                    id="report-jd"
                    rows={7}
                    value={jobDescription}
                    onChange={(e) => setJobDescription(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm leading-relaxed text-[var(--text-primary)]"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRescore()}
                  className="w-full rounded-md bg-[var(--accent)] px-4 py-2.5 text-sm font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {busy ? 'Recalculating...' : 'Apply targeting & re-score'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: All 34 Deterministic Rules */}
      {activeTab === 'rules' && (
        <div className="mt-7 overflow-x-auto rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Rule</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Finding</th>
                <th className="px-4 py-3 text-right">Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {report.ruleResults.map((rule) => (
                <tr key={rule.id} className="hover:bg-[var(--bg-subtle)]/40">
                  <td className="px-4 py-3 font-mono text-xs text-[var(--text-muted)] whitespace-nowrap">
                    {rule.id}
                  </td>
                  <td className="px-4 py-3 font-medium text-[var(--text-primary)] whitespace-nowrap">
                    {rule.name}
                  </td>
                  <td className="px-4 py-3 text-xs text-[var(--text-secondary)] whitespace-nowrap">
                    {rule.category}
                  </td>
                  <td className="px-4 py-3 text-xs text-[var(--text-secondary)]">
                    {rule.summary}
                  </td>
                  <td
                    className={`px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${
                      rule.earnedPoints === rule.maxPoints
                        ? 'text-[var(--ok-text)]'
                        : rule.earnedPoints === 0
                          ? 'text-[var(--err-text)]'
                          : 'text-[var(--warn-text)]'
                    }`}
                  >
                    {rule.earnedPoints}/{rule.maxPoints}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 4: Working Resume Editor & Parsed Sections */}
      {activeTab === 'editor' && (
        <div className="mt-7 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="working-resume-editor" className="font-display text-xl font-semibold text-[var(--text-primary)]">
                Working resume
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRescore()}
                className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {busy ? 'Scoring...' : 'Save & re-score'}
              </button>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Edits here feed directly into live re-scoring and clean single-column DOCX/PDF exports.
            </p>
            <textarea
              id="working-resume-editor"
              rows={22}
              value={workingText}
              onChange={(e) => setWorkingText(e.target.value)}
              className="mt-3 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 font-mono text-xs leading-relaxed text-[var(--text-primary)]"
            />
          </div>

          <aside className="lg:col-span-5">
            <h3 className="font-display text-xl font-semibold text-[var(--text-primary)]">
              Parsed sections
            </h3>
            <div className="mt-3 space-y-3">
              {(
                [
                  ['Contact', resume.parsed.sections.contact],
                  ['Summary', resume.parsed.sections.summary],
                  ['Experience', resume.parsed.sections.experience],
                  ['Education', resume.parsed.sections.education],
                  ['Skills', resume.parsed.sections.skills],
                  ['Certifications', resume.parsed.sections.certifications],
                ] as const
              ).map(([label, lines]) => (
                <div key={label} className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--text-primary)]">{label}</span>
                    <span className="font-mono text-[var(--text-muted)] tabular-nums">{lines.length} line(s)</span>
                  </div>
                  {lines.length > 0 ? (
                    <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {lines.join(' · ')}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-[var(--text-muted)]">Not detected</p>
                  )}
                </div>
              ))}
            </div>
          </aside>
        </div>
      )}

      <RewritePanel
        resumeId={resume.id}
        target={rewriteTarget}
        targetRole={targetRole}
        careerLevel={careerLevel}
        onClose={() => setRewriteTarget(null)}
        onApplyLine={handleApplyRewrite}
      />
    </div>
  );
}
