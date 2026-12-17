const { v4: uuidv4 } = require('uuid');
const defaultDb = require('../db');
const { nowIso, toDateStr, isDateOnOrAfter, daysAgoDateStr } = require('./dateUtils');
const { recordAuditLog } = require('./auditLogger');
const { validateUploadedFile } = require('./fileValidator');
const { storeUploadedFile } = require('./objectStorage');

const PROJECT_TEMPLATES = [
  {
    category: 'rooftop_solar',
    title: 'Rooftop solar installation',
    description: 'Install grid-tied rooftop solar PV panels to displace fossil grid electricity.',
    default_expected_reduction_kg: 1200,
  },
  {
    category: 'machinery_efficiency',
    title: 'Machinery efficiency improvement',
    description: 'Upgrade motors/compressors with variable frequency drives and preventive maintenance.',
    default_expected_reduction_kg: 800,
  },
  {
    category: 'fleet_optimization',
    title: 'Vehicle fleet optimization',
    description: 'Optimize delivery routes, tire pressure, and transition high-mileage vehicles to EV/CNG.',
    default_expected_reduction_kg: 650,
  },
  {
    category: 'waste_recycling',
    title: 'Waste recycling initiative',
    description: 'Implement source segregation, organic composting, and recyclable material recovery.',
    default_expected_reduction_kg: 300,
  },
  {
    category: 'efficient_lighting',
    title: 'Energy-efficient lighting',
    description: 'Retrofit facility lighting with LED fixtures and occupancy/daylight sensors.',
    default_expected_reduction_kg: 250,
  },
  {
    category: 'water_conservation',
    title: 'Water conservation',
    description: 'Install low-flow fixtures, rainwater harvesting, and greywater recycling to cut pumping/heating energy.',
    default_expected_reduction_kg: 150,
  },
];

const ALLOWED_PROJECT_STATUSES = new Set(['planned', 'in_progress', 'completed', 'on_hold']);

function round2(n) {
  return parseFloat((Number(n) || 0).toFixed(2));
}

async function getCarbonGoals(userId, database = defaultDb) {
  const uid = database.normalizeId(userId);
  const [goalRecord, org, records] = await Promise.all([
    database.getByKey('carbon_goals', uid),
    database.findOne('organizations', 'user_id', uid),
    database.findMany('emission_records', 'user_id', uid),
  ]);

  let sustainabilityProfile = null;
  if (org) {
    sustainabilityProfile = await database.findOne('sustainability_profiles', 'org_id', org.id);
  }

  const baselineYear = goalRecord?.baseline_year ?? sustainabilityProfile?.baseline_year ?? null;
  const monthlyPct = goalRecord?.monthly_reduction_target_pct ?? null;
  const annualPct = goalRecord?.annual_reduction_target_pct ?? null;

  // Calculate baseline emissions from baseline_year records if available
  let baselineAnnualCo2e = goalRecord?.baseline_annual_co2e_kg ?? null;
  if (baselineYear && baselineAnnualCo2e === null) {
    const yearPrefix = String(baselineYear);
    const yearRecords = records.filter((r) => toDateStr(r.recorded_at).startsWith(yearPrefix));
    if (yearRecords.length > 0) {
      baselineAnnualCo2e = round2(yearRecords.reduce((s, r) => s + Number(r.co2e_kg || 0), 0));
    }
  }
  const baselineMonthlyCo2e = goalRecord?.baseline_monthly_co2e_kg ??
    (baselineAnnualCo2e !== null ? round2(baselineAnnualCo2e / 12) : null);

  // Current 30-day & 365-day actuals
  const cutoff30 = daysAgoDateStr(30);
  const cutoff365 = daysAgoDateStr(365);
  const currentMonthlyCo2e = round2(
    records.filter((r) => isDateOnOrAfter(r.recorded_at, cutoff30)).reduce((s, r) => s + Number(r.co2e_kg || 0), 0)
  );
  const currentAnnualCo2e = round2(
    records.filter((r) => isDateOnOrAfter(r.recorded_at, cutoff365)).reduce((s, r) => s + Number(r.co2e_kg || 0), 0)
  );

  const monthlyTargetKg = goalRecord?.monthly_target_co2e_kg ??
    (baselineMonthlyCo2e !== null && monthlyPct !== null
      ? round2(baselineMonthlyCo2e * (1 - monthlyPct / 100))
      : null);

  const annualTargetKg = goalRecord?.annual_target_co2e_kg ??
    (baselineAnnualCo2e !== null && annualPct !== null
      ? round2(baselineAnnualCo2e * (1 - annualPct / 100))
      : null);

  const monthlyOnTrack = monthlyTargetKg !== null ? currentMonthlyCo2e <= monthlyTargetKg : null;
  const annualOnTrack = annualTargetKg !== null ? currentAnnualCo2e <= annualTargetKg : null;

  return {
    user_id: uid,
    baseline_year: baselineYear,
    monthly_reduction_target_pct: monthlyPct,
    annual_reduction_target_pct: annualPct,
    baseline_monthly_co2e_kg: baselineMonthlyCo2e,
    baseline_annual_co2e_kg: baselineAnnualCo2e,
    monthly_target_co2e_kg: monthlyTargetKg,
    annual_target_co2e_kg: annualTargetKg,
    current_monthly_co2e_kg: currentMonthlyCo2e,
    current_annual_co2e_kg: currentAnnualCo2e,
    monthly_on_track: monthlyOnTrack,
    annual_on_track: annualOnTrack,
    updated_at: goalRecord?.updated_at || null,
  };
}

