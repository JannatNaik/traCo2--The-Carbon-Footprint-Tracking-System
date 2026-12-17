const defaultDb = require('../db');
const { nowIso } = require('./dateUtils');

const NEWS_CATEGORIES = [
  'latest_news',
  'renewable_energy',
  'environmental_policy',
  'green_technology',
  'industry_case_studies',
  'upcoming_events',
];

const SEEDED_STORIES = [
  {
    company_name: 'Apple Inc.',
    company_logo_url: null,
    industry: 'Consumer Electronics & Technology',
    location: 'Cupertino, California, USA',
    achievement: 'Achieved carbon neutrality for corporate operations and over 55% overall emissions reduction since 2015.',
    sustainability_actions: [
      'Transitioned global corporate facilities to 100% renewable electricity.',
      'Engaged over 320 suppliers to commit to 100% clean energy for Apple production.',
      'Increased recycled content in batteries, aluminum enclosures, and rare earth magnets.',
    ],
    reported_reduction: '55%+ gross emissions reduction vs 2015 baseline',
    reporting_period: 'FY 2015 - FY 2023',
    source_url: 'https://www.apple.com/environment/pdf/Apple_Environmental_Progress_Report_2024.pdf',
    publication_date: '2024-04-18',
    verification_status: 'verified',
    approval_status: 'approved',
    published: true,
  },
  {
    company_name: 'Ingka Group (IKEA)',
    company_logo_url: null,
    industry: 'Retail & Home Furnishings',
    location: 'Leiden, Netherlands',
    achievement: 'Reduced climate footprint by 24.3% across the value chain while growing business revenue compared to FY16.',
    sustainability_actions: [
      'Invested in wind and solar projects generating more renewable electricity than consumed in retail operations.',
      'Expanded zero-emission last-mile home deliveries using electric vehicles.',
      'Increased plant-based food offerings and circular furniture buy-back programs.',
    ],
    reported_reduction: '24.3% total climate footprint reduction vs FY16',
    reporting_period: 'FY 2016 - FY 2023',
    source_url: 'https://www.ingka.com/sustainability/',
    publication_date: '2024-01-25',
    verification_status: 'verified',
    approval_status: 'approved',
    published: true,
  },
  {
    company_name: 'Infosys Limited',
    company_logo_url: null,
    industry: 'IT Services & Consulting',
    location: 'Bengaluru, Karnataka, India',
    achievement: 'Maintained carbon neutrality across Scope 1, 2, and business travel while sourcing over 60% electricity from renewables.',
    sustainability_actions: [
      'Installed on-site solar PV plants and signed long-term green power purchase agreements.',
      'Retrofitted campuses with smart building automation and high-efficiency HVAC chillers.',
      'Implemented zero-waste-to-landfill and rainwater harvesting across Indian campuses.',
    ],
    reported_reduction: '45%+ reduction in per-capita electricity consumption since FY08',
    reporting_period: 'FY 2023 - FY 2024',
    source_url: 'https://www.infosys.com/about/esg/',
    publication_date: '2024-06-05',
    verification_status: 'verified',
    approval_status: 'approved',
    published: true,
  },
];

