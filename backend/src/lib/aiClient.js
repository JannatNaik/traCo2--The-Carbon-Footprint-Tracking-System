/**
 * Secure backend-only AI client.
 * Credentials are read strictly from process.env and never exposed to the frontend.
 */

const SYSTEM_GUARDRAIL_PROMPT = [
  'You are an AI Sustainability Assistant for an organization carbon tracking platform.',
  'STRICT RULES:',
  '1. Use ONLY the verified statistics, historical records, and verified_emission_factors provided in the JSON context.',
  '2. NEVER invent, guess, or alter emission factors.',
  '3. NEVER fabricate numbers, dates, or statistics not present in the provided context.',
  '4. NEVER claim guaranteed carbon savings. Always express expected impacts as hedged ranges with explicit assumptions, or null if data is insufficient.',
  '5. Return valid JSON only, matching the requested schema.',
].join('\n');

function getConfiguredProvider() {
  const explicit = (process.env.AI_PROVIDER || '').trim().toLowerCase();
  if (explicit === 'mock' || explicit === 'deterministic') return 'deterministic';
  if (explicit === 'openrouter' && process.env.OPENROUTER_API_KEY) return 'openrouter';
  if (explicit === 'gemini' && process.env.GEMINI_API_KEY) return 'gemini';
  if (explicit === 'openai' && process.env.OPENAI_API_KEY) return 'openai';
  if (process.env.OPENROUTER_API_KEY) return 'openrouter';
  if (process.env.GEMINI_API_KEY) return 'gemini';
  if (process.env.OPENAI_API_KEY) return 'openai';
  return 'deterministic';
}

