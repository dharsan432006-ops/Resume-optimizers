import { useRef, useState, type DragEvent, type FormEvent } from 'react';
import { ArrowRight, FileText, Lock, Upload } from 'lucide-react';
import type { CareerLevel, CountryMarket } from '../../shared/types';

interface LandingViewProps {
  onUploadFile: (params: {
    file: File;
    targetRole: string;
    careerLevel: CareerLevel;
    countryMarket: CountryMarket;
    jobDescription: string;
  }) => Promise<void>;
  onSubmitText: (params: {
    text: string;
    targetRole: string;
    careerLevel: CareerLevel;
    countryMarket: CountryMarket;
    jobDescription: string;
  }) => Promise<void>;
  onViewSample: () => Promise<void>;
  onOpenMethodology: () => void;
  busy: boolean;
  error: string;
  onClearError: () => void;
}

const MAX_BYTES = 2 * 1024 * 1024;

export function LandingView({
  onUploadFile,
  onSubmitText,
  onViewSample,
  onOpenMethodology,
  busy,
  error,
  onClearError,
}: LandingViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [localError, setLocalError] = useState('');
  const [mode, setMode] = useState<'upload' | 'paste'>('upload');
  const [pastedText, setPastedText] = useState('');

  const [targetRole, setTargetRole] = useState('');
  const [careerLevel, setCareerLevel] = useState<CareerLevel>('mid');
  const [countryMarket, setCountryMarket] = useState<CountryMarket>('GLOBAL');
  const [jobDescription, setJobDescription] = useState('');
  const hasJd = jobDescription.trim().length >= 30;
  const jdWordCount = jobDescription.trim() ? jobDescription.trim().split(/\s+/).length : 0;

  const activeError = localError || error;

  function validateAndStageFile(file: File | undefined) {
    setLocalError('');
    onClearError();
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.pdf') && !lower.endsWith('.docx')) {
      setSelectedFile(null);
      setLocalError('Choose a real PDF or DOCX file. Legacy .doc, images, and other formats are rejected.');
      return;
    }
    if (file.size === 0) {
      setSelectedFile(null);
      setLocalError('The selected file is empty.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setSelectedFile(null);
      setLocalError('File exceeds the 2 MB maximum limit. Export a smaller PDF or DOCX and try again.');
      return;
    }
    setSelectedFile(file);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    validateAndStageFile(e.dataTransfer.files?.[0]);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError('');
    onClearError();
    if (mode === 'paste') {
      if (pastedText.trim().length < 40) {
        setLocalError('Paste at least a few lines of resume text to run the 34-rule audit.');
        return;
      }
      await onSubmitText({
        text: pastedText,
        targetRole,
        careerLevel,
        countryMarket,
        jobDescription,
      });
      return;
    }

    if (!selectedFile) {
      setLocalError('Select or drop a PDF or DOCX resume (max 2 MB) to analyze.');
      return;
    }
    await onUploadFile({
      file: selectedFile,
      targetRole,
      careerLevel,
      countryMarket,
      jobDescription,
    });
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-16">
      {/* Editorial split hero */}
      <section className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-6 lg:pt-4">
          <p className="text-xs font-medium tracking-wide text-[var(--text-muted)]">
            34 deterministic rules · Zero-fabrication rewrites · ATS-safe export
          </p>
          <h1 className="mt-4 font-display text-[clamp(2.25rem,4.3vw,3.5rem)] font-semibold leading-[1.08] tracking-tight text-[var(--text-primary)]">
            Every weak line exposed. Every claim kept true.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-[var(--text-secondary)]">
            ProofLine audits your resume with repeatable, rule-based scoring out of 100 across Impact, Level, Keywords, ATS readability, and Writing. When metrics are missing, our editor asks instead of inventing numbers.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              type="button"
              disabled={busy}
              onClick={() => void onViewSample()}
              className="inline-flex items-center gap-2 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 py-2.5 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              View sample report
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onOpenMethodology}
              className="text-sm font-medium text-[var(--text-secondary)] underline underline-offset-4 hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
            >
              Inspect all 34 scoring rules
            </button>
          </div>

          {/* Privacy promise */}
          <div className="mt-10 border-t border-[var(--border-hairline)] pt-5">
            <div className="flex items-start gap-3">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
              <div className="text-sm leading-relaxed text-[var(--text-secondary)]">
                <span className="font-semibold text-[var(--text-primary)]">Privacy promise.</span>{' '}
                Uploads are encrypted at rest, checked by true file signature, never used to train models, deletable instantly on request, and automatically purged after 24 hours for guests.
              </div>
            </div>
          </div>
        </div>

        {/* Interactive Upload Workbench Card */}
        <div className="lg:col-span-6">
          <form
            onSubmit={handleSubmit}
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-7"
          >
            <div className="flex items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
              <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                Audit your resume
              </h2>
              <div className="flex gap-1 rounded-md bg-[var(--bg-subtle)] p-1" role="tablist" aria-label="Input mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'upload'}
                  onClick={() => { setMode('upload'); setLocalError(''); onClearError(); }}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    mode === 'upload'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Upload file
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'paste'}
                  onClick={() => { setMode('paste'); setLocalError(''); onClearError(); }}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    mode === 'paste'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Paste text
                </button>
              </div>
            </div>

            {activeError && (
              <div
                role="alert"
                className="mt-4 rounded-md border border-[var(--err-border)] bg-[var(--err-bg)] px-4 py-3 text-sm text-[var(--err-text)]"
              >
                {activeError}
              </div>
            )}

            {mode === 'upload' ? (
              <div className="mt-5">
                <input
                  ref={fileInputRef}
                  id="resume-file-input"
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={(e) => validateAndStageFile(e.target.files?.[0])}
                  className="sr-only"
                />
                <div
                  onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={handleDrop}
                  className={`rounded-md border border-dashed p-7 text-center transition-colors ${
                    dragging
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-strong)] bg-[var(--bg-subtle)]/60'
                  }`}
                >
                  {selectedFile ? (
                    <div className="space-y-2">
                      <FileText className="mx-auto h-7 w-7 text-[var(--accent)]" aria-hidden="true" />
                      <p className="text-sm font-semibold text-[var(--text-primary)] break-all">
                        {selectedFile.name}
                      </p>
                      <p className="font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                        {(selectedFile.size / 1024).toFixed(1)} KB · Ready to parse
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFile(null);
                          if (fileInputRef.current) fileInputRef.current.value = '';
                        }}
                        className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        Choose a different file
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <Upload className="mx-auto h-7 w-7 text-[var(--text-muted)]" aria-hidden="true" />
                      <p className="text-sm font-medium text-[var(--text-primary)]">
                        Drag and drop your PDF or DOCX here
                      </p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        Max 2 MB · Single-column and multi-column detection enabled
                      </p>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="mt-2 inline-flex items-center rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                      >
                        Browse files
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-5">
                <label htmlFor="paste-resume-textarea" className="block text-sm font-medium text-[var(--text-primary)]">
                  Resume plain text
                </label>
                <textarea
                  id="paste-resume-textarea"
                  rows={6}
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  placeholder="Paste your name, contact details, Summary, Experience, Education, and Skills..."
                  className="mt-1.5 w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm leading-relaxed text-[var(--text-primary)]"
                />
              </div>
            )}

            {/* Always-visible Job Description & Targeting Section */}
            <div className="mt-5 space-y-4 border-t border-[var(--border-hairline)] pt-5">
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <label htmlFor="job-description" className="block text-sm font-semibold text-[var(--text-primary)]">
                    Target job description
                  </label>
                  <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                    {hasJd ? `${jdWordCount} words · Exact JD match` : 'Recommended'}
                  </span>
                </div>
                <textarea
                  id="job-description"
                  rows={4}
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                  placeholder="Paste the exact job posting here so Keywords (20 pts) are scored against this role's real requirements instead of a generic baseline..."
                  className="mt-1.5 w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm leading-relaxed text-[var(--text-primary)]"
                />
                <p
                  className={`mt-1.5 text-xs ${
                    hasJd ? 'text-[var(--ok-text)] font-medium' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {hasJd
                    ? 'Ready — Keywords & JD (20 pts) will be audited directly against this job posting.'
                    : 'Optional: without a JD, ProofLine audits 80 universal points and uses an estimated role baseline for Keywords.'}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-1">
                  <label htmlFor="target-role" className="block text-xs font-medium text-[var(--text-secondary)]">
                    Target role
                  </label>
                  <input
                    id="target-role"
                    type="text"
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    placeholder="e.g. Data Analyst"
                    className="mt-1 w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label htmlFor="career-level" className="block text-xs font-medium text-[var(--text-secondary)]">
                    Career level
                  </label>
                  <select
                    id="career-level"
                    value={careerLevel}
                    onChange={(e) => setCareerLevel(e.target.value as CareerLevel)}
                    className="mt-1 w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  >
                    <option value="entry">Entry level</option>
                    <option value="mid">Mid level</option>
                    <option value="senior">Senior</option>
                    <option value="executive">Executive</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="country-market" className="block text-xs font-medium text-[var(--text-secondary)]">
                    Country / market
                  </label>
                  <select
                    id="country-market"
                    value={countryMarket}
                    onChange={(e) => setCountryMarket(e.target.value as CountryMarket)}
                    className="mt-1 w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  >
                    <option value="GLOBAL">Global</option>
                    <option value="US">United States</option>
                    <option value="UK">United Kingdom</option>
                    <option value="CA">Canada</option>
                    <option value="AU">Australia</option>
                    <option value="EU">European Union</option>
                    <option value="IN">India</option>
                  </select>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="mt-6 w-full rounded-md bg-[var(--accent)] px-5 py-3 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {busy
                ? 'Parsing and scoring...'
                : hasJd
                  ? 'Run JD-based 34-rule audit'
                  : 'Run 34-rule audit'}
            </button>
          </form>
        </div>
      </section>

      {/* Full-width 5-category rubric summary strip */}
      <section className="mt-16 border-t border-[var(--border-hairline)] pt-10" aria-labelledby="rubric-strip-heading">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <h2 id="rubric-strip-heading" className="font-display text-2xl font-semibold text-[var(--text-primary)]">
            How the 100-point rubric adds up
          </h2>
          <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
            Deterministic · Repeatable · No LLM scoring
          </span>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
          {[
            { name: 'Impact', pts: 28, rules: 8, note: 'Verbs, metrics, outcomes, voice' },
            { name: 'Level & Scope', pts: 16, rules: 6, note: 'Progression, leadership, ownership' },
            { name: 'Keywords & JD', pts: 20, rules: 6, note: 'Proven skills, gaps, locale norms' },
            { name: 'ATS Ready', pts: 18, rules: 7, note: 'Columns, headings, body contact' },
            { name: 'Writing & Polish', pts: 18, rules: 7, note: 'Length, tense, dates, clichés' },
          ].map((cat) => (
            <div key={cat.name} className="border-t border-[var(--border-strong)] pt-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold text-[var(--text-primary)]">{cat.name}</span>
                <span className="font-mono text-sm font-medium text-[var(--accent)] tabular-nums">{cat.pts}</span>
              </div>
              <p className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">{cat.rules} rules</p>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">{cat.note}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
