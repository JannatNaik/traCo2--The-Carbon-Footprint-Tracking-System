const express = require('express');
const db = require('../../db');
const { verifyAdmin } = require('../../middleware/auth');
const { uploadGreenImage } = require('../../middleware/upload');
const { validateUploadedFile } = require('../../lib/fileValidator');
const { storeUploadedFile } = require('../../lib/objectStorage');
const { nowIso } = require('../../lib/dateUtils');
const {
  NEWS_CATEGORIES,
  ensureSeededGreenContent,
  validateStoryInput,
  validateNewsInput,
} = require('../../lib/greenContent');

const router = express.Router();
router.use(verifyAdmin);

// POST /api/admin/green-content/upload-image
router.post('/upload-image', (req, res) => {
  uploadGreenImage.single('image')(req, res, async (err) => {
    try {
      if (err) return res.status(400).json({ error: err.message || 'Image upload failed' });
      if (!req.file) return res.status(400).json({ error: 'Image file required' });
      const { ext, mimeType } = validateUploadedFile(req.file, 'image');
      const stored = await storeUploadedFile({
        folder: 'green',
        filename: `green_${Date.now()}${ext}`,
        buffer: req.file.buffer,
        mimeType,
      });
      res.status(201).json({ url: stored.public_url });
    } catch (e) {
      res.status(e.statusCode || 400).json({ error: e.message || 'Image upload failed' });
    }
  });
});

// ── Impact Stories CMS ───────────────────────────────────────────────────────
router.get('/stories', async (req, res) => {
  try {
    await ensureSeededGreenContent(db);
    const stories = await db.getAll('green_stories');
    stories.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
    res.json({ stories });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load stories' });
  }
});

router.post('/stories', async (req, res) => {
  try {
    const body = req.body || {};
    validateStoryInput(body, false);
    const actions = Array.isArray(body.sustainability_actions)
      ? body.sustainability_actions
      : String(body.sustainability_actions || '').split('\n').map((s) => s.trim()).filter(Boolean);

    const now = nowIso();
    const created = await db.insert('green_stories', {
      company_name: String(body.company_name).trim(),
      company_logo_url: body.company_logo_url || null,
      industry: String(body.industry || 'General').trim(),
      location: String(body.location || '').trim(),
      achievement: String(body.achievement).trim(),
      sustainability_actions: actions,
      reported_reduction: String(body.reported_reduction || '').trim(),
      reporting_period: String(body.reporting_period || '').trim(),
      source_url: String(body.source_url).trim(),
      publication_date: String(body.publication_date).slice(0, 10),
      verification_status: body.verification_status === 'verified' ? 'verified' : 'unverified',
      approval_status: body.approval_status === 'approved' ? 'approved' : 'pending',
      published: Boolean(body.published),
      created_at: now,
      updated_at: now,
    });
    res.status(201).json({ story: created });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to create story' });
  }
});

router.patch('/stories/:id', async (req, res) => {
  try {
    const id = db.normalizeId(req.params.id);
    const existing = await db.getById('green_stories', id);
    if (!existing) return res.status(404).json({ error: 'Story not found' });

    const body = req.body || {};
    validateStoryInput(body, true);

    const patch = { updated_at: nowIso() };
    for (const field of [
      'company_name', 'company_logo_url', 'industry', 'location', 'achievement',
      'reported_reduction', 'reporting_period', 'source_url', 'publication_date',
    ]) {
      if (body[field] !== undefined) patch[field] = body[field];
    }
    if (body.sustainability_actions !== undefined) {
      patch.sustainability_actions = Array.isArray(body.sustainability_actions)
        ? body.sustainability_actions
        : String(body.sustainability_actions).split('\n').map((s) => s.trim()).filter(Boolean);
    }
    if (body.verification_status !== undefined) {
      patch.verification_status = body.verification_status === 'verified' ? 'verified' : 'unverified';
    }
    if (body.approval_status !== undefined) {
      patch.approval_status = body.approval_status === 'approved' ? 'approved' : 'pending';
    }
    if (body.published !== undefined) {
      patch.published = Boolean(body.published);
    }

    const updated = await db.update('green_stories', id, patch);
    res.json({ story: updated });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to update story' });
  }
});

router.delete('/stories/:id', async (req, res) => {
  try {
    const ok = await db.remove('green_stories', db.normalizeId(req.params.id));
    if (!ok) return res.status(404).json({ error: 'Story not found' });
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete story' });
  }
});

// ── Green News & Events CMS ──────────────────────────────────────────────────
router.get('/news', async (req, res) => {
  try {
    await ensureSeededGreenContent(db);
    const news = await db.getAll('green_news');
    news.sort((a, b) => String(b.publication_date || '').localeCompare(String(a.publication_date || '')));
    res.json({ news, categories: NEWS_CATEGORIES });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load news' });
  }
});

router.post('/news', async (req, res) => {
  try {
    const body = req.body || {};
    validateNewsInput(body, false);
    const now = nowIso();
    const created = await db.insert('green_news', {
      title: String(body.title).trim(),
      category: NEWS_CATEGORIES.includes(body.category) ? body.category : 'latest_news',
      summary: String(body.summary || '').trim(),
      source_name: String(body.source_name || '').trim(),
      source_url: String(body.source_url).trim(),
      image_url: body.image_url || null,
      publication_date: String(body.publication_date).slice(0, 10),
      event_date: body.event_date ? String(body.event_date).slice(0, 10) : null,
      verification_status: body.verification_status === 'verified' ? 'verified' : 'unverified',
      published: Boolean(body.published),
      created_at: now,
      updated_at: now,
    });
    res.status(201).json({ article: created });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to create article' });
  }
});

router.patch('/news/:id', async (req, res) => {
  try {
    const id = db.normalizeId(req.params.id);
    const existing = await db.getById('green_news', id);
    if (!existing) return res.status(404).json({ error: 'Article not found' });

    const body = req.body || {};
    validateNewsInput(body, true);

    const patch = { updated_at: nowIso() };
    for (const field of ['title', 'summary', 'source_name', 'source_url', 'image_url', 'publication_date', 'event_date']) {
      if (body[field] !== undefined) patch[field] = body[field];
    }
    if (body.category !== undefined && NEWS_CATEGORIES.includes(body.category)) {
      patch.category = body.category;
    }
    if (body.verification_status !== undefined) {
      patch.verification_status = body.verification_status === 'verified' ? 'verified' : 'unverified';
    }
    if (body.published !== undefined) {
      patch.published = Boolean(body.published);
    }

    const updated = await db.update('green_news', id, patch);
    res.json({ article: updated });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to update article' });
  }
});

router.delete('/news/:id', async (req, res) => {
  try {
    const ok = await db.remove('green_news', db.normalizeId(req.params.id));
    if (!ok) return res.status(404).json({ error: 'Article not found' });
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete article' });
  }
});

module.exports = router;
