import { Info } from 'lucide-react';

const ENERGY_SOURCES = [
  'Grid Electricity',
  'Natural Gas',
  'Coal',
  'Diesel / Fuel Oil',
  'Solar',
  'Wind',
  'Biomass',
  'Hydro',
  'Geothermal',
  'LPG',
];

const WASTE_CATEGORIES = [
  'Organic / Biodegradable',
  'Plastic',
  'Paper & Cardboard',
  'Metal',
  'E-Waste',
  'Hazardous',
  'Construction & Demolition',
  'Chemical',
  'Medical',
  'Textile',
];

const PRODUCTION_UNITS = [
  'Tonnes',
  'Kilograms',
  'Litres',
  'Units / Pieces',
  'Cubic metres',
  'Square metres',
  'MWh',
  'Not applicable',
];

const EMPLOYEE_RANGES = [
  '1–10',
  '11–50',
  '51–200',
  '201–500',
  '501–1,000',
  '1,001–5,000',
  '5,001–10,000',
  '10,000+',
];

export default function StepOperationalDetails({ formData, updateFormData }) {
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
        <h2 className="text-lg font-semibold text-gray-900">Operational Details</h2>
        <p className="text-sm text-gray-500">
          Help us understand your operations — fill in what's relevant to your industry
        </p>
      </div>

      {/* Info banner */}
      <div className="bg-primary-50 border border-primary-200 rounded-lg px-4 py-3 flex gap-2 items-start">
        <Info size={16} className="text-primary-600 mt-0.5 flex-shrink-0" />
        <p className="text-xs text-primary-800">
          All fields on this page are optional. Provide what's applicable — you can always update these later from your profile settings.
        </p>
      </div>

      {/* Employees & Facilities */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Number of Employees</label>
          <select
            value={formData.numberOfEmployees}
            onChange={(e) => updateFormData({ numberOfEmployees: e.target.value })}
            className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none bg-white"
          >
            <option value="">Select range</option>
            {EMPLOYEE_RANGES.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Number of Facilities</label>
          <input
            type="number"
            min="0"
            value={formData.numberOfFacilities}
            onChange={(e) => updateFormData({ numberOfFacilities: e.target.value })}
            className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
            placeholder="e.g. 3"
          />
        </div>
      </div>

      {/* Operating Days & Hours */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Operating Days per Week</label>
          <select
            value={formData.operatingDays}
            onChange={(e) => updateFormData({ operatingDays: e.target.value })}
            className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none bg-white"
          >
            <option value="">Select</option>
            {[5, 6, 7].map((d) => (
              <option key={d} value={d}>{d} days</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Average Operating Hours / Day</label>
          <input
            type="number"
            min="1"
            max="24"
            value={formData.averageOperatingHours}
            onChange={(e) => updateFormData({ averageOperatingHours: e.target.value })}
            className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
            placeholder="e.g. 8"
          />
        </div>
      </div>

      {/* Production */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Monthly Production Quantity</label>
          <input
            type="number"
            min="0"
            value={formData.monthlyProductionQty}
            onChange={(e) => updateFormData({ monthlyProductionQty: e.target.value })}
            className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
            placeholder="If applicable"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Production Unit</label>
          <select
            value={formData.productionUnit}
            onChange={(e) => updateFormData({ productionUnit: e.target.value })}
            className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none bg-white"
          >
            <option value="">Select unit</option>
            {PRODUCTION_UNITS.map((u) => (
              <option key={u} value={u}>{u}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Vehicles & Water */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Number of Vehicles</label>
          <input
            type="number"
            min="0"
            value={formData.numberOfVehicles}
            onChange={(e) => updateFormData({ numberOfVehicles: e.target.value })}
            className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
            placeholder="Fleet size"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Water Consumption (kL/month)</label>
          <input
            type="number"
            min="0"
            step="0.1"
            value={formData.waterConsumption}
            onChange={(e) => updateFormData({ waterConsumption: e.target.value })}
            className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
            placeholder="If available"
          />
        </div>
      </div>

      {/* Energy Sources — Chip select */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Main Energy Sources</label>
        <div className="flex flex-wrap gap-2">
          {ENERGY_SOURCES.map((source) => {
            const selected = (formData.mainEnergySources || []).includes(source);
            return (
              <button
                key={source}
                type="button"
                onClick={() => toggleArrayItem('mainEnergySources', source)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all duration-150 ${
                  selected
                    ? 'bg-primary-100 border-primary-400 text-primary-800'
                    : 'bg-white border-gray-300 text-gray-600 hover:border-primary-300 hover:text-primary-700'
                }`}
              >
                {source}
              </button>
            );
          })}
        </div>
      </div>

      {/* Renewable energy usage */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Renewable Energy Usage</label>
        <select
          value={formData.renewableEnergyUsage}
          onChange={(e) => updateFormData({ renewableEnergyUsage: e.target.value })}
          className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none bg-white"
        >
          <option value="">Select</option>
          <option value="none">None currently</option>
          <option value="partial">Partial — mixed sources</option>
          <option value="majority">Majority renewable</option>
          <option value="full">100% renewable</option>
        </select>
      </div>

      {/* Waste Categories — Chip select */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Waste Categories</label>
        <div className="flex flex-wrap gap-2">
          {WASTE_CATEGORIES.map((cat) => {
            const selected = (formData.wasteCategories || []).includes(cat);
            return (
              <button
                key={cat}
                type="button"
                onClick={() => toggleArrayItem('wasteCategories', cat)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all duration-150 ${
                  selected
                    ? 'bg-primary-100 border-primary-400 text-primary-800'
                    : 'bg-white border-gray-300 text-gray-600 hover:border-primary-300 hover:text-primary-700'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