async function callGeminiJson(prompt, contextObj) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured');
  const model = process.env.AI_MODEL || 'gemini-2.0-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_GUARDRAIL_PROMPT }] },
      contents: [
        {
          role: 'user',
          parts: [{ text: `${prompt}\n\nVERIFIED_ORGANIZATION_DATA:\n${JSON.stringify(contextObj)}` }],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Gemini API request failed with status ${res.status}`);
  }
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Gemini API returned empty content');
  return { parsed: JSON.parse(text), provider: 'gemini', model };
}

async function callOpenAiJson(prompt, contextObj) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error('OPENAI_API_KEY is not configured');
  const model = process.env.AI_MODEL || 'gpt-4o-mini';

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM_GUARDRAIL_PROMPT },
        { role: 'user', content: `${prompt}\n\nVERIFIED_ORGANIZATION_DATA:\n${JSON.stringify(contextObj)}` },
      ],
    }),
  });

  if (!res.ok) {
    throw new Error(`OpenAI API request failed with status ${res.status}`);
  }
  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) throw new Error('OpenAI API returned empty content');
  return { parsed: JSON.parse(text), provider: 'openai', model };
}

async function callOpenRouterJson(prompt, contextObj) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error('OPENROUTER_API_KEY is not configured');
  const model = process.env.AI_MODEL || 'openai/gpt-4o-mini';

  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM_GUARDRAIL_PROMPT },
        { role: 'user', content: `${prompt}\n\nVERIFIED_ORGANIZATION_DATA:\n${JSON.stringify(contextObj)}` },
      ],
    }),
  });

  if (!res.ok) {
    throw new Error(`OpenRouter API request failed with status ${res.status}`);
  }
  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) throw new Error('OpenRouter API returned empty content');
  return { parsed: JSON.parse(text), provider: 'openrouter', model };
}

/**
 * Deterministic grounded fallback when no external AI API key is configured.
 * Uses only verified statistics from contextObj to construct structured responses.
 */
function generateDeterministicResponse(taskType, contextObj) {
  if (taskType === 'recommendations') {
    const recs = [];
    const total = contextObj?.totals?.total_co2e_kg || 0;
    const highest = contextObj?.highest_emission_category;
    const elec = contextObj?.electricity || {};
    const fuel = contextObj?.fuel_efficiency || {};
    const waste = contextObj?.waste || {};
    const anomalies = contextObj?.unusual_consumption || [];
    const targets = contextObj?.targets_and_org || {};
    const mom = contextObj?.month_on_month || {};

    if (!highest || total === 0) {
      recs.push({
        category: 'general',
        finding: 'No historical emission records are available for analysis yet.',
        evidence: `Total recorded CO2e: ${total} kg across ${contextObj?.data_coverage?.total_records || 0} records.`,
        recommendation: 'Log at least 2-4 weeks of electricity, fuel, transport, and waste data to unlock data-driven reduction recommendations.',
        priority: 'medium',
        implementation_difficulty: 'easy',
        expected_impact_range: null,
        assumptions: ['Baseline activity data is required before estimating potential reduction ranges.'],
        confidence_level: 'low',
      });
      return { parsed: { recommendations: recs }, provider: 'deterministic_fallback', model: 'verified-rules-v1' };
    }

    // 1. Highest-emission category
    recs.push({
      category: 'highest_emission',
      finding: `${highest.category} is the organization's highest-emission category.`,
      evidence: `${highest.category} accounts for ${highest.co2e_kg} kg CO2e (${highest.share_pct}% of total ${total} kg CO2e).`,
      recommendation: `Prioritize an operational audit of ${highest.category} activities and establish sub-metering or weekly tracking to curb peak loads.`,
      priority: 'high',
      implementation_difficulty: 'moderate',
      expected_impact_range: `Estimated ${Math.round(highest.co2e_kg * 0.08)} - ${Math.round(highest.co2e_kg * 0.18)} kg CO2e (8% - 18% of ${highest.category})`,
      assumptions: ['Assumes 8%-18% operational efficiency improvement based on baseline category share.', 'Uses existing verified emission factors.'],
      confidence_level: 'high',
    });

    // 2. Month-on-month trend
    if (mom.series && mom.series.length >= 2) {
      const latest = mom.series[mom.series.length - 1];
      const prev = mom.series[mom.series.length - 2];
      recs.push({
        category: 'month_on_month',
        finding: `Month-on-month emissions trend is ${mom.trend_direction} (${latest.month} vs ${prev.month}).`,
        evidence: `${latest.month}: ${latest.total_co2e_kg} kg CO2e vs ${prev.month}: ${prev.total_co2e_kg} kg CO2e (change: ${latest.mom_delta_kg >= 0 ? '+' : ''}${latest.mom_delta_kg} kg, ${latest.mom_delta_pct ?? 0}%).`,
        recommendation: mom.trend_direction === 'increasing'
          ? 'Investigate categories driving the month-on-month increase and set monthly operational caps.'
          : 'Maintain current operational controls and document the practices that stabilized or reduced monthly emissions.',
        priority: mom.trend_direction === 'increasing' ? 'high' : 'low',
        implementation_difficulty: 'easy',
        expected_impact_range: mom.trend_direction === 'increasing'
          ? `Estimated ${Math.round(Math.abs(latest.mom_delta_kg || 0) * 0.3)} - ${Math.round(Math.abs(latest.mom_delta_kg || 0) * 0.7)} kg CO2e/month if reversed`
          : null,
        assumptions: ['Comparison is based on recorded monthly totals in the organization database.'],
        confidence_level: 'medium',
      });
    }

    // 3. Electricity & Renewable energy
    if (elec.total_kwh > 0) {
      recs.push({
        category: 'electricity',
        finding: `Electricity usage totals ${elec.total_kwh} kWh with ${elec.renewable_share_pct}% renewable share.`,
        evidence: `Non-renewable electricity: ${elec.non_renewable_kwh} kWh; Renewable: ${elec.renewable_kwh} kWh; Total electricity emissions: ${elec.total_co2e_kg} kg CO2e (avg ${elec.avg_intensity_kg_per_kwh} kg CO2e/kWh).`,
        recommendation: elec.renewable_share_pct < 50
          ? 'Transition a portion of grid electricity to rooftop solar or a verified Solar/Wind PPA, alongside LED and HVAC scheduling.'
          : 'Continue expanding renewable procurement and optimize off-peak HVAC/equipment schedules.',
        priority: elec.renewable_share_pct < 30 ? 'high' : 'medium',
        implementation_difficulty: 'moderate',
        expected_impact_range: elec.non_renewable_kwh > 0
          ? `Estimated ${Math.round(elec.total_co2e_kg * 0.15)} - ${Math.round(elec.total_co2e_kg * 0.35)} kg CO2e if 20%-40% of grid load shifts to solar`
          : null,
        assumptions: ['Based on verified DB solar/grid emission factors.', 'Assumes roof/PPA feasibility at facility location.'],
        confidence_level: 'high',
      });
    }

    // 4. Fuel efficiency
    if (fuel.has_data) {
      const mobile = fuel.mobile_transport || {};
      const stat = fuel.stationary_fuel || {};
      recs.push({
        category: 'fuel_efficiency',
        finding: `Fuel & transport generated ${fuel.total_fuel_and_transport_co2e_kg} kg CO2e across recorded operations.`,
        evidence: `Mobile distance: ${mobile.total_distance_km || 0} km (effective ${mobile.effective_km_per_liter || 'N/A'} km/L, ${mobile.co2e_kg || 0} kg CO2e); Stationary fuel: ${stat.total_quantity || 0} units (${stat.co2e_kg || 0} kg CO2e).`,
        recommendation: 'Optimize route planning, enforce preventive vehicle maintenance, and evaluate gradual transition of high-mileage routes to EVs or CNG.',
        priority: fuel.total_fuel_and_transport_co2e_kg > total * 0.25 ? 'high' : 'medium',
        implementation_difficulty: 'moderate',
        expected_impact_range: `Estimated ${Math.round(fuel.total_fuel_and_transport_co2e_kg * 0.08)} - ${Math.round(fuel.total_fuel_and_transport_co2e_kg * 0.16)} kg CO2e`,
        assumptions: ['Assumes 8%-16% fuel efficiency or route optimization improvement.', 'Traffic and payload conditions remain comparable.'],
        confidence_level: mobile.exact_factor_grounded ? 'high' : 'medium',
      });
    }

    // 5. Waste reduction
    if (waste.has_data) {
      recs.push({
        category: 'waste',
        finding: `Waste diversion rate is ${waste.diversion_rate_pct}% (${waste.general_waste_share_pct}% general waste).`,
        evidence: `Total waste: ${waste.total_waste_kg} kg (${waste.total_co2e_kg} kg CO2e); General: ${waste.by_type_kg?.general || 0} kg, Organic: ${waste.by_type_kg?.organic || 0} kg, Recyclable: ${waste.by_type_kg?.recyclable || 0} kg.`,
        recommendation: 'Implement source-level segregation bins for organic composting and recyclables to divert general landfill waste.',
        priority: waste.general_waste_share_pct > 40 ? 'medium' : 'low',
        implementation_difficulty: 'easy',
        expected_impact_range: waste.by_type_co2e_kg?.general > 0
          ? `Estimated ${Math.round(waste.by_type_co2e_kg.general * 0.2)} - ${Math.round(waste.by_type_co2e_kg.general * 0.5)} kg CO2e`
          : null,
        assumptions: ['Based on DB waste factor difference between general and recyclable/organic streams.'],
        confidence_level: 'high',
      });
    }

    // 6. Carbon reduction target & Renewable target gap
    if (targets.carbon_reduction_target || targets.renewable_energy_target_pct !== null) {
      recs.push({
        category: 'carbon_target',
        finding: `Organization target tracking: reduction target "${targets.carbon_reduction_target || 'Not set'}", renewable target ${targets.renewable_energy_target_pct ?? 'Not set'}%.`,
        evidence: `Current renewable share is ${targets.current_renewable_share_pct}% (gap: ${targets.renewable_gap_pct ?? 'N/A'} percentage points).`,
        recommendation: 'Break annual carbon and renewable targets into quarterly facility milestones and review progress monthly.',
        priority: 'medium',
        implementation_difficulty: 'moderate',
        expected_impact_range: null,
        assumptions: ['Target alignment depends on consistent monthly reporting across all active facilities.'],
        confidence_level: 'medium',
      });
    }

    // 7. Unusual consumption detection
    if (anomalies.length > 0) {
      const top = anomalies[0];
      recs.push({
        category: 'unusual_consumption',
        finding: `Unusual consumption spike detected in ${top.category} on ${top.date}.`,
        evidence: `Recorded ${top.co2e_kg} kg CO2e (${top.value} ${top.unit || ''}), which is ${top.ratio_to_mean}x the category mean of ${top.category_mean_co2e_kg} kg CO2e (z-score: ${top.z_score}).`,
        recommendation: `Audit operational logs or equipment activity on ${top.date} for ${top.category} to identify whether the spike was caused by equipment faults, meter errors, or unscheduled loads.`,
        priority: top.severity === 'high' ? 'high' : 'medium',
        implementation_difficulty: 'easy',
        expected_impact_range: `Estimated ${Math.round(Math.max(0, top.co2e_kg - top.category_mean_co2e_kg) * 0.5)} - ${Math.round(Math.max(0, top.co2e_kg - top.category_mean_co2e_kg))} kg CO2e per avoided spike`,
        assumptions: ['Anomaly identified statistically (z-score >= 1.8 or >= 1.75x category mean).'],
        confidence_level: 'high',
      });
    }

    return { parsed: { recommendations: recs }, provider: 'deterministic_fallback', model: 'verified-rules-v1' };
  }

  if (taskType === 'monthly_report') {
    const mr = contextObj.monthly_report || {};
    const momText = mr.mom_change_kg !== null && mr.mom_change_kg !== undefined
      ? ` Compared to ${mr.previous_month} (${mr.previous_month_co2e_kg} kg CO2e), emissions changed by ${mr.mom_change_kg >= 0 ? '+' : ''}${mr.mom_change_kg} kg CO2e (${mr.mom_change_pct ?? 0}%).`
      : ' No prior month data is available for month-on-month comparison.';
    const cats = Object.entries(mr.by_category || {}).sort((a, b) => b[1] - a[1]);
    const topCat = cats.length > 0 ? `${cats[0][0]} (${cats[0][1]} kg CO2e)` : 'none recorded';

    return {
      parsed: {
        title: `Sustainability Report Explanation — ${mr.month}`,
        summary: `In ${mr.month}, verified organization emissions totaled ${mr.total_co2e_kg} kg CO2e across ${mr.record_count} records.${momText} The largest contributor was ${topCat}.`,
        highlights: [
          `Total verified emissions: ${mr.total_co2e_kg} kg CO2e`,
          `Top category: ${topCat}`,
          mr.anomalies_in_month?.length > 0
            ? `${mr.anomalies_in_month.length} unusual consumption spike(s) detected in ${mr.month}.`
            : `No statistical consumption anomalies detected in ${mr.month}.`,
        ],
        evidence_used: [
          `Monthly total: ${mr.total_co2e_kg} kg CO2e (${mr.record_count} records)`,
          ...cats.slice(0, 4).map(([k, v]) => `${k}: ${v} kg CO2e`),
        ],
        assumptions: ['Calculated strictly from recorded emission entries and verified database carbon factors.'],
        confidence_level: mr.record_count > 0 ? 'high' : 'low',
      },
      provider: 'deterministic_fallback',
      model: 'verified-rules-v1',
    };
  }

  if (taskType === 'what_if') {
    const wi = contextObj.what_if || {};
    const summary = wi.supported
      ? `Under this ${wi.scenario_type} scenario, verified total emissions are projected to shift from ${wi.baseline_total_co2e_kg} kg CO2e to ${wi.projected_total_co2e_kg} kg CO2e — an estimated reduction of ${wi.estimated_reduction_kg} kg CO2e (${wi.estimated_reduction_pct}%), subject to operational feasibility and stated assumptions.`
      : `This scenario cannot be modeled from current records: ${wi.reason || 'insufficient baseline data.'}`;
    return {
      parsed: {
        title: `What-If Scenario: ${wi.scenario_type}`,
        summary,
        highlights: wi.supported
          ? [
              `Baseline total: ${wi.baseline_total_co2e_kg} kg CO2e`,
              `Projected total: ${wi.projected_total_co2e_kg} kg CO2e`,
              `Estimated reduction range: ~${Math.round(wi.estimated_reduction_kg * 0.8)} - ${wi.estimated_reduction_kg} kg CO2e`,
            ]
          : [wi.reason || 'Insufficient baseline data'],
        evidence_used: [
          `Baseline total CO2e: ${wi.baseline_total_co2e_kg} kg`,
          ...(wi.parameters ? Object.entries(wi.parameters).map(([k, v]) => `${k}: ${v}`) : []),
        ],
        assumptions: wi.assumptions || ['Uses verified database emission factors.'],
        confidence_level: wi.supported ? 'high' : 'low',
      },
      provider: 'deterministic_fallback',
      model: 'verified-rules-v1',
    };
  }

  // Q&A fallback
  const q = String(contextObj.question || '').toLowerCase();
  const s = contextObj.summary || {};
  const highest = s.highest_emission_category;
  const elec = s.electricity || {};
  const fuel = s.fuel_efficiency || {};
  const waste = s.waste || {};
  const anomalies = s.unusual_consumption || [];
  const evidenceUsed = [];
  let answer = '';

  if (q.includes('electric') || q.includes('solar') || q.includes('renewable') || q.includes('kwh')) {
    answer = `Recorded electricity usage is ${elec.total_kwh || 0} kWh (${elec.total_co2e_kg || 0} kg CO2e), with ${elec.renewable_share_pct || 0}% from renewable sources (${elec.renewable_kwh || 0} kWh renewable vs ${elec.non_renewable_kwh || 0} kWh non-renewable).`;
    evidenceUsed.push(`Electricity total: ${elec.total_kwh || 0} kWh / ${elec.total_co2e_kg || 0} kg CO2e`);
  } else if (q.includes('fuel') || q.includes('transport') || q.includes('vehicle') || q.includes('mileage')) {
    answer = `Fuel & transport emissions total ${fuel.total_fuel_and_transport_co2e_kg || 0} kg CO2e. Mobile transport logged ${fuel.mobile_transport?.total_distance_km || 0} km with an effective efficiency of ${fuel.mobile_transport?.effective_km_per_liter || 'N/A'} km/L.`;
    evidenceUsed.push(`Fuel & transport CO2e: ${fuel.total_fuel_and_transport_co2e_kg || 0} kg`);
  } else if (q.includes('waste') || q.includes('recycl')) {
    answer = `Total recorded waste is ${waste.total_waste_kg || 0} kg (${waste.total_co2e_kg || 0} kg CO2e), with a ${waste.diversion_rate_pct || 0}% diversion rate (${waste.general_waste_share_pct || 0}% general waste).`;
    evidenceUsed.push(`Waste total: ${waste.total_waste_kg || 0} kg / ${waste.total_co2e_kg || 0} kg CO2e`);
  } else if (q.includes('spike') || q.includes('unusual') || q.includes('anomal')) {
    answer = anomalies.length > 0
      ? `Detected ${anomalies.length} unusual consumption event(s). The largest is ${anomalies[0].category} on ${anomalies[0].date} at ${anomalies[0].co2e_kg} kg CO2e (${anomalies[0].ratio_to_mean}x the category mean).`
      : 'No unusual consumption spikes were detected across categories with sufficient historical records.';
    evidenceUsed.push(...anomalies.slice(0, 3).map((a) => `${a.date} ${a.category}: ${a.co2e_kg} kg CO2e`));
  } else {
    answer = highest
      ? `Your organization has recorded ${s.totals?.total_co2e_kg || 0} kg CO2e across ${s.data_coverage?.total_records || 0} records. The highest-emission category is ${highest.category} at ${highest.co2e_kg} kg CO2e (${highest.share_pct}% of total).`
      : 'No emission records have been logged yet for this organization.';
    evidenceUsed.push(`Total CO2e: ${s.totals?.total_co2e_kg || 0} kg`);
  }

  return {
    parsed: {
      answer,
      evidence_used: evidenceUsed,
      assumptions: ['Answered strictly from verified historical records in the database.'],
      confidence_level: (s.data_coverage?.total_records || 0) > 0 ? 'high' : 'low',
    },
    provider: 'deterministic_fallback',
    model: 'verified-rules-v1',
  };
}