const SEEDED_NEWS = [
  {
    title: 'IEA Renewables Report: Global Renewable Capacity Additions Reach Record High',
    category: 'renewable_energy',
    summary: 'The International Energy Agency reports rapid solar PV and wind expansion driving global power-sector decarbonization.',
    source_name: 'International Energy Agency (IEA)',
    source_url: 'https://www.iea.org/topics/renewables',
    image_url: null,
    publication_date: '2024-10-09',
    event_date: null,
    verification_status: 'verified',
    published: true,
  },
  {
    title: 'EU Corporate Sustainability Reporting Directive (CSRD) Phased Implementation',
    category: 'environmental_policy',
    summary: 'Large companies and listed SMEs are required to disclose audited Scope 1, 2, and 3 GHG emissions under European Sustainability Reporting Standards.',
    source_name: 'European Commission',
    source_url: 'https://finance.ec.europa.eu/capital-markets-union-and-financial-markets/company-reporting-and-auditing/company-reporting/corporate-sustainability-reporting_en',
    image_url: null,
    publication_date: '2024-01-05',
    event_date: null,
    verification_status: 'verified',
    published: true,
  },
  {
    title: 'IRENA: Solar PV and Onshore Wind Remain Most Cost-Competitive New Power Sources',
    category: 'green_technology',
    summary: 'IRENA cost analysis shows utility-scale solar and battery storage systems continue to undercut fossil fuel generation.',
    source_name: 'IRENA',
    source_url: 'https://www.irena.org/Publications',
    image_url: null,
    publication_date: '2024-09-24',
    event_date: null,
    verification_status: 'verified',
    published: true,
  },
  {
    title: 'UNFCCC Climate Week & Global Sustainability Reporting Forum',
    category: 'upcoming_events',
    summary: 'Annual global forum convening policymakers, corporate sustainability leaders, and clean-tech innovators.',
    source_name: 'UNFCCC',
    source_url: 'https://unfccc.int/',
    image_url: null,
    publication_date: '2025-01-15',
    event_date: '2027-09-20',
    verification_status: 'verified',
    published: true,
  },
];

function validateSourceUrl(url) {
  if (!url || typeof url !== 'string') return false;
  try {
    const u = new URL(url.trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch (_) {
    return false;
  }
}

async function ensureSeededGreenContent(database = defaultDb) {
  const existingStories = await database.getAll('green_stories');
  if (existingStories.length === 0) {
    const now = nowIso();
    for (const s of SEEDED_STORIES) {
      await database.insert('green_stories', { ...s, created_at: now, updated_at: now });
    }
  }

  const existingNews = await database.getAll('green_news');
  if (existingNews.length === 0) {
    const now = nowIso();
    for (const n of SEEDED_NEWS) {
      await database.insert('green_news', { ...n, created_at: now, updated_at: now });
    }
  }
}

async function getPublicGreenHub(filters = {}, database = defaultDb) {
  await ensureSeededGreenContent(database);
  const [allStories, allNews] = await Promise.all([
    database.getAll('green_stories'),
    database.getAll('green_news'),
  ]);

  const stories = allStories
    .filter((s) => s.published === true && s.approval_status === 'approved')
    .sort((a, b) => String(b.publication_date || '').localeCompare(String(a.publication_date || '')));

  let news = allNews
    .filter((n) => n.published === true)
    .sort((a, b) => String(b.publication_date || '').localeCompare(String(a.publication_date || '')));

  if (filters.category && NEWS_CATEGORIES.includes(filters.category)) {
    news = news.filter((n) => n.category === filters.category);
  }

  return {
    stories,
    news,
    news_categories: NEWS_CATEGORIES,
  };
}

function validateStoryInput(input, isPartial = false) {
  if (!isPartial) {
    if (!String(input.company_name || '').trim()) throw new Error('company_name is required');
    if (!String(input.achievement || '').trim()) throw new Error('achievement is required');
    if (!String(input.publication_date || '').trim()) throw new Error('publication_date is required');
    if (!validateSourceUrl(input.source_url)) {
      throw new Error('A valid http/https source_url is required (no fabricated stories)');
    }
  } else if (input.source_url !== undefined && !validateSourceUrl(input.source_url)) {
    throw new Error('source_url must be a valid http/https URL');
  }
}

function validateNewsInput(input, isPartial = false) {
  if (!isPartial) {
    if (!String(input.title || '').trim()) throw new Error('title is required');
    if (!String(input.publication_date || '').trim()) throw new Error('publication_date is required');
    if (!validateSourceUrl(input.source_url)) {
      throw new Error('A valid http/https source_url is required (no fabricated news)');
    }
  } else if (input.source_url !== undefined && !validateSourceUrl(input.source_url)) {
    throw new Error('source_url must be a valid http/https URL');
  }
}

module.exports = {
  NEWS_CATEGORIES,
  ensureSeededGreenContent,
  getPublicGreenHub,
  validateStoryInput,
  validateNewsInput,
};
