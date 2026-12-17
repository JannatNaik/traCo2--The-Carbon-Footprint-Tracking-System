const ALLOWED_PRIORITIES = new Set(['high', 'medium', 'low']);
const ALLOWED_DIFFICULTIES = new Set(['easy', 'moderate', 'hard']);
const ALLOWED_CONFIDENCE = new Set(['high', 'medium', 'low']);
const ALLOWED_STATUSES = new Set(['new', 'accepted', 'in_progress', 'completed', 'rejected']);

const GUARANTEE_PATTERNS = [
  /\bguaranteed?\b/gi,
  /\b100%\s*(certain|sure|savings?|reduction)\b/gi,
  /\bdefinitely\s+(will\s+)?(save|reduce|cut)\b/gi,
  /\bassured\s+(carbon\s+)?savings?\b/gi,
];

function sanitizeText(val) {
  if (val === null || val === undefined) return '';
  let str = String(val).trim();
  // Redact any accidental credential-like tokens
  str = str.replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]');
  str = str.replace(/sk-[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]');
  return str;
}

function hedgeGuaranteedClaims(text) {
  let out = sanitizeText(text);
  let flagged = false;
  for (const re of GUARANTEE_PATTERNS) {
    if (re.test(out)) {
      flagged = true;
      out = out.replace(re, 'estimated');
    }
  }
  return { text: out, flagged };
}

function normalizeEnum(val, allowedSet, fallback) {
  const norm = String(val || '').trim().toLowerCase().replace(/\s+/g, '_');
  if (allowedSet.has(norm)) return norm;
  return fallback;
}

function normalizeStatus(status) {
  if (!status) return null;
  const norm = String(status).trim().toLowerCase().replace(/\s+/g, '_');
  return ALLOWED_STATUSES.has(norm) ? norm : null;
}

function normalizeAssumptions(assumptions) {
  if (Array.isArray(assumptions)) {
    const cleaned = assumptions.map((a) => sanitizeText(a)).filter(Boolean);
    return cleaned.length > 0 ? cleaned : ['Based on recorded historical organization activity data.'];
  }
  if (typeof assumptions === 'string' && assumptions.trim()) {
    return [sanitizeText(assumptions)];
  }
  return ['Based on recorded historical organization activity data.'];
}

/**
 * Validates and normalizes a single AI recommendation against required schema & guardrails.
 */
function validateRecommendation(raw, analytics, nowIso = new Date().toISOString()) {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Recommendation must be an object');
  }

  const findingRes = hedgeGuaranteedClaims(raw.finding);
  const evidenceRes = hedgeGuaranteedClaims(raw.evidence);
  const recRes = hedgeGuaranteedClaims(raw.recommendation);

  if (!findingRes.text) throw new Error('Recommendation missing required field: finding');
  if (!evidenceRes.text) throw new Error('Recommendation missing required field: evidence');
  if (!recRes.text) throw new Error('Recommendation missing required field: recommendation');

  const hasData = (analytics?.data_coverage?.total_records || 0) > 0;
  let impactRange = raw.expected_impact_range ? hedgeGuaranteedClaims(raw.expected_impact_range).text : null;
  if (!hasData) {
    impactRange = null;
  }

  const guardrailWarnings = [];
  if (findingRes.flagged || recRes.flagged) {
    guardrailWarnings.push('Removed unsubstantiated guarantee phrasing.');
  }

  return {
    category: sanitizeText(raw.category || 'general').toLowerCase().replace(/\s+/g, '_'),
    finding: findingRes.text,
    evidence: evidenceRes.text,
    recommendation: recRes.text,
    priority: normalizeEnum(raw.priority, ALLOWED_PRIORITIES, 'medium'),
    implementation_difficulty: normalizeEnum(raw.implementation_difficulty, ALLOWED_DIFFICULTIES, 'moderate'),
    expected_impact_range: impactRange,
    assumptions: normalizeAssumptions(raw.assumptions),
    confidence_level: hasData ? normalizeEnum(raw.confidence_level, ALLOWED_CONFIDENCE, 'medium') : 'low',
    date_generated: nowIso,
    status: 'new',
    guardrail_notes: guardrailWarnings.length > 0 ? guardrailWarnings : undefined,
  };
}

function validateRecommendationsPayload(payload, analytics) {
  const list = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.recommendations)
      ? payload.recommendations
      : [];

  if (list.length === 0) {
    throw new Error('AI response contained no recommendations');
  }

  const now = new Date().toISOString();
  const validated = [];
  for (const item of list) {
    try {
      validated.push(validateRecommendation(item, analytics, now));
    } catch (_) {
      // Skip malformed individual items while keeping valid ones
    }
  }

  if (validated.length === 0) {
    throw new Error('All AI recommendations failed schema validation');
  }
  return validated;
}

function validateTextResponse(raw, fallbackTitle = '') {
  if (!raw || typeof raw !== 'object') {
    throw new Error('AI response must be a JSON object');
  }
  const summary = hedgeGuaranteedClaims(raw.summary || raw.answer || raw.explanation || '').text;
  if (!summary) {
    throw new Error('AI response missing narrative content');
  }
  const evidenceUsed = Array.isArray(raw.evidence_used)
    ? raw.evidence_used.map((e) => sanitizeText(e)).filter(Boolean)
    : [];
  const assumptions = normalizeAssumptions(raw.assumptions);
  const confidenceLevel = normalizeEnum(raw.confidence_level, ALLOWED_CONFIDENCE, 'medium');

  return {
    title: sanitizeText(raw.title || fallbackTitle) || undefined,
    summary,
    highlights: Array.isArray(raw.highlights) ? raw.highlights.map((h) => hedgeGuaranteedClaims(h).text).filter(Boolean) : [],
    evidence_used: evidenceUsed,
    assumptions,
    confidence_level: confidenceLevel,
    disclaimer: 'Estimates are based solely on verified historical organization records and database emission factors; actual savings are not guaranteed.',
  };
}

module.exports = {
  ALLOWED_PRIORITIES,
  ALLOWED_DIFFICULTIES,
  ALLOWED_CONFIDENCE,
  ALLOWED_STATUSES,
  normalizeStatus,
  validateRecommendation,
  validateRecommendationsPayload,
  validateTextResponse,
  hedgeGuaranteedClaims,
};
