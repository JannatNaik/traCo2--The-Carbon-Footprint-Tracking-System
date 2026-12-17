import { Info, Award } from 'lucide-react';

const CERTIFICATIONS = [
  'ISO 14001',
  'ISO 50001',
  'LEED',
  'BREEAM',
  'GRI Standards',
  'CDP',
  'Science Based Targets (SBTi)',
  'B Corp',
  'Carbon Trust Standard',
  'Green Building Council',
  'EcoVadis',
  'None yet',
];

const REPORTING_PREFERENCES = [
  'GHG Protocol',
  'CDP Reporting',
  'GRI Standards',
  'TCFD',
  'BRSR (India)',
  'EU CSRD',
  'Custom / Internal',
  'Not sure yet',
];

const currentYear = new Date().getFullYear();
const BASELINE_YEARS = Array.from({ length: 15 }, (_, i) => currentYear - i);

export default function StepSustainabilityProfile({ formData, updateFormData }) {
  const toggleArrayItem = (field, item) => {
    const current = formData[field] || [];
    const updated = current.includes(item)
      ? current.filter((i) => i !== item)
      : [...current, item];
    updateFormData({ [field]: updated });
  };

  return (
    <div className="space-y-5">
      <div className="mb-1">
        <h2 className="text-lg font-semibold text-gray-900">Sustainability Profile</h2>
        <p className="text-sm text-gray-500">
          Set your sustainability baseline — you can complete or update this anytime
        </p>
      </div>

      {/* Info banner */}
      <div className="bg-primary-50 border border-primary-200 rounded-lg px-4 py-3 flex gap-2 items-start">
        <Info size={16} className="text-primary-600 mt-0.5 flex-shrink-0" />
        <p className="text-xs text-primary-800">
          All fields here are optional. It's perfectly fine to skip this section and set up your sustainability profile later from the dashboard.
        </p>
      </div>

      {/* Baseline Year */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Baseline Year</label>
        <select
          value={formData.baselineYear}
          onChange={(e) => updateFormData({ baselineYear: e.target.value })}
          className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none bg-white"
        >
          <option value="">Select year</option>
          {BASELINE_YEARS.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
        <p className="text-xs text-gray-400 mt-1">The reference year for measuring your carbon reduction progress</p>
      </div>

      {/* Carbon Reduction Target */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Carbon Reduction Target</label>
        <div className="relative">
          <input
            type="text"
            value={formData.carbonReductionTarget}
            onChange={(e) => updateFormData({ carbonReductionTarget: e.target.value })}
            className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
            placeholder="e.g. 30% by 2030, net-zero by 2050"
          />
        </div>
      </div>

      {/* Renewable Energy Percentage */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Current Renewable Energy Percentage
        </label>
        <div className="flex items-center gap-3">
          <div className="flex-1">
            <input
              type="range"
              min="0"
              max="100"
              step="5"
              value={formData.renewableEnergyPercentage || 0}
              onChange={(e) => updateFormData({ renewableEnergyPercentage: e.target.value })}
              className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-primary-600"
            />
            <div className="flex justify-between text-[10px] text-gray-400 mt-0.5 px-0.5">
              <span>0%</span>
              <span>50%</span>
              <span>100%</span>
            </div>
          </div>
          <span className="text-sm font-semibold text-primary-700 min-w-[3rem] text-right">
            {formData.renewableEnergyPercentage || 0}%
          </span>
        </div>
      </div>

      {/* Environmental Certifications — Chip select */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          <Award size={14} className="inline mr-1 text-primary-600" />
          Environmental Certifications
        </label>
        <div className="flex flex-wrap gap-2">
          {CERTIFICATIONS.map((cert) => {
            const selected = (formData.environmentalCertifications || []).includes(cert);
            return (
              <button
                key={cert}
                type="button"
                onClick={() => toggleArrayItem('environmentalCertifications', cert)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all duration-150 ${
                  selected
                    ? 'bg-primary-100 border-primary-400 text-primary-800'
                    : 'bg-white border-gray-300 text-gray-600 hover:border-primary-300 hover:text-primary-700'
                }`}
              >
                {cert}
              </button>
            );
          })}
        </div>
      </div>

      {/* Reporting Preferences — Chip select */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Sustainability Reporting Preferences</label>
        <div className="flex flex-wrap gap-2">
          {REPORTING_PREFERENCES.map((pref) => {
            const selected = (formData.reportingPreferences || []).includes(pref);
            return (
              <button
                key={pref}
                type="button"
                onClick={() => toggleArrayItem('reportingPreferences', pref)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all duration-150 ${
                  selected
                    ? 'bg-primary-100 border-primary-400 text-primary-800'
                    : 'bg-white border-gray-300 text-gray-600 hover:border-primary-300 hover:text-primary-700'
                }`}
              >
                {pref}
              </button>
            );
          })}
        </div>
      </div>

      {/* Completion note */}
      <div className="bg-gray-50 rounded-lg px-4 py-3 border border-gray-200">
        <p className="text-sm text-gray-600">
          🎉 You're almost there! Click <strong>Complete Registration</strong> to create your account.
          You can always revisit and update your sustainability profile from the dashboard.
        </p>
      </div>
    </div>
  );
}
