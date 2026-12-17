const express = require('express');
const db = require('../db');
const { verifyToken } = require('../middleware/auth');
const {
  ORG_ROLES,
  listTeamAndInvitations,
  createInvitation,
  acceptInvitation,
  updateTeamMember,
  removeTeamMemberOrInvite,
} = require('../lib/teamManagement');

const router = express.Router();

// GET /api/team/roles
router.get('/roles', verifyToken, (req, res) => {
  res.json({ roles: Object.values(ORG_ROLES) });
});

// GET /api/team/members
router.get('/members', verifyToken, async (req, res) => {
  try {
    const data = await listTeamAndInvitations(req.user.id, db);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load team members' });
  }
});

// POST /api/team/invitations
router.post('/invitations', verifyToken, async (req, res) => {
  try {
    const invitation = await createInvitation(req.user.id, req.body || {}, db);
    res.status(201).json({ invitation });
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to create invitation' });
  }
});

// POST /api/team/invitations/:token/accept
router.post('/invitations/:token/accept', async (req, res) => {
  try {
    const result = await acceptInvitation(req.params.token, db);
    res.json(result);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to accept invitation' });
  }
});

// PATCH /api/team/members/:id
router.patch('/members/:id', verifyToken, async (req, res) => {
  try {
    const member = await updateTeamMember(req.user.id, req.params.id, req.body || {}, db);
    res.json({ member });
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to update member' });
  }
});

// DELETE /api/team/members/:id
router.delete('/members/:id', verifyToken, async (req, res) => {
  try {
    await removeTeamMemberOrInvite(req.user.id, req.params.id, 'member', db);
    res.json({ deleted: true });
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to remove member' });
  }
});

// DELETE /api/team/invitations/:id
router.delete('/invitations/:id', verifyToken, async (req, res) => {
  try {
    await removeTeamMemberOrInvite(req.user.id, req.params.id, 'invitation', db);
    res.json({ deleted: true });
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to revoke invitation' });
  }
});

module.exports = router;