async function upsertCarbonGoals(userId, input = {}, database = defaultDb) {
  const uid = database.normalizeId(userId);
  const existing = (await database.getByKey('carbon_goals', uid)) || {};

  const parseOptionalNum = (v) => {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };

  const baselineYear = input.baseline_year !== undefined
    ? (input.baseline_year ? parseInt(input.baseline_year, 10) : null)
    : existing.baseline_year ?? null;

  const monthlyPct = input.monthly_reduction_target_pct !== undefined
    ? parseOptionalNum(input.monthly_reduction_target_pct)
    : existing.monthly_reduction_target_pct ?? null;

  const annualPct = input.annual_reduction_target_pct !== undefined
    ? parseOptionalNum(input.annual_reduction_target_pct)
    : existing.annual_reduction_target_pct ?? null;

  if (monthlyPct !== null && (monthlyPct < 0 || monthlyPct > 100)) {
    const err = new Error('monthly_reduction_target_pct must be between 0 and 100');
    err.statusCode = 400;
    throw err;
  }
  if (annualPct !== null && (annualPct < 0 || annualPct > 100)) {
    const err = new Error('annual_reduction_target_pct must be between 0 and 100');
    err.statusCode = 400;
    throw err;
  }

  const now = nowIso();
  await database.setByKey('carbon_goals', uid, {
    user_id: uid,
    baseline_year: baselineYear,
    monthly_reduction_target_pct: monthlyPct,
    annual_reduction_target_pct: annualPct,
    baseline_monthly_co2e_kg: input.baseline_monthly_co2e_kg !== undefined
      ? parseOptionalNum(input.baseline_monthly_co2e_kg)
      : existing.baseline_monthly_co2e_kg ?? null,
    baseline_annual_co2e_kg: input.baseline_annual_co2e_kg !== undefined
      ? parseOptionalNum(input.baseline_annual_co2e_kg)
      : existing.baseline_annual_co2e_kg ?? null,
    monthly_target_co2e_kg: input.monthly_target_co2e_kg !== undefined
      ? parseOptionalNum(input.monthly_target_co2e_kg)
      : existing.monthly_target_co2e_kg ?? null,
    annual_target_co2e_kg: input.annual_target_co2e_kg !== undefined
      ? parseOptionalNum(input.annual_target_co2e_kg)
      : existing.annual_target_co2e_kg ?? null,
    updated_at: now,
  });

  // Sync baseline_year and annual target back to sustainability_profiles if org exists
  const org = await database.findOne('organizations', 'user_id', uid);
  if (org) {
    const sp = await database.findOne('sustainability_profiles', 'org_id', org.id);
    if (sp) {
      await database.update('sustainability_profiles', sp.id, {
        baseline_year: baselineYear ?? sp.baseline_year,
        carbon_reduction_target: annualPct !== null ? `${annualPct}% annual` : sp.carbon_reduction_target,
        updated_at: now,
      });
    }
  }

  await recordAuditLog(uid, 'carbon_goals', uid, 'update', { baseline_year: baselineYear, monthlyPct, annualPct }, database);
  return getCarbonGoals(uid, database);
}

