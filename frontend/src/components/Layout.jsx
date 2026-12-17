import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { resolveApiUrl } from '../api/client';
import {
  LayoutDashboard, Zap, Cpu, BarChart2, Lightbulb, Sparkles, Target, Trophy, Newspaper, Users, Layers, Award, User, Leaf, Menu, X, LogOut, LogIn
} from 'lucide-react';

const navItems = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/track', icon: Zap, label: 'Track Emission' },
  { to: '/device', icon: Cpu, label: 'My Device' },
  { to: '/reports', icon: BarChart2, label: 'Reports' },
  { to: '/recommendations', icon: Lightbulb, label: 'Insights' },
  { to: '/assistant', icon: Sparkles, label: 'AI Assistant' },
  { to: '/goals', icon: Target, label: 'Goals & Projects' },
  { to: '/leaderboard', icon: Trophy, label: 'Leaderboard' },
  { to: '/team', icon: Users, label: 'Team' },
  { to: '/modules', icon: Layers, label: 'ESG Hub' },
  { to: '/green-hub', icon: Newspaper, label: 'Green Hub' },
  { to: '/rewards', icon: Award, label: 'Rewards' },
  { to: '/profile', icon: User, label: 'Profile' },
];

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  // Close sidebar on route change (mobile)
  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  // Close sidebar on Escape key
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') setSidebarOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const sidebarContent = (
    <>
      {/* Logo header */}
      <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <Leaf className="text-primary-600" size={24} />
          <span className="text-xl font-bold text-primary-700">traCO2</span>
        </div>
        {/* Close button — visible only on mobile */}
        <button
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1 rounded-lg hover:bg-gray-100 text-gray-500"
          aria-label="Close menu"
        >
          <X size={20} />
        </button>
      </div>

      {/* Navigation links */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map(({ to, icon: Icon, label }) => {
          const active = location.pathname.startsWith(to);
          return (
            <Link
              key={to}
              to={to}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                active
                  ? 'bg-primary-50 text-primary-700'
                  : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              <Icon size={18} />
              {label}
            </Link>
          );
        })}
      </nav>

      {/* User info footer */}
      <div className="px-4 py-4 border-t border-gray-100">
        <div className="flex items-center gap-3 mb-3">
          {user?.profile_pic_url ? (
            <img src={resolveApiUrl(user.profile_pic_url)} className="w-8 h-8 rounded-full object-cover" alt="avatar" />
          ) : (
            <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center">
              <span className="text-primary-700 text-xs font-bold">{user?.name?.charAt(0)?.toUpperCase()}</span>
            </div>
          )}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-gray-900 truncate">{user?.name}</p>
            <p className="text-xs text-gray-500 truncate">{user?.email}</p>
          </div>
        </div>
        <Link
          to="/profile"
          className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-600 hover:bg-primary-50 hover:text-primary-700 rounded-lg transition-colors"
        >
          <User size={16} />
          Manage Profile
        </Link>
        {user ? (
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-3 py-2 mt-1 text-sm text-red-600 hover:bg-red-50 rounded-lg transition-colors font-medium"
          >
            <LogOut size={16} />
            Logout
          </button>
        ) : (
          <Link
            to="/login"
            className="w-full flex items-center gap-2 px-3 py-2 mt-1 text-sm text-primary-700 hover:bg-primary-50 rounded-lg transition-colors font-medium"
          >
            <LogIn size={16} />
            Login
          </Link>
        )}
      </div>
    </>
  );

  return (
    <div className="flex h-screen bg-gray-50">
      {/* ── Desktop sidebar (always visible on lg+) ── */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-white border-r border-gray-200 flex-shrink-0">
        {sidebarContent}
      </aside>

      {/* ── Mobile overlay backdrop ── */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* ── Mobile slide-in drawer ── */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-white flex flex-col shadow-xl transform transition-transform duration-300 ease-in-out lg:hidden ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* ── Main content area ── */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile top bar with hamburger */}
        <header className="lg:hidden flex items-center gap-3 px-4 py-3 bg-white border-b border-gray-200 sticky top-0 z-30">
          <button
            onClick={() => setSidebarOpen(true)}
            className="p-2 rounded-lg hover:bg-gray-100 text-gray-700"
            aria-label="Open menu"
          >
            <Menu size={22} />
          </button>
          <Leaf className="text-primary-600" size={20} />
          <span className="text-lg font-bold text-primary-700">traCO2</span>
        </header>

        <main className="flex-1 overflow-y-auto">
          <div className="p-4 sm:p-6 lg:p-8">{children}</div>
        </main>
      </div>
    </div>
  );
}
