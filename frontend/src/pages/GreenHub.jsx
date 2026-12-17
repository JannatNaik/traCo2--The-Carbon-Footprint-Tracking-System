import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Leaf, Globe, ExternalLink, Calendar, MapPin, Building2, CheckCircle2, AlertCircle, Newspaper
} from 'lucide-react';
import { getPublicGreenHub } from '../api/greenContent';
import LoadingSpinner from '../components/LoadingSpinner';

const NEWS_CATEGORY_LABELS = {
  all: 'All Updates',
  latest_news: 'Latest Sustainability News',
  renewable_energy: 'Renewable Energy Developments',
  environmental_policy: 'Environmental Policy Updates',
  green_technology: 'Green Technology Innovations',
  industry_case_studies: 'Industry Case Studies',
  upcoming_events: 'Upcoming Sustainability Events',
};

export default function GreenHub() {
  const [selectedCategory, setSelectedCategory] = useState('all');

  const { data, isLoading } = useQuery({
    queryKey: ['public-green-hub', selectedCategory],
    queryFn: () =>
      getPublicGreenHub(selectedCategory !== 'all' ? { category: selectedCategory } : {}),
  });

  if (isLoading) return <LoadingSpinner />;

  const stories = data?.stories || [];
  const news = data?.news || [];

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Public Top Bar */}
      <header className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Leaf className="text-primary-600" size={24} />
          <span className="text-xl font-bold text-primary-700">traCO2</span>
          <span className="text-xs text-gray-400 ml-2 hidden sm:inline">Sustainability Hub</span>
        </div>
        <div className="flex items-center gap-3">
          <Link to="/dashboard" className="text-sm font-medium text-gray-600 hover:text-primary-700">
            Dashboard
          </Link>
          <Link to="/login" className="px-4 py-1.5 bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold rounded-lg">
            Sign In
          </Link>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-14">
        {/* Section 1: Green Impact Stories */}
        <section>
          <div className="mb-6">
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">
              Green Impact Stories — Businesses Leading the Change
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              Sourced corporate sustainability achievements with original report links, publication dates, and verification status.
            </p>
          </div>

          {stories.length === 0 ? (
            <div className="bg-white rounded-xl border p-10 text-center text-gray-400 text-sm">
              No published impact stories available yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {stories.map((s) => (
                <article key={s.id} className="bg-white rounded-2xl border border-gray-200 p-6 flex flex-col justify-between space-y-4 shadow-sm">
                  <div className="space-y-3">
                    {/* Company header */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        {s.company_logo_url ? (
                          <img src={s.company_logo_url} alt={s.company_name} className="w-11 h-11 rounded-xl object-cover border" />
                        ) : (
                          <div className="w-11 h-11 rounded-xl bg-primary-50 flex items-center justify-center text-primary-700 font-bold text-lg">
                            {s.company_name?.charAt(0)}
                          </div>
                        )}
                        <div>
                          <h2 className="font-bold text-gray-900 text-base">{s.company_name}</h2>
                          <p className="text-xs text-gray-500 flex items-center gap-1">
                            <Building2 size={12} /> {s.industry}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          s.verification_status === 'verified'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {s.verification_status === 'verified' ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}
                        {s.verification_status === 'verified' ? 'Verified' : 'Unverified'}
                      </span>
                    </div>

                    {s.location && (
                      <p className="text-xs text-gray-500 flex items-center gap-1">
                        <MapPin size={12} /> {s.location}
                      </p>
                    )}

                    <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-3">
                      <p className="text-xs font-semibold text-emerald-800 uppercase">Achievement</p>
                      <p className="text-sm text-emerald-950 mt-0.5">{s.achievement}</p>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="bg-gray-50 rounded-lg p-2.5">
                        <p className="text-gray-500">Reported Reduction</p>
                        <p className="font-semibold text-gray-900 mt-0.5">{s.reported_reduction || '—'}</p>
                      </div>
                      <div className="bg-gray-50 rounded-lg p-2.5">
                        <p className="text-gray-500">Reporting Period</p>
                        <p className="font-semibold text-gray-900 mt-0.5">{s.reporting_period || '—'}</p>
                      </div>
                    </div>

                    {Array.isArray(s.sustainability_actions) && s.sustainability_actions.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold text-gray-700 mb-1">Sustainability Actions Taken</p>
                        <ul className="list-disc pl-4 text-xs text-gray-600 space-y-1">
                          {s.sustainability_actions.map((act, i) => (
                            <li key={i}>{act}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Source & Date footer */}
                  <div className="pt-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
                    <span className="inline-flex items-center gap-1">
                      <Calendar size={12} /> {s.publication_date}
                    </span>
                    <a
                      href={s.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-primary-700 font-medium hover:underline"
                    >
                      Source <ExternalLink size={12} />
                    </a>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Section 2: Green News, Policy, Tech, Case Studies & Events */}
        <section>
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
            <div>
              <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                <Newspaper className="text-primary-600" size={22} />
                Green News, Policy &amp; Innovations
              </h2>
              <p className="text-sm text-gray-500 mt-1">
                Verified sustainability updates, renewable developments, policy changes, case studies, and upcoming events.
              </p>
            </div>
          </div>

          {/* Category filter pills */}
          <div className="flex flex-wrap gap-2 mb-6">
            {Object.entries(NEWS_CATEGORY_LABELS).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setSelectedCategory(key)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                  selectedCategory === key
                    ? 'bg-primary-600 text-white'
                    : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {news.map((item) => (
              <article key={item.id} className="bg-white rounded-xl border border-gray-200 p-5 flex flex-col justify-between space-y-3">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-primary-50 text-primary-700">
                      {NEWS_CATEGORY_LABELS[item.category] || item.category}
                    </span>
                    <span className="text-xs text-gray-400">
                      {item.event_date ? `Event: ${item.event_date}` : `Published: ${item.publication_date}`}
                    </span>
                  </div>
                  <h3 className="font-bold text-gray-900 text-base">{item.title}</h3>
                  <p className="text-sm text-gray-600">{item.summary}</p>
                </div>

                <div className="pt-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
                  <span className="inline-flex items-center gap-1">
                    <Globe size={12} /> {item.source_name || 'Official Source'}
                  </span>
                  <a
                    href={item.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-primary-700 font-medium hover:underline"
                  >
                    Read Source <ExternalLink size={12} />
                  </a>
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
