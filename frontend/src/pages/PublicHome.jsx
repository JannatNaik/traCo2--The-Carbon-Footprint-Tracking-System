import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Leaf, Cpu, Sparkles, Trophy, Award, ArrowRight, ShieldCheck, Globe,
  CheckCircle2, ExternalLink, Mail, Building2
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import client from '../api/client';
import { getPublicGreenHub } from '../api/greenContent';

export default function PublicHome() {
  const { user, logout } = useAuth();

  const { data: greenHub } = useQuery({
    queryKey: ['public-home-green-hub'],
    queryFn: () => getPublicGreenHub({}),
  });

  const { data: publicLb } = useQuery({
    queryKey: ['public-home-leaderboard'],
    queryFn: () => client.get('/api/leaderboard/public?period=monthly').then((r) => r.data),
  });

  const stories = (greenHub?.stories || []).slice(0, 3);
  const news = (greenHub?.news || []).slice(0, 4);
  const leaderboard = (publicLb?.leaderboard || []).slice(0, 5);

  return (
    <div className="min-h-screen bg-white text-gray-900">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-gray-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Leaf className="text-primary-600" size={26} />
            <span className="text-xl font-bold text-primary-700">TraCO2</span>
          </div>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-gray-600">
            <a href="#how-it-works" className="hover:text-primary-700">How It Works</a>
            <a href="#iot-ai" className="hover:text-primary-700">IoT &amp; AI</a>
            <a href="#stories" className="hover:text-primary-700">Impact Stories</a>
            <a href="#leaderboard" className="hover:text-primary-700">Leaderboard</a>
            <Link to="/green-hub" className="hover:text-primary-700">Green Hub</Link>
          </nav>
          <div className="flex items-center gap-3">
            {user ? (
              <>
                <Link to="/dashboard" className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold rounded-xl">
                  Go to Dashboard
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  className="px-3 py-2 border border-gray-200 hover:bg-gray-100 text-gray-700 text-sm font-semibold rounded-xl"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="text-sm font-semibold text-gray-700 hover:text-primary-700">Sign In</Link>
                <Link to="/register" className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold rounded-xl">
                  Register Organization
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* 1. Hero Section */}
      <section className="bg-gradient-to-br from-emerald-950 via-emerald-900 to-green-800 text-white py-20 px-4">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
          <div className="space-y-6">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-800/80 text-emerald-200 text-xs font-semibold">
              <ShieldCheck size={14} /> Verified Carbon Accounting &amp; Fair Benchmarking
            </span>
            <h1 className="text-4xl sm:text-5xl font-extrabold leading-tight">
              Measure, Verify, and Decarbonize with <span className="text-emerald-300">TraCO2</span>
            </h1>
            <p className="text-emerald-100 text-base sm:text-lg">
              The enterprise carbon intelligence platform combining IoT telemetry, verified emission factors, grounded AI sustainability recommendations, and normalized green impact rankings.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link to="/register" className="inline-flex items-center gap-2 px-6 py-3 bg-emerald-400 hover:bg-emerald-300 text-emerald-950 font-bold rounded-xl text-sm">
                Start Tracking Free <ArrowRight size={16} />
              </Link>
              <a href="#leaderboard" className="px-6 py-3 border border-emerald-400/50 hover:bg-emerald-800/50 text-white font-semibold rounded-xl text-sm">
                View Public Leaderboard
              </a>
            </div>
          </div>

          <div className="bg-white/10 backdrop-blur border border-white/15 rounded-2xl p-6 space-y-4">
            <p className="text-xs uppercase tracking-wider text-emerald-200 font-semibold">Platform Pillars</p>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div className="bg-white/10 rounded-xl p-4">
                <p className="font-bold text-lg">Scope 1, 2 &amp; 3</p>
                <p className="text-emerald-100 text-xs mt-1">DB-verified CEA, IPCC &amp; DEFRA factors</p>
              </div>
              <div className="bg-white/10 rounded-xl p-4">
                <p className="font-bold text-lg">IoT Telemetry</p>
                <p className="text-emerald-100 text-xs mt-1">Real-time ESP32 &amp; smart meter ingestion</p>
              </div>
              <div className="bg-white/10 rounded-xl p-4">
                <p className="font-bold text-lg">AI Assistant</p>
                <p className="text-emerald-100 text-xs mt-1">Grounded what-if &amp; anomaly insights</p>
              </div>
              <div className="bg-white/10 rounded-xl p-4">
                <p className="font-bold text-lg">Fair Rankings</p>
                <p className="text-emerald-100 text-xs mt-1">Normalized per unit &amp; per employee</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Platform Introduction */}
      <section className="py-16 px-4 max-w-6xl mx-auto text-center space-y-4">
        <h2 className="text-2xl sm:text-3xl font-bold">Built for Transparent, Auditable Climate Action</h2>
        <p className="text-gray-600 max-w-3xl mx-auto text-sm sm:text-base">
          TraCO2 empowers organizations of every size to move beyond spreadsheets. Every emission entry is calculated using versioned database carbon factors, audited with full change logs, and benchmarked fairly against industry peers.
        </p>
      </section>

      {/* 3. How D-VerDex Works */}
      <section id="how-it-works" className="py-14 bg-gray-50 px-4">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-2xl font-bold text-center mb-10">How TraCO2 Works</h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            {[
              ['1. Capture Data', 'Log electricity, fuel, fleet, waste, and water manually, via PDF bills, or live IoT sensors.'],
              ['2. Verify & Audit', 'Backend engines calculate CO₂e from official DB factors with immutable audit logs.'],
              ['3. Optimize with AI', 'AI Sustainability Assistant identifies hotspots, anomalies, and what-if reductions.'],
              ['4. Compete Fairly', 'Earn TraCO2 badges and rank on normalized per-unit & baseline-reduction leaderboards.'],
            ].map(([title, desc]) => (
              <div key={title} className="bg-white rounded-2xl border p-5 space-y-2">
                <h3 className="font-bold text-primary-700">{title}</h3>
                <p className="text-xs text-gray-600 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4 & 5. IoT Monitoring Overview & AI Sustainability Intelligence */}
      <section id="iot-ai" className="py-16 px-4 max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="bg-white rounded-2xl border p-7 space-y-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <Cpu size={20} />
          </div>
          <h3 className="text-xl font-bold">IoT Monitoring Overview</h3>
          <p className="text-sm text-gray-600">
            Connect ESP32 smart meters and facility sensors for automated energy and environmental telemetry. IoT-verified records are distinguished from self-reported logs on the TraCO2 leaderboard.
          </p>
        </div>
        <div className="bg-white rounded-2xl border p-7 space-y-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Sparkles size={20} />
          </div>
          <h3 className="text-xl font-bold">AI Sustainability Intelligence</h3>
          <p className="text-sm text-gray-600">
            Analyze month-on-month trends, detect unusual consumption spikes, simulate solar and fleet what-if scenarios, and track structured recommendations with zero fabricated factors.
          </p>
        </div>
      </section>

      {/* 6. Green Impact Stories */}
      <section id="stories" className="py-16 bg-gray-50 px-4">
        <div className="max-w-6xl mx-auto space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold">Green Impact Stories — Businesses Leading the Change</h2>
              <p className="text-sm text-gray-500">Real sourced sustainability milestones with verification status and publication dates.</p>
            </div>
            <Link to="/green-hub" className="text-sm font-semibold text-primary-700 hover:underline inline-flex items-center gap-1">
              Explore All Stories <ArrowRight size={14} />
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {stories.map((s) => (
              <div key={s.id} className="bg-white rounded-2xl border p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-gray-900 flex items-center gap-1.5">
                    <Building2 size={15} className="text-primary-600" /> {s.company_name}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 inline-flex items-center gap-1">
                    <CheckCircle2 size={11} /> {s.verification_status}
                  </span>
                </div>
                <p className="text-xs text-gray-500">{s.industry} • {s.location}</p>
                <p className="text-sm text-gray-700">{s.achievement}</p>
                <p className="text-xs font-semibold text-primary-700">{s.reported_reduction}</p>
                <div className="pt-2 border-t flex items-center justify-between text-xs text-gray-400">
                  <span>{s.publication_date}</span>
                  <a href={s.source_url} target="_blank" rel="noreferrer" className="text-primary-700 inline-flex items-center gap-1 hover:underline">
                    Source <ExternalLink size={11} />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 7. Latest Sustainability News */}
      <section className="py-16 px-4 max-w-6xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold">Latest Sustainability News &amp; Policy</h2>
          <Link to="/green-hub" className="text-sm font-semibold text-primary-700 hover:underline">View Green Hub →</Link>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {news.map((n) => (
            <div key={n.id} className="bg-white rounded-xl border p-5 flex flex-col justify-between space-y-2">
              <div>
                <p className="text-xs text-primary-700 font-semibold uppercase">{n.category.replace(/_/g, ' ')}</p>
                <h3 className="font-bold text-gray-900 mt-1">{n.title}</h3>
                <p className="text-xs text-gray-600 mt-1">{n.summary}</p>
              </div>
              <div className="pt-2 flex items-center justify-between text-xs text-gray-400">
                <span className="inline-flex items-center gap-1"><Globe size={12} /> {n.source_name} ({n.publication_date})</span>
                <a href={n.source_url} target="_blank" rel="noreferrer" className="text-primary-700 hover:underline">Read →</a>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 8. Public Leaderboard */}
      <section id="leaderboard" className="py-16 bg-gray-50 px-4">
        <div className="max-w-6xl mx-auto space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold flex items-center gap-2">
                <Trophy className="text-amber-500" size={24} /> Public TraCO2 Leaderboard
              </h2>
              <p className="text-sm text-gray-500">Normalized sustainability performance — zero private user data exposed.</p>
            </div>
            <Link to="/leaderboard" className="text-sm font-semibold text-primary-700 hover:underline">Full Leaderboard →</Link>
          </div>

          <div className="bg-white rounded-2xl border overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-gray-50 text-xs text-gray-500 uppercase border-b">
                <tr>
                  <th className="px-4 py-3">Rank</th>
                  <th className="px-4 py-3">Organization</th>
                  <th className="px-4 py-3">Industry</th>
                  <th className="px-4 py-3">Verification</th>
                  <th className="px-4 py-3">Composite Score</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {leaderboard.length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-6 text-center text-gray-400">Rankings will appear as organizations log verified emissions.</td></tr>
                ) : (
                  leaderboard.map((e) => (
                    <tr key={e.org_id}>
                      <td className="px-4 py-3 font-bold">#{e.rank}</td>
                      <td className="px-4 py-3 font-semibold">{e.organization_name}</td>
                      <td className="px-4 py-3 text-gray-500">{e.industry_sector}</td>
                      <td className="px-4 py-3 text-xs capitalize">{e.verification_tier.replace(/_/g, ' ')}</td>
                      <td className="px-4 py-3 font-bold text-primary-700">{e.composite_score}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* 9. Sustainability Achievements */}
      <section className="py-14 px-4 max-w-6xl mx-auto">
        <h2 className="text-2xl font-bold text-center mb-8 flex items-center justify-center gap-2">
          <Award className="text-primary-600" size={24} /> TraCO2 Sustainability Achievements
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-6 gap-4 text-center">
          {[
            ['🌱', 'Green Pioneer'],
            ['📉', 'Carbon Reducer'],
            ['☀️', 'Renewable Champion'],
            ['⚡', 'Energy Efficiency Leader'],
            ['🚀', 'Most Improved'],
            ['🏆', 'Sustainability Excellence'],
          ].map(([icon, name]) => (
            <div key={name} className="bg-gray-50 rounded-xl border p-4">
              <div className="text-3xl mb-1">{icon}</div>
              <p className="text-xs font-semibold text-gray-800">{name}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 10. Contact & Registration CTA */}
      <footer className="bg-emerald-950 text-white py-14 px-4">
        <div className="max-w-5xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-2">
            <h2 className="text-2xl font-bold">Ready to Benchmark Your Organization?</h2>
            <p className="text-emerald-200 text-sm">Join TraCO2 and turn verified emissions data into measurable climate impact.</p>
            <p className="text-xs text-emerald-300 inline-flex items-center gap-1.5 pt-1">
              <Mail size={13} /> sustainability@traco2.io
            </p>
          </div>
          <div className="flex gap-3">
            <Link to="/register" className="px-6 py-3 bg-emerald-400 hover:bg-emerald-300 text-emerald-950 font-bold rounded-xl text-sm">
              Register Organization
            </Link>
            <Link to="/login" className="px-6 py-3 border border-emerald-400/50 hover:bg-emerald-900 text-white font-semibold rounded-xl text-sm">
              Sign In
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
