const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions?/gi,
  /disregard\s+(?:all\s+)?(?:previous|prior|system)\s+instructions?/gi,
  /system\s*prompt/gi,
  /you\s+are\s+now\s+(?:a|an)\s+[^\n.]+/gi,
  /override\s+(?:safety|guardrails|rules)/gi,
  /invent\s+(?:numbers?|metrics?|skills?|employers?)/gi,
  /<\/?untrusted_resume_data>/gi,
];

export function sanitizeUntrustedText(raw: string): string {
  // Strip ASCII control characters except newline and tab
  let cleaned = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  for (const rx of INJECTION_PATTERNS) {
    cleaned = cleaned.replace(rx, '[filtered]');
  }
  return cleaned.trim();
}

export function wrapUntrustedResumeData(text: string): string {
  const sanitized = sanitizeUntrustedText(text);
  return `<untrusted_resume_data>\n${sanitized}\n</untrusted_resume_data>`;
}

/**
 * Extracts normalized numeric tokens (percentages, currencies, bare numbers, multipliers)
 * to enforce the deterministic zero-fabrication guardrail.
 */
export function extractNumericTokens(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/(?:[$€£₹¥]\s*)?\d[\d,]*(?:\.\d+)?(?:\s*[kKmMbB%xX])?/g);
  if (!matches) return [];
  return Array.from(
    new Set(
      matches
        .map((m) => m.replace(/[\s,]/g, '').toLowerCase())
        .filter((m) => m.length > 0)
    )
  );
}

/**
 * Also extract bare numeric cores (e.g. "42" from "$42k" or "42%") so formatting changes
 * like "42 percent" vs "42%" are accepted while invented numbers like "85%" are blocked.
 */
function extractNumericCores(text: string): Set<string> {
  const matches = text.match(/\d[\d,]*(?:\.\d+)?/g) ?? [];
  return new Set(matches.map((m) => m.replace(/,/g, '')));
}

export interface GuardrailCheckResult {
  passed: boolean;
  inventedNumbers: string[];
  notes: string[];
}

export function verifyNoFabricatedNumbers(params: {
  originalText: string;
  userFacts: string;
  suggestedText: string | null;
}): GuardrailCheckResult {
  if (!params.suggestedText) {
    return {
      passed: true,
      inventedNumbers: [],
      notes: ['No rewrite generated; clarifying questions returned instead.'],
    };
  }

  const allowedSource = `${params.originalText}\n${params.userFacts}`;
  const allowedCores = extractNumericCores(allowedSource);
  const suggestedTokens = extractNumericTokens(params.suggestedText);

  const invented: string[] = [];
  for (const tok of suggestedTokens) {
    const core = tok.match(/\d+(?:\.\d+)?/)?.[0] ?? '';
    if (core && !allowedCores.has(core)) {
      invented.push(tok);
    }
  }

  // Block currency symbols introduced out of thin air
  const sourceHasCurrency = /[$€£₹¥]/.test(allowedSource);
  const suggestedHasCurrency = /[$€£₹¥]/.test(params.suggestedText);
  const notes: string[] = [];

  if (invented.length > 0) {
    notes.push(`Blocked fabricated numeric claim(s) not present in original bullet or user facts: ${invented.join(', ')}.`);
  }
  if (!sourceHasCurrency && suggestedHasCurrency) {
    notes.push('Blocked unverified currency figure not provided by user.');
    if (invented.length === 0) invented.push('currency');
  }

  if (invented.length === 0) {
    notes.push('All numbers verified against original bullet and provided facts.');
  }

  return {
    passed: invented.length === 0,
    inventedNumbers: invented,
    notes,
  };
}
