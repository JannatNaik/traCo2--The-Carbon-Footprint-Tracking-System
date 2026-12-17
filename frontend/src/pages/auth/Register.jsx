import { useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Leaf, ChevronRight, ChevronLeft, Check, User, Building2, Settings, TreePine } from 'lucide-react';

import StepAccountDetails from './register/StepAccountDetails';
import StepOrganizationDetails from './register/StepOrganizationDetails';
import StepOperationalDetails from './register/StepOperationalDetails';
import StepSustainabilityProfile from './register/StepSustainabilityProfile';

const STEPS = [
  { id: 1, title: 'Account', icon: User, description: 'Personal details' },
  { id: 2, title: 'Organization', icon: Building2, description: 'Company info' },
  { id: 3, title: 'Operations', icon: Settings, description: 'Facility data' },
  { id: 4, title: 'Sustainability', icon: TreePine, description: 'Green profile' },
];

export default function Register() {
  const { register: authRegister } = useAuth();
  const navigate = useNavigate();

  const [currentStep, setCurrentStep] = useState(1);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Consolidated form data across all steps
  const [formData, setFormData] = useState({
    // Step 1 — Account
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
    phone: '',
    designation: '',
    profilePicture: null,
    profilePicturePreview: null,

    // Step 2 — Organization
    organizationName: '',
    organizationType: '',
    industrySector: '',
    companyWebsite: '',
    companyLogo: null,
    companyLogoPreview: null,
    country: '',
    state: '',
    city: '',
    businessAddress: '',
    registrationNumber: '',

    // Step 3 — Operational
    numberOfEmployees: '',
    numberOfFacilities: '',
    operatingDays: '',
    averageOperatingHours: '',
    monthlyProductionQty: '',
    productionUnit: '',
    numberOfVehicles: '',
    mainEnergySources: [],
    renewableEnergyUsage: '',
    wasteCategories: [],
    waterConsumption: '',

    // Step 4 — Sustainability
    baselineYear: '',
    carbonReductionTarget: '',
    renewableEnergyPercentage: '',
    environmentalCertifications: [],
    reportingPreferences: [],
  });

  // Step validation errors
  const [stepErrors, setStepErrors] = useState({});

  const updateFormData = useCallback((updates) => {
    setFormData(prev => ({ ...prev, ...updates }));
    // Clear validation errors for updated fields
    setStepErrors(prev => {
      const next = { ...prev };
      for (const key of Object.keys(updates)) {
        delete next[key];
      }
      return next;
    });
  }, []);

  const validateStep = (step) => {
    const errors = {};

    if (step === 1) {
      if (!formData.fullName.trim()) errors.fullName = 'Full name is required';
      if (!formData.email.trim()) errors.email = 'Email is required';
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) errors.email = 'Enter a valid email';
      if (!formData.password) errors.password = 'Password is required';
      else if (formData.password.length < 8) errors.password = 'Minimum 8 characters';
      else if (!/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(formData.password))
        errors.password = 'Must include uppercase, lowercase and a number';
      if (formData.password !== formData.confirmPassword) errors.confirmPassword = 'Passwords do not match';
      if (!formData.phone.trim()) errors.phone = 'Phone number is required';
      if (!formData.designation.trim()) errors.designation = 'Designation is required';
    }

    if (step === 2) {
      if (!formData.organizationName.trim()) errors.organizationName = 'Organization name is required';
      if (!formData.organizationType) errors.organizationType = 'Select an organization type';
      if (!formData.industrySector) errors.industrySector = 'Select an industry/sector';
      if (!formData.country.trim()) errors.country = 'Country is required';
      if (!formData.state.trim()) errors.state = 'State is required';
      if (!formData.city.trim()) errors.city = 'City is required';
      if (!formData.businessAddress.trim()) errors.businessAddress = 'Business address is required';
    }

    // Steps 3 and 4 have no mandatory fields — users fill what's relevant

    setStepErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleNext = () => {
    if (validateStep(currentStep)) {
      setCurrentStep(prev => Math.min(prev + 1, 4));
      setError('');
    }
  };

  const handleBack = () => {
    setCurrentStep(prev => Math.max(prev - 1, 1));
    setStepErrors({});
    setError('');
  };

  const handleSubmit = async () => {
    if (!validateStep(currentStep)) return;

    setLoading(true);
    setError('');

    try {
      const payload = new FormData();

      // Step 1
      payload.append('fullName', formData.fullName);
      payload.append('email', formData.email);
      payload.append('password', formData.password);
      payload.append('phone', formData.phone);
      payload.append('designation', formData.designation);
      if (formData.profilePicture) payload.append('profilePicture', formData.profilePicture);

      // Step 2
      payload.append('organizationName', formData.organizationName);
      payload.append('organizationType', formData.organizationType);
      payload.append('industrySector', formData.industrySector);
      payload.append('companyWebsite', formData.companyWebsite);
      if (formData.companyLogo) payload.append('companyLogo', formData.companyLogo);
      payload.append('country', formData.country);
      payload.append('state', formData.state);
      payload.append('city', formData.city);
      payload.append('businessAddress', formData.businessAddress);
      payload.append('registrationNumber', formData.registrationNumber);

      // Step 3
      payload.append('numberOfEmployees', formData.numberOfEmployees);
      payload.append('numberOfFacilities', formData.numberOfFacilities);
      payload.append('operatingDays', formData.operatingDays);
      payload.append('averageOperatingHours', formData.averageOperatingHours);
      payload.append('monthlyProductionQty', formData.monthlyProductionQty);
      payload.append('productionUnit', formData.productionUnit);
      payload.append('numberOfVehicles', formData.numberOfVehicles);
      payload.append('mainEnergySources', JSON.stringify(formData.mainEnergySources));
      payload.append('renewableEnergyUsage', formData.renewableEnergyUsage);
      payload.append('wasteCategories', JSON.stringify(formData.wasteCategories));
      payload.append('waterConsumption', formData.waterConsumption);

      // Step 4
      payload.append('baselineYear', formData.baselineYear);
      payload.append('carbonReductionTarget', formData.carbonReductionTarget);
      payload.append('renewableEnergyPercentage', formData.renewableEnergyPercentage);
      payload.append('environmentalCertifications', JSON.stringify(formData.environmentalCertifications));
      payload.append('reportingPreferences', JSON.stringify(formData.reportingPreferences));

      await authRegister(payload);
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.error || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const renderStepContent = () => {
    const props = { formData, updateFormData, errors: stepErrors };
    switch (currentStep) {
      case 1: return <StepAccountDetails {...props} />;
      case 2: return <StepOrganizationDetails {...props} />;
      case 3: return <StepOperationalDetails {...props} />;
      case 4: return <StepSustainabilityProfile {...props} />;
      default: return null;
    }
  };

  const progress = ((currentStep - 1) / (STEPS.length - 1)) * 100;

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 via-green-50 to-emerald-100 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-primary-600 to-primary-700 px-8 py-6 text-white">
          <div className="flex items-center gap-2 mb-4">
            <Leaf className="text-primary-200" size={28} />
            <span className="text-xl font-bold">traCO2</span>
          </div>
          <h1 className="text-2xl font-bold">Create your account</h1>
          <p className="text-primary-200 text-sm mt-1">Set up your organization's carbon tracking profile</p>
        </div>

        {/* Step Indicator */}
        <div className="px-8 pt-6">
          {/* Progress bar */}
          <div className="relative mb-6">
            <div className="h-1 bg-gray-200 rounded-full">
              <div
                className="h-1 bg-primary-500 rounded-full transition-all duration-500 ease-out"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          {/* Step labels */}
          <div className="flex justify-between">
            {STEPS.map((step) => {
              const Icon = step.icon;
              const isActive = currentStep === step.id;
              const isCompleted = currentStep > step.id;

              return (
                <button
                  key={step.id}
                  onClick={() => {
                    // Allow going back to completed steps
                    if (isCompleted) {
                      setCurrentStep(step.id);
                      setStepErrors({});
                    }
                  }}
                  className={`flex flex-col items-center gap-1.5 transition-all duration-200 ${
                    isCompleted ? 'cursor-pointer' : 'cursor-default'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300 ${
                      isActive
                        ? 'bg-primary-600 text-white shadow-lg shadow-primary-200 scale-110'
                        : isCompleted
                          ? 'bg-primary-100 text-primary-700'
                          : 'bg-gray-100 text-gray-400'
                    }`}
                  >
                    {isCompleted ? <Check size={18} /> : <Icon size={18} />}
                  </div>
                  <div className="text-center hidden sm:block">
                    <p
                      className={`text-xs font-semibold ${
                        isActive ? 'text-primary-700' : isCompleted ? 'text-primary-600' : 'text-gray-400'
                      }`}
                    >
                      {step.title}
                    </p>
                    <p className="text-[10px] text-gray-400">{step.description}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <div className="mx-8 mt-4 bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm">
            {error}
          </div>
        )}

        {/* Form Content */}
        <div className="px-8 py-6">{renderStepContent()}</div>

        {/* Footer */}
        <div className="px-8 pb-6 flex items-center justify-between border-t border-gray-100 pt-4">
          <div>
            {currentStep > 1 && (
              <button
                type="button"
                onClick={handleBack}
                className="flex items-center gap-1 text-gray-600 hover:text-gray-900 font-medium text-sm transition-colors"
              >
                <ChevronLeft size={18} />
                Back
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            {currentStep < 4 && currentStep > 2 && (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={loading}
                className="text-primary-600 hover:text-primary-700 font-medium text-sm transition-colors disabled:opacity-60"
              >
                Skip & Complete Later
              </button>
            )}
            {currentStep < 4 ? (
              <button
                type="button"
                onClick={handleNext}
                className="flex items-center gap-1 bg-primary-600 text-white rounded-lg px-6 py-2.5 font-medium hover:bg-primary-700 transition-colors text-sm shadow-sm"
              >
                Continue
                <ChevronRight size={18} />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={loading}
                className="flex items-center gap-1 bg-primary-600 text-white rounded-lg px-6 py-2.5 font-medium hover:bg-primary-700 transition-colors text-sm shadow-sm disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <svg className="animate-spin h-4 w-4 text-white" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Creating account...
                  </>
                ) : (
                  <>
                    Complete Registration
                    <Check size={18} />
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Login Link */}
        <div className="px-8 pb-6 text-center">
          <p className="text-sm text-gray-500">
            Already have an account?{' '}
            <Link to="/login" className="text-primary-600 hover:underline font-medium">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
