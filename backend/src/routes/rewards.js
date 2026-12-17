const express = require('express');
const db = require('../db');
const { verifyToken } = require('../middleware/auth');
const { isDateBetween } = require('../lib/dateUtils');

const router = express.Router();

// GET /api/rewards/badges
router.get('/badges', verifyToken, async (req, res) => {
  try {
    const uid = db.normalizeId(req.user.id);
    const [allBadges, earned] = await Promise.all([
      db.getAll('badges'),
      db.findMany('user_badges', 'user_id', uid),
    ]);

    const earnedMap = {};
    for (const e of earned) earnedMap[db.normalizeId(e.badge_id)] = e.earned_at;

    const badges = allBadges.map((b) => ({
      ...b,
      earned: !!earnedMap[db.normalizeId(b.id)],
      earned_at: earnedMap[db.normalizeId(b.id)] || null,
    }));
    res.json(badges);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch badges' });
  }
});

// GET /api/rewards/credits
router.get('/credits', verifyToken, async (req, res) => {
  try {
    const uid = db.normalizeId(req.user.id);
    const [userChallenges, allChallenges] = await Promise.all([
      db.findMany('user_challenges', 'user_id', uid),
      db.getAll('challenges'),
    ]);

    const challengeMap = new Map(allChallenges.map((c) => [db.normalizeId(c.id), c]));
    const total = userChallenges
      .filter((uc) => uc.completed === 1)
      .reduce((sum, uc) => {
        const ch = challengeMap.get(db.normalizeId(uc.challenge_id));
        return sum + Number(ch?.reward_credits || 0);
      }, 0);

    res.json({ credits: total });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch credits' });
  }
});

// GET /api/rewards/challenges
router.get('/challenges', verifyToken, async (req, res) => {
  try {
    const uid = db.normalizeId(req.user.id);
    const now = new Date().toISOString().slice(0, 10);

    const [allChallenges, userRecords] = await Promise.all([
      db.getAll('challenges'),
      db.findMany('emission_records', 'user_id', uid),
    ]);

    const challenges = allChallenges
      .filter((ch) => (ch.end_date || '') >= now)
      .sort((a, b) => String(a.end_date || '').localeCompare(String(b.end_date || '')));

    const result = [];
    for (const ch of challenges) {
      const start = ch.start_date || '2000-01-01';
      const end = ch.end_date || now;
      const total = userRecords
        .filter((r) => isDateBetween(r.recorded_at, start, end))
        .reduce((s, r) => s + Number(r.co2e_kg || 0), 0);

      const progress = parseFloat(total.toFixed(2));
      const completed = progress <= ch.target_co2e_kg && progress > 0 ? 1 : 0;

      await db.setByKey('user_challenges', `${uid}_${ch.id}`, {
        user_id: uid,
        challenge_id: ch.id,
        progress,
        completed,
      });

      result.push({ ...ch, user_progress: progress, completed: !!completed });
    }

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch challenges' });
  }
});

module.exports = router;
