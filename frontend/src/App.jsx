import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';
import LoadingSpinner from './components/LoadingSpinner';
import ApiConnectionBanner from './components/ApiConnectionBanner';

const Login = lazy(() => import('./pages/auth/Login'));
const Register = lazy(() => import('./pages/auth/Register'));
const ForgotPassword = lazy(() => import('./pages/auth/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/auth/ResetPassword'));

const Dashboard = lazy(() => import('./pages/Dashboard'));
const TrackEmission = lazy(() => import('./pages/TrackEmission'));
const MyDevice = lazy(() => import('./pages/MyDevice'));
const Reports = lazy(() => import('./pages/Reports'));
const Recommendations = lazy(() => import('./pages/Recommendations'));
const AiAssistant = lazy(() => import('./pages/AiAssistant'));
const GoalsProjects = lazy(() => import('./pages/GoalsProjects'));
const Leaderboard = lazy(() => import('./pages/Leaderboard'));
const GreenHub = lazy(() => import('./pages/GreenHub'));
const TeamManagement = lazy(() => import('./pages/TeamManagement'));
const PublicHome = lazy(() => import('./pages/PublicHome'));
const PlatformModules = lazy(() => import('./pages/PlatformModules'));
const Rewards = lazy(() => import('./pages/Rewards'));
const Profile = lazy(() => import('./pages/Profile'));
const NotFound = lazy(() => import('./pages/NotFound'));

const AdminLogin = lazy(() => import('./pages/admin/AdminLogin'));
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const Users = lazy(() => import('./pages/admin/Users'));
const Devices = lazy(() => import('./pages/admin/Devices'));
const SensorData = lazy(() => import('./pages/admin/SensorData'));
const CarbonFactors = lazy(() => import('./pages/admin/CarbonFactors'));
const AdminRewards = lazy(() => import('./pages/admin/AdminRewards'));
const AdminGreenContent = lazy(() => import('./pages/admin/AdminGreenContent'));

export default function App() {
  return (
    <AuthProvider>
      <ApiConnectionBanner />
      <Suspense fallback={<LoadingSpinner fullScreen />}>
        <Routes>
          {/* Public routes */}
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/green-hub" element={<GreenHub />} />
          <Route path="/" element={<PublicHome />} />

          {/* Protected user routes */}
          <Route path="/dashboard" element={<ProtectedRoute><Layout><Dashboard /></Layout></ProtectedRoute>} />
          <Route path="/track" element={<ProtectedRoute><Layout><TrackEmission /></Layout></ProtectedRoute>} />
          <Route path="/device" element={<ProtectedRoute><Layout><MyDevice /></Layout></ProtectedRoute>} />
          <Route path="/reports" element={<ProtectedRoute><Layout><Reports /></Layout></ProtectedRoute>} />
          <Route path="/recommendations" element={<ProtectedRoute><Layout><Recommendations /></Layout></ProtectedRoute>} />
          <Route path="/assistant" element={<ProtectedRoute><Layout><AiAssistant /></Layout></ProtectedRoute>} />
          <Route path="/goals" element={<ProtectedRoute><Layout><GoalsProjects /></Layout></ProtectedRoute>} />
          <Route path="/leaderboard" element={<ProtectedRoute><Layout><Leaderboard /></Layout></ProtectedRoute>} />
          <Route path="/team" element={<ProtectedRoute><Layout><TeamManagement /></Layout></ProtectedRoute>} />
          <Route path="/modules" element={<ProtectedRoute><Layout><PlatformModules /></Layout></ProtectedRoute>} />
          <Route path="/rewards" element={<ProtectedRoute><Layout><Rewards /></Layout></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute><Layout><Profile /></Layout></ProtectedRoute>} />

          {/* Admin routes */}
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin/dashboard" element={<AdminDashboard />} />
          <Route path="/admin/users" element={<Users />} />
          <Route path="/admin/devices" element={<Devices />} />
          <Route path="/admin/sensor-data" element={<SensorData />} />
          <Route path="/admin/carbon-factors" element={<CarbonFactors />} />
          <Route path="/admin/rewards" element={<AdminRewards />} />
          <Route path="/admin/green-content" element={<AdminGreenContent />} />
          <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />

          {/* 404 Not Found */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </AuthProvider>
  );
}
