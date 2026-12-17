const express = require('express');
const db = require('../db');
const { verifyToken } = require('../middleware/auth');
const { uploadProjectEvidence } = require('../middleware/upload');
const { loadStoredFile } = require('../lib/objectStorage');
const {
  PROJECT_TEMPLATES,
  getCarbonGoals,
  upsertCarbonGoals,
  listProjects,
  createProject,
  updateProject,
  addProjectEvidence,
  deleteProject,
} = require('../lib/goalsProjects');

const router = express.Router();

// GET /api/goals
router.get('/', verifyToken, async (req, res) => {
  try {
    const goals = await getCarbonGoals(req.user.id, db);
    res.json(goals);
  } catch (err) {
    console.error('Get goals error:', err);
    res.status(500).json({ error: 'Failed to load carbon goals' });
  }
});

// PUT /api/goals
router.put('/', verifyToken, async (req, res) => {
  try {
    const goals = await upsertCarbonGoals(req.user.id, req.body || {}, db);
    res.json(goals);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to update carbon goals' });
  }
});

// GET /api/goals/project-templates
router.get('/project-templates', verifyToken, (req, res) => {
  res.json({ templates: PROJECT_TEMPLATES });
});

// GET /api/goals/projects
router.get('/projects', verifyToken, async (req, res) => {
  try {
    const { status, category } = req.query;
    const data = await listProjects(req.user.id, db, { status, category });
    res.json(data);
  } catch (err) {
    console.error('List projects error:', err);
    res.status(500).json({ error: 'Failed to load sustainability projects' });
  }
});

// POST /api/goals/projects
router.post('/projects', verifyToken, async (req, res) => {
  try {
    const project = await createProject(req.user.id, req.body || {}, db);
    res.status(201).json({ project });
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to create project' });
  }
});

// PATCH /api/goals/projects/:id
router.patch('/projects/:id', verifyToken, async (req, res) => {
  try {
    const project = await updateProject(req.user.id, req.params.id, req.body || {}, db);
    res.json({ project });
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to update project' });
  }
});

// POST /api/goals/projects/:id/evidence
router.post('/projects/:id/evidence', verifyToken, (req, res) => {
  uploadProjectEvidence.single('evidence')(req, res, async (uploadErr) => {
    try {
      if (uploadErr) {
        return res.status(400).json({ error: uploadErr.message || 'Evidence upload failed' });
      }
      if (!req.file) {
        return res.status(400).json({ error: 'Evidence file is required' });
      }
      const project = await addProjectEvidence(req.user.id, req.params.id, req.file, req.body?.notes, db);
      res.status(201).json({ project });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message || 'Failed to attach evidence' });
    }
  });
});

// GET /api/goals/projects/:id/evidence/:fileId/download — Authenticated, owner-checked evidence download
router.get('/projects/:id/evidence/:fileId/download', verifyToken, async (req, res) => {
  try {
    const uid = db.normalizeId(req.user.id);
    const pid = db.normalizeId(req.params.id);
    const project = await db.getById('sustainability_projects', pid);
    if (!project || db.normalizeId(project.user_id) !== uid) {
      return res.status(404).json({ error: 'Project not found' });
    }

    const files = Array.isArray(project.evidence_files) ? project.evidence_files : [];
    const entry = files.find((f) => f.file_id === req.params.fileId || f.filename === req.params.fileId);
    if (!entry) return res.status(404).json({ error: 'Evidence file not found' });

    const loaded = await loadStoredFile({
      folder: 'evidence',
      filename: entry.filename,
      blob_url: entry.blob_url,
    });
    if (!loaded) return res.status(404).json({ error: 'Stored evidence file not found' });

    res.setHeader('Content-Type', entry.mime_type || loaded.contentType || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `attachment; filename="${entry.filename}"`);
    res.send(loaded.buffer);
  } catch (err) {
    res.status(500).json({ error: 'Failed to download evidence file' });
  }
});

// DELETE /api/goals/projects/:id
router.delete('/projects/:id', verifyToken, async (req, res) => {
  try {
    await deleteProject(req.user.id, req.params.id, db);
    res.json({ deleted: true });
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to delete project' });
  }
});

module.exports = router;
