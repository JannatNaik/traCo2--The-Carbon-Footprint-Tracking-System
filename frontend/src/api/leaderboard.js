import client from './client';

export const getLeaderboard = (params) => client.get('/api/leaderboard', { params }).then((r) => r.data);
export const getDVerdexBadges = () => client.get('/api/leaderboard/badges').then((r) => r.data);
