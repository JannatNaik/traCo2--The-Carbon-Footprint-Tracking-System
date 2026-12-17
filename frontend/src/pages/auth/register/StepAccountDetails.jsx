import { useState, useRef } from 'react';
import { Eye, EyeOff, Upload, X } from 'lucide-react';

export default function StepAccountDetails({ formData, updateFormData, errors }) {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const fileRef = useRef(null);

  const handlePictureChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        alert('Profile picture must be under 2 MB');
        return;
      }
      updateFormData({
        profilePicture: file,
        profilePicturePreview: URL.createObjectURL(file),
      });
    }
  };

  const removePicture = () => {
    updateFormData({ profilePicture: null, profilePicturePreview: null });
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <div className="space-y-5">
      <div className="mb-1">
        <h2 className="text-lg font-semibold text-gray-900">Account Details</h2>
        <p className="text-sm text-gray-500">Tell us about the primary contact person</p>
      </div>

      {/* Profile Picture */}
      <div className="flex items-center gap-4">
        <div
          className="relative w-16 h-16 rounded-full bg-gray-100 border-2 border-dashed border-gray-300 flex items-center justify-center overflow-hidden cursor-pointer hover:border-primary-400 transition-colors"
          onClick={() => fileRef.current?.click()}
        >
          {formData.profilePicturePreview ? (
            <img src={formData.profilePicturePreview} alt="Profile" className="w-full h-full object-cover" />
          ) : (
            <Upload size={20} className="text-gray-400" />
          )}
        </div>
        <div>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="text-sm text-primary-600 hover:text-primary-700 font-medium"
          >
            Upload photo
          </button>
          <p className="text-xs text-gray-400 mt-0.5">Optional · Max 2 MB</p>
          {formData.profilePicturePreview && (
            <button type="button" onClick={removePicture} className="text-xs text-red-500 hover:text-red-600 flex items-center gap-0.5 mt-0.5">
              <X size={12} /> Remove
            </button>
          )}
        </div>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handlePictureChange} />
      </div>

      {/* Full Name */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Full Name <span className="text-red-500">*</span>
        </label>
        <input
          type="text"
          value={formData.fullName}
          onChange={(e) => updateFormData({ fullName: e.target.value })}
          className={`w-full border rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-colors ${
            errors.fullName ? 'border-red-400 bg-red-50' : 'border-gray-300'
          }`}
          placeholder="Enter your full name"
        />
        {errors.fullName && <p className="text-red-500 text-xs mt-1">{errors.fullName}</p>}
      </div>

      {/* Email & Phone — 2-column */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Official Email <span className="text-red-500">*</span>
          </label>
          <input
            type="email"
            value={formData.email}
            onChange={(e) => updateFormData({ email: e.target.value })}
            className={`w-full border rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-colors ${
              errors.email ? 'border-red-400 bg-red-50' : 'border-gray-300'
            }`}
            placeholder="you@company.com"
          />
          {errors.email && <p className="text-red-500 text-xs mt-1">{errors.email}</p>}
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Phone Number <span className="text-red-500">*</span>
          </label>
          <input
            type="tel"
            value={formData.phone}
            onChange={(e) => updateFormData({ phone: e.target.value })}
            className={`w-full border rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-colors ${
              errors.phone ? 'border-red-400 bg-red-50' : 'border-gray-300'
            }`}
            placeholder="+91 98765 43210"
          />
          {errors.phone && <p className="text-red-500 text-xs mt-1">{errors.phone}</p>}
        </div>
      </div>

      {/* Designation */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Designation <span className="text-red-500">*</span>
        </label>
        <input
          type="text"
          value={formData.designation}
          onChange={(e) => updateFormData({ designation: e.target.value })}
          className={`w-full border rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-colors ${
            errors.designation ? 'border-red-400 bg-red-50' : 'border-gray-300'
          }`}
          placeholder="e.g. Sustainability Manager, Operations Director"
        />
        {errors.designation && <p className="text-red-500 text-xs mt-1">{errors.designation}</p>}
      </div>

      {/* Password & Confirm */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Password <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              value={formData.password}
              onChange={(e) => updateFormData({ password: e.target.value })}
              className={`w-full border rounded-lg px-4 py-2.5 pr-10 text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-colors ${
                errors.password ? 'border-red-400 bg-red-50' : 'border-gray-300'
              }`}
              placeholder="Min. 8 characters"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          {errors.password && <p className="text-red-500 text-xs mt-1">{errors.password}</p>}
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Confirm Password <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <input
              type={showConfirm ? 'text' : 'password'}
              value={formData.confirmPassword}
              onChange={(e) => updateFormData({ confirmPassword: e.target.value })}
              className={`w-full border rounded-lg px-4 py-2.5 pr-10 text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition-colors ${
                errors.confirmPassword ? 'border-red-400 bg-red-50' : 'border-gray-300'
              }`}
              placeholder="Re-enter password"
            />
            <button
              type="button"
              onClick={() => setShowConfirm(!showConfirm)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          {errors.confirmPassword && <p className="text-red-500 text-xs mt-1">{errors.confirmPassword}</p>}
        </div>
      </div>

      {/* Password strength hint */}
      {formData.password && (
        <div className="flex gap-1.5">
          {[
            { test: formData.password.length >= 8, label: '8+ chars' },
            { test: /[A-Z]/.test(formData.password), label: 'Uppercase' },
            { test: /[a-z]/.test(formData.password), label: 'Lowercase' },
            { test: /\d/.test(formData.password), label: 'Number' },
          ].map((rule) => (
            <span
              key={rule.label}
              className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                rule.test ? 'bg-primary-100 text-primary-700' : 'bg-gray-100 text-gray-400'
              }`}
            >
              {rule.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