async function listProjects(userId, database = defaultDb, filters = {}) {
  const uid = database.normalizeId(userId);
  const all = await database.findMany('sustainability_projects', 'user_id', uid);

  let projects = [...all];
  if (filters.status) {
    projects = projects.filter((p) => p.status === filters.status);
  }
  if (filters.category) {
    projects = projects.filter((p) => p.category === filters.category);
  }
  projects.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));

  const summary = {
    total_projects: all.length,
    completed_projects: all.filter((p) => p.status === 'completed').length,
    in_progress_projects: all.filter((p) => p.status === 'in_progress').length,
    total_budget: round2(all.reduce((s, p) => s + Number(p.budget || 0), 0)),
    total_expected_reduction_kg: round2(all.reduce((s, p) => s + Number(p.expected_reduction_kg || 0), 0)),
    total_actual_reduction_kg: round2(all.reduce((s, p) => s + Number(p.actual_reduction_kg || 0), 0)),
  };

  return { projects, summary };
}

async function createProject(userId, input = {}, database = defaultDb) {
  const uid = database.normalizeId(userId);
  const title = String(input.title || '').trim();
  if (!title) {
    const err = new Error('Project title is required');
    err.statusCode = 400;
    throw err;
  }

  const status = ALLOWED_PROJECT_STATUSES.has(input.status) ? input.status : 'planned';
  const expectedKg = Math.max(0, Number(input.expected_reduction_kg || 0));
  const actualKg = Math.max(0, Number(input.actual_reduction_kg || 0));
  const progressPct = status === 'completed'
    ? 100
    : input.progress_pct !== undefined
      ? Math.min(100, Math.max(0, Number(input.progress_pct) || 0))
      : expectedKg > 0 && actualKg > 0
        ? Math.min(100, Math.round((actualKg / expectedKg) * 100))
        : 0;

  const now = nowIso();
  const created = await database.insert('sustainability_projects', {
    user_id: uid,
    title,
    category: String(input.category || 'other').trim().toLowerCase(),
    description: input.description ? String(input.description).trim() : '',
    assigned_to: input.assigned_to ? String(input.assigned_to).trim() : null,
    budget: input.budget !== undefined && input.budget !== '' ? Math.max(0, Number(input.budget) || 0) : 0,
    budget_currency: input.budget_currency || 'INR',
    deadline: input.deadline ? String(input.deadline).slice(0, 10) : null,
    expected_reduction_kg: round2(expectedKg),
    actual_reduction_kg: round2(actualKg),
    progress_pct: progressPct,
    status,
    evidence_files: [],
    created_at: now,
    updated_at: now,
    completed_at: status === 'completed' ? now : null,
  });
  await recordAuditLog(uid, 'sustainability_project', created.id, 'create', { title, status }, database);
  return created;
}