/**
 * Invokes the configured AI provider (or test override / deterministic fallback).
 */
async function invokeAiJson(taskType, prompt, contextObj, opts = {}) {
  if (typeof opts.aiCaller === 'function') {
    return opts.aiCaller(taskType, prompt, contextObj);
  }

  const provider = getConfiguredProvider();
  if (provider === 'openrouter') {
    try {
      return await callOpenRouterJson(prompt, contextObj);
    } catch (err) {
      if (opts.allowFallback !== false) {
        return generateDeterministicResponse(taskType, contextObj);
      }
      throw err;
    }
  }
  if (provider === 'gemini') {
    try {
      return await callGeminiJson(prompt, contextObj);
    } catch (err) {
      if (opts.allowFallback !== false) {
        return generateDeterministicResponse(taskType, contextObj);
      }
      throw err;
    }
  }
  if (provider === 'openai') {
    try {
      return await callOpenAiJson(prompt, contextObj);
    } catch (err) {
      if (opts.allowFallback !== false) {
        return generateDeterministicResponse(taskType, contextObj);
      }
      throw err;
    }
  }

  return generateDeterministicResponse(taskType, contextObj);
}

module.exports = {
  SYSTEM_GUARDRAIL_PROMPT,
  getConfiguredProvider,
  invokeAiJson,
  generateDeterministicResponse,
};
