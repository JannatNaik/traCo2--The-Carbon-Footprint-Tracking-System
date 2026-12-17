import { useRef } from 'react';
import { Upload, X, Globe, Building } from 'lucide-react';

const ORG_TYPES = [
  'Private Limited',
  'Public Limited',
  'Partnership',
  'LLP',
  'Sole Proprietorship',
  'Government',
  'NGO / Non-Profit',
  'Educational Institution',
  'Other',
];

const INDUSTRIES = [
  'Manufacturing',
  'Information Technology',
  'Energy & Utilities',
  'Transportation & Logistics',
  'Healthcare',
  'Construction & Real Estate',
  'Agriculture & Food Processing',
  'Retail & E-Commerce',
  'Hospitality & Tourism',
  'Financial Services',
  'Education',
  'Mining & Metals',
  'Chemicals & Pharmaceuticals',
  'Textiles & Apparel',
  'Telecommunications',
  'Other',
];

const COUNTRIES = [
  'India', 'United States', 'United Kingdom', 'Canada', 'Australia',
  'Germany', 'France', 'Japan', 'Singapore', 'UAE',
  'Brazil', 'South Africa', 'China', 'South Korea', 'Netherlands',
  'Other',
];

export default function StepOrganizationDetails({ formData, updateFormData, errors }) {
  const logoRef = useRef(null);

  const handleLogoChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        alert('Logo must be under 2 MB');
        return;
      }
      updateFormData({
        companyLogo: file,
        companyLogoPreview: URL.createObjectURL(file),
      });
    }
  };

  const removeLogo = () => {
    updateFormData({ companyLogo: null, companyLogoPreview: null });
    if (logoRef.current) logoRef.current.value = '';
  };

  return (
    <div className="space-y-5">
      <div className="mb-1">
        <h2 className="text-lg font-semibold text-gray-900">Organization Details</h2>
        <p className="text-sm text-gray-500">Tell us about your company or organization</p>
      </div>

      {/* Organization Name & Type */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Organization Name <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={formData.organizationName}
            onChange={(e) => updateFormData({ organizationName: e.target.value })}
            className={`w-full border rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-colors ${
              errors.organizationName ? 'border-red-400 bg-red-50' : 'border-gray-300'
            }`}
            placeholder="Acme Corporation"
          />
          {errors.organizationName && <p className="text-red-500 text-xs mt-1">{errors.organizationName}</p>}
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Organization Type <span className="text-red-500">*</span>
          </label>
          <select
            value={formData.organizationType}
            onChange={(e) => updateFormData({ organizationType: e.target.value })}
            className={`w-full border rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-colors bg-white ${
              errors.organizationType ? 'border-red-400 bg-red-50' : 'border-gray-300'
            }`}
          >
            <option value="">Select type</option>
            {ORG_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          {errors.organizationType && <p className="text-red-500 text-xs mt-1">{errors.organizationType}</p>}
        </div>
      </div>

      {/* Industry & Website */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Industry / Sector <span className="text-red-500">*</span>
          </label>
          <select
            value={formData.industrySector}
            onChange={(e) => updateFormData({ industrySector: e.target.value })}
            className={`w-full border rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-colors bg-white ${
              errors.industrySector ? 'border-red-400 bg-red-50' : 'border-gray-300'
            }`}
          >
            <option value="">Select industry</option>
            {INDUSTRIES.map((i) => (
              <option key={i} value={i}>{i}</option>
            ))}
          </select>
          {errors.industrySector && <p className="text-red-500 text-xs mt-1">{errors.industrySector}</p>}
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Company Website</label>
          <div className="relative">
            <Globe size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="url"
              value={formData.companyWebsite}
              onChange={(e) => updateFormData({ companyWebsite: e.target.value })}
              className="w-full border border-gray-300 rounded-lg pl-9 pr-4 py-2.5 text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-colors"
              placeholder="https://www.example.com"
            />
          </div>
        </div>
      </div>

      {/* Company Logo */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Company Logo</label>
        <div className="flex items-center gap-4">
          <div
            className="w-14 h-14 rounded-lg bg-gray-50 border-2 border-dashed border-gray-300 flex items-center justify-center overflow-hidden cursor-pointer hover:border-primary-400 transition-colors"
            onClick={() => logoRef.current?.click()}
          >
            {formData.companyLogoPreview ? (
              <img src={formData.companyLogoPreview} alt="Logo" className="w-full h-full object-contain p-1" />
            ) : (
              <Building size={20} className="text-gray-400" />
            )}
          </div>
          <div>
            <button
              type="button"
              onClick={() => logoRef.current?.click()}
              className="text-sm text-primary-600 hover:text-primary-700 font-medium"
            >
              Upload logo
            </button>
            <p className="text-xs text-gray-400 mt-0.5">PNG, JPG · Max 2 MB</p>
            {formData.companyLogoPreview && (
              <button type="button" onClick={removeLogo} className="text-xs text-red-500 hover:text-red-600 flex items-center gap-0.5 mt-0.5">
                <X size={12} /> Remove
              </button>
            )}
          </div>
          <input ref={logoRef} type="file" accept="image/*" className="hidden" onChange={handleLogoChange} />
        </div>
      </div>

      {/* Country, State, City */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Country <span className="text-red-500">*</span>
          </label>
          <select
            value={formData.country}
            onChange={(e) => updateFormData({ country: e.target.value })}
            className={`w-full border rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-colors bg-white ${
              errors.country ? 'border-red-400 bg-red-50' : 'border-gray-300'
            }`}
          >
            <option value="">Select country</option>
            {COUNTRIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          {errors.country && <p className="text-red-500 text-xs mt-1">{errors.country}</p>}
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            State <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={formData.state}
            onChange={(e) => updateFormData({ state: e.target.value })}
            className={`w-full border rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-colors ${
              errors.state ? 'border-red-400 bg-red-50' : 'border-gray-300'
            }`}
            placeholder="State / Province"
          />
          {errors.state && <p className="text-red-500 text-xs mt-1">{errors.state}</p>}
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            City <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={formData.city}
            onChange={(e) => updateFormData({ city: e.target.value })}
            className={`w-full border rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-colors ${
              errors.city ? 'border-red-400 bg-red-50' : 'border-gray-300'
            }`}
            placeholder="City"
          />
          {errors.city && <p className="text-red-500 text-xs mt-1">{errors.city}</p>}
        </div>
      </div>

      {/* Business Address */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Business Address <span className="text-red-500">*</span>
        </label>
        <textarea
          rows={2}
          value={formData.businessAddress}
          onChange={(e) => updateFormData({ businessAddress: e.target.value })}
          className={`w-full border rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-colors resize-none ${
            errors.businessAddress ? 'border-red-400 bg-red-50' : 'border-gray-300'
          }`}
          placeholder="Street address, building, floor"
        />
        {errors.businessAddress && <p className="text-red-500 text-xs mt-1">{errors.businessAddress}</p>}
      </div>

      {/* GSTIN/CIN */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          GSTIN / CIN / Registration Number
        </label>
        <input
          type="text"
          value={formData.registrationNumber}
          onChange={(e) => updateFormData({ registrationNumber: e.target.value })}
          className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-colors"
          placeholder="Optional — e.g. 22AAAAA0000A1Z5"
        />
        <p className="text-xs text-gray-400 mt-1">Optional · Useful for compliance reporting</p>
      </div>
    </div>
  );
}
