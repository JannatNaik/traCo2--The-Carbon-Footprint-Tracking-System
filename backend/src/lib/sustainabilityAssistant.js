const defaultDb = require('../db');
const {
  computeOrganizationAnalytics,
  buildMinimalAiSummary,
  calculateWhatIfScenario,
} = require('./sustainabilityAnalytics');
const { invokeAiJson } = require('./aiClient');
const {
  normalizeStatus,
  validateRecommendationsPayload,
  validateTextResponse,
} = require('./aiValidator');

async function getVerifiedAnalytics(userId, database = defaultDb, opts = {}) {
  const analytics = await computeOrganizationAnalytics(userId, database, opts);
  return {
    analytics,
    minimal_summary: buildMinimalAiSummary(analytics),
  };
}

async function generateAndSaveRecommendations(userId, database = defaultDb, opts = {}) {
  const uid = database.normalizeId(userId);
  const analytics = await computeOrganizationAnalytics(uid, database, opts);
  const minimalSummary = buildMinimalAiSummary(analytics);

  const prompt = [
    'Analyze the verified organization carbon data and return a JSON object: { "recommendations": [ ... ] }.',
    'Cover relevant areas among: highest_emission, month_on_month, electricity, fuel_efficiency, waste, renewable_energy, carbon_target, unusual_consumption.',
    'Every item MUST include: category, finding, evidence, recommendation, priority (high|medium|low), implementation_difficulty (easy|moderate|hard), expected_impact_range (string or null), assumptions (array of strings), confidence_level (high|medium|low).',
    'Never invent emission factors, fabricate statistics, or claim guaranteed savings.',
  ].join(' ');

  const aiResult = await invokeAiJson('recommendations', prompt, minimalSummary, opts);
  const validated = validateRecommendationsPayload(aiResult.parsed, analytics);

  const now = new Date().toISOString();
  const saved = [];
  for (const rec of validated) {
    const inserted = await database.insert('ai_recommendations', {
      user_id: uid,
      ...rec,
      ai_provider: aiResult.provider,
      ai_model: aiResult.model,
      user_notes: null,
      created_at: now,
      updated_at: now,
    });
    saved.push(inserted);
  }

  return {
    provider: aiResult.provider,
    model: aiResult.model,
    generated_at: now,
    count: saved.length,
    recommendations: saved,
    analytics,
  };
}

async function listRecommendations(userId, database = defaultDb, filters = {}) {
  const uid = database.normalizeId(userId);
  const all = await database.findMany('ai_recommendations', 'user_id', uid);

  let filtered = [...all];
  if (filters.status) {
    const normStatus = normalizeStatus(filters.status);
    if (normStatus) {
      filtered = filtered.filter((r) => r.status === normStatus);
    }
  }
  if (filters.priority) {
    const p = String(filters.priority).trim().toLowerCase();
    filtered = filtered.filter((r) => r.priority === p);
  }
  if (filters.category) {
    const c = String(filters.category).trim().toLowerCase();
    filtered = filtered.filter((r) => r.category === c);
  }

  filtered.sort((a, b) => String(b.date_generated || b.created_at || '').localeCompare(String(a.date_generated || a.created_at || '')));
  return filtered;
}

async function updateRecommendationStatus(userId, recId, status, userNotes, database = defaultDb) {
  const uid = database.normalizeId(userId);
  const id = database.normalizeId(recId);
  const normStatus = normalizeStatus(status);
  if (!normStatus) {
    const err = new Error('Invalid status. Must be one of: new, accepted, in_progress, completed, rejected');
    err.statusCode = 400;
    throw err;
  }

  const existing = await database.getById('ai_recommendations', id);
  if (!existing || database.normalizeId(existing.user_id) !== uid) {
    const err = new Error('Recommendation not found');
    err.statusCode = 404;
    throw err;
  }

  const patch = {
    status: normStatus,
    updated_at: new Date().toISOString(),
  };
  if (userNotes !== undefined) {
    patch.user_notes = userNotes ? String(userNotes).trim() : null;
  }

  return database.update('ai_recommendations', id, patch);
}

