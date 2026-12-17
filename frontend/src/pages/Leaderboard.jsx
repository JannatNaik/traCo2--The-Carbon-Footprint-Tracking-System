import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Trophy, ShieldCheck, Award, Lock, Filter } from 'lucide-react';
import { getLeaderboard, getDVerdexBadges } from '../api/leaderboard';
import LoadingSpinner from '../components/LoadingSpinner';

const CATEGORY_LABELS = {
  monthly_champions: 'Monthly Champions',
  annual_champions: 'Annual Champions',
  best_carbon_reduction: 'Best Carbon Reduction %',
  best_energy_efficiency: 'Best Energy Efficiency',
  highest_renewable_adoption: 'Highest Renewable Adoption',
  best_waste_management: 'Best Waste Management',
  most_improved: 'Most Improved Organization',
  industry_top_performers: 'Industry-Wise Top Performers',
};

const TIER_STYLES = {
  independently_verified: { label: 'Independently Verified', cls: 'bg-emerald-100 text-emerald-800' },
  iot_verified: { label: 'IoT Verified', cls: 'bg-blue-100 text-blue-800' },
  self_reported: { label: 'Self-Reported', cls: 'bg-gray-100 text-gray-700' },
};

export default function Leaderboard() {
  const [period, setPeriod] = useState('monthly');
  const [category, setCategory] = useState('monthly_champions');
  const [industry, setIndustry] = useState('');
  const [verificationTier, setVerificationTier] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['dverdex-leaderboard', period, category, industry, verificationTier],
    queryFn: () =>
      getLeaderboard({
        period,
        category,
        ...(industry ? { industry } : {}),
        ...(verificationTier ? { verification_tier: verificationTier } : {}),
      }),
  });

  const { data: badgesData } = useQuery({
    queryKey: ['dverdex-badges'],
    queryFn: getDVerdexBadges,
  });

  if (isLoading) return <LoadingSpinner />;

  const entries = data?.leaderboard || [];
  const industries = data?.industries || [];
  const myOrg = data?.my_organization;
  const badges = badgesData?.badges || [];

  const handlePeriodChange = (nextPeriod) => {
    setPeriod(nextPeriod);
    if (category === 'monthly_champions' || category === 'annual_champions') {
      setCategory(nextPeriod === 'yearly' ? 'annual_champions' : 'monthly_champions');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Trophy className="text-amber-500" size={24} />
            TraCO2 Green Impact Leaderboard
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Fairness-normalized rankings using per-unit, per-employee, baseline reduction %, data completeness, and verification tiers.
          </p>
        </div>

        {/* Monthly / Yearly toggle */}
        <div className="inline-flex rounded-xl border bg-white p-1">
          <button
            onClick={() => handlePeriodChange('monthly')}
            className={`px-4 py-1.5 text-sm font-medium rounded-lg ${period === 'monthly' ? 'bg-primary-600 text-white' : 'text-gray-600'}`}
          >
            Monthly
          </button>
          <button
            onClick={() => handlePeriodChange('yearly')}
            className={`px-4 py-1.5 text-sm font-medium rounded-lg ${period === 'yearly' ? 'bg-primary-600 text-white' : 'text-gray-600'}`}
          >
            Yearly
          </button>
        </div>
      </div>

      {/* Fairness Banner */}
      <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 flex items-start gap-3">
        <ShieldCheck className="text-blue-700 mt-0.5 flex-shrink-0" size={18} />
        <p className="text-xs text-blue-900">
          <strong>Normalized Fairness Standard:</strong> Organizations are never ranked by absolute emissions alone. Scores combine baseline reduction %, emissions per production unit &amp; per employee, renewable adoption, waste diversion, and data completeness. Only authorized backend processes update persisted scores.
        </p>
      </div>

      {/* My Organization Summary */}
      {myOrg && (
        <div className="bg-white rounded-xl border-2 border-primary-200 p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-gray-500 uppercase">Your Organization Rank</p>
            <p className="text-xl font-bold text-gray-900">
              #{myOrg.rank} — {myOrg.organization_name}
            </p>
            <p className="text-xs text-gray-500 mt-0.5">
              Completeness: {myOrg.data_completeness_pct}% • Composite Score: {myOrg.composite_score}/100
            </p>
          </div>
          <span className={`px-3 py-1 rounded-full text-xs font-semibold ${(TIER_STYLES[myOrg.verification_tier] || TIER_STYLES.self_reported).cls}`}>
            {(TIER_STYLES[myOrg.verification_tier] || TIER_STYLES.self_reported).label}
          </span>
        </div>
      )}

      {/* D-Verdex Badges */}
      <div className="bg-white rounded-xl border p-5">
        <h2 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
          <Award size={18} className="text-primary-600" /> TraCO2 Badges
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {badges.map((b) => (
            <div
              key={b.key}
              className={`rounded-xl border p-3 text-center ${b.earned ? 'border-primary-200 bg-primary-50/40' : 'border-gray-100 opacity-60'}`}
            >
              <div className="relative inline-block text-3xl mb-1">
                <span>{b.icon}</span>
                {!b.earned && (
                  <span className="absolute -right-2 -top-1 bg-white rounded-full p-0.5 shadow">
                    <Lock size={12} className="text-gray-400" />
                  </span>
                )}
              </div>
              <p className="text-xs font-semibold text-gray-800">{b.name}</p>
              <p className="text-[11px] text-gray-500 mt-0.5">{b.description}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border p-4 flex flex-wrap items-center gap-3">
        <Filter size={16} className="text-gray-400" />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="border rounded-lg px-3 py-1.5 text-sm"
        >
          {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
            <option key={k} value={k}>{label}</option>
          ))}
        </select>

        <select
          value={industry}
          onChange={(e) => setIndustry(e.target.value)}
          className="border rounded-lg px-3 py-1.5 text-sm"
        >
          <option value="">All Industries</option>
          {industries.map((ind) => (
            <option key={ind} value={ind}>{ind}</option>
          ))}
        </select>

        <select
          value={verificationTier}
          onChange={(e) => setVerificationTier(e.target.value)}
          className="border rounded-lg px-3 py-1.5 text-sm"
        >
          <option value="">All Verification Tiers</option>
          <option value="independently_verified">Independently Verified</option>
          <option value="iot_verified">IoT Verified</option>
          <option value="self_reported">Self-Reported</option>
        </select>
      </div>

      {/* Leaderboard Table */}
      <div className="bg-white rounded-xl border overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-xs text-gray-500 uppercase bg-gray-50 border-b">
            <tr>
              <th className="px-4 py-3">Rank</th>
              <th className="px-4 py-3">Organization</th>
              <th className="px-4 py-3">Verification</th>
              <th className="px-4 py-3">Completeness</th>
              <th className="px-4 py-3">Reduction vs Baseline</th>
              <th className="px-4 py-3">Per Employee / Unit</th>
              <th className="px-4 py-3">Renewable %</th>
              <th className="px-4 py-3">Category Score</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {entries.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-gray-400">
                  No organizations match the current filter.
                </td>
              </tr>
            ) : (
              entries.map((e) => {
                const tier = TIER_STYLES[e.verification_tier] || TIER_STYLES.self_reported;
                const m = e.normalized_metrics;
                return (
                  <tr key={e.org_id} className={!e.meets_completeness_threshold ? 'bg-gray-50/70 text-gray-400' : ''}>
                    <td className="px-4 py-3 font-bold">#{e.rank}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-gray-900">{e.organization_name}</p>
                      <p className="text-xs text-gray-500">{e.industry_sector}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${tier.cls}`}>
                        {tier.label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {e.data_completeness_pct}%
                      {!e.meets_completeness_threshold && (
                        <span className="block text-[10px] text-amber-600">Below threshold</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {m.reduction_pct_vs_baseline !== null ? `${m.reduction_pct_vs_baseline}%` : '—'}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div>Emp: {m.emissions_per_employee !== null ? `${m.emissions_per_employee} kg` : '—'}</div>
                      <div>Unit: {m.emissions_per_production_unit !== null ? `${m.emissions_per_production_unit} kg` : '—'}</div>
                    </td>
                    <td className="px-4 py-3">{m.renewable_adoption_pct}%</td>
                    <td className="px-4 py-3 font-bold text-primary-700">{e.category_score}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