async function updateProject(userId, projectId, patch = {}, database = defaultDb) {
  const uid = database.normalizeId(userId);
  const pid = database.normalizeId(projectId);
  const existing = await database.getById('sustainability_projects', pid);

  if (!existing || database.normalizeId(existing.user_id) !== uid) {
    const err = new Error('Project not found');
    err.statusCode = 404;
    throw err;
  }

  const nextStatus = patch.status !== undefined ? patch.status : existing.status;
  if (!ALLOWED_PROJECT_STATUSES.has(nextStatus)) {
    const err = new Error('Invalid project status');
    err.statusCode = 400;
    throw err;
  }

  const expectedKg = patch.expected_reduction_kg !== undefined
    ? Math.max(0, Number(patch.expected_reduction_kg) || 0)
    : Number(existing.expected_reduction_kg || 0);
  const actualKg = patch.actual_reduction_kg !== undefined
    ? Math.max(0, Number(patch.actual_reduction_kg) || 0)
    : Number(existing.actual_reduction_kg || 0);

  let progressPct = patch.progress_pct !== undefined
    ? Math.min(100, Math.max(0, Number(patch.progress_pct) || 0))
    : existing.progress_pct ?? 0;

  if (nextStatus === 'completed') {
    progressPct = 100;
  } else if (patch.actual_reduction_kg !== undefined && patch.progress_pct === undefined && expectedKg > 0) {
    progressPct = Math.min(100, Math.round((actualKg / expectedKg) * 100));
  }

  const now = nowIso();
  return database.update('sustainability_projects', pid, {
    ...(patch.title !== undefined ? { title: String(patch.title).trim() } : {}),
    ...(patch.category !== undefined ? { category: String(patch.category).trim().toLowerCase() } : {}),
    ...(patch.description !== undefined ? { description: String(patch.description).trim() } : {}),
    ...(patch.assigned_to !== undefined ? { assigned_to: patch.assigned_to ? String(patch.assigned_to).trim() : null } : {}),
    ...(patch.budget !== undefined ? { budget: Math.max(0, Number(patch.budget) || 0) } : {}),
    ...(patch.budget_currency !== undefined ? { budget_currency: patch.budget_currency } : {}),
    ...(patch.deadline !== undefined ? { deadline: patch.deadline ? String(patch.deadline).slice(0, 10) : null } : {}),
    expected_reduction_kg: round2(expectedKg),
    actual_reduction_kg: round2(actualKg),
    progress_pct: progressPct,
    status: nextStatus,
    completed_at: nextStatus === 'completed' ? (existing.completed_at || now) : null,
    updated_at: now,
  });
}

async function addProjectEvidence(userId, projectId, fileObj, notes, database = defaultDb) {
  const uid = database.normalizeId(userId);
  const pid = database.normalizeId(projectId);
  const existing = await database.getById('sustainability_projects', pid);

  if (!existing || database.normalizeId(existing.user_id) !== uid) {
    const err = new Error('Project not found');
    err.statusCode = 404;
    throw err;
  }

  let safeMeta;
  try {
    safeMeta = validateUploadedFile(fileObj, 'evidence');
  } catch (vErr) {
    const err = new Error(vErr.message);
    err.statusCode = 400;
    throw err;
  }

  const fileId = uuidv4();
  const stored = await storeUploadedFile({
    folder: 'evidence',
    filename: `evidence_${uid}_${pid}_${fileId}${safeMeta.ext}`,
    buffer: fileObj.buffer,
    mimeType: safeMeta.mimeType,
  });

  const currentFiles = Array.isArray(existing.evidence_files) ? existing.evidence_files : [];
  const entry = {
    file_id: fileId,
    filename: stored.filename,
    original_name: fileObj.originalname,
    mime_type: safeMeta.mimeType,
    blob_url: stored.blob_url || null,
    url: `/api/goals/projects/${pid}/evidence/${fileId}/download`,
    notes: notes ? String(notes).trim() : null,
    uploaded_at: nowIso(),
  };

  return database.update('sustainability_projects', pid, {
    evidence_files: [...currentFiles, entry],
    updated_at: nowIso(),
  });
}

async function deleteProject(userId, projectId, database = defaultDb) {
  const uid = database.normalizeId(userId);
  const pid = database.normalizeId(projectId);
  const existing = await database.getById('sustainability_projects', pid);
  if (!existing || database.normalizeId(existing.user_id) !== uid) {
    const err = new Error('Project not found');
    err.statusCode = 404;
    throw err;
  }
  return database.remove('sustainability_projects', pid);
}

module.exports = {
  PROJECT_TEMPLATES,
  getCarbonGoals,
  upsertCarbonGoals,
  listProjects,
  createProject,
  updateProject,
  addProjectEvidence,
  deleteProject,
};
