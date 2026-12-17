import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, CheckCircle2, Eye, EyeOff, ShieldCheck, Trash2 } from 'lucide-react';
import AdminLayout from './AdminLayout';
import LoadingSpinner from '../../components/LoadingSpinner';
import { useToast, ToastContainer } from '../../components/Toast';
import {
  adminGetStories,
  adminCreateStory,
  adminUpdateStory,
  adminDeleteStory,
  adminGetNews,
  adminCreateNews,
  adminUpdateNews,
  adminDeleteNews,
} from '../../api/greenContent';

export default function AdminGreenContent() {
  const queryClient = useQueryClient();
  const { toasts, addToast } = useToast();
  const [tab, setTab] = useState('stories');

  const [storyForm, setStoryForm] = useState({
    company_name: '',
    industry: '',
    location: '',
    achievement: '',
    sustainability_actions: '',
    reported_reduction: '',
    reporting_period: '',
    source_url: '',
    publication_date: new Date().toISOString().slice(0, 10),
    verification_status: 'verified',
    approval_status: 'approved',
    published: true,
  });

  const [newsForm, setNewsForm] = useState({
    title: '',
    category: 'latest_news',
    summary: '',
    source_name: '',
    source_url: '',
    publication_date: new Date().toISOString().slice(0, 10),
    event_date: '',
    verification_status: 'verified',
    published: true,
  });

  const { data: storiesData, isLoading: loadingStories } = useQuery({
    queryKey: ['admin-green-stories'],
    queryFn: adminGetStories,
  });

  const { data: newsData, isLoading: loadingNews } = useQuery({
    queryKey: ['admin-green-news'],
    queryFn: adminGetNews,
  });

  const createStoryMut = useMutation({
    mutationFn: adminCreateStory,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-green-stories'] });
      addToast('Impact story added', 'success');
      setStoryForm({ ...storyForm, company_name: '', achievement: '', source_url: '', sustainability_actions: '' });
    },
    onError: (err) => addToast(err?.response?.data?.error || 'Failed to add story', 'error'),
  });

  const updateStoryMut = useMutation({
    mutationFn: ({ id, patch }) => adminUpdateStory(id, patch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-green-stories'] });
      addToast('Story updated', 'success');
    },
  });

  const deleteStoryMut = useMutation({
    mutationFn: adminDeleteStory,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-green-stories'] });
      addToast('Story deleted', 'success');
    },
  });

  const createNewsMut = useMutation({
    mutationFn: adminCreateNews,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-green-news'] });
      addToast('News article added', 'success');
      setNewsForm({ ...newsForm, title: '', summary: '', source_url: '' });
    },
    onError: (err) => addToast(err?.response?.data?.error || 'Failed to add article', 'error'),
  });

  const updateNewsMut = useMutation({
    mutationFn: ({ id, patch }) => adminUpdateNews(id, patch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-green-news'] });
      addToast('Article updated', 'success');
    },
  });

  const deleteNewsMut = useMutation({
    mutationFn: adminDeleteNews,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-green-news'] });
      addToast('Article deleted', 'success');
    },
  });

  const stories = storiesData?.stories || [];
  const news = newsData?.news || [];

  return (
    <AdminLayout>
      <ToastContainer toasts={toasts} />
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Green Content CMS</h1>
          <p className="text-sm text-gray-500">
            Manage sourced Green Impact Stories and Sustainability News. Valid source URLs and publication dates are mandatory.
          </p>
        </div>

        <div className="flex gap-2 border-b pb-2">
          <button
            onClick={() => setTab('stories')}
            className={`px-4 py-2 rounded-lg text-sm font-medium ${tab === 'stories' ? 'bg-primary-600 text-white' : 'bg-white border text-gray-700'}`}
          >
            Impact Stories ({stories.length})
          </button>
          <button
            onClick={() => setTab('news')}
            className={`px-4 py-2 rounded-lg text-sm font-medium ${tab === 'news' ? 'bg-primary-600 text-white' : 'bg-white border text-gray-700'}`}
          >
            News &amp; Events ({news.length})
          </button>
        </div>

        {tab === 'stories' && (
          <div className="space-y-6">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createStoryMut.mutate(storyForm);
              }}
              className="bg-white rounded-xl border p-5 space-y-4"
            >
              <h2 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                <Plus size={16} /> Add Green Impact Story
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input required placeholder="Company Name *" value={storyForm.company_name} onChange={(e) => setStoryForm({ ...storyForm, company_name: e.target.value })} className="border rounded-lg px-3 py-2 text-sm" />
                <input placeholder="Industry" value={storyForm.industry} onChange={(e) => setStoryForm({ ...storyForm, industry: e.target.value })} className="border rounded-lg px-3 py-2 text-sm" />
                <input placeholder="Location" value={storyForm.location} onChange={(e) => setStoryForm({ ...storyForm, location: e.target.value })} className="border rounded-lg px-3 py-2 text-sm" />
                <input placeholder="Reported Reduction (e.g. 25%)" value={storyForm.reported_reduction} onChange={(e) => setStoryForm({ ...storyForm, reported_reduction: e.target.value })} className="border rounded-lg px-3 py-2 text-sm" />
                <input placeholder="Reporting Period (e.g. FY 2024)" value={storyForm.reporting_period} onChange={(e) => setStoryForm({ ...storyForm, reporting_period: e.target.value })} className="border rounded-lg px-3 py-2 text-sm" />
                <input required type="date" value={storyForm.publication_date} onChange={(e) => setStoryForm({ ...storyForm, publication_date: e.target.value })} className="border rounded-lg px-3 py-2 text-sm" />
                <input required type="url" placeholder="Original Source URL (https://...) *" value={storyForm.source_url} onChange={(e) => setStoryForm({ ...storyForm, source_url: e.target.value })} className="md:col-span-2 border rounded-lg px-3 py-2 text-sm" />
                <select value={storyForm.verification_status} onChange={(e) => setStoryForm({ ...storyForm, verification_status: e.target.value })} className="border rounded-lg px-3 py-2 text-sm">
                  <option value="verified">Verified Claim</option>
                  <option value="unverified">Unverified Claim</option>
                </select>
                <textarea required placeholder="Achievement *" value={storyForm.achievement} onChange={(e) => setStoryForm({ ...storyForm, achievement: e.target.value })} className="md:col-span-3 border rounded-lg px-3 py-2 text-sm" rows={2} />
                <textarea placeholder="Sustainability Actions (one per line)" value={storyForm.sustainability_actions} onChange={(e) => setStoryForm({ ...storyForm, sustainability_actions: e.target.value })} className="md:col-span-3 border rounded-lg px-3 py-2 text-sm" rows={2} />
              </div>
              <button type="submit" className="px-4 py-2 bg-primary-600 text-white text-sm font-semibold rounded-lg">
                Save Story
              </button>
            </form>

            {loadingStories ? (
              <LoadingSpinner />
            ) : (
              <div className="space-y-3">
                {stories.map((s) => (
                  <div key={s.id} className="bg-white rounded-xl border p-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="font-bold text-gray-900">{s.company_name} <span className="text-xs font-normal text-gray-500">({s.industry})</span></p>
                      <p className="text-xs text-gray-600 mt-0.5">{s.achievement}</p>
                      <p className="text-xs text-gray-400 mt-1">
                        Published: {s.publication_date} • Approval: {s.approval_status} • {s.verification_status}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {s.approval_status !== 'approved' && (
                        <button onClick={() => updateStoryMut.mutate({ id: s.id, patch: { approval_status: 'approved' } })} className="px-2.5 py-1 text-xs rounded bg-blue-50 text-blue-700 inline-flex items-center gap-1">
                          <CheckCircle2 size={13} /> Approve
                        </button>
                      )}
                      <button onClick={() => updateStoryMut.mutate({ id: s.id, patch: { published: !s.published } })} className="px-2.5 py-1 text-xs rounded bg-gray-100 text-gray-700 inline-flex items-center gap-1">
                        {s.published ? <><EyeOff size={13} /> Unpublish</> : <><Eye size={13} /> Publish</>}
                      </button>
                      <button
                        onClick={() => updateStoryMut.mutate({ id: s.id, patch: { verification_status: s.verification_status === 'verified' ? 'unverified' : 'verified' } })}
                        className="px-2.5 py-1 text-xs rounded bg-emerald-50 text-emerald-700 inline-flex items-center gap-1"
                      >
                        <ShieldCheck size={13} /> {s.verification_status === 'verified' ? 'Mark Unverified' : 'Mark Verified'}
                      </button>
                      <button onClick={() => deleteStoryMut.mutate(s.id)} className="p-1.5 text-gray-400 hover:text-red-600">
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'news' && (
          <div className="space-y-6">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createNewsMut.mutate(newsForm);
              }}
              className="bg-white rounded-xl border p-5 space-y-4"
            >
              <h2 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                <Plus size={16} /> Add Sustainability News / Event
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input required placeholder="Headline / Event Title *" value={newsForm.title} onChange={(e) => setNewsForm({ ...newsForm, title: e.target.value })} className="md:col-span-2 border rounded-lg px-3 py-2 text-sm" />
                <select value={newsForm.category} onChange={(e) => setNewsForm({ ...newsForm, category: e.target.value })} className="border rounded-lg px-3 py-2 text-sm">
                  <option value="latest_news">Latest sustainability news</option>
                  <option value="renewable_energy">Renewable energy developments</option>
                  <option value="environmental_policy">Environmental policy updates</option>
                  <option value="green_technology">Green technology innovations</option>
                  <option value="industry_case_studies">Industry case studies</option>
                  <option value="upcoming_events">Upcoming sustainability events</option>
                </select>
                <input placeholder="Source Name (e.g. IEA)" value={newsForm.source_name} onChange={(e) => setNewsForm({ ...newsForm, source_name: e.target.value })} className="border rounded-lg px-3 py-2 text-sm" />
                <input required type="url" placeholder="Source URL (https://...) *" value={newsForm.source_url} onChange={(e) => setNewsForm({ ...newsForm, source_url: e.target.value })} className="border rounded-lg px-3 py-2 text-sm" />
                <input required type="date" value={newsForm.publication_date} onChange={(e) => setNewsForm({ ...newsForm, publication_date: e.target.value })} className="border rounded-lg px-3 py-2 text-sm" />
                <textarea placeholder="Summary" value={newsForm.summary} onChange={(e) => setNewsForm({ ...newsForm, summary: e.target.value })} className="md:col-span-3 border rounded-lg px-3 py-2 text-sm" rows={2} />
              </div>
              <button type="submit" className="px-4 py-2 bg-primary-600 text-white text-sm font-semibold rounded-lg">
                Publish Article
              </button>
            </form>

            {loadingNews ? (
              <LoadingSpinner />
            ) : (
              <div className="space-y-3">
                {news.map((n) => (
                  <div key={n.id} className="bg-white rounded-xl border p-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="font-bold text-gray-900">{n.title}</p>
                      <p className="text-xs text-gray-500">{n.category} • {n.source_name} • {n.publication_date}</p>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => updateNewsMut.mutate({ id: n.id, patch: { published: !n.published } })} className="px-2.5 py-1 text-xs rounded bg-gray-100 text-gray-700">
                        {n.published ? 'Unpublish' : 'Publish'}
                      </button>
                      <button onClick={() => deleteNewsMut.mutate(n.id)} className="p-1.5 text-gray-400 hover:text-red-600">
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
