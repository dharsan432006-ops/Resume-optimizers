import { useMemo, useState } from 'react';
import { FileText, Search, Trash2 } from 'lucide-react';
import type { ResumeSummary, UserPublic } from '../../shared/types';

interface DashboardViewProps {
  user: UserPublic | null;
  resumes: ResumeSummary[];
  loading: boolean;
  onOpenResume: (id: string) => void;
  onDeleteResume: (id: string) => Promise<void>;
  onStartNew: () => void;
  onOpenAuth: () => void;
}

export function DashboardView({
  user,
  resumes,
  loading,
  onOpenResume,
  onDeleteResume,
  onStartNew,
  onOpenAuth,
}: DashboardViewProps) {
  const [query, setQuery] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return resumes;
    return resumes.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.targetRole.toLowerCase().includes(q) ||
        r.originalFilename.toLowerCase().includes(q)
    );
  }, [resumes, query]);

  async function handleDelete(id: string) {
    setDeletingId(id);
    try {
      await onDeleteResume(id);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-hairline)] pb-6">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
            Saved resumes
          </h1>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
            {user
              ? `Signed in as ${user.email} · Copies are stored encrypted until you delete them.`
              : 'Guest session copies auto-delete after 24 hours. Sign in to keep your reports permanently.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {!user && (
            <button
              type="button"
              onClick={onOpenAuth}
              className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer whitespace-nowrap"
            >
              Sign in to save
            </button>
          )}
          <button
            type="button"
            onClick={onStartNew}
            className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer whitespace-nowrap"
          >
            New audit
          </button>
        </div>
      </div>

      {resumes.length > 0 && (
        <div className="mt-6 max-w-sm">
          <label htmlFor="saved-search" className="sr-only">
            Filter saved resumes
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
            <input
              id="saved-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by title or target role..."
              className="w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] py-2 pl-9 pr-3 text-sm text-[var(--text-primary)]"
            />
          </div>
        </div>
      )}

      {loading ? (
        <div className="mt-8 space-y-3" aria-live="polite">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-16 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-10 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-10 text-center">
          <FileText className="mx-auto h-8 w-8 text-[var(--text-muted)]" aria-hidden="true" />
          <h2 className="mt-3 font-display text-xl font-semibold text-[var(--text-primary)]">
            {query ? 'No matching resumes' : 'No saved resumes yet'}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--text-secondary)]">
            {query
              ? 'Try clearing your filter query.'
              : 'Upload a PDF or DOCX resume to receive a 34-rule audit, rewrite weak lines, and track your score over time.'}
          </p>
          {!query && (
            <button
              type="button"
              onClick={onStartNew}
              className="mt-5 rounded-md bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              Upload your first resume
            </button>
          )}
        </div>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-secondary)]">
              <tr>
                <th className="px-5 py-3">Resume</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3 text-right">Score</th>
                <th className="px-4 py-3">Updated</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {filtered.map((item) => (
                <tr key={item.id} className="hover:bg-[var(--bg-subtle)]/40">
                  <td className="px-5 py-4">
                    <button
                      type="button"
                      onClick={() => onOpenResume(item.id)}
                      className="text-left font-semibold text-[var(--text-primary)] hover:text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      {item.title}
                    </button>
                    <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                      {item.originalFilename} · v{item.versionNumber}
                      {item.expiresAt ? ' · Guest 24h TTL' : ''}
                    </div>
                  </td>
                  <td className="px-4 py-4 text-xs text-[var(--text-secondary)]">
                    {item.targetRole || 'General'} · <span className="capitalize">{item.careerLevel}</span> · {item.countryMarket}
                  </td>
                  <td className="px-4 py-4 text-right font-mono text-base font-semibold text-[var(--text-primary)] tabular-nums">
                    {item.totalScore}
                  </td>
                  <td className="px-4 py-4 font-mono text-xs text-[var(--text-muted)] tabular-nums whitespace-nowrap">
                    {new Date(item.updatedAt).toLocaleDateString()}
                  </td>
                  <td className="px-5 py-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onOpenResume(item.id)}
                      className="mr-3 text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === item.id}
                      aria-label={`Delete ${item.title}`}
                      onClick={() => void handleDelete(item.id)}
                      className="inline-flex items-center text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--err-text)] cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
