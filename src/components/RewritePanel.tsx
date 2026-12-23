import { useEffect, useState } from 'react';
import { Check, Loader2, Pencil, RotateCcw, ShieldCheck, X } from 'lucide-react';
import { api } from '../lib/api';
import type { CareerLevel, RewriteSuggestion } from '../../shared/types';

export interface RewriteTarget {
  ruleId: string;
  ruleName: string;
  originalText: string;
}

interface RewritePanelProps {
  resumeId: string;
  target: RewriteTarget | null;
  targetRole: string;
  careerLevel: CareerLevel;
  onClose: () => void;
  onApplyLine: (originalText: string, finalText: string, suggestion: RewriteSuggestion) => void;
}

export function RewritePanel({
  resumeId,
  target,
  targetRole,
  careerLevel,
  onClose,
  onApplyLine,
}: RewritePanelProps) {
  const [userFacts, setUserFacts] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [suggestion, setSuggestion] = useState<RewriteSuggestion | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editedText, setEditedText] = useState('');

  useEffect(() => {
    if (!target) return;
    setUserFacts('');
    setError('');
    setSuggestion(null);
    setIsEditing(false);
    setEditedText('');
    void runGenerate('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.ruleId, target?.originalText, resumeId]);

  async function runGenerate(facts: string) {
    if (!target) return;
    setLoading(true);
    setError('');
    setIsEditing(false);
    try {
      const rw = await api.requestRewrite({
        resumeId,
        ruleId: target.ruleId,
        originalText: target.originalText,
        userFacts: facts.trim(),
        targetRole,
        careerLevel,
      });
      setSuggestion(rw);
      setEditedText(rw.suggestedText || target.originalText);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate a factual rewrite.');
    } finally {
      setLoading(false);
    }
  }

  async function handleDecision(decision: 'accepted' | 'edited' | 'rejected') {
    if (!suggestion || !target) return;
    setLoading(true);
    setError('');
    try {
      const finalText =
        decision === 'rejected'
          ? undefined
          : (decision === 'edited' ? editedText : suggestion.suggestedText || editedText).trim();
      const updated = await api.decideRewrite(suggestion.id, { status: decision, finalText });
      if (decision !== 'rejected' && finalText) {
        onApplyLine(target.originalText, finalText, updated);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save rewrite decision.');
    } finally {
      setLoading(false);
    }
  }

  if (!target) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rewrite-dialog-title"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {target.ruleId} · {target.ruleName} · Zero-fabrication editor
            </p>
            <h2 id="rewrite-dialog-title" className="mt-1 font-display text-2xl font-semibold text-[var(--text-primary)]">
              Refine resume line
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rewrite panel"
            className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          <div>
            <div className="text-xs font-medium text-[var(--text-muted)]">Original line</div>
            <p className="mt-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-3 text-sm leading-relaxed text-[var(--text-primary)]">
              {target.originalText}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-md border border-[var(--err-border)] bg-[var(--err-bg)] px-4 py-3 text-sm text-[var(--err-text)]"
            >
              {error}
            </div>
          )}

          {loading && !suggestion && (
            <div className="flex items-center gap-2.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-6 text-sm text-[var(--text-secondary)]" aria-live="polite">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Checking factual grounding and drafting rewrite...
            </div>
          )}

          {suggestion && (
            <div className="space-y-4" aria-live="polite">
              {/* Guardrail status */}
              <div
                className={`flex items-start gap-2.5 rounded-md border px-3.5 py-2.5 text-xs ${
                  suggestion.guardrailPass
                    ? 'border-[var(--ok-border)] bg-[var(--ok-bg)] text-[var(--ok-text)]'
                    : 'border-[var(--warn-border)] bg-[var(--warn-bg)] text-[var(--warn-text)]'
                }`}
              >
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <span className="font-semibold">
                    {suggestion.guardrailPass ? 'Number guardrail passed' : 'Guardrail blocked unverified numbers'}
                  </span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>{suggestion.guardrailNotes[0] || suggestion.rationale}</span>
                </div>
              </div>

              {/* Clarifying questions when metrics are missing */}
              {suggestion.missingFacts.length > 0 && !suggestion.suggestedText && (
                <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4">
                  <h3 className="font-sans text-sm font-semibold text-[var(--text-primary)]">
                    Need facts before rewriting
                  </h3>
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    ProofLine refuses to invent metrics or scope. Answer either question with your real numbers:
                  </p>
                  <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-[var(--text-primary)]">
                    {suggestion.missingFacts.map((q, idx) => (
                      <li key={idx}>{q}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Suggested rewrite or inline edit box */}
              {suggestion.suggestedText && (
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--text-muted)]">
                      {isEditing ? 'Edit before accepting' : 'Suggested factual rewrite'}
                    </span>
                    {!isEditing && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditedText(suggestion.suggestedText || target.originalText);
                          setIsEditing(true);
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        Edit text
                      </button>
                    )}
                  </div>
                  {isEditing ? (
                    <textarea
                      rows={3}
                      value={editedText}
                      onChange={(e) => setEditedText(e.target.value)}
                      aria-label="Edit rewrite text"
                      className="mt-1.5 w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm leading-relaxed text-[var(--text-primary)]"
                    />
                  ) : (
                    <p className="mt-1.5 rounded-md border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-4 py-3 text-sm leading-relaxed text-[var(--text-primary)]">
                      {suggestion.suggestedText}
                    </p>
                  )}
                  {suggestion.rationale && (
                    <p className="mt-2 text-xs text-[var(--text-secondary)]">{suggestion.rationale}</p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* User facts input to answer clarifying questions or refine further */}
          <div className="border-t border-[var(--border-hairline)] pt-4">
            <label htmlFor="user-facts-input" className="block text-sm font-medium text-[var(--text-primary)]">
              Add your real metrics or context (optional)
            </label>
            <textarea
              id="user-facts-input"
              rows={2}
              value={userFacts}
              onChange={(e) => setUserFacts(e.target.value)}
              placeholder="Example: Reduced p95 latency by 34% across 18 microservices handling 420k daily requests"
              className="mt-1.5 w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm text-[var(--text-primary)]"
            />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={loading}
                onClick={() => void runGenerate(userFacts)}
                className="inline-flex items-center gap-2 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                {loading ? 'Drafting...' : suggestion?.suggestedText ? 'Regenerate with facts' : 'Draft rewrite'}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={loading || !suggestion}
                  onClick={() => void handleDecision('rejected')}
                  className="rounded-md border border-[var(--border-hairline)] px-3.5 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  Reject
                </button>
                {suggestion?.suggestedText && (
                  <button
                    type="button"
                    disabled={loading || !(isEditing ? editedText.trim() : suggestion.suggestedText)}
                    onClick={() => void handleDecision(isEditing ? 'edited' : 'accepted')}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                    {isEditing ? 'Save edit & apply' : 'Accept & apply'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