async function explainMonthlyReport(userId, month, database = defaultDb, opts = {}) {
  const uid = database.normalizeId(userId);
  const analytics = await computeOrganizationAnalytics(uid, database, { month });
  const context = {
    monthly_report: analytics.monthly_report,
    month_on_month: analytics.month_on_month,
    totals: analytics.totals,
    targets_and_org: analytics.targets_and_org,
  };

  const prompt = [
    `Explain the organization's verified sustainability report for month ${analytics.monthly_report.month}.`,
    'Return JSON: { "title": string, "summary": string, "highlights": string[], "evidence_used": string[], "assumptions": string[], "confidence_level": "high"|"medium"|"low" }.',
    'Cite only the verified numbers provided. Never invent factors or claim guaranteed savings.',
  ].join(' ');

  const aiResult = await invokeAiJson('monthly_report', prompt, context, opts);
  const explanation = validateTextResponse(aiResult.parsed, `Monthly Sustainability Report — ${analytics.monthly_report.month}`);

  return {
    provider: aiResult.provider,
    model: aiResult.model,
    month: analytics.monthly_report.month,
    verified_metrics: analytics.monthly_report,
    explanation,
  };
}

async function askSustainabilityQuestion(userId, question, database = defaultDb, opts = {}) {
  if (!question || !String(question).trim()) {
    const err = new Error('question is required');
    err.statusCode = 400;
    throw err;
  }
  const uid = database.normalizeId(userId);
  const analytics = await computeOrganizationAnalytics(uid, database, opts);
  const summary = buildMinimalAiSummary(analytics);

  const context = {
    question: String(question).trim(),
    summary,
  };

  const prompt = [
    'Answer the organization user question using ONLY the verified organization data summary.',
    'Return JSON: { "answer": string, "evidence_used": string[], "assumptions": string[], "confidence_level": "high"|"medium"|"low" }.',
    'If the data does not support an answer, state that clearly. Never invent emission factors or statistics.',
  ].join(' ');

  const aiResult = await invokeAiJson('qa', prompt, context, opts);
  const validated = validateTextResponse(aiResult.parsed, 'AI Sustainability Q&A');

  const record = await database.insert('ai_qa_history', {
    user_id: uid,
    question: String(question).trim(),
    answer: validated.summary,
    evidence_used: validated.evidence_used,
    assumptions: validated.assumptions,
    confidence_level: validated.confidence_level,
    disclaimer: validated.disclaimer,
    ai_provider: aiResult.provider,
    ai_model: aiResult.model,
    created_at: new Date().toISOString(),
  });

  return {
    id: record.id,
    question: record.question,
    answer: validated.summary,
    evidence_used: validated.evidence_used,
    assumptions: validated.assumptions,
    confidence_level: validated.confidence_level,
    disclaimer: validated.disclaimer,
    provider: aiResult.provider,
    model: aiResult.model,
    created_at: record.created_at,
  };
}

async function explainWhatIfScenario(userId, scenarioInput, database = defaultDb, opts = {}) {
  const uid = database.normalizeId(userId);
  const analytics = await computeOrganizationAnalytics(uid, database, opts);
  const whatIf = await calculateWhatIfScenario(analytics, scenarioInput, database);

  const context = {
    what_if: whatIf,
    targets_and_org: analytics.targets_and_org,
  };

  const prompt = [
    'Explain the backend-verified what-if sustainability scenario result, including operational trade-offs, implementation difficulty, and priority.',
    'Return JSON: { "title": string, "summary": string, "highlights": string[], "evidence_used": string[], "assumptions": string[], "confidence_level": "high"|"medium"|"low" }.',
    'Do NOT alter the calculated numbers or claim guaranteed savings.',
  ].join(' ');

  const aiResult = await invokeAiJson('what_if', prompt, context, opts);
  const explanation = validateTextResponse(aiResult.parsed, `What-If Scenario: ${whatIf.scenario_type}`);

  return {
    provider: aiResult.provider,
    model: aiResult.model,
    scenario: whatIf,
    explanation,
  };
}

module.exports = {
  getVerifiedAnalytics,
  generateAndSaveRecommendations,
  listRecommendations,
  updateRecommendationStatus,
  explainMonthlyReport,
  askSustainabilityQuestion,
  explainWhatIfScenario,
};
